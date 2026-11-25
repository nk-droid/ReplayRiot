import { INPUT_JUMP, INPUT_LEFT, INPUT_RIGHT, type InputBitmask } from './api';
import type { PlatformDef, Point } from './levels';
import type {
  ActorState,
  CloneFate,
  CrateState,
  FailCause,
  SimulationState,
  ShotState,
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
  /** Daily 43's copy thread (null: stage 8's mirror chase). */
  duel: CopycatDuelState | null;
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
  /** This tick's inputs: yours, then each clone's (daily 43 copies them). */
  inputs: readonly InputBitmask[];
  /** How long a crumbling ledge shakes before it falls. */
  crumbleDelayTicks: number;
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
  crates: CrateState[],
  duel?: CopycatDuelDef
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
    x: duel ? duel.home.x : COPYCAT.cogX,
    y: duel ? duel.home.y : COPYCAT.floorY,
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
    targetX: duel ? duel.home.x : COPYCAT.cogX,
    afterimage: null,
    prevVy: Array.from({ length: actorCount }, () => 0),
    history: Array.from({ length: actorCount }, () =>
      Array.from({ length: COPYCAT.delayTicks }, () => ({ ...start }))
    ),
    duel: duel ? createDuelState() : null,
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
  // Daily 43: it copies inputs down a thread instead (`stepCopycatDuel`).
  const duelDef = state.level.copycatDuel;
  if (cc.duel && duelDef) {
    stepCopycatDuel(state, cc, cc.duel, duelDef, ctx);
    return;
  }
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

// ── Daily 43 · Copycat Duel: the copy thread (rehearsal remix) ──────────

/**
 * Daily 43's Automaton (plans/daily/challenges/daily_043.md). It no longer
 * walks to a mirror point: each tick it plays its controller's inputs with
 * Left and Right swapped (jumps and shots unchanged), so blocked by a wall
 * it drifts out of step. Its controller is the oldest echo whose recording
 * is still playing, else you. When the thread jumps to a new controller it
 * stands still for 90 ticks and its mirror face is open: the only time an
 * arrow can break a seal. A fall into its furnace (the crumble lid's pit)
 * breaks 2 seals the first time; once its face is broken, a fall while the
 * bellows plate is held is the Phase Break. Every rule is a function of the
 * tick and the actors' inputs, so the server replays it exactly.
 */
export type CopycatDuelDef = {
  /** Where it stands at the start and reassembles (body centre x, feet y). */
  home: Point;
  /** The crumble lid over its furnace pit. */
  lidId: string;
  /** The bellows plate: held as it falls, it lights the furnace. */
  bellowsId: string;
};

export const COPY_DUEL = {
  /** Its walk (your speed) and jump: the runner's own physics. */
  speed: 235 / 60,
  jumpVy: -495,
  /** The runner's short-hop rule: release Jump early and it stops rising. */
  cutVy: -495 * 0.45,
  /** Coyote time and jump buffer, as yours. */
  graceTicks: 7,
  halfWidth: 22,
  height: 130,
  /** A re-thread: it stands still, its face open, this long. */
  rethreadTicks: 90,
  /** From the drop until the furnace takes it (the seals break then). */
  fallTicks: 30,
  /** Reassembling on its pedestal: input ignored, face shut. */
  reassembleTicks: 90,
  /** Its mirror face: ahead of its centre and up from its feet. */
  face: { dx: 13, dy: 108, r: 20 },
  /** Mirrored bolts: as fast and as far as your arrows. */
  boltSpeed: 600,
  boltRange: 720,
  seals: 4,
  coldSeals: 2,
} as const;

/** One line for the title card: what the duel asks of you. */
export const COPY_DUEL_RULE =
  'It copies your oldest echo still playing, then the next, then you, mirrored. When a recording ends the thread jumps and its mirror face opens for 1.5 s. Drop it into the furnace, shoot the face, then drop it in again with the bellows working.';

export type DuelBolt = {
  id: number;
  x: number;
  y: number;
  vx: number;
  travelled: number;
};

export type CopycatDuelState = {
  /** Whether a controller has been chosen yet (the first pick isn't a jump). */
  threaded: boolean;
  /** Its face is open while the tick is below this. */
  rethreadUntil: number;
  /** The first fall (seals 1–2) is spent. */
  coldTaken: boolean;
  /** Seal 3: an arrow in its open face. */
  faceBroken: boolean;
  /** The furnace was lit when it fell (decided on the drop). */
  lit: boolean;
  /** Its controller held Jump last tick, and its jump buffer / coyote time. */
  jumpHeld: boolean;
  jumpBuffer: number;
  coyote: number;
  bolts: DuelBolt[];
  nextBoltId: number;
};

const createDuelState = (): CopycatDuelState => ({
  threaded: false,
  rethreadUntil: -1,
  coldTaken: false,
  faceBroken: false,
  lit: false,
  jumpHeld: false,
  jumpBuffer: 0,
  coyote: 0,
  bolts: [],
  nextBoltId: 0,
});

/** Its face is open (a re-thread is running and it is on its feet). */
export const duelFaceOpen = (
  state: SimulationState,
  cc: CopycatState
): boolean =>
  Boolean(cc.duel) &&
  cc.mode === 'active' &&
  state.tick < (cc.duel?.rethreadUntil ?? -1);

/** The centre of its mirror face. */
export const duelFacePoint = (cc: CopycatState): { x: number; y: number } => ({
  x: cc.x + cc.facing * COPY_DUEL.face.dx,
  y: cc.y - COPY_DUEL.face.dy,
});

/**
 * Who holds the thread this tick: the oldest echo that played an input
 * this tick (its clock has not run past its recording), else you (-1). A
 * snagged or otherwise corrupted echo has stopped playing its recording.
 */
export const duelController = (state: SimulationState): number => {
  for (let i = 0; i < state.ghosts.length; i += 1) {
    const g = state.ghosts[i];
    const run = state.ghostRuns[i];
    if (!g?.alive || !run) continue;
    if (g.strain !== 'none' && g.strain !== 'mirror') continue;
    const clock = state.ghostClocks[i] ?? state.ghostClock;
    if (clock <= run.inputs.length) return i;
  }
  return -1;
};

/** Ticks left on a controller's recording (Infinity for you). */
export const duelTicksLeft = (state: SimulationState, idx: number): number => {
  if (idx < 0) return Infinity;
  const run = state.ghostRuns[idx];
  if (!run) return 0;
  const clock = state.ghostClocks[idx] ?? state.ghostClock;
  return Math.max(0, run.inputs.length - clock);
};

const duelOverlapsX = (cc: CopycatState, p: PlatformDef): boolean =>
  cc.x + COPY_DUEL.halfWidth > p.x + 2 &&
  cc.x - COPY_DUEL.halfWidth < p.x + p.width - 2;

/** The platform under its feet (half over an edge still holds it up). */
const duelGround = (
  cc: CopycatState,
  plats: readonly PlatformDef[]
): PlatformDef | undefined =>
  plats.find((p) => Math.abs(p.y - cc.y) < 0.5 && duelOverlapsX(cc, p));

/** One tick of its body: the runner's jump, gravity, walk and landing. */
const duelMove = (
  cc: CopycatState,
  duel: CopycatDuelState,
  dir: number,
  jump: boolean,
  plats: readonly PlatformDef[],
  ctx: CopycatCtx
): void => {
  if (cc.onGround && !duelGround(cc, plats)) cc.onGround = false;
  if (cc.onGround) duel.coyote = COPY_DUEL.graceTicks;
  else if (duel.coyote > 0) duel.coyote -= 1;
  const pressed = jump && !duel.jumpHeld;
  duel.jumpHeld = jump;
  if (pressed) duel.jumpBuffer = COPY_DUEL.graceTicks;
  else if (duel.jumpBuffer > 0) duel.jumpBuffer -= 1;
  if (duel.jumpBuffer > 0 && duel.coyote > 0) {
    cc.vy = COPY_DUEL.jumpVy;
    cc.onGround = false;
    duel.coyote = 0;
    duel.jumpBuffer = 0;
  }
  if (!jump && cc.vy < COPY_DUEL.cutVy) cc.vy = COPY_DUEL.cutVy;
  if (!cc.onGround) {
    cc.vy = Math.min(cc.vy + ctx.gravity / 60, ctx.maxFallSpeed);
  }

  // Walk, stopped by walls (anything but one-way ledges).
  if (dir !== 0) {
    cc.facing = dir < 0 ? -1 : 1;
    cc.x += dir * COPY_DUEL.speed;
    const top = cc.y - COPY_DUEL.height;
    for (const p of plats) {
      if (p.style === 'ledge') continue;
      if (cc.y <= p.y + 0.5 || top >= p.y + p.height) continue;
      if (
        cc.x + COPY_DUEL.halfWidth > p.x &&
        cc.x - COPY_DUEL.halfWidth < p.x + p.width
      ) {
        cc.x =
          dir > 0
            ? p.x - COPY_DUEL.halfWidth
            : p.x + p.width + COPY_DUEL.halfWidth;
      }
    }
  }

  if (cc.onGround) return;
  const prevY = cc.y;
  cc.y += cc.vy / 60;
  if (cc.vy < 0) return;
  for (const p of plats) {
    if (duelOverlapsX(cc, p) && prevY <= p.y + 0.5 && cc.y >= p.y) {
      cc.y = p.y;
      cc.vy = 0;
      cc.onGround = true;
      return;
    }
  }
};

/** Its body overlaps a box (4 px of grace on the box). */
const duelTouches = (
  cc: CopycatState,
  x: number,
  y: number,
  w: number,
  h: number
): boolean =>
  x + w - 4 > cc.x - COPY_DUEL.halfWidth &&
  x + 4 < cc.x + COPY_DUEL.halfWidth &&
  y + h - 4 > cc.y - COPY_DUEL.height &&
  y + 4 < cc.y;

/**
 * Mirrored bolts fly 10 px a tick and 720 px in all: they kill you, shoot
 * echoes dead and snap on stone (the copy shutter too while it is down).
 */
const stepDuelBolts = (
  state: SimulationState,
  duel: CopycatDuelState,
  plats: readonly PlatformDef[],
  ctx: CopycatCtx
): void => {
  const kept: DuelBolt[] = [];
  const substeps = 5;
  const step = COPY_DUEL.boltSpeed / 60 / substeps;
  const inBox = (bx: number, by: number, a: ActorState): boolean =>
    bx > a.x &&
    bx < a.x + ctx.actorWidth &&
    by > a.y &&
    by < a.y + ctx.actorHeight;
  for (const bolt of duel.bolts) {
    let done = false;
    for (let s = 0; s < substeps && !done; s += 1) {
      bolt.x += Math.sign(bolt.vx) * step;
      bolt.travelled += step;
      if (bolt.travelled >= COPY_DUEL.boltRange) {
        done = true;
        break;
      }
      const { x, y } = bolt;
      if (state.player.alive && inBox(x, y, state.player)) {
        ctx.failRun('copycat', 'Shot by its mirrored bolt!');
        done = true;
        break;
      }
      for (const g of state.ghosts) {
        if (g.alive && inBox(x, y, g)) {
          ctx.endClone(g, 'shot');
          // An Aegis may take it: then the echo lives on.
          if (!g.alive) state.events.push(`copycat-shot:${g.ghostIndex}`);
          done = true;
          break;
        }
      }
      if (done) break;
      for (const p of plats) {
        if (p.style === 'ledge') continue;
        if (x > p.x && x < p.x + p.width && y > p.y && y < p.y + p.height) {
          state.events.push(`bolt-snap:${Math.round(x)}:${Math.round(y)}`);
          done = true;
          break;
        }
      }
    }
    if (!done) kept.push(bolt);
    if (state.status !== 'running') return;
  }
  duel.bolts = kept;
};

/** The duel's turn, after every body has moved this tick. */
const stepCopycatDuel = (
  state: SimulationState,
  cc: CopycatState,
  duel: CopycatDuelState,
  def: CopycatDuelDef,
  ctx: CopycatCtx
): void => {
  const tick = state.tick;
  const plats = ctx.solidPlatforms.filter((p) => !p.solidFor);
  const lid = state.level.platforms.find((p) => p.id === def.lidId);

  // The thread, re-chosen every tick. A jump while it is on its feet opens
  // its face (a jump while it falls or reassembles is absorbed).
  if (cc.mode !== 'defeated') {
    const ctrl = duelController(state);
    if (!duel.threaded || ctrl !== cc.leader) {
      const jumped = duel.threaded;
      duel.threaded = true;
      cc.leader = ctrl;
      // A new controller must press Jump afresh.
      duel.jumpHeld = ((ctx.inputs[ctrl + 1] ?? 0) & INPUT_JUMP) !== 0;
      duel.jumpBuffer = 0;
      state.events.push(`copycat-leader:${ctrl}`);
      if (jumped && cc.mode === 'active') {
        duel.rethreadUntil = tick + COPY_DUEL.rethreadTicks;
        state.events.push(`copycat-rethread:${ctrl}`);
      }
    }
  }

  if (cc.mode === 'active') {
    const open = tick < duel.rethreadUntil;
    const input = open ? 0 : (ctx.inputs[cc.leader + 1] ?? 0);
    const left = (input & INPUT_LEFT) !== 0;
    const right = (input & INPUT_RIGHT) !== 0;
    // Mirrored: your Right walks it left.
    const dir = left && !right ? 1 : right && !left ? -1 : 0;
    duelMove(cc, duel, dir, (input & INPUT_JUMP) !== 0, plats, ctx);
    // Standing on its lid makes it give way, as it would under you.
    const ground = cc.onGround ? duelGround(cc, plats) : undefined;
    if (ground?.crumble) {
      const c = state.crumbles[ground.id];
      if (c?.phase === 'solid') {
        c.phase = 'shaking';
        c.ticks = ctx.crumbleDelayTicks;
        state.events.push(`crumble-shake:${ground.id}`);
      }
    }
    // It copies a shot, mirrored, unless its thread is jumping.
    const fired = state.events.some((e) =>
      e.startsWith(`shot-fired:${cc.leader}:`)
    );
    if (!open && fired) {
      const face = duelFacePoint(cc);
      duel.bolts.push({
        id: duel.nextBoltId,
        x: face.x,
        y: face.y,
        vx: cc.facing * COPY_DUEL.boltSpeed,
        travelled: 0,
      });
      duel.nextBoltId += 1;
      state.events.push(
        `copycat-bolt:${Math.round(face.x)}:${Math.round(face.y)}`
      );
    }
    // Down through the lid's hole: the furnace has it.
    if (lid && !cc.onGround && cc.y > lid.y + lid.height) {
      cc.mode = 'falling';
      cc.fellAt = tick;
      cc.fallHatch = def.lidId;
      duel.rethreadUntil = -1;
      duel.lit =
        duel.coldTaken &&
        duel.faceBroken &&
        Boolean(state.activeSwitches[def.bellowsId]);
      state.events.push(
        `copycat-fall:${def.lidId}:${duel.lit ? 'lit' : 'cold'}`
      );
    }
  } else if (cc.mode === 'falling') {
    cc.vy = Math.min(cc.vy + ctx.gravity / 60, ctx.maxFallSpeed);
    cc.y += cc.vy / 60;
    if (tick >= cc.fellAt + COPY_DUEL.fallTicks) {
      if (!duel.coldTaken) {
        duel.coldTaken = true;
        cc.sealsBroken += COPY_DUEL.coldSeals;
        state.events.push(`copycat-takedown:${def.lidId}:${cc.sealsBroken}`);
        state.events.push(`seal-broken:${cc.sealsBroken}`);
      } else if (duel.lit) {
        cc.sealsBroken += 1;
        state.events.push(`copycat-takedown:${def.lidId}:${cc.sealsBroken}`);
        state.events.push(`seal-broken:${cc.sealsBroken}`);
      } else {
        // A cold furnace grants its seals only once.
        state.events.push('copycat-cold-again');
      }
      if (cc.sealsBroken >= COPY_DUEL.seals) {
        cc.mode = 'defeated';
        state.events.push('copycat-defeated');
      } else {
        cc.mode = 'emerging';
        cc.emergedAt = tick;
        cc.x = def.home.x;
        cc.y = def.home.y;
        cc.vy = 0;
        cc.onGround = true;
        cc.facing = -1;
        duel.jumpBuffer = 0;
        duel.coyote = 0;
        state.events.push('copycat-reassemble');
      }
    }
  } else if (cc.mode === 'emerging') {
    if (tick >= cc.emergedAt + COPY_DUEL.reassembleTicks) {
      cc.mode = 'active';
      state.events.push('copycat-ready');
    }
  }

  stepDuelBolts(state, duel, plats, ctx);
  if (state.status !== 'running') return;

  // Its touch kills you (echoes pass through what it copies).
  if (
    (cc.mode === 'active' || cc.mode === 'emerging') &&
    state.player.alive &&
    duelTouches(
      cc,
      state.player.x,
      state.player.y,
      ctx.actorWidth,
      ctx.actorHeight
    )
  ) {
    ctx.failRun('copycat', 'Touched by the Copycat Automaton!');
  }
};

/**
 * An arrow against the duel's Automaton: into its open face it breaks
 * seal 3; anywhere else on its body it snaps. A falling or fallen body
 * lets arrows by.
 */
export const copycatShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const cc = state.copycat;
  const duel = cc?.duel;
  if (!cc || !duel) return false;
  if (cc.mode !== 'active' && cc.mode !== 'emerging') return false;
  const face = duelFacePoint(cc);
  const dx = x - face.x;
  const dy = y - face.y;
  const inFace = dx * dx + dy * dy <= COPY_DUEL.face.r * COPY_DUEL.face.r;
  if (inFace && duelFaceOpen(state, cc)) {
    if (!duel.faceBroken) {
      duel.faceBroken = true;
      cc.sealsBroken += 1;
      state.events.push(`copycat-face-hit:${shot.owner}`);
      state.events.push(`seal-broken:${cc.sealsBroken}`);
    }
    return true;
  }
  if (
    x > cc.x - COPY_DUEL.halfWidth &&
    x < cc.x + COPY_DUEL.halfWidth &&
    y > cc.y - COPY_DUEL.height &&
    y < cc.y
  ) {
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  }
  return false;
};
