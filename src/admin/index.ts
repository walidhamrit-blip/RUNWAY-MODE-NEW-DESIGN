/** Routeur de l'administration (Cloudflare Access obligatoire). */

import { escapeHtml, html, type Env } from "../lib/http";
import { AccessError, authenticateAdmin, normalizeTeamDomain } from "../lib/access";
import { loadSettings } from "../lib/settings";
import { dashboardPage } from "./dashboard";
import { mediaDelete, mediaPage, mediaUpload } from "./media";
import { orderDetail, orderStatusUpdate, ordersIndex } from "./orders";
import {
  productCreate,
  productDelete,
  productEdit,
  productImageUpload,
  productNew,
  productUpdate,
  productsIndex,
  variantsSave,
} from "./products";
import { settingsPage, settingsUpdate } from "./settingsPage";
import { subscribersExport, subscribersPage } from "./subscribers";

function accessDenied(error: AccessError, env: Env): Response {
  const titles: Record<number, string> = {
    401: "Connexion requise",
    403: "Accès refusé",
    503: "Administration non configurée",
  };
  const title = titles[error.status] ?? "Accès refusé";
  const detail = error.detail ? `<p class="summary__note mono">${escapeHtml(error.detail)}</p>` : "";
  const hint =
    error.status === 503
      ? `<ol style="font-size:14px;line-height:1.7">
           <li>Créez une application Cloudflare Access (Zero Trust → Access → Applications) de type <em>Self-hosted</em> sur <code>/admin*</code>.</li>
           <li>Renseignez <code>ACCESS_TEAM_DOMAIN</code> (ex. <code>mon-equipe.cloudflareaccess.com</code>) dans <code>wrangler.jsonc</code>.</li>
           <li>Renseignez <code>ACCESS_AUD</code> avec l'Application Audience tag.</li>
           <li>Redéployez : <code>npm run deploy</code>.</li>
         </ol>`
      : `<p style="font-size:14px">Rechargez la page pour vous authentifier via Cloudflare Access.</p>
         <p><a class="btn" href="/admin">Réessayer</a></p>`;

  return html(
    `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="/assets/shop.css"></head>
<body class="admin-body">
  <div class="admin-login-note">
    <p class="eyebrow">Administration</p>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(error.message)}</p>
    ${detail}
    ${hint}
    <p style="margin-top:20px"><a class="link-quiet" href="/">Retour à la boutique</a></p>
    ${
      env.ACCESS_TEAM_DOMAIN
        ? `<p class="summary__note">Équipe : ${escapeHtml(normalizeTeamDomain(env.ACCESS_TEAM_DOMAIN))}</p>`
        : ""
    }
  </div>
</body></html>`,
    { status: error.status },
  );
}

function methodNotAllowed(env: Env): Response {
  return html(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>405</title><link rel="stylesheet" href="/assets/shop.css"></head>
     <body class="admin-body"><div class="admin-login-note"><h1>Méthode non autorisée</h1><p><a href="/admin">Retour à l'administration</a></p></div></body></html>`,
    { status: 405 },
  );
}

export async function handleAdmin(request: Request, env: Env): Promise<Response> {
  let identity;
  try {
    identity = await authenticateAdmin(request, env);
  } catch (error) {
    if (error instanceof AccessError) return accessDenied(error, env);
    throw error;
  }

  const url = new URL(request.url);

  // Défense CSRF : un POST cross-origin ne doit jamais modifier la boutique.
  if (request.method.toUpperCase() === "POST") {
    const origin = request.headers.get("origin");
    if (origin && origin !== url.origin) {
      return html("<h1>Origine refusée</h1>", { status: 403 });
    }
  }

  const settings = await loadSettings(env.DB);
  const segments = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  const [, section, ...rest] = segments;
  const method = request.method.toUpperCase();

  if (method !== "GET" && method !== "HEAD" && method !== "POST") {
    return methodNotAllowed(env);
  }

  if (!section) {
    return dashboardPage(env, settings, identity, url);
  }

  if (section === "products") {
    const [first, second, third] = rest;
    if (!first) {
      if (method === "POST") return productCreate(request, env, settings, identity);
      return productsIndex(env, settings, identity, url);
    }
    if (first === "new" && method === "GET") {
      return productNew(env, settings, identity);
    }
    const id = Number(first);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return html("<h1>Produit introuvable</h1>", { status: 404 });
    }
    if (!second) {
      if (method === "POST") return productUpdate(request, env, settings, identity, id);
      return productEdit(env, settings, identity, id, url);
    }
    if (second === "delete" && method === "POST") return productDelete(env, id);
    if (second === "variants" && method === "POST") return variantsSave(request, env, id, url);
    if (second === "image" && method === "POST") return productImageUpload(request, env, id);
    return html("<h1>Action inconnue</h1>", { status: 404 });
  }

  if (section === "orders") {
    const [first, second] = rest;
    if (!first) return ordersIndex(env, settings, identity, url);
    if (second === "status" && method === "POST") return orderStatusUpdate(request, env, first);
    return orderDetail(env, settings, identity, first, url);
  }

  if (section === "media") {
    const [first] = rest;
    if (first === "upload" && method === "POST") return mediaUpload(request, env);
    if (first === "delete" && method === "POST") return mediaDelete(request, env);
    return mediaPage(env, settings, identity, url);
  }

  if (section === "subscribers") {
    if (rest[0] === "export") return subscribersExport(env);
    return subscribersPage(env, settings, identity, url);
  }

  if (section === "settings") {
    if (method === "POST") return settingsUpdate(request, env);
    return settingsPage(env, settings, identity, url);
  }

  return html(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>404</title><link rel="stylesheet" href="/assets/shop.css"></head>
     <body class="admin-body"><div class="admin-login-note"><h1>Page administrative introuvable</h1><p><a href="/admin">Retour au tableau de bord</a></p></div></body></html>`,
    { status: 404 },
  );
}

export { AccessError };
