import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  type InputBitmask,
} from './api';
import { flipLever, turnCos, turnSin } from './fields';
import type { CrateDef, LevelDef, PlatformDef, Point } from './levels';
import {
  MITE_COLLAR,
  MITE_HURT_HEIGHT,
  MITE_WIDTH,
  miteOnSwitch,
} from './mites';
import type { ActorState, SimulationState } from './simulation';
import {
  arcNodeLive,
  nodeBodyRadius,
  nodeHookPoint,
  shockEnemies,
} from './belfry';
import {
  ESCAPE_TICKS,
  SENTINEL_STOP_LENGTH,
  dragSentinel,
  enemyEscapeEvent,
  enemyEscapeTicks,
  enemyGnawing,
  enemyHookables,
  LIGHT,
  sentinelChainPoint,
  sentinelChainWeight,
  stepSentinelChains,
} from './enemyChain';
import {
  createPulleyStates,
  gatePlatforms,
  pulleyFarReach,
  pulleySegments,
  pulleyWeight,
  pulleyWheel,
  stepPulleys,
  type PulleyState,
} from './pulleys';
import { unhookChainBridge } from './chainBridges';
import {
  anchorRingPoint,
  chainOnLostAnchor,
  isCrystal,
  liveAnchorRings,
} from './anchorArrow';
import {
  FERAL_STOP_LENGTH,
  bodyRanOntoHook,
  chainedFeral,
  dragFeral,
  escapeClockRuns,
  feralChainWeight,
  leashFeral,
} from './feralTether';
import { reelSluice, sluiceRingPoint, sluiceRings } from './sluices';
import { actorInWater, floatPull, waterSurfaceY } from './water';
import { draftAnchors } from './vents';
import { heavySlideDx, isHeavyCrate } from './heavyCrates';
import { isGlazedIceBlock } from './ice';
import { bellBox, bellChainYank, sanctumBells } from './bells';
import {
  BAT_HOOK_RADIUS,
  BAT_STOP_LENGTH,
  batChainPoint,
  dazeBat,
  moveBat,
  type BatLeash,
} from './bats';
import { rookRingPoint, rookRings, stepRookChains } from './rooks';
import { prismCollarPoint, prismCollars, reelPrism } from './prisms';
import { turretRingPoint, turretRings } from './turrets';
import { slitPieces } from './lattices';
import {
  cageLiftPlatforms,
  cageLiftRingPoint,
  cageLiftRings,
  createCageLiftStates,
  stepCageLifts,
  winchKnots,
  type CageLiftState,
} from './lifts';
import {
  bindEndNear,
  bindInput,
  bindSkips,
  enemyTowsBind,
  fireBindHook,
  hookReach,
  solveBinds,
  stepBindHooks,
  syncBinds,
  type BindLink,
} from './bind';
import {
  SPRING_WEIGHT_STOP,
  isSpringDrum,
  isSpringWeight,
  moveSpringWeight,
  reelSpringWeight,
  stepSpringDrums,
} from './springDrums';
import {
  createDriveGearStates,
  driveGearRingPoint,
  driveGearRings,
  gearWaitDone,
  stepDriveGears,
  type DriveGearState,
  type GearWait,
} from './driveGears';

/**
 * The Gaol Chain (`plans/mechanics/chain_system.md`, Chain I subset).
 *
 * A chain is a maximum-distance constraint between a holder end (an actor's
 * hand, or a tie point once tied) and a target end (a ring, post, socket,
 * arc node, crate, counterweight, older echo, tick mite or lever). Every
 * rule here is a pure function of the run's state, stepped once per 60 Hz
 * tick with + − × ÷ and Math.sqrt only, so echoes and the server replay it
 * exactly.
 *
 * Controls (input bit `INPUT_CHAIN`): a press with the chain stowed fires
 * the hook level (45° up if Jump is held at the press). While a chain is
 * held, a short press (≤ `CHAIN_TAP_TICKS`) is a tap: it ties the chain off
 * at a post, ring or socket within reach, else lets go (a swing launches).
 * Holding longer reels in. A press beside a tied chain's knot unties it.
 */

/** Max chain length by tier (Chain I, II, III). */
export const CHAIN_TIER_LENGTH = { 1: 200, 2: 280, 3: 360 } as const;
/** Hook flight speed (px/s). */
export const CHAIN_HOOK_SPEED = 1000;
/** Reel speed (px/s); 360 with the Ratchet Grip. */
export const CHAIN_REEL_SPEED = 240;
export const CHAIN_RATCHET_REEL_SPEED = 360;
/** A hook catches a ring-like point within this radius. */
export const CHAIN_CATCH_RADIUS = 16;
/** A chain never reels shorter than this. */
export const CHAIN_MIN_LENGTH = 24;
/** A reeled mite stops touching the reeler, not inside it (14 + 12 px + a gap). */
export const MITE_STOP_LENGTH = 30;
/** Tie / untie reach: hand to knot. */
export const CHAIN_TIE_RANGE = 24;
/** A press this short (ticks) is a tap; holding longer reels from the next tick. */
export const CHAIN_TAP_TICKS = 8;
/** Quick-Release: a dry press held this long recalls your tied chain. */
export const QUICK_RELEASE_TICKS = 30;
/** Red (over-tension) this long, then it snaps (120 with Tempered Links). */
export const CHAIN_OVER_TICKS = 60;
export const CHAIN_TEMPERED_OVER_TICKS = 120;
/** A broken chain reforges in 3 s. */
export const CHAIN_REFORGE_TICKS = 180;
/** A missed hook clanks and comes back over 0.3 s (you can't throw again until it's back). */
export const CHAIN_RETRACT_TICKS = 18;
/** A cannon bolt charges every chain it crosses for 2 s. */
export const CHAIN_CHARGE_TICKS = 120;
/** A tethered tick mite chews free 6 s after the tie. */
export const MITE_CHEW_TICKS = ESCAPE_TICKS.mite;
/** A reeled-in Light enemy arrives stunned for 0.5 s. */
export const CHAIN_REEL_STUN_TICKS = 30;
/** An enemy touching a live (charged) chain is stunned 2 s. */
export const CHAIN_SHOCK_STUN_TICKS = 120;
/** Each pump adds this much swing amplitude, up to the cap. */
export const SWING_PUMP_DEG = 8;
export const SWING_MAX_DEG = 60;
/** Launch speed cap on letting go of a swing (1.6 × run speed). */
export const SWING_LAUNCH_CAP = 376;
/** Cannon bolts fly at this speed unless the cannon sets its own (px/s). */
export const BOLT_SPEED = 240;
/** Touching a live arc node within this of its centre is lethal. */
export const ARC_NODE_RADIUS = 16;
/** Counterweights return to rest at this speed unless they set their own (px/s). */
export const COUNTERWEIGHT_RETURN_SPEED = 240;
export const COUNTERWEIGHT_SIZE = 40;
/** A floor post's knot (where chains tie) sits at hand height above its base. */
export const POST_KNOT_HEIGHT = 19;
/** Lever balls sit this far above the lever's floor. */
const LEVER_BALL_HEIGHT = 30;

// Local copies (importing them from simulation.ts would be a module cycle).
const ACTOR_W = 28;
const ACTOR_H = 38;
const HAND_Y = 19;
const GRAVITY = 1150;
const DT = 1 / 60;
const TAU = 6.283185307179586;
const SWING_SUBSTEPS = 4;
const ROPE_HALF = 5;
/** Unpumped, a hang also eases toward straight down this much a tick. */
const SWING_SETTLE = 0.96;
const COS_PUMP = turnCos(SWING_PUMP_DEG / 360);
const SIN_PUMP = turnSin(SWING_PUMP_DEG / 360);
const COS_MAX = turnCos(SWING_MAX_DEG / 360);

// ---------------------------------------------------------------------------
// Level fields
// ---------------------------------------------------------------------------

/** The chain a chamber hands out (`LevelDef.chain`). */
export type ChainKitDef = {
  /** 1: 200 px, strength 1. 2: 280 px, strength 2. 3: 360 px, strength 2. */
  tier: 1 | 2 | 3;
  /** Ratchet Grip: reel at 360 px/s. */
  ratchet?: boolean;
  /** Tempered Links: 120 red ticks before a break. */
  tempered?: boolean;
  /** Daily Rift rule: a held chain always draws its length arc. */
  showArc?: boolean;
  /** Stage 37: the chain is the chamber's key; it works once picked up. */
  fromKey?: boolean;
  /** Binding Clasp (Chain III): tap again while hooked to bind (`bind.ts`). */
  bind?: boolean;
  /** Quick-Release (stage 126's grant): hold CHAIN 0.5 s to recall a tie. */
  quickRelease?: boolean;
  /**
   * Daily 60: only the runner carries the chain. Echoes have none, so a
   * CHAIN press an echo replays throws nothing (`chain-dry`); beside a
   * tied knot it still unties it, as anyone's press would.
   */
  runnerOnly?: boolean;
  /**
   * Daily 72: a walking enemy tows a bound thing of its own class or
   * lighter (a mite, Light; a rook, Heavy) instead of straining at the
   * bind: it walks on, and the link drags the other end (`bind.ts`).
   */
  enemyTow?: boolean;
};

/** A brass chain ring: Fixed hook point and tie point. */
export type ChainRingDef = {
  id: string;
  x: number;
  y: number;
  mount?: 'wall' | 'ceiling' | 'wood';
  /**
   * Stage 95: a buoy ring. It rides this water's live surface, `mast` px
   * above it (y is only its fallback); a knot tied at it rides with it.
   */
  floatsOn?: string;
  mast?: number;
};

/** A ring's point now: a buoy ring (`floatsOn`) rides its water. */
export const ringPoint = (state: SimulationState, r: ChainRingDef): Point => {
  if (!r.floatsOn) return { x: r.x, y: r.y };
  const surface = waterSurfaceY(state, r.floatsOn);
  return { x: r.x, y: surface === null ? r.y : surface - (r.mast ?? 0) };
};

/**
 * A chain post: Fixed hook point and tie point. A floor post stands on
 * (x, y) and its knot is at hand height (y − 19); a bracket post's knot is
 * (x, y) itself.
 */
export type ChainPostDef = {
  id: string;
  x: number;
  y: number;
  bracket?: boolean;
  /**
   * Daily 80: a post lock. A knot holds here only while this circuit (a
   * lever's id: on while armed right) is on. While it's off a tie clanks
   * and slips (the chain comes home), and a knot already here slips at once.
   */
  lockedBy?: string;
};

/** Daily 80: whether a post's lock is shut now (`ChainPostDef.lockedBy`). */
export const postLocked = (
  state: SimulationState,
  post: ChainPostDef
): boolean => {
  if (!post.lockedBy) return false;
  // A lever reads its own state (Counterlever flips it after the circuits).
  const lever = state.levers[post.lockedBy];
  return lever ? lever.state !== 'right' : !state.activeSwitches[post.lockedBy];
};

/** A riveted brace plate: anyone standing on it is never hauled or dragged. */
export type BraceDef = {
  id: string;
  /** Left edge. */
  x: number;
  /** Floor surface (the y feet stand on). */
  y: number;
  width: number;
};

/** A platform rect raised 1:1 as its counterweight sinks below rest (a door). */
export type CounterweightLiftDef = {
  id: string;
  x: number;
  /** y at rest. */
  y: number;
  width: number;
  height: number;
  style?: PlatformDef['style'];
};

/**
 * A Light counterweight (40 × 40 solid block) hanging on a vertical track.
 * A reel pulls it along the track toward the reeler's hand height (it stops
 * level with the hand); nothing holding it, its door pulls it back to rest.
 * A held or tied chain stops the pull (a stalemate, never red).
 */
export type CounterweightDef = {
  id: string;
  /** Track centre x. */
  x: number;
  /** Range of its centre y. */
  top: number;
  bottom: number;
  /** Centre y it returns to. */
  rest: number;
  /** px/s back to rest (also its drop when a lashing is cut). Default 240. */
  returnSpeed?: number;
  /** Held up at `y` by a hemp lashing until an arrow cuts `rope`. */
  lash?: { y: number; rope: [Point, Point] };
  /** Wheels its environmental chain runs over, from the weight up (drawn). */
  pulleys?: Point[];
  /** What it raises as it sinks (door slabs). */
  lifts?: CounterweightLiftDef[];
  /**
   * `'springDrum'` (stage 133, `springDrums.ts`): no track. It hangs at
   * (x, rest), a reel or drag takes it anywhere (floors stop it), and the
   * drum winds it straight home at reel speed while no chain holds it. Not
   * a platform. Default `returnSpeed`: the kit's reel speed.
   */
  return?: 'springDrum';
  /**
   * Daily 85 (a track weight only): a held chain on it slips out of its
   * holder's hand (`chain-slipped`) once the holder is farther off sideways
   * than the chain is long, where no point of the track is in reach (the
   * weight would otherwise stay put). Ties and binds hold as ever.
   */
  slipsHeld?: boolean;
};

/** An arc node: live (hookable, lethal to touch) unless its switch is off. */
export type ArcNodeDef = {
  id: string;
  x: number;
  y: number;
  /** Live only while this circuit is on. */
  switchId?: string;
  /** Dead (cut) while any of these switches is held (`belfry.ts`). */
  cutBySwitchIds?: string[];
  /** Its body kills within this of (x, y) (default 16; `belfry.ts`). */
  r?: number;
  /**
   * Where a hook bites it: a brass lug on an insulated stub or drop-cable,
   * safe to touch (default: the body itself). `null`: not hookable.
   */
  lug?: Point | null;
};

/**
 * A chain socket: hook point and tie point. Powered while a live chain (one
 * end on a live arc node, or charged by a cannon bolt) has an end here.
 * Publishes its own id as a circuit, and each `targets` id as the AND of
 * every socket that feeds it.
 */
export type SocketDef = {
  id: string;
  x: number;
  y: number;
  targets?: string[];
};

