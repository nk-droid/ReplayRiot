import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type CommunityGhost,
  type GhostRun,
  type InputBitmask,
  type LeaderboardEntry,
  type SegmentRun,
} from './api';
import { isChainWaypoint, runChainWaypoint, type ChainWaypoint } from './chain';
import { CHAMBER_SOLUTIONS } from './chambers';
import { sentinelWaitDone, type SentinelWait } from './enemyChain';
import {
  isIronWaypoint,
  runIronWaypoint,
  type IronWaypoint,
} from './ironCrates';
import { isWaterWaypoint, runWaterWaypoint, type WaterWaypoint } from './water';
import { isVentWaypoint, runVentWaypoint, type VentWaypoint } from './vents';
import { LEVELS, type LevelDef } from './levels';
import { gateLiftById } from './pulleys';
import { normAngle } from './prisms';
import { cageLiftTravel } from './lifts';
import { bombFuse, wallBroken } from './fire';
import { crusherSlamming, crusherTelegraph } from './machines';
import { timerWaitDone, type TimerWait } from './timers';
import { houndWaitDone, type HoundWait } from './hounds';
import { rookWaitDone, type RookWait } from './rooks';
import { boulderWaitDone, type BoulderWait } from './boulders';
import { turretWaitDone, type TurretWait } from './turrets';
import { bloomWaitDone, type BloomWait } from './blooms';
import { batWaitDone, type BatWait } from './bats';
import { leechWaitDone, type LeechWait } from './hourglassLeech';
import { bishopWaitDone, type BishopWait } from './graveboundBishop';
import { matronWaitDone, type MatronWait } from './mirrorMatron';
import { twinWaitDone, type TwinWait } from './hollowTwin';
import { thiefWaitDone, type ThiefWait } from './echoThief';
import { abbotWaitDone, type AbbotWait } from './slowtideAbbot';
import { collectorWaitDone, type CollectorWait } from './leadenCollector';
import { shepherdWaitDone, type ShepherdWait } from './lanternShepherd';
import { jestersWaitDone, type JestersWait } from './jesters';
import { duchessWaitDone, type DuchessWait } from './phaseDuchess';
import { quickhandWaitDone, type QuickhandWait } from './quickhandRegent';
import { sovereignWaitDone, type SovereignWait } from './sovereign';
import { seerWaitDone, type SeerWait } from './paradoxSeer';
import {
  bellringerKeys,
  bellringerWaitDone,
  type BellringerWait,
} from './bellringer';
import { cloneStrainIs } from './corruption';
import { iceStopDistance } from './ice';
import {
  ACTOR_WIDTH,
  beaconCarriedCrates,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
  type Strain,
} from './simulation';

