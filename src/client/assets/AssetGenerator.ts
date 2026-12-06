import type * as Phaser from 'phaser';
import type { RelicId, SkinId } from '../../shared/api';
import {
  REWARD_SKINS,
  SKIN_SHEETS,
  rewardSkinForVariant,
  type RewardSkinId,
} from '../../shared/collection';
import { LAST_ECHO_SHEETS, type BossDef } from '../../shared/bosses';
import { campaignBosses, type LevelDef } from '../../shared/levels';

export type GhostTintMode = 'cyan' | 'purple';

export type CharacterVariant =
  | SkinId
  | 'ghost-cyan'
  | 'ghost-purple'
  | `${SkinId}-ghost-cyan`
  | `${SkinId}-ghost-purple`;

export const ghostVariantForSkin = (
  skinId: SkinId,
  mode: GhostTintMode
): CharacterVariant =>
  skinId === 'hooded-runner'
    ? mode === 'cyan'
      ? 'ghost-cyan'
      : 'ghost-purple'
    : `${skinId}-ghost-${mode}`;

export type CharacterFrame =
  'idle-0' | 'idle-1' | 'run-0' | 'run-1' | 'run-2' | 'run-3' | 'jump' | 'dead';

type CropBounds = {
  minX: number;
  minY: number;
  width: number;
  height: number;
};

const loadedRawImages = new Map<string, HTMLImageElement>();

const getSourceImageElement = (
  scene: Phaser.Scene,
  key: string
): HTMLImageElement | HTMLCanvasElement | null => {
  const cached = loadedRawImages.get(key);
  if (cached) return cached;
  if (!scene.textures.exists(key)) return null;
  const tex = scene.textures.get(key);
  const src = tex.getSourceImage();
  if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) {
    return src;
  }
  return null;
};

/**
 * Chroma-keys out the #00FF00 green background at full native resolution
 * and despills any green anti-aliased edge pixels.
 */
const chromaKeyGreenCanvas = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  strictOutline: boolean
): CropBounds => {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const hardCutoff = strictOutline ? 48 : 74;
  const softStart = strictOutline ? 14 : 20;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = d[idx] ?? 0;
      const g = d[idx + 1] ?? 0;
      const b = d[idx + 2] ?? 0;

      const maxRB = Math.max(r, b);
      const greenExcess = g - maxRB;

      if (greenExcess > hardCutoff && g > 95) {
        d[idx + 3] = 0;
        continue;
      }

      let alpha = 255;
      if (greenExcess > softStart && g > 70) {
        const ratio = (greenExcess - softStart) / (hardCutoff - softStart);
        alpha = Math.round(255 * Math.max(0, 1 - ratio));
        // Despill green channel so dark or glowing edges never look green
        d[idx + 1] = Math.min(g, Math.round(maxRB + 6));
      }

      d[idx + 3] = alpha;

      if (alpha > 185) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (maxX <= minX || maxY <= minY) {
    return { minX: 0, minY: 0, width: w, height: h };
  }

  return {
    minX,
    minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
};

const extractQuadrantCanvas = (
  src: HTMLImageElement | HTMLCanvasElement,
  col: number,
  row: number,
  strictOutline: boolean
): HTMLCanvasElement => {
  const quadW = Math.floor(src.width / 2);
  const quadH = Math.floor(src.height / 2);
  const margin = 8;

  const workW = quadW - margin * 2;
  const workH = quadH - margin * 2;

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = workW;
  tempCanvas.height = workH;
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) return tempCanvas;

  tempCtx.drawImage(
    src,
    col * quadW + margin,
    row * quadH + margin,
    workW,
    workH,
    0,
    0,
    workW,
    workH
  );

  const bounds = chromaKeyGreenCanvas(tempCtx, workW, workH, strictOutline);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = bounds.width;
  outCanvas.height = bounds.height;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.drawImage(
      tempCanvas,
      bounds.minX,
      bounds.minY,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height
    );
  }
  return outCanvas;
};

/**
 * Extracts an arbitrary bounding box from the 2752x1536 master asset sheet,
 * chroma-keys out its dark forest-green backdrop (#1E3F29 range) by sampling
 * local corners, applies smooth anti-aliased edge despill, and optionally trims
 * transparent margins.
 */
const extractMasterRegionCanvas = (
  src: HTMLImageElement | HTMLCanvasElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  trimBounds = true
): HTMLCanvasElement => {
  const sx = Math.max(0, Math.min(src.width - 1, Math.round(rx)));
  const sy = Math.max(0, Math.min(src.height - 1, Math.round(ry)));
  const sw = Math.max(1, Math.min(src.width - sx, Math.round(rw)));
  const sh = Math.max(1, Math.min(src.height - sy, Math.round(rh)));

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = sw;
  tempCanvas.height = sh;
  const ctx = tempCanvas.getContext('2d');
  if (!ctx) return tempCanvas;

  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);

  const imgData = ctx.getImageData(0, 0, sw, sh);
  const d = imgData.data;

  // Sample the 4 corners (inset 2px) to estimate the local dark forest-green backdrop
  const samplePts = [
    [2, 2],
    [Math.max(2, sw - 3), 2],
    [2, Math.max(2, sh - 3)],
    [Math.max(2, sw - 3), Math.max(2, sh - 3)],
  ];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;
  for (const [px, py] of samplePts) {
    const i = (py! * sw + px!) * 4;
    const pr = d[i] ?? 0;
    const pg = d[i + 1] ?? 0;
    const pb = d[i + 2] ?? 0;
    if (pg > pr + 8 && pg >= pb && pg < 120) {
      sumR += pr;
      sumG += pg;
      sumB += pb;
      count += 1;
    }
  }
  const bgR = count > 0 ? sumR / count : 30;
  const bgG = count > 0 ? sumG / count : 70;
  const bgB = count > 0 ? sumB / count : 52;

  let minX = sw;
  let minY = sh;
  let maxX = 0;
  let maxY = 0;

  for (let y = 0; y < sh; y += 1) {
    for (let x = 0; x < sw; x += 1) {
      const idx = (y * sw + x) * 4;
      const r = d[idx] ?? 0;
      const g = d[idx + 1] ?? 0;
      const b = d[idx + 2] ?? 0;

      const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
      const maxRB = Math.max(r, b);
      const isBackdropGreen =
        g > r + 10 && g >= b && (dist < 42 || (g < 105 && g - maxRB > 12));

      if (isBackdropGreen) {
        d[idx + 3] = 0;
        continue;
      }

      let alpha = 255;
      if (g > r + 6 && g >= b && dist < 58 && g < 120) {
        const edgeRatio = Math.max(0, Math.min(1, (58 - dist) / 16));
        alpha = Math.round(255 * (1 - edgeRatio * 0.78));
        d[idx + 1] = Math.min(g, Math.round(maxRB + 8));
      }
      d[idx + 3] = alpha;

      if (alpha > 170) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  if (!trimBounds || maxX <= minX || maxY <= minY) {
    return tempCanvas;
  }

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cw;
  outCanvas.height = ch;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.drawImage(tempCanvas, minX, minY, cw, ch, 0, 0, cw, ch);
  }
  return outCanvas;
};

/**
 * Registers a high-resolution texture (preserving native pixel detail) into Phaser.
 */
const registerHighResTexture = (
  scene: Phaser.Scene,
  targetKey: string,
  croppedCanvas: HTMLCanvasElement,
  targetW: number,
  targetH: number,
  alignBottom = false
): void => {
  if (scene.textures.exists(targetKey)) return;
  const tex = scene.textures.createCanvas(targetKey, targetW, targetH);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, targetW, targetH);

  const pad = 8;
  const scale = Math.min(
    (targetW - pad * 2) / Math.max(1, croppedCanvas.width),
    (targetH - pad * 2) / Math.max(1, croppedCanvas.height)
  );
  const drawW = Math.round(croppedCanvas.width * scale);
  const drawH = Math.round(croppedCanvas.height * scale);
  const dx = Math.round((targetW - drawW) / 2);
  const dy = alignBottom
    ? targetH - drawH - 4
    : Math.round((targetH - drawH) / 2);

  ctx.drawImage(croppedCanvas, dx, dy, drawW, drawH);
  tex.refresh();
};

/** Hue of a colour (0–360) and its HSV saturation and value (0–1). */
const toHsv = (r: number, g: number, b: number): [number, number, number] => {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = 60 * (((g - b) / d + 6) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return [h, max === 0 ? 0 : d / max, max / 255];
};

const fromHsv = (h: number, s: number, v: number): [number, number, number] => {
  const c = v * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r, g, b] =
    hp < 1
      ? [c, x, 0]
      : hp < 2
        ? [x, c, 0]
        : hp < 3
          ? [0, c, x]
          : hp < 4
            ? [0, x, c]
            : hp < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = v - c;
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
};

/** The amber plate art's glow hue (`#ffbe0b`, about 44°). */
const PLATE_AMBER_HUE = 44;

/**
 * The amber pressure-plate art in another circuit colour: its glowing top
 * (every amber pixel) turned to `color`'s hue with its shading kept, the
 * purple base and dark outline left as they are. Made once per colour at
 * load, so a cyan or magenta plate matches the walls and glyphs it drives
 * instead of an amber plate multiplied by a tint.
 */
