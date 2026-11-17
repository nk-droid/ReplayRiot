import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { REWIND_WRAITH } from '../shared/bosses';
import { STAGE_030, STAGE_030_SOLUTION } from '../shared/chambers/stage030';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import {
  isExposed,
  rewindPhaseAt,
  upcomingRewindFrame,
  wraithBox,
  wraithHourglass,
  wraithPhaseLevel,
  wraithPlatforms,
  wraithSealsIntact,
} from '../shared/wraith';

void describe('Stage 30 · The Rewind Wraith', () => {
  const level = STAGE_030;
  const power = REWIND_WRAITH.power;
  const simIn = (
    segment: number,
    runs: GhostRun[] = [],
    lvl: LevelDef = level
  ): SimulationState =>
    createInitialSimulation(lvl, runs, 'hooded-runner', { segment });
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
  const until = (sim: SimulationState, tick: number, input = INPUT_NONE) =>
    step(sim, input, tick - sim.tick);
  /** Holds Fire 16 ticks and lets go (a 45° shot) or taps it (level). */
  const fire = (sim: SimulationState, up: boolean): string[] => [
    ...step(sim, INPUT_FIRE, up ? 16 : 1),
    ...step(sim, INPUT_NONE, 1),
  ];
  /** Walks you to centre x on the west roof (no well jump needed below 466). */
  const walkTo = (sim: SimulationState, x: number): void => {
    for (let i = 0; i < 400; i += 1) {
      const cx = sim.player.x + ACTOR_WIDTH / 2;
      if (Math.abs(cx - x) <= 2) return;
      stepSimulation(sim, cx < x ? INPUT_RIGHT : INPUT_LEFT);
    }
  };

  void it('clears all three phases, the server verifies, every echo is needed', () => {
    const solution = solveLevelWithScript(level, STAGE_030_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const parts = solution.segments ?? [];
    assert.equal(parts.length, 3);
    const verified = verifySegmentedRun(level, parts);
    assert.equal(verified.escaped, true, verified.failReason);
    assert.ok(verified.ticks <= 2700, `${verified.ticks} ticks: par is 45 s`);

    // Each phase breaks its own way; the last defeats it.
    const breaks = parts.map((part, segment) => {
      const sim = simIn(segment, part.ghostRuns);
      const events: string[] = [];
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        events.push(...sim.events);
      }
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      return events
        .filter(
          (e) =>
            e.startsWith('wraith-stagger') ||
            e.startsWith('wraith-takedown') ||
            e.startsWith('wraith-strike') ||
            e === 'wraith-defeated'
        )
        .map((e) => e.split(':')[0]);
    });
    assert.deepEqual(breaks, [
      ['wraith-stagger', 'wraith-stagger'],
      ['wraith-stagger', 'wraith-takedown'],
      ['wraith-stagger', 'wraith-strike', 'wraith-defeated'],
    ]);

    parts.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        assert.equal(
          verifyRun(level, fewer, part.winningInputs, { segment }).escaped,
          false,
          `phase ${segment + 1} still clears without echo ${drop + 1}`
        );
      });
    });
  });

  void it('plays each phase on its own layer and quiver', () => {
    const ids = (segment: number) => {
      const l = wraithPhaseLevel(level, segment);
      return {
        plats: l.platforms.map((p) => p.id),
        panels: (l.panels ?? []).map((p) => p.id),
        crates: l.crates.map((c) => c.id),
        targets: (l.targets ?? []).map((t) => t.id),
        stun: l.quiver?.stun,
      };
    };
    assert.deepEqual(ids(0), {
      plats: ['rw-roof-a', 'rw-roof-b', 'rw-gantry'],
      panels: ['ch-panel'],
      crates: [],
      targets: [],
      stun: 3,
    });
    assert.deepEqual(ids(1), {
      plats: ['rw-roof-a', 'rw-roof-b2'],
      panels: [],
      crates: ['hw-1'],
      targets: [],
      stun: 1,
    });
    assert.deepEqual(ids(2), {
      plats: [
        'rw-roof-a',
        'rw-roof-b',
        'rw-stair-1',
        'rw-stair-2',
        'rw-stair-3',
      ],
      panels: [],
      crates: [],
      targets: ['be-shutter'],
      stun: 1,
    });
    assert.equal(simIn(1).player.bow?.stun, 1);
    assert.equal(level.quiver?.recover, false);
  });

  void it('keeps its clock: rewind at 300 + 360k, clasp open 60 ticks after', () => {
    assert.equal(rewindPhaseAt(power, 254).kind, 'calm');
    assert.equal(rewindPhaseAt(power, 255).kind, 'windup');
    assert.equal(rewindPhaseAt(power, 300).kind, 'exposed');
    assert.ok(isExposed(power, 359) && !isExposed(power, 360));
    assert.ok(isExposed(power, 660) && isExposed(power, 1020));
    const sim = simIn(0);
    const events = until(sim, 1100);
    const rewinds = events.filter((e) => e.includes('wraith-rewind'));
    assert.deepEqual(rewinds, [
      '300:wraith-rewind:300',
      '660:wraith-rewind:660',
      '1020:wraith-rewind:1020',
    ]);
  });

  void it('rewinds world objects but never you or your quiver', () => {
    const sim = simIn(0);
    walkTo(sim, 400);
    until(sim, 250);
    // A level shot fired 50 ticks before the rewind is unmade by it.
    fire(sim, false);
    assert.equal(sim.shots.length, 1);
    const stun = sim.player.bow?.stun;
    until(sim, 300, INPUT_LEFT);
    const x = sim.player.x;
    const events = step(sim, INPUT_LEFT, 1);
    assert.ok(events.some((e) => e.startsWith('300:wraith-unmade:')));
    assert.equal(sim.shots.length, 0, 'the arrow never existed 3 s ago');
    assert.equal(sim.player.bow?.stun, stun, 'your quiver keeps its count');
    assert.ok(sim.player.x < x, 'you keep moving through the rewind');
  });

  void it('renews arrow steps shot right after a rewind', () => {
    // You shoot a step into the chimney panel at 300 from x 1006.
    const solo = solveLevelWithScript(
      level,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 462 },
          { kind: 'jumpTo', x: 1006, holdJumpTicks: 26, maxTicks: 300 },
          { kind: 'waitUntil', tick: 284 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 900 },
          { kind: 'waitUntil', tick: 800 },
        ],
      },
      0
    );
    const sim = simIn(0);
    const left: number[] = [];
    for (const input of solo.winningInputs) {
      stepSimulation(sim, input);
      if ([480, 600, 661].includes(sim.tick)) {
        left.push(sim.stuckArrows[0]?.ticksLeft ?? 0);
      }
    }
    const [at480 = 0, at600 = 0, after660 = 0] = left;
    assert.ok(at480 > 100 && at600 > 0, `stuck ${left.join(', ')}`);
    // At 660 it has the life it had at 480 again (less tick 660 itself).
    assert.equal(after660, at480 - 1);
  });

  void it('rewinds any world field, even one it was never told about', () => {
    const sim = simIn(0);
    Reflect.set(sim, 'testDial', { turns: 1 });
    until(sim, 200);
    Object.assign(Reflect.get(sim, 'testDial'), { turns: 7 });
    Reflect.set(sim, 'testFlag', true);
    sim.player.bow!.stun = 2;
    until(sim, 301);
    assert.deepEqual(
      Reflect.get(sim, 'testDial'),
      { turns: 1 },
      'back to its 120 state'
    );
    assert.equal('testFlag' in sim, false, 'it did not exist at 120');
    assert.equal(sim.player.bow?.stun, 2, 'quivers are not the world');
  });

  void it('re-hangs a weight cut in the 3 s before a rewind (P2)', () => {
    const sim = simIn(1);
    until(sim, 150);
    const weight = sim.crates.find((c) => c.id === 'hw-1')!;
    weight.hung = false;
    until(sim, 299);
    const fallen = sim.crates.find((c) => c.id === 'hw-1')!;
    assert.ok(!fallen.hung && fallen.y > 300, 'it fell onto the roof');
    until(sim, 301);
    const back = sim.crates.find((c) => c.id === 'hw-1')!;
    assert.ok(back.hung && back.y === 100, 'the rewind hung it back up');
  });

  void it('takes a hit only in the hourglass, while exposed, outside the rim', () => {
    // P1: you on the gantry's east end (placed there) fire level.
    const onGantry = (tick: number): SimulationState => {
      const sim = simIn(0);
      until(sim, tick);
      sim.player.x = 1472;
      sim.player.y = 180 - ACTOR_HEIGHT;
      sim.player.facing = 1;
      sim.player.vy = 0;
      return sim;
    };
    // Closed (before the first rewind): it snaps.
    let sim = onGantry(200);
    let events = [...fire(sim, false), ...step(sim, INPUT_NONE, 30)];
    assert.ok(events.some((e) => e.includes('wraith-snap:closed')));
    // Open: a stagger and a seal.
    sim = onGantry(305);
    events = [...fire(sim, false), ...step(sim, INPUT_NONE, 30)];
    assert.ok(
      events.some((e) => e.includes('wraith-stagger:-1:1')),
      events.join(' ')
    );
    assert.deepEqual(wraithSealsIntact(sim), [
      false,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    // The next opening (660) is still under the white rim (until ~688).
    // (Wait it out on the west roof, out of the 480 spear's reach.)
    sim.player.x = 300;
    sim.player.y = 420 - ACTOR_HEIGHT;
    until(sim, 662);
    sim.player.x = 1472;
    sim.player.y = 180 - ACTOR_HEIGHT;
    events = [...fire(sim, false), ...step(sim, INPUT_NONE, 30)];
    assert.ok(
      events.some((e) => e.includes('wraith-snap:rim')),
      events.join(' ')
    );
  });

  void it('throws its Hand-Spear at the nearest actor; it sticks in wood as a step', () => {
    // Stand on the gantry at the 840 lock: it runs you through.
    const sim = simIn(0);
    until(sim, 800);
    sim.player.x = 1300;
    sim.player.y = 180 - ACTOR_HEIGHT;
    const events = until(sim, 900);
    assert.ok(events.some((e) => e.startsWith('816:wraith-spear-lock:-1')));
    assert.equal(sim.status, 'failed');
    assert.match(sim.failReason, /Hand-Spear/);

    // A plank between it and you catches the spear: an 80 px step for 5 s.
    const planked: LevelDef = {
      ...level,
      panels: [
        ...(level.panels ?? []),
        { id: 'plank', x: 1600, y: 80, width: 24, height: 60 },
      ],
      wraith: (level.wraith ?? []).map((p, i) =>
        i === 0 ? { ...p, layer: [...p.layer, 'plank'] } : p
      ),
    };
    const s2 = simIn(0, [], planked);
    until(s2, 800);
    s2.player.x = 1300;
    s2.player.y = 180 - ACTOR_HEIGHT;
    const ev2 = until(s2, 900);
    assert.equal(s2.status, 'running', s2.failReason);
    assert.ok(ev2.some((e) => e.includes('wraith-spear-stuck')));
    const steps = wraithPlatforms(s2);
    assert.equal(steps.length, 1);
    assert.equal(steps[0]?.width, 80);
    assert.equal(steps[0]?.x, 1624);
  });

  void it('drifts in P2, passing under the weight at every rewind, and sinks when staggered', () => {
    const sim = simIn(1);
    const w = sim.wraith!;
    const x = (t: number) => wraithHourglass(level, w, t).x;
    assert.equal(x(300), 1400);
    assert.equal(x(660), 1400);
    assert.ok(x(310) < 1400 && x(670) > 1400, 'west at 300, east at 660');
    assert.equal(x(480), 1100);
    // Staggered at 322: it stops and sinks onto the roof.
    w.staggerAt = 322;
    w.staggerX = x(322);
    const sunk = wraithHourglass(level, w, 360);
    assert.equal(sunk.x, w.staggerX);
    assert.equal(wraithBox(sunk).y + wraithBox(sunk).h, 420);
  });

  void it('shows the frame the next rewind will restore (for its telegraph)', () => {
    const sim = simIn(0);
    until(sim, 270);
    const next = upcomingRewindFrame(sim);
    assert.equal(next?.at, 300);
    assert.equal(next?.frame.tick, 120);
  });
});
