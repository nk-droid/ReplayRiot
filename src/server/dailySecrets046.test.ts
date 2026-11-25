import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { DAILY_046, DAILY_046_SOLUTION } from '../shared/chambers/daily046';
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
} from '../shared/simulation';
import { STONEHEART_BELT } from '../shared/stoneheart';

/**
 * Daily 46 · Knight's Gaze: no secrets (the doc places no gold). These
 * checks pin the rehearsal Knight instead: the first charge skids, two
 * echoes become statues in the lane, the far one is spent first, three
 * heart shots and a belt tie bring it down; the gaze rhythm can't be sat
 * out behind a statue (the piercing gaze), and the tie only reaches from
 * the post in the last roar.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const phase = DAILY_046.stoneheart![0]!;

/** Stage 36's gaze: stone and statues shield whoever stands behind them. */
const shieldedGaze: LevelDef = {
  ...DAILY_046,
  stoneheart: [{ ...phase, gazePierces: false }],
};

/** Every event of a run, as `tick event`. */
const eventsOf = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick} ${e}`);
  }
  const escaped = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { events, escaped, sim };
};

/** The scripted run with the runner's actions edited. */
const withRunner = (
  edit: (actions: WaypointAction[]) => WaypointAction[]
): Part => ({
  clones: DAILY_046_SOLUTION.clones,
  finalPlayer: edit([...DAILY_046_SOLUTION.finalPlayer]),
});

/**
 * The floor-hider: the scripted cycle 1, then it never climbs again. It
 * sits on the floor just west of statue A (later B) through every gaze,
 * jump-shoots the heart in each roar, and goes up to the post only for the
 * belt.
 */
const floorHider = (level: LevelDef) => {
  const scripted = solveLevelWithScript(level, DAILY_046_SOLUTION);
  const ghostRuns: GhostRun[] = scripted.ghostRuns;
  const sim = createInitialSimulation(level, ghostRuns);
  const inputs: InputBitmask[] = [];
  const step = (inp: InputBitmask): void => {
    inputs.push(inp);
    stepSimulation(sim, inp);
  };
  for (let i = 0; i < 345; i += 1) step(scripted.winningInputs[i] ?? 0);
  // x stops per stage (the last one reached heading east, facing the Knight).
  const route: Record<string, number[]> = {
    hideA: [1210],
    hideB: [860, 890],
    post: [940],
    exit: [1800],
  };
  let stage = 'hideA';
  let leg = 0;
  let firedRoar = -1;
  let jumping = false;
  let hooked = false;
  let tied = false;
  while (sim.status === 'running' && sim.tick < 2700) {
    const sk = sim.stoneheart!;
    const cx = sim.player.x + 14;
    const feet = sim.player.y + 38;
    const next =
      stage === 'hideA' && sk.sealsBroken >= 2 && sk.mode !== 'roar'
        ? 'hideB'
        : stage === 'hideB' && sk.sealsBroken >= 3 && sim.tick > 2105
          ? 'post'
          : sk.defeated
            ? 'exit'
            : stage;
    if (next !== stage) {
      stage = next;
      leg = 0;
    }
    const stops = route[stage]!;
    const target = stops[leg]!;
    const there = Math.abs(cx - target) <= 2;
    if (there && leg < stops.length - 1) leg += 1;
    const settled = there && leg === stops.length - 1;
    let inp: InputBitmask = 0;
    if (!there && !jumping) inp |= cx < target ? INPUT_RIGHT : INPUT_LEFT;
    // A jump-shot at heart height, once per roar.
    if (
      stage.startsWith('hide') &&
      settled &&
      sk.mode === 'roar' &&
      firedRoar !== sk.modeAt
    ) {
      if (sim.player.onGround && !jumping) {
        inp |= INPUT_JUMP;
        jumping = true;
      } else if (jumping) {
        if (sim.player.vy < 0) inp |= INPUT_JUMP;
        if (sim.player.y + 19 <= 320) {
          firedRoar = sk.modeAt;
          jumping = false;
        } else if (sim.player.y + 19 <= 326) {
          inp |= INPUT_FIRE;
        }
      }
    }
    if (stage === 'post') {
      const near = Math.abs(cx - target) < 30;
      if (feet > 345 && near && (sim.player.onGround || sim.player.vy < 0)) {
        inp |= INPUT_JUMP;
      }
      const mine = sim.chain?.chains.find((c) => c.owner === -1);
      if (settled && Math.abs(feet - 340) < 1) {
        inp = 0;
        if (!hooked && sim.shackles?.some((s) => s.hookable)) {
          inp = INPUT_CHAIN;
          hooked = true;
        } else if (hooked && !tied && mine?.phase === 'attached') {
          inp = INPUT_CHAIN;
          tied = true;
        }
      }
    }
    step(inp);
  }
  return verifyRun(level, ghostRuns, inputs).escaped;
};

void describe("Daily 46 · Knight's Gaze", () => {
  void it('breaks the Knight on two statues: three hearts, then the belt', () => {
    const { events, escaped, sim } = eventsOf(DAILY_046, DAILY_046_SOLUTION);
    assert.equal(escaped, true);
    const at = (e: string): number => {
      const hit = events.find((x) => x.endsWith(` ${e}`));
      assert.ok(hit, `missing ${e}`);
      return Number(hit.split(' ')[0]);
    };
    // Cycle 1 can't make a statue in the lane: the charge skids.
    assert.equal(at('stoneheart-skid:680'), 341);
    // The second low gaze makes both statues, A far and B near the post.
    assert.equal(at('clone-petrified:0:knight-gaze'), 571);
    assert.equal(at('clone-petrified:1:knight-gaze'), 571);
    const [a, b] = sim.ghosts.map((g) => g.x + 14);
    assert.ok(Math.abs(a! - 1400) <= 3 && Math.abs(b! - 1100) <= 3);
    // A cracks and shatters, then B cracks and shatters: four roars.
    const stops = events
      .filter((e) => / stoneheart-(crack|shatter):/.test(e))
      .map((e) => e.split(' ')[1]);
    assert.deepEqual(stops, [
      'stoneheart-crack:0',
      'stoneheart-shatter:0',
      'stoneheart-crack:1',
      'stoneheart-shatter:1',
    ]);
    // Three heart staggers (yours), then the tie in the fourth roar.
    const staggers = events.filter((e) => / stoneheart-stagger:/.test(e));
    assert.deepEqual(
      staggers.map((e) => e.split(' ')[1]),
      [
        'stoneheart-stagger:-1:1',
        'stoneheart-stagger:-1:2',
        'stoneheart-stagger:-1:3',
      ]
    );
    assert.ok(at('stoneheart-shackled:post-m2') > at('stoneheart-shatter:1'));
    assert.equal(at('stoneheart-defeated'), at('stoneheart-shackled:post-m2'));
  });

  void it('makes you keep the rhythm: high for the low gaze, low for the high', () => {
    // Stays on M2 for the second low gaze (570) instead of climbing to H2.
    const lowStay = withRunner((a) => {
      const i = a.findIndex((x) => x.kind === 'waitUntil' && x.tick === 520);
      return [...a.slice(0, i), { kind: 'waitUntil', tick: 700 }];
    });
    const low = eventsOf(DAILY_046, lowStay);
    assert.equal(low.escaped, false);
    assert.equal(low.sim.failReason, "Turned to stone by the Knight's gaze!");
    assert.equal(low.sim.tick, 570);
    // Stays up on H2 for the high gaze (660).
    const highStay = withRunner((a) => {
      const i = a.findIndex((x) => x.kind === 'waitUntil' && x.tick === 572);
      return [...a.slice(0, i), { kind: 'waitUntil', tick: 700 }];
    });
    const high = eventsOf(DAILY_046, highStay);
    assert.equal(high.escaped, false);
    assert.equal(high.sim.tick, 660);
  });

  void it('pierces statues, so nobody sits out the gazes behind one', () => {
    assert.equal(floorHider(DAILY_046), false);
    // Under stage 36's shielded gaze the floor-hider never climbed again.
    assert.equal(floorHider(shieldedGaze), true);
  });

  void it('spends the far statue first: the last roar must reach the post', () => {
    // Echo 2 stands at 1250, out of a 200 px chain's reach of the post.
    const far: Part = {
      clones: DAILY_046_SOLUTION.clones.map((c, i) =>
        i === 1
          ? {
              ...c,
              actions: c.actions.map((a) =>
                a.kind === 'runTo' && a.x === 1100 ? { ...a, x: 1250 } : a
              ),
            }
          : c
      ),
      finalPlayer: DAILY_046_SOLUTION.finalPlayer,
    };
    const run = eventsOf(DAILY_046, far);
    assert.ok(run.events.some((e) => / stoneheart-stagger:-1:3$/.test(e)));
    assert.ok(!run.events.some((e) => / chain-hooked:/.test(e)));
    assert.ok(!run.events.some((e) => / stoneheart-defeated$/.test(e)));
    assert.equal(run.escaped, false);
  });

  void it('shows the belt ring only once the heart is spent', () => {
    // Hooks from the post in the third roar instead of shooting.
    const early = withRunner((a) => {
      const i = a.findIndex((x) => x.kind === 'waitUntil' && x.tick === 1730);
      return [
        ...a.slice(0, i - 2),
        { kind: 'runTo', x: 940 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1730 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'waitUntil', tick: 1900 },
      ];
    });
    const run = eventsOf(DAILY_046, early);
    assert.ok(run.events.some((e) => / chain-fired:-1/.test(e)));
    assert.ok(!run.events.some((e) => e.includes(STONEHEART_BELT)));
    assert.equal(run.sim.stoneheart?.sealsBroken, 2);
  });
});
