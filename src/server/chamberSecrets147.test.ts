import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_147, STAGE_147_SOLUTION } from '../shared/chambers/stage147';
import type { SegmentRun } from '../shared/api';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Part = NonNullable<typeof STAGE_147_SOLUTION.segments>[number];
type Clone = Part['clones'][number];

const part = (seg: number): Part => STAGE_147_SOLUTION.segments![seg]!;

const solve = (seg: number, p: Part = part(seg)) =>
  solveLevelWithScript(
    STAGE_147,
    { clones: p.clones, finalPlayer: p.finalPlayer },
    seg
  );

/**
 * Replays a solved segment: the first tick of each event, and a probe run
 * after every step.
 */
const replay = (
  seg: number,
  sol: ReturnType<typeof solve>,
  probe: (sim: SimulationState) => void = () => {}
) => {
  const sim = createInitialSimulation(STAGE_147, sol.ghostRuns, undefined, {
    segment: seg,
  });
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
    probe(sim);
  }
  return { sim, at };
};

const has = (at: Record<string, number>, prefix: string): boolean =>
  Object.keys(at).some((e) => e.startsWith(prefix));

const first = (at: Record<string, number>, prefix: string): number =>
  Math.min(
    ...Object.entries(at)
      .filter(([e]) => e.startsWith(prefix))
      .map(([, t]) => t)
  );

/** The climb up the amber stair (mirrored: up the cyan one). */
const CLIMB: WaypointAction[] = [
  { kind: 'runTo', x: 2360 },
  { kind: 'jumpTo', x: 2300 },
  { kind: 'jumpTo', x: 2220 },
  { kind: 'jumpTo', x: 2140 },
  { kind: 'jumpTo', x: 2060 },
  { kind: 'jumpTo', x: 1980 },
];

