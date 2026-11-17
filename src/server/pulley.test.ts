import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import {
  CHAIN_TAP_TICKS,
  chainPlatforms,
  chainSegments,
} from '../shared/chain';
import { STAGE_043, STAGE_043_SOLUTION } from '../shared/chambers/stage043';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  GATE_DROP_SPEED,
  PULLEY_MIN_FAR,
  gateLiftById,
  pulleyRingPoint,
} from '../shared/pulleys';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** A bare chamber with Chain I and a floor at y 500. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'pulley-lab',
  dayLabel: 'Lab',
  title: 'Pulley Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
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
  chain: { tier: 1 },
  ...patch,
});

/**
 * A gallery (y 300, x 0–160) with you on it (hand 114, 281). Wheel W sits
 * on your 45° line, 85 px off; portcullis G hangs below it with its ring
 * 99 px under the wheel (rig 184 px). Post Q's knot is 18 px behind you.
 */
const gateLab = (patch: Partial<LevelDef> = {}): LevelDef =>
  lab({
    spawn: { x: 100, y: 262 },
    platforms: [
      { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
      { id: 'gallery', x: 0, y: 300, width: 160, height: 20, style: 'stone' },
    ],
    pulleys: [
      {
        id: 'w',
        x: 174,
        y: 221,
        load: { kind: 'gate', id: 'g', ring: { x: 174, y: 320 } },
      },
    ],
    gates: [{ id: 'g', x: 178, y: 320, width: 20, height: 180, liftedBy: 'w' }],
    posts: [{ id: 'q', x: 96, y: 300 }],
    ...patch,
  });

type Steps = Array<[InputBitmask, number]>;

const run = (sim: SimulationState, steps: Steps): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = []
): SimulationState => run(createInitialSimulation(level, ghosts), steps);

const THROW_UP: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 20],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];
const reel = (n: number): Steps => [
  [INPUT_CHAIN, CHAIN_TAP_TICKS + n],
  [INPUT_NONE, 1],
];

const chainOf = (sim: SimulationState, owner = -1) =>
  sim.chain?.chains.find((c) => c.owner === owner && c.phase !== 'retract');
const hand = (sim: SimulationState) => ({
  x: sim.player.x + 14,
  y: sim.player.y + 19,
});
const far = (sim: SimulationState, id = 'w'): number =>
  sim.chain?.pulleys?.[id]?.far ?? NaN;

void describe('Pulleys · hooking through a wheel', () => {
  void it('wraps over the wheel and latches the gate ring', () => {
    const sim = play(gateLab(), THROW_UP);
    const c = chainOf(sim);
    assert.equal(c?.phase, 'attached');
    assert.deepEqual(c?.target, { kind: 'pulley', id: 'w', ox: 0, oy: 0 });
    assert.ok(Math.abs((c?.length ?? 0) - 84.85) < 1, 'L is the near segment');
    assert.equal(far(sim), 99);
    const segs = chainSegments(sim, c!);
    assert.equal(segs.length, 2, 'holder → wheel → ring');
    assert.deepEqual(segs[1], [
      { x: 174, y: 221 },
      { x: 174, y: 320 },
    ]);
    assert.equal(gateLiftById(sim, 'g'), 0, 'hooking alone lifts nothing');
  });

  void it('comes up short when both segments together are too long', () => {
    const level = gateLab({
      pulleys: [
        {
          id: 'w',
          x: 174,
          y: 221,
          load: { kind: 'gate', id: 'g', ring: { x: 174, y: 340 } },
        },
      ],
    });
    // 84.9 + 119 = 203.9 > 200.
    const sim = play(level, [[INPUT_CHAIN | INPUT_JUMP, 1]]);
    const events: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      events.push(...sim.events);
    }
    assert.ok(events.some((e) => e.startsWith('chain-short:')));
    assert.equal(chainOf(sim)?.phase ?? 'retract', 'retract');
  });

  void it('takes one chain per wheel', () => {
    const first = play(gateLab(), [...THROW_UP, ...TAP, [INPUT_NONE, 5]]);
    assert.equal(chainOf(first)?.phase, 'tied');
    const ghost = buildGhostRunFromState(first, '[BOT] Lab', 1);
    // Step 20 px off the echo's knot (a press at a knot unties it), then
    // throw: the hook still meets the wheel.
    const sim = play(
      gateLab(),
      [
        [INPUT_RIGHT, 5],
        [INPUT_NONE, 35],
      ],
      [ghost]
    );
    assert.equal(chainOf(sim, 0)?.phase, 'tied');
    const events: string[] = [];
    stepSimulation(sim, INPUT_CHAIN | INPUT_JUMP);
    for (let i = 0; i < 20; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      events.push(...sim.events);
    }
    assert.ok(events.some((e) => e === 'chain-short:-1'));
  });
});

