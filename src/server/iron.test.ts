import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_CHARGE_TICKS, CHAIN_TAP_TICKS } from '../shared/chain';
import {
  CANNON_TELL_TICKS,
  IRON_PUSH_SPEED,
  cannonCharging,
  cannonTicksToShot,
  runIronWaypoint,
} from '../shared/ironCrates';
import type { CrateDef, LevelDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * A bare room with Chain I: one long floor at y 500, spawn on the left
 * (left edge x 100, hand at x 114, y 481). Everyone walking right from the
 * spawn reaches a crate at x 300 flush on tick 44.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'iron-lab',
  dayLabel: 'Lab',
  title: 'Iron Lab',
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
  chain: { tier: 1 },
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  const sim = createInitialSimulation(level, ghosts);
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const record = (level: LevelDef, steps: Steps, ghosts: GhostRun[] = []) =>
  buildGhostRunFromState(play(level, steps, ghosts), '[BOT] Lab', 1);

const crateX = (sim: SimulationState, id = 'c'): number =>
  sim.crates.find((c) => c.id === id)!.x;

const IRON: CrateDef = { id: 'c', x: 300, y: 460, size: 40, material: 'iron' };
const PUSH: Steps = [[INPUT_RIGHT, 120]];
const THROW_UP: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 20],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];

void describe('Iron crates · the two-pusher rule', () => {
  void it('one body pushing iron does nothing, and says "needs two" once', () => {
    const events: string[] = [];
    const sim = play(lab({ crates: [IRON] }), PUSH, [], (s) =>
      events.push(...s.events)
    );
    assert.equal(crateX(sim), 300);
    assert.equal(sim.player.x, 272, 'stopped flush, like a wall');
    assert.deepEqual(
      events.filter((e) => e.startsWith('iron-')),
      ['iron-strain:c:2']
    );
  });

  void it('two bodies pushing together shove it at 120 px/s', () => {
    const level = lab({ crates: [IRON] });
    const echo = record(level, PUSH);
    const xs: number[] = [];
    const events: string[] = [];
    const sim = play(level, PUSH, [echo], (s) => {
      xs.push(crateX(s));
      events.push(...s.events);
    });
    const step = IRON_PUSH_SPEED / 60;
    assert.ok(Math.abs(xs[100]! - xs[70]! - 30 * step) < 1e-9, '2 px a tick');
    // You walk up flush each tick; the shove then moves it 2 px on.
    assert.ok(
      Math.abs(sim.player.x + 28 + step - crateX(sim)) < 1e-9,
      'you follow it'
    );
    assert.equal(sim.ghosts[0]!.x, sim.player.x, 'and so does the echo');
    assert.deepEqual(
      events.filter((e) => e.startsWith('iron-')),
      ['iron-shove:c']
    );
  });

  void it('pushers on opposite faces cancel: two against one is a stalemate', () => {
    const level = lab({ crates: [IRON] });
    // Both echoes set off a second late and push east together…
    const late: Steps = [
      [INPUT_NONE, 60],
      [INPUT_RIGHT, 160],
    ];
    const a = record(level, late);
    const b = record(level, late, [a]);
    const two = play(level, [[INPUT_NONE, 220]], [a, b]);
    assert.ok(crateX(two) > 400, 'two echoes shove it east');
    // …but you, over it first and pushing west from its far face, hold it.
    const xs: number[] = [];
    const three = play(
      level,
      [
        [INPUT_RIGHT, 30],
        [INPUT_RIGHT | INPUT_JUMP, 18],
        [INPUT_RIGHT, 30],
        [INPUT_LEFT, 160],
      ],
      [a, b],
      (s) => xs.push(crateX(s))
    );
    assert.ok(three.player.x >= 340, 'you are on its east side');
    assert.ok(
      xs.every((x) => x === 300),
      'two against one: it never moves'
    );
  });

  void it('stops at a wall, and falls off an edge', () => {
    const walled = lab({
      crates: [IRON],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'wall', x: 380, y: 300, width: 40, height: 200, style: 'stone' },
      ],
    });
    const echo = record(walled, PUSH);
    const sim = play(walled, PUSH, [echo]);
    assert.equal(crateX(sim), 340, 'flush against the wall');
    const ledge = lab({
      crates: [IRON],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 360, height: 40, style: 'stone' },
      ],
    });
    const echo2 = record(ledge, PUSH);
    const fell = play(ledge, PUSH, [echo2]);
    assert.ok(fell.crates[0]!.y > 540, 'shoved off the edge, it falls');
  });

  void it('a bolted crate never moves: not for two pushers, not for two chains', () => {
    const bolted = lab({ crates: [{ ...IRON, fixed: true }] });
    const echo = record(bolted, PUSH);
    assert.equal(crateX(play(bolted, PUSH, [echo])), 300);
    const reel: Steps = [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 20],
      [INPUT_CHAIN, CHAIN_TAP_TICKS + 30],
    ];
    const braced = lab({
      crates: [{ ...IRON, fixed: true }],
      braces: [{ id: 'b', x: 80, y: 500, width: 60 }],
    });
    const reeler = record(braced, reel);
    const sim = play(braced, reel, [reeler]);
    assert.equal(crateX(sim), 300, 'Fixed to a chain');
    assert.equal(sim.player.x, 100, 'braced: the chain just goes taut');
  });
});

