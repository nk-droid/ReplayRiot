import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_FIRE, INPUT_JUMP, INPUT_LEFT } from '../shared/api';
import { DAILY_042, DAILY_042_SOLUTION } from '../shared/chambers/daily042';
import type { LevelDef } from '../shared/levels';
import { crusherBox, crusherSlamming } from '../shared/machines';
import {
  bladeCenter,
  bladeHitsBox,
  pendulumSwingAngle,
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
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-042 · Clockwork Gauntlet: no secrets (the doc places no gold). These
 * checks pin the design: a statue brakes BX1 while you wait out the
 * melter's shadow; two statues brake what the Sand Hall won't let you time,
 * and the sand doesn't wait; the turnstile stops BX3, the bridge must be
 * purified before the latch takes an arrow, and the budget runs out on a
 * dawdler. The cheese routes found in the build stay shut.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
const segment = (i: number): Part => DAILY_042_SOLUTION.segments![i]!;

/** Solves a segment's script and has the server verify it. */
const run = (level: LevelDef, seg: number, part: Part) => {
  const sol = solveLevelWithScript(level, part, seg);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, {
    segment: seg,
  });
  return { sol, escaped: sol.escaped && v.escaped };
};

/** The final run's events (tick-stamped). */
const events = (seg: number) => {
  const { sol } = run(DAILY_042, seg, segment(seg));
  const sim = createInitialSimulation(
    DAILY_042,
    sol.ghostRuns,
    'hooded-runner',
    { segment: seg }
  );
  const out: string[] = [];
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push(`${sim.tick}:${e}`);
  }
  return { sol, sim, out };
};

const tickOf = (out: string[], event: string): number => {
  const hit = out.find((e) => e.endsWith(`:${event}`));
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** Only these blades and hammers. */
const only = (ids: string[]): LevelDef => ({
  ...DAILY_042,
  pendulums: (DAILY_042.pendulums ?? []).filter((p) => ids.includes(p.id)),
  crushers: (DAILY_042.crushers ?? []).filter((c) => ids.includes(c.id)),
});

/** Whether a body standing on `floor` with left edge x is cut at tick t. */
const cut = (level: LevelDef, floor: number, t: number, x: number) => {
  const y = floor - ACTOR_HEIGHT;
  for (const p of level.pendulums ?? []) {
    const c = bladeCenter(p, pendulumSwingAngle(p, t));
    if (bladeHitsBox(c, x, y, ACTOR_WIDTH, ACTOR_HEIGHT)) return true;
  }
  for (const k of level.crushers ?? []) {
    if (!crusherSlamming(k, t)) continue;
    const b = crusherBox(k);
    if (x + 3 < b.x + b.w && x + 25 > b.x && y + 3 < b.y + b.h && y + 35 > b.y)
      return true;
  }
  return false;
};

const STEP = MOVE_SPEED / 60;

/**
 * Every route on foot through a stretch: each tick you step forward, step
 * back or stand (the passage roofs stop jumps). Whether any start makes it.
 */
const throughOnFoot = (
  level: LevelDef,
  floor: number,
  x0: number,
  x1: number,
  span: number
) => {
  const n = Math.ceil((x1 - x0) / STEP);
  for (let k = 0; k < span; k += 1) {
    let alive = new Uint8Array(n + 2);
    alive[0] = 1;
    for (let t = k + 1; t < k + 700; t += 1) {
      const next = new Uint8Array(n + 2);
      for (let m = 0; m <= n; m += 1) {
        if (!(alive[m] || (m > 0 && alive[m - 1]) || alive[m + 1])) continue;
        if (m === 0 || !cut(level, floor, t, x0 + m * STEP)) next[m] = 1;
      }
      if (next[n]) return true;
      alive = next;
    }
  }
  return false;
};

/** The longest run of start ticks from which running straight through survives. */
const window = (
  level: LevelDef,
  floor: number,
  x0: number,
  x1: number,
  period: number
) => {
  let best = 0;
  let streak = 0;
  for (let k = 0; k < 2 * period; k += 1) {
    let ok = true;
    for (let x = x0, t = k; x < x1 && ok; x += STEP, t += 1) {
      ok = !cut(level, floor, t, x);
    }
    streak = ok ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  return best;
};

const SILL = 5160;
const LIP = 5320;

/** Segment 3: your script from the lip on (the hops, the shots, Q3). */
const fromLip = (): WaypointAction[] => {
  const fp = segment(2).finalPlayer;
  return fp.slice(fp.findIndex((a) => a.kind === 'runTo' && a.x === LIP - 30));
};

/** Down the shaft, Heavy Arrow into CW, along the lane to the lip. */
const breakCw: WaypointAction[] = [
  { kind: 'runTo', x: 3890 },
  { kind: 'runTo', x: 4020 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'heavy' },
  { kind: 'waitForBreakable', id: 'cw' },
];
const upSill: WaypointAction[] = [
  { kind: 'runTo', x: SILL - 30, maxTicks: 600 },
  { kind: 'jumpTo', x: SILL + 40 },
];
/** Off the lip onto the notch, `w` ticks, the leap. */
const leap = (w: number): WaypointAction[] => [
  { kind: 'runTo', x: LIP + 20 },
  { kind: 'wait', ticks: w },
  { kind: 'jumpTo', x: LIP + 120, maxTicks: 60 },
  { kind: 'wait', ticks: 30 },
];

/** The bridge echo leaping `w` ticks after it lands on the notch. */
const bridgeAfter = (w: number): Part['clones'][number] => ({
  actions: [{ kind: 'runTo', x: 3890 }, ...upSill, ...leap(w)],
});

/** Where the bridge stalls for a leap `w` ticks in. */
const bridgeAt = (level: LevelDef, w: number) => {
  const part: Part = {
    clones: [segment(2).clones[0]!, bridgeAfter(w)],
    finalPlayer: [{ kind: 'wait', ticks: 600 }],
  };
  const { sol } = run(level, 2, part);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment: 2,
  });
  for (let t = 0; t < 600; t += 1) {
    stepSimulation(sim, 0);
    const g = sim.ghosts[1];
    if (g?.strain === 'stall') return { x: g.x, feet: g.y + ACTOR_HEIGHT };
  }
  return null;
};

