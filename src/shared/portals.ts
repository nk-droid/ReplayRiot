import { cutChainsAcross } from './chain';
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
 */

export type PortalDef = {
  id: string;
  /** Ring centres. */
  a: Point;
  b: Point;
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

type Ring = { portal: PortalDef; side: 'a' | 'b'; at: Point; to: Point };

const ringsOf = (portals: readonly PortalDef[]): Ring[] =>
  portals.flatMap((p) => [
    { portal: p, side: 'a' as const, at: p.a, to: p.b },
    { portal: p, side: 'b' as const, at: p.b, to: p.a },
  ]);

/** The ring a centre crossed going from x0 to (x, y), if any. */
const crossedRing = (
  rings: readonly Ring[],
  x0: number,
  x: number,
  y: number
): Ring | null =>
  rings.find(
    (r) =>
      Math.abs(y - r.at.y) <= PORTAL_RADIUS &&
      ((x0 < r.at.x && x >= r.at.x) || (x0 > r.at.x && x <= r.at.x))
  ) ?? null;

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
  const rings = ringsOf(portals);
  for (const key of Object.keys(st.cooldown)) {
    if ((st.cooldown[key] ?? 0) > 0) st.cooldown[key] = st.cooldown[key]! - 1;
  }
  for (const body of bodiesOf(state)) {
    const x0 = st.lastX[body.key];
    let { x } = body.centre;
    if (x0 !== undefined && (st.cooldown[body.key] ?? 0) === 0) {
      const ring = crossedRing(rings, x0, x, body.centre.y);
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
 * the twin, still flying the same way. True if it went through.
 */
export const portalShot = (
  state: SimulationState,
  shot: ShotState,
  x0: number
): boolean => {
  const portals = state.level.portals ?? [];
  if (portals.length === 0) return false;
  const ring = crossedRing(ringsOf(portals), x0, shot.x, shot.y);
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
 * Finds the nearest ring crossed along horizontal flight from x0 to x1 at y.
 */
export const nearestPortalCrossing = (
  portals: readonly PortalDef[],
  x0: number,
  x1: number,
  y: number
): PortalCrossing | null => {
  let best: PortalCrossing | null = null;
  for (const r of ringsOf(portals)) {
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
