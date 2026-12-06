import type { SkinId, RelicId, UpgradeId } from './api';
import type { BossDef, BossPlacement } from './bosses';
import type { LagwardenPhaseDef } from './lagwarden';
import type { WraithPhaseDef } from './wraith';
import type { OrreryPhaseDef } from './orrery';
import type { StoneheartPhaseDef } from './stoneheart';
import type { ShacklejawPhaseDef } from './shacklejaw';
import type { GaolerPhaseDef } from './gaoler';
import type { LeechPhaseDef } from './hourglassLeech';
import type { TwinPhaseDef } from './hollowTwin';
import type { BishopPhaseDef } from './graveboundBishop';
import type { MatronPhaseDef } from './mirrorMatron';
import type { ThiefPhaseDef } from './echoThief';
import type { AbbotPhaseDef } from './slowtideAbbot';
import type { CollectorPhaseDef } from './leadenCollector';
import type { BellringerPhaseDef } from './bellringer';
import type { ShepherdPhaseDef } from './lanternShepherd';
import type { JestersPhaseDef } from './jesters';
import type { ChoirPhaseDef } from './stutterChoir';
import type { DuchessPhaseDef } from './phaseDuchess';
import type { QuickhandPhaseDef } from './quickhandRegent';
import type { ReprisePhaseDef } from './wardensReprise';
import type { SeerPhaseDef } from './paradoxSeer';
import type { SovereignFightDef } from './sovereign';
import type { GroundRodDef } from './magnetism';
import type { MagnetPhaseDef } from './magnetPrior';
import type { ConveyorDef, CrusherDef } from './machines';
import type { PendulumDef } from './pendulums';
import type { CurrentDef, RiseDef, TideDef } from './water';
import type { SluiceDef } from './sluices';
// Daily 51: pressure-lock doors (`water.ts`).
import type { PressureLockDef } from './water';
import type { CisternDef, CisternLoadDef, ValveDef } from './cisterns';
import type { RackDef } from './racks';
import type { TimerSwitchDef } from './timers';
import type { CopycatDuelDef } from './copycat';
import type { ReflectionGlyphDef, RiftZoneDef } from './corruption';
import type { EclipseDef } from './eclipse';
import type { LatticeDef } from './lattices';
import type { MirrorDef } from './mirrors';
import type { PrismDef, RayDef, ReceiverDef } from './prisms';
import type { GloomZoneDef, LanternDef } from './gloom';
import type { PortalDef } from './portals';
import type { MoteDef } from './motes';
import type { HoundDef } from './hounds';
import type { ResonanceShrineDef } from './resonance';
import type { PlatformMaterial } from './anchorArrow';
import type { GateDef, PulleyDef } from './pulleys';
import type { CageLiftDef, WinchDef } from './lifts';
import type { DriveGearDef } from './driveGears';
// Daily 56: the drowned engine's flywheel.
import type { FlywheelDef } from './flywheels';
import type { RookDef } from './rooks';
import type { TurretDef } from './turrets';
import type { GateSealDef } from './gateSeals';
import type { FrozenEchoDef } from './frozenEchoes';
import type { BoulderDef } from './boulders';
import type { BindMarkDef } from './bind';
import type { BloomDef } from './blooms';
import type { VentDef } from './vents';
// Daily 90: crown points that tell held from kept.
import type { CrownPointDef } from './crownPoints';
import type { ChainBridgeDef } from './chainBridges';
import type { BombDef, BrazierDef, BreakableDef } from './fire';
import type { ArrowShrineDef, IceBlockDef, IceWallDef } from './ice';
import type {
  ArcNodeDef,
  BraceDef,
  CannonDef,
  ChainKitDef,
  ChainPostDef,
  ChainRingDef,
  CounterweightDef,
  SocketDef,
} from './chain';
import { CAMPAIGN_CHAMBERS } from './campaign';
import { DAILY_CHAMBERS } from './chambers';

export type Point = {
  x: number;
  y: number;
};

export type PlatformDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** `glass`: solid like stone, but cracks under weight and breaks (`glass.ts`). */
  style: 'stone' | 'ledge' | 'bridge' | 'glass';
  controlledBySwitchId?: string;
  behavior?: 'extend' | 'retract';
  /** Gives way shortly after anyone stands on it, then grows back. */
  crumble?: boolean;
  /**
   * Daily 45's stepping stone: a crumble that bears one body. A second body
   * standing on it while it shakes snaps it at once (`simulation.ts`).
   */
  crumbleBearsOne?: boolean;
  /**
   * Glass that holds only some bodies: echo glass holds only your clones
   * (a failed run that falls onto it becomes a step); now glass holds only
   * you. Arrows and crates pass through either.
   */
  solidFor?: 'echoes' | 'runner';
  /**
   * Optional visual skin (e.g. heavy iron portcullis gate). 'glass-case':
   * solid stone that is drawn as clear glass (it never cracks).
   */
  skin?: 'portcullis' | 'glass-case';
  /**
   * What it is made of (`anchorArrow.ts`): Anchor Arrows embed in wood and
   * stone and snap on metal, glass and crystal. Default stone (glass style:
   * glass; a portcullis: metal). `'crystal'` (stage 106): a smooth geode
   * wall; a chain hook clanks off it with a white spark (`chain-smooth`).
   */
  material?: PlatformMaterial;
  /**
   * A glass case holding the chamber's gold fragment (`glass.ts`): weight
   * never cracks it, only a bell's ring breaks it.
   */
  contains?: 'gold';
  /**
   * `false`: a glass pane that's never solid (stage 100's lantern case): no
   * step, and arrows and chains pass it. A bell's ring still breaks it.
   */
  solid?: false;
  /**
   * `'ice'`: an ice floor (`ice.ts`): whoever stands on it slides (speed
   * changes 5 px/s a tick), and crates on it keep their speed.
   */
  surface?: 'ice';
  /**
   * A door held by several switches: switched only while every one is on
   * (keep `controlledBySwitchId` as the first, for wires and colour).
   */
  controlledBySwitchIds?: string[];
  /**
   * A rounded top (a bloom's bud, `blooms.ts`): nothing lands on it; a body
   * that drops onto it slides off to the nearer side.
   */
  rounded?: boolean;
  /**
   * Stage 136: an arrow slit (`lattices.ts`): arrows and chain hooks pass
   * a gate's `y < y' < y + h` band (under 38 px), or a floor slab's
   * `x < x' < x + w` band (under 28 px), as if it were two pieces; every
   * body still meets the platform whole. `arrowsOnly`: hooks clank off it.
   */
  slit?: ({ y: number; h: number } | { x: number; w: number }) & {
    arrowsOnly?: boolean;
  };
  /**
   * A ledge's one-way rule (`style: 'ledge'` only). `'up'` or unset: the
   * classic ledge (rise through it, stand on it). `'down'`: a grate, the
   * opposite (`grates.ts`, stage 144): bodies drop through it, nobody
   * stands on it, and its underside stops anyone rising.
   */
  oneWay?: 'up' | 'down';
};

