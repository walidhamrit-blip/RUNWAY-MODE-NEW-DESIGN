/**
 * Détoure les personnes des photos de défilé (fond studio uni → transparent).
 *
 * Le fond est un cyclorama avec un vignettage : on modélise sa couleur ligne par
 * ligne à partir des bords gauche/droit (interpolation horizontale), puis on
 * remplit par diffusion depuis les bords. Les pixels proches du fond deviennent
 * semi-transparents pour éviter le liseré beige sur les cheveux et les épaules.
 *
 *   node tools/cutout-subjects.mjs [--preview]
 *
 * Sortie : public/assets/lookbook/cut/look-N.webp (mêmes dimensions, alpha).
 */
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import sharp from "sharp";

const SOURCE_DIR = "public/assets/lookbook";
const OUT_DIR = "public/assets/lookbook/cut";
const EDGE = 3; // épaisseur du bord échantillonné
const T_SOLID = 13; // écart au fond toléré en direct
const T_FEATHER = 30; // entre les deux : dégradé d'opacité
const T_HOLE = T_FEATHER; // une zone « enfermée » est du fond si elle reste sous ce seuil
const T_FILL = 42; // tolérance : le fond et ses ombres, pas les vêtements
const EDGE_T = 5; // contraste (Sobel) à partir duquel un pixel est un contour

const preview = process.argv.includes("--preview");

mkdirSync(OUT_DIR, { recursive: true });

const dist = (a, b, c, r, g, bl) =>
  Math.max(Math.abs(a - r), Math.abs(b - g), Math.abs(c - bl));

/** Couleur de fond par ligne, interpolée entre les bords gauche et droit. */
function backgroundModel(pixels, width, height, channels) {
  const rows = new Array(height);
  let last = null;
  for (let y = 0; y < height; y += 1) {
    const sample = (x0, step) => {
      const out = [0, 0, 0];
      for (let i = 0; i < EDGE; i += 1) {
        const index = (y * width + x0 + i * step) * channels;
        out[0] += pixels[index];
        out[1] += pixels[index + 1];
        out[2] += pixels[index + 2];
      }
      return out.map((value) => value / EDGE);
    };
    const left = sample(0, 1);
    const right = sample(width - EDGE, 1);
    const row = left.map((value, channel) => (value + right[channel]) / 2);
    // Une ligne où la personne touche le bord ne donne pas une couleur de fond
    // fiable : on hérite de la ligne valide précédente.
    if (last && dist(...row, ...last) > 45) rows[y] = last.slice();
    else {
      rows[y] = { left, right, mean: row };
      last = row;
    }
  }
  // Deuxième passe : comble les lignes héritées avec leurs voisines valides.
  for (let y = 0; y < height; y += 1) {
    if (Array.isArray(rows[y])) continue;
    let above = y - 1;
    while (above >= 0 && Array.isArray(rows[above])) above -= 1;
    let below = y + 1;
    while (below < height && Array.isArray(rows[below])) below += 1;
    rows[y] = (below < height ? rows[below] : rows[above]).left
      ? { left: (rows[below] ?? rows[above]).left, right: (rows[below] ?? rows[above]).right, mean: (rows[below] ?? rows[above]).mean }
      : { left: rows[y], right: rows[y], mean: rows[y] };
  }
  return rows;
}

