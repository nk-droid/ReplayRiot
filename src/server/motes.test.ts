import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_064, STAGE_064_SOLUTION } from '../shared/chambers/stage064';
import {
  RIFT_EXPOSURE_TICKS,
  riftFieldLive,
  type RiftZoneDef,
} from '../shared/corruption';
import type { LevelDef } from '../shared/levels';
import {
  MOTE_DISPERSE_TICKS,
  NODE_SUPPRESS_TICKS,
  moteDispersed,
  motePosition,
  type MoteDef,
} from '../shared/motes';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

/** A grey mote parked at waist height at x 400 (a zero-length path). */
const PARKED: MoteDef = {
  id: 'm',
  strain: 'stall',
  path: [
    { x: 400, y: 400 },
    { x: 400, y: 400 },
  ],
  speed: 60,
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'motes-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1400,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1400, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1300,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 4, resonance: 0 },
  motes: [PARKED],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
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

const has = (log: string[], prefix: string): boolean =>
  log.some((e) => e.split(':').slice(1).join(':').startsWith(prefix));

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** A level shot: one tick of Fire, then release. */
const TAP: InputBitmask[] = [INPUT_FIRE, INPUT_NONE];

void describe('rift motes: drifting', () => {
  const def: MoteDef = {
    id: 'd',
    strain: 'stall',
    path: [
      { x: 300, y: 400 },
      { x: 660, y: 400 },
    ],
    speed: 60,
  };

  void it('ping-pongs along its path at its speed, a pure function of the tick', () => {
    assert.deepEqual(motePosition(def, 0), { x: 300, y: 400 });
    assert.deepEqual(motePosition(def, 60), { x: 360, y: 400 });
    assert.deepEqual(motePosition(def, 360), { x: 660, y: 400 });
    assert.deepEqual(motePosition(def, 420), { x: 600, y: 400 });
    assert.deepEqual(motePosition(def, 720), { x: 300, y: 400 });
    assert.deepEqual(motePosition({ ...def, offsetTicks: 60 }, 0), {
      x: 360,
      y: 400,
    });
  });

  void it('a loop runs back to its first point and on round', () => {
    const loop: MoteDef = {
      id: 'l',
      strain: 'stall',
      mode: 'loop',
      path: [
        { x: 0, y: 0 },
        { x: 60, y: 0 },
        { x: 60, y: 60 },
      ],
      speed: 60,
    };
    assert.deepEqual(motePosition(loop, 90), { x: 60, y: 30 });
    // 150 px along: 30 px down the closing diagonal from (60, 60).
    const back = motePosition(loop, 150);
    assert.ok(Math.abs(back.x - 38.79) < 0.1 && Math.abs(back.y - 38.79) < 0.1);
  });
});

void describe('rift motes: touch', () => {
  void it('breaks a clean echo the instant it touches it', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, 120));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 120));
    const touch = tickOf(log, 'mote-touch:m:0');
    assert.ok(touch > 0, 'it touched');
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), touch);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    const g = sim.ghosts[0]!;
    assert.ok(g.x + 28 >= 388 && g.x + 28 <= 400, `stopped at ${g.x}`);
  });

  void it('stings you and nothing more; walls and crates are no bar', () => {
    const level = room({
      platforms: [
        {
          id: 'floor',
          x: 0,
          y: FLOOR,
          width: 1400,
          height: 120,
          style: 'stone',
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, hold(INPUT_RIGHT, 120));
    assert.ok(has(log, 'mote-sting:m'));
    assert.equal(sim.status, 'running');
    assert.ok(sim.player.x > 450, 'you walked straight through');
  });

  void it('a corrupted echo ignores it', () => {
    // Mirror keeps its clock running: once broken, held Right walks it
    // left, back through a parked grey mote that leaves it alone.
    const mirror: RiftZoneDef = {
      id: 'f',
      rect: { x: 330, y: 300, w: 150, h: 120 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 480, y: 300 },
      nodeCoverable: false,
    };
    const level = room({
      spawn: { x: 300, y: FLOOR - ACTOR_HEIGHT },
      riftFields: [mirror],
      motes: [
        {
          ...PARKED,
          path: [
            { x: 200, y: 400 },
            { x: 200, y: 400 },
          ],
        },
      ],
    });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, 10),
      ...hold(INPUT_NONE, 65),
      ...hold(INPUT_RIGHT, 100),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 180));
    assert.ok(has(log, 'clone-fractured:0:mirror'));
    assert.ok(sim.ghosts[0]!.x < 150, 'it walked back past the mote');
    assert.ok(!has(log, 'mote-touch:m:0'));
    assert.equal(sim.ghosts[0]!.strain, 'mirror');
  });
});