const recolorPlateCanvas = (
  src: HTMLCanvasElement,
  color: number
): HTMLCanvasElement => {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const [hue, sat] = toHsv(
    (color >> 16) & 255,
    (color >> 8) & 255,
    color & 255
  );
  const [, amberSat] = toHsv(255, 190, 11);
  for (let i = 0; i < d.length; i += 4) {
    if ((d[i + 3] ?? 0) === 0) continue;
    const [h, s, v] = toHsv(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
    // Amber, orange and yellow pixels with some colour: the plate's top.
    if (h < 10 || h > 75 || s < 0.12) continue;
    const [r, g, b] = fromHsv(
      hue + (h - PLATE_AMBER_HUE),
      Math.min(1, (s * sat) / amberSat),
      v
    );
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
  ctx.putImageData(img, 0, 0);
  return out;
};

/** The plate art for each circuit colour (amber is the art as painted). */
export const PLATE_TEXTURES = {
  amber: 'prop-switch',
  cyan: 'prop-switch-cyan',
  magenta: 'prop-switch-magenta',
} as const;

const createHologramCanvas = (
  sourceCanvas: HTMLCanvasElement,
  mode: 'cyan' | 'purple'
): HTMLCanvasElement => {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  ctx.drawImage(sourceCanvas, 0, 0);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] ?? 0;
    if (a === 0) continue;

    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

    if (mode === 'cyan') {
      d[i] = Math.min(255, Math.round(lum * 165 + 25));
      d[i + 1] = Math.min(255, Math.round(lum * 225 + 95));
      d[i + 2] = Math.min(255, Math.round(lum * 235 + 130));
      d[i + 3] = Math.round(a * 0.88);
    } else {
      d[i] = Math.min(255, Math.round(lum * 215 + 95));
      d[i + 1] = Math.min(255, Math.round(lum * 145 + 35));
      d[i + 2] = Math.min(255, Math.round(lum * 235 + 130));
      d[i + 3] = Math.round(a * 0.88);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
};

let cachedStoneBlockCanvas: HTMLCanvasElement | null = null;
let cachedWalkwaySlabCanvas: HTMLCanvasElement | null = null;
let cachedMasterSheetEl: HTMLImageElement | HTMLCanvasElement | null = null;
let cachedHeroIdleCanvas: HTMLCanvasElement | null = null;
let cachedCyberCatIdleCanvas: HTMLCanvasElement | null = null;
let cachedChronoMageIdleCanvas: HTMLCanvasElement | null = null;
let cachedVoidKnightIdleCanvas: HTMLCanvasElement | null = null;

export const skinPreviewDataUrls: Partial<Record<SkinId, string>> = {};
export const relicPreviewDataUrls: Partial<Record<RelicId, string>> = {};
/** Boss portraits (idle frame) for cards, the briefing and the boss bar. */
export const bossPreviewDataUrls: Record<string, string> = {};

/** Layout of a boss's cut animation frames (every frame shares it). */
export type BossFrameMeta = {
  count: number;
  /** Frame canvas size in px. */
  width: number;
  height: number;
  /** Where the feet sit in every frame (px from the top). */
  baseline: number;
  /** Standing height of the idle frame, used to scale the boss in-game. */
  figureHeight: number;
  /** Glow textures are cut at 1/glowScale size with this padding. */
  glowScale: number;
  glowPad: number;
};

export const bossFrameMeta: Record<string, BossFrameMeta> = {};

/**
 * A soft halo in the shape of a sprite: the silhouette is filled white (tint
 * it in-game) and stamped in a ring of offsets, which works without canvas
 * filters that older WebViews lack.
 */
const buildGlowCanvas = (
  src: HTMLCanvasElement,
  radius: number
): HTMLCanvasElement => {
  const pad = radius * 2;
  const silhouette = document.createElement('canvas');
  silhouette.width = src.width;
  silhouette.height = src.height;
  const sctx = silhouette.getContext('2d');
  const out = document.createElement('canvas');
  out.width = src.width + pad * 2;
  out.height = src.height + pad * 2;
  const octx = out.getContext('2d');
  if (!sctx || !octx) return out;
  sctx.drawImage(src, 0, 0);
  sctx.globalCompositeOperation = 'source-in';
  sctx.fillStyle = '#ffffff';
  sctx.fillRect(0, 0, src.width, src.height);

  for (const r of [radius, radius * 0.45]) {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      octx.globalAlpha = 0.14;
      octx.drawImage(silhouette, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
    }
  }
  return out;
};

/** Crops a canvas to its visible pixels (for portraits). */
const trimCanvas = (src: HTMLCanvasElement): HTMLCanvasElement => {
  const ctx = src.getContext('2d');
  if (!ctx) return src;
  const d = ctx.getImageData(0, 0, src.width, src.height).data;
  let minX = src.width;
  let minY = src.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < src.height; y += 1) {
    for (let x = 0; x < src.width; x += 1) {
      if ((d[(y * src.width + x) * 4 + 3] ?? 0) > 40) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return src;
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out
    .getContext('2d')
    ?.drawImage(
      src,
      minX,
      minY,
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height
    );
  return out;
};

/**
 * Single-pass border sample + chroma-key + figure vertical band detection on a
 * single `getImageData`/`putImageData` pair (3x fewer readbacks per frame).
 */
const keyAndFindFigure = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { top: number; bottom: number; anchorX: number } | null => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  let green = 0;
  let light = 0;
  const sampleBorder = (x: number, y: number): void => {
    const i = (y * w + x) * 4;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const lo = Math.min(r, g, b);
    const hi = Math.max(r, g, b);
    if (g > r + 50 && g > b + 50) green += 1;
    else if (lo > 150 && hi - lo < 30) light += 1;
  };
  const topY = Math.min(2, h - 1);
  const botY = Math.max(0, h - 3);
  const leftX = Math.min(2, w - 1);
  const rightX = Math.max(0, w - 3);
  for (let x = 0; x < w; x += 4) {
    sampleBorder(x, topY);
    sampleBorder(x, botY);
  }
  for (let y = 0; y < h; y += 4) {
    sampleBorder(leftX, y);
    sampleBorder(rightX, y);
  }
  const isLight = light > green;
  const hardCutoff = 74;
  const softStart = 20;
  const rows = new Array<number>(h).fill(0);

  for (let y = 0; y < h; y += 1) {
    let rowCount = 0;
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = d[idx] ?? 0;
      let g = d[idx + 1] ?? 0;
      const b = d[idx + 2] ?? 0;
      let a = d[idx + 3] ?? 255;

      if (isLight) {
        const lo = Math.min(r, g, b);
        const spread = Math.max(r, g, b) - lo;
        if (spread < 28 && lo > 150) {
          a = 0;
          d[idx + 3] = 0;
        }
      } else {
        const maxRB = Math.max(r, b);
        const greenExcess = g - maxRB;
        if (greenExcess > hardCutoff) {
          a = 0;
          d[idx + 3] = 0;
        } else if (greenExcess > softStart) {
          const factor = (greenExcess - softStart) / (hardCutoff - softStart);
          a = Math.round(a * (1 - factor));
          d[idx + 3] = a;
          g = maxRB + Math.round(softStart * 0.25);
          d[idx + 1] = g;
        }
        if (a > 0 && g > maxRB + 6) {
          d[idx + 1] = maxRB + 4;
        }
      }
      if (a > 128) rowCount += 1;
    }
    rows[y] = rowCount;
  }

  ctx.putImageData(img, 0, 0);

  let best: { top: number; bottom: number; mass: number } | null = null;
  let start = -1;
  let last = -1;
  let mass = 0;
  for (let y = 0; y <= h; y += 1) {
    const filled = y < h && (rows[y] ?? 0) > 2;
    if (filled) {
      if (start < 0) {
        start = y;
        mass = 0;
      }
      last = y;
      mass += rows[y] ?? 0;
    } else if (start >= 0 && (y === h || y - last > 10)) {
      if (!best || mass > best.mass) best = { top: start, bottom: last, mass };
      start = -1;
    }
  }
  if (!best) return null;

  const from = Math.round(best.bottom - (best.bottom - best.top) * 0.3);
  let sum = 0;
  let n = 0;
  for (let y = from; y <= best.bottom; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if ((d[(y * w + x) * 4 + 3] ?? 0) > 128) {
        sum += x;
        n += 1;
      }
    }
  }
  return {
    top: best.top,
    bottom: best.bottom,
    anchorX: n > 0 ? sum / n : w / 2,
  };
};

const extractCellCanvas = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  col: number,
  row: number,
  maxCellDim = 0
): {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  figure: { top: number; bottom: number; anchorX: number } | null;
} => {
  const cellW = Math.floor(src.width / cols);
  const cellH = Math.floor(src.height / rows);
  const inset = Math.round(Math.min(cellW, cellH) * 0.02);
  const srcW = Math.max(1, cellW - inset * 2);
  const srcH = Math.max(1, cellH - inset * 2);
  const scale =
    maxCellDim > 0 ? Math.min(1, maxCellDim / Math.max(srcW, srcH)) : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  let figure: { top: number; bottom: number; anchorX: number } | null = null;
  if (wctx) {
    wctx.drawImage(
      src,
      col * cellW + inset,
      row * cellH + inset,
      srcW,
      srcH,
      0,
      0,
      w,
      h
    );
    figure = keyAndFindFigure(wctx, w, h);
  }
  return { canvas: work, w, h, figure };
};

/**
 * Cuts a boss animation sheet (cols × rows equal cells on #00FF00, thin grid
 * lines allowed) into frames that all share one canvas size, with every
 * figure's feet on the same baseline and its anchor centred, so the boss
 * doesn't jitter when frames change.
 */
type SheetGridSpec = {
  cols: number;
  rows: number;
  maxCellDim: number;
  w: number;
  h: number;
  outW: number;
  outH: number;
  baseline: number;
};

const prepareSheetGrid = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  maxCellDim: number
): SheetGridSpec => {
  const cellW = Math.floor(src.width / cols);
  const cellH = Math.floor(src.height / rows);
  const inset = Math.round(Math.min(cellW, cellH) * 0.02);
  const srcW = Math.max(1, cellW - inset * 2);
  const srcH = Math.max(1, cellH - inset * 2);
  const scale =
    maxCellDim > 0 ? Math.min(1, maxCellDim / Math.max(srcW, srcH)) : 1;
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const outW = Math.round(w * 1.25);
  const outH = h + 16;
  return {
    cols,
    rows,
    maxCellDim,
    w,
    h,
    outW,
    outH,
    baseline: outH - 8,
  };
};

