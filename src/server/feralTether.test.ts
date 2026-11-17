import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_LEFT,
  INPUT_NONE,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { ChainState } from '../shared/chain';
import { STAGE_076, STAGE_076_SOLUTION } from '../shared/chambers/stage076';
import {
  FERAL_STOP_LENGTH,
  FERAL_WRENCH_TICKS,
  bodyRanOntoHook,
} from '../shared/feralTether';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;
/** Hand height on the floor: a floor post's knot. */
const HAND = FLOOR - 19;

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'feral-tether-test',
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
    x: 1360,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { tier: 1, ratchet: true },
  posts: [{ id: 'post', x: 300, y: FLOOR }],
  ...extra,
});

/** An echo that stood still (it's made feral by hand below). */
const idleEcho = (level: LevelDef): GhostRun => {
  const sim = createInitialSimulation(level, []);
  for (let i = 0; i < 10; i += 1) stepSimulation(sim, INPUT_NONE);
  return buildGhostRunFromState(sim, 'test', 1);
};

/** A run with echo 0 already feral at `x` (tearing for `tear` more ticks). */
const withFeral = (
  level: LevelDef,
  x: number,
  runnerX: number,
  tear = 0
): SimulationState => {
  const sim = createInitialSimulation(level, [idleEcho(level)]);
  const g = sim.ghosts[0]!;
  g.strain = 'feral';
  g.strainTicks = 45 - tear;
  g.x = x - ACTOR_WIDTH / 2;
  sim.player.x = runnerX - ACTOR_WIDTH / 2;
  return sim;
};

/** A chain tied at the post on echo 0, `length` long. */
const tieAtPost = (sim: SimulationState, length: number): ChainState => {
  const g = sim.ghosts[0]!;
  const c: ChainState = {
    id: 99,
    owner: -1,
    phase: 'tied',
    x: 300,
    y: HAND,
    vx: 0,
    vy: 0,
    ticks: 0,
    blocking: false,
    target: { kind: 'echo', id: '0', ox: 0, oy: 0 },
    tie: { kind: 'post', id: 'post', x: 300, y: HAND },
    length,
    tension: 'slack',
    overTicks: 0,
    charged: 0,
    chewTicks: 0,
    reeling: false,
    hauled: false,
    strained: false,
    arrived: false,
    heavyShown: false,
    hx: 300,
    hy: HAND,
    tx: g.x + ACTOR_WIDTH / 2,
    ty: g.y + ACTOR_HEIGHT / 2,
  };
  sim.chain!.chains.push(c);
  return c;
};

const step = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  log: string[] = []
): string[] => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

const at = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.slice(0, hit.indexOf(':'))) : -1;
};

const fx = (sim: SimulationState): number => sim.ghosts[0]!.x + ACTOR_WIDTH / 2;

void describe('feral tether: weight', () => {
  void it('awake it is Medium: a Chain I reel hauls you, not it', () => {
    // Still tearing (harmless, standing) 150 px left of you.
    const sim = withFeral(room({ posts: [] }), 500, 650, 45);
    step(sim, INPUT_LEFT, 1);
    const log = step(sim, INPUT_CHAIN, 1);
    step(sim, INPUT_NONE, 12, log);
    assert.ok(log.some((e) => e.endsWith('chain-hooked:-1:echo:0')));
    const you = sim.player.x;
    step(sim, INPUT_CHAIN, 20, log);
    assert.ok(log.some((e) => e.endsWith('chain-heavy:-1:echo:0')));
    assert.ok(sim.player.x < you - 20, 'you are hauled toward it');
    assert.ok(Math.abs(fx(sim) - 500) < 0.01, 'it stays put');
  });

  void it('stunned it is Light: the reel drags it along the floor to 44 px', () => {
    const sim = withFeral(room({ posts: [] }), 450, 650, 45);
    sim.ghosts[0]!.stunTicks = 240;
    step(sim, INPUT_LEFT, 1);
    step(sim, INPUT_CHAIN, 1);
    step(sim, INPUT_NONE, 14);
    step(sim, INPUT_CHAIN, 60);
    const hand = sim.player.x + ACTOR_WIDTH / 2;
    assert.ok(Math.abs(hand - fx(sim) - FERAL_STOP_LENGTH) < 1);
    assert.equal(sim.ghosts[0]!.y + ACTOR_HEIGHT, FLOOR, 'never lifted');
    assert.equal(sim.status, 'running');
  });
});

