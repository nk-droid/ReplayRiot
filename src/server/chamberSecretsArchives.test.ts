import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_074, STAGE_074_SOLUTION } from '../shared/chambers/stage074';
import { STAGE_076, STAGE_076_SOLUTION } from '../shared/chambers/stage076';
import { STAGE_077, STAGE_077_SOLUTION } from '../shared/chambers/stage077';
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

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solves a script, replays it like the server and checks every echo lives. */
const clear = (level: LevelDef, part: Part, segment = 0) => {
  const sol = solveLevelWithScript(level, part, segment);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment });
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  for (const inp of sol.winningInputs) stepSimulation(sim, inp);
  return {
    escaped: v.escaped,
    gold: v.goldFragmentCollected === true,
    inks: v.collectedInkCaches ?? [],
    echoesLive: sim.ghosts.every((g) => g.alive),
    ghostRuns: sol.ghostRuns,
    inputs: sol.winningInputs,
  };
};

/** Whether the gold is still there when this run ends (nobody took it). */
const goldLeft = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  inputs: InputBitmask[],
  segment = 0
): boolean => {
  const sim = createInitialSimulation(level, ghostRuns, 'hooded-runner', {
    segment,
  });
  for (const inp of inputs) stepSimulation(sim, inp);
  return sim.goldFragmentCollected !== true;
};

