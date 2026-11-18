import type { LevelDef, PlatformDef, SwitchDef } from './levels';

/**
 * Tick mites (`plans/mechanics/enemies.md` §2): palm-sized clockwork beetles
 * that walk 90 px/s and turn at walls, ledge edges, crates and statues. Touch
 * one from the side and it stings (you die; an echo is shot). Landing on top
 * is safe: you stand on it and ride it. A Stun Arrow (or a trap arrow) drops
 * it for 3 s. It springs on its key up to 90 px onto a ledge right above it
 * (≤ 60 px across) where someone stands, after a 0.4 s wind-up. It trips any
 * wire it walks through and weighs a plate like a body.
 */
export const MITE_SPEED = 1.5; // px per tick (90 px/s)
export const MITE_WIDTH = 24;
export const MITE_HEIGHT = 16;
/** Arrows and hooks hit it this tall (its key sticks up). */
export const MITE_HURT_HEIGHT = 24;
/** Its brass collar ring (where a chain hook bites) sits this high. */
export const MITE_COLLAR = 14;
export const MITE_STUN_TICKS = 180;
const MITE_CHAIN_WINDOW = 120;
export const MITE_WINDUP_TICKS = 24;
export const MITE_SPRING_UP = 90;
export const MITE_SPRING_ACROSS = 60;
const GRAVITY = 1150;
const MAX_FALL = 640;
const DT = 1 / 60;

export type MiteMode = 'walk' | 'windup' | 'air' | 'stunned';

export type MiteState = {
  id: string;
  /** Centre x and the y of its feet. */
  x: number;
  y: number;
  dir: 1 | -1;
  vy: number;
  airVx: number;
  mode: MiteMode;
  stunTicks: number;
  windupTicks: number;
  /** Where a spring lands (x) once the wind-up ends. */
  targetX: number;
  targetY: number;
  wokeAt: number;
  stunChain: number;
  /** How far it moved this tick (riders move with it). */
  dx: number;
  dy: number;
  /**
   * Chains holding it (`chain.ts`): it never walks its collar farther than
   * `length` from a chain's holder end; it strains there instead.
   */
  leashes?: Array<{ x: number; y: number; length: number }>;
  /** A chain reeled it in this tick: it is dragged, not walking or falling. */
  reeled?: boolean;
};

/** Whether a step to `nx` keeps its collar within every chain's length. */
const withinLeashes = (m: MiteState, nx: number): boolean =>
  (m.leashes ?? []).every(
    (l) =>
      (nx - l.x) * (nx - l.x) +
        (m.y - MITE_COLLAR - l.y) * (m.y - MITE_COLLAR - l.y) <=
      l.length * l.length
  );

export const createMiteStates = (level: LevelDef): MiteState[] =>
  (level.mites ?? []).map((m) => ({
    id: m.id,
    x: m.x,
    y: m.y,
    dir: m.dir ?? 1,
    vy: 0,
    airVx: 0,
    mode: 'walk',
    stunTicks: 0,
    windupTicks: 0,
    targetX: m.x,
    targetY: m.y,
    wokeAt: -1_000_000,
    stunChain: 0,
    dx: 0,
    dy: 0,
  }));

/** A mite's back is a step you can stand on and ride. */
export const mitePlatforms = (mites: readonly MiteState[]): PlatformDef[] =>
  mites.map((m) => ({
    id: `mite-${m.id}`,
    x: m.x - MITE_WIDTH / 2,
    y: m.y - MITE_HEIGHT,
    width: MITE_WIDTH,
    height: MITE_HEIGHT,
    style: 'ledge',
  }));

type Box = { x: number; y: number; w: number; h: number };
/** Something standing on a surface (a spring target). */
export type MiteWatcher = {
  x: number;
  y: number;
  w: number;
  h: number;
  onGround: boolean;
  groundId: string;
};

const boxHits = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const groundAt = (
  platforms: readonly PlatformDef[],
  px: number,
  footY: number
): PlatformDef | null =>
  platforms.find(
    (p) =>
      !p.id.startsWith('mite-') &&
      px >= p.x &&
      px <= p.x + p.width &&
      Math.abs(p.y - footY) <= 2
  ) ?? null;

/**
 * Mites take a step: walking (turning at walls, edges, crates and statues),
 * winding up and springing at someone on a ledge above, falling, or lying
 * stunned. `obstacles` are crates and statues.
 */
