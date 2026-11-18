import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { stunBat } from '../shared/bats';
import {
  BELL_RADIUS,
  BELL_STUN_TICKS,
  bellBox,
  sanctumBell,
} from '../shared/bells';
import { STAGE_096, STAGE_096_SOLUTION } from '../shared/chambers/stage096';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import { GLASS_REGROW_TICKS } from '../shared/glass';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 420,
  width: 960,
  height: 120,
  style: 'stone',
};

/** A floor at y 420; bell B hangs at (480, 320), its mouth 38 px over your head. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'bell-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 466, y: 382 },
  platforms: [FLOOR],
  bells: [sanctumBell('B', 480, 320)],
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

type Steps = Array<[InputBitmask, number]>;

/** Plays steps; returns the sim and every event as `tick:event`. */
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
      for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    }
  }
  return { sim, events };
};

const only = (events: string[], prefix: string): string[] =>
  events.filter((e) => e.split(':')[1] === prefix);

const pane = (id: string, x: number, y: number, w = 20, h = 120) =>
  ({ id, x, y, width: w, height: h, style: 'glass' }) as PlatformDef;

/** A full jump straight up (and back down). */
const JUMP: Steps = [
  [INPUT_JUMP, 18],
  [INPUT_NONE, 60],
];

void describe('Sanctum bells · strikers', () => {
  void it('sanctumBell fills a small bell with a 160 px pulse', () => {
    const b = sanctumBell('B', 480, 320);
    assert.equal(b.radius, BELL_RADIUS);
    assert.equal(b.size, 'small');
    assert.deepEqual(bellBox(b), { x: 460, y: 296, w: 40, h: 48 });
    const big = sanctumBell('S', 960, 300, { size: 'large', failOnRing: true });
    assert.deepEqual(bellBox(big), { x: 920, y: 252, w: 80, h: 96 });
    assert.equal(big.failOnRing, true);
  });

  void it('a jump up into a bell rings it once per entry', () => {
    const { events } = play(lab(), [...JUMP, ...JUMP]);
    const rings = only(events, 'bell-pulse');
    assert.equal(rings.length, 2, rings.join(' '));
    assert.match(rings[0]!, /^\d+:bell-pulse:B:160:runner$/);
  });

  void it('walking or falling into a bell, or a legacy chime, never rings', () => {
    // A ledge at the bell's height: you walk through it and drop off.
    const ledgeLab = lab({
      spawn: { x: 340, y: 302 },
      platforms: [
        FLOOR,
        { id: 'ledge', x: 300, y: 340, width: 170, height: 20, style: 'stone' },
      ],
    });
    const walked = play(ledgeLab, [
      [INPUT_RIGHT, 60],
      [INPUT_NONE, 30],
    ]);
    assert.ok(walked.sim.player.x > 500, 'You walked through the bell');
    assert.deepEqual(only(walked.events, 'bell-ring'), []);
    // A bell without a size is the stage 150 chime: arrows only.
    const legacy = lab({ bells: [{ id: 'B', x: 480, y: 320, radius: 160 }] });
    assert.deepEqual(only(play(legacy, JUMP).events, 'bell-ring'), []);
  });

  void it('an arrow rings it, and a Resonance arrow doubles the pulse', () => {
    const arrowLab = lab({
      spawn: { x: 300, y: 382 },
      bells: [sanctumBell('B', 600, 400)],
      quiver: { stun: 1, resonance: 1 },
      // 230 px from the bell: only a 320 px pulse reaches it.
      platforms: [FLOOR, pane('far', 830, 300)],
    });
    const stun = play(arrowLab, [
      [INPUT_RIGHT, 1],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 60],
    ]);
    assert.equal(only(stun.events, 'bell-pulse').length, 1);
    assert.match(only(stun.events, 'bell-pulse')[0]!, /:B:160:arrow$/);
    assert.equal(stun.sim.glass.far!.phase, 'intact');
    const res = play(arrowLab, [
      [INPUT_RIGHT, 1],
      [INPUT_SWAP, 1],
      [INPUT_NONE, 1],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 60],
    ]);
    assert.match(only(res.events, 'bell-pulse')[0]!, /:B:320:resonance$/);
    assert.equal(res.sim.glass.far!.phase, 'broken');
  });

  void it('a chain hooked to its crown ring rings it once per reel', () => {
    // You stand on a deck (hand at y 281), level with the crown ring.
    const chainLab = lab({
      spawn: { x: 286, y: 262 },
      platforms: [
        FLOOR,
        { id: 'deck', x: 0, y: 300, width: 400, height: 20, style: 'stone' },
      ],
      bells: [sanctumBell('B', 560, 305)],
      chain: { tier: 2, ratchet: true },
    });
    const reel: Steps = [
      [INPUT_CHAIN, CHAIN_TAP_TICKS + 6],
      [INPUT_NONE, 4],
    ];
    const { events } = play(chainLab, [
      [INPUT_RIGHT, 1],
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 20],
      ...reel,
      ...reel,
    ]);
    assert.equal(only(events, 'chain-hooked').length, 1);
    assert.ok(events.some((e) => e.endsWith('chain-hooked:-1:bell:B')));
    const rings = only(events, 'bell-pulse');
    assert.equal(rings.length, 2, rings.join(' '));
    assert.match(rings[0]!, /:B:160:chain$/);
  });

  void it('a chime bat rings a bell each pass and is immune to its own ring', () => {
    const batLab = lab({
      spawn: { x: 80, y: 382 },
      bells: [sanctumBell('B', 500, 300)],
      bats: [
        { id: 'A', minX: 300, maxX: 700, y: 300, startX: 300 },
        // Another bat hovering 70 px off the bell.
        { id: 'C', minX: 540, maxX: 560, y: 360, startX: 540 },
      ],
    });
    const { sim, events } = play(batLab, [[INPUT_NONE, 520]]);
    // Path ticks 100 (out), 300 (back), 500 (out again).
    assert.deepEqual(only(events, 'bell-pulse'), [
      '100:bell-pulse:B:160:bat-A',
      '300:bell-pulse:B:160:bat-A',
      '500:bell-pulse:B:160:bat-A',
    ]);
    assert.ok(!events.some((e) => e.endsWith('bat-stunned:A')));
    assert.ok(events.includes('100:bat-stunned:C'));
    assert.ok(sim.bats.find((b) => b.id === 'A')?.mode === 'fly');
  });
});

