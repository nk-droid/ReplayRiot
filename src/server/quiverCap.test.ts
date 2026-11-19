import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  capBow,
  ownedArrowKinds,
  quiverHasRoom,
  quiverHeld,
  syncQuiverCap,
} from '../shared/quiverCap';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type BowState,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: FLOOR,
  width: 1600,
  height: 540 - FLOOR,
  style: 'stone',
};

const CAPPED = {
  stun: 5,
  resonance: 2,
  anchor: 2,
  heavy: 2,
  total: 1,
  types: 'any-owned' as const,
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'quiver-cap-test',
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
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [floor],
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
  quiver: CAPPED,
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const swap: InputBitmask[] = [INPUT_SWAP, INPUT_NONE];
const tap: InputBitmask[] = [INPUT_FIRE, INPUT_NONE];
const up: InputBitmask[] = [...hold(INPUT_FIRE, 16), INPUT_NONE];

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

const has = (log: string[], prefix: string): number =>
  log.filter((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix)).length;

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): { run: GhostRun; log: string[] } => {
  const sim = createInitialSimulation(level, prior);
  const log = play(sim, inputs);
  return { run: buildGhostRunFromState(sim, 'test', prior.length + 1), log };
};

const counts = (bow: BowState | null): number[] =>
  bow ? [bow.stun, bow.resonance, bow.anchor, bow.heavy] : [];

