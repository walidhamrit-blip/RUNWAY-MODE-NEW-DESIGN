/** Grille boutique /collections/all. */

import { escapeHtml } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { Catalog, Product } from "../lib/catalog";
import { isPurchasable } from "../lib/catalog";
import type { StoreSettings } from "../lib/settings";
import { breadcrumb, renderLayout } from "./layout";

export interface CollectionPageInput {
  catalog: Catalog;
  settings: StoreSettings;
  origin: string;
}

function productCard(product: Product, settings: StoreSettings): string {
  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const available = product.variants.some((variant) => isPurchasable(product, variant, settings.stockTracking));
  const badge = !available
    ? "Épuisé"
    : product.featured
      ? "Sélection"
      : product.compareAtCents && product.compareAtCents > product.priceCents
        ? "Offre"
        : "";
  return `<article class="product-card">
    <a class="product-card__media" href="/products/${escapeHtml(product.handle)}" aria-label="${escapeHtml(product.title)}">
      <img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.imageAlt)}"
           width="${product.imageWidth}" height="${product.imageHeight}" loading="lazy" decoding="async">
      ${badge ? `<span class="product-card__badge">${escapeHtml(badge)}</span>` : ""}
    </a>
    <div class="product-card__info">
      <span class="product-card__vendor">${escapeHtml(product.vendor)}</span>
      <a class="product-card__title" href="/products/${escapeHtml(product.handle)}">${escapeHtml(product.title)}</a>
      <span class="price">
        ${product.compareAtCents && product.compareAtCents > product.priceCents ? `<s>${money(product.compareAtCents)}</s>` : ""}
        ${money(product.priceCents)}
      </span>
    </div>
  </article>`;
}

export function renderCollectionPage({ catalog, settings, origin }: CollectionPageInput): string {
  const products = catalog.products.filter((product) => product.variants.length > 0);
  const content = `<div class="wrap page">
    ${breadcrumb([{ href: "/", label: "Accueil" }, { label: "Boutique" }])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Collection</p>
        <h1 class="page-title">Toutes les pièces</h1>
        <p class="page-intro">Les pièces portées sur le défilé Runway, disponibles à l'unité ou en look complet.</p>
      </div>
      <p class="eyebrow">${products.length} pièce${products.length > 1 ? "s" : ""}</p>
    </div>
    ${
      products.length
        ? `<div class="product-grid">${products.map((product) => productCard(product, settings)).join("")}</div>`
        : `<div class="empty-state"><p>Aucune pièce disponible pour le moment.</p><a class="btn" href="/">Retour au défilé</a></div>`
    }
    <p class="summary__note" style="margin-top:28px">
      Livraison offerte dès ${escapeHtml(formatMoney(settings.freeShippingThresholdCents, settings.currency, settings.locale))} ·
      remise de ${settings.bundleDiscountPercent} % sur un look complet.
    </p>
  </div>`;

  return renderLayout({
    settings,
    origin,
    path: "/collections/all",
    title: `Boutique — ${settings.storeName}`,
    description: "Toutes les pièces de la collection RUNWAY : maille, sweats, hoodies et sneakers.",
    content,
    active: "shop",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${origin.replace(/\/$/, "")}/products/${product.handle}`,
        name: product.title,
      })),
    },
  });
}
