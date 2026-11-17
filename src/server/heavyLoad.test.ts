import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import { STAGE_087, STAGE_087_SOLUTION } from '../shared/chambers/stage087';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import { gateLiftById, pulleyRingPoint } from '../shared/pulleys';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * A floor at y 500. Brace B1 under the spawn (hand 120, 481), brace B2 at
 * hand x 200. Handle H level with the hands at (380, 481): 260 px from B1,
 * 180 from B2. Bell G (80 × 80) rests on the floor at x 560, raised up to
 * 120 px by H (weight 4: two Chain II reels at once).
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'heavy-lab',
  dayLabel: 'Lab',
  title: 'Heavy Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 106, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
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
  chain: { tier: 2, ratchet: true },
  braces: [
    { id: 'b1', x: 100, y: 500, width: 40 },
    { id: 'b2', x: 180, y: 500, width: 40 },
  ],
  pulleys: [
    {
      id: 'h',
      x: 380,
      y: 481,
      load: {
        kind: 'heavy',
        id: 'g',
        weight: 4,
        travelPx: 120,
        toward: { x: 260, y: 481 },
      },
    },
  ],
  gates: [{ id: 'g', x: 560, y: 420, width: 80, height: 80, liftedBy: 'h' }],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const inputs = (steps: Steps): InputBitmask[] =>
  steps.flatMap(([input, ticks]) => Array<InputBitmask>(ticks).fill(input));

/** Plays inputs, collecting every event. */
const run = (
  sim: SimulationState,
  steps: Steps,
  events: string[] = []
): SimulationState => {
  for (const input of inputs(steps)) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    events.push(...sim.events);
  }
  return sim;
};

const record = (level: LevelDef, ghosts: GhostRun[], steps: Steps): GhostRun =>
  buildGhostRunFromState(
    run(createInitialSimulation(level, ghosts), steps),
    'lab',
    ghosts.length + 1
  );

/** Walk from the spawn (B1) to B2: 80 px right. */
const TO_B2: Steps = [[INPUT_RIGHT, 20]];
const settle = (ticks: number): Steps => [[INPUT_NONE, ticks]];
/** Throw at tick 30 (level, facing right), reel `n` ticks, hold, let go. */
const pump = (start: number, n: number, holdTicks = 10): Steps => [
  ...settle(Math.max(0, 30 - start)),
  [INPUT_CHAIN, 1],
  ...settle(19),
  [INPUT_CHAIN, CHAIN_TAP_TICKS + n],
  ...settle(holdTicks),
  [INPUT_CHAIN, 1],
  ...settle(1),
];

