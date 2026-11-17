import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_052, STAGE_052_SOLUTION } from '../shared/chambers/stage052';
import { STAGE_056, STAGE_056_SOLUTION } from '../shared/chambers/stage056';
import { STAGE_057, STAGE_057_SOLUTION } from '../shared/chambers/stage057';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  SLIT_TOLERANCE,
  TIMER_TICKS,
  slitMark,
  timerLeft,
  type TimerSwitchDef,
} from '../shared/timers';

/** A slit at (300, 300) open down-left: its mark on the floor (y 420) is x 199. */
const SLIT: TimerSwitchDef = {
  id: 'ts',
  x: 300,
  y: 300,
  mount: 'slit',
  slitDir: 'down-left',
};
/** A floor button at x 600–640 on the floor. */
const BUTTON: TimerSwitchDef = { id: 'tf', x: 600, y: 420, mount: 'floor' };

/** Spawn with your centre at `cx` on the floor. */
const at = (cx: number) => ({ x: cx - 14, y: 382 });

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'timer-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1200,
  spawn: at(199),
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 1200, height: 120, style: 'stone' },
    // The slit's wall, right of the button face (you walk under it).
    { id: 'wall', x: 300, y: 160, width: 40, height: 152, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1100,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['ts'],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 4, resonance: 0 },
  timerSwitches: [SLIT, BUTTON],
  ...extra,
});

/** Steps one input for `ticks` ticks, collecting `tick:event` strings. */
const step = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  events: string[] = []
): string[] => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    const t = sim.tick;
    stepSimulation(sim, input);
    events.push(...sim.events.map((e) => `${t}:${e}`));
  }
  return events;
};

/** Hold Fire 16 ticks and let go: a 45° shot (the `fire` waypoint's timing). */
const shoot45 = (sim: SimulationState, events: string[] = []): string[] => {
  step(sim, INPUT_FIRE, 16, events);
  return step(sim, INPUT_NONE, 1, events);
};

/** The tick an event first fired, or -1. */
const firstTick = (events: string[], ev: string): number => {
  const hit = events.find((e) => e.endsWith(`:${ev}`));
  return hit ? Number(hit.split(':')[0]) : -1;
};

