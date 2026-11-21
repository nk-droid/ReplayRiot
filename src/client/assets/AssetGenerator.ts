import type * as Phaser from 'phaser';
import type { RelicId, SkinId } from '../../shared/api';
import { LAST_ECHO_SHEETS, type BossDef } from '../../shared/bosses';
import { campaignBosses, type LevelDef } from '../../shared/levels';

export type CharacterVariant = SkinId | 'ghost-cyan' | 'ghost-purple';

export type CharacterFrame =
  'idle-0' | 'idle-1' | 'run-0' | 'run-1' | 'run-2' | 'run-3' | 'jump' | 'dead';

type CropBounds = {
  minX: number;
  minY: number;
  width: number;
  height: number;
};

const getSourceImageElement = (
  scene: Phaser.Scene,
  key: string
): HTMLImageElement | HTMLCanvasElement | null => {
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

  for (const r of [radius, radius * 0.6, radius * 0.3]) {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      octx.globalAlpha = 0.1;
      octx.drawImage(silhouette, pad + Math.cos(a) * r, pad + Math.sin(a) * r);
    }
  }
  return out;
};

/**
 * Generated sheets sometimes put a frame on a fake "transparency"
 * checkerboard instead of green: key out light, colourless pixels.
 */
const keyLightBackground = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): void => {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    const lo = Math.min(r, g, b);
    const spread = Math.max(r, g, b) - lo;
    if (spread < 28 && lo > 150) d[i + 3] = 0;
  }
  ctx.putImageData(img, 0, 0);
};

/** Is this cell on green, or on a light checkerboard? (samples its border) */
const cellBackground = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): 'green' | 'light' => {
  const d = ctx.getImageData(0, 0, w, h).data;
  let green = 0;
  let light = 0;
  const visit = (x: number, y: number): void => {
    const i = (y * w + x) * 4;
    const r = d[i] ?? 0;
    const g = d[i + 1] ?? 0;
    const b = d[i + 2] ?? 0;
    if (g > r + 50 && g > b + 50) green += 1;
    else if (
      Math.min(r, g, b) > 150 &&
      Math.max(r, g, b) - Math.min(r, g, b) < 30
    )
      light += 1;
  };
  for (let x = 0; x < w; x += 4) {
    visit(x, 2);
    visit(x, h - 3);
  }
  for (let y = 0; y < h; y += 4) {
    visit(2, y);
    visit(w - 3, y);
  }
  return light > green ? 'light' : 'green';
};

/**
 * The figure in a keyed cell: the tallest band of opaque rows (stray labels
 * or specks under the figure form separate bands and are ignored), its
 * horizontal extent, and an anchor x from the centre of mass of its lowest
 * 30% (feet, robe, ground), which arm and spell effects don't move.
 */
const findFigure = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): { top: number; bottom: number; anchorX: number } | null => {
  const d = ctx.getImageData(0, 0, w, h).data;
  const rows = new Array<number>(h).fill(0);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if ((d[(y * w + x) * 4 + 3] ?? 0) > 128) rows[y] = (rows[y] ?? 0) + 1;
    }
  }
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

const extractCellCanvas = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
  col: number,
  row: number
): { canvas: HTMLCanvasElement; w: number; h: number } => {
  const cellW = Math.floor(src.width / cols);
  const cellH = Math.floor(src.height / rows);
  const inset = Math.round(Math.min(cellW, cellH) * 0.02);
  const w = cellW - inset * 2;
  const h = cellH - inset * 2;
  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const wctx = work.getContext('2d', { willReadFrequently: true });
  if (wctx) {
    wctx.drawImage(
      src,
      col * cellW + inset,
      row * cellH + inset,
      w,
      h,
      0,
      0,
      w,
      h
    );
    if (cellBackground(wctx, w, h) === 'light') {
      keyLightBackground(wctx, w, h);
    } else {
      chromaKeyGreenCanvas(wctx, w, h, false);
    }
  }
  return { canvas: work, w, h };
};

