import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_142, STAGE_142_SOLUTION } from '../shared/chambers/stage142';
import type { LevelDef } from '../shared/levels';
import {
  seerBar,
  seerPathX,
  seerSealCount,
  seerSealsIntact,
} from '../shared/paradoxSeer';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { pathPosition } from '../shared/strains';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 142 · The Paradox Seer', () => {
  const level = STAGE_142;
  const parts = STAGE_142_SOLUTION.segments ?? [];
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
  /** East from the spawn over the iron crate (a low hop), on to x. */
  const walkEast = (x: number): WaypointAction[] => [
    { kind: 'runTo', x: 470 },
    { kind: 'jumpTo', x: 640, holdJumpTicks: 6 },
    { kind: 'runTo', x },
  ];
  /** Stand at x, then step to x2 off her hindsight mark (pt 320 → 380). */
  const dodge = (x: number, x2: number): WaypointAction[] => [
    { kind: 'runTo', x },
    wait(330),
    { kind: 'runTo', x: x2 },
    { kind: 'wait', ticks: 200 },
  ];
  /** You close the gate: a level shot west at the lever from x 400. */
  const closeGate = (at: number): WaypointAction[] => [
    { kind: 'runTo', x: 400 },
    { kind: 'face', dir: -1 },
    wait(at),
    { kind: 'fire' },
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

  void it('twelve seals over three phases; the bar reads her state', () => {
    assert.equal(seerSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(seerSealsIntact(sim).filter(Boolean).length, 12);
    for (let t = 0; t < 60; t += 1) stepSimulation(sim, 0);
    assert.match(seerBar(sim).status, /Foretold · She reads the hour/);
    for (let t = 0; t < 70; t += 1) stepSimulation(sim, 0);
    assert.match(seerBar(sim).status, /Casting/);
  });

  void it('each phase’s Break and seals arrive as the doc times them', () => {
    const p1 = play(0, clonesOf(0), runnerOf(0));
    assert.equal(tickOf(p1.events, 'seer-broken:drift:0'), 276);
    assert.equal(tickOf(p1.events, 'seer-broken:snag:1'), 576);
    assert.equal(tickOf(p1.events, 'seer-stagger:break'), 576);
    // Echo 2's arrow, recorded at a shut dial, takes the heart on replay.
    assert.equal(has(p1.events, 'seer-dial:heart:1'), true);
    const p2 = play(1, clonesOf(1), runnerOf(1));
    assert.equal(tickOf(p2.events, 'seer-double-paradox'), 276);
    // The woken echo is read again (it was a liar until purified).
    const woke = tickOf(p2.events, 'clone-purified:');
    assert.ok(woke > 456 && woke < 516, `purified at ${woke}`);
    assert.ok(
      p2.events.some(
        (e) =>
          Number(e.split(':')[0]) > woke && body(e).startsWith('seer-mark:')
      )
    );
    assert.equal(tickOf(p2.events, 'seer-stagger:ordinary'), 636);
    const p3 = play(2, clonesOf(2), runnerOf(2));
    assert.equal(tickOf(p3.events, 'seer-self-strike:0'), 336);
    assert.equal(tickOf(p3.events, 'seer-broken:drift:1'), 336);
    assert.equal(has(p3.events, 'seer-defeated'), true);
  });

  void it('a mark is the echo’s recorded path at its clock + lookahead', () => {
    let checked = false;
    play(0, clonesOf(0), runnerOf(0), (sim) => {
      const ev = sim.events.find((e) => e.startsWith('seer-mark:0:'));
      if (!ev || checked) return;
      const [, , x, y] = ev.split(':').map(Number);
      const p = pathPosition(sim.snag?.paths[0], sim.ghostClocks[0]! + 120);
      assert.ok(p);
      assert.equal(x, Math.round(p.x + 14));
      assert.equal(y, Math.round(p.y + 19));
      checked = true;
    });
    assert.equal(checked, true);
  });

  void it('phase 1 fails without the lever: the echo is struck on its mark', () => {
    const r = play(0, clonesOf(0), [
      { kind: 'runTo', x: 400 },
      { kind: 'wait', ticks: 200 },
      { kind: 'runTo', x: 300 },
      { kind: 'wait', ticks: 100 },
    ]);
    assert.equal(r.escaped, false);
    assert.equal(tickOf(r.events, 'seer-fulfilled:0'), 276);
    assert.equal(tickOf(r.events, 'clone-shot:0:lance'), 276);
  });

  void it('hindsight: she strikes where you stood a second ago', () => {
    const r = play(0, [], [{ kind: 'wait', ticks: 500 }]);
    assert.equal(r.escaped, false);
    const mark = tickOf(r.events, 'seer-hindsight-mark:');
    assert.equal(mark, 320);
    // A failed tick isn't counted, so the death shows one tick early.
    assert.ok(Math.abs(tickOf(r.events, 'player-died:seer') - 380) <= 1);
    assert.match(r.failReason, /hindsight/);
  });

  void it('the opening foretells you harmlessly', () => {
    const r = play(0, [], [{ kind: 'wait', ticks: 110 }]);
    assert.equal(tickOf(r.events, 'seer-foretell:'), 20);
    assert.equal(tickOf(r.events, 'seer-foretell-end:stood'), 80);
    assert.equal(r.sim.player.alive, true);
  });

  void it('one echo does not clear phase 1 (no second target, no Resonance)', () => {
    const r = play(
      0,
      [{ actions: walkEast(1300) }],
      [...closeGate(150), ...dodge(300, 200)]
    );
    assert.equal(tickOf(r.events, 'seer-broken:drift:0'), 276);
    assert.equal(tickOf(r.events, 'seer-mark-none'), 456);
    assert.equal(has(r.events, 'seer-stagger:break'), false);
    assert.equal(r.sim.seer?.breaks, 0);
  });

  void it('phase 2 needs echo 2 within ~25 ticks of echo 1 for the double paradox', () => {
    const late = clonesOf(1).map((c, i) =>
      i === 1 ? { actions: [wait(40), ...walkEast(1400)] } : c
    );
    const r = play(1, late, runnerOf(1));
    assert.equal(has(r.events, 'seer-double-paradox'), false);
    assert.equal(r.escaped, false);
  });

  void it('phase 3: an echo 80 px short of her path gives no self-strike', () => {
    const short = clonesOf(2).map((c, i) =>
      i === 0
        ? {
            actions: [
              ...walkEast(1110),
              { kind: 'jumpTo', x: 1192 } as const,
              { kind: 'runTo', x: 1192 } as const,
              wait(345),
            ],
          }
        : c
    );
    const r = play(2, short, runnerOf(2));
    assert.equal(has(r.events, 'seer-self-strike'), false);
    assert.equal(r.escaped, false);
  });

  void it('phase 3: a displaced echo whose mark lies on her path is no self-strike', () => {
    // Close the gate before echo 1 passes: its mark is still read from its
    // recording (on her path) but the prophecy doesn't hold.
    const r = play(
      2,
      [clonesOf(2)[0]!],
      [
        { kind: 'runTo', x: 500 },
        { kind: 'face', dir: -1 },
        wait(150),
        { kind: 'fire' },
        ...dodge(300, 200),
      ]
    );
    assert.ok(has(r.events, 'seer-mark:0:1273:341:self'));
    assert.equal(tickOf(r.events, 'seer-broken:'), 336);
    assert.equal(has(r.events, 'seer-self-strike'), false);
    assert.equal(r.sim.seer?.breaks, 0);
  });

  void it('phase 3: the self-struck echo is spared and never read again', () => {
    const r = play(
      2,
      [clonesOf(2)[0]!],
      [...dodge(300, 200), { kind: 'wait', ticks: 200 }]
    );
    assert.equal(tickOf(r.events, 'seer-self-strike:0'), 336);
    assert.equal(r.sim.seer?.breaks, 2);
    assert.equal(has(r.events, 'clone-shot'), false);
    assert.equal(tickOf(r.events, 'seer-mark-none'), 516);
    // Her fate line: at x 1272 when that lance fell.
    assert.equal(seerPathX({ x1: 600, x2: 1320, pxPerTick: 2 }, 336), 1272);
  });

  void it('tying her tail ring during a cast leaves her fate unread', () => {
    // From post-l (x 860) a level hook bites her tail ring in her second
    // cast (the first is over before you can walk there) and you tie it.
    const r = play(
      0,
      [],
      [
        ...walkEast(800),
        wait(330),
        { kind: 'runTo', x: 860 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSeer', until: 'casting', maxTicks: 200 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(tickOf(r.events, 'chain-hooked:-1:shackle:seer-tail') > 420);
    assert.ok(has(r.events, 'seer-tether:-1'));
    assert.equal(tickOf(r.events, 'seer-unread'), 456);
    assert.equal(tickOf(r.events, 'seer-mark-none'), 156);
    assert.equal(
      r.events.filter((e) => body(e) === 'seer-mark-none').length,
      1
    );
  });
});
