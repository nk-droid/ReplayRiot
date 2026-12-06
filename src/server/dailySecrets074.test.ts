import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import { DAILY_074, DAILY_074_SOLUTION } from '../shared/chambers/daily074';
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
 * daily-074 · Avalanche: no secrets (the doc places no gold). These checks
 * pin the design instead: in every segment an echo is the one the boulder
 * finds first, and the cheese routes found in the build stay closed (you
 * springing a wire yourself, a block launched without its boulder, a block
 * dragged across the pit to the cliff, the third lane run alone).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const part = (segment: number): Part => {
  const seg = DAILY_074_SOLUTION.segments?.[segment];
  assert.ok(seg, `segment ${segment}`);
  return seg;
};

/** Plays a part, logging every event as `tick:event`. */
const play = (part: Part, segment: number, level: LevelDef = DAILY_074) => {
  const sol = solveLevelWithScript(level, part, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return { sol, sim, log };
};

const at = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1).startsWith(event));
  return hit ? Number(hit.slice(0, hit.indexOf(':'))) : -1;
};

const crate = (sim: SimulationState, id: string) => {
  const c = sim.crates.find((k) => k.id === id);
  assert.ok(c, `crate ${id}`);
  return c;
};

const boulder = (sim: SimulationState, id: string) => {
  const b = sim.boulders?.find((k) => k.id === id);
  assert.ok(b, `boulder ${id}`);
  return b;
};

const solo = (actions: WaypointAction[]): Part => ({
  clones: [],
  finalPlayer: actions,
});

/** The keystone's span (its block must overlap it to plug CV1). */
const KS = { x: 1354, w: 40 };

void describe('Daily 74 · Avalanche', () => {
  void it('escapes, verifies and needs the echo in every segment', () => {
    const sol = solveLevelWithScript(DAILY_074, DAILY_074_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const parts = sol.segments ?? [];
    assert.equal(parts.length, 3);
    parts.forEach((p, segment) => {
      const v = verifyRun(DAILY_074, p.ghostRuns, p.winningInputs, {
        segment,
      });
      assert.equal(v.escaped, true, `segment ${segment + 1} verifies`);
      assert.equal(p.ghostRuns.length, 1);
      const alone = verifyRun(DAILY_074, [], p.winningInputs, { segment });
      assert.equal(alone.escaped, false, `segment ${segment + 1} needs it`);
    });
    assert.deepEqual(
      parts.map((p) => p.winningInputs.length),
      [648, 794, 917]
    );
  });
});

void describe('Daily 74 · segment 1, the plug', () => {
  void it('the echo springs BO1 and dies; BO1 stops on IB1, which plugs CV1', () => {
    const { sim, log } = play(part(0), 0);
    assert.equal(sim.status, 'escaped');
    assert.equal(at(log, 'tripwire:tw1'), 70);
    assert.ok(at(log, 'clone-crushed:0:bo1') > 70);
    // You tug IB1 down from its bracket before BO1 gets there.
    assert.equal(at(log, 'chain-hooked:-1:crate:ib1'), 119);
    assert.equal(at(log, 'ice-shove:ib1:200'), 252);
    assert.equal(at(log, 'boulder-stopped:bo1:ice:ib1'), 252);
    assert.equal(at(log, 'beacon-lit:0'), 648);
    const ib1 = crate(sim, 'ib1');
    assert.equal(ib1.y, 480, 'IB1 rests on the keystone, flush with the rim');
    assert.ok(ib1.x < KS.x + KS.w && ib1.x + 40 > KS.x, `IB1 at ${ib1.x}`);
  });

  void it('springing TW1 yourself is fatal: walk in, ease in, or leap', () => {
    const lane: WaypointAction[] = [
      { kind: 'runTo', x: 560, maxTicks: 400 },
      { kind: 'jumpTo', x: 660 },
      { kind: 'runTo', x: 1000, maxTicks: 400 },
    ];
    const tries: WaypointAction[][] = [
      [{ kind: 'runTo', x: 100, maxTicks: 400 }, ...lane],
      [{ kind: 'slideTo', x: 140, maxTicks: 400 }, ...lane],
      [{ kind: 'runTo', x: 300 }, { kind: 'jumpTo', x: 40 }, ...lane],
      [{ kind: 'runTo', x: 240 }, { kind: 'jumpTo', x: 60 }, ...lane],
    ];
    for (const actions of tries) {
      const { sim, log } = play(solo(actions), 0);
      assert.ok(at(log, 'tripwire:tw1') > 0);
      assert.equal(sim.failCause, 'boulder', sim.failReason);
    }
  });

  void it('with IB1 left on its bracket, BO1 runs the runway and crushes you on W1', () => {
    const { sim, log } = play(
      {
        clones: [{ actions: [{ kind: 'runTo', x: 60, maxTicks: 300 }] }],
        finalPlayer: [
          { kind: 'runTo', x: 560 },
          { kind: 'jumpTo', x: 660 },
          { kind: 'runTo', x: 1286 },
          { kind: 'wait', ticks: 400 },
        ],
      },
      0
    );
    assert.equal(at(log, 'ice-shove:ib1'), -1);
    assert.equal(sim.failCause, 'boulder');
  });

  void it('IB1 only comes west: a hook from east of its bracket clanks on the fin', () => {
    for (const x of [840, 858, 880]) {
      const { log } = play(
        solo([
          { kind: 'runTo', x: 560 },
          { kind: 'jumpTo', x: 660 },
          { kind: 'runTo', x },
          { kind: 'face', dir: -1 },
          { kind: 'chain', action: 'fire', up: true },
          { kind: 'wait', ticks: 20 },
        ]),
        0
      );
      assert.ok(at(log, 'chain-clank:-1:805') > 0, `from ${x}`);
      assert.equal(at(log, 'chain-hooked:-1:crate:ib1'), -1);
    }
  });

  void it('CV1 cannot be leapt from W1: the lintel over its end keeps you low', () => {
    const onW1 = solveLevelWithScript(
      DAILY_074,
      solo([
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'runTo', x: 900 },
      ]),
      0
    ).winningInputs;
    // Sprint off the end and jump at every point from 30 px short to 20
    // px past it (coyote time included).
    for (let edge = 1270; edge <= 1320; edge += 2) {
      const sim = createInitialSimulation(DAILY_074, [], 'hooded-runner', {
        segment: 0,
      });
      for (const inp of onW1) stepSimulation(sim, inp);
      let jumped = -1;
      for (let t = 0; t < 300 && sim.status === 'running'; t += 1) {
        if (jumped < 0 && sim.player.x >= edge) jumped = t;
        const hold = jumped >= 0 && t - jumped < 20 ? INPUT_JUMP : 0;
        stepSimulation(sim, INPUT_RIGHT | hold);
      }
      assert.equal(sim.status, 'failed', `jump at ${edge}`);
    }
  });

  void it('on an open runway a lone push plugs CV1: the walk and the crystal close it', () => {
    const open: LevelDef = {
      ...DAILY_074,
      platforms: DAILY_074.platforms.filter((p) => p.id !== 'av-w1'),
      spikes: DAILY_074.spikes.filter((s) => s.id === 'av-ks-spikes'),
      iceBlocks: (DAILY_074.iceBlocks ?? []).map((b) =>
        b.id === 'ib1' ? { ...b, x: 704, y: 440 } : b
      ),
    };
    const push = solo([
      { kind: 'runTo', x: 570 },
      { kind: 'jumpTo', x: 655 },
      { kind: 'runTo', x: 1180, maxTicks: 300 },
      { kind: 'wait', ticks: 90 },
    ]);
    const bare = play(push, 0, open);
    const ib1 = crate(bare.sim, 'ib1');
    assert.equal(ib1.y, 480, 'pushed at a walk, IB1 still lands on KS');
    assert.ok(ib1.x < KS.x + KS.w && ib1.x + 40 > KS.x);
    // The real lane: W1's now glass holds you over the crystal runway.
    const real = play(push, 0);
    assert.equal(crate(real.sim, 'ib1').y, 340, 'IB1 never left its bracket');
    assert.ok(real.sim.player.y + 38 <= 438.5, 'you stayed up on W1');
  });
});

