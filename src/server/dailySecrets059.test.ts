import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_059, DAILY_059_SOLUTION } from '../shared/chambers/daily059';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-059 · Two Arrows, Three Ropes places no gold or other secret. These
 * checks pin the count (six arrows, one per job, and the hot chain for the
 * seventh) and keep the ways around it closed: dodging a bat, leashing one
 * on a chain, baiting a swoop with an echo, one arrow through two ropes,
 * cutting rope 2 from platform A, and burning rope 3 with a held chain.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const run = (
  level: LevelDef,
  part: Part
): { sim: SimulationState; at: Record<string, number>; verified: boolean } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified };
};

/** The chamber with you standing at centre x on the y 420 floors. */
const standAt = (level: LevelDef, x: number): LevelDef => ({
  ...level,
  spawn: { x: x - 14, y: 382 },
});

const without = (level: LevelDef, id: string): LevelDef => ({
  ...level,
  platforms: level.platforms.filter((p) => p.id !== id),
});

/** The doc's bats: plain sine flyers that a hook can catch. */
const docBats = (level: LevelDef): LevelDef => ({
  ...level,
  bats: (level.bats ?? []).map(({ swoop: _s, hookProof: _h, ...b }) => b),
});

/** Raw inputs, a few ticks at a time. */
const play = (
  level: LevelDef,
  steps: Array<[InputBitmask, number]>
): Record<string, number> => {
  const sim = createInitialSimulation(level, []);
  const at: Record<string, number> = {};
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) at[e] ??= sim.tick;
    }
  }
  return at;
};

/** Jump straight up and loose a level arrow east `k` ticks in. */
const jumpShot = (k: number): Array<[InputBitmask, number]> => [
  [INPUT_RIGHT, 1],
  [INPUT_JUMP, k],
  [INPUT_JUMP | INPUT_FIRE, 1],
  [INPUT_JUMP, 30],
  [INPUT_NONE, 90],
];

/** Every delay `k` of a level jump-shot that cut both ropes. */
const doubleCuts = (level: LevelDef): number[] => {
  const both: number[] = [];
  for (let k = 0; k <= 45; k += 1) {
    const at = play(level, jumpShot(k));
    if (at['crate-cut:w2'] && at['crate-cut:w3']) both.push(k);
  }
  return both;
};

const [ECHO_1] = DAILY_059_SOLUTION.clones;

