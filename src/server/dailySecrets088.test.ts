import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_NONE } from '../shared/api';
import { DAILY_088, DAILY_088_SOLUTION } from '../shared/chambers/daily088';
import type { LevelDef } from '../shared/levels';
import {
  bladeCenter,
  bladeHitsBox,
  pendulumSwingAngle,
  type PendulumDef,
} from '../shared/pendulums';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  MOVE_SPEED,
  createInitialSimulation,
  skyStartTickInto,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
} from '../shared/simulation';

/**
 * daily-088 · The Long Night: no secrets (the doc places no gold). These
 * checks pin the design: four segments under one eclipse that beacons
 * don't reset, every trick tied to its part of the sky, and the cheese
 * routes found in the build kept shut.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
const segment = (i: number): Part => DAILY_088_SOLUTION.segments![i]!;

/** The chamber tick each scripted segment starts on (its commits summed). */
const SKY = [0, 981, 1506, 2353];

/** Solves one segment's script under a sky and plays its final run. */
const play = (level: LevelDef, seg: number, part: Part, sky = SKY[seg]!) => {
  const sol = solveLevelWithScript(level, part, seg, [], sky);
  const options = { segment: seg, skyStartTick: sky };
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, options);
  const sim = createInitialSimulation(
    level,
    sol.ghostRuns,
    'hooded-runner',
    options
  );
  const out: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push(`${sim.tick}:${e}`);
  }
  return { sol, sim, out, escaped: sol.escaped && v.escaped };
};

