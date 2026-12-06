import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_050, DAILY_050_SOLUTION } from '../shared/chambers/daily050';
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
import { waterSurfaceY } from '../shared/water';

/**
 * daily-050 · Buoyancy places no gold or other secret. These checks pin the
 * three tides' doors (W2 leaves its cave only at mid water, W1 lands on the
 * pier and you reach the stair only at high water) and the shortcuts found
 * in the build stay closed: one echo over two tides on the doc's one-body
 * pier plate, a pier echo that ignores the mote, and the rope cut from the
 * raft.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [PILLAR, PIER] = DAILY_050_SOLUTION.clones;
const RUNNER = DAILY_050_SOLUTION.finalPlayer;

const run = (
  level: LevelDef,
  part: Part
): { sim: SimulationState; at: Record<string, number>; verified: boolean } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified };
};

/** The doc's pier plate: one body (or W1 alone) holds it. */
const docPlate: LevelDef = {
  ...DAILY_050,
  switches: DAILY_050.switches.map((sw) =>
    sw.id === 'p-high' ? { ...sw, weight: 1 } : sw
  ),
};

void describe('Daily 50 · Buoyancy', () => {
  void it('opens one door per tide: W2 out at mid, W1 on and the jump at high', () => {
    const sol = solveLevelWithScript(DAILY_050, DAILY_050_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const sim = createInitialSimulation(DAILY_050, sol.ghostRuns);
    const at: Record<string, number> = {};
    let w2Out = -1;
    let w2OutSurface = 0;
    let pierLoad = 0;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      // The last time each event fired (P-mid flickers as A swims over).
      for (const e of sim.events) at[e] = sim.tick;
      const w2 = sim.crates.find((c) => c.id === 'bu-w2');
      if (w2Out < 0 && w2 && w2.x >= 1500) {
        w2Out = sim.tick;
        w2OutSurface = waterSurfaceY(sim, 'harbor') ?? 0;
      }
      if (sim.events.includes('switch-on:p-high')) {
        pierLoad = sim.switchLoad['p-high'] ?? 0;
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.equal(at['level-escaped'], 872);
    // W2 cleared the lip (bottom 315) and the sill (top 400) at mid water.
    assert.ok(w2OutSurface >= 331 && w2OutSurface <= 384, `${w2OutSurface}`);
    assert.ok(w2Out > 0 && w2Out < 700);
    // Echo A holds the pillar and cuts the rope; the iron sinks onto P-deep.
    assert.equal(at['switch-on:p-mid'], 605);
    assert.ok(sim.activeSwitches['p-mid'] && sim.activeSwitches['p-deep']);
    assert.equal(at['crate-cut:bu-iron'], 658);
    assert.equal(at['switch-on:p-deep'], 713);
    // Echo B kills the mote, then W1 + B weigh the two-body pier plate.
    assert.equal(at['mote-destroyed:bu-mote:1'], 768);
    assert.equal(at['switch-on:p-high'], 807);
    assert.equal(pierLoad, 2);
    assert.equal(waterSurfaceY(sim, 'harbor'), 220, 'you leave at high water');
    assert.ok(verifyRun(DAILY_050, sol.ghostRuns, sol.winningInputs).escaped);
  });

  void it('keeps W2 in its cave at high water', () => {
    // Wait out the mid tide on the shoal and hook at high water: the crate
    // is pinned under the roof behind the lip, and the hook passes under it.
    const late: WaypointAction[] = [
      ...RUNNER.slice(0, 5),
      { kind: 'waitForWater', id: 'harbor', above: 221 },
      ...RUNNER.slice(4, 9),
      { kind: 'wait', ticks: 120 },
    ];
    const { sim, at } = run(DAILY_050, { clones: [], finalPlayer: late });
    const w2 = sim.crates.find((c) => c.id === 'bu-w2');
    assert.equal(at['chain-hooked:-1:crate:bu-w2'], undefined);
    assert.equal(w2?.x, 1400, 'still in the cave');
  });

  void it('needs two on the pier plate, so one echo no longer clears it', () => {
    // One echo: the mote and W1 at the first high tide, then down onto the
    // pillar to cut the rope. You pull W2 out at the first mid tide and
    // jump at the second high tide.
    const one: WaypointAction[] = [
      ...(PIER?.actions ?? []).slice(0, -1),
      { kind: 'swimTo', x: 800, until: 'there', maxTicks: 300 },
      { kind: 'swimTo', x: 800, feetY: 600, maxTicks: 300 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 1500 },
    ];
    const patient: WaypointAction[] = [
      ...RUNNER.slice(0, 10),
      { kind: 'wait', ticks: 1200 },
      ...RUNNER.slice(10),
    ];
    const part: Part = { clones: [{ actions: one }], finalPlayer: patient };
    assert.equal(run(DAILY_050, part).verified, false);
    const doc = run(docPlate, part);
    assert.equal(doc.verified, true, 'the doc plate took one echo');
    assert.equal(doc.at['level-escaped'], 2224);
  });

  void it('stalls a pier echo that leaves the mote alive', () => {
    const careless = (PIER?.actions ?? []).filter((a) => a.kind !== 'fire');
    const { at, verified } = run(DAILY_050, {
      clones: [{ actions: PILLAR?.actions ?? [] }, { actions: careless }],
      finalPlayer: RUNNER,
    });
    assert.equal(at['clone-fractured:1:stall'], 782, 'mid-reel');
    assert.equal(at['switch-on:p-high'], undefined);
    assert.equal(verified, false);
  });

  void it('keeps the rope out of your reach: only the west can cut it', () => {
    // Riding W2 at high water you shoot west at the rope.
    const shot: WaypointAction[] = [
      ...RUNNER.slice(0, 11),
      { kind: 'face', dir: -1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 90 },
    ];
    const part: Part = { clones: [], finalPlayer: shot };
    assert.equal(run(DAILY_050, part).at['crate-cut:bu-iron'], undefined);
    // With the doc's cave (no wall above its roof) the arrow cut it.
    const open: LevelDef = {
      ...DAILY_050,
      platforms: DAILY_050.platforms.map((p) =>
        p.id === 'bu-cave-back' ? { ...p, y: 240, height: 240 } : p
      ),
    };
    assert.ok(run(open, part).at['crate-cut:bu-iron']);
  });
});
