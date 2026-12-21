/** Catalogue : produits, variantes et looks lus depuis D1. */

export type ProductStatus = "active" | "draft" | "archived";
/** Famille de la pièce : sert au simulateur d'essayage. */
export type ProductCategory = "haut" | "bas" | "chaussure";
/** Coupe : pilote le sélecteur slim / regular / ample. */
export type ProductFit = "slim" | "regular" | "ample";
/** Public du mannequin porté sur la photo du look. */
export type LookAudience = "homme" | "femme" | "mixte";

export const PRODUCT_CATEGORIES: ProductCategory[] = ["haut", "bas", "chaussure"];
export const PRODUCT_FITS: ProductFit[] = ["slim", "regular", "ample"];

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  haut: "Hauts",
  bas: "Bas",
  chaussure: "Chaussures",
};

export const FIT_LABELS: Record<ProductFit, string> = {
  slim: "Ajusté",
  regular: "Regular",
  ample: "Ample",
};

/** Normalise une valeur inconnue (query string, formulaire admin…). */
export function parseCategory(value: string | null | undefined): ProductCategory | null {
  return PRODUCT_CATEGORIES.includes(value as ProductCategory) ? (value as ProductCategory) : null;
}

export function parseFit(value: string | null | undefined): ProductFit | null {
  return PRODUCT_FITS.includes(value as ProductFit) ? (value as ProductFit) : null;
}

export interface ProductVariant {
  id: number;
  productId: number;
  sku: string | null;
  optionValue: string;
  priceCents: number;
  stock: number;
  available: boolean;
  position: number;
}

export interface Product {
  id: number;
  handle: string;
  title: string;
  subtitle: string;
  vendor: string;
  description: string;
  details: string[];
  priceCents: number;
  compareAtCents: number | null;
  imageUrl: string;
  imageAlt: string;
  imageWidth: number;
  imageHeight: number;
  optionName: string;
  category: ProductCategory;
  fit: ProductFit;
  status: ProductStatus;
  featured: boolean;
  position: number;
  seoTitle: string | null;
  seoDescription: string | null;
  variants: ProductVariant[];
}

/** Un article d'un look, avec la position de son pin sur la photo (en %). */
export interface LookItem {
  handle: string;
  pinX: number;
  pinY: number;
}

export interface Look {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  audience: LookAudience;
  position: number;
  productHandles: string[];
  items: LookItem[];
}

export interface Catalog {
  products: Product[];
  looks: Look[];
  productsById: Map<number, Product>;
  byHandle: Map<string, Product>;
  /** Index des variantes : clé « v<id> ». */
  variants: Map<string, { product: Product; variant: ProductVariant }>;
}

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
  category: ProductCategory;
  fit: ProductFit;
  status: ProductStatus;
  featured: number;
  position: number;
  seo_title: string | null;
  seo_description: string | null;
}

interface VariantRow {
  id: number;
  product_id: number;
  sku: string | null;
  option_value: string;
  price_cents: number | null;
  stock: number;
  available: number;
  position: number;
}

interface LookRow {
  id: number;
  name: string;
  description: string;
  image_url: string;
  audience: LookAudience;
  position: number;
}

interface LookItemRow {
  look_id: number;
  product_id: number;
  handle: string;
  position: number;
  pin_x: number | null;
  pin_y: number | null;
}

export function variantKey(id: number | string): string {
  return `v${String(id).replace(/^v/, "")}`;
}

