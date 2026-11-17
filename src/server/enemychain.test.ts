import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_NONE,
  type InputBitmask,
} from '../shared/api';
import {
  CHAIN_REFORGE_TICKS,
  CHAIN_TAP_TICKS,
  chainOwner,
  type ChainState,
} from '../shared/chain';
import {
  ESCAPE_TICKS,
  SENTINEL_STOP_LENGTH,
  enemyEscapeTicks,
  sentinelCollar,
} from '../shared/enemyChain';
import type {
  LevelDef,
  PlatformDef,
  SentinelDef,
  SwitchDef,
} from '../shared/levels';
import { MITE_COLLAR } from '../shared/mites';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * Medium enemies on the Gaol Chain (`enemyChain.ts`): sentinels as chain
 * targets, stun-then-reel, dragging them off ledges, tethers and escape
 * timers, plate weight, and Light mites reeled into spikes.
 */

const stone = (id: string, x: number, y: number, width: number, h = 40) =>
  ({
    id,
    x,
    y,
    width,
    height: h,
    style: 'stone',
  }) as const satisfies PlatformDef;

/** A test chamber with Chain I and a bow: spawn's hand at (x + 14, 481). */
const lab = (patch: Partial<LevelDef> = {}, spawnX = 100): LevelDef => ({
  id: 'enemy-chain-lab',
  dayLabel: 'Lab',
  title: 'Enemy Chain Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: spawnX, y: 462 },
  platforms: [stone('floor', 0, 500, 960)],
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
  quiver: { stun: 4, resonance: 0 },
  ...patch,
});

/** A still sentinel standing on the floor at x (its centre at y 478). */
const sentinel = (
  x: number,
  patch: Partial<SentinelDef> = {}
): SentinelDef => ({
  id: 's',
  x,
  y: 478,
  minX: x - 40,
  maxX: x + 200,
  speed: 0,
  radius: 22,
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

const chainOf = (sim: SimulationState): ChainState | undefined =>
  sim.chain?.chains.find((c) => c.owner === -1 && c.phase !== 'retract');

const THROW: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];
const reel = (n: number): Steps => [
  [INPUT_CHAIN, CHAIN_TAP_TICKS + n],
  [INPUT_NONE, 1],
];
/** A level Stun Arrow, and time for it to land. */
const SHOOT: Steps = [
  [INPUT_FIRE, 1],
  [INPUT_NONE, 30],
];

void describe('Enemy chain · sentinels are Medium', () => {
  void it('hooks a sentinel anywhere on its body and bites its collar ring', () => {
    const sim = play(lab({ sentinels: [sentinel(280)] }), THROW);
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'attached');
    assert.deepEqual(c.target, { kind: 'sentinel', id: 's', ox: 0, oy: 0 });
    assert.deepEqual({ x: c.x, y: c.y }, sentinelCollar(sim.sentinels[0]!));
  });

  void it('awake it is Medium: Chain I is hauled toward it, it stays put', () => {
    const events: string[] = [];
    const sim = play(
      lab({ sentinels: [sentinel(280)] }),
      [...THROW, ...reel(20)],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('chain-heavy:-1:sentinel:s'));
    assert.equal(sim.sentinels[0]!.x, 280, 'not dragged');
    assert.ok(sim.player.x > 100 + 60, `hauled to ${sim.player.x}`);
  });

  void it('stun-then-reel: asleep it is Light and slides to you along its lane', () => {
    const sim = play(lab({ sentinels: [sentinel(280)] }), [
      ...SHOOT,
      ...THROW,
      ...reel(60),
    ]);
    const sen = sim.sentinels[0]!;
    assert.ok(sen.stunTicks > 0, 'still asleep');
    assert.equal(sen.y, 478, 'dragged across, never lifted');
    assert.ok(Math.abs(sim.player.x - 100) < 0.5, 'the reeler stays put');
    const d = Math.hypot(sen.x - 114, sentinelCollar(sen).y - 481);
    assert.ok(Math.abs(d - SENTINEL_STOP_LENGTH) < 1, `stops ${d} px off`);
    assert.ok(sen.minX <= sen.x, 'its patrol band stretched to where it lies');
  });

  void it('if the stun runs out mid-reel it is Medium again and hauls you', () => {
    const events: string[] = [];
    const sim = play(
      lab({ sentinels: [sentinel(330, { minX: 100 })] }, 150),
      [...SHOOT, [INPUT_NONE, 80], ...THROW, ...reel(40)],
      (s) => events.push(...s.events)
    );
    const woke = events.indexOf('sentinel-woke:s');
    const heavy = events.indexOf('chain-heavy:-1:sentinel:s');
    assert.ok(woke >= 0 && heavy > woke, 'goes heavy once it wakes');
    assert.ok(sim.player.x > 150, 'hauled toward it');
  });
});

