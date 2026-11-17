import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import type { LevelDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
} from '../shared/simulation';

/**
 * A low room with no ceiling block: a spring pad throws you well above the
 * top of the world, and a wall hangs from y 0 just past it.
 */
const room = (): LevelDef => ({
  id: 'world-top-lab',
  dayLabel: 'Test',
  title: 'World Top',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  echoVault: false,
  spawn: { x: 60, y: 200 - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: 200, width: 960, height: 120, style: 'stone' },
    // A wall hung from the top of the world down to 20 px above the floor.
    { id: 'curtain', x: 300, y: 0, width: 40, height: 180, style: 'stone' },
  ],
  springs: [{ id: 'pad', x: 100, y: 200 }],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 880,
    y: 200,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
});

void describe('The top of the world', () => {
  void it('stops a body rising above y 0', () => {
    const sim = createInitialSimulation(room(), [], 'hooded-runner');
    let highest = Infinity;
    // Walk onto the spring pad, ride the launch, and keep pushing right.
    for (let t = 0; t < 240; t += 1) {
      stepSimulation(
        sim,
        t < 20 ? INPUT_RIGHT : t < 200 ? INPUT_NONE : INPUT_RIGHT
      );
      highest = Math.min(highest, sim.player.y);
    }
    assert.ok(highest >= 0, `rose to y ${highest}`);
  });

  void it('keeps a wall hung from y 0 a wall: nobody passes over it', () => {
    const sim = createInitialSimulation(room(), [], 'hooded-runner');
    for (let t = 0; t < 400; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      assert.ok(
        sim.player.x + 1 < 300 || !sim.player.alive,
        `passed the curtain at tick ${t} (x ${sim.player.x}, y ${sim.player.y})`
      );
    }
  });
});
