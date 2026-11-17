import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_090, STAGE_090_SOLUTION } from '../shared/chambers/stage090';
import { FERAL_TEAR_TICKS } from '../shared/feral';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type ActorState,
  type SimulationState,
} from '../shared/simulation';
import { swimInfo } from '../shared/water';

/**
 * Ferals in water and currents (stage 90, `corrupted_clones.md` §4.4,
 * `feral.ts` `feralSwimInput` / `feralWadesIn`). Lab canals use stage 90's
 * numbers: banks with tops at y 380, the surface 20 px lower at 400, the
 * bed at 520.
 */

const FLOOR = 380;
const SURFACE = 400;
const BED = 520;
const WIDTH = 1400;
/** Feral and swim speeds per tick (180 × 0.65 = 117 px/s; you swim 152.75). */
const FERAL_SWIM = (180 * 0.65) / 60;
const RUNNER_SWIM = (235 * 0.65) / 60;

const stone = (id: string, x: number, y: number, w: number): PlatformDef => ({
  id,
  x,
  y,
  width: w,
  height: 540 - y,
  style: 'stone',
});

type Canal = {
  x: number;
  w: number;
  /** The far bank's top (default 380: 20 px over the surface). */
  farTop?: number;
  /** A current over the whole canal (px/s, + = right). */
  vx?: number;
  extra?: PlatformDef[];
};

const lab = (c: Canal, extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'feral-water-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: WIDTH,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    stone('bank-l', 0, FLOOR, c.x),
    stone('bed', c.x, BED, c.w),
    stone('bank-r', c.x + c.w, c.farTop ?? FLOOR, WIDTH - c.x - c.w),
    ...(c.extra ?? []),
  ],
  water: [
    { id: 'canal', x: c.x, y: SURFACE, width: c.w, height: BED - SURFACE },
  ],
  ...(c.vx
    ? {
        currents: [
          { x: c.x, y: SURFACE, width: c.w, height: BED - SURFACE, vx: c.vx },
        ],
      }
    : {}),
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1330,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 0, resonance: 0 },
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (level: LevelDef, inputs: InputBitmask[]): GhostRun => {
  const sim = createInitialSimulation(level, []);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', 1);
};

/** A feral past its tear on the near bank at x, and you standing at runnerX. */
const withFeral = (
  level: LevelDef,
  feralX: number,
  runnerX: number,
  runnerFeet = FLOOR
): { sim: SimulationState; feral: ActorState } => {
  const sim = createInitialSimulation(level, [
    record(level, hold(INPUT_NONE, 5)),
  ]);
  const feral = sim.ghosts[0]!;
  feral.strain = 'feral';
  feral.strainTicks = FERAL_TEAR_TICKS;
  feral.x = feralX;
  feral.y = FLOOR - ACTOR_HEIGHT;
  sim.player.x = runnerX;
  sim.player.y = runnerFeet - ACTOR_HEIGHT;
  return { sim, feral };
};

const step = (sim: SimulationState, input: InputBitmask = INPUT_NONE): void => {
  if (sim.status === 'running') stepSimulation(sim, input);
};

const swimming = (sim: SimulationState, a: ActorState): boolean =>
  swimInfo(sim, a)?.swimming === true;

const onBed = (sim: SimulationState, a: ActorState): boolean =>
  swimming(sim, a) && a.onGround && Math.abs(a.y + ACTOR_HEIGHT - BED) < 0.01;

