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
import { LEVELS, type LevelDef } from './levels';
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

/** Scripted solutions for campaign chambers, by chamber id. */
export const LEVEL_SOLUTIONS: Record<string, LevelSolutionScript> = {};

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

/**
 * Seeded bot ghosts: the first solver clone of each campaign chamber, so
 * the Ghosts page and relays have something to show before Redditors post.
 */
export const buildSeedCommunityGhosts = (): CommunityGhost[] =>
  LEVELS.flatMap((level, i) => {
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

/** Seeded leaderboard: bot runs on the first campaign chamber that solves. */
export const buildSeedLeaderboard = (): LeaderboardEntry[] => {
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
  }
  return [];
};
