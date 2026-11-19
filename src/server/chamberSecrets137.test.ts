import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_137, STAGE_137_SOLUTION } from '../shared/chambers/stage137';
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

const GOLD = { x: 1750, y: 278 };
const ECHO_1 = STAGE_137_SOLUTION.clones[0]!.actions;
const RUNNER = STAGE_137_SOLUTION.finalPlayer;

/** Solves a script and replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_137, script);
  const sim = createInitialSimulation(
    STAGE_137,
    sol.ghostRuns,
    'hooded-runner'
  );
  const log: string[] = [];
  const takers: string[] = [];
  const near = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (sim.events.includes('gold-fragment-collected')) {
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g)) ? 'echo' : 'runner'
      );
    }
  }
  return { sol, sim, log, takers };
};

/** No echo dies, is shot or shattered (or turns feral), and you live. */
const clean = (log: string[]) =>
  assert.ok(
    !log.some((e) =>
      /clone-(died|shot|shattered|lost|devoured|fractured)|player-died/.test(e)
    ),
    log.filter((e) => /died|shot|shattered|lost|fractur/.test(e)).join(', ')
  );

const has = (log: string[], event: RegExp): boolean =>
  log.some((e) => event.test(e));

/** The runner up to letting go of the toppled rook's ring. */
const toRelease = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'chain' && a.action === 'release') + 1
);
/** The runner up to the court (before the rook). */
const toCourt = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'waitForRook')
);

void describe('stage 137 Gatekeepers', () => {
  void it('the main solution: hounds removed for good, a two-chain topple onto HP', () => {
    const { sol, log, takers } = play(STAGE_137_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    clean(log);
    const v = verifyRun(STAGE_137, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    // hd-1 dies on the spikes; hd-2 is knocked off the walkway's edge.
    assert.ok(has(log, /sentinel-destroyed:hd-1:spikes/));
    assert.ok(has(log, /heavy-knock:sentinel:hd-2/));
    assert.ok(has(log, /hound-off-edge:hd-2/));
    assert.ok(has(log, /sentinel-lost:hd-2/));
    // The rook falls across the plate (block centre inside 1660–1740).
    const topple = log.find((e) => /rook-topple:rk:/.test(e))!;
    const blockX = Number(topple.split(':').pop());
    assert.ok(blockX + 40 > 1660 && blockX + 40 < 1740, topple);
    assert.ok(has(log, /switch-on:HP/));
    // The gold is left for the secret route.
    assert.deepEqual(takers, []);
  });

  void it('secret: from the toppled rook onto the ledge, gold, and out the door', () => {
    const { sol, log, takers } = play({
      ...STAGE_137_SOLUTION,
      finalPlayer: [
        ...toRelease,
        { kind: 'jumpTo', x: 1652, holdJumpTicks: 6 },
        { kind: 'jumpTo', x: 1752 },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    });
    assert.ok(sol.escaped, sol.failReason);
    clean(log);
    assert.deepEqual(takers, ['runner']);
    const v = verifyRun(STAGE_137, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
  });

  void it('the gold is no plain jump from the court floor', () => {
    // Lab: the court emptied (no rook, wake or hounds; gate open), you
    // spawn on the court floor and jump under and beside the ledge.
    const lab = {
      ...STAGE_137,
      spawn: { x: 1600, y: 382 },
      rooks: [],
      riftFields: [],
      sentinels: [],
      platforms: STAGE_137.platforms.filter((p) => p.id !== 'G-sally'),
    };
    for (const x of [1690, 1706, 1725, 1750, 1770]) {
      const sol = solveLevelWithScript(lab, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x },
          { kind: 'jump' },
          { kind: 'wait', ticks: 40 },
          { kind: 'jumpTo', x: x + 30 },
          { kind: 'wait', ticks: 40 },
        ],
      });
      const sim = createInitialSimulation(lab, [], 'hooded-runner');
      for (const inp of sol.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
      }
      assert.ok(!sim.goldFragmentCollected, `jump at x ${x}`);
    }
  });

  void it('one echo is not enough', () => {
    // Echo 1 holds the sally plate; you pull the rook alone from the brace.
    const lone = play({
      clones: [{ actions: ECHO_1 }],
      finalPlayer: [
        ...toCourt,
        { kind: 'waitForRook', id: 'rk', x: 1680, dir: 1, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 90 },
        { kind: 'runTo', x: 1840, maxTicks: 200 },
      ],
    });
    assert.ok(!lone.sol.escaped);
    assert.ok(!has(lone.log, /rook-topple/));
    // An echo that clears the hounds can't pass the sally gate itself.
    const solo = play({
      clones: [
        {
          actions: [
            ...ECHO_1,
            { kind: 'runTo', x: 1446 },
            { kind: 'jumpTo', x: 1590 },
            { kind: 'wait', ticks: 60 },
          ] as WaypointAction[],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 10 }],
    });
    const echoRun = solo.sol.ghostRuns[0]!;
    const sim = createInitialSimulation(STAGE_137, [], 'hooded-runner');
    for (const inp of echoRun.inputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
    }
    assert.notEqual(sim.status, 'running');
    assert.ok(sim.player.x + 14 < 1552, `reached x ${sim.player.x + 14}`);
  });
});