export type SwitchDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  color: 'amber' | 'cyan' | 'magenta';
  label: string;
  wirePoints: Point[];
  /** Bodies needed on the plate at once (you, clones, statues, crates). Default 1. */
  weight?: number;
  /**
   * Which enemies weigh it (`enemyChain.ts`). Default: any tick mite on it,
   * and a sentinel asleep or tethered on it. 'restrained': only a stunned or
   * tethered enemy (a patrolling mite just walks over it). 'none': no enemy.
   * 'fed': only a sentinel dozing after it ate an echo (`vault.ts`).
   * 'tethered' (daily 63): only an enemy a tied chain holds (a stunned
   * mite doesn't count, so an arrow can't stand in for the tether).
   */
  enemyWeight?: 'restrained' | 'none' | 'fed' | 'tethered';
  /**
   * A bellows pedal (`fire.ts` braziers): only a body standing on it works
   * it (you, echoes, statues, enemies), not one jumping past. Crates,
   * barrels and counterweights resting on it don't.
   */
  bellows?: boolean;
  /**
   * A press plate under a crusher (stage 61, `strains.ts`): only stone
   * holds it down (a statue, a stalled echo, an iron or stone crate).
   */
  stoneOnly?: boolean;
  /**
   * A tether plate (stage 76, `feralTether.ts`): you and clean echoes don't
   * weigh it, nor does a feral running loose. Only a restrained beast does
   * (a feral echo tethered to a post or stunned), and crates.
   */
  tetherPlate?: boolean;
  /**
   * A block plate (stage 112): only crates and ice blocks weigh it, never a
   * body. `'bound'`: a brake plate, weighed only by a block a tied chain or
   * a bind holds (`bind.ts`). Pair it with `enemyWeight: 'none'` where
   * enemies roam. Daily 71's `'resting'`: a gauge plate, weighed only by a
   * block at rest on it (one sliding across never lights it).
   */
  blocksOnly?: boolean | 'bound' | 'resting';
  /**
   * A feral plate (stage 115's pen): you and clean echoes don't weigh it;
   * only feral echoes do (crates as usual). Pair it with
   * `enemyWeight: 'none'` where enemies roam.
   */
  feralOnly?: boolean;
  /**
   * A loop plate (daily 30's metronome): only echoes under the Loop strain
   * weigh it (crates as usual). Pair it with `enemyWeight: 'none'` where
   * enemies roam.
   */
  loopOnly?: boolean;
  /**
   * A mirror plate (daily 35): only echoes under the Mirror strain weigh it
   * (crates as usual). Pair it with `enemyWeight: 'none'` where enemies
   * roam.
   */
  mirrorOnly?: boolean;
  /**
   * Daily 67: a clean plate. You and uncorrupted echoes weigh it; an echo
   * under any strain (Mirror, Loop, Feral, Stall) doesn't (crates as usual).
   */
  cleanOnly?: boolean;
  /**
   * Daily 69: the Mirror Matron's glass partners weigh it too, one body
   * each (`ballPartners`, `mirrorMatron.ts`). Bodies still weigh it.
   */
  acceptsReflections?: boolean;
  /**
   * Daily 80: a ceiling plate, facing down under stone whose underside is
   * at `y`. No body can stand on it: only a crate pressed up against it
   * (fallen up under the Bellringer's Upfall) holds it.
   */
  ceiling?: boolean;
};

export type LaserDef = {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Held switches that cut the beam. With none, only a short circuit stops it. */
  controlledBySwitchIds: string[];
  /** Inverted: the beam is on only while its switches are on (stage 73's lever). */
  onWhileHeld?: boolean;
  /** The beam cycles on and off by itself (world ticks). */
  pulse?: { onTicks: number; offTicks: number; offsetTicks?: number };
  /**
   * Daily 44's metronome beam: dark only while a boss holds the echoes
   * still (his opening hold and every time-stop, `clonesFrozenAt`), so no
   * echo can ever walk through it.
   */
  offWhileClonesFrozen?: boolean;
  /**
   * Folds through mirrors (`mirrors.ts`): traced from (x1, y1) toward
   * (x2, y2), turning at each mirror until stone absorbs it.
   */
  reflect?: boolean;
  /**
   * A ray (`prisms.ts`): traced each tick from (x, y) along `angle`
   * (degrees clockwise from east), turning at every prism it meets. Write
   * it with `rayLaser(...)`.
   */
  ray?: RayDef;
};

export type SpikeStripDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  orientation: 'up' | 'down';
};

export type CrateDef = {
  id: string;
  x: number;
  y: number;
  size: number;
  /** Hangs on a rope from this anchor until an arrow cuts it. */
  hangFrom?: Point;
  /**
   * A rope that bends over pulleys: points from the crate's top centre to
   * its anchor. An arrow crossing any stretch of it cuts it. (Use this or
   * `hangFrom`.) A hanging crate is solid and can be stood on; it can't be
   * pushed while it hangs, and whoever stands on it falls with it.
   */
  rope?: Point[];
  /**
   * Wood (default) is Light to a chain (weight 1). Iron is Medium (2) and
   * stone Heavy (4): one body can't shove either (it stops you like a wall),
   * only chains of enough summed strength move them, or two bodies pushing
   * an iron one together (`ironCrates.ts`).
   */
  material?: 'wood' | 'iron' | 'stone';
  /** Bolted to the floor: it never moves (Fixed to a chain, never shoved). */
  fixed?: boolean;
  /** Optional crate skin (e.g. cast-iron bell weight in stage 45). */
  skin?: 'bell-weight';
};

/** A hanging crate's rope as a polyline (crate end first), or null. */
export const crateRope = (
  def: CrateDef,
  crate: { x: number; y: number; size: number }
): Point[] | null => {
  const top = { x: crate.x + crate.size / 2, y: crate.y };
  if (def.rope && def.rope.length >= 2) return [top, ...def.rope.slice(1)];
  if (def.hangFrom) return [top, def.hangFrom];
  return null;
};

