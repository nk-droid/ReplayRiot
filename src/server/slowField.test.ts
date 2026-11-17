import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, WaterDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { slowLag, slowPeriod } from '../shared/slowField';
import { SNAG_DRIFT_PX, SNAG_TICKS } from '../shared/strains';

const FLOOR = 420;

/**
 * A flat rift-touched room (snags live) with a slow film on the floor:
 * 40 px of shallow slow water over x 300–600, which a walker wades through.
 */
const POOL: WaterDef = {
  id: 'pool',
  x: 300,
  y: FLOOR - 40,
  width: 300,
  height: 40,
  slow: 0.5,
  // A film you wade: no swim physics, so only the slow clock differs.
  shallow: true,
};
const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'slow-test',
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
  corruption: true,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1400, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1300,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  water: [POOL],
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

/** Steps `ticks` with the runner idle, logging `tick:event`. */
const run = (
  sim: SimulationState,
  ticks: number,
  log: string[] = [],
  each: (sim: SimulationState) => void = () => {}
): string[] => {
  for (let k = 0; k < ticks && sim.status === 'running'; k += 1) {
    stepSimulation(sim, INPUT_NONE);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    each(sim);
  }
  return log;
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

void describe('Slow field (stage 88)', () => {
  void it('0.5 is a half step: one turn in two', () => {
    assert.equal(slowPeriod(POOL), 2);
    assert.equal(slowPeriod({ ...POOL, slow: 1 / 3 }), 3);
    assert.equal(slowPeriod({ ...POOL, slow: undefined }), 1);
  });

  void it('the runner is immune: it wades at full speed', () => {
    const plain = createInitialSimulation(room({ water: [] }), []);
    const slow = createInitialSimulation(room(), []);
    for (let k = 0; k < 200; k += 1) {
      stepSimulation(plain, INPUT_RIGHT);
      stepSimulation(slow, INPUT_RIGHT);
      assert.equal(slow.player.x, plain.player.x, `tick ${k}`);
    }
  });

  void it('a wading echo moves on alternate ticks, falls behind its memory and snags mid-pool', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, 260));
    const sim = createInitialSimulation(level, [echo]);
    const xs: number[] = [];
    const log = run(sim, 260, [], (s) => xs.push(s.ghosts[0]!.x));
    const enter = tickOf(log, 'slow-enter:0:pool');
    assert.ok(enter > 0, 'it wades in');
    // Inside, it moves on its turn and holds still on the next tick.
    const moves = xs
      .slice(enter + 4, enter + 25)
      .map((x, k, a) => (k === 0 ? 0 : x - a[k - 1]!))
      .slice(1);
    assert.ok(
      moves.every((d, k) => k === 0 || (d === 0) !== (moves[k - 1] === 0))
    );
    assert.equal(moves.filter((d) => d === 0).length, moves.length / 2);
    // Its drift ghost shows, then it stalls inside the pool (48 px, 60 ticks).
    const drift = tickOf(log, 'snag-drift:0');
    const snag = tickOf(log, 'paradox-snag:0');
    assert.ok(drift > enter, `drift at ${drift}`);
    assert.equal(snag - drift, SNAG_TICKS - 1);
    assert.ok(log.includes(`${snag}:clone-fractured:0:stall`));
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'stall');
    assert.ok(g.x + 14 > POOL.x && g.x + 14 < POOL.x + POOL.width);
    // Nothing killed it.
    assert.ok(g.alive && g.fate === 'active');
  });

  void it('a fracture settles the lag: the memory clock is the input it reached', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, 260));
    const sim = createInitialSimulation(level, [echo]);
    let lagBefore = 0;
    let clockBefore = 0;
    const log = run(sim, 260, [], (s) => {
      if (s.ghosts[0]!.strain === 'none') {
        lagBefore = slowLag(s, 0);
        clockBefore = s.ghostClocks[0]!;
      }
    });
    assert.ok(tickOf(log, 'paradox-snag:0') > 0);
    assert.ok(lagBefore > 20, `lag ${lagBefore}`);
    assert.equal(slowLag(sim, 0), 0);
    // Wound back by the lag (its last clean tick, plus that tick's turn).
    assert.ok(Math.abs(sim.ghostClocks[0]! - (clockBefore - lagBefore)) <= 1);
    assert.equal(sim.ghosts[0]!.strainClock, sim.ghostClocks[0]);
  });

  void it('an echo standing still in slow water never drifts', () => {
    const level = room();
    // Step 40 px into the pool and stand there for 5 s.
    const echo = record(level, [
      ...hold(INPUT_RIGHT, 70),
      ...hold(INPUT_NONE, 300),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    let maxDrift = 0;
    const log = run(sim, 370, [], (s) => {
      maxDrift = Math.max(maxDrift, s.snag?.drift[0] ?? 0);
    });
    assert.ok(tickOf(log, 'slow-enter:0:pool') > 0);
    assert.equal(tickOf(log, 'paradox-snag:0'), -1);
    assert.ok(maxDrift < SNAG_DRIFT_PX, `drift ${maxDrift}`);
    // Its memory ran on while it stood: the lag grew, the drift didn't.
    assert.ok(slowLag(sim, 0) > 100);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('leaving keeps the lag: a short wade and a long walk snags on the far bank', () => {
    const level = room({ water: [{ ...POOL, width: 60 }] });
    const echo = record(level, hold(INPUT_RIGHT, 260));
    const sim = createInitialSimulation(level, [echo]);
    const log = run(sim, 260);
    const left = tickOf(log, 'slow-leave:0');
    const snag = tickOf(log, 'paradox-snag:0');
    assert.ok(left > 0 && snag > left, `left ${left}, snag ${snag}`);
    assert.ok(sim.ghosts[0]!.x > POOL.x + 60);
  });

  void it('a jump in slow water rises as high, twice as slowly', () => {
    const level = room();
    const jump = [
      ...hold(INPUT_RIGHT, 70),
      ...hold(INPUT_JUMP, 12),
      ...hold(INPUT_NONE, 120),
    ];
    const echo = record(level, jump);
    const dry = record(room({ water: [] }), jump);
    const peak = (
      runs: GhostRun[],
      lvl: LevelDef
    ): { top: number; at: number } => {
      const sim = createInitialSimulation(lvl, runs);
      let top = Infinity;
      let at = 0;
      run(sim, 200, [], (s) => {
        if (s.ghosts[0]!.y < top) {
          top = s.ghosts[0]!.y;
          at = s.tick;
        }
      });
      return { top, at };
    };
    const slow = peak([echo], level);
    const plain = peak([dry], room({ water: [] }));
    assert.ok(
      Math.abs(slow.top - plain.top) < 1,
      `${slow.top} vs ${plain.top}`
    );
    assert.ok(
      slow.at - 70 > 1.8 * (plain.at - 70),
      `${slow.at} vs ${plain.at}`
    );
  });

  void it('replays exactly: the server verify matches a second replay tick for tick', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, 260));
    const runner = [...hold(INPUT_RIGHT, 400)];
    const a = createInitialSimulation(level, [echo]);
    const b = createInitialSimulation(level, [echo]);
    for (const inp of runner) {
      stepSimulation(a, inp);
      stepSimulation(b, inp);
      assert.equal(a.ghosts[0]!.x, b.ghosts[0]!.x);
      assert.equal(a.ghostClocks[0], b.ghostClocks[0]);
    }
    const v = verifyRun(level, [echo], runner);
    assert.equal(v.escaped, a.status === 'escaped');
  });

  void it('dry slow water slows nobody: only the live water counts', () => {
    // The same film, drained to its bed (`startY` = bed).
    const level = room({ water: [{ ...POOL, startY: POOL.y + POOL.height }] });
    const echo = record(level, hold(INPUT_RIGHT, 260));
    const sim = createInitialSimulation(level, [echo]);
    const log = run(sim, 260);
    assert.equal(tickOf(log, 'slow-enter:0:pool'), -1);
    assert.equal(slowLag(sim, 0), 0);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('changes nothing in a chamber without slow water', () => {
    const level = room({ water: [{ ...POOL, slow: undefined }] });
    const sim = createInitialSimulation(level, []);
    assert.equal(sim.slowField, null);
  });
});