async function cutout(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const pixels = new Uint8ClampedArray(data);
  const model = backgroundModel(pixels, width, height, channels);

  const bgAt = (x, y) => {
    const row = model[y];
    if (row.left && row.right) {
      const t = x / (width - 1);
      return [
        row.left[0] + (row.right[0] - row.left[0]) * t,
        row.left[1] + (row.right[1] - row.left[1]) * t,
        row.left[2] + (row.right[2] - row.left[2]) * t,
      ];
    }
    return row.mean;
  };

  const distanceAt = (x, y) => {
    const index = (y * width + x) * channels;
    const bg = bgAt(x, y);
    return dist(pixels[index], pixels[index + 1], pixels[index + 2], bg[0], bg[1], bg[2]);
  };

  // Carte de contours (Sobel sur la luminance lissée) : les ombres du fond sont
  // des dégradés doux, les bords d'un vêtement sont des ruptures franches.
  const lum = new Float32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const o = i * channels;
    lum[i] = 0.299 * pixels[o] + 0.587 * pixels[o + 1] + 0.114 * pixels[o + 2];
  }
  const smooth = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const c = y * width + x;
      smooth[c] =
        (lum[c] * 4 +
          lum[c - 1] +
          lum[c + 1] +
          lum[c - width] +
          lum[c + width]) /
        8;
    }
  }
  for (let x = 0; x < width; x += 1) {
    smooth[x] = smooth[width + x] ?? lum[x];
    smooth[(height - 1) * width + x] = smooth[(height - 2) * width + x] ?? lum[(height - 1) * width + x];
  }
  for (let y = 0; y < height; y += 1) {
    smooth[y * width] = smooth[y * width + 1] ?? lum[y * width];
    smooth[y * width + width - 1] = smooth[y * width + width - 2] ?? lum[y * width + width - 1];
  }
  const barriers = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const c = y * width + x;
      const gx =
        smooth[c - width + 1] + 2 * smooth[c + 1] + smooth[c + width + 1] -
        (smooth[c - width - 1] + 2 * smooth[c - 1] + smooth[c + width - 1]);
      const gy =
        smooth[c + width - 1] + 2 * smooth[c + width] + smooth[c + width + 1] -
        (smooth[c - width - 1] + 2 * smooth[c - width] + smooth[c - width + 1]);
      if (Math.sqrt(gx * gx + gy * gy) / 4 > EDGE_T) barriers[c] = 1;
    }
  }

  const visited = new Uint8Array(width * height);
  const queue = [];

  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const cell = y * width + x;
    if (visited[cell] || barriers[cell]) return;
    if (distanceAt(x, y) > T_FILL) return;
    visited[cell] = 1;
    queue.push(cell);
  };

  for (let x = 0; x < width; x += 1) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += 1) {
    push(0, y);
    push(width - 1, y);
  }

  while (queue.length) {
    const cell = queue.pop();
    const x = cell % width;
    const y = (cell - x) / width;
    pixels[cell * channels + 3] = 0;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  // Zones de fond enfermées dans la silhouette (entre les jambes, sous un bras) :
  // toute composante connexe dont *tous* les pixels restent proches du fond est
  // du fond, pas du vêtement. Un tee blanc, lui, contient du jean ou de la peau.
  const seen = new Uint8Array(width * height);
  for (let start_y = 0; start_y < height; start_y += 1) {
    for (let start_x = 0; start_x < width; start_x += 1) {
      const cell0 = start_y * width + start_x;
      if (seen[cell0] || pixels[cell0 * channels + 3] === 0) continue;
      const component = [cell0];
      const stack = [cell0];
      seen[cell0] = 1;
      let backgroundLike = true;
      while (stack.length) {
        const cell = stack.pop();
        const x = cell % width;
        const y = (cell - x) / width;
        if (backgroundLike && distanceAt(x, y) > T_HOLE) backgroundLike = false;
        const neighbours = [
          x + 1 < width ? cell + 1 : -1,
          x > 0 ? cell - 1 : -1,
          y + 1 < height ? cell + width : -1,
          y > 0 ? cell - width : -1,
        ];
        for (const next of neighbours) {
          if (next < 0 || seen[next] || pixels[next * channels + 3] === 0) continue;
          seen[next] = 1;
          component.push(next);
          stack.push(next);
        }
      }
      if (backgroundLike) {
        for (const cell of component) pixels[cell * channels + 3] = 0;
      }
    }
  }

  // Contour : opacité progressive pour fondre le liseré de fond dans le sujet.
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const cell = y * width + x;
      const index = cell * channels;
      if (pixels[index + 3] === 0) continue;
      const distance = distanceAt(x, y);
      if (distance > T_FEATHER) continue;
      const neighbours = [cell - 1, cell + 1, cell - width, cell + width];
      if (!neighbours.some((neighbour) => pixels[neighbour * channels + 3] === 0)) continue;
      const ratio = (distance - T_SOLID) / (T_FEATHER - T_SOLID);
      pixels[index + 3] = Math.round(255 * Math.max(0.1, Math.min(1, ratio)));
    }
  }

  const out = join(OUT_DIR, `${basename(file, extname(file))}.webp`);
  writeFileSync(
    out,
    await sharp(Buffer.from(pixels), { raw: { width, height, channels } })
      .webp({ quality: 90, effort: 6, alphaQuality: 100 })
      .toBuffer(),
  );
  return out;
}

const files = readdirSync(SOURCE_DIR)
  .filter((file) => /^look-\d+\.webp$/.test(file))
  .sort();

for (const file of files) {
  console.log(await cutout(join(SOURCE_DIR, file)));
}

if (preview) {
  const files2 = files;
  const cell = 240;
  const backgrounds = [
    { r: 243, g: 241, b: 236, alpha: 1 }, // papier du site
    { r: 210, g: 40, b: 200, alpha: 1 }, // magenta : révèle les halos
  ];
  const layers = [];
  let x = 0;
  for (const background of backgrounds) {
    for (const file of files2) {
      const cut = await sharp(join(OUT_DIR, file)).resize({ height: cell - 12 }).toBuffer();
      const meta = await sharp(cut).metadata();
      layers.push({
        input: await sharp({ create: { width: cell, height: cell - 12, channels: 4, background } })
          .composite([{ input: cut, left: 0, top: 0 }])
          .png()
          .toBuffer(),
        left: x,
        top: 6,
      });
      void meta;
      x += cell;
    }
  }
  await sharp({ create: { width: x, height: cell, channels: 3, background: '#ffffff' } })
    .composite(layers)
    .png()
    .toFile(".tmp-cut.png");
  console.log(".tmp-cut.png");
}
