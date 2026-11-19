import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE } from '../shared/api';
import {
  STAGE_148,
  STAGE_148_SECRET_ROUTES,
  STAGE_148_SOLUTION,
} from '../shared/chambers/stage148';
import { frozenEchoById, frozenEchoPreview } from '../shared/frozenEchoes';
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
  type SimulationState,
} from '../shared/simulation';

const GOLD = { x: 1360, y: 278 };
const RUNNER = STAGE_148_SOLUTION.finalPlayer;
/** The runner's script up to (not including) the Resonance shot. */
const toShot = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'fire')
);
const toDoor: WaypointAction[] = [
  { kind: 'runTo', x: 2824, maxTicks: 600 },
  { kind: 'wait', ticks: 30 },
];

/** Solves a script and replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript, level: LevelDef = STAGE_148) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
  const log: string[] = [];
  const takers: string[] = [];
  let doorOpen = false;
  let rodeKeeper = false;
  /** The Keeper's memory-line just before the tick it was freed. */
  let lineAtRelease: string | null | undefined;
  const near = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    const before: SimulationState | null =
      frozenEchoById(sim, 'kp')?.phase === 'frozen'
        ? structuredClone(sim)
        : null;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (before && sim.events.some((e) => e.startsWith('frozen-freed:kp'))) {
      lineAtRelease =
        frozenEchoPreview(before, 'kp', (s) => stepSimulation(s, INPUT_NONE))
          ?.onPlate ?? null;
    }
    if (sim.player.groundId === 'frozen-kp') rodeKeeper = true;
    if (['P-K', 'H1', 'H2'].every((id) => sim.activeSwitches[id])) {
      doorOpen = true;
    }
    if (sim.events.includes('gold-fragment-collected')) {
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g)) ? 'echo' : 'runner'
      );
    }
  }
  return { sol, sim, log, takers, doorOpen, lineAtRelease, rodeKeeper };
};

/** No echo dies, is shot, shattered, lost or eaten, and you live. */
const clean = (log: string[]) =>
  assert.ok(
    !log.some((e) =>
      /clone-(died|shot|shattered|lost|devoured|petrified)|player-died|✝/.test(
        e
      )
    ),
    log.filter((e) => /died|shot|shattered|lost|petrif/.test(e)).join(', ')
  );

void describe('stage 148 The Hour Before', () => {
  void it('the main solution: two echoes on H1 and H2, the Keeper freed onto P-K', () => {
    const { sol, sim, log, takers, lineAtRelease } = play(STAGE_148_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    clean(log);
    const v = verifyRun(STAGE_148, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.ok(log.some((e) => e.endsWith('frozen-freed:kp:resonance')));
    assert.ok(log.some((e) => e.endsWith('frozen-stood:kp')));
    const kp = frozenEchoById(sim, 'kp')!;
    assert.equal(kp.phase, 'standing');
    const cx = kp.body.x + 14;
    assert.ok(cx >= 1560 && cx <= 1640, `the Keeper stands on P-K (${cx})`);
    assert.equal(sim.activeSwitches['P-K'], true);
    // You loosed it while its line ended gold on the plate.
    assert.equal(lineAtRelease, 'P-K');
    // Echo 1 holds H1 inside the case, echo 2 H2 atop the cyan stair.
    assert.equal(sim.activeSwitches.H1, true);
    assert.equal(sim.activeSwitches.H2, true);
    assert.equal(sim.ghosts.length, 2, 'the Keeper takes no slot');
    // The gold is left for the secret route.
    assert.deepEqual(takers, []);
  });

  void it('unsolvable without freeing the Keeper: the door never opens', () => {
    const { sol, doorOpen, log } = play({
      ...STAGE_148_SOLUTION,
      finalPlayer: [...toShot, ...toDoor],
    });
    assert.ok(!sol.escaped);
    assert.ok(!doorOpen);
    assert.ok(!log.some((e) => e.includes('frozen-freed')));
  });

  void it('freed outside the gold window it stops beside the plate', () => {
    // Loosed late (the slab already east of x 1404): its line runs past
    // P-K, it stops beyond the plate, and the door stays shut.
    const late = play({
      ...STAGE_148_SOLUTION,
      finalPlayer: [
        ...toShot,
        { kind: 'waitUntil', tick: 400 },
        { kind: 'fire', arrow: 'resonance' },
        ...toDoor,
      ],
    });
    assert.ok(!late.sol.escaped);
    assert.equal(late.lineAtRelease, null);
    const kp = frozenEchoById(late.sim, 'kp')!;
    assert.equal(kp.phase, 'standing');
    assert.ok(kp.body.x + 14 > 1650, `${kp.body.x + 14}`);
    assert.ok(!late.doorOpen);
  });

  void it('secret: ride the Keeper, jump into the alcove, then free it westbound', () => {
    const { sol, log, takers, lineAtRelease, rodeKeeper } = play(
      STAGE_148_SECRET_ROUTES.gold
    );
    assert.ok(sol.escaped, sol.failReason);
    clean(log);
    assert.deepEqual(takers, ['runner']);
    assert.equal(lineAtRelease, 'P-K');
    const v = verifyRun(STAGE_148, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    // You stood on the Keeper's head before the leap.
    assert.ok(rodeKeeper);
  });

  void it('the gold is no plain jump from the floor', () => {
    // Lab: no Keeper and no slab; you jump under and beside the alcove.
    const lab: LevelDef = {
      ...STAGE_148,
      spawn: { x: 1150, y: 382 },
      frozenEchoes: [],
      movers: [],
    };
    for (const x of [1270, 1295, 1310, 1330, 1360, 1390, 1410, 1430, 1460]) {
      for (const dir of [1, -1]) {
        const from = x - dir * 120;
        const sol = solveLevelWithScript(lab, {
          clones: [],
          finalPlayer: [
            { kind: 'runTo', x: from },
            { kind: 'jumpTo', x, maxTicks: 120 },
            { kind: 'wait', ticks: 10 },
          ],
        });
        const sim = createInitialSimulation(lab, []);
        for (const inp of sol.winningInputs) stepSimulation(sim, inp);
        assert.ok(!sim.goldFragmentCollected, `jump to ${x} from ${from}`);
      }
    }
  });
});