/** A brass storm cannon firing bolts level along y every `periodTicks`. */
export type CannonDef = {
  id: string;
  x: number;
  y: number;
  dir: 1 | -1;
  periodTicks: number;
  /** First shot at this tick (default 0). */
  offsetTicks?: number;
  /** px/s, default 240. */
  boltSpeed?: number;
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export type ChainTargetKind =
  | 'ring'
  | 'post'
  | 'socket'
  | 'node'
  | 'crate'
  | 'weight'
  | 'echo'
  | 'mite'
  /** A sentinel's collar ring (`enemyChain.ts`). */
  | 'sentinel'
  /** A pulley wheel: the chain runs over it to its load (`pulleys.ts`). */
  | 'pulley'
  | 'lever'
  /** A boss's shackle point (`ShacklePoint`, `SimulationState.shackles`). */
  | 'shackle'
  /** A sluice's handle ring, sliding in its slot (`sluices.ts`). */
  | 'sluice'
  /** A counterweight lift's cage ring (`lifts.ts`). */
  | 'lift'
  /** A sanctum bell's crown ring: each reel rings it (`bells.ts`). */
  | 'bell'
  /** A crystal prism's collar ring: a reel turns it (`prisms.ts`). */
  | 'prism'
  /** An iron rook's back ring: Fixed; strength 4 topples it (`rooks.ts`). */
  | 'rook'
  /** A bolt turret's tail ring: Fixed; tied, it locks (`turrets.ts`). */
  | 'turret'
  /** A drive gear's rim ring: Fixed, riding the rim (`driveGears.ts`). */
  | 'gear'
  /** A chime bat: Light, hooked in flight (`bats.ts`, `BAT_CHAIN_API.md`). */
  | 'bat';

/** What a hook bit. `ox`/`oy`: the bite on a crate, from its top-left. */
export type ChainTarget = {
  kind: ChainTargetKind;
  id: string;
  ox: number;
  oy: number;
};

export type ChainTie = {
  /** `winch`: a winch post (`lifts.ts`). `bind`: a bind's B end (`bind.ts`). */
  kind: 'post' | 'ring' | 'socket' | 'winch' | 'bind';
  id: string;
  x: number;
  y: number;
};

export type ChainPhase = 'flying' | 'attached' | 'tied' | 'retract';

export type ChainState = {
  id: number;
  /** -1 for you, else the echo's index. */
  owner: number;
  phase: ChainPhase;
  /** The hook (flying / retracting), or the bite once attached. */
  x: number;
  y: number;
  /** Flight per tick. */
  vx: number;
  vy: number;
  /** Retract ticks left. */
  ticks: number;
  /** A retracting miss keeps its owner from throwing until it's back. */
  blocking: boolean;
  target: ChainTarget | null;
  tie: ChainTie | null;
  /** Current length L. */
  length: number;
  tension: 'slack' | 'taut' | 'over';
  /** Consecutive red ticks. */
  overTicks: number;
  /** Ticks left charged by a cannon bolt. */
  charged: number;
  /** Ticks its tethered enemy has been chewing. */
  chewTicks: number;
  /** Its holder reels this tick. */
  reeling: boolean;
  /** Its holder is being hauled toward the target this tick. */
  hauled: boolean;
  /** Something out-pulled it this tick. */
  strained: boolean;
  /** A reeled enemy reached the reeler (stunned once on arrival). */
  arrived: boolean;
  /** This reel already flashed "too heavy". */
  heavyShown: boolean;
  /** Both ends at the end of last tick (who moved away?). */
  hx: number;
  hy: number;
  tx: number;
  ty: number;
  /** A bind: end B (`target` is A; `tie` rides B). See `bind.ts`. */
  bind?: BindLink;
  /** A bind's second hook in flight: the id of the chain it binds. */
  bindFor?: number;
};

export type SwingState = {
  /** sin and cos of the angle from straight down (+ = east of the anchor). */
  sin: number;
  cos: number;
  /** Angular velocity (rad/s, + swings east). */
  omega: number;
  /** One pump per half swing. */
  pumped: boolean;
  lastPumpTick: number;
  /** Settled: hanging still (counts as a grounded mount). */
  still: boolean;
};

export type ChainOwnerState = {
  status: 'ready' | 'out' | 'tied' | 'broken';
  /** Ticks left until a broken chain reforges. */
  reforge: number;
  chainId: number;
  prevPress: boolean;
  /** Ticks the current press has been held (0 when up). */
  pressTicks: number;
  /** The current press threw, untied or did nothing: it never reels or taps. */
  pressSpent: boolean;
  prevLeft: boolean;
  prevRight: boolean;
  /** Tick this actor last took its turn (stalled/frozen echoes don't). */
  steppedTick: number;
  swing: SwingState | null;
  /** Flying from a swing release (no air control until it lands or hooks). */
  launched: boolean;
  /** The current press aims a bind's second hook 45° up (`bind.ts`). */
  bindUp?: boolean;
  /** This dry press recalls your tie if held on (Quick-Release). */
  recall?: boolean;
};

export type BoltState = {
  id: number;
  cannonId: string;
  x: number;
  y: number;
  /** px per tick, signed. */
  vx: number;
};

export type CounterweightState = {
  /** Centre y. */
  y: number;
  lashed: boolean;
  /** A reel moved it this tick (its door doesn't pull). */
  reeledTick: number;
  /** Centre x of a spring-drum weight (a track weight stays at `def.x`). */
  x?: number;
};

export type ChainKit = {
  armed: boolean;
  tier: 1 | 2 | 3;
  maxLength: number;
  strength: number;
  /** px per tick. */
  reelPx: number;
  overTicks: number;
  showArc: boolean;
  /** Binding Clasp: a tap while hooked fires a second hook (`bind.ts`). */
  bind: boolean;
  /** Quick-Release: a 0.5 s dry hold recalls your tied or bound chain. */
  quickRelease: boolean;
};

export type ChainWorldState = {
  kit: ChainKit;
  /** [0] is you, [i + 1] is echo i. */
  owners: ChainOwnerState[];
  chains: ChainState[];
  nextId: number;
  weights: Record<string, CounterweightState>;
  bolts: BoltState[];
  nextBoltId: number;
  /** Each socket's power this tick. */
  powered: Record<string, boolean>;
  /** Each pulley wheel's far segment (`pulleys.ts`). */
  pulleys?: Record<string, PulleyState>;
  /** Each counterweight lift's travel (`lifts.ts`). */
  cageLifts?: Record<string, CageLiftState>;
  /** Each drive gear's rotation and hold (`driveGears.ts`). */
  driveGears?: Record<string, DriveGearState>;
};

const freshOwner = (): ChainOwnerState => ({
  status: 'ready',
  reforge: 0,
  chainId: 0,
  prevPress: false,
  pressTicks: 0,
  pressSpent: false,
  prevLeft: false,
  prevRight: false,
  steppedTick: -1,
  swing: null,
  launched: false,
});

export const chainKitFor = (level: LevelDef): ChainKit => {
  const def = level.chain;
  const tier = def?.tier ?? 1;
  return {
    armed: Boolean(def),
    tier,
    maxLength: CHAIN_TIER_LENGTH[tier],
    strength: tier === 1 ? 1 : 2,
    reelPx: (def?.ratchet ? CHAIN_RATCHET_REEL_SPEED : CHAIN_REEL_SPEED) / 60,
    overTicks: def?.tempered ? CHAIN_TEMPERED_OVER_TICKS : CHAIN_OVER_TICKS,
    showArc: Boolean(def?.showArc),
    bind: Boolean(def?.bind),
    quickRelease: Boolean(def?.quickRelease),
  };
};

/** Whether a chamber uses any chain rule (otherwise its state is null). */
export const levelUsesChain = (level: LevelDef): boolean =>
  Boolean(
    level.chain ||
    level.counterweights?.length ||
    level.cannons?.length ||
    level.sockets?.length ||
    level.arcNodes?.length ||
    level.pulleys?.length ||
    level.cageLifts?.length ||
    level.winches?.length ||
    level.driveGears?.length
  );

export const createChainState = (
  level: LevelDef,
  ghostCount: number
): ChainWorldState | null => {
  if (!levelUsesChain(level)) return null;
  const weights: Record<string, CounterweightState> = {};
  for (const cw of level.counterweights ?? []) {
    weights[cw.id] = {
      y: cw.lash ? cw.lash.y : cw.rest,
      lashed: Boolean(cw.lash),
      reeledTick: -1,
      ...(isSpringDrum(cw) ? { x: cw.x } : {}),
    };
  }
  const powered: Record<string, boolean> = {};
  for (const s of level.sockets ?? []) powered[s.id] = false;
  const chains: ChainState[] = [];
  let nextId = 1;
  for (const p of level.pulleys ?? []) {
    if (!p.preTied) continue;
    const post = (level.posts ?? []).find((q) => q.id === p.preTied);
    if (!post) continue;
    const knot = postKnot(post);
    chains.push({
      id: nextId,
      owner: -99,
      phase: 'tied',
      x: knot.x,
      y: knot.y,
      vx: 0,
      vy: 0,
      ticks: 0,
      blocking: false,
      target: { kind: 'pulley', id: p.id, ox: 0, oy: 0 },
      tie: { kind: 'post', id: post.id, x: knot.x, y: knot.y },
      length: Math.max(1, dist(knot, p)),
      tension: 'taut',
      overTicks: 0,
      charged: 0,
      chewTicks: 0,
      reeling: false,
      hauled: false,
      strained: false,
      arrived: false,
      heavyShown: false,
      hx: knot.x,
      hy: knot.y,
      tx: p.x,
      ty: p.y,
    });
    nextId += 1;
  }
  return {
    kit: chainKitFor(level),
    owners: Array.from({ length: ghostCount + 1 }, freshOwner),
    chains,
    nextId,
    weights,
    bolts: [],
    nextBoltId: 1,
    powered,
    pulleys: createPulleyStates(level),
    cageLifts: createCageLiftStates(level),
    ...(level.driveGears?.length
      ? { driveGears: createDriveGearStates(level) }
      : {}),
  };
};

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };

const len = (x: number, y: number): number => Math.sqrt(x * x + y * y);
const dist = (a: Point, b: Point): number => len(b.x - a.x, b.y - a.y);

/** An actor's hand: its centre (feet − 19). Hooks leave from here. */
export const chainHand = (a: ActorState): Point => ({
  x: a.x + ACTOR_W / 2,
  y: a.y + HAND_Y,
});

/**
 * Earliest t ∈ [0, 1] where p0→p1 comes within r of c, or Infinity. A path
 * that starts inside never "enters" (a hook doesn't bite what it left from).
 */
const segCircle = (p0: Point, p1: Point, c: Point, r: number): number => {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const fx = p0.x - c.x;
  const fy = p0.y - c.y;
  const cc = fx * fx + fy * fy - r * r;
  if (cc <= 0) return Infinity;
  const a = dx * dx + dy * dy;
  if (a === 0) return Infinity;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * cc;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 && t <= 1 ? t : Infinity;
};

/** Earliest t ∈ [0, 1] where p0→p1 enters a box from outside, or Infinity. */
const segBox = (p0: Point, p1: Point, b: Box): number => {
  if (p0.x > b.x && p0.x < b.x + b.w && p0.y > b.y && p0.y < b.y + b.h) {
    return Infinity;
  }
  let t0 = 0;
  let t1 = 1;
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const axes: Array<[number, number, number, number]> = [
    [p0.x, dx, b.x, b.x + b.w],
    [p0.y, dy, b.y, b.y + b.h],
  ];
  for (const [p, d, lo, hi] of axes) {
    if (d === 0) {
      if (p < lo || p > hi) return Infinity;
      continue;
    }
    let ta = (lo - p) / d;
    let tb = (hi - p) / d;
    if (ta > tb) [ta, tb] = [tb, ta];
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return Infinity;
  }
  return t0;
};

/** Whether segments a–b and c–d cross (or touch). */
const segmentsCross = (a: Point, b: Point, c: Point, d: Point): boolean => {
  const cross = (o: Point, p: Point, q: Point): number =>
    (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0) || d1 === 0 || d2 === 0) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0) || d3 === 0 || d4 === 0) &&
    !(d1 === 0 && d2 === 0 && d3 === 0 && d4 === 0)
  );
};

const segmentHitsBox = (a: Point, b: Point, box: Box): boolean =>
  segBox(a, b, box) !== Infinity;

const nearSegment = (
  x: number,
  y: number,
  a: Point,
  b: Point,
  r: number
): boolean => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  let f = l2 > 0 ? ((x - a.x) * vx + (y - a.y) * vy) / l2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - x;
  const dy = a.y + vy * f - y;
  return dx * dx + dy * dy <= r * r;
};

const boxesOverlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const platBox = (p: PlatformDef): Box => ({
  x: p.x,
  y: p.y,
  w: p.width,
  h: p.height,
});

/** A floor post's knot (hand height), or a bracket post's ring. */
export const postKnot = (p: ChainPostDef): Point => ({
  x: p.x,
  y: p.bracket ? p.y : p.y - POST_KNOT_HEIGHT,
});

const crateWeight = (def: CrateDef | undefined): number =>
  def?.material === 'stone' ? 4 : def?.material === 'iron' ? 2 : 1;

// ---------------------------------------------------------------------------
// Ends of a chain
// ---------------------------------------------------------------------------

const slotOf = (actor: ActorState): number =>
  actor.isGhost ? actor.ghostIndex + 1 : 0;

const ownerActor = (
  state: SimulationState,
  owner: number
): ActorState | null =>
  owner === -1
    ? state.player
    : owner >= 0
      ? (state.ghosts[owner] ?? null)
      : null;

const ownerOf = (actor: ActorState): number =>
  actor.isGhost ? actor.ghostIndex : -1;

/** Where a chain's target end is now, or null if it's gone. */
export const chainTargetPoint = (
  state: SimulationState,
  t: ChainTarget
): Point | null => {
  const { level } = state;
  switch (t.kind) {
    case 'ring': {
      const r = (level.rings ?? []).find((x) => x.id === t.id);
      // Anchor Arrow rings are rings too (`anchorArrow.ts`).
      return r ? ringPoint(state, r) : anchorRingPoint(state, t.id);
    }
    case 'post': {
      const p = (level.posts ?? []).find((x) => x.id === t.id);
      return p ? postKnot(p) : null;
    }
    case 'socket': {
      const s = (level.sockets ?? []).find((x) => x.id === t.id);
      return s ? { x: s.x, y: s.y } : null;
    }
    case 'node': {
      const n = (level.arcNodes ?? []).find((x) => x.id === t.id);
      return n ? nodeHookPoint(n) : null;
    }
    case 'crate': {
      const c = state.crates.find((x) => x.id === t.id);
      return c ? { x: c.x + t.ox, y: c.y + t.oy } : null;
    }
    case 'weight': {
      const def = (level.counterweights ?? []).find((x) => x.id === t.id);
      const st = state.chain?.weights[t.id];
      return def && st ? { x: st.x ?? def.x, y: st.y } : null;
    }
    case 'echo': {
      const g = state.ghosts[Number(t.id)];
      if (!g || !(g.alive || g.fate === 'petrified')) return null;
      return { x: g.x + ACTOR_W / 2, y: g.y + ACTOR_H / 2 };
    }
    case 'mite': {
      const m = state.mites.find((x) => x.id === t.id);
      return m ? { x: m.x, y: m.y - MITE_COLLAR } : null;
    }
    case 'sentinel':
      return sentinelChainPoint(state, t.id);
    case 'pulley':
      return pulleyWheel(level, t.id);
    case 'lever': {
      const lv = (level.levers ?? []).find((x) => x.id === t.id);
      return lv ? { x: lv.x, y: lv.y - LEVER_BALL_HEIGHT } : null;
    }
    case 'shackle': {
      const s = (state.shackles ?? []).find((x) => x.id === t.id);
      return s ? { x: s.x, y: s.y } : null;
    }
    case 'sluice':
      return sluiceRingPoint(state, t.id);
    case 'lift':
      return cageLiftRingPoint(state, t.id);
    case 'bell': {
      const b = sanctumBells(level).find((x) => x.id === t.id);
      const box = b ? bellBox(b) : null;
      return box ? { x: box.x + t.ox, y: box.y + t.oy } : null;
    }
    case 'prism':
      return prismCollarPoint(level, t.id);
    case 'rook':
      return rookRingPoint(state, t.id);
    case 'turret':
      return turretRingPoint(state, t.id);
    case 'gear':
      return driveGearRingPoint(state, t.id);
    case 'bat':
      return batChainPoint(state.bats, t.id);
  }
};