const extractOneAnimationFrame = (
  src: HTMLImageElement | HTMLCanvasElement,
  grid: SheetGridSpec,
  index: number
): { frame: HTMLCanvasElement; figureHeight: number | null } => {
  const row = Math.floor(index / grid.cols);
  const col = index % grid.cols;
  const { canvas: work, figure: fig } = extractCellCanvas(
    src,
    grid.cols,
    grid.rows,
    col,
    row,
    grid.maxCellDim
  );
  const out = document.createElement('canvas');
  out.width = grid.outW;
  out.height = grid.outH;
  if (!fig) return { frame: out, figureHeight: null };
  const bandH = fig.bottom - fig.top + 1;
  // The idle frame is read back for the boss portrait (`trimCanvas`), so
  // its context is made for readback from the start.
  out
    .getContext('2d', { willReadFrequently: true })
    ?.drawImage(
      work,
      0,
      fig.top,
      grid.w,
      bandH,
      Math.round(grid.outW / 2 - fig.anchorX),
      grid.baseline - bandH,
      grid.w,
      bandH
    );
  return { frame: out, figureHeight: bandH };
};

const buildBossMetaFromGrid = (
  grid: SheetGridSpec,
  figureHeight: number
): BossFrameMeta => ({
  count: grid.cols * grid.rows,
  width: grid.outW,
  height: grid.outH,
  baseline: grid.baseline,
  figureHeight,
  glowScale: 4,
  glowPad: 10,
});

const extractAnimationFrames = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  maxCellDim = 256
): { frames: HTMLCanvasElement[]; meta: BossFrameMeta } => {
  const grid = prepareSheetGrid(src, cols, rows, maxCellDim);
  const total = cols * rows;
  const frames: HTMLCanvasElement[] = [];
  let figureHeight = grid.h * 0.85;

  for (let i = 0; i < total; i += 1) {
    const { frame, figureHeight: figH } = extractOneAnimationFrame(src, grid, i);
    frames.push(frame);
    if (i === 0 && figH !== null) figureHeight = figH;
  }

  return {
    frames,
    meta: buildBossMetaFromGrid(grid, figureHeight),
  };
};

/**
 * Queues frame-by-frame sheet extraction onto a slice scheduler so large
 * 16-frame sprite sheets never block a single animation frame.
 */
const enqueueAnimationSheetTasks = (
  pushTask: (fn: () => void) => void,
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  maxCellDim: number,
  onFrame: (i: number, frame: HTMLCanvasElement, metaHint: BossFrameMeta) => void,
  onComplete: (meta: BossFrameMeta) => void
): void => {
  const grid = prepareSheetGrid(src, cols, rows, maxCellDim);
  const total = cols * rows;
  let figureHeight = grid.h * 0.85;
  for (let i = 0; i < total; i += 1) {
    pushTask(() => {
      const { frame, figureHeight: figH } = extractOneAnimationFrame(
        src,
        grid,
        i
      );
      if (i === 0 && figH !== null) figureHeight = figH;
      const metaNow = buildBossMetaFromGrid(grid, figureHeight);
      onFrame(i, frame, metaNow);
      if (i === total - 1) onComplete(metaNow);
    });
  }
};

