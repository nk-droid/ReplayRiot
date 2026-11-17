import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_070, STAGE_070_SOLUTION } from '../shared/chambers/stage070';
import { FERAL_TEAR_TICKS, feralTarget } from '../shared/feral';
import type { LevelDef, PlatformDef } from '../shared/levels';
import type { MoteDef } from '../shared/motes';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

/** A crimson mote parked at waist height (a zero-length path). */
const feralMote = (x: number): MoteDef => ({
  id: 'red',
  strain: 'feral',
  path: [
    { x, y: 400 },
    { x, y: 400 },
  ],
  speed: 60,
});

const floor = (x: number, w: number, y = FLOOR): PlatformDef => ({
  id: `floor-${x}`,
  x,
  y,
  width: w,
  height: 540 - y,
  style: 'stone',
});

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'feral-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1400,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [floor(0, 1400)],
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
  quiver: { stun: 4, resonance: 0 },
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

const play = (
  sim: SimulationState,
  inputs: InputBitmask[],
  log: string[] = []
): string[] => {
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

/**
 * An echo that walks right into a crimson mote at x 300 and turns feral,
 * then the runner placed at (x, floor) with nothing to do.
 */
const feralAndRunner = (
  level: LevelDef,
  runnerX: number,
  runnerFeet = FLOOR
): { sim: SimulationState; log: string[]; broke: number } => {
  const echo = record(level, hold(INPUT_RIGHT, 80));
  const sim = createInitialSimulation(level, [echo]);
  sim.player.x = runnerX;
  sim.player.y = runnerFeet - ACTOR_HEIGHT;
  const log = play(sim, hold(INPUT_NONE, 80));
  return { sim, log, broke: tickOf(log, 'clone-fractured:0:feral') };
};

void describe('feral: the tear', () => {
  void it('stands still and harmless for 0.75 s, then hunts', () => {
    // You walk in step with the echo: you overlap it as it breaks.
    const level = room({ motes: [feralMote(300)] });
    const echo = record(level, hold(INPUT_RIGHT, 80));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(
      sim,
      hold(INPUT_RIGHT, 80).map((b, i) => (i < 57 ? b : INPUT_NONE))
    );
    const broke = tickOf(log, 'clone-fractured:0:feral');
    assert.ok(broke > 0, 'it broke');
    const x0 = sim.ghosts[0]!.x;
    while (sim.tick < broke + FERAL_TEAR_TICKS - 1)
      play(sim, [INPUT_NONE], log);
    assert.equal(sim.status, 'running', 'still tearing: it can’t hurt you');
    assert.ok(Math.abs(sim.ghosts[0]!.x - x0) < 0.01, 'and it doesn’t move');
    play(sim, hold(INPUT_NONE, 10), log);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'feral');
  });
});

