import type {
  LaserDef,
  LevelDef,
  PlatformDef,
  Point,
  TargetDef,
} from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * Mirror reflectors (stage 68, `plans/mechanics/environment_objects.md` §3):
 * 40 px blocks of enchanted silver with a diagonal face. They are solid
 * stone to bodies and crates, are never hurt by anything, and turn level or
 * vertical arrows and laser beams by 90°:
 *
 * - `angle: 45` ("/"): right → up, left → down, up → right, down → left.
 * - `angle: 135` ("\"): right → down, left → up, up → left, down → right.
 *
 * A level or vertical arrow (or a beam) whose line runs through the block
 * turns where it crosses the block's centre line and leaves from the
 * block's centre, so anything that hits the 40 px face comes out on the
 * same line. A 45° arrow meeting a mirror is undefined in the design (no
 * stage lets it happen): here it snaps on the block like stone. Range
 * counts along the folded path (an arrow's 720 px).
 *
 * A laser with `reflect: true` is traced each tick from (x1, y1) toward
 * (x2, y2) through every mirror until stone (or the world's edge) absorbs
 * it; collision and short circuits use the whole folded path, so one beam
 * guards several floors and a short anywhere darkens all of it.
 *
 * Bullseyes may face one way (`TargetDef.facing`): only an arrow flying
 * straight into that face lights it; anything else snaps on the board.
 *
 * Every rule reads positions only, so the server replays it exactly.
 */

export type MirrorDef = {
  id: string;
  /** Top-left of the 40 × 40 block. */
  x: number;
  y: number;
  /** 45 = "/", 135 = "\". */
  angle: 45 | 135;
};

export const MIRROR_SIZE = 40;
/** Bends a beam may take before it is cut off (a closed loop of mirrors). */
const MAX_BENDS = 16;
const ACTOR_W = 28;
const ACTOR_H = 38;
const ID_PREFIX = 'mirror:';

/** A mirror block's id in the platform list. */
export const mirrorBlockId = (id: string): string => `${ID_PREFIX}${id}`;

/** Whether a platform is a mirror block (arrows and beams turn, not snap). */
export const isMirrorBlock = (p: PlatformDef): boolean =>
  p.id.startsWith(ID_PREFIX);

/** Mirror blocks as solid stone for bodies and crates. */
export const mirrorPlatforms = (level: LevelDef): PlatformDef[] =>
  (level.mirrors ?? []).map((m) => ({
    id: mirrorBlockId(m.id),
    x: m.x,
    y: m.y,
    width: MIRROR_SIZE,
    height: MIRROR_SIZE,
    style: 'stone',
  }));

/** A level or vertical direction turned by a mirror's face. */
export const reflectDir = (
  vx: number,
  vy: number,
  angle: 45 | 135
): { vx: number; vy: number } =>
  angle === 45 ? { vx: -vy, vy: -vx } : { vx: vy, vy: vx };

const centre = (m: MirrorDef): Point => ({
  x: m.x + MIRROR_SIZE / 2,
  y: m.y + MIRROR_SIZE / 2,
});

const strictlyInside = (m: MirrorDef, x: number, y: number): boolean =>
  x > m.x && x < m.x + MIRROR_SIZE && y > m.y && y < m.y + MIRROR_SIZE;

/**
 * Turns a bow arrow that crossed a mirror's centre line this sub-step
 * (from (px, py) to its tip now). 'bent': it now leaves the mirror's
 * centre on its new heading. 'snap': a 45° arrow hit the block. 'none':
 * no mirror touched it.
 */
export const bendShot = (
  state: SimulationState,
  shot: ShotState,
  px: number,
  py: number
): 'none' | 'bent' | 'snap' => {
  for (const m of state.level.mirrors ?? []) {
    const c = centre(m);
    const level = shot.vy === 0 && shot.vx !== 0;
    const upright = shot.vx === 0 && shot.vy !== 0;
    if (!level && !upright) {
      if (strictlyInside(m, shot.x, shot.y)) return 'snap';
      continue;
    }
    const crossed = level
      ? shot.y > m.y &&
        shot.y < m.y + MIRROR_SIZE &&
        ((px < c.x && shot.x >= c.x) || (px > c.x && shot.x <= c.x))
      : shot.x > m.x &&
        shot.x < m.x + MIRROR_SIZE &&
        ((py < c.y && shot.y >= c.y) || (py > c.y && shot.y <= c.y));
    if (!crossed) continue;
    const turned = reflectDir(shot.vx, shot.vy, m.angle);
    shot.x = c.x;
    shot.y = c.y;
    shot.vx = turned.vx;
    shot.vy = turned.vy;
    state.events.push(`mirror-bounce:${m.id}`);
    return 'bent';
  }
  return 'none';
};

/**
 * A bullseye's face: an arrow lights a faced bullseye only flying straight
 * into it (`facing: 'down'` hangs in a ceiling and takes arrows flying up).
 * Unfaced bullseyes take any arrow.
 */
export const bullseyeTakes = (t: TargetDef, shot: ShotState): boolean => {
  if (t.facing === 'down') return shot.vx === 0 && shot.vy < 0;
  if (t.facing === 'up') return shot.vx === 0 && shot.vy > 0;
  if (t.facing === 'left') return shot.vy === 0 && shot.vx > 0;
  if (t.facing === 'right') return shot.vy === 0 && shot.vx < 0;
  return true;
};

/**
 * Where a ray first meets something along one axis from (x, y): the
 * distance to the nearest mirror centre line or stone face ahead.
 */
const castRay = (
  mirrors: readonly MirrorDef[],
  stone: readonly PlatformDef[],
  from: Point,
  dx: number,
  dy: number,
  worldW: number,
  worldH: number
): { d: number; mirror: MirrorDef | null } => {
  // The world's edge absorbs it.
  let best =
    dx > 0
      ? worldW - from.x
      : dx < 0
        ? from.x
        : dy > 0
          ? worldH - from.y
          : from.y;
  let hit: MirrorDef | null = null;
  const along = (lo: number, hi: number, pos: number, dir: number): number => {
    // Distance to the near face of [lo, hi] ahead of pos (0 if inside).
    if (pos > lo && pos < hi) return 0;
    const face = dir > 0 ? lo : hi;
    const d = (face - pos) * dir;
    return d >= 0 ? d : Infinity;
  };
  for (const p of stone) {
    const across =
      dx !== 0
        ? from.y > p.y && from.y < p.y + p.height
        : from.x > p.x && from.x < p.x + p.width;
    if (!across) continue;
    const d =
      dx !== 0
        ? along(p.x, p.x + p.width, from.x, dx)
        : along(p.y, p.y + p.height, from.y, dy);
    if (d < best) {
      best = d;
      hit = null;
    }
  }
  for (const m of mirrors) {
    const c = centre(m);
    const across =
      dx !== 0
        ? from.y > m.y && from.y < m.y + MIRROR_SIZE
        : from.x > m.x && from.x < m.x + MIRROR_SIZE;
    if (!across) continue;
    const d = dx !== 0 ? (c.x - from.x) * dx : (c.y - from.y) * dy;
    // The mirror it was just turned by sits at distance 0: skip it.
    if (d > 0 && d < best) {
      best = d;
      hit = m;
    }
  }
  return { d: best, mirror: hit };
};

/**
 * A reflecting laser's folded path: from its emitter toward (x2, y2),
 * turning at every mirror, until stone or the world's edge absorbs it.
 * Lasers must run level or straight up and down. `stone` is this tick's
 * solid platforms (ledges and mirror blocks are skipped here).
 */
export const laserPath = (
  level: LevelDef,
  ls: LaserDef,
  solid: readonly PlatformDef[],
  worldW: number,
  worldH: number
): Point[] => {
  const stone = solid.filter((p) => p.style !== 'ledge' && !isMirrorBlock(p));
  const mirrors = level.mirrors ?? [];
  let dx = Math.sign(ls.x2 - ls.x1);
  let dy = dx !== 0 ? 0 : Math.sign(ls.y2 - ls.y1);
  if (dx === 0 && dy === 0) dy = 1;
  let at: Point = { x: ls.x1, y: ls.y1 };
  const points: Point[] = [at];
  for (let bend = 0; bend <= MAX_BENDS; bend += 1) {
    const { d, mirror } = castRay(mirrors, stone, at, dx, dy, worldW, worldH);
    if (!mirror) {
      points.push({ x: at.x + dx * d, y: at.y + dy * d });
      break;
    }
    const c = centre(mirror);
    // Into the mirror along the beam's own line, then out of its centre.
    points.push(dx !== 0 ? { x: c.x, y: at.y } : { x: at.x, y: c.y });
    if (dx !== 0 ? at.y !== c.y : at.x !== c.x) points.push(c);
    const turned = reflectDir(dx, dy, mirror.angle);
    dx = turned.vx;
    dy = turned.vy;
    at = c;
  }
  return points;
};

/** Whether an actor's box touches a beam segment (as the plain laser test). */
const touchesSegment = (a: ActorState, p: Point, q: Point): boolean => {
  const minX = Math.min(p.x, q.x) - 5;
  const maxX = Math.max(p.x, q.x) + 5;
  const minY = Math.min(p.y, q.y) - 4;
  const maxY = Math.max(p.y, q.y) + 4;
  return (
    a.x + ACTOR_W > minX + 2 &&
    a.x < maxX - 2 &&
    a.y + ACTOR_H > minY + 2 &&
    a.y < maxY - 2
  );
};

const touchesPath = (a: ActorState, path: readonly Point[]): boolean => {
  for (let i = 1; i < path.length; i += 1) {
    if (touchesSegment(a, path[i - 1]!, path[i]!)) return true;
  }
  return false;
};

export type FoldedLaserContext = {
  shortTicks: number;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/**
 * Traces every reflecting laser through the mirrors (`state.foldedBeams`,
 * also drawn by the client), then, for each live one: an echo touching any
 * segment shatters and shorts the whole beam; you touching it fail the run.
 */
export const stepFoldedLasers = (
  state: SimulationState,
  solid: readonly PlatformDef[],
  worldW: number,
  worldH: number,
  ctx: FoldedLaserContext
): void => {
  const beams = (state.foldedBeams ??= {});
  for (const ls of state.level.lasers) {
    if (!ls.reflect) continue;
    const path = laserPath(state.level, ls, solid, worldW, worldH);
    beams[ls.id] = path;
    if (!state.activeLasers[ls.id]) continue;
    const ghost = state.ghosts.find((g) => g.alive && touchesPath(g, path));
    if (ghost) {
      ctx.endClone(ghost, 'shattered');
      // An Aegis took it: the echo walks on through a live beam, as you did.
      if (!ghost.alive) {
        state.laserShorts[ls.id] = ctx.shortTicks;
        state.activeLasers[ls.id] = false;
        state.events.push(`clone-shorted:${ghost.ghostIndex}:${ls.id}`);
        continue;
      }
    }
    if (state.player.alive && touchesPath(state.player, path)) {
      ctx.failRun('laser', 'Vaporized by Security Laser!');
      // Unless an Aegis took it: then the other beams still run.
      if (state.status !== 'running') return;
    }
  }
};
