import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_098, STAGE_098_SOLUTION } from '../shared/chambers/stage098';
import type { LevelDef } from '../shared/levels';
import { cageLiftTravel } from '../shared/lifts';
import {
  solveLevelWithScript,
  type ScriptedSolution,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * A floor at y 500. Bell `lab` (80 x 80) rests on the floor in the west
 * corner (x 40-120, top 420). Treadle `pw` at x 420-500, the hook mark at
 * hand x 549, winch `wn` at x 600 (knot 600, 481), cage x 640-760 with its
 * top at 300 at rest and 500 at the bottom: 200 px of travel. Its ring hangs
 * 10 px under the cage floor, (700, 330) at rest: a 45° throw from the hook
 * mark bites it at 214 px. A stone shelf at y 300 east of the shaft holds
 * the exit: only the cage gets you there.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'lift-lab',
  dayLabel: 'Lab',
  title: 'Lift Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 186, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    { id: 'shelf', x: 760, y: 300, width: 200, height: 20, style: 'stone' },
  ],
  switches: [
    {
      id: 'pw',
      x: 420,
      y: 500,
      width: 80,
      color: 'amber',
      label: 'Treadle',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 900,
    y: 300,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { tier: 2, ratchet: true },
  winches: [{ id: 'wn', x: 600, y: 500, plateId: 'pw' }],
  cageLifts: [
    {
      id: 'lab',
      cage: { x: 640, w: 120, topY: 300, bottomY: 500 },
      bell: { x: 40, w: 80, h: 80, restY: 420 },
      pulleys: [
        { x: 700, y: 120 },
        { x: 80, y: 120 },
      ],
    },
  ],
  ...patch,
});

/** Hook the ring from the mark, tie at the winch, tread it all the way down. */
const WIND: WaypointAction[] = [
  { kind: 'runTo', x: 549 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'runTo', x: 596 },
  { kind: 'chain', action: 'tie' },
  { kind: 'runTo', x: 460 },
  { kind: 'waitForLift', id: 'lab', min: 200 },
];
/** Step off the treadle, back to the knot, hold a while, then untie. */
const UNTIE: WaypointAction[] = [
  { kind: 'runTo', x: 596 },
  { kind: 'wait', ticks: 40 },
  { kind: 'chain', action: 'untie' },
  { kind: 'wait', ticks: 5 },
];

type Frame = {
  tick: number;
  travel: number;
  px: number;
  py: number;
  alive: boolean;
  events: string[];
};

/** Replays a solution's final run, one frame per tick. */
const replay = (level: LevelDef, sol: ScriptedSolution): Frame[] => {
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const out: Frame[] = [];
  for (const input of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    out.push({
      tick: sim.tick,
      travel: cageLiftTravel(sim, 'lab'),
      px: sim.player.x,
      py: sim.player.y,
      alive: sim.player.alive,
      events: [...sim.events],
    });
  }
  return out;
};

const tickOf = (frames: Frame[], event: string): number =>
  frames.find((f) => f.events.includes(event))?.tick ?? -1;

