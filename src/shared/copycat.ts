import type { PlatformDef, Point } from './levels';
import type {
  ActorState,
  CloneFate,
  CrateState,
  FailCause,
  SimulationState,
} from './simulation';

/**
 * Stage 8 · The Copycat Automaton. A mannequin with a mirror for a face
 * stands across the Mirror Fence and walks to the reflection of its leader
 * (`1440 − leaderX`). You win by walking it into its own gear hatches. Every
 * rule is a pure function of the phase tick (`state.tick`, which restarts
 * with each phase), actor positions and a 60-tick position history, so the
 * server can verify a clear by replaying it. Spec:
 * plans/campaign/bosses/copycat-automaton.md and stages/stage_008.md.
 */

/** The three phases, as the boss bar names them. */
export const COPYCAT_PHASE_NAMES = [
  'Reflection',
  'Nearest Leads',
  'One Second Behind',
] as const;

/** One line per phase for its title card: what the phase asks of you. */
export const COPYCAT_PHASE_RULES = [
  'It copies only you: echoes are invisible to its mirror. An echo holds the plate while you lead it into the open hatch.',
  'It copies whoever stands nearest the fence. Make an echo its leader and walk it into both hatches.',
  'The fence is gone. It copies whoever is nearest, one second late, and its touch kills. Open the hatch where your lure was.',
] as const;

/** Seals each phase breaks (8 in all): every takedown is worth 2. */
export const COPYCAT_PHASE_SEALS = [2, 4, 2] as const;
export const COPYCAT_TOTAL_SEALS = 8;
export const SEALS_PER_TAKEDOWN = 2;

/** Seals broken in the phases before this one. */
export const copycatSealsBefore = (phase: number): number =>
  COPYCAT_PHASE_SEALS.slice(0, phase).reduce((n, s) => n + s, 0);

/** The mirror axis is x 720: the reflection of x is `MIRROR_SUM − x`. */
export const MIRROR_AXIS = 720;
const MIRROR_SUM = MIRROR_AXIS * 2;

/** The Automaton's body (centre x, feet y) and how it moves. */
export const COPYCAT = {
  /** Its walk: up to this many px per tick toward the mirror target. */
  speed: 3.92,
  jumpVy: -495,
  halfWidth: 18,
  height: 96,
  /** Where it starts and re-emerges: its cog-hatch, mirror of the spawn. */
  cogX: 1386,
  floorY: 420,
  /** The arena's walls: the floor runs from x 25 to x 1415. */
  minX: 25 + 18,
  maxX: 1415 - 18,
  /** From the drop until the brass crash (the seals break then). */
  fallTicks: 30,
  /** From the drop until it climbs out of its cog… */
  downTicks: 150,
  /** …and how long it is intangible and inactive while it climbs. */
  emergeTicks: 30,
  /** Phase 3 reads every actor this many ticks late. */
  delayTicks: 60,
} as const;

/** The Afterimage: a magenta double cast through the fence (phases 1–2). */
export const AFTERIMAGE = {
  telegraph: 48,
  active: 24,
  halfWidth: 18,
  height: 96,
  /** Doubles land every this many ticks (0: none), the first at that tick. */
  every: [360, 300, 0] as readonly number[],
} as const;

/** The plates on the runner's side. */
export const PLATE_A = 'p-a';
export const PLATE_B = 'p-b';

/**
 * The gear hatches: `bridge` trapdoors wired (`controlledBySwitchId`) to
 * their plate, retracting while it is held. A hatch is live only in the
 * phases listed here and until it takes the Automaton (then it is welded
 * shut); otherwise the boss holds it shut (`copycatSolid`).
 */
export type CopycatHatch = {
  id: string;
  x: number;
  width: number;
  plate: string;
  /** Phases (0–2) in which the plate opens it. */
  phases: readonly number[];
};

export const COPYCAT_HATCHES: readonly CopycatHatch[] = [
  // Under the fence's plinth: the Great Hatch (phase 3).
  { id: 'cc-hatch-great', x: 660, width: 120, plate: PLATE_A, phases: [2] },
  { id: 'cc-hatch-w', x: 800, width: 120, plate: PLATE_A, phases: [1] },
  { id: 'cc-hatch-m', x: 1000, width: 120, plate: PLATE_A, phases: [0] },
  { id: 'cc-hatch-e', x: 1160, width: 120, plate: PLATE_B, phases: [1] },
];

