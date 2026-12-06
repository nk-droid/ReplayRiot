import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  type InputBitmask,
} from '../shared/api';
import { block, ledge, spawnOn } from '../shared/chambers/build';
import { DAILY_066, DAILY_066_SOLUTION } from '../shared/chambers/daily066';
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
 * daily-066 · Portal Ballistics: no secrets (the doc places no gold). These
 * checks pin the design (the sliding rings lead every shot, the echoes
 * fire the timers late) and keep the cheeses found in the build closed:
 * one echo firing both timers, you firing a timer and walking out, level
 * or floor shots at T4, and bodies riding the rings into the vault.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solve, replay, and log every event as `tick:event`. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  /** Your centre x after each tick. */
  const xs: number[] = [];
  let onK = -1;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    xs[sim.tick] = sim.player.x + ACTOR_WIDTH / 2;
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    if (onK < 0 && sim.player.onGround && sim.player.groundId === 'pb-k') {
      onK = sim.tick;
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { log, verified, onK, xs, sim };
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.slice(0, hit.indexOf(':'))) : -1;
};

/**
 * From centre x standing on `feetY`, a shot (level, or 45° up: drawn 16
 * ticks; `jump`: loosed at the top of a jump) released on tick `release`.
 * Returns what it lit, if anything.
 */
const shotLights = (
  level: LevelDef,
  cx: number,
  feetY: number,
  release: number,
  how: 'level' | 'up' | 'jump'
): string | null => {
  const sim = createInitialSimulation(
    { ...level, spawn: spawnOn(cx - ACTOR_WIDTH / 2, feetY) },
    []
  );
  const draw = how === 'level' ? 1 : 16;
  const jumpAt = how === 'jump' ? release - 26 : Infinity;
  while (sim.tick < release + 90) {
    const t = sim.tick;
    let inp: InputBitmask = INPUT_NONE;
    if (t >= release - draw && t < release) inp |= INPUT_FIRE;
    if (t >= jumpAt && t < jumpAt + 18) inp |= INPUT_JUMP;
    stepSimulation(sim, inp);
    const lit = sim.events.find((e) => e.startsWith('target-lit:'));
    if (lit) return lit.slice('target-lit:'.length);
  }
  return null;
};

/** Release ticks in [from, to] whose shot lights each target. */
const windows = (
  level: LevelDef,
  cx: number,
  feetY: number,
  from: number,
  to: number,
  how: 'level' | 'up' | 'jump',
  step = 1
): Record<string, number[]> => {
  const out: Record<string, number[]> = {};
  for (let r = from; r <= to; r += step) {
    const lit = shotLights(level, cx, feetY, r, how);
    if (lit) (out[lit] ??= []).push(r);
  }
  return out;
};

const span = (ticks: number[] = []): number[] => {
  const runs: number[] = [];
  ticks.forEach((t, i) => {
    if (i === 0 || t !== ticks[i - 1]! + 1) runs.push(t, t);
    else runs[runs.length - 1] = t;
  });
  return runs;
};

/** The doc's 4 s timers. */
const withTimers = (level: LevelDef, ticks: number): LevelDef => ({
  ...level,
  targets: (level.targets ?? []).map((t) => (t.latch ? t : { ...t, ticks })),
});

/** Rings that carry bodies too (the doc's portal rule). */
const carrying: LevelDef = {
  ...DAILY_066,
  portals: (DAILY_066.portals ?? []).map((p) => ({ ...p, arrowsOnly: false })),
};

/** The doc's layout (its Implementation Notes) on the same engine. */
const DOC_LAYOUT: LevelDef = {
  ...DAILY_066,
  spawn: spawnOn(46, 480),
  platforms: [
    block('pb-ceiling', 0, 0, 1160, 40),
    block('floor', 20, 480, 1180),
    ledge('s', 80, 400, 120),
    ledge('w1', 200, 320, 320),
    ledge('h', 260, 250, 80),
    ledge('g', 380, 180, 100),
    ledge('rs1', 880, 400, 80),
    ledge('rs2', 960, 330, 80),
    ledge('rs3', 1040, 260, 80),
    ledge('rs4', 1100, 190, 60),
    block('roof', 1160, 120, 740, 20),
    block('vw', 1200, 140, 40, 340),
    block('ve', 1880, 140, 20, 340),
    block('vf', 1240, 480, 640),
    block('lip1', 1730, 200, 60, 20),
    block('lip2', 1790, 220, 20, 40),
  ],
  portals: [
    {
      id: 'alpha',
      a: { x: 640, y: 300 },
      b: { x: 1290, y: 300 },
      arrowsOnly: true,
    },
    {
      id: 'beta',
      a: { x: 800, y: 160 },
      b: { x: 1460, y: 180 },
      bTrack: {
        path: [
          { x: 1460, y: 180 },
          { x: 1460, y: 420 },
        ],
        speed: 60,
      },
      arrowsOnly: true,
    },
    {
      id: 'gamma',
      a: { x: 500, y: 100 },
      b: { x: 1560, y: 440 },
      aTrack: {
        path: [
          { x: 500, y: 100 },
          { x: 900, y: 100 },
        ],
        speed: 80,
      },
      arrowsOnly: true,
    },
  ],
  targets: [
    { id: 't1', x: 1760, y: 300, ticks: 240, latch: true },
    { id: 't2', x: 1860, y: 200, ticks: 240 },
    { id: 't3', x: 1860, y: 420, ticks: 240, latch: true },
    { id: 't4', x: 1760, y: 240, ticks: 240 },
  ],
  exit: { ...DAILY_066.exit, x: 1560, y: 120 },
};

