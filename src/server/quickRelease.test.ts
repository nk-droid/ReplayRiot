import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  QUICK_RELEASE_TICKS,
  chainOwner,
  heldChain,
  levelUsesQuickRelease,
  recallProgress,
  type ChainState,
} from '../shared/chain';
import { isBind } from '../shared/bind';
import { STAGE_128, STAGE_128_SOLUTION } from '../shared/chambers/stage128';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Quick-Release labs (`QUICKRELEASE_API.md`). A bare chamber: one long floor
 * at y 500, spawn at x 600 (hand at x 614, y 481), a post whose knot sits
 * 14 px behind the hand, a wooden crate 186 px ahead.
 */
const KIT = {
  tier: 3,
  ratchet: true,
  tempered: true,
  bind: true,
  quickRelease: true,
} as const;

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'quick-release-lab',
  dayLabel: 'Lab',
  title: 'Quick-Release Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1600,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 600, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1600, height: 40, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c', x: 800, y: 460, size: 40 }],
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
  posts: [{ id: 'p', x: 600, y: 500 }],
  chain: { ...KIT },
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
  onTick?: (sim: SimulationState) => void
): SimulationState => run(createInitialSimulation(level, []), steps, onTick);

const tiedChain = (sim: SimulationState): ChainState | undefined =>
  sim.chain?.chains.find((c) => c.phase === 'tied');
const status = (sim: SimulationState): string | undefined =>
  chainOwner(sim, sim.player)?.status;

/** Hook the crate, then tap at the post's knot: tied off. */
const TIE: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 2],
];
/** Walk 300 px away from the knot (and the crate). */
const AWAY: Steps = [
  [INPUT_LEFT, 77],
  [INPUT_NONE, 2],
];
const hold = (ticks: number, extra: InputBitmask = 0): Steps => [
  [INPUT_CHAIN | extra, ticks],
];

void describe('Quick-Release · the hold', () => {
  void it('is off without the kit flag (a long dry hold does nothing)', () => {
    const level = lab({ chain: { tier: 3, ratchet: true, bind: true } });
    assert.equal(levelUsesQuickRelease(level), false);
    const sim = play(level, [...TIE, ...AWAY, ...hold(90), [INPUT_NONE, 2]]);
    assert.equal(status(sim), 'tied');
    assert.ok(tiedChain(sim));
  });

  void it('recalls a tie from 300 px away on the 30th held tick', () => {
    const level = lab();
    assert.equal(levelUsesQuickRelease(level), true);
    const sim = play(level, [...TIE, ...AWAY]);
    assert.equal(status(sim), 'tied');
    const hand = sim.player.x + 14;
    assert.ok(hand < 330, `walked away (hand x ${hand})`);
    const events: string[] = [];
    let recalledAt = -1;
    let start = sim.tick;
    run(sim, hold(QUICK_RELEASE_TICKS - 1), (s) => events.push(...s.events));
    assert.equal(status(sim), 'tied', 'still tied after 29 ticks');
    const p = recallProgress(sim, sim.player);
    assert.ok(p !== null && p > 0.9 && p < 1, `progress ${p}`);
    run(sim, hold(1), (s) => {
      events.push(...s.events);
      if (s.events.some((e) => e.startsWith('chain-recalled:-1'))) {
        recalledAt = s.tick;
      }
    });
    assert.equal(recalledAt - start, QUICK_RELEASE_TICKS);
    assert.equal(status(sim), 'ready', 'ready on the recall tick');
    assert.equal(tiedChain(sim), undefined);
    const ev = events.find((e) => e.startsWith('chain-recalled:'))!;
    // The knot it left: the post's knot (600, 481).
    assert.match(ev, /^chain-recalled:-1:\d+:600:481$/);
    assert.ok(!events.some((e) => e.startsWith('chain-untied')));
    // Holding on does nothing more: the press is spent (no throw).
    start = sim.tick;
    run(sim, hold(40), (s) => events.push(...s.events));
    assert.equal(heldChain(sim, sim.player), null);
    assert.ok(!events.some((e) => e.startsWith('chain-fired')));
    // A fresh press throws again.
    run(sim, [
      [INPUT_NONE, 20],
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 1],
    ]);
    assert.ok(heldChain(sim, sim.player), 'a fresh press throws');
    void start;
  });

  void it('a shorter hold cancels, and the next press counts from 1', () => {
    const sim = play(lab(), [...TIE, ...AWAY]);
    run(sim, [...hold(QUICK_RELEASE_TICKS - 5), [INPUT_NONE, 1]]);
    assert.equal(status(sim), 'tied');
    assert.equal(recallProgress(sim, sim.player), null);
    run(sim, [...hold(QUICK_RELEASE_TICKS - 5), [INPUT_NONE, 1]]);
    assert.equal(status(sim), 'tied', 'two short holds never add up');
    run(sim, [...hold(QUICK_RELEASE_TICKS), [INPUT_NONE, 1]]);
    assert.equal(status(sim), 'ready');
  });

  void it('a tap stays a dry tap (nothing happens)', () => {
    const events: string[] = [];
    const sim = play(
      lab(),
      [...TIE, ...AWAY, [INPUT_CHAIN, 4], [INPUT_NONE, 30]],
      (s) => events.push(...s.events)
    );
    assert.equal(status(sim), 'tied');
    assert.ok(events.some((e) => e.startsWith('chain-dry:-1')));
  });

  void it('works while walking (the waypoint form)', () => {
    const sim = play(lab(), [
      ...TIE,
      ...AWAY,
      ...hold(QUICK_RELEASE_TICKS, INPUT_RIGHT),
    ]);
    assert.equal(status(sim), 'ready');
  });
});