void describe('Iron crates · anchors, braces and combined strength (stage 45)', () => {
  const belt = (crates: CrateDef[]): LevelDef =>
    lab({
      spawn: { x: 400, y: 462 },
      crates,
      conveyors: [{ id: 'belt', x: 340, y: 500, width: 400, speed: 60 }],
    });

  void it('holding a chain on iron anchors you against a belt; without it you ride off', () => {
    const iron = { ...IRON, x: 240 };
    const xs: number[] = [];
    const anchored = play(
      belt([iron]),
      [
        [INPUT_LEFT, 1],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 180],
      ],
      [],
      (s) => xs.push(s.player.x)
    );
    assert.equal(anchored.chain!.chains[0]?.target?.kind, 'crate');
    assert.ok(xs[30]! < 420, 'hooked within a few px of where you stood');
    assert.equal(anchored.player.x, xs[30], 'then you stay put');
    assert.equal(crateX(anchored), 240, 'and so does the iron');
    const drifted = play(belt([iron]), [[INPUT_NONE, 180]]);
    assert.ok(drifted.player.x > 550, 'the belt carries you off');
  });

  void it('a braced echo reeling iron alone holds still; with you reeling beside it the iron comes off its plate and the bridge extends', () => {
    const level = lab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 200, height: 40, style: 'stone' },
        { id: 'far', x: 260, y: 500, width: 40, height: 40, style: 'stone' },
        {
          id: 'bridge',
          x: 300,
          y: 500,
          width: 200,
          height: 20,
          style: 'bridge',
          controlledBySwitchId: 'p',
          behavior: 'retract',
        },
      ],
      switches: [
        {
          id: 'p',
          x: 268,
          y: 500,
          width: 24,
          color: 'amber',
          label: 'Bell scale',
          wirePoints: [],
        },
      ],
      crates: [{ ...IRON, x: 260 }],
      braces: [{ id: 'b', x: 80, y: 500, width: 120 }],
      chain: { tier: 1, ratchet: true },
    });
    const reel: Steps = [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 20],
      [INPUT_CHAIN, CHAIN_TAP_TICKS + 60],
      [INPUT_NONE, 1],
    ];
    const echoSim = play(level, reel);
    assert.equal(crateX(echoSim), 260, 'alone it goes taut…');
    assert.equal(echoSim.player.x, 100, '…and the brace keeps the echo put');
    assert.equal(echoSim.activeSwitches.p, true);
    const echo = buildGhostRunFromState(echoSim, '[BOT] Lab', 1);
    const sim = play(
      level,
      [
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 20],
        [INPUT_CHAIN, CHAIN_TAP_TICKS + 6],
        [INPUT_NONE, 1],
      ],
      [echo]
    );
    assert.ok(
      Math.abs(crateX(sim) - (260 - 6 * 6)) < 1e-9,
      '6 px a tick together'
    );
    assert.equal(sim.activeSwitches.p, false, 'off the plate');
    const bridge = level.platforms.find((p) => p.id === 'bridge')!;
    assert.equal(isPlatformSolid(bridge, sim.activeSwitches), true);
    assert.equal(sim.player.x, 100, 'nobody was hauled');
    assert.equal(sim.ghosts[0]!.x, 100);
  });
});

