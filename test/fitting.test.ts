/**
 * Simulateur d'essayage : la page doit exposer les trois familles de pièces,
 * proposer les mannequins homme/femme et les coupes, et rester 100 % first-party.
 */
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import type { Catalog, Product } from "../src/lib/catalog";
import { renderCollectionPage } from "../src/pages/collection";
import { renderFittingPage } from "../src/pages/fitting";
import { catalog, product, settings, variant } from "./helpers";

const fittingJs = readFileSync("public/assets/fitting.js", "utf8");
const storeJs = readFileSync("public/assets/store.js", "utf8");

/** Catalogue minimal couvrant les trois familles, une pièce par famille. */
function fittingCatalog(): Catalog {
  const top = product(1, "tee", "Tee Blanc", 19900, [variant(1, 1, "M", 19900, 5)], {
    category: "haut",
    fit: "regular",
  });
  const bottom = product(2, "jean", "Jean Ample", 13900, [variant(2, 2, "32", 13900, 3)], {
    category: "bas",
    fit: "ample",
  });
  const shoe = product(3, "sneaker", "Sneaker", 14900, [variant(3, 3, "42", 14900, 2)], {
    category: "chaussure",
    fit: "regular",
  });
  const products: Product[] = [top, bottom, shoe];
  return {
    products,
    productsById: new Map(products.map((item) => [item.id, item])),
    byHandle: new Map(products.map((item) => [item.handle, item])),
    variants: new Map([
      ["v1", { product: top, variant: top.variants[0]! }],
      ["v2", { product: bottom, variant: bottom.variants[0]! }],
      ["v3", { product: shoe, variant: shoe.variants[0]! }],
    ]),
    looks: [
      {
        id: 1,
        name: "Le Classique",
        description: "Tee blanc, jean ample, sneaker.",
        imageUrl: "/assets/lookbook/look-1.webp",
        audience: "femme",
        position: 0,
        productHandles: ["tee", "jean", "sneaker"],
        items: [
          { handle: "tee", pinX: 46, pinY: 29 },
          { handle: "jean", pinX: 48, pinY: 61 },
          { handle: "sneaker", pinX: 46, pinY: 90 },
        ],
      },
    ],
  };
}

describe("essayage", () => {
  const base = {
    catalog: catalog(),
    settings: settings(),
    origin: "https://runway.store",
  };

  it("propose les mannequins homme et femme, mais pas les enfants", () => {
    const html = renderFittingPage(base);
    expect(html).toContain('name="audience" value="homme"');
    expect(html).toContain('name="audience" value="femme"');
    expect(html).not.toContain("garcon");
    expect(html).not.toContain("fille");
  });

  it("expose les trois familles de pièces et les trois coupes", () => {
    const html = renderFittingPage(base);
    expect(html).toContain('data-group="haut"');
    expect(html).toContain('data-group="bas"');
    expect(html).toContain('data-group="chaussure"');
    for (const fit of ["slim", "regular", "ample"]) {
      expect(html).toContain(`name="fit" value="${fit}"`);
    }
  });

  it("préremplit le mannequin et la coupe depuis l'URL", () => {
    const html = renderFittingPage({ ...base, audience: "femme", fit: "slim" });
    expect(html).toContain('<div class="fitting" data-fitting data-audience="femme" data-fit="slim">');
    expect(html).toContain('name="audience" value="femme" checked');
    expect(html).toContain('name="fit" value="slim" checked');
  });

  it("injecte le catalogue et les looks avec leurs pins", () => {
    const html = renderFittingPage(base);
    const payload = html.match(/window\.__RUNWAY_FITTING__=(\{.*?\});<\/script>/);
    expect(payload).toBeTruthy();
    const data = JSON.parse((payload as RegExpMatchArray)[1] as string);
    expect(data.items).toHaveLength(3);
    expect(data.items[0]).toMatchObject({ category: "haut", fit: "regular" });
    expect(data.looks[0].items[0]).toMatchObject({ handle: "tee", pinX: 46, pinY: 29 });
  });

  it("le script d'essayage ne fait aucune requête réseau", () => {
    expect(fittingJs).not.toContain("fetch(");
    expect(fittingJs).not.toContain("http");
    expect(fittingJs).toContain("RWStore");
  });

  it("compose la tenue : tuiles, total, remise look et bouton d'ajout", () => {
    const html = renderFittingPage({ ...base, catalog: fittingCatalog() });
    const dom = new JSDOM(html.replace(/<script src="[^"]+"><\/script>/g, ""), {
      runScripts: "dangerously",
      url: "https://runway.store/essayage",
      pretendToBeVisual: true,
    });
    const { document } = dom.window;
    (dom.window as unknown as { RWStore: unknown }).RWStore = {
      addEntries: () => 3,
    };
    new dom.window.Function(storeJs)();
    new dom.window.Function(fittingJs)();

    // Rien de sélectionné : board vide.
    expect(document.querySelectorAll("[data-board-tiles] .tile")).toHaveLength(0);

    for (const handle of ["tee", "jean", "sneaker"]) {
      const input = document.querySelector(
        `[data-pick][data-handle="${handle}"] input`,
      ) as HTMLInputElement;
      input.checked = true;
      input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    }

    // Trois tuiles numérotées, total avec remise de 10 %.
    expect(document.querySelectorAll("[data-board-tiles] .tile")).toHaveLength(3);
    expect(document.querySelectorAll("[data-board-tiles] .tile__index")).toHaveLength(3);
    const total = document.querySelector("[data-board-total]")?.textContent ?? "";
    expect(total).toMatch(/438,30/); // (199 + 139 + 149) = 487 € − 10 % = 438,30 €
    const add = document.querySelector("[data-board-add]") as HTMLButtonElement;
    expect(add.disabled).toBe(false);
  });

  it("affiche la photo du look quand la combinaison existe", () => {
    const html = renderFittingPage({ ...base, catalog: fittingCatalog(), audience: "femme" });
    const dom = new JSDOM(html.replace(/<script src="[^"]+"><\/script>/g, ""), {
      runScripts: "dangerously",
      url: "https://runway.store/essayage",
      pretendToBeVisual: true,
    });
    const { document } = dom.window;
    new dom.window.Function(storeJs)();
    new dom.window.Function(fittingJs)();

    for (const handle of ["tee", "jean", "sneaker"]) {
      const input = document.querySelector(
        `[data-pick][data-handle="${handle}"] input`,
      ) as HTMLInputElement;
      input.checked = true;
      input.dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    }

    const media = document.querySelector("[data-board-media]") as HTMLImageElement;
    expect(media.hidden).toBe(false);
    expect(media.getAttribute("src")).toBe("/assets/lookbook/look-1.webp");
    expect(document.querySelector("[data-board-badge]")?.textContent).toBe("Look du défilé");
  });

  it("filtre la collection par coupe et par famille", () => {
    const jean = product(4, "jean", "Jean", 12900, [variant(9, 4, "32", 12900, 4)], {
      category: "bas",
      fit: "slim",
    });
    const withJean = { ...catalog(), products: [...catalog().products, jean] };
    const slim = renderCollectionPage({ ...base, catalog: withJean, fit: "slim" });
    expect(slim).toContain('class="product-card"');
    expect(slim).toContain("Jean");
    expect(slim).not.toContain(">Hoodie</a>");

    const bas = renderCollectionPage({ ...base, catalog: withJean, category: "bas" });
    expect(bas).toContain("Jean");
    expect(bas).not.toContain(">Cap</a>");
  });
});
