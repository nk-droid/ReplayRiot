import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type SegmentRun,
} from '../shared/api';
import { CAMPAIGN_CHAMBERS, campaignRegionOf } from '../shared/campaign';
import { STAGE_014, STAGE_014_SOLUTION } from '../shared/chambers/stage014';
import { STAGE_015 } from '../shared/chambers/stage015';
import { STAGE_029, STAGE_029_SOLUTION } from '../shared/chambers/stage029';
import { STAGE_032, STAGE_032_SOLUTION } from '../shared/chambers/stage032';
import { STAGE_033, STAGE_033_SOLUTION } from '../shared/chambers/stage033';
import { STAGE_040, STAGE_040_SOLUTION } from '../shared/chambers/stage040';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  carriedCratesInto,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
} from '../shared/simulation';

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solve one phase of a chamber and keep it as a submitted segment. */
const phase = (
  level: LevelDef,
  part: Part,
  segment: number,
  carried: Array<{ id: string; x: number; y: number }> = []
) => {
  const sol = solveLevelWithScript(level, part, segment, carried);
  const run: SegmentRun = {
    ghostRuns: sol.ghostRuns,
    winningInputs: sol.winningInputs,
  };
  return { sol, run };
};

/** Solve a one-phase script and verify it like the server. */
const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs);
};