/** Where a chain's holder end is: the tie, or its owner's hand. */
export const chainHolderPoint = (
  state: SimulationState,
  c: ChainState
): Point | null => {
  if (c.tie) return { x: c.tie.x, y: c.tie.y };
  const a = ownerActor(state, c.owner);
  return a ? chainHand(a) : null;
};

/** Both ends of a chain in play (for drawing and tests). */
export const chainEnds = (
  state: SimulationState,
  c: ChainState
): { holder: Point; target: Point } | null => {
  const holder = chainHolderPoint(state, c);
  if (!holder) return null;
  if (c.phase === 'attached' || c.phase === 'tied') {
    const target = c.target ? chainTargetPoint(state, c.target) : null;
    return target ? { holder, target } : null;
  }
  return { holder, target: { x: c.x, y: c.y } };
};

/** How much a target weighs to a reel (Infinity = Fixed). */
export const targetWeight = (
  state: SimulationState,
  t: ChainTarget
): number => {
  if (t.kind === 'crate') {
    const crate = state.crates.find((c) => c.id === t.id);
    if (!crate || crate.hung) return Infinity;
    return crateWeight(state.level.crates.find((c) => c.id === t.id));
  }
  if (t.kind === 'weight') {
    return state.chain?.weights[t.id]?.lashed ? Infinity : 1;
  }
  if (t.kind === 'mite' || t.kind === 'bat') return 1;
  if (t.kind === 'sentinel') return sentinelChainWeight(state, t.id);
  if (t.kind === 'pulley') return pulleyWeight(state, t.id);
  // A feral echo is Medium (Light stunned): `feralTether.ts`.
  if (t.kind === 'echo') return feralChainWeight(state, t);
  return Infinity;
};

/** Whether an actor stands on top of the crate a chain targets. */
const standsOnCrate = (
  state: SimulationState,
  a: ActorState,
  t: ChainTarget
): boolean => {
  if (t.kind !== 'crate' || !a.onGround) return false;
  const crate = state.crates.find((c) => c.id === t.id);
  return (
    crate !== undefined &&
    Math.abs(a.y + ACTOR_H - crate.y) <= 2 &&
    a.x + ACTOR_W > crate.x + 2 &&
    a.x < crate.x + crate.size - 2
  );
};

const isBraced = (state: SimulationState, a: ActorState): boolean => {
  if (!a.onGround) return false;
  const feet = a.y + ACTOR_H;
  const cx = a.x + ACTOR_W / 2;
  return (state.level.braces ?? []).some(
    (b) => Math.abs(feet - b.y) <= 2 && cx >= b.x - 2 && cx <= b.x + b.width + 2
  );
};

const ownerState = (
  w: ChainWorldState,
  owner: number
): ChainOwnerState | undefined =>
  owner >= -1 ? w.owners[owner + 1] : undefined;

/** A holder end that stays put whatever pulls on it. */
const holderResists = (state: SimulationState, c: ChainState): boolean => {
  if (c.tie) return true;
  const a = ownerActor(state, c.owner);
  if (!a?.alive) return true;
  const o = state.chain ? ownerState(state.chain, c.owner) : undefined;
  if (o && o.steppedTick !== state.tick) return true; // stalled or frozen
  return isBraced(state, a);
};

// ---------------------------------------------------------------------------
// Moving bodies (with collisions)
// ---------------------------------------------------------------------------

const actorPlatforms = (
  a: ActorState,
  platforms: readonly PlatformDef[]
): PlatformDef[] =>
  platforms.filter((p) =>
    a.isGhost ? p.solidFor !== 'runner' : p.solidFor !== 'echoes'
  );

/** Moves an actor (walls and ceilings stop it; it can land). Returns the move. */
const moveActor = (
  state: SimulationState,
  a: ActorState,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): Point => {
  const plats = actorPlatforms(a, platforms);
  const worldW = Math.max(960, state.level.width ?? 960);
  const x0 = a.x;
  const y0 = a.y;
  if (dx !== 0) {
    a.x = Math.max(32, Math.min(worldW - 32 - ACTOR_W, a.x + dx));
    for (const p of plats) {
      if (p.style === 'ledge') continue;
      if (
        a.x + ACTOR_W > p.x &&
        a.x < p.x + p.width &&
        a.y + ACTOR_H > p.y + 4 &&
        a.y < p.y + p.height - 4
      ) {
        a.x = dx > 0 ? p.x - ACTOR_W : p.x + p.width;
      }
    }
  }
  if (dy !== 0) {
    const prevTop = a.y;
    const prevBottom = a.y + ACTOR_H;
    a.y += dy;
    for (const p of plats) {
      const overX = a.x + ACTOR_W > p.x + 2 && a.x < p.x + p.width - 2;
      if (!overX) continue;
      if (dy > 0 && prevBottom <= p.y + 0.01 && a.y + ACTOR_H > p.y) {
        a.y = p.y - ACTOR_H;
        a.onGround = true;
        a.groundId = p.id;
      } else if (
        dy < 0 &&
        p.style !== 'ledge' &&
        prevTop >= p.y + p.height - 0.01 &&
        a.y < p.y + p.height
      ) {
        a.y = p.y + p.height;
      }
    }
    if (a.y < y0 - 0.001) {
      a.onGround = false;
      a.groundId = '';
      a.rideIdx = -1;
      a.vy = Math.min(a.vy, 0);
    }
  }
  return { x: a.x - x0, y: a.y - y0 };
};

/** Moves a crate along the floor or through the air (walls, floors and ceilings stop it). */
const moveCrate = (
  state: SimulationState,
  crateId: string,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): void => {
  const crate = state.crates.find((c) => c.id === crateId);
  if (!crate) return;
  const plats = platforms.filter((p) => !p.solidFor);
  const worldW = Math.max(960, state.level.width ?? 960);
  const s = crate.size;
  if (dx !== 0) {
    crate.x = Math.max(40, Math.min(worldW - 60 - s, crate.x + dx));
    for (const p of plats) {
      if (p.style === 'ledge') continue;
      const overY = crate.y + s - 4 > p.y && crate.y + 4 < p.y + p.height;
      const overX = crate.x + s > p.x && crate.x < p.x + p.width;
      if (overY && overX) crate.x = dx > 0 ? p.x - s : p.x + p.width;
    }
  }
  if (dy !== 0) {
    const prevTop = crate.y;
    const prevBottom = crate.y + s;
    crate.y += dy;
    for (const p of plats) {
      const overX = crate.x + s > p.x && crate.x < p.x + p.width;
      if (!overX) continue;
      if (dy > 0 && prevBottom <= p.y + 0.01 && crate.y + s > p.y) {
        crate.y = p.y - s;
      } else if (
        dy < 0 &&
        p.style !== 'ledge' &&
        prevTop >= p.y + p.height - 0.01 &&
        crate.y < p.y + p.height
      ) {
        crate.y = p.y + p.height;
      }
    }
    crate.vy = 0;
  }
  // Nobody ends up inside it: a body it was dragged into steps aside.
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive) continue;
    const box = { x: a.x, y: a.y + 4, w: ACTOR_W, h: ACTOR_H - 8 };
    if (!boxesOverlap(box, { x: crate.x, y: crate.y, w: s, h: s })) continue;
    if (a.y + ACTOR_H <= crate.y + 10) continue;
    a.x = a.x + ACTOR_W / 2 < crate.x + s / 2 ? crate.x - ACTOR_W : crate.x + s;
  }
};

/** Moves a chain's target (crate, counterweight, mite) by (dx, dy). */
export const moveTarget = (
  state: SimulationState,
  t: ChainTarget,
  dx: number,
  dy: number,
  platforms: readonly PlatformDef[]
): void => {
  if (t.kind === 'crate') {
    // A Heavy block only slides, and stops at bodies (`heavyCrates.ts`).
    if (isHeavyCrate(state.level, t.id)) {
      const hx = heavySlideDx(state, t.id, dx, platforms);
      moveCrate(state, t.id, hx, 0, platforms);
      return;
    }
    moveCrate(state, t.id, dx, dy, platforms);
  } else if (t.kind === 'weight') {
    const def = (state.level.counterweights ?? []).find((c) => c.id === t.id);
    const st = state.chain?.weights[t.id];
    if (!def || !st || st.lashed) return;
    // A spring-drum weight has no track (`springDrums.ts`).
    if (isSpringDrum(def)) {
      moveSpringWeight(def, st, dx, dy, platforms);
      return;
    }
    shiftCounterweight(
      state,
      def.id,
      st,
      Math.max(def.top, Math.min(def.bottom, st.y + dy))
    );
  } else if (t.kind === 'mite') {
    const m = state.mites.find((x) => x.id === t.id);
    if (!m) return;
    const nx = m.x + dx;
    const box = {
      x: nx - MITE_WIDTH / 2,
      y: m.y - MITE_HURT_HEIGHT + 4,
      w: MITE_WIDTH,
      h: MITE_HURT_HEIGHT - 8,
    };
    const walled = platforms.some(
      (p) => p.style !== 'ledge' && !p.solidFor && boxesOverlap(box, platBox(p))
    );
    if (!walled) m.x = nx;
    // Lifted only by a steep pull; it falls again by itself.
    if (dy < 0) m.y += dy;
  } else if (t.kind === 'sentinel') {
    dragSentinel(state, t.id, dx, platforms);
  } else if (t.kind === 'echo') {
    dragFeral(state, t, dx, platforms);
  } else if (t.kind === 'bat') {
    moveBat(state.bats, t.id, dx, dy, platforms);
  }
};

// ---------------------------------------------------------------------------
// Owner state changes
// ---------------------------------------------------------------------------

const chainById = (w: ChainWorldState, id: number): ChainState | undefined =>
  id > 0 ? w.chains.find((c) => c.id === id) : undefined;

/** The chain an actor holds (flying or attached, not tied). */
export const heldChain = (
  state: SimulationState,
  actor: ActorState
): ChainState | null => {
  const w = state.chain;
  const o = w?.owners[slotOf(actor)];
  if (!w || !o) return null;
  const c = chainById(w, o.chainId);
  return c && (c.phase === 'flying' || c.phase === 'attached') ? c : null;
};

/** An actor's chain owner state (status, reforge, swing). */
export const chainOwner = (
  state: SimulationState,
  actor: ActorState
): ChainOwnerState | null => state.chain?.owners[slotOf(actor)] ?? null;

export const startRetract = (
  w: ChainWorldState,
  c: ChainState,
  blocking: boolean
): void => {
  c.phase = 'retract';
  c.ticks = CHAIN_RETRACT_TICKS;
  c.blocking = blocking;
  c.reeling = false;
  c.tie = null;
  const o = ownerState(w, c.owner);
  if (o && o.chainId === c.id) {
    o.swing = null;
    if (!blocking) {
      o.status = 'ready';
      o.chainId = 0;
    }
  }
};

export const breakChain = (
  state: SimulationState,
  c: ChainState,
  reason: 'tension' | 'chew' | 'cut' | 'lost'
): void => {
  const w = state.chain;
  if (!w) return;
  const ends = chainEnds(state, c);
  const mx = ends ? (ends.holder.x + ends.target.x) / 2 : c.x;
  const my = ends ? (ends.holder.y + ends.target.y) / 2 : c.y;
  state.events.push(
    `chain-break:${c.id}:${Math.round(mx)}:${Math.round(my)}:${reason}`
  );
  w.chains = w.chains.filter((x) => x !== c);
  const o = ownerState(w, c.owner);
  if (o && o.chainId === c.id) {
    o.status = 'broken';
    o.reforge = CHAIN_REFORGE_TICKS;
    o.chainId = 0;
    o.swing = null;
  }
};

/** A tie point (post knot, ring or socket) within reach of `p`. */
const tiePointNear = (
  state: SimulationState,
  p: Point,
  except: ChainTarget | null
): ChainTie | null => {
  const { level } = state;
  const r2 = CHAIN_TIE_RANGE * CHAIN_TIE_RANGE;
  const near = (x: number, y: number): boolean =>
    (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) <= r2;
  const same = (kind: string, id: string): boolean =>
    except !== null && except.kind === kind && except.id === id;
  for (const post of level.posts ?? []) {
    const k = postKnot(post);
    if (near(k.x, k.y) && !same('post', post.id)) {
      return { kind: 'post', id: post.id, x: k.x, y: k.y };
    }
  }
  // Winch posts (`lifts.ts`).
  for (const k of winchKnots(level)) {
    if (near(k.x, k.y)) return { kind: 'winch', id: k.id, x: k.x, y: k.y };
  }
  const rings = (level.rings ?? []).map((r) => ({
    ...ringPoint(state, r),
    id: r.id,
  }));
  for (const r of [...rings, ...liveAnchorRings(state)]) {
    if (near(r.x, r.y) && !same('ring', r.id)) {
      return { kind: 'ring', id: r.id, x: r.x, y: r.y };
    }
  }
  for (const s of level.sockets ?? []) {
    if (near(s.x, s.y) && !same('socket', s.id)) {
      return { kind: 'socket', id: s.id, x: s.x, y: s.y };
    }
  }
  return null;
};

/** Letting go of a swing throws you along it (no air control until you land). */
const launchFromSwing = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  c: ChainState
): void => {
  const s = o.swing;
  if (!s) return;
  let vx = c.length * s.omega * s.cos;
  let vy = -c.length * s.omega * s.sin;
  const sp = len(vx, vy);
  if (sp > SWING_LAUNCH_CAP) {
    vx = (vx * SWING_LAUNCH_CAP) / sp;
    vy = (vy * SWING_LAUNCH_CAP) / sp;
  }
  actor.vy = vy;
  actor.knockVx = vx;
  actor.knockTicks = 1;
  actor.swingLaunched = true;
  if (vx !== 0) actor.facing = vx > 0 ? 1 : -1;
  o.launched = true;
  o.swing = null;
  state.events.push(
    `swing-launch:${ownerOf(actor)}:${Math.round(vx)}:${Math.round(vy)}`
  );
};

/** A short press while holding a chain: tie it off here, or let go. */
const tapHeldChain = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  c: ChainState
): void => {
  const w = state.chain;
  if (!w) return;
  const h = chainHand(actor);
  const tie = tiePointNear(state, h, c.target);
  const tp = c.target ? chainTargetPoint(state, c.target) : null;
  // Daily 80: a locked post won't take the knot; the chain comes home.
  const post =
    tie?.kind === 'post'
      ? state.level.posts?.find((p) => p.id === tie.id)
      : undefined;
  if (tie && tp && post && postLocked(state, post)) {
    startRetract(w, c, false);
    state.events.push(`chain-slipped:${c.owner}:${post.id}`);
    return;
  }
  if (tie && tp) {
    c.tie = tie;
    c.phase = 'tied';
    c.reeling = false;
    // Tying never pulls: a knot a little farther off pays out to fit.
    c.length = Math.max(c.length, dist(tie, tp));
    o.status = 'tied';
    o.swing = null;
    state.events.push(`chain-tied:${c.owner}:${tie.kind}:${tie.id}`);
    return;
  }
  // Binding Clasp: the tap fires a second hook instead (`bind.ts`).
  if (fireBindHook(state, actor, o, c)) return;
  if (o.swing) launchFromSwing(state, actor, o, c);
  startRetract(w, c, false);
  state.events.push(`chain-released:${c.owner}`);
};