void describe('rift motes: arrows disperse them', () => {
  void it('an arrow scatters it 4 s: an outline that breaks nobody, then it reforms', () => {
    const level = room();
    // Echo fires at once, then walks into the mote's spot while it's out.
    const echo = record(level, [...TAP, ...hold(INPUT_RIGHT, 400)]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 60));
    const hit = tickOf(log, 'mote-dispersed:m:0');
    assert.ok(hit > 0, 'the arrow hit it');
    assert.ok(has(log, 'pickup-dropped'), 'the arrow drops where it hit');
    const def = level.motes![0]!;
    assert.ok(moteDispersed(sim, def));
    play(sim, hold(INPUT_NONE, 200), log);
    assert.ok(!has(log, 'mote-touch'), 'the echo walked through it');
    assert.equal(sim.ghosts[0]!.strain, 'none');
    play(sim, hold(INPUT_NONE, MOTE_DISPERSE_TICKS), log);
    assert.equal(tickOf(log, 'mote-reformed:m'), hit + MOTE_DISPERSE_TICKS);
    assert.ok(!moteDispersed(sim, def));
  });

  void it('your arrows count too', () => {
    const level = room();
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [...TAP, ...hold(INPUT_NONE, 60)]);
    assert.ok(has(log, 'mote-dispersed:m:-1'));
  });
});

void describe('arrows on rift nodes', () => {
  /** A grey field x 300–700 with its node standing at (720, 400). */
  const FIELD: RiftZoneDef = {
    id: 'f',
    rect: { x: 300, y: 200, w: 400, h: 220 },
    strain: 'stall',
    mode: 'static',
    nodeAt: { x: 720, y: 400 },
  };
  const level = room({ motes: [], riftFields: [FIELD] });

  void it('darkens the field 4 s and shatters; rings inside empty', () => {
    // An echo walks into the field and stops; you shoot the node behind it
    // as it goes in.
    const echo = record(level, hold(INPUT_RIGHT, 70));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, [...TAP, ...hold(INPUT_NONE, 60)]);
    assert.ok((sim.corruption?.exposure[0] ?? 0) > 0, 'its ring is filling');
    play(sim, hold(INPUT_NONE, 20), log);
    const hit = tickOf(log, 'rift-node-hit:f:-1');
    assert.ok(hit > 0, 'the arrow struck the node');
    assert.ok(!has(log, 'pickup-dropped'), 'the arrow shattered');
    assert.equal(sim.corruption?.exposure[0], 0, 'the ring emptied');
    assert.ok(!riftFieldLive(sim, FIELD));
    play(sim, hold(INPUT_NONE, NODE_SUPPRESS_TICKS), log);
    assert.equal(sim.ghosts[0]!.strain, 'none', 'dark for 4 s: no fracture');
    assert.equal(tickOf(log, 'rift-node-relit:f'), hit + NODE_SUPPRESS_TICKS);
    // Relit, the ring starts again from zero: a full second to fracture.
    play(sim, hold(INPUT_NONE, RIFT_EXPOSURE_TICKS + 5), log);
    const relit = tickOf(log, 'rift-node-relit:f');
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    assert.equal(fractured, relit + RIFT_EXPOSURE_TICKS - 1);
  });

  void it('a shielded node (and by default one behind a grille) lets arrows by', () => {
    for (const shield of [
      { nodeShielded: true },
      { nodeCoverable: false },
    ] as const) {
      const shielded = room({
        motes: [],
        riftFields: [{ ...FIELD, ...shield }],
      });
      const sim = createInitialSimulation(shielded, []);
      const log = play(sim, [...TAP, ...hold(INPUT_NONE, 90)]);
      assert.ok(!has(log, 'rift-node-hit'));
      assert.ok(riftFieldLive(sim, shielded.riftFields![0]!));
    }
  });
});

void describe('stage 64: Ossuary Crossing', () => {
  const segments = STAGE_064_SOLUTION.segments!;
  segments.forEach((part, seg) => {
    void it(`segment ${seg + 1}: solves, verifies, needs every echo, kills none`, () => {
      const sol = solveLevelWithScript(
        STAGE_064,
        { clones: part.clones, finalPlayer: part.finalPlayer },
        seg
      );
      assert.ok(sol.escaped, sol.failReason);
      const opts = { segment: seg };
      assert.ok(
        verifyRun(STAGE_064, sol.ghostRuns, sol.winningInputs, opts).escaped
      );
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.ok(
          !verifyRun(STAGE_064, fewer, sol.winningInputs, opts).escaped,
          `echo ${drop + 1} is needed`
        );
      }
      const sim = createInitialSimulation(
        STAGE_064,
        sol.ghostRuns,
        undefined,
        opts
      );
      const log = play(sim, sol.winningInputs);
      assert.ok(
        sim.ghosts.every((g) => g.alive),
        'no echo dies'
      );
      if (seg === 0) {
        assert.ok(has(log, 'mote-dispersed:m1:0'));
        assert.ok(has(log, 'rift-node-hit:f2:0'));
      } else {
        assert.ok(has(log, 'mote-touch:m3:0'), 'the mote catches echo 1');
        assert.equal(sim.ghosts[0]!.strain, 'stall');
        assert.ok(has(log, 'rift-node-hit:f4:1'));
        assert.ok(has(log, 'mote-dispersed:m4:1'));
        assert.equal(sim.ghosts[1]!.strain, 'none');
      }
    });
  });
});
