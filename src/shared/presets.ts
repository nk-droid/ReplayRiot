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
  | { kind: 'waitForSwitch'; switchId: string; maxTicks?: number };

export type LevelSolutionScript = {
  clones: Array<{
    roleLabel?: string;
    actions: WaypointAction[];
  }>;
  finalPlayer: WaypointAction[];
};

const MAX_SIM_TICKS = 900;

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
        if (
          leftGround &&
          sim.player.onGround &&
          Math.abs(cx - action.x) <= 6
        ) {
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
        roleLabel: 'Extends Bridge & Cuts Laser',
        actions: [
          { kind: 'runTo', x: 329, stopOnSwitch: 'sw-t3-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'waitForSwitch', switchId: 'sw-t3-1' },
      { kind: 'runTo', x: 555 },
      { kind: 'jumpTo', x: 655 },
      { kind: 'jumpTo', x: 785 },
      { kind: 'runTo', x: 845 },
    ],
  },
  'crystal-caverns': {
    clones: [
      {
        roleLabel: 'Extends Crystal Bridge',
        actions: [
          { kind: 'runTo', x: 349, stopOnSwitch: 'sw-cry-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Cuts Laser & Unlocks Exit',
        actions: [
          { kind: 'runTo', x: 205 },
          { kind: 'waitForSwitch', switchId: 'sw-cry-1' },
          { kind: 'jumpTo', x: 295 },
          { kind: 'runTo', x: 549, stopOnSwitch: 'sw-cry-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 205 },
      { kind: 'waitForSwitch', switchId: 'sw-cry-1' },
      { kind: 'jumpTo', x: 295 },
      { kind: 'runTo', x: 595 },
      { kind: 'waitForSwitch', switchId: 'sw-cry-2' },
      { kind: 'jumpTo', x: 685 },
      { kind: 'jumpTo', x: 840 },
    ],
  },
  'clocktower-day1': {
    clones: [
      {
        roleLabel: 'Disables Laser 1',
        actions: [
          { kind: 'runTo', x: 160 },
          { kind: 'jumpTo', x: 254 },
          { kind: 'runTo', x: 254, stopOnSwitch: 'sw-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Powers Bridge & Exit',
        actions: [
          { kind: 'runTo', x: 215 },
          { kind: 'jumpTo', x: 380 },
          { kind: 'waitForSwitch', switchId: 'sw-1' },
          { kind: 'runTo', x: 459, stopOnSwitch: 'sw-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 160 },
      { kind: 'jumpTo', x: 254 },
      { kind: 'jumpTo', x: 459 },
      { kind: 'waitForSwitch', switchId: 'sw-2' },
      { kind: 'runTo', x: 485 },
      { kind: 'jumpTo', x: 545 },
      { kind: 'runTo', x: 720 },
      { kind: 'jumpTo', x: 835 },
    ],
  },
  'rift-bridge': {
    clones: [
      {
        roleLabel: 'Extends Rift Bridge 1',
        actions: [
          { kind: 'runTo', x: 294, stopOnSwitch: 'sw-rf-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Extends Bridge 2 & Exit',
        actions: [
          { kind: 'runTo', x: 170 },
          { kind: 'waitForSwitch', switchId: 'sw-rf-1' },
          { kind: 'jumpTo', x: 260 },
          { kind: 'runTo', x: 479, stopOnSwitch: 'sw-rf-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 170 },
      { kind: 'waitForSwitch', switchId: 'sw-rf-1' },
      { kind: 'jumpTo', x: 260 },
      { kind: 'runTo', x: 525 },
      { kind: 'waitForSwitch', switchId: 'sw-rf-2' },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 850 },
    ],
  },
  'neon-aqueduct': {
    clones: [
      {
        roleLabel: 'Powers Bridge & Laser 1',
        actions: [
          { kind: 'runTo', x: 319, stopOnSwitch: 'sw-aq-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Cuts Laser 2 & Unlocks Exit',
        actions: [
          { kind: 'runTo', x: 185 },
          { kind: 'waitForSwitch', switchId: 'sw-aq-1' },
          { kind: 'runTo', x: 649, stopOnSwitch: 'sw-aq-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 185 },
      { kind: 'waitForSwitch', switchId: 'sw-aq-1' },
      { kind: 'runTo', x: 530 },
      { kind: 'waitForSwitch', switchId: 'sw-aq-2' },
      { kind: 'jumpTo', x: 640 },
      { kind: 'jumpTo', x: 840 },
    ],
  },
  'relay-tower': {
    clones: [
      {
        roleLabel: 'Cuts Relay Laser',
        actions: [
          { kind: 'runTo', x: 264, stopOnSwitch: 'sw-laser' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Lifts Gate & Unlocks Exit',
        actions: [
          { kind: 'runTo', x: 200 },
          { kind: 'jumpTo', x: 265 },
          { kind: 'jumpTo', x: 440 },
          { kind: 'runTo', x: 545 },
          { kind: 'waitForSwitch', switchId: 'sw-laser' },
          { kind: 'runTo', x: 704, stopOnSwitch: 'sw-gate' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 200 },
      { kind: 'jumpTo', x: 265 },
      { kind: 'jumpTo', x: 440 },
      { kind: 'runTo', x: 510 },
      { kind: 'jumpTo', x: 580, holdJumpTicks: 10 },
      { kind: 'waitForSwitch', switchId: 'sw-gate' },
      { kind: 'waitForSwitch', switchId: 'sw-laser' },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 835 },
    ],
  },
  'starlight-observatory': {
    clones: [
      {
        roleLabel: 'Disables Dome Laser',
        actions: [
          { kind: 'runTo', x: 220 },
          { kind: 'jumpTo', x: 295 },
          { kind: 'jumpTo', x: 154 },
          { kind: 'runTo', x: 154, stopOnSwitch: 'sw-obs-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Extends Astral Bridge',
        actions: [
          { kind: 'runTo', x: 220 },
          { kind: 'jumpTo', x: 305 },
          { kind: 'jumpTo', x: 400 },
          { kind: 'waitForSwitch', switchId: 'sw-obs-1' },
          { kind: 'runTo', x: 489, stopOnSwitch: 'sw-obs-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 220 },
      { kind: 'jumpTo', x: 305 },
      { kind: 'jumpTo', x: 400 },
      { kind: 'waitForSwitch', switchId: 'sw-obs-1' },
      { kind: 'runTo', x: 440 },
      { kind: 'jumpTo', x: 525 },
      { kind: 'waitForSwitch', switchId: 'sw-obs-2' },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 845 },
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
          { kind: 'waitForSwitch', switchId: 'sw-t4-1', maxTicks: 420 },
          { kind: 'jumpTo', x: 350 },
          { kind: 'runTo', x: 492, stopOnSwitch: 'sw-t4-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 195 },
      { kind: 'waitForSwitch', switchId: 'sw-t4-1', maxTicks: 420 },
      { kind: 'jumpTo', x: 350 },
      { kind: 'runTo', x: 435 },
      { kind: 'jumpTo', x: 505 },
      { kind: 'waitForSwitch', switchId: 'sw-t4-2' },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'foundry-crate-lift': {
    clones: [
      {
        roleLabel: 'Cuts Guard Laser',
        actions: [
          { kind: 'runTo', x: 329, stopOnSwitch: 'sw-t5-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Retracts Portal Gate',
        actions: [
          { kind: 'runTo', x: 355 },
          { kind: 'jumpTo', x: 490 },
          { kind: 'waitForSwitch', switchId: 'sw-t5-1' },
          { kind: 'runTo', x: 572, stopOnSwitch: 'sw-t5-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 355 },
      { kind: 'jumpTo', x: 490 },
      { kind: 'waitForSwitch', switchId: 'sw-t5-2' },
      { kind: 'runTo', x: 660 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'twin-crypt-bridges': {
    clones: [
      {
        roleLabel: 'Extends Bridge 1 & Cuts Beam',
        actions: [
          { kind: 'runTo', x: 289, stopOnSwitch: 'sw-t8-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Extends Bridge 2 & Exit',
        actions: [
          { kind: 'runTo', x: 170 },
          { kind: 'waitForSwitch', switchId: 'sw-t8-1' },
          { kind: 'jumpTo', x: 260 },
          { kind: 'runTo', x: 479, stopOnSwitch: 'sw-t8-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 170 },
      { kind: 'waitForSwitch', switchId: 'sw-t8-1' },
      { kind: 'jumpTo', x: 260 },
      { kind: 'runTo', x: 520 },
      { kind: 'waitForSwitch', switchId: 'sw-t8-2' },
      { kind: 'jumpTo', x: 630 },
      { kind: 'runTo', x: 715 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'clocktower-vault': {
    clones: [
      {
        roleLabel: 'Holds switch',
        actions: [
          { kind: 'runTo', x: 180, stopOnSwitch: 'sw-vault' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Distracts hazard',
        actions: [
          { kind: 'runTo', x: 215 },
          { kind: 'jumpTo', x: 270 },
          { kind: 'wait', ticks: 120 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 210 },
      { kind: 'waitForSwitch', switchId: 'sw-vault' },
      { kind: 'jumpTo', x: 252 },
      { kind: 'runTo', x: 248 },
      { kind: 'wait', ticks: 85 },
      { kind: 'jumpTo', x: 375 },
      { kind: 'runTo', x: 515 },
      { kind: 'jumpTo', x: 615 },
      { kind: 'runTo', x: 705 },
      { kind: 'jumpTo', x: 775 },
      { kind: 'runTo', x: 825 },
      { kind: 'runTo', x: 715 },
      { kind: 'runTo', x: 840 },
    ],
  },
  'crystal-key-vault': {
    clones: [
      {
        roleLabel: 'Disables Vault Laser',
        actions: [
          { kind: 'runTo', x: 215 },
          { kind: 'jumpTo', x: 315 },
          { kind: 'runTo', x: 365 },
          { kind: 'runTo', x: 436, stopOnSwitch: 'sw-t6-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Unlocks Vault Portal',
        actions: [
          { kind: 'runTo', x: 215 },
          { kind: 'jumpTo', x: 315 },
          { kind: 'runTo', x: 365 },
          { kind: 'runTo', x: 415 },
          { kind: 'waitForSwitch', switchId: 'sw-t6-1' },
          { kind: 'runTo', x: 636, stopOnSwitch: 'sw-t6-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 215 },
      { kind: 'jumpTo', x: 315 },
      { kind: 'runTo', x: 365 },
      { kind: 'runTo', x: 425 },
      { kind: 'jumpTo', x: 500 },
      { kind: 'runTo', x: 480 },
      { kind: 'waitForSwitch', switchId: 'sw-t6-2' },
      { kind: 'runTo', x: 560 },
      { kind: 'runTo', x: 655 },
      { kind: 'jumpTo', x: 840 },
    ],
  },
  'phantom-catacombs': {
    clones: [
      {
        roleLabel: 'Opens Crypt Gate',
        actions: [
          { kind: 'runTo', x: 224, stopOnSwitch: 'sw-cat-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Distracts hazard',
        actions: [
          { kind: 'runTo', x: 150 },
          { kind: 'jumpTo', x: 220 },
          { kind: 'jumpTo', x: 345 },
          { kind: 'wait', ticks: 120 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 150 },
      { kind: 'jumpTo', x: 245 },
      { kind: 'waitForSwitch', switchId: 'sw-cat-1' },
      { kind: 'wait', ticks: 100 },
      { kind: 'jumpTo', x: 455 },
      { kind: 'runTo', x: 565 },
      { kind: 'jumpTo', x: 645 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'sentinel-observatory': {
    clones: [
      {
        roleLabel: 'Cuts Exit Beam',
        actions: [
          { kind: 'runTo', x: 189, stopOnSwitch: 'sw-t7-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Lifts Gate & Baits Sentinel',
        actions: [
          { kind: 'runTo', x: 130 },
          { kind: 'jumpTo', x: 195 },
          { kind: 'jumpTo', x: 325 },
          { kind: 'runTo', x: 340, stopOnSwitch: 'sw-t7-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 130 },
      { kind: 'jumpTo', x: 230 },
      { kind: 'waitForSwitch', switchId: 'sw-t7-1' },
      { kind: 'waitForSwitch', switchId: 'sw-t7-2' },
      { kind: 'wait', ticks: 100 },
      { kind: 'jumpTo', x: 455 },
      { kind: 'runTo', x: 550 },
      { kind: 'runTo', x: 625 },
      { kind: 'jumpTo', x: 845 },
    ],
  },
  'triple-aqueduct-relay': {
    clones: [
      {
        roleLabel: 'Bridge 1 & Laser 1',
        actions: [
          { kind: 'runTo', x: 272, stopOnSwitch: 'sw-t9-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Bridge 2 & Laser 2',
        actions: [
          { kind: 'runTo', x: 165 },
          { kind: 'waitForSwitch', switchId: 'sw-t9-1' },
          { kind: 'jumpTo', x: 250 },
          { kind: 'runTo', x: 469, stopOnSwitch: 'sw-t9-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Unlocks Final Portal',
        actions: [
          { kind: 'runTo', x: 165 },
          { kind: 'waitForSwitch', switchId: 'sw-t9-1' },
          { kind: 'jumpTo', x: 250 },
          { kind: 'runTo', x: 500 },
          { kind: 'waitForSwitch', switchId: 'sw-t9-2' },
          { kind: 'jumpTo', x: 600 },
          { kind: 'runTo', x: 766, stopOnSwitch: 'sw-t9-3' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 165 },
      { kind: 'waitForSwitch', switchId: 'sw-t9-1' },
      { kind: 'jumpTo', x: 250 },
      { kind: 'runTo', x: 500 },
      { kind: 'waitForSwitch', switchId: 'sw-t9-2' },
      { kind: 'jumpTo', x: 600 },
      { kind: 'runTo', x: 770 },
      { kind: 'waitForSwitch', switchId: 'sw-t9-3' },
      { kind: 'jumpTo', x: 870 },
    ],
  },
  'sovereign-throne': {
    clones: [
      {
        roleLabel: 'Powers Bridge & Cuts Laser',
        actions: [
          { kind: 'runTo', x: 179, stopOnSwitch: 'sw-th-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Opens Final Gate & Exit',
        actions: [
          { kind: 'runTo', x: 250 },
          { kind: 'waitForSwitch', switchId: 'sw-th-1' },
          { kind: 'runTo', x: 359, stopOnSwitch: 'sw-th-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Distracts hazard',
        actions: [
          { kind: 'runTo', x: 195 },
          { kind: 'waitForSwitch', switchId: 'sw-th-1' },
          { kind: 'jumpTo', x: 280 },
          { kind: 'jumpTo', x: 390 },
          { kind: 'wait', ticks: 90 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 195 },
      { kind: 'waitForSwitch', switchId: 'sw-th-1' },
      { kind: 'jumpTo', x: 315 },
      { kind: 'waitForSwitch', switchId: 'sw-th-2' },
      { kind: 'wait', ticks: 100 },
      { kind: 'jumpTo', x: 465 },
      { kind: 'jumpTo', x: 527 },
      { kind: 'runTo', x: 650 },
      { kind: 'jumpTo', x: 780 },
      { kind: 'runTo', x: 845 },
    ],
  },
  'sovereign-singularity': {
    clones: [
      {
        roleLabel: 'Bridge 1 & Laser',
        actions: [
          { kind: 'runTo', x: 252, stopOnSwitch: 'sw-t10-1' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Bridge 2 & Decoy',
        actions: [
          { kind: 'runTo', x: 155 },
          { kind: 'waitForSwitch', switchId: 'sw-t10-1' },
          { kind: 'jumpTo', x: 245 },
          { kind: 'runTo', x: 372, stopOnSwitch: 'sw-t10-2' },
          { kind: 'wait', ticks: 20 },
        ],
      },
      {
        roleLabel: 'Retracts Final Gate',
        actions: [
          { kind: 'runTo', x: 155 },
          { kind: 'waitForSwitch', switchId: 'sw-t10-1' },
          { kind: 'jumpTo', x: 245 },
          { kind: 'runTo', x: 350 },
          { kind: 'wait', ticks: 60 },
          { kind: 'jumpTo', x: 470 },
          { kind: 'runTo', x: 525 },
          { kind: 'waitForSwitch', switchId: 'sw-t10-2' },
          { kind: 'jumpTo', x: 635 },
          { kind: 'runTo', x: 772, stopOnSwitch: 'sw-t10-3' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 155 },
      { kind: 'waitForSwitch', switchId: 'sw-t10-1' },
      { kind: 'jumpTo', x: 245 },
      { kind: 'runTo', x: 350 },
      { kind: 'waitForSwitch', switchId: 'sw-t10-2' },
      { kind: 'wait', ticks: 70 },
      { kind: 'jumpTo', x: 482 },
      { kind: 'runTo', x: 525 },
      { kind: 'jumpTo', x: 635 },
      { kind: 'runTo', x: 795 },
      { kind: 'waitForSwitch', switchId: 'sw-t10-3' },
      { kind: 'jumpTo', x: 882 },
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

export const buildSeedCommunityGhosts = (): CommunityGhost[] => {
  const tutLevel = getLevelById('clocktower-tutorial');
  const day1Level = getLevelById('clocktower-day1');
  const relayLevel = getLevelById('relay-tower');
  const vaultLevel = getLevelById('clocktower-vault');

  const tutSol = solveCampaignLevel(tutLevel);
  const day1Sol = solveCampaignLevel(day1Level);
  const relaySol = solveCampaignLevel(relayLevel);
  const vaultSol = solveCampaignLevel(vaultLevel);

  const tutGhost: GhostRun = {
    ...tutSol.ghostRuns[0]!,
    author: '[BOT] Courtyard Guide',
  };
  const day1Ghost1: GhostRun = {
    ...day1Sol.ghostRuns[0]!,
    author: '[BOT] Clockwork Echo',
  };
  const day1Ghost2: GhostRun = {
    ...day1Sol.ghostRuns[1]!,
    author: '[BOT] Sanctum Relay',
  };
  const relayGhost1: GhostRun = {
    ...relaySol.ghostRuns[0]!,
    author: '[BOT] Foundry Guide',
  };
  const vaultGhost1: GhostRun = {
    ...vaultSol.ghostRuns[0]!,
    author: '[BOT] Archive Guide',
  };
  const vaultGhost2: GhostRun = {
    ...vaultSol.ghostRuns[1]!,
    author: '[BOT] Vault Decoy',
  };

  return [
    {
      id: 'cg-day1-sw1',
      username: '[BOT] Clockwork Echo',
      levelId: 'clocktower-day1',
      title: 'Upper Balcony Laser Disabler',
      roleLabel: day1Ghost1.roleLabel,
      upvotes: 12,
      ghostRun: day1Ghost1,
    },
    {
      id: 'cg-day1-sw2',
      username: '[BOT] Sanctum Relay',
      levelId: 'clocktower-day1',
      title: 'Bridge & Portal Anchor',
      roleLabel: day1Ghost2.roleLabel,
      upvotes: 9,
      ghostRun: day1Ghost2,
    },
    {
      id: 'cg-tut-1',
      username: '[BOT] Courtyard Guide',
      levelId: 'clocktower-tutorial',
      title: 'Courtyard Switch Anchor',
      roleLabel: tutGhost.roleLabel,
      upvotes: 14,
      ghostRun: tutGhost,
    },
    {
      id: 'cg-relay-1',
      username: '[BOT] Foundry Guide',
      levelId: 'relay-tower',
      title: 'Relay Laser Breaker',
      roleLabel: relayGhost1.roleLabel,
      upvotes: 7,
      ghostRun: relayGhost1,
    },
    {
      id: 'cg-vault-1',
      username: '[BOT] Archive Guide',
      levelId: 'clocktower-vault',
      title: 'Vault Power Circuit',
      roleLabel: vaultGhost1.roleLabel,
      upvotes: 8,
      ghostRun: vaultGhost1,
    },
    {
      id: 'cg-vault-2',
      username: '[BOT] Vault Decoy',
      levelId: 'clocktower-vault',
      title: 'Sentinel Decoy Runner',
      roleLabel: vaultGhost2.roleLabel,
      upvotes: 11,
      ghostRun: vaultGhost2,
    },
  ];
};

export const buildSeedLeaderboard = (): LeaderboardEntry[] => {
  const day1Level = getLevelById('clocktower-day1');
  const day1Sol = solveCampaignLevel(day1Level);

  const day1Ghost1: GhostRun = {
    ...day1Sol.ghostRuns[0]!,
    author: '[BOT] Clockwork Echo',
  };
  const day1Ghost2: GhostRun = {
    ...day1Sol.ghostRuns[1]!,
    author: '[BOT] Sanctum Relay',
  };

  return [
    {
      rank: 1,
      username: '[BOT] Clockwork Echo',
      levelId: 'clocktower-day1',
      attempts: 3,
      timeMs: Math.round((day1Sol.ticks / 60) * 1000),
      moves: 10,
      stars: 3,
      skinId: 'chrono-mage',
      ghostRuns: [day1Ghost1, day1Ghost2],
      winningInputs: day1Sol.winningInputs,
    },
    {
      rank: 2,
      username: '[BOT] Sanctum Relay',
      levelId: 'clocktower-day1',
      attempts: 3,
      timeMs: Math.round((day1Sol.ticks / 60) * 1000) + 800,
      moves: 11,
      stars: 3,
      skinId: 'cyber-cat',
      ghostRuns: [day1Ghost1, day1Ghost2],
      winningInputs: day1Sol.winningInputs,
    },
    {
      rank: 3,
      username: '[BOT] Archive Guide',
      levelId: 'clocktower-day1',
      attempts: 4,
      timeMs: Math.round((day1Sol.ticks / 60) * 1000) + 1900,
      moves: 13,
      stars: 2,
      skinId: 'void-knight',
      ghostRuns: [day1Ghost1, day1Ghost2],
      winningInputs: day1Sol.winningInputs,
    },
  ];
};
