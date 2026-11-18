import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_116,
  STAGE_116_SECRET_ROUTES,
  STAGE_116_SOLUTION,
} from '../shared/chambers/stage116';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

type Segment = NonNullable<(typeof STAGE_116_SOLUTION)['segments']>[number];

const GOLD = { x: 514, y: 600 };

/** Solves one segment's script and replays it, noting who took the gold. */
const play = (segment: number, script: Segment) => {
  const sol = solveLevelWithScript(
    STAGE_116,
    { clones: script.clones, finalPlayer: script.finalPlayer },
    segment
  );
  const opts = { segment };
  const sim = createInitialSimulation(
    STAGE_116,
    sol.ghostRuns,
    'hooded-runner',
    opts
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
  const v = verifyRun(STAGE_116, sol.ghostRuns, sol.winningInputs, opts);
  const needed = sol.ghostRuns.map(
    (_, drop) =>
      !verifyRun(
        STAGE_116,
        sol.ghostRuns.filter((__, i) => i !== drop),
        sol.winningInputs,
        opts
      ).escaped
  );
  return { sol, log, takers, v, needed };
};

/** No echo dies, is shot or shattered in a run. */
const noEchoDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

void describe('stage 116 The Spire Stair: secrets', () => {
  void it('the main solution takes no gold and loses no echo', () => {
    STAGE_116_SOLUTION.segments!.forEach((script, segment) => {
      const { v, log, needed } = play(segment, script);
      assert.ok(v.escaped, v.failReason);
      assert.ok(!v.goldFragmentCollected, `gold in segment ${segment}`);
      assert.deepEqual(needed, [true, true]);
      noEchoDeaths(log);
    });
  });

  void it('gold: you vault off echo 2’s jump on P2, then climb on', () => {
    const { v, takers, needed, log } = play(1, STAGE_116_SECRET_ROUTES.gold);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
    assert.deepEqual(takers, ['runner']);
    assert.deepEqual(needed, [true, true]);
    noEchoDeaths(log);
  });
});
