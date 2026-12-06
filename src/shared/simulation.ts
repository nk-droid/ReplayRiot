import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostKeyframe,
  type GhostRun,
  type InputBitmask,
  type Loadout,
  type SegmentRun,
  type SkinId,
} from './api';
import { clonesFrozenAt } from './bosses';
import {
  createLastEchoState,
  FIRST_ECHO_INPUTS,
  isGhostGripped,
  lastEchoBellRing,
  lastEchoOnPurify,
  lastEchoShotHit,
  stepLastEcho,
  type LastEchoState,
} from './lastEcho';
import {
  copycatExitOpen,
  copycatShotHit,
  copycatSolid,
  createCopycatState,
  stepCopycat,
  type CopycatState,
} from './copycat';
import {
  createLagwardenState,
  lagwardenExitOpen,
  lagwardenPhaseLevel,
  lagwardenShotHit,
  stepLagwarden,
  type LagwardenState,
} from './lagwarden';
import {
  createWraithState,
  stepWraith,
  wraithExitOpen,
  wraithPhaseLevel,
  wraithPlatforms,
  wraithTickStart,
  type WraithState,
} from './wraith';
import {
  createOrreryState,
  orreryExitOpen,
  orreryPhaseLevel,
  orreryPlatforms,
  stepOrrery,
  stepOrreryArm,
  type OrreryState,
} from './orrery';
import {
  createStoneheartState,
  stepStoneheart,
  stoneheartExitOpen,
  stoneheartPhaseLevel,
  type StoneheartState,
} from './stoneheart';
import {
  createShacklejawState,
  shacklejawExitOpen,
  shacklejawPhaseLevel,
  stepShacklejaw,
  type ShacklejawState,
} from './shacklejaw';
import {
  createGaolerState,
  gaolerExitOpen,
  gaolerPhaseLevel,
  stepGaoler,
  type GaolerState,
} from './gaoler';
import {
  createMagnetPriorState,
  magnetPriorExitOpen,
  magnetPriorPhaseLevel,
  stepMagnetPrior,
  type MagnetPriorState,
} from './magnetPrior';
import {
  createLeechState,
  leechExitOpen,
  leechLurchTick,
  leechPhaseLevel,
  stepLeech,
  type LeechState,
} from './hourglassLeech';
import {
  bishopExitOpen,
  bishopPhaseLevel,
  createBishopState,
  stepBishop,
  type BishopState,
} from './graveboundBishop';
import {
  createHollowTwinState,
  stepHollowTwin,
  twinExitOpen,
  twinPhaseLevel,
  type HollowTwinState,
} from './hollowTwin';
import {
  ballPartners,
  createMatronState,
  matronExitOpen,
  matronHoldsMount,
  matronPhaseLevel,
  matronShotHit,
  stepMatron,
  type MatronState,
} from './mirrorMatron';
import {
  PUPPET_SPEED,
  createThiefState,
  stepThief,
  thiefExitOpen,
  thiefPhaseLevel,
  thiefPuppetInput,
  type HijackScript,
  type ThiefState,
} from './echoThief';
import {
  abbotExitOpen,
  abbotPhaseLevel,
  abbotShotHit,
  createAbbotState,
  stepAbbot,
  type AbbotState,
} from './slowtideAbbot';
import {
  collectorExitOpen,
  collectorPhaseLevel,
  collectorShotHit,
  createCollectorState,
  stepCollector,
  type CollectorState,
} from './leadenCollector';
import {
  bellringerExitOpen,
  bellringerInput,
  bellringerPhaseLevel,
  bellringerShotHit,
  createBellringerState,
  stepBellringer,
  stepUpfallCrate,
  type BellringerState,
} from './bellringer';
import {
  createShepherdState,
  shepherdExitOpen,
  shepherdPhaseLevel,
  shepherdShotHit,
  stepShepherd,
  type ShepherdState,
} from './lanternShepherd';
import {
  createJestersState,
  jestersExitOpen,
  jestersPhaseLevel,
  jestersShotHit,
  stepJesters,
  type JestersState,
} from './jesters';
import {
  choirExitOpen,
  choirKeyShots,
  choirPhaseLevel,
  choirShotHit,
  choirTickStart,
  createChoirState,
  stepChoir,
  type ChoirState,
} from './stutterChoir';
import {
  createDuchessState,
  duchessExitOpen,
  duchessPhaseLevel,
  duchessShotHit,
  stepDuchess,
  type DuchessState,
} from './phaseDuchess';
import {
  createQuickhandState,
  quickhandExitOpen,
  quickhandHexRests,
  quickhandPhaseLevel,
  quickhandShotHit,
  stepQuickhand,
  type QuickhandState,
} from './quickhandRegent';
import {
  createRepriseState,
  repriseExitOpen,
  repriseFreezesEchoes,
  reprisePhaseLevel,
  repriseShotHit,
  stepReprise,
  type RepriseState,
} from './wardensReprise';
import {
  createSeerState,
  seerExitOpen,
  seerPhaseLevel,
  seerShotHit,
  stepSeer,
  type SeerState,
} from './paradoxSeer';
import {
  createSovereignState,
  sovereignExitOpen,
  sovereignHolds,
  sovereignPhaseLevel,
  sovereignShotHit,
  sovereignTickStart,
  stepSovereign,
  type SovereignState,
} from './sovereign';
import {
  createSlowFieldState,
  slowFieldRests,
  slowFieldSettle,
  slowInputClock,
  type SlowFieldState,
} from './slowField';
import {
  createSluiceState,
  stepSluices,
  type SluiceWorldState,
} from './sluices';
import {
  createCisternState,
  stepCisternCharge,
  stepCisterns,
  type CisternWorldState,
} from './cisterns';
import { extraQuiverArrows, hasAegisShield } from './satchel';
import {
  MITE_HEIGHT,
  MITE_HURT_HEIGHT,
  MITE_WIDTH,
  createMiteStates,
  miteBox,
  miteHurtHit,
  mitePlatforms,
  miteStings,
  stepMites,
  stunMite,
  type MiteState,
} from './mites';
import {
  chainHangsStill,
  chainPlatforms,
  chainShotCuts,
  chainStepActor,
  createChainState,
  stepChains,
  type ChainWorldState,
  type ShacklePoint,
} from './chain';
import {
  enemyLoad,
  leapWithinLeash,
  leashChainedSentinel,
  sentinelOffLane,
  stepChainedSentinel,
  stepEnemyTraps,
  type SentinelChainState,
} from './enemyChain';
import {
  houndAhead,
  houndGlances,
  houndIgnores,
  houndLeapReady,
  initHounds,
  stepHound,
  withBoltedCrates,
  type HoundRun,
} from './hounds';
import {
  stepCrushers,
  stepMachines,
  type CrusherStroke,
} from './machines';
// Daily 85: slamming crushers snap arrows; the relay guard reads gates.
import { crusherSnapsShot } from './machines';
import { gateLiftById } from './pulleys';
import {
  createPendulumStates,
  stepPendulums,
  type PendulumState,
} from './pendulums';
import { stepIronPushes } from './ironCrates';
import { plateBodiesOf, stepHeavyCrates } from './heavyCrates';
import {
  createRookStates,
  rookLoad,
  rookPlatforms,
  rookShotHit,
  stepRooks,
  type RookState,
} from './rooks';
import {
  boulderPlatforms,
  createBoulderStates,
  releaseBouldersOnWire,
  stepBoulders,
  type BoulderState,
} from './boulders';
import {
  createTurretState,
  stepTurrets,
  turretPlatforms,
  turretShotHit,
  type TurretWorldState,
} from './turrets';
import {
  createIceState,
  iceActorVx,
  iceAfterLanding,
  iceAfterMove,
  iceBlockCrates,
  iceShove,
  iceWallPlatforms,
  stepIce,
  targetEncased,
  type IceState,
} from './ice';
import {
  createGateSealsState,
  stepGateSeals,
  type GateSealsState,
} from './gateSeals';
// Daily 90: crown points that tell held from kept.
import {
  createCrownState,
  crownBeaconReady,
  stepCrownPoints,
  type CrownState,
} from './crownPoints';
import {
  createFrozenEchoes,
  frozenEchoLamps,
  frozenEchoLoad,
  frozenEchoPlatforms,
  frozenEchoShotHit,
  stepFrozenEchoes,
  type FrozenEchoState,
} from './frozenEchoes';
import { crateBound } from './bind';
import { heavyShotHit } from './heavyArrow';
import {
  bloomPlatforms,
  bloomShotHit,
  createBloomState,
  isBloomPetal,
  settleBlooms,
  stepBlooms,
  type BloomWorldState,
} from './blooms';
import { actorDraft, crateDraft, draftVy, liftPickup } from './vents';
import {
  boxTouchesWater,
  createWaterLevels,
  stepWaterCrates,
  stepWaterLevels,
  stopFloatAtCrates,
  swimFall,
  swimInfo,
  swimStroke,
  swimVx,
  waterMountRule,
  type SwimInfo,
  type WaterLevel,
} from './water';
// Daily 51: pressure locks (`water.ts`).
import { publishPressureLocks, stepPressureLocks } from './water';
import { hasElectricWater, stepElectricWater } from './electricWater';
// Daily 56: flywheels turned by a sluice's flow.
import {
  createFlywheelState,
  stepFlywheels,
  type FlywheelWorldState,
} from './flywheels';
import { counterweightsOnSwitch } from './pulleys';
import {
  chainBridgePlatforms,
  snapToChainBridge,
  stepChainBridges,
  type ChainBridgeState,
} from './chainBridges';
import {
  bombCrates,
  breakablePlatforms,
  createFireState,
  stepFire,
  type FireState,
} from './fire';
import { stepPoweredMovers } from './belfry';
import {
  createGlassStates,
  glassSolid,
  goldCaseClosed,
  type GlassState,
} from './glass';
import {
  bellShotHit,
  createBellsState,
  queueBellRing,
  stepBells,
  type BellsState,
} from './bells';
import {
  createGloomState,
  lanternShotHit,
  stepGloom,
  type GloomState,
} from './gloom';
import {
  BAT_HIT_RADIUS,
  batHittable,
  batSteps,
  batTouches,
  createBatStates,
  stepBats,
  stunBat,
  type BatState,
} from './bats';
import { stepRacks, type RackPegs } from './racks';
import {
  capBow,
  quiverCapped,
  quiverHasRoom,
  stepQuiverCaps,
  syncQuiverCap,
} from './quiverCap';
import { stepResonanceRacks } from './resonance';
import {
  anchorPanelHit,
  anchorPlatformHit,
  nextArrowKind,
  stepAnchors,
  type AnchorState,
} from './anchorArrow';
import { stepTimers, timerShotHit, type TimerState } from './timers';
import {
  createKeyPartsState,
  keyPartsBeaconReady,
  keyPartsExitReady,
  stepKeyParts,
  type KeyPartsState,
} from './keyParts';
import {
  beaconReady,
  cutGoldFragmentRope,
  cutKeyRope,
  exitLive,
  fedLoad,
  stepGoldFragmentFall,
  stepKeyFall,
  stepVaultGlass,
} from './vault';
import {
  createLeverStates,
  createLiftStates,
  createMoverStates,
  createRiftStates,
  flipLever,
  hasteSteps,
  leverZoneHit,
  liftPlatforms,
  stepLevers,
  stepLifts,
  stepMovers,
  stepRifts,
  type LeverBody,
  type LeverState,
  type RiftState,
} from './fields';
import {
  createCorruptionState,
  lampAimPoint,
  lampSwitchLit,
  mountInRift,
  stallPlatforms,
  stepRiftFields,
  turnMirrored,
  type CorruptionState,
} from './corruption';
import { eclipseLampsOut, stepEclipse } from './eclipse';
import { arrowPlatforms, bodyMoverPlatforms } from './lattices';
import {
  MIRROR_SIZE,
  bendShot,
  bullseyeTakes,
  isMirrorBlock,
  mirrorPlatforms,
  reflectDir,
  stepFoldedLasers,
  type MirrorDef,
} from './mirrors';
import {
  createPrismState,
  prismShotHit,
  stepRayLasers,
  type PrismWorldState,
} from './prisms';
import {
  nearestPortalCrossing,
  stepPortals,
  portalShot,
  // Daily 70: switch-gated rings.
  livePortals,
  type PortalCrossing,
  type PortalState,
} from './portals';
import {
  actorIsStone,
  crateIsStone,
  createSnagState,
  memoPath,
  plateTakesOnlyStone,
  recordedLineup,
  stepLoops,
  stepSnags,
  type SnagState,
} from './strains';
import { moteShotHit, stepMotes } from './motes';
import { actorTops, isGrate, stopUnderGrates } from './grates';
import { keyCarriedInto, stepKeyReturn } from './keyReturn';
import { feralHuntInput, feralTarget, feralTearing } from './feral';
import { feralRestrained } from './feralTether';
import {
  crateRope,
  levelHeight,
  levelWidth,
  segmentMaxClones,
  segmentSpawn,
  type BellDef,
  type DrawbridgeDef,
  type LampDef,
  type LaserDef,
  type LevelDef,
  type PlatformDef,
  type Point,
  type SpikeStripDef,
  type SwitchDef,
  type TargetDef,
  type WaterDef,
} from './levels';

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
/** Upper bound for a single recorded run (90s); keeps server-side replays cheap. */
export const MAX_RUN_TICKS = TICK_RATE * 90;
export const ACTOR_WIDTH = 28;
export const ACTOR_HEIGHT = 38;
export const MOVE_SPEED = 235;
export const GRAVITY = 1150;
export const JUMP_VELOCITY = -495;
export const MAX_FALL_SPEED = 640;

/** A clone that runs into a live laser shatters and shorts the beam this long. */
export const LASER_SHORT_TICKS = 120;
/** A spring pad launches at this speed (≈ 265 px apex), and is this wide. */
export const SPRING_LAUNCH_SPEED = 780;
export const SPRING_WIDTH = 40;
/** A sentinel that eats a clone dozes (still and harmless) this long. */
export const SENTINEL_STUN_TICKS = 180;
/** A stun arrow puts a sentinel or hound to sleep this long (2 s)… */
export const SENTINEL_ARROW_STUN_TICKS = 120;
/** …half as long within 2 s of its last wake; a third in a row is shrugged off. */
const STUN_CHAIN_WINDOW = 120;
/** A hound growls this long before it leaps (the tell)… */
export const HOUND_GROWL_TICKS = 30;
/** …is in the air this long going up, and this long hopping back down. */
const HOUND_LEAP_TICKS = 26;
const HOUND_DROP_TICKS = 18;
/** A crumbling ledge gives way this long after someone stands on it… */
export const CRUMBLE_DELAY_TICKS = 30;
/** …and grows back this long after it fell. */
export const CRUMBLE_RESPAWN_TICKS = 300;
/** Arrow speed when a trap doesn't set its own (px/s). */
export const ARROW_SPEED = 420;
/** A stuck arrow is a one-way step this wide… */
export const ARROW_STEP_WIDTH = 40;
/** …that stays this long unless its panel says otherwise. */
export const ARROW_STUCK_TICKS = 300;
/** A cut drawbridge takes this long to fall flat (1.2 s). */
export const DRAWBRIDGE_FALL_TICKS = 72;
/** Thickness of a drawbridge deck. */
export const DRAWBRIDGE_THICKNESS = 22;
/** The Meridian Bow: arrows fly straight at this speed (px/s)… */
export const SHOT_SPEED = 600;
/** …for this far, then fall away. */
export const SHOT_RANGE = 720;
/** Hold Fire at least this long, then release, for a 45° upward shot. */
export const SHOT_HOLD_TICKS = 15;
/** Ticks between shots. */
export const SHOT_COOLDOWN_TICKS = 30;
/** A feral clone hunts at this speed (px/s). */
export const FERAL_SPEED = 180;
/** A Stun Arrow holds a feral clone this long. */
export const FERAL_STUN_TICKS = 120;
/** A Loop-struck clone repeats the inputs it made over this many ticks. */
export const LOOP_WINDOW_TICKS = 120;
/** Ticks a corrupted clone must spend in a lit clarity lamp's cone. */
export const LAMP_PURIFY_TICKS = 30;

/**
 * For the first quarter of its fall a bridge is still close to upright, so
 * it still stops arrows.
 */
const DRAWBRIDGE_UPRIGHT_TICKS = Math.round(DRAWBRIDGE_FALL_TICKS / 4);

/**
 * What became of a clone. Clones are solid and mortal: a laser shatters one
 * (shorting the beam), spikes turn one to stone (a statue you can stand on),
 * a sentinel eats one (then dozes off) and the abyss swallows one.
 */
export type CloneFate =
  | 'active'
  | 'shattered'
  | 'petrified'
  | 'devoured'
  | 'lost'
  | 'shot'
  | 'absorbed'
  | 'drained';

export type FailCause =
  | ''
  | 'laser'
  | 'spikes'
  | 'sentinel'
  | 'fall'
  | 'arrow'
  | 'counterfeit'
  | 'grasp'
  | 'scarf'
  | 'feral'
  | 'shade'
  | 'timesand'
  | 'copycat'
  | 'bat'
  | 'mite'
  | 'bolt'
  | 'arc'
  | 'pendulum'
  | 'crusher'
  | 'knight'
  | 'shacklejaw'
  | 'gaoler'
  | 'magnet'
  | 'twin'
  | 'blast'
  | 'censer'
  | 'matron'
  | 'thief'
  | 'abbot'
  | 'bell'
  | 'collector'
  | 'bellringer'
  | 'rook'
  | 'boulder'
  | 'shepherd'
  | 'jesters'
  | 'choir'
  | 'duchess'
  | 'quickhand'
  | 'sovereign'
  | 'seer'
  | 'reprise'
  | 'sundial';

/**
 * Corruption (`plans/mechanics/corrupted_clones.md`). Stall freezes a clone
 * in place as world geometry; Loop repeats its last 2 s of inputs; Mirror
 * swaps left and right; Feral hunts the nearest clean actor. Stall, Loop
 * and Feral pause the clone's recording; purification resumes it, late.
 */
export type Strain = 'none' | 'stall' | 'loop' | 'mirror' | 'feral';

export type ArrowKind = 'stun' | 'resonance' | 'anchor' | 'heavy';

/** What an actor carries for the Meridian Bow. */
export type BowState = {
  stun: number;
  resonance: number;
  /** Anchor Arrows (`anchorArrow.ts`). */
  anchor: number;
  /** Heavy Arrows (`heavyArrow.ts`). */
  heavy: number;
  nocked: ArrowKind;
  heldTicks: number;
  cooldown: number;
  prevFire: boolean;
  prevSwap: boolean;
  /** Stage 145: arrows held under a quiver cap (`quiverCap.ts`). */
  capLeft?: number;
};

/** An arrow fired by you or a clone; (x, y) is its tip. */
export type ShotState = {
  id: number;
  /** -1 for you, else the clone's index. */
  owner: number;
  kind: ArrowKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled: number;
};

export type ActorState = {
  id: string;
  label: string;
  roleLabel: string;
  isGhost: boolean;
  ghostIndex: number;
  skinId: SkinId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  onGround: boolean;
  alive: boolean;
  coyoteTicks: number;
  jumpBufferTicks: number;
  prevJumpPressed: boolean;
  moveCount: number;
  lastMoveDir: number;
  fate: CloneFate;
  /** Tick the fate changed (-1 while active). */
  fateTick: number;
  /** x at the start of the tick: whoever stands on this clone moves with it. */
  prevX: number;
  /** Index of the clone this actor is standing on, or -1. */
  rideIdx: number;
  /**
   * Standing on a mount that is in the air (grounded-mount rule, levels with
   * `echoVault: false`): no jumping off it until it lands or is held still.
   */
  mountLocked: boolean;
  /** Rising off a spring pad: letting go of jump doesn't cut the launch short. */
  springLaunch: boolean;
  /** Id of the platform this actor is standing on, or ''. */
  groundId: string;
  strain: Strain;
  /** The clone's recording clock when it fractured (resume point). */
  strainClock: number;
  /** Ticks spent corrupted (the Loop's position in its window). */
  strainTicks: number;
  /** Vertical speed at the fracture: a purified Stall resumes with it. */
  savedVy: number;
  /** Ticks left stunned (feral clones). */
  stunTicks: number;
  /** Consecutive ticks inside a lit clarity lamp cone. */
  lampTicks: number;
  /** Stage 80: hijacked by the Echo Thief, walking this script (`echoThief.ts`). */
  hijack?: HijackScript | 'dance';
  /** Ticks left thrown by a shove (inputs ignored) and the throw's speed. */
  knockTicks: number;
  knockVx: number;
  /** True while airborne from a chain swing launch (opposite input air-brakes). */
  swingLaunched?: boolean;
  /**
   * Aegis (Satchel loadout): hits it can still absorb, and grace ticks left
   * after one. You and every echo carry the same, so a hit absorbed while
   * recording is absorbed again on replay.
   */
  aegisCharges?: number;
  aegisIframes?: number;
  bow: BowState | null;
  /** On ice (or airborne off it): the slide speed, px/s (`ice.ts`). */
  iceVx?: number;
};

export type CrateState = {
  id: string;
  x: number;
  y: number;
  vy: number;
  size: number;
  /** Still hanging on its rope (no gravity until an arrow cuts it). */
  hung?: boolean;
  /** Iron or stone: one body can't shove it (only chains move it). */
  heavy?: boolean;
  /** x at the start of the tick (levers read which way it was pushed). */
  prevX?: number;
  /** Ticks of its current shove (+) or too-weak push (−) (`ironCrates.ts`). */
  push?: number;
  /** Floating in water (`water.ts`): pushed, it stops at other crates. */
  afloat?: boolean;
  /** Resting on ice: its slide speed, px/s (`ice.ts`); unset off ice. */
  slideVx?: number;
  /** A pushed block that just curled into this one (`ice.ts`, one tick). */
  curledBy?: string;
};

export type SentinelState = {
  id: string;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  alerted: boolean;
  distractedByGhost: boolean;
  /** Ticks left asleep after eating a clone or taking an arrow (still and harmless). */
  stunTicks: number;
  /** Leap reach (0 for sentinels that keep to their lane). */
  leapUp: number;
  leapAcross: number;
  /** The centre height of its lane, where it returns after a leap. */
  laneY: number;
  /** The platform it leapt onto, or '' while on its lane. */
  perchId: string;
  /** A leap in flight. */
  leap: SentinelLeap | null;
  /** Growl ticks left before it leaps onto `growlPerchId` (its tell). */
  growlTicks: number;
  growlPerchId: string;
  /** When it last woke, and how many arrow stuns chained on that wake. */
  wokeAt: number;
  stunChain: number;
  /** Asleep after a meal, not an arrow (`'fed'` plates, `vault.ts`). */
  dozing?: boolean;
  /** Dropped through a broken pane: it keeps to the floor it landed on. */
  throughGlass?: boolean;
  /** Once a chain has hooked it: leashes, dragged, falling, gone (`enemyChain.ts`). */
  chained?: SentinelChainState;
  /** A gear hound's sight, growl and charge (`hounds.ts`). */
  hound?: HoundRun;
};

/** A fixed arc from one surface to another (deterministic, no physics). */
export type SentinelLeap = {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  perchId: string;
  tick: number;
  ticks: number;
  height: number;
};

export type CrumbleState = {
  phase: 'solid' | 'shaking' | 'gone';
  /** Ticks until it falls (shaking) or may grow back (gone). */
  ticks: number;
  /** `crumbleBearsOne`: who set it shaking (-1 you, else the echo's index). */
  bearer?: number;
};

/** An arrow in flight; (x, y) is its tip. */
export type ArrowState = {
  id: number;
  trapId: string;
  x: number;
  y: number;
  /** px/s, signed. */
  vx: number;
  /** Vertical px/s after bouncing off a mirror (0 for horizontal traps). */
  vy?: number;
};

/** An arrow stuck in a wooden panel: a one-way step from x to x + 40. */
export type StuckArrowState = {
  id: number;
  panelId: string;
  x: number;
  y: number;
  dir: 1 | -1;
  ticksLeft: number;
  /** A bow arrow (yours or a clone's) drops out as a pickup; a trap's doesn't. */
  kind?: ArrowKind;
};

/**
 * A bow arrow lying loose: it falls to the first surface below and anyone
 * with a bow who touches it takes it back into their quiver.
 */
export type PickupState = {
  id: number;
  kind: ArrowKind;
  x: number;
  y: number;
  vy: number;
  ticksLeft: number;
};

export type DrawbridgeState = {
  phase: 'up' | 'falling' | 'down';
  /** Ticks left in the fall. */
  ticks: number;
};

export type SimulationStatus = 'running' | 'escaped' | 'failed';

