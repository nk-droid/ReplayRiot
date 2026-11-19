import type { LevelDef, PlatformDef } from './levels';
import type { SimulationState } from './simulation';

/**
 * One-way grates (stage 144, `plans/campaign/stages/stage_144.md`): a
 * `style: 'ledge'` platform with `oneWay: 'down'` is a ledge with the
 * opposite rule. A ledge lets bodies rise through it and stand on it, and
 * nobody drops through. A grate lets bodies drop through, and nobody
 * stands on it or climbs back up through it.
 *
 * - Down is open. It is never ground: the sim keeps grates out of its solid
 *   platforms, so nobody lands on one and walking onto one means falling
 *   through. Crates, enemies, arrows, chain hooks and Anchor Arrows treat it
 *   as open air too (a ledge never took an anchor or stopped a hook).
 * - Up is shut. Its underside is a ceiling for the runner and every echo:
 *   once a tick, after everyone has moved, an actor whose top rose past the
 *   underside is put back under it with no upward speed, whatever lifted it
 *   (a jump, a vault, a spring, a vent, a chain haul or a lift).
 * - It is never a wall, like a ledge.
 * - The same rule applies to the live runner and to every echo, so a
 *   recording replays exactly.
 */

const ACTOR_W = 28;

export const isGrate = (p: PlatformDef): boolean =>
  p.style === 'ledge' && p.oneWay === 'down';

export const levelHasGrates = (level: LevelDef): boolean =>
  level.platforms.some(isGrate);

/** Every actor's top at the start of its move: you first, then each echo. */
export const actorTops = (state: SimulationState): number[] => [
  state.player.y,
  ...state.ghosts.map((g) => g.y),
];

/**
 * Puts back under a grate anyone whose top rose through its underside this
 * tick (`tops` from `actorTops` before anyone moved). Horizontal overlap is
 * the one a ceiling uses in the body step (2 px in from each end).
 */
export const stopUnderGrates = (
  state: SimulationState,
  tops: readonly number[]
): void => {
  const grates = state.level.platforms.filter(isGrate);
  const actors = [state.player, ...state.ghosts];
  actors.forEach((a, i) => {
    if (!a.alive) return;
    const before = tops[i] ?? a.y;
    for (const g of grates) {
      const under = g.y + g.height;
      if (a.x + ACTOR_W <= g.x + 2 || a.x >= g.x + g.width - 2) continue;
      if (before < under - 0.01 || a.y >= under) continue;
      a.y = under;
      a.onGround = false;
      if (a.vy < 0) {
        a.vy = 0;
        state.events.push(`grate-bump:${a.isGhost ? i - 1 : -1}:${g.id}`);
      }
    }
  });
};
