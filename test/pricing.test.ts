import { describe, expect, it } from "vitest";
import { computeQuote, normalizeVariantId, clampQuantity } from "../src/lib/pricing";
import { catalog, settings } from "./helpers";

describe("computeQuote", () => {
  const cat = catalog();

  it("retourne zéro pour un panier vide", () => {
    const quote = computeQuote(cat, settings(), []);
    expect(quote.lines).toEqual([]);
    expect(quote.subtotalCents).toBe(0);
    expect(quote.shippingCents).toBe(0);
    expect(quote.totalCents).toBe(0);
    expect(quote.issues).toEqual([]);
  });

  it("facture la livraison sous le seuil", () => {
    const quote = computeQuote(cat, settings(), [{ variantId: "v4", quantity: 1 }]);
    expect(quote.subtotalCents).toBe(5900);
    expect(quote.shippingCents).toBe(590);
    expect(quote.totalCents).toBe(6490);
  });

  it("offre la livraison au-dessus du seuil", () => {
    const quote = computeQuote(cat, settings(), [{ variantId: "v1", quantity: 1 }]);
    expect(quote.shippingCents).toBe(0);
    expect(quote.totalCents).toBe(19900);
  });

  it("applique 10 % dès que le look complet est réuni", () => {
    const quote = computeQuote(cat, settings(), [
      { variantId: "v1", quantity: 1 },
      { variantId: "v3", quantity: 1 },
      { variantId: "v4", quantity: 1 },
    ]);
    expect(quote.subtotalCents).toBe(45700);
    expect(quote.discountCents).toBe(4570);
    expect(quote.discounts).toHaveLength(1);
    expect(quote.discounts[0]?.lookName).toBe("The Look");
    expect(quote.totalCents).toBe(41130);
  });

  it("limite la remise aux quantités communes des trois pièces", () => {
    const quote = computeQuote(cat, settings(), [
      { variantId: "v1", quantity: 2 },
      { variantId: "v3", quantity: 1 },
      { variantId: "v4", quantity: 1 },
    ]);
    expect(quote.discountCents).toBe(4570);
    expect(quote.subtotalCents).toBe(65600);
  });

  it("n'applique aucune remise si une pièce du look manque", () => {
    const quote = computeQuote(cat, settings(), [
      { variantId: "v1", quantity: 1 },
      { variantId: "v3", quantity: 1 },
    ]);
    expect(quote.discountCents).toBe(0);
  });

  it("signale une variante en rupture et l'écarte du panier", () => {
    const quote = computeQuote(cat, settings(), [
      { variantId: "v2", quantity: 1 },
      { variantId: "v1", quantity: 1 },
    ]);
    expect(quote.lines).toHaveLength(1);
    expect(quote.issues[0]?.code).toBe("unavailable");
  });

  it("signale un stock insuffisant mais plafonne la quantité", () => {
    const quote = computeQuote(cat, settings(), [{ variantId: "v1", quantity: 9 }]);
    expect(quote.issues[0]?.code).toBe("insufficient_stock");
    expect(quote.lines[0]?.quantity).toBe(9);
    expect(quote.lines[0]?.maxQuantity).toBe(5);
  });

  it("ignore les identifiants inconnus", () => {
    const quote = computeQuote(cat, settings(), [{ variantId: "v999", quantity: 1 }]);
    expect(quote.lines).toHaveLength(0);
    expect(quote.issues[0]?.code).toBe("unknown_item");
  });

  it("dédoublonne les lignes envoyées deux fois", () => {
    const quote = computeQuote(cat, settings(), [
      { variantId: "v4", quantity: 1 },
      { variantId: "v4", quantity: 2 },
    ]);
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0]?.quantity).toBe(1);
  });

  it("permet la vente sans suivi de stock", () => {
    const quote = computeQuote(cat, settings({ stockTracking: false }), [
      { variantId: "v2", quantity: 1 },
    ]);
    expect(quote.lines).toHaveLength(1);
    expect(quote.lines[0]?.maxQuantity).toBeNull();
    expect(quote.issues).toEqual([]);
  });

  it("respecte une remise désactivée", () => {
    const quote = computeQuote(cat, settings({ bundleDiscountPercent: 0 }), [
      { variantId: "v1", quantity: 1 },
      { variantId: "v3", quantity: 1 },
      { variantId: "v4", quantity: 1 },
    ]);
    expect(quote.discountCents).toBe(0);
    expect(quote.totalCents).toBe(45700);
  });

  it("respecte les frais de port offerts en permanence", () => {
    const quote = computeQuote(cat, settings({ shippingFlatCents: 0 }), [
      { variantId: "v4", quantity: 1 },
    ]);
    expect(quote.shippingCents).toBe(0);
    expect(quote.totalCents).toBe(5900);
  });
});

describe("normalizeVariantId / clampQuantity", () => {
  it("accepte uniquement le format v<nombre>", () => {
    expect(normalizeVariantId("v12")).toBe("v12");
    expect(normalizeVariantId(" V7 ")).toBe("v7");
    expect(normalizeVariantId("12")).toBeNull();
    expect(normalizeVariantId("v-1")).toBeNull();
    expect(normalizeVariantId(null)).toBeNull();
    expect(normalizeVariantId("<script>")).toBeNull();
  });

  it("borne les quantités entre 1 et 20", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(-5)).toBe(1);
    expect(clampQuantity(3.7)).toBe(3);
    expect(clampQuantity(999)).toBe(20);
    expect(clampQuantity("2")).toBe(2);
    expect(clampQuantity("abc")).toBe(1);
  });
});
