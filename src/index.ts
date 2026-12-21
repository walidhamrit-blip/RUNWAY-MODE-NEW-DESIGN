/**
 * RUNWAY — boutique e-commerce servie par un Cloudflare Worker.
 *
 *  - Pages boutique rendues côté serveur (D1 pour le catalogue/commandes)
 *  - API JSON pour le panier et le checkout (/api/*)
 *  - Visuels stockés dans R2 (/media/*)
 *  - Administration protégée par Cloudflare Access (/admin/*)
 *  - Façade « Try the Look » servie en statique depuis public/
 */

import {
  escapeHtml,
  html,
  json,
  redirect,
  text,
  withHeaders,
  type Env,
  readJson,
  readForm,
  SECURITY_HEADERS,
} from "./lib/http";
import { DEFAULT_SETTINGS, loadSettings, publicSettings, type StoreSettings } from "./lib/settings";
import { catalogForClient, loadCatalog, parseCategory, parseFit } from "./lib/catalog";
import { computeQuote } from "./lib/pricing";
import { parseCartPayload } from "./lib/cart";
import { createOrder, getOrderByNumber, OrderError, validateCustomer } from "./lib/orders";
import { serveMedia } from "./lib/media";
import { handleAdmin } from "./admin";
import { renderHome } from "./pages/home";
import { renderCollectionPage } from "./pages/collection";
import { renderFittingPage } from "./pages/fitting";
import { renderCartPage } from "./pages/cart";
import { renderCheckoutPage, renderOrderPage } from "./pages/checkout";
import { renderProductNotFound, renderProductPage } from "./pages/product";
import { renderErrorPage, renderOrderLookupPage, renderStaticPage, STATIC_PAGES } from "./pages/static";

const ROBOTS_PRIVATE = ["/admin", "/api/", "/cart", "/checkout", "/order/"];

async function settingsOrFallback(env: Env): Promise<StoreSettings> {
  try {
    return await loadSettings(env.DB);
  } catch (error) {
    console.error("settings_load_failed", error);
    return DEFAULT_SETTINGS;
  }
}

function errorPage(status: number, settings: StoreSettings, origin: string): Response {
  return html(renderErrorPage(status, { settings, origin }), { status });
}

function htmlWithStatus(body: string, status: number): Response {
  return html(body, { status });
}

/* ------------------------------------------------------------------ */
/* API JSON                                                            */
/* ------------------------------------------------------------------ */

async function handleApi(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method.toUpperCase();

  if (path === "/api/health" && method === "GET") {
    try {
      await env.DB.prepare("SELECT 1").first();
      return json({ ok: true, db: "up" });
    } catch {
      return json({ ok: false, db: "down" }, { status: 503 });
    }
  }

  if (path === "/api/store" && method === "GET") {
    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    return json({
      settings: publicSettings(settings),
      catalog: catalogForClient(catalog),
    });
  }

  if (path === "/api/quote" && method === "POST") {
    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      return json({ error: "Panier invalide." }, { status: 400 });
    }
    const parsed = parseCartPayload(body);
    if (parsed.error) return json({ error: parsed.error }, { status: 400 });

    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    const quote = computeQuote(catalog, settings, parsed.items);
    const remaining = Math.max(
      0,
      settings.freeShippingThresholdCents - (quote.subtotalCents - quote.discountCents),
    );
    return json({
      ...quote,
      freeShippingRemainingCents: quote.shippingCents > 0 ? remaining : 0,
    });
  }

  if (path === "/api/checkout" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      const parsedBody = await readJson(request);
      body = parsedBody && typeof parsedBody === "object" ? (parsedBody as Record<string, unknown>) : {};
    } catch {
      return json({ error: "Requête invalide." }, { status: 400 });
    }

    const parsedCart = parseCartPayload(body);
    if (parsedCart.error) return json({ error: parsedCart.error }, { status: 400 });

    const customerInput = (body.customer ?? {}) as Record<string, unknown>;
    const { value: customer, errors } = validateCustomer({
      name: String(customerInput.name ?? ""),
      email: String(customerInput.email ?? ""),
      phone: String(customerInput.phone ?? ""),
      line1: String(customerInput.line1 ?? ""),
      line2: String(customerInput.line2 ?? ""),
      postalCode: String(customerInput.postalCode ?? ""),
      city: String(customerInput.city ?? ""),
      country: String(customerInput.country ?? "FR"),
      notes: String(customerInput.notes ?? ""),
    });
    if (Object.keys(errors).length > 0) {
      return json({ error: "Vérifiez les champs du formulaire.", fields: errors }, { status: 400 });
    }

    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    const quote = computeQuote(catalog, settings, parsedCart.items);
    if (quote.issues.length > 0) {
      return json(
        { error: quote.issues[0]?.message ?? "Panier indisponible.", issues: quote.issues },
        { status: 409 },
      );
    }

    try {
      const order = await createOrder({
        env,
        settings,
        quote,
        customer,
        paymentMethod: String(body.paymentMethod ?? ""),
        idempotencyKey: request.headers.get("idempotency-key"),
      });

      if (body.newsletter === true) {
        await env.DB.prepare("INSERT OR IGNORE INTO subscribers (email) VALUES (?)")
          .bind(customer.email.toLowerCase())
          .run()
          .catch(() => undefined);
      }

      return json(
        {
          ok: true,
          order: {
            number: order.number,
            totalCents: order.totalCents,
            currency: order.currency,
            status: order.status,
          },
          redirect: `/order/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.token)}`,
        },
        { status: 201 },
      );
    } catch (error) {
      if (error instanceof OrderError) {
        return json({ error: error.message, fields: error.fieldErrors }, { status: error.status });
      }
      console.error("checkout_failed", error);
      return json({ error: "Commande impossible pour le moment. Réessayez." }, { status: 500 });
    }
  }

  if (path === "/api/newsletter" && method === "POST") {
    let body: unknown;
    try {
      body = await readJson(request, 8 * 1024);
    } catch {
      return json({ error: "Requête invalide." }, { status: 400 });
    }
    const email = String((body as { email?: unknown })?.email ?? "").trim().toLowerCase();
    if (email.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return json({ error: "Adresse e-mail invalide." }, { status: 400 });
    }
    await env.DB.prepare("INSERT OR IGNORE INTO subscribers (email) VALUES (?)").bind(email).run();
    return json({ ok: true });
  }

  return json({ error: "Endpoint introuvable." }, { status: 404 });
}

