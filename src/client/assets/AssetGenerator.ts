import type * as Phaser from 'phaser';
import type { RelicId, SkinId } from '../../shared/api';
import { campaignBosses } from '../../shared/levels';

export type CharacterVariant =
  | SkinId
  | 'ghost-cyan'
  | 'ghost-purple';

export type CharacterFrame =
  | 'idle-0'
  | 'idle-1'
  | 'run-0'
  | 'run-1'
  | 'run-2'
  | 'run-3'
  | 'jump'
  | 'dead';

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
        g > r + 10 &&
        g >= b &&
        (dist < 42 || (g < 105 && g - maxRB > 12));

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

export const skinPreviewDataUrls: Partial<Record<SkinId, string>> = {};
/** Boss portraits (front pose) for cards and the briefing, by boss id. */
export const bossPreviewDataUrls: Record<string, string> = {};
/** Boss power-pose portraits (title card), by boss id. */
export const bossPowerPreviewDataUrls: Record<string, string> = {};

/**
 * A soft rim-light halo in the shape of a sprite: the silhouette is filled
 * with one colour and stamped in a ring of offsets (works without canvas
 * filters, which older WebViews lack).
 */
const buildGlowCanvas = (
  src: HTMLCanvasElement,
  color: string,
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
  sctx.fillStyle = color;
  sctx.fillRect(0, 0, src.width, src.height);

  const rings = [radius, radius * 0.6, radius * 0.3];
  for (const r of rings) {
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      octx.globalAlpha = 0.09;
      octx.drawImage(
        silhouette,
        pad + Math.cos(a) * r,
        pad + Math.sin(a) * r
      );
    }
  }
  return out;
};

/**
 * Cuts one pose out of a turnaround sheet (poses side by side in equal
 * columns on #00FF00), keys out the green and trims to the figure.
 */
const extractTurnaroundPose = (
  src: HTMLImageElement | HTMLCanvasElement,
  index: number,
  count: number
): HTMLCanvasElement => {
  const colW = Math.floor(src.width / count);
  const margin = 6;
  const workW = colW - margin * 2;
  const workH = src.height - margin * 2;

  const work = document.createElement('canvas');
  work.width = workW;
  work.height = workH;
  const ctx = work.getContext('2d');
  if (!ctx) return work;
  ctx.drawImage(src, index * colW + margin, margin, workW, workH, 0, 0, workW, workH);
  if (index === count - 1) {
    // Generated sheets carry a small sparkle mark in the bottom-right
    // corner: paint it green so it is keyed out with the backdrop.
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(
      workW - Math.round(src.width * 0.06),
      workH - Math.round(src.height * 0.1),
      workW,
      workH
    );
  }

  const bounds = chromaKeyGreenCanvas(ctx, workW, workH, false);
  const out = document.createElement('canvas');
  out.width = bounds.width;
  out.height = bounds.height;
  out
    .getContext('2d')
    ?.drawImage(
      work,
      bounds.minX,
      bounds.minY,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height
    );
  return out;
};
export const relicPreviewDataUrls: Partial<Record<RelicId, string>> = {};

export type TextureStep = {
  label: string;
  run: () => void;
};

