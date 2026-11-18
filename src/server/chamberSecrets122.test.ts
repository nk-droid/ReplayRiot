import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_122,
  STAGE_122_SECRET_ROUTES,
  STAGE_122_SOLUTION,
} from '../shared/chambers/stage122';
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

const GOLD = { x: 400, y: 356 };

/** Solves a script and replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript, level = STAGE_122) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
  const log: string[] = [];
  const takers: string[] = [];
  const near = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  let peak = 0;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    peak = Math.max(peak, sim.corruption?.exposure[1] ?? 0);
    if (sim.events.includes('gold-fragment-collected')) {
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g)) ? 'echo' : 'runner'
      );
    }
  }
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  const needed = sol.ghostRuns.map(
    (_, drop) =>
      !verifyRun(
        level,
        sol.ghostRuns.filter((__, i) => i !== drop),
        sol.winningInputs
      ).escaped
  );
  return { sol, sim, log, takers, v, needed, peak };
};

/** No echo dies, is shot or shattered, and you live. */
const noDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

const [PETAL, GARDENER] = STAGE_122_SOLUTION.clones;

/** Echo 2's route with the lid work cut out: it rides with FF2 live. */
const NO_LID: WaypointAction[] = [
  { kind: 'wait', ticks: 26 },
  { kind: 'runTo', x: 412 },
  { kind: 'jumpTo', x: 562 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 864 },
  { kind: 'jumpTo', x: 1100 },
  { kind: 'runTo', x: 1300 },
  { kind: 'jumpTo', x: 1430 },
  { kind: 'runTo', x: 1545 },
  { kind: 'waitForMover', moverId: 'rl2', at: 'end', maxTicks: 400 },
  { kind: 'runTo', x: 1680 },
];

void describe('stage 122 Root Cellar', () => {
  void it('the main solution: echo 1 freezes on SB, echo 2 binds the lid', () => {
    const { v, log, needed, peak } = play(STAGE_122_SOLUTION);
    assert.ok(v.escaped, v.failReason);
    assert.ok(!v.goldFragmentCollected);
    assert.deepEqual(needed, [true, true]);
    noDeaths(log);
    assert.ok(log.some((e) => e.endsWith('clone-fractured:0:stall')));
    assert.ok(!log.some((e) => /clone-fractured:1/.test(e)), 'echo 2 turned');
    assert.ok(log.some((e) => /chain-bound:1:crate:cr2:ring:rr2/.test(e)));
    assert.ok(!log.some((e) => e.endsWith('rift-node-bare:ff2')));
    // Echo 2 leaves the grey static with a margin over the 60-tick ring.
    assert.ok(peak <= 50, `echo 2's ring peaked at ${peak}`);
  });

  void it('gold: along the root beam over BG and the canopy bloom', () => {
    const { v, takers, needed, log } = play({
      clones: STAGE_122_SOLUTION.clones,
      finalPlayer: STAGE_122_SECRET_ROUTES.gold,
    });
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
    assert.deepEqual(takers, ['runner']);
    assert.deepEqual(needed, [true, true]);
    noDeaths(log);
  });

  void it('the canopy ledge is out of a jump from the beam’s end', () => {
    const toBeamEnd = STAGE_122_SECRET_ROUTES.gold.slice(
      0,
      STAGE_122_SECRET_ROUTES.gold.findIndex(
        (a) => a.kind === 'waitForBloom' && a.id === 'can'
      )
    );
    for (const from of [656, 662, 668]) {
      const { sim } = play({
        clones: STAGE_122_SOLUTION.clones,
        finalPlayer: [
          ...toBeamEnd,
          { kind: 'waitForBloom', id: 'can', until: 'closes', maxTicks: 300 },
          { kind: 'runTo', x: from },
          { kind: 'jumpTo', x: 400 },
          { kind: 'runTo', x: 400 },
        ],
      });
      assert.ok(!sim.goldFragmentCollected, `jump from ${from}`);
    }
  });

  void it('without the lid echo 2 rides up Feral and leaves pU', () => {
    const { sim, log } = play({
      clones: [PETAL!, { actions: NO_LID }],
      finalPlayer: [{ kind: 'wait', ticks: 900 }],
    });
    const turned = log.find((e) => /rift-fracture:ff2:1/.test(e));
    assert.ok(turned && Number(turned.split(' ')[0]) < 690, turned);
    assert.ok(log.some((e) => e.endsWith('clone-fractured:1:feral')));
    assert.equal(sim.ghosts[1]!.strain, 'feral');
    assert.ok(!sim.activeSwitches.pU);
  });

  void it('an echo can’t cross the cistern on the shy bloom', () => {
    for (const hold of [3, 5, 8, 18]) {
      for (const take of [380, 400, 412]) {
        const { sim } = play({
          clones: [
            {
              actions: [
                { kind: 'runTo', x: 360 },
                { kind: 'waitForBloom', id: 'sb', until: 'opens' },
                { kind: 'runTo', x: take },
                { kind: 'jumpTo', x: 540, holdJumpTicks: hold },
                { kind: 'jumpTo', x: 760 },
                { kind: 'runTo', x: 864 },
              ],
            },
          ],
          finalPlayer: [{ kind: 'wait', ticks: 420 }],
        });
        const echo = sim.ghosts[0]!;
        assert.ok(
          echo.strain === 'stall' || !echo.alive,
          `hold ${hold} from ${take}: crossed to x ${Math.round(echo.x)}`
        );
        assert.ok(echo.x < 700, `hold ${hold} from ${take}`);
      }
    }
  });

  void it('echo 2 needs echo 1: alone it stalls in the cistern', () => {
    const { sim } = play({
      clones: [GARDENER!],
      finalPlayer: [{ kind: 'wait', ticks: 300 }],
    });
    assert.equal(sim.ghosts[0]!.strain, 'stall');
  });

  void it('a crate on pU does not open GU (a body plate)', () => {
    const level = {
      ...STAGE_122,
      crates: [{ id: 'cr2', x: 1660, y: 420, size: 40 }],
    };
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    for (let i = 0; i < 30; i += 1) stepSimulation(sim, 0);
    assert.ok(!sim.activeSwitches.pU);
  });
});