void describe('Enemy chain · off ledges and into traps', () => {
  /** Floor to x 200, a pit 200–300, then the sentinel's floor. */
  const pit = (spikes = false): Partial<LevelDef> => ({
    platforms: [
      stone('left', 0, 500, 200),
      stone('right', 300, 500, 660),
      ...(spikes ? [stone('pit-floor', 200, 530, 100, 10)] : []),
    ],
    spikes: spikes
      ? [{ id: 'sp', x: 200, y: 530, width: 100, orientation: 'up' }]
      : [],
    sentinels: [sentinel(330, { minX: 310, maxX: 600 })],
  });

  void it('a sentinel reeled off its floor falls (the hook lets go) and is gone', () => {
    const events: string[] = [];
    const sim = play(
      lab(pit(), 150),
      [...SHOOT, ...THROW, ...reel(30), [INPUT_NONE, 90]],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('sentinel-fell:s'));
    assert.ok(events.includes('sentinel-lost:s'));
    const sen = sim.sentinels[0]!;
    assert.equal(sen.chained?.gone, true);
    assert.equal(chainOf(sim), undefined, 'the chain came home');
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    assert.equal(sim.status, 'running');
  });

  void it('a stunned sentinel dropped onto spikes is destroyed', () => {
    const events: string[] = [];
    play(
      lab(pit(true), 150),
      [...SHOOT, ...THROW, ...reel(30), [INPUT_NONE, 60]],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('sentinel-destroyed:s:spikes'));
  });

  void it('a mite reeled over a spike trench travels the chain line, and dies when let go', () => {
    const level = lab(
      {
        ...pit(true),
        sentinels: [],
        mites: [{ id: 'm', x: 340, y: 500, dir: 1 }],
      },
      150
    );
    const sim = createInitialSimulation(level, []);
    run(sim, [...THROW, ...reel(26)]);
    const m = sim.mites[0]!;
    assert.ok(m.x > 200 && m.x < 300, `over the trench at ${m.x}`);
    assert.ok(Math.abs(m.y - MITE_COLLAR - 481) < 3, 'level with the hand');
    const events: string[] = [];
    run(sim, [...TAP, [INPUT_NONE, 30]], (s) => events.push(...s.events));
    assert.ok(events.includes('mite-destroyed:m:spikes'));
    assert.equal(sim.mites.length, 0);
  });

  void it('a mite walking its own patrol over a spike strip is unharmed', () => {
    const sim = play(
      lab({
        chain: undefined,
        spikes: [{ id: 'sp', x: 300, y: 500, width: 200, orientation: 'up' }],
        mites: [{ id: 'm', x: 260, y: 500, dir: 1 }],
      }),
      [[INPUT_NONE, 200]]
    );
    assert.equal(sim.mites.length, 1);
    assert.ok(sim.mites[0]!.x > 400, 'walked across');
  });
});

void describe('Enemy chain · tethers and escape timers', () => {
  const tetherLab = (): LevelDef =>
    lab({
      sentinels: [sentinel(280, { minX: 260, maxX: 700, speed: 60 })],
      posts: [{ id: 'p', x: 120, y: 500 }],
    });

  void it('a tied sentinel keeps patrolling but strains at L; it spins free after 5 s', () => {
    const sim = createInitialSimulation(tetherLab(), []);
    run(sim, [...THROW, ...TAP]);
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'tied');
    const L = c.length;
    const events: string[] = [];
    let strainX = 0;
    run(sim, [[INPUT_NONE, 200]], (s) => {
      events.push(...s.events);
      if (s.sentinels[0]!.chained?.straining) strainX = s.sentinels[0]!.x;
    });
    assert.ok(strainX > 0, 'it strained at the chain');
    const col = sentinelCollar(sim.sentinels[0]!);
    assert.ok(Math.hypot(col.x - 120, col.y - 481) <= L + 1e-6);
    // 5 s after the tie it spins free: the tie breaks and the chain reforges.
    const tiedFor = sim.chain!.chains.find(
      (x) => x.phase === 'tied'
    )!.chewTicks;
    run(sim, [[INPUT_NONE, ESCAPE_TICKS.sentinel - tiedFor]], (s) =>
      events.push(...s.events)
    );
    assert.ok(events.includes('sentinel-spun-free:s'));
    assert.ok(events.some((e) => e.endsWith(':chew')));
    assert.equal(chainOwner(sim, sim.player)?.status, 'broken');
    run(sim, [[INPUT_NONE, CHAIN_REFORGE_TICKS]]);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    assert.ok(sim.sentinels[0]!.x > strainX + 20, 'patrols on');
  });

  void it('escape times: mites chew 6 s, sentinels spin 5 s, hounds gnaw 4 s', () => {
    const sim = createInitialSimulation(
      lab({
        sentinels: [
          sentinel(400),
          sentinel(600, { id: 'h', look: 'gear-hound' }),
        ],
      }),
      []
    );
    const t = (kind: 'mite' | 'sentinel', id: string) =>
      enemyEscapeTicks(sim, { kind, id, ox: 0, oy: 0 });
    assert.equal(t('mite', 'm'), 360);
    assert.equal(t('sentinel', 's'), 300);
    assert.equal(t('sentinel', 'h'), 240);
    assert.equal(
      enemyEscapeTicks(sim, { kind: 'post', id: 'p', ox: 0, oy: 0 }),
      Infinity
    );
  });
});

