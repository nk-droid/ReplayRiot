import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_087, DAILY_087_SOLUTION } from '../shared/chambers/daily087';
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
 * daily-087 · Haste and Static: no secrets (the doc places no gold). These
 * checks pin the design (echo 1 meets the static head-on and stays clean,
 * echo 2 lights HF-B 25 ticks after echo 1 enters it, echo 1 snags in
 * mid-fall over the pit and you cross on it before the lamp wakes it) and
 * the cheeses found in the build stay closed: pressing the plate yourself,
 * a plate held from the start, purifying a feral step with a Resonance
 * Arrow, and jumping the pit from the catwalk's lip.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
type Clone = Part['clones'][number];

const [STEP, SWITCH] = DAILY_087_SOLUTION.clones;
const RUNNER = DAILY_087_SOLUTION.finalPlayer;

/** Up the two steps onto the catwalk. */
const UP: WaypointAction[] = [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 280 },
  { kind: 'jumpTo', x: 360 },
  { kind: 'jumpTo', x: 420 },
];

/** Echo 2 steps off the niche's lip at `tick` and lands on the plate 19 later. */
const switchAt = (tick: number): Clone => ({
  actions: [
    { kind: 'runTo', x: 114 },
    { kind: 'waitUntil', tick },
    { kind: 'runTo', x: 74 },
  ],
});

/** Solves, then replays it, noting each tick's events and where echo 1 froze. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  let stallAt: { x: number; feet: number } | null = null;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      events.push(`${sim.tick}:${e}`);
      if (e === 'clone-fractured:0:stall') {
        const g = sim.ghosts[0]!;
        stallAt = { x: Math.round(g.x + 14), feet: Math.round(g.y + 38) };
      }
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sol, events, stallAt, verified };
};

const firstTick = (events: string[], event: string): number => {
  const hit = events.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.slice(0, hit.indexOf(':'))) : -1;
};

const escapes = (level: LevelDef, part: Part): boolean =>
  solveLevelWithScript(level, part).escaped;

/** From the floor's lip (or the catwalk's), jump at `tj` toward `tx`, then on. */
const hop = (
  route: 'floor' | 'catwalk',
  tj: number,
  tx: number,
  hold: number
): WaypointAction[] => [
  ...(route === 'catwalk' ? UP : []),
  { kind: 'runTo', x: 1452, maxTicks: 600 },
  { kind: 'waitUntil', tick: tj },
  { kind: 'jumpTo', x: tx, holdJumpTicks: hold, maxTicks: 90 },
  { kind: 'jumpTo', x: 1800, maxTicks: 120 },
  { kind: 'runTo', x: 1834, maxTicks: 120 },
];

