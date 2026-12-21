/** Administration : commandes. */

import { escapeHtml, html, readForm, type Env } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import {
  getOrderById,
  listOrders,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  updateOrderStatus,
  type OrderStatus,
  type PaymentStatus,
} from "../lib/orders";
import { adminHeader, flash, renderAdminLayout } from "./layout";
import { adminRedirect } from "./common";

function shell(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  title: string,
  content: string,
  active: "orders" | "dashboard" = "orders",
): string {
  return renderAdminLayout({
    settings,
    title,
    active,
    content,
    email: identity.email,
    devMode: identity.mode === "development",
    accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
  });
}

function statusTag(status: string): string {
  const map: Record<string, string> = {
    pending: `<span class="tag tag--warn">En attente</span>`,
    paid: `<span class="tag tag--ok">Payée</span>`,
    fulfilled: `<span class="tag tag--ok">Expédiée</span>`,
    cancelled: `<span class="tag tag--off">Annulée</span>`,
    refunded: `<span class="tag tag--off">Remboursée</span>`,
  };
  return map[status] ?? `<span class="tag">${escapeHtml(status)}</span>`;
}

export async function ordersIndex(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const filter = url.searchParams.get("status") ?? "all";
  const orders = await listOrders(env.DB, { status: filter, limit: 100 });
  const money = (cents: number, currency: string) => formatMoney(cents, currency, settings.locale);

  const rows = orders
    .map(
      (order) => `<tr>
        <td><a href="/admin/orders/${escapeHtml(order.id)}"><strong>${escapeHtml(order.number)}</strong></a><br>
          <span class="mono">${escapeHtml(order.createdAt)}</span></td>
        <td>${escapeHtml(order.customerName)}<br><span class="mono">${escapeHtml(order.customerEmail)}</span></td>
        <td>${order.itemCount}</td>
        <td>${money(order.totalCents, order.currency)}</td>
        <td>${statusTag(order.status)}</td>
        <td>${order.paymentStatus === "paid" ? `<span class="tag tag--ok">Réglée</span>` : `<span class="tag tag--warn">Non réglée</span>`}</td>
        <td><a class="btn btn--small" href="/admin/orders/${escapeHtml(order.id)}">Ouvrir</a></td>
      </tr>`,
    )
    .join("");

  const filters = `<div class="admin-actions">
    ${["all", ...ORDER_STATUSES.map((status) => status.id)]
      .map(
        (status) =>
          `<a class="btn btn--small" href="/admin/orders?status=${status}"${filter === status ? ' style="background:#151413;color:#fff"' : ""}>${status === "all" ? "Toutes" : escapeHtml(ORDER_STATUSES.find((item) => item.id === status)?.label ?? status)}</a>`,
      )
      .join("")}
  </div>`;

  const content = `${adminHeader("Commandes", "Suivi des ventes enregistrées dans D1", filters)}
    ${flash(url)}
    <div class="card card--flush table-wrap">
      <table class="data">
        <thead><tr><th>Commande</th><th>Client</th><th>Articles</th><th>Total</th><th>Statut</th><th>Paiement</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="7">Aucune commande pour ce filtre.</td></tr>`}</tbody>
      </table>
    </div>`;

  return html(shell(env, settings, identity, "Commandes", content));
}

export async function orderDetail(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  id: string,
  url: URL,
): Promise<Response> {
  const order = await getOrderById(env.DB, id);
  if (!order) return adminRedirect("/admin/orders", { error: "Commande introuvable." });
  const money = (cents: number) => formatMoney(cents, order.currency, settings.locale);

  const items = order.items
    .map(
      (item) => `<tr>
        <td>${item.imageUrl ? `<img class="admin-thumb" src="${escapeHtml(item.imageUrl)}" alt="">` : ""}</td>
        <td>${escapeHtml(item.title)}${item.variantTitle ? ` · ${escapeHtml(item.variantTitle)}` : ""}</td>
        <td>${item.quantity}</td>
        <td>${money(item.unitPriceCents)}</td>
        <td>${money(item.lineTotalCents)}</td>
      </tr>`,
    )
    .join("");

  const content = `${adminHeader(
    `Commande ${order.number}`,
    `${order.createdAt} · ${order.items.length} ligne(s)`,
    `<a class="btn btn--small" href="/admin/orders">Retour</a>`,
  )}
  ${flash(url)}
  <div class="admin-grid">
    <div class="stat"><div class="stat__label">Total</div><div class="stat__value">${money(order.totalCents)}</div></div>
    <div class="stat"><div class="stat__label">Paiement</div><div class="stat__value" style="font-size:15px">${escapeHtml(order.paymentMethod === "bank" ? "Virement" : order.paymentMethod === "cod" ? "À la livraison" : order.paymentMethod)} · ${order.paymentStatus === "paid" ? "réglée" : order.paymentStatus === "refunded" ? "remboursée" : "non réglée"}</div></div>
    <div class="stat"><div class="stat__label">Statut</div><div class="stat__value" style="font-size:15px">${escapeHtml(ORDER_STATUSES.find((status) => status.id === order.status)?.label ?? order.status)}</div></div>
  </div>

  <div class="card card--flush table-wrap">
    <table class="data">
      <thead><tr><th></th><th>Article</th><th>Qté</th><th>PU</th><th>Total</th></tr></thead>
      <tbody>${items}</tbody>
    </table>
  </div>

  <div class="card">
    <h2>Récapitulatif</h2>
    <div class="summary__row"><span>Sous-total</span><span>${money(order.subtotalCents)}</span></div>
    ${order.discountCents ? `<div class="summary__row"><span>Remise look</span><span>−${money(order.discountCents)}</span></div>` : ""}
    <div class="summary__row"><span>Livraison</span><span>${order.shippingCents ? money(order.shippingCents) : "Offerte"}</span></div>
    <div class="summary__total"><span>Total</span><span>${money(order.totalCents)}</span></div>
  </div>

  <div class="card">
    <h2>Client &amp; livraison</h2>
    <p><strong>${escapeHtml(order.customerName)}</strong><br>
      <a href="mailto:${escapeHtml(order.customerEmail)}">${escapeHtml(order.customerEmail)}</a>
      ${order.customerPhone ? `<br>${escapeHtml(order.customerPhone)}` : ""}</p>
    <p style="margin-top:10px">${escapeHtml(order.shippingLine1)}<br>
      ${order.shippingLine2 ? `${escapeHtml(order.shippingLine2)}<br>` : ""}
      ${escapeHtml(order.shippingPostal)} ${escapeHtml(order.shippingCity)} — ${escapeHtml(order.shippingCountry)}</p>
    ${order.notes ? `<p class="summary__note">Note client : ${escapeHtml(order.notes)}</p>` : ""}
  </div>

  <div class="card">
    <h2>Mettre à jour</h2>
    <form method="post" action="/admin/orders/${escapeHtml(order.id)}/status" class="inline-form">
      <div class="field"><span class="label">Statut</span>
        <select name="status">
          ${ORDER_STATUSES.map((status) => `<option value="${status.id}"${status.id === order.status ? " selected" : ""}>${status.label}</option>`).join("")}
        </select>
      </div>
      <div class="field"><span class="label">Paiement</span>
        <select name="paymentStatus">
          ${PAYMENT_STATUSES.map((status) => `<option value="${status.id}"${status.id === order.paymentStatus ? " selected" : ""}>${status.label}</option>`).join("")}
        </select>
      </div>
      <button class="btn btn--small btn--primary" type="submit">Enregistrer</button>
    </form>
    <p class="summary__note">Lien client : <span class="mono">/order/${escapeHtml(order.number)}?token=${escapeHtml(order.token)}</span></p>
  </div>`;

  return html(shell(env, settings, identity, `Commande ${order.number}`, content));
}

export async function orderStatusUpdate(request: Request, env: Env, id: string): Promise<Response> {
  const form = await readForm(request);
  const statusValues = ORDER_STATUSES.map((status) => status.id);
  const paymentValues = PAYMENT_STATUSES.map((status) => status.id);
  const status = String(form.get("status") ?? "");
  const paymentStatus = String(form.get("paymentStatus") ?? "");
  const patch: { status?: OrderStatus; paymentStatus?: PaymentStatus } = {};
  if (statusValues.includes(status as OrderStatus)) patch.status = status as OrderStatus;
  if (paymentValues.includes(paymentStatus as PaymentStatus)) patch.paymentStatus = paymentStatus as PaymentStatus;
  if (!patch.status && !patch.paymentStatus) {
    return adminRedirect(`/admin/orders/${id}`, { error: "Valeurs invalides." });
  }
  await updateOrderStatus(env.DB, id, patch);
  return adminRedirect(`/admin/orders/${id}`, { ok: "Commande mise à jour." });
}