/** Throws the hook from the hand: level, or 45° up with Jump held. */
const fireHook = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  up: boolean
): ChainState => {
  const w = state.chain!;
  const h = chainHand(actor);
  const step = CHAIN_HOOK_SPEED / 60;
  const diag = step * Math.SQRT1_2;
  const c: ChainState = {
    id: w.nextId,
    owner: ownerOf(actor),
    phase: 'flying',
    x: h.x,
    y: h.y,
    vx: actor.facing * (up ? diag : step),
    vy: up ? -diag : 0,
    ticks: 0,
    blocking: false,
    target: null,
    tie: null,
    length: 0,
    tension: 'slack',
    overTicks: 0,
    charged: 0,
    chewTicks: 0,
    reeling: false,
    hauled: false,
    strained: false,
    arrived: false,
    heavyShown: false,
    hx: h.x,
    hy: h.y,
    tx: h.x,
    ty: h.y,
  };
  w.nextId += 1;
  w.chains.push(c);
  o.status = 'out';
  o.chainId = c.id;
  o.launched = false;
  state.events.push(`chain-fired:${c.owner}:${up ? 45 : 0}`);
  return c;
};

// ---------------------------------------------------------------------------
// Quick-Release (`chain_system.md` §3.5, §8; `QUICKRELEASE_API.md`)
// ---------------------------------------------------------------------------

/** Whether a chamber hands out Quick-Release. */
export const levelUsesQuickRelease = (level: LevelDef): boolean =>
  Boolean(level.chain?.quickRelease);

/**
 * A dry press held on (nothing in hand, no knot in reach): on its 30th
 * tick your tied or bound chain zips home from wherever it is, as an untie
 * would. Letting go sooner cancels it; the recalling press is spent.
 */
const stepQuickRelease = (
  state: SimulationState,
  o: ChainOwnerState,
  press: boolean
): void => {
  const w = state.chain;
  if (!press || !w) {
    o.recall = false;
    return;
  }
  if (o.pressTicks < QUICK_RELEASE_TICKS) return;
  o.recall = false;
  const c = chainById(w, o.chainId);
  if (o.status !== 'tied' || !c || c.phase !== 'tied') return;
  const at = c.tie ?? c;
  startRetract(w, c, false);
  state.events.push(
    `chain-recalled:${c.owner}:${c.id}:${Math.round(at.x)}:${Math.round(at.y)}`
  );
};

/** 0..1 while a Quick-Release hold builds (the HUD fill), else null. */
export const recallProgress = (
  state: SimulationState,
  actor: ActorState
): number | null => {
  const o = state.chain?.owners[slotOf(actor)];
  if (!o?.recall || o.status !== 'tied') return null;
  return Math.min(1, o.pressTicks / QUICK_RELEASE_TICKS);
};

// ---------------------------------------------------------------------------
// Per-actor turn (before its physics)
// ---------------------------------------------------------------------------

/**
 * An actor's chain inputs for this tick, before its physics. Returns true
 * when the chain moved the actor itself (hanging or swinging): the caller
 * then skips its ordinary physics this tick.
 */
export const chainStepActor = (
  state: SimulationState,
  actor: ActorState,
  input: InputBitmask,
  platforms: readonly PlatformDef[]
): boolean => {
  const w = state.chain;
  if (!w?.kit.armed) return false;
  if (state.level.chain?.fromKey && !state.keyCollected) return false;
  const o = w.owners[slotOf(actor)];
  if (!o || !actor.alive) return false;
  o.steppedTick = state.tick;
  const left = (input & INPUT_LEFT) !== 0;
  const right = (input & INPUT_RIGHT) !== 0;
  const leftRise = left && !o.prevLeft;
  const rightRise = right && !o.prevRight;
  o.prevLeft = left;
  o.prevRight = right;

  // A feral echo drops what it holds (a tied chain stays) and hunts.
  if (actor.strain === 'feral') {
    const held = heldChain(state, actor);
    if (held) {
      startRetract(w, held, false);
      state.events.push(`chain-released:${held.owner}`);
    }
    o.prevPress = false;
    o.pressTicks = 0;
    o.recall = false;
    return false;
  }

  const press = (input & INPUT_CHAIN) !== 0;
  const rising = press && !o.prevPress;
  const falling = !press && o.prevPress;
  o.prevPress = press;
  let held = heldChain(state, actor);
  // Daily 60: a runner-only kit. An echo has no chain to throw.
  const chainless = actor.isGhost && state.level.chain?.runnerOnly === true;

  if (rising) {
    o.pressTicks = 1;
    o.pressSpent = true;
    o.recall = false;
    if (held?.phase === 'attached') {
      o.pressSpent = false;
    } else if (!held) {
      const h = chainHand(actor);
      const knot =
        w.chains.find(
          (c) =>
            c.phase === 'tied' &&
            c.tie !== null &&
            dist(h, c.tie) <= CHAIN_TIE_RANGE
        ) ?? bindEndNear(state, h);
      if (knot) {
        // Untie: the chain zips back to whoever owns it.
        const owner = ownerState(w, knot.owner);
        startRetract(w, knot, false);
        if (owner && owner.chainId === knot.id) {
          owner.status = 'ready';
          owner.chainId = 0;
        }
        state.events.push(`chain-untied:${knot.owner}:${ownerOf(actor)}`);
      } else if (unhookChainBridge(state, h, ownerOf(actor))) {
        // A press at a chain bridge's anchor ring unhooks it.
      } else if (o.status === 'ready' && !chainless) {
        const up = (input & INPUT_JUMP) !== 0;
        // Jump pressed on the same tick as the throw only aims it: you
        // don't jump, so a grounded 45° throw is possible.
        if (up && !actor.prevJumpPressed) actor.prevJumpPressed = true;
        fireHook(state, actor, o, up);
      } else {
        state.events.push(`chain-dry:${ownerOf(actor)}`);
        // Quick-Release: held on, this dry press recalls your tie.
        o.recall = w.kit.quickRelease && o.status === 'tied';
      }
    }
  } else if (press) {
    o.pressTicks += 1;
  }
  if (o.recall) stepQuickRelease(state, o, press);
  // Binding Clasp: Jump with the press aims the second hook (`bind.ts`).
  if (w.kit.bind) bindInput(state, actor, o, input, rising, falling);

  if (falling) {
    if (
      !o.pressSpent &&
      o.pressTicks <= CHAIN_TAP_TICKS &&
      held?.phase === 'attached'
    ) {
      tapHeldChain(state, actor, o, held);
      held = heldChain(state, actor);
    }
    o.pressTicks = 0;
  }

  if (held?.phase === 'attached') {
    held.reeling = press && !o.pressSpent && o.pressTicks > CHAIN_TAP_TICKS;
  }

  // In water there's no swinging: you swim on the chain (`water.ts`).
  if (o.swing && held?.phase === 'attached' && !actorInWater(state, actor)) {
    return stepSwing(
      state,
      actor,
      o,
      held,
      input,
      leftRise,
      rightRise,
      platforms
    );
  }
  o.swing = null;
  return false;
};

// ---------------------------------------------------------------------------
// Hanging and swinging
// ---------------------------------------------------------------------------

/** One pump: +8° of amplitude (60° cap), once per half swing, toward the motion. */
const pump = (s: SwingState, L: number, dir: 1 | -1, tick: number): boolean => {
  const speed = Math.abs(s.omega) * L;
  const expected: 1 | -1 =
    speed >= 20
      ? s.omega > 0
        ? 1
        : -1
      : Math.abs(s.sin) > 0.05
        ? s.sin > 0
          ? -1
          : 1
        : dir;
  if (dir !== expected || s.pumped) return false;
  s.pumped = true;
  s.lastPumpTick = tick;
  s.still = false;
  let cosA = s.cos - (s.omega * s.omega * L) / (2 * GRAVITY);
  cosA = Math.max(-1, Math.min(1, cosA));
  // At the cap a pump just keeps the swing going.
  if (cosA <= COS_MAX + 1e-9) return true;
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const cosNew = Math.max(COS_MAX, cosA * COS_PUMP - sinA * SIN_PUMP);
  const om2 = (2 * GRAVITY * (s.cos - cosNew)) / L;
  s.omega = expected * Math.sqrt(Math.max(0, om2));
  return true;
};

/** Half a pendulum period at this length, in ticks. */
const halfPeriodTicks = (L: number): number =>
  (TAU / 2) * Math.sqrt(L / GRAVITY) * 60;

const stepSwing = (
  state: SimulationState,
  actor: ActorState,
  o: ChainOwnerState,
  c: ChainState,
  input: InputBitmask,
  leftRise: boolean,
  rightRise: boolean,
  platforms: readonly PlatformDef[]
): boolean => {
  const s = o.swing!;
  const w = state.chain!;
  const A = c.target ? chainTargetPoint(state, c.target) : null;
  if (!A) {
    o.swing = null;
    return false;
  }
  if (leftRise !== rightRise) {
    const dir: 1 | -1 = rightRise ? 1 : -1;
    actor.facing = dir;
    if (pump(s, c.length, dir, state.tick)) {
      state.events.push(`swing-pump:${c.owner}`);
    }
  }
  // Reeling while hanging climbs the chain.
  if (c.reeling) c.length = Math.max(CHAIN_MIN_LENGTH, c.length - w.kit.reelPx);
  const L = c.length;
  const prevSign = s.omega > 0 ? 1 : s.omega < 0 ? -1 : 0;
  const dt = DT / SWING_SUBSTEPS;
  for (let k = 0; k < SWING_SUBSTEPS; k += 1) {
    s.omega += -(GRAVITY / L) * s.sin * dt;
    const turn = (s.omega * dt) / TAU;
    const cd = turnCos(turn);
    const sd = turnSin(turn);
    const ns = s.sin * cd + s.cos * sd;
    const nc = s.cos * cd - s.sin * sd;
    const n = Math.sqrt(ns * ns + nc * nc);
    s.sin = ns / n;
    s.cos = nc / n;
  }
  // A half swing without a pump and the hang settles (critically damped,
  // ≈ 1.5 s); pumping once per half swing keeps it going.
  if (state.tick - s.lastPumpTick > halfPeriodTicks(L) * 1.25 + 6) {
    s.omega *= 1 - (2 * Math.sqrt(GRAVITY / L)) / 60;
    s.sin *= SWING_SETTLE;
    s.cos = Math.sqrt(1 - s.sin * s.sin) * (s.cos < 0 ? -1 : 1);
  }
  const sign = s.omega > 0 ? 1 : s.omega < 0 ? -1 : 0;
  if (sign !== 0 && sign !== prevSign) s.pumped = false;
  s.still = Math.abs(s.omega) * L < 4 && Math.abs(s.sin) * L < 1.5;

  const worldW = Math.max(960, state.level.width ?? 960);
  const nx = Math.max(
    32,
    Math.min(worldW - 32 - ACTOR_W, A.x + L * s.sin - ACTOR_W / 2)
  );
  const ny = A.y + L * s.cos - HAND_Y;
  const plats = actorPlatforms(actor, platforms);
  const prevBottom = actor.y + ACTOR_H;
  let landed: PlatformDef | null = null;
  if (ny > actor.y) {
    for (const p of plats) {
      const overX = nx + ACTOR_W > p.x + 2 && nx < p.x + p.width - 2;
      if (overX && prevBottom <= p.y + 0.5 && ny + ACTOR_H >= p.y) landed = p;
    }
  }
  const jump = (input & INPUT_JUMP) !== 0;
  actor.prevJumpPressed = jump;
  actor.coyoteTicks = 0;
  actor.jumpBufferTicks = 0;
  actor.rideIdx = -1;
  actor.mountLocked = false;
  if (landed) {
    actor.x = nx;
    actor.y = landed.y - ACTOR_H;
    actor.vx = 0;
    actor.vy = 0;
    actor.onGround = true;
    actor.groundId = landed.id;
    o.swing = null;
    return true;
  }
  const bonk = plats.some(
    (p) =>
      p.style !== 'ledge' &&
      boxesOverlap({ x: nx, y: ny + 2, w: ACTOR_W, h: ACTOR_H - 4 }, platBox(p))
  );
  if (bonk) {
    s.omega = 0;
  } else {
    actor.x = nx;
    actor.y = ny;
  }
  actor.vx = L * s.omega * s.cos;
  actor.vy = -L * s.omega * s.sin;
  actor.onGround = false;
  actor.groundId = '';
  return true;
};

/** Whether an actor hangs still from its chain (a grounded mount to riders). */
export const chainHangsStill = (
  state: SimulationState,
  actor: ActorState
): boolean => Boolean(state.chain?.owners[slotOf(actor)]?.swing?.still);

// ---------------------------------------------------------------------------
// The world's turn (after every body moved)
// ---------------------------------------------------------------------------

export type ChainContext = {
  /** Everything solid this tick (glass included; each body filters its own). */
  platforms: readonly PlatformDef[];
  failRun: (cause: 'bolt' | 'arc', reason: string) => void;
  endClone: (ghost: ActorState, fate: 'shot' | 'shattered') => void;
};

type Hit = {
  t: number;
  target: ChainTarget | null;
  bite: Point;
  /** It clanked off smooth crystal (stage 106: `chain-smooth`). */
  crystal?: boolean;
};

