import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, MoverDef } from '../shared/levels';
import { moverCenter } from '../shared/fields';
import {
  nextSwitchTravel,
  pathUpTo,
  pointAlongPath,
} from '../shared/switchMovers';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import { STAGE_032, STAGE_032_SOLUTION } from '../shared/chambers/stage032';
import { STAGE_034, STAGE_034_SOLUTION } from '../shared/chambers/stage034';

/** A bare test chamber: one long floor at y 500, spawn on the left. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'mover-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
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
  ...patch,
});

/** A switch-driven slab: deck 120 × 20, top at y 420, x 440 → 640 (1 px a tick). */
const slab = (switchId: string, patch: Partial<MoverDef> = {}): MoverDef => ({
  id: 'm',
  width: 120,
  height: 20,
  mode: 'onSwitch',
  switchId,
  path: [
    { x: 500, y: 430 },
    { x: 700, y: 430 },
  ],
  speed: 60,
  ...patch,
});

const plate = {
  width: 40,
  color: 'amber' as const,
  label: 'P',
  wirePoints: [],
};

/** Steps [input, ticks] pairs, collecting `tick:event` strings. */
const play = (
  sim: SimulationState,
  steps: Array<[InputBitmask, number]>,
  events: string[] = []
): string[] => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    }
  }
  return events;
};

const deckX = (sim: SimulationState): number => sim.movers.m!.x;
const deckXOf = (sim: SimulationState, id: string): number =>
  Math.round(sim.movers[id]!.x);

