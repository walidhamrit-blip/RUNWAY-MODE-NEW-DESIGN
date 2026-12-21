import { describe, expect, it } from "vitest";
import { formatMoney, parseMoneyToCents, percentOf } from "../src/lib/money";

describe("formatMoney", () => {
  it("formate en euros français", () => {
    expect(formatMoney(19900, "EUR", "fr-FR")).toMatch(/^199,00\s?€$/);
  });

  it("formate les centimes", () => {
    expect(formatMoney(49230, "EUR", "fr-FR")).toMatch(/^492,30\s?€$/);
  });

  it("retombe sur un format simple si la devise est inconnue", () => {
    expect(formatMoney(1000, "XXX", "fr-FR")).toBeTruthy();
  });

  it("gère les valeurs invalides", () => {
    expect(formatMoney(Number.NaN, "EUR", "fr-FR")).toMatch(/^0,00/);
  });
});

describe("parseMoneyToCents", () => {
  it("accepte les formats courants", () => {
    expect(parseMoneyToCents("149")).toBe(14900);
    expect(parseMoneyToCents("149,50")).toBe(14950);
    expect(parseMoneyToCents("149.50")).toBe(14950);
    expect(parseMoneyToCents("1 234,56 €")).toBe(123456);
    expect(parseMoneyToCents("1,234.56")).toBe(123456);
    expect(parseMoneyToCents("  ")).toBeNull();
  });

  it("refuse les montants invalides", () => {
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("-10")).toBeNull();
    expect(parseMoneyToCents("")).toBeNull();
  });
});

describe("percentOf", () => {
  it("arrondit au centime", () => {
    expect(percentOf(45700, 10)).toBe(4570);
    expect(percentOf(999, 10)).toBe(100);
    expect(percentOf(0, 10)).toBe(0);
  });
});