void describe('Daily 74 · segment 2, the shield step', () => {
  const brink: WaypointAction[] = [
    { kind: 'runTo', x: 1940 },
    { kind: 'jumpTo', x: 2060 },
    { kind: 'slideTo', x: 2540 },
    { kind: 'runTo', x: 2930, maxTicks: 200 },
    { kind: 'runTo', x: 3046 },
  ];

  void it('BO2 stops against IB2 at the brink, wedged over the pit: your step', () => {
    const { sim, log } = play(part(1), 1);
    assert.equal(sim.status, 'escaped');
    assert.equal(at(log, 'boulder-released:bo2'), 294);
    assert.equal(at(log, 'boulder-stopped:bo2:ice:ib2'), 432);
    assert.equal(at(log, 'beacon-lit:1'), 794);
    const ib2 = crate(sim, 'ib2');
    assert.ok(
      ib2.x < 3080 && ib2.x + 40 > 3080,
      `IB2 overhangs the pit: ${ib2.x}`
    );
    const bo2 = boulder(sim, 'bo2');
    assert.ok(bo2.x + 40 >= 3130, 'its centre is over the far rim');
  });

  void it('alone you can place IB2 and press PB2, but the sundial runs out', () => {
    const route = solo([
      ...brink,
      { kind: 'wait', ticks: 10 },
      { kind: 'runTo', x: 1990, maxTicks: 600 },
      { kind: 'runTo', x: 3000, maxTicks: 600 },
      { kind: 'waitForBoulder', id: 'bo2', until: 'stopped', maxTicks: 400 },
      ...part(1).finalPlayer.slice(5),
    ]);
    const timed = play(route, 1);
    assert.equal(timed.sim.failCause, 'sundial');
    const untimed: LevelDef = {
      ...DAILY_074,
      segments: (DAILY_074.segments ?? []).map((s) => {
        const { budgetTicks: _drop, ...rest } = s;
        return rest;
      }),
    };
    const free = play(route, 1, untimed);
    assert.equal(free.sim.status, 'escaped', free.sim.failReason);
    assert.ok(free.sim.tick > 900, `the lone route takes ${free.sim.tick}`);
  });

  void it('without IB2 at the brink, BO2 drops into the pit and there is no step', () => {
    const { sim, log } = play(
      solo([
        { kind: 'runTo', x: 1990, stopOnSwitch: 'pb2' },
        { kind: 'runTo', x: 2900, maxTicks: 500 },
        { kind: 'wait', ticks: 120 },
      ]),
      1
    );
    assert.ok(at(log, 'boulder-released:bo2') > 0);
    assert.equal(at(log, 'boulder-stopped:bo2:ice'), -1);
    assert.ok(boulder(sim, 'bo2').y > 540, 'BO2 fell out of the world');
  });

  void it('IB2 cannot be dragged across the pit to the cliff foot (the lip)', () => {
    const drag = solo([
      ...brink,
      { kind: 'runTo', x: 2900 },
      { kind: 'runTo', x: 2980 },
      { kind: 'jumpTo', x: 3200 },
      { kind: 'runTo', x: 3240 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 60 },
      { kind: 'chain', action: 'release' },
      { kind: 'wait', ticks: 120 },
    ]);
    const real = play(drag, 1);
    assert.ok(at(real.log, 'chain-hooked:-1:crate:ib2') > 0);
    assert.ok(
      crate(real.sim, 'ib2').x < 3130,
      'IB2 never reached the cliff foot'
    );
    // Without the lip the chain hauls it over: an echo on it at the cliff
    // would lift you within reach of the top (78 + 106 px).
    const noLip: LevelDef = {
      ...DAILY_074,
      platforms: DAILY_074.platforms.filter((p) => p.id !== 'av-pit-lip'),
    };
    const loose = play(drag, 1, noLip);
    assert.ok(crate(loose.sim, 'ib2').x >= 3130, 'it crossed without the lip');
  });

  void it('the cliff is metal: an Anchor Arrow snaps on it', () => {
    const { log } = play(
      solo([
        { kind: 'runTo', x: 1940 },
        { kind: 'jumpTo', x: 2060 },
        { kind: 'runTo', x: 3060, maxTicks: 500 },
        { kind: 'jumpTo', x: 3200 },
        { kind: 'runTo', x: 3240 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'wait', ticks: 30 },
      ]),
      1
    );
    assert.ok(at(log, 'anchor-snapped:-1') > 0);
    assert.equal(at(log, 'anchor-embedded'), -1);
  });
});

