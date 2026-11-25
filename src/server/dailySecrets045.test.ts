import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_045,
  DAILY_045_SOLUTION,
  WRAITH_REHEARSAL,
} from '../shared/chambers/daily045';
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
import {
  WRAITH_SHACKLE,
  isExposed,
  nextRewindAt,
  rewindAt,
  rewindPhaseAt,
} from '../shared/wraith';

/**
 * Daily 45 · Wraith's Double Rewind: no secrets (the doc places no gold).
 * These checks pin the rehearsal's rules (two folds a cycle, the lash, the
 * shackle that cracks it at its next fold) and the cheeses found in the
 * build: one echo sealing and tying before the L2 lash, following an echo
 * across the stone on its break, riding an echo over it, and leaping the
 * drop.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const power = WRAITH_REHEARSAL.power;

/** Plays a part to its end: the sim and its events as `tick:event`. */
const play = (
  level: LevelDef,
  part: Part
): { sim: SimulationState; events: string[] } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    const t = sim.tick;
    stepSimulation(sim, inp);
    events.push(...sim.events.map((e) => `${t}:${e}`));
  }
  return { sim, events };
};

const pick = (events: string[], re: RegExp): string[] =>
  events.filter((e) => re.test(e));

/** P0 at a run, the stone at `hopAt`, the S-spot, a 45° draw from `drawAt`. */
const crossAndShoot = (hopAt: number, drawAt: number): WaypointAction[] => [
  { kind: 'runTo', x: 506 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 1105 },
  { kind: 'waitUntil', tick: hopAt },
  { kind: 'jumpTo', x: 1200 },
  { kind: 'jumpTo', x: 1300 },
  { kind: 'runTo', x: 1374 },
  { kind: 'waitUntil', tick: drawAt },
  { kind: 'fire', up: true },
];

/** Just over the stone at `hopAt` and on to floor B. */
const crossAt = (hopAt: number): WaypointAction[] => [
  ...crossAndShoot(hopAt, 0).slice(0, 6),
  { kind: 'runTo', x: 1420 },
  { kind: 'waitUntil', tick: 820 },
];

const echo1 = DAILY_045_SOLUTION.clones[0]!;

const plainStone = (level: LevelDef): LevelDef => ({
  ...level,
  platforms: level.platforms.map((p) =>
    p.id === 'stone' ? { ...p, crumbleBearsOne: false } : p
  ),
});