void describe('Timer switches (hourglass buttons)', () => {
  void it('a slit takes the 45° arrow from its mark and runs exactly 300 ticks', () => {
    assert.equal(slitMark(SLIT, 420).x, 199);
    const sim = createInitialSimulation(room(), []);
    const events = shoot45(sim);
    step(sim, INPUT_NONE, 40, events);
    const on = firstTick(events, 'timer-on:ts');
    assert.ok(on > 0, 'the arrow pressed it');
    assert.ok(events.some((e) => e.endsWith('timer-shot:ts')));
    assert.equal(sim.activeSwitches.ts, true);
    step(sim, INPUT_NONE, 400, events);
    const out = firstTick(events, 'timer-out:ts');
    assert.equal(out - on, TIMER_TICKS);
    assert.equal(sim.activeSwitches.ts, false);
    assert.equal(timerLeft(sim, 'ts'), 0);
  });

  void it('a second press refills it to full (no stacking)', () => {
    const sim = createInitialSimulation(room(), []);
    const events = shoot45(sim);
    step(sim, INPUT_NONE, 200, events);
    const first = firstTick(events, 'timer-on:ts');
    shoot45(sim, events);
    step(sim, INPUT_NONE, 30, events);
    const shots = events.filter((e) => e.endsWith('timer-shot:ts'));
    assert.equal(shots.length, 2);
    const refill = Number(shots[1]!.split(':')[0]);
    assert.ok(timerLeft(sim, 'ts') <= TIMER_TICKS);
    step(sim, INPUT_NONE, 600, events);
    assert.equal(firstTick(events, 'timer-out:ts') - refill, TIMER_TICKS);
    // It never went out between the presses.
    assert.ok(first < refill);
    assert.equal(events.filter((e) => e.endsWith('timer-on:ts')).length, 1);
  });

  void it('snaps arrows off the slit’s line, the wrong way, or level', () => {
    for (const cx of [199 - SLIT_TOLERANCE - 6, 199 + SLIT_TOLERANCE + 6]) {
      const sim = createInitialSimulation(room({ spawn: at(cx) }), []);
      const events = shoot45(sim);
      step(sim, INPUT_NONE, 40, events);
      assert.equal(sim.activeSwitches.ts, false, `from ${cx}`);
    }
    for (const cx of [199 - SLIT_TOLERANCE + 1, 199 + SLIT_TOLERANCE - 1]) {
      const sim = createInitialSimulation(room({ spawn: at(cx) }), []);
      shoot45(sim);
      step(sim, INPUT_NONE, 40);
      assert.equal(sim.activeSwitches.ts, true, `from ${cx}`);
    }
    // A level shot at the button's height (from a floor 19 px lower) snaps.
    const low = room({
      spawn: { x: 100, y: 281 },
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 1200, height: 120, style: 'stone' },
        { id: 'step', x: 60, y: 319, width: 80, height: 20, style: 'stone' },
        { id: 'wall', x: 300, y: 160, width: 40, height: 152, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(low, []);
    const events = step(sim, INPUT_FIRE, 1);
    step(sim, INPUT_NONE, 60, events);
    assert.ok(events.some((e) => e.endsWith('timer-snap:ts')));
    assert.equal(sim.activeSwitches.ts, false);
    // A 45° shot flying up-left at a down-left slit snaps too.
    const wrong = room({
      spawn: at(401),
      timerSwitches: [{ ...SLIT, x: 300, y: 300 }],
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 1200, height: 120, style: 'stone' },
        { id: 'wall', x: 260, y: 200, width: 40, height: 200, style: 'stone' },
      ],
    });
    const w = createInitialSimulation(wrong, []);
    step(w, INPUT_LEFT, 1);
    shoot45(w);
    step(w, INPUT_NONE, 40);
    assert.equal(w.activeSwitches.ts, false);
  });

  void it('a shut shutter snaps the arrow; an open one lets it in', () => {
    const shutter = {
      id: 'sh',
      x: 290,
      y: 284,
      width: 10,
      height: 32,
      style: 'bridge' as const,
      controlledBySwitchId: 'tf',
      behavior: 'retract' as const,
    };
    const level = room({
      timerSwitches: [{ ...SLIT, shutterId: 'sh' }, BUTTON],
    });
    level.platforms.push(shutter);
    const shut = createInitialSimulation(level, []);
    const events = shoot45(shut);
    step(shut, INPUT_NONE, 40, events);
    assert.ok(events.some((e) => e.endsWith('timer-snap:ts')));
    assert.equal(shut.activeSwitches.ts, false);
    // A crate resting on the floor button runs it: the shutter opens.
    const open = createInitialSimulation(
      {
        ...level,
        crates: [{ id: 'k', x: 600, y: 380, size: 40 }],
      },
      []
    );
    step(open, INPUT_NONE, 2);
    assert.equal(open.activeSwitches.tf, true);
    shoot45(open);
    step(open, INPUT_NONE, 40);
    assert.equal(open.activeSwitches.ts, true);
  });

  void it('a body resting on a floor button holds it full; it runs 300 after', () => {
    const sim = createInitialSimulation(room({ spawn: at(620) }), []);
    const events = step(sim, INPUT_NONE, 200);
    assert.ok(events.some((e) => e.endsWith('timer-pressed:tf')));
    assert.equal(timerLeft(sim, 'tf'), TIMER_TICKS);
    step(sim, INPUT_RIGHT, 20, events);
    const left = sim.tick;
    step(sim, INPUT_NONE, 400, events);
    const out = firstTick(events, 'timer-out:tf');
    assert.ok(out - left >= TIMER_TICKS - 20 && out - left <= TIMER_TICKS);
    // Arrows never press a floor button.
    assert.equal(events.filter((e) => e.includes('timer-shot:tf')).length, 0);
  });

  void it('jumping over a floor button never presses it', () => {
    const sim = createInitialSimulation(room({ spawn: at(540) }), []);
    const events: string[] = [];
    // A running jump from x 540 clears x 596–644 in the air.
    step(sim, INPUT_RIGHT | INPUT_JUMP, 18, events);
    step(sim, INPUT_RIGHT, 30, events);
    assert.ok(sim.player.x + 14 > 660, 'cleared it');
    assert.equal(events.filter((e) => e.includes('timer-on:tf')).length, 0);
  });

  void it('an awake sentinel never presses it; asleep, it holds it', () => {
    const level = room({
      spawn: at(200),
      sentinels: [
        {
          id: 's',
          x: 620,
          y: 400,
          minX: 620,
          maxX: 620,
          speed: 0,
          radius: 20,
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const events = step(sim, INPUT_NONE, 120);
    assert.equal(sim.activeSwitches.tf, false, 'awake: never');
    // A level Stun Arrow puts it to sleep on the button.
    step(sim, INPUT_RIGHT, 1, events);
    step(sim, INPUT_FIRE, 1, events);
    step(sim, INPUT_NONE, 90, events);
    assert.ok(sim.sentinels[0]!.stunTicks > 0);
    assert.equal(sim.activeSwitches.tf, true);
    assert.equal(timerLeft(sim, 'tf'), TIMER_TICKS);
    step(sim, INPUT_NONE, 200, events);
    // Awake again: the sand runs from the tick it woke.
    assert.ok(sim.sentinels[0]!.stunTicks === 0);
    assert.ok(timerLeft(sim, 'tf') < TIMER_TICKS);
  });

  void it('a gate on a timer opens while it runs', () => {
    const level = room({
      spawn: at(199),
      exit: {
        x: 1100,
        y: 420,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiresKey: false,
      },
    });
    level.platforms.push({
      id: 'gate',
      x: 800,
      y: 300,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'ts',
      behavior: 'retract',
    });
    const sim = createInitialSimulation(level, []);
    shoot45(sim);
    step(sim, INPUT_NONE, 20);
    const events = step(sim, INPUT_RIGHT, 260);
    assert.equal(sim.status, 'escaped', events.join(' '));
  });
});

void describe('Timer chambers (stages 52, 56, 57)', () => {
  for (const [level, script] of [
    [STAGE_052, STAGE_052_SOLUTION],
    [STAGE_056, STAGE_056_SOLUTION],
    [STAGE_057, STAGE_057_SOLUTION],
  ] as const) {
    void it(`${level.id}: the solution escapes, verifies, needs every echo and loses none`, () => {
      const sol = solveLevelWithScript(level, script);
      assert.equal(sol.escaped, true, sol.failReason);
      assert.equal(sol.ghostRuns.length, 2);
      const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
      assert.equal(v.escaped, true, v.failReason);
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.equal(
          verifyRun(level, fewer, sol.winningInputs).escaped,
          false,
          `echo ${drop + 1} is needed`
        );
      }
      // No echo is shot, crushed or lost (a statue is a job, not a death).
      const sim = createInitialSimulation(level, sol.ghostRuns);
      const events: string[] = [];
      for (const inp of sol.winningInputs) step(sim, inp, 1, events);
      assert.equal(sim.status, 'escaped');
      assert.ok(
        !events.some((e) =>
          /clone-(shot|crushed|lost|shorted|devoured|drowned)/.test(e)
        ),
        events.filter((e) => e.includes('clone-')).join(' ')
      );
      assert.ok(sim.ghosts.every((g) => g.alive || g.fate === 'petrified'));
    });
  }

  void it('stage 52: the runner can’t climb out of a sentry post on a chain', () => {
    // An older echo waits on the walkway beside gap A; the runner drops in,
    // jumps and throws 45° toward it: the chute's stone takes the hook.
    const sol = solveLevelWithScript(STAGE_052, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 270 },
            { kind: 'jumpTo', x: 345 },
          ],
        },
      ],
      finalPlayer: [],
    });
    let hooked = 0;
    for (let x = 212; x <= 300; x += 8) {
      for (const k of [0, 6, 12, 18, 24]) {
        const sim = createInitialSimulation(STAGE_052, sol.ghostRuns);
        for (let i = 0; i < 200 && sim.player.x + 14 < 298; i += 1) {
          step(sim, INPUT_RIGHT, 1);
        }
        step(sim, INPUT_NONE, 60);
        assert.equal(sim.player.y + 38, 420, 'in post A');
        for (let i = 0; i < 200 && sim.player.x + 14 > x + 2; i += 1) {
          step(sim, INPUT_LEFT, 1);
        }
        step(sim, INPUT_RIGHT, 1);
        step(sim, INPUT_JUMP, Math.min(k, 18));
        step(sim, INPUT_NONE, Math.max(0, k - 18));
        const events = step(sim, INPUT_CHAIN | INPUT_JUMP, 1);
        step(sim, INPUT_NONE, 40, events);
        if (events.some((e) => e.includes('chain-hooked'))) hooked += 1;
      }
    }
    assert.equal(hooked, 0);
  });

  void it('stage 56: T2 is a shot from the lift, and nobody gets back on it late', () => {
    // From F2 (or C) a jumping level shot never comes within 10 px of the slit.
    for (const x of [500, 650, 800, 900]) {
      for (let k = 0; k <= 30; k += 2) {
        const sim = createInitialSimulation(STAGE_056, []);
        sim.player.x = x - 14;
        sim.player.y = 380 - 38;
        step(sim, INPUT_JUMP, Math.min(k, 18));
        step(sim, INPUT_NONE, Math.max(0, k - 18));
        step(sim, INPUT_FIRE, 1);
        step(sim, INPUT_NONE, 80);
        assert.equal(timerLeft(sim, 't2'), 0, `from ${x} after ${k}`);
      }
    }
    // Off the lift after tick 90, a jump from C or F2 never lands on it, so
    // the runner can't hold P3 or shoot T3 (the archer needs ≈ 4 s to reach
    // mark B) and still ride to the door.
    for (const [x, floorY] of [
      [240, 380],
      [275, 380],
      [520, 380],
      [700, 380],
    ] as const) {
      for (let t = 90; t <= 280; t += 10) {
        const sim = createInitialSimulation(STAGE_056, []);
        sim.player.x = x - 14;
        sim.player.y = floorY - 38;
        step(sim, INPUT_NONE, t);
        for (let i = 0; i < 70 && sim.status === 'running'; i += 1) {
          const deck = sim.movers.lift!;
          const px = sim.player.x + 14;
          const toward =
            px < deck.x + 38 ? INPUT_RIGHT : px > deck.x + 42 ? INPUT_LEFT : 0;
          step(sim, (i < 18 ? INPUT_JUMP : 0) | toward, 1);
          assert.notEqual(sim.player.groundId, 'lift', `from ${x} at ${t}`);
        }
      }
    }
  });
});
