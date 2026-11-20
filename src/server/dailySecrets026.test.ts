import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_026, DAILY_026_SOLUTION } from '../shared/chambers/daily026';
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

/** Solves a script and replays it like the server. */
const solveAndVerify = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(DAILY_026, script);
  return {
    sol,
    v: verifyRun(DAILY_026, sol.ghostRuns, sol.winningInputs),
  };
};

/** Replays a solved script, collecting the first tick of every event. */
const replay = (
  script: LevelSolutionScript
): { sim: SimulationState; at: Record<string, number> } => {
  const sol = solveLevelWithScript(DAILY_026, script);
  const sim = createInitialSimulation(DAILY_026, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at };
};

const ECHO_1 = DAILY_026_SOLUTION.clones[0]!;
const ECHO_2 = DAILY_026_SOLUTION.clones[1]!;
const RUNNER = DAILY_026_SOLUTION.finalPlayer;

/** Echo 1's route up to x 690 on floor B (H1 already in pit 1). */
const TO_FLOOR_B = ECHO_1.actions.slice(0, 6);

void describe('Daily 26 (Bait and Switch): baits and dead man’s plates', () => {
  void it('solves with both echoes alive, each one needed', () => {
    const { sol, v } = solveAndVerify(DAILY_026_SOLUTION);
    assert.equal(v.escaped, true);
    const { sim, at } = replay(DAILY_026_SOLUTION);
    assert.equal(sim.status, 'escaped');
    // Both hounds run off their brinks; no echo is eaten or lost.
    assert.ok(at['hound-off-edge:h1'] !== undefined);
    assert.ok(at['hound-off-edge:h2'] !== undefined);
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.equal(
      Object.keys(at).some((e) => e.startsWith('clone-')),
      false
    );
    // S2 still sleeps when you walk out.
    assert.ok(sim.sentinels.find((s) => s.id === 's2')!.stunTicks > 20);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_026, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('a stunned sentinel over its plate holds nothing: alone, G1 stays shut', () => {
    const sol = solveLevelWithScript(DAILY_026, {
      clones: [],
      finalPlayer: [
        ...TO_FLOOR_B,
        { kind: 'waitForSentinel', sentinelId: 's1', x: 1000, dir: -1 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's1', asleep: true },
        { kind: 'runTo', x: 1146, maxTicks: 200 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const sim = createInitialSimulation(DAILY_026, sol.ghostRuns);
    let stunnedAt = -1;
    let asleepOnPlate = 0;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      const s1 = sim.sentinels.find((s) => s.id === 's1')!;
      if (sim.events.includes('sentinel-stunned:s1')) stunnedAt = sim.tick;
      if (s1.stunTicks > 0 && s1.x >= 892 && s1.x <= 988) asleepOnPlate += 1;
      // P1 counts only you, while you stand on it.
      const cx = sim.player.x + 14;
      assert.equal(
        Boolean(sim.activeSwitches.p1),
        cx >= 890 && cx <= 990 && sim.player.onGround
      );
      assert.ok(sim.player.x + 28 <= 1160.5, 'you never pass G1');
    }
    assert.ok(stunnedAt > 0);
    assert.ok(asleepOnPlate >= 100, 'S1 slept over P1');
  });

  void it('the doc’s route also works: an echo fed to a sentinel over its plate holds it 3 s', () => {
    const feed1: WaypointAction[] = [
      ...TO_FLOOR_B,
      { kind: 'waitForSentinel', sentinelId: 's1', x: 1060, dir: -1 },
      { kind: 'runTo', x: 905, maxTicks: 200 },
      { kind: 'wait', ticks: 120 },
    ];
    const feed2: WaypointAction[] = [
      ...ECHO_2.actions.slice(0, 14),
      { kind: 'waitForSentinel', sentinelId: 's2', x: 1760, dir: 1 },
      { kind: 'jumpTo', x: 1600 },
      { kind: 'runTo', x: 1640, maxTicks: 200 },
      { kind: 'wait', ticks: 120 },
    ];
    const runner: WaypointAction[] = [
      ...RUNNER.slice(0, 7),
      { kind: 'runTo', x: 1225 },
      { kind: 'waitForSentinel', sentinelId: 'h2', gone: true },
      { kind: 'jumpTo', x: 1380 },
      { kind: 'runTo', x: 1530 },
      { kind: 'waitForSentinel', sentinelId: 's2', asleep: true },
      { kind: 'jumpTo', x: 1590 },
      { kind: 'runTo', x: 1850, maxTicks: 200 },
    ];
    const script = {
      clones: [{ actions: feed1 }, { actions: feed2 }],
      finalPlayer: runner,
    };
    const { v } = solveAndVerify(script);
    assert.equal(v.escaped, true);
    const { at } = replay(script);
    assert.ok(at['clone-devoured:0:s1'] !== undefined);
    assert.ok(at['clone-devoured:1:s2'] !== undefined);
  });

  void it('the last echo holds P2 for you; late, it becomes S2’s meal, then the doze runs out', () => {
    /** You, dawdling `ticks` in the pen before climbing out. */
    const late = (ticks: number): LevelSolutionScript => {
      const actions = [...RUNNER];
      actions.splice(11, 0, { kind: 'wait', ticks });
      return { clones: DAILY_026_SOLUTION.clones, finalPlayer: actions };
    };
    // 2 s late: S2 wakes and eats echo 2 on P2; its 3 s doze holds the plate.
    const { sim, at } = replay(late(120));
    assert.equal(sim.status, 'escaped');
    assert.ok(at['clone-devoured:1:s2'] !== undefined);
    // 5 s late: the doze is over and G2 is shut.
    assert.equal(solveAndVerify(late(300)).v.escaped, false);
  });

  void it('H2 never sees you on the sill: the pen is the only stage for its charge', () => {
    const { at } = replay({
      clones: [ECHO_1],
      finalPlayer: [
        ...RUNNER.slice(0, 8),
        { kind: 'runTo', x: 1236 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.ok(at['switch-on:p1'] !== undefined);
    assert.equal(at['hound-growl:h2'], undefined);
  });

  void it('the balcony is no way round H1: a running jump off its end falls short', () => {
    const { sim } = replay({
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 306 },
        { kind: 'jumpTo', x: 900, maxTicks: 200 },
      ],
    });
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failReason?.includes('Abyss'), true);
  });
});
