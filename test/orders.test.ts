import { describe, expect, it } from "vitest";
import { validateCustomer } from "../src/lib/orders";
import { sheetHeight } from "../src/lib/catalog";

const valid = {
  name: "Alex Martin",
  email: "alex@example.com",
  phone: "+33 6 12 34 56 78",
  line1: "12 rue de la Paix",
  line2: "",
  postalCode: "75002",
  city: "Paris",
  country: "FR",
  notes: "",
};

describe("validateCustomer", () => {
  it("accepte un client valide", () => {
    const { value, errors } = validateCustomer(valid);
    expect(errors).toEqual({});
    expect(value.name).toBe("Alex Martin");
    expect(value.country).toBe("FR");
  });

  it("exige les champs essentiels", () => {
    const { errors } = validateCustomer({});
    expect(Object.keys(errors).sort()).toEqual(["city", "email", "line1", "name", "postalCode"]);
  });

  it("refuse un e-mail invalide", () => {
    const { errors } = validateCustomer({ ...valid, email: "alex@" });
    expect(errors.email).toBeTruthy();
  });

  it("refuse un pays non ISO", () => {
    const { errors } = validateCustomer({ ...valid, country: "France" });
    expect(errors.country).toBeTruthy();
  });

  it("refuse un téléphone avec des lettres", () => {
    const { errors } = validateCustomer({ ...valid, phone: "appelez-moi" });
    expect(errors.phone).toBeTruthy();
  });

  it("tronque les valeurs trop longues", () => {
    const { value } = validateCustomer({ ...valid, name: "a".repeat(500) });
    expect(value.name.length).toBe(120);
  });
});

describe("sheetHeight", () => {
  it("déduit la hauteur de la vignette du ratio de l'image", () => {
    expect(sheetHeight({ imageWidth: 400, imageHeight: 563 })).toBe(225);
    expect(sheetHeight({ imageWidth: 400, imageHeight: 400 })).toBe(160);
    expect(sheetHeight({ imageWidth: 0, imageHeight: 400 })).toBeGreaterThanOrEqual(40);
  });
});
