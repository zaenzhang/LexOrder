#!/usr/bin/env node
// Regenerates every Lexorder icon from one vector source:
//   apps/desktop/resources/icons/icon-source.svg
//
//   node scripts/lexorder/generate-icons.mjs
//
// Each size is drawn from the vector at that exact pixel size, never shrunk
// from a large bitmap. Below 512 px the glyph is grid-fitted: the edges of its
// four horizontal strokes and two vertical stems are moved onto whole pixels
// (each edge moves by less than a pixel), so the strokes stay solid instead of
// blurring into grey bands at 16-48 px. Rerun after changing the source.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(repository, "apps/server/package.json"));
const { createCanvas, Path2D } = require("@napi-rs/canvas");

const desktopIcons = path.join(repository, "apps/desktop/resources/icons");
const source = readFileSync(path.join(desktopIcons, "icon-source.svg"), "utf8");

const DESIGN = 1024;
const plate = {
  inset: Number(attribute(source, "rect", "x")),
  radius: Number(attribute(source, "rect", "rx")),
  color: attribute(source, "rect", "fill"),
};
const glyph = { d: attribute(source, "path", "d"), color: attribute(source, "path", "fill") };
// The development build keeps the same mark on an amber plate, so it is told
// apart from an installed Lexorder in the taskbar, Dock and tray.
const DEV_PLATE = "#B45309";

// Stroke edges of the glyph in the 1024 design grid, measured from icon-source.svg.
// Update them if the glyph itself changes.
const ROWS = [[254, 302], [362, 410], [487, 535], [619, 666]];
const STEM_TOP = 152;
const STEM_BOTTOM = 870;
const STEMS = [[476, 573], [688, 771]];
const ROW_WEIGHT = 48;
const STEM_WEIGHTS = [97, 83];

function attribute(svg, element, name) {
  const tag = svg.match(new RegExp(`<${element}\\b[^>]*>`))?.[0];
  const value = tag?.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
  if (value === undefined) throw new Error(`icon-source.svg: <${element}> has no ${name}`);
  return value;
}

/** Integer placements for a run of strokes: nearest whole pixels, at least one pixel apart. */
function fitStrokes(strokes, weights, scale) {
  const widths = weights.map((weight) => Math.max(1, Math.round(weight * scale)));
  const ideal = strokes.map(([start, end], index) => ((start + end) * scale - widths[index]) / 2);
  let best = null;
  for (let mask = 0; mask < 1 << strokes.length; mask += 1) {
    const starts = ideal.map((value, index) => (mask >> index & 1 ? Math.ceil(value) : Math.floor(value)));
    let error = 0;
    let valid = true;
    for (let index = 0; index < starts.length; index += 1) {
      error += (starts[index] - ideal[index]) ** 2;
      if (index === 0) continue;
      const gap = starts[index] - starts[index - 1] - widths[index - 1];
      const idealGap = ideal[index] - ideal[index - 1] - widths[index - 1];
      if (gap < 1) valid = false;
      error += (gap - idealGap) ** 2;
    }
    if (valid && (!best || error < best.error)) best = { error, starts };
  }
  if (!best) throw new Error(`cannot fit ${strokes.length} strokes at scale ${scale}`);
  return best.starts.flatMap((start, index) => [start, start + widths[index]]);
}

function piecewise(from, to) {
  return (value) => {
    let index = 1;
    while (index < from.length - 1 && value > from[index]) index += 1;
    const [a, b] = [from[index - 1], from[index]];
    return to[index - 1] + (value - a) * (to[index] - to[index - 1]) / (b - a);
  };
}

/** The glyph path at `size` px, grid-fitted below 512 px. */
function glyphPath(size) {
  const scale = size / DESIGN;
  let mapX = (x) => x * scale;
  let mapY = (y) => y * scale;
  if (size < 512) {
    const rows = fitStrokes(ROWS, ROWS.map(() => ROW_WEIGHT), scale);
    const stems = fitStrokes(STEMS, STEM_WEIGHTS, scale);
    mapY = piecewise(
      [0, STEM_TOP, ...ROWS.flat(), STEM_BOTTOM, DESIGN],
      [0, Math.round(STEM_TOP * scale), ...rows, Math.round(STEM_BOTTOM * scale), size],
    );
    mapX = piecewise([0, ...STEMS.flat(), DESIGN], [0, ...stems, size]);
  }
  const tokens = glyph.d.match(/[A-Za-z]|-?\d*\.?\d+/g);
  const out = [];
  let axis = 0;
  for (const token of tokens) {
    if (/[A-Za-z]/.test(token)) {
      if (token !== token.toUpperCase()) throw new Error(`icon-source.svg: relative command ${token} is not supported`);
      out.push(token);
      axis = 0;
      continue;
    }
    const value = Number(token);
    out.push(+(axis === 0 ? mapX(value) : mapY(value)).toFixed(3));
    axis ^= 1;
  }
  return new Path2D(out.join(" "));
}

/**
 * One icon bitmap. `bleed` fills the whole square (Apple touch icons, which
 * the system masks itself); otherwise the rounded plate keeps its margin,
 * rounded down to whole pixels so small sizes have no half-covered rim.
 */
