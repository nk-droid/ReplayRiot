import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  SWOOP_CLIMB_TICKS,
  SWOOP_FLARE_TICKS,
  batPathPos,
  stunBat,
} from '../shared/bats';
import type { BatDef, LevelDef } from '../shared/levels';
import {
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * Two roofs (tops at y 300) with a 160 px gap between x 400 and 560, and
 * one chime bat over the gap at y 100: above a plain jump's arc, so only a
 * swoop can reach a jumper.
 */
const gap = (swoop: boolean): LevelDef => {
  const bat: BatDef = {
    id: 'b',
    minX: 400,
    maxX: 560,
    y: 100,
    startX: 400,
    dir: 1,
    ...(swoop ? { swoop: true as const } : {}),
  };
  return {
    id: 'bat-gap',
    dayLabel: 'Test',
    title: 'Bat Gap',
    subtitle: '',
    bgKey: '',
    bgAssetUrl: '',
    maxClones: 2,
    parAttempts: 1,
    parTimeMs: 1000,
    parMoves: 1,
    echoVault: false,
    spawn: { x: 286, y: 262 },
    platforms: [
      { id: 'l', x: 0, y: 300, width: 400, height: 240, style: 'stone' },
      { id: 'r', x: 560, y: 300, width: 400, height: 240, style: 'stone' },
    ],
    switches: [],
    lasers: [],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    bats: [bat],
    exit: {
      x: 860,
      y: 300,
      width: 68,
      height: 86,
      requiredSwitchIds: [],
      requiresKey: false,
    },
    hints: [],
  };
};

void describe('Chime bats: swoop', () => {
  const step = (
    sim: SimulationState,
    input: InputBitmask,
    ticks: number,
    events: Array<[number, string]> = []
  ): Array<[number, string]> => {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) events.push([sim.tick, e]);
    }
    return events;
  };
  /** Wait, run to the gap's edge and take a full running jump across. */
  const jumpAcross = (
    level: LevelDef,
    wait: number,
    before?: (sim: SimulationState) => void
  ): { sim: SimulationState; events: Array<[number, string]> } => {
    const sim = createInitialSimulation(level, []);
    const events = step(sim, INPUT_NONE, wait);
    before?.(sim);
    for (let i = 0; i < 200 && sim.player.x + ACTOR_WIDTH < 398; i += 1) {
      step(sim, INPUT_RIGHT, 1, events);
    }
    step(sim, INPUT_RIGHT | INPUT_JUMP, 18, events);
    for (let i = 0; i < 100 && !sim.player.onGround; i += 1) {
      step(sim, INPUT_RIGHT, 1, events);
    }
    return { sim, events };
  };
  const crossed = (sim: SimulationState): boolean =>
    sim.status === 'running' && sim.player.x > 560;

  void it('a bat without swoop flies its path over a jumper', () => {
    for (let wait = 0; wait < 160; wait += 8) {
      const { sim, events } = jumpAcross(gap(false), wait);
      assert.ok(crossed(sim), `wait ${wait}: ${sim.failReason}`);
      assert.ok(!events.some(([, e]) => e.startsWith('bat-flare')));
    }
  });

  void it('flares for 12 ticks, then dives at a jumper and kills', () => {
    for (let wait = 0; wait < 160; wait += 4) {
      const { sim, events } = jumpAcross(gap(true), wait);
      assert.equal(sim.status, 'failed', `wait ${wait} got across`);
      assert.equal(sim.failCause, 'bat');
      const flare = events.find(([, e]) => e === 'bat-flare:b');
      const dive = events.find(([, e]) => e === 'bat-dive:b');
      assert.ok(flare && dive, `wait ${wait}: no swoop`);
      assert.equal(dive[0] - flare[0], SWOOP_FLARE_TICKS);
    }
  });

  void it('leaves you alone while you are on your feet', () => {
    const sim = createInitialSimulation(gap(true), []);
    const events = step(sim, INPUT_RIGHT, 22);
    step(sim, INPUT_NONE, 300, events);
    assert.equal(sim.status, 'running');
    assert.ok(sim.player.x + ACTOR_WIDTH / 2 > 376, 'stands inside the zone');
    assert.ok(!events.some(([, e]) => e.startsWith('bat-flare')));
  });

  void it('a stunned bat leaves a window to jump through', () => {
    const { sim, events } = jumpAcross(gap(true), 0, (s) => {
      const bat = s.bats[0];
      if (bat) stunBat(bat, s.tick, s.events);
    });
    assert.ok(crossed(sim), sim.failReason);
    assert.ok(!events.some(([, e]) => e.startsWith('bat-flare')));
  });

  void it('keeps coming once it has flared, even if you land', () => {
    const sim = createInitialSimulation(gap(true), []);
    step(sim, INPUT_RIGHT, 22);
    // A small hop at the edge: down again before the dive starts.
    const events = step(sim, INPUT_JUMP, 1);
    step(sim, INPUT_NONE, 80, events);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'bat');
    assert.ok(events.some(([, e]) => e === 'bat-dive:b'));
  });

  void it('climbs back onto its path when its target is gone', () => {
    // An echo leaps into the gap and falls; nobody else is in the air.
    const rec = createInitialSimulation(gap(false), []);
    step(rec, INPUT_RIGHT, 40);
    step(rec, INPUT_NONE, 60);
    const sim = createInitialSimulation(gap(true), [
      buildGhostRunFromState(rec, 'test', 1),
    ]);
    const events = step(sim, INPUT_NONE, 100);
    assert.equal(sim.status, 'running');
    assert.ok(events.some(([, e]) => e === 'bat-flare:b'));
    const bat = sim.bats[0];
    assert.ok(bat);
    step(sim, INPUT_NONE, SWOOP_CLIMB_TICKS + 45);
    assert.equal(bat.mode, 'fly');
    const def = gap(true).bats?.[0];
    assert.ok(def);
    const path = batPathPos(def, sim.tick);
    assert.equal(bat.x, path.x);
    assert.equal(bat.y, path.y);
  });

  void it('replays exactly', () => {
    const a = jumpAcross(gap(true), 37);
    const b = jumpAcross(gap(true), 37);
    assert.deepEqual(a.events, b.events);
    assert.deepEqual(a.sim.bats, b.sim.bats);
  });
});
