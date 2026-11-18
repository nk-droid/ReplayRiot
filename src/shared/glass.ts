import type { LevelDef, PlatformDef } from './levels';
import { miteBox } from './mites';
import type { SimulationState } from './simulation';

/**
 * Cracking glass (`plans/mechanics/environment_objects.md`, stage 22): a
 * platform with `style: 'glass'` is solid like stone until it has carried
 * weight for 1.5 s without a break, when it cracks; at 2.5 s it breaks and
 * whatever stands on it falls. It regrows 6 s after breaking (waiting while
 * anything is inside its space).
 *
 * - The timer belongs to the pane, not to a body: a second body stepping on
 *   doesn't restart it, and a pane that is empty for a tick resets to 0
 *   (a cracked pane mends).
 * - Weight is any body standing on it: you, a clone, a statue, a resting
 *   crate or a tick mite (as for plates). Sentinels keep to their lane and
 *   never stand on anything, so they don't count.
 * - Pure functions of the run's state, stepped once per 60 Hz tick.
 */

/** Ticks of continuous weight before a pane cracks, and before it breaks. */
export const GLASS_CRACK_TICKS = 90;
export const GLASS_BREAK_TICKS = 150;
/** Ticks a broken pane stays gone before it may grow back. */
export const GLASS_REGROW_TICKS = 360;

const ACTOR_W = 28;
const ACTOR_H = 38;

export type GlassPhase = 'intact' | 'cracked' | 'broken';

export type GlassState = {
  phase: GlassPhase;
  /**
   * Intact or cracked: ticks of continuous weight so far. Broken: ticks
   * left before it may grow back.
   */
  ticks: number;
};

export const isGlass = (p: PlatformDef): boolean => p.style === 'glass';

export const createGlassStates = (
  level: LevelDef
): Record<string, GlassState> => {
  const out: Record<string, GlassState> = {};
  for (const p of level.platforms) {
    if (isGlass(p)) out[p.id] = { phase: 'intact', ticks: 0 };
  }
  return out;
};

/**
 * Breaks a pane at once (a bell's ring, `bells.ts`): it falls away and
 * regrows by the usual rules, 360 ticks later.
 */
export const shatterGlass = (state: SimulationState, id: string): void => {
  const g = state.glass[id];
  if (!g || g.phase === 'broken') return;
  g.phase = 'broken';
  g.ticks = GLASS_REGROW_TICKS;
  state.events.push(`glass-break:${id}`);
};

/**
 * A glass case (`contains`) holds the chamber's gold fragment: it can't be
 * taken while any case is whole. A case never cracks under weight; only a
 * bell's ring breaks it.
 */
export const goldCaseClosed = (state: SimulationState): boolean =>
  state.level.platforms.some(
    (p) =>
      isGlass(p) &&
      p.contains === 'gold' &&
      state.glass[p.id]?.phase !== 'broken'
  );

/**
 * Whether a platform is there to stand on (not a broken pane, nor a pane
 * that's never solid).
 */
export const glassSolid = (
  glass: Record<string, GlassState>,
  p: PlatformDef
): boolean =>
  !isGlass(p) || (p.solid !== false && glass[p.id]?.phase !== 'broken');

/** A box whose bottom rests on the pane's top and that overlaps it. */
const restsOn = (
  pane: PlatformDef,
  x: number,
  bottom: number,
  w: number
): boolean =>
  Math.abs(bottom - pane.y) <= 1 &&
  x + w > pane.x + 2 &&
  x < pane.x + pane.width - 2;

/** Whether any body stands on the pane this tick. */
export const glassWeighed = (
  state: SimulationState,
  pane: PlatformDef
): boolean => {
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    if (a.onGround && restsOn(pane, a.x, a.y + ACTOR_H, ACTOR_W)) return true;
  }
  for (const c of state.crates) {
    if (!c.hung && restsOn(pane, c.x, c.y + c.size, c.size)) return true;
  }
  for (const m of state.mites) {
    const box = miteBox(m);
    if (m.vy === 0 && restsOn(pane, box.x, box.y + box.h, box.w)) return true;
  }
  return false;
};

/** Whether anything is inside the pane's space (it can't grow back yet). */
const paneBlocked = (state: SimulationState, pane: PlatformDef): boolean => {
  const hits = (x: number, y: number, w: number, h: number): boolean =>
    x + w > pane.x &&
    x < pane.x + pane.width &&
    y + h > pane.y &&
    y < pane.y + pane.height;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive && a.fate !== 'petrified') continue;
    if (hits(a.x, a.y, ACTOR_W, ACTOR_H)) return true;
  }
  if (state.crates.some((c) => hits(c.x, c.y, c.size, c.size))) return true;
  return state.mites.some((m) => {
    const b = miteBox(m);
    return hits(b.x, b.y, b.w, b.h);
  });
};

/**
 * One tick of every pane: count weight, crack, break, regrow. Runs after
 * everyone has moved, so a pane that breaks this tick is gone next tick.
 */
export const stepGlass = (state: SimulationState): void => {
  for (const pane of state.level.platforms) {
    if (!isGlass(pane)) continue;
    const g = state.glass[pane.id];
    if (!g) continue;
    if (g.phase === 'broken') {
      if (g.ticks > 0) g.ticks -= 1;
      if (g.ticks <= 0 && !paneBlocked(state, pane)) {
        g.phase = 'intact';
        g.ticks = 0;
        state.events.push(`glass-regrow:${pane.id}`);
      }
      continue;
    }
    if (pane.contains || !glassWeighed(state, pane)) {
      g.phase = 'intact';
      g.ticks = 0;
      continue;
    }
    g.ticks += 1;
    if (g.ticks >= GLASS_BREAK_TICKS) {
      g.phase = 'broken';
      g.ticks = GLASS_REGROW_TICKS;
      state.events.push(`glass-break:${pane.id}`);
    } else if (g.ticks >= GLASS_CRACK_TICKS && g.phase === 'intact') {
      g.phase = 'cracked';
      state.events.push(`glass-crack:${pane.id}`);
    }
  }
};
