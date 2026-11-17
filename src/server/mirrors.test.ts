import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { coneLamp, type RiftZoneDef } from '../shared/corruption';
import type { LevelDef } from '../shared/levels';
import { laserPath, type MirrorDef } from '../shared/mirrors';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  SHOT_RANGE,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;
const SPAWN_X = 60;

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'mirror-test',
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
  spawn: { x: SPAWN_X, y: FLOOR - ACTOR_HEIGHT },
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
    x: 1150,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): { run: GhostRun; sim: SimulationState } => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return { run: buildGhostRunFromState(sim, 'test', prior.length + 1), sim };
};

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

const has = (log: string[], event: string): boolean =>
  log.some((e) => e.split(':').slice(1).join(':') === event);

/** A tap of Fire (one tick held, then released): a level shot. */
const TAP: InputBitmask[] = [INPUT_FIRE, INPUT_NONE];

/** A cyan field over a standing spot x 300–360 (the echo's centre at 330). */
const MIRROR_FIELD: RiftZoneDef = {
  id: 'fm',
  rect: { x: 300, y: 300, w: 60, h: 120 },
  strain: 'mirror',
  mode: 'static',
  nodeAt: { x: 330, y: 300 },
  nodeCoverable: false,
};

/** Ticks for a body walking right from the spawn until its centre is at x. */
const walkTo = (x: number): number =>
  Math.ceil((x - SPAWN_X - ACTOR_WIDTH / 2) / (235 / 60));

void describe('Mirror strain', () => {
  void it('swaps left and right from the fracture while the recording plays on', () => {
    const level = room({ riftFields: [MIRROR_FIELD] });
    // Walk into the field and stand a second and a half (it fractures),
    // then walk right for a second.
    const inputs = [
      ...hold(INPUT_RIGHT, walkTo(330)),
      ...hold(INPUT_NONE, 90),
      ...hold(INPUT_RIGHT, 60),
      ...hold(INPUT_NONE, 10),
    ];
    const rec = record(level, inputs);
    const recEndX = rec.sim.player.x;
    const sim = createInitialSimulation(level, [rec.run]);
    const log: string[] = [];
    let fractureX = -1;
    let facingAfter = 0;
    for (const inp of hold(INPUT_NONE, inputs.length)) {
      play(sim, [inp], log);
      if (fractureX < 0 && sim.ghosts[0]!.strain === 'mirror') {
        fractureX = sim.ghosts[0]!.x;
        facingAfter = sim.ghosts[0]!.facing;
      }
    }
    assert.ok(has(log, 'clone-fractured:0:mirror'));
    // It turned round at the fracture, before it took a step.
    assert.equal(facingAfter, -1);
    // Its recording clock kept running through the fracture.
    assert.equal(sim.ghostClocks[0], inputs.length);
    const g = sim.ghosts[0]!;
    // The recorder walked right from the fracture point; the echo walked
    // the same distance left (its path reflected about where it broke).
    assert.ok(Math.abs(g.x - (2 * fractureX - recEndX)) < 1);
    assert.ok(g.x < fractureX - 200);
  });

  void it('fires the mirrored way and is turned back by a lamp', () => {
    const level = room({
      riftFields: [MIRROR_FIELD],
      quiver: { stun: 2, resonance: 0 },
      lamps: [
        coneLamp({
          id: 'l',
          x: 330,
          y: 200,
          halfWidthAtFloor: 40,
          floorY: FLOOR,
          switchId: 'pl',
        }),
      ],
      switches: [
        {
          id: 'pl',
          x: 900,
          y: FLOOR,
          width: 60,
          color: 'amber',
          label: 'PL',
          wirePoints: [],
        },
      ],
    });
    // Into the field, face right, and fire level once it has broken.
    const inputs = [
      ...hold(INPUT_RIGHT, walkTo(330)),
      ...hold(INPUT_NONE, 80),
      ...TAP,
      ...hold(INPUT_NONE, 20),
    ];
    const rec = record(level, inputs);
    const sim = createInitialSimulation(level, [rec.run]);
    play(sim, hold(INPUT_NONE, walkTo(330) + 83));
    const shot = sim.shots.find((s) => s.owner === 0);
    assert.ok(shot, 'the mirrored echo fired');
    assert.ok(shot.vx < 0, 'it fired left: its facing is mirrored');
    // You stand on the lamp's plate: the echo is purified and faces right
    // again, as its recording does.
    const sim2 = createInitialSimulation(level, [rec.run]);
    const log = play(sim2, [
      ...hold(INPUT_RIGHT, walkTo(930)),
      ...hold(INPUT_NONE, 120),
    ]);
    assert.ok(has(log, 'clone-fractured:0:mirror'));
    assert.ok(has(log, 'clone-purified:0'));
    assert.equal(sim2.ghosts[0]!.facing, 1);
  });
});

