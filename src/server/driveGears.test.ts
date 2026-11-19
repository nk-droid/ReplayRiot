import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { chainEnds, chainOwner, type ChainState } from '../shared/chain';
import {
  driveGearDeg,
  driveGearHalted,
  driveGearRingPoint,
  driveGearStopped,
  gearRingId,
  gearWaitDone,
  type DriveGearDef,
} from '../shared/driveGears';
import type { LevelDef, Point } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { STAGE_132, STAGE_132_SOLUTION } from '../shared/chambers/stage132';

/**
 * Drive gear labs (`DRIVEGEAR_API.md`). A bare hall: floor at y 500, spawn
 * with the hand at (504, 481), a post whose knot (500, 481) is 4 px behind
 * it, and a gear centred (650, 321), r 160, so its lowest point (650, 481)
 * is at hand height. It turns 30°/s counterclockwise (the bottom moves
 * east, away from the post); ring 0 starts at 100°, just west of the bottom.
 */
const KIT = {
  tier: 3,
  ratchet: true,
  tempered: true,
  bind: true,
  quickRelease: true,
} as const;

const GEAR: DriveGearDef = {
  id: 'g',
  center: { x: 650, y: 321 },
  radius: 160,
  degPerSec: -30,
  strain: 4,
  rimRings: [0, 90, 180, 270],
  startDeg: 100,
  controls: ['door'],
};