void describe('feral: the hunt', () => {
  void it('hunts the nearest uncorrupted actor; you win ties', () => {
    const level = room();
    const echo = record(level, hold(INPUT_NONE, 10));
    const clean = record(level, hold(INPUT_NONE, 10), [echo]);
    const sim = createInitialSimulation(level, [echo, clean]);
    const feral = sim.ghosts[0]!;
    const other = sim.ghosts[1]!;
    feral.strain = 'feral';
    feral.x = 500;
    sim.player.x = 300;
    other.x = 650;
    assert.equal(feralTarget(sim, feral), other);
    other.x = 700;
    assert.equal(feralTarget(sim, feral), sim.player, 'a tie goes to you');
    other.strain = 'stall';
    other.x = 520;
    assert.equal(feralTarget(sim, feral), sim.player, 'never a corrupted echo');
  });

  void it('kills you on touch', () => {
    const level = room({ motes: [feralMote(300)] });
    const { sim } = feralAndRunner(level, 700);
    play(sim, hold(INPUT_NONE, 200));
    assert.equal(sim.failCause, 'feral');
  });

  void it('spreads: a clean echo it touches turns feral', () => {
    const level = room({ motes: [feralMote(300)] });
    const first = record(level, hold(INPUT_RIGHT, 80));
    // Echo 2 stands at the spawn; you are far off to the right.
    const second = record(level, hold(INPUT_NONE, 20), [first]);
    const sim = createInitialSimulation(level, [first, second]);
    sim.player.x = 1150;
    const log = play(sim, hold(INPUT_NONE, 300));
    assert.ok(tickOf(log, 'feral-spread:0:1') > 0);
    assert.equal(sim.ghosts[1]!.strain, 'feral');
    assert.equal(sim.status, 'running');
  });

  void it('hops a wall it can clear; stops against a taller one', () => {
    for (const [height, over] of [
      [100, true],
      [120, false],
    ] as const) {
      const level = room({
        motes: [feralMote(300)],
        platforms: [
          floor(0, 1400),
          {
            id: 'wall',
            x: 600,
            y: FLOOR - height,
            width: 40,
            height,
            style: 'stone',
          },
        ],
      });
      const { sim } = feralAndRunner(level, 900);
      let jumped = false;
      for (let t = 0; t < 240 && sim.status === 'running'; t += 1) {
        play(sim, [INPUT_NONE]);
        if (!sim.ghosts[0]!.onGround) jumped = true;
      }
      const g = sim.ghosts[0]!;
      if (over) {
        assert.equal(sim.failCause, 'feral', 'it came over the 100 px wall');
      } else {
        assert.equal(sim.status, 'running');
        assert.ok(g.x + 28 <= 600 && g.x > 540, `held at the wall (${g.x})`);
        assert.ok(!jumped, 'it never tries a wall it can’t clear');
      }
    }
  });

  void it('jumps a gap of 120 px; stops at the brink of a wider pit', () => {
    for (const [gap, over] of [
      [110, true],
      [160, false],
    ] as const) {
      const level = room({
        motes: [feralMote(300)],
        platforms: [floor(0, 600), floor(600 + gap, 800 - gap)],
      });
      const { sim } = feralAndRunner(level, 1000);
      play(sim, hold(INPUT_NONE, 300));
      const g = sim.ghosts[0]!;
      if (over) {
        assert.equal(sim.failCause, 'feral', `it jumped the ${gap} px gap`);
      } else {
        assert.equal(sim.status, 'running');
        assert.ok(g.alive && g.onGround, 'it never fell in');
        assert.ok(g.x + 28 <= 620 && g.x > 540, `at the brink (${g.x})`);
      }
    }
  });

  void it('drops into a pit with a floor and climbs a step it can clear', () => {
    const level = room({
      motes: [feralMote(300)],
      platforms: [floor(0, 600), floor(600, 240, 500), floor(840, 560)],
    });
    const { sim } = feralAndRunner(level, 1000);
    play(sim, hold(INPUT_NONE, 300));
    assert.equal(sim.failCause, 'feral');
  });

  void it('waits under a perch it can’t reach, feet on the plate', () => {
    const level = room({
      motes: [feralMote(300)],
      platforms: [
        floor(0, 1400),
        { id: 'perch', x: 700, y: 300, width: 120, height: 24, style: 'ledge' },
      ],
      switches: [
        {
          id: 'p',
          x: 720,
          y: FLOOR,
          width: 80,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
    });
    const { sim } = feralAndRunner(level, 746, 300);
    let held = 0;
    let jumped = false;
    for (let t = 0; t < 400; t += 1) {
      play(sim, [INPUT_NONE]);
      if (!sim.ghosts[0]!.onGround) jumped = true;
      if (sim.activeSwitches.p) held += 1;
    }
    assert.equal(sim.status, 'running', 'out of reach');
    assert.ok(!jumped, 'it never jumps at you');
    // It arrives about 3 s in and then never leaves the plate.
    assert.ok(held > 150 && sim.activeSwitches.p, `on the plate ${held}`);
  });
});

void describe('stage 70: Feral', () => {
  void it('solves, verifies, needs both echoes, kills none; the feral waits on PB', () => {
    const sol = solveLevelWithScript(STAGE_070, STAGE_070_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_070, sol.ghostRuns, sol.winningInputs).escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.ok(!verifyRun(STAGE_070, fewer, sol.winningInputs).escaped);
    }
    const sim = createInitialSimulation(STAGE_070, sol.ghostRuns);
    const log = play(sim, sol.winningInputs);
    assert.equal(sim.status, 'escaped');
    assert.ok(
      sim.ghosts.every((g) => g.alive),
      'no echo dies'
    );
    assert.ok(tickOf(log, 'clone-fractured:1:feral') > 0);
    assert.equal(sim.ghosts[0]!.strain, 'none', 'no spread to the plate echo');
    assert.ok(sim.activeSwitches.pa && sim.activeSwitches.pb);
  });
});
