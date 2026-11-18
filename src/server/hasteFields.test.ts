import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_129, STAGE_129_SOLUTION } from '../shared/chambers/stage129';
import { hasteScale, hasteSteps } from '../shared/fields';
import type { HasteFieldDef, LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  MOVE_SPEED,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** HF: a field over the floor from x 300 to 700 (an actor's centre is at y 401). */
const HF: HasteFieldDef = { id: 'hf', x: 300, y: 0, width: 400, height: 420 };

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'haste-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  spawn: { x: 100, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 1920, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1840,
    y: 420,
    width: 40,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  width: 1920,
  hasteFields: [HF],
  ...extra,
});

const cx = (sim: SimulationState): number => sim.player.x + ACTOR_WIDTH / 2;
const feet = (sim: SimulationState): number => sim.player.y + ACTOR_HEIGHT;

const step = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number
): void => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
  }
};

/** Ticks the runner takes to run from centre x `a` to `b` (holding Right). */
const runTicks = (level: LevelDef, a: number, b: number): number => {
  const sim = createInitialSimulation(level, []);
  while (cx(sim) < a) stepSimulation(sim, INPUT_RIGHT);
  const start = sim.tick;
  while (cx(sim) < b) stepSimulation(sim, INPUT_RIGHT);
  return sim.tick - start;
};

/** A held running jump from centre x `at`: rise, carry and airtime. */
const jumpFrom = (
  level: LevelDef,
  at: number
): { rise: number; carry: number; air: number } => {
  const sim = createInitialSimulation(level, []);
  while (cx(sim) < at) stepSimulation(sim, INPUT_RIGHT);
  const x0 = sim.player.x;
  const y0 = feet(sim);
  const t0 = sim.tick;
  let top = y0;
  stepSimulation(sim, INPUT_RIGHT | INPUT_JUMP);
  while (!sim.player.onGround) {
    stepSimulation(sim, INPUT_RIGHT | INPUT_JUMP);
    top = Math.min(top, feet(sim));
  }
  return { rise: y0 - top, carry: sim.player.x - x0, air: sim.tick - t0 };
};