export type SimulationState = {
  level: LevelDef;
  tick: number;
  status: SimulationStatus;
  failReason: string;
  failCause: FailCause;
  player: ActorState;
  ghosts: ActorState[];
  ghostRuns: GhostRun[];
  /** How far clones are through their recordings (a boss can pause them). */
  ghostClock: number;
  /** Each clone's own recording clock (corruption pauses one clone at a time). */
  ghostClocks: number[];
  /** Arrows fired by you and your clones. */
  shots: ShotState[];
  nextShotId: number;
  /** Ticks each timer bullseye stays lit. */
  targetsLit: Record<string, number>;
  /** Which phase of a multi-phase chamber this run plays (0 otherwise). */
  segment: number;
  /**
   * Daily 88: the chamber tick this segment's tick 0 falls on (the earlier
   * segments' lengths summed), for a sky that persists across beacons.
   */
  skyStartTick?: number;
  loadout?: Loadout;
  lastEcho: LastEchoState | null;
  /** Stage 8: the Copycat Automaton (`copycat.ts`). */
  copycat: CopycatState | null;
  /** Stage 16: the Lagwarden's seals and phase (`lagwarden.ts`). */
  lagwarden: LagwardenState | null;
  /** Stage 30: the Rewind Wraith, its spears and rewind frames (`wraith.ts`). */
  wraith?: WraithState | null;
  /** Stage 23: the Orrery Archer's arm, draws and seals (`orrery.ts`). */
  orrery?: OrreryState | null;
  /** Stage 36: the Stoneheart Knight, its charges, statues and heart (`stoneheart.ts`). */
  stoneheart?: StoneheartState | null;
  /** Stage 41: Shacklejaw, its charges, tethers and latch (`shacklejaw.ts`). */
  shacklejaw?: ShacklejawState | null;
  /** Stage 44: the Ironchain Gaoler, his flails, shears and keyhole (`gaoler.ts`). */
  gaoler?: GaolerState | null;
  /** Stage 51: the Magnet Prior, his pulses, nails, keeper and rods (`magnetPrior.ts`). */
  magnetPrior?: MagnetPriorState | null;
  /** Stage 58: the Hourglass Leech, its sucker, lurches and sac (`hourglassLeech.ts`). */
  leech?: LeechState | null;
  /** Stage 66: the Gravebound Bishop, his censer, pin and smoke (`graveboundBishop.ts`). */
  bishop?: BishopState | null;
  /** Stage 62: the Hollow Twin, its hunt, stomps, puddles and pin (`hollowTwin.ts`). */
  hollowTwin?: HollowTwinState | null;
  /** Stage 73: the Mirror Matron, her gaze, shards, Waltz and pools (`mirrorMatron.ts`). */
  matron?: MatronState | null;
  /** Stage 80: the Echo Thief, his thefts, puppets, sack and seals (`echoThief.ts`). */
  thief?: ThiefState | null;
  /** Stage 88: the Slowtide Abbot, his basins, Undertow and seals (`slowtideAbbot.ts`). */
  abbot?: AbbotState | null;
  /** Stage 95: the Leaden Collector, his anchors, ledger and haul (`leadenCollector.ts`). */
  collector?: CollectorState | null;
  /** Stage 102: the Bellringer of Reversal, his rings and reversals (`bellringer.ts`). */
  bellringer?: BellringerState | null;
  /** Stage 110: the Lantern Shepherd, his beam, Darkness and Bind (`lanternShepherd.ts`). */
  shepherd?: ShepherdState | null;
  /** Stage 114: the Twinswap Jesters, their swaps and strikes (`jesters.ts`). */
  jesters?: JestersState | null;
  /** Stage 118: the Stutter Choir, its notes, stutters and shards (`stutterChoir.ts`). */
  choir?: ChoirState | null;
  /** Stage 126: the Phase Duchess, her layers, tethers and dance (`phaseDuchess.ts`). */
  duchess?: DuchessState | null;
  /** Stage 134: the Quickhand Regent, his hands, hexes and dashes (`quickhandRegent.ts`). */
  quickhand?: QuickhandState | null;
  /** Stage 146: Wardens' Reprise, the three memories (`wardensReprise.ts`). */
  reprise?: RepriseState | null;
  /** Stage 142: the Paradox Seer, her marks, lances and dials (`paradoxSeer.ts`). */
  seer?: SeerState | null;
  /** Stage 149: the Sovereign of Hours and his four hours (`sovereign.ts`). */
  sovereign?: SovereignState | null;
  /** Boss shackle points the chain can hook this tick (`chain.ts`). */
  shackles?: ShacklePoint[];
  /** Anchor Arrows' live rings (`anchorArrow.ts`); unset until one bites. */
  anchors?: AnchorState | null;
  /** Drifting rift wakes, by id. */
  rifts: Record<string, RiftState>;
  /** Rift fields' exposure rings and smothered nodes (`corruption.ts`). */
  corruption?: CorruptionState | null;
  /** Portal rings: where each body was last tick (`portals.ts`). */
  portals?: PortalState | null;
  /** Chain bridges: collapsed, and lowered ones' lift (`chainBridges.ts`). */
  chainBridges?: Record<string, ChainBridgeState>;
  /** Each reflecting laser's folded path this tick (`mirrors.ts`). */
  foldedBeams?: Record<string, Point[]>;
  /** Prism facings, ray paths and lit receivers (`prisms.ts`). */
  prisms?: PrismWorldState | null;
  /** Paradox snags: each echo's drift count (`strains.ts`). */
  snag?: SnagState | null;
  /** Stage 88: echoes' half-steps and lag in slow water (`slowField.ts`). */
  slowField?: SlowFieldState | null;
  /** Sluices: each ring's pull and open/shut (`sluices.ts`). */
  sluices?: SluiceWorldState | null;
  /** Daily 56: each flywheel's spin (`flywheels.ts`). */
  flywheels?: FlywheelWorldState | null;
  /** Linked cisterns: which load each holds, valve levers (`cisterns.ts`). */
  cisterns?: CisternWorldState | null;
  /** Each lift's deck height, by id. */
  lifts: Record<string, number>;
  levers: Record<string, LeverState>;
  /** Each mover's deck (top-left) this tick. */
  movers: Record<string, Point>;
  /** Switch-driven movers' progress, px along their paths (`switchMovers.ts`). */
  moverTravel?: Record<string, { travel: number; prevTravel: number }>;
  /** Powered lifts' clocks: ticks each has run while powered (`belfry.ts`). */
  moverClocks?: Record<string, number>;
  bats: BatState[];
  mites: MiteState[];
  /** The Gaol Chain and its machines (`chain.ts`); null without them. */
  chain: ChainWorldState | null;
  /** Crushers whose current slam is jammed (`machines.ts`). */
  jammedCrushers?: Record<string, boolean>;
  /** Drop-hammers' pending strokes (`machines.ts`). */
  crusherStrokes?: Record<string, CrusherStroke>;
  /** Pendulum blades: angle, and the stopper holding each (`pendulums.ts`). */
  pendulums: PendulumState[];
  /** Each water volume's live surface (`water.ts`); null without water. */
  waterLevels?: Record<string, WaterLevel> | null;
  /** Hot chains, lit fuses, blown barrels and walls (`fire.ts`). */
  fire?: FireState | null;
  /** Quiver racks' pegs, once someone has used one (`racks.ts`). */
  racks?: Record<string, RackPegs>;
  /** Timer switches' sand, once one is stepped (`timers.ts`). */
  timers?: Record<string, TimerState>;
  recordedInputs: InputBitmask[];
  recordedKeyframes: GhostKeyframe[];
  activeSwitches: Record<string, boolean>;
  /** Bodies on each plate this tick (heavy plates need more than one). */
  switchLoad: Record<string, number>;
  activeLasers: Record<string, boolean>;
  /** Ticks left on each laser's short circuit. */
  laserShorts: Record<string, number>;
  crumbles: Record<string, CrumbleState>;
  /** Cracking glass panes' weight timers (`glass.ts`). */
  glass: Record<string, GlassState>;
  /** Iron rooks: walk, tell, blow, tilt, lie and rise (`rooks.ts`). */
  rooks?: RookState[] | null;
  /** Rolling boulders: rest, roll, drop, stop (`boulders.ts`). */
  boulders?: BoulderState[] | null;
  /** Bolt turrets: aim, lock, stun, tie, and their bolts (`turrets.ts`). */
  turrets?: TurretWorldState | null;
  /** Ice: broken ice walls, altars, knockbacks (`ice.ts`). */
  ice?: IceState | null;
  /** Bloom platforms: open, trembling, shut or snapped (`blooms.ts`). */
  blooms?: BloomWorldState | null;
  /** Sanctum bells: queued strikes, who's inside, last rings (`bells.ts`). */
  bells?: BellsState | null;
  /** Gloom flags and lantern crystals (`gloom.ts`). */
  gloom?: GloomState | null;
  arrows: ArrowState[];
  stuckArrows: StuckArrowState[];
  pickups: PickupState[];
  nextArrowId: number;
  /** Whether something is on each tripwire (it fires on the rising edge). */
  tripwiresHeld: Record<string, boolean>;
  /** Tick each arrow trap last fired (-1 if never). */
  trapFiredTick: Record<string, number>;
  /** Wires the live runner walked through this run. */
  playerTrips: number;
  drawbridges: Record<string, DrawbridgeState>;
  crates: CrateState[];
  sentinels: SentinelState[];
  keyCollected: boolean;
  keyPosition: { x: number; y: number } | null;
  /** Who picked the key up (-1 you, i echo i); padlocks and theft read it. */
  keyCarrier?: number | null;
  /** Stage 85: the split chrono-key's parts (`keyParts.ts`). */
  keyParts?: KeyPartsState | null;
  /** Stage 138: seal locks on a door (`gateSeals.ts`). */
  gateSeals?: GateSealsState | null;
  /** Daily 90: crown points' lamps, held or kept (`crownPoints.ts`). */
  crown?: CrownState | null;
  /** Stage 148: scripted frozen echoes, the Kneeling Keeper (`frozenEchoes.ts`). */
  frozenEchoes?: FrozenEchoState[] | null;
  /** A hanging key whose rope was cut: falling, then landed (`vault.ts`). */
  keyFall?: { vy: number; landed: boolean };
  /** Secret Gold Fragment pickup state in this run. */
  goldFragmentPosition?: Point | null;
  goldFragmentFall?: { vy: number; landed: boolean };
  goldFragmentCollected?: boolean;
  goldFragmentCrushed?: boolean;
  /** In-chamber Spirit Ink caches collected during this run. */
  collectedInkCaches?: string[];
  /** Stage 6 slot shrine touched during this run. */
  slotShrineTouched?: boolean;
  exitUnlocked: boolean;
  events: string[];
};

const makeActor = (
  who: Pick<
    ActorState,
    'id' | 'label' | 'roleLabel' | 'isGhost' | 'ghostIndex' | 'skinId'
  >,
  spawn: Point
): ActorState => ({
  ...who,
  x: spawn.x,
  y: spawn.y,
  vx: 0,
  vy: 0,
  facing: 1,
  onGround: false,
  alive: true,
  coyoteTicks: 0,
  jumpBufferTicks: 0,
  prevJumpPressed: false,
  moveCount: 0,
  lastMoveDir: 0,
  fate: 'active',
  fateTick: -1,
  prevX: spawn.x,
  rideIdx: -1,
  mountLocked: false,
  springLaunch: false,
  groundId: '',
  strain: 'none',
  strainClock: 0,
  strainTicks: 0,
  savedVy: 0,
  stunTicks: 0,
  lampTicks: 0,
  knockTicks: 0,
  knockVx: 0,
  swingLaunched: false,
  bow: null,
});

const freshBow = (level: LevelDef, loadout?: Loadout): BowState | null =>
  level.quiver
    ? // Stage 145: a quiver cap trims it (spare arrows too, `quiverCap.ts`).
      capBow(level, {
        stun: level.quiver.stun + extraQuiverArrows(loadout),
        resonance: level.quiver.resonance,
        anchor: level.quiver.anchor ?? 0,
        heavy: level.quiver.heavy ?? 0,
        nocked: 'stun',
        heldTicks: 0,
        cooldown: 0,
        prevFire: false,
        prevSwap: false,
      })
    : null;

/** The run id of stage 100's Memory Echo (the chamber's locked slot 1). */
export const MEMORY_ECHO_ID = 'memory-echo';

/** Clone slots the chamber fills itself (stage 100's Memory Echo). */
export const lockedSlotCount = (level: LevelDef): number =>
  level.memoryEcho ? 1 : 0;

/** One run object per chamber, so cached echo paths keep finding it. */
const MEMORY_RUNS = new WeakMap<LevelDef, GhostRun>();

/** The chamber's Memory Echo as a replayable run, if it has one. */
export const memoryEchoRun = (level: LevelDef): GhostRun | null => {
  const memo = level.memoryEcho;
  if (!memo) return null;
  const cached = MEMORY_RUNS.get(level);
  if (cached) return cached;
  const inputs = memo.inputs.flatMap(([mask, ticks]) =>
    Array.from({ length: ticks }, () => mask)
  );
  const run: GhostRun = {
    id: MEMORY_ECHO_ID,
    author: memo.label,
    levelId: level.id,
    attemptNumber: 0,
    inputs,
    keyframes: [],
    durationTicks: inputs.length,
    moves: 1,
    roleLabel: memo.label,
    skinId: 'hooded-runner',
  };
  MEMORY_RUNS.set(level, run);
  return run;
};

/**
 * The clones a run replays: the chamber's locked slot first, then the
 * submitted clones in the slots left (extras, or a forged copy of the
 * locked run, are dropped). Idempotent; a no-op without a Memory Echo.
 */
export const withLockedSlots = (
  level: LevelDef,
  ghostRuns: GhostRun[]
): GhostRun[] => {
  const memory = memoryEchoRun(level);
  if (!memory) return ghostRuns;
  const own = ghostRuns.filter((run) => run.id !== MEMORY_ECHO_ID);
  return [memory, ...own.slice(0, Math.max(0, level.maxClones - 1))];
};

export type SimulationOptions = {
  /** The phase of a multi-phase chamber to play (stage 150). */
  segment?: number;
  /** Stage 150, phase 3: your last discarded recording returns as the shade. */
  shadeInputs?: number[];
  /** Crates carried across a beacon into the next segment. */
  carriedCrates?: Array<{ id: string; x: number; y: number }>;
  /** Equipped Satchel spoil and/or weekly Boss Relic for this run. */
  loadout?: Loadout;
  /** Stage 100: play without the Memory Echo (its own recording). */
  noMemoryEcho?: boolean;
  /**
   * Daily 88: the chamber tick this segment starts on (the committed
   * segments' ticks summed), read by an eclipse with `persistAcrossBeacons`.
   */
  skyStartTick?: number;
};

export const createInitialSimulation = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  playerSkin: SkinId = 'hooded-runner',
  options: SimulationOptions = {}
): SimulationState => {
  // Paradox snags re-record each echo in this chamber as given (`strains.ts`).
  const chamber = level;
  const segment = options.segment ?? 0;
  // Stage 100: the chamber's Memory Echo takes clone slot 1.
  if (!options.noMemoryEcho) ghostRuns = withLockedSlots(level, ghostRuns);
  // Stage 16: each of the Lagwarden's phases has its own floor layer.
  level = lagwardenPhaseLevel(level, segment);
  // Stage 30: so do the Rewind Wraith's (and their quivers).
  level = wraithPhaseLevel(level, segment);
  // Stage 23: and the Orrery Archer's.
  level = orreryPhaseLevel(level, segment);
  // Stage 36: and the Stoneheart Knight's.
  level = stoneheartPhaseLevel(level, segment);
  // Stage 41: and Shacklejaw's.
  level = shacklejawPhaseLevel(level, segment);
  // Stage 44: and the Ironchain Gaoler's.
  level = gaolerPhaseLevel(level, segment);
  // Stage 51: and the Magnet Prior's.
  level = magnetPriorPhaseLevel(level, segment);
  // Stage 58: and the Hourglass Leech's.
  level = leechPhaseLevel(level, segment);
  // Stage 66: and the Gravebound Bishop's.
  level = bishopPhaseLevel(level, segment);
  // Stage 62: and the Hollow Twin's.
  level = twinPhaseLevel(level, segment);
  // Stage 73: and the Mirror Matron's.
  level = matronPhaseLevel(level, segment);
  // Stage 80: and the Echo Thief's.
  level = thiefPhaseLevel(level, segment);
  // Stage 88: and the Slowtide Abbot's.
  level = abbotPhaseLevel(level, segment);
  // Stage 95: and the Leaden Collector's.
  level = collectorPhaseLevel(level, segment);
  // Stage 102: and the Bellringer of Reversal's.
  level = bellringerPhaseLevel(level, segment);
  // Stage 110: and the Lantern Shepherd's.
  level = shepherdPhaseLevel(level, segment);
  // Stage 114: and the Twinswap Jesters'.
  level = jestersPhaseLevel(level, segment);
  // Stage 118: and the Stutter Choir's.
  level = choirPhaseLevel(level, segment);
  // Stage 126: and the Phase Duchess's.
  level = duchessPhaseLevel(level, segment);
  // Stage 134: and the Quickhand Regent's.
  level = quickhandPhaseLevel(level, segment);
  // Stage 146: and Wardens' Reprise.
  level = reprisePhaseLevel(level, segment);
  // Stage 142: and the Paradox Seer's.
  level = seerPhaseLevel(level, segment);
  // Stage 149: and the Sovereign of Hours'.
  level = sovereignPhaseLevel(level, segment);
  const spawn = segmentSpawn(level, segment);
  const player = makeActor(
    {
      id: 'player',
      label: 'You',
      roleLabel: level.key ? 'Get the key & escape' : 'Reach the exit',
      isGhost: false,
      ghostIndex: -1,
      skinId: playerSkin,
    },
    spawn
  );
  player.bow = freshBow(level, options.loadout);
  const aegisCharges = hasAegisShield(options.loadout) ? 1 : 0;
  player.aegisCharges = aegisCharges;
  player.aegisIframes = 0;

  const ghosts: ActorState[] = ghostRuns.map((run, idx) => {
    const ghost = makeActor(
      {
        id: run.id,
        label: `Clone ${idx + 1}`,
        roleLabel: run.roleLabel || `Attempt ${run.attemptNumber}`,
        isGhost: true,
        ghostIndex: idx,
        skinId: playerSkin,
      },
      spawn
    );
    // Echoes replay runs recorded with the same loadout, so they carry the
    // same quiver (a recorded shot must fire again on replay).
    ghost.bow = freshBow(level, options.loadout);
    // ...and the same Aegis: a hit it took while recording, it takes again.
    ghost.aegisCharges = aegisCharges;
    ghost.aegisIframes = 0;
    return ghost;
  });

  // Stage 150: counterfeits (phase 1) and the shade (phase 3) are the
  // boss's bodies, never clones: no slot, no plate, nothing stands on them.
  let lastEcho: LastEchoState | null = null;
  if (level.lastEcho) {
    const counterfeits =
      segment === 0
        ? ghostRuns.map((_, idx) =>
            makeActor(
              {
                id: `counterfeit-${idx}`,
                label: 'Counterfeit',
                roleLabel: '',
                isGhost: false,
                ghostIndex: idx,
                skinId: playerSkin,
              },
              spawn
            )
          )
        : [];
    const shade =
      segment === 2
        ? makeActor(
            {
              id: 'shade',
              label: 'Shade',
              roleLabel: '',
              isGhost: false,
              ghostIndex: -1,
              skinId: playerSkin,
            },
            spawn
          )
        : null;
    const shadeInputs =
      options.shadeInputs && options.shadeInputs.length > 0
        ? options.shadeInputs
        : FIRST_ECHO_INPUTS;
    lastEcho = createLastEchoState(segment, counterfeits, shade, shadeInputs);
  }
  const targetsLit: Record<string, number> = {};
  for (const t of level.targets ?? []) targetsLit[t.id] = 0;

  const preHungCrates = new Set(
    (level.pulleys ?? [])
      .filter(
        (p) =>
          p.preTied &&
          p.load.kind === 'crate' &&
          (level.posts ?? []).some((q) => q.id === p.preTied)
      )
      .map((p) => (p.load.kind === 'crate' ? p.load.id : ''))
  );
  const crates: CrateState[] = level.crates.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    vy: 0,
    size: c.size,
    // A bolted crate never moves: like a hung one, it's Fixed and unshovable.
    ...(c.hangFrom || c.rope || c.fixed || preHungCrates.has(c.id)
      ? { hung: true }
      : {}),
    ...(c.material && c.material !== 'wood' ? { heavy: true } : {}),
  }));
  // Clock-bomb barrels are Light crates too (`fire.ts`).
  crates.push(...bombCrates(level));
  // Ice blocks are Light crates too (`ice.ts`).
  crates.push(...iceBlockCrates(level));
  if (options.carriedCrates) {
    for (const cc of options.carriedCrates) {
      const existing = crates.find((c) => c.id === cc.id);
      if (existing) {
        existing.x = cc.x;
        existing.y = cc.y;
        existing.hung = false;
      } else {
        const cdef = level.crates.find((c) => c.id === cc.id);
        crates.push({
          id: cc.id,
          x: cc.x,
          y: cc.y,
          vy: 0,
          size: cdef?.size ?? 36,
          ...(cdef?.material && cdef.material !== 'wood' ? { heavy: true } : {}),
        });
      }
    }
  }

  const sentinels: SentinelState[] = level.sentinels.map((s) => ({
    id: s.id,
    x: s.x,
    y: s.y,
    vx: -s.speed,
    minX: s.minX,
    maxX: s.maxX,
    speed: s.speed,
    radius: s.radius,
    alerted: false,
    distractedByGhost: false,
    stunTicks: 0,
    leapUp: s.leap?.up ?? 0,
    leapAcross: s.leap?.across ?? 0,
    laneY: s.y,
    perchId: '',
    leap: null,
    growlTicks: 0,
    growlPerchId: '',
    wokeAt: -1_000_000,
    stunChain: 0,
  }));
  // Gear hounds face their `dir` and start out patrolling (`hounds.ts`).
  initHounds(level.sentinels, sentinels);

  const activeSwitches: Record<string, boolean> = {};
  const switchLoad: Record<string, number> = {};
  for (const sw of level.switches) {
    activeSwitches[sw.id] = false;
    switchLoad[sw.id] = 0;
  }

  // A lever's circuit is live from the first tick (armed right = on).
  const levers = createLeverStates(level);
  for (const lv of level.levers ?? []) {
    activeSwitches[lv.id] = lv.state === 'right';
  }
  // Daily 51: a pressure lock's circuit is live from the first tick.
  publishPressureLocks(level, activeSwitches, segment);

  const activeLasers: Record<string, boolean> = {};
  const laserShorts: Record<string, number> = {};
  for (const ls of level.lasers) {
    activeLasers[ls.id] = true;
    laserShorts[ls.id] = 0;
  }

  const crumbles: Record<string, CrumbleState> = {};
  for (const plat of level.platforms) {
    if (plat.crumble) crumbles[plat.id] = { phase: 'solid', ticks: 0 };
  }

  const tripwiresHeld: Record<string, boolean> = {};
  for (const tw of level.tripwires ?? []) tripwiresHeld[tw.id] = false;
  const trapFiredTick: Record<string, number> = {};
  for (const trap of level.arrowTraps ?? []) trapFiredTick[trap.id] = -1;
  const drawbridges: Record<string, DrawbridgeState> = {};
  for (const db of level.drawbridges ?? []) {
    drawbridges[db.id] = { phase: 'up', ticks: 0 };
  }

  // Stage 8: the Copycat Automaton sets its phase's gates and crates.
  const copycat = level.copycat
    ? createCopycatState(
        segment,
        spawn,
        ACTOR_WIDTH,
        ACTOR_HEIGHT,
        ghostRuns.length + 1,
        crates,
        level.copycatDuel
      )
    : null;

  return {
    level,
    tick: 0,
    status: 'running',
    failReason: '',
    failCause: '',
    player,
    ghosts,
    ghostRuns,
    ghostClock: 0,
    ghostClocks: ghostRuns.map(() => 0),
    shots: [],
    nextShotId: 1,
    targetsLit,
    segment,
    // Daily 88: the sky runs on across beacons (`eclipse.ts`).
    ...(options.skyStartTick ? { skyStartTick: options.skyStartTick } : {}),
    ...(options.loadout ? { loadout: options.loadout } : {}),
    lastEcho,
    copycat,
    lagwarden: createLagwardenState(level, segment),
    wraith: createWraithState(level, segment),
    orrery: createOrreryState(level, segment),
    stoneheart: createStoneheartState(level, segment),
    shacklejaw: createShacklejawState(level, segment),
    gaoler: createGaolerState(level, segment),
    magnetPrior: createMagnetPriorState(level, segment),
    leech: createLeechState(level, segment),
    bishop: createBishopState(level, segment, ghostRuns.length),
    hollowTwin: createHollowTwinState(level, segment),
    matron: createMatronState(level, segment, ghostRuns.length),
    thief: createThiefState(level, segment),
    abbot: createAbbotState(level, segment),
    collector: createCollectorState(level, segment),
    bellringer: createBellringerState(level, segment),
    shepherd: createShepherdState(level, segment),
    jesters: createJestersState(level, segment),
    choir: createChoirState(level, segment, ghostRuns.length),
    duchess: createDuchessState(level, segment),
    quickhand: createQuickhandState(level, segment, ghostRuns.length),
    reprise: createRepriseState(level, segment, ghostRuns.length),
    seer: createSeerState(level, segment),
    sovereign: createSovereignState(level, segment, ghostRuns.length),
    rifts: createRiftStates(level),
    corruption: createCorruptionState(level, ghostRuns.length),
    snag: createSnagState(level, ghostRuns, (prior, run) =>
      recordingPath(chamber, prior, run, options)
    ),
    slowField: createSlowFieldState(level, ghostRuns.length),
    lifts: createLiftStates(level),
    levers,
    movers: createMoverStates(level),
    bats: createBatStates(level),
    mites: createMiteStates(level),
    chain: createChainState(level, ghostRuns.length),
    pendulums: createPendulumStates(level),
    waterLevels: createWaterLevels(level, crates, segment),
    sluices: createSluiceState(level, activeSwitches, levers),
    // Daily 56: flywheels (after the levers: a brake reads its circuit).
    flywheels: createFlywheelState(level, activeSwitches),
    cisterns: createCisternState(level, levers),
    fire: createFireState(level),
    recordedInputs: [],
    recordedKeyframes: [{ tick: 0, x: spawn.x, y: spawn.y }],
    activeSwitches,
    switchLoad,
    activeLasers,
    laserShorts,
    crumbles,
    glass: createGlassStates(level),
    bells: createBellsState(level),
    rooks: createRookStates(level),
    boulders: createBoulderStates(level),
    turrets: createTurretState(level),
    ice: createIceState(level),
    blooms: createBloomState(level),
    gloom: createGloomState(level),
    prisms: createPrismState(level),
    arrows: [],
    stuckArrows: [],
    pickups: [],
    nextArrowId: 1,
    tripwiresHeld,
    trapFiredTick,
    playerTrips: 0,
    drawbridges,
    crates,
    sentinels,
    // Daily 53: a key a beacon required stays in your hand (`keyReturn.ts`).
    keyCollected: keyCarriedInto(level, segment),
    ...(keyCarriedInto(level, segment) ? { keyCarrier: -1 } : {}),
    // Stage 85: a chrono-key split into parts (`keyParts.ts`).
    keyParts: createKeyPartsState(level, segment),
    gateSeals: createGateSealsState(level, segment),
    // Daily 90: crown points; earlier beacons' kept points stay kept.
    crown: createCrownState(level, segment),
    frozenEchoes: createFrozenEchoes(level, (id, at) =>
      makeActor(
        {
          id,
          label: 'Frozen echo',
          roleLabel: '',
          isGhost: false,
          ghostIndex: -1,
          skinId: playerSkin,
        },
        at
      )
    ),
    keyPosition:
      level.key && !level.key.forgedBy && !keyCarriedInto(level, segment)
        ? { x: level.key.x, y: level.key.y }
        : null,
    goldFragmentPosition: level.goldFragment
      ? { x: level.goldFragment.x, y: level.goldFragment.y }
      : null,
    goldFragmentCollected: false,
    goldFragmentCrushed: false,
    collectedInkCaches: [],
    slotShrineTouched: false,
    exitUnlocked: false,
    events: [],
  };
};

