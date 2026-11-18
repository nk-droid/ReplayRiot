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
import { STAGE_094, STAGE_094_SOLUTION } from '../shared/chambers/stage094';
import {
  cisternHolds,
  cisternLive,
  cisternNature,
  stepCisterns,
} from '../shared/cisterns';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { currentAt, waterSurfaceY } from '../shared/water';

/**
 * A cistern lab on one floor (top y 500): cistern A (x 100–300) starts full
 * of the clean load C at y 300, cistern B (x 500–700) starts dry. Valve V
 * joins them, worked by lever lv (x 400, armed right) on the dry stretch
 * between them, where you spawn (x 340).
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'cistern-lab',
  dayLabel: 'Lab',
  title: 'Cistern Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 340, y: 462 },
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
  quiver: { stun: 2, resonance: 0 },
  water: [
    { id: 'wa', x: 100, y: 300, width: 200, height: 200 },
    { id: 'wb', x: 500, y: 300, width: 200, height: 200, startY: 500 },
  ],
  cisterns: [
    { id: 'a', waterId: 'wa' },
    { id: 'b', waterId: 'wb' },
  ],
  loads: [{ id: 'C', at: 'a' }],
  valves: [{ id: 'V', a: 'a', b: 'b', leverId: 'lv' }],
  levers: [{ id: 'lv', x: 400, y: 500, state: 'right' }],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  log: string[] = []
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  log: string[] = []
): SimulationState => run(createInitialSimulation(level, ghosts), steps, log);

/** A lever flipped by hand (as an arrow or a body would). */
const flip = (sim: SimulationState, id: string): void => {
  const st = sim.levers[id];
  assert.ok(st);
  st.state = st.state === 'right' ? 'left' : 'right';
};

const tickOf = (log: string[], ev: string): number => {
  const hit = log.find((l) => l.endsWith(`:${ev}`));
  assert.ok(hit, `no ${ev} in ${log.join(' ')}`);
  return Number(hit.split(':')[0]);
};

void describe('cisterns: the valve rule', () => {
  void it('a body walking through the lever moves the load; walking back returns it', () => {
    const log: string[] = [];
    const sim = play(lab(), [[INPUT_RIGHT, 30]], [], log);
    const t = tickOf(log, 'valve-flow:V:C:a:b');
    assert.equal(cisternHolds(sim, 'a'), null);
    assert.equal(cisternHolds(sim, 'b'), 'C');
    // 120 px/s = 2 px a tick from the next tick: 200 px in 100 ticks.
    run(sim, [[INPUT_NONE, t + 100 - sim.tick - 1]]);
    assert.equal(waterSurfaceY(sim, 'wa'), 498);
    assert.equal(waterSurfaceY(sim, 'wb'), 302);
    run(sim, [[INPUT_NONE, 1]]);
    assert.equal(waterSurfaceY(sim, 'wa'), 500);
    assert.equal(waterSurfaceY(sim, 'wb'), 300);
    // Back west through it (now armed left): the load goes home.
    run(sim, [[INPUT_LEFT, 30]], log);
    assert.ok(log.some((l) => l.endsWith(':valve-flow:V:C:b:a')));
    assert.equal(cisternHolds(sim, 'a'), 'C');
    run(sim, [[INPUT_NONE, 101]]);
    assert.equal(waterSurfaceY(sim, 'wa'), 300);
    assert.equal(waterSurfaceY(sim, 'wb'), 500);
  });

  void it('gurgles when both sides hold a load, or neither does', () => {
    for (const loads of [
      [
        { id: 'C', at: 'a' },
        { id: 'D', at: 'b' },
      ],
      [],
    ]) {
      const log: string[] = [];
      const level = lab({
        loads,
        water: [
          { id: 'wa', x: 100, y: 300, width: 200, height: 200 },
          { id: 'wb', x: 500, y: 300, width: 200, height: 200 },
        ],
      });
      const sim = play(level, [[INPUT_RIGHT, 30]], [], log);
      assert.ok(log.some((l) => l.endsWith(':valve-gurgle:V')));
      assert.ok(!log.some((l) => l.includes('valve-flow')));
      // The lever still went over.
      assert.equal(sim.levers.lv?.state, 'left');
      assert.equal(cisternHolds(sim, 'a'), loads.length ? 'C' : null);
    }
  });

  void it('an arrow through the lever works the valve too', () => {
    const log: string[] = [];
    // Face right, tap FIRE: a level arrow from the spawn hits lv.
    play(
      lab(),
      [
        [INPUT_RIGHT, 1],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 10],
      ],
      [],
      log
    );
    assert.ok(
      log.some((l) => l.endsWith(':valve-flow:V:C:a:b')),
      log.join(' ')
    );
  });

  void it('resolves only the flips a lever makes, in lever order', () => {
    // Three cisterns in a row, C at a: V1 (a–b) and V2 (b–c) flipped on
    // the same tick move C a → b → c.
    const level = lab({
      water: [
        { id: 'wa', x: 100, y: 300, width: 100, height: 200 },
        { id: 'wb', x: 300, y: 300, width: 100, height: 200, startY: 500 },
        { id: 'wc', x: 500, y: 300, width: 100, height: 200, startY: 500 },
      ],
      cisterns: [
        { id: 'a', waterId: 'wa' },
        { id: 'b', waterId: 'wb' },
        { id: 'c', waterId: 'wc' },
      ],
      valves: [
        { id: 'V1', a: 'a', b: 'b', leverId: 'l1' },
        { id: 'V2', a: 'b', b: 'c', leverId: 'l2' },
      ],
      levers: [
        { id: 'l1', x: 800, y: 500, state: 'right' },
        { id: 'l2', x: 900, y: 500, state: 'right' },
      ],
      spawn: { x: 700, y: 462 },
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 5]]);
    flip(sim, 'l1');
    flip(sim, 'l2');
    stepCisterns(sim);
    assert.equal(cisternHolds(sim, 'c'), 'C');
    assert.equal(cisternHolds(sim, 'a'), null);
    assert.equal(cisternHolds(sim, 'b'), null);
    // Nothing changed since: no further moves.
    stepCisterns(sim);
    assert.equal(cisternHolds(sim, 'c'), 'C');
  });
});

