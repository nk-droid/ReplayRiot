import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  bridgeSurfaceY,
  chainBridgePlatforms,
  type ChainBridgeDef,
} from '../shared/chainBridges';
import { STAGE_074, STAGE_074_SOLUTION } from '../shared/chambers/stage074';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor = (id: string, x: number, w: number): PlatformDef => ({
  id,
  x,
  y: FLOOR,
  width: w,
  height: 540 - FLOOR,
  style: 'stone',
});

/** A reading well x 320–560 spanned by chain bridge `cb`. */
const CB: ChainBridgeDef = {
  id: 'cb',
  a: { x: 320, y: FLOOR },
  b: { x: 560, y: FLOOR },
  sag: 20,
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'bridge-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [floor('f1', 25, 295), floor('f2', 560, 375)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 880,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { tier: 1 },
  chainBridges: [CB],
  ...extra,
});

const run = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  log: string[] = []
): string[] => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
    log.push(...sim.events);
  }
  return log;
};

const centre = (sim: SimulationState): number => sim.player.x + ACTOR_WIDTH / 2;
const feet = (sim: SimulationState): number => sim.player.y + ACTOR_HEIGHT;

void describe('chain bridges', () => {
  void it('is walked on its sagging curve, grounded all the way across', () => {
    const sim = createInitialSimulation(room(), []);
    let lowest = 0;
    while (sim.status === 'running' && centre(sim) < 600) {
      stepSimulation(sim, INPUT_RIGHT);
      const cx = centre(sim);
      if (cx < 335 || cx > 545) continue;
      assert.equal(sim.player.onGround, true, `grounded at x ${cx}`);
      // It stands on the highest 8 px strip under its 28 px box: within a
      // few px of the curve under its centre.
      const y = bridgeSurfaceY(CB, cx);
      assert.ok(feet(sim) <= y + 2 && feet(sim) >= y - 7, `on the curve`);
      lowest = Math.max(lowest, feet(sim));
    }
    assert.equal(sim.status, 'running');
    assert.ok(lowest > 438 && lowest <= 440, `sags ~20 px (${lowest})`);
  });

  void it('is one-way strips: arrows, hooks and chains pass through', () => {
    const sim = createInitialSimulation(room(), []);
    const strips = chainBridgePlatforms(sim);
    assert.ok(strips.length >= 30);
    assert.ok(strips.every((p) => p.style === 'ledge'));
  });

  void it('a lowered bridge swings level only while its circuit holds', () => {
    const level = room({
      chainBridges: [{ ...CB, liftSwitchId: 'pw' }],
      switches: [
        {
          id: 'pw',
          x: 180,
          y: FLOOR,
          width: 60,
          color: 'amber',
          label: 'PW',
          wirePoints: [],
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(chainBridgePlatforms(sim).length, 0, 'hanging at first');
    const log = run(sim, INPUT_RIGHT, 32);
    assert.ok(sim.activeSwitches['pw'], 'you stand on its pan');
    assert.equal(chainBridgePlatforms(sim).length, 0, 'still swinging up');
    run(sim, INPUT_NONE, 30, log);
    assert.ok(log.includes('bridge-raised:cb'));
    assert.ok(chainBridgePlatforms(sim).length > 0);
    run(sim, INPUT_RIGHT, 30, log);
    assert.ok(log.includes('bridge-lowered:cb'), 'off the pan it drops');
    assert.equal(chainBridgePlatforms(sim).length, 0);
  });

  void it('a crusher slamming across its anchor chain cuts it; a jammed one does not', () => {
    const press = {
      id: 'p',
      x: 240,
      topY: 220,
      bottomY: FLOOR,
      periodTicks: 240,
      firstSlamTick: 60,
      slamTicks: 30,
      telegraphTicks: 30,
    };
    const anchored = {
      ...CB,
      anchorChain: { from: { x: 260, y: FLOOR }, to: { x: 320, y: FLOOR } },
    };
    const cut = createInitialSimulation(
      room({ chainBridges: [anchored], crushers: [press] }),
      []
    );
    const log = run(cut, INPUT_NONE, 70);
    assert.ok(log.includes('bridge-cut:cb:p'));
    assert.equal(cut.chainBridges?.['cb']?.collapsed, true);
    assert.equal(chainBridgePlatforms(cut).length, 0);
    // An iron crate under the press jams the slam: the chain holds.
    const jammed = createInitialSimulation(
      room({
        chainBridges: [anchored],
        crushers: [press],
        crates: [
          { id: 'iron', x: 240, y: FLOOR - 40, size: 40, material: 'iron' },
        ],
      }),
      []
    );
    const log2 = run(jammed, INPUT_NONE, 300);
    assert.ok(log2.includes('crusher-jammed:p'));
    assert.ok(!log2.some((e) => e.startsWith('bridge-cut')));
    assert.ok(chainBridgePlatforms(jammed).length > 0);
  });

  void it('a cut bridge drops whoever is on it', () => {
    const sim = createInitialSimulation(room(), []);
    run(sim, INPUT_RIGHT, 100);
    assert.ok(centre(sim) > 400 && centre(sim) < 480, 'mid-span');
    sim.chainBridges!['cb']!.collapsed = true;
    run(sim, INPUT_NONE, 120);
    assert.equal(sim.status, 'failed');
  });

  void it('a CHAIN tap at its anchor ring unhooks it; elsewhere it throws', () => {
    const sim = createInitialSimulation(room(), []);
    // Walk to the ring (hand within 24 px of it) and tap.
    while (centre(sim) < 312) stepSimulation(sim, INPUT_RIGHT);
    const log = run(sim, INPUT_CHAIN, 1);
    assert.ok(log.includes('bridge-unhooked:cb:-1'));
    assert.ok(!log.some((e) => e.startsWith('chain-fired')), 'no throw');
    assert.equal(chainBridgePlatforms(sim).length, 0);
    const far = createInitialSimulation(room(), []);
    while (centre(far) < 200) stepSimulation(far, INPUT_RIGHT);
    const log2 = run(far, INPUT_CHAIN, 1);
    assert.ok(log2.some((e) => e.startsWith('chain-fired')));
    assert.ok(chainBridgePlatforms(far).length > 0);
  });
});

void describe('stage 74: the Lending Library', () => {
  void it('the scripted solution clears both segments like the server', () => {
    const segs = STAGE_074_SOLUTION.segments!.map((part, seg) => {
      const sol = solveLevelWithScript(STAGE_074, part, seg);
      assert.equal(sol.escaped, true, `segment ${seg}`);
      return { ghostRuns: sol.ghostRuns, winningInputs: sol.winningInputs };
    });
    const v = verifySegmentedRun(STAGE_074, segs);
    assert.equal(v.escaped, true);
  });

  void it('without echo 1 under P3, the first slam cuts CB3', () => {
    const part = STAGE_074_SOLUTION.segments![1]!;
    const sol = solveLevelWithScript(STAGE_074, part, 1);
    const sim = createInitialSimulation(
      STAGE_074,
      [sol.ghostRuns[1]!],
      'hooded-runner',
      { segment: 1 }
    );
    const log = run(sim, INPUT_NONE, 200);
    assert.ok(log.includes('bridge-cut:cb3:p3'));
  });
});
