import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_082, DAILY_082_SOLUTION } from '../shared/chambers/daily082';
import {
  jestersBar,
  jestersSealCount,
  jestersSealsIntact,
} from '../shared/jesters';
import type { LevelDef } from '../shared/levels';
import {
  solveCampaignLevel,
  solveLevelWithScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 82 · Jesters' Shuffle: no secrets (the doc places no gold). These
 * checks pin the rehearsal instead: the three-way shuffle (Tick lands on
 * the bait's spot, Tock on Tick's, the bait up on railed box R where it
 * plays on and stalls), the delivered echo's knot shot, the Bind and the
 * heap, and the doc's lessons; then the cheeses found in the build stay
 * closed: one bow pairing both masks, a plain rope cut from the floor,
 * stage 114's wrap holding the binder, and box R's railings against
 * climbers, arrows and hooks.
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_082_SOLUTION.segments ?? [];
const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
const runnerOf = (segment: number): WaypointAction[] =>
  parts[segment]?.finalPlayer ?? [];
const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_082,
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const input of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    onTick(sim);
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs, {
    segment,
  }).escaped;
  return { sim, events, escaped: sol.escaped, verified, ticks: sol.ticks };
};

const body = (e: string): string => e.split(':').slice(1).join(':');
const has = (events: string[], prefix: string): boolean =>
  events.some((e) => body(e).startsWith(prefix));
