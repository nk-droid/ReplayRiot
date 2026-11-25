import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import { waterLive } from '../shared/electricWater';
import { FLYWHEEL_SPIN_DOWN_TICKS } from '../shared/flywheels';
import type { LevelDef, PlatformDef, WaterDef } from '../shared/levels';
import {
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';
import type { SluiceDef } from '../shared/sluices';
import {
  currentAt,
  currentVx,
  setWaterLevel,
  waterSurfaceY,
  type CurrentDef,
} from '../shared/water';

/**
 * Daily 56's engine pieces (`plans/daily/challenges/daily_056.md`): the
 * coupling sluice (`SluiceDef.couples`), the hand-held sluice
 * (`SluiceDef.heldOnly`), the flywheel (`flywheels.ts`), the current that
 * turns with a circuit (`CurrentDef.vxWhile`) and electric water that is
 * live only over its node (`WaterDef.nodeLine`).
 *
 * The lab: a floor at y 500, spawn on the left (hand at x 114, y 481), a
 * post there, a lever `lv` at x 300 (armed right: a body walking right
 * through it knocks it to 'left'), a sea with a stepped tide (460 for 60
 * ticks, up to 300 over 60, 300 for 60, down over 60) and a pool beside it.
 */
const SEA: WaterDef = {
  id: 'sea',
  x: 600,
  y: 200,
  width: 100,
  height: 300,
  tide: {
    lowY: 460,
    highY: 300,
    periodTicks: 240,
    steps: {
      stops: [
        { y: 460, holdTicks: 60 },
        { y: 300, holdTicks: 60 },
      ],
      moveTicks: 60,
    },
  },
};
const POOL: WaterDef = {
  id: 'pool',
  x: 800,
  y: 200,
  width: 100,
  height: 300,
  startY: 300,
};
/** Coupled to the sea while the lever is armed right. */
const COUPLED: SluiceDef = {
  id: 's',
  waterId: 'pool',
  couples: 'sea',
  levels: [300, 460],
  leverId: 'lv',
};
const DOOR: PlatformDef = {
  id: 'door',
  x: 400,
  y: 420,
  width: 20,
  height: 80,
  style: 'bridge',
  controlledBySwitchId: 'w',
  behavior: 'retract',
};

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'engine-lab',
  dayLabel: 'Lab',
  title: 'Engine Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    DOOR,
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
  levers: [{ id: 'lv', x: 300, y: 500, state: 'right' }],
  water: [SEA, POOL],
  sluices: [COUPLED],
  ...patch,
});

const run = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  log: string[] = []
): SimulationState => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return sim;
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

const pool = (sim: SimulationState): number => waterSurfaceY(sim, 'pool') ?? -1;

void describe('Daily 56 · coupling sluice (SluiceDef.couples)', () => {
  void it('open, the pool follows the sea at 60 px/s', () => {
    const sim = createInitialSimulation(lab(), []);
    assert.equal(sim.activeSwitches.s, true, 'the lever starts armed right');
    run(sim, INPUT_NONE, 40);
    // Draining toward the sea's 460, one px a tick (a tick behind).
    assert.equal(pool(sim), 300 + 39);
    // The sea turns at tick 60 and races up past the draining pool (≈ 386
    // at tick 88); the pool turns with it and reaches high water by 180.
    let lowest = pool(sim);
    for (let i = 0; i < 140; i += 1) {
      run(sim, INPUT_NONE, 1);
      lowest = Math.max(lowest, pool(sim));
    }
    assert.ok(lowest > 380 && lowest < 395, `${lowest}`);
    assert.equal(pool(sim), 300);
    assert.equal(waterSurfaceY(sim, 'sea'), 300);
  });

  void it('shut, the pool keeps its level while the tide moves on', () => {
    const log: string[] = [];
    // Walk right through the lever: it falls to 'left' and the sluice shuts.
    const sim = run(createInitialSimulation(lab(), []), INPUT_RIGHT, 70, log);
    const shut = tickOf(log, 'sluice-shut:s');
    assert.ok(shut > 0 && shut < 70, `${shut}`);
    const held = pool(sim);
    assert.ok(held > 300 && held < 460);
    run(sim, INPUT_NONE, 200);
    assert.equal(pool(sim), held, 'locked');
  });

  void it('leaves fixed-level sluices as they were', () => {
    const plain: SluiceDef = { ...COUPLED, couples: undefined };
    const sim = run(
      createInitialSimulation(lab({ sluices: [plain] }), []),
      INPUT_NONE,
      200
    );
    assert.equal(pool(sim), 460, 'open: its open level');
  });
});

void describe('Daily 56 · hand-held sluice (SluiceDef.heldOnly)', () => {
  /** Stage 89's handle: a ring 66 px east whose slot runs west to 140. */
  const HANDLE: SluiceDef = {
    id: 's',
    waterId: 'pool',
    levels: [300, 460],
    handle: { x: 180, y: 481 },
    slotPx: 40,
  };
  const held = (patch: Partial<SluiceDef>): LevelDef =>
    lab({
      chain: { tier: 2, ratchet: true },
      posts: [{ id: 'p', x: 120, y: 500 }],
      levers: [],
      sluices: [{ ...HANDLE, ...patch }],
    });
  /** Throw, reel 7 ticks (to the stop), then tap: a tie at the post. */
  const openAndTie = (level: LevelDef): SimulationState => {
    const sim = createInitialSimulation(level, []);
    run(sim, INPUT_CHAIN, 1);
    run(sim, INPUT_NONE, 12);
    run(sim, INPUT_CHAIN, CHAIN_TAP_TICKS + 7);
    run(sim, INPUT_NONE, 1);
    assert.equal(sim.activeSwitches.s, true, 'held open');
    run(sim, INPUT_CHAIN, 1);
    run(sim, INPUT_NONE, 40);
    return sim;
  };

  void it('a tie holds an ordinary handle open', () => {
    const sim = openAndTie(held({}));
    assert.equal(sim.chain?.chains[0]?.phase, 'tied');
    assert.equal(sim.activeSwitches.s, true);
  });

  void it('a tie does not hold a hand-held one: it slides home and shuts', () => {
    const sim = openAndTie(held({ heldOnly: true }));
    assert.equal(sim.chain?.chains[0]?.phase, 'tied');
    assert.equal(sim.activeSwitches.s, false);
    assert.equal(sim.sluices?.s?.pull, 0);
  });
});

