import { BAT_STEP_HEIGHT, BAT_STEP_WIDTH } from './bats';
import { SHOCK_STUN_TICKS, arcNodeLive } from './belfry';
import { removeSentinel } from './enemyChain';
import type { WaterDef } from './levels';
import { MITE_HEIGHT, MITE_WIDTH } from './mites';
import type {
  ActorState,
  CloneFate,
  FailCause,
  SimulationState,
} from './simulation';
import { boxTouchesWater, waterSurfaceY } from './water';

/**
 * Electrified water (stage 84, `plans/campaign/stages/stage_084.md`,
 * `environment_objects.md` water row): a water volume with
 * `lethal: 'electric'` swims like any water (`water.ts`), but while the arc
 * node named in `chargedBy` is live (`arcNodeLive`, `belfry.ts`: its switch
 * on and none of its `cutBySwitchIds` held) the water is live:
 *
 * - the runner touching it dies, and an echo touching it shatters: the
 *   same box test for both (recording = replay);
 * - Light enemies are destroyed: a tick mite is removed from the run, and a
 *   chime bat fizzes out for good (it never re-forms);
 * - Medium enemies (sentinels, gear hounds) sleep while they touch it and
 *   2 s after, like a live chain;
 * - crates (floating wood, sunk iron), statues and chains are unaffected.
 *
 * Dead water (the node cut) is plain water. Whoever is in it when it
 * relights dies on that tick, so releasing a cut plate is a deadline.
 *
 * daily-053: with `liveFromY` (a storm cable's tip over the water) the
 * charge only reaches the water once its surface has risen to that y, so a
 * tide or a rise turns it live at a known moment.
 *
 * "Touching" is any part of the body below the volume's live surface
 * (`boxTouchesWater`). It runs once a tick after plates, levers and bats
 * have stepped, so the water goes live on the very tick a cut plate is
 * released. Everything here is a pure function of the run's state.
 */

const ACTOR_W = 28;
const ACTOR_H = 38;

/** Whether a water volume is electric (live or not). */
export const isElectricWater = (w: WaterDef): boolean =>
  w.lethal === 'electric';

/**
 * daily-056 (`WaterDef.nodeLine`): whether the surface is at or above its
 * node (true for any other volume).
 */
export const waterCoversNode = (
  state: SimulationState,
  w: WaterDef
): boolean => {
  if (!w.nodeLine || w.chargedBy === undefined) return true;
  const node = (state.level.arcNodes ?? []).find((n) => n.id === w.chargedBy);
  const surface = waterSurfaceY(state, w.id);
  return node !== undefined && surface !== null && surface <= node.y;
};

// daily-053: a storm cable's tip (`WaterDef.liveFromY`).
/**
 * Whether the surface has risen to the cable tip (y ≤ `liveFromY`): the
 * charge reaches the water only then. Always true without a tip.
 */
export const waterReachesTip = (
  state: SimulationState,
  w: WaterDef
): boolean => {
  if (w.liveFromY === undefined) return true;
  const y = waterSurfaceY(state, w.id);
  return y !== null && y <= w.liveFromY;
};

/** Whether an electric volume is live now (no `chargedBy`: always). */
export const waterLive = (state: SimulationState, w: WaterDef): boolean =>
  isElectricWater(w) &&
  (w.chargedBy === undefined || arcNodeLive(state, w.chargedBy)) &&
  waterCoversNode(state, w) &&
  waterReachesTip(state, w);

/** The first live volume a box touches (any part below its surface). */
export const liveWaterTouching = (
  state: SimulationState,
  x: number,
  y: number,
  w: number,
  h: number
): WaterDef | null =>
  (state.level.water ?? []).find(
    (def) => waterLive(state, def) && boxTouchesWater(state, def, x, y, w, h)
  ) ?? null;

export type ElectricWaterContext = {
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
};

/** Whether this chamber has any electric water (the step is skipped without). */
export const hasElectricWater = (state: SimulationState): boolean =>
  (state.level.water ?? []).some(isElectricWater);

