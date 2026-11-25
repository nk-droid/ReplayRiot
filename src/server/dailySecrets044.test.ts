import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE } from '../shared/api';
import { clonesFrozenAt } from '../shared/bosses';
import { DAILY_044, DAILY_044_SOLUTION } from '../shared/chambers/daily044';
import {
  cageOpen,
  faceOpen,
  lagwardenPhase,
  lagwardenShotHit,
  timeStopIndex,
} from '../shared/lagwarden';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * Daily 44 · Lagwarden's Metronome: no secrets (the doc places no gold).
 * These checks pin the design: each caged lantern breaks in its own
 * time-stop from an arrow loosed in the calm before it, you cross each
 * beam on the beat, and the watch-face waits for a stop that begins with
 * all four dark. Also: the lessons the doc teaches fail as it says, the
 * three-arrow budget keeps you from doing it alone, and the doc's
 * one-echo leaderboard route stays open.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const boss = DAILY_044.boss!;
const phase = lagwardenPhase(DAILY_044, 0)!;

/** Plays a script; returns whether it verifies and the events by tick. */
const play = (part: Part) => {
  const sol = solveLevelWithScript(DAILY_044, part);
  const escaped = verifyRun(
    DAILY_044,
    sol.ghostRuns,
    sol.winningInputs
  ).escaped;
  const sim = createInitialSimulation(DAILY_044, sol.ghostRuns);
  const events: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([sim.tick, e]);
  }
  return { escaped, events, sim };
};

const ticksOf = (events: Array<[number, string]>, re: RegExp): number[] =>
  events.filter(([, e]) => re.test(e)).map(([t]) => t);

/** You take L4 from the balcony in stop 4, then the face in stop 5. */
const balconyAndFace: WaypointAction[] = [
  { kind: 'runTo', x: 1320, maxTicks: 60 },
  { kind: 'jumpTo', x: 1379 },
  { kind: 'waitUntil', tick: 744 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 1529, maxTicks: 200 },
  { kind: 'waitUntil', tick: 900 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 1760, maxTicks: 200 },
];

/** Through gate 1 in stop 1, then L2 level from beside gate 2 in stop 2. */
const takeL2Yourself: WaypointAction[] = [
  { kind: 'runTo', x: 620 },
  { kind: 'waitUntil', tick: 212 },
  { kind: 'runTo', x: 1230, maxTicks: 300 },
  { kind: 'face', dir: -1 },
  { kind: 'waitUntil', tick: 391 },
  { kind: 'fire' },
  ...balconyAndFace,
];

