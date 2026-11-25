import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_NONE,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_TAP_TICKS, chainOwner } from '../shared/chain';
import type { LevelDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 60's runner-only kit (`ChainKitDef.runnerOnly`): only the live
 * runner carries the Gaol Chain. A recording is made by the live runner,
 * chain and all; replayed as an echo, its CHAIN presses throw nothing
 * (`chain-dry`), except that a press beside a tied knot still unties it.
 */

/** Chain II on a bare floor (y 500); the spawn's hand is at (114, 481). */
const lab = (runnerOnly: boolean): LevelDef => ({
  id: 'runner-only-lab',
  dayLabel: 'Lab',
  title: 'Runner-only Lab',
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
  crates: [{ id: 'c', x: 260, y: 460, size: 40 }],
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
  // 45° up from the spawn's hand.
  rings: [{ id: 'r', x: 255, y: 340 }],
  posts: [{ id: 'p', x: 114, y: 500 }],
  chain: runnerOnly ? { tier: 2, runnerOnly: true } : { tier: 2 },
});

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = []
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts);
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    }
  }
  return { sim, events };
};

/** Throw 45° up at the ring, then reel 40 ticks: a haul up toward it. */
const HAUL: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 20],
  [INPUT_CHAIN, CHAIN_TAP_TICKS + 40],
  [INPUT_NONE, 20],
];

const has = (events: string[], e: string): boolean =>
  events.some((x) => x.endsWith(`:${e}`));

void describe('Gaol Chain · runner-only kit (daily 60)', () => {
  void it('lets the live runner throw: recordings are made with a chain', () => {
    const { sim, events } = play(lab(true), HAUL);
    assert.ok(has(events, 'chain-hooked:-1:ring:r'));
    assert.ok(sim.player.y < 420, `hauled up to y ${sim.player.y}`);
  });

  void it('replays an echo’s throw as a dry press: no hook, no haul', () => {
    const level = lab(true);
    const rec = play(level, HAUL).sim;
    const echo = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const { sim, events } = play(level, [[INPUT_NONE, 120]], [echo]);
    assert.ok(has(events, 'chain-dry:0'));
    assert.ok(!events.some((e) => /chain-(fired|hooked):0/.test(e)));
    assert.equal(sim.ghosts[0]!.y, 462, 'the echo never left the floor');
    assert.equal(chainOwner(sim, sim.ghosts[0]!)?.status, 'ready');
    // With echo chains (the ordinary kit) the same recording hauls.
    const open = lab(false);
    const withChains = play(
      open,
      [[INPUT_NONE, 120]],
      [buildGhostRunFromState(play(open, HAUL).sim, '[BOT] Lab', 1)]
    );
    assert.ok(has(withChains.events, 'chain-hooked:0:ring:r'));
    assert.ok(withChains.sim.ghosts[0]!.y < 420);
  });

  void it('is deterministic: the server replays the dry echo the same way', () => {
    const level = lab(true);
    const echo = buildGhostRunFromState(play(level, HAUL).sim, '[BOT] Lab', 1);
    // You haul up while the chainless echo's presses come to nothing.
    const runner: InputBitmask[] = [];
    for (const [input, ticks] of HAUL) {
      for (let i = 0; i < ticks; i += 1) runner.push(input);
    }
    const a = play(level, HAUL, [echo]);
    const b = play(level, HAUL, [echo]);
    assert.deepEqual(a.events, b.events);
    assert.deepEqual(
      [a.sim.player.y, a.sim.ghosts[0]!.y],
      [b.sim.player.y, b.sim.ghosts[0]!.y]
    );
    assert.ok(a.sim.player.y < 420 && a.sim.ghosts[0]!.y === 462);
    // The server's replay of the same inputs runs the same ticks.
    const v = verifyRun(level, [echo], runner);
    assert.deepEqual(v, verifyRun(level, [echo], runner));
    assert.equal(v.ticks, a.sim.tick);
  });

  void it('still lets a chainless echo untie a knot, as anyone can', () => {
    const level = lab(true);
    // The echo stands at the spawn and presses CHAIN at tick 41.
    const echo = buildGhostRunFromState(
      play(level, [
        [INPUT_NONE, 40],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 5],
      ]).sim,
      '[BOT] Lab',
      1
    );
    // You hook the crate and tie it off at the post by your hand.
    const { sim, events } = play(
      level,
      [
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 20],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 30],
      ],
      [echo]
    );
    assert.ok(has(events, 'chain-tied:-1:post:p'));
    assert.ok(has(events, 'chain-untied:-1:0'));
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
  });
});
