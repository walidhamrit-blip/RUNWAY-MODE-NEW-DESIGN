/**
 * Page d'accueil : la façade « Try the Look » (public/index.html) est servie
 * par le binding ASSETS, avec le catalogue D1 et les réglages injectés dans la
 * page. La façade fonctionne ainsi sans requête API supplémentaire.
 */

import { html, withHeaders, type Env } from "../lib/http";
import { loadSettings, publicSettings } from "../lib/settings";
import { catalogForClient, loadCatalog } from "../lib/catalog";

const PLACEHOLDER = "<!-- RUNWAY_BOOTSTRAP -->";

export async function renderHome(request: Request, env: Env): Promise<Response> {
  const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
  const assetUrl = new URL("/index.html", request.url).toString();
  // On ne relaie pas les en-têtes conditionnels : on veut toujours le HTML complet.
  const asset = await env.ASSETS.fetch(
    new Request(assetUrl, {
      method: "GET",
      headers: { accept: "text/html" },
    }),
  );

  if (!asset.ok) {
    return new Response("Façade introuvable (public/index.html).", { status: 500 });
  }

  let body = await asset.text();
  const payload = JSON.stringify({
    settings: publicSettings(settings),
    catalog: catalogForClient(catalog),
  }).replace(/</g, "\\u003c");
  const bootstrap = `<script>window.__RUNWAY_BOOTSTRAP__=${payload};</script>`;

  body = body.includes(PLACEHOLDER)
    ? body.replace(PLACEHOLDER, bootstrap)
    : body.replace("</head>", `${bootstrap}</head>`);

  return withHeaders(html(body), {
    "Cache-Control": "public, max-age=30, stale-while-revalidate=300",
  });
}
