import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_107, STAGE_107_SOLUTION } from '../shared/chambers/stage107';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  TURRET_STUN_TICKS,
  turretRingPoint,
  type TurretDef,
} from '../shared/turrets';

/**
 * A floor at y 420, you spawn at x 60 (centre 74). Turrets, panels, posts
 * and targets are patched in per test.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'turret-lab',
  dayLabel: 'Lab',
  title: 'Turret Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 60, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 940,
    y: 0,
    width: 10,
    height: 10,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 5, resonance: 0 },
  chain: { tier: 2, ratchet: true },
  ...patch,
});

const run = (
  level: LevelDef,
  inputs: InputBitmask[],
  ghosts: GhostRun[] = []
): { sim: SimulationState; events: Array<[number, string]> } => {
  const sim = createInitialSimulation(level, ghosts, 'hooded-runner');
  // Events by step (1-based): a step that kills you ends before its tick.
  const events: Array<[number, string]> = [];
  inputs.forEach((inp, i) => {
    if (sim.status !== 'running') return;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([i + 1, e]);
  });
  return { sim, events };
};

const idle = (n: number): InputBitmask[] => Array(n).fill(0);
const first = (ev: Array<[number, string]>, prefix: string): number =>
  ev.find(([, e]) => e.startsWith(prefix))?.[0] ?? -1;
const all = (ev: Array<[number, string]>, prefix: string): number[] =>
  ev.filter(([, e]) => e.startsWith(prefix)).map(([t]) => t);

const pedestal = (x: number, extra: Partial<TurretDef> = {}): TurretDef => ({
  id: 't',
  x,
  y: 372,
  mount: 'pedestal',
  ...extra,
});

/** A recorded run that walks right `ticks` ticks, then stands. */
const walker = (id: string, ticks: number, total = 1200): GhostRun => {
  const inputs = [...Array(ticks).fill(INPUT_RIGHT), ...idle(total - ticks)];
  return {
    id,
    author: 'lab',
    levelId: 'turret-lab',
    attemptNumber: 1,
    inputs,
    keyframes: [],
    durationTicks: inputs.length,
    moves: 1,
    roleLabel: id,
    skinId: 'hooded-runner',
  };
};