void describe('Single-arrow quiver cap (stage 145)', () => {
  void it('every actor spawns with exactly one arrow; spare quivers cannot raise it', () => {
    const sim = createInitialSimulation(room(), []);
    assert.deepEqual(counts(sim.player.bow), [1, 1, 1, 1]);
    assert.equal(sim.player.bow?.capLeft, 1);
    assert.equal(sim.player.bow?.nocked, 'stun');
    // A Satchel spare quiver (+1 Stun) is trimmed back to the cap.
    const spare = createInitialSimulation(room(), [], 'hooded-runner', {
      loadout: { spoil: 'spare-quiver' },
    });
    assert.deepEqual(counts(spare.player.bow), [1, 1, 1, 1]);
    // ...but still adds its arrow where there is no cap.
    const free = createInitialSimulation(
      room({ quiver: { stun: 5, resonance: 2 } }),
      [],
      'hooded-runner',
      { loadout: { spoil: 'spare-quiver' } }
    );
    assert.equal(free.player.bow?.stun, 6);
    assert.equal(free.player.bow?.capLeft, undefined);
    // Unowned kinds stay empty; the first owned kind is nocked.
    const level = room({
      quiver: { stun: 0, resonance: 1, anchor: 0, heavy: 2, total: 1 },
    });
    assert.deepEqual(ownedArrowKinds(level), ['resonance', 'heavy']);
    const s2 = createInitialSimulation(level, []);
    assert.deepEqual(counts(s2.player.bow), [0, 1, 0, 1]);
    assert.equal(s2.player.bow?.nocked, 'resonance');
    // Echoes spawn capped too.
    const { run } = record(room(), hold(INPUT_NONE, 5));
    const s3 = createInitialSimulation(room(), [run]);
    assert.deepEqual(counts(s3.ghosts[0]!.bow), [1, 1, 1, 1]);
  });

  void it('SWAP cycles the owned kinds and never changes the count', () => {
    const sim = createInitialSimulation(room(), []);
    const seen: string[] = [];
    for (let k = 0; k < 4; k += 1) {
      play(sim, swap);
      seen.push(sim.player.bow!.nocked);
      assert.equal(quiverHeld(sim.level, sim.player.bow!), 1);
    }
    assert.deepEqual(seen, ['resonance', 'anchor', 'heavy', 'stun']);
    const level = room({
      quiver: { stun: 0, resonance: 1, anchor: 0, heavy: 2, total: 1 },
    });
    const s2 = createInitialSimulation(level, []);
    play(s2, [...swap, ...swap]);
    assert.equal(s2.player.bow?.nocked, 'resonance');
    play(s2, swap);
    assert.equal(s2.player.bow?.nocked, 'heavy');
  });

  void it('FIRE spends the only arrow: the next press is dry', () => {
    const sim = createInitialSimulation(room(), []);
    const log = play(sim, [
      ...swap,
      ...swap,
      ...swap,
      ...up,
      ...hold(INPUT_NONE, 30),
      ...tap,
      ...hold(INPUT_NONE, 30),
      ...swap,
      ...tap,
    ]);
    assert.equal(has(log, 'shot-fired:-1:heavy:45'), 1);
    assert.equal(has(log, 'shot-fired'), 1);
    assert.equal(has(log, 'shot-dry:-1'), 2);
    assert.deepEqual(counts(sim.player.bow), [0, 0, 0, 0]);
    assert.equal(sim.player.bow?.capLeft, 0);
  });

  void it('an echo replays its own SWAP and FIRE from its own arrow', () => {
    const level = room();
    const inputs = [...swap, ...swap, ...up, ...hold(INPUT_NONE, 20), ...tap];
    const { run, log: rec } = record(level, inputs);
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, hold(INPUT_NONE, inputs.length + 5));
    assert.equal(has(rec, 'shot-fired:-1:anchor:45'), 1);
    assert.equal(has(log, 'shot-fired:0:anchor:45'), 1);
    const at = (l: string[], p: string): string =>
      l.find((e) => e.includes(p))!.split(':')[0]!;
    assert.equal(at(log, 'shot-fired:0'), at(rec, 'shot-fired:-1'));
    assert.equal(has(log, 'shot-dry:0'), 1);
    assert.deepEqual(counts(sim.ghosts[0]!.bow), [0, 0, 0, 0]);
    // The runner's own arrow is untouched.
    assert.deepEqual(counts(sim.player.bow), [1, 1, 1, 1]);
  });

  void it('pickups: an empty quiver takes one back, a full one leaves it lying', () => {
    const level = room();
    // You shoot level; the arrow drops at the end of its range and you fetch it.
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [...tap, ...hold(INPUT_RIGHT, 260)]);
    assert.equal(has(log, 'pickup-dropped'), 1);
    assert.equal(has(log, 'pickup-taken'), 1);
    assert.deepEqual(counts(sim.player.bow), [1, 1, 1, 1]);
    // An echo shoots; you walk over its arrow with your own still held.
    const { run } = record(level, [...tap, ...hold(INPUT_NONE, 10)]);
    const s2 = createInitialSimulation(level, [run]);
    const l2 = play(s2, hold(INPUT_RIGHT, 260));
    assert.equal(has(l2, 'pickup-dropped'), 1);
    assert.equal(has(l2, 'pickup-taken'), 0);
    assert.equal(s2.pickups.length, 1);
    assert.ok(s2.player.x > s2.pickups[0]!.x, 'walked past it');
    assert.deepEqual(counts(s2.player.bow), [1, 1, 1, 1]);
  });

  void it('racks refill to the cap once per peg; a full quiver keeps its peg lit', () => {
    const level = room({ racks: [{ id: 'rk', x: 300, y: FLOOR - 40 }] });
    // Echo 1 walks past the rack holding its arrow: its peg stays lit.
    const { run } = record(level, hold(INPUT_RIGHT, 90));
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, [
      ...tap,
      ...hold(INPUT_NONE, 4),
      ...hold(INPUT_RIGHT, 90),
    ]);
    assert.equal(has(log, 'rack-used:rk:0'), 0);
    assert.equal(has(log, 'rack-used:rk:-1'), 1);
    assert.deepEqual(counts(sim.player.bow), [1, 1, 1, 1]);
    assert.deepEqual(counts(sim.ghosts[0]!.bow), [1, 1, 1, 1]);
    assert.deepEqual(sim.racks?.rk?.slice(1), [-1, -1]);
  });

  void it('any other grant is clamped; a theft spends the arrow', () => {
    const level = room();
    const bow = capBow(level, {
      stun: 9,
      resonance: 0,
      anchor: 0,
      heavy: 0,
      nocked: 'heavy',
      heldTicks: 0,
      cooldown: 0,
      prevFire: false,
      prevSwap: false,
    });
    assert.deepEqual(counts(bow), [1, 1, 1, 1]);
    assert.equal(bow.nocked, 'stun');
    assert.equal(quiverHasRoom(level, bow), false);
    bow.heavy = 3; // an altar's grant
    assert.equal(quiverHeld(level, bow), 1);
    syncQuiverCap(level, bow);
    assert.deepEqual(counts(bow), [1, 1, 1, 1]);
    bow.stun -= 1; // a pickpocket
    assert.equal(quiverHasRoom(level, bow), true);
    syncQuiverCap(level, bow);
    assert.deepEqual(counts(bow), [0, 0, 0, 0]);
    // No cap: nothing changes.
    const free = room({ quiver: { stun: 2, resonance: 1 } });
    const b2 = { ...bow, stun: 4, capLeft: undefined };
    syncQuiverCap(free, b2);
    assert.equal(b2.stun, 4);
    assert.equal(quiverHasRoom(free, b2), true);
  });

  void it('the fire waypoint swaps to the asked kind and fires it', () => {
    const level = room();
    const solved = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy', up: true },
        { kind: 'wait', ticks: 10 },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, solved.winningInputs);
    assert.equal(has(log, 'shot-fired:-1:heavy:45'), 1);
    assert.deepEqual(counts(sim.player.bow), [0, 0, 0, 0]);
  });
});