export type WaypointAction =
  | { kind: 'runTo'; x: number; maxTicks?: number; stopOnSwitch?: string }
  | { kind: 'jumpTo'; x: number; holdJumpTicks?: number; maxTicks?: number }
  | { kind: 'wait'; ticks: number }
  | { kind: 'waitForSwitch'; switchId: string; maxTicks?: number }
  /** Idle until the run clock reaches this tick. */
  | { kind: 'waitUntil'; tick: number }
  /** Idle until a laser is on (or off): pulses and short circuits. */
  | { kind: 'waitForLaser'; laserId: string; on: boolean; maxTicks?: number }
  /**
   * Idle until a sentinel is asleep (or awake), at or past `x` heading
   * `dir`, and/or gone off its floor: every condition given (`enemyChain.ts`).
   */
  | ({
      kind: 'waitForSentinel';
      sentinelId: string;
      maxTicks?: number;
    } & SentinelWait)
  /** Idle until a crumbling ledge reaches a phase. */
  | {
      kind: 'waitForCrumble';
      platformId: string;
      phase: 'solid' | 'shaking' | 'gone';
      maxTicks?: number;
    }
  /** Idle until a cracking glass pane reaches a phase (`glass.ts`). */
  | {
      kind: 'waitForGlass';
      platformId: string;
      phase: 'intact' | 'cracked' | 'broken';
      maxTicks?: number;
    }
  /** Idle until a drawbridge is down. */
  | { kind: 'waitForDrawbridge'; id: string; maxTicks?: number }
  /**
   * Idle until a pendulum is halted, or until its blade next turns back at
   * its left or right apex (`leftApex`: it has just started swinging right).
   */
  | {
      kind: 'waitForPendulum';
      id: string;
      until: 'halted' | 'leftApex' | 'rightApex';
      maxTicks?: number;
    }
  /**
   * Idle until a mover's deck centre is within `within` px (default 3) of a
   * point, or of its path's start or end.
   */
  | {
      kind: 'waitForMover';
      moverId: string;
      at: 'start' | 'end' | { x: number; y: number };
      within?: number;
      maxTicks?: number;
    }
  /** Idle until a portcullis is raised at least `open` px (default 40). */
  | { kind: 'waitForGate'; id: string; open?: number; maxTicks?: number }
  /** Idle until crystal prism `id` faces `angle` (`prisms.ts`). */
  | { kind: 'waitForPrism'; id: string; angle: number; maxTicks?: number }
  /** Idle until a counterweight lift's travel is in [min, max] (`lifts.ts`). */
  | {
      kind: 'waitForLift';
      id: string;
      min?: number;
      max?: number;
      maxTicks?: number;
    }
  /** Idle until a crusher reaches the requested phase (`machines.ts`). */
  | {
      kind: 'waitForCrusher';
      id: string;
      phase: 'slam' | 'glow' | 'up' | 'jammed';
      maxTicks?: number;
    }
  /** Idle until a breakable wall is blown down (`fire.ts`). */
  | { kind: 'waitForBreakable'; id: string; maxTicks?: number }
  /**
   * Idle until a clone has this strain ('any': corrupted at all; 'none':
   * clean, e.g. purified) (`corruption.ts`).
   */
  | {
      kind: 'waitForClone';
      clone: number;
      strain: Strain | 'any';
      maxTicks?: number;
    }
  /** Idle until an hourglass button runs (≤ `below` ticks left) or is out. */
  | ({ kind: 'waitForTimer'; maxTicks?: number } & TimerWait)
  /** Idle until a gear hound growls, charges, is dazed, or passes an x. */
  | ({ kind: 'waitForHound'; maxTicks?: number } & HoundWait)
  /** Idle until an iron rook walks, tells, lies, tilts or passes an x. */
  | ({ kind: 'waitForRook'; maxTicks?: number } & RookWait)
  /** Idle until a boulder is released, stopped or past an x (`boulders.ts`). */
  | ({ kind: 'waitForBoulder'; maxTicks?: number } & BoulderWait)
  /** Idle until a bolt turret is awake, stunned, aiming, locked or fires. */
  | ({ kind: 'waitForTurret'; maxTicks?: number } & TurretWait)
  /** Idle until a bloom is open, shut or trembling, or opens or shuts now. */
  | ({ kind: 'waitForBloom'; maxTicks?: number } & BloomWait)
  /**
   * Idle until chime bat `id` is inside the given x / y bounds, flying
   * `dir` (1 east) and/or awake (it can hit): every condition given.
   */
  | ({ kind: 'waitForBat'; maxTicks?: number } & BatWait)
  /**
   * Idle until the Hourglass Leech is in a state: telegraphing, its ring
   * hookable, swollen, exposed, muzzled, staggered, lurching or calm.
   */
  | ({ kind: 'waitForLeech'; maxTicks?: number } & LeechWait)
  /**
   * Idle until the Gravebound Bishop is in a state: telegraphing, his
   * censer resting or hookable, pinned, his face exposed, at an apex.
   */
  | ({ kind: 'waitForBishop'; maxTicks?: number } & BishopWait)
  /**
   * Idle until the Mirror Matron winds up a volley, shows her back face,
   * reels (her damage window), telegraphs or has danced a Waltz, or is calm.
   */
  | ({ kind: 'waitForMatron'; maxTicks?: number } & MatronWait)
  /**
   * Idle until the Hollow Twin is in a mode (hunting, winding up a stomp,
   * flinching, kneeling, pinned, rising) or carries a scorch.
   */
  | ({ kind: 'waitForTwin'; maxTicks?: number } & TwinWait)
  /**
   * Idle until the Echo Thief is in a state: prowling, gloating, his ring
   * hookable, Sack-bound, his face exposed, the sack dropped (its mouth
   * open) or back in his hand, a Bag or Snatch wind-up.
   */
  | ({ kind: 'waitForThief'; maxTicks?: number } & ThiefWait)
  /**
   * Idle until the Slowtide Abbot is in a state: standing in his basin,
   * winding up an Undertow, his hourglass taking a Stun, staggered,
   * bracing, Stranded, his staff ring offered, sinking or emerging.
   */
  | ({ kind: 'waitForAbbot'; maxTicks?: number } & AbbotWait)
  /**
   * Idle until the Leaden Collector is in a state: winding up a cast, an
   * anchor lying, hauled out, his valve taking a Stun, staggered, his
   * valve-wheel ring offered, or wading again.
   */
  | ({ kind: 'waitForCollector'; maxTicks?: number } & CollectorWait)
  /**
   * Idle until the Lantern Shepherd is lit, Kindling, in Darkness, seeking
   * a light or a feral, arrived beside it, Bound, or calling his herd (the
   * telegraph) or the herd is charging.
   */
  | ({ kind: 'waitForShepherd'; maxTicks?: number } & ShepherdWait)
  /**
   * Idle until the Twinswap Jesters' act runs, a mask is exposed, their
   * ankles are offered, they fumble, the heap forms, one points (a trade),
   * they just swapped, or the chandelier is down.
   */
  | ({ kind: 'waitForJesters'; maxTicks?: number } & JestersWait)
  /**
   * Idle until the Phase Duchess is in a layer, a pin is open to a layer,
   * her train ring is offered to a layer, she is torn or rung out, she
   * waltzes, or she has taken a partner.
   */
  | ({ kind: 'waitForDuchess'; maxTicks?: number } & DuchessWait)
  /**
   * Idle until the Quickhand Regent acts, his mainspring is open, he holds
   * an arrow (or a cuff shows), he is tangled, his hands are free, he is
   * dazed, or he is home on his dais.
   */
  | ({ kind: 'waitForRegent'; maxTicks?: number } & QuickhandWait)
  /**
   * Idle until the Sovereign of Hours freezes or thaws echoes, his heart
   * jams, his chest opens, a rewind lands next tick, his staff ring is
   * offered, he is anchored, overheated, or defeated (`sovereign.ts`).
   */
  | ({ kind: 'waitForSovereign'; maxTicks?: number } & SovereignWait)
  /**
   * Idle until the Paradox Seer acts, casts (her tail ring shows), has a
   * prophecy marked, or a dial is open (any, the crown, the heart).
   */
  | ({ kind: 'waitForSeer'; maxTicks?: number } & SeerWait)
  /**
   * Idle until the Bellringer is winding up a ring (shackles offered), the
   * bell is hushed, the crack takes an arrow, he's idle, or defeated.
   */
  | ({ kind: 'waitForBellringer'; maxTicks?: number } & BellringerWait)
  /** Idle until a clock-bomb is lit, or has blown. */
  | {
      kind: 'waitForBomb';
      id: string;
      until: 'lit' | 'blown';
      maxTicks?: number;
    }
  /** Idle until a wooden panel has this many arrows stuck in it. */
  | {
      kind: 'waitForArrowSteps';
      panelId: string;
      count: number;
      maxTicks?: number;
    }
  /** Jump straight up and land. */
  | { kind: 'jump'; holdJumpTicks?: number }
  /** Turn to face a direction (one tick of input). */
  | { kind: 'face'; dir: -1 | 1 }
  /** Hold left or right for a number of ticks (e.g. through a portal ring). */
  | { kind: 'walk'; dir: -1 | 1; ticks: number }
  /** Loose an arrow: level, or 45° up (hold then release). */
  | {
      kind: 'fire';
      up?: boolean;
      arrow?: 'stun' | 'resonance' | 'anchor' | 'heavy';
      /** Daily 89: hold FIRE this long before letting go (45° from 15). */
      holdTicks?: number;
    }
  /**
   * Run toward centre x and, on ice, let go in time to slide to a stop
   * there (`ice.ts`); off ice it is `runTo`. Ends once you've stopped.
   */
  | { kind: 'slideTo'; x: number; maxTicks?: number }
  /** The Gaol Chain: throw, reel, release, tie, pump, wait (`chain.ts`). */
  | ChainWaypoint
  /** Idle until a storm cannon fires, or its bolts are gone (`ironCrates.ts`). */
  | IronWaypoint
  /** Wait for a tide or sluice level, or swim somewhere (`water.ts`). */
  | WaterWaypoint
  /** Ride a vent's draft up to its top (`vents.ts`). */
  | VentWaypoint;

