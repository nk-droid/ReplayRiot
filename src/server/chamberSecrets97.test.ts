import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { STAGE_097, STAGE_097_SOLUTION } from '../shared/chambers/stage097';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const GOLD = { x: 1480, y: 244 };
const F = STAGE_097_SOLUTION.finalPlayer;
const ECHO_1 = STAGE_097_SOLUTION.clones[0]!.actions;

/** Solves a script; replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_097, script);
  const sim = createInitialSimulation(STAGE_097, sol.ghostRuns);
  const log: string[] = [];
  let taker = '';
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (sim.events.includes('gold-fragment-collected')) {
      const near = (a: { x: number; y: number }) =>
        Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
      taker = near(sim.player) ? 'runner' : 'echo';
      if (sim.ghosts.some(near)) taker = 'echo';
    }
  }
  const v = verifyRun(STAGE_097, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v, taker };
};

/** The runner's route up to (and including) the hop onto the far floor. */
const TO_FAR = F.slice(
  0,
  F.findIndex((a) => a.kind === 'jumpTo' && a.x === 1470) + 1
);

/**
 * The secret: echo 2 runs your route one step behind echo 1 and stops under
 * the ledge; you run 12 ticks further back, jump from its head onto the
 * ledge for the gold, and go on over echo 1 in the stall.
 */
const GOLD_ROUTE: LevelSolutionScript = {
  clones: [
    { roleLabel: 'Takes the stall', actions: ECHO_1 },
    {
      roleLabel: 'Stands under the ledge: the stool',
      actions: [...TO_FAR, { kind: 'runTo', x: 1490 }],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 290 },
    { kind: 'waitForLaser', laserId: 'cs-l1', on: false, maxTicks: 200 },
    { kind: 'wait', ticks: 26 },
    { kind: 'runTo', x: 962 },
    { kind: 'waitUntil', tick: 352 },
    { kind: 'runTo', x: 1026 },
    { kind: 'jumpTo', x: 1130, holdJumpTicks: 1 },
    { kind: 'waitUntil', tick: 386 },
    { kind: 'runTo', x: 1186 },
    { kind: 'jumpTo', x: 1320, holdJumpTicks: 1 },
    { kind: 'runTo', x: 1360 },
    { kind: 'jumpTo', x: 1450, holdJumpTicks: 1 },
    { kind: 'jumpTo', x: 1490 },
    { kind: 'jumpTo', x: 1500 },
    { kind: 'runTo', x: 1560 },
    { kind: 'runTo', x: 1834, maxTicks: 400 },
  ] satisfies WaypointAction[],
};

void describe('Stage 97: solution and secret', () => {
  void it('the solution escapes, needs its echo, kills none and leaves the gold', () => {
    const { sol, sim, log, v } = play(STAGE_097_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.ok(!log.some((e) => /clone-|player-died|snag/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.equal(verifyRun(STAGE_097, [], sol.winningInputs).escaped, false);
  });

  void it('the bar: GS2 breaks at 10 and 490 and stands only in 370–489', () => {
    const { log } = play(STAGE_097_SOLUTION);
    const breaks = log.filter((e) => e.endsWith('glass-break:cs-gs2'));
    const regrows = log.filter((e) => e.endsWith('glass-regrow:cs-gs2'));
    assert.deepEqual(
      breaks.map((e) => Number(e.split(' ')[0])),
      [10, 490]
    );
    assert.deepEqual(
      regrows.map((e) => Number(e.split(' ')[0])),
      [370]
    );
  });

  void it('a full running jump off GS1 never reaches the far floor', () => {
    const onGs1: WaypointAction[] = [
      { kind: 'runTo', x: 290 },
      { kind: 'waitForLaser', laserId: 'cs-l1', on: false, maxTicks: 200 },
      { kind: 'runTo', x: 1026 },
      { kind: 'jumpTo', x: 1134, holdJumpTicks: 1 },
      { kind: 'runTo', x: 1134 },
    ];
    // GS2 gone and no Drummer in the way: only the gap decides.
    const level = {
      ...STAGE_097,
      bats: [],
      platforms: STAGE_097.platforms.filter((p) => p.id !== 'cs-gs2'),
    };
    const sol = solveLevelWithScript(level, { clones: [], finalPlayer: onGs1 });
    for (let k = 0; k < 40; k += 1) {
      for (const hold of [12, 18, 30]) {
        const sim = createInitialSimulation(level, []);
        for (const inp of sol.winningInputs) stepSimulation(sim, inp);
        for (let t = 0; t < 140 && sim.status === 'running'; t += 1) {
          const jump = t >= k && t < k + hold ? INPUT_JUMP : INPUT_NONE;
          stepSimulation(sim, INPUT_RIGHT | jump);
          if (t > k + 2 && sim.player.onGround) break;
        }
        const landed = sim.status === 'running' && sim.player.x + 14 > 1400;
        assert.equal(landed, false, `jump at ${k}, hold ${hold}`);
      }
    }
  });

  void it('the gold: off echo 2’s head onto the ledge, then out', () => {
    const { sol, sim, log, v, taker } = play(GOLD_ROUTE);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.equal(taker, 'runner');
    assert.ok(!log.some((e) => /clone-|player-died|snag/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('a jump from the far floor never reaches the gold', () => {
    const sol = solveLevelWithScript(STAGE_097, {
      clones: STAGE_097_SOLUTION.clones,
      finalPlayer: TO_FAR,
    });
    for (const stance of [1460, 1480, 1500]) {
      for (let t = 0; t < 60; t += 4) {
        const sim = createInitialSimulation(STAGE_097, sol.ghostRuns);
        for (const inp of sol.winningInputs) stepSimulation(sim, inp);
        for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
          const cx = sim.player.x + 14;
          const move = cx < stance - 2 ? INPUT_RIGHT : INPUT_NONE;
          const jump = i >= t && i < t + 30 ? INPUT_JUMP : INPUT_NONE;
          stepSimulation(sim, move | jump);
        }
        assert.equal(sim.goldFragmentCollected, false, `at ${stance}, ${t}`);
      }
    }
  });
});