void describe('feral in water: wading in, swimming, climbing out', () => {
  void it('walks off the bank into a wide canal (no hop) and swims the bed at 117 px/s', () => {
    const { sim, feral } = withFeral(lab({ x: 400, w: 400 }), 300, 1250);
    let topWhileDry = feral.y;
    while (!swimming(sim, feral) && sim.tick < 200) {
      step(sim);
      topWhileDry = Math.min(topWhileDry, feral.y);
    }
    assert.ok(swimming(sim, feral), 'it went in');
    assert.ok(
      topWhileDry >= FLOOR - ACTOR_HEIGHT - 0.01,
      `it walked off the lip without a jump (top ${topWhileDry})`
    );
    // On the bed mid-canal it walks at 117 px/s toward you.
    while (!(onBed(sim, feral) && feral.x > 480) && sim.tick < 400) step(sim);
    const x0 = feral.x;
    for (let i = 0; i < 60; i += 1) step(sim);
    assert.ok(onBed(sim, feral), 'still on the bed');
    assert.ok(
      Math.abs(feral.x - x0 - 60 * FERAL_SWIM) < 0.5,
      `117 px/s on the bed (moved ${feral.x - x0} in 60 ticks)`
    );
  });

  void it('climbs out onto a bank 20 px over the surface and hunts on', () => {
    const { sim, feral } = withFeral(lab({ x: 400, w: 400 }), 300, 1250);
    let out = -1;
    while (sim.tick < 700 && out < 0) {
      step(sim);
      if (feral.x > 800 && feral.onGround && feral.y + ACTOR_HEIGHT === FLOOR)
        out = sim.tick;
    }
    assert.ok(out > 0, 'it stood on the far bank');
    assert.equal(sim.status, 'running');
    while (sim.status === 'running' && sim.tick < out + 300) step(sim);
    assert.equal(sim.failCause, 'feral', 'and caught you there');
  });

  void it('is held by a bank 60 px over the surface (no exit), on the bed', () => {
    const { sim, feral } = withFeral(
      lab({ x: 400, w: 400, farTop: SURFACE - 60 }),
      300,
      1250,
      SURFACE - 60
    );
    let maxRight = 0;
    for (let i = 0; i < 900; i += 1) {
      step(sim);
      maxRight = Math.max(maxRight, feral.x + 28);
    }
    assert.equal(sim.status, 'running');
    assert.ok(maxRight <= 800.01, 'never on the far bank');
    assert.ok(onBed(sim, feral), 'it waits on the bed against the wall');
  });

  void it('jumps a channel of 120 px or less and stays dry', () => {
    const { sim, feral } = withFeral(lab({ x: 400, w: 100 }), 300, 1250);
    let wet = false;
    for (let i = 0; i < 120; i += 1) {
      step(sim);
      if (swimInfo(sim, feral)) wet = true;
    }
    assert.equal(wet, false, 'never wet');
    assert.ok(feral.x > 500, 'it crossed');
  });

  void it('strokes up through a grate to a target right above it', () => {
    const grate: PlatformDef = {
      id: 'grate',
      x: 560,
      y: FLOOR,
      width: 80,
      height: 24,
      style: 'ledge',
    };
    const { sim, feral } = withFeral(
      lab({ x: 400, w: 400, farTop: SURFACE - 60, extra: [grate] }),
      300,
      586
    );
    let up = -1;
    let wet = false;
    for (let i = 0; i < 400 && up < 0; i += 1) {
      step(sim);
      wet ||= swimming(sim, feral);
      if (wet && feral.onGround && feral.y + ACTOR_HEIGHT === FLOOR)
        up = sim.tick;
    }
    assert.ok(up > 0, 'it came up through the grate under you');
    assert.ok(feral.x > 560 - 14 && feral.x < 640 - 14, 'onto the grate');
  });
});