export type SentinelDef = {
  id: string;
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
  radius: number;
  /** Drawn as a chained gear hound instead of the spiked sentinel. */
  look?: 'gear-hound';
  /**
   * Follows you onto passes above its lane: after a growl it leaps onto a
   * surface up to `up` px higher and `across` px away where it sees someone
   * standing, never past its patrol band (gear hounds: 120 / 200). Without
   * it, it keeps to its lane.
   */
  leap?: { up: number; across: number };
  /**
   * A gear hound's sight cone, growl and charge (`hounds.ts`, stage 78): it
   * moves by `stepHound` instead of the sentinel's chase. Build one with
   * `gearHound()`.
   */
  hound?: HoundDef;
};

export type KeyDef = {
  id: string;
  x: number;
  y: number;
  /** Hidden until this crusher flattens this crate (`machines.ts`). */
  forgedBy?: { crateId: string; crusherId: string };
  /** Hangs on a rope from this anchor until an arrow cuts it (`vault.ts`). */
  hangFrom?: Point;
  /**
   * Stage 144: it counts only while whoever took it lives. A carrier who
   * dies loses it: it flies back to (x, y), uncollected (`keyReturn.ts`).
   */
  returnsIfCarrierDies?: boolean;
  /**
   * Daily 53: once a beacon that requires the key lights, the segments
   * after it start with the key in your hand (`keyReturn.ts`).
   */
  carried?: boolean;
};

/**
 * One shard of a split chrono-key (`keyParts.ts`, stage 85): any actor who
 * touches it collects it for everyone, like the key.
 */
export type KeyPartDef = {
  id: string;
  /** Its centre. */
  x: number;
  y: number;
  /** A crate (e.g. a hanging cage) it rides: it falls and sinks with it. */
  attachedTo?: string;
};

/**
 * An ankle-height wire between two posts. A body walking through it fires
 * its traps; jumping over it doesn't.
 */
export type TripwireDef = {
  id: string;
  x1: number;
  x2: number;
  /** Height of the wire (usually the floor's top minus 10). */
  y: number;
  trapIds: string[];
};

/** A gargoyle that fires an arrow from its mouth at (x, y) when tripped. */
export type ArrowTrapDef = {
  id: string;
  x: number;
  y: number;
  dir: 1 | -1;
  /** px/s, default 420. */
  speed?: number;
  /** Its arrows light bullseyes as a bow arrow does (stage 65's notes). */
  hitsTargets?: boolean;
};

/** A wooden panel: arrows that hit it stick out as one-way steps. */
export type PanelDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** How long a stuck arrow stays before it drops out (default 300). */
  stuckTicks?: number;
  /**
   * Daily 37's ironwood: only an arrow that has flown at least this far
   * (px) bites deep enough to hold; a closer one snaps on it.
   */
  minFlight?: number;
};

/**
 * A bridge standing upright on its hinge, held by a rope from its top to an
 * anchor. When an arrow cuts the rope it falls flat across the gap toward
 * `side` and stays down.
 */
export type DrawbridgeDef = {
  id: string;
  hingeX: number;
  /** Top of the deck once it's down (flush with the floors it joins). */
  y: number;
  length: number;
  side: 1 | -1;
  anchor: Point;
};

/** A sanctum bell's body: small 40 × 48, large 80 × 96 (`bells.ts`). */
export type BellSize = 'small' | 'large';

/** A bell: any arrow that hits it rings it. Its peal purifies corrupted
 * echoes and dissolves counterfeits within `radius`. */
export type BellDef = {
  id: string;
  /** The body's centre. */
  x: number;
  y: number;
  radius: number;
  /**
   * A sanctum bell (`bells.ts`, built with `sanctumBell`): also rung by a
   * chain yank, a passing chime bat or a body jumping into it; its pulse
   * stuns enemies and breaks glass too. Unset: the older arrow-only chime.
   */
  size?: BellSize;
  /** Any ring of it fails the attempt (stage 101's Silent Bell). */
  failOnRing?: boolean;
};

/**
 * A bullseye: an arrow lights it for `ticks` (a timer target), or for good
 * (a latch). While lit it holds its id like a pressed plate, so doors and
 * shutters can be wired to it.
 */
export type TargetDef = {
  id: string;
  x: number;
  y: number;
  ticks: number;
  latch?: boolean;
  /**
   * The way its face points: only an arrow flying straight into it lights
   * it ('down': hung in a ceiling, lit by an arrow flying up). Any other
   * arrow snaps on the board. Default: any arrow (`mirrors.ts`).
   */
  facing?: 'up' | 'down' | 'left' | 'right';
};

/**
 * A haste field: an actor (you or an echo) whose centre is inside runs on a
 * faster clock, 1.5× unless `boost` (`fields.ts`): more steps a tick on the
 * same input, so it runs, falls, reels and draws faster on the same jump
 * arcs. Enemies, timers and arrows in flight keep the world's clock.
 */
export type HasteFieldDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** The clock scale, 1–3 (default 1.5). */
  boost?: number;
  /**
   * Running only while this switch (plate, lever, target) is on. A field
   * that was off when an echo was recorded and is on as it replays runs
   * that echo ahead of its memory, so it drifts (and snags in rift-touched
   * chambers).
   */
  switchId?: string;
};

/**
 * A drifting rift wake: a carriage of static that slides along its rail
 * between the centres `fromX` and `toX`, resting `dwellTicks` at each end.
 * A clean echo it touches is corrupted with its strain. A crate in its path
 * halts it, and it smothers for good.
 */
export type RiftFieldDef = {
  id: string;
  strain: 'stall' | 'feral';
  /** Top of the carriage. */
  y: number;
  width: number;
  height: number;
  fromX: number;
  toX: number;
  /** px/s */
  speed: number;
  dwellTicks: number;
};

/** A tick mite walking a floor whose top is `y`, its centre at `x` (see `mites.ts`). */
export type MiteDef = {
  id: string;
  x: number;
  y: number;
  dir?: 1 | -1;
  /** Carries this chamber's Gold Fragment: stuns or tethers drop/award it. */
  gilded?: boolean;
};

/** Optional Gold Fragment secret pickup inside a chamber (`vault.ts` / `simulation.ts`). */
export type GoldFragmentDef = {
  id?: string;
  region?: number;
  x: number;
  y: number;
  radius?: number;
  /** Hangs on a rope from this anchor until an arrow or hot chain cuts it. */
  hangFrom?: Point;
  /** Rides a moving platform (`movers`) by its id. */
  moverId?: string;
  /** Carried on the back of a gilded tick mite (`mites`). */
  carriedByMiteId?: string;
  /** Hidden inside a breakable wall until shattered open. */
  insideBreakableId?: string;
  /** Hidden inside a wooden crate until crushed open by a crusher. */
  insideCrateId?: string;
};

