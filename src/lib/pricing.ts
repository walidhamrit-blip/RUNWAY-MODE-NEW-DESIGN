/**
 * Calcul du panier — logique pure, partagée par /api/quote, le checkout et les tests.
 * Tous les montants sont en centimes. Le serveur reste l'unique source de vérité :
 * le navigateur n'envoie que des identifiants de variantes et des quantités.
 */

import type { Catalog } from "./catalog";
import { isPurchasable, variantKey } from "./catalog";
import type { StoreSettings } from "./settings";
import { percentOf } from "./money";

export interface QuoteItemInput {
  variantId: string;
  quantity: number;
}

export interface QuoteLine {
  variantId: string;
  productId: number;
  productHandle: string;
  title: string;
  subtitle: string;
  variantTitle: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  imageUrl: string;
  maxQuantity: number | null;
}

export interface QuoteIssue {
  code: "unknown_item" | "unavailable" | "insufficient_stock";
  message: string;
  variantId?: string;
}

export interface QuoteDiscount {
  lookId: number;
  lookName: string;
  amountCents: number;
  units: number;
}

export interface Quote {
  lines: QuoteLine[];
  itemCount: number;
  subtotalCents: number;
  discountCents: number;
  discounts: QuoteDiscount[];
  shippingCents: number;
  totalCents: number;
  currency: string;
  locale: string;
  shippingFlatCents: number;
  freeShippingThresholdCents: number;
  issues: QuoteIssue[];
}

export const MAX_LINES = 50;
export const MAX_QUANTITY = 20;

export function normalizeVariantId(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim().toLowerCase();
  if (!/^v\d{1,12}$/.test(trimmed)) return null;
  return trimmed;
}

export function clampQuantity(input: unknown): number {
  const value = typeof input === "number" ? input : Number(input);
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_QUANTITY, Math.trunc(value)));
}

export function computeQuote(
  catalog: Catalog,
  settings: StoreSettings,
  items: QuoteItemInput[],
): Quote {
  const lines: QuoteLine[] = [];
  const issues: QuoteIssue[] = [];
  const seen = new Set<string>();

  for (const item of items.slice(0, MAX_LINES)) {
    const key = normalizeVariantId(item.variantId);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const entry = catalog.variants.get(variantKey(key));
    if (!entry) {
      issues.push({
        code: "unknown_item",
        message: "Un article de votre panier n'est plus disponible.",
        variantId: key,
      });
      continue;
    }

    const { product, variant } = entry;
    if (!isPurchasable(product, variant, settings.stockTracking)) {
      issues.push({
        code: "unavailable",
        message: `${product.title} (${variant.optionValue}) n'est plus disponible.`,
        variantId: key,
      });
      continue;
    }

    const quantity = clampQuantity(item.quantity);
    if (settings.stockTracking && variant.stock < quantity) {
      issues.push({
        code: "insufficient_stock",
        message: `Il ne reste que ${variant.stock} pièce(s) pour ${product.title} (${variant.optionValue}).`,
        variantId: key,
      });
    }

    lines.push({
      variantId: key,
      productId: product.id,
      productHandle: product.handle,
      title: product.title,
      subtitle: product.subtitle,
      variantTitle: variant.optionValue,
      unitPriceCents: variant.priceCents,
      quantity,
      lineTotalCents: variant.priceCents * quantity,
      imageUrl: product.imageUrl,
      maxQuantity: settings.stockTracking ? variant.stock : null,
    });
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);

  // Remise « look complet » : -10 % dès que les 3 pièces d'un look sont dans le panier.
  const remaining = new Map<number, number>();
  for (const line of lines) {
    remaining.set(line.productId, (remaining.get(line.productId) ?? 0) + line.quantity);
  }

  const lowestUnitPrice = (productId: number): number => {
    let lowest = Number.POSITIVE_INFINITY;
    for (const line of lines) {
      if (line.productId === productId) lowest = Math.min(lowest, line.unitPriceCents);
    }
    return Number.isFinite(lowest) ? lowest : 0;
  };

  const discounts: QuoteDiscount[] = [];
  if (settings.bundleDiscountPercent > 0) {
    for (const look of catalog.looks) {
      const productIds = Array.from(
        new Set(
          look.productHandles
            .map((handle) => catalog.byHandle.get(handle)?.id)
            .filter((id): id is number => typeof id === "number"),
        ),
      );
      if (productIds.length < 2) continue;
      if (!productIds.every((id) => (remaining.get(id) ?? 0) > 0)) continue;

      const units = Math.min(...productIds.map((id) => remaining.get(id) ?? 0));
      if (units <= 0) continue;

      const bundleValue = productIds.reduce((sum, id) => sum + lowestUnitPrice(id) * units, 0);
      const amountCents = percentOf(bundleValue, settings.bundleDiscountPercent);
      if (amountCents <= 0) continue;

      discounts.push({ lookId: look.id, lookName: look.name, amountCents, units });
      for (const id of productIds) remaining.set(id, (remaining.get(id) ?? 0) - units);
    }
  }

  const discountCents = Math.min(
    subtotalCents,
    discounts.reduce((sum, discount) => sum + discount.amountCents, 0),
  );

  const payable = subtotalCents - discountCents;
  const freeShipping =
    settings.shippingFlatCents === 0 ||
    (settings.freeShippingThresholdCents > 0 && payable >= settings.freeShippingThresholdCents);
  const shippingCents = payable > 0 && !freeShipping ? settings.shippingFlatCents : 0;

  return {
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotalCents,
    discountCents,
    discounts,
    shippingCents,
    totalCents: payable + shippingCents,
    currency: settings.currency,
    locale: settings.locale,
    shippingFlatCents: settings.shippingFlatCents,
    freeShippingThresholdCents: settings.freeShippingThresholdCents,
    issues,
  };
}