/**
 * Cuts a boss animation sheet (cols × rows equal cells on #00FF00, thin grid
 * lines allowed) into frames that all share one canvas size, with every
 * figure's feet on the same baseline and its anchor centred, so the boss
 * doesn't jitter when frames change.
 */
const extractAnimationFrames = (
  src: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number
): { frames: HTMLCanvasElement[]; meta: BossFrameMeta } => {
  const cellW = Math.floor(src.width / cols);
  const cellH = Math.floor(src.height / rows);
  const inset = Math.round(Math.min(cellW, cellH) * 0.02);
  const w = cellW - inset * 2;
  const h = cellH - inset * 2;
  const outW = Math.round(w * 1.25);
  const outH = h + 16;
  const baseline = outH - 8;
  const frames: HTMLCanvasElement[] = [];
  let figureHeight = h * 0.85;

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const { canvas: work } = extractCellCanvas(src, cols, rows, col, row);
      const wctx = work.getContext('2d', { willReadFrequently: true });
      const out = document.createElement('canvas');
      out.width = outW;
      out.height = outH;
      frames.push(out);
      if (!wctx) continue;
      const fig = findFigure(wctx, w, h);
      if (!fig) continue;
      if (frames.length === 1) figureHeight = fig.bottom - fig.top + 1;
      const bandH = fig.bottom - fig.top + 1;
      out
        .getContext('2d')
        ?.drawImage(
          work,
          0,
          fig.top,
          w,
          bandH,
          Math.round(outW / 2 - fig.anchorX),
          baseline - bandH,
          w,
          bandH
        );
    }
  }

  return {
    frames,
    meta: {
      count: frames.length,
      width: outW,
      height: outH,
      baseline,
      figureHeight,
      glowScale: 4,
      glowPad: 10,
    },
  };
};

/**
 * The Last Echo's extra 4×4 sheets (hands, core, effects): cut like a boss
 * sheet into `boss-<sheet id>-f<n>`, without the rim-light glows.
 */
