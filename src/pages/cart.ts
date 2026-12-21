/** Page panier (rendu client à partir de /api/quote). */

import type { StoreSettings } from "../lib/settings";
import { breadcrumb, renderLayout } from "./layout";

export interface CartPageInput {
  settings: StoreSettings;
  origin: string;
}

export function renderCartPage({ settings, origin }: CartPageInput): string {
  const content = `<div class="wrap page" data-cart-page>
    ${breadcrumb([{ href: "/", label: "Accueil" }, { label: "Panier" }])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Panier</p>
        <h1 class="page-title">Votre sélection</h1>
      </div>
    </div>
    <div class="cart-layout">
      <div>
        <div class="cart-lines" data-cart-lines>
          <p class="loading">Chargement de votre panier…</p>
        </div>
        <p class="summary__note" data-free-shipping></p>
        <p class="field__error" data-cart-status role="status" aria-live="polite"></p>
      </div>
      <aside class="summary" data-cart-summary aria-label="Récapitulatif du panier"></aside>
    </div>
    <noscript><p class="alert alert--error">Activez JavaScript pour finaliser votre commande.</p></noscript>
  </div>`;

  return renderLayout({
    settings,
    origin,
    path: "/cart",
    title: `Panier — ${settings.storeName}`,
    description: "Votre panier RUNWAY.",
    content,
    active: "cart",
    robots: "noindex,follow",
    scripts: ["/assets/cart.js"],
  });
}
