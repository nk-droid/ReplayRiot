import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { SHOCK_STUN_TICKS, nodeHookPoint } from '../shared/belfry';
import { chainEnds, heldChain } from '../shared/chain';
import type { LevelDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * The Belfry's pieces (`belfry.ts`): arc node lugs, powered lifts and
 * conduction. A lab with Chain I: a floor at y 500, you spawn with your
 * hand at (114, 481). A ceiling node hangs at (290, 440) with its
 * drop-cable lug at hand height (290, 481), 176 px away; socket S sits in
 * the floor under your hand.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'belfry-lab',
  dayLabel: 'Lab',
  title: 'Belfry Lab',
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
  arcNodes: [{ id: 'n', x: 290, y: 440, r: 12, lug: { x: 290, y: 481 } }],
  sockets: [{ id: 's', x: 114, y: 497 }],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick?: (sim: SimulationState) => void
): SimulationState =>
  run(createInitialSimulation(level, ghosts), steps, onTick);

/** Throw level, wait for the bite, then tap to tie at S. */
const TIE: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];
/** A press at the knot with nothing held unties it. */
const UNTIE: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];

void describe('Belfry · arc node lugs', () => {
  void it('a hook bites the lug, not the body, and the tied line powers S', () => {
    const sim = play(lab(), TIE);
    const c = sim.chain!.chains.find((x) => x.owner === -1)!;
    assert.equal(c.phase, 'tied');
    assert.equal(c.target?.kind, 'node');
    const ends = chainEnds(sim, c)!;
    assert.deepEqual(
      ends.target,
      { x: 290, y: 481 },
      'the line ends at the lug'
    );
    assert.equal(sim.activeSwitches.s, true);
    // The line lies low across the floor, so walking under it is safe.
    run(sim, [[INPUT_RIGHT, 40]]);
    assert.equal(sim.status, 'running');
  });

  void it('a bare node (lug: null) is never hooked; its body kills within r', () => {
    const level = lab({
      arcNodes: [{ id: 'n', x: 250, y: 481, r: 8, lug: null }],
      sockets: [],
    });
    assert.equal(nodeHookPoint(level.arcNodes![0]!), null);
    const sim = play(level, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 30],
    ]);
    assert.equal(heldChain(sim, sim.player), null, 'the hook flew past it');
    assert.equal(sim.status, 'running');
    // Standing 10 px from its centre: inside 16, outside r 8, alive.
    const near = play({ ...level, spawn: { x: 212, y: 462 } }, [
      [INPUT_NONE, 30],
    ]);
    assert.equal(near.status, 'running');
    run(near, [[INPUT_RIGHT, 10]]);
    assert.equal(near.failCause, 'arc');
  });
});

void describe('Belfry · powered lifts', () => {
  // A lift in a gap of the floor, powered by S: 200 px up, 1 s pauses.
  const level = lab({
    platforms: [
      { id: 'floor-w', x: 0, y: 500, width: 360, height: 40, style: 'stone' },
      { id: 'floor-e', x: 440, y: 500, width: 520, height: 40, style: 'stone' },
    ],
    movers: [
      {
        id: 'lift',
        width: 80,
        height: 20,
        mode: 'pingpong',
        switchId: 's',
        path: [
          { x: 400, y: 510 },
          { x: 400, y: 310 },
        ],
        speed: 120,
        pauseTicks: 60,
      },
    ],
  });
  const deckY = (sim: SimulationState): number => sim.movers.lift!.y;

  void it('stays put until its socket is powered', () => {
    const sim = play(level, [[INPUT_NONE, 200]]);
    assert.equal(deckY(sim), 500);
  });

  void it('runs its round while powered, from its own clock, carrying riders', () => {
    // An echo ties the circuit, then walks off.
    const echo = play(level, [...TIE, [INPUT_NONE, 5]]);
    const run1: GhostRun = buildGhostRunFromState(echo, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [run1]);
    let tiedAt = -1;
    run(sim, [[INPUT_RIGHT, 75]], (s) => {
      if (tiedAt < 0 && s.activeSwitches.s) tiedAt = s.tick;
    });
    assert.ok(tiedAt > 0);
    assert.equal(sim.player.groundId, 'lift', 'boarded at the bottom');
    // Pause 60 ticks, then 100 ticks up at 2 px a tick.
    run(sim, [[INPUT_NONE, tiedAt + 60 + 100 + 2 - sim.tick]]);
    assert.equal(deckY(sim), 300, 'at the top');
    assert.equal(sim.player.y + 38, 300, 'carried up');
  });

  void it('stops where it is when the power dies, and picks up from there', () => {
    // The echo ties, holds 2 s, then unties: the lift is mid-climb.
    const echo = play(level, [...TIE, [INPUT_NONE, 120], ...UNTIE]);
    const run1: GhostRun = buildGhostRunFromState(echo, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [run1]);
    run(sim, [[INPUT_NONE, 160]]);
    const y = deckY(sim);
    assert.ok(y < 500 && y > 300, `mid-climb at ${y}`);
    assert.equal(sim.activeSwitches.s, false);
    run(sim, [[INPUT_NONE, 120]]);
    assert.equal(deckY(sim), y, 'frozen while unpowered');
  });
});

