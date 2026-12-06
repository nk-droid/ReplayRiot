import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_054, DAILY_054_SOLUTION } from '../shared/chambers/daily054';
import type { LevelDef } from '../shared/levels';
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
 * daily-054 · Anchor Points places no gold or other secret. These checks pin
 * the ring relay (six Anchor rings, two from each actor, each ridden inside
 * its 6 s) and keep the shortcuts closed: one echo leaves you on P4 with an
 * empty quiver, nothing over the gaps but a ring takes a hook, the
 * tide-race keeps swimmers in, and the last ring has to go 45° into the
 * post.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [ECHO_1, ECHO_2] = DAILY_054_SOLUTION.clones;

/** Lips (your centre) on the dock, P4 and P5. */
const DOCK_LIP = 290;
const P4_LIP = 2130;
const P5_LIP = 2590;

type Run = {
  sim: SimulationState;
  /** Every event and the first tick it fired. */
  at: Record<string, number>;
  events: string[];
  verified: boolean;
};

const run = (level: LevelDef, part: Part): Run => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      at[e] ??= sim.tick;
      events.push(`${sim.tick} ${e}`);
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, events, verified };
};

/** From (x) at a lip: the chain 45°, reel, let go `angle`° past the bottom. */
const cross = (x: number, reel = 30, angle = 20): WaypointAction[] => {
  // Reel off the lip, or (reel 0) just step off it.
  const off: WaypointAction =
    reel > 0
      ? { kind: 'chain', action: 'reel', ticks: reel }
      : { kind: 'runTo', x: x + 120, maxTicks: 8 };
  return [
    { kind: 'runTo', x },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    off,
    { kind: 'waitForSwing', dir: 1, angleDeg: angle, maxTicks: 240 },
    { kind: 'chain', action: 'release' },
    { kind: 'wait', ticks: 60 },
  ];
};

/** An Anchor loosed 45° from x (the chain is thrown after it). */
const anchorAt = (x: number): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  { kind: 'wait', ticks: 14 },
];

/** Where the runner ends: its floor (or '' in the air / dead). */
const floorOf = (r: Run): string =>
  r.sim.player.alive && r.sim.player.onGround ? r.sim.player.groundId : '';

/** Spawn on P5 for the last ring's checks. */
const onP5 = (level: LevelDef): LevelDef => ({
  ...level,
  spawn: { x: 2500, y: 342 },
});

/** The last ring from x: 45° (or level) into the post, reel up. */
const lastRing = (x: number, up = true): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up, arrow: 'anchor' },
  { kind: 'wait', ticks: 20 },
  { kind: 'chain', action: 'fire', up },
  { kind: 'chain', action: 'reel', ticks: 80 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 10 },
  { kind: 'jumpTo', x: 2800 },
  { kind: 'runTo', x: 2820, maxTicks: 200 },
];

