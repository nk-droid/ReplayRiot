import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_031, STAGE_031_SOLUTION } from '../shared/chambers/stage031';
import { STAGE_033, STAGE_033_SOLUTION } from '../shared/chambers/stage033';
import { STAGE_035, STAGE_035_SOLUTION } from '../shared/chambers/stage035';
import { turnSin } from '../shared/fields';
import type { LevelDef } from '../shared/levels';
import {
  PENDULUM_BLADE_RADIUS,
  bladeCenter,
  pendulumHitsBox,
  pendulumSwingAngle,
  type PendulumDef,
} from '../shared/pendulums';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** Stage 31's first pendulum: floor zone x 395–725, apexes (300, 258) and (820, 258). */
const P1: PendulumDef = {
  id: 'P1',
  pivot: { x: 560, y: 40 },
  length: 340,
  amplitude: 50,
  period: 216,
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'pendulum-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1200,
  spawn: { x: 60, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 1200, height: 120, style: 'stone' },
    // The balcony: crystal on its right part, inside the left apex.
    { id: 'b1', x: 220, y: 300, width: 120, height: 20, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [{ id: 'sp-b1', x: 280, y: 300, width: 50, orientation: 'up' }],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1100,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  pendulums: [P1],
  ...extra,
});

/** Steps one input for `ticks` ticks, collecting `tick:event` strings. */
const step = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  events: string[] = []
): string[] => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    const t = sim.tick;
    stepSimulation(sim, input);
    events.push(...sim.events.map((e) => `${t}:${e}`));
  }
  return events;
};

/** A run recorded from `level`'s spawn: `input` for `ticks` ticks (or until it dies). */
const record = (
  level: LevelDef,
  input: InputBitmask,
  ticks: number
): GhostRun => {
  const sim = createInitialSimulation(level, []);
  step(sim, input, ticks);
  return buildGhostRunFromState(sim, 'test', 1);
};

/** Spawn on the balcony's left end (x 226–254), just clear of the blade. */
const statueLevel = (extra: Partial<LevelDef> = {}): LevelDef =>
  room({ spawn: { x: 226, y: 262 }, ...extra });

/** An echo that steps right onto the crystal: a statue at about x 257–285. */
const stepper = (level: LevelDef): GhostRun => record(level, INPUT_RIGHT, 30);

