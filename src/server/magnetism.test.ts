import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LevelDef } from '../shared/levels';
import {
  crateTiedDown,
  groundRodsHeld,
  magnetSteer,
  shotPassedWithin,
  stepMagnetCrates,
  tearUntiedChains,
  type MagnetCrates,
  type MagnetField,
} from '../shared/magnetism';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  type ActorState,
  type ShotState,
  type SimulationState,
} from '../shared/simulation';
import { chainHolderPoint, chainTargetPoint } from '../shared/chain';

/** A one-room lab: a floor at y 420, 1920 wide, and whatever we add. */
const lab = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'magnet-lab',
  dayLabel: '',
  title: 'Magnet lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  width: 1920,
  spawn: { x: 100, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 1920, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1860,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...extra,
});

/** A field centred on x 1000 (a body standing there, its pole up high). */
const field = (over: Partial<MagnetField> = {}): MagnetField => ({
  x: 1000,
  polarity: 'attract',
  fieldPx: 480,
  pole: { x: 1000, y: 220 },
  steerPx: 240,
  steerDegPerTick: 3,
  crate: { accel: 12, max: 360, repel: 300, friction: 10, lethal: 120 },
  body: { x: 955, y: 240, w: 90, h: 180 },
  ...over,
});

const ctx = (crushed: ActorState[] = []) => ({
  actorWidth: ACTOR_WIDTH,
  actorHeight: ACTOR_HEIGHT,
  crush: (a: ActorState) => {
    a.alive = false;
    crushed.push(a);
  },
});

const iron = (id: string, x: number) => ({
  id,
  x,
  y: 380,
  size: 40,
  material: 'iron' as const,
});

/** Plays a runner script in a lab and returns the run's state at its end. */
const play = (level: LevelDef, actions: WaypointAction[]): SimulationState => {
  const sol = solveLevelWithScript(level, { clones: [], finalPlayer: actions });
  const sim = createInitialSimulation(level, []);
  for (const input of sol.winningInputs) stepSimulation(sim, input);
  return sim;
};

const shot = (x: number, y: number, vx: number, vy: number): ShotState => ({
  id: 1,
  owner: -1,
  kind: 'stun',
  x,
  y,
  vx,
  vy,
  travelled: 0,
});

