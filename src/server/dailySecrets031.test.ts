import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_031, DAILY_031_SOLUTION } from '../shared/chambers/daily031';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-031 · Mirror Maze: no secrets (the doc places no gold). These checks
 * pin the design instead: both echoes break Mirror on the threshold and
 * their west recordings walk the east hall, the east-only pit and beam bite
 * the reflections, and the cheese found in the build stays closed (an arrow
 * on the field's node darkening the hall for two clean echoes).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** The scripted runner: down the west hall to the exit. */
const runner: WaypointAction[] = [
  { kind: 'waitUntil', tick: 150 },
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 380 },
  { kind: 'runTo', x: 290 },
  { kind: 'jumpTo', x: 150 },
  { kind: 'runTo', x: 74, maxTicks: 600 },
];

/** Clean walks east: PF2 on the floor, and PF1 up the east ladder. */
const toPF2: WaypointAction[] = [
  { kind: 'runTo', x: 1060 },
  { kind: 'jumpTo', x: 1200 },
  { kind: 'runTo', x: 1380 },
  { kind: 'jumpTo', x: 1520 },
  { kind: 'runTo', x: 1846 },
  { kind: 'wait', ticks: 400 },
];
const toPF1: WaypointAction[] = [
  { kind: 'runTo', x: 1060 },
  { kind: 'jumpTo', x: 1230 },
  { kind: 'runTo', x: 1280 },
  { kind: 'waitForLaser', laserId: 'rl', on: false },
  { kind: 'jumpTo', x: 1430 },
  { kind: 'jumpTo', x: 1620 },
  { kind: 'runTo', x: 1800 },
  { kind: 'wait', ticks: 400 },
];

/** Which echoes are lost (fell, burned) replaying a part's final run. */
const lost = (part: Part): number[] => {
  const sol = solveLevelWithScript(DAILY_031, part);
  const sim = createInitialSimulation(DAILY_031, sol.ghostRuns);
  const out: number[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      // Fell (lost) or shattered on a beam (shorted).
      const m = /^clone-(?:lost|shorted):(\d)/.exec(e);
      if (m) out.push(Number(m[1]));
    }
  }
  return out;
};

/** Echo `i`'s solution script with one action swapped (or dropped). */
const tweak = (
  i: number,
  at: (a: WaypointAction) => boolean,
  to: WaypointAction[]
): Part => ({
  ...DAILY_031_SOLUTION,
  clones: DAILY_031_SOLUTION.clones.map((c, k) =>
    k !== i
      ? c
      : {
          ...c,
          actions: c.actions.flatMap((a) => (at(a) ? to : [a])),
        }
  ),
});

void describe('Daily 31 · Mirror Maze', () => {
  void it('breaks both echoes Mirror on the threshold; their reflections hold the plates', () => {
    const sol = solveLevelWithScript(DAILY_031, DAILY_031_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    const sim = createInitialSimulation(DAILY_031, sol.ghostRuns);
    const fractured: Array<{ tick: number; x: number }> = [];
    const pressed: Record<string, number> = {};
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) {
        const f = /^clone-fractured:(\d):mirror$/.exec(e);
        if (f) {
          const g = sim.ghosts[Number(f[1])]!;
          fractured[Number(f[1])] = {
            tick: sim.tick,
            x: g.x + ACTOR_WIDTH / 2,
          };
        }
        const s = /^switch-on:(pf[12])$/.exec(e);
        if (s && pressed[s[1]!] === undefined) pressed[s[1]!] = sim.tick;
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.tick, 455);
    assert.deepEqual(
      fractured.map((f) => f.tick),
      [78, 162]
    );
    // Both on the axis the halls are built about.
    for (const f of fractured) assert.ok(Math.abs(f.x - 960) < 1);
    assert.deepEqual(pressed, { pf1: 302, pf2: 455 });
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'mirror'],
        [true, 'mirror'],
      ]
    );
  });

  void it('turns any echo that walks east Mirror before it reaches a plate', () => {
    const plain: Part = {
      clones: [{ actions: toPF1 }, { actions: toPF2 }],
      finalPlayer: runner,
    };
    assert.equal(verified(DAILY_031, plain), false);
    // Without the static the same walks hold both plates.
    assert.equal(verified({ ...DAILY_031, riftFields: [] }, plain), true);
  });

  void it('makes the recording jump the east-only pit and wait out the east-only beam', () => {
    // Echo 2 walks under A without jumping RP's glyph: its reflection
    // walks into the pit.
    const noJump = tweak(
      1,
      (a) => a.kind === 'jumpTo' && a.x === 690,
      [{ kind: 'runTo', x: 690 }]
    );
    assert.equal(verified(DAILY_031, noJump), false);
    assert.deepEqual(lost(noJump), [1]);
    // Echo 1 leaps for B without waiting for RL: its reflection burns.
    const noWait = tweak(0, (a) => a.kind === 'waitForLaser', []);
    assert.equal(verified(DAILY_031, noWait), false);
    assert.deepEqual(lost(noWait), [0]);
    assert.deepEqual(lost(DAILY_031_SOLUTION), []);
  });

  void it('shields the node, so an arrow cannot darken the hall for clean echoes', () => {
    // Echo 1 looses a 45° stun arrow at the node (960, 40), then both
    // walk east clean while it is dark.
    const dark: Part = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 579 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            ...toPF1,
          ],
        },
        {
          actions: [
            { kind: 'runTo', x: 700 },
            { kind: 'waitUntil', tick: 40 },
            ...toPF2,
          ],
        },
      ],
      finalPlayer: runner,
    };
    assert.equal(verified(DAILY_031, dark), false);
    const unshielded: LevelDef = {
      ...DAILY_031,
      riftFields: (DAILY_031.riftFields ?? []).map((f) => ({
        ...f,
        nodeShielded: false,
      })),
    };
    assert.equal(verified(unshielded, dark), true);
  });
});
