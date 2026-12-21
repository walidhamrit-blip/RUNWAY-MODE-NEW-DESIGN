/** Administration : tableau de bord. */

import { escapeHtml, html, type Env } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import { listOrders } from "../lib/orders";
import { loadCatalog } from "../lib/catalog";
import { adminHeader, flash, renderAdminLayout } from "./layout";

export async function dashboardPage(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const [orders, catalog, orderStats, subscriberCount, lowStock] = await Promise.all([
    listOrders(env.DB, { limit: 8 }),
    loadCatalog(env.DB, { includeInactive: true }),
    env.DB.prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
         COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN total_cents ELSE 0 END), 0) AS revenue,
         COALESCE(SUM(CASE WHEN payment_status = 'paid' AND created_at >= datetime('now', '-30 days') THEN total_cents ELSE 0 END), 0) AS revenue_30d
       FROM orders`,
    ).first<{ total: number; pending: number; revenue: number; revenue_30d: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM subscribers").first<{ count: number }>(),
    env.DB.prepare(
      `SELECT p.title, v.option_value, v.stock
       FROM variants v JOIN products p ON p.id = v.product_id
       WHERE v.available = 1 AND v.stock <= 3 AND p.status = 'active'
       ORDER BY v.stock ASC LIMIT 10`,
    ).all<{ title: string; option_value: string; stock: number }>(),
  ]);

  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const productCount = catalog.products.filter((product) => product.status === "active").length;

  const orderRows = orders
    .map(
      (order) => `<tr>
        <td><a href="/admin/orders/${escapeHtml(order.id)}">${escapeHtml(order.number)}</a></td>
        <td>${escapeHtml(order.customerName)}</td>
        <td>${order.itemCount}</td>
        <td>${money(order.totalCents)}</td>
        <td>${order.paymentStatus === "paid" ? `<span class="tag tag--ok">Réglée</span>` : `<span class="tag tag--warn">En attente</span>`}</td>
      </tr>`,
    )
    .join("");

  const stockRows = (lowStock.results ?? [])
    .map(
      (row) =>
        `<tr><td>${escapeHtml(row.title)}</td><td>${escapeHtml(row.option_value)}</td><td>${row.stock} <span class="tag ${row.stock === 0 ? "tag--off" : "tag--warn"}">${row.stock === 0 ? "épuisé" : "bas"}</span></td></tr>`,
    )
    .join("");

  const content = `${adminHeader(
    "Tableau de bord",
    "Vue d'ensemble de la boutique — données D1 en temps réel",
    `<a class="btn btn--small btn--primary" href="/admin/products/new">Nouveau produit</a>`,
  )}
  ${flash(url)}
  <div class="admin-grid">
    <div class="stat"><div class="stat__label">Chiffre d'affaires</div><div class="stat__value">${money(orderStats?.revenue ?? 0)}</div><div class="summary__note">30 jours : ${money(orderStats?.revenue_30d ?? 0)}</div></div>
    <div class="stat"><div class="stat__label">Commandes</div><div class="stat__value">${orderStats?.total ?? 0}</div><div class="summary__note">${orderStats?.pending ?? 0} en attente</div></div>
    <div class="stat"><div class="stat__label">Produits en ligne</div><div class="stat__value">${productCount}</div><div class="summary__note">${catalog.products.length} au total</div></div>
    <div class="stat"><div class="stat__label">Abonnés</div><div class="stat__value">${subscriberCount?.count ?? 0}</div><div class="summary__note">newsletter</div></div>
  </div>

  <div class="card card--flush table-wrap">
    <div style="padding:16px 18px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">
      <h2 style="margin:0">Dernières commandes</h2>
      <a class="link-quiet" href="/admin/orders">Tout voir</a>
    </div>
    <table class="data">
      <thead><tr><th>Commande</th><th>Client</th><th>Articles</th><th>Total</th><th>Paiement</th></tr></thead>
      <tbody>${orderRows || `<tr><td colspan="5">Aucune commande pour le moment. Partagez votre boutique !</td></tr>`}</tbody>
    </table>
  </div>

  <div class="card card--flush table-wrap">
    <div style="padding:16px 18px;border-bottom:1px solid var(--line)"><h2 style="margin:0">Stock à surveiller</h2></div>
    <table class="data">
      <thead><tr><th>Produit</th><th>Taille</th><th>Stock</th></tr></thead>
      <tbody>${stockRows || `<tr><td colspan="3">Tous les stocks sont confortables.</td></tr>`}</tbody>
    </table>
  </div>

  <div class="card">
    <h2>Checklist de mise en ligne</h2>
    <ul class="prose" style="font-size:13px;margin:0">
      <li>Créer la base D1 et le bucket R2 (voir docs/DEPLOY.md).</li>
      <li>Appliquer les migrations : <span class="mono">npm run db:migrate:remote</span>.</li>
      <li>Configurer Cloudflare Access sur <span class="mono">/admin*</span> et renseigner ACCESS_AUD / ACCESS_TEAM_DOMAIN.</li>
      <li>Remplacer les visuels d'exemple par vos uploads R2.</li>
      <li>Compléter les mentions légales et les CGV.</li>
    </ul>
  </div>`;

  return html(
    renderAdminLayout({
      settings,
      title: "Tableau de bord",
      active: "dashboard",
      content,
      email: identity.email,
      devMode: identity.mode === "development",
      accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
    }),
  );
}
