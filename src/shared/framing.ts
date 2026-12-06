/**
 * How a chamber is framed on screen (the client's camera, `Game.ts`): what
 * part of the world each screen shows, at what scale, and how far the
 * camera may scroll. Pure maths on level data, so the level tests can check
 * every chamber against desktop and phone screens.
 *
 * - The HUD floats over the top of the screen and touch controls over the
 *   bottom. Everything you play with (spawn, exit, keys, plates, enemies,
 *   the boss...) is kept below the HUD and above the touch buttons; sky,
 *   ceilings and the floor's body may sit under them.
 * - Desktop-shaped screens show a whole chamber at once: one that has
 *   something right at its top is drawn a little smaller so the view starts
 *   above the world top and that row clears the HUD.
 * - Wide, short screens (phones) can't show a chamber's full height that
 *   way without shrinking it to a postage stamp, so every chamber is drawn
 *   at the same width-filling scale and the camera scrolls vertically.
 */
import { BELL_SIZES } from './bells';
import {
  levelHeight,
  levelWidth,
  segmentSpawn,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type LevelDef,
} from './levels';

/** A phase's own screen in a chamber that stacks its phases. */
export type LevelBand = { top: number; bottom: number };

/** The chamber's real extent: outer walls and lowest floor (world px). */
export type LevelFrame = { left: number; right: number; bottom: number };

/** Runner x limits enforced by the engine (it can never go past these). */
const RUNNER_MIN_X = 32;
const RUNNER_EDGE = 32;
/** The runner's hitbox height (`simulation.ts`) and drawn size (client). */
const ACTOR_HEIGHT = 38;
const CHARACTER_SIZE = 64;

/**
 * Multi-phase chambers that stack their phases in whole 540px screens, one
 * above the other (stage 150's 1080), frame each phase on its own band.
 * Null otherwise: one-screen chambers, stage 23's arena, the 810-tall boss
 * halls (stages 58, 66, 102, 149, one hall the camera scrolls over) and
 * tall beacon chambers.
 */
export const levelBand = (
  level: LevelDef,
  segment: number
): LevelBand | null => {
  // Stage 23's phases share one 1440 x 810 arena (no bands).
  if (!level.segments || level.orrery) return null;
  const height = levelHeight(level);
  if (height % WORLD_HEIGHT !== 0) return null;
  // Tall beacon chambers (92, 99) scroll like any tall chamber.
  if (height > WORLD_HEIGHT && level.segments.some((s) => s.beacon)) {
    return null;
  }
  const top =
    Math.floor(segmentSpawn(level, segment).y / WORLD_HEIGHT) * WORLD_HEIGHT;
  return { top, bottom: top + WORLD_HEIGHT };
};

/**
 * The chamber's real extent: outer walls (or the runner's movement limits,
 * whichever reaches further) and its lowest floor. Framing this instead of
 * the full world puts the walls on the screen's edges and the floor on the
 * bottom edge, without hiding anything reachable.
 */
export const levelFrame = (level: LevelDef, segment = 0): LevelFrame => {
  const band = levelBand(level, segment);
  const plats = band
    ? level.platforms.filter((p) => p.y >= band.top && p.y < band.bottom)
    : level.platforms;
  const width = levelWidth(level);
  const left = Math.min(RUNNER_MIN_X, ...plats.map((p) => p.x));
  const right = Math.max(
    width - RUNNER_EDGE,
    ...plats.map((p) => p.x + p.width)
  );
  const bottom = band
    ? Math.min(
        band.bottom,
        Math.max(band.top + 480, ...plats.map((p) => p.y + p.height))
      )
    : Math.min(
        levelHeight(level),
        Math.max(480, ...plats.map((p) => p.y + p.height))
      );
  return {
    left: Math.max(0, left),
    right: Math.min(width, right),
    bottom,
  };
};

/** Drawn top and bottom (world y) of each thing a player has to see. */
const contentSpans = (
  level: LevelDef,
  segment: number
): Array<[top: number, bottom: number]> => {
  const spans: Array<[number, number]> = [];
  const add = (top: number, bottom: number): void => {
    spans.push([top, bottom]);
  };
  const spawn = segmentSpawn(level, segment);
  add(spawn.y + ACTOR_HEIGHT - CHARACTER_SIZE, spawn.y + ACTOR_HEIGHT);
  // The door art stands 118 tall on the exit's floor (the Last Echo has
  // none).
  const { exit } = level;
  if (!level.lastEcho) add(exit.y - 115, exit.y + 3);
  for (const s of level.sentinels) {
    const r = Math.max(s.radius, 28);
    add(s.y - r, s.y + r);
  }
  if (level.key) add(level.key.y - 23, level.key.y + 23);
  for (const k of level.keyParts ?? []) add(k.y - 16, k.y + 16);
  const gold = level.goldFragment;
  if (gold) add(gold.y - 15, gold.y + 15);
  for (const c of level.inkCaches ?? []) add(c.y - 13, c.y + 13);
  if (level.boss) add(level.boss.y - level.boss.height, level.boss.y);
  for (const sw of level.switches) {
    if (sw.ceiling) add(sw.y - 3, sw.y + 22);
    else add(sw.y - 19, sw.y + 3);
  }
  for (const l of level.levers ?? []) add(l.y - 52, l.y + 12);
  for (const l of level.lamps ?? []) add(l.y - 8, l.y + 8);
  for (const b of level.boulders ?? []) add(b.y, b.y + 80);
  for (const t of level.targets ?? []) add(t.y - 14, t.y + 14);
  for (const r of level.rings ?? []) add(r.y - 10, r.y + 10);
  for (const t of level.timerSwitches ?? []) add(t.y - 14, t.y + 14);
  for (const b of level.bells ?? []) {
    const { h } = BELL_SIZES[b.size ?? 'small'];
    add(b.y - h / 2, b.y + h / 2);
  }
  for (const c of level.crates) add(c.y, c.y + c.size);
  return spans;
};