void describe('Pulleys · reeling a portcullis', () => {
  void it('lifts the gate 4 px a tick while you stay put', () => {
    const sim = play(gateLab(), THROW_UP);
    const before = hand(sim);
    run(sim, reel(10));
    assert.ok(Math.abs(gateLiftById(sim, 'g') - 40) < 0.01);
    assert.deepEqual(hand(sim), before);
    const plat = chainPlatforms(sim).find((p) => p.id === 'g');
    assert.equal(plat?.y, 320 - 40, 'the gate slab is raised');
  });

  void it('stops 24 px under the wheel, then hauls you to it', () => {
    const sim = play(gateLab(), THROW_UP);
    run(sim, reel(19));
    assert.ok(Math.abs(gateLiftById(sim, 'g') - (99 - PULLEY_MIN_FAR)) < 0.01);
    const before = hand(sim);
    run(sim, reel(6));
    assert.ok(Math.abs(far(sim) - PULLEY_MIN_FAR) < 0.01);
    const after = hand(sim);
    assert.ok(after.x > before.x + 5, 'hauled toward the wheel');
  });

  void it('rises as you back away and sinks as you step closer (held)', () => {
    const sim = play(gateLab(), [...THROW_UP, ...reel(10)]);
    const lift0 = gateLiftById(sim, 'g');
    run(sim, [[INPUT_LEFT, 6]]);
    const lift1 = gateLiftById(sim, 'g');
    assert.ok(lift1 > lift0 + 5, 'backing away raises it');
    run(sim, [[INPUT_RIGHT, 10]]);
    const lift2 = gateLiftById(sim, 'g');
    assert.ok(lift2 < lift1 - 5, 'stepping toward the wheel lowers it');
  });

  void it('holds rigidly once tied; untied it falls back at 360 px/s', () => {
    const sim = play(gateLab(), [...THROW_UP, ...reel(15), ...TAP]);
    assert.equal(chainOf(sim)?.phase, 'tied');
    const lift = gateLiftById(sim, 'g');
    assert.ok(lift > 55);
    run(sim, [
      [INPUT_RIGHT, 12],
      [INPUT_NONE, 60],
    ]);
    assert.equal(gateLiftById(sim, 'g'), lift, 'walking about changes nothing');
    // Back to the knot and untie.
    run(sim, [
      [INPUT_LEFT, 12],
      [INPUT_NONE, 2],
    ]);
    assert.ok(Math.abs(hand(sim).x - 96) <= 24);
    run(sim, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 1],
    ]);
    const l0 = gateLiftById(sim, 'g');
    run(sim, [[INPUT_NONE, 1]]);
    assert.ok(
      Math.abs(l0 - gateLiftById(sim, 'g') - GATE_DROP_SPEED / 60) < 0.01
    );
    run(sim, [[INPUT_NONE, 20]]);
    assert.equal(gateLiftById(sim, 'g'), 0);
  });

  void it('lets the gate drop when you let go', () => {
    const level = gateLab({ posts: [] });
    const sim = play(level, [...THROW_UP, ...reel(12), ...TAP]);
    assert.notEqual(chainOf(sim)?.phase, 'attached');
    run(sim, [[INPUT_NONE, 20]]);
    assert.equal(gateLiftById(sim, 'g'), 0);
  });
});

