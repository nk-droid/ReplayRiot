import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import { STAGE_089, STAGE_089_SOLUTION } from '../shared/chambers/stage089';
import { STAGE_093, STAGE_093_SOLUTION } from '../shared/chambers/stage093';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  SLUICE_CLOSE_TICKS,
  sluiceRate,
  sluiceRingPoint,
  type SluiceDef,
} from '../shared/sluices';
import { waterSurfaceY } from '../shared/water';

/**
 * A lock lab: one floor at y 500; spawn on the left (hand at x 114, y 481),
 * a post right there (knot at 120, 481), a sluice handle ring 66 px east at
 * (180, 481) whose 40 px slot runs west (stop at 140, 26 px from the hand),
 * and a tank on the right (x 600–800, bed 500) the sluice fills from 460 to
 * 260 at 60 px/s. Gate `gl` is solid while it's open, `gu` while it's shut.
 */
const SLUICE: SluiceDef = {
  id: 's',
  waterId: 'tank',
  levels: [460, 260],
  handle: { x: 180, y: 481 },
  slotPx: 40,
  ratePxPerSec: 60,
};
const GL: PlatformDef = {
  id: 'gl',
  x: 400,
  y: 420,
  width: 20,
  height: 80,
  style: 'bridge',
  controlledBySwitchId: 's',
  behavior: 'extend',
};
const GU: PlatformDef = { ...GL, id: 'gu', x: 500, behavior: 'retract' };

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'sluice-lab',
  dayLabel: 'Lab',
  title: 'Sluice Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    GL,
    GU,
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { tier: 2, ratchet: true },
  posts: [{ id: 'p', x: 120, y: 500 }],
  water: [{ id: 'tank', x: 600, y: 200, width: 200, height: 300, startY: 460 }],
  sluices: [SLUICE],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  log: string[] = []
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  log: string[] = []
): SimulationState => run(createInitialSimulation(level, ghosts), steps, log);

/** Throw level (facing east at spawn), then wait for the bite. */
const THROW: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 12],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];
/** Hold to reel for `n` reeling ticks (after the tap window). */
const reel = (n: number): Steps => [
  [INPUT_CHAIN, CHAIN_TAP_TICKS + n],
  [INPUT_NONE, 1],
];
/** Hook, reel to the stop (7 × 6 px with the Ratchet), tie at the post. */
const OPEN_AND_TIE: Steps = [...THROW, ...reel(7), ...TAP];

const pull = (sim: SimulationState, id = 's'): number =>
  sim.sluices?.[id]?.pull ?? -1;
const solid = (sim: SimulationState, p: PlatformDef): boolean =>
  isPlatformSolid(p, sim.activeSwitches, sim.crumbles);
const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