const cutLastEchoSheetByIndex = (
  scene: Phaser.Scene,
  sheetId: string
): boolean => {
  if (bossFrameMeta[sheetId]) return true;
  const src = getSourceImageElement(scene, `raw-boss-${sheetId}`);
  if (!src) return false;
  const { frames, meta } = extractAnimationFrames(src, 4, 4);
  bossFrameMeta[sheetId] = meta;
  frames.forEach((frame, i) => {
    const key = `boss-${sheetId}-f${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
  });
  return true;
};

const enqueueLastEchoSheetTasks = (
  scene: Phaser.Scene,
  sheetId: string,
  pushTask: (fn: () => void) => void
): boolean => {
  if (bossFrameMeta[sheetId]) return true;
  const src = getSourceImageElement(scene, `raw-boss-${sheetId}`);
  if (!src) return false;
  enqueueAnimationSheetTasks(
    pushTask,
    src,
    4,
    4,
    256,
    (i, frame) => {
      const key = `boss-${sheetId}-f${i}`;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
    },
    (meta) => {
      bossFrameMeta[sheetId] = meta;
    }
  );
  return true;
};

/**
 * The Last Echo's extra 4×4 sheets (hands, core, effects): cut like a boss
 * sheet into `boss-<sheet id>-f<n>`, without the rim-light glows.
 */
const cutLastEchoSheets = (scene: Phaser.Scene): boolean => {
  let allReady = true;
  for (const sheet of LAST_ECHO_SHEETS) {
    if (!cutLastEchoSheetByIndex(scene, sheet.id)) allReady = false;
  }
  return allReady;
};

let bossDefByIdCache: Map<string, BossDef> | null = null;
const getBossDefById = (id: string): BossDef | undefined => {
  if (!bossDefByIdCache) {
    bossDefByIdCache = new Map<string, BossDef>();
    for (const boss of campaignBosses()) {
      bossDefByIdCache.set(boss.id, boss);
    }
  }
  return bossDefByIdCache.get(id);
};

const pendingBossPreviewListeners = new Map<
  string,
  Array<(url: string) => void>
>();

const saveBossPreviewFromFrame = (
  defId: string,
  idle: HTMLCanvasElement
): string => {
  const existing = bossPreviewDataUrls[defId];
  if (existing) return existing;
  const trimmed = trimCanvas(idle);
  const pScale = Math.min(
    1,
    128 / Math.max(1, trimmed.width, trimmed.height)
  );
  let urlSource = trimmed;
  if (pScale < 1) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(1, Math.round(trimmed.width * pScale));
    scaled.height = Math.max(1, Math.round(trimmed.height * pScale));
    scaled
      .getContext('2d')
      ?.drawImage(trimmed, 0, 0, scaled.width, scaled.height);
    urlSource = scaled;
  }
  const url = urlSource.toDataURL();
  bossPreviewDataUrls[defId] = url;
  return url;
};

/**
 * Loads only a boss's idle frame (cell 0,0) on demand for chamber cards and
 * briefings without decoding or cutting the full 16-frame boss animation sheet.
 */
export const ensureBossPreviewUrl = (
  bossId: string,
  onReady: (url: string) => void
): void => {
  const def = getBossDefById(bossId);
  const key = def?.id ?? bossId;
  const existing = bossPreviewDataUrls[key];
  if (existing) {
    onReady(existing);
    return;
  }
  if (!def) return;
  const cachedRaw = loadedRawImages.get(`raw-boss-${def.id}`);
  if (cachedRaw) {
    const { canvas } = extractCellCanvas(
      cachedRaw,
      def.sheetGrid.cols,
      def.sheetGrid.rows,
      0,
      0,
      160
    );
    onReady(saveBossPreviewFromFrame(key, canvas));
    return;
  }
  const listeners = pendingBossPreviewListeners.get(key);
  if (listeners) {
    listeners.push(onReady);
    return;
  }
  pendingBossPreviewListeners.set(key, [onReady]);
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    const callbacks = pendingBossPreviewListeners.get(key) ?? [];
    pendingBossPreviewListeners.delete(key);
    const { canvas } = extractCellCanvas(
      img,
      def.sheetGrid.cols,
      def.sheetGrid.rows,
      0,
      0,
      160
    );
    const url = saveBossPreviewFromFrame(key, canvas);
    for (const cb of callbacks) cb(url);
  };
  img.onerror = () => {
    pendingBossPreviewListeners.delete(key);
  };
  img.src = def.sheetUrl;
};

const uploadBossFrameOnly = (
  scene: Phaser.Scene,
  defId: string,
  i: number,
  frame: HTMLCanvasElement
): void => {
  const key = `boss-${defId}-f${i}`;
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
};

const uploadBossGlowOnly = (
  scene: Phaser.Scene,
  defId: string,
  i: number,
  frame: HTMLCanvasElement,
  meta: BossFrameMeta
): void => {
  const glowKey = `boss-${defId}-g${i}`;
  if (!scene.textures.exists(glowKey)) {
    const small = document.createElement('canvas');
    small.width = Math.ceil(frame.width / meta.glowScale);
    small.height = Math.ceil(frame.height / meta.glowScale);
    small.getContext('2d')?.drawImage(frame, 0, 0, small.width, small.height);
    scene.textures.addCanvas(glowKey, buildGlowCanvas(small, meta.glowPad / 2));
  }
};

const uploadBossFrameAndGlow = (
  scene: Phaser.Scene,
  defId: string,
  i: number,
  frame: HTMLCanvasElement,
  meta: BossFrameMeta
): void => {
  uploadBossFrameOnly(scene, defId, i, frame);
  uploadBossGlowOnly(scene, defId, i, frame, meta);
};

/**
 * Cuts one boss sheet (`raw-boss-<id>`) into its animation frames plus
 * small white glow frames and portrait preview URL. Idempotent and safe if
 * the raw sheet has not downloaded yet (returns false).
 */
export const cutBossSheetById = (
  scene: Phaser.Scene,
  bossId: string
): boolean => {
  const def = getBossDefById(bossId);
  if (!def) return false;
  if (bossFrameMeta[def.id]) {
    if (def.power.kind === 'last-echo') return cutLastEchoSheets(scene);
    return true;
  }
  const sheet = getSourceImageElement(scene, `raw-boss-${def.id}`);
  if (!sheet) return false;
  const { frames, meta } = extractAnimationFrames(
    sheet,
    def.sheetGrid.cols,
    def.sheetGrid.rows,
    256
  );
  bossFrameMeta[def.id] = meta;
  frames.forEach((frame, i) => {
    uploadBossFrameAndGlow(scene, def.id, i, frame, meta);
  });
  const idle = frames[0];
  if (idle && !bossPreviewDataUrls[def.id]) {
    saveBossPreviewFromFrame(def.id, idle);
  }
  if (def.power.kind === 'last-echo') return cutLastEchoSheets(scene);
  return true;
};

const enqueueBossSheetTasks = (
  scene: Phaser.Scene,
  bossId: string,
  pushTask: (fn: () => void) => void
): boolean => {
  const def = getBossDefById(bossId);
  if (!def) return false;
  if (bossFrameMeta[def.id]) return true;
  const sheet = getSourceImageElement(scene, `raw-boss-${def.id}`);
  if (!sheet) return false;
  const total = def.sheetGrid.cols * def.sheetGrid.rows;
  const extractedFrames: Array<HTMLCanvasElement | null> = new Array(
    total
  ).fill(null);
  let resolvedMeta: BossFrameMeta | null = null;
  enqueueAnimationSheetTasks(
    pushTask,
    sheet,
    def.sheetGrid.cols,
    def.sheetGrid.rows,
    256,
    (i, frame, metaHint) => {
      uploadBossFrameOnly(scene, def.id, i, frame);
      extractedFrames[i] = frame;
      resolvedMeta = metaHint;
      if (i === 0 && !bossPreviewDataUrls[def.id]) {
        saveBossPreviewFromFrame(def.id, frame);
      }
    },
    (meta) => {
      resolvedMeta = meta;
    }
  );
  for (let i = 0; i < total; i += 1) {
    pushTask(() => {
      const frame = extractedFrames[i];
      extractedFrames[i] = null;
      if (frame && resolvedMeta) {
        uploadBossGlowOnly(scene, def.id, i, frame, resolvedMeta);
      }
      if (i === total - 1 && resolvedMeta) {
        bossFrameMeta[def.id] = resolvedMeta;
      }
    });
  }
  return true;
};

export type CreatureKind =
  'tick-mite' | 'sundial-beacon' | 'chime-bat' | 'gear-hound';

const CREATURE_SPECS: Record<
  CreatureKind,
  { rawKey: string; url: string; prefix: string; cols: number; rows: number }
> = {
  'tick-mite': {
    rawKey: 'raw-tick-mite',
    url: 'assets/sprites/tick-mite-sheet.jpg',
    prefix: 'mite-f',
    cols: 6,
    rows: 3,
  },
  'sundial-beacon': {
    rawKey: 'raw-sundial-beacon',
    url: 'assets/sprites/sundial-beacon-sheet.jpg',
    prefix: 'beacon-f',
    cols: 4,
    rows: 2,
  },
  'chime-bat': {
    rawKey: 'raw-chime-bat',
    url: 'assets/sprites/chime-bat-sheet.jpg',
    prefix: 'bat-f',
    cols: 6,
    rows: 3,
  },
  'gear-hound': {
    rawKey: 'raw-gear-hound',
    url: 'assets/sprites/gear-hound-sheet.jpg',
    prefix: 'hound-f',
    cols: 4,
    rows: 4,
  },
};

/** Cuts a creature/beacon sprite sheet if loaded; returns false otherwise. */
export const cutCreatureSheet = (
  scene: Phaser.Scene,
  kind: CreatureKind
): boolean => {
  if (bossFrameMeta[kind]) return true;
  const spec = CREATURE_SPECS[kind];
  const src = getSourceImageElement(scene, spec.rawKey);
  if (!src) return false;
  const { frames, meta } = extractAnimationFrames(src, spec.cols, spec.rows, 160);
  bossFrameMeta[kind] = meta;
  frames.forEach((frame, i) => {
    const key = `${spec.prefix}${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
  });
  return true;
};

const enqueueCreatureSheetTasks = (
  scene: Phaser.Scene,
  kind: CreatureKind,
  pushTask: (fn: () => void) => void
): boolean => {
  if (bossFrameMeta[kind]) return true;
  const spec = CREATURE_SPECS[kind];
  const src = getSourceImageElement(scene, spec.rawKey);
  if (!src) return false;
  enqueueAnimationSheetTasks(
    pushTask,
    src,
    spec.cols,
    spec.rows,
    160,
    (i, frame) => {
      const key = `${spec.prefix}${i}`;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
    },
    (meta) => {
      bossFrameMeta[kind] = meta;
    }
  );
  return true;
};

const CHAR_TEX_W = 280;
const CHAR_TEX_H = 280;

/** Registers all 8 character animation frames at high DPI. */
const registerCharacterFrames = (
  scene: Phaser.Scene,
  id: CharacterVariant,
  idleCanvas: HTMLCanvasElement,
  runCanvas: HTMLCanvasElement,
  runBCanvas: HTMLCanvasElement = runCanvas,
  jumpCanvas: HTMLCanvasElement = runCanvas
): void => {
  registerHighResTexture(
    scene,
    `char-${id}-idle-0`,
    idleCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-idle-1`,
    idleCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 6,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-run-0`,
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-run-1`,
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 6,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-run-2`,
    runBCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 3,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-run-3`,
    runBCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 8,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-jump`,
    jumpCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-dead`,
    jumpCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
};

/**
 * Registers a skin's 8 base frames plus its cyan/purple clone hologram
 * frames so clones automatically match the player's equipped skin.
 */
const registerSkinFrames = (
  scene: Phaser.Scene,
  id: SkinId,
  idleCanvas: HTMLCanvasElement,
  runCanvas: HTMLCanvasElement,
  runBCanvas: HTMLCanvasElement = runCanvas,
  jumpCanvas: HTMLCanvasElement = runCanvas
): void => {
  registerCharacterFrames(
    scene,
    id,
    idleCanvas,
    runCanvas,
    runBCanvas,
    jumpCanvas
  );
  if (id === 'hooded-runner') return;
  registerCharacterFrames(
    scene,
    `${id}-ghost-cyan`,
    createHologramCanvas(idleCanvas, 'cyan'),
    createHologramCanvas(runCanvas, 'cyan'),
    createHologramCanvas(runBCanvas, 'cyan'),
    createHologramCanvas(jumpCanvas, 'cyan')
  );
  registerCharacterFrames(
    scene,
    `${id}-ghost-purple`,
    createHologramCanvas(idleCanvas, 'purple'),
    createHologramCanvas(runCanvas, 'purple'),
    createHologramCanvas(runBCanvas, 'purple'),
    createHologramCanvas(jumpCanvas, 'purple')
  );
};

const REWARD_SKIN_SPECS = SKIN_SHEETS;

/** Cuts an endgame reward skin sheet if already downloaded. */
export const cutRewardSkinSheet = (
  scene: Phaser.Scene,
  skinId: RewardSkinId
): boolean => {
  if (scene.textures.exists(`char-${skinId}-idle-0`)) return true;
  const spec = REWARD_SKIN_SPECS[skinId];
  const src = getSourceImageElement(scene, spec.rawKey);
  if (!src) return false;
  const idle = extractQuadrantCanvas(src, 0, 0, false);
  const run = extractQuadrantCanvas(src, 1, 0, false);
  skinPreviewDataUrls[skinId] = idle.toDataURL();
  const runB = extractQuadrantCanvas(src, 0, 1, false);
  const jump = extractQuadrantCanvas(src, 1, 1, false);
  registerSkinFrames(scene, skinId, idle, run, runB, jump);
  return true;
};

const enqueueRewardSkinTasks = (
  scene: Phaser.Scene,
  skinId: RewardSkinId,
  pushTask: (fn: () => void) => void
): boolean => {
  if (scene.textures.exists(`char-${skinId}-idle-0`)) return true;
  const spec = REWARD_SKIN_SPECS[skinId];
  const src = getSourceImageElement(scene, spec.rawKey);
  if (!src) return false;
  pushTask(() => {
    cutRewardSkinSheet(scene, skinId);
  });
  return true;
};

const resolveRewardSkinId = (variant: CharacterVariant): RewardSkinId | null =>
  rewardSkinForVariant(variant);

const packCellsCanvas = (
  src: HTMLImageElement | HTMLCanvasElement,
  cells: ReadonlyArray<{ x: number; y: number; w: number; h: number }>,
  cellSize: number
): { packed: HTMLCanvasElement; cols: number; rows: number } | null => {
  const cols = Math.min(4, cells.length);
  const rows = Math.ceil(cells.length / cols);
  const packed = document.createElement('canvas');
  packed.width = cellSize * cols;
  packed.height = cellSize * rows;
  const ctx = packed.getContext('2d');
  if (!ctx) return null;
  const maxSrcDim = Math.max(1, ...cells.map((c) => Math.max(c.w, c.h)));
  const cellScale = Math.min(1, cellSize / maxSrcDim);
  ctx.fillStyle = '#00ff00';
  ctx.fillRect(0, 0, packed.width, packed.height);
  cells.forEach((c, i) => {
    const dw = Math.max(1, Math.round(c.w * cellScale));
    const dh = Math.max(1, Math.round(c.h * cellScale));
    const dx = (i % cols) * cellSize + Math.round((cellSize - dw) / 2);
    const dy = Math.floor(i / cols) * cellSize + cellSize - dh;
    ctx.drawImage(src, c.x, c.y, c.w, c.h, dx, dy, dw, dh);
  });
  return { packed, cols, rows };
};

/**
 * Stage 66 (`GraveboundBishopStage`): cuts boss cells from an image already
 * loaded as texture `rawKey` into `boss-<id>-f<n>` frames, keyed and
 * baseline-aligned like a boss sheet (no glows). Each source rect (a row on
 * its own grid, or a supplementary sheet's cells) is re-packed into a
 * square green cell of a 4-wide grid first (2048 px wide at most, which old
 * WebViews can allocate). False until the image is loaded.
 */
export const cutBossCells = (
  scene: Phaser.Scene,
  rawKey: string,
  id: string,
  cells: ReadonlyArray<{ x: number; y: number; w: number; h: number }>,
  cellSize = 256
): boolean => {
  if (bossFrameMeta[id]) return true;
  const src = getSourceImageElement(scene, rawKey);
  if (!src || cells.length === 0) return false;
  const pack = packCellsCanvas(src, cells, cellSize);
  if (!pack) return false;
  const { frames, meta } = extractAnimationFrames(
    pack.packed,
    pack.cols,
    pack.rows,
    cellSize
  );
  bossFrameMeta[id] = meta;
  frames.forEach((frame, i) => {
    const key = `boss-${id}-f${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
  });
  return true;
};

/**
 * Downloads a custom-grid boss sheet via HTMLImageElement (no raw WebGL upload)
 * and slices each cell across `requestAnimationFrame` frames via `pushTask`.
 */
export const loadAndCutBossCells = (
  scene: Phaser.Scene,
  rawKey: string,
  url: string,
  id: string,
  cells: ReadonlyArray<{ x: number; y: number; w: number; h: number }>,
  onReady?: () => void,
  cellSize = 256
): boolean => {
  if (bossFrameMeta[id]) return true;
  return queueLazySheets(
    scene,
    [
      {
        rawKey,
        url,
        cut: (pushTask) => {
          if (bossFrameMeta[id]) return true;
          const src = getSourceImageElement(scene, rawKey);
          if (!src || cells.length === 0) return false;
          const pack = packCellsCanvas(src, cells, cellSize);
          if (!pack) return false;
          enqueueAnimationSheetTasks(
            pushTask,
            pack.packed,
            pack.cols,
            pack.rows,
            cellSize,
            (i, frame) => {
              const key = `boss-${id}-f${i}`;
              if (!scene.textures.exists(key)) {
                scene.textures.addCanvas(key, frame);
              }
            },
            (meta) => {
              bossFrameMeta[id] = meta;
            }
          );
          return true;
        },
      },
    ],
    onReady
  );
};

export type TextureStep = {
  label: string;
  run: () => void;
};

/**
 * Sprite processing (chroma-keying sheets into high-res frames) split into
 * steps so the loading screen can repaint between them instead of freezing.
 */
/** Layout of `assets/sprites/artifacts-sheet.jpg`: 15 rows × 6 frames. */
const ARTIFACT_COLS = 6;
const ARTIFACT_ROWS = 15;

/** Artifact frames used in chambers: texture key → [row, col] (0-based). */
const ARTIFACT_FRAMES: Record<string, [number, number]> = {
  'art-gargoyle-idle': [14, 0],
  'art-gargoyle-fire': [14, 1],
  'art-arrow': [14, 2],
  'art-arrow-stuck': [14, 3],
  'art-panel': [14, 4],
  'art-arrow-snapped': [14, 5],
  // Floor lever: full left → full right (0–4), activation spark (5).
  'art-lever-0': [4, 0],
  'art-lever-1': [4, 1],
  'art-lever-2': [4, 2],
  'art-lever-3': [4, 3],
  'art-lever-4': [4, 4],
  // Spring pad: idle, compress ×2, launch flash, recoil ×2.
  'art-spring-0': [3, 0],
  'art-spring-1': [3, 1],
  'art-spring-2': [3, 2],
  'art-spring-3': [3, 3],
  'art-spring-4': [3, 4],
  'art-spring-5': [3, 5],
  // Gear platform: a stone deck on turning gears (6 frames).
  'art-gear-0': [6, 0],
  'art-gear-1': [6, 1],
  'art-gear-2': [6, 2],
  'art-gear-3': [6, 3],
  'art-gear-4': [6, 4],
  'art-gear-5': [6, 5],
  // Hourglass button: sand full, turn-over flash, draining ×2, run out, the
  // floor button (TimerRenderer).
  'art-timer-0': [5, 0],
  'art-timer-1': [5, 1],
  'art-timer-2': [5, 2],
  'art-timer-3': [5, 3],
  'art-timer-4': [5, 4],
  'art-timer-btn': [5, 5],
  // Glass pane: intact, cracking ×3, shatter, ghost regrow (GlassRenderer).
  'art-glass-0': [11, 0],
  'art-glass-1': [11, 1],
  'art-glass-2': [11, 2],
  'art-glass-3': [11, 3],
  'art-glass-4': [11, 4],
  'art-glass-5': [11, 5],
  // Clock-bomb barrel: idle, fuse ×2, glowing, explosion, smoke (FireRenderer).
  'art-bomb-0': [1, 0],
  'art-bomb-1': [1, 1],
  'art-bomb-2': [1, 2],
  'art-bomb-3': [1, 3],
  'art-bomb-4': [1, 4],
  'art-bomb-5': [1, 5],
  // Breakable wall: intact, cracked, crumbling ×2, rubble ×2 (FireRenderer).
  'art-wall-0': [12, 0],
  'art-wall-1': [12, 1],
  'art-wall-2': [12, 2],
  'art-wall-3': [12, 3],
  'art-wall-4': [12, 4],
  'art-wall-5': [12, 5],
};

/**
 * Generated sheets don't keep rows exactly on the grid: art can start a
 * little above its row line. Moves a row line (`lineY`) to the nearest
 * all-green band within reach, so each cell gets all of its own art and
 * none of its neighbour's. Returns null when no clean band is near.
 */
const snapRowLine = (
  src: HTMLImageElement | HTMLCanvasElement,
  sx: number,
  w: number,
  lineY: number,
  reach: number
): number | null => {
  const top = Math.max(0, Math.round(lineY - reach));
  const bottom = Math.min(src.height, Math.round(lineY + reach));
  const h = bottom - top;
  if (h <= 0 || w <= 0) return null;
  const probe = document.createElement('canvas');
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, sx, top, w, h, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const rowIsGreen = (y: number): boolean => {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4;
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      if (!(g > 150 && r < 120 && b < 120)) return false;
    }
    return true;
  };
  const at = Math.round(lineY) - top;
  for (let d = 0; d <= reach; d += 1) {
    if (at - d >= 0 && at - d < h && rowIsGreen(at - d)) return top + at - d;
    if (at + d >= 0 && at + d < h && rowIsGreen(at + d)) return top + at + d;
  }
  return null;
};