/**
 * Stage 100's Memory Echo: a recording the chamber locks into clone slot 1
 * (`withLockedSlots` in `simulation.ts`). Run-length inputs, [mask, ticks].
 */
export type MemoryEchoDef = {
  /** Where the recording comes from, e.g. 'preset:clocktower-tutorial'. */
  from: string;
  /** Its HUD and role name ('First Echo'). */
  label: string;
  inputs: Array<[number, number]>;
};

/** In-chamber Spirit Ink cache (25 ink by default), granted once on escape. */
export type InkCacheDef = {
  id: string;
  x: number;
  y: number;
  amount: number;
};

/** Narrative shrine inside a chamber (e.g. stage 6 second-slot awakening). */
export type SlotShrineDef = {
  id?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  grantsSlots: number;
  label?: string;
};

/** Vault lock requirement (region Gold Fragments needed to enter). */
export type VaultUnlockDef = {
  region: number;
  goldFragments: number;
};

/**
 * A spring pad, flush with the floor (its top is `y`, 40 px wide unless set).
 * Any runner, echo or crate whose centre is over it (±4 px) and stands on it
 * is launched straight up at 780 px/s × `power` (≈ 265 px apex at power 1).
 */
export type SpringDef = {
  id: string;
  x: number;
  y: number;
  width?: number;
  power?: number;
};

/**
 * A chime bat: flies a sine wave between `minX` and `maxX` (2 px a tick,
 * ±40 px every 1.5 s) around height `y`, starting at `startX` heading `dir`;
 * `phaseDeg` shifts its bob. Contact kills you and shoots an echo dead. A
 * Stun Arrow drops it onto the first platform below as a 28 × 20 step for
 * 3 s, then it rises back onto its path over 1 s.
 */
export type BatDef = {
  id: string;
  minX: number;
  maxX: number;
  y: number;
  startX: number;
  dir?: 1 | -1;
  phaseDeg?: number;
  /**
   * Swoops (`bats.ts`): dives at anyone in the air inside its zone (its span
   * ± `margin` 24, from `above` 120 over its line to `below` 200 under it)
   * after a 12-tick wing flare, then climbs back. Off unless set.
   */
  swoop?: true | { margin?: number; above?: number; below?: number };
  /**
   * Daily 59: a chain hook flies straight past it (it's no chain target),
   * so nobody leashes or dazes it: only a Stun Arrow stops it.
   */
  hookProof?: boolean;
};

/**
 * A moving gear platform (solid like stone, so arrows snap on it; whoever
 * stands on it rides it). Its centre:
 * - `orbit`: circles `center` at `radius`, staying level, one turn every
 *   `periodTicks`; `phaseDeg` is the start angle (0 = east, y down) and
 *   `dir` 1 turns clockwise on screen, -1 anticlockwise.
 * - `pingpong`: runs back and forth along `path` at `speed` px/s.
 * - `onSwitch`: advances along `path` at `speed` px/s while `switchId` is
 *   on, holds at the end, and runs back home when it's off
 *   (`switchMovers.ts`; its progress is run state, not a clock).
 */
export type MoverDef = {
  id: string;
  width: number;
  height: number;
  mode: 'orbit' | 'pingpong' | 'onSwitch';
  /**
   * `onSwitch`: the plate, lever or bullseye that drives it. `pingpong`: its
   * power (a socket, any circuit): a powered lift runs its round only while
   * this is on and stops where it is when it drops (`belfry.ts`).
   */
  switchId?: string;
  center?: Point;
  radius?: number;
  periodTicks?: number;
  phaseDeg?: number;
  dir?: 1 | -1;
  path?: Point[];
  speed?: number;
  /**
   * Pingpong only: rests this long at each end of its path, and starts at
   * this tick (sitting at its first point until then, pausing there first).
   */
  pauseTicks?: number;
  startTick?: number;
  /** A cart: crates resting on its deck ride along (`machines.ts`). */
  carriesCrates?: boolean;
  /**
   * Stage 136: a moon-lattice disc (`lattices.ts`): only arrows meet its
   * box (they snap on metal); bodies, chains and beams pass through it.
   */
  solidTo?: readonly 'arrows'[];
  /** The lattice (`LevelDef.lattices`) this disc belongs to. */
  lattice?: string;
};

/**
 * A floor lever. `state` names the direction of travel that flips it next
 * (its handle leans the other way, toward whoever will push it). A body
 * entering its 24 × 40 zone (centred on x, standing on y) while moving that
 * way knocks it over; standing in it doesn't flip it again, and a body that
 * clears it in the air never touches it. Its circuit (`activeSwitches[id]`)
 * is on while it is armed right, so two passes the opposite way cancel.
 */
export type LeverDef = {
  id: string;
  x: number;
  y: number;
  state: 'right' | 'left';
  /** What it drives (drawn as wires; the circuit is its id). */
  targets?: string[];
};

/** A lift: rises to `topY` while its plate is held and sinks back when released. */
export type LiftDef = {
  id: string;
  x: number;
  width: number;
  bottomY: number;
  topY: number;
  /** px/s */
  speed: number;
  switchId: string;
};

/**
 * A clarity lamp. Its cone points from (x, y) at an aim point that sweeps
 * back and forth between `fromX` and `toX` on the line `aimY`. A corrupted
 * echo inside the lit cone for 30 ticks is purified. The cone is a ratio
 * (half-width / distance), so the test needs no trigonometry and replays
 * identically on every JavaScript engine. Without `sweep` it points straight
 * down (`coneLamp` in `corruption.ts` builds one from a floor width).
 */
export type LampDef = {
  id: string;
  x: number;
  y: number;
  length: number;
  halfWidthRatio: number;
  aimY: number;
  sweep?: { fromX: number; toX: number; periodTicks: number };
  /**
   * The angle form (stage 86, `sweepLamp` in `corruption.ts`): the cone
   * turns about (x, y) from `fromDeg` to `toDeg` and back (0° = right,
   * 90° = straight down), a triangle wave over `periodTicks`. It wins over
   * `sweep`; `cone` is what the builder was given (length, half-angle).
   */
  arc?: { fromDeg: number; toDeg: number; periodTicks: number };
  cone?: { lengthPx: number; halfAngleDeg: number };
  /** Lit only while this timer target is lit (always lit without one). */
  targetId?: string;
  /** Lit only while this plate, lever or bullseye circuit is on. */
  switchId?: string;
  /** With `switchId`: dark while it's on, lit while it's off. */
  offWhileHeld?: boolean;
};