void describe('Switch-driven movers (onSwitch)', () => {
  void it('runs out while its plate is held, holds at the end, and runs home at the same speed', () => {
    // You spawn on the plate.
    const level = lab({
      spawn: { x: 206, y: 462 },
      switches: [{ id: 'p', x: 200, y: 500, ...plate }],
      movers: [slab('p')],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(deckX(sim), 440, 'rests at the start of its path');
    const events = play(sim, [[INPUT_NONE, 101]]);
    // It reads last tick's switches (like a lift), so it starts a tick late.
    assert.equal(deckX(sim), 540, '1 px a tick out');
    play(sim, [[INPUT_NONE, 200]], events);
    assert.equal(deckX(sim), 640, 'holds at the end');
    assert.equal(events.filter((e) => e.includes('mover-end:m')).length, 1);
    assert.ok(events.some((e) => e.endsWith('mover-out:m')));
    // Step off the plate: it heads home at once, at the same speed.
    play(sim, [[INPUT_LEFT, 20]], events);
    const backAt = deckX(sim);
    assert.ok(backAt < 640, `turned back (x ${backAt})`);
    play(sim, [[INPUT_NONE, 60]], events);
    assert.equal(deckX(sim), backAt - 60);
    play(sim, [[INPUT_NONE, 300]], events);
    assert.equal(deckX(sim), 440, 'home');
    assert.equal(events.filter((e) => e.includes('mover-home:m')).length, 1);
  });

  void it('reverses mid-path the moment its switch drops, and goes out again when it comes back', () => {
    const def = slab('p');
    let d = 0;
    for (let i = 0; i < 50; i += 1) d = nextSwitchTravel(def, d, true);
    assert.equal(d, 50);
    for (let i = 0; i < 20; i += 1) d = nextSwitchTravel(def, d, false);
    assert.equal(d, 30);
    for (let i = 0; i < 500; i += 1) d = nextSwitchTravel(def, d, true);
    assert.equal(d, 200, 'clamped at the end');
    for (let i = 0; i < 500; i += 1) d = nextSwitchTravel(def, d, false);
    assert.equal(d, 0, 'clamped at home');
    // Bent paths: the point along them, and the drawn stretch.
    const bent = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ];
    assert.deepEqual(pointAlongPath(bent, 120), { x: 100, y: 20 });
    assert.deepEqual(pointAlongPath(bent, 999), { x: 100, y: 50 });
    assert.deepEqual(pathUpTo(bent, 120), [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 20 },
    ]);
    // A pure-clock query of a switch-driven mover is its home.
    assert.deepEqual(moverCenter(def, 999), { x: 500, y: 430 });
  });

  void it('carries whoever stands on it out and back', () => {
    // A crate holds the plate; you stand on the deck.
    const level = lab({
      spawn: { x: 486, y: 382 },
      switches: [{ id: 'p', x: 200, y: 500, ...plate }],
      crates: [{ id: 'c', x: 200, y: 460, size: 40 }],
      movers: [slab('p')],
    });
    const sim = createInitialSimulation(level, []);
    play(sim, [[INPUT_NONE, 150]]);
    assert.equal(sim.player.groundId, 'm');
    assert.ok(
      Math.abs(sim.player.x - (486 + deckX(sim) - 440)) < 1e-6,
      'carried exactly as far as the deck'
    );
  });

  void it('runs on a lit timer bullseye and comes home when it drains', () => {
    const level = lab({
      spawn: { x: 100, y: 462 },
      quiver: { stun: 1, resonance: 0 },
      targets: [{ id: 't', x: 300, y: 481, ticks: 90 }],
      movers: [slab('t')],
    });
    const sim = createInitialSimulation(level, []);
    const events = play(sim, [
      [INPUT_RIGHT, 1],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 40],
    ]);
    assert.ok(events.some((e) => e.endsWith('target-lit:t')));
    assert.ok(deckX(sim) > 440, 'out while lit');
    play(sim, [[INPUT_NONE, 400]], events);
    assert.equal(deckX(sim), 440, 'home once the hourglass empties');
    const lit = events.find((e) => e.endsWith('target-lit:t'))!;
    const home = events.find((e) => e.endsWith('mover-home:m'))!;
    const litTick = Number(lit.split(':')[0]);
    const homeTick = Number(home.split(':')[0]);
    // Out while lit (90 ticks, it starts a tick late), then as long back.
    assert.ok(
      homeTick - litTick >= 176 && homeTick - litTick <= 182,
      `${litTick} → ${homeTick}`
    );
  });

  void it('follows a lever circuit (armed right is on)', () => {
    const level = lab({
      spawn: { x: 100, y: 462 },
      levers: [{ id: 'lv', x: 300, y: 500, state: 'right' }],
      movers: [slab('lv')],
    });
    const sim = createInitialSimulation(level, []);
    play(sim, [[INPUT_NONE, 60]]);
    assert.ok(deckX(sim) > 490, 'out from the start');
    // Walk through the lever: it flips left, the circuit drops.
    play(sim, [
      [INPUT_RIGHT, 70],
      [INPUT_NONE, 200],
    ]);
    assert.equal(sim.levers.lv?.state, 'left');
    assert.equal(deckX(sim), 440);
  });

  void it('replays identically: an echo on the plate drives it the same way', () => {
    const level = lab({
      spawn: { x: 100, y: 462 },
      switches: [{ id: 'p', x: 200, y: 500, ...plate }],
      movers: [slab('p')],
    });
    const steps: Array<[InputBitmask, number]> = [
      [INPUT_RIGHT, 30],
      [INPUT_NONE, 80],
      [INPUT_RIGHT, 30],
      [INPUT_NONE, 60],
    ];
    const live = createInitialSimulation(level, []);
    const trail: number[] = [];
    for (const [input, ticks] of steps) {
      for (let i = 0; i < ticks; i += 1) {
        stepSimulation(live, input);
        trail.push(deckX(live));
      }
    }
    const run: GhostRun = buildGhostRunFromState(live, '[BOT] Lab', 1);
    const replay = createInitialSimulation(level, [run]);
    const seen: number[] = [];
    for (let i = 0; i < trail.length; i += 1) {
      stepSimulation(replay, INPUT_NONE);
      seen.push(deckX(replay));
    }
    assert.deepEqual(seen, trail);
    assert.ok(Math.max(...trail) > 440, 'it moved');
  });

  void it('carries crates when it is a cart', () => {
    const level = lab({
      spawn: { x: 206, y: 462 },
      switches: [{ id: 'p', x: 200, y: 500, ...plate }],
      crates: [{ id: 'c', x: 480, y: 380, size: 40 }],
      movers: [slab('p', { carriesCrates: true })],
    });
    const sim = createInitialSimulation(level, []);
    play(sim, [[INPUT_NONE, 120]]);
    const crate = sim.crates[0]!;
    assert.equal(crate.y, 380, 'still on the deck');
    assert.ok(
      Math.abs(crate.x - (480 + deckX(sim) - 440)) < 1e-6,
      `rode along (x ${crate.x})`
    );
  });

  void it('waits for a mover in a scripted solution (waitForMover)', () => {
    const level = lab({
      movers: [
        {
          id: 'shuttle',
          width: 100,
          height: 20,
          mode: 'pingpong',
          path: [
            { x: 600, y: 410 },
            { x: 800, y: 410 },
          ],
          speed: 60,
        },
      ],
    });
    const script: LevelSolutionScript = {
      clones: [],
      finalPlayer: [
        { kind: 'waitForMover', moverId: 'shuttle', at: 'end', within: 0.5 },
      ],
    };
    const sol = solveLevelWithScript(level, script);
    // 200 px at 1 px a tick, plus the solver's 60 idle ticks after a script.
    assert.equal(sol.ticks, 200 + 60);
  });
});

