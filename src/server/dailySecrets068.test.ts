import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
} from '../shared/api';
import { ledge } from '../shared/chambers/build';
import { DAILY_068, DAILY_068_SOLUTION } from '../shared/chambers/daily068';
import type { LevelDef, Point } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import { beamStoppers, traceRay } from '../shared/prisms';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-068 · Kaleidoscope: no secrets (the doc places no gold). These checks
 * pin the design (the ray's route through each turn, both fuses, the shot
 * from the west) and keep the cheese routes found in the build closed: two
 * echoes on D2 (the doc's ledge), an echo turning P1 from the gallery, a
 * shot or a reel at P1 from east of C2, an anchor into D2, and a stack on
 * the spawn pad into the emitter's beam.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solves a script and replays it: verified escape and every event by tick. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick} ${e}`);
  }
  const escaped =
    sol.escaped && verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { escaped, events, sim };
};

/** The ticks of every event starting with `prefix`. */
const at = (events: string[], prefix: string): number[] =>
  events
    .filter((e) => e.split(' ')[1]!.startsWith(prefix))
    .map((e) => Number(e.split(' ')[0]));

const has = (events: string[], prefix: string): boolean =>
  at(events, prefix).length > 0;

/** Step back off the spawn pad into the gallery (you and your echo). */
const drop: WaypointAction = { kind: 'runTo', x: 46, maxTicks: 120 };

/** Echo 2's job: up echo 1's head onto LB, turn P2 and take D2. */
const climber: WaypointAction[] = [
  drop,
  { kind: 'runTo', x: 1700, maxTicks: 600 },
  { kind: 'jumpTo', x: 1744 },
  { kind: 'jumpTo', x: 1790 },
  { kind: 'runTo', x: 1774 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', up: true },
  { kind: 'wait', ticks: 60 },
];

/** Echo 1 as the step only: it never leaves LB's face. */
const stepOnly: WaypointAction[] = [
  drop,
  { kind: 'runTo', x: 1744, maxTicks: 600 },
  { kind: 'wait', ticks: 600 },
];

/** You wait west of C1, then run for the exit on the first flash. */
const dash: WaypointAction[] = [
  { kind: 'runTo', x: 418 },
  { kind: 'waitForLaser', laserId: 'kal', on: false, maxTicks: 900 },
  { kind: 'runTo', x: 1360, maxTicks: 400 },
];

/** You cross C1 and C2 in blackout 1, into the pocket before C3. */
const pastC2 = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 418 },
  { kind: 'waitForLaser', laserId: 'kal', on: false, maxTicks: 900 },
  { kind: 'runTo', x, maxTicks: 200 },
];

const withoutSheaths: LevelDef = {
  ...DAILY_068,
  prisms: (DAILY_068.prisms ?? []).filter((p) => !p.sealed),
};

/**
 * Spawned at (x, feet) facing `dir`, you hold Fire 16 ticks, then release:
 * standing (`jump` < 0) or `jump` ticks into a jump. Whether P1 turned.
 */
const turnsP1 = (x: number, feet: number, dir: 1 | -1, jump: number) => {
  const sim = createInitialSimulation(
    { ...DAILY_068, spawn: { x, y: feet - 38 } },
    []
  );
  let turned = false;
  const step = (inp: number) => {
    stepSimulation(sim, inp);
    if (sim.events.some((e) => e.startsWith('prism-turn:p1:'))) turned = true;
  };
  step(dir > 0 ? INPUT_RIGHT : INPUT_LEFT);
  for (let i = 0; i < 16; i += 1) step(INPUT_FIRE);
  for (let i = 0; i <= jump; i += 1) step(INPUT_FIRE | INPUT_JUMP);
  for (let i = 0; i < 90 && sim.status === 'running'; i += 1) step(INPUT_NONE);
  return turned;
};

const path = (angles: Record<string, number>): Point[] =>
  traceRay(
    DAILY_068,
    DAILY_068.lasers[0]!.ray!,
    angles,
    beamStoppers(DAILY_068.platforms),
    1920,
    540
  ).path;