/**
 * Cuts one cell of a sprite sheet on #00FF00: a small inset skips any grid
 * line, the row edges snap to the green gap between rows, the green is
 * keyed out (edges despilled) and the art is trimmed.
 */
const cutSheetCell = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  row: number,
  col: number
): HTMLCanvasElement => {
  const cellW = src.width / cols;
  const cellH = src.height / rows;
  const inset = Math.round(Math.min(cellW, cellH) * 0.02);
  const sx = Math.round(col * cellW) + inset;
  const w = Math.round(cellW) - inset * 2;
  const reach = Math.round(cellH * 0.25);
  const topLine = row * cellH;
  const bottomLine = (row + 1) * cellH;
  const sy =
    row === 0
      ? inset
      : (snapRowLine(src, sx, w, topLine, reach) ??
        Math.round(topLine) + inset);
  const ey =
    row === rows - 1
      ? src.height - inset
      : (snapRowLine(src, sx, w, bottomLine, reach) ??
        Math.round(bottomLine) - inset);
  const h = Math.max(1, ey - sy);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.drawImage(src, sx, sy, w, h, 0, 0, w, h);
  chromaKeyGreenCanvas(ctx, w, h, true);
  return trimCanvas(canvas);
};

export const createTextureSteps = (scene: Phaser.Scene): TextureStep[] => {
  const heroSheet = getSourceImageElement(scene, 'raw-hero-sheet');
  const skinsSheet = getSourceImageElement(scene, 'raw-skins-ghosts-sheet');
  const skinsPosesSheet = getSourceImageElement(scene, 'raw-skins-poses-sheet');
  const platDoorsSheet = getSourceImageElement(
    scene,
    'raw-platforms-doors-sheet'
  );
  const propsSheet = getSourceImageElement(scene, 'raw-props-hazards-sheet');
  const sidePropsSheet = getSourceImageElement(scene, 'raw-side-props-sheet');
  cachedMasterSheetEl = getSourceImageElement(scene, 'raw-master-asset-sheet');

  const artifactsSheet = getSourceImageElement(scene, 'raw-artifacts-sheet');

  return [
    {
      label: 'Artifacts',
      run: () => {
        if (!artifactsSheet) return;
        for (const [key, [row, col]] of Object.entries(ARTIFACT_FRAMES)) {
          if (scene.textures.exists(key)) continue;
          scene.textures.addCanvas(
            key,
            cutSheetCell(artifactsSheet, ARTIFACT_COLS, ARTIFACT_ROWS, row, col)
          );
        }
      },
    },
    {
      label: 'Runner & clones',
      run: () => {
        // 1. Extract High-Res Character Frames (280x280 native canvas for Retina crispness!)
        if (heroSheet) {
          const idleCanvas = extractQuadrantCanvas(heroSheet, 0, 0, false);
          const runACanvas = extractQuadrantCanvas(heroSheet, 1, 0, false);
          const runBCanvas = extractQuadrantCanvas(heroSheet, 0, 1, false);
          const jumpCanvas = extractQuadrantCanvas(heroSheet, 1, 1, false);
          cachedHeroIdleCanvas = idleCanvas;

          const charW = CHAR_TEX_W;
          const charH = CHAR_TEX_H;

          registerHighResTexture(
            scene,
            'char-hooded-runner-idle-0',
            idleCanvas,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-idle-1',
            idleCanvas,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-run-0',
            runACanvas,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-run-1',
            runACanvas,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-run-2',
            runBCanvas,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-run-3',
            runBCanvas,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-jump',
            jumpCanvas,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-hooded-runner-dead',
            jumpCanvas,
            charW,
            charH,
            true
          );

          const ghostCyanRun = skinsSheet
            ? extractQuadrantCanvas(skinsSheet, 0, 0, false)
            : createHologramCanvas(runACanvas, 'cyan');
          const ghostPurpleRun = skinsSheet
            ? extractQuadrantCanvas(skinsSheet, 1, 0, false)
            : createHologramCanvas(runACanvas, 'purple');

          const cyanIdle = createHologramCanvas(idleCanvas, 'cyan');
          const cyanRunB = createHologramCanvas(runBCanvas, 'cyan');
          const cyanJump = createHologramCanvas(jumpCanvas, 'cyan');

          registerHighResTexture(
            scene,
            'char-ghost-cyan-idle-0',
            cyanIdle,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-idle-1',
            cyanIdle,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-run-0',
            ghostCyanRun,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-run-1',
            ghostCyanRun,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-run-2',
            cyanRunB,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-run-3',
            cyanRunB,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-jump',
            cyanJump,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-cyan-dead',
            cyanJump,
            charW,
            charH,
            true
          );

          const purpleIdle = createHologramCanvas(idleCanvas, 'purple');
          const purpleRunB = createHologramCanvas(runBCanvas, 'purple');
          const purpleJump = createHologramCanvas(jumpCanvas, 'purple');

          registerHighResTexture(
            scene,
            'char-ghost-purple-idle-0',
            purpleIdle,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-idle-1',
            purpleIdle,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-run-0',
            ghostPurpleRun,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-run-1',
            ghostPurpleRun,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-run-2',
            purpleRunB,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-run-3',
            purpleRunB,
            charW,
            charH - 6,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-jump',
            purpleJump,
            charW,
            charH,
            true
          );
          registerHighResTexture(
            scene,
            'char-ghost-purple-dead',
            purpleJump,
            charW,
            charH,
            true
          );

          if (skinsSheet) {
            const cyberCatRunCanvas = extractQuadrantCanvas(
              skinsSheet,
              0,
              1,
              false
            );
            const chronoMageRunCanvas = extractQuadrantCanvas(
              skinsSheet,
              1,
              1,
              false
            );

            const cyberCatIdleCanvas = skinsPosesSheet
              ? extractQuadrantCanvas(skinsPosesSheet, 0, 0, false)
              : cyberCatRunCanvas;
            const chronoMageIdleCanvas = skinsPosesSheet
              ? extractQuadrantCanvas(skinsPosesSheet, 1, 0, false)
              : chronoMageRunCanvas;
            const voidKnightIdleCanvas = skinsPosesSheet
              ? extractQuadrantCanvas(skinsPosesSheet, 0, 1, false)
              : purpleIdle;
            const voidKnightRunCanvas = skinsPosesSheet
              ? extractQuadrantCanvas(skinsPosesSheet, 1, 1, false)
              : ghostPurpleRun;

            cachedCyberCatIdleCanvas = cyberCatIdleCanvas;
            cachedChronoMageIdleCanvas = chronoMageIdleCanvas;
            cachedVoidKnightIdleCanvas = voidKnightIdleCanvas;

            const skinMap: Array<{
              id: SkinId;
              idleCanvas: HTMLCanvasElement;
              runCanvas: HTMLCanvasElement;
            }> = [
              {
                id: 'cyber-cat',
                idleCanvas: cyberCatIdleCanvas,
                runCanvas: cyberCatRunCanvas,
              },
              {
                id: 'chrono-mage',
                idleCanvas: chronoMageIdleCanvas,
                runCanvas: chronoMageRunCanvas,
              },
              {
                id: 'void-knight',
                idleCanvas: voidKnightIdleCanvas,
                runCanvas: voidKnightRunCanvas,
              },
            ];

            for (const sk of skinMap) {
              registerSkinFrames(scene, sk.id, sk.idleCanvas, sk.runCanvas);
            }
          }
        }
      },
    },
    {
      label: 'Stone & portals',
      run: () => {
        // 2. Extract High-Res Stone Blocks & Archway Exit Doors
        if (platDoorsSheet) {
          cachedStoneBlockCanvas = extractQuadrantCanvas(
            platDoorsSheet,
            0,
            0,
            true
          );
          const doorLockedCanvas = extractQuadrantCanvas(
            platDoorsSheet,
            0,
            1,
            true
          );
          const doorUnlockedCanvas = extractQuadrantCanvas(
            platDoorsSheet,
            1,
            1,
            true
          );

          registerHighResTexture(
            scene,
            'prop-door-locked',
            doorLockedCanvas,
            320,
            350,
            true
          );
          registerHighResTexture(
            scene,
            'prop-door-unlocked',
            doorUnlockedCanvas,
            320,
            350,
            true
          );
        }
      },
    },
    {
      label: 'Switches & lasers',
      run: () => {
        // 3. Extract Orthogonal 2D Side-View Switch, Crate, Laser Turret, and Walkway Slab
        if (sidePropsSheet) {
          const flatSwitchCanvas = extractQuadrantCanvas(
            sidePropsSheet,
            0,
            0,
            true
          );
          const flatCrateCanvas = extractQuadrantCanvas(
            sidePropsSheet,
            1,
            0,
            true
          );
          const laserTurretCanvas = extractQuadrantCanvas(
            sidePropsSheet,
            0,
            1,
            true
          );
          cachedWalkwaySlabCanvas = extractQuadrantCanvas(
            sidePropsSheet,
            1,
            1,
            true
          );

          registerHighResTexture(
            scene,
            'prop-switch',
            flatSwitchCanvas,
            240,
            96,
            true
          );
          const plate = scene.textures.exists('prop-switch')
            ? scene.textures.get('prop-switch').getSourceImage()
            : null;
          if (plate instanceof HTMLCanvasElement) {
            for (const [key, color] of [
              [PLATE_TEXTURES.cyan, 0x00f5d4],
              [PLATE_TEXTURES.magenta, 0xff2a85],
            ] as const) {
              if (!scene.textures.exists(key)) {
                scene.textures.addCanvas(key, recolorPlateCanvas(plate, color));
              }
            }
          }
          registerHighResTexture(
            scene,
            'prop-crate',
            flatCrateCanvas,
            200,
            200,
            true
          );
          registerHighResTexture(
            scene,
            'prop-laser-turret',
            laserTurretCanvas,
            180,
            200,
            false
          );
        }
      },
    },
    {
      label: 'Sentinels & spikes',
      run: () => {
        // 4. Extract High-Res Spiky Sentinel & Crystal Spikes
        if (propsSheet) {
          const sentinelCanvas = extractQuadrantCanvas(propsSheet, 0, 0, true);
          const spikesCanvas = extractQuadrantCanvas(propsSheet, 1, 1, true);

          registerHighResTexture(
            scene,
            'prop-sentinel',
            sentinelCanvas,
            240,
            240,
            false
          );
          registerHighResTexture(
            scene,
            'prop-spikes',
            spikesCanvas,
            280,
            120,
            true
          );
        }
      },
    },
    {
      label: 'Laser beams',
      run: () => {
        // 5. Generate High-Res Smooth Vertical Plasma Laser Beam Texture (no round lollipop caps!)
        if (!scene.textures.exists('laser-beam-tex')) {
          const bw = 96;
          const bh = 256;
          const lTex = scene.textures.createCanvas('laser-beam-tex', bw, bh);
          if (lTex) {
            const ctx = lTex.getContext();
            const grad = ctx.createLinearGradient(0, 0, bw, 0);
            grad.addColorStop(0, 'rgba(255, 16, 80, 0)');
            grad.addColorStop(0.18, 'rgba(255, 16, 80, 0.16)');
            grad.addColorStop(0.34, 'rgba(255, 38, 102, 0.65)');
            grad.addColorStop(0.44, 'rgba(255, 120, 168, 0.95)');
            grad.addColorStop(0.48, 'rgba(255, 250, 252, 1)');
            grad.addColorStop(0.52, 'rgba(255, 250, 252, 1)');
            grad.addColorStop(0.56, 'rgba(255, 120, 168, 0.95)');
            grad.addColorStop(0.66, 'rgba(255, 38, 102, 0.65)');
            grad.addColorStop(0.82, 'rgba(255, 16, 80, 0.16)');
            grad.addColorStop(1, 'rgba(255, 16, 80, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, bw, bh);
            lTex.refresh();
          }
        }

        // 6. Generate High-Res Laser Floor Receiver Socket Texture
        if (!scene.textures.exists('laser-receiver-tex')) {
          const rw = 128;
          const rh = 36;
          const rTex = scene.textures.createCanvas(
            'laser-receiver-tex',
            rw,
            rh
          );
          if (rTex) {
            const ctx = rTex.getContext();
            // Stepped dark metal pedestal
            ctx.fillStyle = '#24153d';
            ctx.strokeStyle = '#6c5ce7';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.roundRect(14, 14, rw - 28, 18, 5);
            ctx.fill();
            ctx.stroke();

            // Glowing plasma receptor lens strip
            const lensGrad = ctx.createLinearGradient(28, 0, rw - 28, 0);
            lensGrad.addColorStop(0, '#ff1e56');
            lensGrad.addColorStop(0.5, '#fff0f5');
            lensGrad.addColorStop(1, '#ff1e56');
            ctx.shadowColor = '#ff1e56';
            ctx.shadowBlur = 12;
            ctx.fillStyle = lensGrad;
            ctx.beginPath();
            ctx.roundRect(30, 8, rw - 60, 8, 4);
            ctx.fill();
            rTex.refresh();
          }
        }
      },
    },
    {
      label: 'Golden key',
      run: () => {
        // 7. Generate High-Res Golden Key Texture
        if (!scene.textures.exists('prop-key')) {
          const kTex = scene.textures.createCanvas('prop-key', 128, 128);
          if (kTex) {
            const ctx = kTex.getContext();
            ctx.save();
            ctx.translate(64, 64);
            ctx.rotate(-Math.PI / 4);
            ctx.shadowColor = '#ffbe0b';
            ctx.shadowBlur = 18;
            ctx.strokeStyle = '#ffbe0b';
            ctx.fillStyle = '#ffd166';
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.arc(-22, 0, 20, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(-2, 0);
            ctx.lineTo(36, 0);
            ctx.lineTo(36, 16);
            ctx.moveTo(22, 0);
            ctx.lineTo(22, 14);
            ctx.stroke();
            ctx.restore();
            kTex.refresh();
          }
        }
      },
    },
  ];
};

let coreSkinPreviewsBuilt = false;

/** Lazily generates data URLs for the core skin cards when Collection/Victory opens. */
export const ensureSkinPreviewDataUrls = (
  onReady?: () => void,
  skinIds: readonly SkinId[] = REWARD_SKINS
): void => {
  if (!coreSkinPreviewsBuilt) {
    coreSkinPreviewsBuilt = true;
    if (cachedHeroIdleCanvas)
      skinPreviewDataUrls['hooded-runner'] = cachedHeroIdleCanvas.toDataURL();
    if (cachedCyberCatIdleCanvas)
      skinPreviewDataUrls['cyber-cat'] = cachedCyberCatIdleCanvas.toDataURL();
    if (cachedChronoMageIdleCanvas)
      skinPreviewDataUrls['chrono-mage'] =
        cachedChronoMageIdleCanvas.toDataURL();
    if (cachedVoidKnightIdleCanvas)
      skinPreviewDataUrls['void-knight'] =
        cachedVoidKnightIdleCanvas.toDataURL();
  }
  for (const id of REWARD_SKINS) {
    if (!skinIds.includes(id) || skinPreviewDataUrls[id]) continue;
    const spec = REWARD_SKIN_SPECS[id];
    downloadRawImage(spec.rawKey, spec.url, (succeeded) => {
      if (!succeeded) return;
      if (!skinPreviewDataUrls[id]) {
        const src = loadedRawImages.get(spec.rawKey);
        if (!src) return;
        skinPreviewDataUrls[id] = extractQuadrantCanvas(
          src,
          0,
          0,
          false
        ).toDataURL();
      }
      onReady?.();
    });
  }
};

let relicPreviewsBuilt = false;

/** Lazily generates relic preview data URLs on first Collection/Victory view. */
export const ensureRelicPreviewDataUrls = (): void => {
  if (relicPreviewsBuilt) return;
  relicPreviewsBuilt = true;

  if (cachedMasterSheetEl) {
    const relicCoords: Array<{ id: RelicId; x: number; w: number }> = [
      { id: 'echo-hourglass', x: 45, w: 180 },
      { id: 'time-shard', x: 305, w: 210 },
      { id: 'astral-compass', x: 580, w: 215 },
      { id: 'clockwork-key', x: 855, w: 215 },
      { id: 'arcane-grimoire', x: 1125, w: 220 },
      { id: 'foundry-core', x: 1400, w: 225 },
      { id: 'starlight-lens', x: 1680, w: 220 },
      { id: 'phantom-lantern', x: 1960, w: 215 },
      { id: 'alchemical-vial', x: 2235, w: 210 },
      { id: 'sovereign-crown', x: 2495, w: 230 },
    ];
    for (const rc of relicCoords) {
      if (relicPreviewDataUrls[rc.id]) continue;
      const iconCanvas = extractMasterRegionCanvas(
        cachedMasterSheetEl,
        rc.x,
        1315,
        rc.w,
        213
      );
      relicPreviewDataUrls[rc.id] = iconCanvas.toDataURL();
    }
  }

  if (!relicPreviewDataUrls['echo-hourglass']) {
    relicPreviewDataUrls['echo-hourglass'] = 'assets/ui/relic-hourglass.png';
  }

  if (!relicPreviewDataUrls['time-shard']) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const bg = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      bg.addColorStop(0, 'rgba(0, 245, 255, 0.35)');
      bg.addColorStop(0.6, 'rgba(123, 44, 191, 0.25)');
      bg.addColorStop(1, 'rgba(16, 8, 36, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 128);

      ctx.save();
      ctx.translate(64, 64);
      ctx.shadowColor = '#00f5ff';
      ctx.shadowBlur = 16;

      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(30, -10);
      ctx.lineTo(18, 42);
      ctx.lineTo(-18, 42);
      ctx.lineTo(-30, -10);
      ctx.closePath();
      const grad = ctx.createLinearGradient(-28, -44, 28, 44);
      grad.addColorStop(0, '#00f5ff');
      grad.addColorStop(0.5, '#9d4edd');
      grad.addColorStop(1, '#ff2a85');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e0fbfc';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(0, 42);
      ctx.moveTo(-30, -10);
      ctx.lineTo(30, -10);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.stroke();
      ctx.restore();
      relicPreviewDataUrls['time-shard'] = c.toDataURL();
    }
  }

  if (!relicPreviewDataUrls['astral-compass']) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const bg = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      bg.addColorStop(0, 'rgba(255, 190, 11, 0.3)');
      bg.addColorStop(0.65, 'rgba(0, 245, 212, 0.2)');
      bg.addColorStop(1, 'rgba(16, 8, 36, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 128);

      ctx.save();
      ctx.translate(64, 64);
      ctx.shadowColor = '#ffbe0b';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#00f5d4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 28, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(0, -44);
      ctx.lineTo(9, -9);
      ctx.lineTo(44, 0);
      ctx.lineTo(9, 9);
      ctx.lineTo(0, 44);
      ctx.lineTo(-9, 9);
      ctx.lineTo(-44, 0);
      ctx.lineTo(-9, -9);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#00f5ff';
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      relicPreviewDataUrls['astral-compass'] = c.toDataURL();
    }
  }

  if (!relicPreviewDataUrls['clockwork-key']) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const bg = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      bg.addColorStop(0, 'rgba(255, 209, 102, 0.35)');
      bg.addColorStop(0.65, 'rgba(199, 125, 255, 0.22)');
      bg.addColorStop(1, 'rgba(16, 8, 36, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 128, 128);

      ctx.save();
      ctx.translate(64, 64);
      ctx.rotate(-Math.PI / 4);
      ctx.shadowColor = '#ffbe0b';
      ctx.shadowBlur = 16;

      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(-20, 0, 19, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#c77dff';
      ctx.beginPath();
      ctx.arc(-20, 0, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-1, 0);
      ctx.lineTo(38, 0);
      ctx.lineTo(38, 16);
      ctx.moveTo(24, 0);
      ctx.lineTo(24, 14);
      ctx.moveTo(12, 0);
      ctx.lineTo(12, 10);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ffd166';
      ctx.stroke();
      ctx.restore();
      relicPreviewDataUrls['clockwork-key'] = c.toDataURL();
    }
  }
};