void describe('Pulleys · hoisting a crate', () => {
  /** Wheel on your 45° line from the floor; crate C under it (ring 59 px down). */
  const hoistLab = (): LevelDef =>
    lab({
      crates: [{ id: 'c', x: 174, y: 460, size: 40 }],
      pulleys: [{ id: 'w', x: 194, y: 401, load: { kind: 'crate', id: 'c' } }],
      posts: [{ id: 'q', x: 96, y: 500 }],
    });

  void it('lifts the crate; tied, it hangs as a solid step', () => {
    const sim = play(hoistLab(), [...THROW_UP, ...reel(8)]);
    const crate = sim.crates.find((c) => c.id === 'c')!;
    assert.ok(Math.abs(crate.y - (460 - 32)) < 0.01, 'up 32 px');
    assert.equal(crate.hung, true, 'held up, it can’t be shoved');
    assert.deepEqual(pulleyRingPoint(sim, 'w'), { x: 194, y: crate.y });
    run(sim, TAP);
    assert.equal(chainOf(sim)?.phase, 'tied');
    run(sim, [[INPUT_NONE, 60]]);
    assert.ok(Math.abs(crate.y - 428) < 0.01, 'the tie holds it');
  });

  void it('stops 24 px under the wheel', () => {
    const sim = play(hoistLab(), [...THROW_UP, ...reel(20)]);
    const crate = sim.crates.find((c) => c.id === 'c')!;
    assert.ok(Math.abs(crate.y - (401 + PULLEY_MIN_FAR)) < 0.01);
  });

  void it('drops when you let go', () => {
    const level = { ...hoistLab(), posts: [] };
    const sim = play(level, [...THROW_UP, ...reel(8), ...TAP]);
    run(sim, [[INPUT_NONE, 40]]);
    const crate = sim.crates.find((c) => c.id === 'c')!;
    assert.equal(crate.y, 460);
    assert.equal(crate.hung, false);
  });
});

void describe('Pulleys · Fixed rings, counterweight gates, plates', () => {
  void it('a ring load is Fixed: reeling hauls you toward the wheel', () => {
    const level = lab({
      pulleys: [
        {
          id: 'w',
          x: 174,
          y: 421,
          load: { kind: 'ring', ring: { x: 174, y: 480 } },
        },
      ],
    });
    const sim = play(level, THROW_UP);
    assert.equal(chainOf(sim)?.target?.kind, 'pulley');
    const before = hand(sim);
    run(sim, reel(6));
    assert.ok(hand(sim).x > before.x + 10, 'hauled');
    assert.equal(far(sim), 59, 'the ring stays put');
  });

  void it('a counterweight lifts its gate 1:1 and weighs its plate', () => {
    const level = lab({
      counterweights: [{ id: 'cw', x: 400, top: 300, bottom: 480, rest: 300 }],
      gates: [
        { id: 'g', x: 600, y: 380, width: 20, height: 120, liftedBy: 'cw' },
      ],
      switches: [
        {
          id: 'p',
          x: 380,
          y: 500,
          width: 40,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    stepSimulation(sim, INPUT_NONE);
    assert.equal(gateLiftById(sim, 'g'), 0);
    assert.equal(sim.activeSwitches.p, false);
    sim.chain!.weights.cw!.y = 480;
    sim.chain!.weights.cw!.reeledTick = sim.tick;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.activeSwitches.p, true, 'resting on its plate');
    // It climbs back by itself (nothing holds it).
    run(sim, [[INPUT_NONE, 5]]);
    assert.ok(gateLiftById(sim, 'g') < 180);
    assert.equal(sim.activeSwitches.p, false);
  });
});

void describe('Pulleys · stage 43', () => {
  void it('clears with its scripted solution, and every echo is needed', () => {
    const sol = solveLevelWithScript(STAGE_043, STAGE_043_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(
      verifyRun(STAGE_043, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_043, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });
});