/**
 * Paradox snags: an echo's recorded path, rebuilt by re-recording it from
 * its inputs with the echoes before it replaying (as the game recorded
 * it). The client's keyframes are never trusted. Capped at a full run, and
 * cached per recording and line-up, so a verify re-simulates each echo once.
 */
const recordingPath = (
  level: LevelDef,
  prior: GhostRun[],
  run: GhostRun,
  options: SimulationOptions
): Float64Array =>
  memoPath(
    run,
    level,
    prior,
    [
      options.segment ?? 0,
      options.shadeInputs,
      options.carriedCrates,
      options.loadout,
      // Daily 88: a persistent sky changes what an echo meets.
      options.skyStartTick ?? 0,
    ],
    () => {
      // Stage 100: the Memory Echo was recorded alone (not behind itself).
      const sim = createInitialSimulation(
        level,
        prior,
        'hooded-runner',
        run.id === MEMORY_ECHO_ID ? { ...options, noMemoryEcho: true } : options
      );
      const n = Math.min(run.inputs.length, MAX_RUN_TICKS);
      const out = new Float64Array(2 * (n + 1));
      out[0] = sim.player.x;
      out[1] = sim.player.y;
      let k = 0;
      while (k < n && sim.status === 'running') {
        stepSimulation(sim, run.inputs[k] ?? INPUT_NONE);
        k += 1;
        out[2 * k] = sim.player.x;
        out[2 * k + 1] = sim.player.y;
      }
      return k < n ? out.slice(0, 2 * (k + 1)) : out;
    }
  );

/**
 * Math.hypot's precision is implementation-defined, so iOS (JavaScriptCore)
 * and the Node server (V8) could disagree at a threshold. Math.sqrt is
 * correctly rounded everywhere, which keeps server-side run verification exact.
 */
const planarDistance = (dx: number, dy: number): number =>
  Math.sqrt(dx * dx + dy * dy);

const onSwitchGeometry = (
  // Daily 69: a glass partner (a box, not an actor) stands on plates too.
  actor: Pick<ActorState, 'x' | 'y'>,
  sw: SwitchDef
): boolean => {
  const centerX = actor.x + ACTOR_WIDTH / 2;
  const bottom = actor.y + ACTOR_HEIGHT;
  return (
    centerX >= sw.x - 10 &&
    centerX <= sw.x + sw.width + 10 &&
    Math.abs(bottom - sw.y) <= 18
  );
};

/** The one rule for "standing on a pressure plate" (engine, HUD and effects). */
export const isActorOnSwitch = (actor: ActorState, sw: SwitchDef): boolean =>
  actor.alive && onSwitchGeometry(actor, sw);

/** Statues are stone: they weigh a plate down too. */
const pressesSwitch = (actor: ActorState, sw: SwitchDef): boolean =>
  (actor.alive || actor.fate === 'petrified') && onSwitchGeometry(actor, sw);

const crateOnSwitch = (crate: CrateState, sw: SwitchDef): boolean => {
  const crateCenterX = crate.x + crate.size / 2;
  const crateBottom = crate.y + crate.size;
  // Daily 80: a ceiling plate feels a crate's top pressed up against it.
  if (sw.ceiling) {
    return (
      crateCenterX >= sw.x - 8 &&
      crateCenterX <= sw.x + sw.width + 8 &&
      Math.abs(crate.y - sw.y) <= 2
    );
  }
  return (
    crateCenterX >= sw.x - 8 &&
    crateCenterX <= sw.x + sw.width + 8 &&
    Math.abs(crateBottom - sw.y) <= 16
  );
};

/** Bodies a plate needs at once to switch on. */
export const switchWeight = (sw: SwitchDef): number =>
  Math.max(1, Math.floor(sw.weight ?? 1));

export const isPlatformSolid = (
  platform: PlatformDef,
  activeSwitches: Record<string, boolean>,
  crumbles?: Record<string, CrumbleState>
): boolean => {
  if (platform.crumble && crumbles?.[platform.id]?.phase === 'gone') {
    return false;
  }
  if (!platform.controlledBySwitchId && !platform.controlledBySwitchIds) {
    return true;
  }
  // A door on several switches needs every one of them (stage 111).
  const swActive = platform.controlledBySwitchIds
    ? platform.controlledBySwitchIds.every((id) => Boolean(activeSwitches[id]))
    : Boolean(activeSwitches[platform.controlledBySwitchId ?? '']);
  if (platform.behavior === 'retract') {
    return !swActive;
  }
  return swActive;
};

/** Whether a pulsing laser is in the "on" part of its cycle (always true otherwise). */
export const laserPulseOn = (ls: LaserDef, tick: number): boolean => {
  if (!ls.pulse) return true;
  const period = Math.max(1, ls.pulse.onTicks + ls.pulse.offTicks);
  const phase = (tick + (ls.pulse.offsetTicks ?? 0)) % period;
  return phase < ls.pulse.onTicks;
};

/** A clone is solid while it lives, and forever once it has turned to stone. */
export const isSolidBody = (actor: ActorState): boolean =>
  actor.isGhost && (actor.fate === 'active' || actor.fate === 'petrified');

/**
 * Clones an actor can stand on. A clone only stands on clones recorded before
 * it (its past), exactly as when it was recorded, so every replay stays
 * exact; you stand on all of them.
 */
const bodiesUnder = (
  state: SimulationState,
  actor: ActorState
): ActorState[] => {
  if (state.level.classicClones) return [];
  const limit = actor.isGhost ? actor.ghostIndex : state.ghosts.length;
  const bodies: ActorState[] = [];
  for (let i = 0; i < state.ghosts.length; i += 1) {
    const ghost = state.ghosts[i]!;
    if (ghost === actor || !isSolidBody(ghost)) continue;
    // A stalled clone is world geometry: anyone may stand on it, even a
    // clone recorded before it (the deliberate paradox exception).
    if (i < limit || (ghost.alive && ghost.strain === 'stall')) {
      bodies.push(ghost);
    }
  }
  return bodies;
};

/** A pushed crate can't slide into a wall. */
const stopCrateAtWalls = (
  crate: CrateState,
  solidPlatforms: PlatformDef[],
  dir: 1 | -1
): void => {
  for (const plat of solidPlatforms) {
    if (plat.style === 'ledge') continue;
    const overlapsY =
      crate.y + crate.size - 4 > plat.y && crate.y + 4 < plat.y + plat.height;
    const overlapsX =
      crate.x + crate.size > plat.x && crate.x < plat.x + plat.width;
    if (!overlapsY || !overlapsX) continue;
    crate.x = dir > 0 ? plat.x - crate.size : plat.x + plat.width;
  }
};

/** How riders may jump off mounts (see `LevelDef.echoVault`). */
type MountRule = {
  grounded: boolean;
  frozen: boolean;
  /** A mount hanging still from its chain counts as held (`chain.ts`). */
  still?: (body: ActorState) => boolean;
  /** The grounded rule for this mount only (one inside a rift field). */
  lockIf?: (body: ActorState) => boolean;
};
const FREE_MOUNTS: MountRule = { grounded: false, frozen: false };

/** The grounded-mount rule applies unless the level turns the Echo Vault on. */
const mountRuleFor = (state: SimulationState): MountRule =>
  state.level.echoVault === false
    ? {
        grounded: true,
        frozen: clonesFrozenAt(state.level.boss, state.tick),
        ...(state.chain
          ? { still: (b: ActorState) => chainHangsStill(state, b) }
          : {}),
      }
    : state.corruption
      ? {
          grounded: false,
          frozen: clonesFrozenAt(state.level.boss, state.tick),
          lockIf: (b: ActorState) => mountInRift(state, b),
        }
      : state.matron
        ? // Stage 73: the echo she watches is no launch pad.
          {
            grounded: false,
            frozen: false,
            lockIf: (b: ActorState) => matronHoldsMount(state, b),
          }
        : FREE_MOUNTS;

const stepActorPhysics = (
  actor: ActorState,
  input: InputBitmask,
  solidPlatforms: PlatformDef[],
  crates: CrateState[],
  bodies: readonly ActorState[],
  worldWidth: number,
  moveSpeed = MOVE_SPEED,
  mountRule: MountRule = FREE_MOUNTS,
  swim: SwimInfo | null = null,
  draft: number | null = null
): void => {
  if (!actor.alive) {
    return;
  }

  // A thrown body (the Last Echo's shove) has no control until it lands.
  const knocked = actor.knockTicks > 0;
  const left = !knocked && (input & INPUT_LEFT) !== 0;
  const right = !knocked && (input & INPUT_RIGHT) !== 0;
  const jump = !knocked && (input & INPUT_JUMP) !== 0;

  let moveDir = 0;
  if (left && !right) {
    moveDir = -1;
    actor.facing = -1;
  } else if (right && !left) {
    moveDir = 1;
    actor.facing = 1;
  }

  if (moveDir !== 0 && moveDir !== actor.lastMoveDir) {
    actor.moveCount += 1;
    actor.lastMoveDir = moveDir;
  } else if (moveDir === 0) {
    actor.lastMoveDir = 0;
  }

  actor.vx = moveDir * moveSpeed;
  // On ice your speed changes only 5 px/s a tick (`ice.ts`).
  if (actor.iceVx !== undefined) actor.vx = iceActorVx(actor, actor.vx);
  if (knocked) {
    if (actor.swingLaunched) {
      const rawDir =
        ((input & INPUT_RIGHT) !== 0 ? 1 : 0) -
        ((input & INPUT_LEFT) !== 0 ? 1 : 0);
      if (
        rawDir !== 0 &&
        actor.knockVx !== 0 &&
        Math.sign(rawDir) !== Math.sign(actor.knockVx)
      ) {
        const next = Math.abs(actor.knockVx) - 18;
        actor.knockVx = next > 0 ? Math.sign(actor.knockVx) * next : 0;
      }
    }
    actor.vx = actor.knockVx;
    actor.knockTicks -= 1;
  }
  // In water you swim slower and currents push you (`water.ts`).
  if (swim) actor.vx = swimVx(actor.vx, swim);

  // Coyote time & jump buffer (none while riding a mount in the air)
  if (actor.onGround && !actor.mountLocked) {
    actor.coyoteTicks = 7;
  } else if (actor.coyoteTicks > 0) {
    actor.coyoteTicks -= 1;
  }

  const jumpJustPressed = jump && !actor.prevJumpPressed;
  actor.prevJumpPressed = jump;

  if (jumpJustPressed) {
    actor.jumpBufferTicks = 7;
    if (actor.lastMoveDir === 0) {
      actor.moveCount += 1;
    }
  } else if (actor.jumpBufferTicks > 0) {
    actor.jumpBufferTicks -= 1;
  }

  // In water a jump press is a stroke (`water.ts`).
  if (swim) swimStroke(actor, swim);
  if (actor.jumpBufferTicks > 0 && actor.coyoteTicks > 0) {
    actor.vy = JUMP_VELOCITY;
    actor.onGround = false;
    actor.coyoteTicks = 0;
    actor.jumpBufferTicks = 0;
  }

  // Variable jump height if jump released early (not off a spring pad)
  if (actor.springLaunch && actor.vy >= 0) actor.springLaunch = false;
  if (!jump && !actor.springLaunch && actor.vy < JUMP_VELOCITY * 0.45) {
    actor.vy = JUMP_VELOCITY * 0.45;
  }

  // Apply gravity (water: ×0.4 and a slow sink; a vent's draft: −0.6)
  actor.vy = swim?.swimming
    ? swimFall(actor.vy)
    : draft !== null
      ? draftVy(actor.vy, draft)
      : Math.min(actor.vy + GRAVITY * DT, MAX_FALL_SPEED);

  // Riders move with the clone under their feet.
  let carry = 0;
  if (actor.rideIdx >= 0) {
    const mount = bodies.find((b) => b.ghostIndex === actor.rideIdx);
    if (mount) carry = mount.x - mount.prevX;
  }

  // Horizontal movement & collisions
  const dx = actor.vx * DT + carry;
  const startX = actor.x;
  const nextX = actor.x + dx;
  actor.x = Math.max(32, Math.min(worldWidth - 32 - ACTOR_WIDTH, nextX));

  const overlapsAt = (x: number, plat: PlatformDef): boolean =>
    x + ACTOR_WIDTH > plat.x &&
    x < plat.x + plat.width &&
    actor.y + ACTOR_HEIGHT > plat.y + 4 &&
    actor.y < plat.y + plat.height - 4;
  for (const plat of solidPlatforms) {
    if (plat.style === 'ledge') {
      continue;
    }
    if (!overlapsAt(actor.x, plat)) continue;
    if (overlapsAt(startX, plat)) {
      // Already inside before moving (a gate closed on you): out the side
      // your centre is on, never through to the far side.
      const centre = startX + ACTOR_WIDTH / 2;
      actor.x =
        centre < plat.x + plat.width / 2
          ? plat.x - ACTOR_WIDTH
          : plat.x + plat.width;
    } else if (dx > 0) {
      actor.x = plat.x - ACTOR_WIDTH;
    } else if (dx < 0) {
      actor.x = plat.x + plat.width;
    }
  }

  // Push crates horizontally. A crate stops at walls, and so does whoever
  // is pushing it.
  for (const crate of crates) {
    if (
      actor.x + ACTOR_WIDTH > crate.x &&
      actor.x < crate.x + crate.size &&
      actor.y + ACTOR_HEIGHT > crate.y + 4 &&
      actor.y < crate.y + crate.size
    ) {
      // A hanging crate swings on its rope: it stops you like a wall (and
      // so does an iron or stone one: only chains move those).
      if (crate.hung || crate.heavy) {
        if (actor.vx > 0) actor.x = crate.x - ACTOR_WIDTH;
        else if (actor.vx < 0) actor.x = crate.x + crate.size;
        continue;
      }
      if (actor.vx > 0) {
        crate.x = Math.min(worldWidth - 60 - crate.size, actor.x + ACTOR_WIDTH);
        stopCrateAtWalls(crate, solidPlatforms, 1);
        if (crate.afloat) stopFloatAtCrates(crate, crates, 1);
        if (crate.slideVx !== undefined) iceShove(crate, crates, actor.vx);
        if (actor.x + ACTOR_WIDTH > crate.x) actor.x = crate.x - ACTOR_WIDTH;
      } else if (actor.vx < 0) {
        crate.x = Math.max(40, actor.x - crate.size);
        stopCrateAtWalls(crate, solidPlatforms, -1);
        if (crate.afloat) stopFloatAtCrates(crate, crates, -1);
        if (crate.slideVx !== undefined) iceShove(crate, crates, actor.vx);
        if (actor.x < crate.x + crate.size) actor.x = crate.x + crate.size;
      }
    }
  }
  // On ice a wall stops you dead; otherwise you keep the speed (`ice.ts`).
  iceAfterMove(actor, nextX);

  // Vertical movement & landing
  const prevBottom = actor.y + ACTOR_HEIGHT;
  const wasGrounded = actor.onGround;
  actor.y += actor.vy * DT;
  actor.onGround = false;
  actor.rideIdx = -1;
  actor.groundId = '';
  actor.mountLocked = false;

  for (const plat of solidPlatforms) {
    const overlapsX =
      actor.x + ACTOR_WIDTH > plat.x + 2 && actor.x < plat.x + plat.width - 2;
    if (!overlapsX) {
      continue;
    }

    // Landing on top of platform (never on a bud's rounded tip)
    if (
      !plat.rounded &&
      actor.vy >= 0 &&
      prevBottom <= plat.y + 12 &&
      actor.y + ACTOR_HEIGHT >= plat.y
    ) {
      actor.y = plat.y - ACTOR_HEIGHT;
      actor.vy = 0;
      actor.onGround = true;
      actor.groundId = plat.id;
    } else if (
      plat.style !== 'ledge' &&
      actor.vy < 0 &&
      actor.y <= plat.y + plat.height &&
      actor.y + ACTOR_HEIGHT > plat.y + plat.height
    ) {
      // Hitting head on ceiling
      actor.y = plat.y + plat.height;
      actor.vy = 0;
    }
  }

  // The world's top is a ceiling: nobody climbs out over a wall hung from y 0.
  if (actor.y < 0) {
    actor.y = 0;
    if (actor.vy < 0) actor.vy = 0;
  }

  // Landing on top of crates
  for (const crate of crates) {
    const overlapsX =
      actor.x + ACTOR_WIDTH > crate.x + 2 && actor.x < crate.x + crate.size - 2;
    if (
      overlapsX &&
      actor.vy >= 0 &&
      prevBottom <= crate.y + 10 &&
      actor.y + ACTOR_HEIGHT >= crate.y
    ) {
      actor.y = crate.y - ACTOR_HEIGHT;
      actor.vy = 0;
      actor.onGround = true;
      actor.groundId = '';
      // Grounded-mount rule: a falling crate (its rope just cut) is no
      // springboard either.
      if (mountRule.grounded && !crate.hung && crate.vy > 0) {
        actor.mountLocked = true;
        actor.coyoteTicks = 0;
      }
    }
  }

  // Landing on a clone's head (echo step) or a statue
  for (const body of bodies) {
    const overlapsX =
      actor.x + ACTOR_WIDTH > body.x + 3 && actor.x < body.x + ACTOR_WIDTH - 3;
    if (
      overlapsX &&
      actor.vy >= 0 &&
      prevBottom <= body.y + 12 &&
      actor.y + ACTOR_HEIGHT >= body.y
    ) {
      actor.y = body.y - ACTOR_HEIGHT;
      actor.vy = 0;
      actor.onGround = true;
      actor.rideIdx = body.ghostIndex;
      actor.groundId = '';
      // A rising carrier can't lift its rider into a ceiling.
      stopRiderAtCeiling(actor, body, bodies, solidPlatforms);
      // Grounded-mount rule: a mount in the air is no springboard. A
      // statue, a stalled or frozen echo is held still, so it counts.
      const held =
        body.onGround ||
        body.fate === 'petrified' ||
        body.strain === 'stall' ||
        mountRule.frozen ||
        Boolean(mountRule.still?.(body));
      // Echo Vault on: a mount inside a rift field still gives no vault.
      const locks = mountRule.grounded || Boolean(mountRule.lockIf?.(body));
      if (locks && !held) {
        actor.mountLocked = true;
        actor.coyoteTicks = 0;
      }
    }
  }

  // Walking down a sagging chain bridge keeps your feet on it.
  if (wasGrounded && !actor.onGround) snapToChainBridge(actor, solidPlatforms);

  // Snapped up onto a head beside a wall, a rider can end up inside it; push
  // it out to the nearer side now (otherwise the next step resolves it by
  // walking direction and can pop it through to the far side).
  if (actor.rideIdx >= 0) {
    for (const plat of solidPlatforms) {
      if (plat.style === 'ledge') continue;
      if (
        actor.x + ACTOR_WIDTH > plat.x &&
        actor.x < plat.x + plat.width &&
        actor.y + ACTOR_HEIGHT > plat.y + 4 &&
        actor.y < plat.y + plat.height - 4
      ) {
        const centre = actor.x + ACTOR_WIDTH / 2;
        actor.x =
          centre < plat.x + plat.width / 2
            ? plat.x - ACTOR_WIDTH
            : plat.x + plat.width;
      }
    }
  }
  // Ice mode starts on an ice floor and ends on anything else (`ice.ts`).
  iceAfterLanding(actor, solidPlatforms, Boolean(swim?.swimming));
};

/**
 * A rider snapped onto a rising carrier (or a rising stack of them) whose
 * head would enter a ceiling stops with its head on the ceiling, and the
 * stack under it is stopped beneath it, as a head-bump stops a jump. Before,
 * the rider was carried into the block and squeezed out of its nearer side
 * with its Echo Vault intact. A standing stack keeps the old push-out (a
 * rider stepping onto a head beside a wall).
 */
const stopRiderAtCeiling = (
  actor: ActorState,
  body: ActorState,
  bodies: readonly ActorState[],
  platforms: PlatformDef[]
): void => {
  let roof: number | null = null;
  for (const p of platforms) {
    if (p.style === 'ledge') continue;
    if (actor.x + ACTOR_WIDTH <= p.x + 2 || actor.x >= p.x + p.width - 2) {
      continue;
    }
    const bottom = p.y + p.height;
    if (p.y < actor.y && bottom > actor.y && (roof === null || bottom > roof)) {
      roof = bottom;
    }
  }
  if (roof === null) return;
  // The stack under the rider, top to bottom.
  const stack: ActorState[] = [];
  let carrier: ActorState | undefined = body;
  while (carrier && stack.length < 4) {
    stack.push(carrier);
    const top: number = carrier.y + ACTOR_HEIGHT;
    const under: number = carrier.rideIdx;
    carrier =
      under >= 0
        ? bodies.find((b) => b.ghostIndex === under && Math.abs(b.y - top) < 1)
        : undefined;
  }
  if (!stack.some((c) => c.vy < 0)) return;
  const drop = roof - actor.y;
  actor.y = roof;
  for (const c of stack) {
    c.y += drop;
    if (c.vy < 0) c.vy = 0;
  }
};

/** A statue has no will of its own: it just drops onto whatever is below. */
const settleStatue = (
  statue: ActorState,
  solidPlatforms: PlatformDef[],
  worldHeight: number
): void => {
  if (statue.y > worldHeight + 80) return;
  const prevBottom = statue.y + ACTOR_HEIGHT;
  statue.vy = Math.min(statue.vy + GRAVITY * DT, MAX_FALL_SPEED);
  statue.y += statue.vy * DT;
  statue.onGround = false;
  statue.groundId = '';
  for (const plat of solidPlatforms) {
    const overlapsX =
      statue.x + ACTOR_WIDTH > plat.x + 2 && statue.x < plat.x + plat.width - 2;
    if (
      overlapsX &&
      prevBottom <= plat.y + 12 &&
      statue.y + ACTOR_HEIGHT >= plat.y
    ) {
      statue.y = plat.y - ACTOR_HEIGHT;
      statue.vy = 0;
      statue.onGround = true;
      statue.groundId = plat.id;
    }
  }
};