void describe('counterweight lifts and winch posts', () => {
  void it('one Chain II on the ring is too heavy: the lift stays, the reeler is hauled', () => {
    const level = lab();
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 549 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 20 },
      ],
    });
    const frames = replay(level, sol);
    assert.ok(tickOf(frames, 'chain-hooked:-1:lift:lab') > 0);
    assert.ok(tickOf(frames, 'chain-heavy:-1:lift:lab') > 0);
    assert.ok(frames.every((f) => f.travel === 0));
    // Hauled up toward the ring.
    assert.ok(frames[frames.length - 1]!.py < 462 - 20);
  });

  void it('treading the plate with no chain tied spins the winch empty', () => {
    const level = lab();
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 460 },
        { kind: 'wait', ticks: 90 },
      ],
    });
    const frames = replay(level, sol);
    assert.ok(tickOf(frames, 'switch-on:pw') > 0);
    assert.ok(frames.every((f) => f.travel === 0));
  });

  void it('a tied, treaded winch winds the cage down; it holds off the treadle; untied it runs home', () => {
    const level = lab();
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [...WIND, ...UNTIE, { kind: 'wait', ticks: 60 }],
    });
    const frames = replay(level, sol);
    const tied = tickOf(frames, 'chain-tied:-1:winch:wn');
    const turn = tickOf(frames, 'winch-turn:wn');
    const leave = tickOf(frames, 'lift-leave:lab');
    const bottom = tickOf(frames, 'lift-bottom:lab');
    const untied = frames.find((f) =>
      f.events.some((e) => e.startsWith('chain-untied:-1'))
    )!.tick;
    const rest = tickOf(frames, 'lift-rest:lab');
    assert.ok(tied > 0 && turn > tied && leave >= turn);
    // 200 px at 6 px a tick (360 px/s).
    assert.ok(bottom - leave <= 34, `down in ${bottom - leave} ticks`);
    // Off the treadle it holds (no pull, no return) until the untie.
    const held = frames.filter((f) => f.tick > bottom && f.tick < untied);
    assert.ok(held.length > 40);
    assert.ok(held.every((f) => f.travel === 200));
    // Untied, it runs back at 240 px/s: 200 px in 50 ticks.
    assert.ok(rest - untied >= 49 && rest - untied <= 52, `${rest - untied}`);
    assert.equal(frames[frames.length - 1]!.travel, 0);
  });

  void it('riders: the bell carries you up as the cage comes down, and back', () => {
    const level = lab({ spawn: { x: 66, y: 382 } });
    const sol = solveLevelWithScript(level, {
      clones: [{ actions: [...WIND, ...UNTIE] }],
      finalPlayer: [{ kind: 'wait', ticks: 420 }],
    });
    const frames = replay(level, sol);
    const bottom = tickOf(frames, 'lift-bottom:lab');
    const rest = tickOf(frames, 'lift-rest:lab');
    assert.ok(bottom > 0 && rest > bottom);
    const up = frames.find((f) => f.tick === bottom + 5)!;
    // Feet on the raised crown (420 - 200).
    assert.ok(Math.abs(up.py + 38 - 220) < 0.5, `${up.py + 38}`);
    const home = frames.find((f) => f.tick === rest + 5)!;
    assert.ok(Math.abs(home.py + 38 - 420) < 0.5, `${home.py + 38}`);
  });

  void it('an echo winds the cage down and unties it while you ride it up to the exit (verifyRun)', () => {
    const level = lab();
    const sol = solveLevelWithScript(level, {
      clones: [{ actions: [...WIND, ...UNTIE] }],
      finalPlayer: [
        { kind: 'runTo', x: 620 },
        { kind: 'waitForLift', id: 'lab', min: 200 },
        { kind: 'runTo', x: 700 },
        { kind: 'waitForLift', id: 'lab', max: 0 },
        { kind: 'runTo', x: 900 },
      ],
    });
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped);
    // Without the echo's untie the cage never comes back up.
    const noUntie = solveLevelWithScript(level, {
      clones: [{ actions: [...WIND, { kind: 'runTo', x: 596 }] }],
      finalPlayer: [
        { kind: 'runTo', x: 620 },
        { kind: 'waitForLift', id: 'lab', min: 200 },
        { kind: 'runTo', x: 700 },
        { kind: 'wait', ticks: 300 },
        { kind: 'runTo', x: 900 },
      ],
    });
    assert.equal(noUntie.escaped, false);
  });

  void it('a sinking cage pushes a body under it out sideways', () => {
    const level = lab({ spawn: { x: 686, y: 462 } });
    const sol = solveLevelWithScript(level, {
      clones: [{ actions: WIND }],
      finalPlayer: [{ kind: 'wait', ticks: 300 }],
    });
    const frames = replay(level, sol);
    assert.ok(tickOf(frames, 'lift-bottom:lab') > 0);
    const last = frames[frames.length - 1]!;
    assert.ok(last.alive);
    assert.ok(last.px >= 760 || last.px + 28 <= 640, `x ${last.px}`);
  });

  void it('two Chain II reels from the same side move it; let go, it returns', () => {
    const level = lab({
      braces: [{ id: 'br', x: 529, y: 500, width: 40 }],
    });
    const pull: WaypointAction[] = [
      { kind: 'runTo', x: 549 },
      { kind: 'face', dir: 1 },
      { kind: 'wait', ticks: 20 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'wait', ticks: 10 },
      { kind: 'chain', action: 'reel', ticks: 30 },
      { kind: 'chain', action: 'release' },
    ];
    const sol = solveLevelWithScript(level, {
      clones: [{ actions: pull }],
      finalPlayer: [...pull, { kind: 'wait', ticks: 80 }],
    });
    const frames = replay(level, sol);
    const most = Math.max(...frames.map((f) => f.travel));
    assert.ok(most >= 60, `travel ${most}`);
    assert.equal(frames[frames.length - 1]!.travel, 0);
    // Alone (no echo), the same reel doesn't move it.
    const solo = solveLevelWithScript(level, { clones: [], finalPlayer: pull });
    assert.ok(replay(level, solo).every((f) => f.travel === 0));
  });
});

