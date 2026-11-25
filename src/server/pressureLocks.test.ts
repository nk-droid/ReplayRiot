import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import type { LevelDef } from '../shared/levels';
import {
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
} from '../shared/simulation';
import { waterSurfaceY } from '../shared/water';

/**
 * Daily 51: pressure locks (`LevelDef.pressureLocks`, `water.ts`). A lock's
 * circuit is on while its two volumes' surfaces are within its tolerance,
 * from the first tick, and a `retract` door wired to it is open only then.
 */

/** Two basins side by side; B drains toward A's level while P is held. */
const basins = (aY: number, bY: number, tolerance?: number): LevelDef => ({
  id: 'test-pressure-lock',
  dayLabel: 'Test',
  title: 'Pressure Lock Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 0,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  echoVault: false,
  hints: [],
  spawn: { x: 60, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    {
      id: 'door',
      x: 470,
      y: 420,
      width: 20,
      height: 80,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'L',
    },
  ],
  water: [
    { id: 'a', x: 100, y: 300, width: 370, height: 200, startY: aY },
    { id: 'b', x: 490, y: 300, width: 370, height: 200, startY: bY },
  ],
  sluices: [
    {
      id: 's-b',
      waterId: 'b',
      levels: [bY, aY],
      switchId: 'P',
      ratePxPerSec: 60,
    },
  ],
  pressureLocks: [
    { id: 'L', waters: ['a', 'b'], ...(tolerance ? { tolerance } : {}) },
  ],
  switches: [
    {
      id: 'P',
      x: 40,
      y: 500,
      width: 60,
      color: 'cyan',
      label: 'P',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 900,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
});

const door = (level: LevelDef) => level.platforms.find((p) => p.id === 'door')!;

void describe('Daily 51: pressure locks', () => {
  void it('reads the water from the first tick', () => {
    const level = basins(400, 400);
    const sim = createInitialSimulation(level, []);
    assert.equal(sim.activeSwitches.L, true, 'level water: open');
    assert.equal(isPlatformSolid(door(level), sim.activeSwitches), false);
    const apart = basins(400, 300);
    const shut = createInitialSimulation(apart, []);
    assert.equal(shut.activeSwitches.L, false);
    assert.equal(isPlatformSolid(door(apart), shut.activeSwitches), true);
  });

  void it('opens once the surfaces are within the tolerance', () => {
    // You spawn on P: B drains 100 px toward A at 1 px a tick.
    const level = basins(400, 300);
    const sim = createInitialSimulation(level, []);
    let opened = -1;
    for (let i = 0; i < 120 && opened < 0; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('lock-open:L')) opened = sim.tick;
    }
    // The default 4 px: B is at 396 or lower.
    assert.ok(opened > 0);
    assert.ok((waterSurfaceY(sim, 'b') ?? 0) >= 396);
    assert.equal(isPlatformSolid(door(level), sim.activeSwitches), false);
    const wide = createInitialSimulation(basins(400, 300, 20), []);
    let wideOpened = -1;
    for (let i = 0; i < 120 && wideOpened < 0; i += 1) {
      stepSimulation(wide, INPUT_NONE);
      if (wide.events.includes('lock-open:L')) wideOpened = wide.tick;
    }
    assert.equal(opened - wideOpened, 16, 'a 20 px lock opens 16 px sooner');
  });

  void it('shuts when the water parts again', () => {
    const level = basins(400, 300);
    const sim = createInitialSimulation(level, []);
    for (let i = 0; i < 130; i += 1) stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.activeSwitches.L, true);
    // Step off P: B refills and the door seals.
    let shut = -1;
    for (let i = 0; i < 60 && shut < 0; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      if (sim.events.includes('lock-shut:L')) shut = sim.tick;
    }
    assert.ok(shut > 0);
    assert.equal(isPlatformSolid(door(level), sim.activeSwitches), true);
  });

  void it('leaves chambers without locks alone', () => {
    const { pressureLocks: _, ...plain } = basins(400, 400);
    const sim = createInitialSimulation(plain, []);
    stepSimulation(sim, INPUT_NONE);
    assert.equal('L' in sim.activeSwitches, false);
  });
});