/** The Mirror Fence: a stone-and-glass wall that sinks for phase 3. */
export const MIRROR_FENCE = {
  id: 'cc-fence',
  x: 700,
  width: 40,
  height: 420,
} as const;

/** Crates that exist only in some phases (the crate is phase 2's third weight). */
export const COPYCAT_PHASE_CRATES: Record<string, readonly number[]> = {
  'cc-crate': [1],
};

/** Platforms the copycat renderer draws itself (hatches and the fence). */
export const COPYCAT_PROP_IDS: ReadonlySet<string> = new Set([
  MIRROR_FENCE.id,
  ...COPYCAT_HATCHES.map((h) => h.id),
]);

/** The plate wired to a hatch in a phase (null: unwired, solid floor). */
export const hatchWire = (phase: number, hatch: CopycatHatch): string | null =>
  hatch.phases.includes(phase) ? hatch.plate : null;

export type CopycatMode =
  'active' | 'falling' | 'down' | 'emerging' | 'defeated';

export type Afterimage = {
  /** Centre x of the double on the runner's floor. */
  x: number;
  telegraphAt: number;
  strikeAt: number;
  endAt: number;
};

/** One actor's centre and whether it started a jump, on one tick. */
type Trace = { x: number; y: number; jump: boolean };

export type CopycatState = {
  phase: number;
  /** Body centre x and feet y. */
  x: number;
  y: number;
  vy: number;
  onGround: boolean;
  facing: -1 | 1;
  mode: CopycatMode;
  /** Tick the current fall began (falling, down, emerging). */
  fellAt: number;
  /** Tick it started climbing out of its cog (emerging). */
  emergedAt: number;
  /** The hatch it fell through last ('' if none). */
  fallHatch: string;
  /** Seals broken in this phase. */
  sealsBroken: number;
  /** Hatches that already took it this phase (welded shut). */
  welded: string[];
  /** Hatches open (retracted) since the end of last tick. */
  open: string[];
  /** Who it copies: -1 you, a clone index, or -2 nobody. */
  leader: number;
  /** Where it is heading (the mirror of its leader). */
  targetX: number;
  afterimage: Afterimage | null;
  /** Vertical speed of every actor (you, then clones) last tick. */
  prevVy: number[];
  /** Each actor's centre over the last 60 ticks (a ring indexed by tick). */
  history: Trace[][];
};

/** What the engine lends the boss each tick (avoids a module cycle). */
export type CopycatCtx = {
  actorWidth: number;
  actorHeight: number;
  gravity: number;
  maxFallSpeed: number;
  /** Platforms solid this tick (hatches as they were at the end of last tick). */
  solidPlatforms: readonly PlatformDef[];
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
};

/**
 * A fresh phase: the Automaton at its cog, every hatch shut, and crates that
 * don't belong to the phase removed.
 */
export const createCopycatState = (
  phase: number,
  spawn: Point,
  actorWidth: number,
  actorHeight: number,
  actorCount: number,
  crates: CrateState[]
): CopycatState => {
  for (let i = crates.length - 1; i >= 0; i -= 1) {
    const only = COPYCAT_PHASE_CRATES[crates[i]!.id];
    if (only && !only.includes(phase)) crates.splice(i, 1);
  }
  const start: Trace = {
    x: spawn.x + actorWidth / 2,
    y: spawn.y + actorHeight / 2,
    jump: false,
  };
  return {
    phase,
    x: COPYCAT.cogX,
    y: COPYCAT.floorY,
    vy: 0,
    onGround: true,
    facing: -1,
    mode: 'active',
    fellAt: -1,
    emergedAt: -1,
    fallHatch: '',
    sealsBroken: 0,
    welded: [],
    open: [],
    leader: -1,
    targetX: COPYCAT.cogX,
    afterimage: null,
    prevVy: Array.from({ length: actorCount }, () => 0),
    history: Array.from({ length: actorCount }, () =>
      Array.from({ length: COPYCAT.delayTicks }, () => ({ ...start }))
    ),
  };
};

/** Whether a hatch is open (retracted) right now. */
export const hatchOpen = (cc: CopycatState, hatch: CopycatHatch): boolean =>
  cc.open.includes(hatch.id);

const HATCH_IDS: ReadonlySet<string> = new Set(
  COPYCAT_HATCHES.map((h) => h.id)
);

/**
 * The boss's say over the arena's floor (the engine asks for every
 * platform each tick): a hatch is open only while it is live and its plate
 * is held (as of last tick), and the Mirror Fence is sunk in phase 3.
 */
