import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { afterimageFreezes, clonesFrozenAt } from '../shared/bosses';
import { DAILY_049, DAILY_049_SOLUTION } from '../shared/chambers/daily049';
import { leechEchoBiteMarks, LEECH_RING } from '../shared/hourglassLeech';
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
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 49 · Leech's Banquet: no secrets (the doc places no gold). These
 * checks pin the design: both echoes are food at three bites, their lead
 * shots ride through the skip (and the fifth freeze) into the gorges, and
 * you shackle it at the fourth bite. And they keep the routes found in the
 * build closed: you shooting every gorge for two food echoes, short
 * recordings, a still-walking echo, shots in the skipped stretch, shots at
 * its back, and echoes left on the floor.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** The level without the meals rule: anyone's arrow bursts a gorge. */
const anyArcher = (level: LevelDef): LevelDef => ({
  ...level,
  leech: (level.leech ?? []).map((p) =>
    p.banquet ? { ...p, banquet: { ...p.banquet, mealsOnly: false } } : p
  ),
});

const solve = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return {
    sol,
    verified: verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped,
  };
};

/** Replays a solved run; `each` sees the state (and its events) per tick. */
const replay = (
  level: LevelDef,
  part: Part,
  each: (sim: SimulationState) => void = () => {}
): { sim: SimulationState; events: string[] } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    const tick = sim.tick;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${tick}:${e}`);
    each(sim);
  }
  return { sim, events };
};

const ticksOf = (events: string[], re: RegExp): number[] =>
  events.filter((e) => re.test(e)).map((e) => Number(e.split(':')[0]));

const upA: WaypointAction[] = [
  { kind: 'runTo', x: 760 },
  { kind: 'jumpTo', x: 680 },
  { kind: 'jumpTo', x: 600 },
  { kind: 'jumpTo', x: 520 },
  { kind: 'jumpTo', x: 420 },
];
const upB: WaypointAction[] = [
  { kind: 'runTo', x: 1160 },
  { kind: 'jumpTo', x: 1240 },
  { kind: 'jumpTo', x: 1320 },
  { kind: 'jumpTo', x: 1400 },
  { kind: 'jumpTo', x: 1500 },
];
const spotA: WaypointAction[] = [
  ...upA,
  { kind: 'runTo', x: 460 },
  { kind: 'face', dir: 1 },
];
const spotB: WaypointAction[] = [
  ...upB,
  { kind: 'runTo', x: 1460 },
  { kind: 'face', dir: -1 },
];
const loose = (release: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: release - 1 },
  { kind: 'fire' },
];
const until = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

const echoA = (shots: number[], end = 1440): Part['clones'][number] => ({
  roleLabel: 'A',
  actions: [...spotA, ...shots.flatMap(loose), until(end)],
});
const echoB = (shots: number[], end = 1440): Part['clones'][number] => ({
  roleLabel: 'B',
  actions: [...spotB, ...shots.flatMap(loose), until(end)],
});

void describe('Daily 49 · Leech’s Banquet', () => {
  void it('feeds on both echoes thrice; their lead shots take seals 1–3', () => {
    const { sol, verified } = solve(DAILY_049, DAILY_049_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(verified, true);
    const frozenAtSeal: boolean[] = [];
    const afterBite: number[][] = [];
    const { sim, events } = replay(DAILY_049, DAILY_049_SOLUTION, (s) => {
      if (s.events.some((e) => e.startsWith('leech-burst:'))) {
        frozenAtSeal.push(clonesFrozenAt(s.level.boss, s.tick - 1));
      }
      if (s.events.includes('leech-drink:2'))
        afterBite.push([...s.ghostClocks]);
    });
    assert.equal(sim.status, 'escaped');
    // Bites at 540, 1020, 1500 drink both; the fourth finds them spent.
    assert.deepEqual(ticksOf(events, /:leech-drink:2$/), [540, 1020, 1500]);
    assert.deepEqual(ticksOf(events, /:leech-drink:0$/), [1980]);
    // Each bite skips 120 ticks of both recordings (the third to its end).
    assert.deepEqual(afterBite, [
      [511, 511],
      [991, 991],
      [1440, 1440],
    ]);
    assert.deepEqual(
      leechEchoBiteMarks(DAILY_049).slice(0, 3),
      [391, 871, 1411]
    );
    // Seals: echo 1, echo 2, echo 1, each inside its 18-tick gorge.
    const bursts = events.filter((e) => /:leech-burst:/.test(e));
    assert.deepEqual(
      bursts.map((e) => e.split(':').slice(2, 4).join(':')),
      ['0:1', '1:2', '0:3']
    );
    const [s1, s2, s3] = ticksOf(events, /:leech-burst:/);
    assert.ok(s1! >= 570 && s1! < 588, `seal 1 at ${s1}`);
    assert.ok(s2! >= 1050 && s2! < 1068, `seal 2 at ${s2}`);
    assert.ok(s3! >= 1530 && s3! < 1548, `seal 3 at ${s3}`);
    // The third lands while the afterimage holds both echoes (freeze 5).
    assert.deepEqual(frozenAtSeal, [false, false, true]);
    // Every shot was loosed before the bite that opened its gorge.
    const shots = ticksOf(events, /:shot-fired:[01]:/);
    assert.deepEqual(
      shots.map((t) => [540, 1020, 1500].find((b) => b > t)),
      [540, 1020, 1500]
    );
    // You shackle it during the fourth bite; nobody snagged.
    const tied = ticksOf(events, /:leech-shackled:-1$/);
    assert.equal(tied.length, 1);
    assert.ok(tied[0]! >= 1980 && tied[0]! < 2100);
    assert.equal(ticksOf(events, /:paradox-snag:/).length, 0);
  });

  void it('takes only its meals’ arrows, so you can’t shoot for food echoes', () => {
    // Two echoes stand still on the perches' far ends (food); you shoot all
    // three gorges yourself from the firing spots, waiting out each wave on
    // S1, then shackle it.
    const food: Part['clones'] = [
      {
        roleLabel: 'food A',
        actions: [...upA, { kind: 'runTo', x: 380 }, until(1440)],
      },
      {
        roleLabel: 'food B',
        actions: [...upB, { kind: 'runTo', x: 1540 }, until(1440)],
      },
    ];
    const archer: WaypointAction[] = [
      ...spotA,
      ...loose(528),
      { kind: 'jumpTo', x: 520 },
      { kind: 'jumpTo', x: 600 },
      { kind: 'jumpTo', x: 690 },
      until(668),
      { kind: 'runTo', x: 1160 },
      ...upB.slice(1),
      { kind: 'runTo', x: 1460 },
      { kind: 'face', dir: -1 },
      ...loose(1010),
      { kind: 'jumpTo', x: 1400 },
      { kind: 'jumpTo', x: 1320 },
      { kind: 'jumpTo', x: 1230 },
      until(1148),
      { kind: 'runTo', x: 760 },
      ...upA.slice(1),
      { kind: 'runTo', x: 460 },
      { kind: 'face', dir: 1 },
      ...loose(1490),
      { kind: 'jumpTo', x: 520 },
      { kind: 'jumpTo', x: 600 },
      { kind: 'jumpTo', x: 690 },
      until(1640),
      { kind: 'runTo', x: 1180 },
      { kind: 'face', dir: -1 },
      { kind: 'waitForShackle', id: LEECH_RING, until: 'hookable' },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 960, maxTicks: 200 },
    ];
    const part: Part = { clones: food, finalPlayer: archer };
    const { events } = replay(DAILY_049, part);
    assert.equal(ticksOf(events, /:leech-snap:stranger:-1$/).length, 3);
    assert.equal(solve(DAILY_049, part).verified, false);
    // Without the rule your three shots were enough.
    assert.equal(solve(anyArcher(DAILY_049), part).verified, true);
  });

  void it('needs two meals at every bite: two echoes, recording past 23.5 s', () => {
    // One echo: every bite drinks one, and the sac never gorges.
    const one: Part = {
      clones: [echoA([378, 1400])],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const { events } = replay(DAILY_049, one);
    assert.ok(events.includes('540:leech-hungry:1'));
    assert.equal(ticksOf(events, /:leech-gorge:/).length, 0);
    assert.equal(solve(DAILY_049, one).verified, false);
    // Echo 2 stops recording at 1300 (< 1411): the third bite drinks one.
    const short: Part = {
      clones: [echoA([378, 1400]), echoB([860], 1300)],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const cut = replay(DAILY_049, short).events;
    assert.ok(cut.includes('1500:leech-hungry:1'));
    assert.equal(solve(DAILY_049, short).verified, false);
  });

  void it('stalls an echo still walking when the bite skips it ahead', () => {
    // Echo 1 sets off late, so it is still climbing at its clock 391.
    const late: Part = {
      clones: [
        {
          roleLabel: 'late A',
          actions: [until(300), ...spotA, ...loose(1400), until(1440)],
        },
        echoB([860]),
      ],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const { events } = replay(DAILY_049, late);
    const snag = ticksOf(events, /:paradox-snag:0$/);
    assert.equal(snag.length, 1);
    assert.ok(snag[0]! > 540 && snag[0]! < 1020, `snag at ${snag[0]}`);
    // A stalled echo is no food: the second bite drinks one.
    assert.ok(events.includes('1020:leech-hungry:1'));
    assert.equal(solve(DAILY_049, late).verified, false);
  });

  void it('erases a shot recorded inside the skipped stretch', () => {
    // Echo 1's first shot at its clock 450 (inside 391–510) never plays.
    const skipped: Part = {
      clones: [echoA([450, 1400]), echoB([860])],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const { events } = replay(DAILY_049, skipped);
    assert.equal(ticksOf(events, /:shot-fired:0:/).length, 1);
    assert.equal(solve(DAILY_049, skipped).verified, false);
  });

  void it('faces west, east, west: an arrow at its back snaps', () => {
    // Swapped: echo 1 (perch A) takes gorge 2, echo 2 (perch B) gorge 1.
    const swapped: Part = {
      clones: [echoA([860, 1400]), echoB([378])],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const { events } = replay(DAILY_049, swapped);
    assert.ok(events.some((e) => /:leech-snap:back:1$/.test(e)));
    assert.ok(events.some((e) => /:leech-snap:back:0$/.test(e)));
    assert.equal(solve(DAILY_049, swapped).verified, false);
  });

  void it('sands an echo left on the floor at the first wave', () => {
    const floor: Part = {
      clones: [
        {
          roleLabel: 'floor',
          actions: [{ kind: 'runTo', x: 760 }, until(1440)],
        },
        echoB([860]),
      ],
      finalPlayer: DAILY_049_SOLUTION.finalPlayer,
    };
    const { events } = replay(DAILY_049, floor);
    const sanded = ticksOf(events, /:clone-sanded:0$/);
    assert.equal(sanded.length, 1);
    assert.ok(sanded[0]! > 600 && sanded[0]! < 700, `sanded at ${sanded[0]}`);
  });

  void it('offers the ring only at the fourth bite, 220 px from the post', () => {
    const hookable: number[] = [];
    replay(DAILY_049, DAILY_049_SOLUTION, (s) => {
      if (s.shackles?.find((p) => p.id === LEECH_RING)?.hookable) {
        hookable.push(s.tick - 1);
      }
    });
    // Seal 3 lands while bite 3's sucker is still out: no ring until 1980.
    assert.ok(hookable.length > 0);
    assert.ok(
      hookable.every((t) => t >= 1980),
      `first ${hookable[0]}`
    );
    // Chain I (200 px) falls short of it from the post.
    const chainOne: LevelDef = { ...DAILY_049, chain: { tier: 1 } };
    const short = replay(chainOne, DAILY_049_SOLUTION);
    assert.ok(short.events.some((e) => /:chain-short:-1$/.test(e)));
    assert.equal(ticksOf(short.events, /:leech-shackled:/).length, 0);
    assert.equal(solve(chainOne, DAILY_049_SOLUTION).sol.escaped, false);
  });

  void it('freezes echoes on the afterimage’s beat, not the Leech’s', () => {
    const p = DAILY_049.boss!.afterimage!;
    const frozen = (t: number) => afterimageFreezes(p, t);
    assert.deepEqual(
      [0, 89, 90, 329, 330, 389, 390, 630, 1530, 1589, 1590].map(frozen),
      [true, true, false, false, true, true, false, true, true, true, false]
    );
    // The boss placement carries it into the engine's freeze check.
    assert.equal(clonesFrozenAt(DAILY_049.boss, 345), true);
    assert.equal(clonesFrozenAt(DAILY_049.boss, 400), false);
    assert.equal(
      clonesFrozenAt({ ...DAILY_049.boss!, afterimage: undefined }, 345),
      false
    );
  });
});