const firstAt = (events: string[], prefix: string): number => {
  const hit = events.find((e) => body(e).startsWith(prefix));
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** The same chamber with every phase's options changed. */
const variant = (
  change: (p: NonNullable<LevelDef['jesters']>[number]) => object
): LevelDef => ({
  ...DAILY_082,
  jesters: (DAILY_082.jesters ?? []).map((p) => ({ ...p, ...change(p) })),
});

const feetOf = (a: { x: number; y: number }): string =>
  `${Math.round(a.x + 14)},${Math.round(a.y + 38)}`;

void describe('Daily 82 · Jesters’ Shuffle', () => {
  void it('each phase of the scripted solution clears and verifies (1670 ticks)', () => {
    const sol = solveCampaignLevel(DAILY_082);
    assert.equal(sol.escaped, true);
    assert.deepEqual(
      (sol.segments ?? []).map((p) => p.winningInputs.length),
      [468, 324, 878]
    );
    for (let seg = 0; seg < 3; seg += 1) {
      const r = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(r.escaped, true, `phase ${seg + 1} clears`);
      assert.equal(r.verified, true, `phase ${seg + 1} verifies`);
      assert.equal(has(r.events, 'clone-shot'), false, 'no echo is shot');
    }
  });

  void it('P1: the bait decides where Tick lands; it is thrown up onto box R and stalls', () => {
    const at: Record<number, string> = {};
    const r = play(0, clonesOf(0), runnerOf(0), DAILY_082, (sim) => {
      if (sim.tick === 287) {
        const g = sim.jesters!;
        const [tick, tock] = g.jesters;
        at[287] =
          `${feetOf(sim.ghosts[0]!)} tick ${Math.round(tick.x)},${tick.y}` +
          ` tock ${tock.x},${tock.y}`;
      }
    });
    // Tick picks the echo nearest him (the bait) on c 150 and swaps on c 195.
    assert.equal(firstAt(r.events, 'jesters-shuffle:0'), 241);
    assert.equal(firstAt(r.events, 'jesters-swap:shuffle:0'), 286);
    assert.equal(at[287], '1280,280 tick 601,440 tock 160,280');
    assert.equal(firstAt(r.events, 'clone-fractured:0:stall'), 346);
    // Echo 2's 45° shot hits Tock on box L, your level shot Tick: two archers.
    assert.equal(firstAt(r.events, 'jesters-mask:1:1'), 459);
    assert.equal(firstAt(r.events, 'jesters-mask:0:-1'), 468);
    assert.equal(firstAt(r.events, 'jesters-seal:break:toss'), 468);
    assert.equal(firstAt(r.events, 'phase-cleared:0'), 468);
  });

  void it('P2: the delivered bait cuts the knot from box R; the chandelier crushes Tick', () => {
    const r = play(1, clonesOf(1), runnerOf(1));
    assert.equal(firstAt(r.events, 'jesters-swap:shuffle:0'), 286);
    assert.equal(firstAt(r.events, 'shot-fired:0:stun:0'), 301);
    assert.equal(firstAt(r.events, 'jesters-knot:js-chandelier'), 305);
    assert.equal(firstAt(r.events, 'jesters-crushed:0'), 324);
    assert.equal(firstAt(r.events, 'jesters-seal:break:chandelier'), 324);
  });

  void it('P3: the bait puts Tick in reach; the Bind tangles them; two archers hit the heap', () => {
    const r = play(2, clonesOf(2), runnerOf(2));
    assert.equal(firstAt(r.events, 'jesters-swap:shuffle:0'), 286);
    assert.equal(
      firstAt(
        r.events,
        'chain-bound:1:shackle:jester-tick-ankle:shackle:jester-tock-ankle'
      ),
      563
    );
    assert.equal(firstAt(r.events, 'jesters-tangle:300'), 563);
    // The binder shoots too: nobody is wrapped.
    assert.equal(has(r.events, 'jesters-wrapped'), false);
    assert.equal(firstAt(r.events, 'jesters-seal:break:tangle'), 598);
    assert.equal(firstAt(r.events, 'jesters-defeated'), 598);
    assert.equal(firstAt(r.events, 'level-escaped'), 878);
  });

  void it('six seals, two a phase; the bar reads the shuffle', () => {
    assert.equal(jestersSealCount(DAILY_082), 6);
    const sim = createInitialSimulation(DAILY_082, [], 'hooded-runner', {
      segment: 0,
    });
    assert.deepEqual(jestersSealsIntact(sim), Array(6).fill(true));
    let status = '';
    play(0, clonesOf(0), runnerOf(0), DAILY_082, (s) => {
      if (s.tick === 250) status = jestersBar(s).status;
    });
    assert.match(status, /Shuffle in 0\.\ds · Tick takes echo 1/);
    const p1 = play(0, clonesOf(0), runnerOf(0));
    assert.deepEqual(jestersSealsIntact(p1.sim), [
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
  });

  void it('you are never shuffled: with no echo it is a twin swap, and no phase clears alone', () => {
    // You stand under box L, right by Tick, through the shuffle.
    const you: string[] = [];
    const r = play(
      0,
      [],
      [wait(92), { kind: 'runTo', x: 200 }, wait(300)],
      DAILY_082,
      (sim) => {
        if (sim.tick === 240 || sim.tick === 290) you.push(feetOf(sim.player));
      }
    );
    assert.equal(firstAt(r.events, 'jesters-shuffle:twin'), 241);
    assert.equal(firstAt(r.events, 'jesters-swap:twin'), 286);
    assert.deepEqual(you, ['197,440', '197,440']);
    for (let seg = 0; seg < 3; seg += 1) {
      assert.equal(play(seg, [], runnerOf(seg)).escaped, false);
    }
  });

  /** P1 with one echo: the bait at 505; you shoot both masks from x 413. */
  const oneBow: WaypointAction[] = [
    wait(100),
    { kind: 'runTo', x: 413 },
    { kind: 'face', dir: -1 },
    wait(384),
    { kind: 'fire', up: true },
    { kind: 'face', dir: 1 },
    { kind: 'runTo', x: 413 },
    wait(414),
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 480 },
    { kind: 'wait', ticks: 40 },
  ];
  const bait505: Clone = {
    actions: [wait(92), { kind: 'runTo', x: 505 }, wait(300)],
  };

  void it('P1: one bow can’t pair the masks (two archers); without the rule one echo cleared', () => {
    const r = play(0, [bait505], oneBow);
    assert.equal(r.escaped, false);
    assert.equal(firstAt(r.events, 'jesters-mask:1:-1'), 434);
    assert.equal(firstAt(r.events, 'jesters-mask:0:-1'), 441);
    assert.equal(firstAt(r.events, 'jesters-solo:-1'), 441);
    assert.equal(has(r.events, 'jesters-seal'), false);
    const open = play(
      0,
      [bait505],
      oneBow,
      variant(() => ({ twoArchers: false }))
    );
    assert.equal(open.escaped, true);
    assert.equal(open.verified, true);
    assert.equal(open.ticks, 441);
  });

  void it('P1: a shooter nearer Tick than the bait at c 150 is shuffled instead', () => {
    const [bait, shooter] = clonesOf(0);
    // Echo 2 walks straight to its firing spot (x 413) and is there at 241.
    const early: Clone = {
      actions: shooter!.actions.filter(
        (a) => !(a.kind === 'runTo' && a.x === 760) && a.kind !== 'waitUntil'
      ),
    };
    const r = play(0, [bait!, early], runnerOf(0));
    assert.equal(firstAt(r.events, 'jesters-shuffle:1'), 241);
    assert.equal(firstAt(r.events, 'jesters-swap:shuffle:1'), 286);
    assert.equal(r.escaped, false);
  });

  void it('box R takes no climbers, and no arrow or hook gets past its railings', () => {
    let onDeck = false;
    play(
      0,
      [],
      [
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 1100 },
        { kind: 'runTo', x: 1185 },
        { kind: 'jumpTo', x: 1280, holdJumpTicks: 30 },
        { kind: 'wait', ticks: 60 },
      ],
      DAILY_082,
      (sim) => {
        const cx = sim.player.x + 14;
        if (cx > 1210 && cx < 1350 && sim.player.y + 38 <= 281) onDeck = true;
      }
    );
    assert.equal(onDeck, false, 'you never stand on box R');
    // No echo: the twin swap puts Tick on box R for cycle 2's toss. A 45°
    // arrow at his mask from gallery GE (and a hook at his ankle in the
    // telegraph) stops on the west railing.
    const shot = play(
      0,
      [],
      [
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 1107 },
        { kind: 'face', dir: 1 },
        wait(430),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(shot.events.some((e) => /:arrow-snap:120\d:/.test(e)));
    assert.equal(has(shot.events, 'jesters-mask'), false);
    const hook = play(
      0,
      [],
      [
        { kind: 'runTo', x: 930 },
        { kind: 'jumpTo', x: 1150 },
        { kind: 'face', dir: 1 },
        wait(245),
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'wait', ticks: 20 },
      ]
    );
    assert.ok(hook.events.some((e) => /:chain-clank:-1:1200:/.test(e)));
    assert.equal(has(hook.events, 'chain-hooked'), false);
  });

  void it('P2: the delivered shot must face the knot and come before the snag', () => {
    const bait = clonesOf(1)[0]!.actions;
    const late: Clone = {
      actions: bait.map((a) =>
        a.kind === 'waitUntil' ? { ...a, tick: 360 } : a
      ),
    };
    const lateRun = play(1, [late], runnerOf(1));
    assert.equal(firstAt(lateRun.events, 'clone-fractured:0:stall'), 346);
    assert.equal(has(lateRun.events, 'shot-fired:0'), false, 'stalled');
    assert.equal(lateRun.escaped, false);
    const right: Clone = {
      actions: bait.map((a) => (a.kind === 'face' ? { ...a, dir: 1 } : a)),
    };
    const rightRun = play(1, [right], runnerOf(1));
    assert.equal(has(rightRun.events, 'jesters-knot'), false);
    assert.ok(rightRun.events.some((e) => /:arrow-snap:13\d\d:261/.test(e)));
    assert.equal(rightRun.escaped, false);
  });

  void it('P2: the rope is gilt but for its knot; as a plain rope your floor shot cut it', () => {
    const baitOnly: Clone = {
      actions: [{ kind: 'runTo', x: 720 }, wait(298)],
    };
    const floorShot: WaypointAction[] = [
      { kind: 'runTo', x: 800 },
      wait(290),
      { kind: 'face', dir: 1 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 80 },
    ];
    const gilt = play(1, [baitOnly], floorShot);
    assert.equal(firstAt(gilt.events, 'jesters-gilt:999'), 335);
    assert.equal(gilt.escaped, false);
    const plain = play(
      1,
      [baitOnly],
      floorShot,
      variant(() => ({ knot: undefined }))
    );
    assert.equal(firstAt(plain.events, 'crate-cut:js-chandelier'), 335);
    assert.equal(firstAt(plain.events, 'jesters-crushed:0'), 354);
    assert.equal(plain.escaped, true);
  });

  void it('P2: hooking and reeling the chandelier, or a Heavy Arrow, brings nothing down', () => {
    const baitOnly: Clone = {
      actions: [{ kind: 'runTo', x: 720 }, wait(298)],
    };
    const reel = play(
      1,
      [baitOnly],
      [
        { kind: 'runTo', x: 900 },
        wait(300),
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(reel.events, 'chain-hooked:-1:crate:js-chandelier'));
    assert.equal(has(reel.events, 'crate-cut'), false);
    const heavy = play(
      1,
      [baitOnly],
      [
        { kind: 'runTo', x: 900 },
        wait(300),
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(heavy.events, 'shot-fired:-1:heavy:45'));
    assert.equal(has(heavy.events, 'crate-cut'), false);
  });

  void it('P3: the binder isn’t wrapped; with stage 114’s wrap it and you were held', () => {
    const r = play(
      2,
      clonesOf(2),
      runnerOf(2),
      variant(() => ({ noWrap: false }))
    );
    assert.ok(has(r.events, 'jesters-wrapped:1'));
    assert.ok(has(r.events, 'jesters-wrapped:-1'));
    assert.equal(has(r.events, 'jesters-seal'), false);
    assert.equal(r.escaped, false);
  });

  void it('P3: one echo fails: the bait is up on box R, and one bow can’t pair the heap', () => {
    // Echo 2 Binds but holds its arrow; you, at the heap's centre, shoot
    // both masks exactly 30 ticks apart.
    const [bait, binder] = clonesOf(2);
    const silent: Clone = {
      actions: binder!.actions.filter((a) => a.kind !== 'fire'),
    };
    const centre: WaypointAction[] = [
      wait(100),
      { kind: 'runTo', x: 240 },
      wait(420),
      { kind: 'runTo', x: 170 },
      { kind: 'waitForJesters', until: 'hookable', maxTicks: 400 },
      { kind: 'runTo', x: 300 },
      { kind: 'face', dir: -1 },
      { kind: 'waitForJesters', until: 'heap', maxTicks: 200 },
      { kind: 'fire' },
      { kind: 'face', dir: 1 },
      { kind: 'wait', ticks: 27 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ];
    const r = play(2, [bait!, silent], centre);
    assert.equal(firstAt(r.events, 'jesters-mask:1:-1'), 594);
    assert.equal(firstAt(r.events, 'jesters-mask:0:-1'), 624);
    assert.equal(firstAt(r.events, 'jesters-solo:-1'), 624);
    assert.equal(has(r.events, 'jesters-seal'), false);
    // Without a bait the binder is the only echo: it is shuffled instead.
    const alone = play(2, [binder!], runnerOf(2));
    assert.equal(firstAt(alone.events, 'jesters-swap:shuffle:0'), 286);
    assert.equal(alone.escaped, false);
  });

  void it('P3: with the doc’s bait at x 400 no floor spot binds both ankles', () => {
    const [, binder] = clonesOf(2);
    const bait400: Clone = {
      actions: [wait(92), { kind: 'runTo', x: 400 }, wait(300)],
    };
    for (const [x, dir] of [
      [360, 1],
      [388, 1],
      [440, -1],
    ] as const) {
      const moved: Clone = {
        actions: binder!.actions.map((a) =>
          a.kind === 'runTo' && a.x === 388
            ? { ...a, x }
            : a.kind === 'face' && a.dir === 1
              ? { ...a, dir }
              : a
        ),
      };
      const r = play(2, [bait400, moved], runnerOf(2));
      assert.equal(has(r.events, 'jesters-tangle'), false, `binder at ${x}`);
    }
  });
});
