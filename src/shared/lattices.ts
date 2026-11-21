import { moverPlatforms, moverTopLeft } from './fields';
import type { LevelDef, MoverDef, PlatformDef, Point } from './levels';
import type { SimulationState } from './simulation';

/**
 * Moon lattices and gate slits (stage 136, `plans/campaign/stages/stage_136.md`).
 *
 * - A **moon lattice** is a ring of orbit movers whose disc boxes carry
 *   `solidTo: ['arrows']`: they wheel exactly like any mover (`fields.ts`),
 *   but only arrows meet them. Bow shots and trap arrows snap on a disc
 *   (metal, so an Anchor Arrow snaps too); bodies, crates, enemies, chain
 *   hooks, lasers and rays pass through and nobody stands on one.
 * - A **slit** (`PlatformDef.slit`) is a gap in a closed gate (`{ y, h }`)
 *   or across a floor slab (`{ x, w }`) that arrows and chain hooks pass
 *   through, as if the platform were two pieces either side of it. To
 *   every body it stays whole, so nothing squeezes through or lodges in it.
 * - A lattice's **window** (when a shot from its stand threads the discs)
 *   is a pure function of the release tick: `latticeShotClear` mirrors the
 *   sim's shot stepping, so the client's gold window line, scripts and
 *   tests read the same thing the sim does.
 */

/** A lattice's firing line: from the stand (a shooter's centre) to its lock. */
export type LatticeDef = {
  id: string;
  /** The shooter's centre on the firing stand (actor left + 14, floor − 19). */
  from: Point;
  /** What the line threads to (a bullseye's centre). */
  to: Point;
};

/** A moon disc's collision box (px). */
export const LATTICE_DISC_SIZE = 40;
/** A slit is always too short for any body (actors are 38 px tall)… */
export const SLIT_MAX_HEIGHT = 37;
/** …and a slit across a floor slab too narrow (actors are 28 px wide). */
export const SLIT_MAX_WIDTH = 27;

// The bow's shot, as `simulation.ts` steps it (`SHOT_SPEED`, `SHOT_RANGE`,
// `SHOT_SUBSTEPS`, `TARGET_HALF`, `DT`). `lattices.test.ts` checks the
// prediction against the real sim, so a drift there fails a test.
const SHOT_SPEED = 600;
const SHOT_RANGE = 720;
const SHOT_SUBSTEPS = 5;
const TARGET_HALF = 20;
const DT = 1 / 60;

/** Whether a mover is a lattice disc (a box only arrows meet). */
export const arrowOnlyMover = (m: MoverDef): boolean =>
  (m.solidTo?.length ?? 0) > 0;

/**
 * A moon lattice: one orbit mover per disc (ids `${id}-0`, `${id}-1` …)
 * around `hub` at `radius`, one turn every `periodTicks`. `discs` is a
 * count (evenly spaced from `phaseDeg`) or a list of start angles in
 * degrees (0 = east, y down; `dir` 1 turns clockwise on screen).
 */
export const moonLattice = (def: {
  id: string;
  hub: Point;
  radius: number;
  periodTicks: number;
  discs: number | readonly number[];
  phaseDeg?: number;
  dir?: 1 | -1;
  size?: number;
}): MoverDef[] => {
  const size = def.size ?? LATTICE_DISC_SIZE;
  const phases =
    typeof def.discs === 'number'
      ? Array.from(
          { length: def.discs },
          (_, k) => (def.phaseDeg ?? 0) + (360 * k) / Math.max(1, def.discs as number)
        )
      : def.discs.map((d) => d + (def.phaseDeg ?? 0));
  return phases.map((phaseDeg, k) => ({
    id: `${def.id}-${k}`,
    width: size,
    height: size,
    mode: 'orbit',
    center: { x: def.hub.x, y: def.hub.y },
    radius: def.radius,
    periodTicks: def.periodTicks,
    phaseDeg,
    ...(def.dir ? { dir: def.dir } : {}),
    solidTo: ['arrows'],
    lattice: def.id,
  }));
};

