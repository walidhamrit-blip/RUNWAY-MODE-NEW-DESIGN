/**
 * Génère un aperçu autonome de la façade : un seul fichier HTML où le CSS, le JS
 * et tous les visuels sont embarqués (data URI). Aucune requête réseau, donc
 * aucun domaine à autoriser dans un antivirus ou un filtre web.
 *
 *   node tools/standalone-preview.mjs [--out apercu-boutique.html] [--api http://127.0.0.1:8787]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const outFile = arg("--out", "apercu-boutique.html");
const apiBase = arg("--api", "http://127.0.0.1:8787");

const MIME = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

function walk(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const files = walk("public/assets");
const dataUris = new Map(
  files.map((file) => {
    const url = `/${file.replace(/^public\//, "")}`;
    const mime = MIME[extname(file)] ?? "application/octet-stream";
    return [url, `data:${mime};base64,${readFileSync(file).toString("base64")}`];
  }),
);
// Le favicon est aussi référencé depuis /public.
dataUris.set("/favicon.ico", dataUris.get("/assets/favicon.svg") ?? "");

let html = readFileSync("public/index.html", "utf8");

// CSS et JS externes → embarqués.
html = html.replace(
  /<link rel="stylesheet" href="(\/assets\/[^"]+)">/g,
  (_match, url) => `<style>\n${readFileSync(`public${url}`, "utf8")}\n</style>`,
);
html = html.replace(
  /<script src="(\/assets\/[^"]+)"><\/script>/g,
  (_match, url) => `<script>\n${readFileSync(`public${url}`, "utf8")}\n</script>`,
);

// Catalogue réel injecté (sinon la façade utilise son catalogue de secours).
try {
  const response = await fetch(`${apiBase}/api/store`);
  if (response.ok) {
    const payload = (await response.json()).catalog;
    const json = JSON.stringify(payload)
      .replace(/<\/script/gi, "<\\/script")
      .replace(/<\/style/gi, "<\\/style")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
    html = html.replace(
      "<!-- RUNWAY_BOOTSTRAP -->",
      `<script>window.__RUNWAY_BOOTSTRAP__={catalog:${json}};</script>`,
    );
  }
} catch {
  console.warn("catalogue indisponible, la façade utilisera son catalogue de secours");
}

// Tous les visuels/polices → data URI (chemins les plus longs d'abord).
const urls = [...dataUris.keys()].sort((a, b) => b.length - a.length);
for (const url of urls) {
  const uri = dataUris.get(url);
  if (!uri) continue;
  html = html.split(url).join(uri);
}

writeFileSync(outFile, html);
console.log(`${outFile} — ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} Mo, 0 requête réseau`);
