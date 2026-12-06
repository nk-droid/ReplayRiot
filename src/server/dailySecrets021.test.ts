import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_RIGHT } from '../shared/api';
import { DAILY_021, DAILY_021_SOLUTION } from '../shared/chambers/daily021';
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
 * daily-021 (The Gaol Yard) has no secrets (no gold in the Rift). These are
 * the doc's solvability checks and the fewer-echo holes the build closes.
 */
const SOL = DAILY_021_SOLUTION;
const PULLER_A = SOL.clones[0]!.actions;
const PULLER_B = SOL.clones[1]!.actions;
/** Echo 2's door job: from the walk east to the tie at T2. */
const DOOR = PULLER_B.slice(
  PULLER_B.findIndex((a) => a.kind === 'runTo' && a.x === 1100)
);
/** Your route from the hop onto the ballast to the portal. */
const RUNNER_ON = SOL.finalPlayer.slice(
  SOL.finalPlayer.findIndex((a) => a.kind === 'jumpTo')
);
/** Swaps X1's cue for a fixed tick (both pullers). */
const pullAt = (actions: WaypointAction[], tick: number): WaypointAction[] =>
  actions.map((a) =>
    a.kind === 'waitForCrusher' && a.id === 'X1' && a.phase === 'up'
      ? { kind: 'waitUntil', tick }
      : a
  );

/** Solves a script and replays the winning run, collecting what happened. */
const play = (script: LevelSolutionScript, level: LevelDef = DAILY_021) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
  const events: string[] = [];
  let p1 = false;
  let lowestW2 = 0;
  let maxX = 0;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
    if (sim.activeSwitches.P1) p1 = true;
    lowestW2 = Math.max(lowestW2, sim.chain?.weights.W2?.y ?? 0);
    maxX = Math.max(maxX, sim.player.x);
  }
  return { sol, sim, events, p1, lowestW2, maxX };
};