export const copycatSolid = (
  cc: CopycatState,
  platform: PlatformDef,
  solid: boolean
): boolean => {
  if (platform.id === MIRROR_FENCE.id) return cc.phase < 2;
  if (HATCH_IDS.has(platform.id)) return !cc.open.includes(platform.id);
  return solid;
};

/** The exit (its cog-hatch) opens once the Automaton is defeated. */
export const copycatExitOpen = (cc: CopycatState): boolean =>
  cc.mode === 'defeated';

/** Ticks until the next Afterimage telegraph (Infinity in phase 3). */
export const ticksToAfterimage = (phase: number, tick: number): number => {
  const every = AFTERIMAGE.every[phase] ?? 0;
  if (every <= 0) return Infinity;
  const first = every - AFTERIMAGE.telegraph;
  if (tick <= first) return first - tick;
  return (every - ((tick - first) % every)) % every;
};

/** The Automaton's body overlaps an actor (4 px of grace on the actor). */
const touches = (
  a: ActorState,
  cx: number,
  feetY: number,
  halfWidth: number,
  height: number,
  ctx: Pick<CopycatCtx, 'actorWidth' | 'actorHeight'>
): boolean =>
  a.x + ctx.actorWidth - 4 > cx - halfWidth &&
  a.x + 4 < cx + halfWidth &&
  a.y + ctx.actorHeight - 4 > feetY - height &&
  a.y + 4 < feetY;

const overlapsX = (cc: CopycatState, p: PlatformDef): boolean =>
  cc.x + COPYCAT.halfWidth > p.x + 2 &&
  cc.x - COPYCAT.halfWidth < p.x + p.width - 2;

/** Something solid under its feet (half over a hatch still holds it up). */
const supported = (cc: CopycatState, plats: readonly PlatformDef[]): boolean =>
  plats.some((p) => Math.abs(p.y - cc.y) < 0.5 && overlapsX(cc, p));

/** Walks toward the target, stopped by walls (the fence in phases 1–2). */
const walk = (
  cc: CopycatState,
  target: number,
  plats: readonly PlatformDef[]
): void => {
  const dx = Math.max(-COPYCAT.speed, Math.min(COPYCAT.speed, target - cc.x));
  if (dx === 0) return;
  cc.x = Math.max(COPYCAT.minX, Math.min(COPYCAT.maxX, cc.x + dx));
  const top = cc.y - COPYCAT.height;
  for (const p of plats) {
    if (p.style === 'ledge') continue;
    if (cc.y <= p.y + 4 || top >= p.y + p.height - 4) continue;
    if (
      cc.x + COPYCAT.halfWidth > p.x &&
      cc.x - COPYCAT.halfWidth < p.x + p.width
    ) {
      cc.x =
        dx > 0 ? p.x - COPYCAT.halfWidth : p.x + p.width + COPYCAT.halfWidth;
    }
  }
  cc.facing = dx < 0 ? -1 : 1;
};

/** Gravity and landing. */
const fallOrLand = (
  cc: CopycatState,
  plats: readonly PlatformDef[],
  ctx: CopycatCtx
): void => {
  if (cc.onGround && !supported(cc, plats)) cc.onGround = false;
  if (cc.onGround) return;
  const prevY = cc.y;
  cc.vy = Math.min(cc.vy + ctx.gravity / 60, ctx.maxFallSpeed);
  cc.y += cc.vy / 60;
  if (cc.vy < 0) return;
  for (const p of plats) {
    if (overlapsX(cc, p) && prevY <= p.y + 12 && cc.y >= p.y) {
      cc.y = p.y;
      cc.vy = 0;
      cc.onGround = true;
      return;
    }
  }
};

type Lead = { idx: number; x: number; jump: boolean };

/**
 * The leader. P1: you only. P2: whoever stands nearest the fence (greatest
 * centre x; ties go to you, then the newest echo). P3: whoever was nearest
 * its body 60 ticks ago (ties go to you, then the newest echo).
 */
