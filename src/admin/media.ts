/** Administration : médias R2. */

import { escapeHtml, html, readForm, type Env } from "../lib/http";
import type { StoreSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import { deleteMedia, listMedia, putMedia } from "../lib/media";
import { adminHeader, flash, renderAdminLayout } from "./layout";
import { adminRedirect, formStr } from "./common";

function shell(env: Env, settings: StoreSettings, identity: AdminIdentity, content: string): string {
  return renderAdminLayout({
    settings,
    title: "Médias",
    active: "media",
    content,
    email: identity.email,
    devMode: identity.mode === "development",
    accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
  });
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export async function mediaPage(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const objects = await listMedia(env.MEDIA, 200);
  const usage = new Map<string, number>();
  if (objects.length) {
    const { results } = await env.DB.prepare(
      "SELECT image_url FROM products WHERE image_url LIKE '/media/%'",
    ).all<{ image_url: string }>();
    for (const row of results ?? []) usage.set(row.image_url, (usage.get(row.image_url) ?? 0) + 1);
  }

  const rows = objects
    .map((object) => {
      const urlPath = `/media/${object.key}`;
      const isImage = (object.httpMetadata?.contentType ?? "").startsWith("image/");
      return `<tr>
        <td>${isImage ? `<img class="admin-thumb" src="${escapeHtml(urlPath)}" alt="" loading="lazy">` : "—"}</td>
        <td class="mono">${escapeHtml(object.key)}</td>
        <td>${humanSize(object.size)}</td>
        <td>${escapeHtml(object.uploaded.toISOString().slice(0, 16).replace("T", " "))}</td>
        <td>${usage.get(urlPath) ? `<span class="tag tag--ok">utilisé (${usage.get(urlPath)})</span>` : `<span class="tag tag--off">libre</span>`}</td>
        <td>
          <form method="post" action="/admin/media/delete" data-confirm="Supprimer ce fichier de R2 ?">
            <input type="hidden" name="key" value="${escapeHtml(object.key)}">
            <button class="btn btn--small" type="submit">Supprimer</button>
          </form>
        </td>
      </tr>`;
    })
    .join("");

  const content = `${adminHeader("Médias", "Visuels stockés dans le bucket R2 « runway-media »")}
    ${flash(url)}
    <div class="card">
      <h2>Envoyer un fichier</h2>
      <form method="post" action="/admin/media/upload" enctype="multipart/form-data" class="inline-form">
        <div class="field"><span class="label">Fichier image</span><input type="file" name="image" accept="image/*" required></div>
        <div class="field"><span class="label">Dossier</span>
          <select name="prefix">
            <option value="products">products</option>
            <option value="looks">looks</option>
            <option value="uploads">uploads</option>
          </select>
        </div>
        <button class="btn btn--small btn--primary" type="submit">Envoyer dans R2</button>
      </form>
      <p class="summary__note">Formats : JPG, PNG, WebP, AVIF, SVG (8 Mo max). Les fichiers sont servis sous /media/… avec un cache d'un an.</p>
    </div>
    <div class="card card--flush table-wrap">
      <table class="data">
        <thead><tr><th></th><th>Clé</th><th>Taille</th><th>Ajouté</th><th>Usage</th><th></th></tr></thead>
        <tbody>${rows || `<tr><td colspan="6">Aucun fichier dans R2 pour l'instant.</td></tr>`}</tbody>
      </table>
    </div>`;

  return html(shell(env, settings, identity, content));
}

export async function mediaUpload(request: Request, env: Env): Promise<Response> {
  const form = await readForm(request, 10 * 1024 * 1024);
  const file = form.get("image");
  if (!file || typeof file === "string") {
    return adminRedirect("/admin/media", { error: "Aucun fichier reçu." });
  }
  const prefix = formStr(form, "prefix", "uploads", 20);
  try {
    const uploaded = await putMedia(env.MEDIA, file, { prefix });
    return adminRedirect("/admin/media", { ok: `Fichier envoyé : ${uploaded.url}` });
  } catch (error) {
    return adminRedirect("/admin/media", { error: error instanceof Error ? error.message : "Upload impossible." });
  }
}

export async function mediaDelete(request: Request, env: Env): Promise<Response> {
  const form = await readForm(request);
  const key = formStr(form, "key", "", 200);
  if (!key) return adminRedirect("/admin/media", { error: "Clé manquante." });
  const used = await env.DB.prepare("SELECT COUNT(*) AS count FROM products WHERE image_url = ?")
    .bind(`/media/${key}`)
    .first<{ count: number }>();
  if (used && used.count > 0) {
    return adminRedirect("/admin/media", { error: "Ce fichier est utilisé par un produit." });
  }
  try {
    await deleteMedia(env.MEDIA, key);
    return adminRedirect("/admin/media", { ok: "Fichier supprimé." });
  } catch (error) {
    return adminRedirect("/admin/media", { error: error instanceof Error ? error.message : "Suppression impossible." });
  }
}