void describe('Daily 54 · Anchor Points', () => {
  void it('relays six rings: two from each actor, each ridden inside its 6 s', () => {
    const r = run(DAILY_054, DAILY_054_SOLUTION);
    assert.equal(r.sim.status, 'escaped');
    assert.equal(r.verified, true);
    assert.equal(r.at['level-escaped'], 1130);
    // Ring k: who loosed it (0, 1: echoes; -1: you), when, where, in what.
    const rings = r.events
      .map((e) => /^(\d+) anchor-embedded:(anchor-\d):(-?\d):(.*)$/.exec(e))
      .filter((m) => m !== null)
      .map((m) => [m[2], Number(m[3]), Number(m[1]), m[4]]);
    assert.deepEqual(rings, [
      ['anchor-1', 0, 103, '515:140:ap-arch'],
      ['anchor-2', 0, 261, '974:140:ap-arch'],
      ['anchor-3', 1, 483, '1435:140:ap-arch'],
      ['anchor-4', 1, 641, '1893:140:ap-arch'],
      ['anchor-5', -1, 853, '2354:140:ap-arch'],
      ['anchor-6', -1, 1002, '2750:203:ap-post'],
    ]);
    // Who rode what: each echo its own and the older echo's rings; you all.
    const hooks = (owner: number) =>
      r.events
        .map((e) => /^(\d+) chain-hooked:(-?\d):ring:anchor-(\d)$/.exec(e))
        .filter((m) => m !== null && Number(m[2]) === owner)
        .map((m) => [Number(m![3]), Number(m![1])]);
    assert.deepEqual(hooks(0), [
      [1, 106],
      [2, 263],
    ]);
    assert.deepEqual(hooks(1), [
      [1, 169],
      [2, 314],
      [3, 486],
      [4, 643],
    ]);
    const mine = hooks(-1);
    assert.deepEqual(mine, [
      [1, 299],
      [2, 424],
      [3, 559],
      [4, 684],
      [5, 856],
      [6, 1003],
    ]);
    // Every hook of yours is on a live ring, with time left to swing on it.
    const born = Object.fromEntries(rings.map((x) => [x[0], Number(x[2])]));
    for (const [k, tick] of mine) {
      const left = born[`anchor-${k}`]! + 360 - tick!;
      assert.ok(left >= 70 && left <= 360, `ring ${k}: ${left} ticks left`);
    }
    // Nobody has an Anchor left; nobody dies.
    for (const a of [r.sim.player, ...r.sim.ghosts]) {
      assert.equal(a.bow?.anchor, 0);
      assert.equal(a.alive, true);
    }
    assert.deepEqual(
      r.sim.ghosts.map((g) => g.groundId),
      ['ap-p2', 'ap-p4']
    );
  });

  void it('leaves you on P4 with an empty quiver with only one echo', () => {
    // Echo 1 rings gaps 1 and 2; you ride them, ring 3 and 4 and try 5.
    const r = run(DAILY_054, {
      clones: [ECHO_1!],
      finalPlayer: [
        ...ECHO_2!.actions.filter((a) => a.kind !== 'runTo' || a.x !== 2020),
        ...anchorAt(P4_LIP),
        ...cross(P4_LIP),
      ],
    });
    assert.notEqual(r.sim.status, 'escaped');
    assert.equal(r.sim.player.bow?.anchor, 0);
    assert.equal(
      r.at['anchor-embedded:anchor-5:-1:2354:140:ap-arch'],
      undefined
    );
    // The hook over gap 5 clanks off the bare arch, so you never swing.
    assert.ok(r.events.some((e) => / chain-clank:-1:23\d\d:140$/.test(e)));
    assert.equal(floorOf(r), 'ap-p4');
  });

  void it('takes no hook over a gap but a ring: no jump, no echo anchor', () => {
    // Alone, a 45° chain from the dock's lip clanks off the arch.
    const bare = run(DAILY_054, { clones: [], finalPlayer: cross(DOCK_LIP) });
    assert.ok(bare.events.some((e) => / chain-clank:-1:51\d:140$/.test(e)));
    assert.notEqual(bare.sim.status, 'escaped');
    // A running jump drops into the live water of gap 1.
    const jump = run(DAILY_054, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(jump.sim.status, 'failed');
    // A level Anchor flies over P1 (your hand is 19 px over its top): no
    // ring in its face (the doc's level-shot trap).
    const level = run(DAILY_054, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: DOCK_LIP },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor' },
        { kind: 'wait', ticks: 120 },
      ],
    });
    assert.ok(level.at['shot-fired:-1:anchor:0'] !== undefined);
    assert.ok(!level.events.some((e) => e.includes('anchor-embedded')));
    // An echo standing at P1's edge is a moving anchor, but at hand
    // height: hooked and reeled, it drags you off the lip into the water.
    const echoAnchor = run(DAILY_054, {
      clones: [
        {
          actions: [
            ...anchorAt(DOCK_LIP),
            ...cross(DOCK_LIP),
            { kind: 'runTo', x: 634 },
            { kind: 'wait', ticks: 600 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 500 },
        { kind: 'runTo', x: DOCK_LIP },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 90 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    assert.ok(echoAnchor.at['chain-hooked:-1:echo:0'] !== undefined);
    assert.equal(echoAnchor.sim.status, 'failed');
    assert.equal(echoAnchor.sim.failReason, 'Electrocuted in live water!');
  });

  void it('keeps a swimmer in the tide-race (doc: its water 40 px down)', () => {
    // Off P1's east edge into gap 2, then swim east for P2.
    const swim: Part = {
      clones: [],
      finalPlayer: [
        ...anchorAt(DOCK_LIP),
        ...cross(DOCK_LIP),
        { kind: 'runTo', x: 900, maxTicks: 60 },
        { kind: 'swimTo', x: 1100, maxTicks: 600 },
        { kind: 'wait', ticks: 30 },
      ],
    };
    const r = run(DAILY_054, swim);
    assert.equal(r.sim.player.alive, true);
    assert.equal(floorOf(r), 'ap-bed');
    assert.ok(r.sim.player.x + 14 < 800);
    // With the doc's surface (y 420) a breaching swimmer climbs onto P2.
    const docWater: LevelDef = {
      ...DAILY_054,
      water: (DAILY_054.water ?? []).map((w) => ({
        ...w,
        y: 420,
        height: 100,
      })),
      currents: (DAILY_054.currents ?? []).map((c) => ({
        ...c,
        y: 420,
        height: 100,
      })),
    };
    assert.equal(floorOf(run(docWater, swim)), 'ap-p2');
  });

  void it('needs the reel: the doc’s plain swing dips into the water', () => {
    // Hook, step off, let go: the swing's low point kills in gap 1.
    const plain = run(DAILY_054, {
      clones: [],
      finalPlayer: [...anchorAt(DOCK_LIP), ...cross(DOCK_LIP, 0)],
    });
    assert.equal(plain.sim.status, 'failed');
    assert.equal(plain.at['player-died:arc'], 159);
    // Even over dry stone it can't rise onto P1: let go anywhere, short.
    const dry: LevelDef = { ...DAILY_054, water: [], currents: [] };
    for (const angle of [0, 10, 20, 30]) {
      const r = run(dry, {
        clones: [],
        finalPlayer: [...anchorAt(DOCK_LIP), ...cross(DOCK_LIP, 0, angle)],
      });
      assert.notEqual(floorOf(r), 'ap-p1', `let go at ${angle}°`);
    }
    // Reeled half a second, any release from the bottom to 40° lands.
    for (const angle of [0, 20, 40]) {
      const r = run(DAILY_054, {
        clones: [],
        finalPlayer: [...anchorAt(DOCK_LIP), ...cross(DOCK_LIP, 30, angle)],
      });
      assert.equal(floorOf(r), 'ap-p1', `let go at ${angle}°`);
    }
  });

  void it('hooks a ring only from where it was loosed (±15 px)', () => {
    const from = (hook: number) =>
      run(DAILY_054, {
        clones: [],
        finalPlayer: [...anchorAt(DOCK_LIP), ...cross(hook)],
      });
    for (const hook of [275, 290, 305]) {
      assert.equal(floorOf(from(hook)), 'ap-p1', `hook from ${hook}`);
    }
    for (const hook of [250, 270]) {
      const r = from(hook);
      assert.equal(r.at['chain-hooked:-1:ring:anchor-1'], undefined);
      assert.ok(r.events.some((e) => e.includes('chain-clank:-1')));
    }
  });

  void it('keeps you inside the relay: not ahead of echo 2, not behind ring 1', () => {
    const echoes = DAILY_054_SOLUTION.clones;
    const runner = DAILY_054_SOLUTION.finalPlayer;
    // Leave the dock too late and ring 1 rusts under you over gap 1.
    const late = run(DAILY_054, {
      clones: echoes,
      finalPlayer: [{ kind: 'waitUntil', tick: 340 }, ...runner.slice(1)],
    });
    assert.equal(late.sim.status, 'failed');
    assert.ok(
      late.at['anchor-rusted:anchor-1']! <= late.at['player-died:arc']!
    );
    // Leave right behind echo 2 and your 45° hook bites its body (an older
    // echo is a moving anchor), not the ring: it drags you off the line
    // and into the tide-race.
    const early = run(DAILY_054, {
      clones: echoes,
      finalPlayer: [
        { kind: 'waitUntil', tick: 150 },
        ...runner.slice(1).filter((a) => a.kind !== 'waitUntil'),
      ],
    });
    assert.notEqual(early.sim.status, 'escaped');
    assert.equal(early.at['chain-hooked:-1:echo:1'], 327);
    assert.equal(floorOf(early), 'ap-bed');
  });

  void it('takes the last ring 45° into the post (doc: it struck the landing)', () => {
    // From the lip and up to 40 px short of it, you haul onto the landing.
    for (const x of [2550, 2570, 2590, 2595]) {
      const r = run(onP5(DAILY_054), { clones: [], finalPlayer: lastRing(x) });
      assert.equal(r.sim.status, 'escaped', `from ${x}`);
    }
    // Past the lip the arrow strikes the landing's face under its top.
    const past = run(onP5(DAILY_054), {
      clones: [],
      finalPlayer: lastRing(2604),
    });
    assert.ok(
      past.events.some((e) =>
        / anchor-embedded:anchor-1:-1:2720:2\d\d:ap-landing$/.test(e)
      )
    );
    assert.notEqual(past.sim.status, 'escaped');
    // Loosed level, it strikes the face at hand height.
    const level = run(onP5(DAILY_054), {
      clones: [],
      finalPlayer: lastRing(P5_LIP, false),
    });
    assert.ok(
      level.events.some((e) =>
        / anchor-embedded:anchor-1:-1:2720:36\d:ap-landing$/.test(e)
      )
    );
    assert.notEqual(level.sim.status, 'escaped');
    // Jumping from P5 falls short into the strip under the landing.
    const jump = run(onP5(DAILY_054), {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: P5_LIP },
        { kind: 'jumpTo', x: 2760 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.notEqual(jump.sim.status, 'escaped');
    // The doc's landing (from 2700) and post (180-240): from the lip the
    // 45° Anchor strikes the landing's face, and the haul stalls under it.
    const docLanding: LevelDef = {
      ...DAILY_054,
      platforms: DAILY_054.platforms.map((p) =>
        p.id === 'ap-landing'
          ? { ...p, x: 2700, width: 180 }
          : p.id === 'ap-post'
            ? { ...p, y: 180, height: 60 }
            : p
      ),
    };
    const doc = run(onP5(docLanding), {
      clones: [],
      finalPlayer: lastRing(P5_LIP),
    });
    assert.ok(
      doc.events.some((e) =>
        / anchor-embedded:anchor-1:-1:2700:2\d\d:ap-landing$/.test(e)
      )
    );
    assert.notEqual(doc.sim.status, 'escaped');
  });
});
