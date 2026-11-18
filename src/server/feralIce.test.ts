import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, type GhostRun, type InputBitmask } from '../shared/api';
import { STAGE_115, STAGE_115_SOLUTION } from '../shared/chambers/stage115';
import { FERAL_TEAR_TICKS } from '../shared/feral';
import { ICE_ACCEL_TICK, iceFloor } from '../shared/ice';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type ActorState,
  type SimulationState,
} from '../shared/simulation';

/**
 * Ferals on ice (stage 115, `stage_115.md` AI rule, `feral.ts`
 * `feralIceBrink`): on ice a feral moves at ice speed (`ice.ts`, 5 px/s a
 * tick), so it overshoots; at a gap it doesn't brake, decides at the lip,
 * hops one ≤ 120 px and slides into anything wider. Labs on floors with
 * their tops at y 420, then stage 115 itself.
 */

const FLOOR = 420;
const WIDTH = 1600;

const stone = (id: string, x: number, y: number, w: number): PlatformDef => ({
  id,
  x,
  y,
  width: w,
  height: 540 - y,
  style: 'stone',
});

/** A floor slab of ice or stone with its top at y 420. */
const slab = (id: string, x: number, w: number, ice: boolean): PlatformDef =>
  ice ? iceFloor(id, x, FLOOR, w) : stone(id, x, FLOOR, w);

