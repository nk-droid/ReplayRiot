import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { RiftZoneDef } from '../shared/corruption';
import type { LevelDef, PlatformDef, Point } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  LAMP_PURIFY_TICKS,
  LOOP_WINDOW_TICKS,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';
import {
  SNAG_DRIFT_PX,
  SNAG_TICKS,
  loopWindow,
  pathPosition,
} from '../shared/strains';
import { coneLamp } from '../shared/corruption';
import { STAGE_061, STAGE_061_SOLUTION } from '../shared/chambers/stage061';
import { STAGE_063, STAGE_063_SOLUTION } from '../shared/chambers/stage063';
import { STAGE_065, STAGE_065_SOLUTION } from '../shared/chambers/stage065';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import { verifyRun } from '../shared/simulation';

const FLOOR = 420;

/** A flat rift-touched room (snags live), no fields. */
const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'strains-test',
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

/** Ticks for a body walking right from the spawn until its centre is at x. */
const walkTo = (x: number): number => Math.ceil((x - 74) / (235 / 60));

/**
 * Plate P under the spawn raises wall W at x 500 while it is held. A
 * recorded echo walked off P long before it got there (no wall); replayed
 * with you standing still on P, the wall stops it. The world changes, the
 * recording doesn't: that is a snag.
 */
const WALL: PlatformDef = {
  id: 'wall',
  x: 500,
  y: 300,
  width: 40,
  height: 120,
  style: 'bridge',
  controlledBySwitchId: 'P',
  behavior: 'extend',
};
const walled = (level: LevelDef): LevelDef => ({
  ...level,
  switches: [
    ...level.switches,
    {
      id: 'P',
      x: 40,
      y: FLOOR,
      width: 70,
      color: 'cyan',
      label: 'P',
      wirePoints: [],
    },
  ],
  platforms: [...level.platforms, WALL],
});

