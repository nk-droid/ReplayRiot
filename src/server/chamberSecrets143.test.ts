import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_143, STAGE_143_SOLUTION } from '../shared/chambers/stage143';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const SEGS = STAGE_143_SOLUTION.segments!;

type Clone = { roleLabel?: string; actions: WaypointAction[] };

/** Solves one segment and replays it like the server. */
const run = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[]
) => {
  const sol = solveLevelWithScript(STAGE_143, { clones, finalPlayer }, segment);
  const v = verifyRun(STAGE_143, sol.ghostRuns, sol.winningInputs, {
    segment,
  });
  return { sol, v };
};

/** Every event of a replayed segment, with the tick it first happened. */
const eventTicks = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[]
): Record<string, number> => {
  const { sol } = run(segment, clones, finalPlayer);
  const sim = createInitialSimulation(
    STAGE_143,
    sol.ghostRuns,
    'hooded-runner',
    { segment }
  );
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return at;
};

/** The script up to (not including) the first action matching `pick`. */
const upTo = (
  actions: WaypointAction[],
  pick: (a: WaypointAction) => boolean
): WaypointAction[] => actions.slice(0, actions.findIndex(pick));

void describe('Stage 143 (The Long Hall): three beacon segments', () => {
  void it('each segment clears, needs both echoes, kills none and leaves the gold', () => {
    SEGS.forEach((seg, i) => {
      const { sol, v } = run(i, seg.clones, seg.finalPlayer);
      assert.equal(v.escaped, true, `segment ${i}`);
      assert.notEqual(v.goldFragmentCollected, true, `segment ${i} gold`);
      sol.ghostRuns.forEach((_, drop) => {
        const fewer = sol.ghostRuns.filter((__, k) => k !== drop);
        const still = verifyRun(STAGE_143, fewer, sol.winningInputs, {
          segment: i,
        });
        assert.equal(still.escaped, false, `segment ${i} without ${drop}`);
      });
      const at = eventTicks(i, seg.clones, seg.finalPlayer);
      for (const e of Object.keys(at)) {
        assert.ok(
          !/^clone-(died|shot|shattered|lost|crushed|petrified)/.test(e),
          `segment ${i}: ${e}`
        );
      }
    });
  });

  void it('colonnade: both echoes freeze on the perches and stop P2 and P4 high', () => {
    const at = eventTicks(0, SEGS[0]!.clones, SEGS[0]!.finalPlayer);
    assert.ok((at['clone-fractured:0:stall'] ?? 0) > 0);
    assert.ok((at['clone-fractured:1:stall'] ?? 0) > 0);
    assert.ok((at['pendulum-halted:P2:g0'] ?? 0) > 0);
    assert.ok((at['pendulum-halted:P4:g1'] ?? 0) > 0);
    assert.equal(at['pendulum-halted:P1:g0'], undefined);
    assert.equal(at['pendulum-halted:P3:g1'], undefined);
  });

  void it('colonnade: nobody times P2’s low passage', () => {
    const lone = { ...STAGE_143, pendulums: [STAGE_143.pendulums![1]!] };
    for (let t = 140; t < 260; t += 4) {
      const sol = solveLevelWithScript(
        lone,
        {
          clones: [],
          finalPlayer: [
            { kind: 'runTo', x: 565 },
            { kind: 'waitUntil', tick: t },
            { kind: 'runTo', x: 1030, maxTicks: 300 },
          ],
        },
        0
      );
      assert.match(sol.failReason ?? '', /pendulum/, `start ${t}`);
    }
  });

  void it('nave: IC-1 and IC-2 jam C1 and C3 only with two shoulders each; TU2 needs its stun', () => {
    const seg = SEGS[1]!;
    const at = eventTicks(1, seg.clones, seg.finalPlayer);
    assert.ok((at['crusher-jammed:C1'] ?? 0) > 0);
    assert.ok((at['crusher-jammed:C3'] ?? 0) > 0);
    assert.ok((at['turret-stunned:TU2'] ?? 0) > 0);
    // One echo shoulders IC-1 with you; at IC-2 you are alone.
    const alone = run(
      1,
      [seg.clones[0]!],
      [
        ...upTo(
          seg.finalPlayer,
          (a) => a.kind === 'waitForCrusher' && a.id === 'C3'
        ),
        { kind: 'walk', dir: 1, ticks: 60 },
        { kind: 'runTo', x: 3100, maxTicks: 300 },
      ]
    );
    assert.equal(alone.v.escaped, false);
    // Skip the stun: TU2 watches you from the strip to the beacon.
    const noStun = run(
      1,
      seg.clones,
      seg.finalPlayer.filter(
        (a) => a.kind !== 'fire' && a.kind !== 'waitForTurret'
      )
    );
    assert.equal(noStun.v.escaped, false);
    assert.match(noStun.v.failReason, /bolt/i);
  });

  void it('honour guard: R2 toppled under the niche is the step to the gold', () => {
    const seg = SEGS[2]!;
    const e2 = seg.clones[1]!.actions;
    // Echo 2 waits on br-2 for R2 to walk under the niche, then hooks it.
    const late: Clone = {
      actions: [
        ...upTo(e2, (a) => a.kind === 'waitForRook' && a.id === 'R2'),
        { kind: 'waitForRook', id: 'R2', x: 5270, dir: 1, maxTicks: 400 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 20 },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
      ],
    };
    const secret: WaypointAction[] = [
      { kind: 'runTo', x: 3990 },
      { kind: 'waitForRook', id: 'R1', mode: 'down', maxTicks: 200 },
      { kind: 'runTo', x: 4292 },
      { kind: 'jumpTo', x: 4440 },
      { kind: 'runTo', x: 4930 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForRook', id: 'R2', parked: true, maxTicks: 400 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 24 },
      { kind: 'chain', action: 'release' },
      { kind: 'waitForRook', id: 'R2', mode: 'down', maxTicks: 80 },
      { kind: 'runTo', x: 5205 },
      { kind: 'jumpTo', x: 5280 },
      { kind: 'jump', holdJumpTicks: 18 },
      { kind: 'jumpTo', x: 5400 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 5700 },
      { kind: 'wait', ticks: 10 },
    ];
    const clones = [seg.clones[0]!, late];
    const { v } = run(2, clones, secret);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    const at = eventTicks(2, clones, secret);
    assert.ok((at['rook-topple:R2:5240'] ?? 0) > 0, 'block under the niche');
    // On the main path R2 lies short of the niche: a floor jump under the
    // gap or a leap off the block's east end doesn't reach the gold.
    const main = upTo(
      seg.finalPlayer,
      (a) => a.kind === 'runTo' && a.x === 5050
    );
    for (const tail of [
      [
        { kind: 'runTo', x: 5050 },
        { kind: 'jumpTo', x: 5200 },
        { kind: 'runTo', x: 5280 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'runTo', x: 5700 },
      ],
      [
        { kind: 'runTo', x: 5050 },
        { kind: 'jumpTo', x: 5150 },
        { kind: 'jumpTo', x: 5300 },
        { kind: 'runTo', x: 5700 },
      ],
    ] satisfies WaypointAction[][]) {
      const got = run(2, seg.clones, [...main, ...tail]).v;
      assert.notEqual(got.goldFragmentCollected, true);
    }
  });

  void it('honour guard: a standing R2 can’t be ridden past under the niche', () => {
    const lone = { ...STAGE_143, rooks: [STAGE_143.rooks![1]!] };
    for (const x of [5292, 5296, 5300]) {
      const sol = solveLevelWithScript(
        lone,
        {
          clones: [],
          finalPlayer: [
            { kind: 'runTo', x: 5200 },
            { kind: 'waitForRook', id: 'R2', x, dir: 1, maxTicks: 900 },
            { kind: 'runTo', x: 5254 },
            { kind: 'jumpTo', x: 5300 },
            { kind: 'walk', dir: 1, ticks: 60 },
            { kind: 'runTo', x: 5700, maxTicks: 200 },
          ],
        },
        2
      );
      assert.equal(sol.escaped, false, `mounted at ${x}`);
    }
  });
});