export async function loadCatalog(
  db: D1Database,
  options: { includeInactive?: boolean } = {},
): Promise<Catalog> {
  const productWhere = options.includeInactive ? "" : "WHERE status = 'active'";
  const variantWhere = options.includeInactive ? "" : "WHERE p.status = 'active'";
  const [productResult, variantResult, lookResult, lookItemResult] = await Promise.all([
    db
      .prepare(
        `SELECT id, handle, title, subtitle, vendor, description, details, price_cents, compare_at_cents,
                image_url, image_alt, image_width, image_height, option_name, status, featured, position,
                seo_title, seo_description, category, fit
         FROM products ${productWhere}
         ORDER BY position ASC, id ASC`,
      )
      .all<ProductRow>(),
    db
      .prepare(
        `SELECT v.id, v.product_id, v.sku, v.option_value, v.price_cents, v.stock, v.available, v.position
         FROM variants v JOIN products p ON p.id = v.product_id ${variantWhere}
         ORDER BY v.position ASC, v.id ASC`,
      )
      .all<VariantRow>(),
    db
      .prepare(
        "SELECT id, name, description, image_url, audience, position FROM looks ORDER BY position ASC, id ASC",
      )
      .all<LookRow>(),
    db
      .prepare(
        `SELECT li.look_id, li.product_id, p.handle, li.position, li.pin_x, li.pin_y
         FROM look_items li JOIN products p ON p.id = li.product_id
         ORDER BY li.look_id ASC, li.position ASC`,
      )
      .all<LookItemRow>(),
  ]);

  const products: Product[] = (productResult.results ?? []).map((row) => ({
    id: row.id,
    handle: row.handle,
    title: row.title,
    subtitle: row.subtitle,
    vendor: row.vendor,
    description: row.description,
    details: row.details
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
    priceCents: row.price_cents,
    compareAtCents: row.compare_at_cents ?? null,
    imageUrl: row.image_url,
    imageAlt: row.image_alt || row.title,
    imageWidth: row.image_width || 400,
    imageHeight: row.image_height || 400,
    optionName: row.option_name || "Taille",
    category: row.category ?? "haut",
    fit: row.fit ?? "regular",
    status: row.status,
    featured: row.featured === 1,
    position: row.position,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    variants: [],
  }));

  const productsById = new Map<number, Product>();
  for (const product of products) productsById.set(product.id, product);

  for (const row of variantResult.results ?? []) {
    const product = productsById.get(row.product_id);
    if (!product) continue;
    product.variants.push({
      id: row.id,
      productId: row.product_id,
      sku: row.sku,
      optionValue: row.option_value,
      priceCents: row.price_cents ?? product.priceCents,
      stock: row.stock,
      available: row.available === 1,
      position: row.position,
    });
  }

  const byHandle = new Map<string, Product>();
  const variants = new Map<string, { product: Product; variant: ProductVariant }>();
  for (const product of products) {
    byHandle.set(product.handle, product);
    for (const variant of product.variants) variants.set(variantKey(variant.id), { product, variant });
  }

  const looks: Look[] = (lookResult.results ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    imageUrl: row.image_url,
    audience: row.audience ?? "mixte",
    position: row.position,
    productHandles: [],
    items: [],
  }));
  const looksById = new Map<number, Look>();
  for (const look of looks) looksById.set(look.id, look);

  for (const row of lookItemResult.results ?? []) {
    const look = looksById.get(row.look_id);
    if (!look) continue;
    if (!productsById.has(row.product_id)) continue;
    look.productHandles.push(row.handle);
    look.items.push({
      handle: row.handle,
      pinX: row.pin_x ?? 46,
      pinY: row.pin_y ?? (look.items.length === 0 ? 29 : look.items.length === 1 ? 61 : 90),
    });
  }

  return { products, looks, productsById, byHandle, variants };
}

export function isPurchasable(product: Product, variant: ProductVariant, stockTracking: boolean): boolean {
  if (product.status !== "active") return false;
  if (!variant.available) return false;
  if (stockTracking && variant.stock <= 0) return false;
  return true;
}

export function sheetHeight(dimensions: { imageWidth: number; imageHeight: number }): number {
  return Math.max(40, Math.round((160 * dimensions.imageHeight) / Math.max(1, dimensions.imageWidth)));
}

/** Forme consommée par la façade « Try the Look » (compatibilité ascendante). */
export function catalogForClient(catalog: Catalog) {
  return {
    looks: catalog.looks.map((look) => ({
      id: look.id,
      name: look.name,
      description: look.description,
      image: look.imageUrl,
      audience: look.audience,
      products: look.productHandles,
      items: look.items.map((item) => {
        const product = catalog.byHandle.get(item.handle);
        return {
          handle: item.handle,
          name: product?.title ?? item.handle,
          priceCents: product?.priceCents ?? 0,
          category: product?.category ?? "haut",
          fit: product?.fit ?? "regular",
          pinX: item.pinX,
          pinY: item.pinY,
        };
      }),
    })),
    items: catalog.products.map((product) => ({
      id: product.handle,
      name: product.title,
      type: product.subtitle,
      vendor: product.vendor,
      optionLegend: product.optionName,
      category: product.category,
      fit: product.fit,
      price: product.priceCents / 100,
      priceCents: product.priceCents,
      image: product.imageUrl,
      natW: product.imageWidth,
      natH: product.imageHeight,
      sheetH: sheetHeight(product),
      sizes: product.variants.map((variant) => variant.optionValue),
      variants: product.variants.map((variant) => ({
        id: variantKey(variant.id),
        a: variant.available && variant.stock > 0,
        o: [variant.optionValue],
        stock: variant.stock,
      })),
      url: `/products/${product.handle}`,
    })),
  };
}

/** Forme utilisée par les pages boutique rendues côté Worker. */
export function productForPage(product: Product, stockTracking: boolean) {
  return {
    id: product.id,
    handle: product.handle,
    title: product.title,
    subtitle: product.subtitle,
    vendor: product.vendor,
    description: product.description,
    details: product.details,
    priceCents: product.priceCents,
    compareAtCents: product.compareAtCents,
    imageUrl: product.imageUrl,
    imageAlt: product.imageAlt,
    imageWidth: product.imageWidth,
    imageHeight: product.imageHeight,
    optionName: product.optionName,
    url: `/products/${product.handle}`,
    variants: product.variants.map((variant) => ({
      id: variantKey(variant.id),
      title: variant.optionValue,
      available: isPurchasable(product, variant, stockTracking),
      stock: variant.stock,
    })),
  };
}
