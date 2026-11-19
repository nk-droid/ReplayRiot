import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, MoverDef, PlatformDef } from '../shared/levels';
import {
  latticeShotClear,
  latticeWindows,
  moonLattice,
  nextLatticeWindow,
  slitPieces,
} from '../shared/lattices';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

// ---------------------------------------------------------------------------
// Lab: moon lattices (arrow-only orbit movers) and gate slits (stage 136)
// ---------------------------------------------------------------------------

const FLOOR = 420;
/** A standing actor's centre height on the lab floor. */
const MID = FLOOR - ACTOR_HEIGHT / 2;

const lab = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'lattice-lab',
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
  echoVault: true,
  spawn: { x: 100, y: FLOOR - ACTOR_HEIGHT },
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
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 5, resonance: 0, anchor: 2 },
  ...extra,
});

type Steps = Array<[InputBitmask, number]>;

const run = (sim: SimulationState, steps: Steps): string[] => {
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events);
    }
  }
  return events;
};

/** A disc parked at one spot (an orbit of radius 0). */
const parkedDisc = (id: string, cx: number, cy: number): MoverDef =>
  moonLattice({
    id,
    hub: { x: cx, y: cy },
    radius: 0,
    periodTicks: 240,
    discs: 1,
  })[0]!;

/** A level shot (tap Fire; actors start facing right). */
const LEVEL_SHOT: Steps = [
  [INPUT_FIRE, 1],
  [INPUT_NONE, 90],
];

const gate = (slit?: { y: number; h: number }): PlatformDef => ({
  id: 'gate',
  x: 600,
  y: 0,
  width: 20,
  height: FLOOR,
  style: 'stone',
  material: 'metal',
  ...(slit ? { slit } : {}),
});

