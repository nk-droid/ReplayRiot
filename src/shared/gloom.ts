import { brazierLit } from './fire';
import type { LevelDef } from './levels';
import type { ArrowKind, ShotState, SimulationState } from './simulation';

/**
 * Gloom zones and lantern crystals (`plans/mechanics/environment_objects.md`,
 * stage 104; API note `GLOOM_API.md`).
 *
 * Gloom is presentation: inside an active zone the client hides hazards and
 * enemies beyond the reach of a light. The simulation never reads a zone for
 * its own rules; other modules may call the queries here for theirs (stage
 * 110's blind shepherd seeks lit lights).
 *
 * Lantern crystals are world state: any bow arrow that strikes one stops
 * there and lights it for 6 s (a re-strike resets the 6 s). Lights are pure
 * functions of that state and of actor positions, so the runner, the echoes,
 * the solver and the server see the same lights on the same ticks.
 */

/** A dark region: hazards and enemies show only near a light (client). */
export type GloomZoneDef = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** On only while this gloom flag is set (`setGloomFlag`); else always. */
  activeWhen?: string;
};

/** A lantern crystal: an arrow lights it (6 s, 200 px). */
export type LanternDef = {
  id: string;
  /** The crystal's centre (art 20 × 30). */
  x: number;
  y: number;
  /** Arrow strike radius from the centre (default 14). */
  radius?: number;
  /** Light radius while lit (default 200). */
  lightRadius?: number;
  /** Ticks a strike keeps it lit (default 360). */
  litTicks?: number;
  /** Active (takes arrows, can be lit) only while this flag is set. */
  activeWhen?: string;
  /** Active only while any of these flags is set (boss phases). */
  activeInPhases?: string[];
  /** Read by boss modules (stage 110's tip crystal); ignored here. */
  flareDamage?: boolean;
};

export type LanternState = {
  /** Lit while `tick < litUntil` (0: never lit; -1: doused). */
  litUntil: number;
  /** The tick of its last strike (-1: never). */
  litTick: number;
  /** Who struck it last: `runner`, `echo-<i>` or a boss hook's name. */
  litBy: string;
};

export type GloomState = {
  lanterns: Record<string, LanternState>;
  /** Named switches for zones and lanterns (`activeWhen`, phases). */
  flags: Record<string, boolean>;
};

export type LightKind = 'actor' | 'lantern' | 'brazier';

export type LightSource = {
  kind: LightKind;
  id: string;
  x: number;
  y: number;
  radius: number;
};

export type LightOpts = {
  actors?: boolean;
  lanterns?: boolean;
  braziers?: boolean;
};

export const LANTERN_HIT_RADIUS = 14;
export const LANTERN_LIGHT_RADIUS = 200;
export const LANTERN_LIT_TICKS = 360;
/** Every live actor carries this much light. */
export const ACTOR_GLOW_RADIUS = 80;
export const BRAZIER_LIGHT_RADIUS = 120;

const ACTOR_HALF_W = 14;
const ACTOR_HALF_H = 19;

export const gloomZones = (level: LevelDef): GloomZoneDef[] =>
  level.gloom ?? [];

export const levelUsesGloom = (level: LevelDef): boolean =>
  (level.gloom?.length ?? 0) > 0 || (level.lanterns?.length ?? 0) > 0;

export const createGloomState = (level: LevelDef): GloomState | null => {
  if (!levelUsesGloom(level)) return null;
  const lanterns: Record<string, LanternState> = {};
  for (const def of level.lanterns ?? []) {
    lanterns[def.id] = { litUntil: 0, litTick: -1, litBy: '' };
  }
  return { lanterns, flags: {} };
};

export const gloomFlag = (state: SimulationState, name: string): boolean =>
  Boolean(state.gloom?.flags[name]);

export const gloomZoneActive = (
  state: SimulationState,
  zone: GloomZoneDef
): boolean => !zone.activeWhen || gloomFlag(state, zone.activeWhen);

/** Inside any active gloom zone. */
export const inGloom = (
  state: SimulationState,
  x: number,
  y: number
): boolean =>
  gloomZones(state.level).some(
    (z) =>
      gloomZoneActive(state, z) &&
      x >= z.x &&
      x <= z.x + z.w &&
      y >= z.y &&
      y <= z.y + z.h
  );

export const lanternActive = (
  state: SimulationState,
  def: LanternDef
): boolean => {
  if (def.activeWhen && !gloomFlag(state, def.activeWhen)) return false;
  if (
    def.activeInPhases &&
    !def.activeInPhases.some((p) => gloomFlag(state, p))
  )
    return false;
  return true;
};

const lanternDef = (
  state: SimulationState,
  id: string
): LanternDef | undefined => state.level.lanterns?.find((l) => l.id === id);

/** Ticks it stays lit (0 when dark or inactive). */
export const lanternTicksLeft = (
  state: SimulationState,
  id: string
): number => {
  const def = lanternDef(state, id);
  const st = state.gloom?.lanterns[id];
  if (!def || !st || !lanternActive(state, def)) return 0;
  return Math.max(0, st.litUntil - state.tick);
};

