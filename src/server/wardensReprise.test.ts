import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_016, STAGE_016_SOLUTION } from '../shared/chambers/stage016';
import { STAGE_044, STAGE_044_SOLUTION } from '../shared/chambers/stage044';
import { STAGE_073, STAGE_073_SOLUTION } from '../shared/chambers/stage073';
import { STAGE_146, STAGE_146_SOLUTION } from '../shared/chambers/stage146';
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
import {
  repriseBar,
  repriseSealCount,
  repriseSealsIntact,
} from '../shared/wardensReprise';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe("Stage 146 · Wardens' Reprise", () => {
  const level = STAGE_146;
  const parts = STAGE_146_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    watch?: (sim: SimulationState) => void
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    ghostRuns: GhostRun[];
    inputs: InputBitmask[];
  } => {
    const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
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
  /** Phase 1: an echo pacing between the crate and his lantern's reach. */
  const pace: WaypointAction[] = Array.from(
    { length: 6 },
    (): WaypointAction[] => [
      { kind: 'walk', dir: 1, ticks: 24 },
      { kind: 'walk', dir: -1, ticks: 24 },
    ]
  ).flat();
  /** Phase 1: from the spawn over the iron crate to post-lw. */
  const toPost: WaypointAction[] = [
    { kind: 'runTo', x: 320 },
    { kind: 'jumpTo', x: 440 },
    { kind: 'runTo', x: 510 },
    { kind: 'face', dir: 1 },
  ];
  /** Phase 1: hook the lantern cuff 45° from the post and tie it. */
  const tieCuff: WaypointAction[] = [
    ...toPost,
    { kind: 'waitForShackle', id: 'reprise-cuff', until: 'hookable' },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
  ];

  void it('each phase of the scripted solution clears and verifies; no echo dies', () => {
    for (let seg = 0; seg < 4; seg += 1) {
      const r = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(r.escaped, true, `phase ${seg + 1} clears`);
      const v = verifyRun(level, r.ghostRuns, r.inputs, { segment: seg });
      assert.equal(v.escaped, true, `phase ${seg + 1} verifies`);
      assert.equal(has(r.events, 'clone-shot'), false, 'no echo is shot');
      assert.equal(has(r.events, 'clone-shattered'), false, 'none shatters');
      assert.ok(
        r.sim.ghosts.every((g) => g.alive),
        'every echo lives'
      );
    }
  });

  void it('twelve seals over four phases; the bar reads the wardens', () => {
    assert.equal(repriseSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(repriseSealsIntact(sim).filter(Boolean).length, 12);
    for (let t = 0; t < 280; t += 1) stepSimulation(sim, 0);
    assert.match(repriseBar(sim).status, /Late Again · Time-stop in/);
  });

  void it('the Lagwarden holds echoes 90 ticks, then stops them in each wind-up’s stop', () => {
    const walker: Clone = {
      actions: [{ kind: 'runTo', x: 320 }, { kind: 'jumpTo', x: 440 }, ...pace],
    };
    const xs: number[] = [];
    play(0, [walker], [wait(400)], (sim) => xs.push(sim.ghosts[0]?.x ?? 0));
    assert.equal(xs[60], xs[0], 'held through the opening');
    assert.ok((xs[200] ?? 0) > (xs[100] ?? 0), 'it walks after the hold');
    assert.equal(xs[360], xs[340], 'frozen in the first stop (330–389)');
  });

  void it('a tied cuff turns the stop on him: he freezes, the echoes run on', () => {
    const walker: Clone = {
      actions: [{ kind: 'runTo', x: 320 }, { kind: 'jumpTo', x: 440 }, ...pace],
    };
    const xs: number[] = [];
    const r = play(0, [walker], [...tieCuff, wait(560)], (sim) =>
      xs.push(sim.ghosts[0]?.x ?? 0)
    );
    assert.equal(tickOf(r.events, 'reprise-rebound:0'), 329);
    assert.ok((xs[360] ?? 0) > (xs[340] ?? 0), 'the echo keeps walking');
    // Tempered Links: his own stop lasts 180 ticks, then he tears free.
    assert.equal(tickOf(r.events, 'reprise-thaw'), 510);
  });

  void it('his own freeze lasts only while the wrist stays tied', () => {
    const r = play(
      0,
      [],
      [...tieCuff, wait(340), { kind: 'chain', action: 'recall' }, wait(520)]
    );
    const thaw = tickOf(r.events, 'reprise-thaw');
    assert.ok(thaw > 330 && thaw < 400, `thawed early (${thaw})`);
  });

  void it('an untied hook on the cuff is shaken off', () => {
    const r = play(
      0,
      [],
      [
        ...toPost,
        { kind: 'waitForShackle', id: 'reprise-cuff', until: 'hookable' },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(r.events, 'reprise-shook:-1'));
    assert.equal(has(r.events, 'reprise-rebound'), false);
  });

  void it('the dial takes only a level arrow: a 45° shot from the floor glances off', () => {
    const r = play(
      0,
      [],
      [
        { kind: 'runTo', x: 320 },
        { kind: 'jumpTo', x: 440 },
        { kind: 'runTo', x: 476 },
        { kind: 'face', dir: 1 },
        wait(272),
        { kind: 'fire', up: true },
        wait(330),
      ]
    );
    assert.equal(has(r.events, 'reprise-seal'), false, 'no seal');
    assert.ok(
      has(r.events, 'reprise-snap:dial-slant') ||
        has(r.events, 'reprise-snap:coat'),
      'the arrow snaps'
    );
  });

  void it('phase 1 fails without the echo on the crate (no way up to the ledge)', () => {
    const r = play(0, [], runnerOf(0));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'reprise-seal'), false);
  });

  void it('his lantern sweeps whoever stands in front of him', () => {
    const r = play(
      0,
      [],
      [
        { kind: 'runTo', x: 320 },
        { kind: 'jumpTo', x: 440 },
        { kind: 'runTo', x: 620 },
        wait(200),
      ]
    );
    assert.ok(has(r.events, 'reprise-sweep-raise'));
    assert.equal(r.sim.failCause, 'reprise');
  });

  void it('the shears cut a post tie 60 ticks after it is tied', () => {
    const r = play(1, clonesOf(1), runnerOf(1));
    const tied = tickOf(r.events, 'chain-tied:0:post:post-g1');
    const cut = r.events.find(
      (e) => body(e).startsWith('reprise-shears-cut:') && body(e).endsWith(':0')
    );
    assert.ok(tied > 0 && cut);
    assert.equal(Number(cut.split(':')[0]) - tied, 60);
  });

  void it('two post ties open the keyhole for the ordinary seal only, never the Break', () => {
    const r = play(1, clonesOf(1), runnerOf(1));
    assert.ok(has(r.events, 'reprise-keyhole:tied:-1'));
    assert.ok(has(r.events, 'reprise-seal:ordinary:keyhole'));
    // The Break came only from the Bind through both flails.
    assert.ok(has(r.events, 'reprise-keyhole:break:-1'));
    const bound = tickOf(r.events, 'chain-bound:-1:shackle:flail-1-ring');
    assert.ok(bound > 0 && bound < tickOf(r.events, 'reprise-keyhole:break'));
  });

  void it('his lock knows his chains: a tier’s own arrow snaps', () => {
    const tierA = clonesOf(1)[0];
    assert.ok(tierA);
    const r = play(
      1,
      [tierA],
      [
        { kind: 'runTo', x: 1090 },
        { kind: 'jumpTo', x: 1200 },
        { kind: 'runTo', x: 1360 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShackle', id: 'flail-2-ring', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 1369 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(r.events, 'reprise-snap:keyhole-bound:-1'));
    assert.equal(has(r.events, 'reprise-seal'), false);
  });

  void it('a Bind through both flails is never sheared; he rips it free after 180', () => {
    const r = play(
      1,
      [],
      [
        { kind: 'runTo', x: 1090 },
        { kind: 'jumpTo', x: 1200 },
        { kind: 'runTo', x: 1338 },
        wait(136),
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
        wait(420),
      ]
    );
    const bound = tickOf(r.events, 'chain-bound:-1');
    assert.ok(bound > 0, 'bound');
    assert.equal(has(r.events, 'reprise-shears-cut'), false);
    assert.equal(tickOf(r.events, 'reprise-rip:-1'), bound + 180);
  });

  void it('phase 3: Resonance snaps off the reprise heartglass', () => {
    const [echo] = clonesOf(2);
    assert.ok(echo);
    const actions = echo.actions.map((a) =>
      a.kind === 'fire' ? { ...a, arrow: 'resonance' as const } : a
    );
    const r = play(2, [{ actions }], runnerOf(2));
    assert.ok(has(r.events, 'matron-stagger:-1'), 'the runner staggers her');
    assert.ok(has(r.events, 'matron-snap:heart-kind:0'));
    assert.equal(r.escaped, false);
  });

  void it('phase 3: a Heavy Arrow before the stagger shatters on armoured glass', () => {
    const [echo] = clonesOf(2);
    assert.ok(echo);
    const actions = echo.actions.map((a) =>
      a.kind === 'waitUntil' ? { ...a, tick: 130 } : a
    );
    const r = play(2, [{ actions }], runnerOf(2));
    assert.ok(has(r.events, 'matron-snap:heart-shut:0'));
    assert.equal(has(r.events, 'reprise-seal:break'), false);
  });

  void it('phase 4 needs all three shots: drop any one and the encore misses', () => {
    const noFire = (actions: WaypointAction[]): WaypointAction[] =>
      actions.filter((a) => a.kind !== 'fire');
    const [binder, back] = clonesOf(3);
    assert.ok(binder && back);
    const variants: Array<[Clone[], WaypointAction[]]> = [
      [[binder, back], noFire(runnerOf(3))],
      [[binder, { actions: noFire(back.actions) }], runnerOf(3)],
      [[{ actions: noFire(binder.actions) }, back], runnerOf(3)],
    ];
    for (const [clones, runner] of variants) {
      const r = play(3, clones, runner);
      assert.equal(
        r.events.some((e) => body(e) === 'reprise-encore'),
        false
      );
      assert.equal(has(r.events, 'reprise-defeated'), false);
    }
  });

  void it('phase 4: a lone weak-point hit staggers but breaks no seal', () => {
    const [binder, back] = clonesOf(3);
    assert.ok(binder && back);
    let intact = 0;
    const r = play(
      3,
      [binder, { actions: back.actions.filter((a) => a.kind !== 'fire') }],
      runnerOf(3),
      (sim) => {
        if (sim.tick === 330)
          intact = repriseSealsIntact(sim).filter(Boolean).length;
      }
    );
    assert.ok(has(r.events, 'reprise-encore-hit:dial:-1'));
    assert.equal(intact, 3, 'phase 4 keeps its three seals');
  });

  void it('the encore lands inside one second and opens the stair door', () => {
    const r = play(3, clonesOf(3), runnerOf(3));
    const hits = ['dial', 'keyhole', 'back'].map((k) =>
      tickOf(r.events, `reprise-encore-hit:${k}`)
    );
    assert.ok(hits.every((h) => h > 0));
    assert.ok(Math.max(...hits) - Math.min(...hits) <= 60);
    assert.ok(has(r.events, 'reprise-defeated'));
    assert.equal(r.sim.status, 'escaped');
  });

  void it('the original wardens replay exactly as before (stages 16, 44, 73)', () => {
    const cases: Array<[LevelDef, LevelSolutionScript, number]> = [
      [STAGE_016, STAGE_016_SOLUTION, 1762],
      [STAGE_044, STAGE_044_SOLUTION, 1152],
      [STAGE_073, STAGE_073_SOLUTION, 1076],
    ];
    for (const [lvl, script, ticks] of cases) {
      const sol = solveLevelWithScript(lvl, script);
      assert.equal(sol.escaped, true, `${lvl.id} clears`);
      assert.equal(sol.ticks, ticks, `${lvl.id} takes ${ticks} ticks`);
    }
  });
});