void describe('Quick-Release · no clash with taps and unties', () => {
  void it('a press at your own knot unties it there (no recall)', () => {
    const events: string[] = [];
    // Tied, then press right away (the knot is 14 px from the hand).
    const sim = play(lab(), [...TIE, ...hold(45), [INPUT_NONE, 1]], (s) =>
      events.push(...s.events)
    );
    assert.equal(status(sim), 'ready');
    assert.ok(events.some((e) => e.startsWith('chain-untied:-1:-1')));
    assert.ok(!events.some((e) => e.startsWith('chain-recalled')));
  });

  void it("a press at an echo's knot unties that one; yours stays tied", () => {
    // The echo ties the crate at the post and leaves its recording there.
    const rec = play(lab(), [...TIE, [INPUT_NONE, 4]]);
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    // The runner ties a second crate at a second post (left of it), walks
    // back to the echo's knot and holds CHAIN there.
    const level = lab({
      crates: [
        { id: 'c', x: 800, y: 460, size: 40 },
        { id: 'c2', x: 100, y: 460, size: 40 },
      ],
      posts: [
        { id: 'p', x: 600, y: 500 },
        { id: 'p2', x: 300, y: 500 },
      ],
    });
    const sim = createInitialSimulation(level, [ghost]);
    const events: string[] = [];
    run(sim, [
      [INPUT_LEFT, 77],
      [INPUT_NONE, 2],
    ]);
    const hx = sim.player.x + 14;
    assert.ok(Math.abs(hx - 300) < 16, `at the second post (hand ${hx})`);
    run(sim, TIE);
    assert.equal(status(sim), 'tied');
    run(sim, [
      [INPUT_RIGHT, 73],
      [INPUT_NONE, 2],
    ]);
    const hx2 = sim.player.x + 14;
    assert.ok(Math.abs(hx2 - 600) < 24, `at the echo's knot (hand ${hx2})`);
    run(sim, [...hold(45), [INPUT_NONE, 1]], (s) => events.push(...s.events));
    assert.ok(events.some((e) => e.startsWith('chain-untied:0:-1')));
    assert.ok(!events.some((e) => e.startsWith('chain-recalled')));
    assert.equal(status(sim), 'tied', 'your own tie is untouched');
    assert.equal(chainOwner(sim, sim.ghosts[0]!)?.status, 'ready');
  });

  void it('holding an attached chain still reels (no recall)', () => {
    const events: string[] = [];
    const sim = play(
      lab({ posts: [] }),
      [[INPUT_CHAIN, 1], [INPUT_NONE, 20], ...hold(45)],
      (s) => events.push(...s.events)
    );
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
    assert.ok(!events.some((e) => e.startsWith('chain-recalled')));
    // The crate came in.
    const c = sim.crates.find((x) => x.id === 'c')!;
    assert.ok(c.x < 760, `reeled (crate x ${c.x})`);
  });
});

