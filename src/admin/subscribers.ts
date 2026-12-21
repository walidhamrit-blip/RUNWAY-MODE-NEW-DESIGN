/** Administration : abonnés newsletter. */

import { escapeHtml, html, type Env } from "../lib/http";
import type { StoreSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import { adminHeader, flash, renderAdminLayout } from "./layout";

export async function subscribersPage(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const { results } = await env.DB.prepare(
    "SELECT id, email, created_at FROM subscribers ORDER BY created_at DESC LIMIT 500",
  ).all<{ id: number; email: string; created_at: string }>();
  const subscribers = results ?? [];

  const rows = subscribers
    .map(
      (subscriber) => `<tr><td>${escapeHtml(subscriber.email)}</td><td class="mono">${escapeHtml(subscriber.created_at)}</td></tr>`,
    )
    .join("");

  const content = `${adminHeader(
    "Abonnés",
    `${subscribers.length} e-mail(s) collecté(s) via le pied de page`,
    `<a class="btn btn--small" href="/admin/subscribers/export">Exporter en CSV</a>`,
  )}
    ${flash(url)}
    <div class="card card--flush table-wrap">
      <table class="data">
        <thead><tr><th>E-mail</th><th>Inscription</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="2">Aucun abonné pour l'instant.</td></tr>`}</tbody>
      </table>
    </div>`;

  return html(
    renderAdminLayout({
      settings,
      title: "Abonnés",
      active: "subscribers",
      content,
      email: identity.email,
      devMode: identity.mode === "development",
      accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
    }),
  );
}

export async function subscribersExport(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(
    "SELECT email, created_at FROM subscribers ORDER BY created_at DESC",
  ).all<{ email: string; created_at: string }>();
  const lines = ["email,created_at"];
  for (const row of results ?? []) {
    lines.push(`"${row.email.replace(/"/g, '""')}","${row.created_at}"`);
  }
  return new Response(lines.join("\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="runway-subscribers.csv"',
      "cache-control": "no-store",
    },
  });
}