void describe('Sluices · chain-pulled handle (stage 89)', () => {
  void it('leaves chambers without sluices untouched', () => {
    const sim = createInitialSimulation(lab({ sluices: undefined }), []);
    assert.equal(sim.sluices, null);
  });

  void it('starts shut: the lower gate open, the upper gate shut', () => {
    const sim = createInitialSimulation(lab(), []);
    assert.equal(sim.activeSwitches.s, false);
    assert.equal(solid(sim, GL), false);
    assert.equal(solid(sim, GU), true);
    assert.equal(waterSurfaceY(sim, 'tank'), 460);
    assert.deepEqual(sluiceRingPoint(sim, 's'), { x: 180, y: 481 });
  });

  void it('hooked and reeled to the end of its slot, it opens', () => {
    const log: string[] = [];
    const sim = play(lab(), [...THROW, ...reel(7)], [], log);
    assert.ok(log.some((e) => e.endsWith(':chain-hooked:-1:sluice:s')));
    assert.equal(pull(sim), 40);
    assert.deepEqual(sluiceRingPoint(sim, 's'), { x: 140, y: 481 });
    assert.ok(tickOf(log, 'sluice-stop:s') > 0);
    assert.ok(tickOf(log, 'sluice-open:s') > 0);
    assert.equal(sim.activeSwitches.s, true, 'a held switch while open');
    assert.equal(solid(sim, GL), true, 'the lower gate shuts');
    assert.equal(solid(sim, GU), false, 'the upper gate opens');
  });

  void it('half-reeled, it stays shut and slides home when let go', () => {
    const sim = play(lab({ posts: [] }), [...THROW, ...reel(3)]);
    assert.equal(pull(sim), 18);
    assert.equal(sim.activeSwitches.s, false);
    run(sim, [...TAP, [INPUT_NONE, 20]]);
    assert.equal(pull(sim), 0);
  });

  void it('tied off at the post, it stays open and the lock fills at 60 px/s', () => {
    const log: string[] = [];
    const sim = play(lab(), OPEN_AND_TIE, [], log);
    assert.equal(sim.chain?.chains[0]?.phase, 'tied');
    const open = tickOf(log, 'sluice-open:s');
    const y0 = waterSurfaceY(sim, 'tank')!;
    assert.equal(y0, 460 - (sim.tick - open), 'one px a tick since it opened');
    run(sim, [[INPUT_LEFT, 40]], log);
    assert.equal(sim.activeSwitches.s, true, 'the tie is a promise');
    assert.equal(pull(sim), 40);
    run(sim, [[INPUT_NONE, 250]], log);
    assert.equal(waterSurfaceY(sim, 'tank'), 260, 'full, and it stops there');
    assert.equal(tickOf(log, 'sluice-shut:s'), -1);
  });

  void it('let go, it shuts at once and the ring slides home in 30 ticks', () => {
    const log: string[] = [];
    const sim = play(lab({ posts: [] }), [...THROW, ...reel(7)], [], log);
    assert.equal(sim.activeSwitches.s, true);
    run(sim, TAP, log);
    const shut = tickOf(log, 'sluice-shut:s');
    assert.ok(shut > 0, 'shut the tick it was let go');
    // 40 px over 30 ticks: 4/3 px a tick.
    const p0 = pull(sim);
    run(sim, [[INPUT_NONE, 1]], log);
    assert.ok(Math.abs(p0 - pull(sim) - 40 / SLUICE_CLOSE_TICKS) < 1e-9);
    run(sim, [[INPUT_NONE, SLUICE_CLOSE_TICKS]], log);
    assert.equal(pull(sim), 0);
  });

  void it('untied, it shuts and the lock drains back', () => {
    const log: string[] = [];
    const sim = play(lab(), [...OPEN_AND_TIE, [INPUT_NONE, 60]], [], log);
    const high = waterSurfaceY(sim, 'tank')!;
    assert.ok(high < 420);
    run(sim, [...TAP, [INPUT_NONE, 40]], log);
    assert.ok(tickOf(log, 'sluice-shut:s') > 0);
    assert.equal(pull(sim), 0);
    assert.ok(waterSurfaceY(sim, 'tank')! > high, 'draining back to 460');
  });

  void it('a slack chain lets the ring slide home: it must stay taut', () => {
    const sim = play(lab({ posts: [] }), [...THROW, ...reel(7)]);
    assert.equal(sim.activeSwitches.s, true);
    // Walk toward the ring with the chain held: it slackens, the ring follows.
    run(sim, [[INPUT_RIGHT, 2]]);
    assert.ok(pull(sim) < 40);
    assert.equal(sim.activeSwitches.s, false);
  });

  void it('it is Fixed except to a reel: walking off with it never drags it open', () => {
    const sim = play(lab({ posts: [] }), [...THROW, [INPUT_LEFT, 30]]);
    assert.equal(pull(sim), 0);
    assert.equal(sim.activeSwitches.s, false);
    const c = sim.chain!.chains[0]!;
    const hand = sim.player.x + 14;
    assert.ok(180 - hand <= c.length + 0.5, 'the chain stopped the walk');
  });

  void it('reeling at the stop hauls you toward it, like any Fixed point', () => {
    const sim = play(lab({ posts: [] }), [...THROW, ...reel(7)]);
    const x0 = sim.player.x;
    run(sim, reel(4));
    assert.equal(pull(sim), 40);
    assert.ok(sim.player.x > x0, 'hauled');
    assert.ok(140 - (sim.player.x + 14) >= 24 - 0.01, 'stops 24 px short');
  });
});

void describe('Sluices · heavy gate (stage 88 basin C)', () => {
  const HEAVY: SluiceDef = { ...SLUICE, weight: 2, heavyGate: true };

  void it('Chain I (strength 1) cannot lift it: too heavy, you are hauled', () => {
    const log: string[] = [];
    const sim = play(
      lab({ chain: { tier: 1 }, sluices: [HEAVY], posts: [] }),
      [...THROW, ...reel(8)],
      [],
      log
    );
    assert.equal(pull(sim), 0);
    assert.equal(sim.activeSwitches.s, false);
    assert.ok(log.some((e) => e.endsWith(':chain-heavy:-1:sluice:s')));
    assert.ok(sim.player.x > 100, 'hauled toward the ring');
  });

  void it('Chain II (strength 2) lifts it and a tie holds it open', () => {
    const sim = play(lab({ sluices: [HEAVY] }), OPEN_AND_TIE);
    assert.equal(pull(sim), 40);
    assert.equal(sim.activeSwitches.s, true);
  });
});