void describe('Storm cannons · charged ring chains, pulses and the waypoint (stage 47)', () => {
  // You tie socket A to ring A at the spawn; the echo walks east and ties
  // socket B to ring B. One cannon fires west along y 420 every 200 ticks
  // from tick 10: it crosses B's chain (x 575) 81 ticks later, A's (x 175)
  // 181 ticks later. The door's circuit is the AND of both sockets.
  const level = lab({
    sockets: [
      { id: 'sa', x: 114, y: 481, targets: ['door'] },
      { id: 'sb', x: 514, y: 481, targets: ['door'] },
    ],
    rings: [
      { id: 'ra', x: 234, y: 361 },
      { id: 'rb', x: 634, y: 361 },
    ],
    cannons: [
      { id: 'k', x: 900, y: 420, dir: -1, periodTicks: 200, offsetTicks: 10 },
    ],
  });

  void it('a bolt crossing a socket-to-ring chain powers the socket for 120 ticks; the door opens only in the overlap', () => {
    const echo = record(level, [[INPUT_RIGHT, 102], ...THROW_UP, ...TAP]);
    const onA: number[] = [];
    const onB: number[] = [];
    const door: number[] = [];
    const sim = play(
      level,
      [...THROW_UP, ...TAP, [INPUT_NONE, 600]],
      [echo],
      (s) => {
        if (s.activeSwitches.sa) onA.push(s.tick);
        if (s.activeSwitches.sb) onB.push(s.tick);
        if (s.activeSwitches.door) door.push(s.tick);
      }
    );
    assert.equal(sim.status, 'running', 'the bolts flew over everyone');
    assert.equal(sim.chain!.chains.filter((c) => c.phase === 'tied').length, 2);
    const runs = (ticks: number[]): Array<[number, number]> => {
      const out: Array<[number, number]> = [];
      for (const t of ticks) {
        const last = out[out.length - 1];
        if (last && last[1] === t - 1) last[1] = t;
        else out.push([t, t]);
      }
      return out;
    };
    // Pulses still running when the test ends are cut short: skip them.
    const end = sim.tick;
    const whole = (ticks: number[]) => runs(ticks).filter(([, e]) => e < end);
    const a = whole(onA);
    const b = whole(onB);
    assert.ok(a.length >= 2 && b.length >= 2);
    for (const [s, e] of [...a, ...b]) {
      assert.equal(e - s + 1, CHAIN_CHARGE_TICKS, 'each pulse lasts 2 s');
    }
    // A's chain is crossed 181 ticks after each shot (shots at 10, 210, …);
    // B is tied only after the first shot passed, so its first pulse comes
    // 81 ticks after the second.
    assert.ok(Math.abs(a[0]![0] - (10 + 181)) <= 2, `A at ${a[0]![0]}`);
    assert.ok(Math.abs(b[0]![0] - (210 + 81)) <= 2, `B at ${b[0]![0]}`);
    const overlap = whole(door);
    assert.ok(overlap.length >= 2);
    for (const [s, e] of overlap) {
      assert.ok(onA.includes(s) && onB.includes(s) && onA.includes(e));
      assert.equal(e - s + 1, 20, 'both pulses at once: 20 ticks');
    }
  });

  void it('cannon timing: next shot, the 30-tick tell, and waitForCannon', () => {
    const k = level.cannons![0]!;
    assert.equal(cannonTicksToShot(k, 0), 10);
    assert.equal(cannonTicksToShot(k, 10), 0);
    assert.equal(cannonTicksToShot(k, 11), 199);
    assert.equal(cannonCharging(k, 210 - CANNON_TELL_TICKS), true);
    assert.equal(cannonCharging(k, 210 - CANNON_TELL_TICKS - 1), false);
    assert.equal(cannonCharging(k, 210), false, 'firing, not charging');
    // A faster, rarer cannon so its bolt is gone before the next shot.
    const sim = createInitialSimulation(
      lab({
        cannons: [
          {
            id: 'k',
            x: 900,
            y: 420,
            dir: -1,
            periodTicks: 200,
            offsetTicks: 10,
            boltSpeed: 960,
          },
        ],
      }),
      []
    );
    const advance = (input: InputBitmask): boolean => {
      stepSimulation(sim, input);
      return sim.status === 'running';
    };
    assert.ok(
      runIronWaypoint(sim, { kind: 'waitForCannon', id: 'k' }, advance)
    );
    assert.equal(sim.tick, 11, 'returns right after the shot');
    assert.equal(sim.chain!.bolts.length, 1);
    assert.ok(
      runIronWaypoint(
        sim,
        { kind: 'waitForCannon', id: 'k', until: 'clear' },
        advance
      )
    );
    assert.equal(sim.chain!.bolts.length, 0, 'its bolt left the room');
    assert.ok(
      runIronWaypoint(sim, { kind: 'waitForCannon', id: 'k' }, advance)
    );
    assert.equal(sim.tick, 211, 'the next shot');
  });
});
