import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_140, STAGE_140_SOLUTION } from '../shared/chambers/stage140';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const SEGS = STAGE_140_SOLUTION.segments!;

type Clone = { roleLabel?: string; actions: WaypointAction[] };

/** Solves one segment and replays it like the server. */
const run = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[]
) => {
  const sol = solveLevelWithScript(STAGE_140, { clones, finalPlayer }, segment);
  const v = verifyRun(STAGE_140, sol.ghostRuns, sol.winningInputs, {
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
    STAGE_140,
    sol.ghostRuns,
    'hooded-runner',
    {
      segment,
    }
  );
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return at;
};

/** Swaps every `waitUntil` tick in a script. */
const retime = (actions: WaypointAction[], tick: number): WaypointAction[] =>
  actions.map((a) => (a.kind === 'waitUntil' ? { ...a, tick } : a));

/** The secret: Anchor the lintel from the summit's lip, swing out, back. */
const swing = (dir: -1 | 1, pumps: number): WaypointAction[] => [
  { kind: 'face', dir },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 14 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 8 },
  { kind: 'waitForChain', until: 'swinging', maxTicks: 60 },
  { kind: 'pump', times: pumps, dir },
  { kind: 'waitForSwing', dir, angleDeg: 30, maxTicks: 200 },
  { kind: 'chain', action: 'release' },
  { kind: 'walk', dir, ticks: 20 },
];

void describe('Stage 140 (Ascension Shaft): three beacon segments', () => {
  void it('each segment clears, needs both echoes, and leaves the gold', () => {
    SEGS.forEach((seg, i) => {
      const { sol, v } = run(i, seg.clones, seg.finalPlayer);
      assert.equal(v.escaped, true, `segment ${i}`);
      assert.notEqual(v.goldFragmentCollected, true);
      sol.ghostRuns.forEach((_, drop) => {
        const fewer = sol.ghostRuns.filter((__, k) => k !== drop);
        const still = verifyRun(STAGE_140, fewer, sol.winningInputs, {
          segment: i,
        });
        assert.equal(still.escaped, false, `segment ${i} without ${drop}`);
      });
    });
  });

  void it('A: echo 2 freezes at the top of its leap with you aboard', () => {
    const at = eventTicks(0, SEGS[0]!.clones, SEGS[0]!.finalPlayer);
    assert.ok((at['clone-fractured:0:stall'] ?? 0) > 0);
    assert.ok((at['clone-fractured:1:stall'] ?? 0) > 0);
    assert.ok((at['target-lit:T-H4'] ?? 0) > 0);
    assert.ok((at['beacon-lit:0'] ?? 0) > 0);
  });

  void it('A: one echo ridden up its own leap is no tall enough step', () => {
    for (const jumpAt of [60, 80, 100]) {
      const lone: Clone = {
        actions: [
          { kind: 'waitUntil', tick: 40 },
          { kind: 'runTo', x: 230 },
          { kind: 'waitUntil', tick: jumpAt },
          { kind: 'jump' },
        ],
      };
      const { sol } = run(
        0,
        [lone],
        [
          { kind: 'wait', ticks: 2 },
          { kind: 'jump', holdJumpTicks: 10 },
          { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 300 },
          { kind: 'jumpTo', x: 400 },
          { kind: 'runTo', x: 420 },
        ]
      );
      const sim = createInitialSimulation(
        STAGE_140,
        sol.ghostRuns,
        'hooded-runner',
        { segment: 0 }
      );
      for (const inp of sol.winningInputs) stepSimulation(sim, inp);
      assert.notEqual(sim.player.groundId, 'as-5a');
    }
  });

  void it('B: a lift sent at once carries echo 2 into the dark band', () => {
    const [e1, e2] = SEGS[1]!.clones;
    const early = eventTicks(
      1,
      [
        { actions: retime(e1!.actions, 60) },
        { actions: retime(e2!.actions, 10) },
      ],
      retime(SEGS[1]!.finalPlayer, 10)
    );
    assert.ok((early['clone-fractured:1:stall'] ?? 0) > 0);
    assert.equal(early['beacon-lit:1'], undefined);
    const late = eventTicks(1, SEGS[1]!.clones, SEGS[1]!.finalPlayer);
    assert.equal(late['clone-fractured:1:stall'], undefined);
    assert.ok((late['chain-bound:0:weight:HW-B:post:pst-B:96'] ?? 0) > 0);
    assert.ok((late['beacon-lit:1'] ?? 0) > 0);
  });

  void it('C: one echo vaults you 67 px short of the summit', () => {
    const base = SEGS[2]!.clones[0]!;
    const { v } = run(
      2,
      [base],
      [
        { kind: 'runTo', x: 340 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'jumpTo', x: 307 },
        { kind: 'waitForMover', moverId: 'lift-C', at: 'end' },
        { kind: 'wait', ticks: 25 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 100 },
      ]
    );
    assert.equal(v.escaped, false);
  });

  void it('C secret: Anchor swings to the gold ledge and back, then the exit', () => {
    const fin = SEGS[2]!.finalPlayer;
    const { v } = run(2, SEGS[2]!.clones, [
      ...fin.slice(0, fin.length - 1),
      { kind: 'runTo', x: 238 },
      ...swing(1, 1),
      { kind: 'runTo', x: 880 },
      { kind: 'runTo', x: 494 },
      ...swing(-1, 3),
      { kind: 'runTo', x: 100 },
    ]);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });
});