/** Hooks fly; they bite the first hookable thing on their path or clank off stone. */
const stepHooks = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain!;
  const { level } = state;
  for (const c of w.chains) {
    if (c.phase !== 'flying') continue;
    const actor = ownerActor(state, c.owner);
    if (!actor?.alive) {
      startRetract(w, c, false);
      continue;
    }
    const p0 = { x: c.x, y: c.y };
    const p1 = { x: c.x + c.vx, y: c.y + c.vy };
    let best: Hit | null = null;
    const consider = (
      t: number,
      target: ChainTarget | null,
      bite: Point,
      crystal = false
    ): void => {
      if (t === Infinity) return;
      // A bind's second hook flies past its own A (`bind.ts`).
      if (target && c.bindFor && bindSkips(w, c, target)) return;
      // Hookables win ties with stone.
      if (!best || t < best.t || (t === best.t && target && !best.target)) {
        best = { t, target, bite, crystal };
      }
    };
    const at = (t: number): Point => ({
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
    });
    const point = (kind: ChainTargetKind, id: string, q: Point): void =>
      consider(
        segCircle(p0, p1, q, CHAIN_CATCH_RADIUS),
        { kind, id, ox: 0, oy: 0 },
        q
      );
    for (const r of level.rings ?? [])
      point('ring', r.id, ringPoint(state, r));
    for (const r of liveAnchorRings(state)) point('ring', r.id, r);
    for (const p of level.posts ?? []) point('post', p.id, postKnot(p));
    for (const s of level.sockets ?? []) point('socket', s.id, s);
    for (const n of level.arcNodes ?? []) {
      const lug = nodeHookPoint(n);
      if (lug) point('node', n.id, lug);
    }
    for (const lv of level.levers ?? []) {
      point('lever', lv.id, { x: lv.x, y: lv.y - LEVER_BALL_HEIGHT });
    }
    for (const pl of level.pulleys ?? []) point('pulley', pl.id, pl);
    for (const r of sluiceRings(state)) point('sluice', r.id, r);
    for (const r of cageLiftRings(state)) point('lift', r.id, r);
    for (const r of rookRings(state)) point('rook', r.id, r);
    for (const r of turretRings(state)) point('turret', r.id, r);
    for (const r of driveGearRings(state)) point('gear', r.id, r);
    for (const r of prismCollars(level)) point('prism', r.id, r);
    // A sanctum bell catches the hook anywhere on its body (`bells.ts`).
    for (const bell of sanctumBells(level)) {
      const box = bellBox(bell);
      const t = segBox(p0, p1, box);
      if (t === Infinity) continue;
      const b = at(t);
      const target = {
        kind: 'bell' as const,
        id: bell.id,
        ox: b.x - box.x,
        oy: b.y - box.y,
      };
      consider(t, target, b);
    }
    // A boss's shackle points: its body (`catchBox`) bites the hook onto
    // the ring while exposed, and clanks it off while not.
    for (const s of state.shackles ?? []) {
      // Stage 126: a layered point is passed through by the other layer.
      if (s.layer && s.layer !== (c.owner < 0 ? 'now' : 'echo')) continue;
      const target: ChainTarget = { kind: 'shackle', id: s.id, ox: 0, oy: 0 };
      if (!s.catchBox) {
        if (s.hookable) point('shackle', s.id, s);
        continue;
      }
      const t = segBox(p0, p1, s.catchBox);
      if (t !== Infinity) {
        consider(t, s.hookable ? target : null, s.hookable ? s : at(t));
      }
    }
    for (const crate of state.crates) {
      const box = { x: crate.x, y: crate.y, w: crate.size, h: crate.size };
      const t = segBox(p0, p1, box);
      if (t === Infinity) continue;
      const b = at(t);
      const bx = Math.max(crate.x, Math.min(crate.x + crate.size, b.x));
      const by = Math.max(crate.y, Math.min(crate.y + crate.size, b.y));
      // Daily 71: a glazed ice block skids the hook off like crystal.
      if (isGlazedIceBlock(level, crate.id)) {
        consider(t, null, { x: bx, y: by }, true);
        continue;
      }
      consider(
        t,
        { kind: 'crate', id: crate.id, ox: bx - crate.x, oy: by - crate.y },
        { x: bx, y: by }
      );
    }
    for (const cw of level.counterweights ?? []) {
      const st = w.weights[cw.id];
      if (!st) continue;
      const half = COUNTERWEIGHT_SIZE / 2;
      const cx = st.x ?? cw.x;
      const box = { x: cx - half, y: st.y - half, w: half * 2, h: half * 2 };
      consider(
        segBox(p0, p1, box),
        { kind: 'weight', id: cw.id, ox: 0, oy: 0 },
        { x: cx, y: st.y }
      );
    }
    for (const m of state.mites) {
      const box = {
        x: m.x - MITE_WIDTH / 2,
        y: m.y - MITE_HURT_HEIGHT,
        w: MITE_WIDTH,
        h: MITE_HURT_HEIGHT,
      };
      consider(
        segBox(p0, p1, box),
        { kind: 'mite', id: m.id, ox: 0, oy: 0 },
        { x: m.x, y: m.y - MITE_COLLAR }
      );
    }
    // Chime bats: within 18 px of the centre, in any mode (`bats.ts`).
    for (const b of state.bats) {
      // Daily 59: a hook-proof bat is no chain target (`BatDef.hookProof`).
      if (level.bats?.some((d) => d.id === b.id && d.hookProof)) continue;
      const q = batChainPoint(state.bats, b.id);
      if (!q) continue;
      const target: ChainTarget = { kind: 'bat', id: b.id, ox: 0, oy: 0 };
      consider(segCircle(p0, p1, q, BAT_HOOK_RADIUS), target, q);
    }
    // Sentinels: anywhere on the body, it closes on the collar ring.
    for (const e of enemyHookables(state)) {
      consider(
        segCircle(p0, p1, e.center, e.radius),
        { kind: e.kind, id: e.id, ox: 0, oy: 0 },
        e.bite
      );
    }
    // Older echoes are moving anchors (an echo never hooks a newer actor).
    const limit = c.owner < 0 ? state.ghosts.length : c.owner;
    for (let i = 0; i < limit; i += 1) {
      const g = state.ghosts[i]!;
      if (!g.alive && g.fate !== 'petrified') continue;
      const box = { x: g.x, y: g.y, w: ACTOR_W, h: ACTOR_H };
      consider(
        // One that ran onto the flying hook is bitten (`feralTether.ts`).
        bodyRanOntoHook(p0, box, { x: c.hx, y: c.hy })
          ? 0
          : segBox(p0, p1, box),
        { kind: 'echo', id: String(i), ox: 0, oy: 0 },
        { x: g.x + ACTOR_W / 2, y: g.y + ACTOR_H / 2 }
      );
    }
    // Bare stone clanks it off (ledges, glass and lasers don't stop it);
    // a hook flies through a gate's slit (stage 136, `lattices.ts`).
    for (const p of slitPieces(ctx.platforms, 'hooks')) {
      if (p.style === 'ledge' || p.solidFor || p.id.startsWith('cw-')) continue;
      const t = segBox(p0, p1, platBox(p));
      if (t !== Infinity) consider(t, null, at(t), isCrystal(p));
    }
    const hit = best as Hit | null;
    const h = chainHand(actor);
    if (hit?.target) {
      const L = dist(h, hit.bite);
      // Over a wheel the far side counts too, and the wheel must be free.
      const far =
        hit.target.kind === 'pulley' ? pulleyFarReach(state, hit.target.id) : 0;
      if (L + far > hookReach(w, c) + 0.5) {
        c.x = hit.bite.x;
        c.y = hit.bite.y;
        startRetract(w, c, true);
        state.events.push(`chain-short:${c.owner}`);
        continue;
      }
      c.phase = 'attached';
      c.target = hit.target;
      c.x = hit.bite.x;
      c.y = hit.bite.y;
      c.length = Math.max(CHAIN_MIN_LENGTH, Math.min(w.kit.maxLength, L));
      c.hx = h.x;
      c.hy = h.y;
      c.tx = hit.bite.x;
      c.ty = hit.bite.y;
      c.arrived = false;
      // A lever ball hooked from range: the first reel flips it.
      state.events.push(
        `chain-hooked:${c.owner}:${hit.target.kind}:${hit.target.id}`
      );
      continue;
    }
    if (hit) {
      c.x = hit.bite.x;
      c.y = hit.bite.y;
      startRetract(w, c, true);
      state.events.push(
        `chain-clank:${c.owner}:${Math.round(c.x)}:${Math.round(c.y)}`
      );
      // Smooth crystal: nothing to bite, a white spark (stage 106).
      if (hit.crystal) {
        state.events.push(
          `chain-smooth:${c.owner}:${Math.round(c.x)}:${Math.round(c.y)}`
        );
      }
      continue;
    }
    c.x = p1.x;
    c.y = p1.y;
    if (dist(h, p1) >= hookReach(w, c)) {
      startRetract(w, c, true);
      state.events.push(`chain-short:${c.owner}`);
    }
  }
};

const targetKey = (t: ChainTarget): string => `${t.kind}:${t.id}`;

/** How short a reel can bring this target (it stops at the reeler's feet). */
const stopLength = (state: SimulationState, t: ChainTarget): number =>
  t.kind === 'mite'
    ? MITE_STOP_LENGTH
    : t.kind === 'sentinel'
      ? SENTINEL_STOP_LENGTH
      : chainedFeral(state, t)
        ? FERAL_STOP_LENGTH
        : isSpringWeight(state, t)
          ? SPRING_WEIGHT_STOP
          : t.kind === 'bat'
            ? BAT_STOP_LENGTH
            : CHAIN_MIN_LENGTH;

/** Chains on each target, in a fixed order (first chain id). */
const groupsByTarget = (w: ChainWorldState): ChainState[][] => {
  const map = new Map<string, ChainState[]>();
  for (const c of w.chains) {
    if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
    const key = targetKey(c.target);
    const list = map.get(key);
    if (list) list.push(c);
    else map.set(key, [c]);
  }
  return [...map.values()];
};

type Reeler = { c: ChainState; actor: ActorState; d: number };

/**
 * The reel rule (§3.2): if the reels' summed strength (opposing pulls
 * cancel) reaches the target's weight, it moves toward them at reel speed;
 * otherwise (or when it can't move) each reeler is hauled toward it,
 * unless braced. Chains on the target that aren't reeling hold it at their
 * length: a braced or tied holder out-pulled goes red; an unbraced one is
 * dragged along.
 */
const resolveReels = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain!;
  const S = w.kit.strength;
  for (const group of groupsByTarget(w)) {
    const t = group[0]!.target!;
    const T0 = chainTargetPoint(state, t);
    if (!T0) continue;
    const stop = stopLength(state, t);
    const reelers: Reeler[] = [];
    for (const c of group) {
      if (c.phase !== 'attached' || !c.reeling) continue;
      const actor = ownerActor(state, c.owner);
      if (!actor?.alive) continue;
      // Swinging holders climb in their own step.
      if (ownerState(w, c.owner)?.swing) continue;
      const d = dist(chainHand(actor), T0);
      if (d < c.length - 0.5) {
        // Slack first: reeling takes it up.
        c.length = Math.max(stop, d, c.length - w.kit.reelPx);
        continue;
      }
      if (c.length <= stop + 1e-6) continue;
      // You can't reel up the crate you're standing on.
      if (standsOnCrate(state, actor, t)) continue;
      reelers.push({ c, actor, d });
    }
    if (reelers.length === 0) continue;

    // A bell's crown ring is Fixed: each reel yanks it once (`bells.ts`).
    if (t.kind === 'bell') {
      bellChainYank(state, t.id, reelers.map((r) => r.c.id));
    }
    if (t.kind === 'lever') {
      const lv = (state.level.levers ?? []).find((l) => l.id === t.id);
      const st = state.levers[t.id];
      const pullX = reelers.reduce(
        (sum, r) => sum + (chainHand(r.actor).x - T0.x),
        0
      );
      if (lv && st && pullX !== 0) {
        flipLever(lv, st, pullX > 0 ? 'right' : 'left', state.events);
        state.activeSwitches[lv.id] = st.state === 'right';
      }
    }
    // A prism's collar: a taut reel turns it toward the reelers' side and
    // the hook pops free (`prisms.ts`).
    if (
      t.kind === 'prism' &&
      reelPrism(
        state,
        t.id,
        reelers.map((r) => chainHand(r.actor).x)
      )
    ) {
      for (const r of reelers) startRetract(w, r.c, false);
      continue;
    }
    // A sluice ring slides along its slot under a strong enough reel; at
    // its stop (or too weak) it's Fixed and the reelers are hauled.
    if (
      t.kind === 'sluice' &&
      reelSluice(
        state,
        t.id,
        reelers.map((r) => ({ c: r.c, hand: chainHand(r.actor) })),
        S,
        w.kit.reelPx
      )
    ) {
      continue;
    }

    // Reeled from no footing, a floating crate slides along the water (never
    // up), and in a current it's an anchor you haul yourself to (`water.ts`).
    const float =
      t.kind === 'crate'
        ? floatPull(
            state,
            t.id,
            reelers.map((r) => r.actor)
          )
        : null;
    // From a vent's draft a target below you is an anchor (`vents.ts`).
    const aloft =
      float === null &&
      draftAnchors(
        state,
        reelers.map((r) => ({ actor: r.actor, handY: chainHand(r.actor).y })),
        T0.y
      );
    const W =
      float === 'anchor' || aloft ? Infinity : targetWeight(state, t);
    let fx = 0;
    let fy = 0;
    for (const r of reelers) {
      if (r.d <= 0) continue;
      const h = chainHand(r.actor);
      fx += (S * (h.x - T0.x)) / r.d;
      fy += (S * (h.y - T0.y)) / r.d;
    }
    const net = len(fx, fy);
    // One Chain I on iron: it goes taut and says so (once per reel).
    if (Number.isFinite(W) && net + 1e-9 < W) {
      for (const r of reelers) {
        if (r.c.heavyShown) continue;
        r.c.heavyShown = true;
        state.events.push(`chain-heavy:${r.c.owner}:${t.kind}:${t.id}`);
      }
    }
    let moved = false;
    if (Number.isFinite(W) && net + 1e-9 >= W) {
      let step = w.kit.reelPx;
      for (const r of reelers) {
        step = Math.min(step, Math.max(0, r.d - stop));
      }
      if (step > 0) {
        if (isSpringWeight(state, t)) {
          // Straight to your side at hand height (`springDrums.ts`).
          reelSpringWeight(
            state,
            t.id,
            reelers.map((r) => chainHand(r.actor)),
            w.kit.reelPx,
            ctx.platforms
          );
        } else if (t.kind === 'weight') {
          // Along its track, toward the reelers' hand height (it stops level).
          let goal = 0;
          for (const r of reelers) goal += chainHand(r.actor).y;
          goal /= reelers.length;
          const dy = Math.max(-step, Math.min(step, goal - T0.y));
          if (Math.abs(dy) > 1e-9) {
            moveTarget(state, t, 0, dy, ctx.platforms);
            const st = w.weights[t.id];
            if (st) st.reeledTick = state.tick;
          }
        } else {
          const dy = (fy / net) * step;
          moveTarget(
            state,
            t,
            (fx / net) * step,
            float === 'slide' ? Math.max(0, dy) : dy,
            ctx.platforms
          );
        }
        holdBack(state, group, reelers, t, net, ctx);
        const T1 = chainTargetPoint(state, t);
        moved = Boolean(T1) && dist(T1!, T0) > 0.01;
        if (moved && t.kind === 'mite') {
          const m = state.mites.find((x) => x.id === t.id);
          if (m) m.reeled = true;
        }
        // A reeled bat is dragged: it doesn't fly this tick (`bats.ts`).
        if (moved && t.kind === 'bat') {
          const b = state.bats.find((x) => x.id === t.id);
          if (b) b.dragged = true;
        }
      }
    }
    if (!moved) {
      for (const r of reelers) {
        if (holderResists(state, r.c)) continue;
        const h = chainHand(r.actor);
        const k = Math.min(w.kit.reelPx, r.d - stop) / r.d;
        if (k <= 0) continue;
        moveActor(
          state,
          r.actor,
          (T0.x - h.x) * k,
          (T0.y - h.y) * k,
          ctx.platforms
        );
        r.actor.vy = 0;
        r.c.hauled = true;
      }
    }
    const T2 = chainTargetPoint(state, t);
    if (!T2) continue;
    for (const r of reelers) {
      const nd = dist(chainHand(r.actor), T2);
      r.c.length = Math.max(stop, Math.min(r.c.length, nd));
    }
  }
};

