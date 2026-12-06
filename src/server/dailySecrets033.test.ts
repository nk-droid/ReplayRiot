import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_033, DAILY_033_SOLUTION } from '../shared/chambers/daily033';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-033 · Snag Surgeon: no secrets (the doc places no gold). These
 * checks pin the design instead: each echo seizes behind a crate a newer
 * actor wedged, is freed by its lamp and seizes again where its recording
 * turned back; the lamp's timing and the recording's turn both matter; and
 * the cheese found in the build stays closed (echoes simply standing on
 * plain plates between slams).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** The doc's plates: anyone weighs them. */
const plainPlates = (level: LevelDef): LevelDef => ({
  ...level,
  switches: level.switches.map((sw) => ({ ...sw, stoneOnly: false })),
});

/** Every seize and release in the scripted final run, in order. */
const story = (part: Part) => {
  const sol = solveLevelWithScript(DAILY_033, part);
  const sim = createInitialSimulation(DAILY_033, sol.ghostRuns);
  const out: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      const f = /^clone-fractured:(\d):stall$/.exec(e);
      if (f) {
        const g = sim.ghosts[Number(f[1])]!;
        const cx = Math.round(g.x + ACTOR_WIDTH / 2);
        out.push(`${sim.tick} seize ${f[1]} @${cx}`);
      }
      const p = /^clone-purified:(\d)$/.exec(e);
      if (p) out.push(`${sim.tick} freed ${p[1]}`);
      if (/^clone-crushed:/.test(e)) out.push(`${sim.tick} ${e}`);
    }
  }
  return { out, status: sim.status, tick: sim.tick };
};

/** The solution with one echo's turn-back tick moved. */
const turnAt = (clone: number, tick: number): Part => ({
  ...DAILY_033_SOLUTION,
  clones: DAILY_033_SOLUTION.clones.map((c, k) => {
    if (k !== clone) return c;
    // The last waitUntil in each echo's script is its turn back.
    const last = c.actions.map((a) => a.kind).lastIndexOf('waitUntil');
    const turn: WaypointAction = { kind: 'waitUntil', tick };
    return {
      ...c,
      actions: c.actions.map((a, i) => (i === last ? turn : a)),
    };
  }),
});

const up = (id: string): WaypointAction[] => [
  { kind: 'waitForCrusher', id, phase: 'slam' },
  { kind: 'waitForCrusher', id, phase: 'up' },
];
const hopC1: WaypointAction[] = [
  { kind: 'runTo', x: 100 },
  { kind: 'jumpTo', x: 240 },
];

/**
 * No crates, snags or lamps: echo 1 stands on P1 then P3 and echo 2 on P2
 * then P4, each between slams, while you walk the gallery gate by gate.
 */
const standers: Part = {
  clones: [
    {
      actions: [
        ...hopC1,
        { kind: 'waitUntil', tick: 880 },
        ...up('k1'),
        { kind: 'runTo', x: 380 },
        { kind: 'waitUntil', tick: 960 },
        { kind: 'runTo', x: 280 },
        { kind: 'waitUntil', tick: 1015 },
        { kind: 'runTo', x: 230 },
        { kind: 'wait', ticks: 200 },
      ],
    },
    {
      actions: [
        ...hopC1,
        ...up('k1'),
        { kind: 'runTo', x: 560 },
        { kind: 'runTo', x: 900 },
        { kind: 'jumpTo', x: 1040 },
        { kind: 'waitUntil', tick: 690 },
        ...up('k2'),
        { kind: 'runTo', x: 1180 },
        { kind: 'waitUntil', tick: 780 },
        { kind: 'runTo', x: 1080 },
        { kind: 'waitUntil', tick: 830 },
        { kind: 'runTo', x: 1030 },
        { kind: 'wait', ticks: 200 },
      ],
    },
  ],
  finalPlayer: [
    ...hopC1,
    ...up('k1'),
    { kind: 'runTo', x: 560 },
    { kind: 'runTo', x: 900 },
    { kind: 'jumpTo', x: 1040 },
    ...up('k2'),
    { kind: 'runTo', x: 1340 },
    { kind: 'runTo', x: 1640, maxTicks: 200 },
    { kind: 'runTo', x: 1560, maxTicks: 100 },
    { kind: 'waitForSwitch', switchId: 'p2', maxTicks: 400 },
    { kind: 'runTo', x: 1330 },
    { kind: 'waitForSwitch', switchId: 'p4', maxTicks: 400 },
    { kind: 'runTo', x: 1130 },
    { kind: 'waitForSwitch', switchId: 'p1', maxTicks: 400 },
    { kind: 'runTo', x: 890 },
    { kind: 'waitForSwitch', switchId: 'p3', maxTicks: 400 },
    { kind: 'runTo', x: 720, maxTicks: 200 },
  ],
};

void describe('Daily 33 · Snag Surgeon', () => {
  void it('seizes each echo behind its crate, then again where its recording turned back', () => {
    const { out, status, tick } = story(DAILY_033_SOLUTION);
    assert.equal(status, 'escaped');
    assert.equal(tick, 1184);
    assert.deepEqual(out, [
      // On P1 (360–400) behind C1, on P2 (1160–1200) behind C2.
      '569 seize 0 @386',
      '829 seize 1 @1186',
      // LP2: freed, it walks back 100 px onto P4 (1060–1100).
      '891 freed 1',
      '950 seize 1 @1088',
      // LP1 as K3 slams: freed, back onto P3 (260–300) before the next.
      '1065 freed 0',
      '1124 seize 0 @288',
    ]);
  });

  void it('takes only stone on the plates, so echoes standing on them do nothing', () => {
    assert.equal(verified(DAILY_033, standers), false);
    // On the doc's plain plates the two standers were enough.
    assert.equal(verified(plainPlates(DAILY_033), standers), true);
  });

  void it('flattens echo 1 if LP1 frees it too close to K3’s next slam', () => {
    const fp = DAILY_033_SOLUTION.finalPlayer;
    const at = fp.findIndex(
      (a) => a.kind === 'waitForCrusher' && a.id === 'k3'
    );
    const early: Part = {
      ...DAILY_033_SOLUTION,
      finalPlayer: [
        ...fp.slice(0, at),
        { kind: 'waitUntil', tick: 1100 },
        ...fp.slice(at + 2),
      ],
    };
    assert.equal(verified(DAILY_033, early), false);
    assert.ok(story(early).out.some((e) => e.includes('clone-crushed:0')));
  });

  void it('needs the turn back recorded after the seize, and soon after', () => {
    // Turned back before it seized: it seizes short of P1, Ga stays shut.
    assert.equal(verified(DAILY_033, turnAt(0, 550)), false);
    // Turned back too late: freed, it can't reach P3 before it seizes.
    assert.equal(verified(DAILY_033, turnAt(0, 620)), false);
    assert.equal(verified(DAILY_033, turnAt(1, 810)), false);
    assert.equal(verified(DAILY_033, turnAt(1, 880)), false);
    // Anywhere in between works (about 0.7 s each).
    for (const t of [565, 605]) assert.ok(verified(DAILY_033, turnAt(0, t)));
    for (const t of [825, 865]) assert.ok(verified(DAILY_033, turnAt(1, t)));
  });
});