void describe('feral in currents', () => {
  void it('a current pushes it: 117 + vx toward you downstream', () => {
    const { sim, feral } = withFeral(
      lab({ x: 400, w: 600, vx: 100 }),
      300,
      1250
    );
    while (!(onBed(sim, feral) && feral.x > 520) && sim.tick < 300) step(sim);
    const x0 = feral.x;
    for (let i = 0; i < 30; i += 1) step(sim);
    assert.ok(onBed(sim, feral));
    assert.ok(
      Math.abs(feral.x - x0 - 30 * (FERAL_SWIM + 100 / 60)) < 0.5,
      `217 px/s (moved ${feral.x - x0} in 30 ticks)`
    );
  });

  void it('a current between 117 and 153 against it strands it; you swim it', () => {
    // Stage 90's Spill: 240 px at vx −130.
    const level = lab({ x: 400, w: 240, vx: -130 });
    const { sim, feral } = withFeral(level, 300, 1250);
    let maxRight = 0;
    let entered = -1;
    let lowest = 0;
    for (let i = 0; i < 1200; i += 1) {
      step(sim);
      maxRight = Math.max(maxRight, feral.x + 28);
      if (entered < 0 && swimming(sim, feral)) entered = sim.tick;
      if (entered > 0 && sim.tick > entered + 90)
        lowest = Math.max(lowest, BED - (feral.y + ACTOR_HEIGHT));
    }
    assert.ok(entered > 0, 'it waded in');
    assert.equal(sim.status, 'running', 'you are safe on the far bank');
    assert.ok(maxRight < 480, `no headway (right edge ${maxRight})`);
    assert.ok(Math.abs(feral.x - 400) < 0.01, 'pinned against the near face');
    assert.equal(lowest, 0, 'on the bed throughout: no bobbing upstream');

    // You swim the same water upstream at 152.75 − 130 = 22.75 px/s.
    const you = createInitialSimulation(level, []);
    you.player.x = 300;
    while (!onBed(you, you.player) && you.tick < 200) step(you, INPUT_RIGHT);
    while (you.player.x < 450) step(you, INPUT_RIGHT);
    const x0 = you.player.x;
    for (let i = 0; i < 120; i += 1) step(you, INPUT_RIGHT);
    assert.ok(
      Math.abs(you.player.x - x0 - 120 * (RUNNER_SWIM - 130 / 60)) < 0.5,
      `you make headway (moved ${you.player.x - x0} in 120 ticks)`
    );
  });

  void it('a current slower than 117 against it only slows it', () => {
    const { sim, feral } = withFeral(
      lab({ x: 400, w: 240, vx: -100 }),
      300,
      1250
    );
    let out = -1;
    while (sim.tick < 1500 && out < 0) {
      step(sim);
      if (feral.x > 640 && feral.onGround && feral.y + ACTOR_HEIGHT === FLOOR)
        out = sim.tick;
    }
    assert.ok(out > 0, 'it crossed at 17 px/s and climbed out');
  });
});

void describe('feral in water: replays', () => {
  void it('a feral chase through a canal verifies like the live run', () => {
    // An echo walks into a crimson mote and turns feral; you run on ahead,
    // jump the 140 px canal, and it swims after you.
    const level = lab(
      { x: 600, w: 140 },
      {
        motes: [
          {
            id: 'red',
            strain: 'feral',
            path: [
              { x: 300, y: FLOOR - 19 },
              { x: 300, y: FLOOR - 19 },
            ],
            speed: 60,
          },
        ],
      }
    );
    const echo = record(level, hold(INPUT_RIGHT, 80));
    const sim = createInitialSimulation(level, [echo]);
    let feralWet = false;
    const inputs: InputBitmask[] = [];
    for (let i = 0; i < 600 && sim.status === 'running'; i += 1) {
      const p = sim.player;
      const lip = p.x + 28 >= 590 && p.x < 600 && p.onGround;
      const rising = !p.onGround && p.vy < 0;
      const input = INPUT_RIGHT | (lip || rising ? INPUT_JUMP : INPUT_NONE);
      inputs.push(input);
      stepSimulation(sim, input);
      const g = sim.ghosts[0]!;
      if (g.strain === 'feral' && swimInfo(sim, g)?.swimming) feralWet = true;
    }
    assert.equal(sim.status, 'escaped');
    assert.ok(feralWet, 'the feral swam the canal');
    const v = verifyRun(level, [echo], inputs);
    assert.equal(v.escaped, true);
    assert.equal(v.ticks, sim.tick);
  });
});