void describe('Chamber secrets (stages 74, 76, 77)', () => {
  // Stage 74, segment 2: echo 1 stalls under book press P3. Its head is a
  // step 38 px up; the gold shelf is 92 px over that.
  const seg74 = STAGE_074_SOLUTION.segments![1]!;
  const jumpAt = (tick: number): WaypointAction[] => [
    { kind: 'runTo', x: 2140 },
    { kind: 'jumpTo', x: 2180 },
    { kind: 'runTo', x: 2930, maxTicks: 400 },
    { kind: 'waitForCrusher', id: 'p4', phase: 'up', maxTicks: 400 },
    { kind: 'runTo', x: 3460, maxTicks: 300 },
    { kind: 'waitUntil', tick },
    { kind: 'jump', holdJumpTicks: 18 },
  ];

  void it('stage 74: the main path leaves the gold; ink cache 2 is on it', () => {
    const r = clear(STAGE_074, seg74, 1);
    assert.equal(r.escaped, true);
    assert.equal(r.gold, false);
    assert.deepEqual(r.inks, ['ll-ink-2']);
    assert.ok(goldLeft(STAGE_074, r.ghostRuns, r.inputs, 1), 'no echo took it');
  });

  void it('stage 74: from the stalled echo’s head, up-left onto the shelf takes the gold', () => {
    const r = clear(
      STAGE_074,
      {
        clones: [seg74.clones[0]!, { actions: jumpAt(600) }],
        finalPlayer: [
          { kind: 'wait', ticks: 40 },
          { kind: 'runTo', x: 2140 },
          { kind: 'jumpTo', x: 2180 },
          { kind: 'jumpTo', x: 2100 },
          { kind: 'jumpTo', x: 2240 },
          { kind: 'runTo', x: 2930, maxTicks: 400 },
          { kind: 'waitForCrusher', id: 'p4', phase: 'up', maxTicks: 400 },
          { kind: 'runTo', x: 3420, maxTicks: 300 },
          { kind: 'jumpTo', x: 3460 },
          { kind: 'waitUntil', tick: 615 },
          { kind: 'jumpTo', x: 3600 },
          { kind: 'runTo', x: 3794, maxTicks: 200 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      1
    );
    assert.equal(r.escaped, true);
    assert.equal(r.gold, true);
    assert.equal(r.echoesLive, true);
  });

  void it('stage 74: a jump from the floor under the shelf can’t reach it', () => {
    const r = clear(
      STAGE_074,
      {
        clones: seg74.clones,
        finalPlayer: [
          { kind: 'wait', ticks: 200 },
          { kind: 'runTo', x: 2110 },
          { kind: 'jump' },
          { kind: 'runTo', x: 2095 },
          { kind: 'jump' },
          { kind: 'runTo', x: 2125 },
          { kind: 'jump' },
        ],
      },
      1
    );
    assert.equal(r.gold, false);
  });

  void it('stage 74: a jump at CB1’s low point takes ink cache 1', () => {
    const seg1 = STAGE_074_SOLUTION.segments![0]!;
    const r = clear(STAGE_074, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 440 },
        { kind: 'jump' },
        ...seg1.finalPlayer,
      ],
    });
    assert.equal(r.escaped, true);
    assert.ok(r.inks.includes('ll-ink-1'));
  });

  // Stage 76: feral 1 ends on PG behind G1 for good, so the cage opens.
  const runner76 = (cage: boolean, tie: number): WaypointAction[] => [
    { kind: 'wait', ticks: 60 },
    { kind: 'runTo', x: 800 },
    { kind: 'waitForSwitch', switchId: 'pt1', maxTicks: 400 },
    { kind: 'runTo', x: 1080 },
    { kind: 'jumpTo', x: 1290 },
    { kind: 'runTo', x: 1686 },
    ...(cage
      ? ([
          { kind: 'runTo', x: 1372 },
          { kind: 'waitForSwitch', switchId: 'pg', maxTicks: 200 },
          { kind: 'jumpTo', x: 1312 },
        ] as WaypointAction[])
      : []),
    { kind: 'runTo', x: 1464 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: tie },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'runTo', x: 1650 },
    { kind: 'jumpTo', x: 1766 },
    { kind: 'waitForSwitch', switchId: 'ph', maxTicks: 200 },
    { kind: 'runTo', x: 1874, maxTicks: 200 },
    { kind: 'wait', ticks: 30 },
  ];

  void it('stage 76: the main path leaves the gold', () => {
    const r = clear(STAGE_076, STAGE_076_SOLUTION);
    assert.equal(r.escaped, true);
    assert.equal(r.gold, false);
    assert.ok(goldLeft(STAGE_076, r.ghostRuns, r.inputs), 'no echo took it');
  });

  void it('stage 76: with feral 1 on PG, the cage niche takes the gold before feral 2 hunts', () => {
    // Echo 2 waits longer at the pool's lip (it dives at 580, not 470).
    const echo2 = STAGE_076_SOLUTION.clones[1]!.actions.map((a) =>
      a.kind === 'waitUntil' && a.tick === 470 ? { ...a, tick: 580 } : a
    );
    const r = clear(STAGE_076, {
      clones: [STAGE_076_SOLUTION.clones[0]!, { actions: echo2 }],
      finalPlayer: runner76(true, 740),
    });
    assert.equal(r.escaped, true);
    assert.equal(r.gold, true);
    assert.equal(r.echoesLive, true);
  });

  void it('stage 76: the crate pushed under the cage is no step into it', () => {
    // Bars kept shut (no PG): hop the crate, push it back under the cage,
    // climb it and jump for the niche.
    const level: LevelDef = {
      ...STAGE_076,
      switches: STAGE_076.switches.filter((sw) => sw.id !== 'pg'),
    };
    const sol = solveLevelWithScript(level, {
      clones: STAGE_076_SOLUTION.clones,
      finalPlayer: [
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 800 },
        { kind: 'waitForSwitch', switchId: 'pt1', maxTicks: 400 },
        { kind: 'runTo', x: 1080 },
        { kind: 'jumpTo', x: 1290 },
        { kind: 'runTo', x: 1500 },
        { kind: 'jumpTo', x: 1620 },
        { kind: 'runTo', x: 1398 },
        { kind: 'jumpTo', x: 1364 },
        { kind: 'jumpTo', x: 1310 },
        { kind: 'jumpTo', x: 1310 },
      ],
    });
    const sim = createInitialSimulation(level, sol.ghostRuns);
    let highest = Infinity;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.player.x < 1420) highest = Math.min(highest, sim.player.y + 38);
    }
    assert.ok(sim.crates[0]!.x < 1400, 'the crate is under the cage');
    assert.ok(highest < 300, 'you jumped from its top');
    assert.notEqual(sim.goldFragmentCollected, true);
  });

  // Stage 77: at the top of L2's stroke, jump straight up into the slot.
  void it('stage 77: the main path leaves the gold', () => {
    const r = clear(STAGE_077, STAGE_077_SOLUTION);
    assert.equal(r.escaped, true);
    assert.equal(r.gold, false);
    assert.ok(goldLeft(STAGE_077, r.ghostRuns, r.inputs), 'no echo took it');
  });

  void it('stage 77: a jump from L2’s deck at the top takes the gold', () => {
    const fp = STAGE_077_SOLUTION.finalPlayer;
    const top = fp.findIndex(
      (a) => a.kind === 'waitForMover' && a.moverId === 'l2' && a.at === 'end'
    );
    const r = clear(STAGE_077, {
      clones: STAGE_077_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, top + 1),
        { kind: 'jump' },
        { kind: 'jumpTo', x: 760 },
        ...fp.slice(top + 1),
      ],
    });
    assert.equal(r.escaped, true);
    assert.equal(r.gold, true);
    assert.equal(r.echoesLive, true);
  });
});
