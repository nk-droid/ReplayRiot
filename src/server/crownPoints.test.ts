import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import {
  createCrownState,
  crownBeaconReady,
  crownLamp,
  crownPointsCarriedInto,
} from '../shared/crownPoints';
import type { LevelDef, PlatformDef, SwitchDef } from '../shared/levels';
import { createInitialSimulation, stepSimulation } from '../shared/simulation';

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 420,
  width: 1920,
  height: 120,
  style: 'stone',
};

const plate = (id: string, x: number): SwitchDef => ({
  id,
  x,
  y: 420,
  width: 40,
  color: 'amber',
  label: id,
  wirePoints: [],
});

/**
 * A flat floor at y 420, you at x 60. A crate rests on plate P1; plate P2
 * is bare; a latch and a timer bullseye hang at chest height (lit at
 * once in the tests). Two beacon segments: the first wants 'a' kept.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'crown-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  width: 1920,
  spawn: { x: 46, y: 382 },
  platforms: [floor],
  switches: [plate('p1', 400), plate('p2', 80)],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c1', x: 400, y: 380, size: 40 }],
  sentinels: [],
  key: null,
  targets: [
    { id: 'latch', x: 900, y: 400, ticks: 60, latch: true },
    { id: 'timer', x: 1000, y: 400, ticks: 60 },
  ],
  crownPoints: [
    { id: 'a', label: 'A', switchIds: ['p1'], lamp: { x: 0, y: 0 } },
    { id: 'b', label: 'B', switchIds: ['p2'], lamp: { x: 0, y: 0 } },
    { id: 'c', label: 'C', switchIds: ['latch'], lamp: { x: 0, y: 0 } },
    { id: 'd', label: 'D', switchIds: ['timer'], lamp: { x: 0, y: 0 } },
  ],
  segments: [
    {
      id: 's1',
      spawn: { x: 46, y: 382 },
      maxClones: 2,
      beacon: { x: 1500, y: 420 },
      requires: { kept: ['a'] },
    },
    { id: 's2', spawn: { x: 46, y: 382 }, maxClones: 2 },
  ],
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

void describe('crown points (daily 90)', () => {
  void it('a crate keeps a plate; you only hold one', () => {
    const level = lab();
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    stepSimulation(sim, INPUT_NONE);
    assert.equal(crownLamp(sim, 'a'), 'kept');
    assert.equal(crownLamp(sim, 'b'), 'dark');
    // Walk onto P2 (x 80–120): held, its circuit on.
    for (let i = 0; i < 12; i += 1) stepSimulation(sim, INPUT_RIGHT);
    for (let i = 0; i < 4; i += 1) stepSimulation(sim, INPUT_NONE);
    assert.equal(crownLamp(sim, 'b'), 'held');
    assert.equal(sim.activeSwitches['b'], true);
    assert.equal(crownBeaconReady(sim), true);
  });

  void it('a latched bullseye is kept, a timer is held', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner', {
      segment: 0,
    });
    sim.targetsLit['latch'] = 1_000_000_000;
    sim.targetsLit['timer'] = 30;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(crownLamp(sim, 'c'), 'kept');
    assert.equal(crownLamp(sim, 'd'), 'held');
  });

  void it('the beacon wants its points kept; later segments keep them', () => {
    const bare = lab({ crates: [] });
    const sim = createInitialSimulation(bare, [], 'hooded-runner', {
      segment: 0,
    });
    stepSimulation(sim, INPUT_NONE);
    assert.equal(crownLamp(sim, 'a'), 'dark');
    assert.equal(crownBeaconReady(sim), false);
    assert.deepEqual(crownPointsCarriedInto(bare, 1), ['a']);
    assert.deepEqual(createCrownState(bare, 1)?.lamps, {
      a: 'kept',
      b: 'dark',
      c: 'dark',
      d: 'dark',
    });
    const next = createInitialSimulation(bare, [], 'hooded-runner', {
      segment: 1,
    });
    stepSimulation(next, INPUT_NONE);
    assert.equal(next.activeSwitches['a'], true);
    // A chamber without crown points has no crown state.
    assert.equal(createCrownState(lab({ crownPoints: [] }), 0), null);
  });
});
