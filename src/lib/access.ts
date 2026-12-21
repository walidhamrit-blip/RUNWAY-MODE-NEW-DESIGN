/**
 * Protection de l'administration par Cloudflare Access.
 *
 * Cloudflare Access bloque déjà /admin* au niveau du réseau Edge ; le Worker
 * vérifie EN PLUS le JWT signé (`Cf-Access-Jwt-Assertion` ou cookie
 * `CF_Authorization`) afin qu'aucune requête ne puisse contourner l'edge
 * (ex. appel direct du Worker, preview, access.dev).
 *
 * Configuration requise (wrangler.jsonc / secrets) :
 *  - ACCESS_TEAM_DOMAIN : "mon-equipe.cloudflareaccess.com"
 *  - ACCESS_AUD         : Application Audience tag de l'app Access
 *  - ACCESS_ALLOW_EMAILS: optionnel, liste blanche d'e-mails séparés par virgules
 */

import type { Env } from "./http";
import { parseCookies } from "./http";

export interface AdminIdentity {
  email: string;
  mode: "access" | "development";
}

export class AccessError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail = "",
  ) {
    super(message);
    this.name = "AccessError";
  }
}

interface JwkKey {
  kid?: string;
  kty?: string;
  n?: string;
  e?: string;
  alg?: string;
  [key: string]: unknown;
}

interface AccessClaims {
  email?: string;
  exp?: number;
  nbf?: number;
  iat?: number;
  iss?: string;
  aud?: string | string[];
  sub?: string;
  [key: string]: unknown;
}

const JWKS_TTL_MS = 60 * 60 * 1000;
const jwksCache = new Map<string, { keys: JwkKey[]; fetchedAt: number }>();

export function normalizeTeamDomain(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
}

export function base64UrlDecode(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + "=".repeat(padLength));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJson(input: string): Record<string, unknown> {
  const bytes = base64UrlDecode(input);
  const text = new TextDecoder().decode(bytes);
  return JSON.parse(text) as Record<string, unknown>;
}

export async function fetchJwks(teamDomain: string, fetchImpl: typeof fetch = fetch): Promise<JwkKey[]> {
  const cached = jwksCache.get(teamDomain);
  if (cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS) return cached.keys;

  let response: Response;
  try {
    response = await fetchImpl(`https://${teamDomain}/cdn-cgi/access/certs`, {
      headers: { accept: "application/json" },
    });
  } catch {
    throw new AccessError(
      503,
      "Impossible de joindre Cloudflare Access pour vérifier la session.",
      "jwks_unreachable",
    );
  }
  if (!response.ok) {
    throw new AccessError(503, "Impossible de vérifier la session Cloudflare Access.", "jwks_fetch_failed");
  }
  const body = (await response.json()) as { keys?: JwkKey[] };
  const keys = Array.isArray(body.keys) ? body.keys : [];
  if (keys.length === 0) {
    throw new AccessError(503, "Clés Cloudflare Access introuvables.", "jwks_empty");
  }
  jwksCache.set(teamDomain, { keys, fetchedAt: Date.now() });
  return keys;
}

async function importKey(jwk: JwkKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty ?? "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
}

export function validateClaims(
  claims: AccessClaims,
  options: { teamDomain: string; audience: string; now?: number },
): void {
  const now = options.now ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= now - 30) {
    throw new AccessError(401, "Session Cloudflare Access expirée.", "token_expired");
  }
  if (typeof claims.nbf === "number" && claims.nbf > now + 30) {
    throw new AccessError(401, "Jeton Cloudflare Access pas encore valide.", "token_not_yet_valid");
  }
  const expectedIssuer = `https://${options.teamDomain}`;
  if (claims.iss !== expectedIssuer) {
    throw new AccessError(401, "Émetteur du jeton Cloudflare Access invalide.", "bad_issuer");
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : [];
  if (!audiences.includes(options.audience)) {
    throw new AccessError(401, "Jeton Cloudflare Access destiné à une autre application.", "bad_audience");
  }
}

export async function verifyAccessToken(
  token: string,
  options: { teamDomain: string; audience: string; fetchImpl?: typeof fetch; now?: number },
): Promise<AccessClaims> {
  const parts = token.split(".");
  if (parts.length !== 3) throw new AccessError(401, "Jeton Cloudflare Access malformé.", "malformed_token");
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string];

  const header = decodeJson(rawHeader) as { alg?: string; kid?: string };
  if (header.alg !== "RS256") {
    throw new AccessError(401, "Algorithme de jeton Cloudflare Access non supporté.", "bad_alg");
  }

  const keys = await fetchJwks(normalizeTeamDomain(options.teamDomain), options.fetchImpl ?? fetch);
  const candidates = header.kid ? keys.filter((key) => key.kid === header.kid) : keys;
  if (candidates.length === 0) {
    jwksCache.delete(normalizeTeamDomain(options.teamDomain));
    throw new AccessError(401, "Clé de signature Cloudflare Access introuvable.", "unknown_kid");
  }

  const signature = base64UrlDecode(rawSignature);
  const signedData = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);
  let verified = false;
  for (const jwk of candidates) {
    try {
      const key = await importKey(jwk);
      verified = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, signature, signedData);
      if (verified) break;
    } catch {
      // Clé inutilisable : on essaie la suivante.
    }
  }
  if (!verified) throw new AccessError(401, "Signature Cloudflare Access invalide.", "bad_signature");

  const claims = decodeJson(rawPayload) as AccessClaims;
  validateClaims(claims, {
    teamDomain: normalizeTeamDomain(options.teamDomain),
    audience: options.audience,
    now: options.now,
  });
  return claims;
}

function extractToken(request: Request): string | null {
  const header = request.headers.get("cf-access-jwt-assertion");
  if (header) return header.trim();
  const cookies = parseCookies(request.headers.get("cookie"));
  const cookieToken = cookies["CF_Authorization"];
  return cookieToken ? cookieToken.trim() : null;
}

export async function authenticateAdmin(request: Request, env: Env): Promise<AdminIdentity> {
  const teamDomain = normalizeTeamDomain(env.ACCESS_TEAM_DOMAIN ?? "");
  const audience = (env.ACCESS_AUD ?? "").trim();
  const allowedEmails = (env.ACCESS_ALLOW_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  if (!teamDomain || !audience) {
    if ((env.ENVIRONMENT ?? "production") !== "production") {
      return { email: "dev@localhost", mode: "development" };
    }
    throw new AccessError(
      503,
      "Cloudflare Access n'est pas configuré.",
      "Renseignez ACCESS_TEAM_DOMAIN et ACCESS_AUD (voir docs/DEPLOY.md).",
    );
  }

  const token = extractToken(request);
  if (!token) {
    throw new AccessError(401, "Accès réservé à l'équipe.", "missing_token");
  }

  const claims = await verifyAccessToken(token, { teamDomain, audience });
  const email = typeof claims.email === "string" ? claims.email : "";
  if (!email) throw new AccessError(403, "Jeton Cloudflare Access sans identité.", "no_email");
  if (allowedEmails.length > 0 && !allowedEmails.includes(email.toLowerCase())) {
    throw new AccessError(403, "Cette adresse e-mail n'a pas accès à l'administration.", "email_not_allowed");
  }

  return { email, mode: "access" };
}