void describe('Chamber secrets (RV4 review)', () => {
  void it('opens every vault with its own region’s fragments found before it', () => {
    CAMPAIGN_CHAMBERS.forEach((lvl, i) => {
      const req = lvl.vaultUnlock;
      if (!req) return;
      const before = CAMPAIGN_CHAMBERS.slice(0, i).filter(
        (c) => c.goldFragment && campaignRegionOf(c.id) === req.region
      ).length;
      assert.ok(
        before >= req.goldFragments,
        `${lvl.id} needs ${req.goldFragments}, ${before} come before it`
      );
    });
    // Stage 15 asks the doc's 4: stages 1, 3, 6 and 14 hold one each.
    assert.equal(STAGE_015.vaultUnlock?.goldFragments, 4);
  });

  void describe('Stage 14: a crate carried past the beacon', () => {
    const [seg0, seg1] = STAGE_014_SOLUTION.segments!;
    const toPan = seg0!.finalPlayer.slice(
      0,
      seg0!.finalPlayer.findIndex((a) => a.kind === 'waitForSwitch') + 1
    );
    // Phase 1, pushing cr-loft along to the beacon (the natural run east).
    const carry = phase(
      STAGE_014,
      {
        clones: seg0!.clones,
        finalPlayer: [
          ...toPan,
          { kind: 'runTo', x: 1795 },
          { kind: 'runTo', x: 1760 },
        ],
      },
      0
    );
    const carried = carry.sol.carriedCrates ?? [];

    void it('verifies the normal route with and without the carried crate', () => {
      const plain = [phase(STAGE_014, seg0!, 0).run];
      plain.push(phase(STAGE_014, seg1!, 1).run);
      assert.equal(verifySegmentedRun(STAGE_014, plain).escaped, true);

      assert.deepEqual(
        carried.map((c) => c.id),
        ['cr-loft']
      );
      const runs = [carry.run, phase(STAGE_014, seg1!, 1, carried).run];
      assert.deepEqual(carriedCratesInto(STAGE_014, runs, 1), carried);
      // The carried crate rests at the drop's foot, clear of the escapement.
      assert.equal(verifySegmentedRun(STAGE_014, runs).escaped, true);
    });

    void it('takes the doc’s secret: carried crate → pad S4 → shelf HS → gear loft', () => {
      const toGate2: WaypointAction[] = [
        { kind: 'runTo', x: 1900 },
        { kind: 'jumpTo', x: 2150 },
        { kind: 'runTo', x: 2324 },
        { kind: 'waitForSwitch', switchId: 'p-esc', maxTicks: 300 },
        { kind: 'jumpTo', x: 2470 },
      ];
      const later: WaypointAction = { kind: 'wait', ticks: 200 };
      const secret = phase(
        STAGE_014,
        {
          clones: [
            { actions: [later, ...toGate2, { kind: 'runTo', x: 2780 }] },
            {
              actions: [
                later,
                ...toGate2,
                { kind: 'wait', ticks: 18 },
                { kind: 'runTo', x: 2780 },
                { kind: 'runTo', x: 3260 },
              ],
            },
          ],
          finalPlayer: [
            // Push cr-loft off the drop and onto S4: it flies onto HS.
            { kind: 'runTo', x: 1905 },
            { kind: 'wait', ticks: 10 },
            { kind: 'runTo', x: 1960 },
            { kind: 'runTo', x: 2005 },
            { kind: 'wait', ticks: 2 },
            { kind: 'runTo', x: 2040 },
            { kind: 'waitUntil', tick: 200 },
            // Onto the crate, up into the loft.
            { kind: 'jumpTo', x: 2012 },
            { kind: 'wait', ticks: 4 },
            { kind: 'jump' },
            { kind: 'runTo', x: 2062 },
            { kind: 'runTo', x: 2140 },
            { kind: 'runTo', x: 2324 },
            { kind: 'waitForSwitch', switchId: 'p-esc', maxTicks: 300 },
            { kind: 'jumpTo', x: 2470 },
            { kind: 'runTo', x: 2700 },
            {
              kind: 'waitForLaser',
              laserId: 'laser-shaft',
              on: false,
              maxTicks: 300,
            },
            { kind: 'wait', ticks: 10 },
            { kind: 'runTo', x: 2780 },
            { kind: 'runTo', x: 3150 },
            {
              kind: 'waitForLaser',
              laserId: 'laser-deck',
              on: false,
              maxTicks: 200,
            },
            { kind: 'runTo', x: 3630, maxTicks: 400 },
          ],
        },
        1,
        carried
      );
      const v = verifySegmentedRun(STAGE_014, [carry.run, secret.run]);
      assert.equal(v.escaped, true);
      assert.equal(v.goldFragmentCollected, true);
      // Without the carry the same phase finds no step into the loft.
      const bare = phase(STAGE_014, seg0!, 0).run;
      const noCarry = verifySegmentedRun(STAGE_014, [bare, secret.run]);
      assert.notEqual(noCarry.goldFragmentCollected, true);
    });
  });

  void it('stage 29: the K3 panel no longer swallows G-hA’s arrow', () => {
    const seg0 = STAGE_029_SOLUTION.segments![0]!.finalPlayer;
    const i = seg0.findIndex((a) => a.kind === 'jumpTo' && a.x === 960);
    const sol = solveLevelWithScript(
      STAGE_029,
      {
        clones: [],
        finalPlayer: [
          ...seg0.slice(0, i),
          { kind: 'runTo', x: 1090, maxTicks: 200 },
          { kind: 'wait', ticks: 60 },
        ],
      },
      0
    );
    assert.equal(sol.escaped, false);
    assert.match(sol.failReason, /gargoyle/i);
  });

  void it('stage 32: the fragment needs bullseye tG and a jump off m5', () => {
    assert.notEqual(
      verified(STAGE_032, STAGE_032_SOLUTION).goldFragmentCollected,
      true
    );
    const fp = STAGE_032_SOLUTION.finalPlayer;
    const i = fp.findIndex(
      (a) => a.kind === 'waitForMover' && a.moverId === 'm5'
    );
    const pre = solveLevelWithScript(STAGE_032, {
      clones: STAGE_032_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, i),
        {
          kind: 'waitForMover',
          moverId: 'm5',
          at: { x: 2150, y: 430 },
          within: 3,
          maxTicks: 600,
        },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
      ],
    });
    const sim = createInitialSimulation(STAGE_032, pre.ghostRuns);
    const inputs = [...pre.winningInputs];
    for (const input of inputs) stepSimulation(sim, input);
    const step = (input: number) => {
      inputs.push(input);
      stepSimulation(sim, input);
    };
    // Leap off the moving deck under the slab, then ride on and walk out.
    for (let t = 0; t < 300 && sim.status === 'running'; t += 1) {
      step((t < 18 ? INPUT_JUMP : 0) | (t < 28 ? INPUT_RIGHT : 0));
    }
    for (let t = 0; t < 300 && sim.status === 'running'; t += 1) {
      step(INPUT_RIGHT);
    }
    assert.equal(sim.status, 'escaped');
    const v = verifyRun(STAGE_032, pre.ghostRuns, inputs);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    // The same leap with tG never shot finds nothing, whenever it's made.
    const ride = solveLevelWithScript(STAGE_032, {
      clones: STAGE_032_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, i),
        {
          kind: 'waitForMover',
          moverId: 'm5',
          at: { x: 2150, y: 430 },
          within: 3,
          maxTicks: 600,
        },
      ],
    });
    for (let delay = 0; delay <= 120; delay += 6) {
      const quiet = createInitialSimulation(STAGE_032, ride.ghostRuns);
      for (const input of ride.winningInputs) stepSimulation(quiet, input);
      for (let t = 0; t < delay; t += 1) stepSimulation(quiet, INPUT_NONE);
      for (let t = 0; t < 90 && quiet.status === 'running'; t += 1) {
        stepSimulation(
          quiet,
          (t < 18 ? INPUT_JUMP : 0) | (t < 28 ? INPUT_RIGHT : 0)
        );
      }
      assert.equal(quiet.goldFragmentCollected, false, `delay ${delay}`);
    }
  });

  void it('stage 33: the reliquary falls when its cord is cut from the corridor', () => {
    assert.notEqual(
      verified(STAGE_033, STAGE_033_SOLUTION).goldFragmentCollected,
      true
    );
    const fp = STAGE_033_SOLUTION.finalPlayer;
    const k = fp.findIndex((a) => a.kind === 'jumpTo' && a.x === 905);
    const v = verified(STAGE_033, {
      clones: STAGE_033_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, k + 1),
        { kind: 'runTo', x: 940 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'runTo', x: 745, maxTicks: 200 },
        { kind: 'runTo', x: 790 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'jumpTo', x: 905 },
        ...fp.slice(k + 1),
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void describe('Stage 40: the alcove', () => {
    const fp = STAGE_040_SOLUTION.finalPlayer;
    const k = fp.findIndex((a) => a.kind === 'runTo' && a.x === 1300);

    void it('no echo-free route over the gates from the alcove', () => {
      for (const jx of [1660, 1740]) {
        const sol = solveLevelWithScript(STAGE_040, {
          clones: [],
          finalPlayer: [
            ...fp.slice(0, k),
            { kind: 'runTo', x: 1300 },
            { kind: 'jumpTo', x: 1370 },
            { kind: 'jumpTo', x: 1480 },
            { kind: 'runTo', x: 1505 },
            { kind: 'jumpTo', x: jx },
            { kind: 'runTo', x: 1834, maxTicks: 300 },
          ],
        });
        assert.equal(sol.escaped, false);
      }
    });

    void it('the fragment needs crate C tied under the alcove', () => {
      assert.notEqual(
        verified(STAGE_040, STAGE_040_SOLUTION).goldFragmentCollected,
        true
      );
      const v = verified(STAGE_040, {
        clones: STAGE_040_SOLUTION.clones,
        finalPlayer: [
          ...fp.slice(0, k),
          { kind: 'runTo', x: 1300 },
          { kind: 'jumpTo', x: 1370 },
          { kind: 'runTo', x: 1515 },
          // Back west through lv-x: belt X carries crate C under the alcove.
          { kind: 'jumpTo', x: 1620 },
          { kind: 'runTo', x: 1590 },
          { kind: 'runTo', x: 1585 },
          { kind: 'jumpTo', x: 1500 },
          { kind: 'runTo', x: 1350 },
          { kind: 'face', dir: 1 },
          { kind: 'wait', ticks: 60 },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'tie' },
          { kind: 'wait', ticks: 10 },
          { kind: 'runTo', x: 1440 },
          { kind: 'jumpTo', x: 1470 },
          { kind: 'jump' },
          { kind: 'runTo', x: 1482 },
          { kind: 'wait', ticks: 5 },
          { kind: 'runTo', x: 1515 },
          { kind: 'jumpTo', x: 1600 },
          { kind: 'runTo', x: 1834, maxTicks: 200 },
          { kind: 'wait', ticks: 20 },
        ],
      });
      assert.equal(v.escaped, true);
      assert.equal(v.goldFragmentCollected, true);
    });
  });
});