/* ------------------------------------------------------------------ */
/* Pages boutique                                                      */
/* ------------------------------------------------------------------ */

async function handleOrderLookup(request: Request, env: Env): Promise<Response> {
  let form: FormData;
  try {
    form = await readForm(request, 16 * 1024);
  } catch {
    return redirect("/pages/suivi?error=1", 303);
  }
  const number = String(form.get("number") ?? "").trim().toUpperCase().slice(0, 40);
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 180);
  if (!number || !email) return redirect("/pages/suivi?error=1", 303);

  const order = await getOrderByNumber(env.DB, number);
  if (!order || order.customerEmail.toLowerCase() !== email) {
    return redirect("/pages/suivi?error=1", 303);
  }
  return redirect(`/order/${encodeURIComponent(order.number)}?token=${encodeURIComponent(order.token)}`, 303);
}

async function handleStorefront(request: Request, env: Env, url: URL): Promise<Response> {
  const origin = url.origin;
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (path === "/healthz") {
    return json({ ok: true, service: "runway-store" });
  }

  if (path === "/favicon.ico") {
    return redirect("/assets/favicon.svg", 302);
  }

  if (path === "/" || path === "/index.html") {
    return renderHome(request, env);
  }

  if (path === "/robots.txt") {
    const body = [
      "User-agent: *",
      ...ROBOTS_PRIVATE.map((privatePath) => `Disallow: ${privatePath}`),
      "Allow: /",
      "",
      `Sitemap: ${origin}/sitemap.xml`,
      "",
    ].join("\n");
    return withHeaders(text(body), { "Content-Type": "text/plain; charset=utf-8" });
  }

  if (path === "/sitemap.xml") {
    const catalog = await loadCatalog(env.DB);
    const urls = [
      { loc: `${origin}/`, priority: "1.0" },
      { loc: `${origin}/collections/all`, priority: "0.9" },
      { loc: `${origin}/essayage`, priority: "0.7" },
      ...catalog.products.map((product) => ({
        loc: `${origin}/products/${product.handle}`,
        priority: "0.8",
      })),
      ...Object.keys(STATIC_PAGES).map((slug) => ({
        loc: `${origin}/pages/${slug}`,
        priority: "0.3",
      })),
    ];
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((entry) => `  <url><loc>${escapeHtml(entry.loc)}</loc><priority>${entry.priority}</priority></url>`).join("\n")}
</urlset>`;
    return withHeaders(text(body), {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    });
  }

  if (path === "/collections" || path === "/collections/") {
    return redirect("/collections/all", 301);
  }

  if (path === "/collections/all") {
    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    return html(
      renderCollectionPage({
        catalog,
        settings,
        origin,
        fit: parseFit(url.searchParams.get("coupe")),
        category: parseCategory(url.searchParams.get("categorie")),
      }),
    );
  }

  if (path === "/essayage") {
    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    const audience = url.searchParams.get("mannequin");
    return html(
      renderFittingPage({
        catalog,
        settings,
        origin,
        audience: audience === "femme" ? "femme" : audience === "homme" ? "homme" : undefined,
        fit: parseFit(url.searchParams.get("coupe")) ?? undefined,
      }),
    );
  }

  if (path.startsWith("/products/")) {
    const handle = decodeURIComponent(path.slice("/products/".length)).replace(/\/+$/, "");
    const [settings, catalog] = await Promise.all([loadSettings(env.DB), loadCatalog(env.DB)]);
    const product = catalog.byHandle.get(handle);
    if (!product || product.status !== "active") {
      return htmlWithStatus(renderProductNotFound(settings, origin), 404);
    }
    return html(renderProductPage({ product, catalog, settings, origin }));
  }

  if (path === "/cart") {
    const settings = await loadSettings(env.DB);
    return html(renderCartPage({ settings, origin }));
  }

  if (path === "/checkout") {
    const settings = await loadSettings(env.DB);
    return html(renderCheckoutPage({ settings, origin }));
  }

  if (path === "/order/lookup") {
    if (method === "POST") return handleOrderLookup(request, env);
    return redirect("/pages/suivi", 302);
  }

  if (path.startsWith("/order/")) {
    const number = decodeURIComponent(path.slice("/order/".length)).replace(/\/+$/, "").toUpperCase();
    const settings = await loadSettings(env.DB);
    const order = await getOrderByNumber(env.DB, number);
    const token = url.searchParams.get("token") ?? "";
    if (!order || !token || token !== order.token) {
      return htmlWithStatus(renderErrorPage(404, { settings, origin }), 404);
    }
    return html(renderOrderPage({ settings, origin, order, token }));
  }

  if (path === "/pages/suivi") {
    const settings = await loadSettings(env.DB);
    return html(
      renderOrderLookupPage({
        settings,
        origin,
        error: url.searchParams.get("error") ? "Aucune commande ne correspond à ces informations." : "",
      }),
    );
  }

  if (path.startsWith("/pages/")) {
    const slug = decodeURIComponent(path.slice("/pages/".length)).replace(/\/+$/, "");
    const settings = await loadSettings(env.DB);
    const page = renderStaticPage(slug, { settings, origin });
    if (!page) return htmlWithStatus(renderErrorPage(404, { settings, origin }), 404);
    return html(page);
  }

  // Fichiers statiques (façade historique, CSS, JS…) servis par le binding ASSETS.
  const assetResponse = await env.ASSETS.fetch(request);
  if (assetResponse.status === 404) {
    if (path === "/" || (request.headers.get("accept") ?? "").includes("text/html")) {
      const settings = await settingsOrFallback(env);
      return htmlWithStatus(renderErrorPage(404, { settings, origin }), 404);
    }
    return withHeaders(new Response("Not found", { status: 404 }), SECURITY_HEADERS);
  }
  return assetResponse;
}

/**
 * En développement, la page est affichée dans l'iframe d'aperçu de l'IDE (origine
 * différente de celle du Worker) : on autorise donc l'encadrement uniquement dans
 * ce cas. En production, `X-Frame-Options: DENY` et `frame-ancestors 'none'`
 * restent appliqués (anti-clickjacking).
 */
function forPreview(response: Response, env: Env): Response {
  if (env.ENVIRONMENT !== "development") return response;
  const headers = new Headers(response.headers);
  // L'aperçu de l'IDE encadre la page et passe par un proxy TLS : on retire les
  // en-têtes qui pourraient le bloquer (encadrement, isolation d'origine, HSTS).
  headers.delete("X-Frame-Options");
  headers.delete("Cross-Origin-Opener-Policy");
  headers.delete("Cross-Origin-Resource-Policy");
  headers.delete("Strict-Transport-Security");
  const csp = headers.get("Content-Security-Policy");
  if (csp) {
    headers.set(
      "Content-Security-Policy",
      csp.replace("frame-ancestors 'none'", "frame-ancestors 'self' https:"),
    );
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/* ------------------------------------------------------------------ */
/* Entrée du Worker                                                    */
/* ------------------------------------------------------------------ */

async function route(request: Request, env: Env, url: URL): Promise<Response> {
  const path = url.pathname;
  if (path.startsWith("/api/")) return await handleApi(request, env, url);
  if (path === "/admin" || path.startsWith("/admin/")) return await handleAdmin(request, env);
  if (path.startsWith("/media/")) return await serveMedia(request, env.MEDIA);
  return await handleStorefront(request, env, url);
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      return forPreview(await route(request, env, url), env);
    } catch (error) {
      console.error("unhandled_error", error);
      if (path.startsWith("/api/")) {
        return json({ error: "Erreur serveur." }, { status: 500 });
      }
      const settings = await settingsOrFallback(env);
      return errorPage(500, settings, url.origin);
    }
  },
} satisfies ExportedHandler<Env>;

export { renderErrorPage };
