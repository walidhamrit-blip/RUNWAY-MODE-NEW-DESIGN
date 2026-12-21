/** Page de commande (checkout) — formulaire + récapitulatif serveur. */

import { escapeHtml } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import { paymentMethods } from "../lib/settings";
import { breadcrumb, renderLayout } from "./layout";

export interface CheckoutPageInput {
  settings: StoreSettings;
  origin: string;
  error?: string;
}

export const COUNTRIES: { code: string; label: string }[] = [
  { code: "FR", label: "France" },
  { code: "BE", label: "Belgique" },
  { code: "CH", label: "Suisse" },
  { code: "LU", label: "Luxembourg" },
  { code: "MC", label: "Monaco" },
  { code: "CA", label: "Canada" },
  { code: "LY", label: "Libye" },
  { code: "TN", label: "Tunisie" },
  { code: "MA", label: "Maroc" },
  { code: "DZ", label: "Algérie" },
  { code: "AE", label: "Émirats arabes unis" },
  { code: "GB", label: "Royaume-Uni" },
];

export function renderCheckoutPage({ settings, origin, error }: CheckoutPageInput): string {
  const methods = paymentMethods(settings);
  const methodHtml = methods
    .map(
      (method, index) => `<label class="pay-option">
        <input type="radio" name="paymentMethod" value="${escapeHtml(method.id)}"${index === 0 ? " checked" : ""} required>
        <span>${escapeHtml(method.label)}<small>${escapeHtml(method.note)}</small></span>
      </label>`,
    )
    .join("");

  const content = `<div class="wrap page" data-checkout-page>
    ${breadcrumb([{ href: "/", label: "Accueil" }, { href: "/cart", label: "Panier" }, { label: "Commande" }])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Commande</p>
        <h1 class="page-title">Finaliser</h1>
      </div>
      <p class="eyebrow">Paiement sécurisé · aucune donnée bancaire stockée</p>
    </div>

    <div class="checkout-layout">
      <form class="checkout-form" data-checkout-form novalidate>
        <div class="alert alert--error" data-checkout-alert hidden>${escapeHtml(error ?? "")}</div>

        <div class="card" style="padding:22px;border:1px solid var(--line);margin-bottom:18px">
          <h2 style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:16px">Coordonnées</h2>
          <div class="field">
            <label for="co-name">Nom complet</label>
            <input id="co-name" name="name" type="text" autocomplete="name" required maxlength="120">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="co-email">E-mail</label>
              <input id="co-email" name="email" type="email" autocomplete="email" required maxlength="180">
            </div>
            <div class="field">
              <label for="co-phone">Téléphone (optionnel)</label>
              <input id="co-phone" name="phone" type="tel" autocomplete="tel" maxlength="40">
            </div>
          </div>
          <label class="pay-option" style="border:0;padding:0;font-size:12px;color:var(--muted)">
            <input type="checkbox" name="newsletter" value="on">
            <span>Recevoir les prochaines sorties RUNWAY (optionnel).</span>
          </label>
        </div>

        <div class="card" style="padding:22px;border:1px solid var(--line);margin-bottom:18px">
          <h2 style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:16px">Livraison</h2>
          <div class="field">
            <label for="co-line1">Adresse</label>
            <input id="co-line1" name="line1" type="text" autocomplete="address-line1" required maxlength="160">
          </div>
          <div class="field">
            <label for="co-line2">Complément (optionnel)</label>
            <input id="co-line2" name="line2" type="text" autocomplete="address-line2" maxlength="160">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="co-postal">Code postal</label>
              <input id="co-postal" name="postalCode" type="text" autocomplete="postal-code" required maxlength="20">
            </div>
            <div class="field">
              <label for="co-city">Ville</label>
              <input id="co-city" name="city" type="text" autocomplete="address-level2" required maxlength="100">
            </div>
          </div>
          <div class="field">
            <label for="co-country">Pays</label>
            <select id="co-country" name="country" autocomplete="country" required>
              ${COUNTRIES.map((country) => `<option value="${country.code}"${country.code === "FR" ? " selected" : ""}>${escapeHtml(country.label)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="co-notes">Instructions de livraison (optionnel)</label>
            <textarea id="co-notes" name="notes" maxlength="1000"></textarea>
          </div>
        </div>

        <div class="card" style="padding:22px;border:1px solid var(--line);margin-bottom:18px">
          <h2 style="font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--muted);margin-bottom:16px">Paiement</h2>
          <div class="pay-options">${methodHtml}</div>
          <p class="summary__note" style="margin-top:0">En validant, vous acceptez les <a href="/pages/cgv">CGV</a> et la <a href="/pages/confidentialite">politique de confidentialité</a>.</p>
        </div>

        <div class="checkout-actions">
          <button class="btn btn--primary btn--block" type="submit" data-checkout-submit>Confirmer la commande</button>
          <a class="link-quiet" href="/cart" style="text-align:center">Retour au panier</a>
        </div>
      </form>

      <aside class="summary" data-checkout-summary aria-label="Récapitulatif de la commande">
        <p class="loading">Chargement…</p>
      </aside>
    </div>
    <noscript><p class="alert alert--error">Activez JavaScript pour finaliser votre commande.</p></noscript>
  </div>`;

  return renderLayout({
    settings,
    origin,
    path: "/checkout",
    title: `Commande — ${settings.storeName}`,
    description: "Finalisez votre commande RUNWAY.",
    content,
    active: "checkout",
    robots: "noindex,nofollow",
    scripts: ["/assets/checkout.js"],
  });
}

export interface ConfirmationInput {
  settings: StoreSettings;
  origin: string;
  order: {
    number: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    customerName: string;
    customerEmail: string;
    shippingLine1: string;
    shippingLine2: string | null;
    shippingPostal: string;
    shippingCity: string;
    shippingCountry: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    totalCents: number;
    currency: string;
    createdAt: string;
    items: {
      title: string;
      variantTitle: string | null;
      quantity: number;
      lineTotalCents: number;
      handle: string | null;
      imageUrl: string | null;
    }[];
  };
  token: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente de paiement",
  paid: "Payée",
  fulfilled: "Expédiée",
  cancelled: "Annulée",
  refunded: "Remboursée",
};

export function renderOrderPage({ settings, origin, order, token }: ConfirmationInput): string {
  const money = (cents: number) => formatMoney(cents, order.currency, settings.locale);
  const statusLabel = STATUS_LABELS[order.status] ?? order.status;
  const paymentNote =
    order.paymentMethod === "bank"
      ? `Merci d'envoyer votre virement en indiquant la référence <strong>${escapeHtml(order.number)}</strong>. ${escapeHtml(settings.paymentBankDetails)}`
      : order.paymentMethod === "cod"
        ? "Vous réglerez votre commande au transporteur à la réception du colis."
        : "Nous revenons vers vous pour finaliser le paiement.";

  const itemsHtml = order.items
    .map(
      (item) => `<div class="order-line">
        <span>${escapeHtml(item.title)}${item.variantTitle ? ` · ${escapeHtml(item.variantTitle)}` : ""} × ${item.quantity}</span>
        <span>${money(item.lineTotalCents)}</span>
      </div>`,
    )
    .join("");

  const content = `<div class="wrap page">
    <div class="confirm">
      <span class="confirm__badge">Commande confirmée</span>
      <h1 class="page-title">Merci ${escapeHtml(order.customerName.split(" ")[0] ?? "")}.</h1>
      <p class="page-intro" style="margin-left:auto;margin-right:auto">
        Votre commande <strong>${escapeHtml(order.number)}</strong> est enregistrée. Un récapitulatif est conservé sur cette page.
      </p>

      <div class="order-card">
        <div class="order-card__head">
          <div>
            <p class="eyebrow">Commande</p>
            <strong>${escapeHtml(order.number)}</strong>
          </div>
          <div>
            <p class="eyebrow">Statut</p>
            <strong>${escapeHtml(statusLabel)}</strong>
          </div>
          <div>
            <p class="eyebrow">Total</p>
            <strong>${money(order.totalCents)}</strong>
          </div>
        </div>
        <div class="order-card__body">
          ${itemsHtml}
          <div class="order-totals">
            <div class="order-line"><span>Sous-total</span><span>${money(order.subtotalCents)}</span></div>
            ${order.discountCents > 0 ? `<div class="order-line"><span>Remise look complet</span><span>−${money(order.discountCents)}</span></div>` : ""}
            <div class="order-line"><span>Livraison</span><span>${order.shippingCents === 0 ? "Offerte" : money(order.shippingCents)}</span></div>
            <div class="order-line"><strong>Total</strong><strong>${money(order.totalCents)}</strong></div>
          </div>
        </div>
      </div>

      <div class="order-meta">
        <div>
          <h2>Livraison</h2>
          <p>${escapeHtml(order.customerName)}<br>
          ${escapeHtml(order.shippingLine1)}${order.shippingLine2 ? `<br>${escapeHtml(order.shippingLine2)}` : ""}<br>
          ${escapeHtml(order.shippingPostal)} ${escapeHtml(order.shippingCity)}<br>
          ${escapeHtml(order.shippingCountry)}</p>
        </div>
        <div>
          <h2>Paiement</h2>
          <p>${paymentNote}</p>
        </div>
      </div>

      <p class="summary__note" style="margin-top:26px">
        Conservez ce lien : <span class="mono">/order/${escapeHtml(order.number)}?token=${escapeHtml(token)}</span><br>
        Une question ? <a href="mailto:${escapeHtml(settings.supportEmail)}">${escapeHtml(settings.supportEmail)}</a>
      </p>
      <p class="summary__cta" style="display:flex;gap:12px;justify-content:center;margin-top:24px">
        <a class="btn" href="/collections/all">Continuer mes achats</a>
      </p>
    </div>
  </div>`;

  return renderLayout({
    settings,
    origin,
    path: `/order/${order.number}`,
    title: `Commande ${order.number} — ${settings.storeName}`,
    description: "Confirmation de commande.",
    content,
    active: "shop",
    robots: "noindex,nofollow",
  });
}