void describe('Daily 59 · Two Arrows, Three Ropes', () => {
  void it('spends six arrows on six jobs and burns the seventh rope', () => {
    const { sim, at, verified } = run(DAILY_059, DAILY_059_SOLUTION);
    assert.equal(sim.status, 'escaped', sim.failReason);
    assert.ok(verified);
    // Bridge down, B1 for two jumpers, W2 on P2, B2, B3, the tie, the burn,
    // W3 in its socket, the bullseye, out.
    assert.deepEqual(
      [
        at['drawbridge-down:db'],
        at['bat-stunned:b1'],
        at['switch-on:p2'],
        at['bat-stunned:b2'],
        at['bat-stunned:b3'],
        at['chain-tied:-1:post:post'],
        at['rope-burnt:crate:w3'],
        at['switch-on:p3'],
        at['target-lit:tt'],
        sim.tick,
      ],
      [151, 262, 391, 455, 528, 610, 667, 690, 748, 776]
    );
    // Two arrows each, all spent, none recovered; the rope-3 cut is fire.
    const shots = Object.keys(at).filter((e) => e.startsWith('shot-fired:'));
    assert.deepEqual(shots.map((e) => e.split(':')[1]).sort(), [
      '-1',
      '-1',
      '0',
      '0',
      '1',
      '1',
    ]);
    assert.deepEqual(
      [sim.player, ...sim.ghosts].map((a) => a.bow?.stun),
      [0, 0, 0]
    );
    assert.ok(!Object.keys(at).some((e) => e.startsWith('pickup-')));
    assert.equal(at['crate-cut:w3'], at['chain-hot:1']);
    assert.deepEqual(
      sim.ghosts.map((g) => g.alive),
      [true, true]
    );
  });

  void it('guards every jump with a swooping bat: none can be timed past', () => {
    const jumps: Array<[number, number]> = [
      [590, 800],
      [975, 1180],
      [1235, 1430],
    ];
    const lives = (level: LevelDef, from: number, to: number): number => {
      let alive = 0;
      for (let t = 0; t < 180; t += 3) {
        const sol = solveLevelWithScript(standAt(level, from), {
          clones: [],
          finalPlayer: [
            { kind: 'waitUntil', tick: t },
            { kind: 'jumpTo', x: to },
            { kind: 'wait', ticks: 60 },
          ],
        });
        if (!sol.failReason) alive += 1;
        else assert.equal(sol.failReason, 'Struck by a chime bat!');
      }
      return alive;
    };
    for (const [from, to] of jumps) assert.equal(lives(DAILY_059, from, to), 0);
    // The doc's plain bats left the 140 px jump clear on most takeoffs.
    assert.ok(lives(docBats(DAILY_059), 590, 800) >= 40);
  });

  void it('lets no chain leash a bat', () => {
    // Echo 1 cuts rope 1, hooks B1 from A's west end and reels it in, and
    // holds it on a short leash while you hop it and jump pit 2.
    const leash: Part = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 180 },
            { kind: 'fire', up: true },
            { kind: 'waitForDrawbridge', id: 'db' },
            { kind: 'runTo', x: 520 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 245 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 60 },
            { kind: 'wait', ticks: 300 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 480 },
        { kind: 'waitUntil', tick: 335 },
        { kind: 'jumpTo', x: 610 },
        { kind: 'jumpTo', x: 800 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const built = run(DAILY_059, leash);
    assert.equal(built.at['chain-hooked:0:bat:b1'], undefined);
    assert.equal(built.sim.failReason, 'Struck by a chime bat!');
    // A bat a hook can catch (the engine's default) is held off the jump:
    // you cross pit 2 with echo 1's arrow still in its quiver.
    const hookable: LevelDef = {
      ...DAILY_059,
      bats: (DAILY_059.bats ?? []).map(({ hookProof: _h, ...b }) => b),
    };
    const held = run(hookable, leash);
    assert.ok(held.at['chain-hooked:0:bat:b1']);
    assert.equal(held.sim.status, 'running');
    assert.ok(held.sim.player.x > 760 && held.sim.player.onGround);
    assert.equal(held.sim.ghosts[0]?.bow?.stun, 1);
  });

  void it('opens no window when an echo baits a swoop into the pit', () => {
    let crossed = 0;
    for (let d = -10; d <= 60; d += 5) {
      const sol = solveLevelWithScript(DAILY_059, {
        clones: [
          {
            actions: [
              ...ECHO_1!.actions.slice(0, 4),
              { kind: 'waitUntil', tick: 280 },
              { kind: 'jumpTo', x: 690, maxTicks: 80 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'waitForDrawbridge', id: 'db' },
          { kind: 'runTo', x: 600 },
          { kind: 'waitUntil', tick: 280 + d },
          { kind: 'jumpTo', x: 800 },
          { kind: 'wait', ticks: 90 },
        ],
      });
      if (!sol.failReason) crossed += 1;
      else assert.equal(sol.failReason, 'Struck by a chime bat!');
    }
    assert.equal(crossed, 0);
  });

  void it('lets no level arrow cut rope 2 and rope 3 at once', () => {
    // A jump-shot from platform B (x 850). With the doc's W2 (top 300) and
    // no flue over the brazier one arrow dropped both weights.
    const fromB = standAt(DAILY_059, 850);
    const doc: LevelDef = {
      ...without(fromB, 'tr-hood'),
      crates: fromB.crates.map((c) => (c.id === 'w2' ? { ...c, y: 300 } : c)),
    };
    assert.ok(doubleCuts(doc).length > 0);
    assert.deepEqual(doubleCuts(fromB), []);
    // From an echo's head (a step at y 382 stands in for it) the shot
    // reaches W2's raised rope too; the flue stops it short of rope 3.
    const head: PlatformDef = {
      id: 'head',
      x: 836,
      y: 382,
      width: 28,
      height: 4,
      style: 'stone',
    };
    const stacked: LevelDef = {
      ...fromB,
      platforms: [...fromB.platforms, head],
      spawn: { x: 836, y: 344 },
    };
    assert.deepEqual(doubleCuts(stacked), []);
    assert.ok(doubleCuts(without(stacked, 'tr-hood')).length > 0);
  });

  void it('lets no level arrow cut rope 3 and light the bullseye at once', () => {
    // You can jump onto hung W3 from the floor beside it…
    const climb = solveLevelWithScript(standAt(DAILY_059, 1610), {
      clones: [],
      finalPlayer: [
        { kind: 'jumpTo', x: 1552 },
        { kind: 'wait', ticks: 10 },
      ],
    });
    const onW3 = createInitialSimulation(standAt(DAILY_059, 1610), []);
    for (const inp of climb.winningInputs) stepSimulation(onW3, inp);
    assert.equal(onW3.player.y, 282, 'standing on W3');
    // …and jump-shoot level east from it: past rope 3, under the column.
    const shots = (level: LevelDef): number => {
      let both = 0;
      for (let k = 0; k <= 45; k += 1) {
        const at = play({ ...level, spawn: { x: 1536, y: 282 } }, jumpShot(k));
        if (at['crate-cut:w3'] && at['target-lit:tt']) both += 1;
      }
      return both;
    };
    assert.equal(shots(DAILY_059), 0);
    // The doc's column ends at y 220: one arrow dropped W3 and lit TT, and
    // nobody needed the hot chain.
    const docColumn: LevelDef = {
      ...DAILY_059,
      platforms: DAILY_059.platforms.map((p) =>
        p.id === 'tr-col' ? { ...p, height: 180 } : p
      ),
    };
    assert.ok(shots(docColumn) > 0);
  });

  void it('cuts rope 2 only from platform B, so echo 2 must cross', () => {
    // 45° shots from anywhere on A meet the rigging beam.
    const diagonalCuts = (level: LevelDef): number => {
      let cuts = 0;
      for (let x = 520; x <= 632; x += 8) {
        const at = play(standAt(level, x), [
          [INPUT_RIGHT, 1],
          [INPUT_FIRE, 16],
          [INPUT_NONE, 80],
        ]);
        if (at['crate-cut:w2']) cuts += 1;
      }
      return cuts;
    };
    assert.equal(diagonalCuts(DAILY_059), 0);
    assert.ok(diagonalCuts(without(DAILY_059, 'tr-beam')) > 0);
    // Level jump-shots from A pass under the beam but over W2's raised rope.
    const levelCuts = (level: LevelDef): number => {
      let cuts = 0;
      for (const x of [540, 580, 610]) {
        for (let k = 0; k <= 45; k += 1) {
          if (play(standAt(level, x), jumpShot(k))['crate-cut:w2']) cuts += 1;
        }
      }
      return cuts;
    };
    assert.equal(levelCuts(DAILY_059), 0);
    const docW2: LevelDef = {
      ...DAILY_059,
      crates: DAILY_059.crates.map((c) =>
        c.id === 'w2' ? { ...c, y: 300 } : c
      ),
    };
    assert.ok(levelCuts(docW2) > 0);
    // Echo 2's toe-mark on B still reaches it.
    const fromB = play(standAt(DAILY_059, 783), [
      [INPUT_RIGHT, 1],
      [INPUT_FIRE, 16],
      [INPUT_NONE, 40],
    ]);
    assert.ok(fromB['crate-cut:w2']);
  });

  void it('burns nothing with a held hot chain, and takes only weights on P2 and P3', () => {
    const at = play(standAt(DAILY_059, 1450), [
      [INPUT_RIGHT, 1],
      [INPUT_NONE, 1],
      [INPUT_CHAIN | INPUT_JUMP, 1],
      [INPUT_NONE, 120],
    ]);
    assert.ok(at['chain-hooked:-1:ring:ring']);
    assert.ok(at['chain-hot:1']);
    assert.ok(at['chain-released:-1']);
    assert.equal(at['crate-cut:w3'], undefined);
    // You standing in either socket press nothing.
    for (const x of [900, 1560]) {
      const sock = play(standAt(DAILY_059, x), [[INPUT_NONE, 60]]);
      assert.equal(sock['switch-on:p2'] ?? sock['switch-on:p3'], undefined);
    }
  });
});