/** A bank-up: a "/" on the floor at x 340–380 with a slotted bullseye over it. */
const BANK_UP = (): LevelDef =>
  room({
    quiver: { stun: 3, resonance: 0 },
    mirrors: [{ id: 'm1', x: 340, y: 380, angle: 45 }],
    platforms: [
      { id: 'floor', x: 0, y: FLOOR, width: 1200, height: 120, style: 'stone' },
      { id: 'slab-a', x: 0, y: 220, width: 340, height: 40, style: 'stone' },
      { id: 'slab-b', x: 380, y: 220, width: 820, height: 40, style: 'stone' },
    ],
    targets: [
      { id: 't1', x: 360, y: 240, ticks: 240, latch: true, facing: 'down' },
    ],
  });

void describe('mirror reflectors', () => {
  void it('turns a level arrow straight up into a ceiling bullseye', () => {
    const sim = createInitialSimulation(BANK_UP(), []);
    const log = play(sim, [
      ...hold(INPUT_RIGHT, 20),
      ...TAP,
      ...hold(INPUT_NONE, 40),
    ]);
    assert.ok(has(log, 'mirror-bounce:m1'));
    assert.ok(has(log, 'target-lit:t1'));
    assert.ok(sim.activeSwitches.t1);
  });

  void it('a 45° arrow snaps on the slab or the mirror, never the faced bullseye', () => {
    for (const lead of [0, 10, 20, 30, 40, 50, 60]) {
      const sim = createInitialSimulation(BANK_UP(), []);
      const log = play(sim, [
        ...hold(INPUT_RIGHT, lead + 1),
        ...hold(INPUT_FIRE, 16),
        ...hold(INPUT_NONE, 60),
      ]);
      assert.ok(!has(log, 'target-lit:t1'), `lead ${lead}`);
      assert.ok(!has(log, 'mirror-bounce:m1'), `lead ${lead}`);
    }
  });

  void it('a level arrow into a bullseye facing up snaps on its side', () => {
    const level = room({
      quiver: { stun: 1, resonance: 0 },
      targets: [{ id: 't', x: 400, y: 400, ticks: 240, facing: 'up' }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [...TAP, ...hold(INPUT_NONE, 60)]);
    assert.ok(!has(log, 'target-lit:t'));
    assert.ok(log.some((e) => e.includes('arrow-snap')));
  });

  void it('"\\" banks a level arrow straight down; range counts along the fold', () => {
    // A "\" hung at the runner's hand height 300 px away turns the arrow
    // down a deep shaft: it drops out of range 720 px from the bow.
    const m: MirrorDef = { id: 'm', x: 354, y: FLOOR - 39, angle: 135 };
    const level = room({
      quiver: { stun: 1, resonance: 0 },
      height: 1600,
      mirrors: [m],
      platforms: [
        { id: 'floor', x: 0, y: FLOOR, width: 354, height: 40, style: 'stone' },
        {
          id: 'floor-b',
          x: 394,
          y: FLOOR,
          width: 806,
          height: 40,
          style: 'stone',
        },
        { id: 'pit', x: 0, y: 1560, width: 1200, height: 40, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const log: string[] = [];
    let drop: { x: number; y: number } | null = null;
    for (const inp of [...TAP, ...hold(INPUT_NONE, 90)]) {
      play(sim, [inp], log);
      const pick = sim.pickups[0];
      if (!drop && pick) drop = { x: pick.x, y: pick.y };
    }
    assert.ok(has(log, 'mirror-bounce:m'));
    assert.ok(drop, 'it dropped out of range');
    // It flew level to the mirror's centre, then straight down its centre
    // line until 720 px in all.
    const handX = SPAWN_X + ACTOR_WIDTH / 2;
    const handY = FLOOR - ACTOR_HEIGHT / 2;
    const level1 = m.x + 20 - handX;
    assert.equal(drop.x, m.x + 20);
    assert.ok(Math.abs(drop.y - (handY + SHOT_RANGE - level1)) <= 12);
  });

  void it('is stone to bodies: you stand on a mirror block', () => {
    const level = room({ mirrors: [{ id: 'm', x: 200, y: 380, angle: 45 }] });
    const sim = createInitialSimulation(level, []);
    play(sim, [
      ...hold(INPUT_RIGHT, 22),
      ...hold(INPUT_RIGHT | INPUT_JUMP, 14),
    ]);
    play(sim, hold(INPUT_NONE, 40));
    assert.equal(sim.player.groundId, 'mirror:m');
    assert.equal(sim.player.y + ACTOR_HEIGHT, 380);
  });
});

/** One beam folded into two rows by "/" then "\": (25,320)→(900,320)→(900,200)→(25,200). */
const FOLDED = (extra: Partial<LevelDef> = {}): LevelDef =>
  room({
    width: 960,
    mirrors: [
      { id: 'm2', x: 880, y: 300, angle: 45 },
      { id: 'm3', x: 880, y: 180, angle: 135 },
    ],
    platforms: [
      { id: 'floor', x: 0, y: FLOOR, width: 960, height: 120, style: 'stone' },
      { id: 'wall', x: 0, y: 0, width: 25, height: 540, style: 'stone' },
      { id: 'ledge', x: 400, y: 260, width: 200, height: 20, style: 'stone' },
    ],
    lasers: [
      {
        id: 'le',
        x1: 25,
        y1: 320,
        x2: 880,
        y2: 320,
        controlledBySwitchIds: [],
        reflect: true,
      },
    ],
    ...extra,
  });

void describe('folded lasers', () => {
  void it('traces the beam through both mirrors to the wall', () => {
    const level = FOLDED();
    const solid = level.platforms;
    assert.deepEqual(laserPath(level, level.lasers[0]!, solid, 960, 540), [
      { x: 25, y: 320 },
      { x: 900, y: 320 },
      { x: 900, y: 200 },
      { x: 25, y: 200 },
    ]);
    const sim = createInitialSimulation(level, []);
    play(sim, [INPUT_NONE]);
    assert.equal(sim.foldedBeams?.le?.length, 4);
  });

  void it('kills you on the upper row as well as the lower', () => {
    // Stand on the ledge between the rows (feet 260, head 222): safe.
    const level = FOLDED({ spawn: { x: 480, y: 260 - ACTOR_HEIGHT } });
    const safe = createInitialSimulation(level, []);
    play(safe, hold(INPUT_NONE, 30));
    assert.equal(safe.status, 'running');
    // Jump: your head reaches the upper row.
    const sim = createInitialSimulation(level, []);
    play(sim, hold(INPUT_JUMP, 30));
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'laser');
  });

  void it('an echo shorting one row darkens every row', () => {
    const level = FOLDED({ spawn: { x: 480, y: 260 - ACTOR_HEIGHT } });
    const echo = record(level, [
      ...hold(INPUT_JUMP, 20),
      ...hold(INPUT_NONE, 5),
    ]);
    const sim = createInitialSimulation(level, [echo.run]);
    const log = play(sim, hold(INPUT_NONE, 15));
    assert.ok(has(log, 'clone-shorted:0:le'));
    assert.equal(sim.activeLasers.le, false);
    // You walk off the ledge into the lower row while it's dark: safe.
    play(sim, hold(INPUT_LEFT, 40));
    assert.equal(sim.status, 'running');
  });
});
