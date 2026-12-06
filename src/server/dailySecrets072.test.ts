import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_072, DAILY_072_SOLUTION } from '../shared/chambers/daily072';
import { spawnOn } from '../shared/chambers/build';
import { isBind } from '../shared/bind';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-072 · Bound Together: no secrets (the doc places no gold). These
 * checks pin the design: the mite tows the barrel, the belt tows C1, the
 * rook tows the IB1 ← IB2 train, and all three chains are busy at once.
 * Then the cheese routes found in the build stay closed: one echo with the
 * doc's plain P2, one chain fetching both blocks in turn, pushed or ridden
 * blocks, a pushed barrel, Heavy and Anchor Arrows, the mite's spring, and
 * binds or releases outside their windows.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
type Played = {
  sim: SimulationState;
  events: Array<[number, string]>;
  escaped: boolean;
};

const play = (level: LevelDef, part: Part): Played => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([sim.tick, e]);
  }
  const escaped = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, events, escaped };
};

const at = (p: Played, prefix: string): number[] =>
  p.events.filter(([, e]) => e.startsWith(prefix)).map(([t]) => t);
const has = (p: Played, prefix: string): boolean => at(p, prefix).length > 0;
const crateX = (p: Played, id: string): number =>
  p.sim.crates.find((c) => c.id === id)?.x ?? NaN;

/** A block sliding east stops here, at S1's lip (off P3). */
const S1_LIP = 1401;

const BOMBER = DAILY_072_SOLUTION.clones[0]!.actions;
const TOWER = DAILY_072_SOLUTION.clones[1]!.actions;
const RUNNER = DAILY_072_SOLUTION.finalPlayer;

/** A script with one `waitUntil` moved. */
const retimed = (
  actions: WaypointAction[],
  from: number,
  to: number
): WaypointAction[] =>
  actions.map((a) =>
    a.kind === 'waitUntil' && a.tick === from ? { ...a, tick: to } : a
  );

const TO_STAND: WaypointAction[] = [
  { kind: 'runTo', x: 120 },
  { kind: 'jumpTo', x: 185 },
  { kind: 'jumpTo', x: 255 },
  { kind: 'runTo', x: 276 },
  { kind: 'face', dir: 1 },
];
const TO_DOCK: WaypointAction[] = [
  { kind: 'jumpTo', x: 330 },
  { kind: 'runTo', x: 600 },
  { kind: 'waitForBreakable', id: 'w1', maxTicks: 1500 },
  { kind: 'runTo', x: 860, maxTicks: 200 },
  { kind: 'runTo', x: 900, maxTicks: 200 },
];

/** The cellar alone: W1 already open, everyone spawning on the dock. */
const dock = (x: number, patch: Partial<LevelDef> = {}): LevelDef => ({
  ...DAILY_072,
  spawn: spawnOn(x, 480),
  breakables: [],
  bombs: [],
  mites: [],
  ...patch,
});

/** The bomber's cellar half: bind IB1 to the rook as it turns at IB1. */
const IB1_TO_ROOK: WaypointAction[] = [
  { kind: 'jumpTo', x: 1060 },
  { kind: 'runTo', x: 1060 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: 1256 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'bind' },
  { kind: 'jumpTo', x: 950 },
  { kind: 'runTo', x: 900 },
];

