/** Administration : produits, variantes et visuels. */

import { escapeHtml, html, readForm, type Env } from "../lib/http";
import {
  CATEGORY_LABELS,
  FIT_LABELS,
  loadCatalog,
  parseCategory,
  parseFit,
  sheetHeight,
  type Product,
  type ProductCategory,
  type ProductFit,
} from "../lib/catalog";
import { formatMoney, parseMoneyToCents } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import type { AdminIdentity } from "../lib/access";
import { putMedia } from "../lib/media";
import { adminHeader, flash, renderAdminLayout } from "./layout";
import { adminRedirect, errorMessage, formBool, formIds, formInt, formStr, slugify } from "./common";

interface ProductRow {
  id: number;
  handle: string;
  title: string;
  subtitle: string;
  vendor: string;
  description: string;
  details: string;
  price_cents: number;
  compare_at_cents: number | null;
  image_url: string;
  image_alt: string;
  image_width: number;
  image_height: number;
  option_name: string;
  category: string;
  fit: string;
  status: string;
  featured: number;
  position: number;
  seo_title: string | null;
  seo_description: string | null;
}

const EMPTY_PRODUCT: ProductRow = {
  id: 0,
  handle: "",
  title: "",
  subtitle: "",
  vendor: "",
  description: "",
  details: "",
  price_cents: 0,
  compare_at_cents: null,
  image_url: "",
  image_alt: "",
  image_width: 400,
  image_height: 400,
  option_name: "Taille",
  category: "haut",
  fit: "regular",
  status: "draft",
  featured: 0,
  position: 0,
  seo_title: null,
  seo_description: null,
};

async function loadProductRow(db: D1Database, id: number): Promise<ProductRow | null> {
  return db.prepare("SELECT * FROM products WHERE id = ?").bind(id).first<ProductRow>();
}

