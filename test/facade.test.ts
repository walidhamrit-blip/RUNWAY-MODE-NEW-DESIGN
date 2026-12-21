/**
 * Test d'intégration de la façade historique : le HTML de public/index.html est
 * chargé dans jsdom, store.js puis le script inline du défilé sont exécutés.
 * Objectif : garantir qu'aucune référence Shopify ne subsiste et que le panier
 * partagé fonctionne avec les variantes servies par l'API.
 */
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "../src/lib/catalog";
import { catalogForClient } from "../src/lib/catalog";
import { publicSettings } from "../src/lib/settings";
import { catalog, settings } from "./helpers";

const html = readFileSync("public/index.html", "utf8");
const storeJs = readFileSync("public/assets/store.js", "utf8");

function facadeScript(): string {
  const matches = Array.from(html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g));
  const main = matches
    .map((match) => match[1] ?? "")
    .sort((a, b) => b.length - a.length)[0];
  if (!main) throw new Error("script inline introuvable");
  return main;
}

function bootstrap(): string {
  const clientCatalog: Catalog = catalog();
  return JSON.stringify({
    settings: publicSettings(settings()),
    catalog: catalogForClient(clientCatalog),
  }).replace(/</g, "\\u003c");
}

describe("façade Try the Look", () => {
  let dom: JSDOM;
  let window: JSDOM["window"];

  beforeAll(() => {
    const doc = html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
      .replace(
        "<!-- RUNWAY_BOOTSTRAP -->",
        `<script>window.__RUNWAY_BOOTSTRAP__=${bootstrap()};</script>`,
      );

    dom = new JSDOM(doc, {
      runScripts: "dangerously",
      pretendToBeVisual: true,
      url: "https://runway.store/",
    });
    window = dom.window;

    const noop = () => {};
    class Observer {
      observe = noop;
      unobserve = noop;
      disconnect = noop;
      takeRecords = () => [];
    }
    const globals = window as unknown as Record<string, unknown>;
    globals.ResizeObserver = Observer;
    globals.IntersectionObserver = Observer;
    globals.matchMedia = () => ({
      matches: false,
      addEventListener: noop,
      removeEventListener: noop,
      addListener: noop,
      removeListener: noop,
    });
    // Les visuels distants ne sont pas chargés dans jsdom.
    globals.fetch = () => Promise.reject(new Error("offline"));

    window.eval(storeJs);
    window.eval(facadeScript());
  });

  it("ne contient aucune référence Shopify", () => {
    expect(html.toLowerCase()).not.toContain("shopify");
    expect(html).not.toContain("myshopify");
  });

  it("construit les panneaux de looks à partir du catalogue serveur", () => {
    expect(window.document.querySelectorAll("[data-rw-panel]").length).toBe(1);
    expect(window.document.querySelectorAll("[data-rw-card]").length).toBe(3);
    expect(
      window.document.querySelectorAll('.rw__name[href^="/products/"]').length,
    ).toBeGreaterThan(0);
  });

  it("utilise les prix du catalogue serveur (centimes, devise boutique)", () => {
    const price = window.document.querySelector(".rw__price")?.textContent ?? "";
    expect(price).toMatch(/199,00\s?€/);
  });

  it("partage le panier avec window.RWStore et met à jour le compteur", () => {
    const store = (window as unknown as { RWStore: { addEntries: (items: unknown[]) => number } }).RWStore;
    store.addEntries([{ variantId: "v8", quantity: 2 }]);
    const badge = window.document.querySelector("[data-cart-count]");
    expect(badge?.textContent).toBe("2");
  });

  it("n'ouvre pas de lien externe depuis les fiches produit", () => {
    const links = Array.from(window.document.querySelectorAll(".rw__items a"));
    const external = links.filter((link) => (link.getAttribute("href") ?? "").startsWith("http"));
    expect(external).toHaveLength(0);
  });
});