void describe('Daily 72 · Bound Together', () => {
  void it('tows the barrel, C1 and the IB1 ← IB2 train on the scripted run', () => {
    const p = play(DAILY_072, DAILY_072_SOLUTION);
    assert.equal(p.escaped, true);
    const bound = (s: string): number[] => at(p, `chain-bound:${s}`);
    // The tower: C1 hooked through the slit, C2 on the belt, link 249.
    assert.deepEqual(bound('1:crate:c1:crate:c2:249'), [119]);
    assert.deepEqual(at(p, 'switch-on:p2'), [327]);
    // The bomber: the mite tows the barrel through the flame to the lip.
    assert.deepEqual(bound('0:mite:m:crate:bm:102'), [677]);
    assert.deepEqual(at(p, 'bomb-lit:bm'), [856]);
    assert.deepEqual(at(p, 'wall-broken:w1'), [1036]);
    assert.deepEqual(at(p, 'mite-destroyed:m'), [1036]);
    assert.deepEqual(at(p, 'chain-reforged:0'), [1217]);
    assert.ok(!has(p, 'mite-spring'));
    // The train: IB1 to the rook, then IB2 to IB1.
    assert.deepEqual(bound('0:crate:ib1:rook:r:123'), [1265]);
    assert.deepEqual(bound('-1:crate:ib2:crate:ib1:138'), [1311]);
    assert.deepEqual(at(p, 'chain-recalled:-1'), [1820]);
    assert.deepEqual(at(p, 'chain-recalled:0'), [1915]);
    assert.equal(p.sim.tick, 1923);
    // Each block rests on its plate; the tower's link still holds C1.
    assert.ok(Math.abs(crateX(p, 'c1') - 525.6) < 0.5);
    assert.ok(Math.abs(crateX(p, 'ib2') - 1445.1) < 0.5);
    assert.ok(Math.abs(crateX(p, 'ib1') - 1677.9) < 0.5);
    const links = (p.sim.chain?.chains ?? []).filter(isBind);
    assert.deepEqual(
      links.map((c) => [c.owner, c.target?.id, c.bind?.b.id]),
      [[1, 'c1', 'c2']]
    );
  });

  void it("needs both echoes: P2 feels C1 only while it's bound", () => {
    // One echo, the doc's clone table: you tow C1, recall, and take IB2.
    const solo: Part = {
      clones: [{ actions: BOMBER }],
      finalPlayer: [
        { kind: 'runTo', x: 384 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'waitUntil', tick: 110 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitUntil', tick: 340 },
        { kind: 'chain', action: 'recall' },
        ...TO_STAND,
        ...TO_DOCK,
        ...RUNNER.slice(
          RUNNER.findIndex((a) => a.kind === 'runTo' && a.x === 982)
        ),
      ],
    };
    const plain: LevelDef = {
      ...DAILY_072,
      switches: DAILY_072.switches.map((s) =>
        s.id === 'p2' ? { ...s, blocksOnly: undefined } : s
      ),
    };
    const doc = play(plain, solo);
    assert.equal(doc.escaped, true, "the doc's plain plate");
    assert.deepEqual(at(doc, 'chain-recalled:-1'), [370, 1820]);
    const built = play(DAILY_072, solo);
    assert.equal(built.escaped, false);
    assert.deepEqual(at(built, 'switch-off:p2'), [370]);
  });

  void it('moves IB2 only on IB1: once IB1 is parked, one chain cannot fetch it', () => {
    // One actor: IB1 to the rook, parked on P4; then a bind at IB2 bites
    // IB1 (the rook's ring is always behind IB1) and IB2 never moves.
    const p = play(dock(940), {
      clones: [],
      finalPlayer: [
        ...IB1_TO_ROOK,
        { kind: 'waitUntil', tick: 1885 },
        { kind: 'chain', action: 'recall' },
        { kind: 'runTo', x: 982 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 2 },
        { kind: 'chain', action: 'bind' },
        { kind: 'wait', ticks: 1500 },
      ],
    });
    assert.deepEqual(at(p, 'chain-recalled:-1'), [1915]);
    const ib1 = crateX(p, 'ib1') + 20;
    assert.ok(ib1 >= 1682 && ib1 <= 1758, 'IB1 on P4');
    assert.ok(crateX(p, 'ib2') < 1010, 'IB2 never left the dock');
    assert.equal(p.sim.activeSwitches.p4, true);
    assert.equal(p.sim.activeSwitches.p3, false);
  });

  void it('keeps bodies off the ice: pushed blocks stop short, riders fall', () => {
    // An echo shoves IB1 off the dock (and turns to stone on the spikes):
    // IB1 slides until it stops against the rook, far short of P3.
    const pushed = play(dock(1060), {
      clones: [{ actions: [{ kind: 'walk', dir: 1, ticks: 40 }] }],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    });
    assert.ok(has(pushed, 'clone-petrified:0:bt-spikes'));
    assert.ok(has(pushed, 'ice-stop:ib1'));
    assert.ok(crateX(pushed, 'ib1') < S1_LIP);
    assert.ok(!has(pushed, 'switch-on:p3'));
    // Stand on IB1 as the rook tows it: it slides out from under you.
    const ridden = play(dock(940), {
      clones: [{ actions: [...IB1_TO_ROOK, { kind: 'wait', ticks: 400 }] }],
      finalPlayer: [
        { kind: 'waitUntil', tick: 1290 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'jumpTo', x: 1120 },
        { kind: 'wait', ticks: 300 },
      ],
    });
    assert.ok(crateX(ridden, 'ib1') > 1300);
    assert.equal(ridden.sim.player.alive, true);
    assert.ok(ridden.sim.player.x < 1140, 'left on the dock');
    // An echo turned to stone in the field is a step onto S1: on bare
    // strips you stand there, on the built (spiked) ones you don't.
    const hop: Part = {
      clones: [
        {
          actions: [
            { kind: 'jumpTo', x: 1070 },
            { kind: 'runTo', x: 1070 },
            { kind: 'jumpTo', x: 1330, maxTicks: 80 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 200 },
        { kind: 'jumpTo', x: 1070 },
        { kind: 'runTo', x: 1070 },
        { kind: 'jumpTo', x: 1120 },
        { kind: 'jumpTo', x: 1263, maxTicks: 80 },
        { kind: 'jumpTo', x: 1480, maxTicks: 80 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const bare = play(
      dock(940, {
        spikes: [
          { id: 'a', x: 1140, y: 480, width: 300, orientation: 'up' },
          { id: 'b', x: 1520, y: 480, width: 160, orientation: 'up' },
          { id: 'c', x: 1760, y: 480, width: 120, orientation: 'up' },
        ],
      }),
      hop
    );
    assert.equal(bare.sim.status, 'running');
    assert.ok(Math.abs(bare.sim.player.x + 14 - 1479) < 4, 'on S1');
    const built = play(dock(940), hop);
    assert.equal(built.sim.failReason, 'Impaled on Crystal Spikes!');
    // And a statue is no weight on P3 or P4: they feel only blocks.
    for (const id of ['p3', 'p4']) {
      assert.equal(
        DAILY_072.switches.find((w) => w.id === id)?.blocksOnly,
        true
      );
    }
  });

  void it('seals the barrel in its lane: no push, no reel', () => {
    // From the stand: the slit wall stops you, and a reel through the slit
    // only presses the barrel against it.
    const p = play(DAILY_072, {
      clones: [],
      finalPlayer: [
        ...TO_STAND,
        { kind: 'runTo', x: 330, maxTicks: 60 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'wait', ticks: 20 },
      ],
    });
    assert.ok(p.sim.player.x <= 262.5);
    assert.ok(has(p, 'chain-hooked:-1:crate:bm'));
    assert.equal(crateX(p, 'bm'), 300);
    // On the doc's open shelf a body walks the barrel into the flame.
    const open: LevelDef = {
      ...DAILY_072,
      platforms: DAILY_072.platforms.filter((pl) => pl.id !== 'bt-lw'),
    };
    const pushed = play(open, {
      clones: [],
      finalPlayer: [...TO_STAND, { kind: 'runTo', x: 820, maxTicks: 200 }],
    });
    assert.deepEqual(at(pushed, 'bomb-lit:bm'), [151]);
    assert.ok(!has(pushed, 'chain-'));
  });

  void it('keeps the walkway out of the mite’s spring', () => {
    // 80 px over the lane (doc-like), the mite springs at the walkway.
    const shift = (pl: PlatformDef): PlatformDef =>
      pl.id === 'bt-walk'
        ? { ...pl, y: 240 }
        : pl.id === 'bt-lw'
          ? { ...pl, y: 260, height: 60 }
          : pl;
    const low: LevelDef = {
      ...DAILY_072,
      platforms: DAILY_072.platforms.map(shift),
      breakables: [{ id: 'w1', x: 827, y: 240, w: 40, h: 20 }],
    };
    const p = play(low, DAILY_072_SOLUTION);
    assert.equal(p.escaped, false);
    assert.ok(has(p, 'mite-spring:m'));
    assert.equal(p.sim.failReason, 'Stung by a tick mite!');
  });

  void it('hands out no Heavy or Anchor Arrows', () => {
    // Six Heavy Arrows through the slit, two each, walk the barrel to W1.
    const shooter = (a: number, b: number): WaypointAction[] => [
      ...TO_STAND,
      { kind: 'waitUntil', tick: a },
      { kind: 'fire', arrow: 'heavy' },
      { kind: 'waitUntil', tick: b },
      { kind: 'fire', arrow: 'heavy' },
      { kind: 'wait', ticks: 300 },
    ];
    const heavy = play(
      { ...DAILY_072, quiver: { stun: 5, resonance: 2, heavy: 2 } },
      {
        clones: [
          { actions: shooter(200, 240) },
          { actions: shooter(280, 320) },
        ],
        finalPlayer: shooter(360, 400),
      }
    );
    assert.equal(at(heavy, 'heavy-knock:crate:bm').length, 6);
    assert.deepEqual(at(heavy, 'wall-broken:w1'), [495]);
    assert.ok(!has(heavy, 'chain-bound'));
    // An Anchor ring over the lane's mouth hauls you back up out of the
    // cellar.
    const anchor = play(
      dock(1066, { quiver: { stun: 5, resonance: 2, anchor: 2 } }),
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 1080 },
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true, arrow: 'anchor' },
          { kind: 'wait', ticks: 40 },
          { kind: 'chain', action: 'fire', up: true },
          { kind: 'chain', action: 'reel', ticks: 60 },
          { kind: 'wait', ticks: 10 },
          { kind: 'chain', action: 'release' },
          { kind: 'wait', ticks: 60 },
        ],
      }
    );
    assert.ok(has(anchor, 'anchor-embedded'));
    assert.equal(anchor.sim.player.y + 38, 320, 'on the lane floor');
    assert.ok(anchor.sim.player.x < 870);
    assert.deepEqual(DAILY_072.quiver, { stun: 5, resonance: 2 });
  });

  void it('needs each bind inside its window, and each release over stone', () => {
    // The barrel bound 20 ticks late (link 135): the blast falls short.
    const late = play(DAILY_072, {
      ...DAILY_072_SOLUTION,
      clones: [{ actions: retimed(BOMBER, 670, 690) }, { actions: TOWER }],
    });
    assert.ok(has(late, 'chain-bound:0:mite:m:crate:bm:135'));
    assert.ok(has(late, 'bomb-blast:bm'));
    assert.ok(!has(late, 'wall-broken'));
    assert.equal(late.escaped, false);
    // C2 bound 40 ticks late: C1 stops short of P2.
    const short = play(DAILY_072, {
      ...DAILY_072_SOLUTION,
      clones: [{ actions: BOMBER }, { actions: retimed(TOWER, 110, 150) }],
    });
    assert.ok(!has(short, 'switch-on:p2'));
    assert.ok(crateX(short, 'c1') + 20 < 512);
    // IB2 recalled over the ice: it slides to S1's lip, off P3.
    const early = play(DAILY_072, {
      ...DAILY_072_SOLUTION,
      finalPlayer: retimed(RUNNER, 1790, 1700),
    });
    assert.ok(Math.abs(crateX(early, 'ib2') - S1_LIP) < 2);
    assert.equal(early.sim.activeSwitches.p3, false);
    assert.equal(early.escaped, false);
  });

  void it('tows only under the rule: without enemyTow the mite just strains', () => {
    const level: LevelDef = {
      ...DAILY_072,
      chain: { ...DAILY_072.chain!, enemyTow: false },
    };
    const p = play(level, DAILY_072_SOLUTION);
    assert.ok(has(p, 'chain-bound:0:mite:m:crate:bm'));
    assert.ok(has(p, 'mite-chewed-free:m'));
    assert.ok(!has(p, 'bomb-lit'));
    assert.equal(p.escaped, false);
  });
});