/** The things in this phase's band (all of them in a chamber without bands). */
const phaseSpans = (
  level: LevelDef,
  segment: number
): Array<[number, number]> => {
  const band = levelBand(level, segment);
  const spans = contentSpans(level, segment);
  if (!band) return spans;
  return spans.filter(([top, bottom]) => {
    const mid = (top + bottom) / 2;
    return mid >= band.top && mid < band.bottom;
  });
};

/**
 * The highest world y the player has to see: the top of the spawn, the
 * exit door, keys, sentinels, the boss, plates, levers, lamps, gold and the
 * like. Sky, ceilings and laser mounts above it may go under the HUD.
 */
export const levelContentTop = (level: LevelDef, segment = 0): number => {
  const frame = levelFrame(level, segment);
  const tops = phaseSpans(level, segment).map(([top]) => top);
  return Math.min(frame.bottom - 120, ...tops);
};

/**
 * The lowest world y the player has to see clear of touch buttons: the
 * lowest floor you can walk on, the runner's feet at the spawn, the exit's
 * floor, plates, crates, keys... (the floor's own body below may go under
 * the buttons).
 */
export const levelContentBottom = (level: LevelDef, segment = 0): number => {
  const frame = levelFrame(level, segment);
  const band = levelBand(level, segment);
  const floors = level.platforms
    .filter(
      (p) =>
        p.width >= 40 &&
        p.y < frame.bottom &&
        (!band || (p.y >= band.top && p.y < band.bottom))
    )
    .map((p) => p.y + 3);
  const bottoms = phaseSpans(level, segment).map(([, bottom]) => bottom);
  return Math.min(frame.bottom, Math.max(...bottoms, ...floors));
};

/** The screen in CSS px, and the band between the HUD and touch controls. */
export type FramingViewport = {
  width: number;
  height: number;
  /** Stage y below which gameplay must stay (the HUD's bottom). */
  safeTop: number;
  /** Stage y above which gameplay must stay (touch buttons; else height). */
  safeBottom: number;
};

export type ChamberFraming = {
  /** CSS px per world px: the same for every chamber on a phone. */
  scale: number;
  /** World px the screen shows. */
  viewWidth: number;
  viewHeight: number;
  /**
   * Range of the camera's centre y. Equal when the chamber fits and the
   * camera rests (floor near the bottom edge, room for the HUD above).
   */
  minCenterY: number;
  maxCenterY: number;
};

/**
 * A full chamber's height plus room for a door at its very top: what a
 * desktop-shaped screen fits below the HUD.
 */
export const STANDARD_SPAN = WORLD_HEIGHT + 24;
/**
 * Fitting a standard chamber may shrink it to this share of the
 * width-filling scale at most; screens that can't (phones) fill their
 * width instead and scroll vertically.
 */
export const FIT_SLACK = 0.75;

/**
 * Frames a chamber (or a phase's band): its scale on this screen and the
 * camera's vertical range, keeping `contentTop` below the HUD and
 * `contentBottom` above the touch controls whenever the camera is at that
 * end of its range.
 */
export const frameChamber = (
  viewport: FramingViewport,
  frame: LevelFrame,
  contentTop: number,
  contentBottom: number
): ChamberFraming => {
  const { width, height, safeTop } = viewport;
  const safeBottom = Math.min(
    height,
    Math.max(safeTop + 1, viewport.safeBottom)
  );
  const playHeight = safeBottom - safeTop;
  const widthFit = width / WORLD_WIDTH;
  // What this chamber needs to sit whole between the HUD and the touch
  // controls, floor body included (it may run under the buttons).
  const fitAll = Math.min(
    (height - safeTop) / Math.max(1, frame.bottom - contentTop),
    playHeight / Math.max(1, contentBottom - contentTop)
  );
  const standard = playHeight / STANDARD_SPAN;
  const scale =
    standard >= FIT_SLACK * widthFit
      ? Math.min(widthFit, Math.max(fitAll, standard))
      : widthFit;
  const viewWidth = width / scale;
  const viewHeight = height / scale;
  // The view's top when the top row sits just under the HUD, and its
  // bottom when the lowest things sit just above the touch controls (or
  // the floor on the bottom edge).
  const top = contentTop - safeTop / scale;
  const bottom = Math.max(
    frame.bottom,
    contentBottom + (height - safeBottom) / scale
  );
  const maxCenterY = bottom - viewHeight / 2;
  // (Under a pixel of travel is no scrolling: the chamber fits.)
  const minCenterY =
    top + viewHeight / 2 > maxCenterY - 1 ? maxCenterY : top + viewHeight / 2;
  return { scale, viewWidth, viewHeight, minCenterY, maxCenterY };
};