void describe('Daily 74 · segment 3, the swing', () => {
  void it('the echo runs BO3 into CV3; in its wake you hang your ring and swing', () => {
    const { sim, log } = play(part(2), 2);
    assert.equal(sim.status, 'escaped');
    assert.equal(at(log, 'boulder-released:bo3'), 41);
    assert.ok(at(log, 'clone-lost:0') > 41);
    assert.ok(
      at(log, 'anchor-embedded:anchor-1:-1:4748:280:panel:av-beam') > 0
    );
    assert.ok(at(log, 'swing-launch:-1') > 0);
    assert.equal(sim.tick, 917);
  });

  /** Holds `bits` until `done`, then one tick of nothing. */
  const drive = (
    sim: SimulationState,
    bits: InputBitmask,
    done: () => boolean,
    limit = 600
  ): void => {
    for (let i = 0; i < limit && sim.status === 'running' && !done(); i += 1) {
      stepSimulation(sim, bits);
    }
  };

  void it('alone, BO3 is on your heels: no time to hang a ring at the stance', () => {
    // Anchor nocked on the high ground, FIRE held down the lane, loosed on
    // the stance where its ring is in hook reach: crushed before it bites.
    const sim = createInitialSimulation(DAILY_074, [], 'hooded-runner', {
      segment: 2,
    });
    for (let k = 0; k < 2; k += 1) {
      stepSimulation(sim, INPUT_SWAP);
      stepSimulation(sim, INPUT_NONE);
    }
    assert.equal(sim.player.bow?.nocked, 'anchor');
    drive(sim, INPUT_RIGHT, () => sim.player.x > 4300);
    drive(sim, INPUT_RIGHT | INPUT_FIRE, () => sim.player.x + 14 >= 4552);
    stepSimulation(sim, INPUT_NONE);
    drive(sim, INPUT_NONE, () => false, 120);
    assert.equal(sim.failCause, 'boulder', sim.failReason);
  });

  void it('BO3 cannot be jumped in the shaft: it rolls under you too slowly', () => {
    for (let d = 0; d < 40; d += 2) {
      const { sim } = play(
        solo([
          { kind: 'runTo', x: 3740, maxTicks: 120 },
          { kind: 'wait', ticks: d },
          { kind: 'jump' },
          { kind: 'wait', ticks: 60 },
        ]),
        2
      );
      assert.equal(sim.failCause, 'boulder', `jump after ${d}`);
    }
  });
});
