import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type CommunityGhost,
  type GhostRun,
  type InputBitmask,
  type LeaderboardEntry,
} from './api';
import { getLevelById, type LevelDef } from './levels';
import {
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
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
  /** Idle until a sentinel is asleep (or awake). */
  | {
      kind: 'waitForSentinel';
      sentinelId: string;
      asleep: boolean;
      maxTicks?: number;
    }
  /** Idle until a crumbling ledge reaches a phase. */
  | {
      kind: 'waitForCrumble';
      platformId: string;
      phase: 'solid' | 'shaking' | 'gone';
      maxTicks?: number;
    };

export type LevelSolutionScript = {
  clones: Array<{
    roleLabel?: string;
    actions: WaypointAction[];
  }>;
  finalPlayer: WaypointAction[];
};

const MAX_SIM_TICKS = 2400;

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
  stepSimulation(sim, input);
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
        () => {
          const sen = sim.sentinels.find((s) => s.id === action.sentinelId);
          return sen !== undefined && sen.stunTicks > 0 === action.asleep;
        },
        action.maxTicks ?? 600,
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

export const LEVEL_SOLUTIONS: Record<string, LevelSolutionScript> = {
  'clocktower-tutorial': {
    clones: [
      {
        roleLabel: 'Holds portal switch',
        actions: [
          { kind: 'runTo', x: 255 },
          { kind: 'jumpTo', x: 410 },
          { kind: 'jumpTo', x: 629 },
          { kind: 'runTo', x: 629, stopOnSwitch: 'sw-main' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 255 },
      { kind: 'jumpTo', x: 410 },
      { kind: 'jumpTo', x: 629 },
      { kind: 'waitForSwitch', switchId: 'sw-main' },
      { kind: 'runTo', x: 705 },
      { kind: 'jumpTo', x: 825 },
    ],
  },
  'moonlit-terrace': {
    clones: [
      {
        roleLabel: 'Cuts Sanctum Laser',
        actions: [
          { kind: 'runTo', x: 205 },
          { kind: 'jumpTo', x: 305 },
          { kind: 'jumpTo', x: 402 },
          { kind: 'runTo', x: 402, stopOnSwitch: 'sw-t2-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 205 },
      { kind: 'jumpTo', x: 305 },
      { kind: 'jumpTo', x: 490 },
      { kind: 'waitForSwitch', switchId: 'sw-t2-1' },
      { kind: 'runTo', x: 595 },
      { kind: 'jumpTo', x: 725 },
      { kind: 'runTo', x: 825 },
    ],
  },
  'bell-chasm': {
    clones: [
      {
        roleLabel: 'Echo step at the tower',
        actions: [
          { kind: 'runTo', x: 544 },
          { kind: 'wait', ticks: 10 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 470 },
      { kind: 'jumpTo', x: 544 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'runTo', x: 840 },
    ],
  },
  'crystal-caverns': {
    clones: [
      {
        roleLabel: 'Turns to stone',
        actions: [
          { kind: 'runTo', x: 250 },
          { kind: 'jumpTo', x: 465 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 270 },
      { kind: 'jumpTo', x: 465 },
      { kind: 'jumpTo', x: 690 },
      { kind: 'runTo', x: 830 },
    ],
  },
  'clocktower-day1': {
    clones: [
      {
        roleLabel: 'Shorts the laser',
        actions: [
          { kind: 'wait', ticks: 200 },
          { kind: 'runTo', x: 480 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 200 },
      { kind: 'jumpTo', x: 200 },
      { kind: 'jumpTo', x: 90 },
      { kind: 'runTo', x: 380 },
      { kind: 'waitForLaser', laserId: 'ce-laser', on: false },
      { kind: 'runTo', x: 840 },
    ],
  },
  'rift-bridge': {
    clones: [
      {
        roleLabel: 'Holds the causeway seal',
        actions: [
          { kind: 'runTo', x: 185 },
          { kind: 'jumpTo', x: 310 },
          { kind: 'jumpTo', x: 450 },
          { kind: 'jumpTo', x: 590 },
          { kind: 'jumpTo', x: 730 },
          { kind: 'runTo', x: 764, stopOnSwitch: 'rc-plate' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 185 },
      { kind: 'jumpTo', x: 310 },
      { kind: 'jumpTo', x: 450 },
      { kind: 'jumpTo', x: 590 },
      { kind: 'jumpTo', x: 730 },
      { kind: 'runTo', x: 870 },
    ],
  },
  'neon-aqueduct': {
    clones: [
      {
        roleLabel: 'Weighs the plate with the crate',
        actions: [
          { kind: 'runTo', x: 500 },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'waitForSwitch', switchId: 'sc-heavy' },
      { kind: 'runTo', x: 280 },
      { kind: 'jumpTo', x: 420 },
      { kind: 'jumpTo', x: 500 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'runTo', x: 870 },
    ],
  },
  'relay-tower': {
    clones: [
      {
        roleLabel: 'Anchors the relay tower',
        actions: [
          { kind: 'runTo', x: 572, stopOnSwitch: 'rt-plate' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Stands on Clone 1',
        actions: [
          { kind: 'runTo', x: 500 },
          { kind: 'jumpTo', x: 572 },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 40 },
      { kind: 'runTo', x: 500 },
      { kind: 'jumpTo', x: 572 },
      { kind: 'jumpTo', x: 660 },
      { kind: 'runTo', x: 840 },
    ],
  },
  'starlight-observatory': {
    clones: [
      {
        roleLabel: 'Extends the star bridge',
        actions: [
          { kind: 'runTo', x: 230, stopOnSwitch: 'co-plate' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Feeds the sentinel',
        actions: [
          { kind: 'runTo', x: 180 },
          { kind: 'waitForSwitch', switchId: 'co-plate' },
          { kind: 'wait', ticks: 120 },
          { kind: 'jumpTo', x: 300 },
          { kind: 'runTo', x: 640 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 215 },
      { kind: 'runTo', x: 90 },
      { kind: 'runTo', x: 180 },
      { kind: 'jumpTo', x: 230 },
      { kind: 'jumpTo', x: 290 },
      { kind: 'runTo', x: 520 },
      { kind: 'waitForSentinel', sentinelId: 'co-sentinel', asleep: true },
      { kind: 'runTo', x: 850 },
    ],
  },
  'foundry-crate-lift': {
    clones: [
      {
        roleLabel: 'Drops the crate on the plate',
        actions: [
          { kind: 'runTo', x: 330 },
          { kind: 'jumpTo', x: 380 },
          { kind: 'wait', ticks: 70 },
        ],
      },
      {
        roleLabel: 'Shorts the laser',
        actions: [
          { kind: 'waitForSwitch', switchId: 'fc-heavy', maxTicks: 600 },
          { kind: 'runTo', x: 850 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'waitForSwitch', switchId: 'fc-heavy', maxTicks: 600 },
      { kind: 'runTo', x: 760 },
      { kind: 'waitForLaser', laserId: 'fc-laser', on: false },
      { kind: 'runTo', x: 880 },
    ],
  },
  'twin-crypt-bridges': {
    clones: [
      {
        roleLabel: 'Pushes the crate, holds the far plate',
        actions: [
          { kind: 'runTo', x: 160 },
          { kind: 'jumpTo', x: 300 },
          { kind: 'runTo', x: 455 },
          { kind: 'waitForLaser', laserId: 'tc-pulse', on: false },
          { kind: 'runTo', x: 560, stopOnSwitch: 'tc-plate-b' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 40 },
      { kind: 'runTo', x: 150 },
      { kind: 'jumpTo', x: 300 },
      { kind: 'runTo', x: 455 },
      { kind: 'waitForLaser', laserId: 'tc-pulse', on: false },
      { kind: 'runTo', x: 610 },
      { kind: 'waitForSwitch', switchId: 'tc-plate-b' },
      { kind: 'runTo', x: 860 },
    ],
  },
  'clocktower-vault': {
    clones: [
      {
        roleLabel: 'Turns to stone',
        actions: [
          { kind: 'runTo', x: 270 },
          { kind: 'jumpTo', x: 470 },
        ],
      },
      {
        roleLabel: 'Feeds the sentinel',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 270 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'jumpTo', x: 680 },
          { kind: 'runTo', x: 800 },
          { kind: 'jumpTo', x: 820 },
          { kind: 'jumpTo', x: 690 },
          { kind: 'runTo', x: 500 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 60 },
      { kind: 'runTo', x: 270 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'jumpTo', x: 680 },
      { kind: 'runTo', x: 880 },
      { kind: 'jumpTo', x: 820 },
      { kind: 'jumpTo', x: 690 },
      { kind: 'waitForSentinel', sentinelId: 'vt-sentinel', asleep: true },
      { kind: 'runTo', x: 120 },
    ],
  },
  'crystal-key-vault': {
    clones: [
      {
        roleLabel: 'Turns to stone',
        actions: [
          { kind: 'runTo', x: 380 },
          { kind: 'jumpTo', x: 470 },
        ],
      },
      {
        roleLabel: 'Stands on the statue',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 380 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 120 },
      { kind: 'runTo', x: 380 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'jumpTo', x: 455 },
      { kind: 'jumpTo', x: 600 },
      { kind: 'runTo', x: 840 },
    ],
  },
  'phantom-catacombs': {
    clones: [
      {
        roleLabel: 'Feeds the sentinel',
        actions: [
          { kind: 'runTo', x: 250 },
          { kind: 'waitForLaser', laserId: 'pc-pulse1', on: false },
          { kind: 'runTo', x: 370 },
          { kind: 'waitForLaser', laserId: 'pc-pulse2', on: false },
          { kind: 'runTo', x: 490 },
          { kind: 'waitForLaser', laserId: 'pc-pulse3', on: false },
          { kind: 'runTo', x: 700 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 250 },
      { kind: 'waitForLaser', laserId: 'pc-pulse1', on: false },
      { kind: 'runTo', x: 340 },
      { kind: 'jumpTo', x: 340 },
      { kind: 'waitForLaser', laserId: 'pc-pulse2', on: false },
      { kind: 'runTo', x: 490 },
      { kind: 'waitForLaser', laserId: 'pc-pulse3', on: false },
      { kind: 'runTo', x: 600 },
      { kind: 'waitForSentinel', sentinelId: 'pc-sentinel', asleep: true },
      { kind: 'runTo', x: 860 },
    ],
  },
  'sentinel-observatory': {
    clones: [
      {
        roleLabel: 'Feeds the first sentinel',
        actions: [{ kind: 'runTo', x: 300 }],
      },
      {
        roleLabel: 'Weighs the plate with the crate',
        actions: [
          { kind: 'runTo', x: 180 },
          { kind: 'waitForSentinel', sentinelId: 'so-s1', asleep: true },
          { kind: 'runTo', x: 500 },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Feeds the second sentinel',
        actions: [
          { kind: 'runTo', x: 180 },
          { kind: 'waitForSentinel', sentinelId: 'so-s1', asleep: true },
          { kind: 'runTo', x: 420 },
          { kind: 'waitForSwitch', switchId: 'so-heavy' },
          { kind: 'runTo', x: 700 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 180 },
      { kind: 'waitForSentinel', sentinelId: 'so-s1', asleep: true },
      { kind: 'runTo', x: 420 },
      { kind: 'waitForSwitch', switchId: 'so-heavy' },
      { kind: 'runTo', x: 600 },
      { kind: 'waitForSentinel', sentinelId: 'so-s2', asleep: true },
      { kind: 'runTo', x: 860 },
    ],
  },
  'triple-aqueduct-relay': {
    clones: [
      {
        roleLabel: 'Weighs the plate with the crate',
        actions: [
          { kind: 'runTo', x: 470 },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Stands on Clone 1',
        actions: [
          { kind: 'runTo', x: 400 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Shorts the summit beam',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 400 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'jumpTo', x: 620 },
          { kind: 'runTo', x: 860 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 60 },
      { kind: 'runTo', x: 400 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'jumpTo', x: 620 },
      { kind: 'runTo', x: 760 },
      { kind: 'waitForLaser', laserId: 'ta-beam', on: false },
      { kind: 'runTo', x: 880 },
    ],
  },
  'sovereign-throne': {
    clones: [
      {
        roleLabel: 'Turns to stone',
        actions: [
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
        ],
      },
      {
        roleLabel: 'Drops the crate on the plate',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
          { kind: 'jumpTo', x: 610 },
          { kind: 'jumpTo', x: 650 },
          { kind: 'wait', ticks: 70 },
        ],
      },
      {
        roleLabel: 'Shorts the throne beam',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
          { kind: 'jumpTo', x: 610 },
          { kind: 'waitForSwitch', switchId: 'st-heavy', maxTicks: 600 },
          { kind: 'runTo', x: 900 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 60 },
      { kind: 'runTo', x: 230 },
      { kind: 'jumpTo', x: 420 },
      { kind: 'jumpTo', x: 610 },
      { kind: 'waitForSwitch', switchId: 'st-heavy', maxTicks: 600 },
      { kind: 'runTo', x: 795 },
      { kind: 'waitForLaser', laserId: 'st-beam', on: false },
      { kind: 'runTo', x: 895 },
    ],
  },
  'archive-relay': {
    clones: [
      {
        roleLabel: 'Disables Relay Laser',
        actions: [
          { kind: 'runTo', x: 115 },
          { kind: 'jumpTo', x: 172 },
          { kind: 'runTo', x: 172, stopOnSwitch: 'sw-t4-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Extends Causeway & Exit',
        actions: [
          // The Lagwarden holds clone 1, so wait for the laser to drop first.
          { kind: 'runTo', x: 195 },
          { kind: 'waitForSwitch', switchId: 'sw-t4-1', maxTicks: 600 },
          { kind: 'jumpTo', x: 350 },
          { kind: 'runTo', x: 492, stopOnSwitch: 'sw-t4-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 195 },
      { kind: 'waitForSwitch', switchId: 'sw-t4-1', maxTicks: 600 },
      { kind: 'jumpTo', x: 350 },
      { kind: 'runTo', x: 435 },
      { kind: 'jumpTo', x: 505 },
      { kind: 'waitForSwitch', switchId: 'sw-t4-2' },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'sovereign-singularity': {
    clones: [
      {
        roleLabel: 'Turns to stone',
        actions: [
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
        ],
      },
      {
        roleLabel: 'Holds the sky bridge',
        actions: [
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
          { kind: 'jumpTo', x: 620 },
          { kind: 'runTo', x: 686, stopOnSwitch: 'ss-plate' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Stands on Clone 2',
        actions: [
          { kind: 'wait', ticks: 150 },
          { kind: 'runTo', x: 230 },
          { kind: 'jumpTo', x: 420 },
          { kind: 'jumpTo', x: 620 },
          { kind: 'jumpTo', x: 686 },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'wait', ticks: 240 },
      { kind: 'runTo', x: 230 },
      { kind: 'jumpTo', x: 420 },
      { kind: 'jumpTo', x: 620 },
      { kind: 'jumpTo', x: 686 },
      { kind: 'jumpTo', x: 760 },
      { kind: 'jumpTo', x: 620 },
      { kind: 'runTo', x: 500 },
      { kind: 'waitForLaser', laserId: 'ss-pulse', on: true },
      { kind: 'waitForLaser', laserId: 'ss-pulse', on: false },
      { kind: 'runTo', x: 200 },
    ],
  },
};

export type ScriptedSolution = {
  ghostRuns: GhostRun[];
  winningInputs: InputBitmask[];
  ticks: number;
  escaped: boolean;
  failReason: string;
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

/** Records each scripted clone from spawn, then plays the final run with all of them. */
export const solveLevelWithScript = (
  level: LevelDef,
  script: LevelSolutionScript
): ScriptedSolution => {
  const ghostRuns: GhostRun[] = [];
  for (let i = 0; i < script.clones.length; i += 1) {
    const cloneSpec = script.clones[i]!;
    const sim = createInitialSimulation(level, ghostRuns, 'hooded-runner');
    executeWaypointActions(sim, cloneSpec.actions, false);
    const ghost = buildGhostRunFromState(sim, '[BOT] Campaign Solver', i + 1);
    if (cloneSpec.roleLabel) {
      ghost.roleLabel = cloneSpec.roleLabel;
    }
    ghostRuns.push(ghost);
  }

  const finalSim = createInitialSimulation(level, ghostRuns, 'hooded-runner');
  executeWaypointActions(finalSim, script.finalPlayer, true);
  if (finalSim.status === 'running') {
    for (let i = 0; i < 60 && finalSim.status === 'running'; i += 1) {
      stepSimulation(finalSim, INPUT_NONE);
    }
  }

  return {
    ghostRuns,
    winningInputs: [...finalSim.recordedInputs],
    ticks: finalSim.tick,
    escaped: finalSim.status === 'escaped',
    failReason: finalSim.failReason,
  };
};

/** A solver clone as a recruitable community ghost (seeded bots only). */
const seedGhost = (
  id: string,
  levelId: string,
  cloneIndex: number,
  author: string,
  title: string,
  upvotes: number
): CommunityGhost | null => {
  const run = solveCampaignLevel(getLevelById(levelId)).ghostRuns[cloneIndex];
  if (!run) return null;
  return {
    id,
    username: author,
    levelId,
    title,
    roleLabel: run.roleLabel,
    upvotes,
    ghostRun: { ...run, author },
  };
};

export const buildSeedCommunityGhosts = (): CommunityGhost[] =>
  [
    seedGhost(
      'cg-day1-sw1',
      'clocktower-day1',
      0,
      '[BOT] Clockwork Echo',
      'Belfry Laser Breaker',
      12
    ),
    seedGhost(
      'cg-relay-1',
      'relay-tower',
      0,
      '[BOT] Sanctum Relay',
      'Tower Anchor',
      9
    ),
    seedGhost(
      'cg-tut-1',
      'clocktower-tutorial',
      0,
      '[BOT] Courtyard Guide',
      'Courtyard Switch Anchor',
      14
    ),
    seedGhost(
      'cg-cistern-1',
      'neon-aqueduct',
      0,
      '[BOT] Foundry Guide',
      'Crate & Plate Hauler',
      7
    ),
    seedGhost(
      'cg-vault-1',
      'clocktower-vault',
      0,
      '[BOT] Archive Guide',
      'Vault Stepping Stone',
      8
    ),
    seedGhost(
      'cg-vault-2',
      'clocktower-vault',
      1,
      '[BOT] Vault Decoy',
      'Sentinel Snack',
      11
    ),
  ].filter((cg): cg is CommunityGhost => cg !== null);

export const buildSeedLeaderboard = (): LeaderboardEntry[] => {
  const level = getLevelById('relay-tower');
  const solution = solveCampaignLevel(level);
  const ghostRuns = solution.ghostRuns.map((run, i) => ({
    ...run,
    author: i === 0 ? '[BOT] Clockwork Echo' : '[BOT] Sanctum Relay',
  }));
  const timeMs = Math.round((solution.ticks / 60) * 1000);
  const attempts = ghostRuns.length + 1;
  const base = {
    levelId: level.id,
    attempts,
    ghostRuns,
    winningInputs: solution.winningInputs,
  };
  return [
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
};
