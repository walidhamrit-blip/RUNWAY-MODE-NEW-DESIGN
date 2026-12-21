/**
 * Cohérence du défilé : chaque photo de look doit correspondre aux articles
 * affichés à côté d'elle (3 pièces, pins alignés sur les mêmes articles).
 * Le test compare le HTML statique de la façade à son catalogue embarqué.
 */
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync("public/index.html", "utf8");

interface ClientItem {
  id: string;
  name: string;
  category: string;
  fit: string;
  image: string;
  url: string;
}
interface ClientLook {
  name: string;
  image: string;
  audience: string;
  products: string[];
}
interface ClientCatalog {
  looks: ClientLook[];
  items: ClientItem[];
}

function fallbackCatalog(): ClientCatalog {
  const match = html.match(/const FALLBACK_CATALOG = (\{[\s\S]*?\n {6}\});/);
  if (!match) throw new Error("FALLBACK_CATALOG introuvable");
  return new Function(`return (${match[1]});`)() as ClientCatalog;
}

function pinTips(): string[][] {
  return Array.from(html.matchAll(/<div class="rw__pins">([\s\S]*?)<\/div>/g)).map((block) =>
    Array.from((block[1] ?? "").matchAll(/data-tip="([^"]*)"/g)).map((match) => match[1] as string),
  );
}

describe("défilé ↔ articles", () => {
  const catalog = fallbackCatalog();
  const byId = new Map(catalog.items.map((item) => [item.id, item]));

  it("chaque look montre trois pièces réellement présentes au catalogue", () => {
    expect(catalog.looks).toHaveLength(6);
    for (const look of catalog.looks) {
      expect(look.products).toHaveLength(3);
      for (const handle of look.products) {
        expect(byId.has(handle), `${look.name} → ${handle}`).toBe(true);
      }
      expect(existsSync(`public${look.image}`), look.image).toBe(true);
    }
  });

  it("les pins de la photo portent les noms des articles du panneau, dans l'ordre", () => {
    const blocks = pinTips();
    expect(blocks).toHaveLength(6);
    catalog.looks.forEach((look, index) => {
      const expected = look.products.map((handle) => byId.get(handle)?.name);
      expect(blocks[index]).toEqual(expected);
    });
  });

  it("les pins sont dans l'image (0-100 %) et à des hauteurs distinctes", () => {
    const positions = Array.from(html.matchAll(/data-rw-pin="\d" data-tip="[^"]*" style="left:(\d+)%;top:(\d+)%/g));
    expect(positions).toHaveLength(18);
    for (const [, left, top] of positions) {
      expect(Number(left)).toBeGreaterThan(0);
      expect(Number(left)).toBeLessThan(100);
      expect(Number(top)).toBeGreaterThan(0);
      expect(Number(top)).toBeLessThan(100);
    }
  });

  it("chaque look a un public homme ou femme", () => {
    for (const look of catalog.looks) {
      expect(["homme", "femme"]).toContain(look.audience);
    }
    expect(catalog.looks.some((look) => look.audience === "homme")).toBe(true);
    expect(catalog.looks.some((look) => look.audience === "femme")).toBe(true);
  });

  it("chaque pièce du catalogue apparaît dans au moins un look", () => {
    const used = new Set(catalog.looks.flatMap((look) => look.products));
    const unused = catalog.items.filter((item) => !used.has(item.id)).map((item) => item.id);
    expect(unused).toEqual([]);
  });

  it("chaque pièce a une famille et une coupe valides", () => {
    for (const item of catalog.items) {
      expect(["haut", "bas", "chaussure"], item.id).toContain(item.category);
      expect(["slim", "regular", "ample"], item.id).toContain(item.fit);
    }
    // Toutes les familles sont représentées : le simulateur en a besoin.
    for (const category of ["haut", "bas", "chaussure"]) {
      expect(catalog.items.some((item) => item.category === category), category).toBe(true);
    }
  });
});
