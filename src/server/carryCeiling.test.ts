import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const FLOOR = 300;
/** The slab's underside: 160 px over the floor. */
const ROOF = 140;

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: FLOOR,
  width: 1600,
  height: 540 - FLOOR,
  style: 'stone',
};
const slab: PlatformDef = {
  id: 'slab',
  x: 300,
  y: 0,
  width: 400,
  height: ROOF,
  style: 'stone',
};

const room = (platforms: PlatformDef[]): LevelDef => ({
  id: 'carry-ceiling-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1600,
  // Under the middle of the slab (its centre is x 500).
  spawn: { x: 486, y: FLOOR - ACTOR_HEIGHT },
  platforms,
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1560,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  echoVault: true,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** The echo stands still, then jumps at tick 70. */
const ECHO: InputBitmask[] = [
  ...hold(INPUT_NONE, 69),
  ...hold(INPUT_JUMP, 20),
  ...hold(INPUT_NONE, 60),
];

/**
 * You hop onto the echo's head (lands by tick 60), ride its jump and jump
 * yourself `d` ticks into it, holding `dir` from the jump on.
 */
const rider = (d: number, dir: InputBitmask = INPUT_NONE): InputBitmask[] => [
  INPUT_NONE,
  ...hold(INPUT_JUMP, 16),
  ...hold(INPUT_NONE, 69 + d - 17),
  ...hold(INPUT_JUMP | dir, 20),
  ...hold(dir, 80),
];

const ride = (level: LevelDef, inputs: InputBitmask[]) => {
  const rec = createInitialSimulation(level, []);
  for (const inp of ECHO) stepSimulation(rec, inp);
  const echo = buildGhostRunFromState(rec, 'test', 1);
  const sim = createInitialSimulation(level, [echo]);
  let highest = Infinity;
  let echoHighest = Infinity;
  let minX = Infinity;
  let maxX = -Infinity;
  let rode = false;
  for (const inp of inputs) {
    stepSimulation(sim, inp);
    highest = Math.min(highest, sim.player.y);
    echoHighest = Math.min(echoHighest, sim.ghosts[0]!.y);
    minX = Math.min(minX, sim.player.x);
    maxX = Math.max(maxX, sim.player.x);
    if (sim.player.rideIdx === 0 && !sim.ghosts[0]!.onGround) rode = true;
  }
  return { sim, echo, highest, echoHighest, minX, maxX, rode };
};

void describe('A carrier lifting its rider into a ceiling', () => {
  void it('without a ceiling the ride and jump is a vault (the control)', () => {
    const r = ride(room([floor]), rider(4));
    assert.ok(r.rode);
    // A plain jump off the head tops out 106 px up; the vault goes higher.
    assert.ok(FLOOR - ACTOR_HEIGHT - r.highest > 140, `rose to ${r.highest}`);
  });

  void it('stops the rider with its head on the ceiling and the carrier under it: no squeeze-out, no vault', () => {
    for (let d = -2; d <= 30; d += 1) {
      const r = ride(room([floor, slab]), rider(d));
      assert.ok(r.rode, `d ${d}: rode the jump`);
      // Never inside the slab, never pushed out of its side.
      assert.ok(r.highest >= ROOF - 1e-9, `d ${d}: head at ${r.highest}`);
      assert.ok(r.minX > 480 && r.maxX < 492, `d ${d}: x ${r.minX}–${r.maxX}`);
      // The carrier stopped a body's height under the ceiling.
      assert.ok(
        r.echoHighest >= ROOF + ACTOR_HEIGHT - 1e-9,
        `d ${d}: echo at ${r.echoHighest}`
      );
      // The echo lands back on the floor, you back on its head.
      assert.equal(r.sim.ghosts[0]!.y, FLOOR - ACTOR_HEIGHT);
      assert.equal(r.sim.player.y, FLOOR - 2 * ACTOR_HEIGHT);
    }
  });

  void it('a squeezed rider running out from under the slab gets no vault', () => {
    for (let d = -2; d <= 30; d += 2) {
      const r = ride(room([floor, slab]), rider(d, INPUT_RIGHT));
      // Out from under the slab's edge (x 700) it only falls from where it
      // was: never higher than a body's height under the ceiling line.
      assert.ok(r.highest >= ROOF - 1e-9, `d ${d}: rose to ${r.highest}`);
    }
  });

  void it('recording matches replay: the squeeze replays exactly on the server', () => {
    const level = room([floor, slab]);
    const inputs = rider(6);
    const r = ride(level, inputs);
    const again = createInitialSimulation(level, [r.echo]);
    for (const inp of inputs) stepSimulation(again, inp);
    assert.equal(again.player.x, r.sim.player.x);
    assert.equal(again.player.y, r.sim.player.y);
    assert.equal(again.ghosts[0]!.y, r.sim.ghosts[0]!.y);
    assert.equal(verifyRun(level, [r.echo], inputs).ticks, inputs.length);
  });
});
