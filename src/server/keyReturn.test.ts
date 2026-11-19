import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * `KeyDef.returnsIfCarrierDies` (`keyReturn.ts`, stage 144): the key counts
 * only while whoever took it lives. A carrier who dies loses it, and it
 * flies back to its stand, where anyone may take it again.
 */

const FLOOR = 400;

const room = (returns: boolean): LevelDef => ({
  id: 'key-return-test',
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
  spawn: { x: 100, y: FLOOR - ACTOR_HEIGHT },
  // A floor that ends at x 600: past it is the abyss.
  platforms: [
    { id: 'f', x: 0, y: FLOOR, width: 600, height: 140, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: {
    id: 'k',
    x: 300,
    y: FLOOR - 20,
    ...(returns ? { returnsIfCarrierDies: true } : {}),
  },
  exit: {
    x: 60,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [],
  echoVault: true,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** The echo walks through the key and on off the floor's end. */
const ECHO = hold(INPUT_RIGHT, 200);

const play = (level: LevelDef, inputs: InputBitmask[]) => {
  const rec = createInitialSimulation(level, []);
  for (const inp of ECHO) stepSimulation(rec, inp);
  const echo = buildGhostRunFromState(rec, 'test', 1);
  const sim = createInitialSimulation(level, [echo]);
  const events: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return { sim, echo, events };
};

void describe('A key that needs a living hand', () => {
  void it('flies back to its stand when its carrier dies', () => {
    const r = play(room(true), hold(INPUT_NONE, 260));
    assert.ok(r.events.includes('key-collected'));
    assert.equal(r.sim.ghosts[0]!.alive, false);
    assert.ok(r.events.includes('key-returned:0'), r.events.join(' '));
    assert.equal(r.sim.keyCollected, false);
    assert.equal(r.sim.exitUnlocked, false);
    assert.deepEqual(r.sim.keyPosition, { x: 300, y: FLOOR - 20 });
  });

  void it('stays collected without the flag (every older chamber)', () => {
    const r = play(room(false), hold(INPUT_NONE, 260));
    assert.equal(r.sim.ghosts[0]!.alive, false);
    assert.equal(r.events.includes('key-returned:0'), false);
    assert.equal(r.sim.keyCollected, true);
  });

  void it('can be taken again by anyone, and replays exactly', () => {
    // Wait for the echo to fall, then fetch the key and bring it home.
    const inputs = [
      ...hold(INPUT_NONE, 240),
      ...hold(INPUT_RIGHT, 60),
      ...hold(INPUT_LEFT, 120),
    ];
    const level = room(true);
    const r = play(level, inputs);
    assert.ok(r.events.includes('key-returned:0'));
    assert.equal(
      r.events.filter((e) => e === 'key-collected').length,
      2,
      'the echo, then you'
    );
    assert.equal(r.sim.keyCarrier, -1);
    assert.equal(r.sim.status, 'escaped');
    assert.equal(verifyRun(level, [r.echo], inputs).escaped, true);
  });
});