void describe('Sluices · lever and switch forms (stage 88 basins W and E)', () => {
  /** An 80 px basin full to its brim: levels default [420, 500]. */
  const basin = { id: 'basin', x: 600, y: 420, width: 200, height: 80 };

  void it('lever form: walking west through it drains the basin in 60 ticks', () => {
    const level = lab({
      spawn: { x: 300, y: 462 },
      water: [basin],
      levers: [{ id: 'lv', x: 200, y: 500, state: 'left' }],
      sluices: [{ id: 'sW', waterId: 'basin', leverId: 'lv', drainTicks: 60 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
      ],
    });
    const log: string[] = [];
    const sim = play(level, [[INPUT_LEFT, 30]], [], log);
    const open = tickOf(log, 'sluice-open:sW');
    assert.ok(open > 0, 'the lever opened it');
    assert.equal(sim.levers.lv?.state, 'right');
    run(sim, [[INPUT_NONE, 70]], log);
    assert.equal(waterSurfaceY(sim, 'basin'), 500, 'dry');
    // Walking back east through it shuts it: it refills.
    run(
      sim,
      [
        [INPUT_RIGHT, 40],
        [INPUT_NONE, 70],
      ],
      log
    );
    assert.ok(tickOf(log, 'sluice-shut:sW') > open);
    assert.equal(waterSurfaceY(sim, 'basin'), 420, 'full again');
  });

  void it('switch form: drains while the plate is held, refills after', () => {
    const level = lab({
      water: [basin],
      switches: [
        {
          id: 'plate',
          x: 280,
          y: 500,
          width: 60,
          color: 'amber',
          label: 'Sluice',
          wirePoints: [],
        },
      ],
      sluices: [
        { id: 'sE', waterId: 'basin', switchId: 'plate', drainTicks: 60 },
      ],
      posts: [],
    });
    const log: string[] = [];
    const sim = play(level, [[INPUT_RIGHT, 40]], [], log);
    assert.equal(sim.activeSwitches.plate, true);
    assert.equal(sim.activeSwitches.sE, true);
    run(sim, [[INPUT_NONE, 61]], log);
    assert.equal(waterSurfaceY(sim, 'basin'), 500);
    run(sim, [[INPUT_RIGHT, 60]], log);
    assert.equal(sim.activeSwitches.sE, false);
    assert.ok(tickOf(log, 'sluice-shut:sE') > 0);
    run(sim, [[INPUT_NONE, 61]], log);
    assert.equal(waterSurfaceY(sim, 'basin'), 420);
  });

  void it('invert opens while the circuit is off', () => {
    const level = lab({
      water: [basin],
      sluices: [{ id: 'sX', waterId: 'basin', switchId: 'none', invert: true }],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(sim.activeSwitches.sX, true);
  });

  void it('drainTicks per phase: keyed by segment id', () => {
    const level = lab({
      water: [basin],
      segments: [
        { id: 'p1', spawn: { x: 100, y: 462 }, maxClones: 1 },
        { id: 'p2', spawn: { x: 100, y: 462 }, maxClones: 2 },
        { id: 'p3', spawn: { x: 100, y: 462 }, maxClones: 2 },
      ],
    });
    const def: SluiceDef = {
      id: 'sC',
      waterId: 'basin',
      handle: { x: 180, y: 481 },
      drainTicks: { p2: 60, p3: 120 },
    };
    assert.equal(sluiceRate(level, def, 1), 80 / 60);
    assert.equal(sluiceRate(level, def, 2), 80 / 120);
    assert.equal(sluiceRate(level, def, 0), 80 / 60, 'unnamed: first value');
    assert.equal(sluiceRate(level, { ...def, drainTicks: undefined }), 1);
  });
});

void describe('Sluices · echoes', () => {
  void it('an echo that ties the sluice replays exactly', () => {
    const recLog: string[] = [];
    const rec = play(lab(), OPEN_AND_TIE, [], recLog);
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const live: string[] = [];
    play(
      lab(),
      [[INPUT_NONE, OPEN_AND_TIE.reduce((n, [, t]) => n + t, 0) + 5]],
      [ghost],
      live
    );
    assert.equal(
      tickOf(live, 'sluice-open:s'),
      tickOf(recLog, 'sluice-open:s')
    );
  });
});

/** Plays a solved script like the server; returns its events and verdict. */
const solve89 = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_089, script);
  const sim = createInitialSimulation(STAGE_089, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events);
  }
  const v = verifyRun(STAGE_089, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v };
};