void describe('feral tether: the leash and the 3 s wrench', () => {
  void it('strains at the chain’s length past the post, then wrenches free 3 s after it first strains', () => {
    // Tied at the post while it charges at you past it.
    const sim = withFeral(room(), 140, 900);
    const c = tieAtPost(sim, 160);
    const log: string[] = [];
    let taut = -1;
    for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
      step(sim, INPUT_NONE, 1, log);
      if (!sim.chain!.chains.includes(c)) continue;
      assert.ok(fx(sim) <= 300 + 160 + 0.01, 'never past its chain');
      if (taut < 0 && fx(sim) >= 459) taut = sim.tick;
      if (taut < 0) assert.equal(c.chewTicks, 0, 'no clock while it charges');
    }
    assert.ok(taut > 0, 'it reached the end of its chain');
    const free = at(log, 'feral-gnawed-free:0');
    assert.ok(
      Math.abs(free - (taut + FERAL_WRENCH_TICKS)) <= 1,
      `wrench at ${free}, taut at ${taut}`
    );
    assert.ok(
      log.some((e) => e.includes('chain-break:99:') && e.endsWith(':chew'))
    );
    // Free, it runs on to you.
    step(sim, INPUT_NONE, 300, log);
    assert.equal(sim.failCause, 'feral');
  });

  void it('slack is danger: toward the post it is free', () => {
    // You stand beside the post; it's tied 160 px out on the far side.
    const sim = withFeral(room(), 480, 330);
    tieAtPost(sim, 180);
    step(sim, INPUT_NONE, 120);
    assert.equal(sim.failCause, 'feral');
  });
});

void describe('feral tether: tether plates', () => {
  const plateRoom = (): LevelDef =>
    room({
      switches: [
        {
          id: 'pt',
          x: 440,
          y: FLOOR,
          width: 80,
          color: 'amber',
          label: 'PT',
          tetherPlate: true,
          wirePoints: [],
        },
      ],
    });

  void it('you and clean echoes don’t weigh it', () => {
    const level = plateRoom();
    const sim = createInitialSimulation(level, [idleEcho(level)]);
    sim.ghosts[0]!.x = 466;
    sim.player.x = 450;
    step(sim, INPUT_NONE, 5);
    assert.equal(sim.activeSwitches['pt'], false);
    assert.equal(sim.switchLoad['pt'], 0);
  });

  void it('a loose feral doesn’t; a stunned or tethered one does', () => {
    const level = plateRoom();
    const loose = withFeral(level, 480, 1200, 45);
    step(loose, INPUT_NONE, 5);
    assert.equal(loose.activeSwitches['pt'], false, 'loose (tearing)');
    loose.ghosts[0]!.stunTicks = 100;
    step(loose, INPUT_NONE, 2);
    assert.equal(loose.activeSwitches['pt'], true, 'stunned');
    const tied = withFeral(level, 480, 1200, 45);
    tieAtPost(tied, 180);
    step(tied, INPUT_NONE, 5);
    assert.equal(tied.activeSwitches['pt'], true, 'tethered');
  });
});

void describe('feral tether: hooking a charging feral', () => {
  void it('a body that runs onto the flying hook is bitten', () => {
    const box = { x: 100, y: 382, w: 28, h: 38 };
    assert.equal(
      bodyRanOntoHook({ x: 120, y: 401 }, box, { x: 300, y: 401 }),
      true
    );
    assert.equal(
      bodyRanOntoHook({ x: 120, y: 401 }, box, { x: 114, y: 401 }),
      false,
      'not what it was thrown from inside'
    );
    assert.equal(
      bodyRanOntoHook({ x: 140, y: 401 }, box, { x: 300, y: 401 }),
      false
    );
  });

  void it('every throw at a feral charging in range bites it', () => {
    for (let wait = 0; wait < 24; wait += 1) {
      const sim = withFeral(room({ posts: [] }), 480, 700);
      step(sim, INPUT_LEFT, 1);
      step(sim, INPUT_NONE, wait);
      const log = step(sim, INPUT_CHAIN, 1);
      step(sim, INPUT_NONE, 16, log);
      assert.ok(
        log.some((e) => e.endsWith('chain-hooked:-1:echo:0')),
        `thrown after ${wait} ticks`
      );
    }
  });
});

void describe('stage 76: Feral Shepherding', () => {
  void it('the scripted solution clears like the server, every echo needed and none dies', () => {
    const sol = solveLevelWithScript(STAGE_076, STAGE_076_SOLUTION);
    const v = verifyRun(STAGE_076, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_076, fewer, sol.winningInputs).escaped,
        false
      );
    }
    const sim = createInitialSimulation(STAGE_076, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('without your tie at T2, PH holds only the crate', () => {
    const fp = STAGE_076_SOLUTION.finalPlayer.filter(
      (a: WaypointAction) => a.kind !== 'chain'
    );
    const sol = solveLevelWithScript(STAGE_076, {
      clones: STAGE_076_SOLUTION.clones,
      finalPlayer: fp,
    });
    assert.equal(sol.escaped, false);
  });

  void it('clean echoes on PT1 and PH open nothing (tether plates)', () => {
    const sol = solveLevelWithScript(STAGE_076, {
      clones: [
        { actions: [{ kind: 'runTo', x: 680 }] },
        {
          actions: [
            { kind: 'runTo', x: 1080 },
            { kind: 'jumpTo', x: 1290 },
            { kind: 'runTo', x: 1686 },
            { kind: 'runTo', x: 1650 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 870 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    const sim = createInitialSimulation(STAGE_076, sol.ghostRuns);
    for (let i = 0; i < 300; i += 1) stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.activeSwitches['pt1'], false);
  });
});
