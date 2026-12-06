import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_CHAIN, INPUT_FIRE, INPUT_JUMP, INPUT_LEFT } from '../shared/api';
import { DAILY_058, DAILY_058_SOLUTION } from '../shared/chambers/daily058';
import { dailyBoardScore, dailyUsesRelay } from '../shared/daily';
import { parseGhostRuns, parseInputs } from '../shared/guards';
import { reverifyLeaderboard } from '../shared/leaderboard';
import { segmentMaxClones, type LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  isPlatformSolid,
  MOVE_SPEED,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-058 · Zero Echo places no secret, and it is the first chamber with
 * no echo slots at all. These checks pin the design (four locks, four
 * holders with their own clocks, all on together only as you reach the
 * gate), that a run with no echoes goes end to end (verify, the server's
 * guards, the boards), and that the shortcuts found in the build stay
 * closed: a passing mite on the doc's plain plate, a stunned mite instead of
 * a tied one, a far-east shot at the mite, an early tie, a long tether and
 * a jump over the gate.
 */

const RUNNER = DAILY_058_SOLUTION.finalPlayer;
const POST_X = DAILY_058.posts![0]!.x;
const GATE = DAILY_058.platforms.find((p) => p.id === 'EG')!;

type Run = {
  sim: SimulationState;
  /** The first tick each event fired. */
  at: Record<string, number>;
  inputs: number[];
};

const play = (level: LevelDef, actions: WaypointAction[]): Run => {
  const sol = solveLevelWithScript(level, { clones: [], finalPlayer: actions });
  const sim = createInitialSimulation(level, []);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at, inputs: sol.winningInputs };
};

const escapes = (level: LevelDef, actions: WaypointAction[]): boolean => {
  const sol = solveLevelWithScript(level, { clones: [], finalPlayer: actions });
  return verifyRun(level, [], sol.winningInputs).escaped;
};

/** The crate onto Pc, then up onto the post's plinth. */
const toPost: WaypointAction[] = RUNNER.slice(0, 5);
const tie: WaypointAction[] = [
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
];
/** From the post: over the dais, the bullseye, then wait at x 1220. */
const toGuard: WaypointAction[] = [
  { kind: 'runTo', x: POST_X + 30 },
  { kind: 'jumpTo', x: 870, holdJumpTicks: 30 },
  { kind: 'runTo', x: 944 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 1220 },
];
/** Wait `ticks` at x 1220, shoot the guard, walk out. */
const guardAfter = (ticks: number): WaypointAction[] => [
  { kind: 'wait', ticks },
  { kind: 'fire' },
  { kind: 'runTo', x: 1860, maxTicks: 300 },
];