void describe('bolt turrets', () => {
  void it('holds its aim 60 ticks, fires, and its bolt kills you', () => {
    // You stand at centre 74; the turret 300 px east.
    const { sim, events } = run(lab({ turrets: [pedestal(374)] }), idle(200));
    assert.equal(first(events, 'turret-aim:t:-1'), 1);
    assert.equal(first(events, 'turret-fired:t'), 60);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'bolt');
  });

  void it('ignores you out of range, and fires every 150 ticks at a still mark', () => {
    const far = run(lab({ turrets: [pedestal(500)] }), idle(300));
    assert.equal(far.sim.status, 'running');
    assert.equal(first(far.events, 'turret-aim'), -1);
    // Wood between you and it: it sees you, every bolt lodges in the panel.
    const { sim, events } = run(
      lab({
        turrets: [pedestal(374)],
        panels: [{ id: 'pw', x: 200, y: 300, width: 20, height: 120 }],
      }),
      idle(530)
    );
    assert.equal(sim.status, 'running');
    assert.deepEqual(all(events, 'turret-fired:t'), [60, 210, 360, 510]);
    assert.equal(all(events, 'bolt-lodged:pw').length, 4);
    // A bolt hitting a lodged bolt replaces it: still one step.
    assert.equal(sim.stuckArrows.filter((s) => s.panelId === 'pw').length, 1);
  });

  void it('is blind behind stone, below a wall mount, and above a ceiling mount', () => {
    const wall = run(
      lab({
        turrets: [pedestal(374)],
        platforms: [
          ...lab().platforms,
          { id: 'w', x: 200, y: 300, width: 20, height: 120, style: 'stone' },
        ],
      }),
      idle(200)
    );
    assert.equal(first(wall.events, 'turret-aim'), -1);
    // A wall mount at floor level, facing left, with you standing on it.
    const onTop = run(
      lab({
        spawn: { x: 60, y: 340 - 38 },
        platforms: [
          ...lab().platforms,
          { id: 's', x: 40, y: 340, width: 60, height: 10, style: 'stone' },
        ],
        turrets: [{ id: 't', x: 74, y: 400, mount: 'wall' }],
      }),
      idle(200)
    );
    assert.equal(first(onTop.events, 'turret-aim'), -1);
    const ceiling = run(
      lab({ turrets: [{ id: 't', x: 74, y: 440, mount: 'ceiling' }] }),
      idle(100)
    );
    assert.equal(first(ceiling.events, 'turret-aim'), -1);
  });

  void it('tracks the nearest body, echoes before you on a tie', () => {
    // Echo 0 walks 40 ticks east (centre ≈ 230); the turret at 374.
    const { events } = run(lab({ turrets: [pedestal(374)] }), idle(30), [
      walker('e0', 40),
    ]);
    assert.equal(first(events, 'turret-aim:t:0'), 1);
    assert.equal(first(events, 'turret-aim:t:-1'), -1);
    // Two bodies in one spot: the echo is its mark.
    const tie = run(lab({ turrets: [pedestal(374)] }), idle(30), [
      walker('e0', 0),
    ]);
    assert.equal(first(tie.events, 'turret-aim:t:0'), 1);
    assert.equal(first(tie.events, 'turret-aim:t:-1'), -1);
  });

  void it('a jump does not dodge a bolt fired at you', () => {
    // Jump on the tick it fires and keep jumping.
    const inputs = [...idle(59), ...Array(120).fill(INPUT_JUMP)];
    const { sim } = run(lab({ turrets: [pedestal(274)] }), inputs);
    assert.equal(sim.failCause, 'bolt');
  });

  void it('a Stun Arrow darkens it 2.5 s, half within 2 s of waking, then it turns wary', () => {
    const level = lab({ turrets: [pedestal(474, { range: 300 })] });
    // Face right, tap Fire from out of range (400 px).
    const shoot = [INPUT_RIGHT, 0, INPUT_FIRE, 0];
    const inputs = [
      ...shoot,
      ...idle(160),
      INPUT_FIRE,
      ...idle(100),
      INPUT_FIRE,
      ...idle(60),
    ];
    const { events } = run(level, inputs);
    const stuns = all(events, 'turret-stunned:t');
    const wakes = all(events, 'turret-woke:t');
    assert.equal(stuns.length, 2);
    assert.equal(wakes[0]! - stuns[0]!, TURRET_STUN_TICKS);
    assert.equal(wakes[1]! - stuns[1]!, TURRET_STUN_TICKS / 2);
    assert.ok(first(events, 'turret-wary:t') > wakes[1]!);
  });

  void it('its tail ring sits opposite the muzzle, and on top while drooping', () => {
    const sim = createInitialSimulation(
      lab({ turrets: [pedestal(400)] }),
      [],
      'hooded-runner'
    );
    const u = sim.turrets!.units['t']!;
    // Aiming east at a mark: the ring is west of the pivot.
    u.ax = 1;
    u.ay = 0;
    assert.deepEqual(turretRingPoint(sim, 't'), { x: 384, y: 372 });
    // Stunned, it droops: the ring rides on top, inside the housing.
    u.stun = 50;
    assert.deepEqual(turretRingPoint(sim, 't'), { x: 400, y: 356 });
    // Tied, the chain holds the tail: no droop.
    u.locked = { chainId: 1, clock: 0 };
    assert.deepEqual(turretRingPoint(sim, 't'), { x: 384, y: 372 });
  });

  void it('tied off, it fires along knot → pivot 150 ticks after the tie and every 150', () => {
    // Stage 107 does it for real: echo 2 ties T2 at p2.
    const sol = solveLevelWithScript(STAGE_107, STAGE_107_SOLUTION);
    const sim = createInitialSimulation(
      STAGE_107,
      sol.ghostRuns,
      'hooded-runner'
    );
    const ev: Array<[number, string]> = [];
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) ev.push([sim.tick, e]);
    }
    const tied = first(ev, 'turret-locked:t2');
    assert.ok(tied > 0);
    const shots = all(ev, 'turret-fired:t2');
    assert.equal(shots[0], tied + 150);
    assert.equal(shots[1], tied + 300);
    // Each shot lights b2 on the line (p2's knot through the pivot).
    assert.ok(all(ev, 'target-lit:b2').length >= shots.length - 1);
    const u = sim.turrets!.units['t2']!;
    const knot = { x: 1270, y: 401 };
    const d = Math.hypot(1350 - knot.x, 372 - knot.y);
    assert.ok(Math.abs(u.ax - (1350 - knot.x) / d) < 1e-9);
    assert.ok(Math.abs(u.ay - (372 - knot.y) / d) < 1e-9);
    // Nobody is shot.
    assert.equal(first(ev, 'clone-shot'), -1);
  });

  void it('stage 107: clears, needs both echoes, and recording matches replay', () => {
    const sol = solveLevelWithScript(STAGE_107, STAGE_107_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_107, sol.ghostRuns, sol.winningInputs).escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_107, fewer, sol.winningInputs).escaped,
        false
      );
    }
    // You walk into its range and are shot; replayed as an echo (you
    // staying out of range), it is shot on the same step.
    const level = lab({
      spawn: { x: 20, y: 382 },
      turrets: [pedestal(374, { range: 250 })],
    });
    const inputs = [...Array(60).fill(INPUT_RIGHT), ...idle(140)];
    const mine = run(level, inputs);
    const died = first(mine.events, 'player-died:bolt');
    assert.ok(died > 0);
    const ghost = { ...walker('me', 0), inputs };
    const echo = run(level, idle(200), [ghost]);
    assert.equal(first(echo.events, 'clone-shot:0:t'), died);
    assert.equal(echo.sim.status, 'running');
  });

  void it('stage 107: the gold is reached from T1’s housing, not on the main path', () => {
    const route: WaypointAction[] = [
      { kind: 'runTo', x: 405 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 700 },
      { kind: 'jumpTo', x: 760 },
      // Off the ledge's end onto the turret, then straight up.
      { kind: 'runTo', x: 820 },
      { kind: 'jump' },
      { kind: 'runTo', x: 940 },
    ];
    const sol = solveLevelWithScript(STAGE_107, {
      clones: [],
      finalPlayer: route,
    });
    const sim = createInitialSimulation(STAGE_107, [], 'hooded-runner');
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.status, 'running');
    assert.equal(sim.goldFragmentCollected, true);
    const main = solveLevelWithScript(STAGE_107, STAGE_107_SOLUTION);
    const replay = createInitialSimulation(
      STAGE_107,
      main.ghostRuns,
      'hooded-runner'
    );
    for (const inp of main.winningInputs) stepSimulation(replay, inp);
    assert.equal(replay.goldFragmentCollected ?? false, false);
  });

  void it('stage 107: without a bait, or once stunned, the hook clanks off T2', () => {
    const toP2: WaypointAction[] = [
      { kind: 'runTo', x: 405 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 700 },
      { kind: 'jumpTo', x: 760 },
      { kind: 'jumpTo', x: 714 },
      { kind: 'jumpTo', x: 820 },
      { kind: 'runTo', x: 938 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
    ];
    const lone = solveLevelWithScript(STAGE_107, {
      clones: [],
      finalPlayer: [
        ...toP2,
        { kind: 'runTo', x: 1284 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForTurret', id: 't2', until: 'aiming', who: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'wait', ticks: 90 },
      ],
    });
    assert.equal(lone.failReason, 'Shot by a bolt turret!');
    // Bait it yourself from DL2, stun it (it freezes, drooping), run back.
    const solo = solveLevelWithScript(STAGE_107, {
      clones: [],
      finalPlayer: [
        ...toP2,
        { kind: 'runTo', x: 1300 },
        { kind: 'jumpTo', x: 1395 },
        { kind: 'waitForTurret', id: 't2', until: 'aiming', who: -1 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'waitForTurret', id: 't2', until: 'stunned' },
        { kind: 'runTo', x: 1390 },
        { kind: 'jumpTo', x: 1284 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const sim = createInitialSimulation(STAGE_107, [], 'hooded-runner');
    const ev: string[] = [];
    for (const inp of solo.winningInputs) {
      stepSimulation(sim, inp);
      ev.push(...sim.events);
    }
    assert.ok(ev.some((e) => e.startsWith('chain-clank:-1')));
    assert.ok(!ev.some((e) => e.startsWith('turret-locked')));
  });
});