void describe('Daily 68 · Kaleidoscope', () => {
  void it('folds one ray across the walkway five times; each turn cuts the rest', () => {
    const route = (angles: Record<string, number>) =>
      path(angles).map((p) => `${p.x},${p.y}`);
    const upToP1 = ['20,80', '440,80', '440,300', '760,300', '760,80'];
    const toP2 = ['1160,80', '1160,300', '1520,300', '1520,80'];
    assert.deepEqual(route({}), [...upToP1, ...toP2, '1760,80', '1760,240']);
    // P2 to SE: C5 goes; D2 crosses the glass and lands on LB.
    assert.deepEqual(route({ p2: 45 }), [...upToP1, ...toP2, '1800,360']);
    // P1 to SE: C3, C4 and D2 go; D1 passes between the sheaths to the
    // gallery floor.
    assert.deepEqual(route({ p1: 45, p2: 45 }), [...upToP1, '1160,480']);
  });

  void it('plays two fuses: echo 2 takes D2, you fire P1 from the west, echo 1 takes D1', () => {
    const run = play(DAILY_068, DAILY_068_SOLUTION);
    assert.equal(run.escaped, true);
    const { events, sim } = run;
    // Echo 2 fires from LB and its own turned beam comes back into it.
    assert.deepEqual(at(events, 'shot-fired:1:stun:45'), [576]);
    assert.deepEqual(at(events, 'prism-turn:p2:45:arrow'), [610]);
    assert.deepEqual(at(events, 'clone-shorted:1:kal'), [610]);
    // You fire after the relight; P1 turns into echo 1 in the gallery.
    assert.deepEqual(at(events, 'laser-restored:kal'), [730, 885]);
    assert.deepEqual(at(events, 'shot-fired:-1:stun:45'), [748]);
    assert.deepEqual(at(events, 'prism-turn:p1:45:arrow'), [765]);
    assert.deepEqual(at(events, 'clone-shorted:0:kal'), [765]);
    assert.deepEqual(at(events, 'level-escaped'), [929]);
    assert.ok(!has(events, 'clone-fractured'), 'no echo snags');
    assert.deepEqual(
      sim.ghosts.map((g) => [g.fate, Math.round(g.x), Math.round(g.y)]),
      [
        ['shattered', 1118, 442],
        ['shattered', 1756, 322],
      ]
    );
  });

  void it('drops an echo recorded on the walkway through the glass, where it snags', () => {
    // You walk east on the now glass and die at C1; your echo falls into
    // the gallery at once, walks on under you and stalls.
    const run = play(DAILY_068, {
      clones: [{ actions: [{ kind: 'runTo', x: 1130, maxTicks: 300 }] }],
      finalPlayer: [{ kind: 'wait', ticks: 200 }],
    });
    const echo = run.sim.ghosts[0]!;
    assert.equal(echo.y > 400, true, 'in the gallery');
    assert.ok(has(run.events, 'clone-fractured:0:stall'));
    assert.ok(!has(run.events, 'clone-shorted'), 'it never reached C1');
  });

  void it('lets only an echo on an older echo onto LB, so D2 takes one fuse', () => {
    // Both echoes on LB: the second shatters as the first blackout ends,
    // 240 dark ticks, and you walk C1, C2 and C3 with P1 never turned.
    const lb = (x: number, fire: boolean): WaypointAction[] => [
      drop,
      { kind: 'runTo', x: 1790, maxTicks: 600 },
      { kind: 'jumpTo', x },
      { kind: 'runTo', x },
      ...(fire
        ? [
            { kind: 'face', dir: -1 } as const,
            { kind: 'fire', up: true } as const,
          ]
        : []),
      { kind: 'wait', ticks: 500 },
    ];
    const both: Part = {
      clones: [{ actions: lb(1810, true) }, { actions: lb(1830, false) }],
      finalPlayer: dash,
    };
    const run = play(DAILY_068, both);
    assert.equal(run.escaped, false);
    assert.ok(!has(run.events, 'prism-turn'), 'nobody reached LB');
    // On the doc's ledge (an 80 px one-way hop) it cleared.
    const docLedge: LevelDef = {
      ...DAILY_068,
      platforms: [
        ...DAILY_068.platforms.filter((p) => p.id !== 'kl-lb'),
        ledge('kl-lb', 1780, 400, 100),
      ],
    };
    const doc = play(docLedge, both);
    assert.equal(doc.escaped, true);
    assert.deepEqual(at(doc.events, 'clone-shorted'), [590, 710]);
    assert.ok(!has(doc.events, 'prism-turn:p1'));
  });

  void it('keeps every floor jump in the gallery off D2', () => {
    const turned: LevelDef = {
      ...DAILY_068,
      prisms: (DAILY_068.prisms ?? []).map((p) =>
        p.id === 'p2' ? { ...p, angle: 45 } : p
      ),
    };
    for (let x = 1600; x <= 1740; x += 2) {
      for (const dir of [INPUT_NONE, INPUT_LEFT, INPUT_RIGHT]) {
        const sim = createInitialSimulation(
          { ...turned, spawn: { x, y: 442 } },
          []
        );
        for (let i = 0; i < 70 && sim.status === 'running'; i += 1) {
          stepSimulation(sim, (i < 18 ? INPUT_JUMP : INPUT_NONE) | dir);
        }
        assert.equal(sim.status, 'running', `x ${x}`);
      }
    }
  });

  void it('snaps every arrow climbing D1 toward P1 on a sheath', () => {
    // From the gallery (where D1 lands) and from the walkway east of C2,
    // standing and at every point of a jump.
    for (let x = 960; x <= 1170; x += 3) {
      for (let k = -1; k <= 36; k += 1) {
        assert.equal(turnsP1(x, 480, -1, k), false, `gallery ${x} ${k}`);
      }
    }
    for (let x = 764; x <= 930; x += 3) {
      for (let k = -1; k <= 36; k += 1) {
        assert.equal(turnsP1(x, 240, -1, k), false, `walkway ${x} ${k}`);
      }
    }
    // From the west, between C1 and C2, a 45° shot reaches it.
    assert.equal(turnsP1(570, 240, 1, -1), true);
    assert.equal(turnsP1(632, 240, 1, -1), true);
  });

  void it('stops an echo turning P1 from the gallery (two D1 fuses in a row)', () => {
    // Echo 1 fires from D1's landing and takes the beam; echo 2 stands
    // there too. Without the sheaths: 240 dark ticks, P2 never turned.
    const d1: Part = {
      clones: [
        {
          actions: [
            drop,
            { kind: 'runTo', x: 1130, maxTicks: 600 },
            { kind: 'face', dir: -1 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 400 },
          ],
        },
        {
          actions: [
            drop,
            { kind: 'runTo', x: 1134, maxTicks: 600 },
            { kind: 'wait', ticks: 600 },
          ],
        },
      ],
      finalPlayer: dash,
    };
    const run = play(DAILY_068, d1);
    assert.equal(run.escaped, false);
    assert.ok(!has(run.events, 'prism-turn'));
    assert.ok(has(run.events, 'arrow-snap:802:139'), 'on sheath B');
    const open = play(withoutSheaths, d1);
    assert.equal(open.escaped, true);
    assert.deepEqual(at(open.events, 'clone-shorted'), [394, 514]);
  });

  void it('leaves no shot at P1 from east of C2 (the doc’s trap)', () => {
    // Cross C1 and C2 in blackout 1, fire up D1 from x 878 and run east
    // off it during the flight: echo 1 was only a step.
    const dodge: Part = {
      clones: [{ actions: stepOnly }, { actions: climber }],
      finalPlayer: [
        ...pastC2(892),
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 960, maxTicks: 40 },
        { kind: 'waitForPrism', id: 'p1', angle: 45, maxTicks: 60 },
        { kind: 'runTo', x: 1360, maxTicks: 400 },
      ],
    };
    const run = play(DAILY_068, dodge);
    assert.equal(run.escaped, false);
    assert.ok(!has(run.events, 'prism-turn:p1'));
    const open = play(withoutSheaths, dodge);
    assert.equal(open.escaped, true);
    assert.deepEqual(at(open.events, 'prism-turn:p1'), [766]);
    assert.ok(!has(open.events, 'clone-shorted:0'), 'echo 1 never a fuse');
  });

  void it('gives P1 no collar: a reel from just east of D1 turned it to SE', () => {
    const reel: Part = {
      clones: [{ actions: stepOnly }, { actions: climber }],
      finalPlayer: [
        ...pastC2(944),
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'waitForPrism', id: 'p1', angle: 45, maxTicks: 60 },
        { kind: 'runTo', x: 1360, maxTicks: 400 },
      ],
    };
    const run = play(DAILY_068, reel);
    assert.equal(run.escaped, false);
    assert.ok(!has(run.events, 'chain-hooked'));
    const collar: LevelDef = {
      ...DAILY_068,
      prisms: (DAILY_068.prisms ?? []).map((p) =>
        p.id === 'p1' ? { ...p, hookable: true } : p
      ),
    };
    const doc = play(collar, reel);
    assert.equal(doc.escaped, true);
    assert.deepEqual(at(doc.events, 'prism-turn:p1:45:chain'), [769]);
  });

  void it('takes no Anchor Arrow in its crystal, so echo 1 can’t hang in D2', () => {
    // After its step job echo 1 anchors the walkway's underside, hooks
    // the ring and reels up into D2: a second D2 blackout for C3.
    const hang: Part = {
      clones: [
        {
          actions: [
            drop,
            { kind: 'runTo', x: 1744, maxTicks: 600 },
            { kind: 'waitUntil', tick: 540 },
            { kind: 'runTo', x: 1524, maxTicks: 300 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 640 },
            { kind: 'fire', up: true, arrow: 'anchor' },
            { kind: 'wait', ticks: 30 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 80 },
            { kind: 'wait', ticks: 200 },
          ],
        },
        { actions: climber },
      ],
      finalPlayer: dash,
    };
    const run = play(DAILY_068, hang);
    assert.equal(run.escaped, false);
    assert.ok(has(run.events, 'anchor-snapped:0'));
    const stone: LevelDef = {
      ...DAILY_068,
      platforms: DAILY_068.platforms.map((p) =>
        p.material === 'crystal' ? { ...p, material: 'stone' } : p
      ),
    };
    const doc = play(stone, hang);
    assert.equal(doc.escaped, true);
    assert.ok(has(doc.events, 'anchor-embedded:anchor-1:0:1729:260:kl-wc'));
    assert.deepEqual(at(doc.events, 'clone-shorted'), [610, 754]);
    assert.ok(!has(doc.events, 'prism-turn:p1'));
  });

  void it('hoods the spawn pad, so a stack there can’t reach the emitter’s beam', () => {
    // Echo 2 jumps from echo 1's head on the pad into the beam at y 80: a
    // blackout with no prism turned, then echo 1 walks to D1's landing.
    const stack: Part = {
      clones: [
        {
          actions: [
            { kind: 'wait', ticks: 120 },
            drop,
            { kind: 'runTo', x: 1130, maxTicks: 600 },
          ],
        },
        {
          actions: [
            { kind: 'runTo', x: 140 },
            { kind: 'jumpTo', x: 96 },
            { kind: 'wait', ticks: 5 },
            { kind: 'jump' },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 418 },
        { kind: 'waitForLaser', laserId: 'kal', on: false, maxTicks: 900 },
        { kind: 'runTo', x: 620 },
        { kind: 'waitForLaser', laserId: 'kal', on: true, maxTicks: 200 },
        { kind: 'waitUntil', tick: 520 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1360, maxTicks: 400 },
      ],
    };
    const run = play(DAILY_068, stack);
    assert.equal(run.escaped, false);
    assert.ok(!has(run.events, 'clone-shorted'));
    const bare: LevelDef = {
      ...DAILY_068,
      platforms: DAILY_068.platforms.filter((p) => p.id !== 'kl-hood'),
    };
    const doc = play(bare, stack);
    assert.equal(doc.escaped, true);
    assert.deepEqual(at(doc.events, 'clone-shorted'), [77, 555]);
    assert.ok(!has(doc.events, 'prism-turn:p2'));
  });
});