export type LevelSolutionScript = {
  clones: Array<{
    roleLabel?: string;
    actions: WaypointAction[];
  }>;
  finalPlayer: WaypointAction[];
  /**
   * A first try that's thrown away before any clone is recorded (stage 150,
   * phase 3: it comes back as the shade for the rest of the phase).
   */
  discard?: WaypointAction[];
  /** Multi-phase chambers: one script per phase (`clones`/`finalPlayer` unused). */
  segments?: Array<{
    clones: Array<{ roleLabel?: string; actions: WaypointAction[] }>;
    finalPlayer: WaypointAction[];
    discard?: WaypointAction[];
  }>;
};

const MAX_SIM_TICKS = 2400;

const SEED_AUTHORS = [
  '[BOT] Clockwork Echo',
  '[BOT] Sanctum Relay',
  '[BOT] Archive Guide',
  '[BOT] Vault Decoy',
];

/** Idles until the condition holds (or the limit runs out). */
const idleUntil = (
  sim: SimulationState,
  done: () => boolean,
  limit: number,
  stopOnEscape: boolean
): boolean => {
  for (let i = 0; i < limit; i += 1) {
    if (sim.status !== 'running') return false;
    if (done()) return true;
    if (!advanceSim(sim, INPUT_NONE, stopOnEscape)) return false;
  }
  return sim.status === 'running';
};

const advanceSim = (
  sim: SimulationState,
  input: InputBitmask,
  stopOnEscape: boolean
): boolean => {
  if (sim.status !== 'running') return false;
  // Stage 102: under Turnabout the key for a waypoint's way is the other.
  stepSimulation(sim, bellringerKeys(sim, input));
  const nextStatus: string = sim.status;
  if (stopOnEscape && nextStatus === 'escaped') return false;
  return nextStatus === 'running';
};