void describe('stage 90: Neon Current', () => {
  const sol = solveLevelWithScript(STAGE_090, STAGE_090_SOLUTION);
  const F = STAGE_090_SOLUTION.finalPlayer;

  void it('escapes, needs both echoes, kills none, leaves the gold and strands the feral', () => {
    assert.equal(sol.escaped, true);
    const v = verifyRun(STAGE_090, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    assert.ok(!v.goldFragmentCollected, 'the main path leaves the gold');
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_090, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    const sim = createInitialSimulation(STAGE_090, sol.ghostRuns);
    const log: string[] = [];
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      log.push(...sim.events);
    }
    assert.ok(!log.some((e) => /clone-died|clone-shot|spread/.test(e)));
    assert.ok(log.includes('clone-fractured:0:feral'), 'echo 1 breaks');
    const feral = sim.ghosts[0]!;
    assert.equal(feral.strain, 'feral');
    assert.ok(swimming(sim, feral), 'it is in the Spill');
    assert.ok(Math.abs(feral.x - 1200) < 0.01, 'pinned to its west face');
    assert.equal(sim.ghosts[1]!.strain, 'none', 'echo 2 stays clean');
  });

  void it('any echo that comes up the culvert breaks feral before it is clear', () => {
    for (let riseX = 440; riseX <= 472; riseX += 4) {
      for (const cadence of [2, 3, 4]) {
        const sim = createInitialSimulation(STAGE_090, []);
        let phase = 0;
        for (let t = 0; t < 600 && sim.player.x + 14 < 700; t += 1) {
          const p = sim.player;
          let inp: InputBitmask = INPUT_RIGHT;
          if (phase === 0 && p.x + 14 >= 214) phase = 1;
          if (phase === 1 && p.x >= riseX) phase = 2;
          if (phase === 2) {
            if (p.y + ACTOR_HEIGHT > 381 || !p.onGround) {
              inp |= t % cadence === 0 ? INPUT_JUMP : INPUT_NONE;
            } else phase = 3;
          }
          stepSimulation(sim, inp);
        }
        const echo = buildGhostRunFromState(sim, 'dash', 1);
        const replay = createInitialSimulation(STAGE_090, [echo]);
        let broke = false;
        for (let t = 0; t < echo.inputs.length; t += 1) {
          stepSimulation(replay, INPUT_NONE);
          if (replay.events.includes('clone-fractured:0:feral')) broke = true;
        }
        assert.ok(broke, `rise at ${riseX}, a stroke every ${cadence} ticks`);
      }
    }
  });

  void it('leaving G1 30 ticks late gets you caught over echo 1', () => {
    const at = F.findIndex((a) => a.kind === 'waitForSwitch');
    const dawdle = solveLevelWithScript(STAGE_090, {
      clones: STAGE_090_SOLUTION.clones,
      finalPlayer: [
        ...F.slice(0, at + 1),
        { kind: 'wait', ticks: 30 },
        ...F.slice(at + 1),
      ],
    });
    assert.equal(dawdle.escaped, false);
  });

  void it('the bracket gold: an Anchor Arrow into the ceiling from the east bank, then the haul', () => {
    const at = F.findIndex((a) => a.kind === 'swimTo' && a.x === 1470);
    const gold: WaypointAction[] = [
      { kind: 'runTo', x: 1491 },
      { kind: 'face', dir: -1 },
      { kind: 'fire', arrow: 'anchor', up: true },
      { kind: 'wait', ticks: 28 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 40 },
      { kind: 'chain', action: 'release' },
      { kind: 'wait', ticks: 20 },
      { kind: 'jumpTo', x: 1480 },
    ];
    const run = solveLevelWithScript(STAGE_090, {
      clones: STAGE_090_SOLUTION.clones,
      finalPlayer: [...F.slice(0, at + 1), ...gold, ...F.slice(at + 1)],
    });
    const v = verifyRun(STAGE_090, run.ghostRuns, run.winningInputs);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    // Without the anchor (a hook alone at the bare ceiling) it stays out of reach.
    const bare = solveLevelWithScript(STAGE_090, {
      clones: STAGE_090_SOLUTION.clones,
      finalPlayer: [
        ...F.slice(0, at + 1),
        ...gold.filter((a) => a.kind !== 'fire'),
        ...F.slice(at + 1),
      ],
    });
    const vb = verifyRun(STAGE_090, bare.ghostRuns, bare.winningInputs);
    assert.ok(!vb.goldFragmentCollected);
  });
});
