import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_134, STAGE_134_SOLUTION } from '../shared/chambers/stage134';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  quickhandBar,
  quickhandSealCount,
  quickhandSealsIntact,
} from '../shared/quickhandRegent';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 134 · The Quickhand Regent', () => {
  const level = STAGE_134;
  const parts = STAGE_134_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    watch?: (sim: SimulationState) => void,
    at: LevelDef = level
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    failReason: string;
    ghostRuns: GhostRun[];
    inputs: InputBitmask[];
  } => {
    const sol = solveLevelWithScript(at, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(at, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick - 1}:${e}`));
      watch?.(sim);
    }
    return {
      sim,
      events,
      escaped: sol.escaped,
      failReason: sol.failReason,
      ghostRuns: sol.ghostRuns,
      inputs: sol.winningInputs,
    };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const tickOf = (events: string[], prefix: string): number => {
    const e = events.find((x) => body(x).startsWith(prefix));
    return e ? Number(e.split(':')[0]) : -1;
  };
  const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });
  const crossWest: WaypointAction[] = [
    { kind: 'runTo', x: 300 },
    { kind: 'jumpTo', x: 520 },
  ];
  /** Up the right pylon onto its top, at x. */
  const upRight = (x: number): WaypointAction[] => [
    { kind: 'runTo', x: 860 },
    { kind: 'jumpTo', x: 1080 },
    { kind: 'runTo', x: 1228 },
    { kind: 'jumpTo', x: 1220 },
    { kind: 'jumpTo', x: 1260 },
    { kind: 'jumpTo', x },
  ];

  void it('each phase of the scripted solution clears and verifies, no echo dies', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const r = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(r.escaped, true, `phase ${seg + 1} clears`);
      const v = verifyRun(level, r.ghostRuns, r.inputs, { segment: seg });
      assert.equal(v.escaped, true, `phase ${seg + 1} verifies`);
      assert.equal(has(r.events, 'clone-shot'), false, 'no echo is shot');
      assert.equal(
        r.sim.ghosts.every((g) => g.alive),
        true,
        'every echo lives'
      );
    }
  });

  void it('twelve seals over three phases; the bar reads his state', () => {
    assert.equal(quickhandSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(quickhandSealsIntact(sim).filter(Boolean).length, 12);
    for (let t = 0; t < 250; t += 1) stepSimulation(sim, 0);
    assert.match(quickhandBar(sim).status, /The Catch · Winding/);
  });

  void it('a lone arrow is caught and thrown back at where its archer stood', () => {
    const r = play(
      0,
      [],
      [
        ...crossWest,
        ...upRight(1352),
        { kind: 'face', dir: -1 },
        wait(430),
        { kind: 'fire' },
        { kind: 'wait', ticks: 90 },
      ]
    );
    const caught = tickOf(r.events, 'quickhand-catch:-1');
    assert.ok(caught > 0, 'caught');
    assert.equal(tickOf(r.events, 'quickhand-throw:-1'), caught + 36);
    assert.equal(r.sim.failCause, 'quickhand', 'you are struck');
  });

  void it('one bow never volleys: its second arrow is swatted inside the reset', () => {
    // Cycle 1's winding: from pr-top's east end, then 80 px closer, so the
    // two arrive inside one reset.
    const r = play(
      0,
      [],
      [
        ...crossWest,
        ...upRight(1386),
        { kind: 'face', dir: -1 },
        wait(582),
        { kind: 'fire' },
        { kind: 'runTo', x: 1306 },
        { kind: 'face', dir: -1 },
        wait(613),
        { kind: 'fire' },
        { kind: 'runTo', x: 1262 },
        { kind: 'wait', ticks: 40 },
      ]
    );
    const caught = tickOf(r.events, 'quickhand-catch:-1');
    const swat = tickOf(r.events, 'quickhand-swat:-1');
    assert.ok(caught > 0 && swat > caught && swat - caught <= 24);
    assert.equal(has(r.events, 'quickhand-seal'), false, 'no seal');
  });

  void it('phase 1: two bows inside the reset hit the winding mainspring', () => {
    const r = play(0, clonesOf(0), runnerOf(0));
    const seal = r.events.filter((e) =>
      body(e).startsWith('quickhand-seal:ordinary:volley')
    );
    assert.equal(seal.length, 2, 'two volleys, two ordinary seals');
    assert.equal(has(r.events, 'quickhand-through:reset:-1'), true);
  });

  void it('phase 1: the tangle is the Break; without the tie there is none', () => {
    const r = play(0, clonesOf(0), runnerOf(0));
    assert.equal(has(r.events, 'quickhand-tangle:-1:0'), true);
    assert.equal(has(r.events, 'quickhand-seal:break:tangle'), true);
    const untied = clonesOf(0).map((c) => ({
      ...c,
      actions: c.actions.filter((a) => a.kind !== 'chain'),
    }));
    const r2 = play(0, untied, runnerOf(0));
    assert.equal(has(r2.events, 'quickhand-tangle'), false);
    assert.equal(r2.escaped, false, 'the phase fails');
  });

  void it('the Lag Hex: an echo in his ring runs at half speed, late, without drift', () => {
    // An echo stands by post-l (in the ring) at his hex tick, then walks.
    const echo: Clone = {
      actions: [
        ...crossWest,
        { kind: 'runTo', x: 760 },
        wait(260),
        { kind: 'runTo', x: 400 },
        { kind: 'wait', ticks: 10 },
      ],
    };
    const xs: number[] = [];
    const clocks: number[] = [];
    const r = play(
      0,
      [echo],
      [...crossWest, { kind: 'runTo', x: 560 }, wait(420)],
      (sim) => {
        xs.push(sim.ghosts[0]!.x);
        clocks.push(sim.ghostClocks[0] ?? 0);
      }
    );
    const land = tickOf(r.events, 'quickhand-hex:0');
    assert.equal(tickOf(r.events, 'quickhand-hex-mark:0'), 150);
    assert.equal(land, 195);
    // Its recording clock advances one tick in two while the hex lasts.
    assert.equal(clocks[land + 101]! - clocks[land + 1]!, 50);
    // It walks at half speed (235 px/s → ~2 px a tick).
    const dx = Math.abs(xs[360]! - xs[340]!);
    assert.ok(dx > 30 && dx < 50, `half speed, moved ${dx}`);
    assert.equal(has(r.events, 'snag-drift:0'), false, 'no drift');
    assert.equal(has(r.events, 'quickhand-hex-end:0'), true);
  });

  void it('the Lag Hex: a hexed echo builds rift exposure only on its turns', () => {
    // Phase 2: the hex he points mid-dash (240) takes an echo on pl-s1's
    // ledge; after his return dash it walks into the grey field and stands.
    const hexedEcho: Clone = {
      actions: [
        ...crossWest,
        { kind: 'runTo', x: 692 },
        { kind: 'jumpTo', x: 700 },
        wait(350),
        { kind: 'runTo', x: 620 },
        wait(520),
      ],
    };
    // The same walk from the west deck, out of his ring when he points.
    const freeEcho: Clone = {
      actions: [
        { kind: 'runTo', x: 240 },
        wait(345),
        ...crossWest,
        { kind: 'runTo', x: 620 },
        wait(700),
      ],
    };
    const stay: WaypointAction[] = [{ kind: 'runTo', x: 200 }, wait(700)];
    const inField = (sim: SimulationState): boolean => {
      const g = sim.ghosts[0]!;
      const cx = g.x + 14;
      const cy = g.y + 19;
      return cx >= 560 && cx <= 680 && cy >= 360 && cy <= 440;
    };
    // A lab copy whose dash leaves the vent alone (in the chamber his first
    // unwalled dash west crushes it).
    const untrampled: LevelDef = {
      ...level,
      quickhand: level.quickhand!.map((p) =>
        p.dash ? { ...p, dash: { ...p.dash, tramples: [] } } : p
      ),
    };
    const timeIn = (
      echo: Clone
    ): { r: ReturnType<typeof play>; ticks: number } => {
      let entered = -1;
      const r = play(
        1,
        [echo],
        stay,
        (sim) => {
          if (entered < 0 && inField(sim)) entered = sim.tick - 1;
        },
        untrampled
      );
      return {
        r,
        ticks: tickOf(r.events, 'rift-fracture:rf-stall:0') - entered,
      };
    };
    const hexed = timeIn(hexedEcho);
    const free = timeIn(freeEcho);
    assert.equal(has(hexed.r.events, 'quickhand-hex:0'), true, 'hexed');
    assert.equal(
      has(free.r.events, 'quickhand-hex-mark:0'),
      false,
      'not hexed'
    );
    assert.ok(
      free.ticks >= 58 && free.ticks <= 61,
      `a clean echo stalls after a second (${free.ticks})`
    );
    assert.ok(
      hexed.ticks >= free.ticks + 20,
      `a hexed one takes longer (${hexed.ticks} vs ${free.ticks})`
    );
  });

  void it('phase 2: without a lane blocker the dash goes through; no Break', () => {
    const r = play(1, [clonesOf(1)[1]!], runnerOf(1));
    assert.equal(has(r.events, 'quickhand-slam'), false);
    assert.equal(r.escaped, false);
    assert.equal(
      has(r.events, 'quickhand-perch:520'),
      true,
      'reaches his perch'
    );
    assert.equal(
      has(r.events, 'quickhand-trample:rf-stall'),
      true,
      'his lunge crushes the vent'
    );
  });

  void it('phase 2: his dash shoots an echo in the lane', () => {
    const r = play(
      1,
      [{ actions: [...crossWest, { kind: 'runTo', x: 800 }, wait(260)] }],
      [...crossWest, { kind: 'runTo', x: 470 }, wait(300)]
    );
    assert.equal(has(r.events, 'clone-shot:0:dash'), true);
  });

  void it('phase 2: one echo can’t wall the lane late (the vent is crushed)', () => {
    // An echo that volleyed first would wall his cycle-2 dash west: it
    // stands in the field from after his first return. The vent died under
    // his first (unwalled) dash, so it never stalls and his lunge takes it.
    const late: Clone = {
      actions: [
        { kind: 'runTo', x: 200 },
        wait(360),
        ...crossWest,
        { kind: 'runTo', x: 620 },
        wait(1260),
      ],
    };
    const r = play(1, [late], [{ kind: 'runTo', x: 150 }, wait(1260)]);
    assert.ok(
      tickOf(r.events, 'quickhand-trample:rf-stall') > 0 &&
        tickOf(r.events, 'quickhand-trample:rf-stall') < 300,
      'his first dash crushes the vent'
    );
    assert.equal(has(r.events, 'rift-fracture'), false, 'no stall');
    assert.equal(has(r.events, 'quickhand-slam'), false, 'no wall, no Break');
    assert.equal(
      has(r.events, 'clone-shot:0:dash'),
      true,
      'his lunge takes it'
    );
    assert.equal(level.crates.length, 0, 'no crate to wall it with');
  });

  void it('phase 2: no Resonance Arrows, so the wall can’t be freed to volley', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    assert.equal(sim.player.bow?.resonance, 0);
    const r = play(
      1,
      [clonesOf(1)[0]!],
      [
        // Behind the wall (west of it), out of his lunge.
        ...crossWest,
        { kind: 'runTo', x: 560 },
        { kind: 'face', dir: 1 },
        wait(260),
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'wait', ticks: 30 },
      ]
    );
    assert.equal(has(r.events, 'quickhand-slam:stall'), true);
    assert.equal(
      has(r.events, 'shot-hit-clone:0:stun'),
      true,
      'a Stun Arrow (no Resonance left) strikes the wall'
    );
    assert.equal(has(r.events, 'clone-purified'), false);
    assert.equal(r.sim.ghosts[0]!.strain, 'stall', 'still stalled');
    assert.equal(r.sim.ghosts[0]!.alive, true, 'stalled, not dead');
    assert.equal(r.sim.ghosts[0]!.fate, 'active', 'not a statue');
  });

  void it('phase 3: two bows are not enough; a tied hand earns only an ordinary seal', () => {
    const r = play(2, [clonesOf(2)[0]!], runnerOf(2));
    assert.equal(has(r.events, 'quickhand-seal'), false, 'two catches, no hit');
    // Echo 1 baits and ties a hand, echo 2 and you volley: ordinary only.
    const tier: Clone = {
      actions: [
        ...crossWest,
        { kind: 'runTo', x: 575 },
        wait(192),
        { kind: 'runTo', x: 774 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForRegent', until: 'cuff-l', maxTicks: 40 },
        { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
      ],
    };
    const volley: Clone = {
      actions: [
        ...crossWest,
        { kind: 'runTo', x: 567 },
        wait(200),
        { kind: 'runTo', x: 692 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'jumpTo', x: 527 },
        { kind: 'face', dir: 1 },
        wait(393),
        { kind: 'fire' },
        { kind: 'runTo', x: 660 },
        { kind: 'runTo', x: 700 },
      ],
    };
    const r2 = play(2, [tier, volley], runnerOf(2).slice(0, 8));
    assert.equal(has(r2.events, 'quickhand-tangle:-1'), true);
    assert.equal(has(r2.events, 'quickhand-seal:ordinary:volley'), true);
    assert.equal(
      has(r2.events, 'quickhand-seal:break'),
      false,
      'no Break tied'
    );
  });

  void it('phase 3: the untied triple volley is the Break', () => {
    const r = play(2, clonesOf(2), runnerOf(2));
    assert.equal(has(r.events, 'quickhand-seal:break:triple'), true);
    assert.equal(has(r.events, 'quickhand-defeated'), true);
  });

  void it('the claw sweep shoots an echo that lingers on his dais', () => {
    const r = play(
      0,
      [
        {
          actions: [
            ...crossWest,
            { kind: 'runTo', x: 860 },
            { kind: 'jumpTo', x: 930 },
            wait(200),
          ],
        },
      ],
      [...crossWest, { kind: 'runTo', x: 470 }, wait(220)]
    );
    assert.equal(has(r.events, 'quickhand-sweep-raise'), true);
    assert.equal(has(r.events, 'clone-shot:0:sweep'), true);
  });

  void it('an Anchor Arrow thrown back bites stone as a ring', () => {
    const r = play(
      0,
      [],
      [
        ...crossWest,
        ...upRight(1352),
        { kind: 'face', dir: -1 },
        wait(430),
        { kind: 'fire', arrow: 'anchor' },
        { kind: 'runTo', x: 1262 },
        { kind: 'runTo', x: 1222 },
        { kind: 'wait', ticks: 120 },
      ]
    );
    assert.equal(has(r.events, 'quickhand-catch:-1'), true);
    assert.equal(has(r.events, 'anchor-embedded'), true);
  });
});