void describe('cisterns: live loads', () => {
  /** L starts in A (live); you wait between the cisterns, lv off to the east. */
  const LIVE = lab({
    loads: [{ id: 'L', at: 'a', lethal: 'electric' }],
    levers: [{ id: 'lv', x: 900, y: 500, state: 'right' }],
  });

  void it('the target is live on the flip tick: an echo on its floor shatters as the water reaches it', () => {
    // Record an echo walking onto B's dry floor.
    const rec = play(LIVE, [
      [INPUT_RIGHT, 70],
      [INPUT_NONE, 30],
    ]);
    assert.equal(rec.status, 'running');
    const ghost = buildGhostRunFromState(rec, 'lab', 1);
    const sim = createInitialSimulation(LIVE, [ghost]);
    const log: string[] = [];
    run(sim, [[INPUT_NONE, 80]], log);
    assert.equal(cisternLive(sim, 'b'), false);
    flip(sim, 'lv');
    run(sim, [[INPUT_NONE, 1]], log);
    const t = sim.tick;
    assert.ok(log.some((l) => l === `${t}:valve-flow:V:L:a:b`));
    assert.equal(cisternLive(sim, 'b'), true);
    // Dry this tick (the surface moves from the next): standing is safe ...
    assert.equal(sim.ghosts[0]?.alive, true);
    run(sim, [[INPUT_NONE, 2]], log);
    // ... and the water reaches its feet the tick after.
    assert.equal(sim.ghosts[0]?.alive, false);
    assert.ok(
      log.some((l) => l.endsWith(':clone-shocked:0:wb')),
      log.join(' ')
    );
    // You, waiting dry between the cisterns, are fine.
    assert.equal(sim.status, 'running');
  });

  void it('a cistern draining a live load stays live until it is dry', () => {
    const sim = createInitialSimulation(LIVE, []);
    run(sim, [[INPUT_NONE, 5]]);
    flip(sim, 'lv');
    run(sim, [[INPUT_NONE, 1]]);
    assert.equal(cisternHolds(sim, 'a'), null);
    assert.equal(cisternLive(sim, 'a'), true);
    run(sim, [[INPUT_NONE, 60]]);
    assert.equal(cisternLive(sim, 'a'), true);
    // Walk west into A while it still drains: electrocuted.
    const early = createInitialSimulation(LIVE, []);
    run(early, [[INPUT_NONE, 5]]);
    flip(early, 'lv');
    run(early, [[INPUT_LEFT, 40]]);
    assert.equal(early.status, 'failed');
    // Wait until it's dry (200 px at 2 px a tick), then walk in: plain floor.
    run(sim, [[INPUT_NONE, 45]]);
    assert.equal(cisternNature(sim, 'a'), 'empty');
    assert.equal(cisternLive(sim, 'a'), false);
    run(sim, [[INPUT_LEFT, 60]]);
    assert.equal(sim.status, 'running');
    assert.ok(sim.player.x + 14 < 300);
  });

  void it('a clean load arriving in a cistern still draining a live one makes it clean at once', () => {
    // a (L) – b (dry) by V1; c (C) – a by V2.
    const level = lab({
      water: [
        { id: 'wa', x: 100, y: 300, width: 100, height: 200 },
        { id: 'wb', x: 300, y: 300, width: 100, height: 200, startY: 500 },
        { id: 'wc', x: 500, y: 300, width: 100, height: 200 },
      ],
      cisterns: [
        { id: 'a', waterId: 'wa' },
        { id: 'b', waterId: 'wb' },
        { id: 'c', waterId: 'wc' },
      ],
      loads: [
        { id: 'L', at: 'a', lethal: 'electric' },
        { id: 'C', at: 'c' },
      ],
      valves: [
        { id: 'V1', a: 'a', b: 'b', leverId: 'l1' },
        { id: 'V2', a: 'c', b: 'a', leverId: 'l2' },
      ],
      levers: [
        { id: 'l1', x: 800, y: 500, state: 'right' },
        { id: 'l2', x: 900, y: 500, state: 'right' },
      ],
      spawn: { x: 700, y: 462 },
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 5]]);
    flip(sim, 'l1');
    run(sim, [[INPUT_NONE, 20]]);
    assert.equal(cisternNature(sim, 'a'), 'live');
    flip(sim, 'l2');
    run(sim, [[INPUT_NONE, 1]]);
    assert.equal(cisternHolds(sim, 'a'), 'C');
    assert.equal(cisternNature(sim, 'a'), 'clean');
    assert.equal(cisternNature(sim, 'b'), 'live');
    assert.equal(cisternNature(sim, 'c'), 'clean');
  });
});

