import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_114, STAGE_114_SOLUTION } from '../shared/chambers/stage114';
import {
  jestersBar,
  jestersSealCount,
  jestersSealsIntact,
} from '../shared/jesters';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 114 · The Twinswap Jesters', () => {
  const level = STAGE_114;
  const parts = STAGE_114_SOLUTION.segments ?? [];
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
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((e) => body(e).startsWith(prefix));
    return hit ? Number(hit.split(':')[0]) : -1;
  };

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

  void it('every phase needs its echoes (none clears alone)', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const r = play(seg, [], runnerOf(seg));
      assert.equal(r.escaped, false, `phase ${seg + 1} fails alone`);
    }
    // P2 also needs both: without the decoy you are traded at once.
    const p2 = clonesOf(1);
    const noDecoy = play(1, [p2[1]!], runnerOf(1));
    assert.equal(noDecoy.escaped, false);
  });

  void it('P1: a lone hit gives no seal; 30 ticks later they dodge-swap', () => {
    // Echo 1's script played alone: its mask hit has no partner.
    const r = play(0, [], clonesOf(0)[0]!.actions);
    const hit = firstAt(r.events, 'jesters-mask:');
    const dodge = firstAt(r.events, 'jesters-dodge:');
    assert.ok(hit > 0);
    assert.equal(dodge, hit + 30);
    assert.ok(
      r.events.some(
        (e) =>
          Number(e.split(':')[0]) === dodge && body(e) === 'jesters-swap:twin'
      )
    );
    assert.equal(has(r.events, 'jesters-seal:ordinary'), false);
  });

  void it('P1: a tied ankle turns the swap into a fumble; an untied hook is shaken off', () => {
    const tied = play(0, clonesOf(0), runnerOf(0));
    assert.ok(firstAt(tied.events, 'jesters-fumble:') > 0);
    assert.ok(has(tied.events, 'jesters-seal:break:fumble'));
    // The same echo without its tie: the hook dangles and they swap.
    const actions = clonesOf(0)[0]!.actions.filter(
      (a) => !(a.kind === 'chain' && a.action === 'tie')
    );
    const loose = play(0, [], actions);
    assert.ok(has(loose.events, 'jesters-shook:'));
    assert.equal(has(loose.events, 'jesters-fumble:'), false);
  });

  void it('a jingle-ball lands where you stood: it kills you and shoots an echo alike', () => {
    const stand: WaypointAction[] = [
      { kind: 'runTo', x: 300 },
      { kind: 'wait', ticks: 400 },
    ];
    const alone = play(0, [], stand);
    assert.equal(alone.failReason, 'Struck by a jingle-ball');
    // The same run as an echo, with you elsewhere: the echo is shot.
    const away: WaypointAction[] = [
      { kind: 'runTo', x: 930 },
      { kind: 'jumpTo', x: 1087 },
      { kind: 'wait', ticks: 200 },
    ];
    const echo = play(0, [{ actions: stand }], away);
    assert.ok(has(echo.events, 'clone-shot:0:jingle'));
  });

  void it('P2: a traded body stalls an echo, and a traded runner loses the attempt there', () => {
    const decoy = clonesOf(1)[0]!.actions;
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    const solo = play(1, [], decoy);
    assert.equal(solo.failReason, 'Traded away by the jesters');
    const traded = firstAt(solo.events, 'jesters-swap:trade:0:-1');
    assert.ok(traded > 0);
    // Events carry the tick after their step; a failed step stays put.
    assert.equal(solo.sim.tick + 1, traded + 60);
    // Recorded, that run becomes an echo that stalls in the same place.
    for (const input of solo.inputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
    }
    const ghost = buildGhostRunFromState(sim, 'test', 1);
    const replay = play(
      1,
      [{ actions: decoy }],
      [
        { kind: 'runTo', x: 900 },
        { kind: 'wait', ticks: 200 },
      ]
    );
    assert.ok(has(replay.events, 'jesters-swap:trade:0:0'));
    const stall = firstAt(replay.events, 'clone-fractured:0:stall');
    assert.equal(stall, traded + 60);
    assert.equal(ghost.inputs.length, solo.inputs.length);
  });

  void it('P2: without the bait on the star the chandelier lands on nobody', () => {
    const [decoy, bait] = clonesOf(1);
    const noBait: Clone = {
      actions: bait!.actions.filter(
        (a) => !(a.kind === 'runTo' && a.x === 720)
      ),
    };
    const r = play(1, [decoy!, noBait], runnerOf(1));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'jesters-crushed:'), false);
  });

  void it('P3: the rope catches a body standing in it; the Bind is the Phase Break', () => {
    const stand = play(
      2,
      [],
      [
        { kind: 'runTo', x: 700 },
        { kind: 'wait', ticks: 200 },
      ]
    );
    assert.equal(stand.failReason, 'Caught by the jump rope');
    const full = play(2, clonesOf(2), runnerOf(2));
    assert.ok(has(full.events, 'jesters-tangle:'));
    assert.ok(has(full.events, 'jesters-seal:break:tangle'));
    assert.ok(has(full.events, 'jesters-defeated'));
    // Without the Bind: no heap, no Phase Break.
    const noBind: Clone = {
      actions: clonesOf(2)[0]!.actions.filter(
        (a) => !(a.kind === 'chain' && a.action === 'bind')
      ),
    };
    const r = play(2, [noBind], runnerOf(2));
    assert.equal(r.escaped, false);
    assert.equal(has(r.events, 'jesters-tangle:'), false);
  });

  /** P3's old one-echo route: echo 1 strikes, Binds, then shoots the heap. */
  const oneEchoBinder: Clone = {
    actions: [
      { kind: 'runTo', x: 600 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'waitUntil', tick: 205 },
      { kind: 'jump' },
      { kind: 'waitUntil', tick: 277 },
      { kind: 'jump' },
      { kind: 'runTo', x: 500 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 433 },
      { kind: 'fire' },
      { kind: 'runTo', x: 620 },
      { kind: 'face', dir: -1 },
      { kind: 'waitForJesters', until: 'hookable', maxTicks: 200 },
      { kind: 'chain', action: 'fire' },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'bind' },
      { kind: 'waitForJesters', until: 'heap', maxTicks: 200 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 20 },
    ],
  };

  void it('P3: one echo fails: the tangle wraps its binder, who cannot shoot the heap', () => {
    const r = play(2, [oneEchoBinder], runnerOf(2));
    assert.equal(r.escaped, false);
    assert.ok(has(r.events, 'jesters-seal:ordinary'), 'the strike still lands');
    assert.ok(has(r.events, 'jesters-wrapped:0'), 'the binder is wrapped');
    const wrapped = firstAt(r.events, 'jesters-wrapped:0');
    const dry = firstAt(r.events, 'shot-dry:0');
    assert.ok(dry > wrapped, 'its heap arrow stays in the quiver');
    assert.equal(has(r.events, 'jesters-seal:break'), false);
  });

  void it('P3: one body can’t double-tap the heap (its window is 18 ticks)', () => {
    // The binder is wrapped; you try both masks alone: level from the left,
    // then through the heap and level back from its right.
    const binder = clonesOf(2)[0]!;
    const solo: WaypointAction[] = [
      { kind: 'runTo', x: 330 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'waitForJesters', until: 'heap', maxTicks: 700 },
      { kind: 'runTo', x: 640 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 748 },
      { kind: 'face', dir: -1 },
      // The bow's 30-tick reload.
      { kind: 'wait', ticks: 3 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 30 },
    ];
    const r = play(2, [binder], solo);
    assert.equal(r.failReason, '', r.failReason);
    const left = firstAt(r.events, 'jesters-mask:0:-1');
    const right = firstAt(r.events, 'jesters-mask:1:-1');
    assert.ok(left > 0 && right > 0, 'both masks are hit');
    const gap = right - left;
    assert.ok(gap > 18 && gap <= 30, `gap ${gap}: inside 30, outside 18`);
    assert.equal(has(r.events, 'jesters-seal:break'), false);
  });

  void it('the boss bar counts 12 seals and reads the act', () => {
    assert.equal(jestersSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.deepEqual(jestersSealsIntact(sim), Array(12).fill(true));
    assert.match(jestersBar(sim).status, /Places/);
    const p1 = play(0, clonesOf(0), runnerOf(0));
    assert.deepEqual(jestersSealsIntact(p1.sim).slice(0, 4), [
      false,
      false,
      false,
      false,
    ]);
  });
});
