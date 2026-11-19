import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_132, STAGE_132_SOLUTION } from '../shared/chambers/stage132';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const GOLD = STAGE_132.goldFragment!;

/** An echo death of any kind (stalls are fine). */
const DEATH = /clone-(shattered|shorted|died|shot|crushed|drowned)|player-died/;

/** Solves a script; replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_132, script);
  const sim = createInitialSimulation(STAGE_132, sol.ghostRuns);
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
  const v = verifyRun(STAGE_132, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v, taker };
};

/**
 * The gold, on the governor's west spoke: while echo 1's tie holds the
 * governor (its 2 s), its rings are fixed hook points. From x 219 hook the
 * west ring (460, 160) at 45°, reel up and take the gold, drop, then stop
 * the governor yourself from the mark for the gate (a ring passes the
 * rim's bottom every 3 s). Your chain snaps 2 s later and is back before
 * R-x.
 */
const GOLD_ROUTE: LevelSolutionScript = {
  clones: STAGE_132_SOLUTION.clones,
  finalPlayer: [
    { kind: 'runTo', x: 219 },
    { kind: 'waitForGear', id: 'gov', until: 'stopped' },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 50 },
    { kind: 'chain', action: 'release' },
    { kind: 'runTo', x: 335, maxTicks: 200 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForGear', id: 'gov', until: 'ring', deg: 98 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
    { kind: 'waitForGear', id: 'gov', until: 'stopped' },
    { kind: 'runTo', x: 1540, maxTicks: 600 },
    { kind: 'jumpTo', x: 1639 },
    { kind: 'runTo', x: 1639 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 60 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 60 },
  ],
};

void describe('stage 132 secrets', () => {
  void it('the main solution leaves the gold where it is', () => {
    const { sim, v, log } = play(STAGE_132_SOLUTION);
    assert.equal(v.escaped, true);
    assert.equal(sim.goldFragmentCollected, false);
    assert.ok(!log.some((l) => DEATH.test(l)));
  });

  void it('the gold is reachable from the halted governor, and the run still escapes', () => {
    const { sim, v, log, taker } = play(GOLD_ROUTE);
    assert.equal(v.escaped, true);
    assert.equal(sim.goldFragmentCollected, true);
    assert.equal(taker, 'runner');
    assert.ok(!log.some((l) => DEATH.test(l)));
  });

  void it('no plain jump from the floor reaches it', () => {
    // A full jump's apex puts the centre ~106 px over the hand line (401).
    const apex = 401 - 106;
    assert.ok(apex - GOLD.y > 30 + 60);
  });
});