const mirrorInput = (input: InputBitmask): InputBitmask => {
  const left = (input & INPUT_LEFT) !== 0;
  const right = (input & INPUT_RIGHT) !== 0;
  let out = input & ~(INPUT_LEFT | INPUT_RIGHT);
  if (left) out |= INPUT_RIGHT;
  if (right) out |= INPUT_LEFT;
  return out;
};

/**
 * A feral clone hunts the nearest clean actor (you win ties): it tears for
 * 0.75 s, then runs at them, hopping what it can clear and stopping at what
 * it can't (`feral.ts`).
 */
const feralInput = (
  state: SimulationState,
  feral: ActorState,
  solidPlatforms: PlatformDef[]
): InputBitmask =>
  // It hops a bolted iron desk like a step (`hounds.ts`, stage 79).
  feralHuntInput(state, feral, withBoltedCrates(state, solidPlatforms));

/** What a clone does this tick, given its recording and its strain. */
const ghostInputFor = (
  state: SimulationState,
  idx: number,
  solidPlatforms: PlatformDef[]
): InputBitmask => {
  const ghost = state.ghosts[idx]!;
  const run = state.ghostRuns[idx];
  const at = (k: number): InputBitmask =>
    run && k >= 0 && k < run.inputs.length
      ? (run.inputs[k] ?? INPUT_NONE)
      : INPUT_NONE;
  // Stage 88: in slow water an echo plays behind its memory (`slowField.ts`).
  const clock = slowInputClock(
    state,
    idx,
    state.ghostClocks[idx] ?? state.ghostClock
  );
  // Stage 80: a hijacked echo walks the Echo Thief's script.
  if (ghost.hijack) return thiefPuppetInput(state, idx);
  if (ghost.strain === 'mirror') return mirrorInput(at(clock));
  if (ghost.strain === 'loop') {
    const start = Math.max(0, ghost.strainClock - LOOP_WINDOW_TICKS);
    const len = ghost.strainClock - start;
    return len > 0 ? at(start + (ghost.strainTicks % len)) : INPUT_NONE;
  }
  if (ghost.strain === 'feral') {
    return ghost.stunTicks > 0
      ? INPUT_NONE
      : feralInput(state, ghost, solidPlatforms);
  }
  return at(clock);
};

/** The Meridian Bow: tap Fire for a level shot, hold then release for 45°. */
const stepBow = (
  state: SimulationState,
  actor: ActorState,
  input: InputBitmask
): void => {
  const bow = actor.bow;
  if (!bow || !actor.alive) return;
  const fire = (input & INPUT_FIRE) !== 0;
  const swap = (input & INPUT_SWAP) !== 0;
  // SWAP cycles Stun → Resonance → Anchor through what you hold.
  if (swap && !bow.prevSwap) bow.nocked = nextArrowKind(bow);
  if (bow.cooldown > 0) bow.cooldown -= 1;
  if (fire) {
    bow.heldTicks += 1;
  } else if (bow.prevFire) {
    const kind =
      bow[bow.nocked] > 0 ? bow.nocked : bow.stun > 0 ? 'stun' : null;
    if (bow.cooldown === 0 && kind) {
      const up = bow.heldTicks >= SHOT_HOLD_TICKS;
      const diag = SHOT_SPEED * Math.SQRT1_2;
      bow[kind] -= 1;
      if (bow[bow.nocked] <= 0) bow.nocked = 'stun';
      bow.cooldown = SHOT_COOLDOWN_TICKS;
      state.shots.push({
        id: state.nextShotId,
        owner: actor.isGhost ? actor.ghostIndex : -1,
        kind,
        x: actor.x + ACTOR_WIDTH / 2,
        y: actor.y + ACTOR_HEIGHT / 2,
        vx: actor.facing * (up ? diag : SHOT_SPEED),
        vy: up ? -diag : 0,
        travelled: 0,
      });
      state.nextShotId += 1;
      state.events.push(
        `shot-fired:${actor.isGhost ? actor.ghostIndex : -1}:${kind}:${up ? 45 : 0}`
      );
    } else {
      state.events.push(`shot-dry:${actor.isGhost ? actor.ghostIndex : -1}`);
    }
    bow.heldTicks = 0;
  }
  bow.prevFire = fire;
  bow.prevSwap = swap;
  syncQuiverCap(state.level, bow);
};

/**
 * Haste fields (stage 129, `fields.ts`): the extra steps an actor whose
 * centre is inside one takes this tick, on the same input, chain, body and
 * bow alike. Its clock is the recording index it plays: yours is the tick,
 * a clean echo's its recording clock (a corrupted one counts its strain).
 */
const stepHaste = (
  state: SimulationState,
  actor: ActorState,
  input: InputBitmask,
  platforms: PlatformDef[],
  worldWidth: number,
  mountRule: MountRule
): void => {
  const i = actor.ghostIndex;
  const clock = !actor.isGhost
    ? state.tick
    : actor.strain === 'none' || actor.strain === 'mirror'
      ? (state.ghostClocks[i] ?? state.ghostClock)
      : actor.strainTicks;
  const steps = hasteSteps(state, actor, clock, ACTOR_WIDTH, ACTOR_HEIGHT);
  const speed =
    actor.strain === 'feral'
      ? FERAL_SPEED
      : actor.hijack
        ? PUPPET_SPEED
        : MOVE_SPEED;
  for (let k = 1; k < steps; k += 1) {
    // Whoever it stands on has already carried it this tick.
    actor.rideIdx = -1;
    const hanging =
      state.chain !== null && chainStepActor(state, actor, input, platforms);
    if (!hanging) {
      stepActorPhysics(
        actor,
        input,
        platforms,
        state.crates,
        bodiesUnder(state, actor),
        worldWidth,
        speed,
        mountRule,
        swimInfo(state, actor),
        actorDraft(state, actor)
      );
    }
    if (actor.strain !== 'feral') stepBow(state, actor, input);
  }
};

/** Corrupts a clean clone with a strain; its recording pauses (not Mirror). */
const fractureClone = (
  state: SimulationState,
  idx: number,
  strain: Strain
): void => {
  const ghost = state.ghosts[idx];
  if (!ghost?.alive || ghost.strain !== 'none' || strain === 'none') return;
  // Stage 88: a slowed echo's memory goes back to where it really is.
  slowFieldSettle(state, idx);
  ghost.strain = strain;
  ghost.strainClock = state.ghostClocks[idx] ?? state.ghostClock;
  ghost.strainTicks = 0;
  ghost.savedVy = ghost.vy;
  ghost.lampTicks = 0;
  ghost.stunTicks = 0;
  if (strain === 'stall') ghost.vx = 0;
  if (strain === 'mirror') turnMirrored(ghost);
  state.events.push(`clone-fractured:${idx}:${strain}`);
};

/**
 * Purifies a corrupted clone: it resumes its recording from where it
 * stands, as late as it was corrupted. A purified Stall keeps the speed it
 * had at the fracture (`corrupted_clones.md` §4).
 */
const purifyClone = (state: SimulationState, idx: number): void => {
  const ghost = state.ghosts[idx];
  if (!ghost?.alive || (ghost.strain === 'none' && !ghost.hijack)) return;
  // Stage 80: a freed puppet's thread snaps; it resumes from where it stands.
  delete ghost.hijack;
  if (ghost.strain === 'stall') ghost.vy = ghost.savedVy;
  if (ghost.strain === 'mirror') turnMirrored(ghost);
  ghost.strain = 'none';
  ghost.strainTicks = 0;
  ghost.stunTicks = 0;
  ghost.lampTicks = 0;
  state.events.push(`clone-purified:${idx}`);
  lastEchoOnPurify(state, idx);
};

const ringBell = (state: SimulationState, bell: BellDef): void => {
  state.events.push(`bell-ring:${bell.id}`);
  state.ghosts.forEach((g, i) => {
    if (!g.alive || g.strain === 'none') return;
    const dx = g.x + ACTOR_WIDTH / 2 - bell.x;
    const dy = g.y + ACTOR_HEIGHT / 2 - bell.y;
    if (dx * dx + dy * dy <= bell.radius * bell.radius) purifyClone(state, i);
  });
  lastEchoBellRing(state, bell, ACTOR_BOX);
};

const ACTOR_BOX = { actorWidth: ACTOR_WIDTH, actorHeight: ACTOR_HEIGHT };

/** Bullseyes are this big (half size) for arrows (bells: `bells.ts`). */
const TARGET_HALF = 20;
const SHOT_SUBSTEPS = 5;
/** A latch bullseye stays lit for the rest of the run. */
export const LATCHED_TICKS = 1_000_000_000;
/** An arrow this close to a rope cuts it. */
const ROPE_HALF = 5;
/** A loose arrow lies this long (6 s) before it's gone. */
export const PICKUP_TICKS = 360;
/** How far past your body (each side) you can reach a loose arrow. */
const PICKUP_REACH = 6;

/** Drops a bow arrow as a pickup at (x, y); it falls to what's below. */
const dropPickup = (state: SimulationState, kind: ArrowKind, x: number, y: number): void => {
  // Anchor Arrows are never recovered (`anchorArrow.ts`).
  if (state.level.quiver?.recover === false || kind === 'anchor') return;
  const id = state.nextArrowId;
  state.nextArrowId += 1;
  state.pickups.push({ id, kind, x, y, vy: 0, ticksLeft: PICKUP_TICKS });
  state.events.push(`pickup-dropped:${id}`);
};

/**
 * Loose arrows fall onto the first surface below, wait 6 s, and go back into
 * the quiver of whoever with a bow touches one first (you, then clones).
 */
const stepPickups = (state: SimulationState, solidPlatforms: PlatformDef[]): void => {
  const worldH = levelHeight(state.level);
  const kept: PickupState[] = [];
  for (const pk of state.pickups) {
    pk.ticksLeft -= 1;
    if (pk.ticksLeft <= 0 || pk.y > worldH + 40) {
      state.events.push(`pickup-gone:${pk.id}`);
      continue;
    }
    const prevY = pk.y;
    // A vent's draft lifts a loose arrow (`vents.ts`).
    if (!liftPickup(state, pk, solidPlatforms)) {
      pk.vy = Math.min(pk.vy + GRAVITY * DT, MAX_FALL_SPEED);
      pk.y += pk.vy * DT;
    }
    for (const p of solidPlatforms) {
      if (pk.x >= p.x && pk.x <= p.x + p.width && prevY <= p.y && pk.y >= p.y) {
        pk.y = p.y;
        pk.vy = 0;
      }
    }
    const takers = [state.player, ...state.ghosts.filter((g) => g.strain === 'none')];
    const taker = takers.find(
      (a) =>
        a.alive &&
        a.bow &&
        quiverHasRoom(state.level, a.bow) &&
        pk.x > a.x - PICKUP_REACH &&
        pk.x < a.x + ACTOR_WIDTH + PICKUP_REACH &&
        pk.y > a.y - 4 &&
        pk.y < a.y + ACTOR_HEIGHT + 6
    );
    if (taker?.bow) {
      taker.bow[pk.kind] += 1;
      state.events.push(`pickup-taken:${pk.id}:${taker.isGhost ? taker.ghostIndex : -1}`);
      continue;
    }
    kept.push(pk);
  }
  state.pickups = kept;
};

/** Whether (x, y) is within `r` of the segment a–b. */
const nearSegment = (x: number, y: number, a: Point, b: Point, r: number): boolean => {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  let f = len2 > 0 ? ((x - a.x) * vx + (y - a.y) * vy) / len2 : 0;
  f = Math.max(0, Math.min(1, f));
  const dx = a.x + vx * f - x;
  const dy = a.y + vy * f - y;
  return dx * dx + dy * dy <= r * r;
};

/** Lands a leap in flight at once (a stun mid-air drops it where it aimed). */
const finishLeap = (sen: SentinelState): void => {
  const leap = sen.leap;
  if (!leap) return;
  sen.x = leap.toX;
  sen.y = leap.toY;
  sen.perchId = leap.perchId;
  sen.leap = null;
  sen.vx = 0;
};

/**
 * A stun arrow puts a sentinel or hound to sleep for 2 s. One landing within
 * 2 s of its last wake lasts half as long; a third in that chain is shrugged
 * off (it turns wary), so nothing can be stun-locked.
 */
const stunSentinelByArrow = (
  state: SimulationState,
  sen: SentinelState,
  /** A bell's pulse stuns for 1.5 s (`bells.ts`). */
  ticks = SENTINEL_ARROW_STUN_TICKS
): void => {
  sen.stunChain =
    state.tick - sen.wokeAt <= STUN_CHAIN_WINDOW ? sen.stunChain + 1 : 0;
  if (sen.stunChain >= 2) {
    state.events.push(`sentinel-wary:${sen.id}`);
    return;
  }
  finishLeap(sen);
  sen.stunTicks = sen.stunChain === 1 ? ticks / 2 : ticks;
  sen.vx = 0;
  sen.growlTicks = 0;
  sen.alerted = false;
  sen.distractedByGhost = false;
  state.events.push(`sentinel-stunned:${sen.id}`);
};

const startLeap = (
  sen: SentinelState,
  toX: number,
  toY: number,
  perchId: string,
  ticks: number
): void => {
  sen.leap = {
    fromX: sen.x,
    fromY: sen.y,
    toX,
    toY,
    perchId,
    tick: 0,
    ticks,
    height: toY < sen.y ? (sen.y - toY) * 0.5 + 26 : 14,
  };
};

const stepLeap = (sen: SentinelState): void => {
  const leap = sen.leap;
  if (!leap) return;
  leap.tick += 1;
  const f = Math.min(1, leap.tick / leap.ticks);
  sen.x = leap.fromX + (leap.toX - leap.fromX) * f;
  sen.y =
    leap.fromY + (leap.toY - leap.fromY) * f - leap.height * 4 * f * (1 - f);
  sen.vx = (leap.toX - leap.fromX) / (leap.ticks * DT);
  if (leap.tick >= leap.ticks) finishLeap(sen);
};

/** Where on a surface a hound may land: the surface inside its band. */
const perchSpan = (
  sen: SentinelState,
  p: PlatformDef
): { lo: number; hi: number } => ({
  lo: Math.max(p.x + sen.radius, sen.minX),
  hi: Math.min(p.x + p.width - sen.radius, sen.maxX),
});

/**
 * Hounds (sentinels with a leap) follow you onto passes above their lane:
 * seeing someone stand on a surface within reach, one growls for 0.5 s and
 * leaps up; with nobody left up there it hops back down. Returns true when
 * this took its move for the tick (in the air, growling, closing in or
 * hopping down); false hands it to the ordinary chase and patrol.
 */
const stepHoundLeap = (
  state: SimulationState,
  sen: SentinelState,
  perches: PlatformDef[]
): boolean => {
  if (sen.leap) {
    stepLeap(sen);
    sen.alerted = true;
    return true;
  }
  const actors = [
    // A gear hound never hunts a corrupted echo (`hounds.ts`).
    ...state.ghosts.filter((g) => g.alive && !houndIgnores(sen, g)),
    ...(state.player.alive ? [state.player] : []),
  ];
  const inBand = (a: ActorState): boolean => {
    const cx = a.x + ACTOR_WIDTH / 2;
    return cx >= sen.minX - 20 && cx <= sen.maxX + 20;
  };
  // Standing on the perch, or in the air just above it (a hop).
  const upOn = (a: ActorState, perch: PlatformDef): boolean => {
    if (!inBand(a)) return false;
    if (a.onGround) return a.groundId === perch.id;
    const cx = a.x + ACTOR_WIDTH / 2;
    const bottom = a.y + ACTOR_HEIGHT;
    return (
      cx >= perch.x &&
      cx <= perch.x + perch.width &&
      bottom <= perch.y + 2 &&
      bottom >= perch.y - 140
    );
  };

  if (sen.perchId) {
    const perch = perches.find((p) => p.id === sen.perchId);
    if (perch && actors.some((a) => upOn(a, perch))) return false;
    startLeap(sen, sen.x, sen.laneY, '', HOUND_DROP_TICKS);
    stepLeap(sen);
    return true;
  }

  if (sen.growlTicks > 0) {
    const perch = perches.find((p) => p.id === sen.growlPerchId);
    const target =
      perch && actors.find((a) => upOn(a, perch) && houndAhead(sen, a));
    if (!perch || !target) {
      sen.growlTicks = 0;
      return false;
    }
    sen.vx = 0;
    sen.alerted = true;
    sen.growlTicks -= 1;
    if (sen.growlTicks === 0) {
      // It pounces where its target will be when it lands.
      const { lo, hi } = perchSpan(sen, perch);
      const aim =
        target.x + ACTOR_WIDTH / 2 + target.vx * HOUND_LEAP_TICKS * DT;
      const tx = Math.min(hi, Math.max(lo, aim));
      startLeap(sen, tx, perch.y - sen.radius, perch.id, HOUND_LEAP_TICKS);
      state.events.push(`hound-leap:${sen.id}`);
    }
    return true;
  }

  // Someone on its own lane comes first (the ordinary chase).
  // (A gear hound spots only what is ahead of it.)
  if (
    actors.some(
      (a) =>
        Math.abs(a.y + ACTOR_HEIGHT / 2 - sen.laneY) < 42 &&
        inBand(a) &&
        houndAhead(sen, a)
    )
  ) {
    return false;
  }
  const laneTop = sen.laneY + sen.radius;
  for (const a of actors) {
    if (!a.onGround || !inBand(a) || !houndAhead(sen, a)) continue;
    const perch = perches.find((p) => p.id === a.groundId);
    if (!perch) continue;
    const rise = laneTop - perch.y;
    if (rise < 20 || rise > sen.leapUp) continue;
    const { lo, hi } = perchSpan(sen, perch);
    if (lo > hi) continue;
    const tx = Math.min(hi, Math.max(lo, a.x + ACTOR_WIDTH / 2));
    // Tied short of the perch, it can't leap there.
    if (!leapWithinLeash(sen, tx, perch.y - sen.radius)) continue;
    sen.alerted = true;
    if (Math.abs(tx - sen.x) <= sen.leapAcross) {
      sen.growlTicks = HOUND_GROWL_TICKS;
      sen.growlPerchId = perch.id;
      sen.vx = 0;
      state.events.push(`hound-growl:${sen.id}`);
    } else {
      sen.vx = Math.sign(tx - sen.x) * sen.speed * 1.35;
      sen.x = Math.min(sen.maxX, Math.max(sen.minX, sen.x + sen.vx * DT));
    }
    return true;
  }
  return false;
};

/**
 * The ordinary sentinel move: chase a clone at its height (to eat it),
 * charge you at its height, or patrol its band.
 */
const stepSentinelChase = (
  state: SimulationState,
  sen: SentinelState,
  classic: boolean
): void => {
  // Check if any ghost is on the same height level to bait/distract the sentinel
  let targetGhost: ActorState | null = null;
  for (const ghost of state.ghosts) {
    if (!ghost.alive) continue;
    const ghostCenterY = ghost.y + ACTOR_HEIGHT / 2;
    if (
      Math.abs(ghostCenterY - sen.y) < 42 &&
      ghost.x + ACTOR_WIDTH >= sen.minX - 20 &&
      ghost.x <= sen.maxX + 20
    ) {
      targetGhost = ghost;
      break;
    }
  }

  if (targetGhost) {
    sen.alerted = true;
    sen.distractedByGhost = true;
    const ghostCenterX = targetGhost.x + ACTOR_WIDTH / 2;
    const diff = ghostCenterX - sen.x;
    if (classic) {
      if (Math.abs(diff) > sen.radius + 14) {
        sen.vx = Math.sign(diff) * sen.speed * 1.25;
        sen.x += sen.vx * DT;
      } else {
        sen.vx = 0;
      }
    } else {
      const chase = sen.speed * 1.25;
      if (Math.abs(diff) > chase * DT) {
        sen.vx = Math.sign(diff) * chase;
        sen.x += sen.vx * DT;
      } else {
        sen.vx = 0;
        sen.x = ghostCenterX;
      }
    }
  } else {
    // Normal patrol or charge at player if player is on bridge
    const playerCenterY = state.player.y + ACTOR_HEIGHT / 2;
    const playerCenterX = state.player.x + ACTOR_WIDTH / 2;
    if (
      Math.abs(playerCenterY - sen.y) < 42 &&
      playerCenterX >= sen.minX - 10 &&
      playerCenterX <= sen.maxX + 10
    ) {
      sen.alerted = true;
      sen.vx = Math.sign(playerCenterX - sen.x) * sen.speed * 1.35;
    }
    sen.x += sen.vx * DT;
    if (sen.x <= sen.minX) {
      sen.x = sen.minX;
      sen.vx = sen.speed;
    } else if (sen.x >= sen.maxX) {
      sen.x = sen.maxX;
      sen.vx = -sen.speed;
    }
  }
};

/**
 * Moves arrows fired by you and your clones in straight lines (level or
 * 45° up). They pass through clean clones and you; they stop at the first
 * boss hit, bell, bullseye, corrupted clone or solid wall.
 */