void describe('Belfry · conduction', () => {
  void it('a mite touching a live line stays stunned, and wakes 2 s after it dies', () => {
    const level = lab({ mites: [{ id: 'm', x: 600, y: 500, dir: -1 }] });
    let shocked = -1;
    const sim = play(level, [...TIE, [INPUT_NONE, 500]], [], (s) => {
      if (shocked < 0 && s.mites[0]!.mode === 'stunned') shocked = s.tick;
    });
    assert.ok(shocked > 0, 'it walked into the line');
    const m = sim.mites[0]!;
    assert.ok(m.x <= 290 + 12 + 2, `pinned at the line's end (${m.x})`);
    assert.equal(m.mode, 'stunned', 'still down long after 2 s');
    let woke = -1;
    run(sim, [...UNTIE, [INPUT_NONE, 200]], (s) => {
      if (woke < 0 && s.mites[0]!.mode !== 'stunned') woke = s.tick;
    });
    const untied = sim.tick - 202;
    assert.ok(
      Math.abs(woke - untied - SHOCK_STUN_TICKS) <= 3,
      `woke ${woke - untied} ticks after the untie`
    );
  });

  void it('a chime bat touching a live chain drops, every time (no wariness)', () => {
    // A 45° line from S up to a node over the floor; the bat crosses it.
    const level = lab({
      arcNodes: [{ id: 'n', x: 255, y: 340 }],
      sockets: [{ id: 's', x: 114, y: 481 }],
      bats: [{ id: 'b', minX: 160, maxX: 330, y: 420, startX: 330, dir: -1 }],
    });
    const throwUp: Steps = [
      [INPUT_CHAIN | INPUT_JUMP, 1],
      [INPUT_NONE, 20],
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 1],
    ];
    let stuns = 0;
    const sim = play(level, [...throwUp, [INPUT_NONE, 1200]], [], (s) => {
      stuns += s.events.filter((e) => e === 'bat-stunned:b').length;
    });
    assert.equal(sim.status, 'running');
    assert.ok(stuns >= 3, `dropped ${stuns} times`);
  });

  void it('a sentinel touching a live line falls asleep while it touches', () => {
    const level = lab({
      sentinels: [
        {
          id: 'sen',
          x: 420,
          y: 478,
          minX: 250,
          maxX: 700,
          speed: 60,
          radius: 22,
        },
      ],
    });
    const sim = play(level, [...TIE, [INPUT_NONE, 400]]);
    const sen = sim.sentinels[0]!;
    assert.equal(sim.status, 'running', 'it never reached you');
    assert.ok(sen.stunTicks > 0, 'asleep against the line');
    assert.ok(sen.x <= 290 + 22 + 2, `stopped at the line's end (${sen.x})`);
  });
});
