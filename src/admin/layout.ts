/** Gabarit de l'administration (protégée par Cloudflare Access). */

import { escapeHtml } from "../lib/http";
import type { StoreSettings } from "../lib/settings";

export type AdminNav = "dashboard" | "products" | "orders" | "media" | "subscribers" | "settings";

export interface AdminLayoutInput {
  settings: StoreSettings;
  title: string;
  active: AdminNav;
  content: string;
  email: string;
  devMode?: boolean;
  accessTeamDomain?: string;
}

export function renderAdminLayout(input: AdminLayoutInput): string {
  const { settings, title, active, content, email } = input;
  const nav: { key: AdminNav; href: string; label: string }[] = [
    { key: "dashboard", href: "/admin", label: "Tableau de bord" },
    { key: "products", href: "/admin/products", label: "Produits" },
    { key: "orders", href: "/admin/orders", label: "Commandes" },
    { key: "media", href: "/admin/media", label: "Médias" },
    { key: "subscribers", href: "/admin/subscribers", label: "Abonnés" },
    { key: "settings", href: "/admin/settings", label: "Réglages" },
  ];
  const logout = input.accessTeamDomain
    ? `https://${escapeHtml(input.accessTeamDomain)}/cdn-cgi/access/logout`
    : "/cdn-cgi/access/logout";

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>${escapeHtml(title)} — Administration ${escapeHtml(settings.storeName)}</title>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/shop.css">
</head>
<body class="admin-body">
  <header class="admin-head">
    <a href="/admin"><strong>${escapeHtml(settings.storeName)}</strong> · Administration</a>
    <nav class="admin-head__nav" aria-label="Navigation administration">
      ${nav
        .map(
          (item) =>
            `<a href="${item.href}"${active === item.key ? ' aria-current="page"' : ""}>${item.label}</a>`,
        )
        .join("")}
      <a href="/" target="_blank" rel="noopener">Boutique ↗</a>
    </nav>
    <div style="font-size:11px;display:flex;gap:12px;align-items:center">
      <span style="opacity:.7">${escapeHtml(email)}</span>
      <a href="${logout}" style="text-decoration:underline">Déconnexion</a>
    </div>
  </header>
  ${input.devMode ? `<div class="announcement" style="background:#7a5410">Mode développement : Cloudflare Access n'est pas actif. Configurez ACCESS_AUD et ACCESS_TEAM_DOMAIN avant la production.</div>` : ""}
  <main class="admin-main">
    ${content}
  </main>
  <script src="/assets/admin.js" defer></script>
</body>
</html>`;
}

export function adminHeader(title: string, sub: string, actions = ""): string {
  return `<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">
    <div>
      <h1 class="admin-title">${escapeHtml(title)}</h1>
      <p class="admin-sub">${escapeHtml(sub)}</p>
    </div>
    <div class="admin-actions">${actions}</div>
  </div>`;
}

export function flash(url: URL): string {
  const ok = url.searchParams.get("ok");
  const error = url.searchParams.get("error");
  if (ok) return `<div class="alert alert--ok">${escapeHtml(ok)}</div>`;
  if (error) return `<div class="alert alert--error">${escapeHtml(error)}</div>`;
  return "";
}
