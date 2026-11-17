import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
  type Loadout,
} from '../shared/api';
import type { LevelDef } from '../shared/levels';
import {
  beaconCarriedCrates,
  buildGhostRunFromState,
  carriedCratesInto,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/** A bare test chamber: one long floor at y 500, spawn on the left. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'loadout-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 3,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  rewardRelicId: 'echo-hourglass',
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1920, height: 40, style: 'stone' },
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
  ...patch,
});

const AEGIS: Loadout = { spoil: 'aegis-pip' };

void describe('Satchel loadout in the engine', () => {
  void it('Spare Quiver adds a Stun Arrow to you and to your echoes', () => {
    const level = lab({ quiver: { stun: 2, resonance: 0 } });
    const plain = createInitialSimulation(level, []);
    const recorded = buildGhostRunFromState(plain, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [recorded], 'hooded-runner', {
      loadout: { spoil: 'spare-quiver' },
    });
    assert.equal(plain.player.bow?.stun, 2);
    assert.equal(sim.player.bow?.stun, 3);
    // An echo replays a run recorded with the same quiver.
    assert.equal(sim.ghosts[0]?.bow?.stun, 3);
  });

  void it('an absorbed laser hit leaves the world clock running', () => {
    const level = lab({
      lasers: [
        {
          id: 'L',
          x1: 300,
          y1: 380,
          x2: 300,
          y2: 500,
          controlledBySwitchIds: [],
        },
      ],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      loadout: AEGIS,
    });
    let absorbedAt = -1;
    for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
      // Walk into the beam and stand in it.
      stepSimulation(sim, sim.player.x < 290 ? INPUT_RIGHT : INPUT_NONE);
      if (sim.events.includes('aegis-absorbed:laser')) absorbedAt = sim.tick;
      // Every input is a world tick, even inside the beam.
      if (sim.status === 'running') {
        assert.equal(sim.tick, sim.recordedInputs.length);
      }
    }
    assert.ok(absorbedAt > 0);
    // Still in the beam once the 60 grace ticks run out: the next hit kills.
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'laser');
    assert.equal(sim.recordedInputs.length - absorbedAt, 60);
  });

  void it('an absorbed trap arrow breaks on you instead of hanging there', () => {
    const level = lab();
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      loadout: AEGIS,
    });
    sim.arrows.push({ id: 1, trapId: 't', x: 400, y: 480, vx: -420 });
    sim.arrows.push({ id: 2, trapId: 't', x: 900, y: 300, vx: 420 });
    let snapped = false;
    for (let i = 0; i < 60 && sim.status === 'running'; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.some((e) => e.startsWith('arrow-snap:'))) snapped = true;
    }
    assert.equal(sim.status, 'running');
    assert.equal(snapped, true);
    // The one that hit you is gone; the other kept flying (and left).
    assert.equal(sim.arrows.length, 0);
    assert.equal(sim.player.aegisCharges, 0);
  });

  void it('an echo replays a hit its Aegis took while you recorded it', () => {
    const level = lab({
      lasers: [
        {
          id: 'L',
          x1: 300,
          y1: 380,
          x2: 300,
          y2: 500,
          controlledBySwitchIds: [],
        },
      ],
    });
    // Recording: you walk straight through the beam; the Aegis takes it.
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      loadout: AEGIS,
    });
    let recordedHit = false;
    for (let i = 0; i < 90; i += 1) {
      stepSimulation(rec, INPUT_RIGHT);
      if (rec.events.includes('aegis-absorbed:laser')) recordedHit = true;
    }
    assert.equal(rec.status, 'running');
    assert.equal(recordedHit, true);
    const run = buildGhostRunFromState(rec, '[BOT] Lab', 1);

    // Replay: the echo's Aegis takes the same beam; it walks on unbroken,
    // ends where you did, and the beam was never shorted.
    const sim = createInitialSimulation(level, [run], 'hooded-runner', {
      loadout: AEGIS,
    });
    let echoHit = false;
    let shorted = false;
    for (let i = 0; i < 90; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('aegis-absorbed:shattered:0')) echoHit = true;
      if (sim.events.some((e) => e.startsWith('clone-shorted:'))) {
        shorted = true;
      }
    }
    const echo = sim.ghosts[0]!;
    assert.equal(echoHit, true);
    assert.equal(shorted, false);
    assert.equal(echo.alive, true);
    assert.equal(echo.x, rec.player.x);
    assert.equal(echo.y, rec.player.y);
    assert.equal(echo.aegisCharges, 0);

    // Without the loadout the same echo shatters in the beam and shorts it.
    const bare = createInitialSimulation(level, [run]);
    for (let i = 0; i < 90; i += 1) stepSimulation(bare, INPUT_NONE);
    assert.equal(bare.ghosts[0]?.alive, false);
    assert.equal(bare.ghosts[0]?.fate, 'shattered');
  });

  void it('the Aegis never takes time-sand (it is a pit)', () => {
    const level = lab({
      water: [
        { id: 'w', x: 260, y: 470, width: 120, height: 60, lethal: 'timesand' },
      ],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      loadout: AEGIS,
    });
    for (let i = 0; i < 120 && sim.status === 'running'; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
    }
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'timesand');
    assert.equal(sim.player.aegisCharges, 1);
  });
});

void describe('Beacon crate carry-over', () => {
  /**
   * Segment 1: push crate `cr` along the floor to beacon B (x 600).
   * Segment 2: the carried crate is the only weight for plate P, which the
   * exit needs.
   */
  const level = lab({
    width: 1920,
    segments: [
      {
        id: 's0',
        spawn: { x: 100, y: 462 },
        maxClones: 0,
        beacon: { x: 600, y: 500 },
      },
      { id: 's1', spawn: { x: 480, y: 462 }, maxClones: 0 },
    ],
    crates: [{ id: 'cr', x: 300, y: 460, size: 40 }],
    switches: [
      {
        id: 'P',
        x: 820,
        y: 500,
        width: 40,
        color: 'amber',
        label: 'P',
        wirePoints: [],
      },
    ],
    exit: {
      x: 1100,
      y: 500,
      width: 68,
      height: 86,
      requiredSwitchIds: ['P'],
      requiresKey: false,
    },
  });

  const playSegment0 = (hopCrate: boolean): SimulationState => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    for (let i = 0; i < 600 && sim.status === 'running'; i += 1) {
      const nearCrate = hopCrate && sim.player.x > 230 && sim.player.x < 250;
      stepSimulation(sim, INPUT_RIGHT | (nearCrate ? INPUT_JUMP : 0));
    }
    return sim;
  };

  void it('the server derives what crosses a beacon by replaying the segment', () => {
    const pushed = playSegment0(false);
    assert.equal(pushed.status, 'escaped');
    const carried = beaconCarriedCrates(pushed);
    assert.deepEqual(
      carried.map((c) => c.id),
      ['cr']
    );
    // The replay snapshots exactly what the live commit saw.
    const v0 = verifyRun(level, [], pushed.recordedInputs, { segment: 0 });
    assert.equal(v0.escaped, true);
    assert.deepEqual(v0.carriedCrates, carried);

    // Segment 2, played with the carried crate: push it onto P, hop it, out.
    const seg1 = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
      carriedCrates: carried,
    });
    let hop = 0;
    for (let i = 0; i < 900 && seg1.status === 'running'; i += 1) {
      if (seg1.activeSwitches['P'] && hop === 0) hop = 1;
      const input: InputBitmask =
        hop > 0 && hop < 4 ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT;
      if (hop > 0) hop += 1;
      stepSimulation(seg1, input);
    }
    assert.equal(seg1.status, 'escaped');

    const ok = verifySegmentedRun(level, [
      { ghostRuns: [], winningInputs: pushed.recordedInputs },
      { ghostRuns: [], winningInputs: seg1.recordedInputs },
    ]);
    assert.equal(ok.escaped, true);

    // Hop the crate in segment 1 instead: it never reaches the beacon, so
    // the same segment-2 inputs find no weight for P.
    const hopped = playSegment0(true);
    assert.equal(hopped.status, 'escaped');
    assert.deepEqual(beaconCarriedCrates(hopped), []);
    const bad = verifySegmentedRun(level, [
      { ghostRuns: [], winningInputs: hopped.recordedInputs },
      { ghostRuns: [], winningInputs: seg1.recordedInputs },
    ]);
    assert.equal(bad.escaped, false);
  });

  void it('a replay rebuilds the crates carried into its last phase', () => {
    const pushed = playSegment0(false);
    const segments = [
      { ghostRuns: [], winningInputs: pushed.recordedInputs },
      { ghostRuns: [], winningInputs: [] },
    ];
    // What the client kept at the commit is what the replay rebuilds.
    assert.deepEqual(
      carriedCratesInto(level, segments, 1),
      beaconCarriedCrates(pushed)
    );
    assert.deepEqual(carriedCratesInto(level, segments, 0), []);
    const hopped = playSegment0(true);
    assert.deepEqual(
      carriedCratesInto(
        level,
        [{ ghostRuns: [], winningInputs: hopped.recordedInputs }],
        1
      ),
      []
    );
    // A phase that doesn't clear carries nothing.
    assert.deepEqual(
      carriedCratesInto(
        level,
        [{ ghostRuns: [], winningInputs: pushed.recordedInputs.slice(0, 50) }],
        1
      ),
      []
    );
  });
});
