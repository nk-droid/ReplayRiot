import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun } from '../shared/api';
import { DAILY_086, DAILY_086_SOLUTION } from '../shared/chambers/daily086';
import type { LevelDef, PlatformDef } from '../shared/levels';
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
 * daily-086 · Two Echoes, Six Jobs: no secrets (the doc places no gold).
 * These checks pin the rewrite instead: a scaffold of echo 1, echo 2
 * recorded behind it, echo 1 recorded over the scaffold, and echo 2 still
 * on the bridge the pushed-out scaffold promised it (`recordedLineups`).
 * Then every cheese found in the build stays closed: natural order with
 * echo 1 pushing at G2, a late T1, an Anchor swing across the chasm, a
 * tower west of G5 with you on the lever, and a jump-shot at the lever.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [SCAFFOLD, ECHO_2, ECHO_1] = DAILY_086_SOLUTION.clones;
const RUNNER = DAILY_086_SOLUTION.finalPlayer;

/** Where a scripted take's step of this kind (and x, for a runTo) is. */
const stepAt = (
  actions: WaypointAction[],
  kind: WaypointAction['kind'],
  x?: number
): number =>
  actions.findIndex(
    (a) =>
      a.kind === kind && (x === undefined || (a.kind === 'runTo' && a.x === x))
  );

/** Hop crate C as it rides the belt west. */
const hopC: WaypointAction[] = [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 360 },
];

/** Echo 1's take up to and including its T1 shot. */
const toT1 = ECHO_1!.actions.slice(0, stepAt(ECHO_1!.actions, 'fire') + 1);

/** Echo 2's take from the walk to the hook mark on. */
const fromHookMark = ECHO_2!.actions.slice(
  stepAt(ECHO_2!.actions, 'runTo', 1321)
);

/** Plays recorded inputs behind these echoes, logging events by tick. */
const play = (
  level: LevelDef,
  runs: GhostRun[],
  inputs: number[]
): { sim: SimulationState; log: Array<[number, string]> } => {
  const sim = createInitialSimulation(level, runs);
  const log: Array<[number, string]> = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push([sim.tick, e]);
  }
  return { sim, log };
};

/** The first tick an event matching `re` was logged, or -1. */
const first = (log: Array<[number, string]>, re: RegExp): number =>
  log.find(([, e]) => re.test(e))?.[0] ?? -1;

const solve = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const ok = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sol, ok, ...play(level, sol.ghostRuns, sol.winningInputs) };
};

/** A recording without its line-up (the engine's slot-order rule). */
const slotOrder = (run: GhostRun): GhostRun => ({
  id: run.id,
  author: run.author,
  levelId: run.levelId,
  attemptNumber: run.attemptNumber,
  inputs: run.inputs,
  keyframes: run.keyframes,
  durationTicks: run.durationTicks,
  moves: run.moves,
  roleLabel: run.roleLabel,
  skinId: run.skinId,
});

const withPlatforms = (
  map: (platforms: PlatformDef[]) => PlatformDef[]
): LevelDef => ({ ...DAILY_086, platforms: map(DAILY_086.platforms) });

/** Echo 1 recorded over the scaffold, its T1 released at `tick`. */
const lateT1 = (tick: number): Part => {
  const fire = stepAt(ECHO_1!.actions, 'fire');
  return {
    clones: [
      SCAFFOLD!,
      ECHO_2!,
      {
        actions: [
          ...ECHO_1!.actions.slice(0, fire),
          { kind: 'waitUntil', tick: tick - 17 },
          ...ECHO_1!.actions.slice(fire),
        ],
      },
    ],
    finalPlayer: RUNNER,
  };
};

