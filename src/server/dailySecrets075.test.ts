import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { heldChain } from '../shared/chain';
import { DAILY_075, DAILY_075_SOLUTION } from '../shared/chambers/daily075';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-075 · Updraft Archery: no secrets (the doc places no gold). These
 * checks pin the design instead: two kites at the altitude their marks
 * promise and one free flight, all four bullseyes ringing at the door, and
 * the routes found in the build stay closed (you firing T4 yourself, one
 * echo flying T4 and walking back for T2, T4 from a tether or the roof,
 * T2 by you, T2 fired too early, anchors anywhere but PK). One more shows
 * why the loft and not now glass: you record your echoes yourself.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** The doc's open V2: no loft over it. */
const OPEN: LevelDef = {
  ...DAILY_075,
  platforms: DAILY_075.platforms.filter((p) => !p.id.startsWith('ua-loft')),
};

/** Solves a part and replays it, keeping the events that match. */
const replay = (
  level: LevelDef,
  part: Part,
  keep: RegExp,
  onStep?: (sim: SimulationState) => void
): { sim: SimulationState; log: string[]; verified: boolean } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) if (keep.test(e)) log.push(`${sim.tick} ${e}`);
    onStep?.(sim);
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, log, verified };
};

const verified = (level: LevelDef, part: Part): boolean => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** Chest (and hand) height of an actor. */
const chest = (a: { y: number }): number => a.y + ACTOR_HEIGHT / 2;

/** Hook RG1 from the mark at x and kite up V1 until taut. */
const kiteV1 = (x: number, at: number): WaypointAction[] => [
  { kind: 'runTo', x, maxTicks: 600 },
  { kind: 'waitUntil', tick: at },
  { kind: 'chain', action: 'fire' },
  { kind: 'runTo', x: 400, maxTicks: 120 },
  { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
  { kind: 'wait', ticks: 10 },
];

/** T1 from the 160 kite, then let go and walk to the 240 mark by V2. */
const t1ThenEast = (at: number): WaypointAction[] => [
  ...kiteV1(240, at),
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'chain', action: 'release' },
];

/** Anchor PK at `at` from the 240 mark, kite to S2a, T3, then the door. */
const t3AndDoor = (at: number): WaypointAction[] => [
  { kind: 'runTo', x: 1170, maxTicks: 300 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: at },
  { kind: 'fire', arrow: 'anchor' },
  { kind: 'wait', ticks: 24 },
  { kind: 'chain', action: 'fire' },
  { kind: 'runTo', x: 1420, maxTicks: 120 },
  { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
  { kind: 'wait', ticks: 10 },
  { kind: 'face', dir: -1 },
  { kind: 'fire' },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 1860, maxTicks: 300 },
];

/** Free flight up V2's west edge, a level shot through S2b on the way. */
const flyT4: WaypointAction[] = [
  { kind: 'runTo', x: 1330, maxTicks: 600 },
  { kind: 'rideVent', x: 1366, feetY: 105 },
  { kind: 'face', dir: -1 },
  { kind: 'fire' },
];

/** The T2 echo: kites from the 320 mark and fires at `fireAt`. */
const t2Echo = (fireAt: number, hookAt = 90): Part['clones'][number] => ({
  roleLabel: 'T2',
  actions: [
    ...kiteV1(80, hookAt),
    { kind: 'waitUntil', tick: fireAt },
    { kind: 'face', dir: 1 },
    { kind: 'fire' },
  ],
});