/** Solves a chamber and checks the server verifies it and every clone is needed. */
const checkChamber = (level: LevelDef, script: LevelSolutionScript): void => {
  const sol = solveLevelWithScript(level, script);
  assert.ok(sol.escaped, `escapes (${sol.failReason})`);
  assert.equal(sol.ghostRuns.length, 2);
  assert.ok(verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped);
  sol.ghostRuns.forEach((_, drop) => {
    const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
    assert.equal(
      verifyRun(level, fewer, sol.winningInputs).escaped,
      false,
      `echo ${drop + 1} is needed`
    );
  });
};

void describe('Stage 32 · Gear Rides', () => {
  void it('is solved by its script, and both echoes are needed', () => {
    checkChamber(STAGE_032, STAGE_032_SOLUTION);
  });

  void it('tucks mT under F2 so it never drags whoever stands there', () => {
    // An echo standing on the lift plate while the bullseye drives mT out
    // and home again stays put.
    const sim = createInitialSimulation(STAGE_032, []);
    sim.player.x = 786;
    sim.player.y = 382;
    sim.targetsLit.tT = 240;
    play(sim, [[INPUT_NONE, 420]]);
    assert.equal(sim.player.groundId, 'gr-f2');
    assert.equal(Math.round(sim.player.x), 786);
    assert.equal(deckXOf(sim, 'mT'), 740, 'back home');
  });
});

void describe('Stage 34 · Clockface Climb', () => {
  void it('is solved by its script, and both echoes are needed', () => {
    checkChamber(STAGE_034, STAGE_034_SOLUTION);
  });

  void it('keeps the hands on their timetable (minute hand at six 360, at twelve 840; hour hand at six 870)', () => {
    const [mh, hh] = STAGE_034.movers!;
    const top = (def: MoverDef, tick: number) => {
      const c = moverCenter(def, tick);
      return { x: Math.round(c.x), y: Math.round(c.y - def.height / 2) };
    };
    assert.deepEqual(top(mh!, 360), { x: 480, y: 1200 });
    assert.deepEqual(top(mh!, 840), { x: 480, y: 600 });
    assert.deepEqual(top(hh!, 870), { x: 480, y: 500 });
    assert.deepEqual(top(hh!, 1470), { x: 480, y: 180 });
  });
});
