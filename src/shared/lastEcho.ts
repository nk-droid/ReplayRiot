import { INPUT_MOVE_MASK, INPUT_NONE, INPUT_RIGHT } from './api';
import type { BellDef } from './levels';
import type {
  ActorState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 150 · The Last Echo. Every rule is a pure function of the phase tick
 * (`state.tick`, which restarts with each phase) and of actor positions, so
 * the server can verify a clear by replaying it. Spec:
 * plans/campaign/stages/stage_150.md and plans/campaign/bosses/the-last-echo.md.
 */

/** The three phases, as the boss bar names them. */
export const LAST_ECHO_PHASE_NAMES = [
  'What You Kept',
  'What You Threw Away',
  'The Last Echo',
] as const;

/** One line per phase for its title card: what the phase asks of you. */
export const LAST_ECHO_PHASE_RULES = [
  'It copies your echoes two seconds behind. Let the Grasp lock onto an echo, slip away, and it crushes the copy.',
  'The Undertow corrupts your echo and a hand seizes it. Purify it in the grip to burn the hand.',
  'One echo, and your last thrown-away run hunts you. Free your echo so it reaches the core while it breathes.',
] as const;

/** Seals each phase must break (12 in all). */
export const LAST_ECHO_PHASE_SEALS = 4;

/** The hourglass in the colossus's chest (phases 1 and 2), level with the high ledges. */
export const HOURGLASS = { x: 960, y: 305, r: 34 } as const;
/** The glass floor of the Hall of the Overwritten (phases 1 and 2). */
export const HALL_FLOOR_Y = 480;
export const HALL_FLOOR_ID = 'le-floor';
/** The plinths flanking the colossus; its hands rest on them palm up (phase 2). */
export const PALMS = [
  { id: 'pl-l', hand: -1 as const, x: 660, y: 420, width: 120, height: 60 },
  { id: 'pl-r', hand: 1 as const, x: 1140, y: 420, width: 120, height: 60 },
];
/** The kneeling core on the isle (phase 3). */
export const CORE = { x: 960, y: 860, touchR: 30, repelR: 120 } as const;

/** Clones replayed by counterfeits trail them by this many ticks. */
export const COUNTERFEIT_DELAY = 120;
export const GRASP = {
  firstTelegraph: 250,
  every: 310,
  telegraph: 45,
  zoneHalfWidth: 60,
  zoneHeight: 200,
  takeOpen: 120,
  crushOpen: 150,
} as const;
export const SCARF_LASH = {
  firstAt: [150, 330] as const,
  every: 300,
  telegraph: 36,
} as const;
export const UNDERTOW = [
  null,
  {
    firstAt: 200,
    every: 220,
    telegraph: 45,
    wheel: ['loop', 'feral', 'mirror', 'stall'] as Strain[],
  },
  {
    firstAt: 180,
    every: 480,
    telegraph: 45,
    wheel: ['stall', 'loop', 'mirror', 'feral'] as Strain[],
  },
] as const;
export const PALM_GRIP_TICKS = 90;
export const PALM_ABSORB_OPEN = 120;
export const PALM_BURN_OPEN = 150;
export const CORE_BREATH = { firstAt: 300, every: 480, ticks: 90 } as const;
/** The core pulses this long before a breath closes (presentation). */
export const CORE_WARN_TICKS = 36;
export const CORE_SHOVE = 80;
export const CORE_SHOVE_TICKS = 24;
/** The shade starts walking this long after the phase begins. */
export const SHADE_DELAY = 120;
/**
 * Before you discard anything, the shade is the First Echo: the stage 1
 * recording (walk right 70 ticks, then stand). It walks off the shore.
 */
export const FIRST_ECHO_INPUTS: number[] = Array.from(
  { length: 70 },
  () => INPUT_RIGHT
);

export type Grip = { ghost: number; hand: -1 | 1; until: number };

export type GraspState = {
  slamAt: number;
  targetX: number;
  side: -1 | 1;
  target: number;
};

export type UndertowState = { at: number; target: number; strain: Strain };

export type LastEchoState = {
  phase: number;
  /** Seals broken in this phase. */
  sealsBroken: number;
  /** The hourglass is open (shootable) until this tick, worth `seals`. */
  hourglassOpenUntil: number;
  hourglassSeals: number;
  counterfeits: ActorState[];
  grasp: GraspState | null;
  wheel: number;
  undertow: UndertowState | null;
  grips: Grip[];
  shade: ActorState | null;
  shadeInputs: number[];
  purified: boolean;
};

/** What the engine lends the boss each tick (avoids a module cycle). */
export type LastEchoCtx = {
  actorWidth: number;
  actorHeight: number;
  stepActor: (actor: ActorState, input: number) => void;
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (ghostIndex: number, strain: Strain) => void;
};

export const createLastEchoState = (
  phase: number,
  counterfeits: ActorState[],
  shade: ActorState | null,
  shadeInputs: number[]
): LastEchoState => ({
  phase,
  sealsBroken: 0,
  hourglassOpenUntil: -1,
  hourglassSeals: 0,
  counterfeits,
  grasp: null,
  wheel: 0,
  undertow: null,
  grips: [],
  shade,
  shadeInputs,
  purified: false,
});

/** Ticks since the cycle's first beat, or -1 before it. */
const cycleIndex = (tick: number, first: number, every: number): number =>
  tick < first || (tick - first) % every !== 0 ? -1 : (tick - first) / every;

/** True on the tick a scarf lash sweeps the floor (phases 1 and 2). */
export const scarfLashAt = (phase: number, tick: number): boolean => {
  const first = SCARF_LASH.firstAt[phase as 0 | 1];
  return first !== undefined && cycleIndex(tick, first, SCARF_LASH.every) >= 0;
};

/** Ticks until the next scarf lash (presentation: telegraph). */
export const ticksToScarfLash = (phase: number, tick: number): number => {
  const first = SCARF_LASH.firstAt[phase as 0 | 1];
  if (first === undefined) return Infinity;
  if (tick <= first) return first - tick;
  const since = (tick - first) % SCARF_LASH.every;
  return since === 0 ? 0 : SCARF_LASH.every - since;
};

/** Whether the core breathes (lets a clean echo touch it) on this tick. */
export const coreBreathing = (tick: number): boolean =>
  tick >= CORE_BREATH.firstAt &&
  (tick - CORE_BREATH.firstAt) % CORE_BREATH.every < CORE_BREATH.ticks;

/** Ticks until the next breath opens (presentation). */
export const ticksToCoreBreath = (tick: number): number => {
  if (coreBreathing(tick)) return 0;
  if (tick < CORE_BREATH.firstAt) return CORE_BREATH.firstAt - tick;
  const since = (tick - CORE_BREATH.firstAt) % CORE_BREATH.every;
  return CORE_BREATH.every - since;
};

export const hourglassOpen = (le: LastEchoState, tick: number): boolean =>
  tick < le.hourglassOpenUntil;

export const isGhostGripped = (state: SimulationState, idx: number): boolean =>
  Boolean(state.lastEcho?.grips.some((g) => g.ghost === idx));

/** The strain the next Undertow will bring (presentation). */
export const nextUndertowStrain = (le: LastEchoState): Strain | null => {
  const cfg = UNDERTOW[le.phase];
  if (!cfg) return null;
  return cfg.wheel[le.wheel % cfg.wheel.length] ?? null;
};

const centerOf = (
  a: ActorState,
  ctx: Pick<LastEchoCtx, 'actorWidth' | 'actorHeight'>
): { x: number; y: number } => ({
  x: a.x + ctx.actorWidth / 2,
  y: a.y + ctx.actorHeight / 2,
});

const boxesOverlap = (
  a: ActorState,
  b: ActorState,
  ctx: Pick<LastEchoCtx, 'actorWidth' | 'actorHeight'>,
  inset = 4
): boolean =>
  a.x + ctx.actorWidth - inset > b.x + inset &&
  a.x + inset < b.x + ctx.actorWidth - inset &&
  a.y + ctx.actorHeight - inset > b.y + inset &&
  a.y + inset < b.y + ctx.actorHeight - inset;

const openHourglass = (
  state: SimulationState,
  le: LastEchoState,
  ticks: number,
  seals: number,
  why: string
): void => {
  le.hourglassOpenUntil = state.tick + ticks;
  le.hourglassSeals = seals;
  state.events.push(`hourglass-open:${why}:${seals}`);
};

const breakSeals = (
  state: SimulationState,
  le: LastEchoState,
  seals: number
): void => {
  le.sealsBroken += seals;
  state.events.push(`seal-broken:${le.sealsBroken}`);
  if (le.sealsBroken >= LAST_ECHO_PHASE_SEALS && state.status === 'running') {
    state.status = 'escaped';
    state.events.push(`phase-cleared:${le.phase}`);
    state.events.push('level-escaped');
  }
};

/**
 * An arrow on the boss. Returns true when the boss stopped it (the
 * hourglass, open or armoured, or a counterfeit hit by Resonance).
 */
export const lastEchoShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number,
  ctx: Pick<LastEchoCtx, 'actorWidth' | 'actorHeight'>
): boolean => {
  const le = state.lastEcho;
  if (!le) return false;
  if (le.phase < 2) {
    const dx = x - HOURGLASS.x;
    const dy = y - HOURGLASS.y;
    if (dx * dx + dy * dy <= HOURGLASS.r * HOURGLASS.r) {
      if (hourglassOpen(le, state.tick)) {
        const seals = le.hourglassSeals;
        le.hourglassOpenUntil = state.tick;
        state.events.push(`hourglass-hit:${shot.owner}`);
        breakSeals(state, le, seals);
      } else {
        state.events.push('hourglass-armored');
      }
      return true;
    }
  }
  if (shot.kind === 'resonance') {
    for (const cf of le.counterfeits) {
      if (!cf.alive || state.tick < COUNTERFEIT_DELAY) continue;
      if (
        x > cf.x &&
        x < cf.x + ctx.actorWidth &&
        y > cf.y &&
        y < cf.y + ctx.actorHeight
      ) {
        cf.alive = false;
        state.events.push(`counterfeit-dissolved:${cf.ghostIndex}`);
        return true;
      }
    }
  }
  return false;
};

