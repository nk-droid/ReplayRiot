import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_141, STAGE_141_SOLUTION } from '../shared/chambers/stage141';
import type { SegmentRun } from '../shared/api';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import { beaconReady } from '../shared/vault';

type Part = NonNullable<typeof STAGE_141_SOLUTION.segments>[number];

const part = (seg: number): Part => STAGE_141_SOLUTION.segments![seg]!;

const solve = (seg: number, p: Part = part(seg)) =>
  solveLevelWithScript(
    STAGE_141,
    { clones: p.clones, finalPlayer: p.finalPlayer },
    seg
  );

/** Replays a solved segment, keeping the first tick of each event. */
const replay = (seg: number, sol: ReturnType<typeof solve>) => {
  const sim = createInitialSimulation(STAGE_141, sol.ghostRuns, undefined, {
    segment: seg,
  });
  const at: Record<string, number> = {};
  const fractures: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      at[e] ??= sim.tick;
      if (e.startsWith('rift-fracture:')) fractures.push(e);
    }
  }
  return { sim, at, fractures };
};

const feetOn = (
  sim: SimulationState,
  ghost: number,
  plate: string
): boolean => {
  const g = sim.ghosts[ghost]!;
  const sw = STAGE_141.switches.find((s) => s.id === plate)!;
  const cx = g.x + 14;
  return (
    cx >= sw.x - 10 &&
    cx <= sw.x + sw.width + 10 &&
    Math.abs(g.y + 38 - sw.y) <= 18
  );
};

void describe('Vault 141 (The Dark Side)', () => {
  void it('is a vault behind 9 Eclipse Crown fragments, with no gold of its own', () => {
    assert.deepEqual(STAGE_141.vaultUnlock, { region: 7, goldFragments: 9 });
    assert.equal(STAGE_141.goldFragment, undefined);
    assert.deepEqual(STAGE_141.eclipse, {
      period: 600,
      darkTicks: 240,
      phaseOffset: 0,
    });
  });

  void it('segment 1: the dark freezes a two-step stair, the light drops it onto HP-lift', () => {
    const sol = solve(0);
    assert.equal(sol.escaped, true);
    const { sim, at, fractures } = replay(0, sol);
    // Both cross G1/G2 in the first light; only the clouds catch them.
    assert.deepEqual(fractures, ['rift-fracture:C-B:0', 'rift-fracture:C-A:1']);
    assert.ok((at['rift-fracture:C-B:0'] ?? 0) > 360);
    assert.ok((at['rift-fracture:C-A:1'] ?? 0) < 600);
    assert.equal(at['clone-purified:0'], 630);
    assert.equal(at['clone-purified:1'], 630);
    assert.ok((at['switch-on:HP-lift'] ?? 0) > 630);
    assert.equal(at['beacon-lit:0'], at['mover-end:lift-E']);
    assert.ok(feetOn(sim, 0, 'HP-lift') && feetOn(sim, 1, 'HP-lift'));
  });

  void it('segment 2: echo C freezes once in GB, the lamp lets it crawl out onto PX', () => {
    const sol = solve(1);
    assert.equal(sol.escaped, true);
    const { sim, at, fractures } = replay(1, sol);
    assert.equal(
      fractures.filter((f) => f.startsWith('rift-fracture:GB')).length,
      1
    );
    assert.ok((at['clone-purified:1'] ?? 0) > (at['rift-fracture:GB:1'] ?? 0));
    assert.ok(feetOn(sim, 1, 'PX'));
    assert.equal(sim.status, 'escaped');
  });

  void it('verifies as a two-phase clear, and every echo is needed in each', () => {
    const parts: SegmentRun[] = [0, 1].map((seg) => {
      const sol = solve(seg);
      return { ghostRuns: sol.ghostRuns, winningInputs: sol.winningInputs };
    });
    assert.equal(verifySegmentedRun(STAGE_141, parts).escaped, true);
    parts.forEach((p, seg) => {
      p.ghostRuns.forEach((_, drop) => {
        const fewer = p.ghostRuns.filter((__, i) => i !== drop);
        const v = verifyRun(STAGE_141, fewer, p.winningInputs, {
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

  void it('the beacon lights only once the lift HP-lift raised is at the top', () => {
    const sol = solve(0);
    const sim = createInitialSimulation(STAGE_141, sol.ghostRuns, undefined, {
      segment: 0,
    });
    let readyAt = -1;
    let liftEnd = -1;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      const before = beaconReady(sim);
      stepSimulation(sim, inp);
      if (readyAt < 0 && !before && beaconReady(sim)) readyAt = sim.tick;
      if (sim.events.includes('mover-end:lift-E')) liftEnd = sim.tick;
    }
    assert.ok(liftEnd > 0);
    assert.equal(readyAt, liftEnd);
  });

  void it('cheese: echoes that just drop onto the plate leave you stranded', () => {
    const into: WaypointAction[] = [
      { kind: 'runTo', x: 1190 },
      { kind: 'jumpTo', x: 1500 },
    ];
    const sol = solve(0, {
      clones: [{ actions: into }, { actions: into }],
      finalPlayer: [
        { kind: 'runTo', x: 1190 },
        { kind: 'jumpTo', x: 1820, maxTicks: 200 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.equal(sol.escaped, false);
  });

  void it('cheese: a full-hold jump for echo B leaves the low cloud and never freezes', () => {
    const sol = solve(0, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 1190 },
            { kind: 'waitUntil', tick: 362 },
            { kind: 'jumpTo', x: 1420, holdJumpTicks: 18, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 1 }],
    });
    const { fractures } = replay(0, sol);
    assert.deepEqual(fractures, []);
  });

  void it('cheese: without the lamp echo C stays frozen in GB', () => {
    const sol = solve(1, {
      clones: [
        { actions: [{ kind: 'runTo', x: 1600 }] },
        {
          actions: [
            { kind: 'wait', ticks: 30 },
            { kind: 'runTo', x: 740, maxTicks: 900 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 240, maxTicks: 600 },
        { kind: 'waitForSwitch', switchId: 'PX', maxTicks: 900 },
        { kind: 'runTo', x: 120 },
      ],
    });
    assert.equal(sol.escaped, false);
  });

  void it('alternative: echo D keeps GW open and you light the lamp yourself', () => {
    const sol = solve(1, {
      clones: [
        { actions: [{ kind: 'runTo', x: 1600 }] },
        {
          actions: [
            { kind: 'wait', ticks: 30 },
            { kind: 'runTo', x: 740, maxTicks: 600 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1720 },
        { kind: 'waitUntil', tick: 270 },
        { kind: 'runTo', x: 820, maxTicks: 600 },
        // Over echo C, frozen on PX.
        { kind: 'jumpTo', x: 680 },
        { kind: 'runTo', x: 240, maxTicks: 600 },
        { kind: 'waitForSwitch', switchId: 'PX', maxTicks: 400 },
        { kind: 'runTo', x: 120 },
      ],
    });
    assert.equal(sol.escaped, true);
  });
});