void describe('Moon lattices · arrow-only discs', () => {
  void it('lets bodies walk and fall through a disc', () => {
    // A disc sitting on the floor in the runner's way, and one under a ledge gap.
    const level = lab({ movers: [parkedDisc('d', 300, FLOOR - 20)] });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_RIGHT, 80]]);
    assert.ok(
      sim.player.x + ACTOR_WIDTH / 2 > 360,
      `walked through the disc (x ${sim.player.x})`
    );
    // The same box as an ordinary mover is a wall.
    const solid = lab({
      movers: [{ ...parkedDisc('d', 300, FLOOR - 20), solidTo: undefined }],
    });
    const blocked = createInitialSimulation(solid, []);
    run(blocked, [[INPUT_RIGHT, 80]]);
    assert.ok(blocked.player.x + ACTOR_WIDTH <= 281, 'an ordinary mover blocks');
  });

  void it('is nothing to stand on', () => {
    const level = lab({
      spawn: { x: 286, y: 200 },
      movers: [parkedDisc('d', 300, 260)],
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 60]]);
    assert.equal(sim.player.y, FLOOR - ACTOR_HEIGHT, 'fell to the floor');
    assert.equal(sim.player.groundId, 'floor');
  });

  void it('snaps a bow arrow on a disc in its path', () => {
    const target = { id: 't', x: 500, y: MID, ticks: 240 };
    const open = createInitialSimulation(lab({ targets: [target] }), []);
    const evOpen = run(open, LEVEL_SHOT);
    assert.ok(evOpen.includes('target-lit:t'), 'lit with nothing in the way');
    const level = lab({
      targets: [target],
      movers: [parkedDisc('d', 350, MID)],
    });
    const sim = createInitialSimulation(level, []);
    const ev = run(sim, LEVEL_SHOT);
    assert.ok(!ev.includes('target-lit:t'), 'the disc took it');
    assert.ok(ev.some((e) => e.startsWith('arrow-snap:')), 'it snapped');
  });

  void it('snaps an Anchor Arrow (discs are metal): no ring', () => {
    const level = lab({ movers: [parkedDisc('d', 350, MID)] });
    const sim = createInitialSimulation(level, []);
    // SWAP skips the empty Resonance slot: one press nocks the Anchor.
    const ev = run(sim, [[INPUT_SWAP, 1], [INPUT_NONE, 1], ...LEVEL_SHOT]);
    assert.ok(ev.some((e) => e.startsWith('shot-fired:-1:anchor')), 'anchor');
    assert.ok(ev.some((e) => e.startsWith('arrow-snap:')), 'snapped');
    assert.equal(sim.anchors?.rings.length ?? 0, 0, 'no ring');
  });

  void it('lets a chain hook fly through a disc', () => {
    const level = lab({
      chain: { tier: 3 },
      rings: [{ id: 'r', x: 450, y: MID }],
      movers: [parkedDisc('d', 300, MID)],
    });
    const sim = createInitialSimulation(level, []);
    const ev = run(sim, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 30],
    ]);
    assert.ok(ev.includes('chain-hooked:-1:ring:r'), ev.join(' '));
  });

  void it('opens windows exactly when latticeShotClear predicts', () => {
    // Stand at x 300; a turning lattice on the 45° line to the target.
    const from = { x: 300, y: MID };
    const to = { x: 560, y: MID - 260 };
    const level = lab({
      spawn: { x: from.x - ACTOR_WIDTH / 2, y: FLOOR - ACTOR_HEIGHT },
      targets: [{ id: 't', x: to.x, y: to.y, ticks: 240 }],
      movers: moonLattice({
        id: 'L',
        hub: { x: 430, y: MID - 130 },
        radius: 50,
        periodTicks: 240,
        discs: [0, 150],
      }),
      lattices: [{ id: 'L', from, to }],
    });
    let open = 0;
    let shut = 0;
    for (let release = 40; release < 160; release += 1) {
      const sim = createInitialSimulation(level, []);
      run(sim, [
        [INPUT_NONE, release - 16],
        [INPUT_FIRE, 16],
      ]);
      assert.equal(sim.tick, release, 'released on this step');
      const ev = run(sim, [[INPUT_NONE, 1]]);
      assert.ok(ev.some((e) => e.startsWith('shot-fired:-1:stun:45')));
      const centre = {
        x: sim.player.x + ACTOR_WIDTH / 2,
        y: sim.player.y + ACTOR_HEIGHT / 2,
      };
      assert.deepEqual(centre, from);
      const later = run(sim, [[INPUT_NONE, 90]]);
      const lit = [...ev, ...later].includes('target-lit:t');
      const predicted = latticeShotClear(level, from, to, release);
      assert.equal(lit, predicted, `release ${release}`);
      if (lit) open += 1;
      else shut += 1;
    }
    assert.ok(open > 5 && shut > 5, `both happen (${open} open, ${shut} shut)`);
    // The window list agrees, and repeats every half turn (two discs… not
    // evenly spaced, so every full turn).
    const wins = latticeWindows(level, 'L', 0, 480);
    assert.ok(wins.length >= 2);
    const first = nextLatticeWindow(level, 'L', 0);
    assert.equal(first, wins[0]!.start);
    assert.equal(nextLatticeWindow(level, 'L', first! + 240), first! + 240);
  });

  void it('leaves chambers without lattices unchanged (movers stay decks)', () => {
    const deck: MoverDef = {
      id: 'm',
      width: 80,
      height: 20,
      mode: 'pingpong',
      path: [
        { x: 340, y: 380 },
        { x: 340, y: 380 },
      ],
      speed: 0,
    };
    const level = lab({ spawn: { x: 326, y: 300 }, movers: [deck] });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 40]]);
    assert.equal(sim.player.groundId, 'm', 'stands on an ordinary mover');
  });
});

