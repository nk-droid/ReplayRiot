import { cutChainsAcross } from './chain';
import { moverCenter } from './fields';
import type { Point } from './levels';
import { MITE_HEIGHT } from './mites';
import type { ShotState, SimulationState } from './simulation';

/**
 * Portal ring pairs (stage 69, `plans/mechanics/environment_objects.md` §2):
 * two upright brass hoops, 60 px across. Whatever's centre crosses one
 * ring's centre line (x = ring.x) within 30 px of its centre comes out of
 * the twin, moved by the pair's offset and keeping its velocity: you and
 * your echoes (still walking or falling), crates (they have no momentum of
 * their own, so they appear and drop), bow arrows (still flying; range
 * carries on) and enemies (sentinels with their lane, tick mites).
 *
 * - A body that just came out can't go back in for 6 ticks.
 * - Coming through a ring counts as leaving a rift field: an echo's
 *   exposure ring empties.
 * - Chains snap at rings: any chain in play (a flying hook too) whose line
 *   crosses a ring's plane breaks ('cut') and reforges in 3 s, so nothing
 *   is hooked or reeled through one.
 * - Lasers aren't carried.
 *
 * Echoes replay the pass exactly (it's in their recording): rings never
 * make them drift. Every rule reads positions only, so the server replays
 * it exactly.
 *
 * daily-066 adds sliding rings (`aTrack` / `bTrack`: a ring end runs back
 * and forth on a gear track, so a shot comes out wherever its twin is when
 * the arrow arrives) and arrow-gauge pairs (`arrowsOnly`).
 */

export type PortalDef = {
  id: string;
  /** Ring centres (a sliding ring's: where its track starts). */
  a: Point;
  b: Point;
  /**
   * daily-070: a switch-gated pair. Its rings are lit only while every one
   * of these circuits is on (plates, receivers, bullseyes); dark, they are
   * inert brass hoops that bodies, arrows and chains pass straight by.
   */
  requiredSwitchIds?: string[];
  // daily-066: sliding rings and arrow-gauge pairs.
  /** Ring a slides on this track (it starts at the track's first point). */
  aTrack?: PortalTrack;
  /** Ring b slides on this track (it starts at the track's first point). */
  bTrack?: PortalTrack;
  /**
   * Arrow-gauge hoops: only bow arrows (and trap arrows) go through. Bodies,
   * crates and enemies cross the ring's line and stay where they are.
   * Chains still snap at it.
   */
  arrowsOnly?: boolean;
};

// daily-066: sliding rings.
/**
 * A ring end's gear track: it runs back and forth along `path` at `speed`
 * px/s (pingpong, like a `pingpong` mover with no deck), starting at the
 * first point on tick 0. Where it is is a pure function of the tick.
 */
export type PortalTrack = { path: Point[]; speed: number };

/** Where ring `side` of a pair is at a (possibly fractional) world tick. */
export const ringAt = (p: PortalDef, side: 'a' | 'b', tick: number): Point => {
  const track = side === 'a' ? p.aTrack : p.bTrack;
  if (!track || track.path.length < 2) return side === 'a' ? p.a : p.b;
  return moverCenter(
    {
      id: p.id,
      width: 0,
      height: 0,
      mode: 'pingpong',
      path: track.path,
      speed: track.speed,
    },
    tick
  );
};

/** Half the hoop: a centre this close to the ring's centre goes through. */
export const PORTAL_RADIUS = 30;
/** Ticks a body that came out of a ring can't re-enter one. */
export const PORTAL_COOLDOWN_TICKS = 6;

export type PortalState = {
  /** Each body's centre x last tick (actors, crates, enemies). */
  lastX: Record<string, number>;
  /** Ticks left before each body may pass again. */
  cooldown: Record<string, number>;
  /**
   * Each body's last pass: the pair, the ring it went in by and the tick
   * (a feral follows its target through it, `feral.ts`).
   */
  passes?: Record<string, PortalPass>;
};

export type PortalPass = { id: string; side: 'a' | 'b'; tick: number };

const ACTOR_W = 28;
const ACTOR_H = 38;

/**
 * A ring where it is now (`at`) and where it was when the mover was at x0
 * (`was`: the same unless it slides, daily-066), and its twin now (`to`).
 */