/**
 * Sprite processing (chroma-keying sheets into high-res frames) split into
 * steps so the loading screen can repaint between them instead of freezing.
 */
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
  const masterSheet = getSourceImageElement(scene, 'raw-master-asset-sheet');

  return [
    {
      label: 'Bosses',
      run: () => {
        // Front pose for idling and portraits, the last pose while the boss
        // uses its power.
        for (const boss of campaignBosses()) {
          const sheet = getSourceImageElement(scene, `raw-boss-${boss.id}`);
          if (!sheet) continue;
          const idle = extractTurnaroundPose(sheet, 0, 5);
          const power = extractTurnaroundPose(sheet, 4, 5);
          const textures: Array<[string, HTMLCanvasElement]> = [
            [`boss-${boss.id}-idle`, idle],
            [`boss-${boss.id}-power`, power],
            [`boss-${boss.id}-idle-glow`, buildGlowCanvas(idle, '#c77dff', 16)],
            [
              `boss-${boss.id}-power-glow`,
              buildGlowCanvas(power, '#7fe7ff', 18),
            ],
          ];
          for (const [key, canvas] of textures) {
            if (!scene.textures.exists(key)) {
              scene.textures.addCanvas(key, canvas);
            }
          }
          bossPreviewDataUrls[boss.id] = idle.toDataURL();
          bossPowerPreviewDataUrls[boss.id] = power.toDataURL();
        }
      },
    },
    {
      label: 'Relic icons',
      run: () => {
      // 0. Extract All 10 Collectible Biome Relic Icons from Master Sheet (2752x1536, Row 6)
      if (masterSheet) {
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
          const iconCanvas = extractMasterRegionCanvas(
            masterSheet,
            rc.x,
            1315,
            rc.w,
            213
          );
          relicPreviewDataUrls[rc.id] = iconCanvas.toDataURL();
        }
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

        skinPreviewDataUrls['hooded-runner'] = idleCanvas.toDataURL();

        const charW = 280;
        const charH = 280;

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
          const cyberCatRunCanvas = extractQuadrantCanvas(skinsSheet, 0, 1, false);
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

          skinPreviewDataUrls['cyber-cat'] = cyberCatIdleCanvas.toDataURL();
          skinPreviewDataUrls['chrono-mage'] = chronoMageIdleCanvas.toDataURL();
          skinPreviewDataUrls['void-knight'] = voidKnightIdleCanvas.toDataURL();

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
            registerHighResTexture(
              scene,
              `char-${sk.id}-idle-0`,
              sk.idleCanvas,
              charW,
              charH,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-idle-1`,
              sk.idleCanvas,
              charW,
              charH - 6,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-run-0`,
              sk.runCanvas,
              charW,
              charH,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-run-1`,
              sk.runCanvas,
              charW,
              charH - 6,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-run-2`,
              sk.runCanvas,
              charW,
              charH - 3,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-run-3`,
              sk.runCanvas,
              charW,
              charH - 8,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-jump`,
              sk.runCanvas,
              charW,
              charH,
              true
            );
            registerHighResTexture(
              scene,
              `char-${sk.id}-dead`,
              sk.runCanvas,
              charW,
              charH,
              true
            );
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
        cachedStoneBlockCanvas = extractQuadrantCanvas(platDoorsSheet, 0, 0, true);
        const doorLockedCanvas = extractQuadrantCanvas(platDoorsSheet, 0, 1, true);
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
        const flatSwitchCanvas = extractQuadrantCanvas(sidePropsSheet, 0, 0, true);
        const flatCrateCanvas = extractQuadrantCanvas(sidePropsSheet, 1, 0, true);
        const laserTurretCanvas = extractQuadrantCanvas(sidePropsSheet, 0, 1, true);
        cachedWalkwaySlabCanvas = extractQuadrantCanvas(sidePropsSheet, 1, 1, true);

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
        const rTex = scene.textures.createCanvas('laser-receiver-tex', rw, rh);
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
    {
      label: 'Relics',
      run: () => {
      // 8. Generate Distinct High-Res Relic Preview Icons for Victory & Collection Modals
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

          // Faceted Prism Crystal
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

          // Inner crystal facets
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

          // 4-point Compass Star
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

          // Gear-shaped Key Bow
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(-20, 0, 19, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#c77dff';
          ctx.beginPath();
          ctx.arc(-20, 0, 8, 0, Math.PI * 2);
          ctx.fill();

          // Key Blade & Sovereign Teeth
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
      },
    },
  ];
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

      ctx.drawImage(
        src,
        0,
        0,
        cornerSrcW,
        capSrcH,
        0,
        0,
        cornerDstW,
        capDstH
      );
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