void describe('Daily 21 · The Gaol Yard', () => {
  void it('escapes with two echoes, each needed, and nobody dies', () => {
    const { sol, sim, events } = play(SOL);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ghostRuns.length, 2);
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.ok(!events.some((e) => e.startsWith('clone-')));
    assert.ok(events.includes('chain-tied:1:post:T2'));
    assert.equal(
      verifyRun(DAILY_021, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_021, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('cuts both hooks when the pull starts too late in X1’s gap', () => {
    // X1 slams at 140: hooks biting at ≈ 133 can't get the iron under it.
    const late: LevelSolutionScript = {
      clones: [
        { actions: pullAt(PULLER_A, 125) },
        { actions: pullAt(PULLER_B, 125) },
      ],
      finalPlayer: SOL.finalPlayer,
    };
    const { sol, events, p1 } = play(late);
    assert.equal(sol.escaped, false);
    assert.equal(p1, false, 'the ballast never reaches P1');
    assert.ok(
      events.some((e) => e.startsWith('chain-break:') && e.endsWith(':cut'))
    );
  });

  void it('a ballast left under X1 jams it but doesn’t hold P1', () => {
    const short = (actions: WaypointAction[]): WaypointAction[] =>
      actions.map((a) =>
        a.kind === 'chain' && a.action === 'reel' ? { ...a, ticks: 18 } : a
      );
    const { sol, sim, events, p1 } = play({
      clones: [{ actions: short(PULLER_A) }, { actions: short(PULLER_B) }],
      finalPlayer: SOL.finalPlayer,
    });
    const ic = sim.crates.find((c) => c.id === 'IC')!;
    assert.ok(ic.x > 300 && ic.x < 380, `IC under the press (x ${ic.x})`);
    assert.ok(events.includes('crusher-jammed:X1'));
    assert.equal(p1, false);
    assert.equal(sol.escaped, false);
  });

  void it('W2 held from the 80 rung leaves G2 shut (and X2 cuts it)', () => {
    // Echo 2's route onto the 120 rung, then a hop up onto the 80 rung.
    const toR120 = PULLER_B.slice(
      0,
      PULLER_B.findIndex((a) => a.kind === 'jumpTo' && a.x === 1320) + 1
    );
    const { sol, events, lowestW2, maxX } = play({
      clones: [
        { actions: PULLER_A },
        {
          actions: [
            ...toR120,
            { kind: 'jumpTo', x: 1282 },
            { kind: 'waitForCrusher', id: 'X2', phase: 'up' },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 30 },
          ],
        },
      ],
      finalPlayer: SOL.finalPlayer,
    });
    assert.ok(
      Math.abs(lowestW2 - 340) <= 2,
      `W2 down to the 80 hand (${lowestW2})`
    );
    assert.ok(
      events.some((e) => e.startsWith('chain-break:') && e.endsWith(':cut'))
    );
    assert.equal(sol.escaped, false);
    assert.ok(maxX < 1700, 'you never pass G2');
  });

  void it('you can’t be puller B: a blind door echo falls at G1', () => {
    const { sol } = play({
      clones: [
        { actions: PULLER_A },
        {
          actions: [
            { kind: 'runTo', x: 300 },
            { kind: 'waitUntil', tick: 170 },
            { kind: 'jumpTo', x: 490 },
            ...DOOR,
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 262 },
        ...PULLER_A.slice(1),
        ...RUNNER_ON,
      ],
    });
    assert.equal(sol.escaped, false);
    // Echo 2's own run ends in the drop under the absent drawbridge.
    const own = createInitialSimulation(
      DAILY_021,
      sol.ghostRuns.slice(0, 1),
      'hooded-runner'
    );
    for (const inp of sol.ghostRuns[1]!.inputs) {
      if (own.status !== 'running') break;
      stepSimulation(own, inp);
    }
    assert.equal(own.status, 'failed');
    assert.ok(own.player.x > 700 && own.player.x < 1060);
  });

  void it('one echo can’t pull and do the door, even recorded blind', () => {
    // Record the inputs in a mirror yard where one chain drags the ballast
    // as fast as two drag iron, so the echo's inputs fit your final run.
    const mirror: LevelDef = {
      ...DAILY_021,
      crates: DAILY_021.crates.map((c) => ({
        ...c,
        material: 'wood' as const,
      })),
    };
    const sol = solveLevelWithScript(mirror, {
      clones: [{ actions: [{ kind: 'runTo', x: 224 }, ...PULLER_B.slice(1)] }],
      finalPlayer: [
        { kind: 'runTo', x: 262 },
        ...PULLER_A.slice(1),
        ...RUNNER_ON,
      ],
    });
    assert.equal(sol.escaped, true, 'the mirror run works');
    // In its own (real) yard the blind echo walks off the missing bridge,
    // and a recording ends where its echo dies.
    const own = createInitialSimulation(DAILY_021, [], 'hooded-runner');
    for (const inp of sol.ghostRuns[0]!.inputs) {
      if (own.status !== 'running') break;
      stepSimulation(own, inp);
    }
    assert.equal(own.status, 'failed');
    const ghost = {
      ...sol.ghostRuns[0]!,
      inputs: sol.ghostRuns[0]!.inputs.slice(0, own.tick),
    };
    assert.equal(
      verifyRun(DAILY_021, [ghost], sol.winningInputs).escaped,
      false
    );
  });

  void it('nobody can shove the ballast west past the chock', () => {
    const pusher: WaypointAction[] = [
      { kind: 'runTo', x: 250 },
      { kind: 'waitUntil', tick: 50 },
      { kind: 'jumpTo', x: 490 },
      { kind: 'walk', dir: -1, ticks: 70 },
    ];
    const { sim, p1 } = play({
      clones: [{ actions: pusher }, { actions: pusher }],
      finalPlayer: [{ kind: 'wait', ticks: 300 }],
    });
    assert.equal(sim.crates.find((c) => c.id === 'IC')!.x, 400);
    assert.equal(p1, false);
  });

  void it('the 300 px drop under G1 can’t be jumped', () => {
    const level: LevelDef = { ...DAILY_021, spawn: { x: 560, y: 422 } };
    for (let jumpAt = 40; jumpAt < 70; jumpAt += 1) {
      const sim = createInitialSimulation(level, [], 'hooded-runner');
      for (let t = 0; t < 200 && sim.status === 'running'; t += 1) {
        const jump = t >= jumpAt && t < jumpAt + 18 ? INPUT_JUMP : 0;
        stepSimulation(sim, INPUT_RIGHT | jump);
        if (sim.player.onGround && sim.player.x > 780) break;
      }
      assert.notEqual(sim.status, 'running', `jump at ${jumpAt} lands across`);
    }
  });
});