export const stepMites = (
  mites: MiteState[],
  platforms: readonly PlatformDef[],
  obstacles: readonly Box[],
  watchers: readonly MiteWatcher[],
  tick: number,
  events: string[]
): void => {
  const solid = platforms.filter(
    (p) => p.style !== 'ledge' && !p.id.startsWith('mite-')
  );
  for (const m of mites) {
    const x0 = m.x;
    const y0 = m.y;
    if (m.mode === 'stunned') {
      m.stunTicks -= 1;
      if (m.stunTicks <= 0) {
        m.stunTicks = 0;
        m.mode = 'walk';
        m.wokeAt = tick;
        events.push(`mite-woke:${m.id}`);
      }
    }
    // Unsupported (pushed off, or its floor gave way): it falls.
    if (m.mode !== 'air' && !groundAt(platforms, m.x, m.y)) {
      m.mode = m.mode === 'stunned' ? 'stunned' : 'air';
      m.airVx = 0;
    }
    if (
      m.mode === 'air' ||
      (m.mode === 'stunned' && !groundAt(platforms, m.x, m.y))
    ) {
      const prevY = m.y;
      // Being reeled, it travels the chain's line (like a crate); let go,
      // it falls.
      m.vy = m.reeled ? 0 : Math.min(m.vy + GRAVITY * DT, MAX_FALL);
      m.y += m.vy * DT;
      m.x += m.airVx * DT;
      if (m.vy >= 0) {
        const land = platforms.find(
          (p) =>
            !p.id.startsWith('mite-') &&
            m.x >= p.x &&
            m.x <= p.x + p.width &&
            prevY <= p.y + 2 &&
            m.y >= p.y
        );
        if (land) {
          m.y = land.y;
          m.vy = 0;
          m.airVx = 0;
          if (m.mode === 'air') {
            m.mode = 'walk';
            events.push(`mite-landed:${m.id}`);
          }
        }
      }
    } else if (m.mode === 'windup') {
      m.windupTicks -= 1;
      if (m.windupTicks <= 0) {
        const rise = Math.max(0, m.y - m.targetY);
        const v0 = Math.sqrt(2 * GRAVITY * (rise + 10));
        const tUp = v0 / GRAVITY;
        const tDown = Math.sqrt((2 * 10) / GRAVITY);
        m.vy = -v0;
        m.airVx = (m.targetX - m.x) / (tUp + tDown);
        m.mode = 'air';
        events.push(`mite-spring:${m.id}`);
      }
    } else if (m.mode === 'walk' && !m.reeled) {
      // Someone on a ledge right above, within reach? Wind up and spring.
      const target = watchers.find((w) => {
        if (!w.onGround) return false;
        const p = platforms.find((pl) => pl.id === w.groundId);
        if (!p || p.id.startsWith('mite-')) return false;
        const rise = m.y - p.y;
        if (rise < 20 || rise > MITE_SPRING_UP) return false;
        const cx = w.x + w.w / 2;
        const tx = Math.min(p.x + p.width - 12, Math.max(p.x + 12, cx));
        return Math.abs(tx - m.x) <= MITE_SPRING_ACROSS;
      });
      if (target) {
        const p = platforms.find((pl) => pl.id === target.groundId)!;
        const cx = target.x + target.w / 2;
        m.targetX = Math.min(p.x + p.width - 12, Math.max(p.x + 12, cx));
        m.targetY = p.y;
        m.mode = 'windup';
        m.windupTicks = MITE_WINDUP_TICKS;
        events.push(`mite-windup:${m.id}`);
      } else {
        const nx = m.x + m.dir * MITE_SPEED;
        const box = {
          x: nx - MITE_WIDTH / 2,
          y: m.y - MITE_HEIGHT,
          w: MITE_WIDTH,
          h: MITE_HEIGHT,
        };
        const blocked =
          solid.some((p) =>
            boxHits(box, { x: p.x, y: p.y, w: p.width, h: p.height })
          ) || obstacles.some((o) => boxHits(box, o));
        const lead = nx + m.dir * (MITE_WIDTH / 2);
        if (blocked || !groundAt(platforms, lead, m.y)) {
          m.dir = m.dir > 0 ? -1 : 1;
        } else if (!withinLeashes(m, nx)) {
          // Tethered: it strains at the chain's length (and keeps facing out).
        } else {
          m.x = nx;
        }
      }
    }
    m.dx = m.x - x0;
    m.dy = m.y - y0;
  }
};

/** Whether (x, y) is inside a mite's 24 px hurt box. */
export const miteHurtHit = (m: MiteState, x: number, y: number): boolean =>
  x >= m.x - MITE_WIDTH / 2 &&
  x <= m.x + MITE_WIDTH / 2 &&
  y >= m.y - MITE_HURT_HEIGHT &&
  y <= m.y;

/**
 * A stun drops a mite for 3 s: half as long within 2 s of its last wake; a
 * third in a row is shrugged off. Returns whether it was stunned.
 */
export const stunMite = (
  m: MiteState,
  tick: number,
  events: string[],
  /** A bell's pulse stuns for 1.5 s (`bells.ts`). */
  ticks = MITE_STUN_TICKS
): boolean => {
  if (m.mode === 'stunned') return false;
  m.stunChain = tick - m.wokeAt <= MITE_CHAIN_WINDOW ? m.stunChain + 1 : 0;
  if (m.stunChain >= 2) {
    events.push(`mite-wary:${m.id}`);
    return false;
  }
  m.mode = 'stunned';
  m.stunTicks = m.stunChain === 1 ? ticks / 2 : ticks;
  m.airVx = 0;
  events.push(`mite-stunned:${m.id}`);
  return true;
};

/** An awake mite touching an actor from the side (standing on it is safe). */
export const miteStings = (
  m: MiteState,
  x: number,
  y: number,
  w: number,
  h: number
): boolean => {
  if (m.mode === 'stunned') return false;
  const top = m.y - MITE_HEIGHT;
  if (y + h <= top + 4) return false;
  return boxHits(
    { x, y, w, h },
    { x: m.x - MITE_WIDTH / 2, y: top, w: MITE_WIDTH, h: MITE_HEIGHT }
  );
};

/** A mite on a plate weighs it like one body. */
export const miteOnSwitch = (m: MiteState, sw: SwitchDef): boolean =>
  m.x >= sw.x - 8 && m.x <= sw.x + sw.width + 8 && Math.abs(m.y - sw.y) <= 16;

/** A mite's body as a box (for tripwires and the like). */
export const miteBox = (m: MiteState): Box => ({
  x: m.x - MITE_WIDTH / 2,
  y: m.y - MITE_HEIGHT,
  w: MITE_WIDTH,
  h: MITE_HEIGHT,
});
