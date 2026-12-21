/**
 * Génère un aperçu autonome d'une page de la boutique : un seul fichier HTML où
 * le CSS, le JS et tous les visuels sont embarqués (data URI). Aucune requête
 * réseau, donc aucun domaine à autoriser dans un antivirus ou un filtre web.
 *
 *   node tools/standalone-preview.mjs                                   # façade → apercu-boutique.html
 *   node tools/standalone-preview.mjs --url /essayage --out apercu-essayage.html
 *
 * Le serveur de dev doit tourner (npm run dev) : la page est récupérée sur
 * http://127.0.0.1:8787 puis figée dans un fichier.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const pageUrl = arg("--url", "/");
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

const dataUris = new Map(
  walk("public/assets").map((file) => {
    const url = `/${file.replace(/^public\//, "")}`;
    const mime = MIME[extname(file)] ?? "application/octet-stream";
    return [url, `data:${mime};base64,${readFileSync(file).toString("base64")}`];
  }),
);

const response = await fetch(`${apiBase}${pageUrl}`);
if (!response.ok) {
  console.error(`Page ${pageUrl} indisponible (${response.status}) — le serveur de dev tourne-t-il ?`);
  process.exit(1);
}
let html = await response.text();

// Feuilles de style et scripts externes → embarqués.
html = html.replace(/<link[^>]*rel="stylesheet"[^>]*href="(\/assets\/[^"]+)"[^>]*>/g, (_match, url) =>
  `<style>\n${readFileSync(`public${url}`, "utf8")}\n</style>`,
);
html = html.replace(/<script([^>]*?)src="(\/assets\/[^"]+)"([^>]*)><\/script>/g, (_match, _a, url) =>
  `<script>\n${readFileSync(`public${url}`, "utf8")}\n</script>`,
);

// Visuels et polices → data URI (chemins les plus longs d'abord).
for (const url of [...dataUris.keys()].sort((a, b) => b.length - a.length)) {
  html = html.split(url).join(dataUris.get(url));
}

// Les URL absolues générées par le serveur de dev ne servent à rien hors ligne.
html = html.split(apiBase).join("");

// Les liens internes deviennent des ancres neutres (pas de serveur en local).
html = html.replace(/href="\/(?!#)[^"]*"/g, 'href="#"');

writeFileSync(outFile, html);
console.log(`${outFile} — ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} Mo, 0 requête réseau`);