function render(size, { plateColor = plate.color, bleed = false } = {}) {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  const inset = bleed ? 0 : Math.floor(plate.inset * size / DESIGN);
  const side = size - inset * 2;
  context.fillStyle = plateColor;
  context.beginPath();
  context.roundRect(inset, inset, side, side, bleed ? 0 : plate.radius * side / (DESIGN - plate.inset * 2));
  context.fill();
  const layer = createCanvas(size, size);
  const ink = layer.getContext("2d");
  ink.fillStyle = glyph.color;
  ink.fill(glyphPath(size), "evenodd");
  // Small sizes: push faint edge pixels (slanted stroke ends) towards solid or
  // empty, so a 16-48 px icon reads as clean strokes rather than grey fringes.
  const [low, high] = size <= 24 ? [0.2, 0.7] : size <= 48 ? [0.1, 0.85] : [0, 1];
  if (high < 1) {
    const pixels = ink.getImageData(0, 0, size, size);
    for (let index = 3; index < pixels.data.length; index += 4) {
      pixels.data[index] = Math.round(255 * Math.min(1, Math.max(0, (pixels.data[index] / 255 - low) / (high - low))));
    }
    ink.putImageData(pixels, 0, 0);
  }
  context.drawImage(layer, 0, 0);
  return canvas;
}

const png = (canvas) => canvas.toBuffer("image/png");

/** Windows .ico: 32-bit BMP frames below 256 px (read by every Windows loader), PNG at 256. */
function ico(frames) {
  const images = frames.map((canvas) => {
    const { width, height } = canvas;
    if (width >= 256) return { width, data: png(canvas) };
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    const maskStride = Math.ceil(width / 32) * 4;
    const bitmap = Buffer.alloc(40 + width * height * 4 + maskStride * height);
    bitmap.writeUInt32LE(40, 0);
    bitmap.writeInt32LE(width, 4);
    bitmap.writeInt32LE(height * 2, 8);
    bitmap.writeUInt16LE(1, 12);
    bitmap.writeUInt16LE(32, 14);
    bitmap.writeUInt32LE(width * height * 4 + maskStride * height, 20);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const from = ((height - 1 - y) * width + x) * 4;
        const to = 40 + (y * width + x) * 4;
        bitmap[to] = data[from + 2];
        bitmap[to + 1] = data[from + 1];
        bitmap[to + 2] = data[from];
        bitmap[to + 3] = data[from + 3];
      }
    }
    return { width, data: bitmap };
  });
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ width, data }, index) => {
    const entry = 6 + index * 16;
    header[entry] = width >= 256 ? 0 : width;
    header[entry + 1] = width >= 256 ? 0 : width;
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map(({ data }) => data)]);
}

/** macOS .icns with every point size at 1x and 2x. */
function icns(draw) {
  const types = [["icp4", 16], ["ic11", 32], ["icp5", 32], ["ic12", 64], ["ic07", 128], ["ic13", 256], ["ic08", 256], ["ic14", 512], ["ic09", 512], ["ic10", 1024]];
  const chunks = types.map(([type, size]) => {
    const data = png(draw(size));
    const head = Buffer.alloc(8);
    head.write(type, 0, "ascii");
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const head = Buffer.alloc(8);
  head.write("icns", 0, "ascii");
  head.writeUInt32BE(8 + chunks.reduce((total, chunk) => total + chunk.length, 0), 4);
  return Buffer.concat([head, ...chunks]);
}

function write(relative, data) {
  const target = path.join(repository, relative);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, data);
}

// Windows asks for 16-256 px at 100-300 % display scaling; each gets its own frame.
const WINDOWS_SIZES = [16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 128, 256];
const FAVICON_SIZES = [16, 20, 24, 32, 40, 48, 64];
const LINUX_SIZES = [16, 24, 32, 48, 64, 128, 256, 512];
// Tray: 16 px at 1x (Electron's recommended size), with the @Nx files nativeImage picks per display.
const TRAY_SCALES = [["", 16], ["@1.25x", 20], ["@1.5x", 24], ["@2x", 32], ["@3x", 48]];

function desktopSet(folder, plateColor, icnsName) {
  const draw = (size) => render(size, { plateColor });
  rmSync(path.join(desktopIcons, folder, "linux"), { recursive: true, force: true });
  rmSync(path.join(desktopIcons, folder, "tray"), { recursive: true, force: true });
  const base = path.join("apps/desktop/resources/icons", folder);
  write(path.join(base, "icon.png"), png(draw(1024)));
  // The plate is already dark; the macOS Dock swaps to this name in dark mode.
  write(path.join(base, "icon-dark.png"), png(draw(1024)));
  write(path.join(base, "icon.ico"), ico(WINDOWS_SIZES.map(draw)));
  write(path.join(base, icnsName), icns(draw));
  for (const size of LINUX_SIZES) write(path.join(base, "linux", `${size}x${size}.png`), png(draw(size)));
  for (const [suffix, size] of TRAY_SCALES) write(path.join(base, "tray", `tray${suffix}.png`), png(draw(size)));
}

desktopSet("", plate.color, "icon.icns");
desktopSet("dev", DEV_PLATE, "icon-dev.icns");

// Web app, Office add-in ribbon (16/20/24/32/40/48/64/80) and browser tabs.
const draw = (size) => render(size);
write("apps/app/public/favicon.ico", ico(FAVICON_SIZES.map(draw)));
for (const size of [...FAVICON_SIZES, 80]) write(`apps/app/public/favicon-${size}x${size}.png`, png(draw(size)));
write("apps/app/public/apple-touch-icon.png", png(render(180, { bleed: true })));

// Sidebar brand mark: 32 CSS px at 1x-3x display scaling.
for (const size of [32, 40, 48, 56, 64, 96]) write(`apps/app/src/assets/lexorder-mark/${size}.png`, png(draw(size)));

// Website and the online manual.
for (const folder of ["website/assets/site", "docs/user-guide-zh/public"]) {
  write(`${folder}/favicon.ico`, ico(FAVICON_SIZES.map(draw)));
  write(`${folder}/apple-touch-icon.png`, png(render(180, { bleed: true })));
}

// README logo, shown at 88 px: 256 px stays sharp on 2x and 3x screens.
write("media/luji-app-icon.png", png(draw(256)));