/** Water. Time-sand kills the runner and shatters echoes. */
export type WaterDef = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /**
   * Time-sand kills on touch. Electric water (`electricWater.ts`) swims
   * like any water, but kills on touch while its `chargedBy` node is live.
   */
  lethal?: 'timesand' | 'electric';
  /** Electric water: the arc node that charges it (always live without). */
  chargedBy?: string;
  /**
   * Daily 56: electric water is live only while its surface is at or
   * above its `chargedBy` node (y ≤ the node's y): it must cover the node.
   */
  nodeLine?: boolean;
  /**
   * Daily 52: electric water that, while live, destroys a Medium enemy (a
   * gear hound or sentinel) touching it instead of putting it to sleep
   * (`electricWater.ts`).
   */
  killsMedium?: boolean;
  /** The surface follows a tide (`water.ts`); y is its high water. */
  tide?: TideDef;
  /** The surface at the start (default y, full). Sluices: their first level. */
  startY?: number;
  /**
   * Stage 88: a slow pool. Echoes inside run their recording at this rate
   * (0.5: one tick in two); the runner is immune (`slowField.ts`).
   */
  slow?: number;
  /** A film you wade through: no swim physics for anyone (`water.ts`). */
  shallow?: boolean;
  /**
   * Stage 92: the surface climbs steadily from `startY` (default: the bed,
   * dry) once the segment's clock reaches `rise.startTick` (`water.ts`).
   */
  rise?: RiseDef;
  /** The segment(s) this volume is wet in; dry in every other one. */
  segment?: number | number[];
  /**
   * Daily 53: electric water that is live only once its surface has risen
   * to this y (y ≤ it), where a storm cable's tip dips into it
   * (`electricWater.ts`). Below it the water is plain water.
   */
  liveFromY?: number;
};

/** One phase of a multi-phase chamber: a fresh two-clone puzzle of its own. */
export type SegmentDef = {
  id: string;
  /** Shown on the segment's title card and the HUD. */
  title?: string;
  spawn: Point;
  maxClones: number;
  /** Its own backdrop (else the chamber's). */
  backdrop?: { key: string; url: string };
  /**
   * A beacon: reaching it commits this segment (beacon stages). Without
   * one the segment ends the chamber's own way (the exit, or a boss).
   */
  beacon?: Point;
  /**
   * Daily 39's timed beacons: the segment's sand runs out after this many
   * ticks. Reach the beacon (or the exit) inside it; at the budget the run
   * fails (`'sundial'`). Without it a segment has no clock.
   */
  budgetTicks?: number;
  /**
   * Daily 88: a Sundial Beacon that reads the sun: it can't commit on a dark
   * eclipse tick (its gnomon casts no shadow). Without an eclipse, no effect.
   */
  requiresLight?: boolean;
  /**
   * The beacon lights only while these plates are held (and the key is
   * taken); its segment can't end at the exit door (`vault.ts`).
   */
  requires?: {
    switchIds?: string[];
    key?: boolean;
    /** Key parts it needs held (`keyParts.ts`); later segments keep them. */
    keyParts?: string[];
    /** Gate seals it needs broken (`gateSeals.ts`); later segments keep them. */
    seals?: string[];
    /**
     * Daily 90: crown points (`LevelDef.crownPoints`) it needs *kept*, held
     * by the world alone (`crownPoints.ts`); later segments keep them.
     */
    kept?: string[];
  };
};

/** Arrows each actor (you and every clone) spawns with. */
export type QuiverDef = {
  stun: number;
  resonance: number;
  /** Anchor Arrows (stage 83, `anchorArrow.ts`): never recovered or refilled. */
  anchor?: number;
  /** Heavy Arrows (stage 111, `heavyArrow.ts`); an altar can grant more. */
  heavy?: number;
  /**
   * Whether spent arrows come back as pickups (default true). A chamber that
   * counts arrows (every shot is a body's job) turns it off.
   */
  recover?: boolean;
  /**
   * Stage 145's cap (`quiverCap.ts`): each actor holds at most this many
   * arrows at once (spawning with exactly that many), of any kind it owns
   * (count > 0 above), picked with SWAP. Firing spends one.
   */
  total?: number;
  /** The cap's type rule: SWAP picks among the owned kinds (the only form). */
  types?: 'any-owned';
};

export type ExitDoorDef = {
  x: number;
  y: number;
  width: number;
  height: number;
  requiredSwitchIds: string[];
  requiresKey: boolean;
  /**
   * Sentinels that must be out of play (dragged off their floor: falling or
   * gone, `sentinelOffLane`) before the exit opens. Dozing doesn't count.
   */
  requiredSentinelGoneIds?: string[];
  /** Key parts that must be held before it opens (`keyParts.ts`). */
  requiresKeyParts?: number;
};

