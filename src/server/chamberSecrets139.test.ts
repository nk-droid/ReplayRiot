import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_139, STAGE_139_SOLUTION } from '../shared/chambers/stage139';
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

const [STEP, CLIMBER] = STAGE_139_SOLUTION.clones.map((c) => c.actions) as [
  WaypointAction[],
  WaypointAction[],
];

const clones = (...actions: WaypointAction[][]) =>
  actions.map((a, i) => ({ roleLabel: `echo ${i + 1}`, actions: a }));

/** Solves a script and replays it like the server; also returns the events. */
const run = (script: LevelSolutionScript, level: LevelDef = STAGE_139) => {
  const sol = solveLevelWithScript(level, script);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events.map((e) => `${sim.tick} ${e}`));
  }
  return { sol, v, events, sim };
};

/** The climber leaving the seam after `ticks` (the solution waits 130). */
const climberAfter = (ticks: number): WaypointAction[] => [
  { kind: 'wait', ticks },
  ...CLIMBER.slice(1),
];

/** Cross on echo 1, wait under the pedestal for PR, walk out. */
const CROSS: WaypointAction[] = [
  { kind: 'runTo', x: 1226 },
  { kind: 'waitUntil', tick: 178 },
  { kind: 'jumpTo', x: 1400 },
  { kind: 'jumpTo', x: 1590 },
  { kind: 'runTo', x: 1790 },
  { kind: 'waitForSwitch', switchId: 'PR', maxTicks: 900 },
  { kind: 'runTo', x: 1866, maxTicks: 200 },
];

void describe('Stage 139: The Inverted Gate', () => {
  void it('the scripted solution escapes; both echoes mirror on the seam and echo 2 is never purified', () => {
    const { v, events } = run(STAGE_139_SOLUTION);
    assert.equal(v.escaped, true);
    assert.ok(events.some((e) => e.endsWith('clone-fractured:0:mirror')));
    assert.ok(events.some((e) => e.endsWith('clone-fractured:1:mirror')));
    assert.ok(!events.some((e) => e.includes('clone-purified')));
    assert.ok(!events.some((e) => /clone-(died|shot|shattered|lost)/.test(e)));
    assert.equal(v.goldFragmentCollected, undefined);
    // Echo 2 is on PR in the dark (340–519) and stays clear of the lamp.
    const on = events.find((e) => e.endsWith('switch-on:PR'));
    const t = Number(on?.split(' ')[0]);
    assert.ok(t > 340 && t < 519, `PR at ${t}`);
  });

  void it('the lintel gold: up the amber stair, a running jump off PL', () => {
    const { v } = run({
      clones: STAGE_139_SOLUTION.clones,
      finalPlayer: [
        { kind: 'runTo', x: 300 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'jumpTo', x: 220 },
        { kind: 'runTo', x: 175 },
        { kind: 'jumpTo', x: 70 },
        { kind: 'runTo', x: 70 },
        { kind: 'runTo', x: 150 },
        { kind: 'runTo', x: 1226, maxTicks: 600 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'jumpTo', x: 1590 },
        { kind: 'runTo', x: 1790 },
        { kind: 'waitForSwitch', switchId: 'PR', maxTicks: 400 },
        { kind: 'runTo', x: 1866, maxTicks: 120 },
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('one echo is not enough: riding the climber across, it stops at the cyan screen', () => {
    const { v, sim } = run({
      clones: clones(CLIMBER),
      finalPlayer: [
        { kind: 'jumpTo', x: 960 },
        { kind: 'wait', ticks: 330 },
        { kind: 'runTo', x: 1790 },
        { kind: 'waitForSwitch', switchId: 'PR', maxTicks: 600 },
        { kind: 'runTo', x: 1866, maxTicks: 200 },
      ],
    });
    assert.equal(v.escaped, false);
    // Alone, the climber never gets past the screen.
    const lone = solveLevelWithScript(STAGE_139, {
      clones: clones(CLIMBER),
      finalPlayer: [{ kind: 'wait', ticks: 900 }],
    });
    const s = createInitialSimulation(STAGE_139, lone.ghostRuns);
    for (let k = 0; k < 900; k += 1) stepSimulation(s, 0);
    assert.ok(s.ghosts[0]!.x + 28 <= 1414, `climber at ${s.ghosts[0]!.x}`);
    assert.equal(sim.activeSwitches['PR'], false);
  });

  void it('the climber must be the newer echo: it stands only on an older one', () => {
    const { v } = run({ clones: clones(CLIMBER, STEP), finalPlayer: CROSS });
    assert.equal(v.escaped, false);
  });

  void it('a climber off the seam before ~1.5 s is purified on the stair in light and turns back', () => {
    const { v, events } = run({
      clones: clones(STEP, climberAfter(80)),
      finalPlayer: CROSS,
    });
    assert.equal(v.escaped, false);
    assert.ok(events.some((e) => e.endsWith('clone-purified:1')));
    for (const w of [95, 200]) {
      const ok = run({
        clones: clones(STEP, climberAfter(w)),
        finalPlayer: CROSS,
      });
      assert.equal(ok.v.escaped, true, `seam wait ${w}`);
    }
  });

  void it('vaulted onto PR, you can’t slip through GR as it closes', () => {
    // Echo 2 waits on the far floor at x 1556 and jumps; you vault off it
    // onto PR and walk east into the gate.
    const launcher: WaypointAction[] = [
      ...climberAfter(110).slice(0, 4),
      { kind: 'runTo', x: 364 },
      { kind: 'waitUntil', tick: 420 },
      { kind: 'jump' },
    ];
    const fin: WaypointAction[] = [
      ...CROSS.slice(0, 4),
      { kind: 'runTo', x: 1556 },
      { kind: 'jumpTo', x: 1556 },
      { kind: 'waitUntil', tick: 434 },
      { kind: 'jumpTo', x: 1775 },
      { kind: 'runTo', x: 1866, maxTicks: 200 },
    ];
    const script = { clones: clones(STEP, launcher), finalPlayer: fin };
    const { v, events } = run(script);
    assert.ok(
      events.some((e) => e.endsWith('switch-on:PR')),
      'you reach PR'
    );
    assert.equal(v.escaped, false);
    // With GR at the doc's x 1800, the closing gate pushed you through.
    const doc: LevelDef = {
      ...STAGE_139,
      platforms: STAGE_139.platforms.map((p) =>
        p.id === 'GR' ? { ...p, x: 1800 } : p
      ),
    };
    assert.equal(run(script, doc).v.escaped, true);
  });
});