void describe('Daily 86 · Two Echoes, Six Jobs', () => {
  void it('records over the scaffold, and echo 1 keeps its promise', () => {
    const { sol, ok, sim, log } = solve(DAILY_086, DAILY_086_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(ok, true);
    assert.equal(sol.ticks, 986);
    // Three takes, two slots: the scaffold was pushed out.
    const [echo2, echo1] = sol.ghostRuns;
    assert.equal(sol.ghostRuns.length, 2);
    assert.match(echo2!.roleLabel, /^Echo 2/);
    assert.match(echo1!.roleLabel, /^Echo 1/);
    assert.equal(echo2!.recordedWith?.length, 1, 'echo 2 behind the scaffold');
    assert.match(echo2!.recordedWith![0]!.roleLabel, /^Scaffold/);
    assert.equal(echo1!.recordedWith?.length, 2, 'echo 1 behind both');
    // Echo 1's chain, bow and body; echo 2's chain, bow and body.
    assert.equal(first(log, /^chain-tied:1:post:pt3$/), 161);
    assert.equal(first(log, /^target-lit:t1$/), 349);
    assert.equal(first(log, /^chain-hooked:0:lever:lv$/), 559);
    assert.equal(first(log, /^lever-flipped:lv:right$/), 568);
    assert.equal(first(log, /^target-lit:t2$/), 656);
    assert.equal(first(log, /^level-escaped$/), 986);
    assert.equal(first(log, /snag/), -1, 'nobody drifts');
    // The tower at S: echo 1 stands on echo 2 against the cliff.
    const [base, middle] = sim.ghosts;
    assert.equal(middle!.y + 38, base!.y);
    assert.ok(base!.x > 1760 && middle!.x > 1760);
  });

  void it('needs the recorded line-up: by slot order echo 2 falls', () => {
    const sol = solveLevelWithScript(DAILY_086, DAILY_086_SOLUTION);
    // Re-recorded behind the slots before it (none), echo 2 never had a
    // bridge: in the real run it drifts off that path and stalls on X.
    const bare = sol.ghostRuns.map(slotOrder);
    const { log } = play(DAILY_086, bare, sol.winningInputs);
    assert.equal(first(log, /^paradox-snag:0$/), 484);
    assert.equal(verifyRun(DAILY_086, bare, sol.winningInputs).escaped, false);
    // The line-ups count only where the chamber asks for them.
    const unflagged: LevelDef = { ...DAILY_086, recordedLineups: false };
    assert.equal(
      verifyRun(unflagged, sol.ghostRuns, sol.winningInputs).escaped,
      false
    );
  });

  void it('fails in natural order: echo 1 pushing at G2 stalls mid-hall', () => {
    const { ok, sim, log } = solve(DAILY_086, {
      clones: [
        {
          roleLabel: 'Echo 1 first, pushing at the shut G2',
          actions: [
            ...toT1,
            { kind: 'runTo', x: 1160 },
            { kind: 'walk', dir: 1, ticks: 600 },
          ],
        },
        {
          roleLabel: 'Echo 2 behind it',
          actions: [
            ...ECHO_2!.actions.slice(0, -2),
            { kind: 'runTo', x: 1700, maxTicks: 300 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: RUNNER,
    });
    assert.equal(ok, false);
    // It walks out as G2 opens, its recording still at the door.
    assert.equal(first(log, /^snag-drift:0$/), 669);
    assert.equal(first(log, /^paradox-snag:0$/), 728);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    assert.ok(sim.ghosts[0]!.x < 1500, 'stalled under the shelf, not at S');
  });

  void it('holds echo 1 to the promise: T1 lit by 412', () => {
    assert.equal(solve(DAILY_086, lateT1(400)).ok, true);
    const late = solve(DAILY_086, lateT1(402));
    assert.equal(late.ok, false);
    // Echo 2 steps off the bank before X is out: its drift ghost walks on.
    assert.equal(first(late.log, /^target-lit:t1$/), 414);
    assert.equal(first(late.log, /^snag-drift:0$/), 415);
    assert.equal(first(late.log, /^paradox-snag:0$/), 474);
  });

  void it('lets no Anchor swing cross the chasm under the iron duct', () => {
    const swing: WaypointAction[] = [
      ...hopC,
      { kind: 'runTo', x: 700 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', up: true, arrow: 'anchor' },
      { kind: 'wait', ticks: 20 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 10 },
      { kind: 'pump', times: 1, dir: 1 },
      { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
      { kind: 'chain', action: 'release' },
    ];
    // Echo 2 swings over with no scaffold; echo 1 behind it, natural order.
    const natural: Part = {
      clones: [
        {
          roleLabel: 'Echo 2 across on an Anchor swing',
          actions: [
            ...swing,
            { kind: 'runTo', x: 1250, maxTicks: 200 },
            { kind: 'waitUntil', tick: 500 },
            ...fromHookMark,
          ],
        },
        ECHO_1!,
      ],
      finalPlayer: RUNNER,
    };
    const iron = solve(DAILY_086, natural);
    assert.equal(iron.ok, false);
    assert.ok(first(iron.log, /^anchor-snapped:0:/) > 0);
    // On a stone duct the Anchor held and natural order cleared it.
    const stone = withPlatforms((ps) =>
      ps.map((p) =>
        p.id.startsWith('te-duct-f') || p.id === 'te-hatch'
          ? { ...p, material: 'stone' }
          : p
      )
    );
    const stoned = solve(stone, natural);
    assert.equal(stoned.ok, true);
    assert.ok(first(stoned.log, /^anchor-embedded:anchor-1:0:/) > 0);
    assert.equal(first(stoned.log, /^chain-released:0$/), 283);
  });

  void it('keeps the tower at S: no jump through G5 from west of it', () => {
    // Echo 2 skips the lever and stands west of G5; you reel LV.
    const at = 1690;
    const echo2 = ECHO_2!.actions.filter((a) => a.kind !== 'chain');
    const echo1 = ECHO_1!.actions;
    const westTower: Part = {
      clones: [
        SCAFFOLD!,
        {
          actions: [
            ...echo2.slice(0, stepAt(echo2, 'runTo', 1786)),
            { kind: 'runTo', x: at },
            { kind: 'wait', ticks: 30 },
          ],
        },
        {
          actions: [
            ...echo1.slice(0, stepAt(echo1, 'runTo', 1736)),
            { kind: 'runTo', x: at - 50, maxTicks: 300 },
            { kind: 'jumpTo', x: at },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        ...hopC,
        { kind: 'runTo', x: 700 },
        { kind: 'waitUntil', tick: 440 },
        { kind: 'runTo', x: 1321 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 10 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: at - 86, maxTicks: 400 },
        { kind: 'waitUntil', tick: 900 },
        { kind: 'jumpTo', x: at },
        { kind: 'jumpTo', x: 1830 },
        { kind: 'runTo', x: 1880, maxTicks: 200 },
      ],
    };
    assert.equal(solve(DAILY_086, westTower).ok, false);
    // With the doc's full-height grille it cleared in 959 ticks.
    const docGrille = withPlatforms((ps) =>
      ps
        .filter((p) => p.id !== 'te-g5-lintel')
        .map((p) => (p.id === 'g5' ? { ...p, y: 100, height: 320 } : p))
    );
    const doc = solve(docGrille, westTower);
    assert.equal(doc.ok, true);
    assert.equal(doc.sol.ticks, 959);
  });

  void it('stops a westward jump-shot at LV on the shelf upright', () => {
    // Echo 2's take, but an apex jump-shot west from x 1600, no chain.
    const shot: Part = {
      clones: [SCAFFOLD!],
      finalPlayer: [
        ...hopC,
        { kind: 'runTo', x: 740 },
        { kind: 'waitUntil', tick: 400 },
        { kind: 'runTo', x: 1600 },
        { kind: 'face', dir: -1 },
        { kind: 'jumpTo', x: 1586, maxTicks: 24 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const upright = solve(DAILY_086, shot);
    assert.equal(first(upright.log, /^lever-flipped:lv:/), -1);
    assert.equal(first(upright.log, /^arrow-snap:1519:/), 652);
    const open = withPlatforms((ps) =>
      ps.filter((p) => p.id !== 'te-shelf-stop')
    );
    const flipped = solve(open, shot);
    assert.equal(first(flipped.log, /^lever-flipped:lv:right$/), 658);
  });

  void it('lets you take a job of echo 1’s, but never the order', () => {
    const fire = stepAt(ECHO_1!.actions, 'fire');
    // You fire T1 from the duct inside the promise and follow echo 1 out.
    const youFire = solve(DAILY_086, {
      clones: [
        SCAFFOLD!,
        ECHO_2!,
        {
          actions: [
            ...ECHO_1!.actions.slice(0, fire),
            { kind: 'wait', ticks: 17 },
            ...ECHO_1!.actions.slice(fire + 1),
          ],
        },
      ],
      finalPlayer: [
        ...toT1.filter((a) => a.kind !== 'chain'),
        { kind: 'runTo', x: 1120 },
        { kind: 'waitForSwitch', switchId: 't2', maxTicks: 600 },
        { kind: 'waitUntil', tick: 700 },
        { kind: 'runTo', x: 1700, maxTicks: 400 },
        { kind: 'waitUntil', tick: 870 },
        { kind: 'jumpTo', x: 1786 },
        { kind: 'jumpTo', x: 1830 },
        { kind: 'runTo', x: 1880, maxTicks: 200 },
      ],
    });
    assert.equal(youFire.ok, true);
    assert.equal(youFire.sol.ticks, 933);
    // You tie C at the post; echo 1's take skips it.
    const youTie = solve(DAILY_086, {
      clones: [
        SCAFFOLD!,
        ECHO_2!,
        { actions: ECHO_1!.actions.filter((a) => a.kind !== 'chain') },
      ],
      finalPlayer: [
        ...hopC,
        { kind: 'runTo', x: 388 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        ...RUNNER.slice(2),
      ],
    });
    assert.equal(youTie.ok, true);
    assert.equal(first(youTie.log, /^chain-tied:-1:post:pt3$/), 161);
  });
});
