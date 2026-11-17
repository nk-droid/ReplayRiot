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
import { STAGE_024, STAGE_024_SOLUTION } from '../shared/chambers/stage024';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import { rackCap, rackPeg, rackPegs, rackTouches } from '../shared/racks';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** A flat yard: you spawn at x 60, the rack stands at x 300 on the floor. */
const yard = (rackArrows?: number): LevelDef => ({
  id: 'rack-yard',
  dayLabel: 'Test',
  title: 'Rack Yard',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  echoVault: false,
  quiver: { stun: 3, resonance: 0, recover: false },
  spawn: { x: 60, y: 420 - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  racks: [
    { id: 'r1', x: 300, y: 380, ...(rackArrows ? { arrows: rackArrows } : {}) },
  ],
  exit: {
    x: 880,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
});

void describe('Quiver racks', () => {
  const step = (
    sim: SimulationState,
    input: InputBitmask,
    ticks: number,
    events: string[] = []
  ): string[] => {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events);
    }
    return events;
  };
  /** A level shot (tap), then the bow's cooldown. */
  const shoot = (sim: SimulationState, events: string[] = []): void => {
    step(sim, INPUT_FIRE, 1, events);
    step(sim, INPUT_NONE, 31, events);
  };
  /** Walk right until your centre passes x. */
  const walkTo = (
    sim: SimulationState,
    x: number,
    events: string[] = []
  ): void => {
    for (let i = 0; i < 300 && sim.player.x + ACTOR_WIDTH / 2 < x; i += 1) {
      step(sim, INPUT_RIGHT, 1, events);
    }
  };
  const rackUses = (events: string[]): string[] =>
    events.filter((e) => e.startsWith('rack-used:'));

  void it('maps pegs to you and your echoes', () => {
    assert.equal(rackPeg({ isGhost: false, ghostIndex: -1 }), 0);
    assert.equal(rackPeg({ isGhost: true, ghostIndex: 0 }), 1);
    assert.equal(rackPeg({ isGhost: true, ghostIndex: 1 }), 2);
    assert.equal(rackPeg({ isGhost: true, ghostIndex: 2 }), -1);
  });

  void it('fills to the quiver unless the rack sets its own cap', () => {
    assert.equal(rackCap(yard(), 'r1'), 3);
    assert.equal(rackCap(yard(5), 'r1'), 5);
  });

  void it('is touched by a body overlapping its post', () => {
    const def = { id: 'r', x: 300, y: 380 };
    assert.equal(
      rackTouches(
        def,
        300 - 16 - ACTOR_WIDTH + 1,
        382,
        ACTOR_WIDTH,
        ACTOR_HEIGHT
      ),
      true
    );
    assert.equal(
      rackTouches(def, 300 - 16 - ACTOR_WIDTH, 382, ACTOR_WIDTH, ACTOR_HEIGHT),
      false
    );
    // Far above it (on a ledge 120 px up) you don't reach it.
    assert.equal(rackTouches(def, 290, 262, ACTOR_WIDTH, ACTOR_HEIGHT), false);
  });

  void it('refills you once, and your peg goes dark', () => {
    const sim = createInitialSimulation(yard(), []);
    shoot(sim);
    shoot(sim);
    assert.equal(sim.player.bow?.stun, 1);
    const events: string[] = [];
    walkTo(sim, 300, events);
    assert.deepEqual(rackUses(events), ['rack-used:r1:-1']);
    assert.equal(sim.player.bow?.stun, 3);
    const pegs = rackPegs(sim, 'r1');
    assert.ok((pegs[0] ?? -1) >= 0);
    assert.equal(pegs[1], -1);
    assert.equal(pegs[2], -1);
    // Spend one and come back: the peg is used up.
    step(sim, INPUT_LEFT, 40);
    shoot(sim);
    const again: string[] = [];
    walkTo(sim, 300, again);
    step(sim, INPUT_NONE, 10, again);
    assert.deepEqual(rackUses(again), []);
    assert.equal(sim.player.bow?.stun, 2);
  });

  void it('keeps your peg lit when you brush past with a full quiver', () => {
    const sim = createInitialSimulation(yard(), []);
    const events: string[] = [];
    walkTo(sim, 320, events);
    assert.deepEqual(rackUses(events), []);
    assert.equal(sim.racks, undefined);
    assert.deepEqual(rackPegs(sim, 'r1'), [-1, -1, -1]);
    shoot(sim, events);
    assert.deepEqual(rackUses(events), ['rack-used:r1:-1']);
    assert.equal(sim.player.bow?.stun, 3);
  });

  void it('fills to its own cap', () => {
    const sim = createInitialSimulation(yard(5), []);
    walkTo(sim, 300);
    step(sim, INPUT_NONE, 2);
    assert.equal(sim.player.bow?.stun, 5);
  });

  void it('gives each echo its own peg, and replays it exactly', () => {
    const recordEcho = (earlier: GhostRun[]): GhostRun => {
      const sim = createInitialSimulation(yard(), earlier);
      shoot(sim);
      walkTo(sim, 300);
      step(sim, INPUT_NONE, 5);
      assert.equal(sim.player.bow?.stun, 3);
      return buildGhostRunFromState(sim, 'test', earlier.length + 1);
    };
    const e1 = recordEcho([]);
    const e2 = recordEcho([e1]);
    const sim = createInitialSimulation(yard(), [e1, e2]);
    const events: string[] = [];
    shoot(sim, events);
    walkTo(sim, 300, events);
    step(sim, INPUT_NONE, 5, events);
    assert.deepEqual([...rackUses(events)].sort(), [
      'rack-used:r1:-1',
      'rack-used:r1:0',
      'rack-used:r1:1',
    ]);
    assert.ok(rackPegs(sim, 'r1').every((t) => t >= 0));
    assert.equal(sim.ghosts[0]?.bow?.stun, 3);
    assert.equal(sim.ghosts[1]?.bow?.stun, 3);
    assert.equal(sim.player.bow?.stun, 3);
  });

  void it('Stage 24: you refill at the rack on the way to the sentinel', () => {
    const solution = solveLevelWithScript(STAGE_024, STAGE_024_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const v = verifyRun(STAGE_024, solution.ghostRuns, solution.winningInputs);
    assert.equal(v.escaped, true, v.failReason);
    const sim = createInitialSimulation(STAGE_024, solution.ghostRuns);
    const events: string[] = [];
    for (const input of solution.winningInputs) step(sim, input, 1, events);
    assert.deepEqual(rackUses(events), ['rack-used:rack-1:-1']);
    assert.equal(sim.status, 'escaped');
  });
});