function shell(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  title: string,
  content: string,
  active: "products" | "orders" | "media" | "settings" | "dashboard" | "subscribers" = "products",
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

export function productForm(
  product: ProductRow,
  settings: StoreSettings,
  identity: AdminIdentity,
  env: Env,
  options: { isNew: boolean; catalogProduct?: Product; message?: string },
): string {
  const value = (input: string | number | null | undefined) => escapeHtml(input == null ? "" : String(input));
  const price = product.price_cents ? (product.price_cents / 100).toFixed(2) : "";
  const compareAt = product.compare_at_cents ? (product.compare_at_cents / 100).toFixed(2) : "";
  const isNew = options.isNew;
  const action = isNew ? "/admin/products" : `/admin/products/${product.id}`;
  const variants = options.catalogProduct?.variants ?? [];

  const variantsSection = isNew
    ? `<div class="card"><h2>Variantes</h2><p class="summary__note">Enregistrez le produit pour ajouter ses tailles et son stock.</p></div>`
    : `<div class="card">
        <h2>Variantes &amp; stock</h2>
        <form method="post" action="/admin/products/${product.id}/variants">
          <input type="hidden" name="variant_ids" value="${variants.map((variant) => variant.id).join(",")}">
          <div class="table-wrap">
            <table class="data">
              <thead>
                <tr><th>Taille</th><th>SKU</th><th>Prix (vide = prix produit)</th><th>Stock</th><th>Disponible</th><th>Supprimer</th></tr>
              </thead>
              <tbody>
                ${variants
                  .map(
                    (variant) => `<tr>
                      <td><input name="option_${variant.id}" value="${escapeHtml(variant.optionValue)}" style="max-width:110px;padding:7px;border:1px solid var(--line-strong)"></td>
                      <td class="mono">${escapeHtml(variant.sku ?? "—")}</td>
                      <td><input name="price_${variant.id}" value="${variant.priceCents === product.price_cents ? "" : (variant.priceCents / 100).toFixed(2)}" placeholder="${escapeHtml(price)}" style="max-width:110px;padding:7px;border:1px solid var(--line-strong)"></td>
                      <td><input type="number" min="0" name="stock_${variant.id}" value="${variant.stock}" style="max-width:90px;padding:7px;border:1px solid var(--line-strong)"></td>
                      <td><input type="checkbox" name="available_${variant.id}"${variant.available ? " checked" : ""}></td>
                      <td><input type="checkbox" name="delete_${variant.id}" value="1"></td>
                    </tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <hr class="hr">
          <div class="inline-form">
            <div class="field"><span class="label">Nouvelle taille</span><input name="new_option" placeholder="XL" maxlength="40"></div>
            <div class="field"><span class="label">Stock</span><input type="number" min="0" name="new_stock" value="0"></div>
            <div class="field"><span class="label">SKU</span><input name="new_sku" placeholder="RW-..." maxlength="60"></div>
            <button class="btn btn--small btn--primary" type="submit">Mettre à jour</button>
          </div>
        </form>
      </div>
      <div class="card">
        <h2>Visuel du produit</h2>
        <div style="display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap">
          <img src="${escapeHtml(product.image_url)}" alt="" class="admin-thumb" style="width:120px;height:120px">
          <div style="flex:1;min-width:260px">
            <form method="post" action="/admin/products/${product.id}/image" enctype="multipart/form-data" data-image-form>
              <div class="field">
                <label for="image-file">Uploader une image dans R2</label>
                <input id="image-file" type="file" name="image" accept="image/*" required data-image-input>
              </div>
              <input type="hidden" name="image_width" value="" data-image-width>
              <input type="hidden" name="image_height" value="" data-image-height>
              <div class="field">
                <label for="image-alt">Texte alternatif</label>
                <input id="image-alt" name="image_alt" value="${escapeHtml(product.image_alt)}" maxlength="200">
              </div>
              <button class="btn btn--small btn--primary" type="submit">Envoyer dans R2</button>
            </form>
            <p class="summary__note">${product.image_width}×${product.image_height} px — hauteur fiche : ${sheetHeight({ imageWidth: product.image_width, imageHeight: product.image_height })} px. Pour un rendu net, privilégiez 1200 px de large minimum.</p>
          </div>
        </div>
      </div>`;

  return shell(
    env,
    settings,
    identity,
    isNew ? "Nouveau produit" : product.title,
    `${adminHeader(
      isNew ? "Nouveau produit" : product.title,
      isNew ? "Créer une pièce vendable" : `Handle : /products/${product.handle}`,
      `<a class="btn btn--small" href="/admin/products">Retour</a>
       ${isNew ? "" : `<a class="btn btn--small" href="/products/${escapeHtml(product.handle)}" target="_blank" rel="noopener">Voir la fiche ↗</a>`}`,
    )}
    ${options.message ? `<div class="alert alert--ok">${escapeHtml(options.message)}</div>` : ""}
    <form method="post" action="${action}" class="admin-form">
      <div class="card">
        <h2>Informations</h2>
        <div class="field-row">
          <div class="field"><label for="title">Titre</label><input id="title" name="title" value="${value(product.title)}" required maxlength="140"></div>
          <div class="field"><label for="handle">Handle (URL)</label><input id="handle" name="handle" value="${value(product.handle)}" maxlength="80" placeholder="généré depuis le titre"></div>
        </div>
        <div class="field-row">
          <div class="field"><label for="subtitle">Sous-titre</label><input id="subtitle" name="subtitle" value="${value(product.subtitle)}" maxlength="140"></div>
          <div class="field"><label for="vendor">Marque / vendor</label><input id="vendor" name="vendor" value="${value(product.vendor)}" maxlength="80"></div>
        </div>
        <div class="field-row">
          <div class="field"><label for="price">Prix (TTC)</label><input id="price" name="price" value="${price}" required inputmode="decimal"></div>
          <div class="field"><label for="compareAt">Prix barré (optionnel)</label><input id="compareAt" name="compareAt" value="${compareAt}" inputmode="decimal"></div>
        </div>
        <div class="field-row">
          <div class="field"><label for="optionName">Nom de l'option</label><input id="optionName" name="optionName" value="${value(product.option_name)}" maxlength="40"></div>
          <div class="field"><label for="category">Famille (simulateur)</label>
            <select id="category" name="category">
              ${(Object.keys(CATEGORY_LABELS) as ProductCategory[])
                .map(
                  (value) =>
                    `<option value="${value}"${product.category === value ? " selected" : ""}>${CATEGORY_LABELS[value]}</option>`,
                )
                .join("")}
            </select>
          </div>
          <div class="field"><label for="fit">Coupe</label>
            <select id="fit" name="fit">
              ${(Object.keys(FIT_LABELS) as ProductFit[])
                .map(
                  (value) =>
                    `<option value="${value}"${product.fit === value ? " selected" : ""}>${FIT_LABELS[value]}</option>`,
                )
                .join("")}
            </select>
          </div>
          <div class="field"><label for="position">Position (tri)</label><input id="position" name="position" type="number" value="${product.position}"></div>
        </div>
        <div class="field">
          <label for="description">Description</label>
          <textarea id="description" name="description" rows="4" maxlength="4000">${value(product.description)}</textarea>
        </div>
        <div class="field">
          <label for="details">Détails (une ligne par puce)</label>
          <textarea id="details" name="details" rows="4" maxlength="4000">${value(product.details)}</textarea>
        </div>
      </div>

      <div class="card">
        <h2>Visuel &amp; référencement</h2>
        <div class="field">
          <label for="imageUrl">URL de l'image (externe ou /media/…)</label>
          <input id="imageUrl" name="imageUrl" value="${value(product.image_url)}" maxlength="600">
        </div>
        <div class="field-row">
          <div class="field"><label for="imageAlt">Texte alternatif</label><input id="imageAlt" name="imageAlt" value="${value(product.image_alt)}" maxlength="200"></div>
          <div class="field"><label for="imageDims">Dimensions (L × H px)</label>
            <div style="display:flex;gap:8px">
              <input id="imageWidth" name="imageWidth" type="number" value="${product.image_width}" min="1" max="6000">
              <input id="imageHeight" name="imageHeight" type="number" value="${product.image_height}" min="1" max="6000">
            </div>
          </div>
        </div>
        <div class="field"><label for="seoTitle">Titre SEO</label><input id="seoTitle" name="seoTitle" value="${value(product.seo_title)}" maxlength="160"></div>
        <div class="field"><label for="seoDescription">Description SEO</label><textarea id="seoDescription" name="seoDescription" rows="2" maxlength="320">${value(product.seo_description)}</textarea></div>
        <div class="field-row">
          <div class="field"><label for="status">Statut</label>
            <select id="status" name="status">
              ${["active", "draft", "archived"].map((status) => `<option value="${status}"${product.status === status ? " selected" : ""}>${status === "active" ? "En ligne" : status === "draft" ? "Brouillon" : "Archivé"}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label for="featured">Mise en avant</label>
            <select id="featured" name="featured">
              <option value="0"${product.featured ? "" : " selected"}>Non</option>
              <option value="1"${product.featured ? " selected" : ""}>Oui</option>
            </select>
          </div>
        </div>
      </div>

      <div class="admin-actions">
        <button class="btn btn--primary" type="submit">Enregistrer</button>
        ${isNew ? "" : `<a class="btn" href="/admin/products">Annuler</a>`}
      </div>
    </form>
    ${variantsSection}
    ${
      isNew
        ? ""
        : `<form method="post" action="/admin/products/${product.id}/delete" data-confirm="Supprimer définitivement « ${escapeHtml(product.title)} » ?">
            <button class="btn btn--small" type="submit" style="border-color:#a2241b;color:#a2241b">Supprimer le produit</button>
          </form>`
    }`,
  );
}

export async function productsIndex(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  url: URL,
): Promise<Response> {
  const catalog = await loadCatalog(env.DB, { includeInactive: true });
  const money = (cents: number) => formatMoney(cents, settings.currency, settings.locale);
  const rows = catalog.products
    .map((product) => {
      const stock = product.variants.reduce((sum, variant) => sum + variant.stock, 0);
      const soldOut = product.variants.every((variant) => !variant.available || variant.stock === 0);
      const statusTag =
        product.status === "active"
          ? `<span class="tag tag--ok">En ligne</span>`
          : product.status === "draft"
            ? `<span class="tag tag--warn">Brouillon</span>`
            : `<span class="tag tag--off">Archivé</span>`;
      return `<tr>
        <td><img class="admin-thumb" src="${escapeHtml(product.imageUrl)}" alt="" loading="lazy"></td>
        <td>
          <a href="/admin/products/${product.id}"><strong>${escapeHtml(product.title)}</strong></a><br>
          <span class="mono">/products/${escapeHtml(product.handle)}</span>
        </td>
        <td>${product.variants.length}</td>
        <td>${stock}${soldOut ? ' <span class="tag tag--off">épuisé</span>' : ""}</td>
        <td>${money(product.priceCents)}</td>
        <td>${statusTag}</td>
        <td><a class="btn btn--small" href="/admin/products/${product.id}">Éditer</a></td>
      </tr>`;
    })
    .join("");

  const content = `${adminHeader(
    "Produits",
    `${catalog.products.length} pièce(s) — prix et stocks recalculés par le serveur`,
    `<a class="btn btn--small btn--primary" href="/admin/products/new">Nouveau produit</a>`,
  )}
  ${flash(url)}
  <div class="card card--flush table-wrap">
    <table class="data">
      <thead><tr><th></th><th>Produit</th><th>Tailles</th><th>Stock</th><th>Prix</th><th>Statut</th><th></th></tr></thead>
      <tbody>${rows || `<tr><td colspan="7">Aucun produit.</td></tr>`}</tbody>
    </table>
  </div>`;

  return html(shell(env, settings, identity, "Produits", content));
}

export async function productNew(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
): Promise<Response> {
  return html(shell(env, settings, identity, "Nouveau produit", productForm(EMPTY_PRODUCT, settings, identity, env, { isNew: true })));
}

function readProductForm(form: FormData): { row: Omit<ProductRow, "id">; errors: string[] } {
  const errors: string[] = [];
  const title = formStr(form, "title", "", 140);
  if (!title) errors.push("Le titre est obligatoire.");

  const priceCents = parseMoneyToCents(formStr(form, "price", "", 40));
  if (priceCents === null) errors.push("Le prix est invalide.");

  let compareAt: number | null = null;
  const compareRaw = formStr(form, "compareAt", "", 40);
  if (compareRaw) {
    compareAt = parseMoneyToCents(compareRaw);
    if (compareAt === null) errors.push("Le prix barré est invalide.");
  }

  const handle = slugify(formStr(form, "handle", "") || title);
  if (!handle) errors.push("Le handle est invalide.");

  return {
    errors,
    row: {
      handle,
      title,
      subtitle: formStr(form, "subtitle", "", 140),
      vendor: formStr(form, "vendor", "", 80),
      description: formStr(form, "description", "", 4000),
      details: formStr(form, "details", "", 4000),
      price_cents: priceCents ?? 0,
      compare_at_cents: compareAt,
      image_url: formStr(form, "imageUrl", "", 600),
      image_alt: formStr(form, "imageAlt", "", 200),
      image_width: formInt(form, "imageWidth", 400, 1, 6000),
      image_height: formInt(form, "imageHeight", 400, 1, 6000),
      option_name: formStr(form, "optionName", "Taille", 40),
      category: parseCategory(formStr(form, "category", "haut", 20)) ?? "haut",
      fit: parseFit(formStr(form, "fit", "regular", 20)) ?? "regular",
      status: ["active", "draft", "archived"].includes(formStr(form, "status", "draft"))
        ? formStr(form, "status", "draft")
        : "draft",
      featured: formStr(form, "featured", "0") === "1" ? 1 : 0,
      position: formInt(form, "position", 0, 0, 10_000),
      seo_title: formStr(form, "seoTitle", "", 160) || null,
      seo_description: formStr(form, "seoDescription", "", 320) || null,
    },
  };
}

export async function productCreate(
  request: Request,
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
): Promise<Response> {
  const form = await readForm(request);
  const { row, errors } = readProductForm(form);
  if (errors.length) return adminRedirect("/admin/products/new", { error: errors[0] });

  try {
    await env.DB.prepare(
      `INSERT INTO products (handle, title, subtitle, vendor, description, details, price_cents, compare_at_cents,
                             image_url, image_alt, image_width, image_height, option_name, category, fit,
                             status, featured, position, seo_title, seo_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        row.handle,
        row.title,
        row.subtitle,
        row.vendor,
        row.description,
        row.details,
        row.price_cents,
        row.compare_at_cents,
        row.image_url,
        row.image_alt,
        row.image_width,
        row.image_height,
        row.option_name,
        row.category,
        row.fit,
        row.status,
        row.featured,
        row.position,
        row.seo_title,
        row.seo_description,
      )
      .run();
    const created = await env.DB.prepare("SELECT id FROM products WHERE handle = ?")
      .bind(row.handle)
      .first<{ id: number }>();
    return adminRedirect(`/admin/products/${created?.id ?? ""}`, { ok: "Produit créé. Ajoutez ses tailles." });
  } catch (error) {
    return adminRedirect("/admin/products/new", { error: errorMessage(error) });
  }
}

export async function productEdit(
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  id: number,
  url: URL,
): Promise<Response> {
  const row = await loadProductRow(env.DB, id);
  if (!row) return adminRedirect("/admin/products", { error: "Produit introuvable." });
  const catalog = await loadCatalog(env.DB, { includeInactive: true });
  const catalogProduct = catalog.productsById.get(id);
  return html(
    shell(
      env,
      settings,
      identity,
      row.title,
      productForm(row, settings, identity, env, {
        isNew: false,
        catalogProduct,
        message: url.searchParams.get("ok") ?? undefined,
      }),
    ),
  );
}

export async function productUpdate(
  request: Request,
  env: Env,
  settings: StoreSettings,
  identity: AdminIdentity,
  id: number,
): Promise<Response> {
  const existing = await loadProductRow(env.DB, id);
  if (!existing) return adminRedirect("/admin/products", { error: "Produit introuvable." });
  const form = await readForm(request);
  const { row, errors } = readProductForm(form);
  if (errors.length) return adminRedirect(`/admin/products/${id}`, { error: errors[0] });

  try {
    await env.DB.prepare(
      `UPDATE products SET handle = ?, title = ?, subtitle = ?, vendor = ?, description = ?, details = ?,
        price_cents = ?, compare_at_cents = ?, image_url = ?, image_alt = ?, image_width = ?, image_height = ?,
        option_name = ?, category = ?, fit = ?, status = ?, featured = ?, position = ?,
        seo_title = ?, seo_description = ?,
        updated_at = datetime('now')
       WHERE id = ?`,
    )
      .bind(
        row.handle,
        row.title,
        row.subtitle,
        row.vendor,
        row.description,
        row.details,
        row.price_cents,
        row.compare_at_cents,
        row.image_url,
        row.image_alt,
        row.image_width,
        row.image_height,
        row.option_name,
        row.category,
        row.fit,
        row.status,
        row.featured,
        row.position,
        row.seo_title,
        row.seo_description,
        id,
      )
      .run();
    return adminRedirect(`/admin/products/${id}`, { ok: "Produit enregistré." });
  } catch (error) {
    return adminRedirect(`/admin/products/${id}`, { error: errorMessage(error) });
  }
}

export async function productDelete(env: Env, id: number): Promise<Response> {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM look_items WHERE product_id = ?").bind(id),
    env.DB.prepare("DELETE FROM variants WHERE product_id = ?").bind(id),
    env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id),
  ]);
  return adminRedirect("/admin/products", { ok: "Produit supprimé." });
}

export async function variantsSave(request: Request, env: Env, productId: number, url: URL): Promise<Response> {
  const product = await loadProductRow(env.DB, productId);
  if (!product) return adminRedirect("/admin/products", { error: "Produit introuvable." });
  const form = await readForm(request);
  const ids = formIds(form, "variant_ids");
  const statements: D1PreparedStatement[] = [];

  for (const id of ids) {
    if (formBool(form, `delete_${id}`)) {
      statements.push(env.DB.prepare("DELETE FROM variants WHERE id = ? AND product_id = ?").bind(id, productId));
      continue;
    }
    const option = formStr(form, `option_${id}`, "", 40);
    if (!option) return adminRedirect(`/admin/products/${productId}`, { error: "Chaque variante doit avoir une taille." });
    const priceRaw = formStr(form, `price_${id}`, "", 40);
    const priceCents = priceRaw ? parseMoneyToCents(priceRaw) : null;
    if (priceRaw && priceCents === null) {
      return adminRedirect(`/admin/products/${productId}`, { error: "Prix de variante invalide." });
    }
    const stock = formInt(form, `stock_${id}`, 0, 0, 1_000_000);
    const available = formBool(form, `available_${id}`) ? 1 : 0;
    statements.push(
      env.DB.prepare(
        "UPDATE variants SET option_value = ?, price_cents = ?, stock = ?, available = ?, position = ? WHERE id = ? AND product_id = ?",
      ).bind(option, priceCents, stock, available, ids.indexOf(id), id, productId),
    );
  }

  const newOption = formStr(form, "new_option", "", 40);
  if (newOption) {
    statements.push(
      env.DB.prepare(
        "INSERT INTO variants (product_id, sku, option_value, stock, available, position) VALUES (?, ?, ?, ?, 1, ?)",
      ).bind(
        productId,
        formStr(form, "new_sku", "", 60) || null,
        newOption,
        formInt(form, "new_stock", 0, 0, 1_000_000),
        ids.length,
      ),
    );
  }

  if (statements.length === 0) return adminRedirect(`/admin/products/${productId}`, { error: "Aucune modification." });

  try {
    await env.DB.batch(statements);
    return adminRedirect(`/admin/products/${productId}`, { ok: "Variantes mises à jour." });
  } catch (error) {
    return adminRedirect(`/admin/products/${productId}`, { error: errorMessage(error) });
  }
}

export async function productImageUpload(request: Request, env: Env, productId: number): Promise<Response> {
  const product = await loadProductRow(env.DB, productId);
  if (!product) return adminRedirect("/admin/products", { error: "Produit introuvable." });

  const form = await readForm(request, 10 * 1024 * 1024);
  const file = form.get("image");
  if (!file || typeof file === "string") {
    return adminRedirect(`/admin/products/${productId}`, { error: "Aucun fichier reçu." });
  }

  try {
    const uploaded = await putMedia(env.MEDIA, file, { prefix: "products" });
    const width = formInt(form, "image_width", product.image_width, 1, 6000);
    const height = formInt(form, "image_height", product.image_height, 1, 6000);
    const alt = formStr(form, "image_alt", product.title, 200);
    await env.DB.prepare(
      "UPDATE products SET image_url = ?, image_width = ?, image_height = ?, image_alt = ?, updated_at = datetime('now') WHERE id = ?",
    )
      .bind(uploaded.url, width || 400, height || 400, alt, productId)
      .run();
    return adminRedirect(`/admin/products/${productId}`, { ok: "Image envoyée dans R2." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload impossible.";
    return adminRedirect(`/admin/products/${productId}`, { error: message });
  }
}

