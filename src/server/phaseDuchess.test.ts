import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_126, STAGE_126_SOLUTION } from '../shared/chambers/stage126';
import {
  DIZZY_TICKS,
  duchessBar,
  duchessChip,
  duchessSealCount,
  duchessSealsIntact,
} from '../shared/phaseDuchess';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 126 · The Phase Duchess', () => {
  const level = STAGE_126;
  const parts = STAGE_126_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[]
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    failReason: string;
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
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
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
  const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });
  /** A script without its chain presses. */
  const noChain = (actions: WaypointAction[]): WaypointAction[] =>
    actions.filter((a) => a.kind !== 'chain');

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

  void it('twelve seals over three phases; the bar and chip read the layers', () => {
    assert.equal(duchessSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(duchessSealsIntact(sim).filter(Boolean).length, 12);
    assert.equal(duchessChip(sim), 'echo', 'she opens at the east mark');
    for (let t = 0; t < 140; t += 1) stepSimulation(sim, 0);
    assert.equal(duchessChip(sim), 'now', 'then re-forms at the west mark');
    assert.match(duchessBar(sim).status, /The Veil/);
  });

  void it('layer-matched hits: your shot passes her echo-self (and would hit as an echo)', () => {
    // The P1 echo's script played by you: its shots and its hook all pass.
    const r = play(0, [], clonesOf(0)[0]!.actions);
    assert.equal(has(r.events, 'duchess-pass:-1'), true, 'it shimmers through');
    assert.equal(has(r.events, 'duchess-would-hit:echo:-1'), true);
    assert.equal(has(r.events, 'duchess-pin:echo'), false, 'no echo-pin hit');
    assert.equal(
      has(r.events, 'chain-hooked:-1:shackle:duchess-train'),
      false,
      'your hook flies through her echo-layer train ring'
    );
    assert.equal(has(r.events, 'duchess-torn'), false);
  });

  void it('phase 1: without the echo’s tie she never tears, and the phase fails', () => {
    const echo = clonesOf(0)[0]!;
    const r = play(0, [{ actions: noChain(echo.actions) }], runnerOf(0));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'duchess-torn'), false);
    assert.equal(has(r.events, 'duchess-seal:ordinary:echo'), true);
  });

  void it('phase 1: a tied chain holds her; she tears at her next phase change', () => {
    const r = play(0, clonesOf(0), runnerOf(0));
    const tied = r.events.find((e) => body(e).startsWith('chain-tied:0'));
    const torn = r.events.find((e) => body(e).startsWith('duchess-torn'));
    assert.ok(tied && torn);
    // Tied in her echo-layer re-form (c 216–245); torn at the next sweep (c 0).
    assert.equal(Number(torn.split(':')[0]), 90 + 720 + 1);
    assert.equal(has(r.events, 'duchess-seal:break:torn'), true);
  });

  void it('the wail shoots an echo in its cone; it never touches you', () => {
    const r = play(
      0,
      [{ actions: [{ kind: 'runTo', x: 1400, maxTicks: 400 }, wait(400)] }],
      [...runnerOf(0).slice(0, 7), wait(400)]
    );
    assert.equal(has(r.events, 'clone-shot:0:wail'), true);
    const solo = play(
      0,
      [],
      [{ kind: 'runTo', x: 1400, maxTicks: 400 }, wait(400)]
    );
    assert.equal(has(solo.events, 'duchess-wail-preview:-1'), true);
    assert.equal(has(solo.events, 'player-died'), false);
  });

  void it('the veil orb hunts you: standing at the spawn, you are struck', () => {
    const r = play(0, [], [wait(400)]);
    assert.equal(r.escaped, false);
    assert.match(r.failReason, /veil orb/);
  });

  void it('phase 2: Last Dance takes the nearest echo; a stagger stalls it', () => {
    const r = play(1, clonesOf(1), runnerOf(1));
    assert.equal(has(r.events, 'clone-hijacked:0:dance'), true);
    assert.equal(has(r.events, 'duchess-thread-snap:0'), true);
    assert.equal(r.sim.ghosts[0]!.strain, 'stall', 'the partner stalls');
    assert.equal(r.sim.ghosts[0]!.alive, true);
  });

  void it('phase 2: a lone echo is always the partner, so it never shoots', () => {
    const shooter = clonesOf(1)[1]!;
    const r = play(1, [shooter], runnerOf(1));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'clone-hijacked:0:dance'), true);
    assert.equal(has(r.events, 'duchess-seal:ordinary:echo'), false);
  });

  void it('phase 2: without the bell ring she is never rung out', () => {
    const runner = runnerOf(1);
    const cut = runner.findIndex((a) => a.kind === 'waitForDuchess');
    const r = play(1, clonesOf(1), runner.slice(0, cut - 1));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'duchess-ringout'), false);
    assert.equal(has(r.events, 'duchess-seal:ordinary:echo'), true);
  });

  void it('phase 2: a ring too far from her flashes the gap and does nothing', () => {
    // Shoot the bell while she re-forms at E′ (360 px from it).
    const r = play(
      1,
      [],
      [
        { kind: 'runTo', x: 819, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        wait(310),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.equal(has(r.events, 'bell-ring:bell-moon'), true);
    assert.equal(has(r.events, 'duchess-ring-far'), true);
    assert.equal(has(r.events, 'duchess-ringout'), false);
  });

  void it('phase 2: a partner freed mid-dance is dizzy (no arrow for a second)', () => {
    const partner = clonesOf(1)[0]!;
    const sol = solveLevelWithScript(
      level,
      {
        clones: [partner],
        finalPlayer: [...runnerOf(1).slice(0, 7), wait(395)],
      },
      1
    );
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
      segment: 1,
    });
    for (const input of sol.winningInputs) {
      if (sim.tick >= 390 || sim.status !== 'running') break;
      stepSimulation(sim, input);
    }
    const gh = sim.ghosts[0]!;
    assert.equal(gh.hijack, 'dance');
    // As a purification does: the thread lets go of it.
    delete gh.hijack;
    stepSimulation(sim, 0);
    assert.ok(sim.events.includes('duchess-partner-free:0'));
    assert.ok((gh.bow?.cooldown ?? 0) >= DIZZY_TICKS - 1);
    assert.equal(sim.duchess!.partner, null);
  });

  void it('phase 3: tying one bride only strains; both tied, they collide, torn', () => {
    const [a, b] = clonesOf(2);
    const r = play(2, clonesOf(2), runnerOf(2));
    assert.equal(has(r.events, 'duchess-collide:960'), true);
    assert.equal(has(r.events, 'duchess-seal:ordinary:gaze'), true);
    assert.equal(has(r.events, 'duchess-seal:break:torn'), true);
    // Echo 2 doesn't tie: the echo-bride alone strains, then breaks free.
    const lone = play(2, [a!, { actions: noChain(b!.actions) }], runnerOf(2));
    assert.equal(lone.escaped, false);
    assert.equal(has(lone.events, 'duchess-bride-held:1'), true);
    assert.equal(has(lone.events, 'duchess-collide'), false);
    assert.equal(has(lone.events, 'duchess-bride-free:1'), true);
    // Echo 1 doesn't tie: the now-bride alone.
    const other = play(2, [{ actions: noChain(a!.actions) }, b!], runnerOf(2));
    assert.equal(other.escaped, false);
    assert.equal(has(other.events, 'duchess-bride-held:0'), true);
    assert.equal(has(other.events, 'duchess-collide'), false);
  });

  void it('phase 3: the brides’ trains are echo-layer: only echoes tie them', () => {
    const r = play(2, clonesOf(2), runnerOf(2));
    assert.equal(
      has(r.events, 'chain-hooked:0:shackle:duchess-train-echo'),
      true
    );
    assert.equal(
      has(r.events, 'chain-hooked:1:shackle:duchess-train-now'),
      true
    );
    // The old one-echo plan: you tie the now-bride yourself. Your hook
    // flies through her train ring, so they never collide.
    const [a, b] = clonesOf(2);
    const runner = runnerOf(2);
    const cut = runner.findIndex(
      (x) => x.kind === 'waitUntil' && x.tick === 585
    );
    const tieAt = b!.actions.findIndex(
      (x) => x.kind === 'waitUntil' && x.tick === 585
    );
    const yoursTie = [
      ...runner.slice(0, cut + 1),
      ...b!.actions.slice(tieAt + 1, -1),
      ...runner.slice(cut + 1),
    ];
    const one = play(2, [a!], yoursTie);
    assert.equal(one.escaped, false);
    assert.equal(has(one.events, 'chain-fired:-1'), true, 'you do throw');
    assert.equal(has(one.events, 'chain-hooked:-1:shackle'), false);
    assert.equal(has(one.events, 'duchess-collide'), false);
  });

  void it('phase 3: one echo can’t tie both brides (one chain; the other ring is 800 px off)', () => {
    const [, b] = clonesOf(2);
    // Tie the now-bride at the inner turn, then race to post-e for the
    // echo-bride's outer turn: the first chain breaks before you arrive.
    const both = [
      ...b!.actions.slice(0, -1),
      { kind: 'runTo', x: 1520, maxTicks: 400 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire', maxTicks: 0 },
      { kind: 'wait', ticks: 4 },
      { kind: 'chain', action: 'tie' },
      { kind: 'wait', ticks: 30 },
    ] satisfies WaypointAction[];
    const r = play(2, [{ actions: both }], runnerOf(2));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'duchess-bride-held:0'), true);
    assert.equal(has(r.events, 'duchess-bride-free:0'), true);
    assert.equal(has(r.events, 'duchess-collide'), false);
  });
});
