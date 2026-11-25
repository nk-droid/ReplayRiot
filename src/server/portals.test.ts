import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { RiftZoneDef } from '../shared/corruption';
import type { LevelDef } from '../shared/levels';
import {
  PORTAL_COOLDOWN_TICKS,
  ringAt,
  type PortalDef,
} from '../shared/portals';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;
const SPAWN_X = 60;

/** Ring A on the floor at x 300; its twin B 500 px right, up on a shelf. */
const PAIR: PortalDef = {
  id: 'ab',
  a: { x: 300, y: 390 },
  b: { x: 800, y: 150 },
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'portal-test',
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
    { id: 'shelf', x: 700, y: 180, width: 400, height: 20, style: 'stone' },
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
  portals: [PAIR],
  ...extra,
});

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

const has = (log: string[], event: string): boolean =>
  log.some((e) => e.split(':').slice(1).join(':') === event);

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): { run: GhostRun; sim: SimulationState } => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return { run: buildGhostRunFromState(sim, 'test', prior.length + 1), sim };
};

const centreX = (a: { x: number }): number => a.x + ACTOR_WIDTH / 2;

void describe('portal rings: bodies', () => {
  void it('carries you to the twin by the pair offset, still walking', () => {
    const sim = createInitialSimulation(room(), []);
    const log: string[] = [];
    let before = 0;
    let after = 0;
    for (let t = 0; t < 120 && !after; t += 1) {
      const x0 = centreX(sim.player);
      play(sim, [INPUT_RIGHT], log);
      if (has(log, 'portal-pass:ab:a:p')) {
        before = x0;
        after = centreX(sim.player);
      }
    }
    assert.ok(before < 300 && after >= 800);
    assert.ok(Math.abs(after - before - 500) < 5);
    // It lands on the shelf and keeps walking right.
    play(sim, hold(INPUT_RIGHT, 20));
    assert.equal(sim.player.groundId, 'shelf');
    assert.ok(centreX(sim.player) > after + 60);
  });

  void it('keeps a falling body’s speed through the ring', () => {
    // Jump right through ring A (centred 30 px above the floor line).
    const inputs = [
      ...hold(INPUT_RIGHT, 40),
      ...hold(INPUT_RIGHT | INPUT_JUMP, 20),
      ...hold(INPUT_RIGHT, 10),
    ];
    const level = room({
      portals: [{ id: 'ab', a: { x: 300, y: 330 }, b: { x: 800, y: 90 } }],
    });
    const free = createInitialSimulation(room({ portals: [] }), []);
    const sim = createInitialSimulation(level, []);
    const log: string[] = [];
    for (const inp of inputs) {
      play(free, [inp]);
      play(sim, [inp], log);
      if (has(log, 'portal-pass:ab:a:p')) break;
    }
    assert.ok(has(log, 'portal-pass:ab:a:p'), 'it went through in the air');
    assert.equal(sim.player.vy, free.player.vy);
    assert.notEqual(sim.player.vy, 0);
    assert.equal(sim.player.y, free.player.y - 240);
  });

  void it('replays an echo’s pass exactly (no drift)', () => {
    const level = room();
    const rec = record(level, [
      ...hold(INPUT_RIGHT, 90),
      ...hold(INPUT_NONE, 20),
    ]);
    const sim = createInitialSimulation(level, [rec.run]);
    const log = play(sim, hold(INPUT_NONE, 110));
    assert.ok(has(log, 'portal-pass:ab:a:g0'));
    assert.equal(sim.ghosts[0]!.x, rec.sim.player.x);
    assert.equal(sim.ghosts[0]!.y, rec.sim.player.y);
  });

  void it('lets nothing back in for 6 ticks', () => {
    const sim = createInitialSimulation(room(), []);
    const log: string[] = [];
    while (!has(log, 'portal-pass:ab:a:p')) play(sim, [INPUT_RIGHT], log);
    const passed = sim.tick;
    // Straight back left over B's line: too soon to go through.
    play(sim, hold(INPUT_LEFT, PORTAL_COOLDOWN_TICKS - 1), log);
    assert.ok(centreX(sim.player) < 800);
    assert.ok(!has(log, 'portal-pass:ab:b:p'));
    // Later, walking back right and left again over B carries it home.
    play(sim, hold(INPUT_RIGHT, 6), log);
    play(sim, hold(INPUT_LEFT, 12), log);
    const back = tickOf(log, 'portal-pass:ab:b:p');
    assert.ok(back > passed + PORTAL_COOLDOWN_TICKS);
    assert.ok(centreX(sim.player) < 300);
  });

  void it('takes a pushed crate through; it drops at the twin', () => {
    const level = room({
      crates: [{ id: 'c', x: 200, y: FLOOR - 40, size: 40 }],
      platforms: [
        {
          id: 'floor',
          x: 0,
          y: FLOOR,
          width: 1200,
          height: 120,
          style: 'stone',
        },
        { id: 'shelf', x: 700, y: 240, width: 400, height: 20, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const log: string[] = [];
    let crateY = 0;
    for (let t = 0; t < 120; t += 1) {
      play(sim, [INPUT_RIGHT], log);
      if (has(log, 'portal-pass:ab:a:c:c')) {
        crateY = sim.crates[0]!.y;
        break;
      }
    }
    assert.ok(crateY > 0, 'the crate went through');
    // It came out by the offset: centre past x 800, 240 px higher.
    assert.ok(sim.crates[0]!.x + 20 >= 800);
    assert.equal(crateY, FLOOR - 40 - 240);
    play(sim, hold(INPUT_NONE, 40));
    // It fell onto the shelf (60 px lower) and never slid on.
    assert.equal(sim.crates[0]!.y, 240 - 40);
    assert.ok(sim.crates[0]!.x + 20 < 806);
  });

  void it('carries a sentinel and its lane', () => {
    const level = room({
      sentinels: [
        {
          id: 's',
          x: 280,
          y: 398,
          minX: 100,
          maxX: 500,
          speed: 60,
          radius: 22,
        },
      ],
      spawn: { x: 1000, y: 180 - ACTOR_HEIGHT },
      portals: [{ id: 'ab', a: { x: 250, y: 398 }, b: { x: 900, y: 398 } }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, hold(INPUT_NONE, 90));
    assert.ok(has(log, 'portal-pass:ab:a:s:s'));
    const s = sim.sentinels[0]!;
    assert.ok(s.x > 600);
    assert.equal(s.minX, 100 + 650);
  });

  void it('carries a tick mite', () => {
    const level = room({
      mites: [{ id: 'm', x: 240, y: FLOOR, dir: 1 }],
      spawn: { x: 1000, y: 180 - ACTOR_HEIGHT },
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, hold(INPUT_NONE, 60));
    assert.ok(has(log, 'portal-pass:ab:a:m:m'));
    const m = sim.mites[0]!;
    assert.ok(m.x > 800);
    assert.equal(m.y, 180);
  });

  void it('empties an echo’s exposure ring', () => {
    // Static covers the floor up to the ring: an echo walks 40 ticks in it.
    const field: RiftZoneDef = {
      id: 'f',
      rect: { x: 140, y: 300, w: 200, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 340, y: 300 },
      nodeCoverable: false,
    };
    const level = room({ riftFields: [field] });
    const rec = record(level, [
      ...hold(INPUT_RIGHT, 90),
      ...hold(INPUT_NONE, 10),
    ]);
    const sim = createInitialSimulation(level, [rec.run]);
    let peak = 0;
    const log: string[] = [];
    for (let t = 0; t < 100; t += 1) {
      play(sim, [INPUT_NONE], log);
      peak = Math.max(peak, sim.corruption?.exposure[0] ?? 0);
    }
    assert.ok(peak > 20 && peak < 60);
    assert.ok(has(log, 'portal-pass:ab:a:g0'));
    assert.equal(sim.corruption?.exposure[0], 0);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });
});

void describe('portal rings: arrows and chains', () => {
  void it('an arrow flies on out of the twin and hits what is behind it', () => {
    // Ring at hand height; a bullseye 100 px past the twin.
    const level = room({
      quiver: { stun: 1, resonance: 0 },
      portals: [{ id: 'ab', a: { x: 300, y: 401 }, b: { x: 700, y: 101 } }],
      targets: [{ id: 't', x: 800, y: 101, ticks: 240, latch: true }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [INPUT_FIRE, ...hold(INPUT_NONE, 40)]);
    assert.ok(has(log, 'portal-pass:ab:a:shot'));
    assert.ok(has(log, 'target-lit:t'));
  });

  void it('a chain thrown across a ring snaps there', () => {
    const level = room({
      chain: { tier: 1 },
      portals: [{ id: 'ab', a: { x: 200, y: 401 }, b: { x: 900, y: 401 } }],
      crates: [{ id: 'c', x: 260, y: FLOOR - 40, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [INPUT_CHAIN, ...hold(INPUT_NONE, 20)]);
    assert.ok(log.some((e) => /chain-break:\d+:\d+:\d+:cut$/.test(e)));
    assert.ok(!log.some((e) => e.includes('chain-attached')));
  });
});

// Daily 66: sliding rings and arrow-gauge pairs.
void describe('portal rings: sliding and arrow-gauge (daily 66)', () => {
  /** You shoot from x 74 at hand height (y 401) on tick `at`. */
  const shootAt = (level: LevelDef, at: number): SimulationState => {
    const sim = createInitialSimulation(level, []);
    play(sim, hold(INPUT_NONE, at));
    return sim;
  };

  void it('sends a shot out of a sliding twin wherever it is on arrival', () => {
    // B slides up and down a 240 px track at 60 px/s.
    const pair: PortalDef = {
      id: 'ab',
      a: { x: 300, y: 401 },
      b: { x: 700, y: 101 },
      bTrack: {
        path: [
          { x: 700, y: 101 },
          { x: 700, y: 341 },
        ],
        speed: 60,
      },
    };
    const level = room({ quiver: { stun: 1, resonance: 0 }, portals: [pair] });
    const outs: number[] = [];
    for (const at of [0, 120]) {
      const sim = shootAt(level, at);
      const log: string[] = [];
      for (let t = 0; t < 60; t += 1) {
        play(sim, [t === 0 ? INPUT_FIRE : INPUT_NONE], log);
        if (has(log, 'portal-pass:ab:a:shot')) break;
      }
      const passed = tickOf(log, 'portal-pass:ab:a:shot');
      assert.ok(passed > 0, 'it went through');
      const y = sim.shots[0]!.y;
      // Out at B's height on the tick it arrived (the arrow flew level).
      assert.ok(Math.abs(y - ringAt(pair, 'b', passed).y) < 1.5);
      outs.push(y);
    }
    // Fired 2 s apart, the same shot comes out 120 px apart.
    assert.ok(Math.abs(outs[1]! - outs[0]! - 120) < 3);
  });

  void it('never lets a body or a shot slip past a sliding ring', () => {
    // A slides along the hall at hand height: everyone walking or shooting
    // right meets it, whenever they set off.
    const pair: PortalDef = {
      id: 'ab',
      a: { x: 300, y: 401 },
      b: { x: 800, y: 101 },
      aTrack: {
        path: [
          { x: 300, y: 401 },
          { x: 500, y: 401 },
        ],
        speed: 80,
      },
    };
    const level = room({ quiver: { stun: 1, resonance: 0 }, portals: [pair] });
    for (let at = 0; at < 90; at += 1) {
      const sim = shootAt(level, at);
      const log = play(sim, [INPUT_FIRE, ...hold(INPUT_NONE, 70)]);
      assert.ok(has(log, 'portal-pass:ab:a:shot'), `fired at ${at}`);
      const walker = shootAt(level, at);
      const walked = play(walker, hold(INPUT_RIGHT, 120));
      assert.ok(has(walked, 'portal-pass:ab:a:p'), `set off at ${at}`);
    }
  });

  void it('lets arrows through arrow-gauge rings, and nobody else', () => {
    const level = room({
      quiver: { stun: 1, resonance: 0 },
      portals: [{ ...PAIR, a: { x: 300, y: 401 }, arrowsOnly: true }],
      targets: [{ id: 't', x: 900, y: 150, ticks: 240, latch: true }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [INPUT_FIRE, ...hold(INPUT_RIGHT, 100)]);
    assert.ok(has(log, 'portal-pass:ab:a:shot'));
    assert.ok(has(log, 'target-lit:t'));
    // You walked through ring A's line and stayed on the hall floor.
    assert.ok(!has(log, 'portal-pass:ab:a:p'));
    assert.ok(centreX(sim.player) > 400);
    assert.equal(sim.player.groundId, 'floor');
  });
});
