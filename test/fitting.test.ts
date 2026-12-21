/**
 * Simulateur d'essayage : la page doit exposer les trois familles de pièces,
 * proposer les mannequins homme/femme et les coupes, et rester 100 % first-party.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderCollectionPage } from "../src/pages/collection";
import { renderFittingPage } from "../src/pages/fitting";
import { catalog, product, settings, variant } from "./helpers";

const fittingJs = readFileSync("public/assets/fitting.js", "utf8");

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
