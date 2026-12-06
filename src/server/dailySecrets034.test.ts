import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { block } from '../shared/chambers/build';
import { DAILY_034, DAILY_034_SOLUTION } from '../shared/chambers/daily034';
import { feralTarget } from '../shared/feral';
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
 * daily-034 · Contagion: no secrets (the doc places no gold). These checks
 * pin the design instead: the feral's leash passes from you to the healthy
 * echo on K, the echo is bitten only after you have crossed, and the two
 * ferals hold the scale. The cheese found in the build stays closed (clean
 * echoes on the doc's plain plates; an echo's head as a step onto U).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** The doc's plates: anyone weighs them. */
const plainPlates = (level: LevelDef): LevelDef => ({
  ...level,
  switches: level.switches.map((sw) => ({ ...sw, feralOnly: false })),
});

/** The doc's east end: floor on past U to a wall at x 1880. */
const openEast = (level: LevelDef): LevelDef => ({
  ...level,
  platforms: level.platforms.map((p) =>
    p.id === 'ct-wall-e'
      ? block('ct-wall-e', 1880, 0, 40)
      : p.id === 'ct-floor'
        ? block('ct-floor', 40, 440, 1840)
        : p
  ),
});

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

const climbToK: WaypointAction[] = [
  { kind: 'wait', ticks: 2 },
  { kind: 'jump' },
  { kind: 'jumpTo', x: 160 },
  { kind: 'jumpTo', x: 240 },
  { kind: 'runTo', x: 800 },
];

const toGallery: WaypointAction[] = [
  { kind: 'runTo', x: 960 },
  { kind: 'jumpTo', x: 1040 },
  { kind: 'jumpTo', x: 1120 },
  { kind: 'jumpTo', x: 1190 },
];

/** The solution with echo 2's drop moved to another tick. */
const dropAt = (tick: number): Part => {
  const [feral, healthy] = DAILY_034_SOLUTION.clones;
  return {
    clones: [
      feral!,
      {
        ...healthy!,
        actions: healthy!.actions.map((a) =>
          a.kind === 'waitUntil' ? { ...a, tick } : a
        ),
      },
    ],
    finalPlayer: DAILY_034_SOLUTION.finalPlayer,
  };
};

void describe('Daily 34 · Contagion', () => {
  void it('hands the leash to the perched echo, then lets the sickness spread', () => {
    const sol = solveLevelWithScript(DAILY_034, DAILY_034_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    const sim = createInitialSimulation(DAILY_034, sol.ghostRuns);
    const at: Record<string, number> = {};
    const leash: Record<number, string> = {};
    let crossedWith = '';
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      const before = sim.player.x + 14;
      stepSimulation(sim, inp);
      for (const e of sim.events) at[e] ??= sim.tick;
      // Whom the feral hunts: you while you lead, echo 2 once it's on K.
      if (sim.tick === 200 || sim.tick === 400) {
        const t = feralTarget(sim, sim.ghosts[0]!);
        leash[sim.tick] = t === sim.player ? 'you' : `echo ${t?.ghostIndex}`;
      }
      // Crossing LX and GK, both plates are held: PF by the feral.
      const now = sim.player.x + 14;
      if (before < 1280 && now >= 1280) {
        crossedWith = `${sim.activeSwitches.pf}/${sim.activeSwitches.pk}`;
        assert.equal(sim.ghosts[0]!.strain, 'feral');
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.deepEqual(leash, { 200: 'you', 400: 'echo 1' });
    assert.equal(crossedWith, 'true/true');
    assert.equal(at['clone-fractured:0:feral'], 87);
    assert.equal(at['switch-on:pk'], 277);
    assert.equal(at['switch-on:pf'], 303);
    // Echo 2 steps off K after you're on U, and is bitten.
    assert.equal(at['switch-off:pk'], 574);
    assert.equal(at['feral-spread:0:1'], 629);
    assert.equal(at['switch-on:hp'], 895);
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'feral'],
        [true, 'feral'],
      ]
    );
    assert.equal(sim.switchLoad.hp, 2, 'two who hunger');
    assert.equal(sim.player.y + 38, 310, 'you escape on U, out of reach');
  });

  void it('needs the bite after the crossing, and the bite itself', () => {
    const replay = (part: Part) => {
      const sol = solveLevelWithScript(DAILY_034, part);
      const sim = createInitialSimulation(DAILY_034, sol.ghostRuns);
      for (const inp of sol.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
      }
      return sim;
    };
    // Too early: GK shuts with you still on the gallery, short of it.
    const early = replay(dropAt(420));
    assert.notEqual(early.status, 'escaped');
    assert.equal(early.player.y + 38, 240);
    assert.ok(early.player.x + 28 <= 1480, 'stopped at GK');
    // Never: you wait on U, and one feral alone can't weigh the scale.
    const never = replay(dropAt(2400));
    assert.notEqual(never.status, 'escaped');
    assert.equal(never.player.y + 38, 310);
    assert.equal(never.activeSwitches.hp, false);
  });

  void it('weighs only ferals on PF and HP, so clean echoes cannot hold them', () => {
    // Echo 1 stands on PF and echo 2 on PK while you cross, then both walk
    // to the scale. No feral at all.
    const clean: Part = {
      clones: [
        {
          roleLabel: 'PF, then HP',
          actions: [
            { kind: 'runTo', x: 800 },
            { kind: 'waitUntil', tick: 560 },
            { kind: 'runTo', x: 1720, maxTicks: 400 },
          ],
        },
        {
          roleLabel: 'PK, then HP',
          actions: [
            ...climbToK,
            { kind: 'waitUntil', tick: 560 },
            { kind: 'runTo', x: 1680, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 60 },
        ...toGallery,
        { kind: 'runTo', x: 1700 },
        { kind: 'wait', ticks: 600 },
      ],
    };
    assert.equal(verified(DAILY_034, clean), false);
    // On the doc's plain plates the two clean echoes were enough.
    assert.equal(verified(plainPlates(DAILY_034), clean), true);
  });

  void it('walls U in, so no echo is a step onto it from the floor', () => {
    // Echo 2 runs to the floor east of U and stands; you hop its head onto
    // U. The feral bites it there and both ferals hold HP: the gallery,
    // PF and PK are never used.
    const step: Part = {
      clones: [
        {
          roleLabel: 'turns feral',
          actions: [{ kind: 'runTo', x: 240 }, { kind: 'wait', ticks: 200 }],
        },
        {
          roleLabel: 'a step east of U',
          actions: [
            { kind: 'runTo', x: 1820, maxTicks: 600 },
            { kind: 'wait', ticks: 900 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1780, maxTicks: 600 },
        { kind: 'jumpTo', x: 1815 },
        { kind: 'jumpTo', x: 1720 },
        { kind: 'runTo', x: 1700 },
        { kind: 'wait', ticks: 900 },
      ],
    };
    assert.equal(verified(DAILY_034, step), false);
    // With the doc's open floor east of U it cleared the chamber.
    assert.equal(verified(openEast(DAILY_034), step), true);
  });
});
