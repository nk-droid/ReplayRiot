import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_RIGHT } from '../shared/api';
import { spawnOn } from '../shared/chambers/build';
import { DAILY_038, DAILY_038_SOLUTION } from '../shared/chambers/daily038';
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
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  MOVE_SPEED,
  createInitialSimulation,
  stepSimulation,
} from '../shared/simulation';

/**
 * daily-038 · Pendulum Run: no secrets (the doc places no gold). These
 * checks pin the design: the four hazards you brake have no way through on
 * foot and the rest leave a fair window, each statue lands where it brakes
 * one thing, and the pits can't be jumped.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
const segment = (i: number): Part => DAILY_038_SOLUTION.segments![i]!;

/** Plays a segment's script and returns the final run's events by tick. */
const events = (level: LevelDef, seg: number, part: Part) => {
  const sol = solveLevelWithScript(level, part, seg);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment: seg,
  });
  const out: string[] = [];
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push(`${sim.tick}:${e}`);
    if (sim.status !== 'running') break;
  }
  return { sol, sim, out };
};

const has = (out: string[], event: string): boolean =>
  out.some((e) => e.endsWith(`:${event}`));

/** Only these blades and hammers. */
const only = (ids: string[]): LevelDef => ({
  ...DAILY_038,
  pendulums: (DAILY_038.pendulums ?? []).filter((p) => ids.includes(p.id)),
  crushers: (DAILY_038.crushers ?? []).filter((c) => ids.includes(c.id)),
});

/** Whether a body standing on the floor with left edge x is cut at tick t. */
const cut = (level: LevelDef, t: number, x: number): boolean => {
  const y = 440 - ACTOR_HEIGHT;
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
 * Every route on foot through a stretch (left edge x0 to x1): each tick you
 * step forward, step back or stand. The roofs keep you from jumping a
 * blade, so this is every way through. Whether any start tick makes it.
 */
const throughOnFoot = (
  level: LevelDef,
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
        if (m === 0 || !cut(level, t, x0 + m * STEP)) next[m] = 1;
      }
      if (next[n]) return true;
      alive = next;
    }
  }
  return false;
};