const pickLeader = (
  cc: CopycatState,
  actors: readonly ActorState[],
  now: readonly Trace[],
  late: readonly Trace[]
): Lead | null => {
  // A body that dropped through a hatch is gone from its mirror already.
  const visible = (i: number): boolean =>
    Boolean(actors[i]?.alive) && (now[i]?.y ?? 0) <= COPYCAT.floorY;
  if (cc.phase === 0) {
    const t = now[0];
    return visible(0) && t ? { idx: -1, x: t.x, jump: t.jump } : null;
  }
  // You first, then clones newest to oldest.
  const order = [0];
  for (let i = actors.length - 1; i >= 1; i -= 1) order.push(i);
  let best: Lead | null = null;
  let bestScore = 0;
  for (const i of order) {
    if (!visible(i)) continue;
    const t = cc.phase === 1 ? now[i] : late[i];
    if (!t) continue;
    let score: number;
    if (cc.phase === 1) {
      score = t.x;
    } else {
      const dx = t.x - cc.x;
      const dy = t.y - (cc.y - COPYCAT.height / 2);
      score = -(dx * dx + dy * dy);
    }
    if (!best || score > bestScore) {
      best = { idx: i - 1, x: t.x, jump: t.jump };
      bestScore = score;
    }
  }
  return best;
};

const breakSeals = (state: SimulationState, cc: CopycatState): void => {
  cc.sealsBroken += SEALS_PER_TAKEDOWN;
  if (cc.fallHatch) {
    cc.welded.push(cc.fallHatch);
    state.events.push(`hatch-weld:${cc.fallHatch}`);
  }
  state.events.push(`copycat-takedown:${cc.fallHatch}:${cc.sealsBroken}`);
  state.events.push(`seal-broken:${cc.sealsBroken}`);
  const needed = COPYCAT_PHASE_SEALS[cc.phase] ?? SEALS_PER_TAKEDOWN;
  if (cc.sealsBroken < needed) return;
  if (cc.phase < COPYCAT_PHASE_SEALS.length - 1) {
    // A Phase Break: the phase is cleared and committed.
    state.status = 'escaped';
    state.events.push(`phase-cleared:${cc.phase}`);
    state.events.push('level-escaped');
  } else {
    // Defeated: its cog-hatch spins open into the exit.
    cc.mode = 'defeated';
    state.events.push('copycat-defeated');
  }
};

/** The Afterimage: telegraph 48 ticks, then a double that stands 24. */
const stepAfterimage = (
  state: SimulationState,
  cc: CopycatState,
  ctx: CopycatCtx
): void => {
  const tick = state.tick;
  const every = AFTERIMAGE.every[cc.phase] ?? 0;
  const strikeAt = tick + AFTERIMAGE.telegraph;
  if (
    every > 0 &&
    strikeAt >= every &&
    strikeAt % every === 0 &&
    cc.mode === 'active' &&
    !cc.afterimage
  ) {
    const x = MIRROR_SUM - cc.x;
    cc.afterimage = {
      x,
      telegraphAt: tick,
      strikeAt,
      endAt: strikeAt + AFTERIMAGE.active,
    };
    state.events.push(`afterimage-telegraph:${Math.round(x)}`);
  }
  const ai = cc.afterimage;
  if (!ai) return;
  if (tick < ai.strikeAt) {
    // Its mirror went down the hatch: nothing is cast.
    if (cc.mode !== 'active') {
      cc.afterimage = null;
      state.events.push('afterimage-fizzle');
    }
    return;
  }
  if (tick >= ai.endAt) {
    cc.afterimage = null;
    return;
  }
  if (tick === ai.strikeAt) {
    state.events.push(`afterimage-strike:${Math.round(ai.x)}`);
  }
  const floorY = COPYCAT.floorY;
  for (const g of state.ghosts) {
    if (
      g.alive &&
      touches(g, ai.x, floorY, AFTERIMAGE.halfWidth, AFTERIMAGE.height, ctx)
    ) {
      ctx.endClone(g, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!g.alive) state.events.push(`copycat-shot:${g.ghostIndex}`);
    }
  }
  if (
    state.player.alive &&
    touches(
      state.player,
      ai.x,
      floorY,
      AFTERIMAGE.halfWidth,
      AFTERIMAGE.height,
      ctx
    )
  ) {
    ctx.failRun('copycat', 'Caught by the Afterimage. Keep moving!');
  }
};

/** Phase 3: its body kills you and shoots echoes on contact. */
const stepContact = (
  state: SimulationState,
  cc: CopycatState,
  ctx: CopycatCtx
): void => {
  if (cc.phase < 2 || cc.mode !== 'active') return;
  for (const g of state.ghosts) {
    if (
      g.alive &&
      touches(g, cc.x, cc.y, COPYCAT.halfWidth, COPYCAT.height, ctx)
    ) {
      ctx.endClone(g, 'shot');
      // An Aegis may take it: then the echo lives on.
      if (!g.alive) state.events.push(`copycat-shot:${g.ghostIndex}`);
    }
  }
  if (
    state.player.alive &&
    touches(state.player, cc.x, cc.y, COPYCAT.halfWidth, COPYCAT.height, ctx)
  ) {
    ctx.failRun('copycat', 'Touched by the Copycat Automaton!');
  }
};