void describe('Sanctum bells · the pulse', () => {
  void it('stuns mites and sentinels inside it for 1.5 s', () => {
    const stunLab = lab({
      mites: [{ id: 'm', x: 560, y: 420, dir: 1 }],
      sentinels: [
        { id: 's', x: 400, y: 400, minX: 400, maxX: 400, speed: 0, radius: 16 },
      ],
    });
    const { events } = play(stunLab, [...JUMP, [INPUT_NONE, 70]]);
    const ring = Number(only(events, 'bell-ring')[0]!.split(':')[0]);
    assert.ok(events.includes(`${ring}:mite-stunned:m`));
    assert.ok(events.includes(`${ring}:sentinel-stunned:s`));
    // 1.5 s (a sentinel counts down on the ring's own tick).
    assert.ok(events.includes(`${ring + BELL_STUN_TICKS}:mite-woke:m`));
    assert.ok(events.includes(`${ring + BELL_STUN_TICKS - 1}:sentinel-woke:s`));
  });

  void it('breaks glass it touches; the pane regrows 360 ticks later', () => {
    const glassLab = lab({
      // 120 px off (inside) and 220 px off (outside).
      platforms: [FLOOR, pane('near', 600, 300), pane('far', 700, 300)],
    });
    const { sim, events } = play(glassLab, [...JUMP, [INPUT_NONE, 340]]);
    const ring = Number(only(events, 'bell-ring')[0]!.split(':')[0]);
    assert.ok(events.includes(`${ring}:glass-break:near`));
    assert.ok(
      events.includes(`${ring + GLASS_REGROW_TICKS}:glass-regrow:near`)
    );
    assert.ok(!events.some((e) => e.endsWith('glass-break:far')));
    assert.equal(sim.glass.near!.phase, 'intact');
  });

  void it('a glass case keeps its gold until a ring breaks it', () => {
    const caseLab = (spawnX: number): LevelDef =>
      lab({
        spawn: { x: spawnX, y: spawnX > 560 ? 342 : 382 },
        platforms: [
          FLOOR,
          { ...pane('case', 600, 380, 40, 40), contains: 'gold' },
        ],
        goldFragment: { x: 620, y: 398, radius: 60 },
      });
    // Standing on the case: weight never cracks it, the gold stays locked.
    const stood = play(caseLab(606), [[INPUT_NONE, 300]]);
    assert.equal(stood.sim.glass.case!.phase, 'intact');
    assert.equal(stood.sim.goldFragmentCollected, false);
    // Ring the bell (134 px away): the case breaks and you take the gold.
    const rung = play(caseLab(466), [...JUMP, [INPUT_RIGHT, 40]]);
    assert.ok(rung.events.some((e) => e.endsWith('glass-break:case')));
    assert.equal(rung.sim.goldFragmentCollected, true);
  });

  void it('a failOnRing bell fails the attempt', () => {
    const silent = lab({
      bells: [sanctumBell('B', 480, 320, { failOnRing: true })],
    });
    const { sim } = play(silent, JUMP);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'bell');
  });
});