const executeWaypointActions = (
  sim: SimulationState,
  actions: WaypointAction[],
  stopOnEscape: boolean
): void => {
  for (const action of actions) {
    if (sim.status !== 'running') return;

    if (isChainWaypoint(action)) {
      const going = runChainWaypoint(sim, action, (inp) =>
        advanceSim(sim, inp, stopOnEscape)
      );
      if (!going) return;
      continue;
    }

    if (isWaterWaypoint(action)) {
      const going = runWaterWaypoint(sim, action, (inp) =>
        advanceSim(sim, inp, stopOnEscape)
      );
      if (!going) return;
      continue;
    }

    if (isVentWaypoint(action)) {
      const going = runVentWaypoint(sim, action, (inp) =>
        advanceSim(sim, inp, stopOnEscape)
      );
      if (!going) return;
      continue;
    }

    if (isIronWaypoint(action)) {
      const going = runIronWaypoint(sim, action, (inp) =>
        advanceSim(sim, inp, stopOnEscape)
      );
      if (!going) return;
      continue;
    }

    if (action.kind === 'wait') {
      for (let i = 0; i < action.ticks; i += 1) {
        if (!advanceSim(sim, INPUT_NONE, stopOnEscape)) return;
      }
      continue;
    }

    if (action.kind === 'waitForSwitch') {
      const limit = action.maxTicks ?? 360;
      for (let i = 0; i < limit; i += 1) {
        if (sim.status !== 'running') return;
        if (sim.activeSwitches[action.switchId]) {
          break;
        }
        if (!advanceSim(sim, INPUT_NONE, stopOnEscape)) return;
      }
      continue;
    }

    if (action.kind === 'waitUntil') {
      if (
        !idleUntil(
          sim,
          () => sim.tick >= action.tick,
          MAX_SIM_TICKS,
          stopOnEscape
        )
      ) {
        return;
      }
      continue;
    }

    if (action.kind === 'waitForLaser') {
      const ok = idleUntil(
        sim,
        () => Boolean(sim.activeLasers[action.laserId]) === action.on,
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForSentinel') {
      const ok = idleUntil(
        sim,
        () => sentinelWaitDone(sim, action.sentinelId, action),
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForDrawbridge') {
      const ok = idleUntil(
        sim,
        () => sim.drawbridges[action.id]?.phase === 'down',
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForPendulum') {
      const swingOf = () => sim.pendulums.find((p) => p.id === action.id);
      // Apexes are edges: the blade turning back there after this moment.
      const at = (): boolean => {
        const p = swingOf();
        if (!p) return true;
        if (action.until === 'halted') return p.halted !== '';
        if (p.halted) return false;
        return action.until === 'leftApex'
          ? p.dir > 0 && p.angle < 0
          : p.dir < 0 && p.angle > 0;
      };
      let was = action.until === 'halted' ? false : at();
      const ok = idleUntil(
        sim,
        () => {
          const now = at();
          const edge = now && !was;
          was = now;
          return edge;
        },
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForTimer') {
      const ok = idleUntil(
        sim,
        () => timerWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForBoulder') {
      const ok = idleUntil(
        sim,
        () => boulderWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForRook') {
      const ok = idleUntil(
        sim,
        () => rookWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForTurret') {
      const ok = idleUntil(
        sim,
        () => turretWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForBloom') {
      const ok = idleUntil(
        sim,
        () => bloomWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForBat') {
      const ok = idleUntil(
        sim,
        () => batWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForHound') {
      const ok = idleUntil(
        sim,
        () => houndWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForLeech') {
      const ok = idleUntil(
        sim,
        () => leechWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForTwin') {
      const ok = idleUntil(
        sim,
        () => twinWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForThief') {
      const ok = idleUntil(
        sim,
        () => thiefWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForCollector') {
      const ok = idleUntil(
        sim,
        () => collectorWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForShepherd') {
      const ok = idleUntil(
        sim,
        () => shepherdWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForJesters') {
      const ok = idleUntil(
        sim,
        () => jestersWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForDuchess') {
      const ok = idleUntil(
        sim,
        () => duchessWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForRegent') {
      const ok = idleUntil(
        sim,
        () => quickhandWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForSovereign') {
      const ok = idleUntil(
        sim,
        () => sovereignWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForSeer') {
      const ok = idleUntil(
        sim,
        () => seerWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForBellringer') {
      const ok = idleUntil(
        sim,
        () => bellringerWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForAbbot') {
      const ok = idleUntil(
        sim,
        () => abbotWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForBishop') {
      const ok = idleUntil(
        sim,
        () => bishopWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForMatron') {
      const ok = idleUntil(
        sim,
        () => matronWaitDone(sim, action),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForArrowSteps') {
      const ok = idleUntil(
        sim,
        () =>
          sim.stuckArrows.filter((a) => a.panelId === action.panelId).length >=
          action.count,
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForCrumble') {
      const ok = idleUntil(
        sim,
        () => sim.crumbles[action.platformId]?.phase === action.phase,
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForGlass') {
      const ok = idleUntil(
        sim,
        () => sim.glass[action.platformId]?.phase === action.phase,
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForMover') {
      const def = (sim.level.movers ?? []).find((m) => m.id === action.moverId);
      const path = def?.path ?? [];
      const goal =
        action.at === 'start'
          ? path[0]
          : action.at === 'end'
            ? path[path.length - 1]
            : action.at;
      const near = action.within ?? 3;
      const ok = idleUntil(
        sim,
        () => {
          const p = sim.movers[action.moverId];
          if (!def || !p || !goal) return true;
          return (
            Math.abs(p.x + def.width / 2 - goal.x) <= near &&
            Math.abs(p.y + def.height / 2 - goal.y) <= near
          );
        },
        action.maxTicks ?? 1200,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForLift') {
      const lo = action.min ?? 0;
      const hi = action.max ?? Infinity;
      const ok = idleUntil(
        sim,
        () => {
          const t = cageLiftTravel(sim, action.id);
          return t >= lo - 1e-6 && t <= hi + 1e-6;
        },
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForPrism') {
      const ok = idleUntil(
        sim,
        () => sim.prisms?.angles[action.id] === normAngle(action.angle),
        action.maxTicks ?? 600,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (
      action.kind === 'waitForGate' ||
      action.kind === 'waitForBreakable' ||
      action.kind === 'waitForBomb'
    ) {
      const done = (): boolean => {
        if (action.kind === 'waitForGate') {
          return gateLiftById(sim, action.id) >= (action.open ?? 40);
        }
        if (action.kind === 'waitForBreakable') {
          return wallBroken(sim, action.id);
        }
        const blown = Boolean(sim.fire?.blown[action.id]);
        return action.until === 'blown'
          ? blown
          : blown || bombFuse(sim, action.id) !== null;
      };
      const ok = idleUntil(sim, done, action.maxTicks ?? 900, stopOnEscape);
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForCrusher') {
      const def = (sim.level.crushers ?? []).find((c) => c.id === action.id);
      const ok = idleUntil(
        sim,
        () => {
          if (!def) return true;
          const stroke = sim.crusherStrokes?.[def.id];
          const jammed = Boolean(sim.jammedCrushers?.[def.id]);
          const slam = !jammed && crusherSlamming(def, sim.tick, stroke);
          const glow =
            !jammed && !slam && crusherTelegraph(def, sim.tick, stroke);
          if (action.phase === 'jammed') return jammed;
          if (action.phase === 'slam') return slam;
          if (action.phase === 'glow') return glow;
          return !jammed && !slam && !glow;
        },
        action.maxTicks ?? 360,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'waitForClone') {
      const ok = idleUntil(
        sim,
        () => cloneStrainIs(sim, action.clone, action.strain),
        action.maxTicks ?? 900,
        stopOnEscape
      );
      if (!ok) return;
      continue;
    }

    if (action.kind === 'jump') {
      const hold = action.holdJumpTicks ?? 18;
      let left = false;
      for (let i = 0; i < 180; i += 1) {
        if (sim.status !== 'running') return;
        if (left && sim.player.onGround) break;
        if (!sim.player.onGround) left = true;
        const inp = i < hold ? INPUT_JUMP : INPUT_NONE;
        if (!advanceSim(sim, inp, stopOnEscape)) return;
      }
      continue;
    }

    if (action.kind === 'face') {
      if (
        !advanceSim(
          sim,
          action.dir < 0 ? INPUT_LEFT : INPUT_RIGHT,
          stopOnEscape
        )
      ) {
        return;
      }
      continue;
    }

    if (action.kind === 'walk') {
      const inp = action.dir < 0 ? INPUT_LEFT : INPUT_RIGHT;
      let going = true;
      for (let i = 0; i < action.ticks && going; i += 1) {
        going = advanceSim(sim, inp, stopOnEscape);
      }
      if (!going) return;
      continue;
    }

    if (action.kind === 'fire') {
      const want = action.arrow ?? 'stun';
      const bow = sim.player.bow;
      // SWAP cycles Stun → Resonance → Anchor → Heavy: up to three presses.
      for (
        let k = 0;
        k < 3 && bow && bow.nocked !== want && bow[want] > 0;
        k += 1
      ) {
        if (!advanceSim(sim, INPUT_SWAP, stopOnEscape)) return;
        if (!advanceSim(sim, INPUT_NONE, stopOnEscape)) return;
      }
      const hold = action.holdTicks ?? (action.up ? 16 : 1);
      for (let i = 0; i < hold; i += 1) {
        if (!advanceSim(sim, INPUT_FIRE, stopOnEscape)) return;
      }
      if (!advanceSim(sim, INPUT_NONE, stopOnEscape)) return;
      continue;
    }

    if (action.kind === 'slideTo') {
      const limit = action.maxTicks ?? 400;
      for (let i = 0; i < limit; i += 1) {
        if (sim.status !== 'running') return;
        const p = sim.player;
        const ahead = action.x - (p.x + ACTOR_WIDTH / 2);
        const v = p.iceVx ?? 0;
        if (p.onGround && Math.abs(ahead) <= 3 && Math.abs(v) < 0.01) break;
        const dir = ahead > 2 ? 1 : ahead < -2 ? -1 : 0;
        // Moving toward it: let go once the slide would carry you there.
        const coast =
          p.iceVx !== undefined &&
          v * dir > 0 &&
          iceStopDistance(v) >= Math.abs(ahead) - 1.5;
        const inp: InputBitmask =
          coast || dir === 0 ? INPUT_NONE : dir > 0 ? INPUT_RIGHT : INPUT_LEFT;
        if (!advanceSim(sim, inp, stopOnEscape)) return;
      }
      continue;
    }

    if (action.kind === 'runTo') {
      const limit = action.maxTicks ?? 300;
      for (let i = 0; i < limit; i += 1) {
        if (sim.status !== 'running') return;
        const cx = sim.player.x + ACTOR_WIDTH / 2;
        if (
          action.stopOnSwitch &&
          sim.player.onGround &&
          sim.activeSwitches[action.stopOnSwitch] &&
          Math.abs(cx - action.x) <= 14
        ) {
          advanceSim(sim, INPUT_NONE, stopOnEscape);
          break;
        }
        if (Math.abs(cx - action.x) <= 3 && sim.player.onGround) {
          break;
        }
        let inp: InputBitmask = INPUT_NONE;
        if (cx < action.x - 2) {
          inp = INPUT_RIGHT;
        } else if (cx > action.x + 2) {
          inp = INPUT_LEFT;
        }
        if (!advanceSim(sim, inp, stopOnEscape)) return;
      }
      continue;
    }

    if (action.kind === 'jumpTo') {
      const limit = action.maxTicks ?? 240;
      const holdTicks = action.holdJumpTicks ?? 18;
      let jumpTick = -1;
      let leftGround = false;

      for (let i = 0; i < limit; i += 1) {
        if (sim.status !== 'running') return;
        const cx = sim.player.x + ACTOR_WIDTH / 2;

        if (jumpTick === -1) {
          if (sim.player.onGround) {
            jumpTick = i;
          } else {
            let airInp: InputBitmask = INPUT_NONE;
            if (cx < action.x - 2) airInp = INPUT_RIGHT;
            else if (cx > action.x + 2) airInp = INPUT_LEFT;
            if (!advanceSim(sim, airInp, stopOnEscape)) return;
            continue;
          }
        }

        if (!sim.player.onGround) {
          leftGround = true;
        }

        const elapsedJump = i - jumpTick;
        if (leftGround && sim.player.onGround && Math.abs(cx - action.x) <= 6) {
          break;
        }
        if (
          leftGround &&
          sim.player.onGround &&
          elapsedJump > holdTicks &&
          Math.abs(cx - action.x) <= 10
        ) {
          break;
        }

        let inp: InputBitmask = INPUT_NONE;
        if (cx < action.x - 2) {
          inp |= INPUT_RIGHT;
        } else if (cx > action.x + 2) {
          inp |= INPUT_LEFT;
        }
        if (elapsedJump < holdTicks && (!leftGround || sim.player.vy <= 0)) {
          inp |= INPUT_JUMP;
        }

        if (!advanceSim(sim, inp, stopOnEscape)) return;
        if (sim.tick >= MAX_SIM_TICKS) return;
      }
    }
  }
};

/** Scripted solutions for campaign chambers, by chamber id. */
export const LEVEL_SOLUTIONS: Record<string, LevelSolutionScript> = {
  ...CHAMBER_SOLUTIONS,
  // Stage 131: five beacon segments, four along the lower deck, then home.
  // 1: two failed runs fall onto the echo glass as steps; latch the shutter.
  // 2: light the 4 s timer from the hot lane's start and run it hasted.
  // 3: an echo puts the hound to sleep (it leaps onto the catwalk after
  //    anyone up there), cuts the rope (the crate smothers the wake) and
  //    pushes the crate onto the heavy plate; you cross while it dozes.
  // 4: time the beam, jump the pit and the spikes; an echo holds the lift
  //    plate; ride up and run the processional's first half (beam, spikes,
  //    tripwire, gargoyle post, a bullseye door, spikes, a hound).
  // 5: the second half: beam, spikes, tripwire, post, door, hound, beam.
  'rift-long-way-round': {
    clones: [],
    finalPlayer: [],
    segments: [
      {
        clones: [
          {
            roleLabel: 'Falls onto the echo glass: the first step',
            actions: [
              { kind: 'runTo', x: 300 },
              { kind: 'jumpTo', x: 500 },
              { kind: 'runTo', x: 680 },
              { kind: 'jumpTo', x: 860, maxTicks: 200 },
            ],
          },
          {
            roleLabel: 'Falls from the first step: the second',
            actions: [
              { kind: 'wait', ticks: 50 },
              { kind: 'runTo', x: 300 },
              { kind: 'jumpTo', x: 500 },
              { kind: 'runTo', x: 680 },
              { kind: 'jumpTo', x: 860 },
              { kind: 'jumpTo', x: 1020, maxTicks: 200 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 300 },
          { kind: 'jumpTo', x: 500 },
          { kind: 'runTo', x: 620 },
          { kind: 'waitUntil', tick: 290 },
          { kind: 'runTo', x: 680 },
          { kind: 'jumpTo', x: 860 },
          { kind: 'jumpTo', x: 1020 },
          { kind: 'jumpTo', x: 1210 },
          { kind: 'runTo', x: 1299 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 1860, maxTicks: 300 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 2380 },
          { kind: 'jumpTo', x: 2414 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 3785, maxTicks: 400 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      {
        clones: [
          {
            roleLabel:
              'Puts the hound to sleep, cuts the rope, pushes the crate onto the heavy plate',
            actions: [
              { kind: 'face', dir: 1 },
              { kind: 'fire' },
              { kind: 'runTo', x: 4520, maxTicks: 250 },
              { kind: 'face', dir: 1 },
              { kind: 'fire', up: true },
              { kind: 'waitUntil', tick: 290 },
              { kind: 'runTo', x: 4864, maxTicks: 200 },
              { kind: 'wait', ticks: 20 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 4420, maxTicks: 250 },
          { kind: 'waitUntil', tick: 340 },
          { kind: 'runTo', x: 4780, maxTicks: 160 },
          { kind: 'jumpTo', x: 5030 },
          { kind: 'runTo', x: 5240 },
          { kind: 'waitForLaser', laserId: 'lz-6', on: false },
          { kind: 'runTo', x: 5705, maxTicks: 300 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      {
        clones: [
          {
            roleLabel: 'Holds the lift plate',
            actions: [
              { kind: 'wait', ticks: 110 },
              { kind: 'runTo', x: 5960 },
              { kind: 'waitForLaser', laserId: 'lz-7', on: false },
              { kind: 'runTo', x: 6380 },
              { kind: 'jumpTo', x: 6620 },
              { kind: 'runTo', x: 6900 },
              { kind: 'jumpTo', x: 7100 },
              { kind: 'runTo', x: 7440, maxTicks: 600 },
              { kind: 'wait', ticks: 20 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 5960 },
          { kind: 'waitForLaser', laserId: 'lz-7', on: false },
          { kind: 'runTo', x: 6380 },
          { kind: 'jumpTo', x: 6620 },
          { kind: 'runTo', x: 6900 },
          { kind: 'jumpTo', x: 7100 },
          { kind: 'runTo', x: 7600, maxTicks: 600 },
          { kind: 'waitForSwitch', switchId: 'PL', maxTicks: 900 },
          { kind: 'wait', ticks: 240 },
          { kind: 'runTo', x: 7240, maxTicks: 200 },
          { kind: 'waitForLaser', laserId: 'lz-u8', on: false },
          { kind: 'runTo', x: 6880 },
          { kind: 'jumpTo', x: 6680 },
          { kind: 'runTo', x: 6380 },
          { kind: 'jumpTo', x: 6220 },
          { kind: 'runTo', x: 5990 },
          { kind: 'jumpTo', x: 5810 },
          { kind: 'runTo', x: 5701 },
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 5010 },
          { kind: 'jumpTo', x: 4830 },
          { kind: 'face', dir: -1 },
          { kind: 'fire' },
          { kind: 'runTo', x: 3880, maxTicks: 400 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 3520 },
          { kind: 'waitForLaser', laserId: 'lz-u4', on: false },
          { kind: 'runTo', x: 3130 },
          { kind: 'jumpTo', x: 2950 },
          { kind: 'runTo', x: 2670 },
          { kind: 'jumpTo', x: 2540 },
          { kind: 'runTo', x: 2270 },
          { kind: 'jumpTo', x: 2090 },
          { kind: 'runTo', x: 2001 },
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 1600 },
          { kind: 'face', dir: -1 },
          { kind: 'fire' },
          { kind: 'runTo', x: 600, maxTicks: 400 },
          { kind: 'waitForLaser', laserId: 'lz-u1', on: false },
          { kind: 'runTo', x: 120, maxTicks: 400 },
          { kind: 'wait', ticks: 30 },
        ],
      },
    ],
  },
  // Stage 150: three phases, each its own committed run.
  // I: two echoes bait the Grasp and slip away, so it crushes their
  //    counterfeits; you shoot from the left ledge, sprint under the colossus
  //    (hop the scarf, bounce off echo B) and shoot again from the right.
  // II: one echo is grabbed twice; purify it in each grip (the hand burns)
  //    and shoot the open hourglass.
  // III: a rushed first try falls in the sea and returns as the shade; the
  //    echo is stalled on the last stone, you free it, it reaches the core
  //    while it breathes.
  'the-last-echo': {
    clones: [],
    finalPlayer: [],
    segments: [
      {
        clones: [
          {
            roleLabel: 'Baits the first Grasp, then slips away',
            actions: [
              { kind: 'runTo', x: 600 },
              { kind: 'jumpTo', x: 740 },
              { kind: 'waitUntil', tick: 252 },
              { kind: 'runTo', x: 400, maxTicks: 120 },
              { kind: 'jumpTo', x: 290 },
            ],
          },
          {
            roleLabel: 'Baits the second Grasp from the far plinth',
            actions: [
              { kind: 'runTo', x: 180 },
              { kind: 'jumpTo', x: 280 },
              { kind: 'waitUntil', tick: 215 },
              { kind: 'runTo', x: 600, maxTicks: 200 },
              { kind: 'jumpTo', x: 830 },
              { kind: 'runTo', x: 1080, maxTicks: 200 },
              { kind: 'jumpTo', x: 1190 },
              { kind: 'waitUntil', tick: 562 },
              { kind: 'runTo', x: 1520, maxTicks: 200 },
              { kind: 'jumpTo', x: 1640 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 180 },
          { kind: 'jumpTo', x: 280 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 296 },
          { kind: 'fire' },
          { kind: 'runTo', x: 600, maxTicks: 120 },
          { kind: 'jumpTo', x: 720 },
          { kind: 'runTo', x: 880, maxTicks: 120 },
          { kind: 'waitUntil', tick: 436 },
          { kind: 'jumpTo', x: 1060 },
          { kind: 'jumpTo', x: 1170 },
          { kind: 'runTo', x: 1245, maxTicks: 60 },
          { kind: 'jumpTo', x: 1430 },
          { kind: 'face', dir: -1 },
          { kind: 'waitUntil', tick: 606 },
          { kind: 'fire' },
          { kind: 'waitUntil', tick: 760 },
        ],
      },
      {
        clones: [
          {
            roleLabel: 'Walks into both hands to be saved',
            actions: [
              { kind: 'runTo', x: 600 },
              { kind: 'jumpTo', x: 720 },
              { kind: 'waitUntil', tick: 225 },
              { kind: 'runTo', x: 890, maxTicks: 100 },
              { kind: 'jumpTo', x: 1050 },
              { kind: 'jumpTo', x: 1200 },
              { kind: 'waitUntil', tick: 480 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 200 },
          { kind: 'jumpTo', x: 300 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 212 },
          { kind: 'fire', arrow: 'resonance' },
          { kind: 'jumpTo', x: 470 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 290 },
          { kind: 'fire' },
          { kind: 'runTo', x: 600, maxTicks: 80 },
          { kind: 'jumpTo', x: 720 },
          { kind: 'runTo', x: 760, maxTicks: 40 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 425 },
          { kind: 'fire', arrow: 'resonance' },
          { kind: 'runTo', x: 804, maxTicks: 40 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true },
          { kind: 'waitUntil', tick: 700 },
        ],
      },
      {
        discard: [
          { kind: 'runTo', x: 200 },
          { kind: 'jumpTo', x: 400 },
          { kind: 'jumpTo', x: 600, holdJumpTicks: 4, maxTicks: 90 },
          { kind: 'waitUntil', tick: 240 },
        ],
        clones: [
          {
            roleLabel: 'Carries the last clean echo home',
            actions: [
              { kind: 'runTo', x: 200 },
              { kind: 'jumpTo', x: 400 },
              { kind: 'jumpTo', x: 600 },
              { kind: 'jumpTo', x: 780 },
              { kind: 'waitUntil', tick: 290 },
              { kind: 'jumpTo', x: 930 },
              { kind: 'runTo', x: 960, maxTicks: 30 },
              { kind: 'wait', ticks: 10 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 200 },
          { kind: 'jumpTo', x: 400 },
          { kind: 'jumpTo', x: 610 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 181 },
          { kind: 'fire', arrow: 'resonance' },
          { kind: 'waitUntil', tick: 600 },
        ],
      },
    ],
  },
};

export type ScriptedSolution = {
  ghostRuns: GhostRun[];
  winningInputs: InputBitmask[];
  ticks: number;
  escaped: boolean;
  failReason: string;
  /** Multi-phase chambers: every phase (the last one is also ghostRuns/winningInputs). */
  segments?: SegmentRun[];
  /** The discarded first try, when the script has one (the shade's run). */
  shadeInputs?: InputBitmask[];
  /** Beacon snapshot: crates settled near the segment's beacon at commit. */
  carriedCrates?: Array<{ id: string; x: number; y: number }>;
};

export const solveCampaignLevel = (level: LevelDef): ScriptedSolution => {
  const script = LEVEL_SOLUTIONS[level.id];
  if (!script) {
    return {
      ghostRuns: [],
      winningInputs: [],
      ticks: 0,
      escaped: false,
      failReason: `No solution script defined for ${level.id}`,
    };
  }
  return solveLevelWithScript(level, script);
};

/** Plays every phase of a multi-phase chamber in order (stage 150). */
const solveSegments = (
  level: LevelDef,
  segments: NonNullable<LevelSolutionScript['segments']>
): ScriptedSolution => {
  const runs: SegmentRun[] = [];
  let ticks = 0;
  let carriedCrates: Array<{ id: string; x: number; y: number }> = [];
  for (let s = 0; s < segments.length; s += 1) {
    const seg = segments[s]!;
    const part = solveLevelWithScript(
      level,
      {
        clones: seg.clones,
        finalPlayer: seg.finalPlayer,
        ...(seg.discard ? { discard: seg.discard } : {}),
      },
      s,
      carriedCrates,
      // Daily 88: a persistent sky starts where the last phase ended.
      level.eclipse?.persistAcrossBeacons ? ticks : 0
    );
    carriedCrates = part.carriedCrates ?? [];
    runs.push({
      ghostRuns: part.ghostRuns,
      winningInputs: part.winningInputs,
      ...(part.shadeInputs ? { shadeInputs: part.shadeInputs } : {}),
    });
    ticks += part.ticks;
    if (!part.escaped) {
      return {
        ghostRuns: part.ghostRuns,
        winningInputs: part.winningInputs,
        ticks,
        escaped: false,
        failReason: `Phase ${s + 1}: ${part.failReason || 'not cleared'}`,
        segments: runs,
      };
    }
  }
  const last = runs[runs.length - 1];
  return {
    ghostRuns: last?.ghostRuns ?? [],
    winningInputs: last?.winningInputs ?? [],
    ticks,
    escaped: true,
    failReason: '',
    segments: runs,
  };
};

/** Records each scripted clone from spawn, then plays the final run with all of them. */
export const solveLevelWithScript = (
  level: LevelDef,
  script: LevelSolutionScript,
  segment = 0,
  carriedCrates: Array<{ id: string; x: number; y: number }> = [],
  skyStartTick = 0
): ScriptedSolution => {
  if (script.segments && script.segments.length > 0) {
    return solveSegments(level, script.segments);
  }
  // A thrown-away first try becomes the shade for every later attempt.
  let shadeInputs: InputBitmask[] | undefined;
  if (script.discard) {
    const first = createInitialSimulation(level, [], 'hooded-runner', {
      segment,
      ...(carriedCrates.length > 0 ? { carriedCrates } : {}),
      ...(skyStartTick > 0 ? { skyStartTick } : {}),
    });
    executeWaypointActions(first, script.discard, false);
    shadeInputs = [...first.recordedInputs];
  }
  const options = {
    segment,
    ...(shadeInputs ? { shadeInputs } : {}),
    ...(carriedCrates.length > 0 ? { carriedCrates } : {}),
    ...(skyStartTick > 0 ? { skyStartTick } : {}),
  };
  let ghostRuns: GhostRun[] = [];
  for (let i = 0; i < script.clones.length; i += 1) {
    const cloneSpec = script.clones[i]!;
    const sim = createInitialSimulation(
      level,
      ghostRuns,
      'hooded-runner',
      options
    );
    executeWaypointActions(sim, cloneSpec.actions, false);
    const ghost = buildGhostRunFromState(sim, '[BOT] Campaign Solver', i + 1);
    if (cloneSpec.roleLabel) {
      ghost.roleLabel = cloneSpec.roleLabel;
    }
    // Daily 86: a full set of slots pushes its oldest echo out, as the
    // game does (`GameController.addRecordedGhostAndContinue`).
    const full = level.recordedLineups && ghostRuns.length >= level.maxClones;
    ghostRuns = full ? [...ghostRuns.slice(1), ghost] : [...ghostRuns, ghost];
  }

  const finalSim = createInitialSimulation(
    level,
    ghostRuns,
    'hooded-runner',
    options
  );
  executeWaypointActions(finalSim, script.finalPlayer, true);
  if (finalSim.status === 'running') {
    for (let i = 0; i < 60 && finalSim.status === 'running'; i += 1) {
      stepSimulation(finalSim, INPUT_NONE);
    }
  }
  const nextCarried = beaconCarriedCrates(finalSim);

  return {
    ghostRuns,
    winningInputs: [...finalSim.recordedInputs],
    ticks: finalSim.tick,
    escaped: finalSim.status === 'escaped',
    failReason: finalSim.failReason,
    ...(shadeInputs ? { shadeInputs } : {}),
    ...(nextCarried.length > 0 ? { carriedCrates: nextCarried } : {}),
  };
};

let cachedSeedLeaderboard: LeaderboardEntry[] | null = null;
const cachedSeedGhostsByLimit = new Map<number, CommunityGhost[]>();

/**
 * Seeded bot ghosts: the first solver clone of up to `maxLevels` campaign
 * chambers, so the Ghosts page and relays have something to show before
 * Redditors post without simulating all 150 chambers on mobile startup.
 */
export const buildSeedCommunityGhosts = (maxLevels = 8): CommunityGhost[] => {
  const limit =
    maxLevels > 0 ? Math.min(maxLevels, LEVELS.length) : LEVELS.length;
  const cached = cachedSeedGhostsByLimit.get(limit);
  if (cached) return cached;
  const built = LEVELS.slice(0, limit).flatMap((level, i) => {
    const run = solveCampaignLevel(level).ghostRuns[0];
    if (!run) return [];
    const author = SEED_AUTHORS[i % SEED_AUTHORS.length] ?? '[BOT] Seed';
    return [
      {
        id: `cg-${level.id}`,
        username: author,
        levelId: level.id,
        title: `${level.title} helper`,
        roleLabel: run.roleLabel,
        upvotes: 5 + ((i * 7) % 10),
        ghostRun: { ...run, author },
      },
    ];
  });
  cachedSeedGhostsByLimit.set(limit, built);
  return built;
};

/** Seeded leaderboard: bot runs on the first campaign chamber that solves. */
export const buildSeedLeaderboard = (): LeaderboardEntry[] => {
  if (cachedSeedLeaderboard) return cachedSeedLeaderboard;
  for (const level of LEVELS) {
    const solution = solveCampaignLevel(level);
    if (!solution.escaped) continue;
    const ghostRuns = solution.ghostRuns.map((run, i) => ({
      ...run,
      author: SEED_AUTHORS[i % SEED_AUTHORS.length] ?? '[BOT] Seed',
    }));
    const timeMs = Math.round((solution.ticks / 60) * 1000);
    const attempts = ghostRuns.length + 1;
    const base = {
      levelId: level.id,
      attempts,
      ghostRuns,
      winningInputs: solution.winningInputs,
    };
    const entries: LeaderboardEntry[] = [
      {
        ...base,
        rank: 1,
        username: '[BOT] Clockwork Echo',
        timeMs,
        moves: 10,
        stars: 3,
        skinId: 'chrono-mage',
      },
      {
        ...base,
        rank: 2,
        username: '[BOT] Sanctum Relay',
        timeMs: timeMs + 800,
        moves: 11,
        stars: 3,
        skinId: 'cyber-cat',
      },
      {
        ...base,
        rank: 3,
        username: '[BOT] Archive Guide',
        attempts: attempts + 1,
        timeMs: timeMs + 1900,
        moves: 13,
        stars: 2,
        skinId: 'void-knight',
      },
    ];
    cachedSeedLeaderboard = entries;
    return entries;
  }
  cachedSeedLeaderboard = [];
  return [];
};