type Ring = {
  portal: PortalDef;
  side: 'a' | 'b';
  at: Point;
  was: Point;
  to: Point;
};

// daily-070: switch-gated rings (`PortalDef.requiredSwitchIds`).
/** Whether a pair's rings are lit: every circuit it needs is on. */
export const portalLit = (
  p: PortalDef,
  activeSwitches: Readonly<Record<string, boolean>>
): boolean =>
  (p.requiredSwitchIds ?? []).every((id) => Boolean(activeSwitches[id]));

/** The pairs whose rings carry things this tick (ungated ones always). */
export const livePortals = (state: SimulationState): PortalDef[] =>
  (state.level.portals ?? []).filter((p) => portalLit(p, state.activeSwitches));

/**
 * Every ring at world tick `now` (and, daily-066, where each was at `then`).
 */
const ringsOf = (portals: readonly PortalDef[], now = 0, then = now): Ring[] =>
  portals.flatMap((p) => {
    const a = ringAt(p, 'a', now);
    const b = ringAt(p, 'b', now);
    return [
      {
        portal: p,
        side: 'a' as const,
        at: a,
        was: ringAt(p, 'a', then),
        to: b,
      },
      {
        portal: p,
        side: 'b' as const,
        at: b,
        was: ringAt(p, 'b', then),
        to: a,
      },
    ];
  });

/**
 * The ring a centre crossed going from x0 to (x, y), if any: it was on one
 * side of the ring's line and is now on the other (a sliding ring's line
 * moves too, so it can sweep over something).
 */
const crossedRing = (
  rings: readonly Ring[],
  x0: number,
  x: number,
  y: number
): Ring | null =>
  rings.find((r) => {
    if (Math.abs(y - r.at.y) > PORTAL_RADIUS) return false;
    // daily-066: measured against the ring where it was, then where it is.
    const before = x0 - r.was.x;
    const after = x - r.at.x;
    return (before < 0 && after >= 0) || (before > 0 && after <= 0);
  }) ?? null;

type Body = {
  key: string;
  centre: Point;
  move: (dx: number, dy: number) => void;
};

const bodiesOf = (state: SimulationState): Body[] => {
  const out: Body[] = [];
  const actors = [state.player, ...state.ghosts];
  actors.forEach((a, n) => {
    if (!a.alive) return;
    out.push({
      key: n === 0 ? 'p' : `g${n - 1}`,
      centre: { x: a.x + ACTOR_W / 2, y: a.y + ACTOR_H / 2 },
      move: (dx, dy) => {
        a.x += dx;
        a.y += dy;
        a.prevX += dx;
        a.onGround = false;
        a.groundId = '';
        a.rideIdx = -1;
        const cor = state.corruption;
        if (a.isGhost && cor) {
          cor.exposure[a.ghostIndex] = 0;
          cor.exposureField[a.ghostIndex] = '';
        }
      },
    });
  });
  for (const c of state.crates) {
    if (c.hung) continue;
    out.push({
      key: `c:${c.id}`,
      centre: { x: c.x + c.size / 2, y: c.y + c.size / 2 },
      move: (dx, dy) => {
        c.x += dx;
        c.y += dy;
        if (c.prevX !== undefined) c.prevX += dx;
      },
    });
  }
  for (const s of state.sentinels) {
    if (s.leap || s.chained) continue;
    out.push({
      key: `s:${s.id}`,
      centre: { x: s.x, y: s.y },
      move: (dx, dy) => {
        s.x += dx;
        s.y += dy;
        s.minX += dx;
        s.maxX += dx;
        s.laneY += dy;
      },
    });
  }
  for (const m of state.mites) {
    out.push({
      key: `m:${m.id}`,
      centre: { x: m.x, y: m.y - MITE_HEIGHT / 2 },
      move: (dx, dy) => {
        m.x += dx;
        m.y += dy;
        m.targetX += dx;
        m.targetY += dy;
      },
    });
  }
  for (const b of state.bats) {
    out.push({
      key: `bat:${b.id}`,
      centre: { x: b.x, y: b.y },
      move: (dx, dy) => {
        b.x += dx;
        b.y += dy;
        b.riseFrom = { x: b.riseFrom.x + dx, y: b.riseFrom.y + dy };
        b.portalOffset = {
          x: (b.portalOffset?.x ?? 0) + dx,
          y: (b.portalOffset?.y ?? 0) + dy,
        };
      },
    });
  }
  return out;
};

