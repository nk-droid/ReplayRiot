import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { gearHound } from '../shared/hounds';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import { findRook } from '../shared/rooks';
import {
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * Skating enemies (`skating.ts`, daily 76's `LevelDef.skatingEnemies`): a
 * hound's charge on ice doesn't run down, a Heavy Arrow stuns a hound on
 * ice and throws it past its band, and a toppled rook on ice slides toward
 * the pull until something stops it (and lies on where it can't stand).
 * Each case runs the same lab with and without the flag.
 */

const ICE_FLOOR: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 500,
  width: 960,
  height: 40,
  style: 'stone',
  surface: 'ice',
};

/** An ice floor at y 500 between walls (x 0–40 and 920–960). */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'skating-lab',
  dayLabel: 'Lab',
  title: 'Skating Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 0,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    ICE_FLOOR,
    { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
    { id: 'wr', x: 920, y: 0, width: 40, height: 500, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 2000,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  skatingEnemies: true,
  ...patch,
});

const plain = (level: LevelDef): LevelDef => ({
  ...level,
  skatingEnemies: false,
});

/** Steps with no input, recording the first tick of every event. */
const idle = (sim: SimulationState, ticks: number): Record<string, number> => {
  const at: Record<string, number> = {};
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, 0);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return at;
};

void describe('skating enemies (daily 76)', () => {
  /** A hound mid-charge east from x 200, you far behind it. */
  const charging = (level: LevelDef): SimulationState => {
    const sim = createInitialSimulation(level, []);
    const sen = sim.sentinels[0]!;
    const h = sen.hound!;
    h.mode = 'charge';
    h.ticks = 60;
    h.facing = 1;
    h.lastTick = sim.tick - 1;
    return sim;
  };
  const houndLab = lab({
    sentinels: [
      gearHound({ id: 'h', x: 200, y: 500, minX: 180, maxX: 260, dir: 1 }),
    ],
  });

  void it('a hound’s charge on ice runs on until the wall dazes it', () => {
    const sim = charging(houndLab);
    const at = idle(sim, 200);
    // 300 px/s from x 200 to the wall's face (920 − 22): 140 ticks, no stop.
    assert.equal(at['hound-dazed:h:wall'], 140);
    assert.equal(sim.sentinels[0]!.x, 898);
    // Without the flag it stops after its 60 ticks (300 px) and recovers.
    const old = charging(plain(houndLab));
    const oldAt = idle(old, 60);
    assert.equal(oldAt['hound-dazed:h:wall'], undefined);
    assert.equal(Math.round(old.sentinels[0]!.x), 500);
    assert.equal(old.sentinels[0]!.hound!.mode, 'recover');
  });

  void it('a Heavy Arrow stuns a hound on ice and throws it past its band', () => {
    const level = lab({
      quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 },
      sentinels: [
        gearHound({ id: 'h', x: 620, y: 500, minX: 600, maxX: 660, dir: 1 }),
      ],
    });
    const shot = {
      clones: [],
      finalPlayer: [
        { kind: 'face' as const, dir: 1 as const },
        { kind: 'fire' as const, arrow: 'heavy' as const },
        { kind: 'wait' as const, ticks: 90 },
      ],
    };
    const replay = (l: LevelDef) => {
      const sol = solveLevelWithScript(l, shot);
      const sim = createInitialSimulation(l, sol.ghostRuns);
      const at: Record<string, number> = {};
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        for (const e of sim.events) at[e] ??= sim.tick;
      }
      return { sim, at };
    };
    const ice = replay(level);
    const hit = ice.at['heavy-knock:sentinel:h']!;
    assert.ok(hit > 0);
    assert.equal(ice.at['sentinel-stunned:h'], hit);
    // It skates to the east wall, flush, still stunned.
    assert.ok(ice.at['hound-skate-stop:h']! > hit);
    assert.equal(ice.sim.sentinels[0]!.x, 898);
    assert.ok(ice.sim.sentinels[0]!.stunTicks > 0);
    // Without the flag: no stun, and the throw is held to its band.
    const old = replay(plain(level));
    assert.ok(old.at['heavy-knock:sentinel:h']! > 0);
    assert.equal(old.at['sentinel-stunned:h'], undefined);
    assert.ok(old.sim.sentinels[0]!.x <= 660);
  });

  /** A rook facing east at 600 about to topple (pulled from behind). */
  const toppling = (level: LevelDef): SimulationState => {
    const sim = createInitialSimulation(level, []);
    const r = sim.rooks![0]!;
    r.pull = 4;
    r.tilt = 14;
    return sim;
  };
  const rookLab = lab({
    spawn: { x: 300, y: 462 },
    rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, downTicks: 120 }],
  });

  void it('a rook toppled on ice skates toward the pull and stops at a body', () => {
    const sim = toppling(rookLab);
    const at = idle(sim, 100);
    assert.equal(at['rook-topple:rk:560'], 1);
    assert.equal(at['rook-skate:rk'], 1);
    // 240 px/s west from 560 to your east side (300 + 28): 58 ticks of
    // slide, from the tick after the topple.
    assert.equal(at['rook-skate-stop:rk:328'], 60);
    const r = findRook(sim, 'rk')!;
    assert.equal(Math.round(r.blockX!), 328);
    assert.equal(Math.round(r.x), 368);
    // Without the flag it lies where it fell.
    const old = toppling(plain(rookLab));
    idle(old, 100);
    assert.equal(findRook(old, 'rk')!.blockX, 560);
  });

  void it('it stops where the ice ends, and stands up again where it lies', () => {
    const level = lab({
      spawn: { x: 60, y: 462 },
      platforms: [
        { ...ICE_FLOOR, x: 400, width: 560 },
        { id: 'stone', x: 0, y: 500, width: 400, height: 40, style: 'stone' },
        { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
        { id: 'wr', x: 920, y: 0, width: 40, height: 500, style: 'stone' },
      ],
      rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, downTicks: 120 }],
    });
    const sim = toppling(level);
    const at = idle(sim, 200);
    assert.equal(at['rook-skate-stop:rk:400'], 42);
    assert.equal(at['rook-rise:rk'], 121);
    assert.equal(findRook(sim, 'rk')!.mode, 'walk');
  });

  void it('pinned under stone with no room to stand, it lies on', () => {
    // A slab over x 200–500 whose underside is the lying block's top.
    const slab: PlatformDef = {
      id: 'slab',
      x: 200,
      y: 440,
      width: 300,
      height: 20,
      style: 'stone',
    };
    const level = { ...rookLab, platforms: [...rookLab.platforms, slab] };
    const sim = toppling(level);
    const at = idle(sim, 400);
    assert.equal(at['rook-skate-stop:rk:328'], 60);
    assert.equal(at['rook-rise:rk'], undefined);
    assert.equal(findRook(sim, 'rk')!.mode, 'down');
    // Out in the open (no slab) the same rook stands after its 120 ticks.
    const open = toppling(rookLab);
    assert.equal(idle(open, 200)['rook-rise:rk'], 121);
  });
});
