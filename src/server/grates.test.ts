import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import { isGrate } from '../shared/grates';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * One-way grates (`grates.ts`, stage 144): a ledge with `oneWay: 'down'`.
 * Bodies drop through it and can't stand on it; its underside stops
 * anyone rising, the runner and echoes alike.
 */

const stone = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

const grate = (
  id: string,
  x: number,
  y: number,
  width: number,
  oneWay?: 'up' | 'down'
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 12,
  style: 'ledge',
  ...(oneWay ? { oneWay } : {}),
});

const room = (
  platforms: PlatformDef[],
  spawn: { x: number; y: number },
  extra: Partial<LevelDef> = {}
): LevelDef => ({
  id: 'grate-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 960,
  spawn,
  platforms,
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 880,
    y: 400,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  echoVault: true,
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const run = (sim: SimulationState, inputs: InputBitmask[]): string[] => {
  const events: string[] = [];
  for (const inp of inputs) {
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return events;
};

/** A chute: an upper floor at y 220 with a grate over x 300–400, a floor at 400. */
const chute = (oneWay?: 'up' | 'down'): LevelDef =>
  room(
    [
      stone('up-w', 25, 220, 275, 20),
      grate('g', 300, 220, 100, oneWay),
      stone('up-e', 400, 220, 535, 20),
      stone('floor', 25, 400, 910, 140),
    ],
    { x: 200, y: 220 - ACTOR_HEIGHT }
  );

/** A low room: a grate 68 px over the floor (a jump's head passes it). */
const LOW_FLOOR = 400;
const lowRoom = (oneWay?: 'up' | 'down'): LevelDef =>
  room(
    [
      stone('floor', 25, LOW_FLOOR, 910, 140),
      grate('g', 260, 332, 160, oneWay),
    ],
    { x: 326, y: LOW_FLOOR - ACTOR_HEIGHT }
  );

const JUMP_UP: InputBitmask[] = [
  ...hold(INPUT_NONE, 5),
  ...hold(INPUT_JUMP, 20),
  ...hold(INPUT_NONE, 60),
];

void describe('One-way grates', () => {
  void it('only a ledge marked oneWay down is a grate', () => {
    assert.equal(isGrate(grate('a', 0, 0, 10, 'down')), true);
    assert.equal(isGrate(grate('b', 0, 0, 10, 'up')), false);
    assert.equal(isGrate(grate('c', 0, 0, 10)), false);
    assert.equal(
      isGrate({ ...stone('d', 0, 0, 10, 10), oneWay: 'down' }),
      false
    );
  });

  void it('drops a body that walks onto it: nobody stands on a grate', () => {
    const sim = createInitialSimulation(chute('down'), []);
    let landedOnGrate = false;
    for (const inp of hold(INPUT_RIGHT, 50)) {
      stepSimulation(sim, inp);
      if (sim.player.groundId === 'g') landedOnGrate = true;
    }
    for (const inp of hold(INPUT_NONE, 60)) stepSimulation(sim, inp);
    assert.equal(landedOnGrate, false);
    assert.equal(sim.player.alive, true);
    assert.equal(sim.player.y, 400 - ACTOR_HEIGHT);
    assert.equal(sim.player.groundId, 'floor');
  });

  void it('a classic ledge (unset or oneWay up) still holds you', () => {
    for (const oneWay of [undefined, 'up'] as const) {
      const sim = createInitialSimulation(chute(oneWay), []);
      run(sim, hold(INPUT_RIGHT, 30));
      assert.equal(sim.player.groundId, 'g', `oneWay ${oneWay}`);
      assert.equal(sim.player.y, 220 - ACTOR_HEIGHT);
    }
  });

  void it('stops a jump at its underside; a ledge lets the same jump through', () => {
    const sim = createInitialSimulation(lowRoom('down'), []);
    let top = Infinity;
    const events: string[] = [];
    for (const inp of JUMP_UP) {
      stepSimulation(sim, inp);
      events.push(...sim.events);
      top = Math.min(top, sim.player.y);
    }
    assert.equal(top, 344, 'head stopped at the underside (332 + 12)');
    assert.ok(events.includes('grate-bump:-1:g'), events.join(' '));
    assert.equal(sim.player.y, LOW_FLOOR - ACTOR_HEIGHT);

    const ledge = createInitialSimulation(lowRoom('up'), []);
    run(ledge, JUMP_UP);
    assert.equal(ledge.player.y, 332 - ACTOR_HEIGHT, 'up through and on top');
  });

  void it('an echo follows the same rule, and the run replays exactly', () => {
    const level = lowRoom('down');
    const inputs = [...JUMP_UP, ...hold(INPUT_RIGHT, 10), ...JUMP_UP];
    const rec = createInitialSimulation(level, []);
    run(rec, inputs);
    const echo = buildGhostRunFromState(rec, 'test', 1);
    const sim = createInitialSimulation(level, [echo]);
    let echoTop = Infinity;
    const events: string[] = [];
    for (const inp of hold(INPUT_NONE, inputs.length)) {
      stepSimulation(sim, inp);
      events.push(...sim.events);
      echoTop = Math.min(echoTop, sim.ghosts[0]!.y);
    }
    assert.equal(echoTop, 344);
    assert.equal(events.filter((e) => e === 'grate-bump:0:g').length, 2);
    assert.equal(sim.ghosts[0]!.x, rec.player.x);
    assert.equal(sim.ghosts[0]!.y, rec.player.y);
    assert.equal(verifyRun(level, [echo], inputs).ticks, inputs.length);
  });

  void it('stops a body thrown up by a spring pad', () => {
    const level = room(
      [stone('floor', 25, 400, 910, 140), grate('g', 260, 200, 160, 'down')],
      { x: 200, y: 400 - ACTOR_HEIGHT },
      { springs: [{ id: 'sp', x: 320, y: 400, width: 40 }] }
    );
    const sim = createInitialSimulation(level, []);
    let top = Infinity;
    for (const inp of [...hold(INPUT_RIGHT, 30), ...hold(INPUT_NONE, 90)]) {
      stepSimulation(sim, inp);
      top = Math.min(top, sim.player.y);
    }
    assert.equal(top, 212);
    // Without the grate the same launch rises well past it.
    const open = createInitialSimulation(
      { ...level, platforms: [level.platforms[0]!] },
      []
    );
    let openTop = Infinity;
    for (const inp of [...hold(INPUT_RIGHT, 30), ...hold(INPUT_NONE, 90)]) {
      stepSimulation(open, inp);
      openTop = Math.min(openTop, open.player.y);
    }
    assert.ok(openTop < 150, `open launch rose to ${openTop}`);
  });

  void it('a crate falls through it', () => {
    const level = room(
      chute('down').platforms,
      { x: 600, y: 220 - 38 },
      {
        crates: [{ id: 'c', x: 330, y: 150, size: 40 }],
      }
    );
    const sim = createInitialSimulation(level, []);
    run(sim, hold(INPUT_NONE, 90));
    assert.equal(sim.crates[0]!.y, 400 - 40);
  });

  void it('a chain hook passes it, but a haul never lifts you through it', () => {
    // The ring hangs over the grate; the hook flies up through the grate.
    const level = room(
      [stone('floor', 25, 400, 910, 140), grate('g', 200, 300, 400, 'down')],
      { x: 286, y: 400 - ACTOR_HEIGHT },
      {
        chain: { tier: 3, ratchet: true },
        rings: [{ id: 'R', x: 450, y: 231 }],
      }
    );
    const sim = createInitialSimulation(level, []);
    const events = run(sim, [
      ...hold(INPUT_NONE, 2),
      ...hold(INPUT_CHAIN | INPUT_JUMP, 2),
      ...hold(INPUT_NONE, 20),
      ...hold(INPUT_CHAIN, 90),
    ]);
    assert.ok(
      events.some((e) => e.startsWith('chain-hooked:-1:ring:R')),
      events.join(' ')
    );
    let top = Infinity;
    for (const inp of hold(INPUT_CHAIN, 60)) {
      stepSimulation(sim, inp);
      top = Math.min(top, sim.player.y);
    }
    assert.ok(top >= 312 - 1e-9, `hauled up to ${top}`);
    // Without the grate the same haul lifts you above that line.
    const open = createInitialSimulation(
      { ...level, platforms: [level.platforms[0]!] },
      []
    );
    let openTop = Infinity;
    for (const inp of [
      ...hold(INPUT_NONE, 2),
      ...hold(INPUT_CHAIN | INPUT_JUMP, 2),
      ...hold(INPUT_NONE, 20),
      ...hold(INPUT_CHAIN, 150),
    ]) {
      stepSimulation(open, inp);
      openTop = Math.min(openTop, open.player.y);
    }
    assert.ok(openTop < 290, `open haul rose to ${openTop}`);
  });

  void it('an Anchor Arrow flies through it into the stone above', () => {
    const level = room(
      [
        stone('floor', 25, 400, 910, 140),
        grate('g', 200, 300, 400, 'down'),
        stone('lintel', 200, 100, 400, 40),
      ],
      { x: 286, y: 400 - ACTOR_HEIGHT },
      { quiver: { stun: 1, resonance: 0, anchor: 1 } }
    );
    const sim = createInitialSimulation(level, []);
    // SWAP to the anchor, then hold FIRE for a 45° shot.
    const events = run(sim, [
      ...hold(INPUT_NONE, 2),
      ...hold(INPUT_SWAP, 2),
      ...hold(INPUT_NONE, 4),
      ...hold(INPUT_FIRE, 20),
      ...hold(INPUT_NONE, 60),
    ]);
    const embedded = events.filter((e) => e.startsWith('anchor-embedded:'));
    assert.equal(embedded.length, 1, events.join(' '));
    assert.ok(embedded[0]!.endsWith(':lintel'), embedded[0]);
  });
});
