import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_135, STAGE_135_SOLUTION } from '../shared/chambers/stage135';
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

/** Solves a script and replays it like the server. */
const solveAndVerify = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_135, script);
  return {
    sol,
    v: verifyRun(STAGE_135, sol.ghostRuns, sol.winningInputs),
  };
};

const ECHO_1 = STAGE_135_SOLUTION.clones[0]!;

/** Echo 2 with extra actions after it lands on the catch shelf. */
const echo2 = (after: WaypointAction[] = [], jumpAt?: number) => ({
  roleLabel: 'echo 2',
  actions: [
    { kind: 'walk', dir: 1, ticks: 312 } as WaypointAction,
    ...(jumpAt ? [{ kind: 'waitUntil', tick: jumpAt } as WaypointAction] : []),
    {
      kind: 'jumpTo',
      x: 1540,
      holdJumpTicks: 30,
      maxTicks: 120,
    } as WaypointAction,
    ...after,
  ],
});

void describe('Stage 135 (Penumbra): the eclipse', () => {
  void it('solves: echo 2 stalls over the pit in the dark, the light drops it onto P2', () => {
    const { sol, v } = solveAndVerify(STAGE_135_SOLUTION);
    assert.equal(v.escaped, true);
    assert.notEqual(v.goldFragmentCollected, true);
    // Replay: the stall comes in the dark and the release 30 ticks after light.
    const sim = createInitialSimulation(STAGE_135, sol.ghostRuns);
    const at: Record<string, number> = {};
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) at[e] ??= sim.tick;
    }
    assert.equal(at['rift-fracture:rf-pit:1'], 358);
    assert.equal(at['eclipse-light'], 481);
    assert.equal(at['clone-purified:1'], 510);
    assert.ok((at['switch-on:P2'] ?? 0) > 510);
    // Echo 1 crossed the band in the light without stalling.
    assert.equal(at['clone-fractured:0:stall'], undefined);
  });

  void it('echo 1 dawdling into the dark freezes in the band (G1 stays shut)', () => {
    const { v } = solveAndVerify({
      clones: [
        {
          roleLabel: 'late',
          actions: [
            { kind: 'waitUntil', tick: 250 },
            { kind: 'walk', dir: 1, ticks: 140 },
          ],
        },
        STAGE_135_SOLUTION.clones[1]!,
      ],
      finalPlayer: STAGE_135_SOLUTION.finalPlayer,
    });
    assert.equal(v.escaped, false);
  });

  void it('echo 2 jumping in the light falls through, and the shelf is a dead end', () => {
    // Echo 2 jumps at 480 (light) and lands on P2 with no stall. You jump
    // into the pit after it and try to climb out on its head: 112 px.
    for (const land of [1500, 1560, 1600]) {
      const { v } = solveAndVerify({
        clones: [ECHO_1, echo2([], 480)],
        finalPlayer: [
          { kind: 'runTo', x: 1298, maxTicks: 400 },
          { kind: 'waitUntil', tick: 560 },
          { kind: 'jumpTo', x: land, maxTicks: 120 },
          { kind: 'jumpTo', x: 1539, maxTicks: 80 },
          { kind: 'jumpTo', x: 1700, maxTicks: 120 },
          { kind: 'runTo', x: 1874 },
        ],
      });
      assert.equal(v.escaped, false, `into the pit at ${land}`);
    }
  });

  void it('no vault off echo 2 at the lip clears the pit in the light', () => {
    for (const off of [2, 6, 10, 14, 18, 22, 26]) {
      const { v } = solveAndVerify({
        clones: [ECHO_1, echo2([], 480)],
        finalPlayer: [
          { kind: 'runTo', x: 1200, maxTicks: 400 },
          { kind: 'jumpTo', x: 1296, maxTicks: 80 },
          { kind: 'waitUntil', tick: 480 + off },
          { kind: 'jumpTo', x: 1720, holdJumpTicks: 30, maxTicks: 160 },
          { kind: 'waitForSwitch', switchId: 'P2', maxTicks: 400 },
          { kind: 'runTo', x: 1874 },
        ],
      });
      assert.equal(v.escaped, false, `rider jump +${off}`);
    }
  });

  void it('the gold on the shelf: echo 2 walks back west for it after it lands', () => {
    const { v } = solveAndVerify({
      clones: [ECHO_1, echo2([{ kind: 'runTo', x: 1462, maxTicks: 60 }])],
      finalPlayer: STAGE_135_SOLUTION.finalPlayer,
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });
});