const tickOf = (out: string[], event: string): number => {
  const hit = out.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

const has = (out: string[], event: string): boolean => tickOf(out, event) > 0;

/** Off FL3b, up the step onto HL4. */
const upHl4: WaypointAction[] = [
  { kind: 'runTo', x: 5800 },
  { kind: 'jumpTo', x: 5920 },
  { kind: 'jumpTo', x: 6000 },
];

/**
 * Every route a lone runner has past these blades on the flat floor (420):
 * each tick step forward, back or stand, or start a jump of any height;
 * with `roof`, no jump rises past it (the tunnel). Waiting at `x0` is safe
 * at any tick. Whether any route reaches `x1` alive. Kinematic: the jump
 * arcs are recorded from the engine and a blade cuts only on the exact tick.
 */
const runnerGetsPast = (
  blades: PendulumDef[],
  x0: number,
  x1: number,
  roof: number | null
): boolean => {
  // The engine's jump arcs, for each hold of the jump key (1–20 ticks).
  const flat: LevelDef = {
    ...DAILY_088,
    segments: undefined,
    pendulums: [],
    riftFields: [],
    platforms: [
      { id: 'f', x: 0, y: 420, width: 2000, height: 120, style: 'stone' },
    ],
  };
  const arcs: number[][] = [];
  for (let h = 1; h <= 20; h += 1) {
    const sim = createInitialSimulation(flat, []);
    for (let i = 0; i < 5; i += 1) stepSimulation(sim, INPUT_NONE);
    const y0 = sim.player.y;
    const arc: number[] = [];
    for (let i = 0; i < 120; i += 1) {
      stepSimulation(sim, i < h ? INPUT_JUMP : INPUT_NONE);
      arc.push(sim.player.y - y0);
      if (i > 2 && sim.player.onGround) break;
    }
    arcs.push(arc);
  }
  const step = MOVE_SPEED / 60;
  const cells = Math.ceil((x1 - x0) / step) + 2;
  const longest = Math.max(...arcs.map((a) => a.length));
  const slots = 1 + arcs.length * longest;
  // Where each blade is this tick (set at the top of each tick).
  let centres = blades.map((b) => bladeCenter(b, pendulumSwingAngle(b, 0)));
  const cut = (x: number, dy: number): boolean => {
    const y = 420 - ACTOR_HEIGHT + dy;
    if (roof !== null && y < roof) return true;
    return centres.some((c) =>
      bladeHitsBox(c, x, y, ACTOR_WIDTH, ACTOR_HEIGHT)
    );
  };
  // A sparse frontier of (cell, slot) states; slot 0 is on the ground.
  let cur = [0];
  // Waiting at x0 covers every start tick: three swings are plenty.
  const horizon = 3 * Math.max(...blades.map((b) => b.period)) + 200;
  for (let t = 1; t < horizon; t += 1) {
    centres = blades.map((b) => bladeCenter(b, pendulumSwingAngle(b, t)));
    const seen = new Uint8Array(cells * slots);
    const next: number[] = [];
    const add = (id: number): void => {
      if (seen[id]) return;
      seen[id] = 1;
      next.push(id);
    };
    for (const id of cur) {
      const k = Math.floor(id / slots);
      const s = id % slots;
      for (const d of [-1, 0, 1]) {
        const nk = k + d;
        if (nk < 0) continue;
        if (nk >= cells - 1) return true;
        const x = x0 + nk * step;
        if (s === 0) {
          if (nk === 0 || !cut(x, 0)) add(nk * slots);
          arcs.forEach((arc, h) => {
            if (!cut(x, arc[0]!)) add(nk * slots + 1 + h * longest);
          });
          continue;
        }
        const h = Math.floor((s - 1) / longest);
        const i = (s - 1) % longest;
        const arc = arcs[h]!;
        if (i + 1 >= arc.length) {
          if (!cut(x, 0)) add(nk * slots);
        } else if (!cut(x, arc[i + 1]!)) {
          add(nk * slots + 1 + h * longest + i + 1);
        }
      }
    }
    cur = next;
  }
  return false;
};

/** Segment 1's first blade alone (nothing else reaches PD1's perch). */
const HOURS: LevelDef = {
  ...DAILY_088,
  width: 1920,
  segments: [DAILY_088.segments![0]!],
  platforms: DAILY_088.platforms.filter((p) => p.x < 1920),
  pendulums: DAILY_088.pendulums!.filter((p) => p.id === 'pd1'),
  riftFields: DAILY_088.riftFields!.filter((f) => f.id === 'rf1'),
  lamps: DAILY_088.lamps!.filter((l) => l.id === 'l1'),
  targets: [],
  switches: [],
};

/** One echo jumps onto PD1's perch at `tick`: does it hold the blade? */
const perchHolds = (tick: number, sky: number): boolean => {
  const sol = solveLevelWithScript(
    HOURS,
    {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 340 },
            { kind: 'waitUntil', tick },
            { kind: 'jumpTo', x: 402 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [],
    },
    0,
    [],
    sky
  );
  const sim = createInitialSimulation(HOURS, sol.ghostRuns, 'hooded-runner', {
    segment: 0,
    skyStartTick: sky,
  });
  while (sim.tick < tick + 140) {
    stepSimulation(sim, INPUT_NONE);
    if (sim.events.includes('pendulum-halted:pd1:g0')) return true;
    if (!sim.ghosts[0]!.alive) return false;
  }
  return false;
};

void describe('Daily 88 · The Long Night', () => {
  void it('clears four segments under one sky, and the server agrees', () => {
    const sol = solveLevelWithScript(DAILY_088, DAILY_088_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 3308);
    const parts = sol.segments ?? [];
    assert.equal(parts.length, 4);
    // Each segment's sky starts on the tick the beacon before it lit.
    assert.deepEqual(
      parts.map((_, i) => skyStartTickInto(DAILY_088, parts, i)),
      SKY
    );
    const v = verifySegmentedRun(DAILY_088, parts);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.ticks, 3308);
  });

  void it('segment 1: both blades held at night, B1 lit at dawn', () => {
    const { out, escaped } = play(DAILY_088, 0, segment(0));
    assert.equal(escaped, true);
    assert.equal(tickOf(out, 'eclipse-dark'), 421);
    assert.equal(tickOf(out, 'clone-fractured:0:stall'), 480);
    assert.equal(tickOf(out, 'pendulum-halted:pd1:g0'), 491);
    assert.equal(tickOf(out, 'clone-fractured:1:stall'), 740);
    assert.equal(tickOf(out, 'pendulum-halted:pd2:g1'), 747);
    // Dawn: the lamps wake and free both blades 30 ticks later.
    assert.equal(tickOf(out, 'eclipse-light'), 901);
    assert.equal(tickOf(out, 'clone-purified:0'), 930);
    assert.equal(tickOf(out, 'pendulum-freed:pd2'), 931);
    assert.equal(tickOf(out, 'beacon-lit:0'), 981);
  });

  void it('segment 1: a blade can only be held at night', () => {
    // Any perch jump in daylight: the echo is cut before it stalls.
    for (let t = 300; t < 364; t += 1) {
      assert.equal(perchHolds(t, 900), false, `day jump at ${t}`);
    }
    // At night a 16-tick slot each swing works.
    assert.equal(perchHolds(417, 0), true);
    assert.equal(perchHolds(432, 0), true);
    assert.equal(perchHolds(433, 0), false);
  });

  void it('segment 1: the tunnels stop a lone runner jumping the blades', () => {
    const pd1 = DAILY_088.pendulums!.find((p) => p.id === 'pd1')!;
    assert.equal(runnerGetsPast([pd1], 340, 880, 340), false);
    // On the doc's open floor the same blade is jumped (tested: the search
    // finds a pass).
    assert.equal(runnerGetsPast([pd1], 340, 880, null), true);
  });

  void it('keeps every Sundial Beacon dormant in the dark', () => {
    // No blades: the runner reaches B1 at night and waits for the sun.
    const open: LevelDef = { ...DAILY_088, pendulums: [] };
    const dash: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'waitUntil', tick: 420 },
        { kind: 'runTo', x: 1880, maxTicks: 600 },
        { kind: 'waitUntil', tick: 1000 },
      ],
    };
    assert.equal(tickOf(play(open, 0, dash).out, 'beacon-lit:0'), 901);
    const plain: LevelDef = {
      ...open,
      segments: open.segments!.map((s) => ({ ...s, requiresLight: false })),
    };
    const early = tickOf(play(plain, 0, dash).out, 'beacon-lit:0');
    assert.ok(early > 0 && early < 900, `${early}`);
  });

  void it('segment 2: the corridor is safe only by day', () => {
    const { out, escaped } = play(DAILY_088, 1, segment(1));
    assert.equal(escaped, true);
    assert.ok(!out.some((e) => e.includes('feral')));
    const lit = tickOf(out, 'target-lit:t2');
    assert.ok(lit > tickOf(out, 'switch-on:p2a'));
    assert.equal(tickOf(out, 'beacon-lit:1'), 525);
    // Started in the dark, both echoes fracture Feral and hunt you.
    const dark = play(DAILY_088, 1, segment(1), 450);
    assert.equal(dark.escaped, false);
    assert.match(dark.sim.failReason, /feral/i);
  });

  void it('segment 2: you can’t light T2 yourself and still cross', () => {
    const selfShot: Part = {
      clones: [segment(1).clones[0]!],
      finalPlayer: [
        { kind: 'runTo', x: 2480 },
        { kind: 'jumpTo', x: 2600 },
        { kind: 'runTo', x: 2675 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 3800, maxTicks: 400 },
      ],
    };
    const shot = play(DAILY_088, 1, selfShot);
    assert.ok(has(shot.out, 'target-lit:t2'));
    assert.equal(shot.escaped, false);
    // With the doc's 4 s timer the same run makes it.
    const docTimer: LevelDef = {
      ...DAILY_088,
      targets: DAILY_088.targets!.map((t) => ({ ...t, ticks: 240 })),
    };
    assert.equal(play(docTimer, 1, selfShot).escaped, true);
  });

  void it('segment 2: no leap from an echo’s head clears the chasm', () => {
    for (const x of [3300, 3306]) {
      const leap: Part = {
        clones: [
          {
            actions: [
              { kind: 'runTo', x },
              { kind: 'wait', ticks: 10 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 3200 },
          { kind: 'wait', ticks: 200 },
          { kind: 'jumpTo', x },
          { kind: 'jumpTo', x: 3640, holdJumpTicks: 30 },
          { kind: 'runTo', x: 3800, maxTicks: 300 },
        ],
      };
      assert.equal(play(DAILY_088, 1, leap).escaped, false, `${x}`);
    }
  });

  void it('segment 3: night makes the step, dawn makes the key', () => {
    const { sim, out, escaped } = play(DAILY_088, 2, segment(2));
    assert.equal(escaped, true);
    assert.equal(tickOf(out, 'eclipse-dark'), 115);
    // Echo 2 stalls mid-fall over the well, 30 dark ticks into the pulse.
    assert.equal(tickOf(out, 'clone-fractured:1:stall'), 270);
    assert.equal(tickOf(out, 'eclipse-light'), 595);
    assert.equal(tickOf(out, 'clone-purified:1'), 624);
    assert.equal(tickOf(out, 'switch-on:p-key'), 637);
    assert.equal(tickOf(out, 'beacon-lit:2'), 847);
    assert.equal(sim.ghosts[1]!.y + ACTOR_HEIGHT, 520);
  });

  void it('segment 3: by day the pulsing field never stalls an echo', () => {
    // The same script in daylight: echo 2 falls straight onto the key.
    const day = play(DAILY_088, 2, segment(2), 900);
    assert.equal(day.escaped, false);
    assert.ok(has(day.out, 'switch-on:p-key'));
    assert.ok(
      !has(day.out, 'clone-fractured:1:stall') ||
        tickOf(day.out, 'clone-fractured:1:stall') >
          tickOf(day.out, 'switch-on:p-key')
    );
    // On a static field a daylight wait at HL3's end stalls echo 2 in the
    // air above the well, so the night wasn't needed for the step.
    const walkOff: Part = {
      clones: [
        segment(2).clones[0]!,
        {
          actions: [
            { kind: 'runTo', x: 4000 },
            { kind: 'jumpTo', x: 4040 },
            { kind: 'jumpTo', x: 4170 },
            { kind: 'runTo', x: 4412 },
            { kind: 'waitUntil', tick: 222 },
            { kind: 'runTo', x: 4560, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    };
    const staticRf3: LevelDef = {
      ...DAILY_088,
      riftFields: DAILY_088.riftFields!.map((f) =>
        f.id === 'rf3' ? { ...f, mode: 'static' } : f
      ),
    };
    const still = play(staticRf3, 2, walkOff, 900);
    assert.equal(tickOf(still.out, 'clone-fractured:1:stall'), 255);
    assert.ok(tickOf(still.out, 'switch-on:p-key') > 255);
    const pulsed = play(DAILY_088, 2, walkOff, 900);
    assert.ok(
      tickOf(pulsed.out, 'switch-on:p-key') <
        tickOf(pulsed.out, 'clone-fractured:1:stall') ||
        !has(pulsed.out, 'clone-fractured:1:stall')
    );
  });

  void it('segment 3: a jump from the near floor makes no usable step', () => {
    for (const [t, x] of [
      [240, 4440],
      [248, 4480],
      [244, 4520],
    ] as const) {
      const lip: Part = {
        clones: [
          {
            actions: [
              { kind: 'runTo', x: 4284 },
              { kind: 'waitUntil', tick: t },
              { kind: 'jumpTo', x, maxTicks: 120 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'runTo', x: 4284 },
          { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 400 },
          { kind: 'jumpTo', x },
          { kind: 'jumpTo', x: 4760 },
          { kind: 'runTo', x: 4880 },
          { kind: 'waitForSwitch', switchId: 'p-key', maxTicks: 900 },
          { kind: 'runTo', x: 5280, maxTicks: 300 },
          { kind: 'jumpTo', x: 5520 },
          { kind: 'runTo', x: 5720, maxTicks: 300 },
        ],
      };
      assert.equal(play(DAILY_088, 2, lip).escaped, false, `${t} ${x}`);
    }
  });

  void it('segment 4: a night stall holds PD4 and carries both of you', () => {
    const { sim, out, escaped } = play(DAILY_088, 3, segment(3));
    assert.equal(escaped, true);
    assert.equal(tickOf(out, 'clone-fractured:0:stall'), 524);
    assert.equal(tickOf(out, 'pendulum-halted:pd4:g0'), 540);
    // Echo 2 crosses the field inside 30 dark ticks: it never stalls.
    assert.ok(!has(out, 'clone-fractured:1:stall'));
    assert.equal(tickOf(out, 'switch-on:px'), 760);
    assert.equal(tickOf(out, 'level-escaped'), 955);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    // With the doc's wide field echo 2 stalls on echo 1's head.
    const wide: LevelDef = {
      ...DAILY_088,
      riftFields: DAILY_088.riftFields!.map((f) =>
        f.id === 'rf4' ? { ...f, rect: { x: 6250, y: 200, w: 290, h: 280 } } : f
      ),
    };
    const stuck = play(wide, 3, segment(3));
    assert.equal(stuck.escaped, false);
    assert.ok(has(stuck.out, 'clone-fractured:1:stall'));
  });

  void it('segment 4: no stall by day, and no leap over the well', () => {
    assert.equal(play(DAILY_088, 3, segment(3), 900).escaped, false);
    const leap: Part = {
      clones: [],
      finalPlayer: [
        ...upHl4,
        { kind: 'runTo', x: 6100 },
        { kind: 'jumpTo', x: 6640, holdJumpTicks: 30, maxTicks: 200 },
        { kind: 'runTo', x: 7470, maxTicks: 400 },
      ],
    };
    assert.equal(play(DAILY_088, 3, leap).escaped, false);
    const head: Part = {
      clones: [
        {
          actions: [
            ...upHl4,
            { kind: 'runTo', x: 6244 },
            { kind: 'wait', ticks: 10 },
          ],
        },
      ],
      finalPlayer: [
        ...upHl4,
        { kind: 'runTo', x: 6204 },
        { kind: 'wait', ticks: 60 },
        { kind: 'jumpTo', x: 6244 },
        { kind: 'jumpTo', x: 6640, holdJumpTicks: 30, maxTicks: 200 },
        { kind: 'runTo', x: 7470, maxTicks: 400 },
      ],
    };
    assert.equal(play(DAILY_088, 3, head).escaped, false);
  });
});