void describe('Quick-Release · binds', () => {
  void it('recalls a bind from anywhere: both ends go free', () => {
    // Hook the crate (186 px), turn round and bind it to the ring behind.
    const level = lab({ posts: [], rings: [{ id: 'r', x: 500, y: 481 }] });
    const events: string[] = [];
    const sim = play(
      level,
      [
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 20],
        [INPUT_LEFT, 1],
        [INPUT_NONE, 1],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 40],
      ],
      (s) => events.push(...s.events)
    );
    const b = sim.chain?.chains.find((c) => isBind(c));
    assert.ok(
      b,
      `bound (${events.filter((e) => e.includes('bind')).join(' ')})`
    );
    assert.equal(status(sim), 'tied');
    run(sim, AWAY);
    run(sim, hold(QUICK_RELEASE_TICKS), (s) => events.push(...s.events));
    assert.ok(events.some((e) => e.startsWith('chain-recalled:-1')));
    assert.equal(status(sim), 'ready');
    assert.equal(
      sim.chain?.chains.find((c) => isBind(c)),
      undefined,
      'no bind left'
    );
  });
});

void describe('Quick-Release · echoes', () => {
  void it('an echo recalls exactly as it did when recorded', () => {
    const steps: Steps = [...TIE, ...AWAY, ...hold(QUICK_RELEASE_TICKS)];
    let recTick = -1;
    const rec = play(lab(), steps, (s) => {
      if (s.events.some((e) => e.startsWith('chain-recalled:-1'))) {
        recTick = s.tick;
      }
    });
    assert.ok(recTick > 0);
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const sim = createInitialSimulation(lab(), [ghost]);
    let ghostTick = -1;
    run(sim, [[INPUT_NONE, rec.tick + 30]], (s) => {
      if (s.events.some((e) => e.startsWith('chain-recalled:0'))) {
        ghostTick = s.tick;
      }
    });
    assert.equal(ghostTick, recTick);
    assert.equal(chainOwner(sim, sim.ghosts[0]!)?.status, 'ready');
    assert.equal(tiedChain(sim), undefined);
  });

  void it('the recall waypoint drives a scripted solution', () => {
    const level = lab({ posts: [{ id: 'p', x: 600, y: 500 }] });
    const sol = solveLevelWithScript(
      level,
      {
        clones: [],
        finalPlayer: [
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'tie' },
          { kind: 'runTo', x: 330 },
          { kind: 'chain', action: 'recall', dir: -1 },
          { kind: 'wait', ticks: 5 },
        ],
      },
      0
    );
    void sol;
    const sim = createInitialSimulation(level, []);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(status(sim), 'ready');
    assert.equal(tiedChain(sim), undefined);
  });
});

/**
 * Stage 128 (Broken Span), the first chamber with Quick-Release in its kit
 * (it needs none): the scripted solution, the pillar-shelf gold, and the
 * S2 gap that must stay shut to a lone runner.
 */
type Segment = NonNullable<LevelSolutionScript['segments']>[number];
const SEG_A = STAGE_128_SOLUTION.segments![0]!;
const solveSeg = (seg: Segment, segment: number) => {
  const sol = solveLevelWithScript(
    STAGE_128,
    { clones: seg.clones, finalPlayer: seg.finalPlayer },
    segment
  );
  const v = verifyRun(STAGE_128, sol.ghostRuns, sol.winningInputs, {
    segment,
  });
  return { sol, v };
};
/** Echo 2 of segment A, idling `wait` ticks at the pier before its shot. */
const lateEcho2 = (wait: number): WaypointAction[] => [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'runTo', x: 745 },
  { kind: 'wait', ticks: wait },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'runTo', x: 1080 },
];
/** You: over echo 1, across S1, off the pillar onto the shelf and back. */
const SHELF_RUN: WaypointAction[] = [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'runTo', x: 1196, maxTicks: 400 },
  { kind: 'wait', ticks: 4 },
  { kind: 'face', dir: -1 },
  { kind: 'jumpTo', x: 1130 },
  { kind: 'runTo', x: 1130 },
  { kind: 'waitForSwitch', switchId: 'K2' },
  { kind: 'runTo', x: 1545 },
  { kind: 'jumpTo', x: 1780 },
  { kind: 'runTo', x: 1860 },
];

