/**
 * Garantit que la boutique ne charge aucune ressource tierce : plus de proxy
 * d'images, plus de police distante, plus de lecture de pixels cross-origin.
 * C'est ce qui déclenchait les alertes antivirus dans le navigateur.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HTML_SECURITY_HEADERS, SECURITY_HEADERS } from "../src/lib/http";

const indexHtml = readFileSync("public/index.html", "utf8");
const cssFiles = readdirSync("public/assets").filter((file) => file.endsWith(".css"));
const jsFiles = readdirSync("public/assets").filter((file) => file.endsWith(".js"));
const css = cssFiles.map((file) => readFileSync(`public/assets/${file}`, "utf8")).join("\n");
const js = jsFiles.map((file) => readFileSync(`public/assets/${file}`, "utf8")).join("\n");

/** Toutes les URL absolues d'un texte, hors namespace XML (jamais requêté). */
function externalUrls(text: string): string[] {
  return Array.from(text.matchAll(/https?:\/\/[^\s"'`)<>,]+/g))
    .map((match) => match[0])
    .filter((url) => !url.startsWith("http://www.w3.org/"));
}

describe("boutique 100 % first-party", () => {
  it("la façade ne référence aucun domaine externe", () => {
    expect(externalUrls(indexHtml)).toEqual([]);
  });

  it("les CSS et JS de la boutique ne référencent aucun domaine externe", () => {
    expect(externalUrls(css)).toEqual([]);
    expect(externalUrls(js)).toEqual([]);
  });

  it("plus aucun proxy d'images ni domaine de l'ancien hébergement", () => {
    for (const needle of ["weserv", "reel-ref", "vercel.app", "myshopify"]) {
      expect(indexHtml).not.toContain(needle);
      expect(css).not.toContain(needle);
      expect(js).not.toContain(needle);
    }
  });

  it("ne lit plus les pixels d'une image (crossOrigin + canvas)", () => {
    expect(indexHtml).not.toContain("crossOrigin");
    expect(indexHtml).not.toContain("getImageData");
    expect(indexHtml).not.toContain("drawImage");
    expect(indexHtml).not.toContain("data-probe");
  });

  it("n'importe plus de police distante", () => {
    expect(indexHtml).not.toContain("@font-face");
    expect(css).not.toContain("@font-face");
    expect(css).not.toContain("Inter,");
  });

  it("chaque visuel /assets/… de la façade existe réellement", () => {
    const refs = Array.from(indexHtml.matchAll(/["'(](\/assets\/[^"')\s]+)/g)).map(
      (match) => match[1] as string,
    );
    expect(refs.length).toBeGreaterThan(10);
    const missing = Array.from(new Set(refs)).filter((ref) => !existsSync(`public${ref}`));
    expect(missing).toEqual([]);
  });

  it("les visuels du catalogue et des looks pointent vers /assets", () => {
    const seed = readdirSync("migrations")
      .filter((file) => file.endsWith(".sql"))
      .map((file) => readFileSync(`migrations/${file}`, "utf8"))
      .join("\n");
    expect(seed).not.toMatch(/https?:\/\//);
    const images = Array.from(seed.matchAll(/'(\/assets\/[^']+)'/g)).map((m) => m[1] as string);
    expect(images.length).toBeGreaterThan(10);
    const missing = Array.from(new Set(images)).filter((ref) => !existsSync(`public${ref}`));
    expect(missing).toEqual([]);
  });

  it("le Worker traite toutes les routes (aucune page ne peut tomber en 404 « asset »)", () => {
    const config = readFileSync("wrangler.jsonc", "utf8");
    const runWorkerFirst = config.match(/"run_worker_first":\s*(true|\[[^\]]*\])/);
    expect(runWorkerFirst).toBeTruthy();
    if (runWorkerFirst?.[1] !== "true") {
      // Si la liste redevient explicite, chaque page doit y figurer.
      for (const route of ["/essayage", "/collections/*", "/products/*", "/cart", "/checkout"]) {
        expect(runWorkerFirst?.[1]).toContain(route);
      }
    }
  });

  it("la CSP interdit les ressources externes et l'évaluation de script", () => {
    const csp = HTML_SECURITY_HEADERS["Content-Security-Policy"] ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("img-src 'self' data: blob:");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("https:");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("refresh-src");
    expect(SECURITY_HEADERS["X-Content-Type-Options"]).toBe("nosniff");
    expect(SECURITY_HEADERS["X-Frame-Options"]).toBe("DENY");
  });
});
