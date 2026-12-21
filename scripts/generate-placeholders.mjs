/**
 * Génère les visuels de démonstration auto-hébergés (SVG) :
 *  - 6 images de looks (défilé) dans public/assets/lookbook/
 *  - 8 images produits dans public/assets/products/
 *  - le logotype RUNWAY dans public/assets/brand/
 *
 * Aucun fichier externe : la boutique ne fait aucune requête vers un domaine
 * tiers (bon pour la vie privée, les antivirus et la CSP).
 *
 * Usage : node scripts/generate-placeholders.mjs
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (...parts) => join(root, "public", "assets", ...parts);

function write(path, contents) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
  console.log("écrit", path.replace(root + "/", ""));
}

/* ------------------------------------------------------------------ */
/* Logotype                                                            */
/* ------------------------------------------------------------------ */

write(
  out("brand", "runway-wordmark.svg"),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 44" width="220" height="44" role="img" aria-label="RUNWAY">
  <text x="0" y="32" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="9" fill="#151413">RUNWAY</text>
</svg>
`,
);

/* ------------------------------------------------------------------ */
/* Looks — silhouettes éditoriales                                     */
/* ------------------------------------------------------------------ */

const LOOKS = [
  { file: "look-1.svg", label: "The City Edit" },
  { file: "look-2.svg", label: "Gallery Opening" },
  { file: "look-3.svg", label: "Gallery Opening" },
  { file: "look-4.svg", label: "Studio Day" },
  { file: "look-5.svg", label: "Studio Day" },
  { file: "look-6.svg", label: "Studio Day" },
];

function lookSvg(index, label) {
  const variants = [
    { hem: 1210, spread: 54, shoulder: 235, arm: "long", tone: "#191816" },
    { hem: 1080, spread: 38, shoulder: 225, arm: "long", tone: "#1c1b18" },
    { hem: 1300, spread: 66, shoulder: 240, arm: "loose", tone: "#171614" },
    { hem: 1160, spread: 24, shoulder: 230, arm: "long", tone: "#1b1a17" },
    { hem: 1040, spread: 48, shoulder: 246, arm: "loose", tone: "#141311" },
    { hem: 1240, spread: 34, shoulder: 228, arm: "long", tone: "#1d1c19" },
  ];
  const v = variants[index % variants.length];
  const cx = 540;
  const hip = 1140;
  const legTop = v.hem - 40;
  const leftLeg = cx - v.spread - 52;
  const rightLeg = cx + v.spread - 52;
  const armPad = v.arm === "loose" ? 34 : 14;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f7f6f4"/>
      <stop offset="0.7" stop-color="#eeedeb"/>
      <stop offset="1" stop-color="#e4e2de"/>
    </linearGradient>
    <linearGradient id="cloth" x1="0.15" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#2c2a27"/>
      <stop offset="0.55" stop-color="${v.tone}"/>
      <stop offset="1" stop-color="#0d0c0b"/>
    </linearGradient>
    <linearGradient id="skin" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#24221f"/>
      <stop offset="1" stop-color="#151412"/>
    </linearGradient>
  </defs>

  <rect width="1080" height="1920" fill="url(#bg)"/>
  <ellipse cx="${cx}" cy="1748" rx="300" ry="42" fill="#000" opacity="0.07"/>

  <!-- jambes -->
  <path d="M ${leftLeg + 24} ${legTop} L ${leftLeg + 104} ${legTop} L ${leftLeg + 92} 1620 L ${leftLeg + 30} 1620 Z" fill="#171614"/>
  <path d="M ${rightLeg + 24} ${legTop} L ${rightLeg + 104} ${legTop} L ${rightLeg + 92} 1620 L ${rightLeg + 30} 1620 Z" fill="#171614"/>
  <!-- chaussures -->
  <rect x="${leftLeg + 6}" y="1608" width="118" height="34" rx="16" fill="#0f0e0d"/>
  <rect x="${rightLeg + 6}" y="1608" width="118" height="34" rx="16" fill="#0f0e0d"/>

  <!-- manteau / pièce principale -->
  <path d="M ${cx - v.shoulder} 470
           C ${cx - v.shoulder - 18} 640, ${cx - v.shoulder - 34} 900, ${cx - v.shoulder - 10} ${v.hem}
           L ${cx + v.shoulder + 10} ${v.hem}
           C ${cx + v.shoulder + 34} 900, ${cx + v.shoulder + 18} 640, ${cx + v.shoulder} 470
           C ${cx + 120} 424, ${cx - 120} 424, ${cx - v.shoulder} 470 Z" fill="url(#cloth)"/>

  <!-- bras -->
  <path d="M ${cx - v.shoulder + 8} 500 C ${cx - v.shoulder - 40 - armPad} 760, ${cx - v.shoulder - 26 - armPad} 1040, ${cx - v.shoulder + 30} 1160 L ${cx - v.shoulder + 84} 1140 C ${cx - v.shoulder + 44} 980, ${cx - v.shoulder + 24} 740, ${cx - v.shoulder + 62} 520 Z" fill="#201f1c"/>
  <path d="M ${cx + v.shoulder - 8} 500 C ${cx + v.shoulder + 40 + armPad} 760, ${cx + v.shoulder + 26 + armPad} 1040, ${cx + v.shoulder - 30} 1160 L ${cx + v.shoulder - 84} 1140 C ${cx + v.shoulder - 44} 980, ${cx + v.shoulder - 24} 740, ${cx + v.shoulder - 62} 520 Z" fill="#201f1c"/>

  <!-- ceinture / pli -->
  <rect x="${cx - v.shoulder + 26}" y="${hip}" width="${(v.shoulder - 26) * 2}" height="16" fill="#000" opacity="0.22"/>
  <!-- ouverture du manteau -->
  <path d="M ${cx - 8} 470 L ${cx + 6} ${v.hem}" stroke="#000" stroke-opacity="0.18" stroke-width="5" fill="none"/>

  <!-- cou et tête -->
  <rect x="${cx - 26}" y="386" width="52" height="70" rx="18" fill="url(#skin)"/>
  <circle cx="${cx}" cy="300" r="92" fill="url(#skin)"/>
  <path d="M ${cx - 92} 286 C ${cx - 70} 206, ${cx + 74} 198, ${cx + 94} 292 C ${cx + 40} 250, ${cx - 44} 248, ${cx - 92} 286 Z" fill="#0d0c0b"/>

  <text x="${cx}" y="1846" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="24" letter-spacing="10" fill="#8f8a83">RUNWAY · ${String(index + 1).padStart(2, "0")}</text>
</svg>
`;
}

