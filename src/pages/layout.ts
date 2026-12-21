/** Gabarit HTML commun aux pages boutique. */

import { escapeHtml } from "../lib/http";
import type { StoreSettings } from "../lib/settings";
import { formatMoney } from "../lib/money";

export type NavKey = "home" | "shop" | "fitting" | "cart" | "checkout" | "looks";

export interface LayoutInput {
  settings: StoreSettings;
  origin: string;
  path: string;
  title: string;
  description: string;
  content: string;
  active?: NavKey;
  bodyClass?: string;
  scripts?: string[];
  jsonLd?: unknown;
  robots?: string;
}

export function absoluteUrl(origin: string, path: string): string {
  return `${origin.replace(/\/$/, "")}${path}`;
}

export function renderLayout(input: LayoutInput): string {
  const { settings, origin, path, title, description, content } = input;
  const canonical = absoluteUrl(origin, path);
  const navItem = (key: NavKey, href: string, label: string): string => {
    const current = input.active === key ? ' aria-current="page"' : "";
    return `<a href="${href}"${current}>${label}</a>`;
  };
  const scripts = (input.scripts ?? [])
    .map((src) => `<script src="${escapeHtml(src)}" defer></script>`)
    .join("");
  const jsonLd = input.jsonLd
    ? `<script type="application/ld+json">${JSON.stringify(input.jsonLd).replace(/</g, "\\u003c")}</script>`
    : "";
  const year = new Date().getUTCFullYear();

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#ffffff">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="robots" content="${escapeHtml(input.robots ?? "index,follow")}">
  <link rel="canonical" href="${escapeHtml(canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escapeHtml(settings.storeName)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(canonical)}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/shop.css">
  ${jsonLd}
</head>
<body${input.bodyClass ? ` class="${escapeHtml(input.bodyClass)}"` : ""}>
  <a class="sr-only" href="#main">Aller au contenu</a>
  <div class="announcement">${escapeHtml(settings.announcement)}</div>
  <header class="site-head">
    <div class="site-head__inner">
      <button class="menu-toggle" type="button" data-menu-toggle aria-label="Ouvrir le menu" aria-expanded="false">
        <svg width="22" height="16" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M1 1h20M1 8h20M1 15h20"/></svg>
      </button>
      <a class="brand" href="/" aria-label="${escapeHtml(settings.storeName)} — accueil">${escapeHtml(settings.storeName)}</a>
      <nav class="site-nav" aria-label="Navigation principale" data-site-nav>
        ${navItem("home", "/", "Défilé")}
        ${navItem("shop", "/collections/all", "Boutique")}
        ${navItem("fitting", "/essayage", "Essayage")}
        ${navItem("looks", "/#looks", "Les looks")}
        ${navItem("cart", "/cart", "Panier")}
      </nav>
      <div class="site-tools">
        <a class="bag-link" href="/cart" aria-label="Panier">
          <svg viewBox="0 0 24 26" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M4 8h16l1 16H3L4 8zM8 8V6a4 4 0 0 1 8 0v2"/></svg>
          <span class="bag-count" data-cart-count>0</span>
        </a>
      </div>
    </div>
  </header>

  <main id="main">
    ${content}
  </main>

  <footer class="site-foot">
    <div class="wrap">
      <div class="foot-grid">
        <div>
          <p class="foot-title">${escapeHtml(settings.storeName)}</p>
          <p class="page-intro" style="font-size:13px;margin-top:0">${escapeHtml(settings.tagline)}</p>
          <form class="newsletter" data-newsletter novalidate>
            <input type="email" name="email" placeholder="Votre e-mail" aria-label="Votre e-mail" autocomplete="email" required>
            <button class="btn btn--small" type="submit">Je m'inscris</button>
          </form>
          <p class="newsletter__msg" data-newsletter-msg role="status" aria-live="polite"></p>
        </div>
        <div>
          <p class="foot-title">Boutique</p>
          <div class="foot-links">
            <a href="/collections/all">Toutes les pièces</a>
            <a href="/essayage">Essayage — composer sa tenue</a>
            <a href="/#looks">Les looks du défilé</a>
            <a href="/cart">Mon panier</a>
            <a href="/pages/livraison">Livraison</a>
          </div>
        </div>
        <div>
          <p class="foot-title">Aide</p>
          <div class="foot-links">
            <a href="/pages/retours">Retours &amp; échanges</a>
            <a href="/pages/guide-des-tailles">Guide des tailles</a>
            <a href="/pages/contact">Contact</a>
            <a href="mailto:${escapeHtml(settings.supportEmail)}">${escapeHtml(settings.supportEmail)}</a>
          </div>
        </div>
        <div>
          <p class="foot-title">Informations</p>
          <div class="foot-links">
            <a href="/pages/mentions-legales">Mentions légales</a>
            <a href="/pages/cgv">CGV</a>
            <a href="/pages/confidentialite">Confidentialité</a>
          </div>
        </div>
      </div>
      <div class="foot-bottom">
        <span>© ${year} ${escapeHtml(settings.legalCompany || settings.storeName)} — Tous droits réservés.</span>
        <span>Paiement : ${escapeHtml(
          [settings.paymentBank ? "virement" : "", settings.paymentCod ? "à la livraison" : ""]
            .filter(Boolean)
            .join(" · ") || "à confirmer",
        )} — Livraison offerte dès ${escapeHtml(
          formatMoney(settings.freeShippingThresholdCents, settings.currency, settings.locale),
        )}</span>
      </div>
    </div>
  </footer>

  <script src="/assets/store.js" defer></script>
  ${scripts}
</body>
</html>`;
}

export function breadcrumb(items: { href?: string; label: string }[]): string {
  const parts = items.map((item, index) => {
    const label = escapeHtml(item.label);
    const element = item.href ? `<a href="${escapeHtml(item.href)}">${label}</a>` : `<span>${label}</span>`;
    return index === 0 ? element : `<span aria-hidden="true">/</span>${element}`;
  });
  return `<nav class="breadcrumb" aria-label="Fil d'Ariane">${parts.join("")}</nav>`;
}
