import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import {
  coneLamp,
  lampAimPoint,
  lampAngleDeg,
  sweepLamp,
  type RiftZoneDef,
} from '../shared/corruption';
import type { LampDef, LevelDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  LAMP_PURIFY_TICKS,
  buildGhostRunFromState,
  createInitialSimulation,
  lampAimX,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Sweeping clarity lamps, angle form (stage 86's Keeper's Eye): the cone
 * turns about the lamp by degrees, as a triangle wave over its period. The
 * floor-width form (`sweep: { fromX, toX }`, `coneLamp`) is unchanged.
 */

const FLOOR = 420;

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'sweep-lamp-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1200,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1200, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1100,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...extra,
});

/** A stall field over the floor, tall enough to freeze a jump. */
const FIELD: RiftZoneDef = {
  id: 'f',
  rect: { x: 400, y: 200, w: 200, h: 220 },
  strain: 'stall',
  mode: 'static',
  nodeAt: { x: 620, y: 416 },
};

/** The Keeper's Eye in miniature: 30° → 150° and back over 600 ticks. */
const EYE_DEF = {
  id: 'eye',
  x: 480,
  y: 40,
  cone: { lengthPx: 700, halfAngleDeg: 8 },
  sweep: { fromDeg: 30, toDeg: 150, periodTicks: 600 },
};
const EYE = sweepLamp(EYE_DEF);

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const play = (
  sim: SimulationState,
  inputs: InputBitmask[],
  log: string[] = []
): string[] => {
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** The beam angle by plain trigonometry (an independent check). */
const beamDeg = (tick: number): number => {
  const t = tick % 600;
  return 30 + 120 * (t < 300 ? t / 300 : (600 - t) / 300);
};

const litAt = (lamp: LampDef, tick: number, x: number, y: number): boolean => {
  const phi = (Math.atan2(y - lamp.y, x - lamp.x) * 180) / Math.PI;
  const r = Math.hypot(x - lamp.x, y - lamp.y);
  return Math.abs(phi - beamDeg(tick)) <= 8 && r <= 700;
};

void describe('sweeping lamp: two forms', () => {
  void it('the floor-width form aims exactly as before', () => {
    const old: LampDef = {
      id: 'old',
      x: 600,
      y: 40,
      length: 500,
      halfWidthRatio: 0.18,
      aimY: 420,
      sweep: { fromX: 380, toX: 820, periodTicks: 360 },
    };
    for (let tick = 0; tick < 800; tick += 7) {
      const t = tick % 360;
      const frac = t < 180 ? t / 180 : (360 - t) / 180;
      const x = 380 + (820 - 380) * frac;
      assert.deepEqual(lampAimPoint(old, tick), { x, y: 420 });
      assert.equal(lampAimX(old, tick), x);
      assert.equal(lampAngleDeg(old, tick), null);
    }
    const down = coneLamp({
      id: 'down',
      x: 300,
      y: 100,
      halfWidthAtFloor: 60,
      floorY: 420,
    });
    assert.deepEqual(lampAimPoint(down, 123), { x: 300, y: 420 });
  });

  void it('the angle form turns 30° → 150° and back as a triangle wave', () => {
    assert.ok(
      Math.abs(EYE.halfWidthRatio - Math.tan((8 * Math.PI) / 180)) < 1e-9
    );
    assert.deepEqual(EYE.cone, { lengthPx: 700, halfAngleDeg: 8 });
    for (const [tick, deg] of [
      [0, 30],
      [150, 90],
      [300, 150],
      [450, 90],
      [600, 30],
      [675, 60],
    ] as const) {
      assert.ok(Math.abs(lampAngleDeg(EYE, tick)! - deg) < 1e-9, `${tick}`);
      assert.ok(Math.abs(beamDeg(tick) - deg) < 1e-9);
    }
    // 0.4° a tick; straight down at tick 150, 700 px below the lens.
    const aim = lampAimPoint(EYE, 150);
    assert.ok(Math.abs(aim.x - 480) < 1e-6 && Math.abs(aim.y - 740) < 1e-6);
    const right = lampAimPoint(EYE, 0);
    assert.ok(right.x > 480 && right.y > 40);
  });
});

void describe('sweeping lamp: purify and resume late', () => {
  const level = room({ riftFields: [FIELD], lamps: [EYE] });
  // Wait, walk into the field under the lens, idle, then jump: replayed,
  // the field freezes it 9 ticks into the jump (just after the outward
  // pass has gone by).
  const inputs = [
    ...hold(INPUT_NONE, 60),
    ...hold(INPUT_RIGHT, 104),
    ...hold(INPUT_NONE, 30),
    ...hold(INPUT_JUMP | INPUT_RIGHT, 6),
    ...hold(INPUT_RIGHT, 20),
    ...hold(INPUT_NONE, 70),
  ];
  const recorded = new Map<number, { x: number; y: number }>();
  const live = createInitialSimulation(level, []);
  for (const inp of inputs) {
    stepSimulation(live, inp);
    recorded.set(live.tick, { x: live.player.x, y: live.player.y });
  }
  const echo: GhostRun = buildGhostRunFromState(live, 'test', 1);

  void it('a stall frozen after the pass is a step until the beam returns', () => {
    const sim = createInitialSimulation(level, [echo]);
    const log: string[] = [];
    let at = { x: 0, y: 0 };
    for (let i = 0; i < 700 && sim.status === 'running'; i += 1) {
      play(sim, [INPUT_NONE], log);
      if (sim.ghosts[0]!.strain === 'stall' && at.y === 0) {
        at = {
          x: sim.ghosts[0]!.x + ACTOR_WIDTH / 2,
          y: sim.ghosts[0]!.y + ACTOR_HEIGHT / 2,
        };
      }
    }
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    const purified = tickOf(log, 'clone-purified:0');
    assert.ok(fractured > 171 && fractured < 230, `fractured ${fractured}`);
    // Frozen mid-air, under the lens and past the outward pass.
    assert.ok(at.y < FLOOR - ACTOR_HEIGHT / 2 - 10, `centre y ${at.y}`);
    // Labelled ticks are one past the lamp's tick (it reads the tick
    // before stepping it). Counting starts on the tick after the fracture.
    let expected = -1;
    for (let t = fractured + 1; t < 700 && expected < 0; t += 1) {
      let run = 0;
      while (run < LAMP_PURIFY_TICKS && litAt(EYE, t - 1 + run, at.x, at.y)) {
        run += 1;
      }
      if (run === LAMP_PURIFY_TICKS) expected = t + LAMP_PURIFY_TICKS - 1;
    }
    assert.equal(purified, expected);
    // The return pass: a step for over four seconds.
    assert.ok(purified - fractured > 240, `step ${purified - fractured}`);
  });

  void it('a woken stall replays its recorded path exactly, late', () => {
    const sim = createInitialSimulation(level, [echo]);
    const log: string[] = [];
    const seen = new Map<number, { x: number; y: number }>();
    for (let i = 0; i < 620 && sim.status === 'running'; i += 1) {
      play(sim, [INPUT_NONE], log);
      seen.set(sim.tick, { x: sim.ghosts[0]!.x, y: sim.ghosts[0]!.y });
    }
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    const purified = tickOf(log, 'clone-purified:0');
    assert.ok(fractured > 0 && purified > fractured);
    // Before the freeze it is the recording; frozen, it holds still.
    for (let t = 1; t <= fractured; t += 1) {
      assert.deepEqual(seen.get(t), recorded.get(t), `before, tick ${t}`);
    }
    for (let t = fractured; t <= purified; t += 1) {
      assert.deepEqual(seen.get(t), recorded.get(fractured), `frozen ${t}`);
    }
    // Woken: the pre-fracture velocity and the paused clock, so the rest of
    // the jump (and the walk after it) is the recording, exactly, late.
    // (Up to the end of the recording, before the static stalls it again.)
    const late = purified - fractured;
    for (let k = 1; fractured + k <= inputs.length && k < 59; k += 1) {
      assert.deepEqual(
        seen.get(purified + k),
        recorded.get(fractured + k),
        `woken, +${k}`
      );
    }
    assert.ok(late > 0);
  });

  void it('verifies like the server, and a switched sweep is dark off its plate', () => {
    const sim = createInitialSimulation(level, [echo]);
    // Wait out the echo, then run right, hopping it on the way.
    const runner = [
      ...hold(INPUT_NONE, 500),
      ...hold(INPUT_RIGHT, 100),
      ...hold(INPUT_JUMP | INPUT_RIGHT, 20),
      ...hold(INPUT_RIGHT, 200),
    ];
    play(sim, runner);
    assert.equal(sim.status, 'escaped');
    assert.ok(verifyRun(level, [echo], sim.recordedInputs).escaped);
    const switched = room({
      riftFields: [FIELD],
      switches: [
        {
          id: 'P',
          x: 1000,
          y: FLOOR,
          width: 60,
          color: 'cyan',
          label: 'P',
          wirePoints: [],
        },
      ],
      lamps: [sweepLamp({ ...EYE_DEF, switchId: 'P' })],
    });
    const dark = createInitialSimulation(switched, [echo]);
    const log = play(dark, hold(INPUT_NONE, 650));
    assert.ok(tickOf(log, 'clone-fractured:0:stall') > 0);
    assert.equal(tickOf(log, 'clone-purified:0'), -1);
  });
});
