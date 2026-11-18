import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_108, STAGE_108_SOLUTION } from '../shared/chambers/stage108';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const GOLD = STAGE_108.goldFragment!;
const [TURNER, BELLS_ECHO] = STAGE_108_SOLUTION.clones;
const SW = 135;

/** An echo death of any kind (stalls and purifies are fine). */
const DEATH = /clone-(shattered|shorted|died|shot|crushed|drowned)|player-died/;

/** Solves a script; replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_108, script);
  const sim = createInitialSimulation(STAGE_108, sol.ghostRuns);
  const log: string[] = [];
  let taker = '';
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (sim.events.includes('gold-fragment-collected')) {
      const near = (a: { x: number; y: number }) =>
        Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
      taker = near(sim.player) ? 'runner' : 'echo';
      if (sim.ghosts.some(near)) taker = 'echo';
    }
  }
  const v = verifyRun(STAGE_108, sol.ghostRuns, sol.winningInputs);
  return { sol, sim, log, v, taker };
};

/**
 * The gold: the turner waits on LD and fires later; you climb the stair,
 * ring `bl-1` with a jump at LD's west end (the case breaks), hop onto the
 * shelf for the gold, drop back down to the shelter before P1 turns, and
 * go on as in the solution.
 */
const GOLD_ROUTE: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'The turner, firing later',
      actions: [
        ...TURNER!.actions.filter(
          (a) => a.kind !== 'fire' && a.kind !== 'wait'
        ),
        { kind: 'waitUntil', tick: 350 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
      ],
    },
    {
      roleLabel: 'The bell’s echo',
      actions: [{ kind: 'waitUntil', tick: 200 }, ...BELLS_ECHO!.actions],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 100 },
    { kind: 'jumpTo', x: 100 },
    { kind: 'jumpTo', x: 186 },
    { kind: 'jumpTo', x: 230 },
    { kind: 'runTo', x: 196 },
    { kind: 'jump' },
    { kind: 'jumpTo', x: 90 },
    { kind: 'runTo', x: 160 },
    { kind: 'runTo', x: 220 },
    { kind: 'runTo', x: 360 },
    { kind: 'waitForPrism', id: 'pr-chord', angle: SW, maxTicks: 400 },
    ...STAGE_108_SOLUTION.finalPlayer.slice(2),
  ] satisfies WaypointAction[],
};

const centre = (s: SimulationState) => s.player.x + 14;
const steer = (s: SimulationState, x: number): InputBitmask =>
  centre(s) < x - 2 ? INPUT_RIGHT : centre(s) > x + 2 ? INPUT_LEFT : INPUT_NONE;

void describe('Stage 108: solution and secret', () => {
  void it('the solution escapes, needs both echoes, kills none, leaves the gold', () => {
    const { sol, sim, log, v } = play(STAGE_108_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.ok(
      !log.some((e) => DEATH.test(e)),
      log.filter((e) => DEATH.test(e)).join()
    );
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.ok(!log.some((e) => /snag|bell-ring:bl-1/.test(e)));
    // One ring: the gate breaks and echo 2 wakes on the same tick.
    const ring = log.find((e) => e.endsWith('bell-ring:bl-2'))!.split(' ')[0];
    assert.ok(log.includes(`${ring} glass-break:cr-gw`));
    assert.ok(log.includes(`${ring} clone-purified:1`));
    for (const drop of [0, 1]) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_108, fewer, sol.winningInputs).escaped,
        false
      );
    }
  });

  void it('the gold: ring bl-1 from LD, hop onto the shelf, then out', () => {
    const { sol, sim, log, v, taker } = play(GOLD_ROUTE);
    assert.equal(sol.escaped, true);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.equal(taker, 'runner');
    assert.ok(log.some((e) => e.endsWith('glass-break:cr-case')));
    assert.ok(!log.some((e) => DEATH.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('the case holds the gold until a bell breaks it', () => {
    // On the shelf with the case whole, nobody takes the gold.
    const sol = solveLevelWithScript(STAGE_108, {
      clones: [],
      finalPlayer: GOLD_ROUTE.finalPlayer.slice(0, 5),
    });
    const sim = createInitialSimulation(STAGE_108, []);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    let nearest = Infinity;
    for (let t = 0; t < 120; t += 1) {
      stepSimulation(sim, steer(sim, 90) | (t < 18 ? INPUT_JUMP : 0));
      const p = sim.player;
      nearest = Math.min(
        nearest,
        Math.hypot(p.x + 14 - GOLD.x, p.y + 19 - GOLD.y)
      );
    }
    assert.ok(nearest <= 30, `nearest ${nearest}`);
    assert.equal(sim.goldFragmentCollected, false);
  });

  void it('no 45° shot from below turns P1: the frost sheath takes it', () => {
    const base = createInitialSimulation(STAGE_108, []);
    for (let x = 250; x <= 450; x += 8) {
      const s0 = structuredClone(base);
      for (let i = 0; i < 200 && Math.abs(centre(s0) - x) > 2; i += 1) {
        stepSimulation(s0, steer(s0, x));
      }
      for (const hold of [0, 18]) {
        for (let rel = 16; rel < 50; rel += 3) {
          const s = structuredClone(s0);
          for (let t = 0; t < rel + 30 && s.status === 'running'; t += 1) {
            let inp: InputBitmask = INPUT_NONE;
            if (t < hold) inp |= INPUT_JUMP;
            if (t >= rel - 16 && t < rel) inp |= INPUT_FIRE;
            stepSimulation(s, inp);
          }
          assert.equal(
            s.prisms!.angles['pr-chord'],
            90,
            `x ${x} ${hold} ${rel}`
          );
        }
      }
    }
  });

  void it('the static stalls a hopping echo short of the plate', () => {
    const turner = solveLevelWithScript(STAGE_108, {
      clones: [TURNER!],
      finalPlayer: [],
    }).ghostRuns[0]!;
    const rec = createInitialSimulation(STAGE_108, [turner]);
    for (let t = 0; t < 700 && rec.status === 'running'; t += 1) {
      let inp: InputBitmask = INPUT_NONE;
      if (t < 120) inp = steer(rec, 410);
      else if (rec.prisms!.angles['pr-chord'] === SW && centre(rec) < 1268) {
        inp = INPUT_RIGHT | (centre(rec) > 900 && t % 55 < 18 ? INPUT_JUMP : 0);
      }
      stepSimulation(rec, inp);
    }
    const hopper = buildGhostRunFromState(rec, 'hopper', 2);
    const sim = createInitialSimulation(STAGE_108, [turner, hopper]);
    for (let t = 0; t < 700; t += 1) stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.ghosts[1]!.strain, 'stall');
    assert.ok(sim.ghosts[1]!.x + 14 < 1240);
    assert.equal(sim.activeSwitches['p-fold'] ?? false, false);
  });
});