/** Your route over a bridge at x: onto its head, across, the shots. */
const crossAt = (level: LevelDef, w: number, purify: boolean): boolean => {
  const at = bridgeAt(level, w);
  if (!at) return false;
  const east = level.platforms.find((p) => p.id === 'cg-east')!.x;
  for (const head of [0, 8, 14, 20, 26]) {
    for (const land of [10, 20, 40]) {
      const tail = fromLip().flatMap((a, i, all): WaypointAction[] => {
        const hop = all.findIndex((b) => b.kind === 'jumpTo');
        if (i === hop) return [{ kind: 'jumpTo', x: at.x + head }];
        if (i === hop + 1) return [{ kind: 'jumpTo', x: east + land }];
        if (!purify && a.kind === 'fire' && a.arrow === 'resonance') return [];
        return [a];
      });
      const part: Part = {
        clones: [segment(2).clones[0]!, bridgeAfter(w)],
        // Down, under the turnstile, up the sill; then the tail.
        finalPlayer: [...segment(2).finalPlayer.slice(0, 5), ...tail],
      };
      if (run(level, 2, part).escaped) return true;
    }
  }
  return false;
};

void describe('Daily 42 · Clockwork Gauntlet', () => {
  void it('brakes BX1 with a statue while you wait out the melter’s shadow', () => {
    const { sol, out } = events(0);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 745);
    const statue = tickOf(out, 'clone-petrified:0:spa');
    const stopped = tickOf(out, 'boulder-stopped:bx1:statue:0');
    const melted = tickOf(out, 'clone-petrified:1:b1-thorns');
    assert.ok(statue > 0 && stopped > statue && melted > 0);
    assert.ok(tickOf(out, 'crumble-fall:b1-low') > melted);
    assert.equal(tickOf(out, 'beacon-lit:0'), 745);
  });

  void it('needs the statue only because BX1 rolls while you still wait', () => {
    const melterOnly: Part = {
      clones: [segment(0).clones[1]!],
      finalPlayer: segment(0).finalPlayer,
    };
    assert.equal(run(DAILY_042, 0, melterOnly).escaped, false);
    // Released at the doc's 7 s, you had left the apron and it fell into
    // your own crumble trail: the melter alone cleared it.
    const late: LevelDef = {
      ...DAILY_042,
      boulders: (DAILY_042.boulders ?? []).map((b) =>
        b.id === 'bx1' ? { ...b, trigger: { segmentTick: 420 } } : b
      ),
    };
    assert.equal(run(late, 0, melterOnly).escaped, true);
  });

  void it('drops a runner who follows the melter instead of waiting', () => {
    for (const lag of [0, 4, 8, 16]) {
      const tailgate: Part = {
        clones: [segment(0).clones[1]!],
        finalPlayer: [
          { kind: 'wait', ticks: lag },
          { kind: 'runTo', x: 1170, maxTicks: 400 },
          { kind: 'jumpTo', x: 1240 },
          { kind: 'wait', ticks: 40 },
          { kind: 'jumpTo', x: 1360 },
          { kind: 'runTo', x: 1860, maxTicks: 400 },
        ],
      };
      assert.equal(run(DAILY_042, 0, tailgate).escaped, false, `lag ${lag}`);
    }
  });

  void it('brakes Q1a and K with statues in the Sand Hall', () => {
    const { sol, out } = events(1);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 1006);
    assert.ok(tickOf(out, 'clone-petrified:0:spb') > 0);
    assert.ok(tickOf(out, 'pendulum-halted:q1a:g0') > 0);
    assert.ok(tickOf(out, 'clone-petrified:1:spc') > 0);
    assert.ok(tickOf(out, 'crusher-jammed:k') > 0);
    assert.ok(!out.some((e) => /pendulum-halted:q(1b|2)/.test(e)));
  });

  void it('leaves no way on foot past Q1a and K, and a fair window for the rest', () => {
    assert.equal(
      throughOnFoot(only(['q1a', 'q1b']), 360, 2140, 2650, 200),
      false
    );
    assert.equal(throughOnFoot(only(['k']), 360, 3090, 3230, 60), false);
    assert.ok(window(only(['q1b']), 360, 2264, 2650, 200) >= 24);
    assert.ok(window(only(['q2']), 360, 2750, 3110, 200) >= 24);
    assert.ok(window(only(['q3']), 400, 5725, 6085, 200) >= 24);
  });

  void it('swallows a runner who takes one beat too many in the Sand Hall', () => {
    const fp = segment(1).finalPlayer;
    const q2 = fp.findIndex(
      (a) => a.kind === 'waitForPendulum' && a.id === 'q2'
    );
    const slow: Part = {
      clones: segment(1).clones,
      finalPlayer: [
        ...fp.slice(0, q2),
        { kind: 'wait', ticks: 200 },
        ...fp.slice(q2),
      ],
    };
    const { sol, escaped } = run(DAILY_042, 1, slow);
    assert.equal(escaped, false);
    assert.match(sol.failReason, /undertime sea/);
  });

  void it('stops BX3 on the turnstile and opens ED through a purified bridge', () => {
    const { sol, out } = events(2);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 888);
    assert.ok(sol.ticks < DAILY_042.segments![2]!.budgetTicks!);
    const frozen = tickOf(out, 'clone-fractured:0:stall');
    assert.ok(frozen > 0);
    assert.ok(tickOf(out, 'boulder-stopped:bx3:stall:0') > frozen);
    const purified = tickOf(out, 'clone-purified:1');
    assert.ok(tickOf(out, 'clone-fractured:1:stall') > 0);
    assert.ok(purified > 0 && tickOf(out, 'target-lit:tbx') > purified);
  });

  void it('catches a runner who runs on without the turnstile', () => {
    const rushes: Part[] = [
      {
        clones: [{ actions: [...breakCw, ...upSill, ...leap(10)] }],
        finalPlayer: [{ kind: 'runTo', x: 3890 }, ...upSill, ...fromLip()],
      },
      {
        clones: [bridgeAfter(10)],
        finalPlayer: [...breakCw, ...upSill, ...fromLip()],
      },
    ];
    for (const part of rushes) {
      const { sol, escaped } = run(DAILY_042, 2, part);
      assert.equal(escaped, false);
      assert.match(sol.failReason, /boulder/);
    }
  });

  void it('seals the lane at the sill for anyone who waits BX3 out above', () => {
    // One echo given to CW, the bridge and you wait on the upper walk.
    const waitOut: WaypointAction[] = [
      { kind: 'waitForBoulder', id: 'bx3', pastX: 4000, maxTicks: 400 },
      { kind: 'wait', ticks: 30 },
      { kind: 'runTo', x: 3890 },
      ...upSill,
    ];
    const part: Part = {
      clones: [
        { actions: [...breakCw, { kind: 'wait', ticks: 200 }] },
        { actions: [...waitOut, ...leap(10)] },
      ],
      finalPlayer: [...waitOut, ...fromLip()],
    };
    assert.equal(run(DAILY_042, 2, part).escaped, false);
    // A 39 px step (the boulder climbs it) and no budget: it got through.
    const open: LevelDef = {
      ...DAILY_042,
      segments: DAILY_042.segments!.map((s, i) =>
        i === 2 ? { ...s, budgetTicks: 3000 } : s
      ),
      platforms: DAILY_042.platforms.map((p) =>
        p.id === 'cg-lip' ? { ...p, y: 401, height: 139 } : p
      ),
    };
    assert.equal(run(open, 2, part).escaped, true);
  });

  void it('takes you across only on a bridge that blocks the latch shot', () => {
    // A leap in the first dozen ticks on the notch is a bridge, and you
    // must purify it to shoot past it.
    for (const w of [0, 6, 12]) {
      assert.equal(crossAt(DAILY_042, w, true), true, `leap ${w}`);
      assert.equal(crossAt(DAILY_042, w, false), false, `leap ${w}`);
    }
    // Later leaps stall low, under the shot line, and don't reach the lip.
    for (const w of [16, 20, 24]) {
      assert.equal(crossAt(DAILY_042, w, false), false, `leap ${w}`);
    }
    // With the east lip 260 px out (doc 240), a late leap still carried
    // you across and the latch took a shot over it.
    const near: LevelDef = {
      ...DAILY_042,
      platforms: DAILY_042.platforms.map((p) =>
        p.id === 'cg-east' ? { ...p, x: LIP + 260, width: p.width + 75 } : p
      ),
    };
    assert.equal(crossAt(near, 20, false), true);
  });

  void it('lights TBX past the bridge only for a runner falling into X', () => {
    const { sol } = run(DAILY_042, 2, segment(2));
    const sim0 = createInitialSimulation(
      DAILY_042,
      sol.ghostRuns,
      'hooded-runner',
      { segment: 2 }
    );
    let first = -1;
    for (let i = 0; i < sol.winningInputs.length && first < 0; i += 1) {
      stepSimulation(sim0, sol.winningInputs[i]!);
      if (sim0.events.some((e) => e.startsWith('shot-fired:-1'))) first = i;
    }
    // From 30 ticks before your Resonance shot: jump and loose a Stun
    // instead, at every point of the jump.
    for (const hold of [1, 6, 15]) {
      for (let rel = 0; rel < 30; rel += 1) {
        const sim = createInitialSimulation(
          DAILY_042,
          sol.ghostRuns,
          'hooded-runner',
          { segment: 2 }
        );
        for (let i = 0; i < first - 30; i += 1) {
          stepSimulation(sim, sol.winningInputs[i]!);
        }
        stepSimulation(sim, INPUT_LEFT);
        for (let t = 0; t < 180; t += 1) {
          let inp = t < hold ? INPUT_JUMP : 0;
          if (t === rel) inp |= INPUT_FIRE;
          stepSimulation(sim, inp);
        }
        if ((sim.targetsLit.tbx ?? 0) > 0) {
          assert.equal(sim.player.alive, false, `hold ${hold} rel ${rel}`);
        }
      }
    }
  });

  void it('runs out the sundial on a runner a Q3 beat late', () => {
    const fp = segment(2).finalPlayer;
    const q3 = fp.findIndex(
      (a) => a.kind === 'waitForPendulum' && a.id === 'q3'
    );
    const late: Part = {
      clones: segment(2).clones,
      finalPlayer: [
        ...fp.slice(0, q3),
        { kind: 'wait', ticks: 200 },
        ...fp.slice(q3),
      ],
    };
    const { sol, escaped } = run(DAILY_042, 2, late);
    assert.equal(escaped, false);
    assert.match(sol.failReason, /sundial/);
  });
});
