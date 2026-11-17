import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_071, STAGE_071_SOLUTION } from '../shared/chambers/stage071';
import { STAGE_072, STAGE_072_SOLUTION } from '../shared/chambers/stage072';
import { STAGE_075, STAGE_075_SOLUTION } from '../shared/chambers/stage075';
import type { LevelDef } from '../shared/levels';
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

/** Solves a script and replays it like the server: escape and gold. */
const solveAndVerify = (level: LevelDef, script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(level, script);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs);
};

/** The solution's events, for "no echo dies" and who took the gold. */
const solutionEvents = (level: LevelDef, script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    log.push(...sim.events);
  }
  return { sol, sim, log };
};

const CASES: Array<[string, LevelDef, LevelSolutionScript]> = [
  ['71', STAGE_071, STAGE_071_SOLUTION],
  ['72', STAGE_072, STAGE_072_SOLUTION],
  ['75', STAGE_075, STAGE_075_SOLUTION],
];

void describe('Stages 71, 72 and 75: solutions and secrets', () => {
  for (const [n, level, script] of CASES) {
    void it(`stage ${n}: escapes, needs both echoes, kills none, and leaves the gold`, () => {
      const { sol, sim, log } = solutionEvents(level, script);
      assert.equal(sol.escaped, true);
      assert.ok(
        !log.some((e) => /clone-died|clone-shot|gold-fragment/.test(e))
      );
      assert.ok(sim.ghosts.every((g) => g.alive));
      assert.equal(
        verifyRun(level, sol.ghostRuns, sol.winningInputs)
          .goldFragmentCollected ?? false,
        false
      );
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.equal(
          verifyRun(level, fewer, sol.winningInputs).escaped,
          false,
          `stage ${n} clears without echo ${drop + 1}`
        );
      }
    });
  }

  // Stage 71: from G3 to the chasm's lip, then the dare or the floor.
  const F71 = STAGE_071_SOLUTION.finalPlayer;
  const TO_LIP = F71.slice(
    0,
    F71.findIndex((a) => a.kind === 'runTo' && a.x === 2240)
  );

  void it('stage 71: the gold is a running jump off the lip into ring Ga, out by Hb', () => {
    const v = solveAndVerify(STAGE_071, {
      clones: STAGE_071_SOLUTION.clones,
      finalPlayer: [
        ...TO_LIP,
        { kind: 'runTo', x: 2240, maxTicks: 400 },
        { kind: 'runTo', x: 2300, maxTicks: 60 },
        { kind: 'jumpTo', x: 2700, maxTicks: 300 },
        { kind: 'runTo', x: 2834, maxTicks: 300 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 71: ring Ha hangs out of reach of the far floor, so the case is not a back door', () => {
    const v = solveAndVerify(STAGE_071, {
      clones: STAGE_071_SOLUTION.clones,
      finalPlayer: [
        ...F71.slice(0, -2),
        { kind: 'runTo', x: 2660 },
        { kind: 'jumpTo', x: 2740 },
        { kind: 'runTo', x: 2834, maxTicks: 300 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
  });

  // Stage 72: once echo 2 stands calm on P2, back over the chasm.
  const F72 = STAGE_072_SOLUTION.finalPlayer;
  const CALMED = F72.slice(0, -3);
  const toDoor: WaypointAction[] = [
    { kind: 'runTo', x: 1345, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ];

  void it('stage 72: the gold shelf is a jump off the calmed echo’s head', () => {
    const v = solveAndVerify(STAGE_072, {
      clones: STAGE_072_SOLUTION.clones,
      finalPlayer: [
        ...CALMED,
        { kind: 'jumpTo', x: 1500 },
        { kind: 'runTo', x: 1470 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'jumpTo', x: 1440 },
        ...toDoor,
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 72: from the floor the shelf and its gold are out of reach', () => {
    const v = solveAndVerify(STAGE_072, {
      clones: STAGE_072_SOLUTION.clones,
      finalPlayer: [
        ...CALMED,
        { kind: 'jumpTo', x: 1500 },
        { kind: 'runTo', x: 1420 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'runTo', x: 1470 },
        { kind: 'jumpTo', x: 1470 },
        ...toDoor,
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
  });

  void it('stage 72: without the calming shot the feral waits at the brink, off P2', () => {
    const sol = solveLevelWithScript(STAGE_072, {
      clones: STAGE_072_SOLUTION.clones,
      finalPlayer: [...F72.slice(0, 10), { kind: 'wait', ticks: 300 }],
    });
    const sim = createInitialSimulation(STAGE_072, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.ghosts[1]!.strain, 'feral');
    assert.equal(sim.activeSwitches['p2'] ?? false, false);
  });

  void it('stage 72: waiting at the door for the feral to cross P2 gets you caught', () => {
    const sol = solveLevelWithScript(STAGE_072, {
      clones: STAGE_072_SOLUTION.clones,
      finalPlayer: [
        ...F72.slice(0, 5),
        { kind: 'runTo', x: 1150, maxTicks: 300 },
        { kind: 'jumpTo', x: 1345 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.equal(sol.escaped, false);
    assert.equal(sol.failReason, 'Caught by a feral echo!');
  });

  // Stage 75: board the lift on echo 2's head as it rises.
  const RIDE: WaypointAction[] = [
    { kind: 'runTo', x: 250 },
    { kind: 'waitUntil', tick: 205 },
    { kind: 'jumpTo', x: 320 },
    { kind: 'waitUntil', tick: 316 },
    { kind: 'jumpTo', x: 320 },
  ];

  void it('stage 75: the gold ledge is a jump off echo 2’s head at the top of the lift', () => {
    const v = solveAndVerify(STAGE_075, {
      clones: STAGE_075_SOLUTION.clones,
      finalPlayer: [
        ...RIDE,
        { kind: 'runTo', x: 520 },
        { kind: 'runTo', x: 610, maxTicks: 200 },
        ...STAGE_075_SOLUTION.finalPlayer.slice(1),
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 75: riding the lift alone, the jump falls short of the gold', () => {
    const sol = solveLevelWithScript(STAGE_075, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 250 },
        { kind: 'waitUntil', tick: 196 },
        { kind: 'jumpTo', x: 320, holdJumpTicks: 6 },
        { kind: 'runTo', x: 320 },
        { kind: 'waitUntil', tick: 316 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const sim = createInitialSimulation(STAGE_075, []);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.goldFragmentCollected ?? false, false);
  });

  void it('stage 75: the 280 px chasm can’t be jumped, and a vault off an echo jumping in the grey static is no vault', () => {
    for (const x of [600, 620, 630]) {
      const v = solveAndVerify(STAGE_075, {
        clones: [
          {
            actions: [
              { kind: 'runTo', x },
              { kind: 'jumpTo', x: x + 4 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: x - 60 },
          { kind: 'jumpTo', x, maxTicks: 30 },
          { kind: 'jumpTo', x: 1000, maxTicks: 120 },
          { kind: 'runTo', x: 1000 },
        ],
      });
      assert.equal(v.escaped, false);
    }
    const leap = solveLevelWithScript(STAGE_075, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 620 },
        { kind: 'jumpTo', x: 1000, maxTicks: 120 },
      ],
    });
    assert.equal(leap.failReason, 'Fell into the Clocktower Abyss!');
  });
});