/** A bell's peal also dissolves counterfeits within its radius. */
export const lastEchoBellRing = (
  state: SimulationState,
  bell: BellDef,
  ctx: Pick<LastEchoCtx, 'actorWidth' | 'actorHeight'>
): void => {
  const le = state.lastEcho;
  if (!le) return;
  for (const cf of le.counterfeits) {
    if (!cf.alive || state.tick < COUNTERFEIT_DELAY) continue;
    const c = centerOf(cf, ctx);
    const dx = c.x - bell.x;
    const dy = c.y - bell.y;
    if (dx * dx + dy * dy <= bell.radius * bell.radius) {
      cf.alive = false;
      state.events.push(`counterfeit-dissolved:${cf.ghostIndex}`);
    }
  }
};

/**
 * A clone was purified. Inside a palm's grip the clean memory burns the
 * hand: the grip lets go and the hourglass opens wide (the phase 2 Break).
 */
export const lastEchoOnPurify = (state: SimulationState, idx: number): void => {
  const le = state.lastEcho;
  if (!le) return;
  const grip = le.grips.find((g) => g.ghost === idx);
  if (!grip) return;
  le.grips = le.grips.filter((g) => g !== grip);
  state.events.push(`palm-burn:${idx}:${grip.hand}`);
  openHourglass(state, le, PALM_BURN_OPEN, 2, 'burn');
};