const lab = (
  gear: Partial<DriveGearDef> = {},
  patch: Partial<LevelDef> = {}
): LevelDef => ({
  id: 'drive-gear-lab',
  dayLabel: 'Lab',
  title: 'Drive Gear Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1600,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 490, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1600, height: 40, style: 'stone' },
    {
      id: 'door',
      x: 1300,
      y: 300,
      width: 20,
      height: 200,
      style: 'stone',
      controlledBySwitchId: gear.id ?? 'g',
      behavior: 'retract',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  posts: [{ id: 'p', x: 500, y: 500 }],
  chain: { ...KIT },
  driveGears: [{ ...GEAR, ...gear }],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

/** Every event of a lab run, with its tick. */
const logs = new WeakMap<SimulationState, Array<[number, string]>>();

const step = (sim: SimulationState, input: InputBitmask): void => {
  stepSimulation(sim, input);
  const log = logs.get(sim) ?? [];
  for (const e of sim.events) log.push([sim.tick, e]);
  logs.set(sim, log);
};

/** The first tick an event starting with `prefix` fired (-1 if none). */
const firstTick = (sim: SimulationState, prefix: string): number =>
  (logs.get(sim) ?? []).find(([, e]) => e.startsWith(prefix))?.[0] ?? -1;

const run = (
  sim: SimulationState,
  steps: Steps,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      step(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

/** Steps the run with no input until an event starting with `prefix`. */
const untilEvent = (sim: SimulationState, prefix: string, limit = 400) => {
  for (let i = 0; i < limit && sim.status === 'running'; i += 1) {
    step(sim, INPUT_NONE);
    if (sim.events.some((e) => e.startsWith(prefix))) return sim.tick;
  }
  return -1;
};

const dist = (a: Point, b: Point): number =>
  Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

const tiedOn = (sim: SimulationState): ChainState[] =>
  (sim.chain?.chains ?? []).filter((c) => c.phase === 'tied');

/** Throw level at ring 0 and tie off at the post the moment it bites. */
const hookAndTie = (sim: SimulationState): number => {
  run(sim, [[INPUT_CHAIN, 1]]);
  const bite = untilEvent(sim, 'chain-hooked:-1:gear:');
  run(sim, [
    [INPUT_CHAIN, 1],
    [INPUT_NONE, 1],
  ]);
  return bite;
};

void describe('drive gears: turning and rim rings', () => {
  void it('turns degPerSec / 60 a tick, its rings riding the rim', () => {
    const sim = createInitialSimulation(lab(), []);
    assert.equal(driveGearDeg(sim, 'g'), 100);
    run(sim, [[INPUT_NONE, 20]]);
    assert.ok(Math.abs(driveGearDeg(sim, 'g') - 90) < 1e-9);
    const p = driveGearRingPoint(sim, gearRingId('g', 0))!;
    assert.ok(dist(p, { x: 650, y: 481 }) < 1e-6);
    // Ring 1 sits 90° on: at the gear's west side.
    const q = driveGearRingPoint(sim, gearRingId('g', 1))!;
    assert.ok(dist(q, { x: 490, y: 321 }) < 1e-6);
    assert.equal(driveGearStopped(sim, 'g'), false);
    // Not halted, so a drive gear's door stays shut.
    assert.equal(Boolean(sim.activeSwitches.g), false);
  });

  void it('a rim ring is a Fixed hook point (level throw at hand height)', () => {
    const sim = createInitialSimulation(lab(), []);
    run(sim, [[INPUT_CHAIN, 1]]);
    const bite = untilEvent(sim, 'chain-hooked:-1:gear:g#0');
    assert.ok(bite > 0 && bite < 12, `bit at ${bite}`);
  });

  void it('a hand-held chain never holds it: the holder is dragged along', () => {
    const sim = createInitialSimulation(lab({ startDeg: 96 }), []);
    run(sim, [[INPUT_CHAIN, 1]]);
    untilEvent(sim, 'chain-hooked:-1:gear:g#0');
    const x0 = sim.player.x;
    const d0 = driveGearDeg(sim, 'g');
    run(sim, [[INPUT_NONE, 30]]);
    assert.equal(driveGearStopped(sim, 'g'), false);
    assert.ok(Math.abs(driveGearDeg(sim, 'g') - (d0 - 15)) < 1e-6);
    assert.ok(sim.player.x > x0 + 5, 'dragged east with the ring');
  });
});

void describe('drive gears: held short and halted', () => {
  void it('a tie stops it where the chain goes taut; short of its strain it goes red and snaps', () => {
    const sim = createInitialSimulation(lab(), []);
    hookAndTie(sim);
    const c = tiedOn(sim)[0]!;
    assert.equal(c.tie?.kind, 'post');
    assert.equal(c.target?.kind, 'gear');
    run(sim, [[INPUT_NONE, 200]]);
    // Held the tick it was tied, red for 120 ticks (Tempered), then it snaps.
    const held = firstTick(sim, 'gear-held:g');
    const snapped = firstTick(sim, 'chain-break');
    assert.equal(held, firstTick(sim, 'chain-tied:-1:post:p'));
    assert.equal(snapped - held, 119);
    assert.equal(chainOwner(sim, sim.player)?.status, 'broken');
    assert.equal(driveGearStopped(sim, 'g'), false);
  });

  void it('stops exactly where the chain is taut, and a drive gear held short keeps its door shut', () => {
    const sim = createInitialSimulation(lab(), []);
    hookAndTie(sim);
    assert.ok(firstTick(sim, 'gear-held:g') > 0);
    run(sim, [[INPUT_NONE, 10]]);
    const c = tiedOn(sim)[0]!;
    const e = chainEnds(sim, c)!;
    assert.ok(Math.abs(dist(e.holder, e.target) - c.length) < 1e-3);
    assert.equal(c.tension, 'over');
    const st = sim.chain!.driveGears!.g!;
    assert.equal(st.sum, 2);
    assert.equal(st.halted, false);
    assert.equal(Boolean(sim.activeSwitches.g), false);
    const door = sim.level.platforms.find((p) => p.id === 'door')!;
    assert.equal(isPlatformSolid(door, sim.activeSwitches), true);
  });

  void it('a governor publishes its switch whenever it is stopped (held short too)', () => {
    const sim = createInitialSimulation(lab({ governor: true }), []);
    hookAndTie(sim);
    assert.ok(firstTick(sim, 'gear-held:g') > 0);
    run(sim, [[INPUT_NONE, 1]]);
    assert.equal(Boolean(sim.activeSwitches.g), true);
    const door = sim.level.platforms.find((p) => p.id === 'door')!;
    assert.equal(isPlatformSolid(door, sim.activeSwitches), false);
    untilEvent(sim, 'gear-turn:g');
    run(sim, [[INPUT_NONE, 1]]);
    assert.equal(Boolean(sim.activeSwitches.g), false);
  });

  void it('two ties reach strain 4: halted for good, no strain, door open', () => {
    // The echo ties at a winch knot 30 px east (no hook bites a winch, its
    // plate is far off: it counts 2) and walks on past the ring; you tie at
    // the post: 2 + 2.
    const level = lab(
      {},
      {
        winches: [{ id: 'w', x: 530, y: 500, plateId: 'pw' }],
        switches: [
          {
            id: 'pw',
            x: 1500,
            y: 500,
            width: 60,
            color: 'amber',
            label: 'Winch',
            wirePoints: [],
          },
        ],
      }
    );
    const rec = createInitialSimulation(level, []);
    run(rec, [[INPUT_RIGHT, 8]]);
    hookAndTie(rec);
    assert.equal(tiedOn(rec)[0]?.tie?.id, 'w');
    run(rec, [[INPUT_RIGHT, 60]]);
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [ghost]);
    run(sim, [[INPUT_NONE, rec.tick]]);
    assert.equal(sim.chain!.driveGears!.g!.sum, 2);
    hookAndTie(sim);
    assert.equal(tiedOn(sim).length, 2);
    let breaks = 0;
    run(sim, [[INPUT_NONE, 600]], (s) => {
      if (s.events.some((e) => e.startsWith('chain-break'))) breaks += 1;
    });
    assert.equal(driveGearHalted(sim, 'g'), true);
    assert.equal(breaks, 0);
    for (const c of tiedOn(sim)) assert.equal(c.overTicks, 0);
    assert.equal(sim.chain!.driveGears!.g!.sum, 4);
    assert.equal(Boolean(sim.activeSwitches.g), true);
    const door = sim.level.platforms.find((p) => p.id === 'door')!;
    assert.equal(isPlatformSolid(door, sim.activeSwitches), false);
  });

  void it('a winch counts 4 while its plate is held, 2 otherwise', () => {
    // The post becomes a winch; its plate is a pad under the spawn's
    // left (held by whoever stands there).
    const level = lab(
      { strain: 4 },
      {
        posts: [],
        winches: [{ id: 'w', x: 500, y: 500, plateId: 'pw' }],
        switches: [
          {
            id: 'pw',
            x: 470,
            y: 500,
            width: 70,
            color: 'amber',
            label: 'Winch',
            wirePoints: [],
          },
        ],
      }
    );
    const sim = createInitialSimulation(level, []);
    hookAndTie(sim);
    assert.equal(tiedOn(sim)[0]?.tie?.kind, 'winch');
    run(sim, [[INPUT_NONE, 3]]);
    // The runner stands on the plate: 4 = strain, halted, no strain.
    assert.equal(sim.chain!.driveGears!.g!.sum, 4);
    assert.equal(driveGearHalted(sim, 'g'), true);
    // Step off the plate: 2, held short, red.
    run(sim, [[INPUT_RIGHT, 30]]);
    run(sim, [[INPUT_NONE, 3]]);
    assert.equal(sim.chain!.driveGears!.g!.sum, 2);
    assert.equal(driveGearHalted(sim, 'g'), false);
    assert.ok(tiedOn(sim)[0]!.overTicks > 0);
  });

  void it('two chains on one turning winch: its crank counts once (4 + 2)', () => {
    // White box: two taut chains from the winch knot to ring 0, laid in by
    // hand (a free press at a tied knot would untie the first).
    const level = lab(
      { strain: 8, startDeg: 90 },
      {
        winches: [{ id: 'w', x: 530, y: 500, plateId: 'pw' }],
        switches: [
          {
            id: 'pw',
            x: 470,
            y: 500,
            width: 60,
            color: 'amber',
            label: 'Winch',
            wirePoints: [],
          },
        ],
      }
    );
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    run(sim, [[INPUT_NONE, 2]]);
    const w = sim.chain!;
    const knot = { x: 530, y: 481 };
    const ring = driveGearRingPoint(sim, gearRingId('g', 0))!;
    for (const owner of [-1, 0]) {
      w.chains.push({
        id: w.nextId,
        owner,
        phase: 'tied',
        x: ring.x,
        y: ring.y,
        vx: 0,
        vy: 0,
        ticks: 0,
        blocking: false,
        target: { kind: 'gear', id: gearRingId('g', 0), ox: 0, oy: 0 },
        tie: { kind: 'winch', id: 'w', ...knot },
        length: dist(knot, ring),
        tension: 'taut',
        overTicks: 0,
        charged: 0,
        chewTicks: 0,
        reeling: false,
        hauled: false,
        strained: false,
        arrived: false,
        heavyShown: false,
        hx: knot.x,
        hy: knot.y,
        tx: ring.x,
        ty: ring.y,
      });
      w.nextId += 1;
    }
    run(sim, [[INPUT_NONE, 3]]);
    assert.equal(Boolean(sim.activeSwitches.pw), true);
    assert.equal(driveGearStopped(sim, 'g'), true);
    assert.equal(sim.chain!.driveGears!.g!.sum, 6);
  });

  void it('the fuse resets when the sum reaches the strain', () => {
    const level = lab(
      { strain: 4 },
      {
        posts: [],
        winches: [{ id: 'w', x: 500, y: 500, plateId: 'pw' }],
        switches: [
          {
            id: 'pw',
            x: 640,
            y: 500,
            width: 60,
            color: 'amber',
            label: 'Winch',
            wirePoints: [],
          },
        ],
      }
    );
    const sim = createInitialSimulation(level, []);
    hookAndTie(sim);
    // Red while the runner walks to the plate (~40 ticks), then halted.
    run(sim, [[INPUT_RIGHT, 40]]);
    run(sim, [[INPUT_NONE, 300]]);
    assert.equal(driveGearHalted(sim, 'g'), true);
    assert.equal(tiedOn(sim).length, 1);
    assert.equal(tiedOn(sim)[0]!.overTicks, 0);
  });

  void it('a bind from between the ring and the post is taut at once and holds', () => {
    // Stand 60 px east of the post, throw at the post, turn, bind the ring.
    const level = lab({ startDeg: 98 }, { spawn: { x: 546, y: 462 } });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_LEFT, 1]]);
    run(sim, [[INPUT_CHAIN, 1]]);
    untilEvent(sim, 'chain-hooked:-1:post:p');
    run(sim, [[INPUT_RIGHT, 1]]);
    run(sim, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 1],
    ]);
    const bound = untilEvent(sim, 'chain-bound:-1:gear:g#0:post:p');
    assert.ok(bound > 0);
    run(sim, [[INPUT_NONE, 3]]);
    assert.equal(driveGearStopped(sim, 'g'), true);
    assert.equal(sim.chain!.driveGears!.g!.sum, 2);
  });
});