type SliceTask = () => void;

type LazySheetItem = {
  rawKey: string;
  url: string;
  cut: (pushTask: (fn: SliceTask) => void) => boolean;
};

const ASSET_SLICE_BUDGET_MS = 5;
const queuedImageKeys = new Set<string>();
const failedImageKeys = new Set<string>();
const pendingRawImageListeners = new Map<
  string,
  Array<(succeeded: boolean) => void>
>();
const queuedCutKeys = new Set<string>();
const pendingCutFinishListeners = new Map<string, Array<() => void>>();
const pendingSliceQueue: SliceTask[] = [];
let sliceRafScheduled = false;

const scheduleSliceDrain = (): void => {
  if (sliceRafScheduled || pendingSliceQueue.length === 0) return;
  sliceRafScheduled = true;
  window.requestAnimationFrame(runNextAssetSlice);
};

const runNextAssetSlice = (): void => {
  sliceRafScheduled = false;
  const start = performance.now();
  while (pendingSliceQueue.length > 0) {
    const task = pendingSliceQueue.shift();
    task?.();
    if (performance.now() - start >= ASSET_SLICE_BUDGET_MS) break;
  }
  if (pendingSliceQueue.length > 0) scheduleSliceDrain();
};

const enqueueSliceTask = (task: SliceTask): void => {
  pendingSliceQueue.push(task);
  scheduleSliceDrain();
};

