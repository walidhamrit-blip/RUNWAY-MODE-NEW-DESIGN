import { describe, expect, it } from "vitest";
import { parseCartPayload } from "../src/lib/cart";

describe("parseCartPayload", () => {
  it("refuse les corps invalides", () => {
    expect(parseCartPayload(null).error).toBeTruthy();
    expect(parseCartPayload({}).error).toBeTruthy();
    expect(parseCartPayload({ items: "nope" }).error).toBeTruthy();
    expect(parseCartPayload({ items: [] }).error).toBeTruthy();
  });

  it("normalise les lignes valides", () => {
    const parsed = parseCartPayload({
      items: [
        { variantId: "v12", quantity: "2" },
        { variantId: "V13", quantity: 0 },
      ],
    });
    expect(parsed.error).toBeUndefined();
    expect(parsed.items).toEqual([
      { variantId: "v12", quantity: 2 },
      { variantId: "v13", quantity: 1 },
    ]);
  });

  it("ignore les variantes dupliquées ou malformées", () => {
    const parsed = parseCartPayload({
      items: [
        { variantId: "v1", quantity: 3 },
        { variantId: "v1", quantity: 5 },
        { variantId: "produit", quantity: 1 },
        { quantity: 1 },
        "v1",
        null,
      ],
    });
    expect(parsed.items).toEqual([{ variantId: "v1", quantity: 3 }]);
  });

  it("plafonne le nombre de lignes et les quantités", () => {
    const items = Array.from({ length: 80 }, (_, index) => ({
      variantId: `v${index + 1}`,
      quantity: 99,
    }));
    const parsed = parseCartPayload({ items });
    expect(parsed.items).toHaveLength(50);
    expect(parsed.items.every((item) => item.quantity === 20)).toBe(true);
  });
});
