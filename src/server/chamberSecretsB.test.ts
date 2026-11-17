import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_056, STAGE_056_SOLUTION } from '../shared/chambers/stage056';
import { STAGE_060, STAGE_060_SOLUTION } from '../shared/chambers/stage060';
import { STAGE_067, STAGE_067_SOLUTION } from '../shared/chambers/stage067';
import { STAGE_068, STAGE_068_SOLUTION } from '../shared/chambers/stage068';
import { STAGE_070, STAGE_070_SOLUTION } from '../shared/chambers/stage070';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { timerWaitDone } from '../shared/timers';

/** Solves a script and replays it like the server: escape and gold. */
const solveAndVerify = (level: LevelDef, script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(level, script);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs);
};

const centreX = (sim: SimulationState, ghost?: number): number =>
  (ghost === undefined ? sim.player : sim.ghosts[ghost]!).x + 14;

/** Walk toward x (2 px dead zone). */
const steer = (d: number): InputBitmask =>
  d > 2 ? INPUT_RIGHT : d < -2 ? INPUT_LEFT : INPUT_NONE;

void describe('Chamber secrets (stages 56, 60, 67, 68, 70)', () => {
  void it('stage 56: the niche gold is an echo-step leap off the turning lift, and you still escape', () => {
    const archer = solveLevelWithScript(STAGE_056, {
      clones: [STAGE_056_SOLUTION.clones[0]!],
      finalPlayer: [],
    }).ghostRuns[0]!;
    // Echo 2 rides the lift as a step until tick 70, lands on C, holds P3.
    const s2 = createInitialSimulation(STAGE_056, [archer]);
    let phase = 0;
    for (let t = 0; t < 400; t += 1) {
      const me = s2.player;
      let inp: InputBitmask = INPUT_NONE;
      if (t < 70) inp = steer(s2.movers['lift']!.x + 54 - centreX(s2));
      else if (phase === 0) {
        inp = me.onGround ? INPUT_RIGHT : steer(240 - centreX(s2));
        if (me.onGround && me.groundId === 'cr-c') phase = 1;
      } else if (phase === 1) {
        inp = steer(230 - centreX(s2));
        if (me.onGround && me.groundId !== 'cr-c') phase = 2;
      } else if (phase === 2) {
        inp = steer(360 - centreX(s2));
        if (Math.abs(360 - centreX(s2)) <= 3 && me.onGround) phase = 3;
      } else if (timerWaitDone(s2, { id: 't3', until: 'on' })) break;
      stepSimulation(s2, inp);
    }
    const ghosts: GhostRun[] = [archer, buildGhostRunFromState(s2, 'b', 2)];
    // You hop onto echo 2's head, leap left for the gold, steer back aboard,
    // shoot T2 at tick 160 and ride on to the door.
    const sim = createInitialSimulation(STAGE_056, ghosts);
    let got = -1;
    let back = -1;
    for (let t = 0; t < 600 && sim.status === 'running'; t += 1) {
      const me = sim.player;
      let inp: InputBitmask;
      if (t < 32) inp = steer(sim.movers['lift']!.x + 84 - centreX(sim));
      else if (t < 48) inp = INPUT_JUMP | steer(centreX(sim, 1) - centreX(sim));
      else if (t < 64) inp = steer(centreX(sim, 1) - centreX(sim));
      else if (got < 0)
        inp = (t < 82 ? INPUT_JUMP : 0) | (t >= 68 ? INPUT_LEFT : 0);
      else if (back < 0) inp = INPUT_RIGHT;
      else if (t < 159) inp = steer(sim.movers['lift']!.x + 60 - centreX(sim));
      else if (t === 159) inp = INPUT_RIGHT;
      else if (t === 160) inp = INPUT_FIRE;
      else if (sim.movers['lift']!.x < 734) inp = INPUT_NONE;
      else inp = INPUT_RIGHT;
      stepSimulation(sim, inp);
      if (got < 0 && sim.goldFragmentCollected) got = t;
      if (
        got >= 0 &&
        back < 0 &&
        me.onGround &&
        (me.groundId === 'lift' || me.rideIdx >= 0)
      )
        back = t;
    }
    const v = verifyRun(STAGE_056, ghosts, sim.recordedInputs);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.equal(
      verifyRun(STAGE_056, [ghosts[1]!], sim.recordedInputs).escaped,
      false
    );
    assert.equal(
      verifyRun(STAGE_056, [ghosts[0]!], sim.recordedInputs).escaped,
      false
    );
  });

  void it('stage 60: a hop onto the PD ledge no longer takes the gold', () => {
    const v = solveAndVerify(STAGE_060, {
      clones: STAGE_060_SOLUTION.clones,
      finalPlayer: [
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 1040 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1130 },
        { kind: 'jumpTo', x: 1290 },
        { kind: 'runTo', x: 1520 },
        { kind: 'waitForSwitch', switchId: 'px', maxTicks: 400 },
        { kind: 'runTo', x: 1874 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.notEqual(v.goldFragmentCollected, true);
  });

  void it('stage 60: an Echo Vault off echo 2 by the PD ledge takes the gold', () => {
    const v = solveAndVerify(STAGE_060, {
      clones: [
        STAGE_060_SOLUTION.clones[0]!,
        {
          actions: [
            { kind: 'runTo', x: 975 },
            { kind: 'waitUntil', tick: 360 },
            { kind: 'jump', holdJumpTicks: 18 },
            { kind: 'runTo', x: 1150 },
            { kind: 'runTo', x: 1736, maxTicks: 400 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 935 },
        { kind: 'waitUntil', tick: 320 },
        { kind: 'jumpTo', x: 975 },
        { kind: 'waitUntil', tick: 384 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'runTo', x: 1130 },
        { kind: 'jumpTo', x: 1290 },
        { kind: 'runTo', x: 1520 },
        { kind: 'waitForSwitch', switchId: 'px', maxTicks: 400 },
        { kind: 'runTo', x: 1874 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  // Up the lift on echo 2's head and onto the right gallery's walk.
  const TO_RIGHT_GALLERY = STAGE_067_SOLUTION.finalPlayer.slice(0, 11);

  void it('stage 67: off echo 1’s head on PR you rise through the secret ledge for the gold', () => {
    const v = solveAndVerify(STAGE_067, {
      clones: STAGE_067_SOLUTION.clones,
      finalPlayer: [
        ...TO_RIGHT_GALLERY,
        { kind: 'jumpTo', x: 1598 },
        { kind: 'runTo', x: 1600 },
        { kind: 'jump' },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 67: a jump off block R no longer goes over the pillar to the gold', () => {
    const sol = solveLevelWithScript(STAGE_067, {
      clones: STAGE_067_SOLUTION.clones,
      finalPlayer: [
        ...TO_RIGHT_GALLERY,
        { kind: 'runTo', x: 1620 },
        { kind: 'jump' },
        { kind: 'runTo', x: 1440 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'jumpTo', x: 1620 },
        { kind: 'jumpTo', x: 1700 },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    });
    const sim = createInitialSimulation(STAGE_067, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.goldFragmentCollected, false);
  });

  /** Stage 68: the solution's climb onto E, then (after `wait`) a hop for the cage. */
  const cageHop = (wait: number) => {
    const climb = STAGE_068_SOLUTION.finalPlayer.slice(0, -2);
    const sol = solveLevelWithScript(STAGE_068, {
      clones: STAGE_068_SOLUTION.clones,
      finalPlayer: [
        ...climb,
        { kind: 'jumpTo', x: 180 },
        { kind: 'wait', ticks: wait },
      ],
    });
    const sim = createInitialSimulation(STAGE_068, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    for (let j = 0; j < 40; j += 1) {
      if (Math.abs(centreX(sim) - 181) <= 1 && sim.player.onGround) break;
      stepSimulation(sim, steer(181 - centreX(sim)));
    }
    // Up beside the cage, then left onto its ledge and back down to the door.
    for (let j = 0; j < 120 && sim.status === 'running'; j += 1) {
      stepSimulation(
        sim,
        (j < 18 ? INPUT_JUMP : 0) | (j >= 22 ? INPUT_LEFT : 0)
      );
    }
    return {
      sim,
      v: verifyRun(STAGE_068, sol.ghostRuns, sim.recordedInputs),
    };
  };

  void it('stage 68: the cage opens with G2, so the gold is a dash inside T2’s 4 s', () => {
    const { v } = cageHop(0);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('stage 68: once T2 runs out the bars are down and the gold stays caged', () => {
    const { sim, v } = cageHop(120);
    assert.equal(v.escaped, true);
    assert.equal(sim.goldFragmentCollected, false);
  });

  // Over the crimson bath, then the R1 haul onto perch 1.
  const ONTO_PERCH_1: WaypointAction[] = [
    ...STAGE_070_SOLUTION.finalPlayer.slice(0, 3),
    { kind: 'runTo', x: 680 },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'reel', ticks: 40 },
    { kind: 'chain', action: 'release' },
  ];

  void it('stage 70: without a feral on PG the cage bar can’t be hopped from perch 1', () => {
    const sol = solveLevelWithScript(STAGE_070, {
      clones: [],
      finalPlayer: [
        ...ONTO_PERCH_1,
        { kind: 'runTo', x: 840 },
        { kind: 'jumpTo', x: 902 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const sim = createInitialSimulation(STAGE_070, []);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.activeSwitches['pg'] ?? false, false);
    assert.equal(sim.goldFragmentCollected, false);
  });

  void it('stage 70: the feral waiting on PG lifts the cage, and you still escape', () => {
    const v = solveAndVerify(STAGE_070, {
      clones: STAGE_070_SOLUTION.clones,
      finalPlayer: [
        ...ONTO_PERCH_1,
        { kind: 'runTo', x: 860 },
        { kind: 'waitForSwitch', switchId: 'pg', maxTicks: 200 },
        { kind: 'runTo', x: 905 },
        { kind: 'jumpTo', x: 1180 },
        { kind: 'runTo', x: 1200 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 1720, maxTicks: 300 },
        { kind: 'runTo', x: 1854, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });
});
