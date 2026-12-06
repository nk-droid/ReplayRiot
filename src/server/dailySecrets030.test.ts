import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_030, DAILY_030_SOLUTION } from '../shared/chambers/daily030';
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
 * daily-030 · Metronome: no secrets (the doc places no gold). These checks
 * pin the design instead: both metronomes are Loop echoes pacing their loop
 * plates with zero drift, and the cheese routes found in the build stay
 * closed (two clean echoes timing their steps, one echo walking P2 then P3,
 * two echoes shorting L2 and L3).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** The doc's plates: anyone weighs them. */
const plainPlates = (level: LevelDef): LevelDef => ({
  ...level,
  switches: level.switches.map((sw) => ({ ...sw, loopOnly: false })),
});

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** Cross the hall on the beat and climb to the balcony. */
const up: WaypointAction[] = [
  { kind: 'runTo', x: 270 },
  { kind: 'waitForLaser', laserId: 'l0a', on: true },
  { kind: 'waitForLaser', laserId: 'l0a', on: false },
  { kind: 'runTo', x: 820 },
  { kind: 'jumpTo', x: 905 },
  { kind: 'jumpTo', x: 940 },
  { kind: 'jumpTo', x: 985 },
];

/** You wait in the corridor's pockets for each plate to change. */
const patientRunner: WaypointAction[] = [
  { kind: 'wait', ticks: 100 },
  { kind: 'runTo', x: 270 },
  { kind: 'waitUntil', tick: 240 },
  { kind: 'runTo', x: 1180 },
  { kind: 'waitForLaser', laserId: 'l1', on: true },
  { kind: 'waitForLaser', laserId: 'l1', on: false },
  { kind: 'runTo', x: 1290 },
  { kind: 'waitForLaser', laserId: 'l2', on: false, maxTicks: 400 },
  { kind: 'runTo', x: 1480 },
  { kind: 'runTo', x: 1640 },
  { kind: 'waitForLaser', laserId: 'l3', on: false },
  { kind: 'runTo', x: 1860, maxTicks: 300 },
];

/** One echo holds P2 while you cross L2, then walks to P3 and stays. */
const oneEcho: Part = {
  clones: [
    {
      roleLabel: 'P2, then P3',
      actions: [
        ...up,
        { kind: 'runTo', x: 1140 },
        { kind: 'waitUntil', tick: 590 },
        { kind: 'runTo', x: 1220 },
        { kind: 'waitUntil', tick: 640 },
        { kind: 'runTo', x: 1615 },
        { kind: 'wait', ticks: 10 },
      ],
    },
  ],
  finalPlayer: patientRunner,
};

void describe('Daily 30 · Metronome', () => {
  void it('turns both echoes into drift-free Loop metronomes', () => {
    const sol = solveLevelWithScript(DAILY_030, DAILY_030_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    const sim = createInitialSimulation(DAILY_030, sol.ghostRuns);
    const presses: Record<string, number[]> = { p2: [], p3: [] };
    const fractured: number[] = [];
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) {
        const m = /^switch-on:(p[23])$/.exec(e);
        if (m) presses[m[1]!]!.push(sim.tick);
        const f = /^clone-fractured:(\d):loop$/.exec(e);
        if (f) fractured[Number(f[1])] = sim.tick;
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'loop'],
        [true, 'loop'],
      ]
    );
    assert.deepEqual(fractured, [565, 675]);
    // Only the loops weigh the plates: each goes down every 120 ticks.
    const a = presses.p2!;
    const b = presses.p3!;
    assert.ok(a[0]! > fractured[0]! && b[0]! > fractured[1]!);
    assert.deepEqual(a, [a[0]!, a[0]! + 120, a[0]! + 240]);
    assert.deepEqual(b, [b[0]!, b[0]! + 120]);
  });

  void it('ignores clean echoes on the plates, so plain timing fails', () => {
    // A steps onto P2 once after you pass G2; B stands on P3, steps off for
    // G3 and back on for L3. You wait in the corridor's pockets.
    const plain: Part = {
      clones: [
        {
          roleLabel: 'A: onto P2 once',
          actions: [
            ...up,
            { kind: 'runTo', x: 1140 },
            { kind: 'waitUntil', tick: 590 },
            { kind: 'runTo', x: 1220 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'B: on P3, off for G3, on for L3',
          actions: [
            ...up,
            { kind: 'runTo', x: 1615 },
            { kind: 'waitUntil', tick: 640 },
            { kind: 'runTo', x: 1573 },
            { kind: 'waitUntil', tick: 690 },
            { kind: 'runTo', x: 1615 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 100 },
        { kind: 'runTo', x: 270 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'runTo', x: 1180 },
        { kind: 'waitForLaser', laserId: 'l1', on: true },
        { kind: 'waitForLaser', laserId: 'l1', on: false },
        { kind: 'runTo', x: 1290 },
        { kind: 'waitForLaser', laserId: 'l2', on: false },
        { kind: 'runTo', x: 1440 },
        { kind: 'waitUntil', tick: 645 },
        { kind: 'runTo', x: 1600 },
        { kind: 'waitForLaser', laserId: 'l3', on: false },
        { kind: 'runTo', x: 1860, maxTicks: 300 },
      ],
    };
    assert.equal(verified(DAILY_030, plain), false);
    // On the doc's plain plates the same two clean echoes were enough.
    assert.equal(verified(plainPlates(DAILY_030), plain), true);
  });

  void it('needs both plates down at once for the middle beam', () => {
    assert.equal(verified(DAILY_030, oneEcho), false);
    // With the doc's plates and wiring (L2 on P2 alone) it was enough.
    const docWiring: LevelDef = {
      ...plainPlates(DAILY_030),
      lasers: DAILY_030.lasers.map((l) =>
        l.id === 'l2' ? { ...l, controlledBySwitchIds: ['p2'] } : l
      ),
    };
    assert.equal(verified(docWiring, oneEcho), true);
  });

  void it('keeps echoes out of the corridor, so none can short a beam', () => {
    const toL1: WaypointAction[] = [
      { kind: 'runTo', x: 270 },
      { kind: 'waitForLaser', laserId: 'l0a', on: true },
      { kind: 'waitForLaser', laserId: 'l0a', on: false },
      { kind: 'runTo', x: 1180 },
      { kind: 'waitForLaser', laserId: 'l1', on: true },
      { kind: 'waitForLaser', laserId: 'l1', on: false },
    ];
    const shorts: Part = {
      clones: [
        {
          roleLabel: 'short L2',
          actions: [...toL1, { kind: 'runTo', x: 1400, maxTicks: 60 }],
        },
        {
          roleLabel: 'short L3',
          actions: [...toL1, { kind: 'runTo', x: 1800, maxTicks: 200 }],
        },
      ],
      finalPlayer: [...toL1, { kind: 'runTo', x: 1860, maxTicks: 300 }],
    };
    assert.equal(verified(DAILY_030, shorts), false);
    const open: LevelDef = {
      ...DAILY_030,
      platforms: DAILY_030.platforms.filter((p) => p.id !== 'mt-mouth'),
    };
    assert.equal(verified(open, shorts), true);
  });
});