const [ECHO_1, ECHO_2] = STAGE_089_SOLUTION.clones;
const RUNNER = STAGE_089_SOLUTION.finalPlayer;
/** The runner's path up to standing on W1 at the top of lock 1. */
const TO_TOP_OF_LOCK_1 = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'waitForWater') + 1
);
const AFTER_LOCK_1 = RUNNER.slice(TO_TOP_OF_LOCK_1.length);

void describe('Stage 89 · Sluice Gates', () => {
  void it('escapes, needs both echoes, kills none and leaves the gold', () => {
    const { sol, sim, log, v } = solve89(STAGE_089_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.ok(!log.some((e) => /clone-died|clone-shot|gold-fragment/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_089, fewer, sol.winningInputs).escaped,
        false,
        `clears without echo ${drop + 1}`
      );
    }
  });

  void it('with only echo 1, a runner who ties S2 is shut out and E stays shut', () => {
    const tieS2: WaypointAction[] = [
      ...TO_TOP_OF_LOCK_1,
      ...AFTER_LOCK_1.slice(0, 2),
      { kind: 'runTo', x: 1032 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 7 },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 1204, maxTicks: 120 },
      { kind: 'wait', ticks: 300 },
    ];
    const { sol, sim, log } = solve89({
      clones: [ECHO_1!],
      finalPlayer: tieS2,
    });
    assert.equal(sol.escaped, false);
    assert.ok(log.includes('sluice-open:sg-s2'), 'lock 2 fills without you');
    assert.ok(sim.player.x + 14 < 1140, 'GL2 shut in your face');
    assert.equal(sim.activeSwitches['sg-pl2'], false);
  });

  void it('the gold: a plain jump from W1 at high water falls short', () => {
    for (const x of [400, 418, 436, 452]) {
      const { v } = solve89({
        clones: [ECHO_1!, ECHO_2!],
        finalPlayer: [
          ...TO_TOP_OF_LOCK_1,
          { kind: 'wait', ticks: 30 },
          { kind: 'runTo', x },
          { kind: 'jump' },
          { kind: 'jumpTo', x: 420 },
        ],
      });
      assert.equal(v.goldFragmentCollected ?? false, false, `jump from ${x}`);
    }
  });

  void it('the gold: hop on echo 2 lingering on W1, jump up, and still escape', () => {
    const e2 = ECHO_2!.actions;
    const full = e2.findIndex((a) => a.kind === 'waitForWater');
    const linger: WaypointAction[] = [
      ...e2.slice(0, full + 1),
      { kind: 'wait', ticks: 90 },
      ...e2
        .slice(full + 1)
        .map((a) => (a.kind === 'waitUntil' ? { ...a, tick: 565 } : a)),
    ];
    const { sol, log, v } = solve89({
      clones: [ECHO_1!, { ...ECHO_2!, actions: linger }],
      finalPlayer: [
        ...TO_TOP_OF_LOCK_1,
        { kind: 'runTo', x: 418 },
        { kind: 'jump' },
        { kind: 'jump' },
        { kind: 'runTo', x: 452 },
        ...AFTER_LOCK_1,
      ],
    });
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.ok(!log.some((e) => /clone-died|clone-shot/.test(e)));
  });
});

/** Stage 93: plays a solved script like the server. */
const solve93 = (script: LevelSolutionScript, level: LevelDef = STAGE_093) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events);
  }
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v };
};

const [PUMP_A, PUMP_B] = STAGE_093_SOLUTION.clones;
const RUN_93 = STAGE_093_SOLUTION.finalPlayer;
/** From the jump onto CA to the exit. */
const FROM_BOARDING = RUN_93.slice(
  RUN_93.findIndex((a) => a.kind === 'jumpTo')
);
/** Ride CA up, hop to CB at the given lock-A level, ride CB, walk out. */
const hopAt = (above: number): WaypointAction[] => [
  { kind: 'runTo', x: 746 },
  { kind: 'waitUntil', tick: 170 },
  { kind: 'jumpTo', x: 935 },
  { kind: 'waitForWater', id: 'w-a', above },
  { kind: 'jumpTo', x: 1060 },
  { kind: 'waitForWater', id: 'w-b', above: 189, maxTicks: 400 },
  { kind: 'jumpTo', x: 1110 },
  { kind: 'runTo', x: 1554, maxTicks: 200 },
];