void describe('Stage 96 · Ringing Tones', () => {
  const solved = solveLevelWithScript(STAGE_096, STAGE_096_SOLUTION);

  void it('escapes with one echo and verifies like the server', () => {
    assert.ok(solved.escaped, solved.failReason);
    const v = verifyRun(STAGE_096, solved.ghostRuns, solved.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.equal(v.goldFragmentCollected ?? false, false, 'gold is a secret');
    assert.equal(solved.ghostRuns.length, 1);
  });

  void it('bat-2’s first stroke wakes echo 1 and opens its door at once', () => {
    const { events } = play(
      STAGE_096,
      solved.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      solved.ghostRuns
    );
    const frozen = events.find((e) => e.includes('clone-fractured:0:stall'));
    assert.ok(frozen, 'echo 1 froze at the door');
    assert.ok(Number(frozen.split(':')[0]) < 410);
    for (const e of [
      'bell-pulse:B3:160:bat-bat-2',
      'glass-break:rt-gw2',
      'clone-purified:0',
    ]) {
      assert.ok(events.includes(`410:${e}`), e);
    }
    // You silence the bat with its own bell.
    assert.ok(
      events.some((e) => /^\d+:bell-pulse:B3:160:runner$/.test(e)) &&
        events.some((e) => e.endsWith('bat-stunned:bat-2'))
    );
  });

  void it('silencing bat-2 before its stroke leaves echo 1 frozen and PX empty', () => {
    const sim = createInitialSimulation(STAGE_096, solved.ghostRuns);
    for (let t = 0; t < 700; t += 1) {
      if (sim.tick === 380) {
        const bat = sim.bats.find((b) => b.id === 'bat-2')!;
        stunBat(bat, sim.tick, sim.events);
      }
      stepSimulation(sim, INPUT_NONE);
    }
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    assert.equal(Boolean(sim.activeSwitches['rt-px']), false);
  });

  void it('the gold: a Resonance Arrow into B2 breaks the case', () => {
    const secret = solveLevelWithScript(STAGE_096, {
      clones: STAGE_096_SOLUTION.clones,
      finalPlayer: [
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 425 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'resonance' },
        { kind: 'runTo', x: 520 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'runTo', x: 1040 },
        { kind: 'jumpTo', x: 1170 },
        { kind: 'runTo', x: 1232 },
        { kind: 'waitUntil', tick: 465 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 1172 },
        { kind: 'jumpTo', x: 1320 },
        { kind: 'runTo', x: 1800, maxTicks: 300 },
      ],
    });
    assert.ok(secret.escaped, secret.failReason);
    const v = verifyRun(STAGE_096, secret.ghostRuns, secret.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.equal(v.goldFragmentCollected, true);
  });
});