/**
 * Carries every body whose centre crossed a ring this tick to the twin,
 * then snaps any chain crossing a ring. Call once all bodies have moved.
 */
export const stepPortals = (state: SimulationState): void => {
  const portals = state.level.portals ?? [];
  if (portals.length === 0) return;
  const st = (state.portals ??= { lastX: {}, cooldown: {} });
  // daily-070: dark rings carry nothing (every centre is still tracked).
  // daily-066: this step moves the world from tick to tick + 1 (as movers do).
  const rings = ringsOf(livePortals(state), state.tick + 1, state.tick);
  // daily-066: arrow-gauge rings carry no bodies.
  const bodyRings = rings.filter((r) => !r.portal.arrowsOnly);
  for (const key of Object.keys(st.cooldown)) {
    if ((st.cooldown[key] ?? 0) > 0) st.cooldown[key] = st.cooldown[key]! - 1;
  }
  for (const body of bodiesOf(state)) {
    const x0 = st.lastX[body.key];
    let { x } = body.centre;
    if (x0 !== undefined && (st.cooldown[body.key] ?? 0) === 0) {
      const ring = crossedRing(bodyRings, x0, x, body.centre.y);
      if (ring) {
        const dx = ring.to.x - ring.at.x;
        const dy = ring.to.y - ring.at.y;
        body.move(dx, dy);
        x += dx;
        st.cooldown[body.key] = PORTAL_COOLDOWN_TICKS;
        (st.passes ??= {})[body.key] = {
          id: ring.portal.id,
          side: ring.side,
          tick: state.tick,
        };
        state.events.push(
          `portal-pass:${ring.portal.id}:${ring.side}:${body.key}`
        );
      }
    }
    st.lastX[body.key] = x;
  }
  for (const r of rings) {
    cutChainsAcross(
      state,
      { x: r.at.x, y: r.at.y - PORTAL_RADIUS },
      { x: r.at.x, y: r.at.y + PORTAL_RADIUS }
    );
  }
};

/**
 * Carries a bow arrow that crossed a ring this sub-step (it was at x0) to
 * the twin, still flying the same way. True if it went through. `sub` is
 * the sub-step (`step` of `of` in this tick): a sliding ring is where it
 * is at that moment (default: the whole tick).
 */
export const portalShot = (
  state: SimulationState,
  shot: ShotState,
  x0: number,
  sub: { step: number; of: number } = { step: 0, of: 1 }
): boolean => {
  // daily-070: a dark ring lets the arrow fly straight by.
  const portals = livePortals(state);
  if (portals.length === 0) return false;
  // daily-066: sliding rings where they were and are this sub-step.
  const then = state.tick + sub.step / sub.of;
  const now = state.tick + (sub.step + 1) / sub.of;
  const ring = crossedRing(ringsOf(portals, now, then), x0, shot.x, shot.y);
  if (!ring) return false;
  shot.x += ring.to.x - ring.at.x;
  shot.y += ring.to.y - ring.at.y;
  state.events.push(`portal-pass:${ring.portal.id}:${ring.side}:shot`);
  return true;
};

export type PortalCrossing = {
  d: number;
  portalId: string;
  side: 'a' | 'b';
  at: Point;
  to: Point;
};

/**
 * Finds the nearest ring crossed along horizontal flight from x0 to x1 at y
 * (sliding rings where they are at world tick `tick`).
 */
export const nearestPortalCrossing = (
  portals: readonly PortalDef[],
  x0: number,
  x1: number,
  y: number,
  tick = 0
): PortalCrossing | null => {
  let best: PortalCrossing | null = null;
  for (const r of ringsOf(portals, tick)) {
    if (Math.abs(y - r.at.y) > PORTAL_RADIUS) continue;
    const crossed =
      (x0 < r.at.x && x1 >= r.at.x) || (x0 > r.at.x && x1 <= r.at.x);
    if (!crossed) continue;
    const d = Math.abs(r.at.x - x0);
    if (!best || d < best.d) {
      best = { d, portalId: r.portal.id, side: r.side, at: r.at, to: r.to };
    }
  }
  return best;
};
