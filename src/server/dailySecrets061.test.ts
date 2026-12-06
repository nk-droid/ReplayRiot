import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_061, DAILY_061_SOLUTION } from '../shared/chambers/daily061';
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
 * daily-061 · Bare Hands places no gold or other secret. These checks pin
 * the design (no bow or chain; echo 1 dies in L1 for the others, echo 2 is
 * eaten by S2 over P2 and the doze alone holds the grid off; you jump S3
 * and thread C3 and L3) and keep the shortcuts found in the build closed:
 * a climb in front of S2 still feeding it over the plate, a climb onto the
 * shelf's east end, and a stop between C3 and L3.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const P2 = DAILY_061.switches.find((sw) => sw.id === 'P2')!;
const SHORT = DAILY_061_SOLUTION.clones[0]!;

const run = (
  level: LevelDef,
  part: Part
): {
  sim: SimulationState;
  at: Record<string, number>;
  /** S2's centre on the tick it ate. */
  mealX: number | null;
  verified: boolean;
} => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  let mealX: number | null = null;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      at[e] ??= sim.tick;
      if (e.startsWith('clone-devoured:')) {
        mealX = sim.sentinels.find((s) => s.id === 'S2')!.x;
      }
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, mealX, verified };
};

/** Wait west of C1, then pass under it as it lifts at `tick`. */
const throughC1 = (tick: number, nookX: number): WaypointAction[] => [
  { kind: 'runTo', x: 540 },
  { kind: 'waitUntil', tick },
  { kind: 'runTo', x: nookX },
];

/** You to C3's west side, the grid crossed whenever P2 is held. */
const toC3: WaypointAction[] = [
  ...throughC1(258, 700),
  { kind: 'waitForLaser', laserId: 'L1', on: false },
  { kind: 'runTo', x: 1262 },
  { kind: 'waitForSwitch', switchId: 'P2' },
  { kind: 'runTo', x: 1650 },
  // Jump S3 as it comes west, whenever you get there.
  { kind: 'waitForSentinel', sentinelId: 'S3', x: 1900, dir: -1 },
  { kind: 'runTo', x: 1700 },
  { kind: 'jumpTo', x: 2100 },
  { kind: 'runTo', x: 2240 },
];

/** You, on to the exit: into C3 as it lifts. */
const RUNNER: WaypointAction[] = [
  ...toC3,
  { kind: 'waitForCrusher', id: 'C3', phase: 'slam' },
  { kind: 'waitForCrusher', id: 'C3', phase: 'up' },
  { kind: 'runTo', x: 2600 },
];