void describe('Daily 58 · Zero Echo', () => {
  void it('has no echo slots: the run is one live runner, no clones', () => {
    assert.equal(DAILY_058.maxClones, 0);
    // The HUD shows Week 9's two sockets sealed (display only).
    assert.equal(DAILY_058.sealedSlots, 2);
    assert.equal(segmentMaxClones(DAILY_058, 0), 0);
    assert.deepEqual(DAILY_058_SOLUTION.clones, []);
    const sol = solveLevelWithScript(DAILY_058, DAILY_058_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.deepEqual(sol.ghostRuns, []);
    assert.equal(verifyRun(DAILY_058, [], sol.winningInputs).escaped, true);
  });

  void it('holds the four locks together only at the gate, each on its own clock', () => {
    const { sim, at, inputs } = play(DAILY_058, RUNNER);
    assert.equal(sim.status, 'escaped');
    // Longest first: the crate, the tied mite, the bullseye, the guard.
    assert.equal(at['switch-on:Pc'], 82);
    assert.equal(at['chain-hooked:-1:mite:M'], 258);
    assert.equal(at['chain-tied:-1:post:T'], 260);
    assert.equal(at['switch-on:Pm'], 260);
    assert.equal(at['target-lit:TT'], 402);
    assert.equal(at['sentinel-stunned:S'], 495);
    assert.equal(at['switch-on:Ps'], 496);
    assert.equal(at['level-escaped'], 602);
    assert.equal(sim.ghosts.length, 0);

    // Replay it to just past the gate and stand: the clocks run out in
    // order, the guard first (2 s after its stun), then the mite (6 s after
    // the tie), then the bullseye (4 s after its hit). The gate is open
    // only while all four hold.
    const past = createInitialSimulation(DAILY_058, []);
    const after: Record<string, number> = {};
    const open: number[] = [];
    for (let t = 0; t < 700; t += 1) {
      stepSimulation(past, t < 597 ? (inputs[t] ?? 0) : 0);
      for (const e of past.events) after[e] ??= past.tick;
      const all = ['Pc', 'Pm', 'TT', 'Ps'].every(
        (id) => past.activeSwitches[id]
      );
      const shut = isPlatformSolid(GATE, past.activeSwitches, past.crumbles);
      assert.equal(shut, !all, `tick ${past.tick}`);
      if (!shut) open.push(past.tick);
    }
    assert.ok(past.player.x > GATE.x + GATE.width, 'stood past the gate');
    assert.deepEqual([open[0], open[open.length - 1]], [496, 614]);
    assert.equal(open.length, 614 - 496 + 1);
    assert.equal(after['sentinel-woke:S'], 495 + 119);
    assert.equal(after['mite-chewed-free:M'], 260 + 359);
    assert.equal(after['target-out:TT'], 402 + 239);
  });

  void it('goes end to end with no echoes: the server guards and the boards', () => {
    const sol = solveLevelWithScript(DAILY_058, DAILY_058_SOLUTION);
    // The run is all bow and chain: the guard takes every input bit.
    assert.ok(sol.winningInputs.some((i) => (i & INPUT_FIRE) !== 0));
    assert.ok(sol.winningInputs.some((i) => (i & INPUT_CHAIN) !== 0));
    assert.deepEqual(parseInputs(sol.winningInputs, 20_000), sol.winningInputs);
    assert.equal(parseInputs([64], 10), null);
    assert.equal(parseInputs([-1], 10), null);
    // No echo slots: no ghosts, and any ghost is one too many.
    assert.deepEqual(parseGhostRuns([], DAILY_058.maxClones, 20_000), []);
    const ghost = { inputs: [0, 0, 0], attemptNumber: 1 };
    assert.equal(parseGhostRuns([ghost], DAILY_058.maxClones, 20_000), null);
    // A stored run re-verifies with one attempt and no ghosts.
    const [kept] = reverifyLeaderboard(
      [
        {
          rank: 1,
          username: 'u/runner',
          levelId: DAILY_058.id,
          attempts: 1,
          timeMs: 0,
          moves: 16,
          stars: 0,
          skinId: 'hooded-runner',
          ghostRuns: [],
          winningInputs: sol.winningInputs,
        },
      ],
      (id) => (id === DAILY_058.id ? DAILY_058 : null)
    );
    assert.ok(kept);
    assert.equal(kept.attempts, 1);
    assert.equal(kept.timeMs, Math.round((602 * 1000) / 60));
    // Not a relay day: nobody's ghost fills a slot that isn't there.
    assert.equal(dailyUsesRelay(DAILY_058), false);
    assert.ok(dailyBoardScore(0, kept.timeMs) < dailyBoardScore(1, 0));
  });

  void it('ignores a passing mite on Pm, so the chain is needed', () => {
    // No chain: walk the gate during one of the mite's patrol visits.
    const noChain: WaypointAction[] = [
      ...toPost,
      { kind: 'wait', ticks: 50 },
      { kind: 'runTo', x: POST_X + 30 },
      { kind: 'jumpTo', x: 870, holdJumpTicks: 30 },
      { kind: 'runTo', x: 944 },
      { kind: 'fire', up: true },
      { kind: 'runTo', x: 1220 },
      { kind: 'waitForSentinel', sentinelId: 'S', x: 1490, dir: 1 },
      ...guardAfter(0),
    ];
    assert.equal(escapes(DAILY_058, noChain), false);
    // On the doc's plain plate the patrol held it and that was enough.
    const plain: LevelDef = {
      ...DAILY_058,
      switches: DAILY_058.switches.map((sw) =>
        sw.id === 'Pm' ? { ...sw, enemyWeight: undefined } : sw
      ),
    };
    const cheat = play(plain, noChain);
    assert.equal(cheat.sim.status, 'escaped');
    assert.equal(cheat.at['chain-fired:-1:0'], undefined);
  });

  void it('makes a stunned mite too short: from the dais its 3 s never reach the gate', () => {
    // The nearest a level arrow at mite height can come from: the dais's
    // east end, against the lip. Even with the guard gone and nothing to
    // stop for, the dash to the gate outlasts the stun.
    const noGuard: LevelDef = { ...DAILY_058, sentinels: [] };
    const sol = solveLevelWithScript(noGuard, {
      clones: [],
      finalPlayer: [
        ...toPost,
        { kind: 'waitForMite', id: 'M', x: 720, dir: -1 },
        { kind: 'jumpTo', x: 766 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForMite', id: 'M', onSwitch: 'Pm' },
        { kind: 'fire' },
        { kind: 'jumpTo', x: 870 },
        { kind: 'runTo', x: GATE.x - 14 },
      ],
    });
    const sim = createInitialSimulation(noGuard, []);
    const at: Record<string, number> = {};
    let fired = -1;
    let atGate = -1;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      for (const e of sim.events) at[e] ??= sim.tick;
      if (fired < 0 && at['shot-fired:-1:stun:0']) fired = sim.player.x + 14;
      if (atGate < 0 && sim.player.x + 28 >= GATE.x - 4) atGate = sim.tick;
    }
    assert.ok(fired >= 760, `shot from x ${fired}`);
    const woke = at['mite-woke:M']!;
    assert.equal(woke, at['mite-stunned:M']! + 180);
    assert.ok(atGate > 0, 'reached the gate');
    assert.ok(atGate - woke >= 30, `woke ${woke}, at the gate ${atGate}`);
    // Even walking flat out from the shot, with no lip to hop, the gate is
    // more than the stun (3 s, plus the arrow's flight) away.
    const walk = ((GATE.x - 14 - fired) / MOVE_SPEED) * 60;
    assert.ok(walk > 180 + 30, `${walk} ticks`);
  });

  void it('shields the mite from the east floor behind the dais lip', () => {
    // A level arrow loosed on a jump's first tick flies at mite height.
    const shoot = (level: LevelDef): boolean => {
      const sol = solveLevelWithScript(level, {
        clones: [],
        finalPlayer: [
          ...toPost,
          { kind: 'waitForMite', id: 'M', x: 740, dir: 1 },
          { kind: 'runTo', x: POST_X + 25 },
          { kind: 'jumpTo', x: 870, holdJumpTicks: 30 },
          { kind: 'runTo', x: 1100 },
          { kind: 'face', dir: -1 },
          { kind: 'wait', ticks: 30 },
        ],
      });
      const sim = createInitialSimulation(level, []);
      for (const inp of sol.winningInputs) stepSimulation(sim, inp);
      const m = sim.mites[0]!;
      // Loose it so it meets the mite heading west over Pm.
      for (let k = 0; k < 400; k += 1) {
        const meet = m.x - (1.5 * (sim.player.x + 14 - m.x)) / 10;
        if (m.dir === -1 && meet >= 640 && meet <= 690) break;
        stepSimulation(sim, 0);
      }
      stepSimulation(sim, INPUT_FIRE | INPUT_JUMP);
      stepSimulation(sim, INPUT_JUMP | INPUT_LEFT);
      for (let k = 0; k < 80 && m.mode !== 'stunned'; k += 1) {
        stepSimulation(sim, 0);
      }
      // The plate feels it on the next tick.
      stepSimulation(sim, 0);
      return m.mode === 'stunned' && Boolean(sim.activeSwitches['Pm']);
    };
    assert.equal(shoot(DAILY_058), false);
    const noLip: LevelDef = {
      ...DAILY_058,
      platforms: DAILY_058.platforms.filter((p) => p.id !== 'ze-lip'),
    };
    assert.equal(shoot(noLip), true);
  });

  void it('needs the mite tied late in its visit, after its west turn', () => {
    // Tied as it first heads into Pm, it chews free before the guard's
    // next pass over Ps, however long you wait for it.
    const early = (wait: number): WaypointAction[] => [
      ...toPost,
      { kind: 'face', dir: 1 },
      { kind: 'waitForMite', id: 'M', onSwitch: 'Pm', dir: -1 },
      ...tie,
      ...toGuard,
      ...guardAfter(wait),
    ];
    assert.equal(play(DAILY_058, early(0)).at['chain-tied:-1:post:T'], 190);
    for (let wait = 0; wait <= 160; wait += 4) {
      assert.equal(escapes(DAILY_058, early(wait)), false, `wait ${wait}`);
    }
    // Tied after the turn, a whole second of waits works.
    const late = (wait: number): WaypointAction[] => [
      ...toPost,
      { kind: 'face', dir: 1 },
      { kind: 'waitForMite', id: 'M', x: 670, dir: 1 },
      ...tie,
      ...toGuard,
      ...guardAfter(wait),
    ];
    const ok = [10, 30, 50].filter((w) => escapes(DAILY_058, late(w)));
    assert.deepEqual(ok, [10, 30, 50]);
  });

  void it('leaves a long tether off the plate', () => {
    // Hooked east of Pm, the mite strains out there and Pm stays dark.
    const { at } = play(DAILY_058, [
      ...toPost,
      { kind: 'face', dir: 1 },
      { kind: 'waitForMite', id: 'M', x: 735, dir: 1 },
      ...tie,
      { kind: 'wait', ticks: 120 },
    ]);
    assert.ok(at['chain-tied:-1:post:T']! > 0);
    assert.equal(at['switch-on:Pm'], undefined);
  });

  void it('roofs the doorway, so nothing to stand on lifts you over the gate', () => {
    // A crate against the gate: from its top a jump clears 120 px.
    const atGate = (level: LevelDef): LevelDef => ({
      ...level,
      spawn: { x: 1570, y: 382 },
      crates: [{ id: 'C', x: GATE.x - 50, y: 380, size: 40 }],
    });
    const over: WaypointAction[] = [
      { kind: 'jumpTo', x: GATE.x - 30 },
      { kind: 'jumpTo', x: 1760, holdJumpTicks: 30 },
      { kind: 'runTo', x: 1760, maxTicks: 60 },
    ];
    assert.equal(escapes(atGate(DAILY_058), over), false);
    const open: LevelDef = {
      ...DAILY_058,
      platforms: DAILY_058.platforms.filter((p) => p.id !== 'ze-lintel'),
    };
    assert.equal(escapes(atGate(open), over), true);
  });
});