/** Mover decks for bodies: every mover but the arrow-only discs. */
export const bodyMoverPlatforms = (state: SimulationState): PlatformDef[] => {
  const all = moverPlatforms(state);
  const movers = state.level.movers ?? [];
  if (!movers.some(arrowOnlyMover)) return all;
  const skip = new Set(movers.filter(arrowOnlyMover).map((m) => m.id));
  return all.filter((p) => !skip.has(p.id));
};

/** This tick's lattice discs as metal boxes (arrows only). */
export const latticeDiscPlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (const m of state.level.movers ?? []) {
    if (!arrowOnlyMover(m)) continue;
    const p = state.movers[m.id] ?? moverTopLeft(m, state.tick);
    out.push({
      id: m.id,
      x: p.x,
      y: p.y,
      width: m.width,
      height: m.height,
      style: 'stone',
      material: 'metal',
    });
  }
  return out;
};

/** The two pieces (either side of its slit) a slit platform is to arrows. */
const splitAtSlit = (p: PlatformDef): PlatformDef[] => {
  const { slit, ...rest } = p;
  if (!slit) return [p];
  if ('x' in slit) {
    // A vertical slit across a floor slab: pieces left and right of it.
    const left = Math.max(p.x, slit.x);
    const right = Math.min(
      p.x + p.width,
      slit.x + Math.max(0, Math.min(slit.w, SLIT_MAX_WIDTH))
    );
    if (right <= left) return [p];
    const out: PlatformDef[] = [];
    if (left > p.x) out.push({ ...rest, width: left - p.x });
    if (right < p.x + p.width) {
      out.push({ ...rest, x: right, width: p.x + p.width - right });
    }
    return out;
  }
  const top = Math.max(p.y, slit.y);
  const bottom = Math.min(
    p.y + p.height,
    slit.y + Math.max(0, Math.min(slit.h, SLIT_MAX_HEIGHT))
  );
  if (bottom <= top) return [p];
  const out: PlatformDef[] = [];
  if (top > p.y) out.push({ ...rest, height: top - p.y });
  if (bottom < p.y + p.height) {
    out.push({ ...rest, y: bottom, height: p.y + p.height - bottom });
  }
  return out;
};

/**
 * Platforms as arrows (or chain hooks) see them: every slit platform split
 * into its pieces either side of the gap (the same list when there are
 * none). An `arrowsOnly` slit stays whole to hooks.
 */
export const slitPieces = <T extends readonly PlatformDef[]>(
  platforms: T,
  seenBy: 'arrows' | 'hooks' = 'arrows'
): T | PlatformDef[] => {
  const open = (p: PlatformDef): boolean =>
    Boolean(p.slit) && (seenBy === 'arrows' || !p.slit?.arrowsOnly);
  if (!platforms.some(open)) return platforms;
  const out: PlatformDef[] = [];
  for (const p of platforms) {
    if (open(p)) out.push(...splitAtSlit(p));
    else out.push(p);
  }
  return out;
};

/** What arrows meet this tick: slit gates in pieces, plus the lattice discs. */
export const arrowPlatforms = (
  state: SimulationState,
  platforms: PlatformDef[]
): PlatformDef[] => {
  const out = slitPieces(platforms);
  const movers = state.level.movers;
  if (!movers?.some(arrowOnlyMover)) return out;
  return [...out, ...latticeDiscPlatforms(state)];
};

/**
 * Whether a bow shot released at `from` on step `releaseTick` reaches the
 * bullseye box around `to` without touching an arrow-only disc. It flies
 * 45° up when `to` is above `from`, level otherwise (the bow's two shots),
 * facing `to`. Only the discs are checked: keep the rest of the line clear.
 */