void describe('currents active while a volume fills', () => {
  /** A floating crate on B's bed under a guide current that runs while B fills. */
  const GUIDE = lab({
    crates: [{ id: 'k', x: 520, y: 460, size: 40 }],
    currents: [
      {
        x: 500,
        y: 300,
        width: 200,
        height: 200,
        vx: 120,
        activeWhileFilling: 'wb',
      },
    ],
  });

  void it('pushes only while the surface rises, and stops the tick it is full', () => {
    const idle = play(GUIDE, [[INPUT_NONE, 150]]);
    assert.equal(idle.crates[0]?.x, 520);
    const log: string[] = [];
    const sim = play(GUIDE, [[INPUT_RIGHT, 30]], [], log);
    const t = tickOf(log, 'valve-flow:V:C:a:b');
    let lastX = sim.crates[0]?.x ?? 0;
    let movedWhileFull = false;
    let moved = false;
    for (let i = 0; i < 160; i += 1) {
      run(sim, [[INPUT_NONE, 1]]);
      const x = sim.crates[0]?.x ?? 0;
      const full = waterSurfaceY(sim, 'wb') === 300 && sim.tick > t + 101;
      if (x !== lastX) moved = true;
      if (full && x !== lastX) movedWhileFull = true;
      lastX = x;
    }
    assert.ok(moved, 'the crate drifts while B fills');
    assert.ok(!movedWhileFull, 'and stops once B is full');
    // A swimmer in the full, still volume feels nothing.
    assert.equal(currentAt(sim, 600, 400), 0);
  });
});