/** Stage 98 with echo 1's untie moved to `untie` and echo 2's tie to `tie`. */
const stage98Clones = (
  untie: number,
  tie: number
): Array<{ actions: WaypointAction[] }> =>
  STAGE_098_SOLUTION.clones.map((c, i) => ({
    actions: c.actions.map((a) =>
      a.kind === 'waitUntil' ? { ...a, tick: i === 0 ? untie : tie } : a
    ),
  }));

/** Plays a solution's final run; the runner's highest feet and the gold. */
const playFinal = (sol: ScriptedSolution) => {
  const sim = createInitialSimulation(STAGE_098, sol.ghostRuns);
  let top = Infinity;
  for (const input of sol.winningInputs) {
    stepSimulation(sim, input);
    top = Math.min(top, sim.player.y + 38);
  }
  return { sim, top, gold: Boolean(sim.goldFragmentCollected) };
};

void describe('stage 98: Counterweight Cathedral', () => {
  void it('solves with both echoes; the server verify passes; no echo takes the gold', () => {
    const sol = solveLevelWithScript(STAGE_098, STAGE_098_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_098, sol.ghostRuns, sol.winningInputs).escaped);
    assert.equal(playFinal(sol).gold, false);
  });

  void it('without echo 1’s untie you never leave the nave', () => {
    const clones = stage98Clones(222, 506);
    clones[0]!.actions = clones[0]!.actions.filter(
      (a) => !(a.kind === 'chain' && a.action === 'untie')
    );
    const sol = solveLevelWithScript(STAGE_098, {
      clones,
      finalPlayer: STAGE_098_SOLUTION.finalPlayer,
    });
    assert.equal(sol.escaped, false);
    assert.ok(playFinal(sol).top > 1360);
  });

  void it('the untier can’t catch C1: untie at the post and jump for the cage', () => {
    const pre = solveLevelWithScript(STAGE_098, {
      clones: [],
      finalPlayer: [
        ...STAGE_098_SOLUTION.clones[0]!.actions.slice(0, 7),
        { kind: 'runTo', x: 614 },
      ],
    });
    for (let k = 0; k <= 2; k += 1) {
      const sim = createInitialSimulation(STAGE_098, []);
      for (const input of pre.winningInputs) stepSimulation(sim, input);
      let untied = false;
      for (let t = 0; t < 120; t += 1) {
        let input: InputBitmask = INPUT_RIGHT;
        if (t < 18) input |= INPUT_JUMP;
        if (t === k) input |= INPUT_CHAIN;
        stepSimulation(sim, input);
        untied ||= sim.events.some((e) => e.startsWith('chain-untied'));
      }
      if (!untied) continue;
      assert.equal(cageLiftTravel(sim, 'cc-lift1'), 0);
      assert.equal(sim.player.y + 38, 1580, `jump +${k}`);
    }
  });

  void it('an Echo Vault off BW2’s resting crown falls short of L2', () => {
    const e2 = STAGE_098_SOLUTION.finalPlayer.slice(0, 11);
    for (const d of [8, 14, 20, 24, 26]) {
      const sol = solveLevelWithScript(STAGE_098, {
        clones: [
          stage98Clones(222, 506)[0]!,
          {
            actions: [
              ...e2,
              { kind: 'runTo', x: 540 },
              { kind: 'jumpTo', x: 440 },
              { kind: 'waitUntil', tick: 560 },
              { kind: 'jump' },
            ],
          },
        ],
        finalPlayer: [
          ...e2,
          { kind: 'runTo', x: 540 },
          { kind: 'jumpTo', x: 446 },
          { kind: 'waitUntil', tick: 515 },
          { kind: 'jump' },
          { kind: 'waitUntil', tick: 560 + d },
          { kind: 'jumpTo', x: 300 },
          { kind: 'wait', ticks: 40 },
        ],
      });
      const top = playFinal(sol).top;
      assert.ok(top < 900, `no vault at d ${d}: ${top}`);
      assert.ok(top > 770, `vault at d ${d} reached ${top}`);
    }
  });

  void it('secret: ride BW1 up for the gold, drop west and board C1 (untie 2.8 s later)', () => {
    const fin = STAGE_098_SOLUTION.finalPlayer;
    const sol = solveLevelWithScript(STAGE_098, {
      clones: stage98Clones(390, 674),
      finalPlayer: [
        { kind: 'jumpTo', x: 140 },
        { kind: 'runTo', x: 126 },
        { kind: 'waitForLift', id: 'cc-lift1', min: 150 },
        { kind: 'walk', dir: -1, ticks: 6 },
        { kind: 'runTo', x: 752 },
        ...fin.slice(
          fin.findIndex((a) => a.kind === 'waitForLift' && a.max === 0)
        ),
      ],
    });
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(playFinal(sol).gold);
    const v = verifyRun(STAGE_098, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped && v.goldFragmentCollected);
  });
});
