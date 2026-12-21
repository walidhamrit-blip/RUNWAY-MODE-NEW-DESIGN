/** Fiche produit rendue côté Worker à partir de D1. */

import { escapeHtml } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { Catalog, Product } from "../lib/catalog";
import { isPurchasable, productForPage } from "../lib/catalog";
import type { StoreSettings } from "../lib/settings";
import { absoluteUrl, breadcrumb, renderLayout } from "./layout";

export interface ProductPageInput {
  product: Product;
  catalog: Catalog;
  settings: StoreSettings;
  origin: string;
}

export function renderProductPage({ product, catalog, settings, origin }: ProductPageInput): string {
  const model = productForPage(product, settings.stockTracking);
  const firstAvailable = model.variants.find((variant) => variant.available);
  const anyAvailable = Boolean(firstAvailable);
  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const looks = catalog.looks.filter((look) => look.productHandles.includes(product.handle));
  const imageUrl = product.imageUrl.startsWith("http") ? product.imageUrl : absoluteUrl(origin, product.imageUrl);

  const variantsHtml = model.variants
    .map((variant) => {
      const checked = firstAvailable && firstAvailable.id === variant.id ? " checked" : "";
      const disabled = variant.available ? "" : " disabled";
      const label = variant.available ? variant.title : `${variant.title} — épuisé`;
      return `<label class="size-pill"><input type="radio" name="variant" value="${escapeHtml(variant.id)}"${checked}${disabled} aria-label="${escapeHtml(label)}"><span>${escapeHtml(variant.title)}</span></label>`;
    })
    .join("");

  const looksHtml = looks.length
    ? `<section class="look-strip" id="looks">
        <h2 class="eyebrow">Porté dans</h2>
        <div class="look-strip__list">
          ${looks
            .map(
              (look) => `<a class="look-card" href="/#looks">
                <img src="${escapeHtml(look.imageUrl)}" alt="${escapeHtml(look.name)}" loading="lazy" width="56" height="88">
                <span>${escapeHtml(look.name)}<small>${escapeHtml(look.description)}</small></span>
              </a>`,
            )
            .join("")}
        </div>
      </section>`
    : "";

  const detailsHtml = product.details.length
    ? `<div class="pdp__section"><h2>Détails</h2><ul class="pdp__details">${product.details
        .map((detail) => `<li>${escapeHtml(detail)}</li>`)
        .join("")}</ul></div>`
    : "";

  const content = `<div class="wrap page">
    ${breadcrumb([
      { href: "/", label: "Accueil" },
      { href: "/collections/all", label: "Boutique" },
      { label: product.title },
    ])}
    <div class="pdp" data-pdp>
      <div class="pdp__media">
        <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.imageAlt)}"
             width="${product.imageWidth}" height="${product.imageHeight}" loading="eager" fetchpriority="high">
      </div>
      <div class="pdp__info">
        <p class="pdp__vendor">${escapeHtml(product.vendor)}${product.subtitle ? ` · ${escapeHtml(product.subtitle)}` : ""}</p>
        <h1 class="pdp__title">${escapeHtml(product.title)}</h1>
        <div class="pdp__price price price--lg">
          ${product.compareAtCents && product.compareAtCents > product.priceCents ? `<s>${money(product.compareAtCents)}</s>` : ""}
          <span>${money(product.priceCents)}</span>
        </div>

        <div class="option-group">
          <div class="option-group__head">
            <span class="option-group__name">${escapeHtml(product.optionName)}</span>
            <span class="eyebrow" data-selected-label></span>
          </div>
          <div class="size-list">${variantsHtml}</div>
          <p class="pdp__note" style="margin-top:10px" data-stock-note>${anyAvailable ? "" : "Produit épuisé."}</p>
        </div>

        <div class="pdp__buy">
          <div class="qty" role="group" aria-label="Quantité">
            <button type="button" data-qty-step="-1" aria-label="Diminuer">−</button>
            <input type="number" inputmode="numeric" min="1" max="20" value="1" data-qty-input aria-label="Quantité">
            <button type="button" data-qty-step="1" aria-label="Augmenter">+</button>
          </div>
          <button class="btn btn--primary" type="button" data-add-to-cart${anyAvailable ? "" : " disabled"}>Ajouter au panier</button>
        </div>
        <p class="pdp__note">
          <span>Livraison offerte dès ${money(settings.freeShippingThresholdCents)} · retours 30 jours.</span>
          <span>Remise de ${settings.bundleDiscountPercent} % dès que les 3 pièces d'un look sont réunies.</span>
        </p>

        <div class="pdp__section">
          <h2>Description</h2>
          <p>${escapeHtml(product.description)}</p>
        </div>
        ${detailsHtml}
        <div class="pdp__section">
          <h2>Livraison &amp; retours</h2>
          <p class="pdp__note" style="margin:0">
            Expédition sous 24 h ouvrées. Livraison offerte dès ${money(settings.freeShippingThresholdCents)} d'achat,
            sinon ${money(settings.shippingFlatCents)}. <a class="link-quiet" href="/pages/retours">Politique de retours</a>.
          </p>
        </div>
      </div>
    </div>
    ${looksHtml}
  </div>
  <script type="application/json" data-pdp-variants>${JSON.stringify(model.variants).replace(/</g, "\\u003c")}</script>`;

  return renderLayout({
    settings,
    origin,
    path: `/products/${product.handle}`,
    title: product.seoTitle || `${product.title} — ${settings.storeName}`,
    description: product.seoDescription || product.description.slice(0, 160),
    content,
    active: "shop",
    scripts: ["/assets/product.js"],
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.title,
      description: product.description,
      image: [imageUrl],
      brand: { "@type": "Brand", name: product.vendor || settings.storeName },
      sku: model.variants[0]?.id ? String(product.id) : undefined,
      offers: {
        "@type": "Offer",
        url: absoluteUrl(origin, `/products/${product.handle}`),
        priceCurrency: settings.currency,
        price: (product.priceCents / 100).toFixed(2),
        availability: anyAvailable ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        itemCondition: "https://schema.org/NewCondition",
      },
    },
  });
}

export function renderProductNotFound(settings: StoreSettings, origin: string): string {
  return renderLayout({
    settings,
    origin,
    path: "/products",
    title: `Pièce introuvable — ${settings.storeName}`,
    description: "Cette pièce n'est plus disponible.",
    robots: "noindex,follow",
    content: `<div class="wrap page">
      <div class="empty-state">
        <h1 class="page-title">Pièce introuvable</h1>
        <p>Ce produit n'existe plus ou a été retiré de la boutique.</p>
        <a class="btn" href="/collections/all">Voir la collection</a>
      </div>
    </div>`,
  });
}

export { isPurchasable };