void describe('Enemy chain · plate weight', () => {
  const plate = (patch: Partial<SwitchDef> = {}): SwitchDef => ({
    id: 'pl',
    x: 260,
    y: 500,
    width: 80,
    color: 'amber',
    label: '',
    wirePoints: [],
    ...patch,
  });

  void it('a sentinel weighs a plate only asleep or tethered, never on an enemy-proof plate', () => {
    const awake = play(
      lab({ sentinels: [sentinel(300)], switches: [plate()] }),
      [[INPUT_NONE, 5]]
    );
    assert.equal(awake.activeSwitches.pl, false);
    const asleep = play(
      lab({ sentinels: [sentinel(300)], switches: [plate()] }),
      SHOOT
    );
    assert.equal(asleep.activeSwitches.pl, true);
    const proof = play(
      lab({
        sentinels: [sentinel(300)],
        switches: [plate({ enemyWeight: 'none' })],
      }),
      SHOOT
    );
    assert.equal(proof.activeSwitches.pl, false);
    const tied = play(
      lab({
        sentinels: [sentinel(240)],
        switches: [plate({ x: 200 })],
        posts: [{ id: 'p', x: 120, y: 500 }],
      }),
      [...THROW, ...TAP, [INPUT_NONE, 5]]
    );
    assert.equal(tied.sentinels[0]!.stunTicks, 0, 'awake');
    assert.equal(tied.activeSwitches.pl, true, 'tethered on it');
  });

  void it("a 'restrained' plate ignores a patrolling mite but counts a stunned one", () => {
    const walk = (enemyWeight?: 'restrained') => {
      let held = false;
      play(
        lab({
          chain: undefined,
          mites: [{ id: 'm', x: 200, y: 500, dir: 1 }],
          switches: [plate(enemyWeight ? { enemyWeight } : {})],
        }),
        [[INPUT_NONE, 120]],
        (s) => {
          held ||= Boolean(s.activeSwitches.pl);
        }
      );
      return held;
    };
    assert.equal(walk(), true, 'by default a walking mite weighs it');
    assert.equal(walk('restrained'), false);
    // Shot while on the plate, it lies there and holds it.
    const sim = play(
      lab({
        chain: undefined,
        mites: [{ id: 'm', x: 290, y: 500, dir: -1 }],
        switches: [plate({ enemyWeight: 'restrained' })],
      }),
      [[INPUT_NONE, 1], ...SHOOT]
    );
    assert.equal(sim.mites[0]!.mode, 'stunned');
    assert.equal(sim.activeSwitches.pl, true);
  });
});

void describe('Enemy chain · scripted waypoints', () => {
  void it('waitForSentinel waits for x and heading, sleep, and gone', () => {
    const level = lab(
      {
        platforms: [stone('left', 0, 500, 200), stone('right', 300, 500, 660)],
        sentinels: [sentinel(500, { minX: 310, maxX: 600, speed: 80 })],
      },
      150
    );
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'waitForSentinel', sentinelId: 's', x: 380, dir: -1 },
        { kind: 'fire' },
        { kind: 'waitForSentinel', sentinelId: 's', asleep: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'waitForSentinel', sentinelId: 's', gone: true },
        { kind: 'wait', ticks: 5 },
      ],
    });
    const sim = createInitialSimulation(level, []);
    run(
      sim,
      sol.winningInputs.map((i): [InputBitmask, number] => [i, 1])
    );
    const ch = sim.sentinels[0]!.chained;
    assert.equal(Boolean(ch?.falling || ch?.gone), true);
  });
});
