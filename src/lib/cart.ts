/** Validation du panier envoyé par le navigateur. */

import { clampQuantity, MAX_LINES, normalizeVariantId, type QuoteItemInput } from "./pricing";

export interface ParsedCart {
  items: QuoteItemInput[];
  error?: string;
}

export function parseCartPayload(body: unknown): ParsedCart {
  if (!body || typeof body !== "object") return { items: [], error: "Panier invalide." };
  const rawItems = (body as { items?: unknown }).items;
  if (!Array.isArray(rawItems)) return { items: [], error: "Panier invalide." };

  const items: QuoteItemInput[] = [];
  const seen = new Set<string>();
  for (const raw of rawItems) {
    if (!raw || typeof raw !== "object") continue;
    const variantId = normalizeVariantId((raw as { variantId?: unknown }).variantId);
    if (!variantId || seen.has(variantId)) continue;
    seen.add(variantId);
    items.push({
      variantId,
      quantity: clampQuantity((raw as { quantity?: unknown }).quantity),
    });
    if (items.length >= MAX_LINES) break;
  }

  if (items.length === 0) return { items: [], error: "Votre panier est vide." };
  return { items };
}