void describe('heavy pulley loads (stage 87)', () => {
  void it('one Chain II reel is too heavy; the brace keeps you planted', () => {
    const events: string[] = [];
    const sim = createInitialSimulation(lab(), []);
    run(sim, [...settle(30), [INPUT_CHAIN, 1], ...settle(19)], events);
    assert.ok(events.includes('chain-hooked:-1:pulley:h'));
    const x0 = sim.player.x;
    run(sim, [[INPUT_CHAIN, CHAIN_TAP_TICKS + 30]], events);
    assert.ok(events.includes('chain-heavy:-1:pulley:h'));
    assert.equal(gateLiftById(sim, 'g'), 0);
    assert.equal(sim.player.x, x0);
  });

  void it('unbraced, a lone reeler is hauled toward the handle', () => {
    const sim = createInitialSimulation(lab({ braces: [] }), []);
    run(sim, [...settle(30), [INPUT_CHAIN, 1], ...settle(19)]);
    const x0 = sim.player.x;
    run(sim, [[INPUT_CHAIN, CHAIN_TAP_TICKS + 10]]);
    assert.ok(sim.player.x > x0 + 30, `hauled ${sim.player.x - x0}`);
    assert.equal(gateLiftById(sim, 'g'), 0);
  });

  void it('two reels at once lift it 6 px a tick to the collar; it holds, then falls back', () => {
    const level = lab();
    const echo = record(level, [], pump(0, 30, 30));
    const events: string[] = [];
    const sim = createInitialSimulation(level, [echo]);
    run(sim, [...TO_B2, ...settle(10)], events);
    // Both throw at tick 30; both reel from tick 50 + the tap window.
    run(sim, [[INPUT_CHAIN, 1], ...settle(19)], events);
    run(sim, [[INPUT_CHAIN, CHAIN_TAP_TICKS + 1]], events);
    assert.equal(gateLiftById(sim, 'g'), 6);
    run(sim, [[INPUT_CHAIN, 9]], events);
    assert.equal(gateLiftById(sim, 'g'), 60);
    run(sim, [[INPUT_CHAIN, 20]], events);
    assert.equal(gateLiftById(sim, 'g'), 120);
    assert.ok(events.includes('gate-lift:g'));
    assert.ok(!events.some((e) => e.startsWith('chain-heavy')));
    // The handle has travelled 120 px toward the reelers (drawn).
    assert.deepEqual(pulleyRingPoint(sim, 'h'), { x: 260, y: 481 });
    // Held by both (not reeling): it stays.
    run(sim, settle(20), events);
    assert.equal(gateLiftById(sim, 'g'), 120);
    // Echo 1 lets go (its tap at tick 110): it falls at 5 px a tick.
    run(sim, settle(12), events);
    const lift = gateLiftById(sim, 'g');
    assert.ok(lift < 120 && lift > 60, `lift ${lift}`);
    run(sim, settle(30), events);
    assert.equal(gateLiftById(sim, 'g'), 0);
    assert.ok(events.includes('gate-shut:g'));
  });

  void it('carries its rider up and down, and catches a body it rises into', () => {
    const level = lab();
    // The echoes throw at tick 150 and reel from tick 178.
    const e1 = record(level, [], [...settle(120), ...pump(0, 30, 30)]);
    const e2 = record(
      level,
      [e1],
      [...TO_B2, ...settle(100), ...pump(0, 30, 30)]
    );
    const sim = createInitialSimulation(level, [e1, e2]);
    // Onto the bell's top (y 420) at x ≈ 590 while it rests.
    run(sim, [
      [INPUT_RIGHT, 104],
      [INPUT_RIGHT | INPUT_JUMP, 18],
      [INPUT_RIGHT, 4],
    ]);
    run(sim, settle(Math.max(0, 176 - sim.tick)));
    assert.equal(sim.player.groundId, 'g');
    assert.equal(gateLiftById(sim, 'g'), 0);
    run(sim, settle(6));
    const lift = gateLiftById(sim, 'g');
    assert.ok(lift > 0);
    assert.equal(sim.player.y + 38, 420 - lift);
    assert.equal(sim.player.groundId, 'g');
    // A short hop rises slower than the bell: it catches you at once.
    let airborne = 0;
    stepSimulation(sim, INPUT_JUMP);
    for (let i = 0; i < 6; i += 1) {
      if (!sim.player.onGround) airborne += 1;
      stepSimulation(sim, INPUT_NONE);
    }
    assert.ok(airborne > 0);
    assert.equal(sim.player.groundId, 'g');
    assert.equal(sim.player.y + 38, 420 - gateLiftById(sim, 'g'));
    // Ride it back down to rest.
    run(sim, settle(100));
    assert.equal(gateLiftById(sim, 'g'), 0);
    assert.equal(sim.player.y + 38, 420);
    assert.equal(sim.player.groundId, 'g');
  });

  void it('falling, it comes to rest on a crate under it', () => {
    const level = lab();
    const reel = pump(0, 30, 30);
    const e1 = record(level, [], reel);
    const e2 = record(level, [e1], [...TO_B2, ...settle(10), ...reel.slice(1)]);
    const sim = createInitialSimulation(
      { ...level, crates: [{ id: 'c', x: 580, y: 460, size: 40 }] },
      [e1, e2]
    );
    run(sim, settle(100));
    assert.equal(gateLiftById(sim, 'g'), 120);
    run(sim, settle(80));
    // Its bottom stops on the crate's top (y 460): 40 px above rest.
    assert.equal(gateLiftById(sim, 'g'), 40);
  });

  void it('stage 87: the looped two-chain pump carries you to the loft; each echo is needed', () => {
    const sol = solveLevelWithScript(STAGE_087, STAGE_087_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    const v = verifyRun(STAGE_087, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.ok(!verifyRun(STAGE_087, fewer, sol.winningInputs).escaped);
    }
    // Both echoes fracture into Loop at tick 360 and keep pumping.
    const sim = createInitialSimulation(STAGE_087, sol.ghostRuns);
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      for (const e of sim.events) events.push(`${sim.tick} ${e}`);
    }
    assert.ok(events.includes('360 clone-fractured:0:loop'));
    assert.ok(events.includes('360 clone-fractured:1:loop'));
    assert.ok(events.includes('389 gate-lift:db-bell'));
    assert.ok(!events.some((e) => /clone-died|clone-shot/.test(e)));
  });
});