/** Non-reeling chains on a reeled target hold it (red if out-pulled) or drag their holder. */
const holdBack = (
  state: SimulationState,
  group: ChainState[],
  reelers: Reeler[],
  t: ChainTarget,
  net: number,
  ctx: ChainContext
): void => {
  const S = state.chain!.kit.strength;
  const holders = group.filter((c) => !reelers.some((r) => r.c === c));
  // Who resists, and with how much strength in all?
  let resist = 0;
  for (const c of holders) {
    const H = chainHolderPoint(state, c);
    const T = chainTargetPoint(state, t);
    if (!H || !T || dist(H, T) <= c.length + 1e-6) continue;
    if (holderResists(state, c) || net <= S + 1e-9) resist += S;
  }
  for (const c of holders) {
    const H = chainHolderPoint(state, c);
    const T = chainTargetPoint(state, t);
    if (!H || !T) continue;
    const d = dist(H, T);
    if (d <= c.length + 1e-6) continue;
    const excess = d - c.length;
    if (holderResists(state, c) || net <= S + 1e-9) {
      pullTargetTo(state, t, H, c.length, ctx);
      if (net > resist + 1e-9) c.strained = true;
      continue;
    }
    // An unbraced holder is dragged along at the target's speed.
    const a = ownerActor(state, c.owner)!;
    const mv = moveActor(
      state,
      a,
      ((T.x - H.x) * excess) / d,
      ((T.y - H.y) * excess) / d,
      ctx.platforms
    );
    if (len(mv.x, mv.y) + 0.01 < excess) {
      const H2 = chainHolderPoint(state, c)!;
      pullTargetTo(state, t, H2, c.length, ctx);
      c.strained = true;
    }
  }
};

/** Pulls a target back to within `length` of `H` (along the chain, or its track). */
export const pullTargetTo = (
  state: SimulationState,
  t: ChainTarget,
  H: Point,
  length: number,
  ctx: ChainContext
): void => {
  const T = chainTargetPoint(state, t);
  if (!T) return;
  if (t.kind === 'weight' && !isSpringWeight(state, t)) {
    const st = state.chain?.weights[t.id];
    if (!st) return;
    const dx = T.x - H.x;
    if (Math.abs(dx) > length) return;
    const r = Math.sqrt(length * length - dx * dx);
    shiftCounterweight(
      state,
      t.id,
      st,
      Math.max(H.y - r, Math.min(H.y + r, st.y))
    );
    return;
  }
  // A feral is pulled back along the floor (`feralTether.ts`).
  if (t.kind === 'echo') {
    leashFeral(state, t, H, length, ctx.platforms);
    return;
  }
  const d = dist(H, T);
  if (d <= length) return;
  const k = (d - length) / d;
  moveTarget(state, t, (H.x - T.x) * k, (H.y - T.y) * k, ctx.platforms);
};

/** Whether a crate rides something the engine moves (a mover deck or a belt). */
const crateOnMovingSupport = (state: SimulationState, id: string): boolean => {
  const crate = state.crates.find((c) => c.id === id);
  if (!crate) return false;
  const bottom = crate.y + crate.size;
  const onBelt = (state.level.conveyors ?? []).some(
    (cv) =>
      cv.speed !== 0 &&
      !cv.slip &&
      Math.abs(bottom - cv.y) <= 1 &&
      crate.x + crate.size > cv.x &&
      crate.x < cv.x + cv.width
  );
  return (
    onBelt ||
    (state.level.movers ?? []).some((m) => {
      const p = state.movers[m.id];
      return (
        p !== undefined &&
        Math.abs(bottom - p.y) <= 2 &&
        crate.x + crate.size > p.x &&
        crate.x < p.x + m.width
      );
    })
  );
};

/**
 * Every attached or tied chain stays within its length. Who gives way
 * depends on who pulled the ends apart this tick:
 * - a Fixed or too-heavy target: the holder stops at L (or is towed along
 *   behind a moving anchor);
 * - a target driven away (pushed, carried, walking): a braced or tied
 *   holder holds it (red if the drive is stronger than the chain), an
 *   unbraced one is dragged;
 * - a holder walking or falling away: a Light target comes along.
 */
const enforceLengths = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain!;
  const S = w.kit.strength;
  for (const c of w.chains) {
    if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
    // A bind holds both its ends itself (`bind.ts`).
    if (c.bind) continue;
    const H = chainHolderPoint(state, c);
    const T = chainTargetPoint(state, c.target);
    if (!H || !T) continue;
    const d = dist(H, T);
    if (d <= c.length + 0.01) continue;
    const excess = d - c.length;
    const nx = (T.x - H.x) / d;
    const ny = (T.y - H.y) / d;
    const mT = (T.x - c.tx) * nx + (T.y - c.ty) * ny;
    const mH = -((H.x - c.hx) * nx + (H.y - c.hy) * ny);
    const actor = c.tie ? null : ownerActor(state, c.owner);
    // Held from no footing, a floating crate is an anchor: it tows you and
    // won't rise with you (`water.ts`). From a vent's draft, nor will
    // anything below your hand: the draft never hoists a load (`vents.ts`).
    const W =
      actor &&
      ((c.target.kind === 'crate' && floatPull(state, c.target.id, [actor])) ||
        draftAnchors(state, [{ actor, handY: H.y }], T.y))
        ? Infinity
        : targetWeight(state, c.target);
    // Standing on the crate you hold, you can't lift it (or yourself) with
    // it: the chain just waits until you step off (`fire.ts` barrels).
    if (actor && standsOnCrate(state, actor, c.target)) continue;
    const holderMovable = Boolean(actor?.alive) && !holderResists(state, c);
    const stopHolder = (): void => {
      if (!actor) return;
      moveActor(state, actor, nx * excess, ny * excess, ctx.platforms);
      // Moving away along the chain is cancelled.
      const out = -(actor.vx * nx + actor.vy * ny);
      if (out > 0 && !actor.onGround) actor.vy += ny * out;
    };
    if (!Number.isFinite(W)) {
      if (holderMovable) {
        stopHolder();
        // Carried off by a moving deck: the deck out-pulls the chain.
        const deck = actor?.groundId ?? '';
        if (deck && (state.level.movers ?? []).some((m) => m.id === deck)) {
          c.strained = true;
        }
      } else if (mT > 0.01) {
        // A tied chain on a moving anchor (an echo walking off).
        c.strained = true;
      }
      continue;
    }
    if (mT > mH + 1e-6) {
      const drive =
        c.target.kind === 'crate' && crateOnMovingSupport(state, c.target.id)
          ? Infinity
          : 1;
      if (!holderMovable || drive <= S) {
        pullTargetTo(state, c.target, H, c.length, ctx);
        if (drive > S) c.strained = true;
      } else if (actor) {
        const mv = moveActor(
          state,
          actor,
          nx * excess,
          ny * excess,
          ctx.platforms
        );
        if (len(mv.x, mv.y) + 0.01 < excess) {
          pullTargetTo(
            state,
            c.target,
            chainHolderPoint(state, c)!,
            c.length,
            ctx
          );
          c.strained = true;
        }
      }
      continue;
    }
    if (W <= S + 1e-9) {
      // Light enough: it comes along behind you.
      pullTargetTo(state, c.target, H, c.length, ctx);
    } else if (holderMovable) {
      stopHolder();
    }
  }
};

/** Airborne below a Fixed (or too heavy) target, taut: you hang. */
const enterSwings = (state: SimulationState): void => {
  const w = state.chain!;
  for (let slot = 0; slot < w.owners.length; slot += 1) {
    const o = w.owners[slot]!;
    const actor = slot === 0 ? state.player : state.ghosts[slot - 1];
    if (!actor) continue;
    const c = chainById(w, o.chainId);
    if (o.launched) {
      if (!actor.alive || actor.onGround || c?.phase === 'attached') {
        o.launched = false;
        actor.knockTicks = 0;
        actor.swingLaunched = false;
      } else {
        actor.knockTicks = 1;
      }
    }
    if (o.swing || !c || c.phase !== 'attached' || !c.target) continue;
    if (!actor.alive || actor.onGround || o.steppedTick !== state.tick)
      continue;
    if (actorInWater(state, actor)) continue;
    if (targetWeight(state, c.target) <= w.kit.strength) continue;
    const A = chainTargetPoint(state, c.target);
    if (!A) continue;
    const h = chainHand(actor);
    const d = dist(A, h);
    if (h.y <= A.y + 1 || d < c.length - 0.5 || d <= 0) continue;
    const sin = (h.x - A.x) / d;
    const cos = (h.y - A.y) / d;
    o.swing = {
      sin,
      cos,
      omega: (actor.vx * cos - actor.vy * sin) / c.length,
      pumped: false,
      lastPumpTick: state.tick,
      still: false,
    };
    o.launched = false;
    actor.knockTicks = 0;
    actor.swingLaunched = false;
    state.events.push(`swing-start:${c.owner}`);
  }
};

/** Move a counterweight block vertically and carry anyone standing on it. */
const shiftCounterweight = (
  state: SimulationState,
  id: string,
  st: CounterweightState,
  nextY: number
): void => {
  const dy = nextY - st.y;
  st.y = nextY;
  if (dy === 0) return;
  const groundId = `cw-${id}`;
  for (const a of [state.player, ...state.ghosts]) {
    if (a.alive && a.groundId === groundId) a.y += dy;
  }
};

/** Counterweights: lashings, and their doors pulling them back to rest. */
const stepCounterweights = (state: SimulationState): void => {
  const w = state.chain!;
  for (const def of state.level.counterweights ?? []) {
    const st = w.weights[def.id];
    // Spring drums wind their own weights home (`stepSpringDrums`).
    if (!st || isSpringDrum(def)) continue;
    if (st.lashed && def.lash) {
      shiftCounterweight(state, def.id, st, def.lash.y);
      continue;
    }
    if (st.reeledTick === state.tick) continue;
    const goal = def.rest;
    if (Math.abs(goal - st.y) < 1e-6) continue;
    const step = (def.returnSpeed ?? COUNTERWEIGHT_RETURN_SPEED) / 60;
    let ny =
      st.y + Math.sign(goal - st.y) * Math.min(step, Math.abs(goal - st.y));
    // A held or tied chain stops the pull (strength 1 against 1).
    for (const c of w.chains) {
      if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
      if (c.target.kind !== 'weight' || c.target.id !== def.id) continue;
      const H = chainHolderPoint(state, c);
      if (!H) continue;
      const dx = def.x - H.x;
      if (Math.abs(dx) > c.length) {
        ny = st.y;
        break;
      }
      const r = Math.sqrt(c.length * c.length - dx * dx);
      const lo = H.y - r;
      const hi = H.y + r;
      if (ny < lo) ny = Math.min(st.y, lo);
      if (ny > hi) ny = Math.max(st.y, hi);
    }
    shiftCounterweight(
      state,
      def.id,
      st,
      Math.max(def.top, Math.min(def.bottom, ny))
    );
  }
};

/** Mites on a chain: leashes for their walk, reel-in stuns and chewing free. */
const stepMiteChains = (state: SimulationState): void => {
  const w = state.chain!;
  for (const m of state.mites) {
    const leashes: Array<{ x: number; y: number; length: number }> = [];
    for (const c of w.chains) {
      if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
      if (c.target.kind !== 'mite' || c.target.id !== m.id) continue;
      // Daily 72: a mite towing a Light bind end isn't leashed by it.
      if (enemyTowsBind(state, c, LIGHT)) continue;
      const H = chainHolderPoint(state, c);
      if (!H) continue;
      if (!(c.phase === 'attached' && c.reeling)) {
        leashes.push({ x: H.x, y: H.y, length: c.length });
      }
      // Reeled all the way in: it arrives stunned for 0.5 s.
      if (
        c.phase === 'attached' &&
        c.reeling &&
        c.length <= MITE_STOP_LENGTH + 0.5 &&
        !c.arrived
      ) {
        c.arrived = true;
        if (m.mode !== 'stunned') {
          m.mode = 'stunned';
          m.stunTicks = CHAIN_REEL_STUN_TICKS;
          m.airVx = 0;
          state.events.push(`mite-stunned:${m.id}`);
        }
      }
    }
    m.leashes = leashes;
  }
  // Tethered enemies work free (mites chew 6 s, sentinels spin 5 s).
  for (const c of [...w.chains]) {
    if (c.phase !== 'tied' || !c.target) continue;
    const free = enemyEscapeTicks(state, c.target);
    if (free === Infinity) continue;
    // Daily 72: a towing mite isn't held, so it never chews.
    if (c.target.kind === 'mite' && enemyTowsBind(state, c, LIGHT)) continue;
    // A feral's 3 s starts when it first strains taut (`feralTether.ts`).
    if (!escapeClockRuns(state, c)) continue;
    // A gear hound gnaws only while it strains at the chain (`hounds.ts`).
    if (!enemyGnawing(state, c.target)) continue;
    c.chewTicks += 1;
    if (c.chewTicks >= free) {
      state.events.push(enemyEscapeEvent(state, c.target));
      breakChain(state, c, 'chew');
    }
  }
};

/**
 * Chime bats on the chain (`bats.ts`, `BAT_CHAIN_API.md`): every chain on a
 * bat is a leash, a circle of its length around the other end (the hand,
 * the knot, or a bind's other end) that its flight can't leave; it never
 * works free. Reeled all the way in (40 px from the hand), an awake bat
 * arrives dazed for 30 ticks. The daze counts down here, before the bats'
 * turn.
 */
const stepBatChains = (state: SimulationState): void => {
  const w = state.chain!;
  for (const b of state.bats) {
    if ((b.dazedTicks ?? 0) > 0) b.dazedTicks = (b.dazedTicks ?? 0) - 1;
    const leashes: BatLeash[] = [];
    for (const c of w.chains) {
      if ((c.phase !== 'attached' && c.phase !== 'tied') || !c.target) continue;
      const onA = c.target.kind === 'bat' && c.target.id === b.id;
      const onB = c.bind?.b.kind === 'bat' && c.bind.b.id === b.id;
      if (!onA && !onB) continue;
      const H = onA
        ? chainHolderPoint(state, c)
        : chainTargetPoint(state, c.target);
      if (!H) continue;
      leashes.push({ x: H.x, y: H.y, length: c.length });
      if (
        onA &&
        c.phase === 'attached' &&
        c.reeling &&
        c.length <= BAT_STOP_LENGTH + 0.5 &&
        !c.arrived
      ) {
        c.arrived = true;
        dazeBat(b, CHAIN_REEL_STUN_TICKS, state.events);
      }
    }
    if (leashes.length > 0 || b.leashes) b.leashes = leashes;
  }
};