void describe('Daily 75 · Updraft Archery', () => {
  void it('kites twice, flies once, and reaches the door with all four ringing', () => {
    // Each Stun shot's height: two kites (300, 140), the free flight (in
    // S2b's band), the V2 kite (in S2a's band).
    const heights: number[] = [];
    const {
      sim,
      log,
      verified: ok,
    } = replay(
      DAILY_075,
      DAILY_075_SOLUTION,
      /^(chain-hooked|shot-fired|target-lit|anchor-embedded|level-escaped)/,
      (s) => {
        for (const e of s.events) {
          const m = /^shot-fired:(-?\d):stun/.exec(e);
          if (!m) continue;
          const who = Number(m[1]);
          heights.push(Math.round(chest(who < 0 ? s.player : s.ghosts[who]!)));
        }
      }
    );
    assert.deepEqual(heights, [300, 73, 140, 219]);
    assert.equal(sim.status, 'escaped');
    assert.equal(ok, true);
    assert.deepEqual(log, [
      '101 chain-hooked:-1:ring:rg1',
      '109 chain-hooked:1:ring:rg1',
      '234 shot-fired:-1:stun:0',
      '283 target-lit:t1',
      '448 shot-fired:0:stun:0',
      '476 shot-fired:-1:anchor:0',
      '487 target-lit:t4',
      '500 anchor-embedded:anchor-1:-1:1410:461:panel:pk',
      '514 chain-hooked:-1:ring:anchor-1',
      '563 shot-fired:1:stun:0',
      '612 target-lit:t2',
      '655 shot-fired:-1:stun:0',
      '694 target-lit:t3',
      '763 level-escaped',
    ]);
    // Both timers still ring at the door; echo 1 is up in the loft for good.
    assert.ok(sim.targetsLit.t2! > 0 && sim.targetsLit.t3! > 0);
    const loft = sim.ghosts[0]!;
    assert.ok(loft.alive && loft.y + ACTOR_HEIGHT < 140, 'echo 1 in the loft');
    assert.ok(sim.ghosts.every((g) => g.strain === 'none'));
  });

  void it('hangs a kite exactly as high over the ring as you stood from it', () => {
    // From each mark (centre x), RG1 at (400, 460): hand y = 460 − (400 − x).
    for (const x of [80, 160, 240, 320]) {
      const sol = solveLevelWithScript(DAILY_075, {
        clones: [],
        finalPlayer: [...kiteV1(x, 0), { kind: 'wait', ticks: 60 }],
      });
      const sim = createInitialSimulation(DAILY_075, []);
      let stood = 0;
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        if (sim.events.some((e) => e.startsWith('chain-hooked'))) {
          stood = sim.player.x + 14;
        }
      }
      const L = 400 - stood;
      assert.ok(Math.abs(chest(sim.player) - (460 - L)) < 1, `mark ${x}`);
      assert.ok(Math.abs(sim.player.x + 14 - 400) < 2, 'right over the ring');
    }
  });

  void it('keeps T4 an echo’s job: fired by you, you stay in the loft', () => {
    // One echo kites T2 late; you latch T1, fly V2 for T4, drop out of the
    // column and kite T3.
    const runnerT4: Part = {
      clones: [t2Echo(903, 30)],
      finalPlayer: [...t1ThenEast(140), ...flyT4, ...t3AndDoor(780)],
    };
    const { sim, log } = replay(DAILY_075, runnerT4, /^target-lit/);
    assert.equal(sim.status, 'running');
    assert.ok(
      log.some((e) => e.endsWith('t4')),
      'T4 latched'
    );
    assert.ok(sim.player.y + ACTOR_HEIGHT < 140, 'but you are up in the loft');
    // Over the doc's open column one echo was enough.
    assert.equal(verified(OPEN, runnerT4), true);
  });

  void it('keeps the T2 echo off T4: from the loft it never walks back to V1', () => {
    // The only echo flies T4 first, walks back and kites T2 from the east
    // side of RG1 (320 px east of it); you do T1 and T3.
    const echoBoth: Part = {
      clones: [
        {
          roleLabel: 'T4, then T2',
          actions: [
            ...flyT4,
            { kind: 'runTo', x: 720, maxTicks: 600 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'runTo', x: 400, maxTicks: 120 },
            { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
            { kind: 'waitUntil', tick: 1000 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
          ],
        },
      ],
      finalPlayer: [...t1ThenEast(40), ...t3AndDoor(880)],
    };
    assert.equal(verified(DAILY_075, echoBoth), false);
    assert.equal(verified(OPEN, echoBoth), true);
  });

  void it('needs the loft, not now glass: you record every echo yourself', () => {
    // Now glass over V2 (it holds only you) instead of the loft: echo 1's
    // recording is held under it, the echo flies on past it, drifts off its
    // path and snags into Stall before it ever fires.
    const nowGlass: LevelDef = {
      ...OPEN,
      platforms: [
        ...OPEN.platforms,
        {
          id: 'pane',
          x: 1360,
          y: 140,
          width: 120,
          height: 20,
          style: 'stone',
          solidFor: 'runner',
        },
      ],
    };
    const { sim, log } = replay(
      nowGlass,
      DAILY_075_SOLUTION,
      /^(clone-fractured|target-lit)/
    );
    assert.ok(log.some((e) => e.endsWith('clone-fractured:0:stall')));
    assert.equal(sim.targetsLit.t4, 0);
    assert.notEqual(sim.status, 'escaped');
  });

  void it('reaches S2b from no tether and not from the roof', () => {
    // A long kite: an anchor in PK's east face, hooked from ~350 px east of
    // it. Your chest hangs L over the ring (y 461): Chain III's 360 px stop
    // at y 101, under the slit (y 64–88).
    const tether = replay(
      DAILY_075,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 1790, maxTicks: 600 },
          { kind: 'face', dir: -1 },
          { kind: 'fire', arrow: 'anchor' },
          { kind: 'wait', ticks: 40 },
          { kind: 'chain', action: 'fire' },
          { kind: 'runTo', x: 1440, maxTicks: 120 },
          { kind: 'waitForChain', until: 'taut', maxTicks: 200 },
          { kind: 'wait', ticks: 10 },
          { kind: 'face', dir: -1 },
          { kind: 'fire' },
          { kind: 'wait', ticks: 60 },
        ],
      },
      /^(chain-hooked|target-lit|arrow-snap)/
    );
    assert.ok(
      tether.log.some((e) => e.includes('chain-hooked:-1:ring:anchor'))
    );
    const L = heldChain(tether.sim, tether.sim.player)!.length;
    assert.ok(L > 350 && L <= 360);
    assert.ok(Math.abs(chest(tether.sim.player) - (461 - L)) < 1);
    const snap = tether.log.find((e) => e.includes('arrow-snap'))!;
    assert.match(snap, / arrow-snap:11\d\d:1\d\d$/);
    assert.equal(tether.sim.targetsLit.t4, 0);
    // Pinned under the roof your chest is at y 59, over it.
    const roof = replay(
      DAILY_075,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 1330, maxTicks: 600 },
          { kind: 'rideVent', x: 1420, maxTicks: 200 },
          { kind: 'wait', ticks: 30 },
          { kind: 'face', dir: -1 },
          { kind: 'fire' },
          { kind: 'wait', ticks: 60 },
        ],
      },
      /^(target-lit|arrow-snap)/
    );
    assert.equal(chest(roof.sim.player), 59);
    assert.equal(roof.log.length, 1);
    assert.match(roof.log[0]!, / arrow-snap:11\d\d:59$/);
  });

  void it('keeps T2 an echo’s job: fired by you, it is dark at the door', () => {
    // The quickest T2 there is: free flight up V1's east edge, out of the
    // column and straight for the door (a door wanting T2 alone).
    const onlyT2: LevelDef = {
      ...DAILY_075,
      exit: { ...DAILY_075.exit, requiredSwitchIds: ['t2'] },
    };
    const { sim, log } = replay(
      onlyT2,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 330 },
          { kind: 'rideVent', x: 455, feetY: 170 },
          { kind: 'face', dir: 1 },
          { kind: 'fire' },
          { kind: 'runTo', x: 1860, maxTicks: 600 },
          { kind: 'wait', ticks: 30 },
        ],
      },
      /^target-lit/
    );
    assert.equal(log.length, 1, 'T2 lit');
    assert.equal(sim.status, 'running', 'but dark before you get there');
    assert.ok(Math.abs(sim.player.x + 14 - 1860) <= 32);
  });

  void it('needs T2 fired late: early, it goes dark before you reach the door', () => {
    const early: Part = {
      clones: [DAILY_075_SOLUTION.clones[0]!, t2Echo(400)],
      finalPlayer: DAILY_075_SOLUTION.finalPlayer,
    };
    assert.equal(verified(DAILY_075, early), false);
    assert.equal(verified(DAILY_075, DAILY_075_SOLUTION), true);
  });

  void it('takes an Anchor Arrow only in PK: iron and the glass roof snap it', () => {
    /** Two 45° Anchor Arrows from the floor at x (facing dir) each. */
    const shots = (
      a: [number, -1 | 1],
      b: [number, -1 | 1]
    ): WaypointAction[] =>
      [a, b].flatMap(([x, dir]): WaypointAction[] => [
        { kind: 'runTo', x, maxTicks: 600 },
        { kind: 'face', dir },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'wait', ticks: 60 },
      ]);
    const snaps: string[] = [];
    // The roof over V1, BW1's foot; BW2's face, the east wall.
    for (const pair of [
      shots([200, 1], [650, 1]),
      shots([1300, -1], [1700, 1]),
    ]) {
      const { log } = replay(
        DAILY_075,
        { clones: [], finalPlayer: pair },
        /^anchor-/
      );
      snaps.push(...log.map((e) => e.split(' ')[1]!.split(':')[0]!));
    }
    assert.deepEqual(snaps, [
      'anchor-snapped',
      'anchor-snapped',
      'anchor-snapped',
      'anchor-snapped',
    ]);
  });
});