/** The longest run of start ticks from which running straight through survives. */
const window = (level: LevelDef, x0: number, x1: number, period: number) => {
  let best = 0;
  let run = 0;
  for (let k = 0; k < 2 * period; k += 1) {
    let ok = true;
    for (let x = x0, t = k; x < x1 && ok; x += STEP, t += 1) {
      ok = !cut(level, t, x);
    }
    run = ok ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
};

/**
 * Runs right from a spawn, one jump at every start tick and hold. `stood`:
 * the furthest left edge it stood on ground; `died`: the furthest it died.
 */
const furthestJump = (level: LevelDef): { stood: number; died: number } => {
  let stood = 0;
  let died = 0;
  for (let pre = 0; pre < 30; pre += 1) {
    for (let hold = 4; hold <= 22; hold += 2) {
      const sim = createInitialSimulation(level, [], 'hooded-runner');
      for (let t = 0; t < 220 && sim.status === 'running'; t += 1) {
        const jump = t >= pre && t < pre + hold ? INPUT_JUMP : 0;
        stepSimulation(sim, INPUT_RIGHT | jump);
        if (sim.player.onGround) stood = Math.max(stood, sim.player.x);
      }
      if (sim.status !== 'running') died = Math.max(died, sim.player.x);
    }
  }
  return { stood, died };
};

void describe('Daily 38 · Pendulum Run', () => {
  void it('brakes Q2a and K2 in the gallery with two statues', () => {
    const { sol, out } = events(DAILY_038, 0, segment(0));
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 1278);
    for (const e of [
      'clone-petrified:0:sp2',
      'pendulum-halted:q2a:g0',
      'rope-cut:d',
      'clone-petrified:1:sp4',
      'crusher-jammed:k2',
      'drawbridge-down:d',
      'beacon-lit:0',
    ]) {
      assert.ok(has(out, e), e);
    }
    assert.ok(!out.some((e) => /pendulum-halted:q(1|2b|3)/.test(e)));
  });

  void it('brakes K4 and Q5 in the hammer hall, and K4 alone', () => {
    const { sol, out } = events(DAILY_038, 1, segment(1));
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 1078);
    for (const e of [
      'clone-petrified:0:sp6',
      'crusher-jammed:k4',
      'clone-petrified:1:sp8',
      'pendulum-halted:q5:g1',
    ]) {
      assert.ok(has(out, e), e);
    }
    assert.ok(!out.some((e) => /crusher-jammed:k(3|5|6)/.test(e)));
    assert.ok(!out.some((e) => /pendulum-halted:q(4|6)/.test(e)));
  });

  void it('leaves no way on foot past what you must brake', () => {
    assert.equal(throughOnFoot(only(['q2a', 'q2b']), 660, 1150, 200), false);
    assert.equal(throughOnFoot(only(['k2']), 1420, 1560, 60), false);
    assert.equal(
      throughOnFoot(only(['k3', 'k4', 'k5']), 2290, 2550, 90),
      false
    );
    assert.equal(throughOnFoot(only(['q5']), 3170, 3580, 160), false);
  });

  void it('leaves at least 24 ticks to run every hazard you time', () => {
    const timed: Array<[string[], number, number, number]> = [
      [['q1'], 126, 470, 200],
      [['k1'], 486, 610, 96],
      [['q2b'], 750, 1150, 200],
      [['q3'], 1826, 2130, 200],
      [['k3', 'k5'], 2306, 2550, 90],
      [['q4'], 2550, 2970, 240],
      [['k6'], 3580, 3685, 96],
      [['q6'], 3690, 4010, 200],
    ];
    for (const [ids, x0, x1, period] of timed) {
      const w = window(only(ids), x0, x1, period);
      assert.ok(w >= 24, `${ids.join('+')}: ${w}`);
    }
  });

  void it('jammed K3 too when K4 was 60 px wide', () => {
    // The first build: K3/K4/K5 three 60 px columns, SP6 40 px under K4.
    const narrow: LevelDef = {
      ...DAILY_038,
      crushers: (DAILY_038.crushers ?? []).map((c) =>
        c.id === 'k4'
          ? { ...c, width: 60 }
          : c.id === 'k5'
            ? { ...c, x: 2460 }
            : c
      ),
      spikes: DAILY_038.spikes.map((s) =>
        s.id === 'sp6' ? { ...s, x: 2410, width: 40 } : s
      ),
    };
    const statue: Part = {
      clones: [segment(1).clones[0]!],
      finalPlayer: [{ kind: 'wait', ticks: 200 }],
    };
    assert.ok(has(events(narrow, 1, statue).out, 'crusher-jammed:k3'));
    assert.ok(!has(events(DAILY_038, 1, statue).out, 'crusher-jammed:k3'));
  });

  void it('lets a statue form only on the crystal at the blade’s apex', () => {
    // From either step, every jump east dies on the pedestal's crystal.
    for (const [step, pedestal] of [
      [640, 700],
      [3140, 3200],
    ] as const) {
      const fromStep: LevelDef = {
        ...only([]),
        segments: undefined,
        spawn: spawnOn(step + 10, 370),
      };
      const { stood, died } = furthestJump(fromStep);
      assert.ok(died < pedestal + 4 && stood < pedestal, `${step}`);
    }
  });

  void it('keeps pits R and D too wide to jump, even off the K2 statue', () => {
    const fromLipR: LevelDef = {
      ...only([]),
      segments: undefined,
      spawn: spawnOn(1060, 440),
    };
    assert.ok(furthestJump(fromLipR).stood + ACTOR_WIDTH < 1430);
    // D with its rope uncut, jumped from the statue's head in K2.
    const fromStatue: LevelDef = {
      ...only([]),
      segments: undefined,
      drawbridges: [],
      spawn: spawnOn(1477, 402),
      platforms: [
        ...DAILY_038.platforms,
        {
          id: 'statue',
          x: 1477,
          y: 402,
          width: 28,
          height: 38,
          style: 'stone',
        },
      ],
    };
    assert.ok(furthestJump(fromStatue).stood + ACTOR_WIDTH < 1850);
  });
});
