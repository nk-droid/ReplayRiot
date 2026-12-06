import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_071, DAILY_071_SOLUTION } from '../shared/chambers/daily071';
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
} from '../shared/simulation';

/**
 * daily-071 · Slide Rule: no secrets (the doc places no gold). These checks
 * pin the design: every plate needs a body one block past it, the channel
 * and the culvert shut each stopper in (so neither can be you), and the
 * one-echo routes found in the build stay closed (bodies on plates, blocks
 * crossing plates, a held chain as a remote wall, no channel roof, no
 * culvert, the doc's stone strip).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const verified = (level: LevelDef, part: Part): boolean => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** Plays a solved part and returns `tick:event` lines and the end state. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return { sim, log };
};

const firstTick = (log: string[], event: string): number => {
  const line = log.find((l) => l.slice(l.indexOf(':') + 1) === event);
  return line === undefined ? -1 : Number(line.slice(0, line.indexOf(':')));
};

const withoutPlatform = (id: string): LevelDef => ({
  ...DAILY_071,
  platforms: DAILY_071.platforms.filter((p) => p.id !== id),
});

/** Walk off the entry ledge into the gap, down to the lane. */
const drop: WaypointAction[] = [
  { kind: 'runTo', x: 236 },
  { kind: 'walk', dir: 1, ticks: 8 },
  { kind: 'wait', ticks: 20 },
];
/** Hop the gap and B3 into the channel. */
const toChannel: WaypointAction[] = [
  { kind: 'runTo', x: 200 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'jumpTo', x: 420 },
];
/** In the bay: tug B4 off the wall onto PD. */
const tugB4: WaypointAction[] = [
  { kind: 'slideTo', x: 805, maxTicks: 400 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 4 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 30 },
];
/** From the drop: hop B2 and slide onto the culvert's last ledge. */
const toPocket: WaypointAction[] = [
  ...drop,
  { kind: 'runTo', x: 330, maxTicks: 30 },
  { kind: 'jumpTo', x: 500 },
  { kind: 'slideTo', x: 734, maxTicks: 400 },
];
/** From the drop: back over B1, then curl B1 into B2 at `tick`, then B1. */
const lane = (tick: number): WaypointAction[] => [
  ...drop,
  { kind: 'jumpTo', x: 150 },
  { kind: 'slideTo', x: 140 },
  { kind: 'waitUntil', tick },
  { kind: 'walk', dir: 1, ticks: 30 },
  { kind: 'slideTo', x: 300, maxTicks: 200 },
  { kind: 'waitForSwitch', switchId: 'pa', maxTicks: 300 },
  { kind: 'walk', dir: 1, ticks: 30 },
  { kind: 'slideTo', x: 160, maxTicks: 200 },
];
/** From the lane's west end: the stair, the ledge, the exit. */
const climbOut: WaypointAction[] = [
  { kind: 'jumpTo', x: 80 },
  { kind: 'jumpTo', x: 150 },
  { kind: 'runTo', x: 184, maxTicks: 300 },
];
/** From the slot west of B3: shove it once PD and the gauge are manned. */
const shoveB3: WaypointAction[] = [
  { kind: 'waitForSwitch', switchId: 'pd', maxTicks: 1200 },
  { kind: 'wait', ticks: 90 },
  { kind: 'walk', dir: 1, ticks: 24 },
  { kind: 'slideTo', x: 316 },
  { kind: 'waitForSwitch', switchId: 'pc', maxTicks: 600 },
];
/** From the ledge onto the shelf's west end, west of B3. */
const toSlot: WaypointAction[] = [
  { kind: 'runTo', x: 200 },
  { kind: 'jumpTo', x: 316 },
  { kind: 'slideTo', x: 316 },
];

