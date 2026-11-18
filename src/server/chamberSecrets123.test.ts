import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_123,
  STAGE_123_SECRET_ROUTES,
  STAGE_123_SOLUTION,
} from '../shared/chambers/stage123';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

type Phase = NonNullable<(typeof STAGE_123_SOLUTION)['segments']>[number];

const GOLD = { x: 3900, y: 96 };

/**
 * Solves one segment's script and replays it: the events, who took the
 * gold, each actor's longest still stretch, and whether every echo is needed.
 */
const play = (segment: number, script: Phase) => {
  const sol = solveLevelWithScript(
    STAGE_123,
    { clones: script.clones, finalPlayer: script.finalPlayer },
    segment
  );
  const opts = { segment };
  const sim = createInitialSimulation(
    STAGE_123,
    sol.ghostRuns,
    'hooded-runner',
    opts
  );
  const log: string[] = [];
  const takers: string[] = [];
  const near = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  const still = Array<number>(sol.ghostRuns.length + 1).fill(0);
  const run = Array<number>(sol.ghostRuns.length + 1).fill(0);
  const last: Array<string | null> = Array<string | null>(
    sol.ghostRuns.length + 1
  ).fill(null);
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (sim.events.includes('gold-fragment-collected')) {
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g)) ? 'echo' : 'runner'
      );
    }
    // Echoes count only while their recording plays; you, all run long.
    [...sim.ghosts, sim.player].forEach((b, i) => {
      const rec = sol.ghostRuns[i];
      if (rec && sim.tick > rec.inputs.length) return;
      const at = `${Math.round(b.x)},${Math.round(b.y)}`;
      run[i] = at === last[i] ? run[i]! + 1 : 0;
      still[i] = Math.max(still[i]!, run[i]!);
      last[i] = at;
    });
  }
  const v = verifyRun(STAGE_123, sol.ghostRuns, sol.winningInputs, opts);
  const needed = sol.ghostRuns.map(
    (_, drop) =>
      !verifyRun(
        STAGE_123,
        sol.ghostRuns.filter((__, i) => i !== drop),
        sol.winningInputs,
        opts
      ).escaped
  );
  return { sol, log, takers, v, needed, still };
};

/** No echo dies, is shot or shattered, and nobody stands still over 3 s. */
const clean = (log: string[], still: number[]) => {
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );
  assert.ok(
    still.every((t) => t <= 180),
    `longest still stretches ${still.join(', ')}`
  );
};

const solo = (finalPlayer: WaypointAction[]): Phase => ({
  clones: [],
  finalPlayer,
});

void describe('stage 123 The Conservatory Gardens: secrets', () => {
  void it('the main solution takes no secret and needs every echo', () => {
    const want = [[true, true], [], [true]];
    STAGE_123_SOLUTION.segments!.forEach((script, segment) => {
      const { v, log, needed, still } = play(segment, script);
      assert.ok(v.escaped, v.failReason);
      assert.ok(!v.goldFragmentCollected, `gold in segment ${segment}`);
      assert.equal(v.collectedInkCaches, undefined);
      assert.deepEqual(needed, want[segment]);
      assert.ok(
        log.some((e) => e.endsWith(`key-part-collected:seal-${segment + 1}`))
      );
      clean(log, still);
    });
  });

  void it('ink cache 1: drift west onto the nook at VA’s top', () => {
    const route = STAGE_123_SECRET_ROUTES.inkNook;
    const { v, needed, log, still } = play(route.segment, route);
    assert.ok(v.escaped, v.failReason);
    assert.deepEqual(v.collectedInkCaches, ['cg-ink-n1']);
    assert.deepEqual(needed, [true, true]);
    clean(log, still);
  });

  void it('ink cache 2: the seal bat dropped on G3 is the step', () => {
    const route = STAGE_123_SECRET_ROUTES.inkPocket;
    const { v, log, still } = play(route.segment, route);
    assert.ok(v.escaped, v.failReason);
    assert.deepEqual(v.collectedInkCaches, ['cg-ink-pocket']);
    assert.ok(log.some((e) => /bat-landed:bt-s/.test(e)));
    clean(log, still);
  });

  void it('gold: ride VE past the terrace into the loft', () => {
    const route = STAGE_123_SECRET_ROUTES.gold;
    const { v, takers, needed, log, still } = play(route.segment, route);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
    assert.deepEqual(takers, ['runner']);
    assert.deepEqual(needed, [true]);
    clean(log, still);
  });

  void it('one echo can’t lift you over the lid bloom to the dome', () => {
    const { log, v } = play(0, {
      clones: [
        {
          actions: [
            { kind: 'rideVent', x: 414 },
            { kind: 'runTo', x: 850 },
            { kind: 'waitUntil', tick: 420 },
            { kind: 'jump' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 40 },
        { kind: 'rideVent', x: 414 },
        { kind: 'runTo', x: 760 },
        { kind: 'jumpTo', x: 850 },
        { kind: 'waitUntil', tick: 444 },
        { kind: 'jumpTo', x: 940, maxTicks: 60 },
        { kind: 'rideVent', x: 930, maxTicks: 100 },
        { kind: 'runTo', x: 1100 },
      ],
    });
    assert.ok(!v.escaped);
    assert.ok(!log.some((e) => e.endsWith('key-part-collected:seal-1')));
  });

  void it('seal 3 is out of reach without a step', () => {
    const { log, v } = play(
      2,
      solo([
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 3640, maxTicks: 200 },
        { kind: 'walk', dir: 1, ticks: 112 },
        { kind: 'jumpTo', x: 4400, maxTicks: 60 },
        { kind: 'walk', dir: 1, ticks: 70 },
        { kind: 'jumpTo', x: 4900, maxTicks: 60 },
        { kind: 'slideTo', x: 5215 },
        { kind: 'jump' },
        { kind: 'jump' },
      ])
    );
    assert.ok(!v.escaped);
    assert.ok(!log.some((e) => e.endsWith('key-part-collected:seal-3')));
  });
});
