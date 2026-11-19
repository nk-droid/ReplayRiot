import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { sanctumBell } from '../shared/bells';
import { coneLamp } from '../shared/corruption';
import {
  frozenEchoById,
  frozenEchoPreview,
  type FrozenEchoDef,
  type FrozenEchoState,
} from '../shared/frozenEchoes';
import type { LevelDef, MoverDef, SwitchDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

// ---------------------------------------------------------------------------
// Lab: frozen echoes, the Kneeling Keeper (stage 148, `frozenEchoes.ts`)
// ---------------------------------------------------------------------------

const FLOOR = 420;

const lab = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'frozen-lab',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1600,
  echoVault: true,
  spawn: { x: 100, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1600, height: 120, style: 'stone' },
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
  quiver: { stun: 5, resonance: 2, anchor: 0, heavy: 0 },
  ...extra,
});

/** A slab flush in the floor, like stage 148's (centres 400 ↔ 700). */
const SLAB: MoverDef = {
  id: 'mv',
  width: 80,
  height: 20,
  mode: 'pingpong',
  path: [
    { x: 400, y: FLOOR + 10 },
    { x: 700, y: FLOOR + 10 },
  ],
  speed: 40,
  pauseTicks: 60,
};

const keeper = (extra: Partial<FrozenEchoDef> = {}): FrozenEchoDef => ({
  id: 'kp',
  recording: { ticks: 60, input: 'right' },
  purifiedBy: ['resonance', 'bell', 'lamp'],
  countsAsBody: true,
  ...extra,
});

const plate = (id: string, x: number, width = 80, weight = 1): SwitchDef => ({
  id,
  x,
  y: FLOOR,
  width,
  color: 'amber',
  label: id,
  wirePoints: [],
  weight,
});

type Steps = Array<[InputBitmask, number]>;

const run = (sim: SimulationState, steps: Steps): string[] => {
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    }
  }
  return events;
};

const kp = (sim: SimulationState): FrozenEchoState => {
  const fe = frozenEchoById(sim, 'kp');
  assert.ok(fe, 'the keeper exists');
  return fe;
};

const tickOf = (events: string[], ev: RegExp): number => {
  const hit = events.find((e) => ev.test(e));
  assert.ok(hit, `expected ${ev.source} in ${events.join(', ')}`);
  return Number(hit.split(' ')[0]);
};

/** Nock Resonance (one SWAP) and loose a level shot. */
const RESONANCE: Steps = [
  [INPUT_SWAP, 1],
  [INPUT_NONE, 1],
  [INPUT_FIRE, 1],
  [INPUT_NONE, 1],
];