void describe('paradox snag', () => {
  void it('the path is re-recorded from the inputs, not the keyframes', () => {
    const level = room();
    const run = record(level, hold(INPUT_RIGHT, 100));
    const sim = createInitialSimulation(level, [run]);
    const path = sim.snag?.paths[0] ?? new Float64Array(0);
    assert.equal(path.length, 2 * (run.inputs.length + 1));
    // It matches the echo's own replay tick for tick (no drift at all).
    for (let k = 1; k <= 120; k += 1) {
      play(sim, [INPUT_NONE]);
      const at: Point | null = pathPosition(path, sim.ghostClocks[0] ?? 0);
      assert.equal(at?.x, sim.ghosts[0]?.x);
      assert.equal(at?.y, sim.ghosts[0]?.y);
    }
    // Past the end it holds the last point.
    assert.deepEqual(pathPosition(path, 5000), pathPosition(path, 100));
    assert.equal(pathPosition(undefined, 10), null);
  });

  void it('an echo blocked off its path snags into Stall 60 ticks after drifting 48 px', () => {
    const level = room();
    const run = record(level, hold(INPUT_RIGHT, 160));
    const sim = createInitialSimulation(walled(level), [run]);
    const log = play(sim, hold(INPUT_NONE, 220));
    const drift = tickOf(log, 'snag-drift:0');
    const snag = tickOf(log, 'paradox-snag:0');
    assert.ok(drift > 0, 'drift ghost appears');
    assert.equal(snag - drift + 1, SNAG_TICKS);
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), snag);
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'stall');
    // It stands against the wall: stone where it was blocked.
    assert.equal(g.x + ACTOR_WIDTH, WALL.x);
    // Blocked at the wall, about 12 ticks to drift 48 px, then 60 more.
    const blocked = walkTo(WALL.x - ACTOR_WIDTH / 2);
    assert.ok(
      Math.abs(snag - blocked - 72) <= 3,
      `snag ${snag} blocked ${blocked}`
    );
  });

  void it('back within 48 px empties the count (the ghost closes)', () => {
    // A low door at x 400 opens while plate P (under the spawn) is held.
    // Recorded alone, the echo presses on the shut door 20 ticks, hops it
    // and walks to the end wall. Replayed with you on P, the door is open:
    // it runs 78 px ahead of its memory, then waits at the end wall while
    // its memory catches up.
    const level = room({
      switches: [
        {
          id: 'P',
          x: 40,
          y: FLOOR,
          width: 70,
          color: 'cyan',
          label: 'P',
          wirePoints: [],
        },
      ],
      platforms: [
        ...room().platforms,
        {
          id: 'door',
          x: 400,
          y: 380,
          width: 20,
          height: 40,
          style: 'bridge',
          controlledBySwitchId: 'P',
          behavior: 'retract',
        },
        { id: 'end', x: 560, y: 300, width: 40, height: 120, style: 'stone' },
      ],
    });
    const run = record(level, [
      ...hold(INPUT_RIGHT, 100),
      ...hold(INPUT_RIGHT | INPUT_JUMP, 18),
      ...hold(INPUT_RIGHT, 60),
    ]);
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, hold(INPUT_NONE, 260));
    const drift = tickOf(log, 'snag-drift:0');
    const clear = tickOf(log, 'snag-clear:0');
    assert.ok(drift > 0 && clear > drift, `drift ${drift} clear ${clear}`);
    assert.ok(clear - drift < SNAG_TICKS);
    assert.equal(tickOf(log, 'paradox-snag:0'), -1);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('a spent echo snags against its final keyframe', () => {
    // It ends its recording on a crumbling ledge, which gives way after.
    const level = room({
      platforms: [
        {
          id: 'floor',
          x: 0,
          y: FLOOR,
          width: 300,
          height: 120,
          style: 'stone',
        },
        { id: 'low', x: 300, y: 500, width: 1100, height: 40, style: 'stone' },
        {
          id: 'ledge',
          x: 300,
          y: FLOOR,
          width: 100,
          height: 20,
          style: 'stone',
          crumble: true,
        },
      ],
    });
    const run = record(level, hold(INPUT_RIGHT, walkTo(330)));
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, hold(INPUT_NONE, 200));
    assert.ok(tickOf(log, 'crumble-fall:ledge') > run.inputs.length);
    assert.ok(tickOf(log, 'paradox-snag:0') > 0);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
  });

  void it('forged keyframes change nothing (the server re-records)', () => {
    const level = room();
    const run = record(level, hold(INPUT_RIGHT, 160));
    const forged: GhostRun = {
      ...run,
      keyframes: run.keyframes.map((k) => ({ ...k, x: k.x + 300 })),
    };
    const honest = play(createInitialSimulation(walled(level), [run]), [
      ...hold(INPUT_NONE, 220),
    ]);
    const lied = play(createInitialSimulation(walled(level), [forged]), [
      ...hold(INPUT_NONE, 220),
    ]);
    assert.deepEqual(lied, honest);
    // Unblocked, the forged echo never drifts at all.
    const free = play(createInitialSimulation(level, [forged]), [
      ...hold(INPUT_NONE, 220),
    ]);
    assert.ok(!free.some((e) => e.includes('snag')));
  });

  void it('only in rift-touched chambers, and the runner is immune', () => {
    const level = room({ corruption: false });
    const run = record(level, hold(INPUT_RIGHT, 160));
    const sim = createInitialSimulation(walled(level), [run]);
    const log = play(sim, hold(INPUT_NONE, 220));
    assert.ok(!log.some((e) => e.includes('snag')));
    assert.equal(sim.snag, null);
    // The runner walks into the wall for seconds: nothing happens to it.
    const live = createInitialSimulation(walled(room()), []);
    play(live, hold(INPUT_RIGHT, 300));
    assert.equal(live.status, 'running');
  });

  void it('a stall resumed by a lamp is late, not drifting: no second snag', () => {
    const field: RiftZoneDef = {
      id: 'f',
      rect: { x: 400, y: 250, w: 400, h: 170 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 820, y: 416 },
      nodeCoverable: false,
    };
    const level = room({
      riftFields: [field],
      switches: [
        {
          id: 'P',
          x: 150,
          y: FLOOR,
          width: 60,
          color: 'cyan',
          label: 'P',
          wirePoints: [],
        },
      ],
      lamps: [
        coneLamp({
          id: 'L',
          x: 640,
          y: 200,
          halfWidthAtFloor: 60,
          floorY: FLOOR,
          switchId: 'P',
        }),
      ],
    });
    const run = record(level, hold(INPUT_RIGHT, 200));
    const sim = createInitialSimulation(level, [run]);
    const log: string[] = [];
    while (sim.ghosts[0]!.strain === 'none' && sim.tick < 300) {
      play(sim, [INPUT_NONE], log);
    }
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    // Frozen 2 s, then lit: it walks on late but on its own timeline.
    play(sim, hold(INPUT_NONE, 120), log);
    play(sim, hold(INPUT_RIGHT, walkTo(180)), log);
    play(sim, hold(INPUT_NONE, LAMP_PURIFY_TICKS + 200), log);
    assert.ok(tickOf(log, 'clone-purified:0') > 0);
    assert.equal(tickOf(log, 'paradox-snag:0'), -1);
    assert.ok((sim.snag?.drift[0] ?? 99) < SNAG_DRIFT_PX);
  });

  void it('stone: a stalled echo jams a crusher and holds a press plate', () => {
    const level = room({
      switches: [
        {
          id: 'R',
          x: 456,
          y: FLOOR,
          width: 44,
          color: 'amber',
          label: 'R',
          wirePoints: [],
          stoneOnly: true,
        },
      ],
      crushers: [
        {
          id: 'c',
          x: 456,
          width: 44,
          topY: 300,
          bottomY: FLOOR,
          periodTicks: 180,
          firstSlamTick: 240,
          slamTicks: 30,
          telegraphTicks: 30,
        },
      ],
    });
    // Walks straight through, well before the first slam.
    const run = record(level, hold(INPUT_RIGHT, 160));
    // Live, it crosses the press plate: the plate stays up.
    const clean = createInitialSimulation(level, [run]);
    let pressed = false;
    for (let t = 0; t < 230; t += 1) {
      play(clean, [INPUT_NONE]);
      pressed ||= Boolean(clean.activeSwitches.R);
    }
    assert.equal(pressed, false);
    // Blocked by the wall on the plate at ~106, it snags at ~178, before
    // the slam at 240; the slam jams on it and the plate holds.
    const sim = createInitialSimulation(walled(level), [run]);
    const log = play(sim, hold(INPUT_NONE, 400));
    assert.ok(tickOf(log, 'paradox-snag:0') < 240);
    assert.equal(tickOf(log, 'crusher-jammed:c'), 241);
    assert.ok(!log.some((e) => e.includes('clone-crushed')));
    assert.equal(sim.ghosts[0]!.alive, true);
    assert.equal(sim.activeSwitches.R, true);
  });
});

