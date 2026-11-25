import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef } from '../shared/levels';
import { portalLit, type PortalDef } from '../shared/portals';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 70: switch-gated portal rings (`PortalDef.requiredSwitchIds`). A
 * gated pair is dark, and carries nothing, until every circuit it names is
 * on; ungated pairs are as before.
 */

const FLOOR = 420;

/** Ring A on the floor at x 300, its twin up on a shelf; plate P at x 40. */
const GATED: PortalDef = {
  id: 'ab',
  a: { x: 300, y: 390 },
  b: { x: 800, y: 150 },
  requiredSwitchIds: ['p'],
};

const room = (portal: PortalDef = GATED): LevelDef => ({
  id: 'portal-gate-test',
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
  spawn: { x: 150, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1200, height: 120, style: 'stone' },
    { id: 'shelf', x: 700, y: 180, width: 400, height: 20, style: 'stone' },
  ],
  switches: [
    {
      id: 'p',
      x: 40,
      y: FLOOR,
      width: 60,
      color: 'cyan',
      label: 'P',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1150,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 3, resonance: 0 },
  portals: [portal],
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const play = (
  sim: SimulationState,
  inputs: InputBitmask[],
  log: string[] = []
): string[] => {
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events);
  }
  return log;
};

const centreX = (a: { x: number }): number => a.x + ACTOR_WIDTH / 2;

/** An echo that walks onto plate P at `at` ticks and stays. */
const plateEcho = (level: LevelDef, at: number): GhostRun => {
  const sim = createInitialSimulation(level, []);
  play(sim, [...hold(INPUT_NONE, at), ...hold(INPUT_LEFT, 22)]);
  play(sim, hold(INPUT_NONE, 400));
  return buildGhostRunFromState(sim, 'test', 1);
};

void describe('switch-gated portal rings (daily 70)', () => {
  void it('is lit only while every circuit it names is on', () => {
    assert.equal(portalLit(GATED, {}), false);
    assert.equal(portalLit(GATED, { p: true }), true);
    const two = { ...GATED, requiredSwitchIds: ['p', 'q'] };
    assert.equal(portalLit(two, { p: true }), false);
    assert.equal(portalLit(two, { p: true, q: true }), true);
    assert.equal(portalLit({ id: 'x', a: GATED.a, b: GATED.b }, {}), true);
  });

  void it('lets you walk through a dark ring', () => {
    const sim = createInitialSimulation(room(), []);
    const log = play(sim, hold(INPUT_RIGHT, 60));
    assert.ok(!log.some((e) => e.startsWith('portal-pass')));
    assert.ok(centreX(sim.player) > 300 && centreX(sim.player) < 600);
    assert.equal(sim.player.y + ACTOR_HEIGHT, FLOOR);
  });

  void it('carries you once an echo holds its plate', () => {
    const level = room();
    const sim = createInitialSimulation(level, [plateEcho(level, 0)]);
    const log = play(sim, hold(INPUT_RIGHT, 60));
    assert.ok(log.includes('portal-pass:ab:a:p'));
    assert.ok(centreX(sim.player) > 800);
  });

  void it('lets an arrow fly straight past a dark ring, carries it when lit', () => {
    const shoot = (ghosts: GhostRun[]): string[] => {
      const sim = createInitialSimulation(room(), ghosts);
      return play(sim, [
        ...hold(INPUT_NONE, 40),
        INPUT_RIGHT,
        INPUT_FIRE,
        ...hold(INPUT_NONE, 60),
      ]);
    };
    assert.ok(!shoot([]).some((e) => e.startsWith('portal-pass')));
    assert.ok(shoot([plateEcho(room(), 0)]).includes('portal-pass:ab:a:shot'));
  });

  void it('tracks bodies while dark: lighting it snatches no one past it', () => {
    const level = room();
    // The echo reaches the plate at ~tick 80; you are already past A.
    const sim = createInitialSimulation(level, [plateEcho(level, 60)]);
    const log = play(sim, [...hold(INPUT_RIGHT, 40), ...hold(INPUT_NONE, 80)]);
    assert.ok(sim.activeSwitches.p);
    assert.ok(!log.some((e) => e.startsWith('portal-pass')));
    // Walking back left over A, lit now, carries you to B.
    play(sim, hold(INPUT_LEFT, 30), log);
    assert.ok(log.includes('portal-pass:ab:a:p'));
  });
});