void describe('drive gears: recording = replay', () => {
  void it("an echo's tie stops the gear on the same tick, at the same angle", () => {
    const rec = createInitialSimulation(lab(), []);
    hookAndTie(rec);
    run(rec, [[INPUT_NONE, 2]]);
    const held = firstTick(rec, 'gear-held:g');
    const deg = driveGearDeg(rec, 'g');
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    // Replayed while you walk off the other way.
    const sim = createInitialSimulation(lab(), [ghost]);
    run(sim, [[INPUT_LEFT, held + 20]]);
    assert.equal(firstTick(sim, 'gear-held:g'), held);
    assert.equal(driveGearDeg(sim, 'g'), deg);
    assert.equal(sim.chain!.driveGears!.g!.sum, 2);
  });

  void it('waitForGear: ring at an angle, stopped, halted', () => {
    const sim = createInitialSimulation(lab(), []);
    assert.equal(gearWaitDone(sim, { id: 'g', until: 'ring', deg: 90 }), false);
    run(sim, [[INPUT_NONE, 20]]);
    assert.equal(gearWaitDone(sim, { id: 'g', until: 'ring', deg: 90 }), true);
    assert.equal(gearWaitDone(sim, { id: 'g', until: 'turning' }), true);
    assert.equal(gearWaitDone(sim, { id: 'g', until: 'stopped' }), false);
  });
});

