/** Administration : réglages de la boutique. */

import { escapeHtml, html, readForm, type Env } from "../lib/http";
import { parseMoneyToCents } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import { saveSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import { adminHeader, flash, renderAdminLayout } from "./layout";
import { adminRedirect, formBool, formInt, formStr } from "./common";

function shell(env: Env, settings: StoreSettings, identity: AdminIdentity, content: string): string {
  return renderAdminLayout({
    settings,
    title: "Réglages",
    active: "settings",
    content,
    email: identity.email,
    devMode: identity.mode === "development",
    accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
  });
}

export async function settingsPage(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const money = (cents: number) => (cents / 100).toFixed(2);
  const content = `${adminHeader("Réglages", "Devise, livraison, paiement et identité de la boutique")}
    ${flash(url)}
    <form method="post" action="/admin/settings" class="admin-form">
      <div class="card">
        <h2>Identité</h2>
        <div class="field-row">
          <div class="field"><label for="storeName">Nom de la boutique</label><input id="storeName" name="storeName" value="${escapeHtml(settings.storeName)}" maxlength="80"></div>
          <div class="field"><label for="supportEmail">E-mail de contact</label><input id="supportEmail" name="supportEmail" type="email" value="${escapeHtml(settings.supportEmail)}" maxlength="180"></div>
        </div>
        <div class="field"><label for="tagline">Accroche</label><input id="tagline" name="tagline" value="${escapeHtml(settings.tagline)}" maxlength="160"></div>
        <div class="field"><label for="announcement">Bandeau d'annonce</label><input id="announcement" name="announcement" value="${escapeHtml(settings.announcement)}" maxlength="200"></div>
        <div class="field"><label for="instagram">URL Instagram (optionnel)</label><input id="instagram" name="instagram" value="${escapeHtml(settings.instagram)}" maxlength="300"></div>
      </div>

      <div class="card">
        <h2>Devise &amp; format</h2>
        <div class="field-row">
          <div class="field"><label for="currency">Devise ISO (EUR, USD, LYD…)</label><input id="currency" name="currency" value="${escapeHtml(settings.currency)}" maxlength="3" required></div>
          <div class="field"><label for="locale">Locale d'affichage</label><input id="locale" name="locale" value="${escapeHtml(settings.locale)}" maxlength="10" required></div>
        </div>
        <p class="summary__note">Les prix sont stockés en centimes. Changer la devise ne convertit pas les prix existants.</p>
      </div>

      <div class="card">
        <h2>Livraison &amp; remises</h2>
        <div class="field-row">
          <div class="field"><label for="shippingFlat">Frais de port</label><input id="shippingFlat" name="shippingFlat" value="${money(settings.shippingFlatCents)}" inputmode="decimal"></div>
          <div class="field"><label for="freeShipping">Livraison offerte dès</label><input id="freeShipping" name="freeShipping" value="${money(settings.freeShippingThresholdCents)}" inputmode="decimal"></div>
        </div>
        <div class="field-row">
          <div class="field"><label for="bundleDiscount">Remise look complet (%)</label><input id="bundleDiscount" name="bundleDiscount" type="number" min="0" max="50" value="${settings.bundleDiscountPercent}"></div>
          <div class="field"><label for="stockTracking">Suivi du stock</label>
            <select id="stockTracking" name="stockTracking">
              <option value="1"${settings.stockTracking ? " selected" : ""}>Activé</option>
              <option value="0"${settings.stockTracking ? "" : " selected"}>Désactivé</option>
            </select>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>Paiement</h2>
        <div class="field-row">
          <div class="field"><label for="paymentBank">Virement bancaire</label>
            <select id="paymentBank" name="paymentBank"><option value="1"${settings.paymentBank ? " selected" : ""}>Activé</option><option value="0"${settings.paymentBank ? "" : " selected"}>Désactivé</option></select>
          </div>
          <div class="field"><label for="paymentCod">Paiement à la livraison</label>
            <select id="paymentCod" name="paymentCod"><option value="1"${settings.paymentCod ? " selected" : ""}>Activé</option><option value="0"${settings.paymentCod ? "" : " selected"}>Désactivé</option></select>
          </div>
        </div>
        <div class="field"><label for="paymentBankDetails">Instructions de virement</label><textarea id="paymentBankDetails" name="paymentBankDetails" rows="3" maxlength="600">${escapeHtml(settings.paymentBankDetails)}</textarea></div>
        <p class="summary__note">Aucune donnée bancaire n'est collectée. Pour un paiement par carte, branchez un prestataire (Stripe, SumUp…) puis ajoutez son mode dans src/lib/settings.ts.</p>
      </div>

      <div class="card">
        <h2>Mentions légales</h2>
        <div class="field-row">
          <div class="field"><label for="legalCompany">Raison sociale</label><input id="legalCompany" name="legalCompany" value="${escapeHtml(settings.legalCompany)}" maxlength="160"></div>
          <div class="field"><label for="legalAddress">Adresse</label><input id="legalAddress" name="legalAddress" value="${escapeHtml(settings.legalAddress)}" maxlength="240"></div>
        </div>
      </div>

      <div class="admin-actions"><button class="btn btn--primary" type="submit">Enregistrer les réglages</button></div>
    </form>`;

  return html(shell(env, settings, identity, content));
}

export async function settingsUpdate(request: Request, env: Env): Promise<Response> {
  const form = await readForm(request);
  const shippingFlatCents = parseMoneyToCents(formStr(form, "shippingFlat", "0", 40));
  const freeShippingThresholdCents = parseMoneyToCents(formStr(form, "freeShipping", "0", 40));
  if (shippingFlatCents === null || freeShippingThresholdCents === null) {
    return adminRedirect("/admin/settings", { error: "Montants de livraison invalides." });
  }

  const currency = formStr(form, "currency", "EUR", 3).toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return adminRedirect("/admin/settings", { error: "Devise ISO invalide (ex. EUR)." });
  }

  await saveSettings(env.DB, {
    storeName: formStr(form, "storeName", "RUNWAY", 80),
    tagline: formStr(form, "tagline", "", 160),
    announcement: formStr(form, "announcement", "", 200),
    currency,
    locale: formStr(form, "locale", "fr-FR", 10),
    shippingFlatCents,
    freeShippingThresholdCents,
    bundleDiscountPercent: formInt(form, "bundleDiscount", 10, 0, 50),
    paymentBank: formBool(form, "paymentBank"),
    paymentCod: formBool(form, "paymentCod"),
    paymentBankDetails: formStr(form, "paymentBankDetails", "", 600),
    supportEmail: formStr(form, "supportEmail", "bonjour@runway.store", 180),
    instagram: formStr(form, "instagram", "", 300),
    legalCompany: formStr(form, "legalCompany", "", 160),
    legalAddress: formStr(form, "legalAddress", "", 240),
    stockTracking: formBool(form, "stockTracking"),
  });

  return adminRedirect("/admin/settings", { ok: "Réglages enregistrés." });
}