export const lanternLit = (state: SimulationState, id: string): boolean =>
  lanternTicksLeft(state, id) > 0;

export const litLanterns = (state: SimulationState): LanternDef[] =>
  (state.level.lanterns ?? []).filter((def) => lanternLit(state, def.id));

/** Every light this tick: actors' glows, lit lanterns, lit braziers. */
export const lightSources = (
  state: SimulationState,
  opts: LightOpts = {}
): LightSource[] => {
  const out: LightSource[] = [];
  if (opts.actors !== false) {
    const p = state.player;
    if (p.alive) {
      out.push({
        kind: 'actor',
        id: 'runner',
        x: p.x + ACTOR_HALF_W,
        y: p.y + ACTOR_HALF_H,
        radius: ACTOR_GLOW_RADIUS,
      });
    }
    state.ghosts.forEach((g, i) => {
      if (!g.alive) return;
      out.push({
        kind: 'actor',
        id: `echo-${i}`,
        x: g.x + ACTOR_HALF_W,
        y: g.y + ACTOR_HALF_H,
        radius: ACTOR_GLOW_RADIUS,
      });
    });
  }
  if (opts.lanterns !== false) {
    for (const def of litLanterns(state)) {
      out.push({
        kind: 'lantern',
        id: def.id,
        x: def.x,
        y: def.y,
        radius: def.lightRadius ?? LANTERN_LIGHT_RADIUS,
      });
    }
  }
  if (opts.braziers !== false) {
    for (const b of state.level.braziers ?? []) {
      if (!brazierLit(state, b)) continue;
      out.push({
        kind: 'brazier',
        id: b.id,
        x: b.x + b.w / 2,
        y: b.y + b.h / 2,
        radius: BRAZIER_LIGHT_RADIUS,
      });
    }
  }
  return out;
};

/** Inside any light's radius (grown by `pad`). */
export const isLit = (
  state: SimulationState,
  x: number,
  y: number,
  opts: LightOpts & { pad?: number } = {}
): boolean => {
  const pad = opts.pad ?? 0;
  return lightSources(state, opts).some((l) => {
    const r = l.radius + pad;
    return (x - l.x) ** 2 + (y - l.y) ** 2 <= r * r;
  });
};

/** What the client hides: in active gloom and beyond every light. */
export const hiddenAt = (
  state: SimulationState,
  x: number,
  y: number
): boolean => inGloom(state, x, y) && !isLit(state, x, y);

/** Lights a lantern (arrow or boss hook). False if unknown or inactive. */
export const lightLantern = (
  state: SimulationState,
  id: string,
  striker: string
): boolean => {
  const def = lanternDef(state, id);
  const st = state.gloom?.lanterns[id];
  if (!def || !st || !lanternActive(state, def)) return false;
  st.litUntil = state.tick + (def.litTicks ?? LANTERN_LIT_TICKS);
  st.litTick = state.tick;
  st.litBy = striker;
  state.events.push(`lantern-lit:${id}:${striker}`);
  return true;
};

/** Puts a lantern out now (`lantern-out:<id>` if it was lit). */
export const douseLantern = (state: SimulationState, id: string): void => {
  const st = state.gloom?.lanterns[id];
  if (!st || st.litUntil <= state.tick) return;
  st.litUntil = -1;
  state.events.push(`lantern-out:${id}`);
};

/** Sets or clears a gloom flag (zones' `activeWhen`, lanterns' phases). */
export const setGloomFlag = (
  state: SimulationState,
  name: string,
  on: boolean
): void => {
  const gloom = state.gloom;
  if (!gloom || Boolean(gloom.flags[name]) === on) return;
  if (on) gloom.flags[name] = true;
  else delete gloom.flags[name];
  // A lit lantern whose flag turns off goes out at once.
  for (const def of state.level.lanterns ?? []) {
    if (!lanternActive(state, def)) douseLantern(state, def.id);
  }
};

/**
 * An arrow's point within a lantern's radius: it lights the lantern, stops,
 * and drops beneath as a pickup. Inactive lanterns let arrows through.
 */
export const lanternShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  drop: (kind: ArrowKind, x: number, y: number) => void
): boolean => {
  if (!state.gloom) return false;
  for (const def of state.level.lanterns ?? []) {
    const r = def.radius ?? LANTERN_HIT_RADIUS;
    if ((x - def.x) ** 2 + (y - def.y) ** 2 > r * r) continue;
    if (!lanternActive(state, def)) continue;
    const striker = shot.owner < 0 ? 'runner' : `echo-${shot.owner}`;
    lightLantern(state, def.id, striker);
    drop(shot.kind, def.x, def.y + r);
    return true;
  }
  return false;
};

/** Once per tick: lanterns whose time is up go out (`lantern-out:<id>`). */
export const stepGloom = (state: SimulationState): void => {
  const gloom = state.gloom;
  if (!gloom) return;
  for (const def of state.level.lanterns ?? []) {
    const st = gloom.lanterns[def.id];
    if (st && st.litUntil > 0 && st.litUntil === state.tick) {
      state.events.push(`lantern-out:${def.id}`);
    }
  }
};