void describe('stage 132: Two Hands, One Chain', () => {
  const solved = solveLevelWithScript(STAGE_132, STAGE_132_SOLUTION);

  void it('the scripted solution escapes and verifies', () => {
    assert.equal(solved.escaped, true);
    const v = verifyRun(STAGE_132, solved.ghostRuns, solved.winningInputs);
    assert.equal(v.escaped, true);
  });

  void it('the wheel stays halted from the halt to the end; the governor held only 120 ticks', () => {
    const sim = createInitialSimulation(STAGE_132, solved.ghostRuns);
    let halted = -1;
    let slipped = false;
    let govHeld = 0;
    for (const inp of solved.winningInputs) {
      stepSimulation(sim, inp);
      if (halted < 0 && driveGearHalted(sim, 'wheel')) halted = sim.tick;
      if (halted > 0 && !driveGearHalted(sim, 'wheel')) slipped = true;
      if (driveGearStopped(sim, 'gov')) govHeld += 1;
      // The jaw is shut whenever the wheel is not halted.
      const jaw = sim.level.platforms.find((p) => p.id === 'jaw')!;
      assert.equal(
        isPlatformSolid(jaw, sim.activeSwitches),
        !sim.activeSwitches.wheel
      );
    }
    assert.ok(halted > 0);
    assert.equal(slipped, false);
    assert.equal(govHeld, 120);
    assert.equal(sim.chain!.driveGears!.wheel!.sum, 6);
  });

  void it('the governor tie at the mark is taut at once: held the tick it is tied, west ring at (460, 160)', () => {
    const sim = createInitialSimulation(STAGE_132, solved.ghostRuns);
    for (const inp of solved.winningInputs) {
      step(sim, inp);
      if (driveGearStopped(sim, 'gov')) break;
    }
    assert.equal(
      firstTick(sim, 'gear-held:gov'),
      firstTick(sim, 'chain-tied:0:post:pst-g')
    );
    const c = tiedOn(sim).find((x) => x.tie?.id === 'pst-g')!;
    const e = chainEnds(sim, c)!;
    assert.ok(Math.abs(dist(e.holder, e.target) - c.length) < 1e-3);
    const west = driveGearRingPoint(sim, gearRingId('gov', 1))!;
    assert.ok(dist(west, { x: 460, y: 160 }) < 0.5);
  });

  void it('one echo is not enough: bind, recall at the hook spot, and the jaw slams', () => {
    const e1 = STAGE_132_SOLUTION.clones[0]!;
    const sol = solveLevelWithScript(STAGE_132, {
      clones: [e1],
      finalPlayer: [
        { kind: 'runTo', x: 1254, maxTicks: 600 },
        { kind: 'waitForGear', id: 'wheel', until: 'stopped' },
        { kind: 'wait', ticks: 18 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'runTo', x: 1639, maxTicks: 300 },
        { kind: 'chain', action: 'recall' },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(sol.escaped, false);
  });
});