void describe('Gate slits', () => {
  const beyond = { id: 't', x: 800, y: MID, ticks: 240 };

  void it('splits only slit gates, into the pieces above and below', () => {
    const plain: PlatformDef = { ...gate(), id: 'plain' };
    const slit = gate({ y: 390, h: 24 });
    const out = slitPieces([plain, slit]);
    assert.equal(out[0], plain, 'untouched gates are the same objects');
    assert.equal(out.length, 3);
    assert.deepEqual(
      out.slice(1).map((p) => [p.id, p.y, p.height, p.slit]),
      [
        ['gate', 0, 390, undefined],
        ['gate', 414, 6, undefined],
      ]
    );
    const list = [plain];
    assert.equal(slitPieces(list), list, 'no slits: the same list');
    // A slit is never a body's height.
    const tall = slitPieces([gate({ y: 300, h: 80 })]);
    assert.equal(tall[1]!.y - tall[0]!.height, 37);
  });

  void it('passes an arrow through the slit and snaps one beside it', () => {
    const through = createInitialSimulation(
      lab({ targets: [beyond], platforms: [...lab().platforms, gate({ y: 390, h: 24 })] }),
      []
    );
    assert.ok(run(through, LEVEL_SHOT).includes('target-lit:t'), 'through');
    const high = createInitialSimulation(
      lab({ targets: [beyond], platforms: [...lab().platforms, gate({ y: 300, h: 28 })] }),
      []
    );
    const ev = run(high, LEVEL_SHOT);
    assert.ok(!ev.includes('target-lit:t'), 'a slit off the line is wall');
    assert.ok(ev.some((e) => e.startsWith('arrow-snap:')));
  });

  void it('stops every body: the gate is whole to them', () => {
    const level = lab({
      platforms: [...lab().platforms, gate({ y: 390, h: 30 })],
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_RIGHT, 200]]);
    assert.equal(sim.player.x + ACTOR_WIDTH, 600, 'stopped at the gate');
  });

  void it('lets a chain hook through the slit, and clanks it off a plain gate', () => {
    const ring = { id: 'r', x: 760, y: MID };
    const slitted = createInitialSimulation(
      lab({
        chain: { tier: 3 },
        rings: [ring],
        spawn: { x: 480, y: FLOOR - ACTOR_HEIGHT },
        platforms: [...lab().platforms, gate({ y: 390, h: 24 })],
      }),
      []
    );
    const ev = run(slitted, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 30],
    ]);
    assert.ok(ev.includes('chain-hooked:-1:ring:r'), ev.join(' '));
    const plain = createInitialSimulation(
      lab({
        chain: { tier: 3 },
        rings: [ring],
        spawn: { x: 480, y: FLOOR - ACTOR_HEIGHT },
        platforms: [...lab().platforms, gate()],
      }),
      []
    );
    const ev2 = run(plain, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 30],
    ]);
    assert.ok(!ev2.includes('chain-hooked:-1:ring:r'), 'clanked off');
  });

  void it('passes a 45° arrow through a floor slab’s slit; bodies stand on it', () => {
    // You stand under a slab (top 300); the shot climbs through its slit.
    const slab = (slit?: { x: number; w: number }): PlatformDef => ({
      id: 'slab',
      x: 0,
      y: 300,
      width: 600,
      height: 20,
      style: 'stone',
      ...(slit ? { slit } : {}),
    });
    const above = { id: 't', x: 315, y: 200, ticks: 240 };
    const up: Steps = [
      [INPUT_FIRE, 16],
      [INPUT_NONE, 60],
    ];
    const slitted = createInitialSimulation(
      lab({ targets: [above], platforms: [...lab().platforms, slab({ x: 190, w: 27 })] }),
      []
    );
    assert.ok(run(slitted, up).includes('target-lit:t'), 'through the slit');
    const plain = createInitialSimulation(
      lab({ targets: [above], platforms: [...lab().platforms, slab()] }),
      []
    );
    assert.ok(!run(plain, up).includes('target-lit:t'), 'the slab took it');
    // Standing right over the slit: the slab is whole to bodies.
    const stander = createInitialSimulation(
      lab({
        spawn: { x: 190, y: 300 - ACTOR_HEIGHT },
        platforms: [...lab().platforms, slab({ x: 190, w: 27 })],
      }),
      []
    );
    run(stander, [[INPUT_NONE, 30]]);
    assert.equal(stander.player.y, 300 - ACTOR_HEIGHT, 'stands on the slit');
    // A slit across a slab is never a body's width.
    const wide = slitPieces([slab({ x: 100, w: 60 })]);
    assert.equal(wide[1]!.x - wide[0]!.width, 27);
  });

  void it('passes nothing once the gate is open, as before', () => {
    // A retracting slit gate held open by a latched target: arrows fly on.
    const level = lab({
      targets: [beyond, { id: 'k', x: 60, y: 60, ticks: 1, latch: true }],
      platforms: [
        ...lab().platforms,
        {
          ...gate({ y: 300, h: 28 }),
          controlledBySwitchId: 'k',
          behavior: 'retract',
          style: 'bridge',
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    sim.targetsLit.k = 1_000_000_000;
    sim.activeSwitches.k = true;
    assert.ok(run(sim, LEVEL_SHOT).includes('target-lit:t'), 'open gate');
  });
});
