import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_032, DAILY_032_SOLUTION } from '../shared/chambers/daily032';
import type { LevelDef } from '../shared/levels';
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
 * daily-032 · Feral Escort: no secrets (the doc places no gold). These
 * checks pin the design instead: the feral is the key and you are its
 * leash, every danger on the way is timed for two bodies, and the cheese
 * found in the build stays closed (a clean echo standing on the plain
 * plate while the other shorts the laser).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** The doc's plate: anyone weighs it. */
const plainPlate = (level: LevelDef): LevelDef => ({
  ...level,
  switches: level.switches.map((sw) => ({ ...sw, feralOnly: false })),
});

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** Plays a part's final run and reports how it ended and what it saw. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([sim.tick, e]);
  }
  return { sim, events };
};

/** Swaps one action of a script (matched by reference) for others. */
const swap = (
  actions: WaypointAction[],
  match: (a: WaypointAction) => boolean,
  ...replacement: WaypointAction[]
): WaypointAction[] => {
  const i = actions.findIndex(match);
  assert.ok(i >= 0, 'action to swap is in the script');
  return [...actions.slice(0, i), ...replacement, ...actions.slice(i + 1)];
};

const screen1: WaypointAction[] = [
  { kind: 'runTo', x: 400 },
  { kind: 'jumpTo', x: 480 },
  { kind: 'jumpTo', x: 650 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'jumpTo', x: 900 },
];

const screen3: WaypointAction[] = [
  { kind: 'runTo', x: 1900 },
  { kind: 'jumpTo', x: 2080 },
  { kind: 'jumpTo', x: 2300 },
  { kind: 'jumpTo', x: 2500 },
];

void describe('Daily 32 · Feral Escort', () => {
  void it('leads the feral past the sentinel and the beam onto the plate', () => {
    const sol = solveLevelWithScript(DAILY_032, DAILY_032_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    const { sim, events } = play(DAILY_032, DAILY_032_SOLUTION);
    assert.equal(sim.status, 'escaped');
    const at = (e: string) => events.filter(([, x]) => x === e).map(([t]) => t);
    assert.deepEqual(at('clone-fractured:0:feral'), [316]);
    // Echo 2's stun, then yours 200 ticks after it woke: both a full 2 s.
    assert.deepEqual(at('sentinel-stunned:s').length, 2);
    const woke = at('sentinel-woke:s');
    assert.equal(woke.length, 2);
    assert.ok(at('sentinel-stunned:s')[1]! - woke[0]! > 120);
    assert.deepEqual(at('clone-shorted:1:l'), [767]);
    // The feral is never eaten, shattered or lost, and it holds HP.
    assert.equal(
      events.some(([, e]) => /^clone-(devoured|shorted|lost|petrified):0/.test(e)),
      false
    );
    const [feral, shorter] = sim.ghosts;
    assert.equal(feral!.alive, true);
    assert.equal(feral!.strain, 'feral');
    assert.equal(shorter!.fate, 'shattered');
    assert.deepEqual(at('switch-on:hp'), [1175]);
    assert.equal(sim.switchLoad.hp, 2, 'the crate and the feral');
    // You escape on the perch, out of its leap.
    assert.equal(sim.player.y + 38, 310);
    assert.ok(sim.player.y + 38 < feral!.y + 38 - 106);
  });

  void it('weighs only a feral on the vault plate, so a clean echo cannot hold it', () => {
    // Echo A shorts the beam; echo B crosses in the short and stands on HP
    // beside the crate; you climb to the portal. No feral at all.
    const clean: Part = {
      clones: [
        {
          roleLabel: 'shorts L',
          actions: [
            ...screen1,
            { kind: 'runTo', x: 1000 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'runTo', x: 1540 },
            { kind: 'waitUntil', tick: 900 },
            { kind: 'runTo', x: 1640, maxTicks: 60 },
          ],
        },
        {
          roleLabel: 'stands on HP',
          actions: [
            { kind: 'wait', ticks: 300 },
            ...screen1,
            { kind: 'runTo', x: 1050 },
            { kind: 'waitUntil', tick: 640 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'runTo', x: 1560 },
            { kind: 'waitForLaser', laserId: 'l', on: false },
            ...screen3,
            { kind: 'runTo', x: 2600 },
            { kind: 'wait', ticks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 310 },
        ...screen1,
        { kind: 'runTo', x: 1050 },
        { kind: 'waitUntil', tick: 650 },
        { kind: 'runTo', x: 1540 },
        { kind: 'waitForLaser', laserId: 'l', on: false },
        ...screen3,
        { kind: 'runTo', x: 2610 },
        { kind: 'jumpTo', x: 2660 },
        { kind: 'jumpTo', x: 2580 },
        { kind: 'wait', ticks: 100 },
      ],
    };
    assert.equal(verified(DAILY_032, clean), false);
    // On the doc's plain plate the two clean echoes were enough.
    assert.equal(verified(plainPlate(DAILY_032), clean), true);
  });

  void it('needs your stun timed for the feral, not for you', () => {
    // You stun the sentinel 0.75 s early, as you'd time it for yourself
    // (the second arrow flies through it asleep). It wakes beside the
    // feral and eats it.
    const early: Part = {
      clones: DAILY_032_SOLUTION.clones,
      finalPlayer: swap(
        DAILY_032_SOLUTION.finalPlayer,
        (a) => a.kind === 'waitUntil' && a.tick === 645,
        { kind: 'waitUntil', tick: 600 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 645 }
      ),
    };
    const { sim, events } = play(DAILY_032, early);
    assert.notEqual(sim.status, 'escaped');
    assert.ok(events.some(([, e]) => e === 'clone-devoured:0:s'));
  });

  void it('lets the feral hop the bolted crate, so C is only a stepping stone', () => {
    const linger: Part = {
      clones: DAILY_032_SOLUTION.clones,
      finalPlayer: swap(
        DAILY_032_SOLUTION.finalPlayer,
        (a) => a.kind === 'jumpTo' && a.x === 2580,
        { kind: 'wait', ticks: 300 }
      ),
    };
    const { sim } = play(DAILY_032, linger);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failReason, 'Caught by a feral echo!');
    // It hops up onto C after you (C's left edge is x 2640).
    const feral = sim.ghosts[0]!;
    assert.ok(feral.x + 28 > 2640 && feral.y + 38 < 440, 'hopping onto C');
  });

  void it('needs the short to cover the follower too', () => {
    // Echo 2 shatters 1 s early: you cross, and the feral meets the relit beam.
    const [feral, shorter] = DAILY_032_SOLUTION.clones;
    const early: Part = {
      clones: [
        feral!,
        {
          ...shorter!,
          actions: swap(
            shorter!.actions,
            (a) => a.kind === 'waitUntil' && a.tick === 755,
            { kind: 'waitUntil', tick: 700 }
          ),
        },
      ],
      finalPlayer: DAILY_032_SOLUTION.finalPlayer,
    };
    const { sim, events } = play(DAILY_032, early);
    assert.notEqual(sim.status, 'escaped');
    assert.ok(events.some(([, e]) => e === 'clone-shorted:0:l'));
  });
});
