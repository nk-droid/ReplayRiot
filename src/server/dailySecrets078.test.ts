import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_078, DAILY_078_SOLUTION } from '../shared/chambers/daily078';
import { ledge } from '../shared/chambers/build';
import { thiefBar, thiefSealsIntact } from '../shared/echoThief';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 78 · Thief's Heist: no secrets (the doc places no gold). These
 * checks pin the Heist instead: she steals by slot on a fixed clock, the
 * stolen echo opens the shutter only while it crosses its plate, the stagger
 * has to be led into the closed shutter, and the cheeses found in the build
 * stay closed (one echo with jump-shots from the doc's reading ledge, a
 * stall as a pedestal, 45° shots past the shutter, riding a stolen echo,
 * phase 2 without its second theft).
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_078_SOLUTION.segments ?? [];
const p1 = parts[0]!;
const p2 = parts[1]!;
const [bait, keeper] = p1.clones;

/** Spawn → step-w → the perch's east end, facing her (the scripted climb). */
const toPerch: WaypointAction[] = p1.finalPlayer.slice(
  0,
  p1.finalPlayer.findIndex((a) => a.kind === 'waitUntil')
);

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_078,
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    const t = sim.tick;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${t}:${e}`);
    onTick(sim);
  }
  return { sim, events };
};

/**
 * Replays clones with a scripted runner up to tick `cut`, then raw inputs
 * (`tail`), for shots and hops no waypoint expresses.
 */
const playRaw = (
  level: LevelDef,
  segment: number,
  clones: Clone[],
  prefix: WaypointAction[],
  cut: number,
  tail: InputBitmask[],
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sol = solveLevelWithScript(
    level,
    { clones, finalPlayer: prefix },
    segment
  );
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const inp of [...sol.winningInputs.slice(0, cut), ...tail]) {
    if (sim.status !== 'running') break;
    const t = sim.tick;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${t}:${e}`);
    onTick(sim);
  }
  return { sim, events };
};