void describe('stage 94 · The Overflow', () => {
  void it('the scripted solution escapes and verifies, each echo is needed, and nobody dies', () => {
    const sol = solveLevelWithScript(STAGE_094, STAGE_094_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    const v = verifyRun(STAGE_094, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason ?? '');
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_094, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    const sim = createInitialSimulation(STAGE_094, sol.ghostRuns);
    const log: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    }
    assert.equal(sim.status, 'escaped');
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.ok(!log.some((l) => /clone-(shocked|died|shot|shattered)/.test(l)));
    // The loads went the long way round: C to NE, L to SW.
    assert.equal(cisternHolds(sim, 'ne'), 'C');
    assert.equal(cisternHolds(sim, 'sw'), 'L');
    assert.equal(cisternNature(sim, 'nw'), 'empty');
    // C_NE rode its guide current to the balcony's edge.
    const cne = sim.crates.find((c) => c.id === 'ov-cne');
    assert.equal(cne?.x, 1240);
    assert.equal(cne?.y, 120);
  });

  void it('only V1, then V2 and V3 (either order), gets C to NE and L out of NW', () => {
    const valves = ['V1', 'V2', 'V3'];
    const leverOf: Record<string, string> = { V1: 'lv1', V2: 'lv2', V3: 'lv3' };
    /** Flips the valves' levers in order; the loads' moves, and a win. */
    const tryOrder = (order: string[]): { flows: string[]; win: boolean } => {
      const sim = createInitialSimulation(STAGE_094, []);
      const flows: string[] = [];
      for (const v of order) {
        flip(sim, leverOf[v] ?? '');
        sim.events = [];
        stepCisterns(sim);
        for (const e of sim.events) {
          if (e.startsWith('valve-flow:')) flows.push(e.slice(11));
        }
      }
      const win =
        cisternHolds(sim, 'ne') === 'C' && cisternHolds(sim, 'nw') === null;
      return { flows, win };
    };
    // One flip each: exactly two orders work.
    const perms = [
      ['V1', 'V2', 'V3'],
      ['V1', 'V3', 'V2'],
      ['V2', 'V1', 'V3'],
      ['V2', 'V3', 'V1'],
      ['V3', 'V1', 'V2'],
      ['V3', 'V2', 'V1'],
    ];
    const wins = perms.filter((p) => tryOrder(p).win).map((p) => p.join(','));
    assert.deepEqual(wins, ['V1,V2,V3', 'V1,V3,V2']);
    // Up to four flips (gurgles and undos included): every win starts by
    // sending C through V1 (SW → SE), so you must already be up the shaft.
    let count = 0;
    const grow = (order: string[]): void => {
      if (order.length > 0) {
        const r = tryOrder(order);
        if (r.win) {
          count += 1;
          assert.equal(r.flows[0], 'V1:C:sw:se', order.join(','));
        }
      }
      if (order.length === 4) return;
      for (const v of valves) grow([...order, v]);
    };
    grow([]);
    assert.ok(count > 2);
  });

  void it('no arrow from outside the valve alcove reaches lv2', () => {
    // Arrows fly from the shooter's centre: sweep every centre in SW east of
    // the curtain, the gap column below its foot, and SE, level and 45° up,
    // westward (lv2 is armed left).
    const D = 600 * Math.SQRT1_2;
    const hits: string[] = [];
    for (let x = 216; x <= 1860; x += 24) {
      for (let y = 580; y <= 1030; y += 15) {
        const inAlcove = x < 240 && y < 680;
        if (inAlcove || (x >= 240 && x <= 280 && y < 680)) continue;
        if (x >= 920 && x <= 1000 && y < 960) continue;
        for (const [vx, vy] of [
          [-600, 0],
          [-D, -D],
        ] as const) {
          const sim = createInitialSimulation(STAGE_094, []);
          sim.player.x = 1840;
          sim.player.y = 40;
          sim.shots.push({
            id: 999,
            owner: -1,
            kind: 'stun',
            x,
            y,
            vx,
            vy,
            travelled: 0,
          });
          for (let t = 0; t < 80 && sim.shots.length > 0; t += 1) {
            stepSimulation(sim, INPUT_NONE);
          }
          if (sim.levers.lv2?.state !== 'left') hits.push(`${x},${y},${vy}`);
        }
      }
    }
    assert.deepEqual(hits, []);
  });

  void it('no chain hook from outside the valve alcove bites lv2', () => {
    // From every hand in SW east of the curtain (and the gap column below
    // its foot), thrown west level and 45° up. From the perch it does.
    const bites = (cx: number, cy: number, up: boolean): boolean => {
      const sim = createInitialSimulation(STAGE_094, []);
      sim.player.x = cx - 14;
      sim.player.y = cy - 19;
      sim.player.vx = 0;
      sim.player.vy = 0;
      sim.player.facing = -1;
      const log: string[] = [];
      run(
        sim,
        [
          [INPUT_CHAIN | (up ? INPUT_JUMP : 0), 1],
          [INPUT_NONE, 30],
        ],
        log
      );
      return log.some((l) => l.includes('lever:lv2'));
    };
    assert.ok(bites(170, 591, false));
    const hits: string[] = [];
    for (let cx = 216; cx <= 900; cx += 16) {
      for (let cy = 580; cy <= 1021; cy += 16) {
        if (cx < 294 && cy < 699) continue;
        for (const up of [false, true]) {
          if (bites(cx, cy, up)) hits.push(`${cx},${cy},${up ? 45 : 0}`);
        }
      }
    }
    assert.deepEqual(hits, []);
  });
});
