import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_029, DAILY_029_SOLUTION } from '../shared/chambers/daily029';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { INPUT_JUMP, INPUT_RIGHT } from '../shared/api';

/**
 * daily-029 (Garden of Stalls) places no gold, ink or other secret. These
 * tests pin what makes the double freeze necessary: the trellis stops the
 * ride that cleared the doc's room, and ledge M is out of the terrace's
 * reach without step 3.
 */

const [ECHO_1, ECHO_2] = DAILY_029_SOLUTION.clones;
const APPROACH = DAILY_029_SOLUTION.finalPlayer.slice(0, 11);

/** Replays a solved script and returns the sim and each event's first tick. */
const replay = (
  script: LevelSolutionScript
): { sim: SimulationState; at: Record<string, number> } => {
  const sol = solveLevelWithScript(DAILY_029, script);
  const sim = createInitialSimulation(DAILY_029, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at };
};

void describe('Daily 29 (Garden of Stalls)', () => {
  void it('solves: echo 2 is frozen twice, woken by the lamp in between', () => {
    const sol = solveLevelWithScript(DAILY_029, DAILY_029_SOLUTION);
    const v = verifyRun(DAILY_029, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    assert.equal(DAILY_029.goldFragment, undefined);
    for (const drop of [0, 1]) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_029, fewer, sol.winningInputs).escaped,
        false
      );
    }
    const { sim, at } = replay(DAILY_029_SOLUTION);
    assert.equal(sim.status, 'escaped');
    // Step 2 freezes, the plate lights the lamp, it wakes 29 ticks later
    // and freezes again 59 ticks after that, as step 3 under the trellis.
    const pm = at['switch-on:pm']!;
    const woke = at['clone-purified:1']!;
    assert.ok(at['clone-fractured:1:stall']! < pm);
    assert.equal(woke - pm, 29);
    const [step1, step3] = sim.ghosts;
    assert.equal(Math.round(step1!.y + 38), 451);
    assert.equal(step3!.strain, 'stall');
    assert.equal(Math.round(step3!.y + 38), 311);
    assert.ok(step3!.x > 520);
    assert.equal(at['clone-fractured:0:stall'], 531);
  });

  void it('stops a rider on echo 2 under the trellis (the doc room’s ride)', () => {
    // Echo 2 waits on the garden floor for you, climbs step 1 with you on
    // its head and takes its long hop at once (one freeze, no lamp).
    const rideEcho: WaypointAction[] = [
      { kind: 'wait', ticks: 20 },
      ...APPROACH,
      { kind: 'runTo', x: 372 },
      { kind: 'waitUntil', tick: 600 },
      { kind: 'jumpTo', x: 454 },
      { kind: 'wait', ticks: 2 },
      { kind: 'jumpTo', x: 600, maxTicks: 40 },
    ];
    const sol = solveLevelWithScript(DAILY_029, {
      clones: [ECHO_1!, { actions: rideEcho }],
      finalPlayer: [
        ...APPROACH,
        { kind: 'runTo', x: 386 },
        { kind: 'waitUntil', tick: 560 },
        { kind: 'jumpTo', x: 386, holdJumpTicks: 6 },
        { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 200 },
        { kind: 'jumpTo', x: 780 },
        { kind: 'runTo', x: 874 },
      ],
    });
    assert.equal(sol.escaped, false);
    const sim = createInitialSimulation(DAILY_029, sol.ghostRuns);
    let rode = false;
    let highest = Infinity;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      const p = sim.player;
      // You stand on echo 2 while it carries you up from step 1.
      if (p.rideIdx === 1 && sim.ghosts[1]!.y < 400) rode = true;
      // Under the trellis your feet never rise above y 300.
      if (p.x + 28 > 472) highest = Math.min(highest, p.y + 38);
    }
    assert.ok(rode);
    assert.ok(highest >= 299.5, `feet reached ${highest}`);
    assert.equal(sim.ghosts[1]!.strain, 'stall');
  });

  void it('leaves the terrace out of reach from ledge M without step 3', () => {
    // Climb steps 1 and 2 to M, then sprint east off the pier and jump on
    // every coyote tick (and at the pier's edge).
    const toM: WaypointAction[] = [
      ...DAILY_029_SOLUTION.finalPlayer.slice(0, 17),
      { kind: 'runTo', x: 380 },
    ];
    const sol = solveLevelWithScript(DAILY_029, {
      clones: [ECHO_1!, ECHO_2!],
      finalPlayer: toM,
    });
    for (let coyote = -1; coyote <= 6; coyote += 1) {
      const sim = createInitialSimulation(DAILY_029, sol.ghostRuns);
      for (const inp of sol.winningInputs) stepSimulation(sim, inp);
      assert.equal(sim.player.groundId, 'gs-m');
      let off = -1;
      for (let t = 0; t < 200 && sim.status === 'running'; t += 1) {
        const p = sim.player;
        if (off < 0 && (coyote < 0 ? p.x >= 465 : !p.onGround)) off = t;
        const air = off < 0 ? -1 : t - off;
        const jump = air >= Math.max(0, coyote) && air < coyote + 19;
        stepSimulation(sim, INPUT_RIGHT | (jump ? INPUT_JUMP : 0));
        assert.notEqual(sim.player.groundId, 'gs-terrace');
      }
    }
  });
});