const at = (events: string[], event: string): number => {
  const e = events.find((x) => x.slice(x.indexOf(':') + 1) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const has = (events: string[], prefix: string): boolean =>
  events.some((x) => x.slice(x.indexOf(':') + 1).startsWith(prefix));

/** The perch, two level shots at `a` and `b`, then a wait. */
const shots = (a: number, b: number): WaypointAction[] => [
  ...toPerch,
  { kind: 'waitUntil', tick: a },
  { kind: 'fire' },
  { kind: 'waitUntil', tick: b },
  { kind: 'fire' },
  { kind: 'wait', ticks: 240 },
];

/** A bait parked east of the perch plate (its haul never extends the perch). */
const farBait: Clone = { actions: [{ kind: 'runTo', x: 800 }] };
/** Onto step-w's west end by 620. */
const toStep: WaypointAction[] = [
  { kind: 'runTo', x: 580 },
  { kind: 'jumpTo', x: 640, holdJumpTicks: 10 },
  { kind: 'runTo', x: 634 },
  { kind: 'waitUntil', tick: 620 },
];

/** A hop straight up (Jump held `hold` ticks) with a level shot `at` in. */
const hopFire = (hold: number, at: number): InputBitmask[] =>
  Array.from({ length: 30 }, (_, t) => {
    let inp: InputBitmask = t < hold ? INPUT_JUMP : INPUT_NONE;
    if (t === at) inp |= INPUT_FIRE;
    return inp;
  });

void describe('Daily 78 · Thief’s Heist', () => {
  void it('breaks the Pickpocket at 697 and the Heist with the Sack Snatch at 1400', () => {
    const a = play(0, p1.clones, p1.finalPlayer);
    assert.equal(a.sim.status, 'escaped', a.sim.failReason);
    // The hook glyph over slot 1 at 9.25 s, the theft at 10.0 s.
    assert.equal(at(a.events, 'thief-mark:0'), 555);
    assert.equal(at(a.events, 'thief-theft:0:haul'), 600);
    // The stagger leaves before the shutter lifts (633) and lands at 657,
    // the bait on the plate: it stalls there and the shutter stays open.
    assert.equal(at(a.events, 'shot-fired:-1:stun:0'), 601);
    assert.equal(at(a.events, 'switch-on:p-shutter'), 633);
    assert.equal(at(a.events, 'thief-stagger:-1'), 657);
    assert.equal(at(a.events, 'clone-fractured:0:stall'), 657);
    assert.equal(has(a.events, 'switch-off:p-shutter'), false);
    assert.equal(Math.round(a.sim.ghosts[0]!.x), 1408);
    assert.equal(at(a.events, 'thief-seal:knot:-1:1'), 697);
    assert.equal(at(a.events, 'phase-cleared:0'), 697);

    const b = play(1, p2.clones, p2.finalPlayer);
    assert.equal(b.sim.status, 'escaped', b.sim.failReason);
    // Echo 1 latches the gallery lever on its way to the bait spot.
    assert.equal(at(b.events, 'lever-flipped:lever-gal:left'), 279);
    assert.equal(at(b.events, 'thief-theft:0:haul'), 480);
    assert.equal(at(b.events, 'thief-stagger:-1'), 537);
    assert.equal(at(b.events, 'thief-seal:knot:-1:1'), 577);
    // Theft 2 takes the perch keeper off its plate; you stagger it from
    // the east ledge after the white rim, and it stalls on the floor.
    assert.equal(at(b.events, 'thief-theft:1:haul'), 960);
    assert.equal(at(b.events, 'clone-fractured:1:stall'), 1002);
    assert.equal(at(b.events, 'thief-seal:knot:-1:2'), 1037);
    // Six seconds on she hoists the sack (0.6 s), then gloats.
    assert.equal(at(b.events, 'thief-hoist'), 1326);
    assert.equal(at(b.events, 'thief-gloat'), 1362);
    assert.equal(
      at(b.events, 'chain-hooked:-1:shackle:thief-drawstring'),
      1398
    );
    assert.equal(at(b.events, 'chain-tied:-1:post:post-snatch'), 1400);
    assert.equal(at(b.events, 'thief-seal:snatch:-1:3'), 1400);
    assert.equal(at(b.events, 'thief-defeated'), 1400);
    assert.deepEqual(thiefSealsIntact(b.sim), [false, false, false, false]);

    const sol = solveLevelWithScript(DAILY_078, DAILY_078_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 2099);
    const v = verifySegmentedRun(DAILY_078, sol.segments ?? []);
    assert.equal(v.escaped, true, v.failReason);
  });

  void it('fires the stagger into the closed shutter: a 0.57 s window from 589', () => {
    const ok = (t: number): boolean =>
      play(0, p1.clones, shots(t, t + 40)).sim.status === 'escaped';
    assert.equal(ok(588), false);
    assert.equal(ok(589), true);
    assert.equal(ok(622), true);
    assert.equal(ok(623), false);
    // A tick early, the arrow snaps on the shutter a tick before it lifts.
    const early = play(0, p1.clones, shots(588, 628));
    assert.equal(at(early.events, 'arrow-snap:1560:301'), 633);
    // A tick late, the stagger lands as the bait steps off the plate: it
    // stalls past it, the shutter slams and the seal arrow snaps on it.
    const late = play(0, p1.clones, shots(623, 663));
    assert.equal(at(late.events, 'switch-off:p-shutter'), 680);
    assert.equal(at(late.events, 'thief-stagger:-1'), 680);
    assert.equal(at(late.events, 'arrow-snap:1560:301'), 708);
    // Reacting to the shutter lifting (633) is always too late: the arrow
    // meets it closing again, and the bait walks on into the sack.
    const react = play(0, p1.clones, shots(633, 673));
    assert.equal(at(react.events, 'arrow-snap:1582:301'), 681);
    assert.equal(has(react.events, 'thief-stagger'), false);
    assert.equal(at(react.events, 'thief-bagged:0'), 729);
  });

  void it('takes slot 1 by index: the perch keeper there drops you', () => {
    const swapped = play(0, [keeper!, bait!], p1.finalPlayer);
    assert.notEqual(swapped.sim.status, 'escaped');
    assert.equal(at(swapped.events, 'thief-theft:0:haul'), 600);
    assert.equal(at(swapped.events, 'switch-off:p-perch'), 624);
  });

  void it('bags an unstaggered haul: Gorge, a white knot for the attempt', () => {
    const r = play(0, p1.clones, [...toPerch, { kind: 'wait', ticks: 900 }]);
    assert.equal(at(r.events, 'thief-bagged:0'), 729);
    assert.equal(r.sim.ghosts[0]!.alive, false);
    assert.equal(r.sim.thief?.heist?.gorged, true);
    assert.match(thiefBar(r.sim).status, /Gorged/);
    // In the Heist, an unstaggered second haul hops the stalled bait on the
    // shutter plate and is bagged at 22.2 s.
    const upToStagger2 = p2.finalPlayer.slice(
      0,
      p2.finalPlayer.findIndex((a) => a.kind === 'waitUntil' && a.tick === 980)
    );
    const h = play(1, p2.clones, [
      ...upToStagger2,
      { kind: 'waitUntil', tick: 1500 },
    ]);
    assert.equal(at(h.events, 'thief-theft:1:haul'), 960);
    assert.equal(at(h.events, 'thief-bagged:1'), 1330);
    assert.equal(has(h.events, 'thief-gloat'), false);
  });

  void it('one echo is not enough in the Pickpocket (and was with the doc’s reading ledge)', () => {
    // The doc's reading ledge (y 360, x 880–1000): a jump on its east end
    // puts your arrow at knot height within the bow's 720 px. One echo
    // (the bait) and two jump-shots broke the phase.
    const docLedge: LevelDef = {
      ...DAILY_078,
      platforms: [...DAILY_078.platforms, ledge('ledge-w', 880, 360, 120)],
    };
    const jumpShots: WaypointAction[] = [
      { kind: 'runTo', x: 580 },
      { kind: 'jumpTo', x: 680, holdJumpTicks: 10 },
      { kind: 'runTo', x: 730 },
      { kind: 'jumpTo', x: 900, holdJumpTicks: 12 },
      { kind: 'runTo', x: 994 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 595 },
    ];
    const cheese = playRaw(docLedge, 0, [bait!], jumpShots, 595, [
      ...hopFire(4, 3),
      ...new Array<InputBitmask>(20).fill(INPUT_NONE),
      ...hopFire(4, 3),
      ...new Array<InputBitmask>(200).fill(INPUT_NONE),
    ]);
    assert.equal(cheese.sim.status, 'escaped', cheese.sim.failReason);
    assert.equal(at(cheese.events, 'thief-stagger:-1'), 667);
    assert.equal(at(cheese.events, 'thief-seal:knot:-1:1'), 717);

    // Here the climb is step-w (60 up) then the perch (100 up): every hop
    // from step-w at knot height stays out of the bow's range, even with
    // the perch retracted. Furthest east the runner's arrow line is at
    // knot height: centre 918 (it must be 970 to carry to the knot).
    let furthest = 0;
    for (const run of [0, 10, 20, 25, 30, 35, 40, 45]) {
      for (const hold of [2, 6, 10, 16, 30]) {
        const tail: InputBitmask[] = [
          ...new Array<InputBitmask>(run).fill(INPUT_RIGHT),
          ...Array.from({ length: 70 }, (_, t) =>
            t < hold ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT
          ),
        ];
        playRaw(DAILY_078, 0, [farBait], toStep, 620, tail, (sim) => {
          const cy = sim.player.y + 19;
          const cx = sim.player.x + 14;
          if (cy >= 290 && cy <= 330) furthest = Math.max(furthest, cx);
        });
      }
    }
    assert.ok(furthest < 960, `knot height at x ${furthest}`);
  });

  void it('caps a stall pedestal under the east ledge (the doc’s ledge left one open)', () => {
    // Stagger early (589): the bait stalls at the plate's west end (1375).
    // You drop off the perch, climb onto the stall and jump.
    const climb = (stand: number): WaypointAction[] => [
      ...toPerch,
      { kind: 'waitUntil', tick: 589 },
      { kind: 'fire' },
      { kind: 'runTo', x: 1160 },
      { kind: 'runTo', x: 1330 },
      { kind: 'jumpTo', x: stand, holdJumpTicks: 12 },
      { kind: 'runTo', x: stand },
      { kind: 'jump', holdJumpTicks: 30 },
    ];
    const reach = (level: LevelDef): number => {
      let best = 999;
      play(0, p1.clones, climb(1372), level, (sim) => {
        const g = sim.ghosts[0]!;
        const p = sim.player;
        if (p.x + 28 > g.x && p.x < g.x + 28 && p.y < g.y) {
          best = Math.min(best, p.y + 19);
        }
      });
      return best;
    };
    // The east ledge spans the plate and 40 px west of it: whoever stands
    // on a stall anywhere on the plate has it overhead.
    assert.equal(reach(DAILY_078), 359);
    // With the doc's east ledge (x 1400–1520) your arrow line reached the
    // knot's band (290–330) from the same stall.
    const docLedgeE: LevelDef = {
      ...DAILY_078,
      platforms: DAILY_078.platforms.map((p) =>
        p.id === 'ledge-e' ? { ...p, x: 1400, width: 120 } : p
      ),
    };
    assert.ok(reach(docLedgeE) <= 330);
  });

  void it('takes only level shots in the knot: 45° shots clank on the sack', () => {
    // From the floor around the shutter, during the haul with the shutter
    // shut, jumping or not: the sack takes every rising arrow.
    let staggers = 0;
    let clanks = 0;
    for (const cx of [1546, 1580, 1614, 1616, 1620, 1640]) {
      for (const rel of [8, 16, 20, 24, 27]) {
        const prefix: WaypointAction[] = [
          { kind: 'runTo', x: cx, maxTicks: 600 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 605 },
        ];
        const tail = Array.from({ length: 60 }, (_, t) => {
          let inp: InputBitmask = t < 30 ? INPUT_JUMP : INPUT_NONE;
          if (t < rel) inp |= INPUT_FIRE;
          return inp;
        });
        const r = playRaw(DAILY_078, 0, p1.clones, prefix, 605, tail);
        if (has(r.events, 'thief-stagger')) staggers += 1;
        if (has(r.events, 'thief-snap:sack')) clanks += 1;
      }
    }
    assert.equal(staggers, 0);
    assert.ok(clanks >= 25, `${clanks} clanks`);
  });

  void it('kills you if you ride a stolen echo', () => {
    const r = play(0, p1.clones, [
      { kind: 'runTo', x: 1210 },
      { kind: 'jumpTo', x: 1250, holdJumpTicks: 12 },
      { kind: 'waitUntil', tick: 640 },
    ]);
    assert.equal(r.sim.status, 'failed');
    assert.equal(r.sim.failCause, 'thief');
    assert.equal(at(r.events, 'thief-theft:0:haul'), 600);
  });

  void it('snaps Anchor Arrows on the east ledge and the shutter (iron)', () => {
    // An anchor ring under the east ledge or on the shutter's face would
    // be a chain ring to swing up from, or to hang at knot height.
    const r = play(
      0,
      [bait!],
      [
        { kind: 'runTo', x: 1214 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'runTo', x: 1500 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'wait', ticks: 30 },
      ]
    );
    assert.equal(has(r.events, 'anchor-embedded'), false);
    assert.equal(
      r.events.filter((e) => e.includes('anchor-snapped')).length,
      2
    );
  });

  void it('needs the second theft in the Heist: empty-handed, she never gloats', () => {
    // The perch keeper leaves its plate once you've crossed, hops the
    // stalled bait and walks into her (shot) before 16 s: slot 2 is empty
    // when she reaches for it.
    const gone: Clone = {
      actions: [
        { kind: 'runTo', x: 540 },
        { kind: 'waitUntil', tick: 640 },
        { kind: 'runTo', x: 1366 },
        { kind: 'jumpTo', x: 1480 },
        { kind: 'runTo', x: 1760, maxTicks: 400 },
      ],
    };
    const r = play(1, [p2.clones[0]!, gone], p2.finalPlayer);
    assert.notEqual(r.sim.status, 'escaped');
    assert.equal(at(r.events, 'thief-seal:knot:-1:1'), 577);
    assert.equal(at(r.events, 'clone-shot:1:thief'), 958);
    assert.equal(at(r.events, 'thief-empty:2'), 960);
    // No haul, no exposure, no gloat: the next arrows snap on a shut knot.
    assert.equal(has(r.events, 'thief-snap:shut'), true);
    assert.equal(has(r.events, 'thief-hoist'), false);
    assert.equal(has(r.events, 'thief-gloat'), false);
    assert.equal(has(r.events, 'thief-seal:knot:-1:2'), false);
  });

  void it('breaks the Phase Break only with the drawstring tied at the post', () => {
    const upToGloat = p2.finalPlayer.slice(
      0,
      p2.finalPlayer.findIndex((a) => a.kind === 'waitForShackle')
    );
    // A knot arrow in the ring's window snaps: the drawstring is the way.
    const arrow = play(1, p2.clones, [
      ...upToGloat,
      { kind: 'wait', ticks: 32 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 200 },
    ]);
    assert.notEqual(arrow.sim.status, 'escaped');
    assert.equal(at(arrow.events, 'thief-snap:snatch:-1'), 1419);
    // Hooked but never tied: the window shuts, the ring goes, the chain
    // breaks with it.
    const held = play(1, p2.clones, [
      ...upToGloat,
      {
        kind: 'waitForShackle',
        id: 'thief-drawstring',
        until: 'hookable',
        maxTicks: 120,
      },
      { kind: 'chain', action: 'fire' },
      { kind: 'wait', ticks: 200 },
    ]);
    assert.notEqual(held.sim.status, 'escaped');
    assert.equal(
      at(held.events, 'chain-hooked:-1:shackle:thief-drawstring'),
      1398
    );
    assert.equal(at(held.events, 'thief-window-shut'), 1535);
  });

  void it('keeps the gallery lever and bridge to the Heist', () => {
    const a = createInitialSimulation(DAILY_078, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(
      a.level.platforms.some((p) => p.id === 'bridge-gal'),
      false
    );
    assert.equal(a.level.levers?.length ?? 0, 0);
    const b = createInitialSimulation(DAILY_078, [], 'hooded-runner', {
      segment: 1,
    });
    assert.equal(
      b.level.platforms.some((p) => p.id === 'bridge-gal'),
      true
    );
    assert.equal(b.level.levers?.length, 1);
  });
});