const cutLastEchoSheets = (scene: Phaser.Scene): boolean => {
  let allReady = true;
  for (const sheet of LAST_ECHO_SHEETS) {
    if (bossFrameMeta[sheet.id]) continue;
    const src = getSourceImageElement(scene, `raw-boss-${sheet.id}`);
    if (!src) {
      allReady = false;
      continue;
    }
    const { frames, meta } = extractAnimationFrames(src, 4, 4);
    bossFrameMeta[sheet.id] = meta;
    frames.forEach((frame, i) => {
      const key = `boss-${sheet.id}-f${i}`;
      if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
    });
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
  const listeners = pendingBossPreviewListeners.get(key);
  if (listeners) {
    listeners.push(onReady);
    return;
  }
  pendingBossPreviewListeners.set(key, [onReady]);
  const img = new Image();
  img.onload = () => {
    const callbacks = pendingBossPreviewListeners.get(key) ?? [];
    pendingBossPreviewListeners.delete(key);
    const { canvas } = extractCellCanvas(
      img,
      def.sheetGrid.cols,
      def.sheetGrid.rows,
      0,
      0
    );
    const trimmed = trimCanvas(canvas);
    const maxDim = 256;
    const scale = Math.min(
      1,
      maxDim / Math.max(1, trimmed.width, trimmed.height)
    );
    let urlSource = trimmed;
    if (scale < 1) {
      const scaled = document.createElement('canvas');
      scaled.width = Math.max(1, Math.round(trimmed.width * scale));
      scaled.height = Math.max(1, Math.round(trimmed.height * scale));
      scaled
        .getContext('2d')
        ?.drawImage(trimmed, 0, 0, scaled.width, scaled.height);
      urlSource = scaled;
    }
    const url = urlSource.toDataURL();
    bossPreviewDataUrls[key] = url;
    for (const cb of callbacks) cb(url);
  };
  img.onerror = () => {
    pendingBossPreviewListeners.delete(key);
  };
  img.src = def.sheetUrl;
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
    def.sheetGrid.rows
  );
  bossFrameMeta[def.id] = meta;
  frames.forEach((frame, i) => {
    const key = `boss-${def.id}-f${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);

    const small = document.createElement('canvas');
    small.width = Math.ceil(frame.width / meta.glowScale);
    small.height = Math.ceil(frame.height / meta.glowScale);
    small.getContext('2d')?.drawImage(frame, 0, 0, small.width, small.height);
    const glowKey = `boss-${def.id}-g${i}`;
    if (!scene.textures.exists(glowKey)) {
      scene.textures.addCanvas(glowKey, buildGlowCanvas(small, meta.glowPad / 2));
    }
  });
  const idle = frames[0];
  if (idle) bossPreviewDataUrls[def.id] = trimCanvas(idle).toDataURL();
  if (def.power.kind === 'last-echo') return cutLastEchoSheets(scene);
  return true;
};

export type CreatureKind =
  | 'tick-mite'
  | 'sundial-beacon'
  | 'chime-bat'
  | 'gear-hound';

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
  const { frames, meta } = extractAnimationFrames(src, spec.cols, spec.rows);
  bossFrameMeta[kind] = meta;
  frames.forEach((frame, i) => {
    const key = `${spec.prefix}${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
  });
  return true;
};

const CHAR_TEX_W = 280;
const CHAR_TEX_H = 280;

/** Registers a skin or clone's 8 character animation frames at high DPI. */
const registerSkinFrames = (
  scene: Phaser.Scene,
  id: SkinId,
  idleCanvas: HTMLCanvasElement,
  runCanvas: HTMLCanvasElement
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
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 3,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-run-3`,
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H - 8,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-jump`,
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
  registerHighResTexture(
    scene,
    `char-${id}-dead`,
    runCanvas,
    CHAR_TEX_W,
    CHAR_TEX_H,
    true
  );
};

export type RewardSkinId = 'crowned-sovereign' | 'clockwork-automaton';

const REWARD_SKIN_SPECS: Record<
  RewardSkinId,
  { rawKey: string; url: string }
> = {
  'crowned-sovereign': {
    rawKey: 'raw-skin-crowned-sovereign',
    url: 'assets/sprites/skin-crowned-sovereign-sheet.jpg',
  },
  'clockwork-automaton': {
    rawKey: 'raw-skin-clockwork-automaton',
    url: 'assets/sprites/skin-clockwork-automaton-sheet.jpg',
  },
};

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
  registerSkinFrames(scene, skinId, idle, run);
  return true;
};