LOOKS.forEach((look, index) => {
  write(out("lookbook", look.file), lookSvg(index, look.label));
});

/* ------------------------------------------------------------------ */
/* Produits                                                            */
/* ------------------------------------------------------------------ */

const FRAME = `font-family="Helvetica, Arial, sans-serif"`;

function productFrame(width, height, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.6" y2="1">
      <stop offset="0" stop-color="#f4f3f1"/>
      <stop offset="1" stop-color="#e8e6e2"/>
    </linearGradient>
    <linearGradient id="piece" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#2a2825"/>
      <stop offset="0.6" stop-color="#1a1917"/>
      <stop offset="1" stop-color="#0e0d0c"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  ${body}
  <text x="${width - 18}" y="${height - 18}" text-anchor="end" ${FRAME} font-size="10" letter-spacing="4" fill="#a09b94">RUNWAY</text>
</svg>
`;
}

/** T-shirt / sweat / hoodie : silhouette de maille paramétrée. */
function knit({ width, height, label, wide = 1, hood = false, pocket = false, cuff = 1, neck = 0 }) {
  const cx = width / 2;
  const shoulderY = height * 0.2;
  const bodyTop = shoulderY + height * 0.03;
  const hem = height * 0.88;
  const halfShoulder = width * 0.27 * wide;
  const bodyHalf = width * 0.235 * wide;
  const sleeveOut = width * 0.45 * wide;
  const sleeveBottom = height * (0.52 + neck);
  const neckR = width * 0.055;

  const hoodShape = hood
    ? `<path d="M ${cx - neckR * 2.1} ${bodyTop - 4} C ${cx - neckR * 3.2} ${bodyTop - height * 0.11}, ${cx + neckR * 3.2} ${bodyTop - height * 0.11}, ${cx + neckR * 2.1} ${bodyTop - 4} C ${cx + neckR * 1.1} ${bodyTop + height * 0.045}, ${cx - neckR * 1.1} ${bodyTop + height * 0.045}, ${cx - neckR * 2.1} ${bodyTop - 4} Z" fill="#141311"/>
       <path d="M ${cx - 4} ${bodyTop + height * 0.02} L ${cx - 10} ${bodyTop + height * 0.14}" stroke="#c9c5bf" stroke-width="2" opacity="0.6"/>
       <path d="M ${cx + 6} ${bodyTop + height * 0.02} L ${cx + 12} ${bodyTop + height * 0.14}" stroke="#c9c5bf" stroke-width="2" opacity="0.6"/>`
    : "";

  const pocketShape = pocket
    ? `<path d="M ${cx - bodyHalf * 0.62} ${height * 0.6} h ${bodyHalf * 1.24} v ${height * 0.16} h ${-bodyHalf * 1.24} z" fill="#000" opacity="0.22"/>`
    : "";

  return productFrame(
    width,
    height,
    `<path d="M ${cx - bodyHalf} ${bodyTop}
        L ${cx - halfShoulder} ${shoulderY}
        C ${cx - halfShoulder - width * 0.06} ${shoulderY + height * 0.03}, ${cx - sleeveOut} ${sleeveBottom - height * 0.1}, ${cx - sleeveOut} ${sleeveBottom}
        L ${cx - bodyHalf - width * 0.03} ${sleeveBottom + height * 0.02}
        L ${cx - bodyHalf} ${hem}
        L ${cx + bodyHalf} ${hem}
        L ${cx + bodyHalf + width * 0.03} ${sleeveBottom + height * 0.02}
        L ${cx + sleeveOut} ${sleeveBottom}
        C ${cx + sleeveOut} ${sleeveBottom - height * 0.1}, ${cx + halfShoulder + width * 0.06} ${shoulderY + height * 0.03}, ${cx + halfShoulder} ${shoulderY}
        L ${cx + bodyHalf} ${bodyTop}
        C ${cx + neckR * 1.9} ${bodyTop + height * 0.05}, ${cx - neckR * 1.9} ${bodyTop + height * 0.05}, ${cx - bodyHalf} ${bodyTop} Z"
      fill="url(#piece)"/>
      <ellipse cx="${cx}" cy="${bodyTop + height * 0.012}" rx="${neckR * 1.75}" ry="${neckR * 0.72}" fill="#e8e6e2"/>
      <path d="M ${cx - bodyHalf + 8} ${hem - height * 0.06 * cuff} h ${bodyHalf * 2 - 16}" stroke="#000" stroke-opacity="0.18" stroke-width="3"/>
      ${hoodShape}
      ${pocketShape}`,
    label,
  );
}

function sneaker({ width, height, label, highTop = false }) {
  const cx = width / 2;
  const soleY = height * 0.76;
  const toe = width * 0.14;
  const heel = width * 0.85;
  const top = highTop ? height * 0.3 : height * 0.42;

  const upper = highTop
    ? `M ${cx - width * 0.24} ${soleY}
       C ${cx - width * 0.26} ${height * 0.52}, ${cx - width * 0.2} ${top}, ${cx - width * 0.08} ${top - height * 0.03}
       C ${cx + 0} ${top - height * 0.055}, ${cx + width * 0.06} ${top + height * 0.01}, ${cx + width * 0.1} ${top + height * 0.08}
       C ${cx + width * 0.19} ${height * 0.58}, ${cx + width * 0.28} ${height * 0.66}, ${cx + width * 0.34} ${soleY} Z`
    : `M ${cx - width * 0.24} ${soleY}
       C ${cx - width * 0.22} ${height * 0.53}, ${cx - width * 0.08} ${height * 0.46}, ${cx + width * 0.02} ${height * 0.5}
       C ${cx + width * 0.12} ${height * 0.54}, ${cx + width * 0.2} ${height * 0.62}, ${cx + width * 0.34} ${soleY} Z`;

  return productFrame(
    width,
    height,
    `<path d="${upper}" fill="url(#piece)"/>
     <path d="M ${cx - width * 0.27} ${soleY} H ${cx + width * 0.37}" stroke="#e8e6e2" stroke-width="${height * 0.075}" stroke-linecap="round"/>
     <path d="M ${cx - width * 0.27} ${soleY + height * 0.037} H ${cx + width * 0.37}" stroke="#0e0d0c" stroke-width="2" opacity="0.55"/>
     ${[0, 1, 2, 3].map((i) => {
       const x = cx - width * 0.02 + i * width * 0.055;
       const y = height * (highTop ? 0.47 : 0.53) + i * height * 0.055;
       return `<path d="M ${x} ${y} l ${width * 0.05} ${height * 0.035}" stroke="#d8d4ce" stroke-width="2.4" opacity="0.75"/>`;
     }).join("\n")}
     <path d="M ${cx - width * 0.2} ${soleY - height * 0.02} C ${cx - width * 0.1} ${height * 0.62}, ${cx + width * 0.04} ${height * 0.6}, ${cx + width * 0.16} ${height * 0.66}" stroke="#000" stroke-opacity="0.25" stroke-width="2" fill="none"/>
     <circle cx="${cx + width * 0.22}" cy="${height * 0.66}" r="${width * 0.012}" fill="#d8d4ce" opacity="0.7"/>`,
    label,
  );
}

const PRODUCTS = [
  {
    file: "tatum-5-orbit-copy.svg",
    render: () => sneaker({ width: 400, height: 400, label: "Air Jordan 12 Retro", highTop: true }),
  },
  {
    file: "tshirt.svg",
    render: () => knit({ width: 400, height: 563, label: "Tshirt" }),
  },
  {
    file: "sweatshirt.svg",
    render: () => knit({ width: 400, height: 581, label: "Sweatshirt", cuff: 1.4 }),
  },
  {
    file: "tatum-5-orbit.svg",
    render: () => sneaker({ width: 400, height: 400, label: "Tatum 5 Orbit" }),
  },
  {
    file: "hoodie-black.svg",
    render: () => knit({ width: 400, height: 536, label: "Hoodie Black", hood: true, pocket: true }),
  },
  {
    file: "sweatshirt-plus.svg",
    render: () =>
      knit({ width: 400, height: 610, label: "Sweatshirt Plus", wide: 1.12, cuff: 1.6 }),
  },
  {
    file: "hoodie.svg",
    render: () => knit({ width: 400, height: 555, label: "Hoodie", hood: true, pocket: true }),
  },
  {
    file: "air-jordan-12-retro-copy.svg",
    render: () => sneaker({ width: 400, height: 400, label: "Luka 5" }),
  },
];

for (const product of PRODUCTS) {
  write(out("products", product.file), product.render());
}

console.log("Visuels de démonstration générés.");