const downloadRawImage = (
  rawKey: string,
  url: string,
  onDone: (succeeded: boolean) => void
): void => {
  if (loadedRawImages.has(rawKey)) {
    onDone(true);
    return;
  }
  if (failedImageKeys.has(rawKey)) {
    onDone(false);
    return;
  }
  const existing = pendingRawImageListeners.get(rawKey);
  if (existing) {
    existing.push(onDone);
    return;
  }
  pendingRawImageListeners.set(rawKey, [onDone]);
  queuedImageKeys.add(rawKey);
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    queuedImageKeys.delete(rawKey);
    loadedRawImages.set(rawKey, img);
    const cbs = pendingRawImageListeners.get(rawKey) ?? [];
    pendingRawImageListeners.delete(rawKey);
    for (const cb of cbs) cb(true);
  };
  img.onerror = () => {
    queuedImageKeys.delete(rawKey);
    failedImageKeys.add(rawKey);
    const cbs = pendingRawImageListeners.get(rawKey) ?? [];
    pendingRawImageListeners.delete(rawKey);
    for (const cb of cbs) cb(false);
  };
  img.src = url;
};

/** True while a lazy sheet is already queued or downloading. */
export const isRawImageQueued = (rawKey: string): boolean =>
  queuedImageKeys.has(rawKey);

const queueLazySheets = (
  scene: Phaser.Scene,
  items: LazySheetItem[],
  onReady?: () => void
): boolean => {
  const pendingItems: LazySheetItem[] = [];
  let pendingSlicesForReady = 0;
  let notified = false;

  // Fires once the batch has settled, including when every download failed,
  // so a run waiting on this art starts now instead of at its time cap.
  const maybeNotifyReady = (): void => {
    if (notified) return;
    if (pendingItems.length === 0 && pendingSlicesForReady === 0) {
      notified = true;
      onReady?.();
    }
  };

  const scheduleCut = (item: LazySheetItem): boolean => {
    if (queuedCutKeys.has(item.rawKey)) {
      pendingSlicesForReady += 1;
      const listeners = pendingCutFinishListeners.get(item.rawKey) ?? [];
      listeners.push(() => {
        pendingSlicesForReady = Math.max(0, pendingSlicesForReady - 1);
        maybeNotifyReady();
      });
      pendingCutFinishListeners.set(item.rawKey, listeners);
      return false;
    }

    const tasks: SliceTask[] = [];
    const ok = item.cut((fn) => tasks.push(fn));
    if (!ok) return true;
    if (tasks.length === 0) {
      return true;
    }

    queuedCutKeys.add(item.rawKey);
    pendingSlicesForReady += 1;
    let remainingTasks = tasks.length;
    const finishAllForKey = (): void => {
      queuedCutKeys.delete(item.rawKey);
      pendingSlicesForReady = Math.max(0, pendingSlicesForReady - 1);
      const listeners = pendingCutFinishListeners.get(item.rawKey) ?? [];
      pendingCutFinishListeners.delete(item.rawKey);
      for (const listener of listeners) listener();
      maybeNotifyReady();
    };
    for (const task of tasks) {
      enqueueSliceTask(() => {
        if (scene.sys?.textures) task();
        remainingTasks -= 1;
        if (remainingTasks === 0) finishAllForKey();
      });
    }
    return false;
  };

  for (const item of items) {
    if (loadedRawImages.has(item.rawKey) || scene.textures.exists(item.rawKey)) {
      scheduleCut(item);
    } else if (!failedImageKeys.has(item.rawKey)) {
      pendingItems.push(item);
    }
  }

  if (pendingItems.length === 0 && pendingSlicesForReady === 0) {
    return true;
  }

  for (const item of [...pendingItems]) {
    downloadRawImage(item.rawKey, item.url, (succeeded) => {
      const idx = pendingItems.indexOf(item);
      if (idx !== -1) pendingItems.splice(idx, 1);
      if (succeeded) {
        scheduleCut(item);
      }
      maybeNotifyReady();
    });
  }
  return false;
};