const isRewardSkinId = (skinId: CharacterVariant): skinId is RewardSkinId =>
  skinId === 'crowned-sovereign' || skinId === 'clockwork-automaton';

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
  cellSize = 512
): boolean => {
  if (bossFrameMeta[id]) return true;
  const src = getSourceImageElement(scene, rawKey);
  if (!src || cells.length === 0) return false;
  const cols = Math.min(4, cells.length);
  const rows = Math.ceil(cells.length / cols);
  const packed = document.createElement('canvas');
  packed.width = cellSize * cols;
  packed.height = cellSize * rows;
  const ctx = packed.getContext('2d');
  if (!ctx) return false;
  ctx.fillStyle = '#00ff00';
  ctx.fillRect(0, 0, packed.width, packed.height);
  cells.forEach((c, i) => {
    const w = Math.min(c.w, cellSize);
    const h = Math.min(c.h, cellSize);
    const dx = (i % cols) * cellSize + Math.round((cellSize - w) / 2);
    const dy = Math.floor(i / cols) * cellSize + cellSize - h;
    ctx.drawImage(src, c.x, c.y, w, h, dx, dy, w, h);
  });
  const { frames, meta } = extractAnimationFrames(packed, cols, rows);
  bossFrameMeta[id] = meta;
  frames.forEach((frame, i) => {
    const key = `boss-${id}-f${i}`;
    if (!scene.textures.exists(key)) scene.textures.addCanvas(key, frame);
  });
  return true;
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
export const ensureSkinPreviewDataUrls = (): void => {
  if (coreSkinPreviewsBuilt) return;
  coreSkinPreviewsBuilt = true;
  if (cachedHeroIdleCanvas && !skinPreviewDataUrls['hooded-runner']) {
    skinPreviewDataUrls['hooded-runner'] = cachedHeroIdleCanvas.toDataURL();
  }
  if (cachedCyberCatIdleCanvas && !skinPreviewDataUrls['cyber-cat']) {
    skinPreviewDataUrls['cyber-cat'] = cachedCyberCatIdleCanvas.toDataURL();
  }
  if (cachedChronoMageIdleCanvas && !skinPreviewDataUrls['chrono-mage']) {
    skinPreviewDataUrls['chrono-mage'] = cachedChronoMageIdleCanvas.toDataURL();
  }
  if (cachedVoidKnightIdleCanvas && !skinPreviewDataUrls['void-knight']) {
    skinPreviewDataUrls['void-knight'] = cachedVoidKnightIdleCanvas.toDataURL();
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

type LazySheetItem = {
  rawKey: string;
  url: string;
  cut: () => boolean;
};

const queuedImageKeys = new Set<string>();
const failedImageKeys = new Set<string>();

/** True while a lazy sheet is already queued or downloading on Phaser's loader. */
export const isRawImageQueued = (rawKey: string): boolean =>
  queuedImageKeys.has(rawKey);

const queueLazySheets = (
  scene: Phaser.Scene,
  items: LazySheetItem[],
  onReady?: () => void
): boolean => {
  const missing: LazySheetItem[] = [];
  for (const item of items) {
    if (scene.textures.exists(item.rawKey)) {
      item.cut();
    } else if (!failedImageKeys.has(item.rawKey)) {
      missing.push(item);
    }
  }
  if (missing.length === 0) return true;

  const remaining = new Set(missing.map((m) => m.rawKey));
  let didCutAny = false;
  let needStart = false;

  const finishKey = (item: LazySheetItem, succeeded: boolean): void => {
    queuedImageKeys.delete(item.rawKey);
    if (!succeeded) {
      failedImageKeys.add(item.rawKey);
    } else if (item.cut()) {
      didCutAny = true;
    }
    remaining.delete(item.rawKey);
    if (remaining.size === 0 && didCutAny) {
      onReady?.();
    }
  };

  for (const item of missing) {
    const onErr = (file: { key: string }): void => {
      if (file.key !== item.rawKey) return;
      scene.load.off('loaderror', onErr);
      finishKey(item, false);
    };
    scene.load.once(`filecomplete-image-${item.rawKey}`, () => {
      scene.load.off('loaderror', onErr);
      finishKey(item, true);
    });
    scene.load.on('loaderror', onErr);

    if (!queuedImageKeys.has(item.rawKey)) {
      queuedImageKeys.add(item.rawKey);
      scene.load.image(item.rawKey, item.url);
      needStart = true;
    }
  }

  if (needStart) scene.load.start();
  return false;
};

/**
 * Ensures any lazily-loaded boss, creature, or reward skin sheets needed by
 * `level` and `skinId` are downloaded and cut. Returns true if everything was
 * already ready; otherwise starts background downloads and invokes `onReady`
 * once the batch finishes.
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
      cut: () => cutBossSheetById(scene, def.id),
    });
    if (def.power.kind === 'last-echo' || level.lastEcho) {
      for (const sheet of LAST_ECHO_SHEETS) {
        items.push({
          rawKey: `raw-boss-${sheet.id}`,
          url: sheet.url,
          cut: () => cutLastEchoSheets(scene),
        });
      }
    }
  };

  if (level.boss) {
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
      cut: () => cutCreatureSheet(scene, 'tick-mite'),
    });
  }
  if (level.segments?.some((s) => s.beacon)) {
    const spec = CREATURE_SPECS['sundial-beacon'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: () => cutCreatureSheet(scene, 'sundial-beacon'),
    });
  }
  if (level.bats?.length) {
    const spec = CREATURE_SPECS['chime-bat'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: () => cutCreatureSheet(scene, 'chime-bat'),
    });
  }
  if (level.sentinels.some((s) => s.look === 'gear-hound')) {
    const spec = CREATURE_SPECS['gear-hound'];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: () => cutCreatureSheet(scene, 'gear-hound'),
    });
  }
  if (isRewardSkinId(skinId)) {
    const spec = REWARD_SKIN_SPECS[skinId];
    items.push({
      rawKey: spec.rawKey,
      url: spec.url,
      cut: () => cutRewardSkinSheet(scene, skinId),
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
  if (!isRewardSkinId(skinId)) return true;
  const spec = REWARD_SKIN_SPECS[skinId];
  return queueLazySheets(
    scene,
    [
      {
        rawKey: spec.rawKey,
        url: spec.url,
        cut: () => cutRewardSkinSheet(scene, skinId),
      },
    ],
    onReady
  );
};

let warmupStarted = false;

/**
 * Progressively warms small secondary sprite sheets (creatures + reward skins)
 * in idle time after the first screen opens, leaving heavy 2048px boss sheets
 * strictly on-demand so mobile downloads stay minimal.
 */
export const startBackgroundAssetWarmup = (scene: Phaser.Scene): void => {
  if (warmupStarted) return;
  warmupStarted = true;

  const queue: LazySheetItem[] = [
    {
      rawKey: CREATURE_SPECS['sundial-beacon'].rawKey,
      url: CREATURE_SPECS['sundial-beacon'].url,
      cut: () => cutCreatureSheet(scene, 'sundial-beacon'),
    },
    {
      rawKey: CREATURE_SPECS['tick-mite'].rawKey,
      url: CREATURE_SPECS['tick-mite'].url,
      cut: () => cutCreatureSheet(scene, 'tick-mite'),
    },
    {
      rawKey: CREATURE_SPECS['chime-bat'].rawKey,
      url: CREATURE_SPECS['chime-bat'].url,
      cut: () => cutCreatureSheet(scene, 'chime-bat'),
    },
    {
      rawKey: CREATURE_SPECS['gear-hound'].rawKey,
      url: CREATURE_SPECS['gear-hound'].url,
      cut: () => cutCreatureSheet(scene, 'gear-hound'),
    },
    {
      rawKey: REWARD_SKIN_SPECS['clockwork-automaton'].rawKey,
      url: REWARD_SKIN_SPECS['clockwork-automaton'].url,
      cut: () => cutRewardSkinSheet(scene, 'clockwork-automaton'),
    },
    {
      rawKey: REWARD_SKIN_SPECS['crowned-sovereign'].rawKey,
      url: REWARD_SKIN_SPECS['crowned-sovereign'].url,
      cut: () => cutRewardSkinSheet(scene, 'crowned-sovereign'),
    },
  ];

  let idx = 0;
  let stopped = false;
  scene.events.once('shutdown', () => {
    stopped = true;
  });

  const stepNext = (): void => {
    if (stopped || !scene.scene.isActive() || idx >= queue.length) return;
    const item = queue[idx]!;
    idx += 1;
    const readyNow = queueLazySheets(scene, [item], () => {
      window.setTimeout(stepNext, 250);
    });
    if (readyNow) {
      window.setTimeout(stepNext, 120);
    }
  };

  window.setTimeout(stepNext, 600);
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
  const scaleDpi = 2;
  const w = Math.max(32, Math.round(width)) * scaleDpi;
  const h = Math.max(20, Math.round(height)) * scaleDpi;
  const key = `plat-hd-${style}-${w}x${h}`;

  if (scene.textures.exists(key)) {
    return key;
  }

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
