import type { Catalog, Product, ProductVariant, ProductCategory, ProductFit } from "../src/lib/catalog";
import { DEFAULT_SETTINGS, type StoreSettings } from "../src/lib/settings";

export function variant(
  id: number,
  productId: number,
  optionValue: string,
  priceCents: number,
  stock = 10,
  available = true,
): ProductVariant {
  return { id, productId, sku: `SKU-${id}`, optionValue, priceCents, stock, available, position: 0 };
}

export function product(
  id: number,
  handle: string,
  title: string,
  priceCents: number,
  variants: ProductVariant[],
  extra: { category?: ProductCategory; fit?: ProductFit } = {},
): Product {
  return {
    id,
    handle,
    title,
    subtitle: "",
    vendor: "Nike",
    description: `${title} description`,
    details: [],
    priceCents,
    compareAtCents: null,
    imageUrl: `/media/${handle}.webp`,
    imageAlt: title,
    imageWidth: 400,
    imageHeight: 400,
    optionName: "Taille",
    category: extra.category ?? "haut",
    fit: extra.fit ?? "regular",
    status: "active",
    featured: false,
    position: 0,
    seoTitle: null,
    seoDescription: null,
    variants,
  };
}

export function catalog(): Catalog {
  const tee = product(1, "tee", "Tee", 19900, [
    variant(1, 1, "S", 19900, 5),
    variant(2, 1, "M", 19900, 0),
  ]);
  const hoodie = product(2, "hoodie", "Hoodie", 19900, [variant(3, 2, "L", 19900, 3)]);
  const cap = product(3, "cap", "Cap", 5900, [variant(4, 3, "Unique", 5900, 10)], {
    category: "chaussure",
  });

  const products = [tee, hoodie, cap];
  const byHandle = new Map(products.map((item) => [item.handle, item]));
  const productsById = new Map(products.map((item) => [item.id, item]));
  const variants = new Map<string, { product: Product; variant: ProductVariant }>();
  for (const item of products) {
    for (const itemVariant of item.variants) {
      variants.set(`v${itemVariant.id}`, { product: item, variant: itemVariant });
    }
  }

  return {
    products,
    looks: [
      {
        id: 1,
        name: "The Look",
        description: "Le look complet",
        imageUrl: "/media/look.webp",
        audience: "femme",
        position: 0,
        productHandles: ["tee", "hoodie", "cap"],
        items: [
          { handle: "tee", pinX: 46, pinY: 29 },
          { handle: "hoodie", pinX: 48, pinY: 61 },
          { handle: "cap", pinX: 46, pinY: 90 },
        ],
      },
    ],
    productsById,
    byHandle,
    variants,
  };
}

export function settings(overrides: Partial<StoreSettings> = {}): StoreSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}