const stepShots = (
  state: SimulationState,
  solidPlatforms: PlatformDef[]
): void => {
  const { level } = state;
  const worldW = levelWidth(level);
  const worldH = levelHeight(level);
  const kept: ShotState[] = [];
  for (const shot of state.shots) {
    let done = false;
    for (let step = 0; step < SHOT_SUBSTEPS && !done; step += 1) {
      const px = shot.x;
      const py = shot.y;
      shot.x += (shot.vx * DT) / SHOT_SUBSTEPS;
      shot.y += (shot.vy * DT) / SHOT_SUBSTEPS;
      shot.travelled += (SHOT_SPEED * DT) / SHOT_SUBSTEPS;
      // Mirrors turn it 90°; portal rings carry it (`mirrors.ts`, `portals.ts`).
      const bend = bendShot(state, shot, px, py);
      if (bend === 'snap') {
        state.events.push(
          `arrow-snap:${Math.round(shot.x)}:${Math.round(shot.y)}`
        );
        done = true;
        break;
      }
      // Daily 66: a sliding ring is where it is at this sub-step.
      if (bend === 'none') {
        portalShot(state, shot, px, { step, of: SHOT_SUBSTEPS });
      }
      const { x, y } = shot;
      if (lastEchoShotHit(state, shot, x, y, ACTOR_BOX)) {
        done = true;
        break;
      }
      // Daily 44: the Lagwarden's caged lanterns and his watch-face.
      if (state.lagwarden && lagwardenShotHit(state, x, y)) {
        done = true;
        break;
      }
      // Daily 43: the Copycat's open mirror face, then its body.
      if (state.copycat?.duel && copycatShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 73: her back face, heartglass, gown, Reflections and pools.
      if (state.matron && matronShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 88: the Slowtide Abbot's hourglass, then his robes.
      if (state.abbot && abbotShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 95: the Leaden Collector's valve and plates; his aura takes it.
      if (state.collector && collectorShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 102: the hemp lashing, the Bellringer's crack, his bronze.
      if (state.bellringer && bellringerShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 110: the Shepherd's raised lantern, bound skull, dark lantern.
      if (state.shepherd && shepherdShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 114: the Twinswap Jesters' masks, then their bodies.
      if (state.jesters && jestersShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 118: the Stutter Choir's mouths, visors and porcelain.
      if (state.choir && choirShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 126: the Phase Duchess's pins and selves, by layer.
      if (state.duchess && duchessShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 134: the Quickhand Regent's catch zone, mainspring and bone.
      if (state.quickhand && quickhandShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 146: the three wardens' weak points, iron and gown.
      if (state.reprise && repriseShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 142: the Paradox Seer's crown and heart dials.
      if (state.seer && seerShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // Stage 149: the Sovereign's catch zone, chest clock and armour.
      if (state.sovereign && sovereignShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      // A rift mote disperses; a rift node goes dark (`motes.ts`).
      if (
        moteShotHit(state, shot, x, y, (k, px, py) =>
          dropPickup(state, k, px, py)
        )
      ) {
        done = true;
        break;
      }
      // Daily 85: a slamming crusher's block snaps it (`machines.ts`).
      if (level.crushers && crusherSnapsShot(state, x, y)) {
        state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
        done = true;
        break;
      }
      // A bow arrow through a standing drawbridge's rope cuts it (and flies on).
      for (const db of level.drawbridges ?? []) {
        const bridge = state.drawbridges[db.id];
        if (bridge?.phase !== 'up') continue;
        if (nearSegment(x, y, drawbridgeTop(db), db.anchor, ROPE_HALF)) {
          bridge.phase = 'falling';
          bridge.ticks = DRAWBRIDGE_FALL_TICKS;
          state.events.push(`rope-cut:${db.id}`);
        }
      }
      // An arrow through any stretch of a crate's rope cuts it (and flies on).
      for (const crate of state.crates) {
        if (!crate.hung) continue;
        const def = level.crates.find((c) => c.id === crate.id);
        const rope = def ? crateRope(def, crate) : null;
        if (!rope) continue;
        for (let k = 1; k < rope.length; k += 1) {
          if (nearSegment(x, y, rope[k - 1]!, rope[k]!, ROPE_HALF)) {
            crate.hung = false;
            state.events.push(`crate-cut:${crate.id}`);
            break;
          }
        }
      }
      // ...and through a counterweight's lashing (`chain.ts`).
      if (state.chain) chainShotCuts(state, x, y);
      // ...and through a hanging key's or gold fragment's rope (`vault.ts`).
      cutKeyRope(state, x, y);
      cutGoldFragmentRope(state, x, y);
      // A Heavy Arrow breaks ice, glass and cracked walls, and throws Light
      // and Medium bodies (`heavyArrow.ts`).
      if (
        heavyShotHit(state, shot, x, y, (k, px, py) =>
          dropPickup(state, k, px, py)
        )
      ) {
        done = true;
        break;
      }
      // An open bloom snaps shut; a closed bud stops it (`blooms.ts`).
      if (state.blooms && bloomShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      const bell = bellShotHit(level, x, y);
      if (bell) {
        // A sanctum bell rings once everything has moved (`bells.ts`).
        if (state.bells && bell.size) {
          const striker = shot.kind === 'resonance' ? 'resonance' : 'arrow';
          queueBellRing(state, bell.id, striker);
          dropPickup(state, shot.kind, x, y);
        } else {
          ringBell(state, bell);
        }
        done = true;
        break;
      }
      // A crystal prism turns 45° clockwise; the arrow snaps (`prisms.ts`).
      if (state.prisms && prismShotHit(state, x, y)) {
        done = true;
        break;
      }
      const target = (level.targets ?? []).find(
        (t) =>
          Math.abs(x - t.x) <= TARGET_HALF &&
          Math.abs(y - t.y) <= TARGET_HALF &&
          // Frozen in ice: the arrow meets the block (`ice.ts`).
          !targetEncased(state, t.id)
      );
      // A faced bullseye takes only an arrow flying into its face.
      if (target && !bullseyeTakes(target, shot)) {
        state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
        done = true;
        break;
      }
      if (target) {
        state.targetsLit[target.id] = target.latch
          ? LATCHED_TICKS
          : target.ticks;
        state.events.push(`target-lit:${target.id}`);
        done = true;
        break;
      }
      // A lantern crystal lights for 6 s; the arrow drops (`gloom.ts`).
      if (
        lanternShotHit(state, shot, x, y, (k, px, py) =>
          dropPickup(state, k, px, py)
        )
      ) {
        done = true;
        break;
      }
      // Hourglass buttons take it, or a slit it misses snaps it (`timers.ts`).
      if (timerShotHit(state, shot, x, y, solidPlatforms)) {
        done = true;
        break;
      }
      // An arrow flying the way a lever is armed knocks it over.
      const lever = (level.levers ?? []).find(
        (lv) =>
          leverZoneHit(lv, x - 1, y - 1, 2, 2) &&
          state.levers[lv.id]?.state === (shot.vx > 0 ? 'right' : 'left')
      );
      if (lever) {
        const st = state.levers[lever.id];
        if (st) flipLever(lever, st, shot.vx > 0 ? 'right' : 'left', state.events);
        done = true;
        break;
      }
      // An iron rook: its back stuns it 1 s, its shield snaps it (`rooks.ts`).
      if (
        state.rooks &&
        rookShotHit(state, shot, x, y, (k, px, py) =>
          dropPickup(state, k, px, py)
        )
      ) {
        done = true;
        break;
      }
      // Stun arrows put awake sentinels and hounds to sleep.
      const sleeper =
        shot.kind === 'stun' && !level.classicClones
          ? state.sentinels.find(
              (sen) =>
                sen.stunTicks === 0 &&
                planarDistance(x - sen.x, y - sen.y) <= sen.radius
            )
          : undefined;
      // Daily 55: a braced hound shrugs off a close shot (`hounds.ts`).
      if (sleeper && houndGlances(level, sleeper.id, shot.travelled)) {
        state.events.push(
          `hound-glance:${sleeper.id}`,
          `arrow-snap:${Math.round(x)}:${Math.round(y)}`
        );
        done = true;
        break;
      }
      if (sleeper) {
        stunSentinelByArrow(state, sleeper);
        dropPickup(state, shot.kind, sleeper.x, sleeper.y);
        done = true;
        break;
      }
      // A Stun Arrow drops a tick mite (its key makes it 24 px tall).
      if (shot.kind === 'stun') {
        const mite = state.mites.find((m) => m.mode !== 'stunned' && miteHurtHit(m, x, y));
        if (mite) {
          stunMite(mite, state.tick, state.events);
          dropPickup(state, shot.kind, mite.x, mite.y - MITE_HEIGHT);
          done = true;
          break;
        }
      }
      // A Stun Arrow drops a chime bat; its arrow falls beside it.
      if (shot.kind === 'stun') {
        const bat = state.bats.find(
          (b) =>
            batHittable(b) &&
            (x - b.x) * (x - b.x) + (y - b.y) * (y - b.y) <=
              BAT_HIT_RADIUS * BAT_HIT_RADIUS
        );
        if (bat) {
          stunBat(bat, state.tick, state.events);
          dropPickup(state, shot.kind, bat.x, bat.y);
          done = true;
          break;
        }
      }
      // A Stun Arrow darkens an awake bolt turret 2.5 s (`turrets.ts`).
      if (
        state.turrets &&
        turretShotHit(state, shot, x, y, (k, ax, ay) =>
          dropPickup(state, k, ax, ay)
        )
      ) {
        done = true;
        break;
      }
      // An Anchor Arrow bites a panel as a ring, not a step (`anchorArrow.ts`).
      if (anchorPanelHit(state, shot, px, py)) {
        done = true;
        break;
      }
      // A wooden panel catches it: a one-way step until it drops out.
      const panel = (level.panels ?? []).find(
        (pn) => x > pn.x && x < pn.x + pn.width && y > pn.y && y < pn.y + pn.height
      );
      // Ironwood (daily 37) holds only a long shot; a close one snaps.
      if (panel?.minFlight !== undefined && shot.travelled < panel.minFlight) {
        state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
        done = true;
        break;
      }
      if (panel) {
        const dir: 1 | -1 = shot.vx >= 0 ? 1 : -1;
        const id = state.nextArrowId;
        state.nextArrowId += 1;
        state.stuckArrows.push({
          id,
          panelId: panel.id,
          x: dir > 0 ? panel.x - ARROW_STEP_WIDTH : panel.x + panel.width,
          y,
          dir,
          ticksLeft: panel.stuckTicks ?? ARROW_STUCK_TICKS,
          kind: shot.kind,
        });
        state.events.push(`arrow-stuck:${panel.id}:${id}`);
        done = true;
        break;
      }
      // Stage 148: a frozen echo takes it; Resonance frees it.
      if (state.frozenEchoes && frozenEchoShotHit(state, shot, x, y)) {
        done = true;
        break;
      }
      for (let i = 0; i < state.ghosts.length; i += 1) {
        const g = state.ghosts[i]!;
        // Stage 80: a hijacked echo takes arrows like a corrupted one.
        if (
          i === shot.owner ||
          !g.alive ||
          (g.strain === 'none' && !g.hijack)
        ) {
          continue;
        }
        if (
          x > g.x &&
          x < g.x + ACTOR_WIDTH &&
          y > g.y &&
          y < g.y + ACTOR_HEIGHT
        ) {
          if (shot.kind === 'resonance') {
            purifyClone(state, i);
          } else if (g.strain === 'feral' && shot.kind === 'stun') {
            g.stunTicks = FERAL_STUN_TICKS;
            state.events.push(`clone-stunned:${i}`);
          }
          state.events.push(`shot-hit-clone:${i}:${shot.kind}`);
          done = true;
          break;
        }
      }
      if (done) break;
      if (shot.kind === 'resonance' && state.fire) {
        const wall = (level.breakables ?? []).find(
          (w) =>
            !state.fire!.broken[w.id] &&
            x >= w.x &&
            x <= w.x + w.w &&
            y >= w.y &&
            y <= w.y + w.h
        );
        if (wall) {
          state.fire.broken[wall.id] = true;
          state.events.push(`wall-broken:${wall.id}`);
          dropPickup(state, shot.kind, x, y);
          done = true;
          break;
        }
      }
      // Wood or stone takes an Anchor Arrow as a 6 s ring (`anchorArrow.ts`).
      if (anchorPlatformHit(state, shot, px, py, solidPlatforms)) {
        done = true;
        break;
      }
      if (
        solidPlatforms.some(
          (p) =>
            p.style !== 'ledge' &&
            !isMirrorBlock(p) &&
            x > p.x &&
            x < p.x + p.width &&
            y > p.y &&
            y < p.y + p.height
        )
      ) {
        state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
        done = true;
        break;
      }
      // Out of range, the arrow drops where it is and can be picked up.
      if (shot.travelled >= SHOT_RANGE) {
        dropPickup(state, shot.kind, x, y);
        done = true;
        break;
      }
      if (x < -40 || x > worldW + 40 || y < -80 || y > worldH + 40) {
        done = true;
        break;
      }
    }
    if (!done) kept.push(shot);
  }
  state.shots = kept;
};

/** Where a lamp's sweeping cone points this tick (`lampAimPoint`). */
export const lampAimX = (lamp: LampDef, tick: number): number =>
  lampAimPoint(lamp, tick).x;

export const lampLit = (state: SimulationState, lamp: LampDef): boolean =>
  // Stage 135: every lamp is out on a dark eclipse tick (`eclipse.ts`).
  !eclipseLampsOut(state) &&
  (lampSwitchLit(state, lamp) ??
    (!lamp.targetId || (state.targetsLit[lamp.targetId] ?? 0) > 0));

const insideLampCone = (
  lamp: LampDef,
  aim: Point,
  x: number,
  y: number
): boolean => {
  const ux = aim.x - lamp.x;
  const uy = aim.y - lamp.y;
  const px = x - lamp.x;
  const py = y - lamp.y;
  const dot = px * ux + py * uy;
  if (dot <= 0 || px * px + py * py > lamp.length * lamp.length) return false;
  const cross = Math.abs(px * uy - py * ux);
  return cross <= lamp.halfWidthRatio * dot;
};

/** Lamps purify corrupted clones that linger in their lit cone; timers run down. */
const stepLampsAndTargets = (state: SimulationState): void => {
  // One count per clone: inside any lit cone (two lamps don't reset it).
  const lamps = (state.level.lamps ?? []).filter((l) => lampLit(state, l));
  if (state.level.lamps?.length) {
    state.ghosts.forEach((g, i) => {
      if (!g.alive || g.strain === 'none') {
        g.lampTicks = 0;
        return;
      }
      const cx = g.x + ACTOR_WIDTH / 2;
      const cy = g.y + ACTOR_HEIGHT / 2;
      const inside = lamps.some((lamp) =>
        insideLampCone(lamp, lampAimPoint(lamp, state.tick), cx, cy)
      );
      g.lampTicks = inside ? g.lampTicks + 1 : 0;
      if (g.lampTicks >= LAMP_PURIFY_TICKS) purifyClone(state, i);
    });
    // Stage 148: a frozen echo lingering in a lit cone is freed too.
    if (state.frozenEchoes) {
      frozenEchoLamps(state, (x, y) =>
        lamps.some((l) => insideLampCone(l, lampAimPoint(l, state.tick), x, y))
      );
    }
  }
  for (const id of Object.keys(state.targetsLit)) {
    const left = state.targetsLit[id] ?? 0;
    if (left > 0 && left !== LATCHED_TICKS) {
      state.targetsLit[id] = left - 1;
      if (left === 1) state.events.push(`target-out:${id}`);
    }
  }
};

const inWater = (a: ActorState, w: WaterDef): boolean =>
  a.x + ACTOR_WIDTH > w.x &&
  a.x < w.x + w.width &&
  a.y + ACTOR_HEIGHT > w.y + 4 &&
  a.y < w.y + w.height;

/**
 * Time-sand contact: still sand by its rect, rising sand (daily 37) by its
 * live surface, both 4 px deep, and only in its segment (`water.ts`).
 */
const inTimesand = (
  state: SimulationState,
  a: ActorState,
  w: WaterDef
): boolean =>
  w.rise
    ? boxTouchesWater(state, w, a.x, a.y, ACTOR_WIDTH, ACTOR_HEIGHT - 4)
    : inWater(a, w);

const ferals = (state: SimulationState): ActorState[] =>
  state.ghosts.filter((g) => g.alive && g.strain === 'feral');

const overlapsActor = (a: ActorState, b: ActorState): boolean =>
  a.x + ACTOR_WIDTH - 4 > b.x + 4 &&
  a.x + 4 < b.x + ACTOR_WIDTH - 4 &&
  a.y + ACTOR_HEIGHT - 4 > b.y + 4 &&
  a.y + 4 < b.y + ACTOR_HEIGHT - 4;

/** Ticks an Aegis keeps its bearer safe after absorbing a hit. */
export const AEGIS_GRACE_TICKS = 60;

/**
 * Whether an Aegis takes this hit (you or an echo, the same rule): during
 * the grace after one it does, and so does a charge left. Pit-like ends
 * (falls, time-sand) are never absorbed.
 */
const aegisTakes = (
  state: SimulationState,
  actor: ActorState,
  hit: string
): boolean => {
  if ((actor.aegisIframes ?? 0) > 0) return true;
  if ((actor.aegisCharges ?? 0) <= 0) return false;
  actor.aegisCharges = (actor.aegisCharges ?? 1) - 1;
  actor.aegisIframes = AEGIS_GRACE_TICKS;
  state.events.push(
    actor.isGhost
      ? `aegis-absorbed:${hit}:${actor.ghostIndex}`
      : `aegis-absorbed:${hit}`
  );
  return true;
};

/**
 * Whether an echo's end is a hit an Aegis could take: not a fall or
 * time-sand ('lost'), not a spent recording drained ('drained'), and not
 * corruption swallowing a corrupted echo (it acts on echoes by design).
 */
const aegisCanTake = (
  ghost: ActorState,
  fate: Exclude<CloneFate, 'active'>
): boolean =>
  fate !== 'lost' &&
  fate !== 'drained' &&
  !(fate === 'absorbed' && ghost.strain !== 'none');

/**
 * An echo's end. An Aegis may take the hit instead (as it did for you when
 * you recorded it): the echo stays alive, so callers check `ghost.alive`
 * before acting on its end.
 */
const endClone = (
  state: SimulationState,
  ghost: ActorState,
  fate: Exclude<CloneFate, 'active'>
): void => {
  if (aegisCanTake(ghost, fate) && aegisTakes(state, ghost, fate)) return;
  ghost.alive = false;
  ghost.fate = fate;
  ghost.fateTick = state.tick;
  ghost.vx = 0;
  ghost.rideIdx = -1;
  if (fate !== 'petrified') ghost.vy = 0;
};

const failRun = (
  state: SimulationState,
  cause: Exclude<FailCause, ''>,
  reason: string
): void => {
  if (
    cause !== 'fall' &&
    cause !== 'timesand' &&
    cause !== 'sundial' &&
    aegisTakes(state, state.player, cause)
  ) {
    return;
  }
  state.player.alive = false;
  state.status = 'failed';
  state.failCause = cause;
  state.failReason = reason;
  state.events.push(`player-died:${cause}`);
};

const touchesSpikes = (actor: ActorState, sp: SpikeStripDef): boolean => {
  const spikeTop = sp.y - 14;
  return (
    actor.x + ACTOR_WIDTH > sp.x + 4 &&
    actor.x < sp.x + sp.width - 4 &&
    actor.y + ACTOR_HEIGHT >= spikeTop &&
    actor.y <= sp.y + 6
  );
};

/** Bodies standing on a platform this tick (they make crumbling ledges give way). */
const anyoneStandsOn = (state: SimulationState, platId: string): boolean => {
  if (state.player.alive && state.player.groundId === platId) return true;
  return state.ghosts.some(
    (g) => (g.alive || g.fate === 'petrified') && g.groundId === platId
  );
};

/**
 * Daily 45: while a one-body stone (`crumbleBearsOne`) shakes it bears only
 * the body that set it shaking; anyone else falls through it.
 */
const bearsOneFor = (
  state: SimulationState,
  platforms: PlatformDef[],
  who: number
): PlatformDef[] =>
  platforms.some((p) => p.crumbleBearsOne)
    ? platforms.filter((p) => {
        const c = p.crumbleBearsOne ? state.crumbles[p.id] : undefined;
        return !c || c.phase !== 'shaking' || c.bearer === who;
      })
    : platforms;

/** Who stands on a platform (-1 you, else the echo's index). */
const standersOn = (state: SimulationState, platId: string): number[] => {
  const out: number[] = [];
  if (state.player.alive && state.player.groundId === platId) out.push(-1);
  for (const g of state.ghosts) {
    if ((g.alive || g.fate === 'petrified') && g.groundId === platId) {
      out.push(g.ghostIndex);
    }
  }
  return out;
};

const anythingInside = (state: SimulationState, plat: PlatformDef): boolean => {
  const overlaps = (x: number, y: number, w: number, h: number): boolean =>
    x + w > plat.x &&
    x < plat.x + plat.width &&
    y + h > plat.y &&
    y < plat.y + plat.height;
  if (
    state.player.alive &&
    overlaps(state.player.x, state.player.y, ACTOR_WIDTH, ACTOR_HEIGHT)
  ) {
    return true;
  }
  if (
    state.ghosts.some(
      (g) =>
        (g.alive || g.fate === 'petrified') &&
        overlaps(g.x, g.y, ACTOR_WIDTH, ACTOR_HEIGHT)
    )
  ) {
    return true;
  }
  return state.crates.some((c) => overlaps(c.x, c.y, c.size, c.size));
};

/** Crumbling ledges: shake once stood on, fall, then grow back when clear. */
const stepCrumbles = (state: SimulationState): void => {
  for (const plat of state.level.platforms) {
    if (!plat.crumble) continue;
    const c = state.crumbles[plat.id];
    if (!c) continue;
    if (c.phase === 'solid') {
      if (anyoneStandsOn(state, plat.id)) {
        c.phase = 'shaking';
        c.ticks = CRUMBLE_DELAY_TICKS;
        state.events.push(`crumble-shake:${plat.id}`);
        if (plat.crumbleBearsOne) {
          c.bearer = standersOn(state, plat.id)[0] ?? -2;
        }
      }
    } else if (c.phase === 'shaking') {
      c.ticks -= 1;
      if (c.ticks <= 0) {
        c.phase = 'gone';
        c.ticks = CRUMBLE_RESPAWN_TICKS;
        state.events.push(`crumble-fall:${plat.id}`);
      }
    } else {
      if (c.ticks > 0) c.ticks -= 1;
      if (c.ticks <= 0 && !anythingInside(state, plat)) {
        c.phase = 'solid';
        c.ticks = 0;
        state.events.push(`crumble-restore:${plat.id}`);
      }
    }
    // Daily 45: a shaking one-body stone drops anyone but its bearer.
    if (plat.crumbleBearsOne && c.phase === 'shaking') {
      for (const a of [state.player, ...state.ghosts]) {
        const who = a.isGhost ? a.ghostIndex : -1;
        if (a.groundId !== plat.id || who === c.bearer) continue;
        a.onGround = false;
        a.groundId = '';
        a.coyoteTicks = 0;
        state.events.push(`crumble-slip:${plat.id}:${who}`);
      }
    }
  }
};

/** Where a drawbridge's deck lies once it's down. */
export const drawbridgeDeck = (db: DrawbridgeDef): PlatformDef => ({
  id: `drawbridge-${db.id}`,
  x: db.side < 0 ? db.hingeX - db.length : db.hingeX,
  y: db.y,
  width: db.length,
  height: DRAWBRIDGE_THICKNESS,
  style: 'stone',
});

/** The top end of a standing drawbridge, where its rope is tied. */
export const drawbridgeTop = (db: DrawbridgeDef): Point => ({
  x: db.hingeX,
  y: db.y + DRAWBRIDGE_THICKNESS / 2 - db.length,
});

/** Platforms that come and go: stuck-arrow steps and fallen drawbridges. */
const dynamicPlatforms = (state: SimulationState): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (const a of state.stuckArrows) {
    out.push({
      id: `arrow-step-${a.id}`,
      x: a.x,
      y: a.y,
      width: ARROW_STEP_WIDTH,
      height: 8,
      style: 'ledge',
    });
  }
  for (const db of state.level.drawbridges ?? []) {
    if (state.drawbridges[db.id]?.phase === 'down') {
      out.push(drawbridgeDeck(db));
    }
  }
  out.push(...liftPlatforms(state));
  // Stage 136: lattice discs are arrow-only (`lattices.ts`).
  out.push(...bodyMoverPlatforms(state));
  out.push(...batSteps(state.bats));
  out.push(...mitePlatforms(state.mites));
  out.push(...chainPlatforms(state));
  // Chain bridges: a sagging walkway while intact and level.
  if (state.level.chainBridges) out.push(...chainBridgePlatforms(state));
  // Stalled echoes are world geometry: solid on every side (`corruption.ts`).
  out.push(...stallPlatforms(state));
  // Breakable walls still standing (`fire.ts`).
  if (state.fire) out.push(...breakablePlatforms(state));
  // Stage 30: Hand-Spears stuck in wood.
  if (state.wraith) out.push(...wraithPlatforms(state));
  // Stage 23: the Orrery Archer's perch deck.
  if (state.orrery) out.push(...orreryPlatforms(state));
  // Mirror blocks are stone to bodies (arrows and beams turn: `mirrors.ts`).
  if (state.level.mirrors) out.push(...mirrorPlatforms(state.level));
  // Iron rooks: standing or lying, solid metal (`rooks.ts`).
  if (state.rooks) out.push(...rookPlatforms(state));
  // Bolt turrets' housings: solid metal (`turrets.ts`).
  if (state.turrets) out.push(...turretPlatforms(state.level));
  // Boulders lying still: 80 px stone blocks (`boulders.ts`).
  if (state.boulders) out.push(...boulderPlatforms(state));
  // Cracked ice walls still standing (`ice.ts`).
  if (state.ice) out.push(...iceWallPlatforms(state));
  // Blooms: open petals are floors, closed buds round-topped walls.
  if (state.blooms) out.push(...bloomPlatforms(state));
  return out;
};

const fireTrap = (state: SimulationState, trapId: string): void => {
  const trap = (state.level.arrowTraps ?? []).find((t) => t.id === trapId);
  if (!trap) return;
  state.arrows.push({
    id: state.nextArrowId,
    trapId,
    x: trap.x,
    y: trap.y,
    vx: trap.dir * (trap.speed ?? ARROW_SPEED),
  });
  state.nextArrowId += 1;
  state.trapFiredTick[trapId] = state.tick;
  state.events.push(`trap-fired:${trapId}`);
};

/**
 * Tripwires fire their traps on the rising edge of anything walking through
 * them (you, clones, statues, crates). Jumping over a wire misses it.
 */
const stepTripwires = (state: SimulationState): void => {
  for (const tw of state.level.tripwires ?? []) {
    const across = (x: number, y: number, w: number, h: number): boolean =>
      x + w > tw.x1 && x < tw.x2 && y < tw.y && y + h > tw.y;
    const byPlayer =
      state.player.alive &&
      across(state.player.x, state.player.y, ACTOR_WIDTH, ACTOR_HEIGHT);
    const occupied =
      byPlayer ||
      state.ghosts.some(
        (g) =>
          (g.alive || g.fate === 'petrified') &&
          across(g.x, g.y, ACTOR_WIDTH, ACTOR_HEIGHT)
      ) ||
      state.crates.some((c) => across(c.x, c.y, c.size, c.size)) ||
      state.mites.some((m) => {
        const b = miteBox(m);
        return across(b.x, b.y, b.w, b.h);
      });
    const was = state.tripwiresHeld[tw.id] ?? false;
    state.tripwiresHeld[tw.id] = occupied;
    if (occupied && !was) {
      state.events.push(`tripwire:${tw.id}`);
      if (byPlayer) state.playerTrips += 1;
      for (const trapId of tw.trapIds) fireTrap(state, trapId);
      // Ankle-wires on the Frozen Spire let boulders go (`boulders.ts`).
      if (state.boulders) releaseBouldersOnWire(state, tw);
    }
  }
};

type ArrowHit =
  | { kind: 'mite'; mite: MiteState }
  | { kind: 'player' }
  | { kind: 'clone'; ghost: ActorState }
  | { kind: 'panel'; panelId: string; faceX: number; stuckTicks: number }
  | { kind: 'bat'; bat: BatState }
  | { kind: 'target'; target: TargetDef }
  | { kind: 'mirror'; mirror: MirrorDef }
  | { kind: 'portal'; cross: PortalCrossing }
  | { kind: 'snap' };

/**
 * Moves arrows in a straight line. Each one cuts any drawbridge rope it
 * crosses, then stops at the first thing in its path: you (the run fails),
 * a clone (shot, gone), a statue, crate, standing drawbridge or stone wall
 * (it snaps), or a wooden panel (it sticks out as a step).
 */
const stepArrows = (
  state: SimulationState,
  solidPlatforms: PlatformDef[]
): void => {
  const { level } = state;
  const worldWidth = levelWidth(level);

  // Stuck arrows drop out when their time is up.
  for (let i = state.stuckArrows.length - 1; i >= 0; i -= 1) {
    const stuck = state.stuckArrows[i]!;
    stuck.ticksLeft -= 1;
    if (stuck.ticksLeft <= 0) {
      state.stuckArrows.splice(i, 1);
      state.events.push(`arrow-drop:${stuck.id}`);
      if (stuck.kind) {
        dropPickup(state, stuck.kind, stuck.x + ARROW_STEP_WIDTH / 2, stuck.y);
      }
    }
  }

  // Falling drawbridges land (a bridge cut this tick starts falling next).
  for (const db of level.drawbridges ?? []) {
    const bridge = state.drawbridges[db.id];
    if (bridge?.phase !== 'falling') continue;
    bridge.ticks -= 1;
    if (bridge.ticks <= 0) {
      bridge.phase = 'down';
      bridge.ticks = 0;
      state.events.push(`drawbridge-down:${db.id}`);
    }
  }

  const worldHeight = levelHeight(level);
  const kept: ArrowState[] = [];
  for (const arrow of state.arrows) {
    const vy = arrow.vy ?? 0;
    const x0 = arrow.x;
    const y0 = arrow.y;
    const x1 = x0 + arrow.vx * DT;
    const y1 = y0 + vy * DT;
    const horiz = vy === 0;
    const dir: -1 | 1 = (horiz ? arrow.vx : vy) >= 0 ? 1 : -1;
    const travel = horiz ? Math.abs(x1 - x0) : Math.abs(y1 - y0);
    const hits: Array<{ d: number; hit: ArrowHit }> = [];

    // Distance along the flight to a box (entering face, or 0 if inside).
    const boxDistance = (
      left: number,
      top: number,
      right: number,
      bottom: number
    ): number => {
      if (horiz) {
        if (y0 <= top || y0 >= bottom) return Infinity;
        if (x0 > left && x0 < right) return 0;
        const face = dir > 0 ? left : right;
        const d = (face - x0) * dir;
        return d >= 0 && d <= travel ? d : Infinity;
      }
      if (x0 <= left || x0 >= right) return Infinity;
      if (y0 > top && y0 < bottom) return 0;
      const face = dir > 0 ? top : bottom;
      const d = (face - y0) * dir;
      return d >= 0 && d <= travel ? d : Infinity;
    };
    const consider = (d: number, h: ArrowHit): void => {
      if (d !== Infinity) hits.push({ d, hit: h });
    };

    if (state.player.alive) {
      const p = state.player;
      consider(boxDistance(p.x, p.y, p.x + ACTOR_WIDTH, p.y + ACTOR_HEIGHT), {
        kind: 'player',
      });
    }
    for (const g of state.ghosts) {
      if (!g.alive && g.fate !== 'petrified') continue;
      const d = boxDistance(g.x, g.y, g.x + ACTOR_WIDTH, g.y + ACTOR_HEIGHT);
      consider(d, g.alive ? { kind: 'clone', ghost: g } : { kind: 'snap' });
    }
    // A trap arrow stuns a tick mite for 3 s and breaks.
    for (const m of state.mites) {
      if (m.mode === 'stunned') continue;
      consider(
        boxDistance(m.x - MITE_WIDTH / 2, m.y - MITE_HURT_HEIGHT, m.x + MITE_WIDTH / 2, m.y),
        { kind: 'mite', mite: m }
      );
    }
    // A trap arrow stuns a chime bat in flight (as a Stun Arrow would) and breaks.
    for (const b of state.bats) {
      if (!batHittable(b)) continue;
      consider(
        boxDistance(b.x - BAT_HIT_RADIUS, b.y - BAT_HIT_RADIUS, b.x + BAT_HIT_RADIUS, b.y + BAT_HIT_RADIUS),
        { kind: 'bat', bat: b }
      );
    }
    for (const c of state.crates) {
      consider(boxDistance(c.x, c.y, c.x + c.size, c.y + c.size), {
        kind: 'snap',
      });
    }
    // Stage 65: a skull-gargoyle's note lights a bullseye like a bow arrow.
    const trapDef = (level.arrowTraps ?? []).find((t) => t.id === arrow.trapId);
    for (const t of trapDef?.hitsTargets ? (level.targets ?? []) : []) {
      consider(
        boxDistance(
          t.x - TARGET_HALF,
          t.y - TARGET_HALF,
          t.x + TARGET_HALF,
          t.y + TARGET_HALF
        ),
        { kind: 'target', target: t }
      );
    }
    for (const panel of level.panels ?? []) {
      const d = boxDistance(
        panel.x,
        panel.y,
        panel.x + panel.width,
        panel.y + panel.height
      );
      consider(
        d,
        horiz
          ? {
              kind: 'panel',
              panelId: panel.id,
              faceX: dir > 0 ? panel.x : panel.x + panel.width,
              stuckTicks: panel.stuckTicks ?? ARROW_STUCK_TICKS,
            }
          : { kind: 'snap' }
      );
    }
    for (const m of level.mirrors ?? []) {
      const cx = m.x + MIRROR_SIZE / 2;
      const cy = m.y + MIRROR_SIZE / 2;
      if (horiz && y0 > m.y && y0 < m.y + MIRROR_SIZE) {
        const d = (cx - x0) * dir;
        if (d > 0 && d <= travel) hits.push({ d, hit: { kind: 'mirror', mirror: m } });
      } else if (!horiz && x0 > m.x && x0 < m.x + MIRROR_SIZE) {
        const d = (cy - y0) * dir;
        if (d > 0 && d <= travel) hits.push({ d, hit: { kind: 'mirror', mirror: m } });
      }
    }
    if (horiz && level.portals?.length) {
      // Daily 70: only lit rings carry a trap's arrow.
      // Daily 66: sliding rings where they are this step.
      const cross = nearestPortalCrossing(
        livePortals(state),
        x0,
        x1,
        y0,
        state.tick + 1
      );
      if (cross) hits.push({ d: cross.d, hit: { kind: 'portal', cross } });
    }
    for (const db of level.drawbridges ?? []) {
      // Standing, or only just tipping over (still close to upright).
      const bridge = state.drawbridges[db.id];
      const standing =
        bridge?.phase === 'up' ||
        (bridge?.phase === 'falling' &&
          bridge.ticks > DRAWBRIDGE_FALL_TICKS - DRAWBRIDGE_UPRIGHT_TICKS);
      if (!standing) continue;
      const top = drawbridgeTop(db);
      const half = DRAWBRIDGE_THICKNESS / 2;
      consider(
        boxDistance(db.hingeX - half, top.y, db.hingeX + half, db.y + half),
        { kind: 'snap' }
      );
    }
    for (const plat of solidPlatforms) {
      if (plat.style === 'ledge' || isMirrorBlock(plat)) continue;
      consider(
        boxDistance(plat.x, plat.y, plat.x + plat.width, plat.y + plat.height),
        { kind: 'snap' }
      );
    }

    // The nearest thing wins (earlier candidates win ties).
    let nearest: { d: number; hit: ArrowHit } | null = null;
    for (const h of hits) {
      if (!nearest || h.d < nearest.d) nearest = h;
    }
    const best = nearest ? nearest.d : Infinity;

    // Ropes it passes before it stops are cut.
    if (horiz) {
      for (const db of level.drawbridges ?? []) {
        const bridge = state.drawbridges[db.id];
        if (bridge?.phase !== 'up') continue;
        const top = drawbridgeTop(db);
        const lowY = Math.min(top.y, db.anchor.y);
        const highY = Math.max(top.y, db.anchor.y);
        if (arrow.y < lowY || arrow.y > highY || highY === lowY) continue;
        const ropeX =
          top.x +
          ((arrow.y - top.y) * (db.anchor.x - top.x)) / (db.anchor.y - top.y);
        const d = (ropeX - x0) * dir;
        if (d >= 0 && d <= Math.min(travel, best)) {
          bridge.phase = 'falling';
          bridge.ticks = DRAWBRIDGE_FALL_TICKS;
          state.events.push(`rope-cut:${db.id}`);
        }
      }
    }

    const found = nearest?.hit ?? null;
    if (!found) {
      arrow.x = x1;
      arrow.y = y1;
      if (
        arrow.x > -40 &&
        arrow.x < worldWidth + 40 &&
        arrow.y > -40 &&
        arrow.y < worldHeight + 40
      ) {
        kept.push(arrow);
      }
      continue;
    }
    if (found.kind === 'mirror') {
      const m = found.mirror;
      const turned = reflectDir(arrow.vx, vy, m.angle);
      arrow.x = m.x + MIRROR_SIZE / 2;
      arrow.y = m.y + MIRROR_SIZE / 2;
      arrow.vx = turned.vx;
      arrow.vy = turned.vy;
      state.events.push(`mirror-bounce:${m.id}`, 'mirror-arrow-reflect');
      kept.push(arrow);
      continue;
    }
    if (found.kind === 'portal') {
      arrow.x = found.cross.to.x + dir * 2;
      arrow.y = y0 + (found.cross.to.y - found.cross.at.y);
      state.events.push(
        `portal-pass:${found.cross.portalId}:${found.cross.side}:arrow`
      );
      kept.push(arrow);
      continue;
    }
    const hitX = horiz ? x0 + best * dir : x0;
    const hitY = horiz ? y0 : y0 + best * dir;
    if (found.kind === 'player') {
      failRun(state, 'arrow', 'Shot by a gargoyle arrow!');
      if (state.status !== 'running') return;
      // An Aegis took it: the arrow breaks on you, and the others fly on.
      state.events.push(`arrow-snap:${Math.round(hitX)}:${Math.round(hitY)}`);
      continue;
    }
    if (found.kind === 'clone') {
      endClone(state, found.ghost, 'shot');
      state.events.push(
        found.ghost.alive
          ? `arrow-snap:${Math.round(hitX)}:${Math.round(hitY)}`
          : `clone-shot:${found.ghost.ghostIndex}:${arrow.trapId}`
      );
    } else if (found.kind === 'target') {
      const t = found.target;
      state.targetsLit[t.id] = t.latch ? LATCHED_TICKS : t.ticks;
      state.events.push(`target-lit:${t.id}`);
    } else if (found.kind === 'bat') {
      stunBat(found.bat, state.tick, state.events);
      state.events.push(`arrow-snap:${Math.round(hitX)}:${Math.round(hitY)}`);
    } else if (found.kind === 'mite') {
      stunMite(found.mite, state.tick, state.events);
      state.events.push(`arrow-snap:${Math.round(hitX)}:${Math.round(hitY)}`);
    } else if (found.kind === 'panel') {
      state.stuckArrows.push({
        id: arrow.id,
        panelId: found.panelId,
        x: dir < 0 ? found.faceX : found.faceX - ARROW_STEP_WIDTH,
        y: arrow.y,
        dir,
        ticksLeft: found.stuckTicks,
      });
      state.events.push(`arrow-stuck:${found.panelId}:${arrow.id}`);
    } else {
      state.events.push(
        `arrow-snap:${Math.round(hitX)}:${Math.round(hitY)}`
      );
    }
  }
  state.arrows = kept;
};

export const stepSimulation = (
  state: SimulationState,
  playerInput: InputBitmask
): void => {
  if (state.status !== 'running') {
    return;
  }

  state.events = [];
  const { level } = state;
  const classic = Boolean(level.classicClones);

  // Record player input
  state.recordedInputs.push(playerInput);
  // Stage 102: Turnabout swaps Left/Right for you as for echoes (`bellringer.ts`).
  if (state.bellringer) {
    playerInput = bellringerInput(state, state.player, playerInput);
  }
  for (const a of [state.player, ...state.ghosts]) {
    if ((a.aegisIframes ?? 0) > 0) a.aegisIframes = (a.aegisIframes ?? 0) - 1;
  }

  // Stage 30: the Rewind Wraith pulls the world back 3 s (and keeps 3 s of it).
  if (state.wraith) wraithTickStart(state);
  // Stage 149: the Sovereign rewinds, chimes and freezes (`sovereign.ts`).
  if (state.sovereign) sovereignTickStart(state);

  const worldWidth = levelWidth(level);

  const gfMoverId = level.goldFragment?.moverId;
  const gfPrev = gfMoverId ? state.movers[gfMoverId] : undefined;

  // Lifts and movers move first, carrying whoever stands on them.
  stepLifts(state);
  stepMovers(state);
  // Powered lifts run only while their circuit is on (`belfry.ts`).
  if (level.movers?.length) stepPoweredMovers(state);
  // Water surfaces follow their tides or sluices (`water.ts`).
  if (state.waterLevels) stepWaterLevels(state);
  if (
    gfMoverId &&
    gfPrev &&
    state.goldFragmentPosition &&
    !state.goldFragmentCollected
  ) {
    const gfNext = state.movers[gfMoverId];
    if (gfNext) {
      state.goldFragmentPosition = {
        x: state.goldFragmentPosition.x + (gfNext.x - gfPrev.x),
        y: state.goldFragmentPosition.y + (gfNext.y - gfPrev.y),
      };
    }
  }
  // Stage 23: the orrery's arm turns (unless braked).
  if (state.orrery) stepOrreryArm(state);

  // Blooms open, tremble and shut on their clocks (`blooms.ts`).
  if (state.blooms) stepBlooms(state);

  // Determine currently solid platforms (plus stuck-arrow steps, fallen
  // drawbridges and lifts). Glass holds only some bodies: echo glass only
  // clones, now glass only you; crates fall through both.
  const solidPlatforms = [
    ...level.platforms.filter((p) => {
      // Stage 36: stone the Stoneheart Knight's charge smashed is gone.
      if (state.stoneheart?.smashed.includes(p.id)) return false;
      // Stage 144: a grate is never ground (its underside: `grates.ts`).
      if (isGrate(p)) return false;
      const solid =
        isPlatformSolid(p, state.activeSwitches, state.crumbles) &&
        glassSolid(state.glass, p);
      // Stage 8: the Copycat holds dead hatches shut and sinks its fence.
      return state.copycat ? copycatSolid(state.copycat, p, solid) : solid;
    }),
    ...dynamicPlatforms(state),
  ];
  const echoPlatforms = solidPlatforms.filter((p) => p.solidFor !== 'runner');
  // Stage 148: frozen echoes ride, walk once freed, stand (`frozenEchoes.ts`).
  if (state.frozenEchoes) {
    stepFrozenEchoes(state, (body, input) =>
      stepActorPhysics(body, input, echoPlatforms, state.crates, [], worldWidth)
    );
    const frozen = frozenEchoPlatforms(state);
    solidPlatforms.push(...frozen);
    echoPlatforms.push(...frozen);
  }
  // Carts carry their crates; belts carry bodies and crates (`machines.ts`).
  if (level.conveyors?.length || level.movers?.some((m) => m.carriesCrates)) {
    stepMachines(state, solidPlatforms);
  }
  // A swimming echo is no launch pad (`water.ts`).
  const mountRule = waterMountRule(state, mountRuleFor(state));

  // Tick mites walk (or wind up, spring, fall, lie stunned); riders move with them.
  if (state.mites.length > 0) {
    const obstacles = [
      ...state.crates.map((c) => ({ x: c.x, y: c.y, w: c.size, h: c.size })),
      ...state.ghosts
        .filter((g) => g.fate === 'petrified')
        .map((g) => ({ x: g.x, y: g.y, w: ACTOR_WIDTH, h: ACTOR_HEIGHT })),
    ];
    const watchers = [state.player, ...state.ghosts]
      .filter((a) => a.alive)
      .map((a) => ({ x: a.x, y: a.y, w: ACTOR_WIDTH, h: ACTOR_HEIGHT, onGround: a.onGround, groundId: a.groundId }));
    stepMites(state.mites, solidPlatforms, obstacles, watchers, state.tick, state.events);
    for (const m of state.mites) {
      if (m.dx === 0 && m.dy === 0) continue;
      for (const a of [state.player, ...state.ghosts]) {
        if (a.alive && a.groundId === `mite-${m.id}`) {
          a.x += m.dx;
          a.y += m.dy;
        }
      }
    }
  }
  const runnerPlatforms = solidPlatforms.filter((p) => p.solidFor !== 'echoes');
  const cratePlatforms = solidPlatforms.filter((p) => !p.solidFor);

  state.player.prevX = state.player.x;
  for (const crate of state.crates) crate.prevX = crate.x;
  for (const ghost of state.ghosts) ghost.prevX = ghost.x;
  // Stage 144: nobody rises up through a grate (`grates.ts`).
  const grateTops = level.platforms.some(isGrate) ? actorTops(state) : null;
  // Stage 118: a note snaps echoes back half a second (`stutterChoir.ts`).
  if (state.choir) choirTickStart(state);

  // Step all ghosts along their recorded input timeline. A boss can freeze
  // them: frozen clones hold their exact state and their recording pauses,
  // so they replay the same run, only later.
  // Each clone keeps its own clock: corruption pauses one clone at a time.
  // Stage 146: the Lagwarden, remembered, cancels and rebounds his stops.
  // Each clone's input this tick (daily 43's Copycat copies them).
  const ghostInputs: InputBitmask[] = state.ghosts.map(() => INPUT_NONE);
  if (
    !clonesFrozenAt(level.boss, state.tick) &&
    !(state.reprise && repriseFreezesEchoes(state))
  ) {
    for (let i = 0; i < state.ghosts.length; i += 1) {
      const ghost = state.ghosts[i]!;
      // A stalled clone, or one in the Last Echo's grip, holds still.
      if (
        ghost.alive &&
        (ghost.strain === 'stall' || isGhostGripped(state, i))
      ) {
        ghost.vx = 0;
        if (ghost.strain !== 'none') ghost.strainTicks += 1;
        continue;
      }
      // Stage 88: in slow water an echo takes one turn in two (`slowField.ts`).
      if (state.slowField && slowFieldRests(state, i)) continue;
      // Stage 134: a Lag-Hexed echo holds still every other tick.
      if (state.quickhand && quickhandHexRests(state, i)) continue;
      // Stage 149: frozen by the Sovereign, or resting under his Lag Hex.
      if (state.sovereign && sovereignHolds(state, i)) continue;
      const ghostInput = bellringerInput(
        state,
        ghost,
        ghostInputFor(state, i, echoPlatforms)
      );
      ghostInputs[i] = ghostInput;
      // The Gaol Chain moves a hanging or swinging echo itself.
      const hanging =
        state.chain !== null &&
        chainStepActor(state, ghost, ghostInput, echoPlatforms);
      if (!hanging) {
        stepActorPhysics(
          ghost,
          ghostInput,
          bearsOneFor(state, echoPlatforms, ghost.ghostIndex),
          state.crates,
          bodiesUnder(state, ghost),
          worldWidth,
          ghost.strain === 'feral'
            ? FERAL_SPEED
            : ghost.hijack
              ? PUPPET_SPEED
              : MOVE_SPEED,
          mountRule,
          swimInfo(state, ghost),
          actorDraft(state, ghost)
        );
      }
      if (ghost.strain !== 'feral') stepBow(state, ghost, ghostInput);
      // Stage 129: inside a haste field an echo runs on a 1.5× clock.
      if (level.hasteFields) {
        stepHaste(
          state,
          ghost,
          ghostInput,
          echoPlatforms,
          worldWidth,
          mountRule
        );
      }
      // A puppet's recording pauses while it is hijacked (stage 80).
      if (
        (ghost.strain === 'none' && !ghost.hijack) ||
        ghost.strain === 'mirror'
      ) {
        state.ghostClocks[i] = (state.ghostClocks[i] ?? 0) + 1;
      } else {
        ghost.strainTicks += 1;
        if (ghost.stunTicks > 0) ghost.stunTicks -= 1;
      }
    }
    state.ghostClock += 1;
  }

  // Statues drop onto whatever is below them.
  for (const ghost of state.ghosts) {
    if (ghost.fate === 'petrified') {
      settleStatue(ghost, echoPlatforms, levelHeight(level));
    }
  }

  // Step live player
  const playerHanging =
    state.chain !== null &&
    chainStepActor(state, state.player, playerInput, runnerPlatforms);
  if (!playerHanging) {
    stepActorPhysics(
      state.player,
      playerInput,
      bearsOneFor(state, runnerPlatforms, -1),
      state.crates,
      bodiesUnder(state, state.player),
      worldWidth,
      MOVE_SPEED,
      mountRule,
      swimInfo(state, state.player),
      actorDraft(state, state.player)
    );
  }
  stepBow(state, state.player, playerInput);
  // Stage 129: inside a haste field you run on a 1.5× clock.
  if (level.hasteFields) {
    stepHaste(
      state,
      state.player,
      playerInput,
      runnerPlatforms,
      worldWidth,
      mountRule
    );
  }
  // Stage 118: arrows a stutter looses again share a key.
  if (state.choir) choirKeyShots(state);

  // Stage 58: during a drink lurch, only bodies advance while the world freezes.
  if (state.leech && leechLurchTick(state)) return;

  // Two bodies pushing an iron crate together shove it (`ironCrates.ts`).
  if (state.crates.some((c) => c.heavy)) stepIronPushes(state, cratePlatforms);

  // Step crates gravity (a crate on a rope hangs until the rope is cut).
  // A sprung crate rises through one-way ledges and stops under stone.
  // In water, wood floats and drifts and iron sinks (`water.ts`).
  const inWaterCrates = stepWaterCrates(state, cratePlatforms);
  for (const crate of state.crates) {
    if (crate.hung || inWaterCrates?.has(crate.id)) continue;
    // Stage 102: under Upfall crates fall up (`bellringer.ts`).
    if (state.bellringer?.upfall) {
      stepUpfallCrate(state, crate, cratePlatforms);
      continue;
    }
    const prevCrateBottom = crate.y + crate.size;
    const prevCrateTop = crate.y;
    // A vent's draft lifts a wooden crate (`vents.ts`).
    const ventCap = crateDraft(state, crate);
    crate.vy =
      ventCap !== null
        ? draftVy(crate.vy, ventCap)
        : Math.min(crate.vy + GRAVITY * DT, MAX_FALL_SPEED);
    crate.y += crate.vy * DT;
    for (const plat of cratePlatforms) {
      const overX = crate.x + crate.size > plat.x && crate.x < plat.x + plat.width;
      if (!overX) continue;
      if (crate.vy < 0) {
        const underside = plat.y + plat.height;
        if (plat.style !== 'ledge' && prevCrateTop >= underside && crate.y < underside) {
          crate.y = underside;
          crate.vy = 0;
        }
        continue;
      }
      if (plat.rounded) continue;
      if (prevCrateBottom <= plat.y + 12 && crate.y + crate.size >= plat.y) {
        crate.y = plat.y - crate.size;
        crate.vy = 0;
      }
    }
  }
  // Bodies and crates slide off a bloom's bud to the nearer side (`blooms.ts`).
  if (state.blooms) settleBlooms(state);

  // Crates on ice slide and curl; knocked bodies slide; altars fill
  // quivers (`ice.ts`).
  if (state.ice) stepIce(state, cratePlatforms);

  // Portal rings carry bodies and crates to their twins (`portals.ts`).
  if (level.portals?.length) stepPortals(state);

  // Spring pads launch whoever (or whatever crate) stands on them.
  for (const pad of level.springs ?? []) {
    const lo = pad.x - 4;
    const hi = pad.x + (pad.width ?? SPRING_WIDTH) + 4;
    const launch = -SPRING_LAUNCH_SPEED * (pad.power ?? 1);
    let fired = false;
    for (const a of [state.player, ...state.ghosts]) {
      const cx = a.x + ACTOR_WIDTH / 2;
      if (!a.alive || !a.onGround || cx < lo || cx > hi) continue;
      if (Math.abs(a.y + ACTOR_HEIGHT - pad.y) > 1) continue;
      a.vy = launch;
      a.onGround = false;
      a.springLaunch = true;
      a.coyoteTicks = 0;
      a.jumpBufferTicks = 0;
      fired = true;
    }
    for (const c of state.crates) {
      const cx = c.x + c.size / 2;
      if (c.hung || c.vy !== 0 || cx < lo || cx > hi) continue;
      if (Math.abs(c.y + c.size - pad.y) > 1) continue;
      c.vy = launch;
      fired = true;
    }
    if (fired) state.events.push(`spring-fired:${pad.id}`);
  }

  // Anchor rings rust out or fall with their wood (`anchorArrow.ts`).
  if (state.anchors) stepAnchors(state, solidPlatforms);
  // The Gaol Chain's turn: hooks, reels, lengths, swings, weights, cannons.
  if (state.chain) {
    // A falling stone block tears every chain off it (`heavyCrates.ts`).
    stepHeavyCrates(state);
    stepChains(state, {
      platforms: solidPlatforms,
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
    });
    if (state.status !== 'running') return;
  }
  // Stage 144: whoever rose through a grate's underside (a jump, a
  // spring, a haul) is put back under it (`grates.ts`).
  if (grateTops) stopUnderGrates(state, grateTops);
  // Iron rooks lie or rise, tip over, raise the mace or walk (`rooks.ts`).
  if (state.rooks) {
    stepRooks(state, {
      platforms: solidPlatforms,
      failRun: (reason) => failRun(state, 'rook', reason),
      endClone: (ghost) => endClone(state, ghost, 'shot'),
    });
    if (state.status !== 'running') return;
  }

  // Crushers slam: they kill, flatten wooden crates and cut chains.
  if (level.crushers?.length) {
    stepCrushers(state, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      worldHeight: levelHeight(level),
    });
    if (state.status !== 'running') return;
  }
  // Boulders roll, drop, stop against stone and crush (`boulders.ts`).
  if (state.boulders) {
    stepBoulders(state, {
      platforms: solidPlatforms,
      gravity: GRAVITY,
      maxFallSpeed: MAX_FALL_SPEED,
      worldWidth,
      worldHeight: levelHeight(level),
      failRun: (reason) => failRun(state, 'boulder', reason),
      endClone: (ghost) => endClone(state, ghost, 'shattered'),
    });
    if (state.status !== 'running') return;
  }
  // Chain bridges rise with their pans, and fall when an anchor chain is cut.
  if (level.chainBridges) stepChainBridges(state);

  stepCrumbles(state);
  // Cracking glass counts its weight, cracks, breaks and regrows; a fed
  // sentinel weighs it and drops through (`vault.ts`).
  stepVaultGlass(state);

  // Evaluate switches: a plate switches on once enough bodies weigh it down.
  const bodies = [state.player, ...state.ghosts];
  for (const sw of level.switches) {
    const wasActive = Boolean(state.activeSwitches[sw.id]);
    let load = 0;
    // A press plate takes only stone (`strains.ts`).
    const stoneOnly = plateTakesOnlyStone(sw);
    for (const actor of bodies) {
      if (stoneOnly && !actorIsStone(actor)) continue;
      // A tether plate feels only a tethered or stunned feral.
      if (sw.tetherPlate && !feralRestrained(state, actor)) continue;
      // A feral plate feels only feral echoes (stage 115's pen).
      if (sw.feralOnly && actor.strain !== 'feral') continue;
      // A loop plate feels only Loop echoes (daily 30).
      if (sw.loopOnly && actor.strain !== 'loop') continue;
      // A mirror plate feels only Mirror echoes (daily 35).
      if (sw.mirrorOnly && actor.strain !== 'mirror') continue;
      // Daily 67: a clean plate feels you and uncorrupted echoes only.
      if (sw.cleanOnly && actor.strain !== 'none') continue;
      // A block plate feels only crates and blocks (stage 112).
      if (sw.blocksOnly) continue;
      // Daily 80: no body stands on a ceiling plate.
      if (sw.ceiling) continue;
      // A bellows pedal is worked standing on it, not by jumping past.
      const treads = actor.onGround || actor.fate === 'petrified';
      if (pressesSwitch(actor, sw) && (!sw.bellows || treads)) load += 1;
    }
    for (const crate of state.crates) {
      if (stoneOnly && !crateIsStone(level, crate.id)) continue;
      // A brake plate feels only a block a chain holds (`bind.ts`).
      if (sw.blocksOnly === 'bound' && !crateBound(state, crate.id)) continue;
      // Daily 71: a gauge plate feels only a block at rest, not one sliding.
      if (sw.blocksOnly === 'resting' && (crate.slideVx ?? 0) !== 0) continue;
      // A bellows pedal needs treading: crates and barrels don't work it.
      // A stone block weighs two bodies (`heavyCrates.ts`).
      if (!sw.bellows && crateOnSwitch(crate, sw)) {
        load += plateBodiesOf(level, crate.id);
      }
    }
    // Stage 148: a frozen echo is one body (`frozenEchoes.ts`).
    if (state.frozenEchoes) load += frozenEchoLoad(state, sw, stoneOnly);
    // Daily 69: the Matron's glass partners weigh plates that take them.
    if (sw.acceptsReflections && state.matron) {
      for (const p of ballPartners(state)) {
        if (onSwitchGeometry(p, sw)) load += 1;
      }
    }
    // A sleeping or tethered sentinel, a tick mite (`enemyChain.ts`).
    if (!stoneOnly) {
      load +=
        sw.enemyWeight === 'fed' ? fedLoad(state, sw) : enemyLoad(state, sw);
    }
    // A counterweight pulled down onto a plate weighs it (`pulleys.ts`).
    if (!sw.bellows) load += counterweightsOnSwitch(state, sw);
    // A toppled iron rook weighs two bodies (`rooks.ts`).
    if (!stoneOnly && state.rooks) load += rookLoad(state, sw);
    const nowActive = load >= switchWeight(sw);
    state.switchLoad[sw.id] = load;
    state.activeSwitches[sw.id] = nowActive;
    if (!wasActive && nowActive) {
      state.events.push(`switch-on:${sw.id}`);
    } else if (wasActive && !nowActive) {
      state.events.push(`switch-off:${sw.id}`);
    }
  }

  // Timer switches: resting bodies press them; their sand runs (`timers.ts`).
  stepTimers(state);

  // Levers: bodies walking through knock them over; each publishes its circuit.
  if (level.levers?.length) {
    const leverBodies: LeverBody[] = [];
    if (state.player.alive) {
      leverBodies.push({ key: 'p', x: state.player.x, prevX: state.player.prevX, y: state.player.y, w: ACTOR_WIDTH, h: ACTOR_HEIGHT });
    }
    state.ghosts.forEach((g, i) => {
      if (!g.alive && g.fate !== 'petrified') return;
      leverBodies.push({ key: `g${i}`, x: g.x, prevX: g.prevX, y: g.y, w: ACTOR_WIDTH, h: ACTOR_HEIGHT });
    });
    for (const c of state.crates) {
      leverBodies.push({ key: `c${c.id}`, x: c.x, prevX: c.prevX ?? c.x, y: c.y, w: c.size, h: c.size });
    }
    stepLevers(level.levers, state.levers, leverBodies, state.events, state.activeSwitches);
  }
  // Sluices open or shut, publish their circuits, drive water (`sluices.ts`).
  if (state.sluices) stepSluices(state);
  // Daily 56: flywheels turn with the flow the sluices let through.
  if (state.flywheels) stepFlywheels(state);
  // Valve levers move loads between cisterns, which drain and fill.
  if (state.cisterns) stepCisterns(state);
  // Daily 51: pressure locks open while the water on both sides matches.
  if (level.pressureLocks) stepPressureLocks(state);

  // Braziers heat chains (hot chains burn ropes) and light clock-bombs;
  // fuses run out and blasts break walls (`fire.ts`).
  if (state.fire) {
    stepFire(state, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
    });
    if (state.status !== 'running') return;
  }

  // Evaluate lasers: cut while all their plates are held, off between
  // pulses, and dead while shorted out by a clone.
  for (const ls of level.lasers) {
    const shortLeft = state.laserShorts[ls.id] ?? 0;
    if (shortLeft > 0) {
      state.laserShorts[ls.id] = shortLeft - 1;
      if (shortLeft === 1) state.events.push(`laser-restored:${ls.id}`);
    }
    const platesHeld = ls.controlledBySwitchIds.every((id) =>
      Boolean(state.activeSwitches[id])
    );
    const cut = classic
      ? platesHeld
      : ls.controlledBySwitchIds.length > 0 &&
        (ls.onWhileHeld ? !platesHeld : platesHeld);
    state.activeLasers[ls.id] =
      !cut &&
      laserPulseOn(ls, state.tick) &&
      // Daily 44: a metronome beam is dark only while time is stopped.
      !(ls.offWhileClonesFrozen && clonesFrozenAt(level.boss, state.tick)) &&
      (state.laserShorts[ls.id] ?? 0) <= 0;
  }

  // Check laser collisions (beams folded by mirrors after: `mirrors.ts`)
  for (const ls of level.lasers) {
    if (!state.activeLasers[ls.id] || ls.reflect || ls.ray) continue;
    const minX = Math.min(ls.x1, ls.x2) - 5;
    const maxX = Math.max(ls.x1, ls.x2) + 5;
    const minY = Math.min(ls.y1, ls.y2) - 4;
    const maxY = Math.max(ls.y1, ls.y2) + 4;

    for (const ghost of state.ghosts) {
      if (!ghost.alive) continue;
      if (classic) {
        // Classic rules: clones can't enter a live beam, they stop at it.
        if (
          ghost.x + ACTOR_WIDTH > minX &&
          ghost.x < maxX &&
          ghost.y + ACTOR_HEIGHT > minY &&
          ghost.y < maxY &&
          ls.x1 === ls.x2
        ) {
          ghost.x = ghost.vx >= 0 ? minX - ACTOR_WIDTH : maxX;
        }
        continue;
      }
      // A clone that runs into the beam shatters and shorts it out.
      if (
        ghost.x + ACTOR_WIDTH > minX + 2 &&
        ghost.x < maxX - 2 &&
        ghost.y + ACTOR_HEIGHT > minY + 2 &&
        ghost.y < maxY - 2
      ) {
        endClone(state, ghost, 'shattered');
        // An Aegis took it: the echo walks on through a live beam, as you did.
        if (ghost.alive) continue;
        state.laserShorts[ls.id] = LASER_SHORT_TICKS;
        state.activeLasers[ls.id] = false;
        state.events.push(`clone-shorted:${ghost.ghostIndex}:${ls.id}`);
        break;
      }
    }
    if (!state.activeLasers[ls.id]) continue;

    // If the live player hits an active laser -> Run Failed!
    if (
      state.player.x + ACTOR_WIDTH > minX + 2 &&
      state.player.x < maxX - 2 &&
      state.player.y + ACTOR_HEIGHT > minY + 2 &&
      state.player.y < maxY - 2
    ) {
      failRun(state, 'laser', 'Vaporized by Security Laser!');
      // Unless an Aegis took it: then the tick runs on as usual.
      if (state.status !== 'running') return;
    }
  }
  if (level.lasers.some((ls) => ls.reflect)) {
    stepFoldedLasers(state, solidPlatforms, worldWidth, levelHeight(level), {
      shortTicks: LASER_SHORT_TICKS,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    if (state.status !== 'running') return;
  }

  // Tripwires fire their traps; arrows fly, stick, snap or shoot.
  stepTripwires(state);
  // Echo glass and now glass hold bodies only: arrows fly through both, and
  // an Anchor Arrow finds nothing in them to bite (stage 127).
  // Stage 136: arrows pass gate slits and snap on lattice discs.
  const shotPlatforms = arrowPlatforms(
    state,
    solidPlatforms.filter((p) => !p.solidFor)
  );
  stepArrows(state, shotPlatforms);
  if (state.status !== 'running') return;
  stepShots(state, shotPlatforms);
  // Lantern crystals whose 6 s are up go dark (`gloom.ts`).
  stepGloom(state);
  // Rays bounce through prisms (turned this tick) to receivers (`prisms.ts`).
  if (state.prisms) {
    stepRayLasers(state, solidPlatforms, worldWidth, levelHeight(level), {
      shortTicks: LASER_SHORT_TICKS,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    if (state.status !== 'running') return;
  }
  stepPickups(state, solidPlatforms);
  stepRacks(state, ACTOR_BOX);
  // Stage 145: a capped quiver's rack refill is all in `stepRacks`.
  if (!quiverCapped(state.level)) stepResonanceRacks(state, ACTOR_BOX);
  stepQuiverCaps(state);
  // Bolt turrets track, fire and lock; their bolts fly (`turrets.ts`).
  if (state.turrets) {
    // Turrets see (and bolts fly) through open petals, not buds.
    const sight = state.blooms
      ? solidPlatforms.filter((p) => !isBloomPetal(p))
      : solidPlatforms;
    stepTurrets(state, sight, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
    });
    if (state.status !== 'running') return;
  }

  // Chime bats fly (or fall, lie as steps and rise); a flying one kills you
  // on contact and shoots an echo dead.
  if (state.bats.length > 0) {
    // Swooping bats dive at bodies in the air (you first, then echoes).
    const batBodies = [state.player, ...state.ghosts].map((a) => ({
      x: a.x,
      y: a.y,
      w: ACTOR_WIDTH,
      h: ACTOR_HEIGHT,
      airborne: !a.onGround,
      alive: a.alive,
    }));
    stepBats(level, state.bats, state.tick + 1, solidPlatforms, levelHeight(level), state.events, batBodies);
    for (const bat of state.bats) {
      for (const g of state.ghosts) {
        if (g.alive && batTouches(bat, g.x, g.y, ACTOR_WIDTH, ACTOR_HEIGHT)) {
          endClone(state, g, 'shot');
          if (!g.alive) state.events.push(`clone-shot:${g.ghostIndex}:${bat.id}`);
        }
      }
      if (state.player.alive && batTouches(bat, state.player.x, state.player.y, ACTOR_WIDTH, ACTOR_HEIGHT)) {
        failRun(state, 'bat', 'Struck by a chime bat!');
        if (state.status !== 'running') return;
      }
    }
  }
  // Sanctum bells ring: stun pulse, glass, purification (`bells.ts`).
  if (state.bells) {
    stepBells(state, {
      ...ACTOR_BOX,
      purify: (i) => purifyClone(state, i),
      stunSentinel: (sen, ticks) => stunSentinelByArrow(state, sen, ticks),
      failRun: (reason) => failRun(state, 'bell', reason),
    });
    if (state.status !== 'running') return;
  }

  // Spikes turn clones to stone and kill you.
  for (const sp of level.spikes) {
    if (!classic) {
      for (const ghost of state.ghosts) {
        if (ghost.alive && touchesSpikes(ghost, sp)) {
          endClone(state, ghost, 'petrified');
          if (!ghost.alive) {
            state.events.push(`clone-petrified:${ghost.ghostIndex}:${sp.id}`);
          }
        }
      }
    }
    if (touchesSpikes(state.player, sp)) {
      failRun(state, 'spikes', 'Impaled on Crystal Spikes!');
      if (state.status !== 'running') return;
    }
  }
  // Mites pulled or dropped into spikes die; enemies leave the world.
  stepEnemyTraps(state, levelHeight(level));

  // Pendulum blades swing, halt against stone and cut down whoever they
  // touch (`pendulums.ts`).
  if (state.pendulums.length > 0) {
    stepPendulums(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    if (state.status !== 'running') return;
  }

  // Step Spiky Sentinels: they chase clones in their lane, eat the first one
  // they catch and doze off (harmless) for a while. Hounds also leap onto
  // passes above their lane (anything solid that isn't glass).
  const perches = solidPlatforms.filter((p) => !p.solidFor);
  for (const sen of state.sentinels) {
    sen.alerted = false;
    sen.distractedByGhost = false;
    // Dragged off its floor by a chain it falls; gone, it's out of play.
    if (
      sen.chained &&
      stepChainedSentinel(state, sen, perches, levelHeight(level))
    ) {
      continue;
    }

    if (sen.stunTicks > 0) {
      sen.stunTicks -= 1;
      sen.vx = 0;
      if (sen.stunTicks === 0) {
        sen.vx = -sen.speed;
        sen.wokeAt = state.tick;
        sen.dozing = false;
        state.events.push(`sentinel-woke:${sen.id}`);
      }
      continue;
    }

    const x0 = sen.x;
    const leapt =
      !classic &&
      sen.leapUp > 0 &&
      houndLeapReady(state, sen) &&
      stepHoundLeap(state, sen, perches);
    // A gear hound looks, growls and charges instead (`hounds.ts`).
    if (!leapt && sen.hound) stepHound(state, sen, perches);
    else if (!leapt) stepSentinelChase(state, sen, classic);
    // Tethered or held on a chain, it strains at the chain's length.
    if (sen.chained) leashChainedSentinel(sen, x0);
    if (sen.perchId && !sen.leap) {
      // Up on a perch it keeps to the part inside its band.
      const perch = perches.find((p) => p.id === sen.perchId);
      if (perch) {
        const { lo, hi } = perchSpan(sen, perch);
        sen.x = Math.min(hi, Math.max(lo, sen.x));
      }
    }

    if (!classic) {
      let ate = false;
      for (const ghost of state.ghosts) {
        if (!ghost.alive || houndIgnores(sen, ghost)) continue;
        const d = planarDistance(
          ghost.x + ACTOR_WIDTH / 2 - sen.x,
          ghost.y + ACTOR_HEIGHT / 2 - sen.y
        );
        if (d < sen.radius + 12) {
          endClone(state, ghost, 'devoured');
          // An Aegis took it: not eaten, so the sentinel doesn't doze off.
          if (ghost.alive) continue;
          sen.stunTicks = SENTINEL_STUN_TICKS;
          sen.dozing = true;
          sen.vx = 0;
          sen.alerted = false;
          sen.distractedByGhost = false;
          state.events.push(`clone-devoured:${ghost.ghostIndex}:${sen.id}`);
          ate = true;
          break;
        }
      }
      if (ate) continue;
    }

    // Check collision with live player
    const pCenterX = state.player.x + ACTOR_WIDTH / 2;
    const pCenterY = state.player.y + ACTOR_HEIGHT / 2;
    const distToPlayer = planarDistance(pCenterX - sen.x, pCenterY - sen.y);
    if (distToPlayer < sen.radius + 12) {
      const hound =
        level.sentinels.find((d) => d.id === sen.id)?.look === 'gear-hound';
      failRun(
        state,
        'sentinel',
        hound
          ? 'Caught by the gear hound!'
          : 'Crushed by the Clockwork Sentinel!'
      );
      if (state.status !== 'running') return;
    }
  }

  // An awake tick mite stings whoever touches it from the side (riding on
  // its back is safe): you die, an echo is shot.
  for (const m of state.mites) {
    for (const g of state.ghosts) {
      if (g.alive && miteStings(m, g.x, g.y, ACTOR_WIDTH, ACTOR_HEIGHT)) {
        endClone(state, g, 'shot');
        if (!g.alive) state.events.push(`clone-shot:${g.ghostIndex}:mite-${m.id}`);
      }
    }
    if (state.player.alive && miteStings(m, state.player.x, state.player.y, ACTOR_WIDTH, ACTOR_HEIGHT)) {
      failRun(state, 'mite', 'Stung by a tick mite!');
      if (state.status !== 'running') return;
    }
  }

  // Feral clones kill you on touch and spread to clean clones they reach.
  for (const feral of ferals(state)) {
    // Stunned or still tearing (its 0.75 s tell), it's harmless.
    if (feral.stunTicks > 0 || feralTearing(feral)) continue;
    if (state.player.alive && overlapsActor(feral, state.player)) {
      failRun(state, 'feral', 'Caught by a feral echo!');
      if (state.status !== 'running') return;
    }
    for (const g of state.ghosts) {
      if (
        g !== feral &&
        g.alive &&
        g.strain === 'none' &&
        overlapsActor(feral, g)
      ) {
        state.events.push(`feral-spread:${feral.ghostIndex}:${g.ghostIndex}`);
        fractureClone(state, g.ghostIndex, 'feral');
      }
    }
  }

  // Lethal water (time-sand): you die, clones shatter, the shade drowns.
  for (const w of level.water ?? []) {
    if (w.lethal !== 'timesand') continue;
    for (const g of state.ghosts) {
      if (g.alive && inTimesand(state, g, w)) {
        endClone(state, g, 'lost');
        state.events.push(`clone-drowned:${g.ghostIndex}`);
      }
    }
    const shade = state.lastEcho?.shade;
    if (shade?.alive && inTimesand(state, shade, w)) {
      shade.alive = false;
      state.events.push('shade-drowned');
    }
    if (state.player.alive && inTimesand(state, state.player, w)) {
      failRun(state, 'timesand', 'Swallowed by the undertime sea!');
      if (state.status !== 'running') return;
    }
  }
  // Live water kills, shatters echoes and fizzes enemies (`electricWater.ts`).
  if (hasElectricWater(state)) {
    stepElectricWater(state, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
    });
    if (state.status !== 'running') return;
  }
  // A cistern holding (or draining) a live load is live water too.
  if (state.cisterns) {
    stepCisternCharge(state, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
    });
    if (state.status !== 'running') return;
  }

  // Stage 135: the eclipse's phase-change events (`eclipse.ts`).
  stepEclipse(state);
  stepLampsAndTargets(state);
  // A lit bullseye holds its id like a pressed plate (doors wired to it).
  for (const t of level.targets ?? []) {
    state.activeSwitches[t.id] = (state.targetsLit[t.id] ?? 0) > 0;
  }

  // Rift wakes drift, corrupt clean echoes they touch, and smother on crates.
  stepRifts(
    state,
    state.crates,
    (i, strain) => fractureClone(state, i, strain),
    ACTOR_WIDTH,
    ACTOR_HEIGHT
  );
  // Rift fields: nodes smother, exposure rings fill, full rings fracture.
  if (state.corruption) {
    // Motes drift, reform and break echoes they touch; dark nodes relight.
    stepMotes(
      state,
      (i, strain) => fractureClone(state, i, strain),
      clonesFrozenAt(level.boss, state.tick)
    );
    stepRiftFields(
      state,
      (i, strain) => fractureClone(state, i, strain),
      clonesFrozenAt(level.boss, state.tick)
    );
  }
  // Paradox snags stall echoes held off their path; loops report repeats.
  if (state.snag) {
    stepSnags(
      state,
      (i) => fractureClone(state, i, 'stall'),
      clonesFrozenAt(level.boss, state.tick)
    );
  }
  stepLoops(state, LOOP_WINDOW_TICKS);

  // Stage 150: the Last Echo takes its turn once every body has moved.
  if (state.lastEcho) {
    stepLastEcho(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      stepActor: (actor, input) =>
        stepActorPhysics(
          actor,
          input,
          solidPlatforms,
          state.crates,
          [],
          worldWidth
        ),
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
    });
    // The boss can end the run (kill you) or clear the phase.
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 8: the Copycat Automaton copies its leader once every body moved.
  if (state.copycat) {
    stepCopycat(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      gravity: GRAVITY,
      maxFallSpeed: MAX_FALL_SPEED,
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      inputs: [playerInput, ...ghostInputs],
      crumbleDelayTicks: CRUMBLE_DELAY_TICKS,
    });
    // It can kill you, or a takedown can clear the phase.
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 16: the Lagwarden's Lever Reset, seals and Phase Breaks.
  if (state.lagwarden) {
    stepLagwarden(state);
    const after: string = state.status;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 30: the Rewind Wraith's spears, staggers and Phase Breaks.
  if (state.wraith) {
    stepWraith(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      worldWidth,
      worldHeight: levelHeight(level),
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 23: the Orrery Archer's draws, planets, takedowns and fall.
  if (state.orrery) {
    stepOrrery(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      worldWidth,
      worldHeight: levelHeight(level),
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 36: the Stoneheart Knight's gaze, charges, slams and heart.
  if (state.stoneheart) {
    stepStoneheart(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      worldWidth,
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 41: Shacklejaw's charges, tethers, latch and crusher beats.
  if (state.shacklejaw) {
    stepShacklejaw(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      worldWidth,
      worldHeight: levelHeight(level),
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 44: the Ironchain Gaoler's flails, shears and keyhole.
  if (state.gaoler) {
    stepGaoler(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 51: the Magnet Prior's pulses, nails, keeper and grounding rods.
  if (state.magnetPrior) {
    stepMagnetPrior(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      solidPlatforms,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 58: the Hourglass Leech drinks recordings, lurches the world, and opens its sac.
  if (state.leech) {
    stepLeech(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      sandRunner: (reason) => failRun(state, 'timesand', reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 66: the Gravebound Bishop censes the still, swings, pins and smokes.
  if (state.bishop) {
    stepBishop(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 62: the Hollow Twin hunts echoes, stomps, drips, burns and kneels.
  if (state.hollowTwin) {
    stepHollowTwin(state, {
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 73: the Mirror Matron watches, hexes, waltzes and guards her pools.
  if (state.matron) {
    stepMatron(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      purify: (idx) => purifyClone(state, idx),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 80: the Echo Thief steals, claws, Snatches, Bags and drops his sack.
  if (state.thief) {
    stepThief(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 88: the Slowtide Abbot wades, rolls his Undertow and is Stranded.
  if (state.abbot) {
    stepAbbot(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 95: the Leaden Collector wades, steals, casts and is hauled out.
  if (state.collector) {
    stepCollector(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 102: the Bellringer rings, is hushed, and turns the tower around.
  if (state.bellringer) {
    stepBellringer(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      purify: (idx) => purifyClone(state, idx),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 110: the Lantern Shepherd's beam, Kindle, Darkness and Bind.
  if (state.shepherd) {
    stepShepherd(state, {
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      purify: (idx) => purifyClone(state, idx),
      feralTarget: (feral) => feralTarget(state, feral),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 114: the Twinswap Jesters toss, trade places and are struck.
  if (state.jesters) {
    stepJesters(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      purify: (idx) => purifyClone(state, idx),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 118: the Stutter Choir's notes end, its Chorus and Refrain.
  if (state.choir) {
    stepChoir(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 126: the Phase Duchess sweeps, tears, dances and is rung out.
  if (state.duchess) {
    stepDuchess(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 134: the Quickhand Regent catches, throws, hexes and dashes.
  if (state.quickhand) {
    stepQuickhand(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 146: the three wardens, remembered, then their encore.
  if (state.reprise) {
    stepReprise(state, {
      actorWidth: ACTOR_WIDTH,
      actorHeight: ACTOR_HEIGHT,
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      fracture: (idx, strain) => fractureClone(state, idx, strain),
      purify: (idx) => purifyClone(state, idx),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 142: the Paradox Seer marks, her lances fall, her dials open.
  if (state.seer) {
    stepSeer(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // Stage 149: the Sovereign's gears, jam, waves, catches, staff and hex.
  if (state.sovereign) {
    stepSovereign(state, {
      endClone: (ghost, fate) => endClone(state, ghost, fate),
      failRun: (cause, reason) => failRun(state, cause, reason),
      solidPlatforms,
    });
    const after: string = state.status;
    if (after === 'failed') return;
    if (after === 'escaped') {
      state.tick += 1;
      return;
    }
  }

  // A cut key or gold fragment drops to the floor (`vault.ts`).
  if (state.keyFall) stepKeyFall(state, solidPlatforms, levelHeight(level));
  if (state.goldFragmentFall) {
    stepGoldFragmentFall(state, solidPlatforms, levelHeight(level));
  }

  // Check Key collection (player or ghost can grab it)
  if (level.key && !state.keyCollected && state.keyPosition) {
    for (const actor of bodies) {
      if (!actor.alive) continue;
      const cx = actor.x + ACTOR_WIDTH / 2;
      const cy = actor.y + ACTOR_HEIGHT / 2;
      const dist = planarDistance(
        cx - state.keyPosition.x,
        cy - state.keyPosition.y
      );
      if (dist <= 34) {
        state.keyCollected = true;
        state.keyCarrier = actor.isGhost ? actor.ghostIndex : -1;
        state.events.push('key-collected');
        break;
      }
    }
  }
  // Stage 144: a dead carrier's key flies back to its stand (`keyReturn.ts`).
  if (level.key?.returnsIfCarrierDies) stepKeyReturn(state);

  // Key parts: any body collects one for everyone (`keyParts.ts`).
  if (state.keyParts) stepKeyParts(state, bodies);

  // Check Gold Fragment collection (carrier mite, cut rope, hidden wall, or floating).
  const gfDef = level.goldFragment;
  if (gfDef && !state.goldFragmentCollected) {
    if (gfDef.carriedByMiteId) {
      const gm = state.mites.find((m) => m.id === gfDef.carriedByMiteId);
      if (!gm) {
        state.goldFragmentPosition = null;
      } else {
        state.goldFragmentPosition = { x: gm.x, y: gm.y - 18 };
        for (const actor of bodies) {
          if (!actor.alive) continue;
          const cx = actor.x + ACTOR_WIDTH / 2;
          const cy = actor.y + ACTOR_HEIGHT / 2;
          const reach = gm.mode === 'stunned' ? 32 : 24;
          if (planarDistance(cx - state.goldFragmentPosition.x, cy - state.goldFragmentPosition.y) <= reach) {
            state.goldFragmentCollected = true;
            state.goldFragmentPosition = null;
            state.events.push('gold-fragment-collected');
            break;
          }
        }
      }
    } else if (
      state.goldFragmentPosition &&
      (!gfDef.insideBreakableId || state.fire?.broken[gfDef.insideBreakableId]) &&
      (!gfDef.insideCrateId || state.goldFragmentCrushed) &&
      !goldCaseClosed(state)
    ) {
      const reach = gfDef.radius ?? 30;
      for (const actor of bodies) {
        if (!actor.alive) continue;
        const cx = actor.x + ACTOR_WIDTH / 2;
        const cy = actor.y + ACTOR_HEIGHT / 2;
        if (
          planarDistance(
            cx - state.goldFragmentPosition.x,
            cy - state.goldFragmentPosition.y
          ) <= reach
        ) {
          state.goldFragmentCollected = true;
          state.goldFragmentPosition = null;
          state.events.push('gold-fragment-collected');
          break;
        }
      }
    }
  }

  // Check Spirit Ink cache collection (live player).
  if (level.inkCaches?.length && state.player.alive) {
    const px = state.player.x + ACTOR_WIDTH / 2;
    const py = state.player.y + ACTOR_HEIGHT / 2;
    const collected = (state.collectedInkCaches ??= []);
    for (const cache of level.inkCaches) {
      if (collected.includes(cache.id)) continue;
      if (planarDistance(px - cache.x, py - cache.y) <= 28) {
        collected.push(cache.id);
        state.events.push(`ink-cache-collected:${cache.id}`);
      }
    }
  }

  // Check Slot Shrine narrative trigger (e.g. stage 6 second-slot shrine).
  if (level.slotShrine && !state.slotShrineTouched && state.player.alive) {
    const s = level.slotShrine;
    if (
      state.player.x + ACTOR_WIDTH > s.x &&
      state.player.x < s.x + s.width &&
      state.player.y + ACTOR_HEIGHT > s.y &&
      state.player.y < s.y + s.height
    ) {
      state.slotShrineTouched = true;
      state.events.push('slot-shrine-touched');
    }
  }

  // Gate seals snap on this tick's circuits; the door follows (`gateSeals.ts`).
  if (state.gateSeals) stepGateSeals(state);
  // Daily 90: crown points read every circuit: dark, held or kept.
  if (state.crown) stepCrownPoints(state);

  // Check if Exit Door is unlocked (the Last Echo's chamber has no door:
  // its phases end when their seals break).
  const switchesReady = level.exit.requiredSwitchIds.every((id) =>
    Boolean(state.activeSwitches[id])
  );
  const keyReady =
    (!level.exit.requiresKey || state.keyCollected) &&
    keyPartsExitReady(state);
  const sentinelsReady = (level.exit.requiredSentinelGoneIds ?? []).every(
    (id) => {
      const sen = state.sentinels.find((s) => s.id === id);
      return !sen || sentinelOffLane(sen);
    }
  );
  const wasUnlocked = state.exitUnlocked;
  state.exitUnlocked =
    !level.lastEcho &&
    switchesReady &&
    keyReady &&
    sentinelsReady &&
    (!state.copycat || copycatExitOpen(state.copycat)) &&
    (!state.lagwarden || lagwardenExitOpen(state.lagwarden)) &&
    (!state.wraith || wraithExitOpen(state.wraith)) &&
    (!state.orrery || orreryExitOpen(state.orrery)) &&
    (!state.stoneheart || stoneheartExitOpen(state.stoneheart)) &&
    (!state.shacklejaw || shacklejawExitOpen(state.shacklejaw)) &&
    (!state.gaoler || gaolerExitOpen(state.gaoler)) &&
    (!state.magnetPrior || magnetPriorExitOpen(state.magnetPrior)) &&
    (!state.leech || leechExitOpen(state.leech)) &&
    (!state.bishop || bishopExitOpen(state.bishop)) &&
    (!state.hollowTwin || twinExitOpen(state.hollowTwin)) &&
    (!state.matron || matronExitOpen(state.matron)) &&
    (!state.thief || thiefExitOpen(state.thief)) &&
    (!state.abbot || abbotExitOpen(state.abbot)) &&
    (!state.collector || collectorExitOpen(state.collector)) &&
    (!state.bellringer || bellringerExitOpen(state.bellringer)) &&
    (!state.shepherd || shepherdExitOpen(state.shepherd)) &&
    (!state.jesters || jestersExitOpen(state.jesters)) &&
    (!state.choir || choirExitOpen(state.choir)) &&
    (!state.duchess || duchessExitOpen(state.duchess)) &&
    (!state.quickhand || quickhandExitOpen(state.quickhand)) &&
    (!state.reprise || repriseExitOpen(state.reprise)) &&
    (!state.seer || seerExitOpen(state.seer)) &&
    (!state.sovereign || sovereignExitOpen(state.sovereign)) &&
    exitLive(state);
  if (!wasUnlocked && state.exitUnlocked) {
    state.events.push('exit-unlocked');
  }

  // Check if Player reached the unlocked exit door
  if (state.exitUnlocked) {
    const pCenterX = state.player.x + ACTOR_WIDTH / 2;
    const pBottom = state.player.y + ACTOR_HEIGHT;
    if (
      Math.abs(pCenterX - level.exit.x) <= 32 &&
      Math.abs(pBottom - level.exit.y) <= 36
    ) {
      state.status = 'escaped';
      state.events.push('level-escaped');
    }
  }

  // Beacon stages: reaching this segment's beacon commits it.
  const beacon = level.segments?.[state.segment]?.beacon;
  if (
    beacon &&
    state.status === 'running' &&
    state.player.alive &&
    beaconReady(state) &&
    keyPartsBeaconReady(state) &&
    // Daily 90: a beacon that wants points kept (`crownPoints.ts`).
    crownBeaconReady(state)
  ) {
    const pCenterX = state.player.x + ACTOR_WIDTH / 2;
    const pBottom = state.player.y + ACTOR_HEIGHT;
    if (
      Math.abs(pCenterX - beacon.x) <= 24 &&
      Math.abs(pBottom - beacon.y) <= 40
    ) {
      state.status = 'escaped';
      state.events.push(`beacon-lit:${state.segment}`);
      state.events.push('level-escaped');
    }
  }

  // Timed beacons (daily 39): the segment's sand runs out at its budget.
  const budget = level.segments?.[state.segment]?.budgetTicks;
  if (
    budget !== undefined &&
    state.status === 'running' &&
    state.tick + 1 >= budget
  ) {
    failRun(state, 'sundial', "The sundial's sand ran out!");
    return;
  }

  // Clones that fall out of the world are gone.
  if (!classic) {
    for (const ghost of state.ghosts) {
      if (ghost.alive && ghost.y > levelHeight(level) + 40) {
        endClone(state, ghost, 'lost');
        state.events.push(`clone-lost:${ghost.ghostIndex}`);
      }
    }
  }

  // Check if player fell out of world
  if (state.player.y > levelHeight(level) + 40) {
    failRun(state, 'fall', 'Fell into the Clocktower Abyss!');
    return;
  }

  state.tick += 1;

  // Sample keyframe every 6 ticks for smooth trajectory arc rendering
  if (state.tick % 6 === 0) {
    state.recordedKeyframes.push({
      tick: state.tick,
      x: Math.round(state.player.x),
      y: Math.round(state.player.y),
    });
  }
};

export const inferGhostRoleLabel = (state: SimulationState): string => {
  // A run that ended in a hazard still has a job: it becomes a sacrifice.
  if (state.status === 'failed' && !state.level.classicClones) {
    if (state.failCause === 'laser') return 'Shorts the laser';
    if (state.failCause === 'spikes') return 'Turns to stone';
    if (state.failCause === 'sentinel') return 'Feeds the sentinel';
  }
  for (const sw of state.level.switches) {
    if (isActorOnSwitch(state.player, sw)) {
      return sw.label;
    }
  }
  if (state.player.rideIdx >= 0) {
    return `Stands on Clone ${state.player.rideIdx + 1}`;
  }
  if (state.playerTrips > 0) {
    return 'Trips the arrow traps';
  }
  for (const sen of state.sentinels) {
    if (sen.alerted) {
      return 'Distracts hazard';
    }
  }
  if (state.keyCollected) {
    return 'Grabs Golden Key';
  }
  return `Attempt ${state.ghostRuns.length + 1} Clone`;
};

export const buildGhostRunFromState = (
  state: SimulationState,
  author: string,
  attemptNumber: number
): GhostRun => {
  const roleLabel = inferGhostRoleLabel(state);
  const keyframes = [...state.recordedKeyframes];
  keyframes.push({
    tick: state.tick,
    x: Math.round(state.player.x),
    y: Math.round(state.player.y),
  });

  return {
    id: `ghost-${state.level.id}-${attemptNumber}-${Date.now()}`,
    author,
    levelId: state.level.id,
    attemptNumber,
    inputs: [...state.recordedInputs],
    keyframes,
    durationTicks: state.tick,
    moves: Math.max(1, state.player.moveCount),
    roleLabel,
    skinId: state.player.skinId,
    // Daily 86: who replayed while it was recorded (`strains.ts`).
    ...(state.level.recordedLineups
      ? { recordedWith: recordedLineup(state.ghostRuns) }
      : {}),
  };
};

export const ticksToMs = (ticks: number): number =>
  Math.round((ticks * 1000) / TICK_RATE);

export type RunVerification = {
  escaped: boolean;
  ticks: number;
  failReason: string;
  goldFragmentCollected?: boolean;
  collectedInkCaches?: string[];
  carriedCrates?: Array<{ id: string; x: number; y: number }>;
};

/**
 * Beacon carry-over: the loose crates within 120 px of this segment's beacon
 * when it's lit go on into the next segment (`SimulationOptions.carriedCrates`).
 * The server derives them by replaying the earlier segment, so whatever plays
 * the next segment (client, scripts) must pass exactly this list.
 */
export const beaconCarriedCrates = (
  sim: SimulationState
): Array<{ id: string; x: number; y: number }> => {
  const beacon = sim.level.segments?.[sim.segment]?.beacon;
  if (!beacon) return [];
  return sim.crates
    .filter((c) => {
      if (c.hung) return false;
      const dx = c.x + c.size / 2 - beacon.x;
      const dy = c.y + c.size / 2 - beacon.y;
      return dx * dx + dy * dy <= 120 * 120;
    })
    .map((c) => ({ id: c.id, x: c.x, y: c.y }));
};

/**
 * Replays a submitted run from spawn with the exact same deterministic engine
 * the client used. This is the source of truth for escapes, times and
 * "guaranteed solvable" player-made levels.
 */
export const verifyRun = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  winningInputs: InputBitmask[],
  options: SimulationOptions = {}
): RunVerification => {
  const sim = createInitialSimulation(
    level,
    ghostRuns,
    'hooded-runner',
    options
  );
  for (const input of winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
  }
  const carriedCrates = beaconCarriedCrates(sim);
  return {
    escaped: sim.status === 'escaped',
    ticks: sim.tick,
    failReason:
      sim.status === 'escaped'
        ? ''
        : sim.failReason || 'Run ended before reaching the exit',
    ...(sim.goldFragmentCollected ? { goldFragmentCollected: true } : {}),
    ...(sim.collectedInkCaches?.length
      ? { collectedInkCaches: [...sim.collectedInkCaches] }
      : {}),
    ...(carriedCrates.length > 0 ? { carriedCrates } : {}),
  };
};

/** A crate carried across a beacon (`beaconCarriedCrates`). */
export type CarriedCrate = { id: string; x: number; y: number };

/** How one phase of a segmented run is replayed (`verifySegmentedRun`). */
const segmentRunOptions = (
  part: SegmentRun,
  segment: number,
  carriedCrates: readonly CarriedCrate[],
  loadout: Loadout | undefined,
  skyStartTick = 0
): SimulationOptions => ({
  segment,
  ...(part.shadeInputs ? { shadeInputs: part.shadeInputs } : {}),
  ...(carriedCrates.length > 0 ? { carriedCrates: [...carriedCrates] } : {}),
  ...(loadout ? { loadout } : {}),
  // Daily 88: the sky starts where the committed phases left it.
  ...(skyStartTick > 0 ? { skyStartTick } : {}),
});

/**
 * Daily 88: the chamber tick phase `upTo` of a segmented run starts on (the
 * phases before it replayed in order, their lengths summed), for an eclipse
 * that persists across beacons; 0 otherwise or if one of them doesn't clear.
 */
export const skyStartTickInto = (
  level: LevelDef,
  segments: readonly SegmentRun[],
  upTo: number,
  options: SimulationOptions = {}
): number => {
  if (!level.eclipse?.persistAcrossBeacons) return 0;
  let carried: CarriedCrate[] = [];
  let sky = 0;
  for (let segment = 0; segment < upTo; segment += 1) {
    const part = segments[segment];
    if (!part) return 0;
    const result = verifyRun(
      level,
      part.ghostRuns,
      part.winningInputs,
      segmentRunOptions(part, segment, carried, options.loadout, sky)
    );
    if (!result.escaped) return 0;
    carried = result.carriedCrates ?? [];
    sky += result.ticks;
  }
  return sky;
};

/**
 * The crates carried into phase `upTo` of a segmented run, rebuilt by
 * replaying the phases before it exactly as `verifySegmentedRun` does (for
 * replays, which only keep the committed phases). Empty if one of them
 * doesn't clear.
 */
export const carriedCratesInto = (
  level: LevelDef,
  segments: readonly SegmentRun[],
  upTo: number,
  options: SimulationOptions = {}
): CarriedCrate[] => {
  // Only a run of beacon phases carries anything: start after the last
  // phase without a beacon (nothing crosses out of it).
  let start = upTo;
  while (start > 0 && level.segments?.[start - 1]?.beacon) start -= 1;
  // Daily 88: a persistent sky needs every phase's length, from the first.
  const sky = Boolean(level.eclipse?.persistAcrossBeacons);
  let skyStartTick = sky
    ? skyStartTickInto(level, segments, start, options)
    : 0;
  let carried: CarriedCrate[] = [];
  for (let segment = start; segment < upTo; segment += 1) {
    const part = segments[segment];
    if (!part) return [];
    const result = verifyRun(
      level,
      part.ghostRuns,
      part.winningInputs,
      segmentRunOptions(part, segment, carried, options.loadout, skyStartTick)
    );
    if (!result.escaped) return [];
    carried = result.carriedCrates ?? [];
    if (sky) skyStartTick += result.ticks;
  }
  return carried;
};

/**
 * What phase `upTo` of a segmented replay starts with, in one pass over the
 * committed phases before it: the crates their beacons carried in (as
 * `carriedCratesInto`) and a persistent sky's start tick (as
 * `skyStartTickInto`). Replays nothing when no crate can cross into `upTo`
 * and the sky doesn't persist, so a replay starts without a long frame.
 */
export const replayEntryInto = (
  level: LevelDef,
  segments: readonly SegmentRun[],
  upTo: number,
  options: SimulationOptions = {}
): { carriedCrates: CarriedCrate[]; skyStartTick: number } => {
  const none = { carriedCrates: [], skyStartTick: 0 };
  const sky = Boolean(level.eclipse?.persistAcrossBeacons);
  let start = upTo;
  while (start > 0 && level.segments?.[start - 1]?.beacon) start -= 1;
  let cratesCanCross = false;
  for (let segment = start; segment < upTo && !cratesCanCross; segment += 1) {
    const part = segments[segment];
    if (!part) return none;
    cratesCanCross =
      createInitialSimulation(level, part.ghostRuns, 'hooded-runner', {
        segment,
      }).crates.length > 0;
  }
  if (!sky && !cratesCanCross) return none;
  // A persistent sky needs every phase's length, from the first; nothing
  // crosses out of a phase without a beacon, so the crates come out the same.
  let carried: CarriedCrate[] = [];
  let skyStartTick = 0;
  for (let segment = sky ? 0 : start; segment < upTo; segment += 1) {
    const part = segments[segment];
    if (!part) return none;
    const result = verifyRun(
      level,
      part.ghostRuns,
      part.winningInputs,
      segmentRunOptions(part, segment, carried, options.loadout, skyStartTick)
    );
    if (!result.escaped) return none;
    carried = result.carriedCrates ?? [];
    if (sky) skyStartTick += result.ticks;
  }
  return { carriedCrates: carried, skyStartTick };
};

/**
 * Verifies a multi-phase clear (stage 150): every phase replayed from its own
 * spawn with its own clones (and shade), each one cleared, in order.
 */
export const verifySegmentedRun = (
  level: LevelDef,
  segments: readonly SegmentRun[],
  options: SimulationOptions = {}
): RunVerification & { attempts: number } => {
  const expected = level.segments?.length ?? 1;
  if (segments.length !== expected) {
    return {
      escaped: false,
      ticks: 0,
      attempts: 0,
      failReason: `Expected ${expected} phases, got ${segments.length}`,
    };
  }
  let ticks = 0;
  let attempts = 0;
  let goldFragmentCollected = false;
  const inkCaches = new Set<string>();
  let carriedCrates: CarriedCrate[] = [];
  for (let segment = 0; segment < segments.length; segment += 1) {
    const part = segments[segment]!;
    if (part.ghostRuns.length > segmentMaxClones(level, segment)) {
      return {
        escaped: false,
        ticks,
        attempts,
        failReason: `Phase ${segment + 1} uses too many clones`,
      };
    }
    // Daily 88: a persistent sky starts each phase where the last ended.
    const skyStartTick = level.eclipse?.persistAcrossBeacons ? ticks : 0;
    const result = verifyRun(
      level,
      part.ghostRuns,
      part.winningInputs,
      segmentRunOptions(
        part,
        segment,
        carriedCrates,
        options.loadout,
        skyStartTick
      )
    );
    ticks += result.ticks;
    attempts += part.ghostRuns.length + 1;
    if (result.goldFragmentCollected) goldFragmentCollected = true;
    for (const id of result.collectedInkCaches ?? []) inkCaches.add(id);
    carriedCrates = result.carriedCrates ?? [];
    if (!result.escaped) {
      return {
        escaped: false,
        ticks,
        attempts,
        failReason: `Phase ${segment + 1}: ${result.failReason}`,
      };
    }
  }
  return {
    escaped: true,
    ticks,
    attempts,
    failReason: '',
    ...(goldFragmentCollected ? { goldFragmentCollected: true } : {}),
    ...(inkCaches.size > 0 ? { collectedInkCaches: [...inkCaches] } : {}),
  };
};

/**
 * Does this ghost, replayed alone, do a job (hold a switch, keep a crate on
 * one, carry the key, bait or feed a sentinel, short a laser or turn into a
 * stone step)? Used to pick relay ghosts that genuinely help instead of ones
 * recorded from a pointless fall.
 */
export const ghostDoesUsefulWork = (
  level: LevelDef,
  ghost: GhostRun
): boolean => {
  const sim = createInitialSimulation(level, [ghost]);
  // Spectator mode: the live player stays inert at spawn so only the ghost acts.
  sim.player.alive = false;
  let sacrificed = false;
  let relayJobDone = false;
  // Let the recording finish (a boss may pause it), then settle briefly.
  const settleClock = ghost.inputs.length + 90;
  for (
    let i = 0;
    i < MAX_RUN_TICKS &&
    sim.status === 'running' &&
    sim.ghostClock < settleClock;
    i += 1
  ) {
    stepSimulation(sim, INPUT_NONE);
    if (
      level.relayJob &&
      sim.tick <= level.relayJob.beforeTick &&
      sim.events.some(
        (ev) =>
          ev === level.relayJob!.event ||
          ev.replace(/^([^:]+):\d+:/, '$1:') === level.relayJob!.event
      )
    ) {
      relayJobDone = true;
    }
    if (
      sim.events.some(
        (ev) =>
          ev.startsWith('clone-shorted:') ||
          ev.startsWith('clone-petrified:') ||
          ev.startsWith('clone-devoured:') ||
          ev.startsWith('tripwire:') ||
          ev.startsWith('rope-cut:')
      )
    ) {
      sacrificed = true;
    }
  }
  if (sim.status !== 'running') return false;
  // Daily 85: the job also leaves these plates held and these gates shut.
  if (
    level.relayJob?.heldAtEnd?.some((id) => !sim.activeSwitches[id]) ||
    level.relayJob?.shutAtEnd?.some((id) => gateLiftById(sim, id) > 0)
  ) {
    return false;
  }
  if (level.relayJob) return relayJobDone;
  const holdsSwitch = Object.values(sim.activeSwitches).some(Boolean);
  const baitsSentinel = sim.sentinels.some((s) => s.distractedByGhost);
  return holdsSwitch || baitsSentinel || sim.keyCollected || sacrificed;
};

export const calculateStars = (
  level: LevelDef,
  attempts: number,
  timeMs: number
): number => {
  if (attempts <= level.parAttempts && timeMs <= level.parTimeMs) {
    return 3;
  }
  if (attempts <= level.parAttempts + 1) {
    return 2;
  }
  return 1;
};
