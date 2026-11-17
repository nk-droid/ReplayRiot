import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_071 } from '../shared/chambers/stage071';
import { STAGE_072 } from '../shared/chambers/stage072';
import type { RiftZoneDef } from '../shared/corruption';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  MOTE_DISPERSE_TICKS,
  moteDestroyed,
  type MoteDef,
} from '../shared/motes';
import {
  inShrineLight,
  levelUsesResonance,
  SHRINE_HALF_WIDTH,
} from '../shared/resonance';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: FLOOR,
  width: 1400,
  height: 540 - FLOOR,
  style: 'stone',
};

const field = (
  id: string,
  x: number,
  w: number,
  strain: RiftZoneDef['strain']
): RiftZoneDef => ({
  id,
  rect: { x, y: 300, w, h: 120 },
  strain,
  mode: 'static',
  nodeAt: { x: x + w / 2, y: 300 },
  nodeCoverable: false,
});

/** A mote parked at waist height (a zero-length path). */
const parked = (id: string, x: number, strain: MoteDef['strain']): MoteDef => ({
  id,
  strain,
  path: [
    { x, y: 400 },
    { x, y: 400 },
  ],
  speed: 60,
});

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'resonance-test',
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
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [floor],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1360,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 3, resonance: 1 },
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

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

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** Swap to Resonance (one tick), then a level shot (tap and release). */
const swapAndFire: InputBitmask[] = [
  INPUT_SWAP,
  INPUT_NONE,
  INPUT_FIRE,
  INPUT_NONE,
];