export const latticeShotClear = (
  level: Pick<LevelDef, 'movers'>,
  from: Point,
  to: Point,
  releaseTick: number
): boolean => {
  const up = to.y < from.y - 0.5;
  const facing = to.x >= from.x ? 1 : -1;
  const diag = SHOT_SPEED * Math.SQRT1_2;
  const vx = facing * (up ? diag : SHOT_SPEED);
  const vy = up ? -diag : 0;
  // Conservative shot envelope `[minX..maxX, minY..maxY]` so distant hubs are pruned once.
  const shotSteps = Math.ceil((SHOT_RANGE + 1) / (SHOT_SPEED * DT));
  const endX = from.x + vx * DT * shotSteps;
  const endY = from.y + vy * DT * shotSteps;
  const minX = Math.min(from.x, endX) - 2;
  const maxX = Math.max(from.x, endX) + 2;
  const minY = Math.min(from.y, endY) - 2;
  const maxY = Math.max(from.y, endY) + 2;
  const discs = (level.movers ?? []).filter((m) => {
    if (!arrowOnlyMover(m)) return false;
    if (m.mode === 'orbit' && m.center && m.radius !== undefined) {
      const reachX = m.radius + m.width * 0.5;
      const reachY = m.radius + m.height * 0.5;
      if (
        m.center.x + reachX < minX ||
        m.center.x - reachX > maxX ||
        m.center.y + reachY < minY ||
        m.center.y - reachY > maxY
      ) {
        return false;
      }
    }
    return true;
  });
  let x = from.x;
  let y = from.y;
  let travelled = 0;
  const bx = new Array<number>(discs.length);
  const by = new Array<number>(discs.length);
  for (let k = 0; travelled < SHOT_RANGE + 1; k += 1) {
    // Movers stepped first: on flight step k the discs stand at T + 1 + k.
    const t = releaseTick + 1 + k;
    for (let i = 0; i < discs.length; i += 1) {
      const box = moverTopLeft(discs[i]!, t);
      bx[i] = box.x;
      by[i] = box.y;
    }
    for (let s = 0; s < SHOT_SUBSTEPS; s += 1) {
      x += (vx * DT) / SHOT_SUBSTEPS;
      y += (vy * DT) / SHOT_SUBSTEPS;
      travelled += (SHOT_SPEED * DT) / SHOT_SUBSTEPS;
      if (
        Math.abs(x - to.x) <= TARGET_HALF &&
        Math.abs(y - to.y) <= TARGET_HALF
      ) {
        return true;
      }
      for (let i = 0; i < discs.length; i += 1) {
        const m = discs[i]!;
        const dx = bx[i]!;
        const dy = by[i]!;
        if (x > dx && x < dx + m.width && y > dy && y < dy + m.height) {
          return false;
        }
      }
      if (travelled >= SHOT_RANGE) return false;
    }
  }
  return false;
};

const latticeById = (
  level: Pick<LevelDef, 'lattices'>,
  id: string
): LatticeDef | undefined => (level.lattices ?? []).find((l) => l.id === id);

/** Whether a shot from lattice `id`'s stand released on this step passes. */
export const latticeOpen = (
  level: Pick<LevelDef, 'movers' | 'lattices'>,
  id: string,
  releaseTick: number
): boolean => {
  const l = latticeById(level, id);
  return l ? latticeShotClear(level, l.from, l.to, releaseTick) : false;
};

/** The open release ticks of lattice `id`'s line in `[fromTick, toTick)`. */
export const latticeWindows = (
  level: Pick<LevelDef, 'movers' | 'lattices'>,
  id: string,
  fromTick: number,
  toTick: number
): Array<{ start: number; end: number }> => {
  const out: Array<{ start: number; end: number }> = [];
  let start = -1;
  for (let t = fromTick; t < toTick; t += 1) {
    const open = latticeOpen(level, id, t);
    if (open && start < 0) start = t;
    if (!open && start >= 0) {
      out.push({ start, end: t });
      start = -1;
    }
  }
  if (start >= 0) out.push({ start, end: toTick });
  return out;
};

/**
 * The first release tick ≥ `tick` that opens a window of at least
 * `minTicks` on lattice `id`'s line (null if none within `horizon`).
 */
export const nextLatticeWindow = (
  level: Pick<LevelDef, 'movers' | 'lattices'>,
  id: string,
  tick: number,
  minTicks = 1,
  horizon = 2400
): number | null => {
  let run = 0;
  for (let t = tick; t < tick + horizon; t += 1) {
    run = latticeOpen(level, id, t) ? run + 1 : 0;
    if (run >= minTicks) return t - minTicks + 1;
  }
  return null;
};

/** A lattice's discs (its movers), for drawing. */
export const latticeDiscs = (
  level: Pick<LevelDef, 'movers'>,
  id: string
): MoverDef[] =>
  (level.movers ?? []).filter((m) => arrowOnlyMover(m) && m.lattice === id);