void describe('Stage 128 · Broken Span', () => {
  void it('has Quick-Release in its kit', () => {
    assert.equal(levelUsesQuickRelease(STAGE_128), true);
  });

  void it('the scripted solution clears both segments, gold untouched', () => {
    STAGE_128_SOLUTION.segments!.forEach((seg, i) => {
      const { v } = solveSeg(seg, i);
      assert.equal(v.escaped, true, `segment ${i}: ${v.failReason}`);
      assert.ok(!v.goldFragmentCollected, `segment ${i} took no gold`);
    });
  });

  void it('the shelf gold: echo 2 arrives late, you drop, take it, climb back', () => {
    const { v } = solveSeg(
      {
        clones: [SEG_A.clones[0]!, { actions: lateEcho2(75) }],
        finalPlayer: SHELF_RUN,
      },
      0
    );
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('on the main timing S2 already covers the shelf (no gold)', () => {
    const { sol, v } = solveSeg(
      { clones: SEG_A.clones, finalPlayer: SHELF_RUN },
      0
    );
    assert.equal(v.escaped, true, v.failReason);
    assert.ok(!v.goldFragmentCollected);
    void sol;
  });

  void it('one echo on K1 leaves S2 shut: no jump from the pillar or shelf', () => {
    const pre = solveLevelWithScript(
      STAGE_128,
      {
        clones: [SEG_A.clones[0]!],
        finalPlayer: [
          { kind: 'runTo', x: 560 },
          { kind: 'jumpTo', x: 720 },
          { kind: 'runTo', x: 900, maxTicks: 400 },
        ],
      },
      0
    );
    const base = (): SimulationState => {
      const sim = createInitialSimulation(
        STAGE_128,
        pre.ghostRuns,
        'hooded-runner',
        { segment: 0 }
      );
      for (const inp of pre.winningInputs) stepSimulation(sim, inp);
      return sim;
    };
    const onFarA = (sim: SimulationState): boolean =>
      sim.status === 'running' &&
      sim.player.onGround &&
      sim.player.x + 14 > 1440 &&
      sim.player.x + 14 < 1560;
    // A running jump off the pillar, Jump pressed on any tick.
    for (let t = 0; t < 90; t += 1) {
      for (const h of [1, 10, 25]) {
        const sim = base();
        for (let k = 0; k < 200 && sim.status === 'running'; k += 1) {
          const jump = k >= t && k < t + h ? INPUT_JUMP : 0;
          stepSimulation(sim, INPUT_RIGHT | jump);
          assert.ok(!onFarA(sim), `pillar jump t=${t} h=${h}`);
        }
      }
    }
    // From the shelf (S2 folded), with a run-up of any length.
    const shelf = base();
    const onShelf = (sim: SimulationState): boolean =>
      sim.player.onGround && sim.player.y + 38 === 500;
    for (let k = 0; k < 200 && !onShelf(shelf); k += 1) {
      stepSimulation(shelf, shelf.player.x + 14 < 1196 ? INPUT_RIGHT : 0);
    }
    run(shelf, [[INPUT_NONE, 10]]);
    assert.equal(shelf.player.y + 38, 500, 'on the shelf');
    const at = shelf.tick;
    for (let back = 0; back < 20; back += 1) {
      for (let t = 0; t < 30; t += 1) {
        const sim = base();
        while (sim.tick < at) {
          stepSimulation(sim, sim.player.x + 14 < 1196 ? INPUT_RIGHT : 0);
        }
        run(sim, [[INPUT_LEFT, back]]);
        for (let k = 0; k < 150 && sim.status === 'running'; k += 1) {
          const jump = k >= t && k < t + 25 ? INPUT_JUMP : 0;
          stepSimulation(sim, INPUT_RIGHT | jump);
          assert.ok(!onFarA(sim), `shelf jump back=${back} t=${t}`);
        }
      }
    }
  });
});