void describe('Daily 56 · flywheel (flywheels.ts)', () => {
  /** The pool rises 460 → 300 while the lever is armed right (160 ticks). */
  const FILL: SluiceDef = {
    id: 's',
    waterId: 'pool',
    levels: [460, 300],
    leverId: 'lv',
  };
  const engine = (patch: Partial<LevelDef> = {}): LevelDef =>
    lab({
      water: [{ ...POOL, startY: 460 }],
      sluices: [FILL],
      flywheels: [
        { id: 'w', sluiceId: 's', x: 500, y: 200, radius: 50, brakeId: 'b' },
      ],
      ...patch,
    });
  const solid = (sim: SimulationState): boolean =>
    isPlatformSolid(DOOR, sim.activeSwitches, sim.crumbles);

  void it('leaves chambers without flywheels untouched', () => {
    assert.equal(createInitialSimulation(lab(), []).flywheels, null);
  });

  void it('turns forward while water pours in, and coasts 4 s after', () => {
    const log: string[] = [];
    const sim = run(createInitialSimulation(engine(), []), INPUT_NONE, 2, log);
    assert.equal(sim.flywheels?.w?.dir, 1);
    assert.equal(sim.activeSwitches.w, true, 'its circuit: forward');
    assert.equal(solid(sim), false, 'the door it drives is open');
    run(sim, INPUT_NONE, 400, log);
    const full = tickOf(log, 'flywheel-idle:w');
    assert.equal(pool(sim), 300);
    // The last tick of flow is the 160th; then 240 ticks of coast.
    assert.equal(full, 161 + FLYWHEEL_SPIN_DOWN_TICKS);
    assert.equal(sim.activeSwitches.w, false);
    assert.equal(solid(sim), true);
  });

  void it('turns backward while water runs out', () => {
    // Armed left: shut, so the full pool drains back to 460.
    const level = engine({
      water: [{ ...POOL, startY: 300 }],
      levers: [{ id: 'lv', x: 300, y: 500, state: 'left' }],
    });
    const log: string[] = [];
    const sim = run(createInitialSimulation(level, []), INPUT_NONE, 10, log);
    assert.equal(sim.flywheels?.w?.dir, -1);
    assert.equal(sim.activeSwitches.w, false);
    assert.equal(tickOf(log, 'flywheel-forward:w'), -1);
  });

  void it('braked, no flow turns it', () => {
    // A plate under the spawn is the brake.
    const level = engine({
      switches: [
        {
          id: 'b',
          x: 80,
          y: 500,
          width: 80,
          color: 'amber',
          label: 'Brake',
          wirePoints: [],
        },
      ],
    });
    const sim = run(createInitialSimulation(level, []), INPUT_NONE, 60);
    assert.ok(pool(sim) < 460, 'the water still moves');
    assert.equal(sim.flywheels?.w?.braked, true);
    assert.equal(sim.flywheels?.w?.dir, 0);
    assert.equal(solid(sim), true);
  });
});

void describe('Daily 56 · current with a circuit (CurrentDef.vxWhile)', () => {
  const RACE: CurrentDef = {
    id: 'race',
    x: 800,
    y: 200,
    width: 100,
    height: 300,
    vx: -220,
    vxWhile: { switchId: 'w', vx: 220 },
  };

  void it('pushes its own way until the circuit is on, then the other', () => {
    const sim = createInitialSimulation(lab({ currents: [RACE] }), []);
    assert.equal(currentVx(sim, RACE), -220);
    assert.equal(currentAt(sim, 850, 400), -220);
    sim.activeSwitches.w = true;
    assert.equal(currentVx(sim, RACE), 220);
    assert.equal(currentAt(sim, 850, 400), 220);
  });
});

void describe('Daily 56 · electric water over its node (WaterDef.nodeLine)', () => {
  const PIT: WaterDef = {
    ...POOL,
    lethal: 'electric',
    chargedBy: 'n',
    nodeLine: true,
  };
  const level = lab({
    water: [PIT],
    sluices: [],
    arcNodes: [{ id: 'n', x: 790, y: 380, r: 4, lug: null }],
  });

  void it('is live only while the surface covers the node', () => {
    const sim = createInitialSimulation(level, []);
    assert.equal(waterLive(sim, PIT), true, 'at 300, over the node');
    setWaterLevel(sim, 'pool', 380);
    assert.equal(waterLive(sim, PIT), true, 'level with it');
    setWaterLevel(sim, 'pool', 381);
    assert.equal(waterLive(sim, PIT), false, 'below it: dead');
    const plain = { ...PIT, nodeLine: undefined };
    assert.equal(waterLive(sim, plain), true, 'without nodeLine: live');
  });
});