export type LevelDef = {
  id: string;
  dayLabel: string;
  title: string;
  subtitle: string;
  bgKey: string;
  bgAssetUrl: string;
  maxClones: number;
  /**
   * Daily 57 (Week 9, Scarcity): this many clone slots shown sealed in brass
   * after the open ones. Display only: `maxClones` still counts the open.
   */
  sealedSlots?: number;
  parAttempts: number;
  parTimeMs: number;
  parMoves: number;
  /** The relic a first clear unlocks (some chambers give none). */
  rewardRelicId?: RelicId;
  rewardSkinId?: SkinId;
  spawn: Point;
  platforms: PlatformDef[];
  switches: SwitchDef[];
  lasers: LaserDef[];
  spikes: SpikeStripDef[];
  crates: CrateDef[];
  sentinels: SentinelDef[];
  key: KeyDef | null;
  /** A chrono-key split into parts (`keyParts.ts`, stage 85). */
  keyParts?: KeyPartDef[];
  exit: ExitDoorDef;
  hints: string[];
  /** Boss chambers: who looms over the level and bends how clones replay. */
  boss?: BossPlacement;
  /** Clone powers or hazards this chamber introduces (briefing cards). */
  teaches?: MechanicId[];
  /** World width: chambers wider than one screen (960) scroll. */
  width?: number;
  tripwires?: TripwireDef[];
  arrowTraps?: ArrowTrapDef[];
  panels?: PanelDef[];
  drawbridges?: DrawbridgeDef[];
  /** World height: chambers taller than one screen (540) scroll vertically. */
  height?: number;
  /** Multi-phase chambers: each phase is committed separately (stage 150). */
  segments?: SegmentDef[];
  /** The Meridian Bow, when this chamber hands it out. */
  quiver?: QuiverDef;
  bells?: BellDef[];
  targets?: TargetDef[];
  lamps?: LampDef[];
  water?: WaterDef[];
  /** Currents push whatever swims inside them (`water.ts`). */
  currents?: CurrentDef[];
  /** Sluices: chain, lever or switch driven water levels (`sluices.ts`). */
  sluices?: SluiceDef[];
  /** Daily 56: engine flywheels turned by a sluice's flow (`flywheels.ts`). */
  flywheels?: FlywheelDef[];
  /**
   * Daily 51: pressure locks, circuits on while two volumes' surfaces match
   * (`water.ts`); a `retract` door wired to one opens only then.
   */
  pressureLocks?: PressureLockDef[];
  /** Linked cisterns: water volumes that hold a load or don't (`cisterns.ts`). */
  cisterns?: CisternDef[];
  /** Cistern loads, clean or live, and where each starts (`cisterns.ts`). */
  loads?: CisternLoadDef[];
  /** Valves: a lever flip moves a load between two cisterns (`cisterns.ts`). */
  valves?: ValveDef[];
  hasteFields?: HasteFieldDef[];
  rifts?: RiftFieldDef[];
  /** Rift fields of static, with nodes and exposure rings (`corruption.ts`). */
  riftFields?: RiftZoneDef[];
  /** Reflection glyphs: display-only marks of a mirrored hall (daily 31). */
  reflectionGlyphs?: ReflectionGlyphDef[];
  /** Stage 135: the eclipse cycle: dark doubles exposure, lamps go out. */
  eclipse?: EclipseDef;
  /** Mirror reflectors: turn arrows and lasers 90° (`mirrors.ts`). */
  mirrors?: MirrorDef[];
  /** Crystal prisms that re-aim ray lasers (`prisms.ts`). */
  prisms?: PrismDef[];
  /** Beam receivers: held switches while a ray lights them (`prisms.ts`). */
  receivers?: ReceiverDef[];
  /** Gloom zones: hazards and enemies show only near a light (`gloom.ts`). */
  gloom?: GloomZoneDef[];
  /** Lantern crystals: an arrow lights one for 6 s (`gloom.ts`). */
  lanterns?: LanternDef[];
  /** Portal ring pairs: bodies and arrows pass through (`portals.ts`). */
  portals?: PortalDef[];
  /**
   * Rift-touched: paradox snags are live. An echo held more than 48 px off
   * its recorded path for 60 ticks stalls (`strains.ts`). The campaign sets
   * it from stage 61 (The Snag teaches it); 59 and 60 teach static and
   * lamps first, though the progression doc counts corruption from 59.
   * Later chambers leave it off only with a note saying why: a snag would
   * stall an echo the route needs (72, 79, 131, 144), a boss's own rules
   * move the echoes (66, 73, 146, 150), or a strain lesson keeps its one
   * corruption in view while no echo drifts anyway (64, 70, 78, 106, 115).
   */
  corruption?: boolean;
  /**
   * Daily 86: paradox snags re-record each echo behind the echoes that
   * replayed while it was recorded (`GhostRun.recordedWith`), not merely
   * the slots before it. When a full set of slots pushes its oldest echo
   * out, the echo it was recorded behind is gone, but its promises stand:
   * the newer echoes must keep them, or the older one drifts and snags.
   * The scripted solver pushes the oldest echo out the same way.
   */
  recordedLineups?: boolean;
  /** Rift motes: drifting knots of static that break an echo (`motes.ts`). */
  motes?: MoteDef[];
  lifts?: LiftDef[];
  levers?: LeverDef[];
  movers?: MoverDef[];
  /** Stage 136: moon lattices' firing lines (stand to lock, `lattices.ts`). */
  lattices?: LatticeDef[];
  bats?: BatDef[];
  /** Quiver racks: refill each actor's Stun Arrows once (`racks.ts`). */
  racks?: RackDef[];
  springs?: SpringDef[];
  mites?: MiteDef[];
  /** The Gaol Chain this chamber hands out (`chain.ts`); its objects below. */
  chain?: ChainKitDef;
  /** Chalk hook-from marks for binds (drawn only; `bind.ts`). */
  bindMarks?: BindMarkDef[];
  rings?: ChainRingDef[];
  posts?: ChainPostDef[];
  braces?: BraceDef[];
  counterweights?: CounterweightDef[];
  arcNodes?: ArcNodeDef[];
  sockets?: SocketDef[];
  cannons?: CannonDef[];
  /** Belts that carry bodies and crates; crushers (`machines.ts`). */
  conveyors?: ConveyorDef[];
  crushers?: CrusherDef[];
  /** Swinging blades that statues stop (`pendulums.ts`). */
  pendulums?: PendulumDef[];
  /** Pulley wheels and the portcullises they lift (`pulleys.ts`). */
  pulleys?: PulleyDef[];
  gates?: GateDef[];
  /** Counterweight cage lifts and the winch posts that work them (`lifts.ts`). */
  cageLifts?: CageLiftDef[];
  winches?: WinchDef[];
  /** Stage 132: drive gears halted by taut-chain strength (`driveGears.ts`). */
  driveGears?: DriveGearDef[];
  /** Iron rooks: Heavy guards toppled by strength 4 (`rooks.ts`). */
  rooks?: RookDef[];
  /** Bolt turrets: track the nearest body, chain-lockable (`turrets.ts`). */
  turrets?: TurretDef[];
  /**
   * Seal locks on a door (stage 138, `gateSeals.ts`): each latches broken
   * when its input first holds; `'gate-seals'` is on once all are broken.
   */
  gateSeals?: GateSealDef[];
  /**
   * Stage 148: scripted frozen echoes (the Kneeling Keeper): a stone body
   * freed once to play a short recording, then stand (`frozenEchoes.ts`).
   */
  frozenEchoes?: FrozenEchoDef[];
  /** Rolling boulders: released by wires, plates or the clock (`boulders.ts`). */
  boulders?: BoulderDef[];
  /** Ice blocks: Light 40 × 40 crates that slide on ice (`ice.ts`). */
  iceBlocks?: IceBlockDef[];
  /** Cracked ice walls: solid until a Heavy Arrow breaks them (`ice.ts`). */
  iceWalls?: IceWallDef[];
  /** Altars that fill a toucher's quiver once (stage 111's Heavy Arrows). */
  arrowShrines?: ArrowShrineDef[];
  /**
   * Daily 76: enemies on ice skate until something stops them
   * (`skating.ts`): a hound's charge doesn't run down on ice, a Heavy
   * Arrow stuns a hound on ice and throws it past its band, and a toppled
   * rook on ice slides toward the pull (and lies on where it can't stand).
   */
  skatingEnemies?: boolean;
  /** Bloom platforms: open petals, closed buds, snapped by arrows (`blooms.ts`). */
  blooms?: BloomDef[];
  /** Updraft vents: columns of rising air that lift Light things (`vents.ts`). */
  vents?: VentDef[];
  /**
   * Daily 90: crown points, named circuits whose lamps tell held from
   * kept; a beacon can require them kept (`crownPoints.ts`).
   */
  crownPoints?: CrownPointDef[];
  /** Walkable sagging chain spans between rings (`chainBridges.ts`). */
  chainBridges?: ChainBridgeDef[];
  /** Braziers, clock-bomb barrels and breakable walls (`fire.ts`). */
  braziers?: BrazierDef[];
  bombs?: BombDef[];
  breakables?: BreakableDef[];
  /** Hourglass buttons: a press holds a circuit for 5 s (`timers.ts`). */
  timerSwitches?: TimerSwitchDef[];
  /** Stage 150: the Last Echo runs this chamber (`lastEcho.ts`). */
  lastEcho?: boolean;
  /** Stage 8: the Copycat Automaton runs this chamber (`copycat.ts`). */
  copycat?: boolean;
  /**
   * Daily 43: with `copycat`, it copies inputs down a thread instead of
   * chasing a mirror point (`copycat.ts`, `stepCopycatDuel`).
   */
  copycatDuel?: CopycatDuelDef;
  /** Stage 16: the Lagwarden's phases, one per segment (`lagwarden.ts`). */
  lagwarden?: LagwardenPhaseDef[];
  /** Stage 30: the Rewind Wraith's phases, one per segment (`wraith.ts`). */
  wraith?: WraithPhaseDef[];
  /** Stage 23: the Orrery Archer's phases, one per segment (`orrery.ts`). */
  orrery?: OrreryPhaseDef[];
  /** Stage 36: the Stoneheart Knight's phases, one per segment (`stoneheart.ts`). */
  stoneheart?: StoneheartPhaseDef[];
  /** Stage 41: Shacklejaw's phases, one per segment (`shacklejaw.ts`). */
  shacklejaw?: ShacklejawPhaseDef[];
  /** Stage 44: the Ironchain Gaoler's phases, one per segment (`gaoler.ts`). */
  gaoler?: GaolerPhaseDef[];
  /** Stage 58: the Hourglass Leech's phases, one per segment (`hourglassLeech.ts`). */
  leech?: LeechPhaseDef[];
  /** Stage 62: the Hollow Twin's phases, one per segment (`hollowTwin.ts`). */
  hollowTwin?: TwinPhaseDef[];
  /** Stage 66: the Gravebound Bishop's phases, one per segment (`graveboundBishop.ts`). */
  bishop?: BishopPhaseDef[];
  /** Stage 73: the Mirror Matron's phases, one per segment (`mirrorMatron.ts`). */
  matron?: MatronPhaseDef[];
  /** Stage 80: the Echo Thief's phases, one per segment (`echoThief.ts`). */
  echoThief?: ThiefPhaseDef[];
  /** Stage 88: the Slowtide Abbot's phases, one per segment (`slowtideAbbot.ts`). */
  abbot?: AbbotPhaseDef[];
  /** Stage 95: the Leaden Collector's phases, one per segment (`leadenCollector.ts`). */
  collector?: CollectorPhaseDef[];
  /** Stage 102: the Bellringer of Reversal's phases, one per segment (`bellringer.ts`). */
  bellringer?: BellringerPhaseDef[];
  /** Stage 110: the Lantern Shepherd's phases, one per segment (`lanternShepherd.ts`). */
  shepherd?: ShepherdPhaseDef[];
  /** Stage 114: the Twinswap Jesters' phases, one per segment (`jesters.ts`). */
  jesters?: JestersPhaseDef[];
  /** Stage 118: the Stutter Choir's verses, one per segment (`stutterChoir.ts`). */
  choir?: ChoirPhaseDef[];
  /** Stage 126: the Phase Duchess's phases, one per segment (`phaseDuchess.ts`). */
  duchess?: DuchessPhaseDef[];
  /** Stage 134: the Quickhand Regent's phases, one per segment (`quickhandRegent.ts`). */
  quickhand?: QuickhandPhaseDef[];
  /** Stage 146: Wardens' Reprise, one phase per segment (`wardensReprise.ts`). */
  reprise?: ReprisePhaseDef[];
  /** Stage 142: the Paradox Seer's phases, one per segment (`paradoxSeer.ts`). */
  seer?: SeerPhaseDef[];
  /** Stage 149: the Sovereign of Hours' four hours, one per segment (`sovereign.ts`). */
  sovereign?: SovereignFightDef;
  /** Stage 51: the Magnet Prior's phases, one per segment (`magnetPrior.ts`). */
  magnetPrior?: MagnetPhaseDef[];
  /** Copper grounding rods (`magnetism.ts`). */
  groundRods?: GroundRodDef[];
  /** Optional Gold Fragment secret pickup. */
  goldFragment?: GoldFragmentDef;
  /** Hourglass Vault ceiling crack progression overlay (1..6, Stages 52–57). */
  hourglassCrackStage?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Optional in-chamber Spirit Ink caches. */
  inkCaches?: InkCacheDef[];
  /** Optional narrative slot shrine (stage 6). */
  slotShrine?: SlotShrineDef;
  /** Stage 72: the tuning-fork shrine, a story object (`resonance.ts`). */
  resonanceShrine?: ResonanceShrineDef;
  /** Vault region gold-fragment requirement (e.g. stages 29, 50). */
  vaultUnlock?: VaultUnlockDef;
  /** Permanent tool/story upgrade granted on first clear. */
  rewardUpgradeId?: UpgradeId;
  /** Relay ghost requirement (`ghostDoesUsefulWork` / `pickRelayGhost`). */
  relayJob?: {
    event: string;
    beforeTick: number;
    /** Daily 85: these plates are held once its recording ends (+90 settle). */
    heldAtEnd?: string[];
    /** Daily 85: and these portcullises (`gates`) are shut then. */
    shutAtEnd?: string[];
  };
  /**
   * Echo Vault (jumping off an echo at the top of its own jump). Campaign
   * stages 1–58 and the dailies set it false: a rider can jump off a mount
   * only while the mount stands on something, is a statue, or is held still
   * (stalled or frozen). Left unset, today's free vault applies.
   */
  echoVault?: boolean;
  /**
   * Daily challenges: clone slot 1 is today's community relay ghost (the
   * solution's first clone is the bot fallback). Relay days only.
   */
  relay?: boolean;
  /**
   * Stage 100: clone slot 1 is locked to the Memory Echo. The simulation
   * puts it ahead of the submitted clones, so the client, the solver and
   * the server's `verifyRun` replay it alike; it takes one of `maxClones`
   * and players record into the slots after it.
   */
  memoryEcho?: MemoryEchoDef;
  /**
   * Player chambers published before clones became solid and mortal keep
   * the original rules (intangible, unkillable clones) so their stored
   * solutions still replay.
   */
  classicClones?: boolean;
};