const stepCounterfeits = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  const runTick = state.tick - COUNTERFEIT_DELAY;
  if (runTick < 0) return;
  for (const cf of le.counterfeits) {
    if (!cf.alive) continue;
    const run = state.ghostRuns[cf.ghostIndex];
    const input =
      run && runTick < run.inputs.length
        ? (run.inputs[runTick] ?? INPUT_NONE) & INPUT_MOVE_MASK
        : INPUT_NONE;
    cf.prevX = cf.x;
    ctx.stepActor(cf, input);
    if (state.player.alive && boxesOverlap(cf, state.player, ctx)) {
      ctx.failRun('counterfeit', 'Touched by your own counterfeit!');
      // Unless an Aegis took it: then the other counterfeits still move.
      if (state.status !== 'running') return;
    }
  }
};

const stepGrasp = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  if (cycleIndex(state.tick, GRASP.firstTelegraph, GRASP.every) >= 0) {
    // Lock onto the clone nearest the hourglass (ties go to the older slot).
    let best = -1;
    let bestD = Infinity;
    state.ghosts.forEach((g, i) => {
      if (!g.alive) return;
      const c = centerOf(g, ctx);
      const dx = c.x - HOURGLASS.x;
      const dy = c.y - HOURGLASS.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    const target = best >= 0 ? state.ghosts[best] : undefined;
    if (target) {
      const tx = centerOf(target, ctx).x;
      le.grasp = {
        slamAt: state.tick + GRASP.telegraph,
        targetX: tx,
        side: tx < HOURGLASS.x ? -1 : 1,
        target: best,
      };
      state.events.push(`grasp-telegraph:${best}:${Math.round(tx)}`);
    }
  }

  const grasp = le.grasp;
  if (!grasp || state.tick !== grasp.slamAt) return;
  le.grasp = null;
  const zoneL = grasp.targetX - GRASP.zoneHalfWidth;
  const zoneR = grasp.targetX + GRASP.zoneHalfWidth;
  const zoneT = HALL_FLOOR_Y - GRASP.zoneHeight;
  const inZone = (a: ActorState): boolean =>
    a.x + ctx.actorWidth > zoneL &&
    a.x < zoneR &&
    a.y + ctx.actorHeight > zoneT &&
    a.y < HALL_FLOOR_Y;
  state.events.push(`grasp-slam:${Math.round(grasp.targetX)}`);

  const taken = state.ghosts.find((g) => g.alive && inZone(g));
  if (taken) {
    ctx.endClone(taken, 'absorbed');
    // An Aegis took it (as it took it for you): nothing is taken.
    if (!taken.alive) {
      state.events.push(`grasp-take:${taken.ghostIndex}`);
      openHourglass(state, le, GRASP.takeOpen, 1, 'take');
    }
  } else {
    const crushed = le.counterfeits.find((cf) => cf.alive && inZone(cf));
    if (crushed) {
      crushed.alive = false;
      state.events.push(`grasp-crush:${crushed.ghostIndex}`);
      openHourglass(state, le, GRASP.crushOpen, 2, 'crush');
    }
  }
  if (state.player.alive && inZone(state.player)) {
    ctx.failRun('grasp', 'Caught in the Grasp!');
  }
};

const stepScarfLash = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  if (!scarfLashAt(le.phase, state.tick)) return;
  state.events.push('scarf-lash');
  const onFloor = (a: ActorState): boolean =>
    a.alive && a.onGround && a.groundId === HALL_FLOOR_ID;
  for (const g of state.ghosts) {
    if (
      onFloor(g) &&
      g.strain !== 'stall' &&
      !isGhostGripped(state, g.ghostIndex)
    ) {
      ctx.endClone(g, 'shot');
      if (!g.alive) state.events.push(`clone-lashed:${g.ghostIndex}`);
    }
  }
  if (onFloor(state.player)) {
    ctx.failRun('scarf', 'Swept by the scarf. Jump it!');
  }
};

