import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, WaterDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';
import { riseTickAt, waterSurfaceY } from '../shared/water';

/**
 * Rising time-sand and ironwood panels (daily 37). A floor at y 500, a
 * time-sand volume x 40–920, y 100–540 (bed 540, under the floor) that
 * climbs 60 px/s (1 px a tick) from tick 30, and a wooden panel on a wall
 * at x 900.
 */
const SAND: WaterDef = {
  id: 'sand',
  x: 40,
  y: 100,
  width: 880,
  height: 440,
  lethal: 'timesand',
  rise: { pxPerSec: 60, startTick: 30 },
};

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'sand-lab',
  dayLabel: 'Lab',
  title: 'Sand Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  height: 540,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 900, height: 40, style: 'stone' },
    { id: 'wall', x: 900, y: 0, width: 60, height: 540, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  echoVault: true,
  water: [SAND],
  ...patch,
});

const run = (sim: SimulationState, input: InputBitmask, ticks: number) => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
  }
};

void describe('rising time-sand', () => {
  void it('climbs like rising water and swallows you when it reaches your feet', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    run(sim, INPUT_NONE, 30);
    assert.equal(waterSurfaceY(sim, 'sand'), 540);
    // You stand on the floor (feet 500): it kills 4 px into your body.
    const deadline = riseTickAt(SAND, 496);
    assert.ok(deadline !== null);
    run(sim, INPUT_NONE, deadline - 31);
    assert.equal(sim.status, 'running');
    run(sim, INPUT_NONE, 3);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'timesand');
  });

  void it('swallows echoes it reaches and stays dry outside its segment', () => {
    const level = lab({ water: [{ ...SAND, segment: 1 }] });
    // Segment 0: the volume is dry all along.
    const dry = createInitialSimulation(level, [], 'hooded-runner');
    run(dry, INPUT_NONE, 200);
    assert.equal(dry.status, 'running');
    // Segment 1: an echo standing on the floor is swallowed.
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    run(rec, INPUT_NONE, 20);
    const echo = buildGhostRunFromState(rec, 'lab', 1);
    const sim = createInitialSimulation(level, [echo], 'hooded-runner', {
      segment: 1,
    });
    const drowned: string[] = [];
    for (let i = 0; i < 80 && sim.status === 'running'; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      drowned.push(...sim.events.filter((e) => e === 'clone-drowned:0'));
    }
    assert.deepEqual(drowned, ['clone-drowned:0']);
  });

  void it('leaves still time-sand a fixed rect', () => {
    const still: WaterDef = {
      id: 'pit',
      x: 300,
      y: 480,
      width: 80,
      height: 60,
      lethal: 'timesand',
    };
    const sim = createInitialSimulation(
      lab({
        water: [still],
        platforms: [
          { id: 'floor', x: 0, y: 500, width: 300, height: 40, style: 'stone' },
        ],
      }),
      [],
      'hooded-runner'
    );
    assert.equal(waterSurfaceY(sim, 'pit'), null);
    run(sim, INPUT_RIGHT, 120);
    assert.equal(sim.failCause, 'timesand');
  });
});

void describe('ironwood panels', () => {
  /** Walk right `walk` ticks from x 100, then loose a level shot. */
  const shootFrom = (walk: number, minFlight?: number): string[] => {
    const level = lab({
      water: [],
      quiver: { stun: 2, resonance: 0 },
      panels: [
        {
          id: 'pn',
          x: 900,
          y: 440,
          width: 20,
          height: 60,
          ...(minFlight !== undefined ? { minFlight } : {}),
        },
      ],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    run(sim, INPUT_RIGHT, walk);
    run(sim, INPUT_FIRE, 1);
    const events: string[] = [];
    for (let i = 0; i < 120; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      events.push(...sim.events);
    }
    return events;
  };

  void it('holds a long shot and snaps a short one', () => {
    const stuck = (e: string[]) =>
      e.some((x) => x.startsWith('arrow-stuck:pn'));
    const snapped = (e: string[]) => e.some((x) => x.startsWith('arrow-snap:'));
    // From x ≈ 500 the arrow flies ≈ 390 px: ironwood holds it.
    assert.equal(stuck(shootFrom(100, 300)), true);
    // From ~860 it flies ~30 px: plain wood holds it, ironwood doesn't.
    assert.equal(stuck(shootFrom(195)), true);
    const close = shootFrom(195, 300);
    assert.equal(stuck(close), false);
    assert.equal(snapped(close), true);
  });
});
