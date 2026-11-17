import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { STAGE_082, STAGE_082_SOLUTION } from '../shared/chambers/stage082';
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

const GOLD = { x: 1620, y: 208 };
const F = STAGE_082_SOLUTION.finalPlayer;
const ECHO_1 = STAGE_082_SOLUTION.clones[0]!.actions;

/** Solves a script; replays it, logging events and who stood by the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_082, script);
  const sim = createInitialSimulation(STAGE_082, sol.ghostRuns);
  const log: string[] = [];
  let taker = '';
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    log.push(...sim.events);
    if (sim.events.includes('gold-fragment-collected')) {
      const near = (a: { x: number; y: number }) =>
        Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 20;
      taker = near(sim.player) ? 'runner' : 'echo';
      if (sim.ghosts.some(near)) taker = 'echo';
    }
  }
  const v = verifyRun(STAGE_082, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v, taker };
};

/** Wade in off the landing stage once echo 1 has moored C0, onto the quay. */
const CROSS: WaypointAction[] = [
  { kind: 'runTo', x: 398 },
  { kind: 'runTo', x: 430 },
  { kind: 'waitUntil', tick: 190 },
  { kind: 'swimTo', x: 576, maxTicks: 120 },
  { kind: 'jumpTo', x: 760 },
];
/** From the jump onto quay B to the exit (the main solution's tail). */
const TO_EXIT = F.slice(
  F.findIndex((a) => a.kind === 'jumpTo' && a.x === 1920)
);

/**
 * The secret: echo 1 moors C0, crosses and walks left into the boom lever at
 * tick 560; echo 2 stands on C1b; you ride C1a, jump onto echo 2's head
 * under the net basket, up into it for the gold, and on to quay B.
 */
const GOLD_ROUTE: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Moors C0, then frees the raft',
      actions: [
        ...ECHO_1.slice(0, -1),
        { kind: 'swimTo', x: 576, maxTicks: 120 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1232 },
        { kind: 'waitUntil', tick: 560 },
        { kind: 'runTo', x: 1150 },
        { kind: 'wait', ticks: 4 },
      ],
    },
    {
      roleLabel: 'Stands on the raft: the stool',
      actions: [
        ...CROSS,
        { kind: 'runTo', x: 1238 },
        { kind: 'jumpTo', x: 1322 },
        { kind: 'waitUntil', tick: 750 },
      ],
    },
  ],
  finalPlayer: [
    ...CROSS,
    { kind: 'runTo', x: 1238 },
    { kind: 'jumpTo', x: 1280 },
    { kind: 'waitForSwitch', switchId: 'aa-lv-boom', maxTicks: 200 },
    { kind: 'wait', ticks: 55 },
    { kind: 'jumpTo', x: 1620 },
    { kind: 'jump', holdJumpTicks: 18 },
    ...TO_EXIT,
  ],
};

void describe('Stage 82: solution and secret', () => {
  void it('the solution escapes, needs its echo, kills none and leaves the gold', () => {
    const { sol, sim, log, v } = play(STAGE_082_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.ok(!log.some((e) => /clone-died|clone-shot|snag/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.equal(verifyRun(STAGE_082, [], sol.winningInputs).escaped, false);
  });

  void it('a runner that ties C0 itself is stuck at the millrace', () => {
    const swim = F.findIndex((a) => a.kind === 'swimTo');
    const { sol } = play({
      clones: [],
      finalPlayer: [...ECHO_1.slice(0, -1), ...F.slice(swim)],
    });
    assert.equal(sol.escaped, false);
  });

  void it('the gold: off echo 2’s head into the net basket, then out', () => {
    const { sol, sim, log, v, taker } = play(GOLD_ROUTE);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.equal(taker, 'runner');
    assert.ok(!log.some((e) => /clone-died|clone-shot|snag/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('a plain jump off the raft never reaches the gold', () => {
    const shot = F.findIndex((a) => a.kind === 'waitForSwitch');
    for (const stance of [1290, 1310, 1330]) {
      const sol = solveLevelWithScript(STAGE_082, {
        clones: STAGE_082_SOLUTION.clones,
        finalPlayer: [
          ...F.slice(0, shot + 1),
          { kind: 'runTo', x: stance, maxTicks: 20 },
        ],
      });
      for (let t = 0; t < 180; t += 3) {
        const sim = createInitialSimulation(STAGE_082, sol.ghostRuns);
        for (const inp of sol.winningInputs) stepSimulation(sim, inp);
        for (let i = 0; i < t + 50; i += 1) {
          const jump = i >= t && i < t + 20 ? INPUT_JUMP : INPUT_NONE;
          stepSimulation(sim, jump | (stance === 1330 ? INPUT_RIGHT : 0));
        }
        assert.equal(sim.goldFragmentCollected ?? false, false);
      }
    }
  });
});