void describe('Magnetism (magnetism.ts)', () => {
  void it('attract pulls iron in the field toward it, gaining speed to the cap; wood and far iron stay', () => {
    const level = lab({
      crates: [
        iron('near', 700),
        { id: 'wood', x: 1200, y: 380, size: 40 },
        iron('far', 300),
      ],
    });
    const sim = createInitialSimulation(level, []);
    const vx: MagnetCrates = {};
    const f = field();
    const plats = level.platforms;
    stepMagnetCrates(sim, f, vx, plats, ctx());
    assert.equal(vx.near, 12);
    for (let i = 0; i < 40; i += 1) stepMagnetCrates(sim, f, vx, plats, ctx());
    assert.equal(vx.near, 360);
    const near = sim.crates.find((c) => c.id === 'near')!;
    assert.ok(near.x > 700);
    assert.equal(sim.crates.find((c) => c.id === 'wood')!.x, 1200);
    assert.equal(sim.crates.find((c) => c.id === 'far')!.x, 300);
    assert.equal(vx.far, 0);
  });

  void it('an attracted crate stops on the body and reports the impact speed', () => {
    const level = lab({ crates: [iron('ic', 700)] });
    const sim = createInitialSimulation(level, []);
    const vx: MagnetCrates = {};
    const hits: number[] = [];
    for (let i = 0; i < 120; i += 1) {
      for (const h of stepMagnetCrates(
        sim,
        field(),
        vx,
        level.platforms,
        ctx()
      )) {
        hits.push(h.speed);
      }
    }
    assert.equal(hits.length, 1);
    assert.ok(hits[0]! >= 240, `impact at ${hits[0]}`);
    assert.equal(sim.crates[0]!.x + 40, 955);
  });

  void it('repel flings iron out at 300 px/s until a wall, then it is still', () => {
    const level = lab({
      crates: [iron('ic', 800)],
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 1920, height: 120, style: 'stone' },
        { id: 'wall', x: 700, y: 340, width: 12, height: 80, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const vx: MagnetCrates = {};
    const f = field({ polarity: 'repel' });
    stepMagnetCrates(sim, f, vx, level.platforms, ctx());
    assert.equal(vx.ic, -300);
    assert.equal(sim.crates[0]!.x, 795);
    for (let i = 0; i < 40; i += 1) {
      stepMagnetCrates(sim, f, vx, level.platforms, ctx());
    }
    assert.equal(sim.crates[0]!.x, 712);
  });

  void it('undriven, a sliding crate slows by its friction and stops', () => {
    const level = lab({ crates: [iron('ic', 800)] });
    const sim = createInitialSimulation(level, []);
    const vx: MagnetCrates = { ic: -300 };
    stepMagnetCrates(
      sim,
      field({ polarity: 'neutral' }),
      vx,
      level.platforms,
      ctx()
    );
    assert.equal(vx.ic, -290);
    for (let i = 0; i < 40; i += 1) {
      stepMagnetCrates(
        sim,
        field({ polarity: 'neutral' }),
        vx,
        level.platforms,
        ctx()
      );
    }
    assert.equal(vx.ic, 0);
  });

  void it('a fast crate crushes the body in its way; a slow one is stopped by it', () => {
    const level = lab({ crates: [iron('ic', 700)] });
    const sim = createInitialSimulation(level, []);
    sim.player.x = 740.5;
    sim.player.y = 382;
    sim.player.onGround = true;
    const crushed: ActorState[] = [];
    // Slow (12, then 24 px/s): the body stops it flush.
    const slow: MagnetCrates = {};
    stepMagnetCrates(sim, field(), slow, level.platforms, ctx(crushed));
    stepMagnetCrates(sim, field(), slow, level.platforms, ctx(crushed));
    assert.equal(crushed.length, 0);
    assert.equal(sim.crates[0]!.x + 40, 740.5);
    // Fast (300 px/s): crushed.
    const fast: MagnetCrates = { ic: 300 };
    stepMagnetCrates(sim, field(), fast, level.platforms, ctx(crushed));
    assert.equal(crushed.length, 1);
  });

  void it('a hovering magnet stops attracted crates under itself', () => {
    const level = lab({ crates: [iron('ic', 700)] });
    const sim = createInitialSimulation(level, []);
    const vx: MagnetCrates = {};
    const f = field({ hover: true, body: null });
    for (let i = 0; i < 200; i += 1) {
      stepMagnetCrates(sim, f, vx, level.platforms, ctx());
    }
    assert.equal(sim.crates[0]!.x + 20, 1000);
    assert.equal(vx.ic, 0);
  });

  void it('a pulse tears a held chain away; a tied one holds, and so does its crate', () => {
    const level = lab({
      chain: { tier: 1 },
      posts: [{ id: 'p', x: 900, y: 420 }],
      crates: [iron('ic', 800)],
      spawn: { x: 886, y: 382 },
    });
    const hook: WaypointAction[] = [
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
    ];
    const ends = (s: SimulationState) => ({
      hand: (c: Parameters<typeof chainHolderPoint>[1]) =>
        chainHolderPoint(s, c),
      end: (c: Parameters<typeof chainHolderPoint>[1]) =>
        c.target ? chainTargetPoint(s, c.target) : null,
    });
    const held = play(level, hook);
    assert.equal(held.chain?.chains[0]?.phase, 'attached');
    const e1 = ends(held);
    // Neutral: nothing happens.
    assert.equal(
      tearUntiedChains(held, field({ polarity: 'neutral' }), e1.hand, e1.end)
        .length,
      0
    );
    assert.equal(tearUntiedChains(held, field(), e1.hand, e1.end).length, 1);
    assert.equal(held.chain?.chains[0]?.phase, 'retract');

    const tied = play(level, [...hook, { kind: 'chain', action: 'tie' }]);
    assert.equal(tied.chain?.chains[0]?.phase, 'tied');
    assert.equal(crateTiedDown(tied, 'ic'), true);
    const e2 = ends(tied);
    assert.equal(tearUntiedChains(tied, field(), e2.hand, e2.end).length, 0);
    const vx: MagnetCrates = {};
    for (let i = 0; i < 30; i += 1) {
      stepMagnetCrates(tied, field(), vx, level.platforms, ctx());
      stepMagnetCrates(
        tied,
        field({ polarity: 'repel' }),
        vx,
        level.platforms,
        ctx()
      );
    }
    assert.equal(tied.crates[0]!.x, 800);
  });

  void it('attract bends an arrow toward the pole by at most its turn a tick; repel points it away', () => {
    const f = field({ pole: { x: 1000, y: 200 } });
    // Level arrow 100 px below the pole, 150 px short: 34° off its line.
    const a = shot(850, 300, 600, 0);
    assert.equal(magnetSteer(f, a), 'steered');
    assert.ok(Math.abs(Math.hypot(a.vx, a.vy) - 600) < 1e-9);
    const turned = (Math.atan2(-a.vy, a.vx) * 180) / Math.PI;
    assert.ok(Math.abs(turned - 3) < 1e-6, `turned ${turned}°`);
    // Within one turn of its line: it points straight at the pole.
    const b = shot(800, 200, 600, 1);
    magnetSteer(f, b);
    assert.ok(Math.abs(b.vy) < 1e-9 && b.vx > 0);
    // Repel: straight away from the pole.
    const c = shot(900, 200, 600, 0);
    assert.equal(
      magnetSteer(field({ polarity: 'repel', pole: { x: 1000, y: 200 } }), c),
      'flung'
    );
    assert.ok(c.vx < 0 && Math.abs(c.vy) < 1e-9);
    // Out of reach, or neutral: untouched.
    const d = shot(500, 300, 600, 0);
    assert.equal(magnetSteer(f, d), null);
    assert.equal(
      magnetSteer(field({ polarity: 'neutral' }), shot(900, 200, 600, 0)),
      null
    );
  });

  void it('an arrow passing within a radius of a point this tick', () => {
    // It moved 10 px east this tick, from (990, 205) to (1000, 205).
    const s = shot(1000, 205, 600, 0);
    assert.equal(shotPassedWithin(s, { x: 995, y: 200 }, 6), true);
    assert.equal(shotPassedWithin(s, { x: 995, y: 190 }, 6), false);
    assert.equal(shotPassedWithin(s, { x: 1020, y: 205 }, 6), false);
  });

  void it('grounding rods are held by live bodies on both plates, not by crates', () => {
    const level = lab({
      groundRods: [
        { id: 'a', x: 300, y: 420 },
        { id: 'b', x: 1300, y: 420 },
      ],
      crates: [{ id: 'w', x: 1280, y: 380, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    sim.player.x = 300 - 14;
    sim.player.y = 382;
    sim.player.onGround = true;
    assert.equal(groundRodsHeld(sim, ['a'], ACTOR_WIDTH, ACTOR_HEIGHT), true);
    assert.equal(
      groundRodsHeld(sim, ['a', 'b'], ACTOR_WIDTH, ACTOR_HEIGHT),
      false
    );
    sim.player.alive = false;
    assert.equal(groundRodsHeld(sim, ['a'], ACTOR_WIDTH, ACTOR_HEIGHT), false);
    assert.equal(groundRodsHeld(sim, [], ACTOR_WIDTH, ACTOR_HEIGHT), false);
  });
});