/** The straight segments a chain in play is made of (hook flight included). */
export const chainSegments = (
  state: SimulationState,
  c: ChainState
): Array<[Point, Point]> => {
  const ends = chainEnds(state, c);
  if (!ends) return [];
  // Over a pulley: holder → wheel → the load's ring.
  return pulleySegments(state, c, ends.holder) ?? [[ends.holder, ends.target]];
};

/** Lets go of a held (attached, untied) chain: it zips home (`fire.ts`). */
export const dropHeldChain = (state: SimulationState, c: ChainState): void => {
  const w = state.chain;
  if (!w || c.phase !== 'attached') return;
  startRetract(w, c, false);
  state.events.push(`chain-released:${c.owner}`);
};

/**
 * A magnet's pulse tears an untied chain away (`magnetism.ts`): a flying
 * hook is knocked back, a held one ripped off. It zips home (no throw
 * until it's back); a tied chain is never torn.
 */
export const tearHeldChain = (state: SimulationState, c: ChainState): void => {
  const w = state.chain;
  if (!w || (c.phase !== 'flying' && c.phase !== 'attached')) return;
  const at =
    c.phase === 'attached' && c.target
      ? chainTargetPoint(state, c.target)
      : null;
  if (at) {
    c.x = at.x;
    c.y = at.y;
  }
  state.events.push(`chain-torn:${c.owner}`);
  startRetract(w, c, true);
};

/**
 * A Heavy block toppling tears a chain off it, tied ones too
 * (`heavyCrates.ts`). It zips home (no throw until it's back).
 */
export const tearChainOff = (state: SimulationState, c: ChainState): void => {
  const w = state.chain;
  if (!w || (c.phase !== 'attached' && c.phase !== 'tied')) return;
  const at = c.target ? chainTargetPoint(state, c.target) : null;
  if (at) {
    c.x = at.x;
    c.y = at.y;
  }
  state.events.push(`chain-torn:${c.owner}`);
  startRetract(w, c, true);
};

/** Cannons fire bolts that kill you, shoot echoes, snap on stone and charge chains. */
const stepCannons = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain!;
  const { level } = state;
  for (const def of level.cannons ?? []) {
    const off = def.offsetTicks ?? 0;
    const period = Math.max(1, def.periodTicks);
    if (state.tick >= off && (state.tick - off) % period === 0) {
      w.bolts.push({
        id: w.nextBoltId,
        cannonId: def.id,
        x: def.x,
        y: def.y,
        vx: (def.dir * (def.boltSpeed ?? BOLT_SPEED)) / 60,
      });
      w.nextBoltId += 1;
      state.events.push(`cannon-fired:${def.id}`);
    }
  }
  const worldW = Math.max(960, level.width ?? 960);
  const kept: BoltState[] = [];
  for (const b of w.bolts) {
    const x0 = b.x;
    const x1 = b.x + b.vx;
    const dir = b.vx >= 0 ? 1 : -1;
    const travel = Math.abs(x1 - x0);
    const along = (
      left: number,
      top: number,
      right: number,
      bottom: number
    ): number => {
      if (b.y <= top || b.y >= bottom) return Infinity;
      if (x0 > left && x0 < right) return 0;
      const face = dir > 0 ? left : right;
      const d = (face - x0) * dir;
      return d >= 0 && d <= travel ? d : Infinity;
    };
    let stop = Infinity;
    let victim: ActorState | null = null;
    const consider = (d: number, who: ActorState | null): void => {
      if (d < stop) {
        stop = d;
        victim = who;
      }
    };
    for (const p of ctx.platforms) {
      if (p.style === 'ledge' || p.solidFor) continue;
      consider(along(p.x, p.y, p.x + p.width, p.y + p.height), null);
    }
    for (const c of state.crates) {
      consider(along(c.x, c.y, c.x + c.size, c.y + c.size), null);
    }
    if (state.player.alive) {
      const p = state.player;
      consider(along(p.x, p.y, p.x + ACTOR_W, p.y + ACTOR_H), p);
    }
    for (const g of state.ghosts) {
      if (!g.alive && g.fate !== 'petrified') continue;
      consider(
        along(g.x, g.y, g.x + ACTOR_W, g.y + ACTOR_H),
        g.alive ? g : null
      );
    }
    // Every chain it crosses before it stops is charged; it flies on.
    const reach = Math.min(travel, stop);
    const a = { x: x0, y: b.y };
    const z = { x: x0 + dir * reach, y: b.y };
    for (const c of w.chains) {
      if (c.phase !== 'attached' && c.phase !== 'tied') continue;
      for (const [p, q] of chainSegments(state, c)) {
        if (segmentsCross(a, z, p, q)) {
          if (c.charged <= 0) state.events.push(`chain-charged:${c.id}`);
          c.charged = CHAIN_CHARGE_TICKS;
        }
      }
    }
    if (stop === Infinity) {
      b.x = x1;
      if (b.x > -40 && b.x < worldW + 40) kept.push(b);
      continue;
    }
    const hitX = x0 + dir * stop;
    const who = victim as ActorState | null;
    if (who && !who.isGhost) {
      state.events.push(`bolt-hit:${Math.round(hitX)}:${Math.round(b.y)}`);
      ctx.failRun('bolt', 'Struck by a cannon bolt!');
      if (state.status !== 'running') return;
      // An Aegis took it: the bolt breaks on you, and the others fly on.
      state.events.push(`bolt-snap:${Math.round(hitX)}:${Math.round(b.y)}`);
      continue;
    }
    if (who) {
      ctx.endClone(who, 'shot');
      // (An Aegis may take it: the bolt breaks on the echo either way.)
      if (!who.alive) {
        state.events.push(`clone-shot:${who.ghostIndex}:${b.cannonId}`);
      }
    }
    state.events.push(`bolt-snap:${Math.round(hitX)}:${Math.round(b.y)}`);
  }
  w.bolts = kept;
};

const nodeLive = (state: SimulationState, id: string): boolean => {
  const n = (state.level.arcNodes ?? []).find((x) => x.id === id);
  if (!n) return false;
  // A held cut plate kills it (stage 84, `belfry.ts`).
  if (!arcNodeLive(state, id)) return false;
  return !n.switchId || Boolean(state.activeSwitches[n.switchId]);
};

/** A chain conducts: charged by a bolt, or bridging a live arc node. */
export const chainLive = (state: SimulationState, c: ChainState): boolean =>
  (c.phase === 'attached' || c.phase === 'tied') &&
  (c.charged > 0 ||
    (c.target?.kind === 'node' && nodeLive(state, c.target.id)));

/** Sockets power up from live chains ending on them; their circuits follow. */
const stepElectricity = (state: SimulationState): void => {
  const w = state.chain!;
  const { level } = state;
  const sockets = level.sockets ?? [];
  if (sockets.length > 0) {
    const endsAt = (c: ChainState, s: SocketDef): boolean => {
      if (c.target?.kind === 'socket' && c.target.id === s.id) return true;
      if (c.tie?.kind === 'socket' && c.tie.id === s.id) return true;
      if (c.phase === 'attached' && !c.tie) {
        const a = ownerActor(state, c.owner);
        return Boolean(a?.alive) && dist(chainHand(a!), s) <= CHAIN_TIE_RANGE;
      }
      return false;
    };
    for (const s of sockets) {
      const on = w.chains.some((c) => chainLive(state, c) && endsAt(c, s));
      const was = Boolean(w.powered[s.id]);
      w.powered[s.id] = on;
      state.activeSwitches[s.id] = on;
      if (on !== was)
        state.events.push(`${on ? 'socket-on' : 'socket-off'}:${s.id}`);
    }
    const circuits = new Set<string>();
    for (const s of sockets) for (const id of s.targets ?? []) circuits.add(id);
    for (const id of circuits) {
      state.activeSwitches[id] = sockets
        .filter((s) => (s.targets ?? []).includes(id))
        .every((s) => Boolean(w.powered[s.id]));
    }
  }
  // Enemies touching a live chain are stunned.
  if (state.mites.length > 0) {
    for (const c of w.chains) {
      if (!chainLive(state, c)) continue;
      for (const [p, q] of chainSegments(state, c)) {
        for (const m of state.mites) {
          if (m.mode === 'stunned') continue;
          const box = {
            x: m.x - MITE_WIDTH / 2,
            y: m.y - MITE_HURT_HEIGHT,
            w: MITE_WIDTH,
            h: MITE_HURT_HEIGHT,
          };
          if (!segmentHitsBox(p, q, box)) continue;
          m.mode = 'stunned';
          m.stunTicks = CHAIN_SHOCK_STUN_TICKS;
          m.airVx = 0;
          state.events.push(`mite-stunned:${m.id}`);
        }
      }
    }
  }
  // Bats and sentinels too; a shocked mite stays down while it touches.
  shockEnemies(
    state,
    w.chains
      .filter((c) => chainLive(state, c))
      .flatMap((c) => chainSegments(state, c))
  );
  for (const c of w.chains) if (c.charged > 0) c.charged -= 1;
};

/** Touching a live arc node kills you and shatters an echo. */
const stepArcNodes = (state: SimulationState, ctx: ChainContext): void => {
  for (const n of state.level.arcNodes ?? []) {
    if (!nodeLive(state, n.id)) continue;
    const touches = (a: ActorState): boolean => {
      const cx = Math.max(a.x, Math.min(a.x + ACTOR_W, n.x));
      const cy = Math.max(a.y, Math.min(a.y + ACTOR_H, n.y));
      return len(cx - n.x, cy - n.y) < nodeBodyRadius(n);
    };
    for (const g of state.ghosts) {
      if (g.alive && touches(g)) {
        ctx.endClone(g, 'shattered');
        if (!g.alive) {
          state.events.push(`clone-shocked:${g.ghostIndex}:${n.id}`);
        }
      }
    }
    if (state.player.alive && touches(state.player)) {
      ctx.failRun('arc', 'Struck by a live arc node!');
      if (state.status !== 'running') return;
    }
  }
};

/**
 * Knots tied at buoy rings ride their ring, and the chain pays out as it
 * rises (the buoy never strains it; `leadenCollector.ts` reads the rise).
 */
const syncFloatingTies = (state: SimulationState): void => {
  const w = state.chain;
  const rings = state.level.rings ?? [];
  if (!w || !rings.some((r) => r.floatsOn)) return;
  for (const c of w.chains) {
    if (c.phase !== 'tied' || c.tie?.kind !== 'ring') continue;
    const id = c.tie.id;
    const r = rings.find((q) => q.id === id && q.floatsOn);
    if (!r) continue;
    const p = ringPoint(state, r);
    c.tie.x = p.x;
    c.tie.y = p.y;
    const T = c.target ? chainTargetPoint(state, c.target) : null;
    if (T) c.length = Math.max(c.length, dist(p, T));
  }
};

/**
 * The chain's turn, after every body moved this tick: hooks fly, reels
 * resolve, lengths hold, swings start, counterweights settle, mites strain
 * and chew, cannons fire, circuits power, and out-pulled chains snap.
 */
export const stepChains = (state: SimulationState, ctx: ChainContext): void => {
  const w = state.chain;
  if (!w) return;
  for (const m of state.mites) m.reeled = false;
  for (const b of state.bats) b.dragged = false;
  // Broken chains reforge; dead holders drop what they hold.
  for (let slot = 0; slot < w.owners.length; slot += 1) {
    const o = w.owners[slot]!;
    if (o.status === 'broken') {
      o.reforge -= 1;
      if (o.reforge <= 0) {
        o.status = 'ready';
        o.reforge = 0;
        state.events.push(`chain-reforged:${slot - 1}`);
      }
    }
  }
  // An Anchor Arrow ring that rusted or fell: chains on it, or tied at
  // it, zip back to their owners (`anchorArrow.ts`).
  for (const c of w.chains) {
    if (c.phase !== 'retract' && chainOnLostAnchor(state, c)) {
      startRetract(w, c, false);
    }
  }
  // Daily 80: a knot at a post whose lock just shut slips at once.
  for (const c of w.chains) {
    const tie = c.phase === 'tied' && c.tie?.kind === 'post' ? c.tie : null;
    const post = tie && state.level.posts?.find((p) => p.id === tie.id);
    if (post && postLocked(state, post)) {
      startRetract(w, c, false);
      state.events.push(`chain-slipped:${c.owner}:${post.id}`);
    }
  }
  // Daily 85: a held chain on a slipping weight lets go out of reach.
  for (const c of w.chains) {
    if (c.phase !== 'attached' || c.target?.kind !== 'weight') continue;
    const id = c.target.id;
    const def = state.level.counterweights?.find((x) => x.id === id);
    const a = ownerActor(state, c.owner);
    if (!def?.slipsHeld || isSpringDrum(def) || !a) continue;
    if (Math.abs(def.x - chainHand(a).x) > c.length) {
      startRetract(w, c, false);
      state.events.push(`chain-slipped:${c.owner}:${id}`);
    }
  }
  for (const c of w.chains) {
    if (c.phase !== 'flying' && c.phase !== 'attached') continue;
    const a = ownerActor(state, c.owner);
    const gone = c.target && !chainTargetPoint(state, c.target);
    if (!a?.alive || gone) startRetract(w, c, false);
  }
  for (const c of [...w.chains]) {
    if (c.phase === 'tied' && c.target && !chainTargetPoint(state, c.target)) {
      breakChain(state, c, 'lost');
    }
  }
  // A bind's knot rides its B end (`bind.ts`).
  syncBinds(state);

  // Buoy rings ride their water; knots tied at them ride along.
  syncFloatingTies(state);
  stepHooks(state, ctx);
  // A bind's second hook bit (a bind) or missed (it all comes home).
  stepBindHooks(state);
  // Loads over pulley wheels rise, hang and fall back (`pulleys.ts`).
  stepPulleys(state);
  // Counterweight lifts and winches (`lifts.ts`).
  stepCageLifts(state);
  // Drive gears turn, or stop on their tied chains (`driveGears.ts`).
  if (w.driveGears) stepDriveGears(state);
  // Iron rooks: strength from behind topples one (`rooks.ts`).
  if (state.rooks) stepRookChains(state);
  resolveReels(state, ctx);
  enforceLengths(state, ctx);
  enterSwings(state);
  stepCounterweights(state);
  // Spring drums wind free hanging weights home (`springDrums.ts`).
  stepSpringDrums(state, ctx);
  // Binds hold both their ends (`bind.ts`).
  solveBinds(state, ctx);
  stepMiteChains(state);
  stepBatChains(state);
  stepSentinelChains(state, (c) => chainHolderPoint(state, c));
  stepCannons(state, ctx);
  if (state.status !== 'running') return;
  stepElectricity(state);
  stepArcNodes(state, ctx);
  if (state.status !== 'running') return;

  // Over-tension: red for 60 ticks, then it snaps.
  for (const c of [...w.chains]) {
    if (c.phase !== 'attached' && c.phase !== 'tied') continue;
    if (c.strained) {
      c.overTicks += 1;
      if (c.overTicks === 1) state.events.push(`chain-strain:${c.id}`);
      if (c.overTicks >= w.kit.overTicks) {
        breakChain(state, c, 'tension');
        continue;
      }
    } else {
      c.overTicks = 0;
    }
    const ends = chainEnds(state, c);
    const d = ends ? dist(ends.holder, ends.target) : 0;
    c.tension = c.overTicks > 0 ? 'over' : d >= c.length - 1 ? 'taut' : 'slack';
    if (ends) {
      c.hx = ends.holder.x;
      c.hy = ends.holder.y;
      c.tx = ends.target.x;
      c.ty = ends.target.y;
    }
    c.strained = false;
    c.hauled = false;
    if (!c.reeling) c.heavyShown = false;
  }
  // Holders reel again only if they press again next tick (a stalled or
  // frozen echo just holds).
  for (const c of w.chains) {
    c.reeling = false;
  }

  // Retracting hooks come home.
  const kept: ChainState[] = [];
  for (const c of w.chains) {
    if (c.phase === 'retract') {
      c.ticks -= 1;
      const a = ownerActor(state, c.owner);
      if (a) {
        const h = chainHand(a);
        const f = 1 / Math.max(1, c.ticks + 1);
        c.x += (h.x - c.x) * f;
        c.y += (h.y - c.y) * f;
      }
      if (c.ticks <= 0) {
        const o = ownerState(w, c.owner);
        if (c.blocking && o && o.chainId === c.id) {
          o.status = 'ready';
          o.chainId = 0;
        }
        continue;
      }
    }
    kept.push(c);
  }
  w.chains = kept;
};