/** Clone powers and hazards a chamber can introduce. */
export type MechanicId =
  | 'echo-step'
  | 'clone-stack'
  | 'laser-short'
  | 'statue'
  | 'sentinel-feed'
  | 'heavy-plate'
  | 'crumble'
  | 'glass'
  | 'pulse-laser'
  | 'tripwire'
  | 'arrow-steps'
  | 'counterfeit'
  | 'undertow'
  | 'purifying-echo'
  | 'echo-glass'
  | 'now-glass'
  | 'haste-field'
  | 'rift-wake'
  | 'lift'
  | 'lever'
  | 'echo-scheduling'
  | 'chrono-key'
  | 'crate-push'
  | 'pendulum'
  | 'spring-pad'
  | 'conveyor'
  | 'crusher'
  | 'crusher-jam'
  | 'chain-acquired'
  | 'chain-hook'
  | 'chain-reel'
  | 'chain-lever'
  | 'chain-ring'
  | 'haul'
  | 'hang'
  | 'chain-post'
  | 'tie-off'
  | 'one-chain-per-actor'
  | 'enemy-tether'
  | 'escape-timer'
  | 'chain-enemy-pull'
  | 'enemy-weight'
  | 'stun-then-reel'
  | 'bow'
  | 'quiver-rack'
  | 'chime-bat'
  | 'gear-platform'
  | 'clock-hand'
  | 'pulley'
  | 'counterweight'
  | 'winch-post'
  | 'clock-bomb'
  | 'breakable-wall'
  | 'brazier'
  | 'hot-chain'
  | 'arc-node'
  | 'chain-socket'
  | 'conduction'
  | 'electrified-water'
  | 'chain-swing'
  | 'iron-crate'
  | 'combined-strength'
  | 'brace-plate'
  | 'brass-cannon'
  | 'magnetism'
  | 'grounding-rod'
  | 'timer-switch'
  | 'echo-vault'
  | 'corruption'
  | 'rift-field'
  | 'strain-stall'
  | 'clarity-lamp'
  | 'smother-rift-node'
  | 'resume-late'
  | 'paradox-snag'
  | 'drift-ghost'
  | 'strain-loop'
  | 'recording-drain'
  | 'lurch'
  | 'sucker-muzzle'
  | 'rift-puddle'
  | 'lamplight-burn'
  | 'ankle-pin'
  | 'hunts-echoes'
  | 'rift-mote'
  | 'arrow-on-rift-node'
  | 'strain-feral'
  | 'feral-spread'
  | 'strain-mirror'
  | 'mirror-reflector'
  | 'portal-ring'
  | 'blessed-still'
  | 'censer-pin'
  | 'loop-smoke'
  | 'reflections'
  | 'shard-volley'
  | 'waltz'
  | 'looking-pool'
  | 'resonance-arrow'
  | 'chain-bridge'
  | 'gear-hound'
  | 'hijack'
  | 'water'
  | 'tide'
  | 'buoyancy'
  | 'chain-ii-strength'
  | 'water-current'
  | 'rising-water-escape'
  | 'slow-field'
  | 'sluice-gate'
  | 'anchor-arrow'
  | 'sweeping-lamp'
  | 'drifting-rift-field'
  | 'item-theft'
  | 'feral-beam'
  | 'stutter'
  | 'hymn-order'
  | 'hymn-staff'
  | 'reversal'
  | 'bell'
  | 'iron-rook'
  | 'bolt-turret'
  | 'rolling-boulder'
  | 'bloom-platform'
  | 'updraft-vent'
  | 'gloom'
  | 'lantern-crystal'
  | 'crystal-prism'
  | 'beam-receiver'
  | 'swap'
  | 'coordinated-strike'
  | 'ice-floor'
  | 'ice-block'
  | 'curling'
  | 'heavy-arrow'
  | 'chain-bind'
  | 'quick-release'
  | 'drive-gear'
  | 'phase-layers'
  | 'layer-matched-hits'
  | 'torn-state'
  | 'bell-ring-out'
  | 'arrow-catch'
  | 'lag-hex'
  | 'prophecy'
  | 'broken-prophecy'
  | 'eclipse-cycle'
  | 'the-four-hours'
  | 'multi-boss'
  | 'encore';