/** Echo 2 through L1 on the short, then onto the shelf. */
const meal = (climb: WaypointAction[]): Part => ({
  clones: [
    SHORT,
    {
      actions: [
        ...throughC1(240, 720),
        { kind: 'waitForLaser', laserId: 'L1', on: false },
        ...climb,
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: RUNNER,
});

/** A running jump onto LD's west end at `tick`. */
const westClimb = (tick: number): WaypointAction[] => [
  { kind: 'runTo', x: 1000 },
  { kind: 'waitUntil', tick },
  { kind: 'runTo', x: 1050 },
  { kind: 'jumpTo', x: 1170 },
];

/** Straight up beside LD's east end at `tick`, then drift west onto it. */
const eastClimb = (tick: number): WaypointAction[] => [
  { kind: 'runTo', x: 1262 },
  { kind: 'waitUntil', tick },
  { kind: 'jumpTo', x: 1262, maxTicks: 14 },
  { kind: 'jumpTo', x: 1200 },
];

/** The doc's L3: x 2440, dark 24–72 of every 120 ticks. */
const docBeam: LevelDef = {
  ...DAILY_061,
  lasers: DAILY_061.lasers.map((l) =>
    l.id === 'L3'
      ? {
          ...l,
          x1: 2440,
          x2: 2440,
          pulse: { onTicks: 72, offTicks: 48, offsetTicks: 48 },
        }
      : l
  ),
};

/** Into C3 at `tick` (C3's cycle restarts every 120 ticks). */
const intoC3 = (tick: number, stopAt?: number): Part => ({
  clones: DAILY_061_SOLUTION.clones,
  finalPlayer: [
    ...toC3,
    { kind: 'waitUntil', tick },
    ...(stopAt === undefined
      ? []
      : ([
          // Stand between C3 and L3 and wait out L3's next beat.
          { kind: 'runTo', x: stopAt },
          { kind: 'waitForLaser', laserId: 'L3', on: true },
          { kind: 'waitForLaser', laserId: 'L3', on: false },
        ] satisfies WaypointAction[])),
    { kind: 'runTo', x: 2600 },
  ],
});

void describe('Daily 61 · Bare Hands', () => {
  void it('hands out no bow and no chain', () => {
    assert.equal(DAILY_061.quiver, undefined);
    assert.equal(DAILY_061.chain, undefined);
    assert.equal(DAILY_061.maxClones, 2);
  });

  void it('spends one death on L1 and one on S2, over its own plate', () => {
    const { sim, at, mealX, verified } = run(DAILY_061, DAILY_061_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.equal(verified, true);
    assert.equal(at['level-escaped'], 804);
    // Echo 1 shorts L1 with the other two waiting in the nook.
    assert.equal(at['clone-shorted:0:L1'], 303);
    assert.equal(at['laser-restored:L1'], 423);
    // S2 eats echo 2 mid-climb, its centre over P2, and dozes there.
    assert.equal(at['clone-devoured:1:S2'], 433);
    assert.ok(mealX !== null);
    assert.ok(mealX >= P2.x - 8 && mealX <= P2.x + P2.width + 8);
    // The doze alone holds P2: it goes down after the meal and up as S2 wakes.
    assert.equal(at['switch-on:P2'], 434);
    assert.equal(at['sentinel-woke:S2'], 613);
    assert.equal(at['switch-off:P2'], 614);
    assert.deepEqual(
      sim.ghosts.map((g) => g.fate),
      ['shattered', 'devoured']
    );
  });

  void it('holds the grid only with the dozing guard on the plate', () => {
    const noEnemies: LevelDef = {
      ...DAILY_061,
      switches: DAILY_061.switches.map((sw) => ({
        ...sw,
        enemyWeight: 'none',
      })),
    };
    const { sim, at } = run(noEnemies, DAILY_061_SOLUTION);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'laser');
    assert.equal(at['switch-on:P2'], undefined);
  });

  void it('feeds S2 off the plate when echo 2 climbs in front of it', () => {
    // At 8.0 s S2 is heading west near its west end: it meets echo 2 at
    // the shelf's edge, 12 px short of P2, and the grid stays lit.
    const front = meal(westClimb(480));
    const ours = run(DAILY_061, front);
    assert.equal(ours.at['clone-devoured:1:S2'], 513);
    assert.ok(ours.mealX !== null && ours.mealX < P2.x - 8);
    assert.equal(ours.at['switch-on:P2'], undefined);
    assert.equal(ours.verified, false);
    // On the doc's plate (x 1120) the same meal held it.
    const docPlate: LevelDef = {
      ...DAILY_061,
      switches: DAILY_061.switches.map((sw) => ({ ...sw, x: 1120 })),
    };
    const doc = run(docPlate, front);
    assert.equal(doc.at['switch-on:P2'], 514);
    assert.equal(doc.verified, true);
    // The robust runner also escapes behind the intended climb.
    assert.equal(run(DAILY_061, meal(westClimb(390))).verified, true);
  });

  void it('walls off the climb onto the shelf from its east end', () => {
    const east = meal(eastClimb(450));
    const ours = run(DAILY_061, east);
    assert.equal(ours.at['clone-devoured:1:S2'], undefined);
    assert.equal(ours.at['switch-on:P2'], undefined);
    assert.equal(ours.verified, false);
    // Without the pier S2 met it over P2 from any point of its beat.
    const open: LevelDef = {
      ...DAILY_061,
      platforms: DAILY_061.platforms.filter((p) => p.id !== 'bh-pier'),
    };
    for (const tick of [430, 450, 470, 490]) {
      const r = run(open, meal(eastClimb(tick)));
      assert.ok(r.mealX !== null && r.mealX >= P2.x - 8, `climb at ${tick}`);
      assert.equal(r.verified, true, `climb at ${tick}`);
    }
  });

  void it('leaves you no spot between C3 and L3', () => {
    // Entering C3 31 ticks into its cycle is too late for L3 on both beams.
    assert.equal(run(DAILY_061, intoC3(738)).verified, false);
    assert.equal(run(docBeam, intoC3(738)).verified, false);
    // The doc's beam left a pocket: stop there and wait for L3.
    assert.equal(run(docBeam, intoC3(738, 2393)).verified, true);
    // Ours is flush with C3: wherever you stop, C3's stroke or L3 gets you.
    for (const stopAt of [2393, 2380, 2370]) {
      assert.equal(run(DAILY_061, intoC3(738, stopAt)).verified, false);
    }
  });

  void it('agrees C3 and L3 on half a second of entries each cycle', () => {
    const ok: number[] = [];
    for (let tick = 720; tick < 840; tick += 1) {
      if (run(DAILY_061, intoC3(tick)).verified) ok.push(tick);
    }
    assert.equal(ok.length, 30);
  });

  void it('makes you jump S3: it charges you on its floor', () => {
    const { sim } = run(DAILY_061, {
      clones: DAILY_061_SOLUTION.clones,
      finalPlayer: [...toC3.slice(0, 6), { kind: 'runTo', x: 2240 }],
    });
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'sentinel');
  });
});