void describe('Haste fields', () => {
  void it('a 1.5× clock: an extra step every other tick of the actor’s own clock', () => {
    const sim = createInitialSimulation(room(), []);
    sim.player.x = 486; // centre 500: inside
    assert.equal(hasteScale(sim, sim.player, ACTOR_WIDTH, ACTOR_HEIGHT), 1.5);
    const steps = [0, 1, 2, 3, 4, 5].map((k) =>
      hasteSteps(sim, sim.player, k, ACTOR_WIDTH, ACTOR_HEIGHT)
    );
    assert.deepEqual(steps, [1, 2, 1, 2, 1, 2]);
    sim.player.x = 100;
    assert.equal(hasteSteps(sim, sim.player, 1, ACTOR_WIDTH, ACTOR_HEIGHT), 1);
  });

  void it('running inside covers 352 px/s, outside 235 px/s', () => {
    const plain = runTicks(room({ hasteFields: [] }), 350, 650);
    const hasted = runTicks(room(), 350, 650);
    // 300 px: 77 ticks at 235 px/s, 51 at 352.5 px/s.
    assert.ok(Math.abs(plain - (300 / MOVE_SPEED) * 60) <= 1, `plain ${plain}`);
    assert.ok(
      Math.abs(hasted - (300 / (MOVE_SPEED * 1.5)) * 60) <= 1,
      `hasted ${hasted}`
    );
  });

  void it('the centre decides: a body overlapping the field with its centre outside runs normally', () => {
    // The field stops 6 px under the head of a body on the floor (head 382,
    // centre 401): overlapping, centre outside.
    const low: HasteFieldDef = { ...HF, y: 0, height: 388 };
    const t = runTicks(room({ hasteFields: [low] }), 350, 650);
    assert.ok(Math.abs(t - (300 / MOVE_SPEED) * 60) <= 1, `${t}`);
  });

  void it('jump arcs keep their shape: the same rise and carry, in two thirds of the time', () => {
    const plain = jumpFrom(room({ hasteFields: [] }), 400);
    const hasted = jumpFrom(room(), 400);
    // Sampled once a tick, a hasted arc can hide its top step (< 1 px) and
    // take one step of the run-out on its landing tick.
    assert.ok(Math.abs(hasted.rise - plain.rise) < 1, `${hasted.rise}`);
    assert.ok(
      hasted.carry >= plain.carry - 1e-6 &&
        hasted.carry <= plain.carry + MOVE_SPEED / 60 + 1e-6,
      `${hasted.carry} vs ${plain.carry}`
    );
    assert.ok(plain.rise > 100 && plain.carry > 180, JSON.stringify(plain));
    assert.ok(
      Math.abs(hasted.air - (plain.air * 2) / 3) <= 1,
      `air ${hasted.air} vs ${plain.air}`
    );
  });

  void it('the bow draws and recovers a third faster inside', () => {
    const quiver = { stun: 5, resonance: 0 };
    const shotsAfter = (spawnX: number): string[] => {
      const sim = createInitialSimulation(
        room({ quiver, spawn: { x: spawnX, y: 382 } }),
        []
      );
      const fired: string[] = [];
      const go = (inp: InputBitmask, n: number): void => {
        for (let i = 0; i < n; i += 1) {
          stepSimulation(sim, inp);
          fired.push(
            ...sim.events
              .filter((e) => e.startsWith('shot-'))
              .map((e) => `${sim.tick}:${e}`)
          );
        }
      };
      // Hold 10 ticks (15 steps hasted: a 45° draw), release, then tap
      // again 22 ticks later (cooldown 30 steps = 20 hasted ticks).
      go(INPUT_FIRE, 10);
      go(INPUT_NONE, 22);
      go(INPUT_FIRE, 1);
      go(INPUT_NONE, 2);
      return fired.map((e) => e.replace(/^\d+:/, ''));
    };
    assert.deepEqual(shotsAfter(100), ['shot-fired:-1:stun:0', 'shot-dry:-1']);
    assert.deepEqual(shotsAfter(486), [
      'shot-fired:-1:stun:45',
      'shot-fired:-1:stun:0',
    ]);
  });

  void it('recording matches replay: a hasted run, jumps and a shot replay on the same frames', () => {
    const level = room({ quiver: { stun: 5, resonance: 0 } });
    const script: InputBitmask[] = [
      ...Array<InputBitmask>(40).fill(INPUT_RIGHT),
      ...Array<InputBitmask>(25).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array<InputBitmask>(20).fill(INPUT_RIGHT),
      ...Array<InputBitmask>(9).fill(INPUT_FIRE),
      INPUT_NONE,
      ...Array<InputBitmask>(7).fill(INPUT_RIGHT | INPUT_JUMP),
      ...Array<InputBitmask>(60).fill(INPUT_RIGHT),
      ...Array<InputBitmask>(30).fill(INPUT_NONE),
    ];
    const rec = createInitialSimulation(level, []);
    const path: string[] = [];
    const shots: string[] = [];
    for (const inp of script) {
      stepSimulation(rec, inp);
      path.push(`${rec.player.x},${rec.player.y}`);
      for (const e of rec.events)
        if (e.startsWith('shot-')) shots.push(`${rec.tick}:${e}`);
    }
    assert.ok(cx(rec) > 700, `ran through the field (${cx(rec)})`);
    const run = buildGhostRunFromState(rec, 'echo', 1);
    const sim = createInitialSimulation(level, [run]);
    const replay: string[] = [];
    const replayShots: string[] = [];
    for (let i = 0; i < script.length; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const g = sim.ghosts[0]!;
      replay.push(`${g.x},${g.y}`);
      for (const e of sim.events)
        if (e.startsWith('shot-'))
          replayShots.push(`${sim.tick}:${e.replace(':0:', ':-1:')}`);
    }
    assert.deepEqual(replay, path);
    assert.deepEqual(replayShots, shots);
  });

  void it('a rider on a hasted echo is carried once a tick, not once a step', () => {
    const level = room({ spawn: { x: 340, y: 382 } });
    const rec = createInitialSimulation(level, []);
    step(rec, INPUT_RIGHT, 50);
    const run = buildGhostRunFromState(rec, 'echo', 1);
    // The runner starts on the echo's head.
    const sim = createInitialSimulation(level, [run], 'hooded-runner');
    sim.player.y = 382 - ACTOR_HEIGHT;
    step(sim, INPUT_NONE, 2);
    const gap = sim.player.x - sim.ghosts[0]!.x;
    const from = sim.ghosts[0]!.x;
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      assert.equal(sim.player.rideIdx, 0, `fell off at ${sim.tick}`);
      assert.ok(
        Math.abs(sim.player.x - sim.ghosts[0]!.x - gap) < 1e-9,
        `slid on the head at ${sim.tick}`
      );
    }
    // 40 hasted ticks: 60 steps, 235 px.
    assert.ok(
      Math.abs(sim.ghosts[0]!.x - from - 235) < 4,
      `${sim.ghosts[0]!.x}`
    );
  });

  void it('a switched field runs only while its switch is on', () => {
    const level = room({
      switches: [
        {
          id: 'P',
          x: 1200,
          y: 420,
          width: 80,
          color: 'amber',
          label: 'Haste',
          wirePoints: [],
        },
      ],
      hasteFields: [{ ...HF, switchId: 'P' }],
    });
    assert.ok(Math.abs(runTicks(level, 350, 650) - 77) <= 1);
    const sim = createInitialSimulation(level, []);
    sim.activeSwitches.P = true;
    sim.player.x = 486;
    assert.equal(hasteScale(sim, sim.player, ACTOR_WIDTH, ACTOR_HEIGHT), 1.5);
  });

  void it('a field switched on after recording runs the echo ahead of its memory: it snags after 60 world ticks', () => {
    // Rift-touched: paradox snags are live. The echo walks the field while
    // its plate is off; on replay the runner holds the plate.
    const level = room({
      corruption: true,
      spawn: { x: 186, y: 382 },
      switches: [
        {
          id: 'P',
          x: 1200,
          y: 420,
          width: 80,
          color: 'amber',
          label: 'Haste',
          wirePoints: [],
        },
      ],
      hasteFields: [{ ...HF, x: 200, width: 900, switchId: 'P' }],
    });
    // The echo's own run: east along the field, short of the plate.
    const rec = createInitialSimulation(level, []);
    step(rec, INPUT_RIGHT, 150);
    assert.equal(rec.activeSwitches.P, false);
    const run = buildGhostRunFromState(rec, 'echo', 1);
    /** A replay with the runner standing at `x` (left edge) all along. */
    const replay = (x: number): SimulationState => {
      const sim = createInitialSimulation(level, [run]);
      sim.player.x = x;
      return sim;
    };

    // The field stays off on replay too: no drift, no snag.
    const calm = replay(1700);
    for (let i = 0; i < 150; i += 1) {
      stepSimulation(calm, INPUT_NONE);
      assert.ok(!calm.events.some((e) => e.includes('snag')), `${calm.tick}`);
    }

    // The runner stands on the plate: the field runs, the echo races ahead.
    const sim = replay(1226);
    let drift = -1;
    let snag = -1;
    let driftX = 0;
    let snagX = 0;
    for (let i = 0; i < 150 && snag < 0; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const g = sim.ghosts[0]!;
      if (sim.events.includes('snag-drift:0')) {
        drift = sim.tick;
        driftX = g.x;
      }
      if (sim.events.includes('paradox-snag:0')) {
        snag = sim.tick;
        snagX = g.x;
      }
    }
    assert.equal(sim.activeSwitches.P, true);
    assert.ok(drift > 0 && snag > 0, `drift ${drift} snag ${snag}`);
    // The count is in world ticks, not the echo's hasted clock...
    assert.equal(snag - drift, 59);
    // ...so it covers half again the ground before it snags.
    const covered = snagX - driftX;
    assert.ok(
      Math.abs(covered - (59 * (MOVE_SPEED * 1.5)) / 60) < 6,
      `${covered}`
    );
    assert.equal(sim.ghosts[0]!.strain, 'stall');
  });

  void describe('Stage 129', () => {
    /** The race opening every actor runs: 45° shot, onto the hot lane. */
    const opening: WaypointAction[] = [
      { kind: 'fire', up: true },
      { kind: 'runTo', x: 170 },
      { kind: 'jumpTo', x: 260 },
    ];
    /** Replays a solution; returns whether it escaped and the gold. */
    const play = (
      level: LevelDef,
      finalPlayer: WaypointAction[]
    ): { escaped: boolean; verified: boolean; gold: boolean } => {
      const sol = solveLevelWithScript(
        level,
        { ...STAGE_129_SOLUTION, finalPlayer },
        0
      );
      const sim = createInitialSimulation(level, sol.ghostRuns);
      for (const inp of sol.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
      }
      return {
        escaped: sol.escaped,
        verified: verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped,
        gold: Boolean(sim.goldFragmentCollected),
      };
    };

    void it('the dasher reaches P-B only through the haste: without hf-2 it snags short', () => {
      const main = play(STAGE_129, STAGE_129_SOLUTION.finalPlayer);
      assert.deepEqual(main, { escaped: true, verified: true, gold: false });
      const slow: LevelDef = {
        ...STAGE_129,
        hasteFields: STAGE_129.hasteFields!.filter((f) => f.id !== 'hf-2'),
      };
      const sol = solveLevelWithScript(slow, STAGE_129_SOLUTION, 0);
      assert.equal(sol.escaped, false);
      const sim = createInitialSimulation(slow, sol.ghostRuns);
      for (let i = 0; i < 480; i += 1) stepSimulation(sim, INPUT_NONE);
      const dasher = sim.ghosts[1]!;
      assert.equal(dasher.strain, 'stall');
      assert.equal(dasher.groundId, 'eg-lane');
      assert.equal(sim.activeSwitches['P-B'], false);
    });

    void it('secret: hook r-s while t-gate is lit, swing past the gold, re-hit t-gate and make the gate', () => {
      const detour: WaypointAction[] = [
        ...opening,
        { kind: 'runTo', x: 300 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'pump', times: 2, dir: 1 },
        { kind: 'wait', ticks: 20 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 341 },
      ];
      const home: WaypointAction[] = [
        { kind: 'runTo', x: 1700, maxTicks: 500 },
        { kind: 'waitForSwitch', switchId: 'P-B' },
        { kind: 'runTo', x: 1880 },
      ];
      const refresh: WaypointAction[] = [
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
      ];
      assert.deepEqual(play(STAGE_129, [...detour, ...refresh, ...home]), {
        escaped: true,
        verified: true,
        gold: true,
      });
      // The detour spends the window: without the re-hit g-timer is shut.
      assert.equal(play(STAGE_129, [...detour, ...home]).escaped, false);
    });

    void it('secret: with t-gate out, the shutter turns the hook and no jump reaches the gold', () => {
      const sim = createInitialSimulation(STAGE_129, []);
      // Onto the hot lane without lighting the target.
      while (sim.player.x + 14 < 170) stepSimulation(sim, INPUT_RIGHT);
      for (let i = 0; i < 18; i += 1)
        stepSimulation(sim, INPUT_RIGHT | INPUT_JUMP);
      while (!sim.player.onGround) stepSimulation(sim, INPUT_RIGHT);
      while (sim.player.x + 14 < 300) stepSimulation(sim, INPUT_RIGHT);
      stepSimulation(sim, INPUT_NONE);
      stepSimulation(sim, INPUT_CHAIN | INPUT_JUMP);
      const events: string[] = [];
      for (let i = 0; i < 40; i += 1) {
        stepSimulation(sim, INPUT_NONE);
        events.push(...sim.events);
      }
      assert.ok(
        events.some((e) => e.startsWith('chain-clank')),
        events.join(' ')
      );
      assert.ok(!events.some((e) => e.startsWith('chain-hooked')));
      // Jumps all along the hot lane, under and beside the niche.
      for (let i = 0; i < 160; i += 1) {
        stepSimulation(sim, INPUT_RIGHT | INPUT_JUMP);
      }
      assert.equal(sim.goldFragmentCollected, false);
    });
  });
});