void describe('Vault 147 (The Sovereign’s Archive)', () => {
  void it('is a vault behind 14 Eclipse Crown fragments, with no gold of its own', () => {
    assert.deepEqual(STAGE_147.vaultUnlock, { region: 7, goldFragments: 14 });
    assert.equal(STAGE_147.goldFragment, undefined);
    assert.deepEqual(STAGE_147.eclipse, {
      period: 480,
      darkTicks: 180,
      phaseOffset: 0,
    });
    assert.equal(STAGE_147.segments?.length, 3);
    assert.equal(STAGE_147.hints.length, 3);
    for (const seg of STAGE_147.segments ?? []) assert.equal(seg.maxClones, 2);
  });

  void it('the Ledger: the stall turns the rook and smothers the wake; rook + stall make 3', () => {
    const sol = solve(0);
    assert.equal(sol.escaped, true);
    let westmost = Infinity;
    let loadAtTopple = -1;
    let braceHeldAtGate: boolean | undefined;
    const { at } = replay(0, sol, (sim) => {
      if (sim.ghosts[0]?.strain === 'stall') {
        westmost = Math.min(westmost, sim.rooks![0]!.x);
      }
      if (braceHeldAtGate === undefined && sim.player.x + 14 >= 1390) {
        braceHeldAtGate = Boolean(sim.activeSwitches['PB-A']);
      }
      if (sim.events.some((e) => e.startsWith('rook-topple:'))) {
        loadAtTopple = sim.switchLoad['HP-A'] ?? 0;
      }
    });
    // Echo 1 is stone before the rook comes back west.
    assert.ok(at['clone-fractured:0:stall']! < at['rook-topple:R-A:960']!);
    // It turns at the stalled echo (x 968), never near the plinth (864).
    assert.ok(westmost >= 966, `rook reached ${westmost}`);
    assert.ok(has(at, 'rift-carriage-halted:dw-A:stone'));
    assert.equal(loadAtTopple, 3);
    assert.ok(at['beacon-lit:0']! - at['rook-topple:R-A:960']! < 300);
    // Echo 2 still keeps the brace as you pass under G-A.
    assert.equal(braceHeldAtGate, true);
  });

  void it('the Ledger: without the stall the rook walks right up to the plinth', () => {
    let westmost = Infinity;
    replay(
      0,
      solve(0, { clones: [], finalPlayer: [{ kind: 'wait', ticks: 500 }] }),
      (sim) => {
        westmost = Math.min(westmost, sim.rooks![0]!.x);
      }
    );
    assert.ok(westmost < 870, `rook stopped at ${westmost}`);
  });

  void it('cheese: one echo reels with you, then stalls on the Ledger: G-A stays shut', () => {
    const sol = solve(0, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 700 },
            { kind: 'waitUntil', tick: 525 },
            { kind: 'jumpTo', x: 800, holdJumpTicks: 6 },
            { kind: 'waitForRook', id: 'R-A', x: 1000, dir: 1, maxTicks: 300 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 40 },
            { kind: 'chain', action: 'release' },
            { kind: 'runTo', x: 930, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 700 },
        { kind: 'waitUntil', tick: 525 },
        { kind: 'jumpTo', x: 810, holdJumpTicks: 6 },
        { kind: 'waitForRook', id: 'R-A', parked: true, maxTicks: 300 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'waitForRook', id: 'R-A', mode: 'down', maxTicks: 60 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'runTo', x: 1360, maxTicks: 300 },
        { kind: 'wait', ticks: 120 },
        { kind: 'runTo', x: 1860, maxTicks: 200 },
      ],
    });
    assert.equal(sol.escaped, false);
    const { at } = replay(0, sol);
    // The Ledger holds 3 (rook + the echo, stalled soon after)…
    assert.ok(has(at, 'rook-topple:R-A'));
    assert.ok(has(at, 'switch-on:HP-A'));
    assert.ok(has(at, 'clone-fractured:0:stall'));
    // …but nobody keeps the brace.
    assert.ok(has(at, 'switch-off:PB-A'));
  });

  void it('the Mirror Stacks: PK darkens the lamp, the mirrored climb opens the hatch', () => {
    const sol = solve(1);
    assert.equal(sol.escaped, true);
    let hatchOpenAtHook: boolean | undefined;
    const { at } = replay(1, sol, (sim) => {
      if (sim.events.some((e) => e.startsWith('chain-hooked:-1:ring:anchor'))) {
        hatchOpenAtHook = Boolean(sim.activeSwitches['PR-B']);
      }
    });
    assert.ok(at['switch-on:PK']! < at['clone-fractured:1:mirror']!);
    assert.ok(at['clone-fractured:1:mirror']! < 240);
    assert.ok(!has(at, 'clone-purified'));
    assert.ok(at['switch-on:PR-B']! < first(at, 'anchor-embedded:'));
    assert.ok(has(at, 'anchor-embedded:anchor-1:-1:2246:340:ao-B'));
    assert.equal(hatchOpenAtHook, true);
    assert.ok(has(at, 'beacon-lit:1'));
  });

  void it('cheese: a lone mirrored climber is purified, in the light or at its end', () => {
    const climber = (lateStart: number, mirrorUntil: number): Clone => ({
      actions: [
        { kind: 'waitUntil', tick: lateStart },
        { kind: 'runTo', x: 2400, maxTicks: 400 },
        { kind: 'waitUntil', tick: mirrorUntil },
        ...CLIMB,
      ],
    });
    // Mirrored early, or as late as the seam allows: purified 30 lit
    // ticks on, before the dark, wherever it walks.
    for (const [start, until] of [
      [0, 190],
      [40, 239],
    ] as const) {
      const sol = solve(1, {
        clones: [climber(start, until)],
        finalPlayer: [{ kind: 'wait', ticks: 700 }],
      });
      const { at } = replay(1, sol);
      const mirrored = first(at, 'clone-fractured:0:mirror');
      assert.ok(mirrored < 240);
      assert.equal(at['clone-purified:0'], mirrored + 30);
      assert.ok(!has(at, 'switch-on:PR-B'));
    }
    // Standing in the seam through the dark never mirrors it.
    const dark = solve(1, {
      clones: [climber(200, 470)],
      finalPlayer: [{ kind: 'wait', ticks: 700 }],
    });
    const { at } = replay(1, dark);
    assert.ok(!has(at, 'clone-fractured:0:mirror'));
    assert.ok(!has(at, 'switch-on:PR-B'));
  });

  void it('cheese: the climber can’t hold PK on its way: the lamp purifies it on the stair', () => {
    const sol = solve(1, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 2040 },
            { kind: 'jumpTo', x: 2080, holdJumpTicks: 6 },
            { kind: 'runTo', x: 2400 },
            { kind: 'wait', ticks: 50 },
            ...CLIMB,
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 700 }],
    });
    const { at } = replay(1, sol);
    assert.ok(has(at, 'switch-on:PK'));
    assert.ok(has(at, 'clone-purified:0'));
    assert.ok(!has(at, 'switch-on:PR-B'));
  });

  void it('the Clock of Clocks: winch line 4 + bind 2 halt the gear; your chain stays free', () => {
    const sol = solve(2);
    assert.equal(sol.escaped, true);
    let sumAtHalt = -1;
    let bandLiveWhenEcho1Entered: boolean | undefined;
    const { at } = replay(2, sol, (sim) => {
      if (sim.events.includes('gear-halted:GG')) {
        sumAtHalt = sim.chain?.driveGears?.['GG']?.sum ?? -1;
      }
      const g = sim.ghosts[0]!;
      if (bandLiveWhenEcho1Entered === undefined && sim.tick > 300) {
        if (g.x + 14 >= 1060 && g.x + 14 <= 1275) {
          bandLiveWhenEcho1Entered = !sim.corruption?.smothered['cf-C'];
        }
      }
    });
    assert.equal(sumAtHalt, 6);
    assert.equal(bandLiveWhenEcho1Entered, false);
    assert.ok(at['rift-node-smothered:cf-C']! < at['gear-held:GG']!);
    assert.ok(has(at, 'chain-tied:0:winch:W'));
    assert.ok(has(at, 'chain-bound:1:gear:GG#2:post:P-A'));
    // Your only hook is R-x, after the halt; you exit while it holds.
    const yours = Object.keys(at).filter((e) =>
      e.startsWith('chain-hooked:-1:')
    );
    assert.deepEqual(yours, ['chain-hooked:-1:ring:R-x']);
    assert.ok(at['chain-hooked:-1:ring:R-x']! > at['gear-halted:GG']!);
    assert.ok(!has(at, 'gear-slipped'));
    assert.ok(!has(at, 'clone-fractured'));
  });

  void it('cheese: without the rope shot the treadle holder turns feral before the halt', () => {
    const p = part(2);
    const sol = solve(2, {
      clones: p.clones,
      finalPlayer: p.finalPlayer.filter((a) => a.kind !== 'fire'),
    });
    assert.equal(sol.escaped, false);
    const { at } = replay(2, sol);
    assert.ok(has(at, 'clone-fractured:0:feral'));
    assert.ok(!has(at, 'gear-halted:GG'));
  });

  void it('cheese: binding from inside the amber static loops the binder', () => {
    const p = part(2);
    const binder = p.clones[1]!.actions.map((a) =>
      a.kind === 'runTo' && a.x === 790 ? { ...a, x: 740 } : a
    );
    const sol = solve(2, {
      clones: [p.clones[0]!, { actions: binder }],
      finalPlayer: p.finalPlayer,
    });
    assert.equal(sol.escaped, false);
    const { at } = replay(2, sol);
    assert.ok(has(at, 'clone-fractured:1:loop'));
    assert.ok(!has(at, 'gear-halted:GG'));
  });

  void it('cheese: one echo and your own bind, recalled for the swing: the exit stays locked', () => {
    const p = part(2);
    const sol = solve(2, {
      clones: [p.clones[0]!],
      finalPlayer: [
        { kind: 'runTo', x: 1560, maxTicks: 600 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 18 },
        { kind: 'runTo', x: 1380, maxTicks: 100 },
        { kind: 'jumpTo', x: 1250 },
        { kind: 'runTo', x: 790, maxTicks: 600 },
        { kind: 'waitForGear', id: 'GG', until: 'stopped', maxTicks: 600 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForGear', id: 'GG', until: 'halted', maxTicks: 600 },
        { kind: 'runTo', x: 583, maxTicks: 120 },
        { kind: 'chain', action: 'recall' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 4 },
        { kind: 'waitForChain', until: 'swinging' },
        { kind: 'pump', times: 1, dir: -1 },
        { kind: 'waitForSwing', dir: -1, angleDeg: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 80, maxTicks: 300 },
      ],
    });
    assert.equal(sol.escaped, false);
    const { at } = replay(2, sol);
    assert.ok(has(at, 'gear-halted:GG'));
    assert.ok(has(at, 'gear-slipped:GG'));
  });

  void it('verifies as a three-phase clear, and every echo is needed in each', () => {
    const parts: SegmentRun[] = [0, 1, 2].map((seg) => {
      const sol = solve(seg);
      return { ghostRuns: sol.ghostRuns, winningInputs: sol.winningInputs };
    });
    assert.equal(verifySegmentedRun(STAGE_147, parts).escaped, true);
    parts.forEach((p, seg) => {
      assert.equal(p.ghostRuns.length, 2);
      p.ghostRuns.forEach((_, drop) => {
        const fewer = p.ghostRuns.filter((__, i) => i !== drop);
        const v = verifyRun(STAGE_147, fewer, p.winningInputs, {
          segment: seg,
        });
        assert.equal(
          v.escaped,
          false,
          `segment ${seg + 1} without echo ${drop + 1}`
        );
      });
    });
  });
});