void describe('Resonance Arrow (stage 72)', () => {
  // Grey static x 300–700: an echo walking right stalls 235 px in (x 535).
  const stallRoom = (quiver = { stun: 3, resonance: 1 }) =>
    room({ riftFields: [field('grey', 300, 400, 'stall')], quiver });

  void it('wakes a stalled echo at range: it resumes its recording from where it stands, late', () => {
    const level = stallRoom();
    const echo = record(level, hold(INPUT_RIGHT, 200));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 150));
    const broke = tickOf(log, 'clone-fractured:0:stall');
    assert.ok(broke > 0);
    const stoodAt = sim.ghosts[0]!.x;
    play(sim, [...swapAndFire, ...hold(INPUT_NONE, 300)], log);
    const woke = tickOf(log, 'clone-purified:0');
    assert.ok(tickOf(log, 'shot-hit-clone:0:resonance') === woke);
    // Its recording had 200 − broke ticks of walking left: it walks them
    // from where it stood (no re-stall: it leaves the static in < 60).
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'none');
    assert.ok(Math.abs(g.x - (stoodAt + (200 - broke) * (235 / 60))) <= 4);
    assert.ok(
      Math.abs(g.x + 14 - (74 + 200 * (235 / 60))) <= 4,
      'it ends where it was recorded to'
    );
  });

  void it('a Stun Arrow does nothing to a stalled echo; nocking Stun with none left dry-draws', () => {
    const level = stallRoom();
    const echo = record(level, hold(INPUT_RIGHT, 200));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, [
      ...hold(INPUT_NONE, 150),
      INPUT_FIRE,
      ...hold(INPUT_NONE, 60),
    ]);
    assert.ok(tickOf(log, 'shot-hit-clone:0:stun') > 0);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    // A Resonance-only quiver: Fire without a swap is a dry draw.
    const lone = stallRoom({ stun: 0, resonance: 1 });
    const s2 = createInitialSimulation(lone, [
      record(lone, hold(INPUT_RIGHT, 200)),
    ]);
    const l2 = play(s2, [...hold(INPUT_NONE, 150), INPUT_FIRE, INPUT_NONE]);
    assert.ok(tickOf(l2, 'shot-dry:-1') > 0);
    play(s2, [...swapAndFire, ...hold(INPUT_NONE, 60)], l2);
    assert.ok(tickOf(l2, 'clone-purified:0') > 0);
    assert.equal(s2.player.bow?.resonance, 0);
  });

  void it('a calmed feral whose recording has run out stands where it was hit', () => {
    // The echo walks into a crimson mote at x 400 and its recording ends.
    const level = room({ motes: [parked('red', 400, 'feral')], width: 1400 });
    const echo = record(level, hold(INPUT_RIGHT, 92));
    const sim = createInitialSimulation(level, [echo]);
    sim.player.x = 1000;
    sim.player.facing = -1;
    const log = play(sim, hold(INPUT_NONE, 150));
    assert.ok(tickOf(log, 'clone-fractured:0:feral') > 0);
    assert.ok(sim.ghosts[0]!.x > 420, 'it is hunting you');
    play(sim, swapAndFire, log);
    play(sim, hold(INPUT_NONE, 80), log);
    const woke = tickOf(log, 'clone-purified:0');
    assert.ok(woke > 0);
    const at = sim.ghosts[0]!.x;
    play(sim, hold(INPUT_NONE, 120), log);
    assert.equal(sim.ghosts[0]!.x, at);
    assert.equal(sim.ghosts[0]!.strain, 'none');
    assert.equal(sim.status, 'running');
  });

  void it('destroys a rift mote for good (a Stun Arrow only scatters it)', () => {
    const level = room({ motes: [parked('grey', 300, 'stall')] });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [INPUT_FIRE, ...hold(INPUT_NONE, 40)]);
    assert.ok(tickOf(log, 'mote-dispersed:grey:-1') > 0);
    play(sim, hold(INPUT_NONE, MOTE_DISPERSE_TICKS), log);
    assert.ok(tickOf(log, 'mote-reformed:grey') > 0);
    play(sim, [...swapAndFire, ...hold(INPUT_NONE, 40)], log);
    assert.ok(tickOf(log, 'mote-destroyed:grey:-1') > 0);
    play(sim, hold(INPUT_NONE, MOTE_DISPERSE_TICKS + 60), log);
    const gone = tickOf(log, 'mote-destroyed:grey:-1');
    const reforms = log.filter((e) => e.endsWith('mote-reformed:grey'));
    assert.ok(reforms.every((e) => Number(e.split(':')[0]) < gone));
    assert.ok(moteDestroyed(sim, level.motes![0]!));
    // The Resonance Arrow is spent: no pickup was dropped for it.
    assert.equal(sim.pickups.filter((p) => p.kind === 'resonance').length, 0);
  });

  void it('a destroyed mote never breaks an echo; an echo shot by its own recording keeps it gone', () => {
    const level = room({ motes: [parked('grey', 400, 'stall')] });
    // Echo 1 swaps and fires at once: its Resonance Arrow unmakes the mote.
    const archer = record(level, [...swapAndFire, ...hold(INPUT_NONE, 30)]);
    const walker = record(level, hold(INPUT_RIGHT, 200), [archer]);
    const sim = createInitialSimulation(level, [archer, walker]);
    const log = play(sim, hold(INPUT_NONE, 220));
    assert.ok(tickOf(log, 'mote-destroyed:grey:0') > 0);
    assert.equal(sim.ghosts[1]!.strain, 'none');
    assert.ok(sim.ghosts[1]!.x > 600);
  });

  void it('a rack refills Resonance once per actor, even with a full Stun quiver', () => {
    const level = room({ racks: [{ id: 'r', x: 300, y: FLOOR - 40 }] });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [...swapAndFire, ...hold(INPUT_NONE, 30)]);
    assert.equal(sim.player.bow?.resonance, 0);
    assert.equal(sim.player.bow?.stun, 3);
    play(sim, hold(INPUT_RIGHT, 70), log);
    assert.ok(tickOf(log, 'rack-used:r:-1') > 0);
    assert.equal(sim.player.bow?.resonance, 1);
    // Spend it again and walk back over the rack: the peg is dark.
    play(
      sim,
      [...swapAndFire, ...hold(INPUT_LEFT, 40), ...hold(INPUT_RIGHT, 40)],
      log
    );
    assert.equal(sim.player.bow?.resonance, 0);
    assert.equal(log.filter((e) => e.endsWith('rack-used:r:-1')).length, 1);
  });

  void it('one strain per echo: a Mirrored echo walks through grey static and stays Mirrored', () => {
    // A cyan mote at x 140 breaks it Mirrored; rehearsed walking left
    // after, it walks right through 400 px of grey static instead.
    const level = room({
      motes: [parked('cyan', 140, 'mirror')],
      riftFields: [field('grey', 400, 400, 'stall')],
    });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, 20),
      ...hold(INPUT_LEFT, 260),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 300));
    assert.ok(tickOf(log, 'clone-fractured:0:mirror') > 0);
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), -1);
    assert.equal(sim.ghosts[0]!.strain, 'mirror');
    assert.ok(sim.ghosts[0]!.x > 800, 'it crossed the grey static');
  });

  void it('the shrine is a story object: its light, and which chambers hand out the arrow', () => {
    const shrine = { x: 200, y: FLOOR };
    const at = (x: number, feet = FLOOR) => ({
      x: x - 14,
      y: feet - ACTOR_HEIGHT,
      alive: true,
    });
    assert.ok(inShrineLight(shrine, at(200)));
    assert.ok(inShrineLight(shrine, at(200 + SHRINE_HALF_WIDTH)));
    assert.ok(!inShrineLight(shrine, at(200 + SHRINE_HALF_WIDTH + 2)));
    assert.ok(!inShrineLight(shrine, at(200, FLOOR - 200)));
    assert.ok(levelUsesResonance(STAGE_072));
    assert.ok(!levelUsesResonance(STAGE_071));
  });
});
