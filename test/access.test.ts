import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  AccessError,
  authenticateAdmin,
  normalizeTeamDomain,
  validateClaims,
  verifyAccessToken,
} from "../src/lib/access";
import type { Env } from "../src/lib/http";

const TEAM = "runway.cloudflareaccess.com";
const AUD = "application-audience-tag";

let privateKey: CryptoKey;
let publicJwk: JsonWebKey;

function base64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signToken(claims: Record<string, unknown>, kid = "key-1"): Promise<string> {
  const header = base64Url(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const payload = base64Url(JSON.stringify(claims));
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64Url(new Uint8Array(signature))}`;
}

const fetchJwks = (async () =>
  new Response(JSON.stringify({ keys: [{ ...publicJwk, kid: "key-1", alg: "RS256" }] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })) as unknown as typeof fetch;

function claims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: `https://${TEAM}`,
    aud: [AUD],
    email: "team@runway.store",
    iat: now - 10,
    exp: now + 3600,
    ...overrides,
  };
}

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  privateKey = pair.privateKey;
  publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey;
});

describe("verifyAccessToken", () => {
  it("accepte un jeton Cloudflare Access valide", async () => {
    const token = await signToken(claims());
    const payload = await verifyAccessToken(token, {
      teamDomain: TEAM,
      audience: AUD,
      fetchImpl: fetchJwks,
    });
    expect(payload.email).toBe("team@runway.store");
  });

  it("refuse une signature altérée", async () => {
    const token = await signToken(claims());
    const [header, , signature] = token.split(".");
    const forged = `${header}.${base64Url(JSON.stringify(claims({ email: "pirate@evil.tld" })))}.${signature}`;
    await expect(
      verifyAccessToken(forged, { teamDomain: TEAM, audience: AUD, fetchImpl: fetchJwks }),
    ).rejects.toBeInstanceOf(AccessError);
  });

  it("refuse une audience différente", async () => {
    const token = await signToken(claims({ aud: ["autre-application"] }));
    await expect(
      verifyAccessToken(token, { teamDomain: TEAM, audience: AUD, fetchImpl: fetchJwks }),
    ).rejects.toThrow(/autre application|audience/i);
  });

  it("refuse un jeton expiré", async () => {
    const token = await signToken(claims({ exp: Math.floor(Date.now() / 1000) - 120 }));
    await expect(
      verifyAccessToken(token, { teamDomain: TEAM, audience: AUD, fetchImpl: fetchJwks }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("refuse un kid inconnu", async () => {
    const token = await signToken(claims(), "key-2");
    await expect(
      verifyAccessToken(token, { teamDomain: TEAM, audience: AUD, fetchImpl: fetchJwks }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("refuse un jeton malformé", async () => {
    await expect(
      verifyAccessToken("abc", { teamDomain: TEAM, audience: AUD, fetchImpl: fetchJwks }),
    ).rejects.toMatchObject({ status: 401 });
  });
});

describe("validateClaims", () => {
  it("contrôle l'émetteur", () => {
    expect(() =>
      validateClaims({ iss: "https://autre.cloudflareaccess.com", aud: AUD, exp: 9_999_999_999 }, {
        teamDomain: TEAM,
        audience: AUD,
      }),
    ).toThrow(AccessError);
  });

  it("accepte une audience sous forme de chaîne", () => {
    expect(() =>
      validateClaims({ iss: `https://${TEAM}`, aud: AUD, exp: 9_999_999_999 }, {
        teamDomain: TEAM,
        audience: AUD,
      }),
    ).not.toThrow();
  });
});

describe("authenticateAdmin", () => {
  const env = {
    ENVIRONMENT: "production",
    ACCESS_TEAM_DOMAIN: `https://${TEAM}/`,
    ACCESS_AUD: AUD,
    ACCESS_ALLOW_EMAILS: "team@runway.store",
  } as unknown as Env;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lit le jeton dans l'en-tête Cf-Access-Jwt-Assertion", async () => {
    vi.stubGlobal("fetch", fetchJwks);
    const token = await signToken(claims());
    const request = new Request("https://runway.store/admin", {
      headers: { "cf-access-jwt-assertion": token },
    });
    const identity = await authenticateAdmin(request, env);
    expect(identity).toEqual({ email: "team@runway.store", mode: "access" });
  });

  it("lit le jeton dans le cookie CF_Authorization", async () => {
    vi.stubGlobal("fetch", fetchJwks);
    const token = await signToken(claims());
    const request = new Request("https://runway.store/admin", {
      headers: { cookie: `CF_Authorization=${token}` },
    });
    const identity = await authenticateAdmin(request, env);
    expect(identity.email).toBe("team@runway.store");
  });

  it("refuse une adresse absente de la liste blanche", async () => {
    vi.stubGlobal("fetch", fetchJwks);
    const token = await signToken(claims({ email: "autre@runway.store" }));
    const request = new Request("https://runway.store/admin", {
      headers: { "cf-access-jwt-assertion": token },
    });
    const outcome = await authenticateAdmin(request, env).catch((error) => error);
    expect(outcome).toMatchObject({ status: 403, detail: "email_not_allowed" });
  });

  it("échoue proprement sans jeton", async () => {
    const request = new Request("https://runway.store/admin");
    const outcome = await authenticateAdmin(request, env).catch((error) => error);
    expect(outcome).toMatchObject({ status: 401 });
  });

  it("autorise le mode développement sans configuration Access", async () => {
    const identity = await authenticateAdmin(new Request("http://localhost:8787/admin"), {
      ENVIRONMENT: "development",
    } as unknown as Env);
    expect(identity).toEqual({ email: "dev@localhost", mode: "development" });
  });

  it("refuse (fail-closed) en production sans configuration Access", async () => {
    const outcome = await authenticateAdmin(new Request("https://runway.store/admin"), {
      ENVIRONMENT: "production",
    } as unknown as Env).catch((error) => error);
    expect(outcome).toMatchObject({ status: 503 });
  });
});

describe("normalizeTeamDomain", () => {
  it("nettoie le domaine", () => {
    expect(normalizeTeamDomain("https://Runway.cloudflareaccess.com/")).toBe(
      "Runway.cloudflareaccess.com",
    );
  });
});