/** A walled cradle (x 200–480) at floor 500, with a loop field over it. */
const LOOP_FIELD: RiftZoneDef = {
  id: 'k',
  rect: { x: 200, y: 400, w: 280, h: 100 },
  strain: 'loop',
  mode: 'static',
  nodeAt: { x: 200, y: 460 },
  nodeCoverable: false,
};
const cradle = (extra: Partial<LevelDef> = {}): LevelDef =>
  room({
    corruption: false,
    spawn: { x: 640, y: 380 - ACTOR_HEIGHT },
    platforms: [
      { id: 'wall', x: 160, y: 0, width: 40, height: 540, style: 'stone' },
      { id: 'pit', x: 200, y: 500, width: 280, height: 40, style: 'stone' },
      { id: 'spawn', x: 480, y: 380, width: 920, height: 160, style: 'stone' },
    ],
    riftFields: [LOOP_FIELD],
    ...extra,
  });

void describe('Loop strain', () => {
  void it('repeats the 120 ticks of input before the fracture, forever', () => {
    const level = cradle();
    // Left ~1 s (off the edge, into the static), then Right ~1 s.
    const run = record(level, [
      ...hold(INPUT_LEFT, 60),
      ...hold(INPUT_RIGHT, 200),
    ]);
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, hold(INPUT_NONE, 160));
    const f = tickOf(log, 'clone-fractured:0:loop');
    assert.ok(f > 0);
    const g = sim.ghosts[0]!;
    const w = loopWindow(sim, 0, LOOP_WINDOW_TICKS)!;
    assert.equal(w.length, LOOP_WINDOW_TICKS);
    assert.equal(w.start, g.strainClock - LOOP_WINDOW_TICKS);
    // Its x a whole window apart is the same (it paces wall to wall).
    play(sim, hold(INPUT_NONE, 240), log);
    const xs: number[] = [];
    for (let k = 0; k < 2 * LOOP_WINDOW_TICKS; k += 1) {
      play(sim, [INPUT_NONE], log);
      xs.push(sim.ghosts[0]!.x);
    }
    for (let k = 0; k < LOOP_WINDOW_TICKS; k += 1) {
      assert.equal(xs[k], xs[k + LOOP_WINDOW_TICKS]);
    }
    assert.ok(Math.max(...xs) - Math.min(...xs) > 150, 'it paces');
    // One repeat event per window, and its recording never moves on.
    const repeats = log.filter((e) => e.endsWith('loop-repeat:0')).length;
    assert.ok(repeats >= 4, `repeats ${repeats}`);
    assert.equal(sim.ghostClocks[0], g.strainClock);
  });

  void it('fractured in its first 2 s, the window is what exists', () => {
    // Spawned near the edge, it is in the static within half a second.
    const level = cradle({ spawn: { x: 520, y: 380 - ACTOR_HEIGHT } });
    const run = record(level, [
      ...hold(INPUT_LEFT, 50),
      ...hold(INPUT_RIGHT, 200),
    ]);
    const sim = createInitialSimulation(level, [run]);
    play(sim, hold(INPUT_NONE, 200));
    const w = loopWindow(sim, 0, LOOP_WINDOW_TICKS)!;
    assert.equal(w.start, 0);
    assert.ok(w.length < LOOP_WINDOW_TICKS && w.length > 60);
  });

  void it('a one-way window presses on the wall and never comes back', () => {
    const level = cradle();
    const run = record(level, hold(INPUT_LEFT, 300));
    const sim = createInitialSimulation(level, [run]);
    play(sim, hold(INPUT_NONE, 400));
    assert.equal(sim.ghosts[0]!.strain, 'loop');
    assert.equal(sim.ghosts[0]!.x, 200);
  });

  void it('a pacing loop re-trips a wire every pass', () => {
    const level = cradle({
      tripwires: [{ id: 'w', x1: 330, x2: 340, y: 490, trapIds: ['g'] }],
      arrowTraps: [{ id: 'g', x: 700, y: 200, dir: 1 }],
    });
    const run = record(level, [
      ...hold(INPUT_LEFT, 60),
      ...hold(INPUT_RIGHT, 200),
    ]);
    const sim = createInitialSimulation(level, [run]);
    const log = play(sim, hold(INPUT_NONE, 1200));
    const trips = log.filter((e) => e.endsWith('tripwire:w')).length;
    // Two crossings per 2 s window over ~18 s.
    assert.ok(trips >= 14, `trips ${trips}`);
  });

  void it('a gargoyle note with hitsTargets lights a timer bullseye', () => {
    const level = room({
      corruption: false,
      tripwires: [{ id: 'w', x1: 200, x2: 210, y: 410, trapIds: ['g'] }],
      arrowTraps: [{ id: 'g', x: 300, y: 300, dir: 1, hitsTargets: true }],
      targets: [{ id: 't', x: 600, y: 300, ticks: 240 }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, hold(INPUT_RIGHT, walkTo(240)));
    play(sim, hold(INPUT_NONE, 60), log);
    assert.ok(tickOf(log, 'target-lit:t') > 0);
    assert.equal(sim.activeSwitches.t, true);
    // Without the flag, a trap arrow flies on past it.
    const plain = room({
      ...level,
      arrowTraps: [{ id: 'g', x: 300, y: 300, dir: 1 }],
    });
    const sim2 = createInitialSimulation(plain, []);
    const log2 = play(sim2, hold(INPUT_RIGHT, walkTo(240)));
    play(sim2, hold(INPUT_NONE, 60), log2);
    assert.equal(tickOf(log2, 'target-lit:t'), -1);
  });
});

/** Solves a chamber's script and checks the server verify and every clone. */
const solveChamber = (level: LevelDef, script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(level, script);
  assert.ok(sol.escaped, `${level.id} solves: ${sol.failReason}`);
  assert.ok(verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped);
  sol.ghostRuns.forEach((_, drop) => {
    const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
    const v = verifyRun(level, fewer, sol.winningInputs);
    assert.equal(v.escaped, false, `${level.id} needs clone ${drop + 1}`);
  });
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log = play(sim, sol.winningInputs);
  assert.ok(
    !log.some((e) => /clone-(shot|crushed|lost|drowned)/.test(e)),
    `${level.id}: no echo dies`
  );
  return { sol, log };
};

void describe('stages 61, 63, 65', () => {
  void it('61: both echoes snag on the press plates and jam the crushers', () => {
    const { sol: won, log } = solveChamber(STAGE_061, STAGE_061_SOLUTION);
    assert.ok(tickOf(log, 'paradox-snag:0') > 0);
    assert.ok(tickOf(log, 'paradox-snag:1') > 0);
    // Played on past your exit (a door that never opens), every slam
    // jams on the two stalls and no echo is crushed.
    const shut: LevelDef = {
      ...STAGE_061,
      exit: { ...STAGE_061.exit, requiredSwitchIds: ['never'] },
    };
    const on = createInitialSimulation(shut, won.ghostRuns);
    const later = play(on, [...won.winningInputs, ...hold(INPUT_NONE, 400)]);
    assert.ok(tickOf(later, 'crusher-jammed:c1') > 0);
    assert.ok(tickOf(later, 'crusher-jammed:c2') > 0);
    assert.ok(!later.some((e) => e.includes('clone-crushed')));
    // Without the CR2 drop, echo 2 walks home and G2 stays shut.
    const noDrop: LevelSolutionScript = {
      ...STAGE_061_SOLUTION,
      finalPlayer: [
        ...STAGE_061_SOLUTION.finalPlayer.slice(0, 10),
        { kind: 'waitUntil', tick: 900 },
      ],
    };
    const sol = solveLevelWithScript(STAGE_061, noDrop);
    const sim = createInitialSimulation(STAGE_061, sol.ghostRuns);
    play(sim, sol.winningInputs);
    assert.equal(sim.activeSwitches.p2, false);
  });

  void it('61: a forged keyframe path can’t stall an echo on R1', () => {
    // The cheat: echo 1 walks onto R1 and stands there (no crate), with
    // keyframes that claim it walked on, so it would snag on R1 and hold
    // G1 as stone. Re-recorded from its inputs, it is never off its path:
    // it stands alive on R1 until C1 crushes it, and G1 stays shut.
    const onR1: LevelSolutionScript = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 120 },
            { kind: 'jumpTo', x: 170 },
            { kind: 'runTo', x: 480 },
            { kind: 'waitUntil', tick: 180 },
            { kind: 'runTo', x: 550 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 1 }],
    };
    const [run] = solveLevelWithScript(STAGE_061, onR1).ghostRuns;
    assert.ok(run);
    const forged: GhostRun = {
      ...run,
      keyframes: run.keyframes.map((k) =>
        k.tick >= 200 ? { ...k, x: k.x + 200 } : k
      ),
    };
    const sim = createInitialSimulation(STAGE_061, [forged]);
    const log = play(sim, hold(INPUT_NONE, 420));
    assert.equal(tickOf(log, 'paradox-snag:0'), -1);
    assert.ok(tickOf(log, 'clone-crushed:0:c1') > 0);
    assert.ok(!log.some((e) => e.endsWith('switch-on:r1')));
    // The honest solution still verifies with every keyframe forged.
    const sol = solveLevelWithScript(STAGE_061, STAGE_061_SOLUTION);
    const junk = sol.ghostRuns.map((g) => ({
      ...g,
      keyframes: g.keyframes.map((k) => ({ ...k, x: 0, y: 0 })),
    }));
    assert.ok(verifyRun(STAGE_061, junk, sol.winningInputs).escaped);
  });

  void it('63: two loops: the arrow step and the ferry beat', () => {
    const { log } = solveChamber(STAGE_063, STAGE_063_SOLUTION);
    assert.ok(tickOf(log, 'clone-fractured:0:loop') > 0);
    assert.ok(tickOf(log, 'clone-fractured:1:loop') > 0);
    const flips = log.filter((e) => e.includes('lever-flipped')).length;
    assert.ok(flips >= 2, `flips ${flips}`);
  });

  void it('65: two phase-locked voices keep T1 and T2 lit for good', () => {
    const { sol } = solveChamber(STAGE_065, STAGE_065_SOLUTION);
    // Replay the voices alone far past the run: T1 and T2 never go out.
    const sim = createInitialSimulation(STAGE_065, sol.ghostRuns);
    sim.player.alive = false;
    let darkT1 = 0;
    let darkT2 = 0;
    for (let t = 0; t < 2400; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.tick > 360 && !sim.activeSwitches.t1) darkT1 += 1;
      if (sim.tick > 360 && !sim.activeSwitches.t2) darkT2 += 1;
    }
    assert.equal(darkT1, 0);
    assert.equal(darkT2, 0);
    const w0 = loopWindow(sim, 0, LOOP_WINDOW_TICKS);
    const w1 = loopWindow(sim, 1, LOOP_WINDOW_TICKS);
    assert.equal(w0?.length, LOOP_WINDOW_TICKS);
    assert.equal(w1?.length, LOOP_WINDOW_TICKS);
  });
});