void describe('Daily 71 · Slide Rule', () => {
  void it('parks all four blocks against bodies, in order', () => {
    const { sim, log } = play(DAILY_071, DAILY_071_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.tick, 1096);
    assert.equal(firstTick(log, 'switch-on:pd'), 280);
    assert.equal(firstTick(log, 'clone-fractured:0:stall'), 413);
    assert.equal(firstTick(log, 'switch-on:pc'), 584);
    assert.equal(firstTick(log, 'switch-on:pa'), 854);
    assert.equal(firstTick(log, 'switch-on:pb'), 1011);
    const at = (id: string) => sim.crates.find((c) => c.id === id)!.x;
    // Each block rests one block short of its stopper.
    assert.equal(Math.round(at('b4')), 820);
    assert.equal(Math.round(at('b3')), 638);
    assert.equal(Math.round(at('b2')), 682);
    assert.equal(Math.round(at('b1')), 642);
    // Echo 1 stalled at the gauge; echo 2 stands shut in the culvert.
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    assert.equal(Math.round(sim.ghosts[0]!.x), 678);
    assert.equal(Math.round(sim.ghosts[1]!.x), 722);
  });

  void it('needs both echoes', () => {
    for (const keep of [0, 1]) {
      const part: Part = {
        clones: [DAILY_071_SOLUTION.clones[keep]!],
        finalPlayer: DAILY_071_SOLUTION.finalPlayer,
      };
      assert.equal(verified(DAILY_071, part), false);
    }
  });

  void it('takes only resting blocks: an echo on PC does not count', () => {
    // Echo 1 stands on PC itself; nobody shoves B3.
    const onPlate: Part = {
      clones: [
        {
          actions: [
            ...toChannel,
            ...tugB4,
            { kind: 'slideTo', x: 660 },
            { kind: 'wait', ticks: 100 },
          ],
        },
        { actions: [...toPocket, { kind: 'wait', ticks: 800 }] },
      ],
      finalPlayer: [...lane(700), ...climbOut],
    };
    assert.equal(verified(DAILY_071, onPlate), false);
    // On the doc's plain amber plates a body stood in for B3.
    const plain: LevelDef = {
      ...DAILY_071,
      switches: DAILY_071.switches.map(({ blocksOnly: _b, ...s }) => s),
    };
    assert.equal(verified(plain, onPlate), true);
  });

  void it('ignores a block sliding across a plate', () => {
    // One echo waits in the culvert; you do the lane, tug B4, nudge B3 at
    // 50 px/s and wait in the exit while it crosses PC.
    const crossing: Part = {
      clones: [{ actions: [...toPocket, { kind: 'wait', ticks: 1800 }] }],
      finalPlayer: [
        ...lane(250),
        { kind: 'waitForSwitch', switchId: 'pb', maxTicks: 300 },
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 150 },
        ...toChannel,
        ...tugB4,
        { kind: 'slideTo', x: 420, maxTicks: 300 },
        { kind: 'jumpTo', x: 318 },
        { kind: 'slideTo', x: 345 },
        { kind: 'walk', dir: 1, ticks: 10 },
        { kind: 'slideTo', x: 316 },
        { kind: 'jumpTo', x: 200 },
        { kind: 'runTo', x: 184, maxTicks: 600 },
        { kind: 'wait', ticks: 500 },
      ],
    };
    assert.equal(verified(DAILY_071, crossing), false);
    // On plain block plates B3 lit PC as it crossed: one echo was enough.
    const blockPlates: LevelDef = {
      ...DAILY_071,
      switches: DAILY_071.switches.map((s) => ({ ...s, blocksOnly: true })),
    };
    assert.equal(verified(blockPlates, crossing), true);
  });

  void it('glazes B1–B3, so no held chain can stop them', () => {
    // One echo waits in the culvert. You tug B4, then hook B3 from behind,
    // push it into the channel and stop walking where it must stop.
    const heldChain: Part = {
      clones: [{ actions: [...toPocket, { kind: 'wait', ticks: 1400 }] }],
      finalPlayer: [
        ...toChannel,
        ...tugB4,
        { kind: 'slideTo', x: 420, maxTicks: 300 },
        { kind: 'jumpTo', x: 318 },
        { kind: 'slideTo', x: 316 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'walk', dir: 1, ticks: 30 },
        { kind: 'slideTo', x: 596, maxTicks: 300 },
        { kind: 'wait', ticks: 60 },
        { kind: 'chain', action: 'release' },
        { kind: 'slideTo', x: 316, maxTicks: 300 },
        { kind: 'jumpTo', x: 200 },
        ...lane(0),
        ...climbOut,
      ],
    };
    const { log } = play(DAILY_071, heldChain);
    assert.ok(log.some((l) => /:chain-smooth:-1:/.test(l)));
    assert.ok(!log.some((l) => /:chain-hooked:-1:crate:b3$/.test(l)));
    assert.equal(verified(DAILY_071, heldChain), false);
    // With plain ice blocks the held chain parked B3 on PC: one echo.
    const plainIce: LevelDef = {
      ...DAILY_071,
      iceBlocks: (DAILY_071.iceBlocks ?? []).map(({ glazed: _g, ...b }) => b),
    };
    assert.equal(verified(plainIce, heldChain), true);
  });

  void it('shuts the gauge stopper in the bay (so it cannot be you)', () => {
    // One echo shoves B3, then waits in the culvert; you tug B4, wall B3 at
    // the gauge, then try to climb out over it and do the lane.
    const wallThenLeave: Part = {
      clones: [
        {
          actions: [
            ...toSlot,
            { kind: 'waitUntil', tick: 330 },
            { kind: 'walk', dir: 1, ticks: 24 },
            { kind: 'slideTo', x: 316 },
            { kind: 'jumpTo', x: 250 },
            { kind: 'runTo', x: 330, maxTicks: 30 },
            { kind: 'jumpTo', x: 500 },
            { kind: 'slideTo', x: 734, maxTicks: 400 },
            { kind: 'wait', ticks: 900 },
          ],
        },
      ],
      finalPlayer: [
        ...toChannel,
        ...tugB4,
        { kind: 'slideTo', x: 694 },
        { kind: 'waitForSwitch', switchId: 'pc', maxTicks: 600 },
        { kind: 'jumpTo', x: 694, maxTicks: 10 },
        { kind: 'jumpTo', x: 560 },
        { kind: 'slideTo', x: 450, maxTicks: 200 },
        { kind: 'jumpTo', x: 320 },
        { kind: 'jumpTo', x: 200 },
        ...lane(700),
        ...climbOut,
      ],
    };
    assert.equal(verified(DAILY_071, wallThenLeave), false);
    // Without the channel's roof you hopped out over B3: one echo.
    assert.equal(verified(withoutPlatform('roof'), wallThenLeave), true);
  });

  void it('shuts the culvert stopper in (so it cannot be you)', () => {
    // The echo curls B1 into B2 and B1 again, against you on the culvert's
    // ledge, then takes the bay; you climb out and shove B3.
    const standThenLeave: Part = {
      clones: [
        {
          actions: [
            ...drop,
            { kind: 'jumpTo', x: 150 },
            { kind: 'slideTo', x: 140 },
            { kind: 'waitUntil', tick: 240 },
            { kind: 'walk', dir: 1, ticks: 30 },
            { kind: 'slideTo', x: 300, maxTicks: 200 },
            { kind: 'waitUntil', tick: 400 },
            { kind: 'walk', dir: 1, ticks: 30 },
            { kind: 'slideTo', x: 160, maxTicks: 200 },
            { kind: 'jumpTo', x: 80 },
            { kind: 'jumpTo', x: 150 },
            ...toChannel,
            ...tugB4,
            { kind: 'slideTo', x: 694 },
            { kind: 'wait', ticks: 600 },
          ],
        },
      ],
      finalPlayer: [
        ...toPocket,
        { kind: 'waitForSwitch', switchId: 'pb', maxTicks: 900 },
        { kind: 'wait', ticks: 10 },
        { kind: 'jumpTo', x: 736, maxTicks: 10 },
        { kind: 'jumpTo', x: 540 },
        { kind: 'slideTo', x: 160, maxTicks: 400 },
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 150 },
        ...toSlot,
        ...shoveB3,
        { kind: 'jumpTo', x: 200 },
        { kind: 'runTo', x: 184, maxTicks: 300 },
      ],
    };
    assert.equal(verified(DAILY_071, standThenLeave), false);
    // Without the culvert you hopped out over B2 and B1: one echo.
    assert.equal(verified(withoutPlatform('culvert'), standThenLeave), true);
  });

  void it('has no stone strip to park B2 on PA by itself', () => {
    // You shove B2 east with nobody past PA.
    const shove: Part = {
      clones: [],
      finalPlayer: [
        ...drop,
        { kind: 'walk', dir: 1, ticks: 60 },
        { kind: 'wait', ticks: 200 },
      ],
    };
    const real = play(DAILY_071, shove);
    assert.equal(firstTick(real.log, 'switch-on:pa'), -1);
    assert.ok(real.sim.crates.find((c) => c.id === 'b2')!.y > 540);
    // The doc's stone strip (x 720–760) stopped it on PA.
    const strip: PlatformDef = {
      id: 'strip',
      x: 720,
      y: 480,
      width: 40,
      height: 60,
      style: 'stone',
    };
    const docStrip: LevelDef = {
      ...DAILY_071,
      platforms: [
        ...DAILY_071.platforms.map((p) =>
          p.id === 'lane' ? { ...p, width: 600 } : p
        ),
        strip,
      ],
    };
    const doc = play(docStrip, shove);
    assert.ok(firstTick(doc.log, 'switch-on:pa') > 0);
  });
});
