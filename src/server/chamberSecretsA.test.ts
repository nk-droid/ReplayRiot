import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_LEFT, INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { STAGE_043 } from '../shared/chambers/stage043';
import { STAGE_047, STAGE_047_SOLUTION } from '../shared/chambers/stage047';
import { STAGE_049, STAGE_049_SOLUTION } from '../shared/chambers/stage049';
import { STAGE_052, STAGE_052_SOLUTION } from '../shared/chambers/stage052';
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

/** Solve a script, then replay it the way the server does. */
const verifyScript = (level: LevelDef, script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(level, script);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs);
};

/** Index of the first waypoint matching `match` (fails the test if absent). */
const indexOf = (
  actions: WaypointAction[],
  match: (a: WaypointAction) => boolean
): number => {
  const i = actions.findIndex(match);
  assert.ok(i >= 0, 'waypoint not found in the scripted solution');
  return i;
};

void describe('Chamber secrets: stages 43, 47, 49, 52', () => {
  void it('stage 43: a released cw-s at its rail foot can be jumped onto and ridden to the loft fragment', () => {
    const cwS = STAGE_043.counterweights?.find((c) => c.id === 'cw-s');
    assert.ok(cwS);
    const sim = createInitialSimulation(STAGE_043, []);
    // Reeled down to its rail foot and let go: it starts back up at 120 px/s.
    sim.chain!.weights['cw-s']!.y = cwS.bottom;
    sim.player.x = 620 - 14;
    sim.player.y = 420 - 38;
    sim.player.onGround = true;
    let mounted = false;
    for (let i = 0; i < 40 && !mounted; i += 1) {
      stepSimulation(sim, INPUT_RIGHT | INPUT_JUMP);
      mounted = sim.player.groundId === 'cw-cw-s';
    }
    assert.equal(mounted, true, 'the runner lands on the rising weight');
    for (
      let i = 0;
      i < 120 && sim.chain!.weights['cw-s']!.y > cwS.rest + 1;
      i += 1
    ) {
      stepSimulation(sim, INPUT_NONE);
    }
    for (let i = 0; i < 40 && !sim.goldFragmentCollected; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
    }
    assert.equal(sim.goldFragmentCollected, true);
    assert.equal(sim.status, 'running');
  });

  void it('stage 47: no jump west off step-1 lands on the loft; the S-h lift still reaches the fragment', () => {
    let landings = 0;
    for (let delay = 0; delay <= 16; delay += 2) {
      for (let hold = 4; hold <= 18; hold += 2) {
        const sim = createInitialSimulation(STAGE_047, []);
        sim.player.x = 840 - 14;
        sim.player.y = 340 - 38;
        sim.player.onGround = true;
        for (let t = 0; t < 120 && sim.status === 'running'; t += 1) {
          const jump = t >= delay && t < delay + hold ? INPUT_JUMP : 0;
          stepSimulation(sim, INPUT_LEFT | jump);
          if (sim.player.groundId === 'loft') {
            landings += 1;
            break;
          }
        }
      }
    }
    assert.equal(landings, 0, 'the loft is reachable only by the secret lift');

    // The secret: tie S-h to R-h across C1's line, ride G-h to the loft,
    // untie between bolts, carry on. Echo 2 is recorded one cycle later.
    const fp = STAGE_047_SOLUTION.finalPlayer;
    const resume = indexOf(fp, (a) => a.kind === 'runTo' && a.x === 780);
    const echo2 = STAGE_047_SOLUTION.clones[1]!;
    const secret: LevelSolutionScript = {
      clones: [
        STAGE_047_SOLUTION.clones[0]!,
        { ...echo2, actions: [{ kind: 'wait', ticks: 360 }, ...echo2.actions] },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitForCannon', id: 'c1', until: 'clear' },
        { kind: 'jumpTo', x: 456 },
        { kind: 'runTo', x: 456 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 500 },
        { kind: 'wait', ticks: 10 },
        { kind: 'jump' },
        { kind: 'waitForMover', moverId: 'g-h', at: 'end', maxTicks: 200 },
        { kind: 'runTo', x: 610 },
        { kind: 'waitForCannon', id: 'c1' },
        { kind: 'waitForCannon', id: 'c1', until: 'clear' },
        { kind: 'runTo', x: 458 },
        { kind: 'chain', action: 'untie' },
        { kind: 'runTo', x: 440 },
        { kind: 'waitForCannon', id: 'c1' },
        { kind: 'wait', ticks: 4 },
        { kind: 'jumpTo', x: 640 },
        ...fp.slice(resume),
      ],
    };
    const v = verifyScript(STAGE_047, secret);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 49: the cache behind W-s is sealed until a bomb opens it', () => {
    const plain = verifyScript(STAGE_049, STAGE_049_SOLUTION);
    assert.equal(plain.escaped, true, plain.failReason);
    assert.equal(plain.goldFragmentCollected, undefined);
    assert.equal(plain.collectedInkCaches, undefined);

    // After W2 falls: reel the spare B-s through Z2, push it to W-s, step clear.
    const fp = STAGE_049_SOLUTION.finalPlayer;
    const main = fp.slice(0, fp.length - 2);
    const secret = verifyScript(STAGE_049, {
      clones: STAGE_049_SOLUTION.clones,
      finalPlayer: [
        ...main,
        { kind: 'runTo', x: 1526 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 2 },
        { kind: 'runTo', x: 1356, maxTicks: 60 },
        { kind: 'runTo', x: 1460 },
        { kind: 'waitForBreakable', id: 'w-s', maxTicks: 300 },
        { kind: 'runTo', x: 1200, maxTicks: 300 },
        { kind: 'wait', ticks: 2 },
        { kind: 'runTo', x: 1834, maxTicks: 400 },
        { kind: 'wait', ticks: 20 },
      ],
    });
    assert.equal(secret.escaped, true, secret.failReason);
    assert.equal(secret.goldFragmentCollected, true);
    assert.deepEqual(secret.collectedInkCaches, ['ink-49']);
  });

  void it('stage 52: the fragment is walled in behind D-s; only the T-s route takes it', () => {
    const fp = STAGE_052_SOLUTION.finalPlayer;
    const k =
      indexOf(fp, (a) => a.kind === 'waitForSwitch' && a.switchId === 't2') + 1;

    // A hop onto the shelf's east end with D-s shut.
    const eastHop = verifyScript(STAGE_052, {
      clones: STAGE_052_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, k),
        { kind: 'runTo', x: 1470 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'jumpTo', x: 1520 },
        ...fp.slice(k),
      ],
    });
    assert.equal(eastHop.escaped, true, eastHop.failReason);
    assert.equal(eastHop.goldFragmentCollected, undefined);

    // Echo 1 holds T-s after its shot; the runner steps through D-s.
    const echo1 = STAGE_052_SOLUTION.clones[0]!;
    const docSecret = verifyScript(STAGE_052, {
      clones: [
        {
          ...echo1,
          actions: [
            ...echo1.actions,
            { kind: 'wait', ticks: 10 },
            { kind: 'runTo', x: 260 },
          ],
        },
        STAGE_052_SOLUTION.clones[1]!,
      ],
      finalPlayer: [
        ...fp.slice(0, k),
        { kind: 'runTo', x: 1262 },
        { kind: 'jumpTo', x: 1345 },
        { kind: 'runTo', x: 1420 },
        { kind: 'runTo', x: 1300 },
        { kind: 'runTo', x: 1599 },
        ...fp.slice(k + 1),
      ],
    });
    assert.equal(docSecret.escaped, true, docSecret.failReason);
    assert.equal(docSecret.goldFragmentCollected, true);
  });
});