void describe("Daily 45 · Wraith's Double Rewind", () => {
  void it('folds twice a cycle, each with its own look-back, clasp and lash', () => {
    assert.equal(rewindAt(power, 480)?.lookBack, 120);
    assert.equal(rewindAt(power, 720)?.lookBack, 240);
    assert.equal(rewindAt(power, 720)?.lash, true);
    assert.equal(rewindAt(power, 960)?.lookBack, 120);
    assert.equal(rewindAt(power, 600), null);
    assert.equal(nextRewindAt(power, 481), 720);
    assert.equal(nextRewindAt(power, 721), 960);
    // S clasps 36 ticks, L clasps 72.
    assert.equal(isExposed(power, 515), true);
    assert.equal(isExposed(power, 516), false);
    assert.equal(isExposed(power, 791), true);
    assert.equal(isExposed(power, 792), false);
    assert.equal(rewindPhaseAt(power, 700).kind, 'windup');
  });

  void it('needs both echoes as decoys: seals S1, L1, S2, then the shackle', () => {
    const { sim, events } = play(DAILY_045, DAILY_045_SOLUTION);
    assert.equal(sim.status, 'escaped', sim.failReason);
    assert.equal(sim.tick, 1441);
    // Three crossings, each mended by the next fold (S1, then L1).
    assert.deepEqual(pick(events, /crumble-shake/), [
      '379:crumble-shake:stone',
      '520:crumble-shake:stone',
      '759:crumble-shake:stone',
    ]);
    assert.deepEqual(pick(events, /wraith-stagger/), [
      '500:wraith-stagger:0:1',
      '742:wraith-stagger:-1:2',
      '980:wraith-stagger:1:3',
    ]);
    assert.deepEqual(pick(events, /wraith-lash:/), [
      '792:wraith-lash:0',
      '1272:wraith-lash:1',
    ]);
    assert.ok(events.includes('1212:chain-tied:-1:post:post-perch'));
    // The break waits for the next fold after the tie.
    assert.ok(events.includes('1440:wraith-anchored:1440'));
    assert.ok(events.includes('1440:wraith-defeated'));
    const sol = solveLevelWithScript(DAILY_045, DAILY_045_SOLUTION);
    assert.equal(
      verifyRun(DAILY_045, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
  });

  void it('hangs its shackle only after seal 3, in a long clasp', () => {
    const sol = solveLevelWithScript(DAILY_045, DAILY_045_SOLUTION);
    const sim = createInitialSimulation(DAILY_045, sol.ghostRuns);
    const ring: Record<number, boolean> = {};
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      const s = (sim.shackles ?? []).find((p) => p.id === WRAITH_SHACKLE);
      ring[sim.tick - 1] = Boolean(s?.hookable);
    }
    assert.equal(ring[750], false, 'L1: only two seals');
    assert.equal(ring[1100], false, 'between clasps');
    assert.equal(ring[1201], true, 'L2: after seal 3');
  });

  void it('lashes the one it marked, anywhere: one echo can decoy only one fold', () => {
    // Alone on the west floor, far from it: still lashed at L1.
    const alone = play(DAILY_045, {
      clones: [],
      finalPlayer: [{ kind: 'wait', ticks: 900 }],
    });
    assert.equal(alone.sim.status, 'failed');
    assert.equal(alone.sim.tick, 792);
    assert.ok(alone.events.includes('792:wraith-lash:-1'));
    // One echo: you seal L1 and S2 (level from the perch) and tie at 1212.
    // With the doc's break at the tie this escaped; the L2 lash takes you.
    const oneEcho = play(DAILY_045, {
      clones: [echo1],
      finalPlayer: [
        ...crossAndShoot(500, 706),
        { kind: 'runTo', x: 1640 },
        { kind: 'jumpTo', x: 1690 },
        { kind: 'jumpTo', x: 1750 },
        { kind: 'jumpTo', x: 1815 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 960 },
        { kind: 'fire' },
        { kind: 'waitForShackle', id: WRAITH_SHACKLE, until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'waitUntil', tick: 1280 },
        { kind: 'runTo', x: 1440 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.ok(oneEcho.events.includes('981:wraith-stagger:-1:3'));
    assert.ok(oneEcho.events.includes('1212:chain-tied:-1:post:post-perch'));
    assert.equal(oneEcho.sim.status, 'failed');
    assert.ok(oneEcho.events.includes('1272:wraith-lash:-1'));
  });

  void it('unmakes an arrow loosed before the snap', () => {
    // Drawn from 455, the arrow leaves before S1 snaps at 480.
    const early = play(DAILY_045, {
      clones: [],
      finalPlayer: [...crossAndShoot(360, 455), { kind: 'wait', ticks: 60 }],
    });
    assert.equal(pick(early.events, /wraith-unmade/).length, 1);
    assert.equal(pick(early.events, /wraith-stagger/).length, 0);
    const onTime = play(DAILY_045, {
      clones: [],
      finalPlayer: [...crossAndShoot(360, 464), { kind: 'wait', ticks: 60 }],
    });
    assert.deepEqual(pick(onTime.events, /wraith-stagger/), [
      '500:wraith-stagger:-1:1',
    ]);
  });

  void it('mends the stone only for a crossing inside a look-back', () => {
    const phaseAt = (hopAt: number, ticks: number[]): string[] => {
      const sol = solveLevelWithScript(DAILY_045, {
        clones: [],
        finalPlayer: crossAt(hopAt),
      });
      const sim = createInitialSimulation(DAILY_045, []);
      const out: string[] = [];
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        if (ticks.includes(sim.tick)) out.push(sim.crumbles.stone!.phase);
      }
      return out;
    };
    // Landed at 379 (S1 looks back to 360): S1 puts it back whole.
    assert.deepEqual(phaseAt(360, [470, 481]), ['gone', 'solid']);
    // Landed at 319: S1 restores it broken, and L1 does again, so it is
    // still gone at 790 (left alone it would have grown back at 649).
    assert.deepEqual(phaseAt(300, [481, 700, 790]), ['gone', 'gone', 'gone']);
  });

  void it('bears one body: nobody follows an echo across on its break', () => {
    const follow = (level: LevelDef) =>
      play(level, { clones: [echo1], finalPlayer: crossAt(370) }).sim;
    const built = follow(DAILY_045);
    assert.equal(built.status, 'failed');
    assert.equal(built.failCause, 'fall');
    // On a plain crumble you landed on it while it shook for echo 1.
    const plain = follow(plainStone(DAILY_045));
    assert.equal(plain.status, 'running');
    assert.equal(plain.player.groundId, 'wr-floor-b');
    // Landing on the same tick as echo 1: it bears you, and echo 1 slips.
    const together = play(DAILY_045, {
      clones: [echo1],
      finalPlayer: crossAt(360),
    });
    assert.ok(together.events.includes('379:crumble-slip:stone:0'));
    assert.equal(together.sim.ghosts[0]!.alive, false);
    assert.equal(together.sim.player.groundId, 'wr-floor-b');
  });

  void it('roofs the drop: no leap over it, no ride on a head', () => {
    const leap: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 506 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1112 },
        { kind: 'jumpTo', x: 1330 },
        { kind: 'runTo', x: 1420 },
        { kind: 'wait', ticks: 30 },
      ],
    };
    assert.equal(play(DAILY_045, leap).sim.status, 'failed');
    const noArch: LevelDef = {
      ...DAILY_045,
      platforms: DAILY_045.platforms.filter((p) => p.id !== 'wr-arch'),
    };
    const open = play(noArch, leap).sim;
    assert.equal(open.status, 'running');
    assert.equal(open.player.groundId, 'wr-floor-b');
  });
});