const stepUndertow = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  const cfg = UNDERTOW[le.phase];
  if (!cfg) return;
  const strain = cfg.wheel[le.wheel % cfg.wheel.length] ?? 'stall';
  if (cycleIndex(state.tick + cfg.telegraph, cfg.firstAt, cfg.every) >= 0) {
    // Phase 2: the newest clean clone. Phase 3: the one clone.
    let target = -1;
    for (let i = state.ghosts.length - 1; i >= 0; i -= 1) {
      const g = state.ghosts[i]!;
      if (g.alive && g.strain === 'none' && !isGhostGripped(state, i)) {
        target = i;
        break;
      }
    }
    le.undertow = { at: state.tick + cfg.telegraph, target, strain };
    state.events.push(`undertow-telegraph:${target}:${strain}`);
  }
  if (cycleIndex(state.tick, cfg.firstAt, cfg.every) < 0) return;
  const pending = le.undertow;
  le.undertow = null;
  if (pending && pending.target >= 0) {
    const g = state.ghosts[pending.target];
    if (g?.alive && g.strain === 'none') {
      ctx.fracture(pending.target, pending.strain);
      state.events.push(`undertow:${pending.target}:${pending.strain}`);
    }
  }
  le.wheel += 1;
};

const stepPalms = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  // A corrupted clone on (or walking into) a palm is gripped.
  state.ghosts.forEach((g, i) => {
    if (!g.alive || g.strain === 'none' || isGhostGripped(state, i)) return;
    for (const palm of PALMS) {
      const onIt = g.groundId === palm.id;
      // Walking into the hand counts: stopping flush against the plinth's
      // side touches it.
      const into =
        g.x + ctx.actorWidth >= palm.x - 1 &&
        g.x <= palm.x + palm.width + 1 &&
        g.y + ctx.actorHeight > palm.y - 2 &&
        g.y < palm.y + palm.height;
      if (onIt || into) {
        le.grips.push({
          ghost: i,
          hand: palm.hand,
          until: state.tick + PALM_GRIP_TICKS,
        });
        g.vx = 0;
        state.events.push(`palm-grip:${i}:${palm.hand}`);
        break;
      }
    }
  });
  // A grip that runs out swallows the clone.
  const done = le.grips.filter((grip) => state.tick >= grip.until);
  for (const grip of done) {
    le.grips = le.grips.filter((g) => g !== grip);
    const g = state.ghosts[grip.ghost];
    if (!g?.alive) continue;
    ctx.endClone(g, 'absorbed');
    state.events.push(`palm-absorb:${grip.ghost}:${grip.hand}`);
    openHourglass(state, le, PALM_ABSORB_OPEN, 1, 'absorb');
  }
};