/** Live water takes its toll this tick (see the module note). */
export const stepElectricWater = (
  state: SimulationState,
  ctx: ElectricWaterContext
): void => {
  const live = (state.level.water ?? []).filter((w) => waterLive(state, w));
  if (live.length === 0) return;
  const touching = (x: number, y: number, w: number, h: number): string =>
    live.find((def) => boxTouchesWater(state, def, x, y, w, h))?.id ?? '';

  // Echoes first, then you: the same rule for both.
  for (const g of state.ghosts) {
    if (!g.alive) continue;
    const id = touching(g.x, g.y, ACTOR_W, ACTOR_H);
    if (!id) continue;
    ctx.endClone(g, 'shattered');
    if (!g.alive) state.events.push(`clone-shocked:${g.ghostIndex}:${id}`);
  }
  const p = state.player;
  if (p.alive && touching(p.x, p.y, ACTOR_W, ACTOR_H)) {
    ctx.failRun('arc', 'Electrocuted in live water!');
    if (state.status !== 'running') return;
  }

  // Light enemies fizz.
  if (state.mites.length > 0) {
    const kept = state.mites.filter((m) => {
      const id = touching(
        m.x - MITE_WIDTH / 2,
        m.y - MITE_HEIGHT,
        MITE_WIDTH,
        MITE_HEIGHT
      );
      if (id) state.events.push(`mite-destroyed:${m.id}:water`);
      return !id;
    });
    if (kept.length !== state.mites.length) state.mites = kept;
  }
  for (const b of state.bats) {
    if (b.destroyed || b.mode === 'gone') continue;
    const id = touching(
      b.x - BAT_STEP_WIDTH / 2,
      b.y - BAT_STEP_HEIGHT / 2,
      BAT_STEP_WIDTH,
      BAT_STEP_HEIGHT
    );
    if (!id) continue;
    b.mode = 'gone';
    b.destroyed = true;
    b.vy = 0;
    state.events.push(`bat-destroyed:${b.id}:water`);
  }

  // daily-052: water that fries Medium enemies takes them first.
  fryMediumEnemies(state, live);

  // Medium enemies sleep while they touch it, and 2 s after.
  for (const sen of state.sentinels) {
    if (sen.leap) continue;
    const r = sen.radius;
    if (!touching(sen.x - r, sen.y - r, 2 * r, 2 * r)) continue;
    if (sen.stunTicks <= 0) state.events.push(`sentinel-stunned:${sen.id}`);
    sen.stunTicks = Math.max(sen.stunTicks, SHOCK_STUN_TICKS);
    sen.vx = 0;
    sen.alerted = false;
  }
};

// ---------------------------------------------------------------------------
// daily-052: a canal that fries Medium enemies
// ---------------------------------------------------------------------------

/**
 * daily-052 (`WaterDef.killsMedium`): while live, such a volume destroys a
 * Medium enemy (a gear hound or sentinel) touching it, as it fizzes a Light
 * one, instead of putting it to sleep. A hound charging off a quay into it
 * sparks out for good (`sentinel-fried:<id>:<x>:<y>`, then
 * `sentinel-destroyed:<id>:water`); one that lands in it dead lives on.
 */
const fryMediumEnemies = (
  state: SimulationState,
  live: readonly WaterDef[]
): void => {
  const fryers = live.filter((w) => w.killsMedium);
  if (fryers.length === 0) return;
  const worldH = Math.max(540, state.level.height ?? 540);
  for (const sen of state.sentinels) {
    if (sen.leap || sen.chained?.gone) continue;
    const r = sen.radius;
    const hit = fryers.some((w) =>
      boxTouchesWater(state, w, sen.x - r, sen.y - r, 2 * r, 2 * r)
    );
    if (!hit) continue;
    state.events.push(
      `sentinel-fried:${sen.id}:${Math.round(sen.x)}:${Math.round(sen.y)}`
    );
    removeSentinel(state, sen, worldH, 'water');
  }
};