void describe('Daily 44 · Lagwarden’s Metronome', () => {
  void it('breaks each lantern in its own stop with shots loosed in the calm', () => {
    const { escaped, events } = play(DAILY_044_SOLUTION);
    assert.equal(escaped, true);
    const breaks = ['L1', 'L2', 'L3', 'L4'].map(
      (id) => ticksOf(events, new RegExp(`^lagwarden-cage:${id}$`))[0]!
    );
    assert.deepEqual(breaks, [229, 419, 594, 785]);
    // Cage n breaks in time-stop n; the face in stop 5.
    assert.deepEqual(
      breaks.map((t) => timeStopIndex(boss, t)),
      [1, 2, 3, 4]
    );
    const face = ticksOf(events, /^lagwarden-face:/);
    assert.deepEqual(face, [936]);
    assert.equal(timeStopIndex(boss, face[0]!), 5);
    assert.deepEqual(ticksOf(events, /^lagwarden-defeated$/), [936]);
    // Every echo shot leaves in the calm, while its echo can still move.
    const echoShots = ticksOf(events, /^shot-fired:[01]:/);
    assert.deepEqual(echoShots, [191, 351, 541]);
    for (const t of echoShots) assert.equal(clonesFrozenAt(boss, t), false);
    // No arrow snaps and no echo dies: five arrows, five seals.
    assert.deepEqual(ticksOf(events, /^arrow-snap:|^clone-shorted:/), []);
  });

  void it('opens a cage only in its own stops, and the face a stop later', () => {
    const sim = createInitialSimulation(DAILY_044, []);
    const cage = (id: string) => phase.cages!.find((c) => c.id === id)!;
    const at = (tick: number) => {
      sim.tick = tick;
      return sim;
    };
    // Stops land at 210, 390, 570, 750, 930 (60 ticks each).
    assert.equal(cageOpen(at(209), phase, cage('L1')), false);
    assert.equal(cageOpen(at(210), phase, cage('L1')), true);
    assert.equal(cageOpen(at(269), phase, cage('L1')), true);
    assert.equal(cageOpen(at(270), phase, cage('L1')), false);
    assert.equal(cageOpen(at(400), phase, cage('L1')), false);
    assert.equal(cageOpen(at(400), phase, cage('L2')), true);
    // Four stops later it opens again.
    assert.equal(cageOpen(at(930), phase, cage('L1')), true);
    // A shut cage snaps the arrow and stands.
    at(300);
    assert.equal(lagwardenShotHit(sim, 440, 120), true);
    assert.equal(sim.lagwarden!.cagesBroken!['L1'], undefined);
    assert.ok(sim.events.some((e) => e.startsWith('arrow-snap:')));
    // L4 broken mid-stop 4: the face stays white until stop 5 begins.
    sim.lagwarden!.cagesBroken = { L1: 229, L2: 419, L3: 594, L4: 785 };
    assert.equal(faceOpen(at(800), phase), false);
    assert.equal(faceOpen(at(929), phase), false);
    assert.equal(faceOpen(at(930), phase), true);
    // …and every stop after, so a miss can be retaken.
    assert.equal(faceOpen(at(1110), phase), true);
    at(800);
    sim.events = [];
    assert.equal(lagwardenShotHit(sim, 1680, 250), true);
    assert.equal(sim.lagwarden!.faceStruckAt, -1);
    assert.ok(sim.events.some((e) => e.startsWith('arrow-snap:')));
  });

  void it('drops the beams only while time is stopped', () => {
    const sim = createInitialSimulation(DAILY_044, []);
    let dark = 0;
    for (let t = 0; t < 1000; t += 1) {
      // The beams are set on the tick being played, before the clock moves.
      const stopped = clonesFrozenAt(boss, sim.tick);
      stepSimulation(sim, INPUT_NONE);
      assert.equal(sim.activeLasers['laser-g1'], !stopped, `g1 at ${t}`);
      assert.equal(sim.activeLasers['laser-g2'], !stopped, `g2 at ${t}`);
      if (stopped) dark += 1;
    }
    // The opening hold and five stops: 90 + 5 × 60 ticks.
    assert.equal(dark, 390);
  });

  void it('kills you off the beat, and shatters an echo that walks into a beam', () => {
    const offBeat = play({
      clones: DAILY_044_SOLUTION.clones,
      finalPlayer: [{ kind: 'runTo', x: 1230, maxTicks: 400 }],
    });
    assert.equal(offBeat.escaped, false);
    assert.equal(offBeat.sim.failCause, 'laser');
    // An echo recorded walking through gate 1 in stop 1 replays frozen
    // there, and is still in the beam when it comes back on.
    const walker = play({
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 620 },
            { kind: 'waitUntil', tick: 212 },
            { kind: 'runTo', x: 900, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    });
    assert.deepEqual(
      ticksOf(walker.events, /^clone-shorted:0:laser-g1$/).length,
      1
    );
  });

  void it('snaps a shot loosed when you see the cage open (the echo is frozen then)', () => {
    // Echo 1 draws as the cage opens live (c 199–215): on replay it is
    // frozen through stop 1 and the arrow reaches L1 in stop 2, shut.
    const { escaped, events } = play({
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 159 },
            { kind: 'waitUntil', tick: 199 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 10 },
          ],
        },
        DAILY_044_SOLUTION.clones[1]!,
      ],
      finalPlayer: DAILY_044_SOLUTION.finalPlayer,
    });
    assert.equal(escaped, false);
    const snaps = events.filter(([, e]) => e === 'arrow-snap:428:129');
    assert.equal(snaps.length, 1);
    assert.equal(timeStopIndex(boss, snaps[0]![0]), 2);
    assert.deepEqual(ticksOf(events, /^lagwarden-cage:L1$/), []);
  });

  void it('needs an echo: three arrows of yours are short of five seals', () => {
    const { escaped, events } = play({
      clones: [],
      finalPlayer: takeL2Yourself,
    });
    assert.equal(escaped, false);
    assert.deepEqual(ticksOf(events, /^lagwarden-cage:/), [414, 785]);
    assert.deepEqual(ticksOf(events, /^lagwarden-face:/), []);
  });

  void it('keeps the doc’s one-echo route: echo 1’s lead shots, then all three of yours', () => {
    const { escaped, events, sim } = play({
      clones: [DAILY_044_SOLUTION.clones[0]!],
      finalPlayer: takeL2Yourself,
    });
    assert.equal(escaped, true);
    assert.deepEqual(ticksOf(events, /^lagwarden-cage:/), [229, 414, 594, 785]);
    assert.equal(sim.player.bow?.stun, 0);
  });
});