/** Live hatches follow their plate unless welded (solid from next tick). */
const syncHatches = (state: SimulationState, cc: CopycatState): void => {
  const open: string[] = [];
  for (const h of COPYCAT_HATCHES) {
    const wire = hatchWire(cc.phase, h);
    const isOpen =
      wire !== null &&
      Boolean(state.activeSwitches[wire]) &&
      !cc.welded.includes(h.id) &&
      cc.mode !== 'defeated';
    if (isOpen) open.push(h.id);
    if (isOpen !== cc.open.includes(h.id)) {
      state.events.push(`${isOpen ? 'hatch-open' : 'hatch-shut'}:${h.id}`);
    }
  }
  cc.open = open;
};

/** The boss's turn, after every body has moved this tick. */
export const stepCopycat = (state: SimulationState, ctx: CopycatCtx): void => {
  const cc = state.copycat;
  if (!cc || state.status !== 'running') return;
  const tick = state.tick;
  const actors = [state.player, ...state.ghosts];
  const plats = ctx.solidPlatforms.filter((p) => !p.solidFor);

  // Everyone's centre now (and who started a jump), and 60 ticks ago.
  const slot = tick % COPYCAT.delayTicks;
  const now: Trace[] = [];
  const late: Trace[] = [];
  actors.forEach((a, i) => {
    const jump = a.alive && a.vy < 0 && (cc.prevVy[i] ?? 0) >= 0;
    cc.prevVy[i] = a.vy;
    const trace = {
      x: a.x + ctx.actorWidth / 2,
      y: a.y + ctx.actorHeight / 2,
      jump,
    };
    const ring = cc.history[i];
    late.push(ring?.[slot] ?? trace);
    if (ring) ring[slot] = trace;
    now.push(trace);
  });

  if (cc.mode === 'active' || cc.mode === 'emerging') {
    const lead = pickLeader(cc, actors, now, late);
    const idx = lead ? lead.idx : -2;
    if (idx !== cc.leader) {
      cc.leader = idx;
      state.events.push(`copycat-leader:${idx}`);
    }
    if (cc.mode === 'active') {
      if (lead) {
        cc.targetX = Math.max(
          COPYCAT.minX,
          Math.min(COPYCAT.maxX, MIRROR_SUM - lead.x)
        );
        walk(cc, cc.targetX, plats);
        if (lead.jump && cc.onGround) {
          cc.vy = COPYCAT.jumpVy;
          cc.onGround = false;
          state.events.push('copycat-jump');
        }
      }
      fallOrLand(cc, plats, ctx);
      // It dropped below the floor line: an open hatch took it.
      if (!cc.onGround && cc.y > COPYCAT.floorY + 4) {
        const hatch = COPYCAT_HATCHES.find(
          (h) => cc.x >= h.x && cc.x <= h.x + h.width
        );
        cc.mode = 'falling';
        cc.fellAt = tick;
        cc.fallHatch = hatch?.id ?? '';
        state.events.push(`copycat-fall:${cc.fallHatch}`);
      }
    } else if (tick >= cc.emergedAt + COPYCAT.emergeTicks) {
      cc.mode = 'active';
      state.events.push('copycat-ready');
    }
  } else if (cc.mode === 'falling') {
    cc.vy = Math.min(cc.vy + ctx.gravity / 60, ctx.maxFallSpeed);
    cc.y += cc.vy / 60;
    if (tick >= cc.fellAt + COPYCAT.fallTicks) {
      cc.mode = 'down';
      breakSeals(state, cc);
    }
  } else if (cc.mode === 'down') {
    if (tick >= cc.fellAt + COPYCAT.downTicks) {
      // It climbs out of its cog-hatch, intangible for a moment.
      cc.mode = 'emerging';
      cc.emergedAt = tick;
      cc.x = COPYCAT.cogX;
      cc.y = COPYCAT.floorY;
      cc.vy = 0;
      cc.onGround = true;
      cc.facing = -1;
      cc.targetX = COPYCAT.cogX;
      state.events.push('copycat-emerge');
    }
  }
  if (state.status !== 'running') {
    syncHatches(state, cc);
    return;
  }

  stepAfterimage(state, cc, ctx);
  if (state.status !== 'running') return;
  stepContact(state, cc, ctx);
  if (state.status !== 'running') return;
  syncHatches(state, cc);
};