// ---------------------------------------------------------------------------
// Other systems' hooks
// ---------------------------------------------------------------------------

/** Counterweight blocks and the door slabs they raise (solid platforms). */
export const chainPlatforms = (state: SimulationState): PlatformDef[] => {
  const w = state.chain;
  const out: PlatformDef[] = [];
  if (!w) return out;
  for (const def of state.level.counterweights ?? []) {
    const st = w.weights[def.id];
    // A spring-drum weight is no platform (`springDrums.ts`).
    if (!st || isSpringDrum(def)) continue;
    const half = COUNTERWEIGHT_SIZE / 2;
    out.push({
      id: `cw-${def.id}`,
      x: def.x - half,
      y: st.y - half,
      width: half * 2,
      height: half * 2,
      style: 'stone',
    });
    const descent = st.y - def.rest;
    for (const lift of def.lifts ?? []) {
      out.push({
        id: lift.id,
        x: lift.x,
        y: lift.y - descent,
        width: lift.width,
        height: lift.height,
        style: lift.style ?? 'stone',
      });
    }
  }
  // Portcullises lifted by pulleys or counterweights (`pulleys.ts`).
  out.push(...gatePlatforms(state));
  // Counterweight lifts' cages and bells (`lifts.ts`).
  out.push(...cageLiftPlatforms(state));
  return out;
};

/**
 * Severs every chain crossing a box (crushers, saws, the Gaoler's shears):
 * it breaks with reason 'cut' and its owner reforges in 3 s. For the
 * machines that cut chains; none is built yet.
 */
export const cutChainsIn = (
  state: SimulationState,
  box: { x: number; y: number; w: number; h: number }
): void => {
  const w = state.chain;
  if (!w) return;
  for (const c of [...w.chains]) {
    if (c.phase !== 'attached' && c.phase !== 'tied') continue;
    const ends = chainEnds(state, c);
    if (!ends) continue;
    const inside = (p: Point): boolean =>
      p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h;
    if (
      inside(ends.holder) ||
      inside(ends.target) ||
      segmentHitsBox(ends.holder, ends.target, box)
    ) {
      breakChain(state, c, 'cut');
    }
  }
};

/**
 * Breaks every chain in play (a flying hook too) whose line crosses the
 * segment a–b, reason 'cut': chains snap at portal rings (`portals.ts`).
 */
export const cutChainsAcross = (
  state: SimulationState,
  a: Point,
  b: Point
): void => {
  const w = state.chain;
  if (!w) return;
  for (const c of [...w.chains]) {
    if (c.phase === 'retract') continue;
    const segs = chainSegments(state, c);
    if (segs.some(([p, q]) => segmentsCross(p, q, a, b))) {
      breakChain(state, c, 'cut');
    }
  }
};

/** A bow arrow at (x, y) cuts any counterweight lashing it crosses. */
export const chainShotCuts = (
  state: SimulationState,
  x: number,
  y: number
): void => {
  const w = state.chain;
  if (!w) return;
  for (const def of state.level.counterweights ?? []) {
    const st = w.weights[def.id];
    if (!st?.lashed || !def.lash) continue;
    const [a, b] = def.lash.rope;
    if (nearSegment(x, y, a, b, ROPE_HALF)) {
      st.lashed = false;
      state.events.push(`lash-cut:${def.id}`);
    }
  }
};

/**
 * A boss's shackle point (stage 41's collar ring; stage 44's flail and
 * gauntlet rings): a Fixed hook and tie target that the boss module
 * publishes in `SimulationState.shackles` each tick (`shacklejaw.ts`).
 * While `hookable`, a hook bites it within the catch radius of (x, y), or
 * as it enters `catchBox` (the boss's body); while not, `catchBox` clanks
 * hooks off. A point that leaves the list breaks the chains on it ('lost').
 */
export type ShacklePoint = {
  id: string;
  x: number;
  y: number;
  hookable: boolean;
  catchBox?: Box;
  /**
   * Stage 126 (`phaseDuchess.ts`): only hooks of this layer see it (yours
   * are 'now', an echo's 'echo'); the other layer's fly through.
   */
  layer?: 'now' | 'echo';
};

/** Chains hooked (attached) or tied to a shackle point, oldest first. */
export const shackleChains = (
  state: SimulationState,
  id: string
): ChainState[] =>
  (state.chain?.chains ?? []).filter(
    (c) =>
      (c.phase === 'attached' || c.phase === 'tied') &&
      c.target?.kind === 'shackle' &&
      c.target.id === id
  );

/**
 * The tied chains on a shackle point as tethers: for a point held at height
 * `y`, the span of x each allows (its tie's circle of radius L, cut at y).
 * A boss keeps the point inside every span, and strains on the one it hits.
 */
export const shackleTethers = (
  state: SimulationState,
  id: string,
  y: number
): Array<{ c: ChainState; x: number; lo: number; hi: number }> =>
  shackleChains(state, id).flatMap((c) => {
    if (c.phase !== 'tied' || !c.tie) return [];
    const dy = y - c.tie.y;
    const r = Math.sqrt(Math.max(0, c.length * c.length - dy * dy));
    return [{ c, x: c.tie.x, lo: c.tie.x - r, hi: c.tie.x + r }];
  });

/**
 * A boss out-pulls this chain this tick (call it after `stepChains`): it
 * goes red and snaps after the kit's over-tension ticks (60; Tempered 120)
 * unless the strain stops first.
 */
export const strainChain = (c: ChainState): void => {
  c.strained = true;
};

/** A boss tears or bites a chain through: it breaks, and reforges in 3 s. */
export const snapChain = (
  state: SimulationState,
  c: ChainState,
  reason: 'tension' | 'chew' | 'cut'
): void => breakChain(state, c, reason);

/** Stage 95: the Leaden Collector takes a held chain; it reforges in 3 s. */
export const absorbChain = (state: SimulationState, c: ChainState): void =>
  breakChain(state, c, 'lost');

// ---------------------------------------------------------------------------
// Scripted solutions (`presets.ts` waypoints)
// ---------------------------------------------------------------------------

/** Waypoints for scripted solutions that use the chain. */
export type ChainWaypoint =
  /**
   * fire: throw the hook (45° up with `up`) and idle until it bites or is
   * back. reel: hold to reel for `ticks` reeling ticks (after the tap
   * window), then let the button go (still holding the chain).
   * release / tie / untie: a one-tick tap (it ties when a knot is in reach).
   */
  | {
      kind: 'chain';
      /**
       * bind: tap (Jump with it if `up`) for a bind's second hook (`bind.ts`).
       * recall: hold 30 ticks (walking `dir` if set), then let go
       * (Quick-Release).
       */
      action: 'fire' | 'reel' | 'release' | 'tie' | 'untie' | 'bind' | 'recall';
      up?: boolean;
      ticks?: number;
      maxTicks?: number;
      dir?: -1 | 1;
    }
  /**
   * Pump a swing `times` times: once per half swing, toward the motion
   * (`dir` first if hanging still). Pumps alternate, so an odd count ends
   * swinging the first pump's way; it returns right after the last pump.
   */
  | { kind: 'pump'; times: number; dir?: -1 | 1; maxTicks?: number }
  /** Idle until your chain is in this state. */
  | {
      kind: 'waitForChain';
      until:
        | 'attached'
        | 'stowed'
        | 'tied'
        | 'swinging'
        | 'still'
        | 'taut'
        | 'bound';
      maxTicks?: number;
    }
  /** Idle until the swing heads `dir`, past `angleDeg` on that side (a release cue). */
  | { kind: 'waitForSwing'; dir: -1 | 1; angleDeg?: number; maxTicks?: number }
  /** Idle until a mite walks `dir` (if set), on a plate and/or at or past x. */
  | {
      kind: 'waitForMite';
      id: string;
      onSwitch?: string;
      x?: number;
      dir?: -1 | 1;
      maxTicks?: number;
    }
  /** Idle until a boss's shackle point takes a hook, has a tied chain, or is gone. */
  | {
      kind: 'waitForShackle';
      id: string;
      until: 'hookable' | 'tied' | 'gone';
      maxTicks?: number;
    }
  /** Idle until a drive gear's rim ring is at an angle, or it stops (`driveGears.ts`). */
  | ({ kind: 'waitForGear'; maxTicks?: number } & GearWait);

const CHAIN_WAYPOINTS = new Set([
  'chain',
  'pump',
  'waitForChain',
  'waitForSwing',
  'waitForMite',
  'waitForShackle',
  'waitForGear',
]);

export const isChainWaypoint = (a: { kind: string }): a is ChainWaypoint =>
  CHAIN_WAYPOINTS.has(a.kind);

/**
 * Plays one chain waypoint as the live actor. `advance` steps the run one
 * tick with an input and says whether it is still going.
 */
export const runChainWaypoint = (
  sim: SimulationState,
  a: ChainWaypoint,
  advance: (input: InputBitmask) => boolean
): boolean => {
  const idle = (done: () => boolean, limit: number): boolean => {
    for (let i = 0; i < limit; i += 1) {
      if (done()) return true;
      if (!advance(0)) return false;
    }
    return sim.status === 'running';
  };
  const owner = (): ChainOwnerState | null => chainOwner(sim, sim.player);
  if (a.kind === 'chain') {
    if (a.action === 'fire') {
      if (!advance(INPUT_CHAIN | (a.up ? INPUT_JUMP : 0))) return false;
      return idle(
        () => heldChain(sim, sim.player)?.phase !== 'flying',
        a.maxTicks ?? 40
      );
    }
    if (a.action === 'bind') {
      // Tap (Jump with the press aims 45°), then wait for the bite or miss.
      if (!advance(INPUT_CHAIN | (a.up ? INPUT_JUMP : 0))) return false;
      if (!advance(0)) return false;
      return idle(
        () => !sim.chain?.chains.some((c) => (c.bindFor ?? 0) > 0),
        a.maxTicks ?? 40
      );
    }
    if (a.action === 'reel') {
      const hold = CHAIN_TAP_TICKS + (a.ticks ?? 30);
      for (let i = 0; i < hold; i += 1) {
        if (!advance(INPUT_CHAIN)) return false;
      }
      return advance(0);
    }
    if (a.action === 'recall') {
      const walk = a.dir ? (a.dir > 0 ? INPUT_RIGHT : INPUT_LEFT) : 0;
      for (let i = 0; i < QUICK_RELEASE_TICKS; i += 1) {
        if (!advance(INPUT_CHAIN | walk)) return false;
      }
      return advance(walk);
    }
    if (!advance(INPUT_CHAIN)) return false;
    return advance(0);
  }
  if (a.kind === 'pump') {
    const limit = a.maxTicks ?? 240;
    for (let k = 0; k < a.times; k += 1) {
      const o = owner();
      const c = heldChain(sim, sim.player);
      const s = o?.swing;
      if (!s || !c) return sim.status === 'running';
      const L = c.length;
      const dir: 1 | -1 =
        Math.abs(s.omega) * L >= 20
          ? s.omega > 0
            ? 1
            : -1
          : Math.abs(s.sin) > 0.05
            ? s.sin > 0
              ? -1
              : 1
            : (a.dir ?? sim.player.facing);
      if (!advance(dir > 0 ? INPUT_RIGHT : INPUT_LEFT)) return false;
      // After the last pump, the swing is yours (e.g. to time a release).
      if (k === a.times - 1) break;
      const ok = idle(() => {
        const sw = owner()?.swing;
        return !sw || sw.omega * dir < 0;
      }, limit);
      if (!ok) return false;
    }
    return true;
  }
  if (a.kind === 'waitForChain') {
    return idle(() => {
      const o = owner();
      const c = heldChain(sim, sim.player);
      switch (a.until) {
        case 'attached':
          return c?.phase === 'attached';
        case 'stowed':
          return !c && o?.status === 'ready';
        case 'tied':
          return o?.status === 'tied';
        case 'swinging':
          return Boolean(o?.swing);
        case 'still':
          return Boolean(o?.swing?.still);
        case 'taut':
          return c?.phase === 'attached' && c.tension !== 'slack';
        case 'bound':
          return Boolean(
            o?.status === 'tied' &&
            sim.chain?.chains.some((x) => x.id === o.chainId && x.bind)
          );
      }
    }, a.maxTicks ?? 600);
  }
  if (a.kind === 'waitForShackle') {
    return idle(() => {
      const s = (sim.shackles ?? []).find((x) => x.id === a.id);
      if (a.until === 'gone') return !s;
      if (a.until === 'hookable') return Boolean(s?.hookable);
      return shackleChains(sim, a.id).some((c) => c.phase === 'tied');
    }, a.maxTicks ?? 900);
  }
  if (a.kind === 'waitForGear') {
    return idle(() => gearWaitDone(sim, a), a.maxTicks ?? 900);
  }
  if (a.kind === 'waitForSwing') {
    const sinAt = turnSin((a.angleDeg ?? 20) / 360);
    return idle(() => {
      const s = owner()?.swing;
      return Boolean(s) && s!.omega * a.dir > 0 && s!.sin * a.dir >= sinAt;
    }, a.maxTicks ?? 600);
  }
  const sw = a.onSwitch
    ? sim.level.switches.find((x) => x.id === a.onSwitch)
    : undefined;
  return idle(() => {
    const m = sim.mites.find((x) => x.id === a.id);
    if (!m) return true;
    if (a.dir !== undefined && (m.mode !== 'walk' || m.dir !== a.dir)) {
      return false;
    }
    if (sw && !miteOnSwitch(m, sw)) return false;
    if (a.x !== undefined && ((a.dir ?? 1) > 0 ? m.x < a.x : m.x > a.x)) {
      return false;
    }
    return true;
  }, a.maxTicks ?? 900);
};