const lab = (platforms: PlatformDef[]): LevelDef => ({
  id: 'feral-ice-test',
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
  platforms,
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1560,
    y: 100,
    width: 30,
    height: 30,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 0, resonance: 0 },
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (level: LevelDef, inputs: InputBitmask[]): GhostRun => {
  const sim = createInitialSimulation(level, []);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', 1);
};

/**
 * A feral past its tear standing at x on the slab `groundId` with speed vx
 * (on ice that is its ice speed), and you standing at runnerX.
 */
const withFeral = (
  level: LevelDef,
  groundId: string,
  feralX: number,
  vx: number,
  runnerX: number
): { sim: SimulationState; feral: ActorState } => {
  const sim = createInitialSimulation(level, [
    record(level, hold(INPUT_NONE, 5)),
  ]);
  const feral = sim.ghosts[0]!;
  feral.strain = 'feral';
  feral.strainTicks = FERAL_TEAR_TICKS;
  feral.x = feralX;
  feral.y = FLOOR - ACTOR_HEIGHT;
  feral.vx = vx;
  feral.onGround = true;
  feral.groundId = groundId;
  if (level.platforms.find((p) => p.id === groundId)?.surface === 'ice') {
    feral.iceVx = vx;
  }
  sim.player.x = runnerX;
  sim.player.y = FLOOR - ACTOR_HEIGHT;
  return { sim, feral };
};

const step = (sim: SimulationState, input: InputBitmask = INPUT_NONE): void => {
  if (sim.status === 'running') stepSimulation(sim, input);
};

const centre = (a: ActorState): number => a.x + ACTOR_WIDTH / 2;

/** A near floor to x 600, a gap of `gap` px, a far floor; ice or stone. */
const gapLab = (gap: number, ice: boolean, penFloor = false): LevelDef =>
  lab([
    stone('wall', 0, 0, 25),
    slab('near', 25, 575, ice),
    ...(penFloor ? [stone('pen', 600, 530, gap)] : []),
    slab('far', 600 + gap, WIDTH - 600 - gap, ice),
  ]);

/** Steps until the feral leaves the ground by a jump; its centre then. */
const jumpCentre = (sim: SimulationState, feral: ActorState): number => {
  while (sim.tick < 200) {
    step(sim);
    if (!feral.onGround && feral.vy < 0) return centre(feral);
  }
  return Number.NaN;
};

void describe('ferals on ice: speed', () => {
  void it('gains speed at ICE_ACCEL (5 px/s a tick) from a standstill', () => {
    const level = lab([stone('wall', 0, 0, 25), slab('ice', 25, 1500, true)]);
    const { sim, feral } = withFeral(level, 'ice', 200, 0, 1300);
    step(sim);
    assert.equal(feral.vx, ICE_ACCEL_TICK, 'one tick: 5 px/s');
    const x0 = feral.x;
    for (let i = 0; i < 35; i += 1) step(sim);
    assert.equal(feral.vx, 180, 'full speed after 36 ticks');
    // 10 + 15 + ... + 180 px/s for 35 ticks.
    const moved = (ICE_ACCEL_TICK * (2 + 36) * 35) / 2 / 60;
    assert.ok(Math.abs(feral.x - x0 - moved) < 0.01, `moved ${feral.x - x0}`);

    const stoneLevel = lab([
      stone('wall', 0, 0, 25),
      slab('s', 25, 1500, false),
    ]);
    const off = withFeral(stoneLevel, 's', 200, 0, 1300);
    step(off.sim);
    assert.equal(off.feral.vx, 180, 'on stone: full speed at once');
  });

  void it('overshoots a target that turns back, then comes about', () => {
    const level = lab([stone('wall', 0, 0, 25), slab('ice', 25, 1500, true)]);
    const { sim, feral } = withFeral(level, 'ice', 600, 180, 1300);
    step(sim);
    // You double back past it.
    sim.player.x = 100;
    const x0 = feral.x;
    let far = x0;
    let turned = -1;
    for (let i = 0; i < 90; i += 1) {
      step(sim);
      far = Math.max(far, feral.x);
      if (turned < 0 && feral.vx < 0) turned = i;
    }
    assert.ok(far - x0 > 50, `slid ${far - x0} px on past the turn`);
    assert.ok(turned >= 35 && turned <= 37, `came about after ${turned} ticks`);
    assert.ok(feral.x < far, 'and hunts back toward you');

    const stoneLevel = lab([
      stone('wall', 0, 0, 25),
      slab('s', 25, 1500, false),
    ]);
    const off = withFeral(stoneLevel, 's', 600, 180, 1300);
    step(off.sim);
    off.sim.player.x = 100;
    const s0 = off.feral.x;
    step(off.sim);
    assert.ok(off.feral.x < s0, 'on stone it turns at once');
  });
});

void describe('ferals on ice: gaps', () => {
  void it('hops a 120 px pit, deciding at the lip (24 px later than on stone)', () => {
    const { sim, feral } = withFeral(gapLab(120, true), 'near', 300, 180, 1300);
    const atJump = jumpCentre(sim, feral);
    assert.ok(Math.abs(atJump - 600) <= 6, `jumped at its lip (${atJump})`);
    for (let i = 0; i < 80; i += 1) step(sim);
    assert.ok(feral.alive && feral.onGround, 'landed');
    assert.equal(feral.groundId, 'far');

    const off = withFeral(gapLab(120, false), 'near', 300, 180, 1300);
    const stoneJump = jumpCentre(off.sim, off.feral);
    assert.ok(stoneJump < 590, `on stone it jumps early (${stoneJump})`);
  });

  void it('hops from a slow start too: the gap decides, not its speed', () => {
    // At rest 30 px from the lip it reaches ~130 px/s by the edge.
    const { sim, feral } = withFeral(gapLab(100, true), 'near', 556, 0, 1300);
    const atJump = jumpCentre(sim, feral);
    assert.ok(Math.abs(atJump - 600) <= 6, `jumped at its lip (${atJump})`);
    for (let i = 0; i < 80; i += 1) step(sim);
    assert.equal(feral.groundId, 'far');
  });

  void it('slides into a wider pit (no brake); on stone it stops at the brink', () => {
    const { sim, feral } = withFeral(gapLab(160, true), 'near', 300, 180, 1300);
    let rose = false;
    for (let i = 0; i < 200; i += 1) {
      step(sim);
      if (feral.vy < 0) rose = true;
    }
    assert.equal(rose, false, 'no hop');
    assert.equal(feral.alive, false, 'it went in');
    assert.equal(sim.status, 'running');

    const still = withFeral(gapLab(160, true), 'near', 560, 0, 1300);
    for (let i = 0; i < 200; i += 1) step(still.sim);
    assert.equal(still.feral.alive, false, 'even from a standstill at the lip');

    const off = withFeral(gapLab(160, false), 'near', 300, 180, 1300);
    for (let i = 0; i < 200; i += 1) step(off.sim);
    assert.ok(off.feral.alive && off.feral.onGround, 'on stone it waits');
    assert.equal(off.feral.groundId, 'near');
    assert.ok(centre(off.feral) > 570, 'at the brink');
  });

  void it('slides into a pen deeper than its leap and stays penned', () => {
    // The stage 115 pen: 160 px wide, its floor 110 px down.
    const level = gapLab(160, true, true);
    const { sim, feral } = withFeral(level, 'near', 300, 180, 1300);
    let top = feral.y;
    while (centre(feral) < 600 && sim.tick < 200) {
      step(sim);
      top = Math.min(top, feral.y);
    }
    assert.ok(top >= FLOOR - ACTOR_HEIGHT - 0.01, 'walked off without a hop');
    for (let i = 0; i < 400; i += 1) step(sim);
    assert.ok(feral.alive && feral.onGround, 'alive on the pen floor');
    assert.equal(feral.groundId, 'pen');
    assert.ok(feral.x >= 600 && feral.x + ACTOR_WIDTH <= 760, 'still inside');
    assert.equal(sim.status, 'running', 'it never reached you');
  });
});

/** Replays a solved script; its events, and the final state. */
const replay = (
  ghostRuns: GhostRun[],
  inputs: InputBitmask[]
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(STAGE_115, ghostRuns);
  const events: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return { sim, events };
};

/** The tick echo 1 throws L1 (G1 opens) in the scripted solution. */
const FLIP = 220;

const withRunner = (finalPlayer: WaypointAction[]): LevelSolutionScript => ({
  clones: STAGE_115_SOLUTION.clones,
  finalPlayer,
});

void describe('stage 115 · Frostbite', () => {
  void it('the scripted solution: the feral slides into the pen and bites the bait', () => {
    const sol = solveLevelWithScript(STAGE_115, STAGE_115_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_115, sol.ghostRuns, sol.winningInputs).escaped);
    const { sim, events } = replay(sol.ghostRuns, sol.winningInputs);
    assert.equal(sim.status, 'escaped');
    assert.ok(events.includes('lever-flipped:l1:left'), 'echo 1 throws L1');
    assert.ok(events.includes('clone-fractured:0:feral'), 'and turns feral');
    assert.ok(events.includes('heavy-knock:mite:tm1'), 'echo 2 knocks TM1');
    assert.ok(events.includes('mite-lost:tm1'), 'into the pit');
    assert.ok(events.includes('feral-spread:0:1'), 'the feral bites echo 2');
    assert.ok(events.includes('switch-on:pw'), 'two bodies hold the pen');
    const deaths = events.filter((e) =>
      /^(clone-died|clone-shot|clone-shattered|clone-lost)/.test(e)
    );
    assert.deepEqual(deaths, [], 'no echo dies');
    assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'feral'));
    assert.ok(
      sim.ghosts.every((g) => g.groundId === 'fb-pen'),
      'both penned'
    );
    assert.equal(sim.goldFragmentCollected, false, 'the gold stays put');
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_115, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('knocking the feral into screen 1’s pit leaves G2 shut', () => {
    const sol = solveLevelWithScript(
      STAGE_115,
      withRunner([
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 866 },
        { kind: 'waitUntil', tick: FLIP },
        { kind: 'runTo', x: 1000 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 440 },
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'runTo', x: 1070 },
        { kind: 'jumpTo', x: 1150 },
        { kind: 'jumpTo', x: 1220 },
        { kind: 'runTo', x: 1786, maxTicks: 400 },
        { kind: 'waitForSwitch', switchId: 'pw', maxTicks: 600 },
        { kind: 'runTo', x: 1860 },
      ])
    );
    assert.equal(sol.escaped, false);
    const { events } = replay(sol.ghostRuns, sol.winningInputs);
    assert.ok(events.includes('heavy-knock:actor:0'), 'the shot knocked it');
    assert.ok(events.includes('clone-lost:0'), 'it slid off the ice and fell');
    assert.equal(events.includes('switch-on:pw'), false, 'the pen holds one');
  });

  /** You, after G1, up the stair to G2 and out once the pen holds. */
  const toG2: WaypointAction[] = [
    { kind: 'runTo', x: 1070, maxTicks: 400 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'jumpTo', x: 1220 },
    { kind: 'runTo', x: 1786, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'pw', maxTicks: 900 },
    { kind: 'runTo', x: 1860 },
  ];

  /** Asserts two clean echoes sat on `pW` and it stayed off. */
  const cleanPenFails = (script: LevelSolutionScript): void => {
    const sol = solveLevelWithScript(STAGE_115, script);
    assert.equal(sol.escaped, false);
    const { sim, events } = replay(sol.ghostRuns, sol.winningInputs);
    assert.ok(events.includes('lever-flipped:l1:left'), 'L1 was thrown');
    assert.equal(
      events.some((e) => e.startsWith('clone-fractured')),
      false,
      'no feral was made'
    );
    assert.ok(
      sim.ghosts.every((g) => g.alive && g.groundId === 'fb-pen'),
      'both echoes stand in the pen'
    );
    assert.equal(events.includes('switch-on:pw'), false, 'clean bodies: off');
  };

  void it('the pen takes only ferals: echo 1 through F1 clean (56 ticks) fails', () => {
    cleanPenFails({
      clones: [
        {
          roleLabel: 'Throws L1 on the run, clean, and makes for the pen',
          actions: [
            { kind: 'fire', arrow: 'heavy' },
            { kind: 'runTo', x: 48 },
            { kind: 'jumpTo', x: 150 },
            { kind: 'runTo', x: 330 },
            { kind: 'runTo', x: 560 },
            { kind: 'jumpTo', x: 760 },
            { kind: 'runTo', x: 1440, maxTicks: 500 },
          ],
        },
        {
          roleLabel: 'Second clean body',
          actions: [
            { kind: 'runTo', x: 560 },
            { kind: 'jumpTo', x: 760 },
            { kind: 'runTo', x: 1380, maxTicks: 500 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        ...toG2,
      ],
    });
  });

  void it('the pen takes only ferals: you throw L1, two echoes wait at G1, fails', () => {
    const pusher = (wait: number, shoot: boolean): WaypointAction[] => [
      ...(shoot ? [{ kind: 'fire', arrow: 'heavy' } as const] : []),
      { kind: 'wait', ticks: wait },
      { kind: 'runTo', x: 560 },
      { kind: 'jumpTo', x: 760 },
      { kind: 'walk', dir: 1, ticks: 700 },
    ];
    cleanPenFails({
      clones: [
        { roleLabel: 'Pushes at G1', actions: pusher(0, true) },
        { roleLabel: 'Pushes at G1', actions: pusher(20, false) },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 48 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 300 },
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        ...toG2,
      ],
    });
  });

  void it('one echo is not enough: penned with the feral, you are caught', () => {
    const sol = solveLevelWithScript(STAGE_115, {
      clones: STAGE_115_SOLUTION.clones.slice(0, 1),
      finalPlayer: [
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'waitUntil', tick: FLIP },
        { kind: 'runTo', x: 1410, maxTicks: 400 },
        { kind: 'wait', ticks: 400 },
      ],
    });
    assert.equal(sol.escaped, false);
    assert.match(sol.failReason ?? '', /feral/i);
  });

  void it('secret: the gold in the pen, then out by an Anchor Arrow and the chain', () => {
    const sol = solveLevelWithScript(
      STAGE_115,
      withRunner([
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 866 },
        { kind: 'waitUntil', tick: FLIP },
        // Ahead of echo 2, into the pen and back to its west corner.
        { kind: 'runTo', x: 1300, maxTicks: 300 },
        { kind: 'runTo', x: 1366, maxTicks: 200 },
        { kind: 'face', dir: 1 },
        // 45° into the landing's underside, hook it and haul out east.
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 50 },
        { kind: 'chain', action: 'release' },
        // Up the east steps to G2.
        { kind: 'runTo', x: 1660, maxTicks: 300 },
        { kind: 'jumpTo', x: 1705 },
        { kind: 'wait', ticks: 2 },
        { kind: 'jumpTo', x: 1712 },
        { kind: 'runTo', x: 1786, maxTicks: 300 },
        { kind: 'waitForSwitch', switchId: 'pw', maxTicks: 600 },
        { kind: 'runTo', x: 1860 },
      ])
    );
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_115, sol.ghostRuns, sol.winningInputs).escaped);
    const { sim, events } = replay(sol.ghostRuns, sol.winningInputs);
    assert.ok(sim.goldFragmentCollected, 'gold collected');
    assert.ok(
      events.some((e) => e.startsWith('anchor-embedded:')),
      'by way of an anchor'
    );
  });

  void it('the gold is out of reach from the rink above the pen', () => {
    const gold = STAGE_115.goldFragment!;
    // Your centre at most at the lip, standing on the rink.
    const dx = 1340 + ACTOR_WIDTH / 2 - gold.x;
    const dy = FLOOR - ACTOR_HEIGHT / 2 - gold.y;
    assert.ok(Math.hypot(dx, dy) > 30 + 60, 'more than a pickup reach away');
  });
});