void describe('frozen echoes (stage 148)', () => {
  void it('kneels on its deck and rides it exactly', () => {
    const level = lab({
      movers: [SLAB],
      frozenEchoes: [keeper({ riding: 'mv' })],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(sim.ghosts.length, 0, 'not an echo');
    for (let t = 0; t < 700; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      const deck = sim.movers.mv!;
      const b = kp(sim).body;
      assert.equal(kp(sim).phase, 'frozen');
      assert.ok(Math.abs(b.x - (deck.x + 40 - 14)) < 1e-9, `tick ${sim.tick}`);
      assert.equal(b.y, FLOOR - ACTOR_HEIGHT);
    }
  });

  void it('frozen it is stone: it stops you, you stand on it and ride it', () => {
    const level = lab({
      movers: [SLAB],
      frozenEchoes: [keeper({ riding: 'mv' })],
    });
    const sim = createInitialSimulation(level, []);
    // Walk into it: you stop at its west face, never inside it.
    for (let t = 0; t < 140; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      const b = kp(sim).body;
      assert.ok(sim.player.x + 28 <= b.x + 1e-6, `tick ${sim.tick}`);
    }
    assert.ok(kp(sim).body.x - (sim.player.x + 28) < 1, 'pressed against it');
    // Hop onto its head and ride it east, standing still.
    run(sim, [
      [INPUT_JUMP | INPUT_RIGHT, 14],
      [INPUT_RIGHT, 6],
    ]);
    run(sim, [[INPUT_NONE, 30]]);
    assert.equal(sim.player.groundId, 'frozen-kp');
    const off = sim.player.x - kp(sim).body.x;
    run(sim, [[INPUT_NONE, 90]]);
    assert.equal(sim.player.groundId, 'frozen-kp');
    assert.ok(Math.abs(sim.player.x - kp(sim).body.x - off) < 1e-6);
    assert.equal(sim.player.y, kp(sim).body.y - ACTOR_HEIGHT);
  });

  void it('Resonance frees it: it walks its recording once, then stands for good; other arrows are spent', () => {
    const level = lab({ frozenEchoes: [keeper({ at: { x: 600, y: FLOOR } })] });
    const sim = createInitialSimulation(level, []);
    const stun = run(sim, [
      [INPUT_FIRE, 1],
      [INPUT_NONE, 90],
    ]);
    assert.ok(stun.some((e) => e.endsWith('frozen-shot:kp:stun')));
    assert.equal(kp(sim).phase, 'frozen');
    assert.equal(sim.shots.length, 0, 'the stun arrow is spent on it');
    const ev = run(sim, [...RESONANCE, [INPUT_NONE, 150]]);
    const freed = tickOf(ev, /frozen-freed:kp:resonance/);
    const stood = tickOf(ev, /frozen-stood:kp/);
    assert.equal(stood - freed, 60, 'one second of memory');
    const fe = kp(sim);
    assert.equal(fe.phase, 'standing');
    assert.equal(fe.freedBy, 'resonance');
    assert.ok(Math.abs(fe.body.x - (600 + 60 * (235 / 60))) < 1e-6);
    const x = fe.body.x;
    run(sim, [[INPUT_NONE, 120]]);
    assert.equal(kp(sim).body.x, x, 'it stands for good');
    assert.equal(sim.player.bow?.resonance, 1, 'the Resonance arrow is spent');
  });

  void it('walking it is intangible; standing, its head is a one-way top you walk through', () => {
    const level = lab({ frozenEchoes: [keeper({ at: { x: 300, y: FLOOR } })] });
    const sim = createInitialSimulation(level, []);
    run(sim, [...RESONANCE, [INPUT_NONE, 100]]);
    assert.equal(kp(sim).phase, 'standing');
    const kx = kp(sim).body.x;
    // Walk right through it.
    run(sim, [[INPUT_RIGHT, 200]]);
    assert.ok(sim.player.x > kx + 100, 'you walk through a standing keeper');
    // Come back and hop onto its head.
    const back = createInitialSimulation(level, []);
    run(back, [...RESONANCE, [INPUT_NONE, 100]]);
    const target = kp(back).body.x;
    for (let i = 0; i < 200 && back.player.x < target - 40; i += 1) {
      stepSimulation(back, INPUT_RIGHT);
    }
    run(back, [
      [INPUT_JUMP | INPUT_RIGHT, 10],
      [INPUT_RIGHT, 2],
    ]);
    run(back, [[INPUT_NONE, 40]]);
    assert.equal(back.player.groundId, 'frozen-kp');
    assert.equal(back.player.y, kp(back).body.y - ACTOR_HEIGHT);
    // A walking keeper is no step: a bell rung beside it frees it with you
    // on top, and it walks out from under you.
    const rung = lab({
      frozenEchoes: [keeper({ at: { x: 300, y: FLOOR } })],
      bells: [sanctumBell('b', 200, 360)],
    });
    const top = createInitialSimulation(rung, []);
    for (let i = 0; i < 200 && top.player.x < 260; i += 1) {
      stepSimulation(top, INPUT_RIGHT);
    }
    run(top, [
      [INPUT_JUMP | INPUT_RIGHT, 10],
      [INPUT_RIGHT, 3],
    ]);
    run(top, [[INPUT_NONE, 40]]);
    assert.equal(top.player.groundId, 'frozen-kp');
    // Face west and shoot the bell.
    const ev = run(top, [
      [INPUT_LEFT, 1],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 40],
    ]);
    tickOf(ev, /frozen-freed:kp:bell/);
    assert.equal(top.player.y, FLOOR - ACTOR_HEIGHT, 'you fall to the floor');
  });

  void it('weighs a plate as one body in every phase', () => {
    // Frozen on a plate; then freed, it walks onto another and stands.
    const level = lab({
      frozenEchoes: [keeper({ at: { x: 600, y: FLOOR } })],
      switches: [plate('A', 574), plate('B', 800), plate('heavy', 1300, 80, 2)],
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 2]]);
    assert.equal(sim.activeSwitches.A, true, 'frozen, it holds A');
    assert.equal(sim.activeSwitches.B, false);
    run(sim, [...RESONANCE, [INPUT_NONE, 120]]);
    assert.equal(sim.activeSwitches.A, false);
    assert.equal(sim.activeSwitches.B, true, 'standing, it holds B');
    // countsAsBody: false weighs nothing.
    const light = createInitialSimulation(
      lab({
        frozenEchoes: [
          keeper({ at: { x: 600, y: FLOOR }, countsAsBody: false }),
        ],
        switches: [plate('A', 574)],
      }),
      []
    );
    run(light, [[INPUT_NONE, 2]]);
    assert.equal(light.activeSwitches.A, false);
    // It is one body: a weight-2 plate needs you as well.
    const two = createInitialSimulation(
      lab({
        spawn: { x: 1300, y: FLOOR - ACTOR_HEIGHT },
        frozenEchoes: [keeper({ at: { x: 1340, y: FLOOR } })],
        switches: [plate('heavy', 1290, 100, 2)],
      }),
      []
    );
    run(two, [[INPUT_NONE, 2]]);
    assert.equal(two.switchLoad.heavy, 2);
    assert.equal(two.activeSwitches.heavy, true);
  });

  void it("a sanctum bell's pulse frees it within reach, not beyond", () => {
    const at = (x: number): SimulationState => {
      const sim = createInitialSimulation(
        lab({
          frozenEchoes: [keeper({ at: { x, y: FLOOR } })],
          bells: [sanctumBell('b', 40, 395)],
        }),
        []
      );
      run(sim, [
        [INPUT_LEFT, 1],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 60],
      ]);
      return sim;
    };
    // Bell centre (40, 395); keeper centre (x + 14, 401).
    const near = at(150);
    assert.equal(kp(near).freedBy, 'bell');
    const far = at(190);
    assert.equal(kp(far).phase, 'frozen');
    // Not listed: a bell leaves it frozen.
    const deaf = createInitialSimulation(
      lab({
        frozenEchoes: [
          keeper({ at: { x: 150, y: FLOOR }, purifiedBy: ['resonance'] }),
        ],
        bells: [sanctumBell('b', 40, 395)],
      }),
      []
    );
    const ev = run(deaf, [
      [INPUT_LEFT, 1],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 60],
    ]);
    assert.ok(ev.some((e) => e.endsWith('bell-ring:b')));
    assert.equal(kp(deaf).phase, 'frozen');
  });

  void it('a lit clarity lamp frees it after 30 ticks; a dark one never', () => {
    const level = lab({
      frozenEchoes: [keeper({ at: { x: 600, y: FLOOR } })],
      switches: [plate('L', 60)],
      lamps: [
        coneLamp({
          id: 'lamp',
          x: 614,
          y: 100,
          halfWidthAtFloor: 60,
          floorY: FLOOR,
          switchId: 'L',
        }),
      ],
    });
    const dark = createInitialSimulation(
      { ...level, spawn: { x: 200, y: FLOOR - ACTOR_HEIGHT } },
      []
    );
    run(dark, [[INPUT_NONE, 200]]);
    assert.equal(kp(dark).phase, 'frozen');
    // You stand on the lamp's plate from tick 0.
    const lit = createInitialSimulation(
      { ...level, spawn: { x: 86, y: FLOOR - ACTOR_HEIGHT } },
      []
    );
    const ev = run(lit, [[INPUT_NONE, 60]]);
    const on = tickOf(ev, /switch-on:L/);
    const freed = tickOf(ev, /frozen-freed:kp:lamp/);
    assert.ok(freed - on >= 29 && freed - on <= 31, `${on} → ${freed}`);
  });

  void it('Resonance is no key to one that lists only lamps', () => {
    const sim = createInitialSimulation(
      lab({
        frozenEchoes: [
          keeper({ at: { x: 600, y: FLOOR }, purifiedBy: ['lamp'] }),
        ],
      }),
      []
    );
    const ev = run(sim, [...RESONANCE, [INPUT_NONE, 90]]);
    assert.ok(ev.some((e) => e.endsWith('frozen-shot:kp:resonance')));
    assert.equal(kp(sim).phase, 'frozen');
  });

  void it('the memory-line is exact: where the preview ends is where it stops', () => {
    // Fire at the keeper on the moving slab at several moments, east- and
    // westbound; the preview taken just before the freeing tick matches.
    const plates: Array<string | null> = [];
    for (const wait of [100, 180, 330, 560, 700]) {
      const level = lab({
        movers: [SLAB],
        frozenEchoes: [keeper({ riding: 'mv' })],
        switches: [plate('P', 900)],
      });
      const sim = createInitialSimulation(level, []);
      run(sim, [
        [INPUT_NONE, wait],
        [INPUT_SWAP, 1],
        [INPUT_NONE, 1],
        [INPUT_FIRE, 1],
      ]);
      let before = structuredClone(sim);
      for (let i = 0; i < 200 && kp(sim).phase === 'frozen'; i += 1) {
        before = structuredClone(sim);
        stepSimulation(sim, INPUT_NONE);
      }
      assert.equal(kp(sim).freedBy, 'resonance', `wait ${wait}`);
      const preview = frozenEchoPreview(before, 'kp', (s) =>
        stepSimulation(s, INPUT_NONE)
      );
      assert.ok(preview, `wait ${wait}`);
      run(sim, [[INPUT_NONE, 80]]);
      const b = kp(sim).body;
      assert.equal(kp(sim).phase, 'standing');
      assert.ok(Math.abs(preview.end.x - (b.x + 14)) < 1e-6, `wait ${wait}`);
      assert.equal(preview.end.y, b.y + ACTOR_HEIGHT);
      assert.equal(preview.path.length, 61);
      assert.equal(
        preview.onPlate,
        sim.activeSwitches.P ? 'P' : null,
        `wait ${wait}: plate ${String(sim.activeSwitches.P)}`
      );
      plates.push(preview.onPlate);
    }
    assert.ok(plates.includes('P') && plates.includes(null), plates.join());
  });

  void it('recording matches replay: an echo that freed it frees it again', () => {
    const level = lab({
      movers: [SLAB],
      frozenEchoes: [keeper({ riding: 'mv' })],
    });
    const inputs: InputBitmask[] = [
      ...Array<InputBitmask>(40).fill(INPUT_RIGHT),
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_FIRE,
      ...Array<InputBitmask>(150).fill(INPUT_NONE),
    ];
    const rec = createInitialSimulation(level, []);
    const recEv: string[] = [];
    for (const inp of inputs) {
      stepSimulation(rec, inp);
      recEv.push(...rec.events.map((e) => `${rec.tick} ${e}`));
    }
    const ghost: GhostRun = {
      id: 'g1',
      author: 'test',
      levelId: level.id,
      attemptNumber: 1,
      inputs,
      keyframes: [],
      durationTicks: inputs.length,
      moves: 1,
      roleLabel: '',
      skinId: 'hooded-runner',
    };
    const rep = createInitialSimulation(level, [ghost]);
    const repEv = run(rep, [[INPUT_NONE, inputs.length]]);
    assert.equal(
      tickOf(repEv, /frozen-freed:kp:resonance/),
      tickOf(recEv, /frozen-freed:kp:resonance/)
    );
    assert.equal(kp(rep).body.x, kp(rec).body.x);
    assert.equal(rep.ghosts.length, 1, 'still one echo');
  });
});