export const WORLD_WIDTH = 960;
export const WORLD_HEIGHT = 540;

/** A chamber's world width (one screen unless it scrolls). */
export const levelWidth = (level: LevelDef): number =>
  Math.max(WORLD_WIDTH, level.width ?? WORLD_WIDTH);

/** A chamber's world height (one screen unless it scrolls vertically). */
export const levelHeight = (level: LevelDef): number =>
  Math.max(WORLD_HEIGHT, level.height ?? WORLD_HEIGHT);

/** Where a phase starts (the chamber spawn for ordinary chambers). */
export const segmentSpawn = (level: LevelDef, segment: number): Point =>
  level.segments?.[segment]?.spawn ?? level.spawn;

/** Clone slots in a phase (the chamber's maxClones for ordinary chambers). */
export const segmentMaxClones = (level: LevelDef, segment: number): number =>
  Math.min(
    level.maxClones,
    level.segments?.[segment]?.maxClones ?? level.maxClones
  );

/**
 * The campaign, in play order (`campaign.ts`). It is being rebuilt; with no
 * chambers the game still runs and the chamber picker says so.
 */
export const LEVELS: LevelDef[] = CAMPAIGN_CHAMBERS;

/** The daily challenges, in schedule order (they are not in the campaign). */
export const DAILY_LEVELS: LevelDef[] = DAILY_CHAMBERS;

/** A campaign chamber or daily challenge by id, or null if there is none. */
export const getLevelById = (levelId: string): LevelDef | null =>
  LEVELS.find((lvl) => lvl.id === levelId) ??
  DAILY_LEVELS.find((lvl) => lvl.id === levelId) ??
  null;

/** Every distinct boss that appears somewhere in the campaign. */
export const campaignBosses = (): BossDef[] => {
  const seen = new Map<string, BossDef>();
  for (const lvl of LEVELS) {
    if (lvl.boss) seen.set(lvl.boss.boss.id, lvl.boss.boss);
  }
  // A boss drawn from another's sheet (`artFrom`) needs no download of its own.
  return [...seen.values()].filter((b) => !b.artFrom || !seen.has(b.artFrom));
};