/**
 * Ensures any lazily-loaded boss, creature, or reward skin sheets needed by
 * `level` and `skinId` are downloaded and cut. Returns true if everything was
 * already ready; otherwise starts background downloads/slices and invokes
 * `onReady` once the batch finishes.
 */
export const ensureLevelAssets = (
  scene: Phaser.Scene,
  level: LevelDef,
  skinId: SkinId,
  onReady: () => void
): boolean => {
  const items: LazySheetItem[] = [];
  const pushBoss = (id: string): void => {
    const def = getBossDefById(id);
    if (!def) return;
    items.push({
      rawKey: `raw-boss-${def.id}`,
      url: def.sheetUrl,
      cut: (pushTask) => enqueueBossSheetTasks(scene, def.id, pushTask),
    });
    if (def.power.kind === 'last-echo' || level.lastEcho) {
      for (const sheet of LAST_ECHO_SHEETS) {
        items.push({
          rawKey: `raw-boss-${sheet.id}`,
          url: sheet.url,
          cut: (pushTask) => enqueueLastEchoSheetTasks(scene, sheet.id, pushTask),
        });
      }
    }
  };

  if (level.boss && !((level.bishop || level.matron) && !level.reprise)) {
    pushBoss(level.boss.boss.artFrom ?? level.boss.boss.id);
  }
  if (level.reprise) {
    pushBoss('lagwarden');
    pushBoss('ironchain-gaoler');
    pushBoss('mirror-matron');
  }
  if (level.mites?.length) {
    const spec = CREATURE_SPECS['tick-mite'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: (pushTask) => enqueueCreatureSheetTasks(scene, 'tick-mite', pushTask),
    });
  }
  if (level.segments?.some((s) => s.beacon)) {
    const spec = CREATURE_SPECS['sundial-beacon'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: (pushTask) =>
        enqueueCreatureSheetTasks(scene, 'sundial-beacon', pushTask),
    });
  }
  if (level.bats?.length) {
    const spec = CREATURE_SPECS['chime-bat'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: (pushTask) => enqueueCreatureSheetTasks(scene, 'chime-bat', pushTask),
    });
  }
  if (level.sentinels.some((s) => s.look === 'gear-hound')) {
    const spec = CREATURE_SPECS['gear-hound'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: (pushTask) => enqueueCreatureSheetTasks(scene, 'gear-hound', pushTask),
    });
  }
  const baseRewardSkin = resolveRewardSkinId(skinId);
  if (baseRewardSkin) {
    const spec = REWARD_SKIN_SPECS[baseRewardSkin];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: (pushTask) => enqueueRewardSkinTasks(scene, baseRewardSkin, pushTask),
    });
  }

  if (items.length === 0) return true;
  return queueLazySheets(scene, items, onReady);
};

/** Ensures an equipped reward skin finishes downloading and cutting on demand. */
export const ensureRewardSkinLoaded = (
  scene: Phaser.Scene,
  skinId: CharacterVariant,
  onReady?: () => void
): boolean => {
  const rewardSkin = resolveRewardSkinId(skinId);
  if (!rewardSkin) return true;
  const spec = REWARD_SKIN_SPECS[rewardSkin];
  return queueLazySheets(
    scene,
    [
      {
        rawKey: spec.rawKey,
        url: spec.url,
        cut: (pushTask) => enqueueRewardSkinTasks(scene, rewardSkin, pushTask),
      },
    ],
    onReady
  );
};

let warmupStarted = false;

/**
 * Prefetches small secondary creature sprite sheets into the browser HTTP
 * cache in idle time without running heavy main-thread chroma-keying until
 * a chamber actually spawns those creatures.
 */
export const startBackgroundAssetWarmup = (scene: Phaser.Scene): void => {
  if (warmupStarted) return;
  warmupStarted = true;

  const urls = [
    CREATURE_SPECS['sundial-beacon'].url,
    CREATURE_SPECS['tick-mite'].url,
    CREATURE_SPECS['chime-bat'].url,
    CREATURE_SPECS['gear-hound'].url,
  ];

  let idx = 0;
  let stopped = false;
  scene.events.once('shutdown', () => {
    stopped = true;
  });

  const stepNext = (): void => {
    if (stopped || !scene.scene.isActive() || idx >= urls.length) return;
    const url = urls[idx]!;
    idx += 1;
    const img = new Image();
    img.decoding = 'async';
    const next = (): void => {
      if (!stopped) window.setTimeout(stepNext, 250);
    };
    img.onload = next;
    img.onerror = next;
    img.src = url;
  };

  window.setTimeout(stepNext, 1200);
};

const createdPlatformTextureKeys = new Set<string>();

/** Evicts oldest cached `plat-hd-*` platform textures to bound GPU memory. */
export const prunePlatformTextures = (
  scene: Phaser.Scene,
  maxKeep = 96
): void => {
  while (createdPlatformTextureKeys.size > maxKeep) {
    const oldest = createdPlatformTextureKeys.values().next().value;
    if (!oldest) break;
    createdPlatformTextureKeys.delete(oldest);
    if (scene.textures.exists(oldest)) {
      scene.textures.remove(oldest);
    }
  }
};

/** Runs every step at once (no progress reporting). */
export const generateGameTextures = (scene: Phaser.Scene): void => {
  for (const step of createTextureSteps(scene)) step.run();
};

/**
 * Builds a 2x Retina high-DPI 9-slice stone platform or walkway slab texture
 * so every brick, bevel, and glowing underside tech-strip is razor-sharp.
 */
export const getOrCreatePlatformTexture = (
  scene: Phaser.Scene,
  width: number,
  height: number,
  style: 'stone' | 'ledge' | 'bridge'
): string => {
  const scaleDpi = width * height > 45000 ? 1 : 2;
  const w = Math.max(32, Math.round(width)) * scaleDpi;
  const h = Math.max(20, Math.round(height)) * scaleDpi;
  const key = `plat-hd-${style}-${w}x${h}`;

  if (scene.textures.exists(key)) {
    createdPlatformTextureKeys.delete(key);
    createdPlatformTextureKeys.add(key);
    return key;
  }

  createdPlatformTextureKeys.add(key);

  // Horizontal carved purple stone walkway slab with glowing red underside tech-lights
  if (style === 'ledge' && cachedWalkwaySlabCanvas) {
    const src = cachedWalkwaySlabCanvas;
    const sw = src.width;
    const sh = src.height;
    const slabH = Math.max(h, 64);

    const tex = scene.textures.createCanvas(key, w, slabH);
    if (tex) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const cornerSrcW = Math.floor(sw * 0.2);
      const midSrcW = sw - cornerSrcW * 2;
      const cornerDstW = Math.min(Math.floor(w * 0.22), 68);

      // Left cap & Right cap
      ctx.drawImage(src, 0, 0, cornerSrcW, sh, 0, 0, cornerDstW, slabH);
      ctx.drawImage(
        src,
        sw - cornerSrcW,
        0,
        cornerSrcW,
        sh,
        w - cornerDstW,
        0,
        cornerDstW,
        slabH
      );

      // Tiled center slab
      const stepW = 190;
      for (let tx = cornerDstW; tx < w - cornerDstW; tx += stepW) {
        const curW = Math.min(stepW, w - cornerDstW - tx);
        const srcClipW = Math.round((curW / stepW) * midSrcW);
        ctx.drawImage(
          src,
          cornerSrcW,
          0,
          Math.max(1, srcClipW),
          sh,
          tx,
          0,
          curW,
          slabH
        );
      }

      tex.refresh();
    }
    return key;
  }

  // Deep Gothic Stone Foundation Block
  if (cachedStoneBlockCanvas) {
    const src = cachedStoneBlockCanvas;
    const sw = src.width;
    const sh = src.height;

    const tex = scene.textures.createCanvas(key, w, h);
    if (tex) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const capSrcH = Math.floor(sh * 0.34);
      const bodySrcH = sh - capSrcH;
      const capDstH = Math.min(h, 68);
      const bodyDstH = Math.max(0, h - capDstH);

      const cornerSrcW = Math.floor(sw * 0.22);
      const midSrcW = sw - cornerSrcW * 2;
      const cornerDstW = Math.min(Math.floor(w * 0.25), 76);

      ctx.drawImage(src, 0, 0, cornerSrcW, capSrcH, 0, 0, cornerDstW, capDstH);
      ctx.drawImage(
        src,
        sw - cornerSrcW,
        0,
        cornerSrcW,
        capSrcH,
        w - cornerDstW,
        0,
        cornerDstW,
        capDstH
      );

      const tileStepW = 172;
      for (let tx = cornerDstW; tx < w - cornerDstW; tx += tileStepW) {
        const curW = Math.min(tileStepW, w - cornerDstW - tx);
        const srcClipW = Math.round((curW / tileStepW) * midSrcW);
        ctx.drawImage(
          src,
          cornerSrcW,
          0,
          Math.max(1, srcClipW),
          capSrcH,
          tx,
          0,
          curW,
          capDstH
        );
      }

      if (bodyDstH > 0) {
        const rowStepH = 128;
        for (let ty = capDstH; ty < h; ty += rowStepH) {
          const curH = Math.min(rowStepH, h - ty);
          ctx.drawImage(
            src,
            0,
            capSrcH,
            cornerSrcW,
            bodySrcH,
            0,
            ty,
            cornerDstW,
            curH
          );
          ctx.drawImage(
            src,
            sw - cornerSrcW,
            capSrcH,
            cornerSrcW,
            bodySrcH,
            w - cornerDstW,
            ty,
            cornerDstW,
            curH
          );

          for (let tx = cornerDstW; tx < w - cornerDstW; tx += tileStepW) {
            const curW = Math.min(tileStepW, w - cornerDstW - tx);
            const srcClipW = Math.round((curW / tileStepW) * midSrcW);
            ctx.drawImage(
              src,
              cornerSrcW,
              capSrcH,
              Math.max(1, srcClipW),
              bodySrcH,
              tx,
              ty,
              curW,
              curH
            );
          }
        }
      }

      tex.refresh();
    }
  }

  return key;
};