/** Up the west climb to G's east end (x 246). */
const toG: WaypointAction[] = [
  { kind: 'jumpTo', x: 160 },
  { kind: 'jumpTo', x: 230 },
  { kind: 'runTo', x: 165 },
  { kind: 'jumpTo', x: 100 },
  { kind: 'jumpTo', x: 200 },
  { kind: 'runTo', x: 246 },
];

/** Along the floor, two stair steps up, and back west onto K. */
const toK: WaypointAction[] = [
  { kind: 'runTo', x: 940 },
  { kind: 'jumpTo', x: 985 },
  { kind: 'jumpTo', x: 1030 },
  { kind: 'jumpTo', x: 930 },
];

/** From K's east end, the quick way out: jump to the top step, the roof. */
const kToExit: WaypointAction[] = [
  { kind: 'runTo', x: 928 },
  { kind: 'jumpTo', x: 1110 },
  { kind: 'jumpTo', x: 1200 },
  { kind: 'runTo', x: 1840 },
];

void describe('Daily 66 · Portal Ballistics', () => {
  void it('plays as designed: latches early, timers late through sliding rings', () => {
    const { log, verified, sim } = play(DAILY_066, DAILY_066_SOLUTION);
    assert.equal(verified, true);
    assert.equal(sim.status, 'escaped');
    // You: T3 through β at βb's first bottom turn, T1 through α.
    assert.equal(tickOf(log, 'portal-pass:beta:a:shot'), 234);
    assert.equal(tickOf(log, 'target-lit:t3'), 272);
    assert.equal(tickOf(log, 'portal-pass:alpha:a:shot'), 255);
    assert.equal(tickOf(log, 'target-lit:t1'), 300);
    // Echo 2's T2 through β near the top turn, echo 1's T4 through γ.
    assert.equal(tickOf(log, 'shot-fired:1:stun:0'), 922);
    assert.equal(tickOf(log, 'target-lit:t2'), 991);
    assert.equal(tickOf(log, 'shot-fired:0:stun:45'), 971);
    assert.equal(tickOf(log, 'portal-pass:gamma:a:shot'), 986);
    assert.equal(tickOf(log, 'target-lit:t4'), 1014);
    assert.equal(tickOf(log, 'level-escaped'), 1014);
    assert.ok(!log.some((e) => e.includes('target-out')));
  });

  void it('leads βb: one level shot from G lights T3, T1 or T2 by when it flies', () => {
    // A full 8 s round of βb, from G's east end (x 246).
    const w = windows(DAILY_066, 246, 180, 0, 480, 'level');
    assert.deepEqual(span(w.t3), [188, 229]);
    assert.deepEqual(span(w.t1), [68, 107, 310, 349]);
    assert.deepEqual(span(w.t2), [1, 7, 410, 480]);
    // Level arrows never reach T4: its lintel takes them.
    assert.equal(w.t4, undefined);
    // From G's west end the range runs out in the vault, short of T2/T3.
    const back = windows(DAILY_066, 150, 180, 0, 480, 'level');
    assert.deepEqual(Object.keys(back), ['t1']);
  });

  void it('counts α range through the ring, and βb can steal its arrow', () => {
    // βb is clear of y 300 when a shot loosed at 250 gets there.
    assert.equal(shotLights(DAILY_066, 200, 320, 250, 'level'), 't1');
    assert.equal(shotLights(DAILY_066, 160, 320, 250, 'level'), null);
    // Loosed at 79, it meets βb on its way down and comes back out of βa.
    const { log } = play(DAILY_066, {
      clones: [],
      finalPlayer: [
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 226 },
        { kind: 'waitUntil', tick: 78 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 90 },
      ],
    });
    assert.ok(tickOf(log, 'portal-pass:beta:b:shot') > 0);
    assert.equal(tickOf(log, 'target-lit:t1'), -1);
  });

  void it('lights T4 only from balcony K: its slab shades the floor', () => {
    // From K, 45° shots meet γa on two windows a round (4 s).
    const k = windows(DAILY_066, 760, 250, 880, 1000, 'up');
    assert.deepEqual(span(k.t4), [904, 930, 962, 979]);
    // Jump-shots from the floor under K's west half, over a whole round.
    const noSlab: LevelDef = {
      ...DAILY_066,
      platforms: DAILY_066.platforms.filter((p) => p.id !== 'pb-k'),
    };
    let lit = 0;
    for (const x of [600, 640, 680, 720, 760]) {
      const hit = windows(DAILY_066, x, 480, 400, 640, 'jump', 3);
      assert.equal(hit.t4, undefined, `floor x ${x}`);
      lit += windows(noSlab, x, 480, 400, 640, 'jump', 3).t4?.length ?? 0;
    }
    assert.ok(lit > 0, 'without the slab, floor jump-shots light T4');
  });

  void it('keeps both timers from one echo', () => {
    // An echo leaving G as it looses T2 (at the window's end) stands on K
    // only after T2 is dark.
    const { log, onK } = play(DAILY_066, {
      clones: [],
      finalPlayer: [
        ...toG,
        { kind: 'waitUntil', tick: 966 },
        { kind: 'fire' },
        ...toK,
      ],
    });
    const out = tickOf(log, 'target-out:t2');
    assert.ok(out > 0 && onK > out + 20, `on K ${onK}, T2 dark ${out}`);
    // On the doc's layout one echo on G lit T4 and T2 with two level shots
    // 35 ticks apart (its lips let a β arrow into T4), and you walked out.
    const docG: WaypointAction[] = [
      { kind: 'jumpTo', x: 140 },
      { kind: 'jumpTo', x: 240 },
      { kind: 'jumpTo', x: 300 },
      { kind: 'jumpTo', x: 430 },
      { kind: 'runTo', x: 466 },
    ];
    const doc = play(DOC_LAYOUT, {
      clones: [
        {
          actions: [
            ...docG,
            { kind: 'waitUntil', tick: 879 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 914 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        ...docG,
        { kind: 'waitUntil', tick: 220 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 320 },
        { kind: 'fire' },
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 920 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'jumpTo', x: 1080 },
        { kind: 'jumpTo', x: 1130 },
        { kind: 'jumpTo', x: 1200 },
        { kind: 'runTo', x: 1560 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.equal(doc.verified, true);
    assert.equal(tickOf(doc.log, 'target-lit:t4'), 942);
    assert.equal(tickOf(doc.log, 'level-escaped'), 987);
  });

  void it('burns the timers too fast for you to fire one and walk out', () => {
    // One echo latches T3 and T1 from G and fires T2 late; you loose T4
    // from K and make for the exit.
    const part: Part = {
      clones: [
        {
          actions: [
            ...toG,
            { kind: 'waitUntil', tick: 201 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 329 },
            { kind: 'fire' },
            { kind: 'waitUntil', tick: 1439 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 90 },
          ],
        },
      ],
      finalPlayer: [
        ...toK,
        { kind: 'runTo', x: 860 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1274 },
        { kind: 'fire', up: true },
        ...kToExit,
        { kind: 'wait', ticks: 200 },
      ],
    };
    const mine = play(DAILY_066, part);
    assert.equal(mine.verified, false);
    assert.equal(tickOf(mine.log, 'target-lit:t4'), 1334);
    assert.equal(tickOf(mine.log, 'target-out:t4'), 1453);
    // With the doc's 4 s timers it worked.
    const doc = play(withTimers(DAILY_066, 240), part);
    assert.equal(doc.verified, true);
    assert.equal(tickOf(doc.log, 'level-escaped'), 1548);
    // T2 from G is further still: dark before you are off the gallery floor.
    const t2 = play(DAILY_066, {
      clones: [],
      finalPlayer: [
        ...toG,
        { kind: 'waitUntil', tick: 966 },
        { kind: 'fire' },
        { kind: 'runTo', x: 950 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const out = tickOf(t2.log, 'target-out:t2');
    assert.equal(out, 1156);
    assert.ok(t2.xs[out]! < 1000, `at x ${t2.xs[out]}`);
  });

  void it('carries arrows only: nobody hops into the vault', () => {
    // A short hop off W1's east end into αa, then a jump-shot at T4.
    const hop: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'walk', dir: 1, ticks: 10 },
        { kind: 'jumpTo', x: 1400, holdJumpTicks: 2, maxTicks: 40 },
        { kind: 'runTo', x: 1570 },
        { kind: 'face', dir: 1 },
        { kind: 'jumpTo', x: 1570, maxTicks: 10 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const rode = play(carrying, hop);
    assert.equal(tickOf(rode.log, 'portal-pass:alpha:a:p'), 116);
    assert.equal(tickOf(rode.log, 'target-lit:t4'), 242);
    const kept = play(DAILY_066, hop);
    assert.ok(!kept.log.some((e) => e.includes('portal-pass:alpha:a:p')));
    assert.equal(tickOf(kept.log, 'target-lit:t4'), -1);
  });
});
