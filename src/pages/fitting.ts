/**
 * Page /essayage — simulateur de tenue.
 *
 * Le principe : le visiteur choisit un mannequin (homme / femme), une coupe
 * (slim / regular / ample), puis un haut, un bas et une paire. Si la combinaison
 * correspond exactement à un look du défilé, on affiche la photo de ce look avec
 * ses pins ; sinon on compose un « board » : silhouette neutre + les trois pièces
 * photographiées, reliées à leurs zones du corps.
 *
 * Le rendu est côté client (public/assets/fitting.js), la page fournit le
 * catalogue et la coquille HTML.
 */

import { escapeHtml } from "../lib/http";
import { formatMoney } from "../lib/money";
import {
  CATEGORY_LABELS,
  FIT_LABELS,
  PRODUCT_CATEGORIES,
  catalogForClient,
  isPurchasable,
  type Catalog,
  type LookAudience,
  type Product,
  type ProductCategory,
} from "../lib/catalog";
import type { StoreSettings } from "../lib/settings";
import { breadcrumb, renderLayout } from "./layout";

export interface FittingPageInput {
  catalog: Catalog;
  settings: StoreSettings;
  origin: string;
  audience?: LookAudience;
  fit?: string;
}

function pickerCard(product: Product, category: ProductCategory, settings: StoreSettings): string {
  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const variants = product.variants.filter((variant) =>
    isPurchasable(product, variant, settings.stockTracking),
  );
  const disabled = variants.length === 0;
  return `<label class="pick${disabled ? " is-disabled" : ""}"
      data-pick
      data-handle="${escapeHtml(product.handle)}"
      data-category="${category}"
      data-fit="${escapeHtml(product.fit)}"
      data-title="${escapeHtml(product.title)}"
      data-image="${escapeHtml(product.imageUrl)}"
      data-price="${product.priceCents}"
      data-variants="${escapeHtml(
        JSON.stringify(
          variants.map((variant) => ({
            id: `v${variant.id}`,
            label: variant.optionValue,
            stock: variant.stock,
          })),
        ),
      )}">
      <input type="radio" name="pick-${category}" value="${escapeHtml(product.handle)}"${disabled ? " disabled" : ""}>
      <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.imageAlt)}"
           width="${product.imageWidth}" height="${product.imageHeight}" loading="lazy" decoding="async">
      <span class="pick__name">${escapeHtml(product.title)}</span>
      <span class="pick__meta">${escapeHtml(FIT_LABELS[product.fit])} · ${money(product.priceCents)}</span>
    </label>`;
}

export function renderFittingPage({ catalog, settings, origin, audience, fit }: FittingPageInput): string {
  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const activeAudience: LookAudience = audience === "femme" ? "femme" : "homme";
  const activeFit = fit && fit in FIT_LABELS ? fit : "";

  const groups = PRODUCT_CATEGORIES.map((category) => {
    const products = catalog.products.filter(
      (product) => product.category === category && product.variants.length > 0,
    );
    return `<fieldset class="fitting__group" data-group="${category}">
      <legend>${CATEGORY_LABELS[category]}</legend>
      <div class="pick-grid">
        ${products.map((product) => pickerCard(product, category, settings)).join("")}
      </div>
    </fieldset>`;
  }).join("");

  const clientCatalog = catalogForClient(catalog);
  const payload = JSON.stringify({
    looks: clientCatalog.looks,
    items: clientCatalog.items,
    settings: {
      currency: settings.currency,
      locale: settings.locale,
      bundleDiscountPercent: settings.bundleDiscountPercent,
      freeShippingThresholdCents: settings.freeShippingThresholdCents,
    },
  })
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");

  const content = `<div class="wrap page">
    ${breadcrumb([
      { href: "/", label: "Accueil" },
      { href: "/collections/all", label: "Boutique" },
      { label: "Essayage" },
    ])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Essayage</p>
        <h1 class="page-title">Composez votre tenue.</h1>
        <p class="page-intro">Choisissez un mannequin, une coupe, puis un haut, un bas et une paire.
          Le rendu se met à jour à chaque choix — et si votre combinaison est un look du défilé,
          c'est la photo du défilé qui s'affiche.</p>
      </div>
      <p class="eyebrow">${catalog.products.length} pièces</p>
    </div>

    <div class="fitting" data-fitting data-audience="${activeAudience}" data-fit="${escapeHtml(activeFit)}">
      <div class="fitting__controls">
        <fieldset class="fitting__group fitting__group--inline">
          <legend>Mannequin</legend>
          <div class="chips">
            ${(["homme", "femme"] as LookAudience[])
              .map(
                (value) => `<label class="chip">
                <input type="radio" name="audience" value="${value}"${value === activeAudience ? " checked" : ""}>
                <span>${value === "homme" ? "Homme" : "Femme"}</span>
              </label>`,
              )
              .join("")}
          </div>
        </fieldset>

        <fieldset class="fitting__group fitting__group--inline">
          <legend>Coupe</legend>
          <div class="chips">
            <label class="chip">
              <input type="radio" name="fit" value=""${activeFit === "" ? " checked" : ""}>
              <span>Toutes</span>
            </label>
            ${Object.entries(FIT_LABELS)
              .map(
                ([value, label]) => `<label class="chip">
                <input type="radio" name="fit" value="${value}"${activeFit === value ? " checked" : ""}>
                <span>${label}</span>
              </label>`,
              )
              .join("")}
          </div>
        </fieldset>

        ${groups}
      </div>

      <aside class="fitting__preview">
        <div class="board" data-board>
          <img class="board__look" data-board-look alt="" hidden>
          <svg class="board__figure" data-board-figure viewBox="0 0 200 356" aria-hidden="true">
            <circle cx="100" cy="52" r="25"></circle>
            <path d="M100 78c-26 0-40 18-42 42l-3 74c-1 15 15 18 19 4l7-30 3 92 52 0 3-92 7 30c4 14 20 11 19-4l-3-74c-2-24-16-42-42-42z"></path>
          </svg>
          <div class="board__slots" data-board-slots>
            <span class="board__slot" data-slot="haut"></span>
            <span class="board__slot" data-slot="bas"></span>
            <span class="board__slot" data-slot="chaussure"></span>
          </div>
        </div>
        <p class="board__caption" data-board-caption>Choisissez un haut, un bas et une paire.</p>

        <ul class="board__lines" data-board-lines></ul>

        <dl class="summary__rows" data-board-summary hidden>
          <div class="summary__row"><dt>Sous-total</dt><dd data-board-subtotal></dd></div>
          <div class="summary__row summary__row--muted" data-board-bundle-row hidden>
            <dt>Remise look complet (−${settings.bundleDiscountPercent} %)</dt><dd data-board-bundle></dd>
          </div>
          <div class="summary__total"><dt>Total</dt><dd data-board-total></dd></div>
        </dl>

        <button class="btn btn--block" type="button" data-board-add disabled>Ajouter la tenue au panier</button>
        <p class="summary__note">Livraison offerte dès ${escapeHtml(
          money(settings.freeShippingThresholdCents),
        )} · retours sous 30 jours.</p>
      </aside>
    </div>
  </div>
  <script>window.__RUNWAY_FITTING__=${payload};</script>`;

  return renderLayout({
    settings,
    origin,
    path: "/essayage",
    title: `Essayage — composez votre tenue · ${settings.storeName}`,
    description:
      "Composez votre tenue pièce par pièce : mannequin homme ou femme, coupe ajustée, regular ou ample, haut, bas et chaussures du défilé RUNWAY.",
    content,
    active: "fitting",
    scripts: ["/assets/fitting.js"],
  });
}