void describe('Pendulum blades', () => {
  void it('swings on a pure clock: θ = amplitude × sin(2π(t + phase)/period)', () => {
    const sim = createInitialSimulation(room(), []);
    for (let t = 1; t <= 300; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      const want = 50 * turnSin(t / 216);
      assert.ok(Math.abs(sim.pendulums[0]!.angle - want) < 1e-9, `tick ${t}`);
    }
    // Apexes where stage 31 puts them, from + − × ÷ only.
    const left = bladeCenter(P1, -50);
    const right = bladeCenter(P1, 50);
    assert.ok(Math.abs(left.x - 299.5) < 0.5 && Math.abs(left.y - 258.5) < 0.5);
    assert.ok(
      Math.abs(right.x - 820.5) < 0.5 && Math.abs(right.y - 258.5) < 0.5
    );
    assert.ok(
      Math.abs(pendulumSwingAngle({ ...P1, phase: 54 }, 0) - 50) < 1e-6
    );
  });

  void it('cuts down the runner (and the arm is harmless)', () => {
    const level = room({ spawn: { x: 546, y: 382 } });
    const sim = createInitialSimulation(level, []);
    const events = step(sim, INPUT_NONE, 5);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'pendulum');
    assert.ok(events.some((e) => e.endsWith('player-died:pendulum')));
    // Standing under the pivot, well above the blade's reach, is safe: only
    // the circle at the arm's end kills.
    const high = createInitialSimulation(
      room({
        spawn: { x: 546, y: 162 },
        platforms: [
          {
            id: 'floor',
            x: 0,
            y: 420,
            width: 1200,
            height: 120,
            style: 'stone',
          },
          {
            id: 'perch',
            x: 500,
            y: 200,
            width: 120,
            height: 20,
            style: 'stone',
          },
        ],
        spikes: [],
      }),
      []
    );
    step(high, INPUT_NONE, 216);
    assert.equal(high.status, 'running');
  });

  void it('shoots an echo dead: no statue', () => {
    const level = room({ spawn: { x: 546, y: 382 } });
    const run = record(level, INPUT_NONE, 30);
    const sim = createInitialSimulation(level, [run]);
    sim.player.x = 60;
    const events = step(sim, INPUT_NONE, 30);
    assert.equal(sim.ghosts[0]!.fate, 'shot');
    assert.ok(events.some((e) => e.endsWith('clone-shot:0:pendulum-P1')));
    assert.equal(sim.pendulums[0]!.halted, '');
  });

  void it('halts at first contact with a statue, for the rest of the attempt', () => {
    const level = statueLevel();
    const sim = createInitialSimulation(level, [stepper(level)]);
    const events = step(sim, INPUT_NONE, 400);
    assert.equal(sim.ghosts[0]!.fate, 'petrified');
    const halts = events.filter((e) => e.includes('pendulum-halted:P1:g0'));
    assert.equal(halts.length, 1);
    const st = sim.pendulums[0]!;
    assert.equal(st.halted, 'g0');
    // Pinned up and to the left (stage 31: about −46°), just touching.
    assert.ok(st.angle < -40 && st.angle > -50, `angle ${st.angle}`);
    const statue = sim.ghosts[0]!;
    const c = bladeCenter(P1, st.angle);
    const nx = Math.min(Math.max(c.x, statue.x), statue.x + ACTOR_WIDTH);
    const ny = Math.min(Math.max(c.y, statue.y), statue.y + ACTOR_HEIGHT);
    const d = Math.sqrt((c.x - nx) ** 2 + (c.y - ny) ** 2);
    assert.ok(
      d >= PENDULUM_BLADE_RADIUS && d < PENDULUM_BLADE_RADIUS + 0.01,
      `gap ${d}`
    );
    const held = st.angle;
    step(sim, INPUT_NONE, 300);
    assert.equal(sim.pendulums[0]!.angle, held);
  });

  void it('lets you walk under the halted blade, which still kills on touch', () => {
    const level = statueLevel();
    const sim = createInitialSimulation(level, [stepper(level)]);
    // The runner walks the floor from x 366 to 760 once the blade is held.
    sim.player.x = 352;
    sim.player.y = 382;
    step(sim, INPUT_NONE, 200);
    assert.equal(sim.pendulums[0]!.halted, 'g0');
    step(sim, INPUT_RIGHT, 100);
    assert.equal(sim.status, 'running');
    assert.ok(sim.player.x > 740);
    // Touching the held blade is still death.
    const c = bladeCenter(P1, sim.pendulums[0]!.angle);
    assert.ok(pendulumHitsBox(sim, 'P1', c.x - 5, c.y - 5, 10, 10));
    assert.ok(!pendulumHitsBox(sim, 'P1', 600, 382, ACTOR_WIDTH, ACTOR_HEIGHT));
  });

  void it('swings free again when its statue is removed, from where it was held', () => {
    const level = statueLevel();
    const sim = createInitialSimulation(level, [stepper(level)]);
    step(sim, INPUT_NONE, 300);
    const held = sim.pendulums[0]!.angle;
    assert.equal(sim.pendulums[0]!.halted, 'g0');
    // A boss shatters the statue.
    sim.ghosts[0]!.fate = 'shattered';
    const events = step(sim, INPUT_NONE, 1);
    assert.ok(events.some((e) => e.endsWith('pendulum-freed:P1')));
    const st = sim.pendulums[0]!;
    assert.equal(st.halted, '');
    // It falls back toward the bottom (right), smoothly.
    assert.ok(st.angle > held && st.angle - held < 1, `${held} → ${st.angle}`);
    // And keeps its full swing afterwards.
    let max = -Infinity;
    let min = Infinity;
    let prev = st.angle;
    for (let i = 0; i < 216; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const a = sim.pendulums[0]!.angle;
      assert.ok(Math.abs(a - prev) < 1.6, 'no jumps');
      prev = a;
      max = Math.max(max, a);
      min = Math.min(min, a);
    }
    assert.ok(max > 49.9 && min < -49.9, `${min}…${max}`);
  });

  void it('passes through level geometry, wooden crates and arrows; iron stops it', () => {
    // A stone block and a wooden crate in the arc don't stop it.
    const level = room({
      spawn: { x: 60, y: 382 },
      spikes: [],
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 1200, height: 120, style: 'stone' },
        {
          id: 'pillar',
          x: 700,
          y: 300,
          width: 40,
          height: 120,
          style: 'stone',
        },
      ],
      crates: [{ id: 'wood', x: 300, y: 380, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    const events = step(sim, INPUT_NONE, 216);
    assert.ok(!events.some((e) => e.includes('pendulum-halted')));
    // An iron crate in its arc halts it.
    const iron = createInitialSimulation(
      room({
        spikes: [],
        crates: [{ id: 'iron', x: 640, y: 380, size: 40, material: 'iron' }],
      }),
      []
    );
    step(iron, INPUT_NONE, 60);
    assert.equal(iron.pendulums[0]!.halted, 'c:iron');
    // An arrow flies straight through a swinging blade.
    const bow = createInitialSimulation(
      room({
        spikes: [],
        spawn: { x: 186, y: 382 },
        quiver: { stun: 1, resonance: 0 },
      }),
      []
    );
    // Fire level so the arrow meets the blade at the bottom of its swing.
    step(bow, INPUT_NONE, 180);
    step(bow, INPUT_FIRE, 1);
    let through = false;
    for (let i = 0; i < 60; i += 1) {
      step(bow, INPUT_NONE, 1);
      const shot = bow.shots[0];
      if (shot && pendulumHitsBox(bow, 'P1', shot.x - 1, shot.y - 1, 2, 2))
        through = true;
    }
    assert.ok(through, 'the arrow crossed the blade');
    assert.ok((bow.shots[0]?.x ?? 900) > 650, 'and kept flying');
  });
});

/** Solves a chamber, verifies it like the server, and drops each clone in turn. */
const clearsNeedingEveryClone = (
  level: LevelDef,
  script: Parameters<typeof solveLevelWithScript>[1]
): void => {
  const sol = solveLevelWithScript(level, script);
  assert.equal(sol.escaped, true, sol.failReason);
  assert.equal(
    verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped,
    true
  );
  sol.ghostRuns.forEach((_, drop) => {
    const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
    assert.equal(
      verifyRun(level, fewer, sol.winningInputs).escaped,
      false,
      `clone ${drop + 1} is needed`
    );
  });
};

/**
 * Whether the runner, set down at (x, feet) and waiting `wait` ticks, can run
 * right past `goal` (hopping at `hop` ticks in, if set) with no clones.
 */
const runsThrough = (
  level: LevelDef,
  x: number,
  feet: number,
  goal: number,
  wait: number,
  hop: number
): boolean => {
  const sim = createInitialSimulation(level, []);
  sim.player.x = x - ACTOR_WIDTH / 2;
  sim.player.y = feet - ACTOR_HEIGHT;
  step(sim, INPUT_NONE, wait);
  for (let i = 0; i < 240 && sim.status === 'running'; i += 1) {
    stepSimulation(
      sim,
      i >= hop && hop >= 0 && i < hop + 18 ? INPUT_RIGHT | 4 : INPUT_RIGHT
    );
    if (sim.player.x + ACTOR_WIDTH / 2 > goal && sim.player.onGround)
      return true;
  }
  return false;
};

void describe('Pendulum chambers', () => {
  void it('stage 31: clears, and each echo is needed', () => {
    clearsNeedingEveryClone(STAGE_031, STAGE_031_SOLUTION);
  });

  void it('stage 31: nobody runs or hops past a swinging blade', () => {
    const p1 = STAGE_031.pendulums![0]!;
    for (let wait = 0; wait < p1.period; wait += 1) {
      for (const hop of [-1, 10, 30, 50]) {
        assert.equal(
          runsThrough(STAGE_031, 250, 420, 760, wait, hop),
          false,
          `P1 wait ${wait} hop ${hop}`
        );
      }
    }
  });

  void it('stage 31: one statue on the plinth stops both twin blades', () => {
    const sol = solveLevelWithScript(STAGE_031, STAGE_031_SOLUTION);
    const sim = createInitialSimulation(STAGE_031, sol.ghostRuns);
    const events = step(sim, INPUT_NONE, 900);
    for (const id of ['P1', 'P2a', 'P2b']) {
      assert.ok(
        events.some((e) => e.includes(`pendulum-halted:${id}:`)),
        `${id} halted`
      );
    }
    const [, p2a, p2b] = sim.pendulums;
    assert.equal(p2a!.halted, p2b!.halted);
    // Both held high: the floor below stays clear.
    for (const st of [p2a!, p2b!]) {
      const def = STAGE_031.pendulums!.find((d) => d.id === st.id)!;
      assert.ok(
        bladeCenter(def, st.angle).y + PENDULUM_BLADE_RADIUS <
          420 - ACTOR_HEIGHT
      );
    }
  });

  void it('stage 33: clears, and each echo is needed', () => {
    clearsNeedingEveryClone(STAGE_033, STAGE_033_SOLUTION);
  });

  void it('stage 35: clears, each echo is needed, and nobody runs or hops the passage', () => {
    clearsNeedingEveryClone(STAGE_035, STAGE_035_SOLUTION);
    const p = STAGE_035.pendulums![0]!;
    for (let wait = 0; wait < p.period; wait += 1) {
      for (const hop of [-1, 10, 30]) {
        assert.equal(
          runsThrough(STAGE_035, 100, 460, 560, wait, hop),
          false,
          `P wait ${wait} hop ${hop}`
        );
      }
    }
  });
});