void describe('Stage 93 · Echo Canal', () => {
  void it('escapes on two Loop pumps, needs both, kills none, leaves the gold', () => {
    const { sol, sim, log, v } = solve93(STAGE_093_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.ok(log.includes('clone-fractured:0:loop'));
    assert.ok(log.includes('clone-fractured:1:loop'));
    assert.ok(!log.some((e) => /clone-died|clone-shot|gold-fragment/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_093, fewer, sol.winningInputs).escaped,
        false,
        `clears without echo ${drop + 1}`
      );
    }
  });

  void it('one echo working HA then HB by hand (dodging the breath) is too slow', () => {
    const both: WaypointAction[] = [
      { kind: 'runTo', x: 46 },
      { kind: 'jumpTo', x: 215 },
      { kind: 'runTo', x: 222 },
      { kind: 'waitUntil', tick: 178 },
      { kind: 'runTo', x: 160 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 7 },
      { kind: 'waitUntil', tick: 262 },
      { kind: 'chain', action: 'release' },
      { kind: 'runTo', x: 334 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 7 },
      { kind: 'wait', ticks: 90 },
    ];
    for (const above of [344, 360, 380, 400]) {
      const { v, log } = solve93({
        clones: [{ actions: both }],
        finalPlayer: hopAt(above).map((a) =>
          a.kind === 'waitUntil' ? { ...a, tick: 190 } : a
        ),
      });
      assert.ok(log.includes('sluice-open:ec-sb'), 'it does reach HB');
      assert.equal(v.escaped, false, `hop at ${above}`);
    }
  });

  void it('phase: HB pulled 70 ticks after HA never lines the crates up', () => {
    const late: WaypointAction[] = PUMP_B!.actions.map((a) =>
      a.kind === 'waitUntil' && a.tick === 90
        ? { ...a, tick: 130 }
        : a.kind === 'waitUntil' && a.tick === 168
          ? { ...a, tick: 208 }
          : a
    );
    for (const above of [344, 360, 376, 392]) {
      const { v } = solve93({
        clones: [PUMP_A!, { ...PUMP_B!, actions: late }],
        finalPlayer: hopAt(above),
      });
      assert.equal(v.escaped, false, `hop at ${above}`);
    }
  });

  void it('a head on CA at its peak (y 302) is no step to CB or the quay', () => {
    const pillar = (top: number): LevelDef => ({
      ...STAGE_093,
      riftFields: [],
      spawn: { x: 913, y: top - 38 },
      platforms: [
        ...STAGE_093.platforms,
        { id: 'pillar', x: 913, y: top, width: 28, height: 10, style: 'stone' },
      ],
    });
    const tryAll = (top: number) =>
      [1050, 1060, 1070, 1090, 1110].some(
        (x) =>
          solve93(
            {
              clones: [],
              finalPlayer: [
                { kind: 'wait', ticks: 2 },
                { kind: 'jumpTo', x, holdJumpTicks: 30 },
                { kind: 'jumpTo', x: 1110 },
                { kind: 'runTo', x: 1554, maxTicks: 200 },
              ],
            },
            pillar(top)
          ).v.escaped
      );
    assert.equal(tryAll(302), false);
    assert.equal(tryAll(270), true, 'the probe itself can reach');
  });

  void it('the gold: plain jumps from the gallery and the step fall short', () => {
    for (const finalPlayer of [
      [{ kind: 'runTo', x: 46 }, { kind: 'jumpTo', x: 160 }, { kind: 'jump' }],
      [
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 370 },
        { kind: 'jumpTo', x: 175 },
      ],
    ] satisfies WaypointAction[][]) {
      const { v } = solve93({ clones: [], finalPlayer });
      assert.equal(v.goldFragmentCollected ?? false, false);
    }
  });

  void it('the gold: jump off looping echo 1’s head, and still escape', () => {
    const { sol, log, v } = solve93({
      clones: [PUMP_A!, PUMP_B!],
      finalPlayer: [
        { kind: 'runTo', x: 46 },
        { kind: 'jumpTo', x: 120 },
        { kind: 'jumpTo', x: 165 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'runTo', x: 200 },
        { kind: 'runTo', x: 230 },
        { kind: 'jumpTo', x: 400 },
        { kind: 'runTo', x: 746 },
        { kind: 'waitUntil', tick: 410 },
        ...FROM_BOARDING,
      ],
    });
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.ok(!log.some((e) => /clone-died|clone-shot/.test(e)));
  });
});
