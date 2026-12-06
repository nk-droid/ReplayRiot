import { BAT_HIT_RADIUS, batHittable, stunBat } from './bats';
import { GLASS_REGROW_TICKS } from './glass';
import { houndGlances } from './hounds';
import { heavyKnock, isIceBlock } from './ice';
import { miteHurtHit } from './mites';
import { ROOK_STUN_TICKS, rookBox } from './rooks';
import { skateHeavyHit } from './skating';
import type { ArrowKind, ShotState, SimulationState } from './simulation';

/**
 * The Heavy Arrow (stage 111, `plans/mechanics/bow_and_arrow.md` §7): a
 * fourth arrow beside Stun, Resonance and Anchor, with heads of blue-black
 * iron. It flies like every bow arrow; what it meets first on its line:
 *
 * - **breaks** ice blocks (removed from `state.crates`; a frozen gold
 *   fragment drops at the block's centre), cracked ice walls, breakable
 *   walls (`fire.ts`) and glass panes (they regrow as usual). It is spent.
 * - **knocks back** Light and Medium bodies 80 px in its direction (on ice
 *   they slide on until something stops them, `ice.ts`): a wooden crate,
 *   a tick mite, a sentinel or gear hound (along its lane), a feral echo.
 *   A chime bat is knocked out of the air (dropped as by a Stun Arrow). It
 *   drops as a pickup.
 * - **staggers** an iron rook 1 s from any side (the Stun Arrow only from
 *   behind). It drops as a pickup.
 *
 * Everything else (bells, bullseyes, levers, ropes, panels, mirrors, stone)
 * treats it as any arrow, in `stepShots`. A clean echo is never hit.
 */

type Box = { x: number; y: number; w: number; h: number };

const ACTOR_W = 28;
const ACTOR_H = 38;

const inBox = (b: Box, x: number, y: number): boolean =>
  x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;

/**
 * A Heavy Arrow's tip at (x, y): does it hit something only a Heavy Arrow
 * acts on? True when the arrow is used up (spent or dropped via `drop`).
 */
export const heavyShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  drop: (kind: ArrowKind, x: number, y: number) => void
): boolean => {
  if (shot.kind !== 'heavy') return false;
  const { level } = state;
  const dir: 1 | -1 = shot.vx >= 0 ? 1 : -1;
  // Ice blocks shatter; wooden crates are thrown.
  for (const c of state.crates) {
    if (!inBox({ x: c.x, y: c.y, w: c.size, h: c.size }, x, y)) continue;
    if (isIceBlock(level, c.id)) {
      state.crates = state.crates.filter((k) => k !== c);
      state.events.push(`ice-block-shattered:${c.id}`);
      const gf = level.goldFragment;
      if (gf?.insideCrateId === c.id && !state.goldFragmentCrushed) {
        state.goldFragmentCrushed = true;
        state.goldFragmentPosition = { x: c.x + c.size / 2, y: c.y + 16 };
      }
      return true;
    }
    if (c.hung || c.heavy) continue;
    heavyKnock(state, 'crate', c.id, dir);
    drop(shot.kind, x - dir * 6, y);
    return true;
  }
  for (const w of level.iceWalls ?? []) {
    if (state.ice?.wallsBroken[w.id]) continue;
    if (!inBox({ x: w.x, y: w.y, w: w.width, h: w.height }, x, y)) continue;
    state.ice ??= { wallsBroken: {}, shrineTaken: {}, knocks: [], lastX: {} };
    state.ice.wallsBroken[w.id] = true;
    state.events.push(`ice-wall-broken:${w.id}`);
    return true;
  }
  if (state.fire) {
    for (const w of level.breakables ?? []) {
      if (state.fire.broken[w.id] || !inBox(w, x, y)) continue;
      state.fire.broken[w.id] = true;
      state.events.push(`wall-broken:${w.id}`);
      return true;
    }
  }
  for (const pane of level.platforms) {
    if (pane.style !== 'glass' || pane.contains || pane.solid === false) {
      continue;
    }
    const g = state.glass[pane.id];
    if (!g || g.phase === 'broken') continue;
    if (!inBox({ x: pane.x, y: pane.y, w: pane.width, h: pane.height }, x, y)) {
      continue;
    }
    g.phase = 'broken';
    g.ticks = GLASS_REGROW_TICKS;
    state.events.push(`glass-break:${pane.id}`);
    return true;
  }
  // An iron rook staggers 1 s, front or back.
  for (const r of state.rooks ?? []) {
    if (r.mode === 'down' || !inBox(rookBox(r), x, y)) continue;
    r.stunTicks = ROOK_STUN_TICKS;
    if (r.mode !== 'walk') {
      r.mode = 'walk';
      r.attack = '';
      r.ticks = 0;
    }
    state.events.push(`rook-stunned:${r.id}`);
    drop(shot.kind, x, y);
    return true;
  }
  for (const m of state.mites) {
    if (!miteHurtHit(m, x, y)) continue;
    heavyKnock(state, 'mite', m.id, dir);
    drop(shot.kind, m.x, m.y - 16);
    return true;
  }
  for (const sen of state.sentinels) {
    const dx = x - sen.x;
    const dy = y - sen.y;
    if (dx * dx + dy * dy > sen.radius * sen.radius) continue;
    // daily-055: a braced hound throws only for a long shot (`hounds.ts`).
    if (houndGlances(level, sen.id, shot.travelled)) {
      state.events.push(
        `hound-glance:${sen.id}`,
        `arrow-snap:${Math.round(x)}:${Math.round(y)}`
      );
      return true;
    }
    // daily-076: on ice it is stunned too, and skates (`skating.ts`).
    skateHeavyHit(state, sen);
    heavyKnock(state, 'sentinel', sen.id, dir);
    drop(shot.kind, sen.x, sen.y);
    return true;
  }
  for (const b of state.bats) {
    if (!batHittable(b)) continue;
    const dx = x - b.x;
    const dy = y - b.y;
    if (dx * dx + dy * dy > BAT_HIT_RADIUS * BAT_HIT_RADIUS) continue;
    stunBat(b, state.tick, state.events);
    drop(shot.kind, b.x, b.y);
    return true;
  }
  // A feral echo is thrown; other echoes are left to `stepShots`.
  for (let i = 0; i < state.ghosts.length; i += 1) {
    const g = state.ghosts[i]!;
    if (i === shot.owner || !g.alive || g.strain !== 'feral') continue;
    if (!inBox({ x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H }, x, y)) continue;
    heavyKnock(state, 'actor', String(i), dir, g);
    drop(shot.kind, x, y);
    return true;
  }
  return false;
};