const stepCore = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  const breathing = coreBreathing(state.tick);
  const distTo = (a: ActorState): number => {
    const c = centerOf(a, ctx);
    const dx = c.x - CORE.x;
    const dy = c.y - CORE.y;
    return Math.sqrt(dx * dx + dy * dy);
  };
  // Touch: a clean clone in a breath purifies the core; a corrupted one is swallowed.
  for (const g of state.ghosts) {
    if (!g.alive || distTo(g) > CORE.touchR) continue;
    if (g.strain !== 'none') {
      ctx.endClone(g, 'absorbed');
      state.events.push(`core-absorb:${g.ghostIndex}`);
    } else if (breathing && !le.purified) {
      le.purified = true;
      state.events.push(`core-purified:${g.ghostIndex}`);
      breakSeals(state, le, LAST_ECHO_PHASE_SEALS);
      return;
    }
  }
  // Repel: outside a breath, a clean body that comes within repelR is
  // thrown back at once (mid-jump over the gap, that's the sea).
  const repel = (a: ActorState): void => {
    if (!a.alive || (a.isGhost && a.strain !== 'none') || a.knockTicks > 0) {
      return;
    }
    if (breathing || distTo(a) >= CORE.repelR) return;
    // Thrown CORE_SHOVE px over CORE_SHOVE_TICKS with a low arc, no control.
    const dir = centerOf(a, ctx).x < CORE.x ? -1 : 1;
    a.knockTicks = CORE_SHOVE_TICKS;
    a.knockVx = (dir * CORE_SHOVE * 60) / CORE_SHOVE_TICKS;
    a.vy = Math.min(a.vy, -260);
    a.onGround = false;
    state.events.push(`core-shove:${a.isGhost ? a.ghostIndex : -1}`);
  };
  for (const g of state.ghosts) repel(g);
  repel(state.player);
};

const stepShade = (
  state: SimulationState,
  le: LastEchoState,
  ctx: LastEchoCtx
): void => {
  const shade = le.shade;
  if (!shade?.alive) return;
  const runTick = state.tick - SHADE_DELAY;
  if (runTick < 0) return;
  const input =
    runTick < le.shadeInputs.length
      ? (le.shadeInputs[runTick] ?? INPUT_NONE) & INPUT_MOVE_MASK
      : INPUT_NONE;
  shade.prevX = shade.x;
  ctx.stepActor(shade, input);
  // It rejoins the core if it reaches the isle.
  if (shade.groundId === 'isle') {
    shade.alive = false;
    state.events.push('shade-home');
    return;
  }
  if (state.player.alive && boxesOverlap(shade, state.player, ctx)) {
    ctx.failRun('shade', 'Caught by your last discarded run!');
  }
};

/** The boss's turn, after every body has moved this tick. */
export const stepLastEcho = (
  state: SimulationState,
  ctx: LastEchoCtx
): void => {
  const le = state.lastEcho;
  if (!le || state.status !== 'running') return;
  if (le.phase === 0) {
    stepCounterfeits(state, le, ctx);
    if (state.status !== 'running') return;
    stepGrasp(state, le, ctx);
    if (state.status !== 'running') return;
    stepScarfLash(state, le, ctx);
  } else if (le.phase === 1) {
    stepUndertow(state, le, ctx);
    stepPalms(state, le, ctx);
    if (state.status !== 'running') return;
    stepScarfLash(state, le, ctx);
  } else {
    stepUndertow(state, le, ctx);
    stepShade(state, le, ctx);
    if (state.status !== 'running') return;
    stepCore(state, le, ctx);
  }
};