void describe('Daily 87 · Haste and Static', () => {
  void it('freezes the dead echo over the pit and crosses on it', () => {
    const { sol, events, stallAt, verified } = play(
      DAILY_087,
      DAILY_087_SOLUTION
    );
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(verified, true);
    // Echo 1 meets the static head-on and stays clean.
    assert.equal(
      events.some((e) => e.includes('rift-fracture')),
      false
    );
    // The plate lands 25 ticks after echo 1 enters HF-B (313); its lead
    // tops 48 px 26 ticks later and it snags 59 after that, 26 ticks into
    // its fall: head 60 px over the floor, 130 px out from the lip.
    assert.equal(firstTick(events, 'switch-on:ph'), 338);
    assert.equal(firstTick(events, 'snag-drift:0'), 364);
    assert.equal(firstTick(events, 'paradox-snag:0'), 423);
    assert.deepEqual(stallAt, { x: 1610, feet: 398 });
    assert.equal(sol.ticks, 524);
  });

  void it('gives you until 504 to jump before the lamp wakes the step', () => {
    const late = (tj: number): Part => ({
      clones: [STEP!, SWITCH!],
      finalPlayer: [
        { kind: 'waitUntil', tick: 60 },
        { kind: 'runTo', x: 1466, maxTicks: 500 },
        { kind: 'waitUntil', tick: tj },
        { kind: 'jumpTo', x: 1610 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'runTo', x: 1834 },
      ],
    });
    assert.equal(escapes(DAILY_087, late(504)), true);
    const { sol, events } = play(DAILY_087, late(520));
    assert.equal(sol.escaped, false);
    // Purified under you after 30 ticks in the beam: it drops, and so do you.
    assert.equal(firstTick(events, 'clone-purified:0'), 547);
  });

  void it('needs the plate echo recorded after the step', () => {
    // Swapped: the step is recorded with HF-B already lit, replays exactly
    // and dies.
    const { sol, events } = play(DAILY_087, {
      clones: [switchAt(319), { actions: STEP!.actions }],
      finalPlayer: RUNNER,
    });
    assert.equal(sol.escaped, false);
    assert.equal(
      events.some((e) => e.includes('paradox-snag')),
      false
    );
  });

  void it('turns a step that meets the parked static feral', () => {
    // Straight from the spawn, echo 1 walks into the static while it rests
    // at its east end: 60 ticks inside and it breaks.
    const { sol, events } = play(DAILY_087, {
      clones: [
        { actions: [...UP, { kind: 'runTo', x: 1700, maxTicks: 600 }] },
        SWITCH!,
      ],
      finalPlayer: RUNNER,
    });
    assert.equal(sol.escaped, false);
    assert.equal(firstTick(events, 'rift-fracture:fd:0'), 221);
  });

  void it('misses with a plate pressed too early or too late', () => {
    // Too early (before echo 1 enters HF-B): it freezes 33 px under
    // the deck, under the lintel, where you can't stand.
    const early = play(DAILY_087, {
      clones: [STEP!, switchAt(290)],
      finalPlayer: RUNNER,
    });
    assert.deepEqual(early.stallAt, { x: 1544, feet: 274 });
    assert.equal(early.sol.escaped, false);
    for (const route of ['floor', 'catwalk'] as const) {
      for (const tj of [360, 380, 400]) {
        for (const tx of [1530, 1544, 1560]) {
          assert.equal(
            escapes(DAILY_087, {
              clones: [STEP!, switchAt(290)],
              finalPlayer: hop(route, tj, tx, route === 'floor' ? 18 : 4),
            }),
            false,
            `${route} ${tj} ${tx}`
          );
        }
      }
    }
    // Too late (61 after): it falls out of the world before it snags.
    const late = play(DAILY_087, {
      clones: [STEP!, switchAt(355)],
      finalPlayer: RUNNER,
    });
    assert.equal(late.stallAt, null);
    assert.equal(late.sol.escaped, false);
  });

  void it('keeps you from pressing the plate yourself with one echo', () => {
    // You hold the plate long enough to drift the step, climb out and run
    // for the pit. The freeze is purified before you get there; without
    // the lamp the one-echo run escaped (866 ticks).
    const press = (s: number, hold: number, catwalk: boolean): Part => ({
      clones: [STEP!],
      finalPlayer: [
        { kind: 'runTo', x: 114 },
        { kind: 'waitUntil', tick: s },
        { kind: 'runTo', x: 74 },
        { kind: 'wait', ticks: hold },
        { kind: 'jumpTo', x: 130 },
        ...(catwalk ? UP : []),
        { kind: 'runTo', x: 1466, maxTicks: 600 },
        { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 600 },
        { kind: 'jumpTo', x: 1590, holdJumpTicks: catwalk ? 4 : 18 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'runTo', x: 1834 },
      ],
    });
    const dark: LevelDef = { ...DAILY_087, lamps: [] };
    assert.equal(escapes(dark, press(309, 40, true)), true);
    for (const s of [303, 309, 315, 321]) {
      for (const catwalk of [false, true]) {
        assert.equal(
          escapes(DAILY_087, press(s, 40, catwalk)),
          false,
          `${s} ${catwalk}`
        );
      }
    }
  });

  void it('freezes a step under the lintel when the plate is held from the start', () => {
    // Echo 2 stands on the plate from the start: echo 1 drifts from the tick
    // it enters HF-B and freezes just past the lip, 33 px under the deck.
    // Without the lintel you dropped onto it from the catwalk and crossed.
    const parked: Part['clones'] = [
      STEP!,
      {
        actions: [
          { kind: 'runTo', x: 74 },
          { kind: 'wait', ticks: 30 },
        ],
      },
    ];
    const cross = (tj: number, tx: number): Part => ({
      clones: parked,
      finalPlayer: [
        ...UP,
        { kind: 'runTo', x: 1440, maxTicks: 600 },
        { kind: 'waitUntil', tick: tj },
        { kind: 'jumpTo', x: tx, holdJumpTicks: 4, maxTicks: 60 },
        { kind: 'jumpTo', x: 1800, holdJumpTicks: 6, maxTicks: 120 },
        { kind: 'runTo', x: 1834 },
      ],
    });
    const open: LevelDef = {
      ...DAILY_087,
      platforms: DAILY_087.platforms.filter((p) => p.id !== 'hs-lintel'),
    };
    assert.equal(escapes(open, cross(364, 1530)), true);
    for (const tj of [356, 364, 372, 380, 396]) {
      for (const tx of [1530, 1544, 1560]) {
        assert.equal(escapes(DAILY_087, cross(tj, tx)), false, `${tj} ${tx}`);
      }
    }
  });

  void it('has no Resonance Arrows to purify a feral step', () => {
    // With the doc's kit: echo 1 goes feral in the parked static and hunts
    // you along the catwalk; purified at x 1343 it resumes its walk east,
    // off the lip, and snags mid-fall: one echo.
    const fp: WaypointAction[] = [
      ...UP,
      { kind: 'runTo', x: 1440, maxTicks: 600 },
      { kind: 'face', dir: -1 },
      { kind: 'waitUntil', tick: 371 },
      { kind: 'fire', arrow: 'resonance' },
      { kind: 'face', dir: 1 },
      { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 200 },
      { kind: 'runTo', x: 1452, maxTicks: 60 },
      { kind: 'jumpTo', x: 1607, holdJumpTicks: 4, maxTicks: 90 },
      { kind: 'jumpTo', x: 1800, maxTicks: 150 },
      { kind: 'runTo', x: 1834 },
    ];
    const part: Part = {
      clones: [{ actions: [...UP, { kind: 'runTo', x: 1700, maxTicks: 600 }] }],
      finalPlayer: fp,
    };
    const docKit: LevelDef = {
      ...DAILY_087,
      quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
    };
    assert.equal(escapes(docKit, part), true);
    assert.equal(escapes(DAILY_087, part), false);
  });

  void it('bars a jump over the pit from the catwalk', () => {
    for (const start of [1440, 1460, 1470, 1478]) {
      for (const hold of [6, 12, 18]) {
        assert.equal(
          escapes(DAILY_087, {
            clones: [],
            finalPlayer: [
              ...UP,
              { kind: 'runTo', x: start, maxTicks: 600 },
              { kind: 'jumpTo', x: 1900, holdJumpTicks: hold, maxTicks: 200 },
              { kind: 'runTo', x: 1834 },
            ],
          }),
          false,
          `${start} ${hold}`
        );
      }
    }
  });
});
