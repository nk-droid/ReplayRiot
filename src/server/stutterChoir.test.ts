import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  type GhostRun,
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_118, STAGE_118_SOLUTION } from '../shared/chambers/stage118';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  choirSealCount,
  choirSealsIntact,
  choirStaff,
  choirUpcoming,
} from '../shared/stutterChoir';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 118 · The Stutter Choir', () => {
  const level = STAGE_118;
  const parts = STAGE_118_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    lvl: LevelDef = level
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    ghostRuns: GhostRun[];
    inputs: InputBitmask[];
  } => {
    const sol = solveLevelWithScript(lvl, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(lvl, sol.ghostRuns, 'hooded-runner', {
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
      ghostRuns: sol.ghostRuns,
      inputs: sol.winningInputs,
    };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const count = (events: string[], prefix: string): number =>
    events.filter((e) => body(e).startsWith(prefix)).length;
  const ticksOf = (events: string[], prefix: string): number[] =>
    events
      .filter((e) => body(e).startsWith(prefix))
      .map((e) => Number(e.split(':')[0]));
  /** Moves every `waitUntil` at or after `from` in a script by `by`. */
  const shift = (
    actions: WaypointAction[],
    from: number,
    by: number
  ): WaypointAction[] =>
    actions.map((a) =>
      a.kind === 'waitUntil' && a.tick >= from ? { ...a, tick: a.tick + by } : a
    );

  void it('clears every verse with its two echoes; each echo is needed', () => {
    assert.equal(choirSealCount(level), 12);
    for (let seg = 0; seg < 3; seg += 1) {
      const run = play(seg, clonesOf(seg), runnerOf(seg));
      assert.ok(run.escaped, `phase ${seg + 1} escapes`);
      assert.ok(
        verifyRun(level, run.ghostRuns, run.inputs, { segment: seg }).escaped
      );
      // No echo dies, none is snagged.
      assert.ok(!has(run.events, 'clone-shot'), `phase ${seg + 1} no shot`);
      assert.ok(!has(run.events, 'paradox-snag'));
      assert.ok(run.sim.ghosts.every((g) => g.alive));
      for (let drop = 0; drop < run.ghostRuns.length; drop += 1) {
        const fewer = run.ghostRuns.filter((_, i) => i !== drop);
        assert.ok(
          !verifyRun(level, fewer, run.inputs, { segment: seg }).escaped,
          `phase ${seg + 1} needs echo ${drop + 1}`
        );
      }
    }
  });

  void it('a note snaps an echo back exactly 30 ticks; you never stutter', () => {
    // P2: notes at 240 (Crescent), 300 (Star), 360 (Bell).
    const walk: InputBitmask[] = Array.from({ length: 330 }, (_, k) =>
      k < 240 ? INPUT_RIGHT : INPUT_NONE
    );
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    const path: Array<{ x: number; y: number }> = [];
    for (const input of walk) {
      stepSimulation(rec, input);
      path.push({ x: rec.player.x, y: rec.player.y });
    }
    const run: GhostRun = { inputs: walk } as GhostRun;
    const sim = createInitialSimulation(level, [run], 'hooded-runner', {
      segment: 1,
    });
    const runnerX: number[] = [];
    for (let t = 0; t < 330; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      runnerX.push(sim.player.x);
      if (t === 239) assert.equal(sim.ghostClocks[0], 240);
      if (t === 240) {
        assert.ok(sim.events.includes('choir-stutter:0:30'));
        // Put back to the start of tick 210, then it played input 210.
        assert.equal(sim.ghostClocks[0], 211);
        assert.equal(sim.ghosts[0]!.x, path[210]!.x);
      }
      if (t === 300) assert.equal(sim.ghostClocks[0], 241);
    }
    // You walked on as if nothing sang.
    assert.deepEqual(
      runnerX.slice(0, 330),
      path.map((p) => p.x)
    );
  });

  void it('an arrow loosed just before a note is loosed again, quiver restored', () => {
    const run = play(1, clonesOf(1), runnerOf(1));
    const fired = ticksOf(run.events, 'shot-fired:0:');
    // Crescent double (30 apart), then Bell double (30 apart).
    assert.ok(fired.length >= 4);
    assert.equal(fired[1]! - fired[0]!, 30);
    assert.equal(fired[3]! - fired[2]!, 30);
    // Each echo spent one arrow per double: the snap gave it back.
    const start = level.quiver!.stun;
    assert.equal(run.sim.ghosts[0]!.bow!.stun, start - 2);
    assert.equal(run.sim.ghosts[1]!.bow!.stun, start - 1);
  });

  void it('double stitches take only an arrow and its repeat (your taps mend)', () => {
    // You alone, two taps 30 apart into Crescent's 60-tick note.
    const run = play(
      1,
      [],
      [
        { kind: 'runTo', x: 1320 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 222 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 252 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.equal(count(run.events, 'choir-stitch:crescent:-1:0/2'), 2);
    assert.ok(!has(run.events, 'choir-silenced'));
    // Echo shots 40 ticks earlier land before the note: no repeat, no cut.
    const early = clonesOf(1).map((c, i) =>
      i === 0 ? { ...c, actions: shift(c.actions, 200, -40) } : c
    );
    const late = play(1, early, runnerOf(1));
    assert.ok(!late.escaped);
    assert.ok(!has(late.events, 'choir-silenced:crescent'));
  });

  void it('a missed line wakes the verse; out of order is a Discord and a Chorus', () => {
    // P2 without echo 2: echo 1 silences Crescent; Star's note (the next
    // line) ends unsilenced, so Crescent wakes; then echo 1's Bell double
    // lands out of order.
    const run = play(1, [clonesOf(1)[0]!], [{ kind: 'wait', ticks: 420 }]);
    assert.ok(has(run.events, 'choir-silenced:crescent:0'));
    assert.deepEqual(ticksOf(run.events, 'choir-woke:missed'), [360]);
    assert.ok(has(run.events, 'choir-discord:bell:0'));
    const at = ticksOf(run.events, 'choir-discord')[0]!;
    assert.ok(ticksOf(run.events, 'choir-chorus-aim').includes(at));
    assert.ok(ticksOf(run.events, 'choir-chorus').some((t) => t === at + 36));
    assert.ok(!has(run.events, 'choir-silenced:star'));
  });

  void it('the hymn waits for no one: a missed line wakes the verse', () => {
    // P1: Bell is silenced, then nobody shoots Crescent at 660.
    const p1 = runnerOf(0);
    const cut = p1.findIndex((a) => a.kind === 'waitUntil' && a.tick === 645);
    const run = play(0, clonesOf(0), [
      ...p1.slice(0, cut),
      { kind: 'wait', ticks: 80 },
    ]);
    assert.ok(has(run.events, 'choir-silenced:bell'));
    const woke = ticksOf(run.events, 'choir-woke:missed');
    assert.deepEqual(woke, [690]);
    const intact = choirSealsIntact(run.sim);
    assert.equal(intact.filter(Boolean).length, 12);
  });

  void it('a plate echo stepping on under 30 ticks before a note is snapped off', () => {
    // An echo stepping onto the Crescent plate at ≈ 165 is put back off it
    // by the 180 note (to where it was at 150) and steps on again.
    const late: Clone = {
      actions: [
        { kind: 'waitUntil', tick: 142 },
        { kind: 'runTo', x: 200 },
        { kind: 'wait', ticks: 40 },
      ],
    };
    const run = play(0, [late], [{ kind: 'wait', ticks: 200 }]);
    const on = ticksOf(run.events, 'switch-on:p-cres');
    const off = ticksOf(run.events, 'switch-off:p-cres');
    assert.ok(on.length >= 2, 'it steps on again');
    assert.ok(
      off.some((t) => t === 181),
      'the 180 note snaps it off'
    );
  });

  void it('the Amen needs four repeated arrows and the Star plate from its glow', () => {
    const run = play(2, clonesOf(2), runnerOf(2));
    assert.ok(run.escaped);
    assert.ok(has(run.events, 'choir-amen-glow'));
    assert.equal(count(run.events, 'choir-stutter:1:30'), 4);
    assert.ok(has(run.events, 'choir-stitch:star:1:4/4'));
    assert.ok(has(run.events, 'choir-defeated'));
    // No plate holder: the Amen falters and the chord wakes.
    const holderless = play(
      2,
      [{ actions: [{ kind: 'wait', ticks: 10 }] }, clonesOf(2)[1]!],
      runnerOf(2)
    );
    assert.ok(!holderless.escaped);
    assert.ok(has(holderless.events, 'choir-amen-falter'));
    assert.ok(has(holderless.events, 'choir-woke:amen'));
    // Echo 2 loosing after the Amen starts: one arrow, no stuck record.
    const lateAmen = clonesOf(2).map((c, i) =>
      i === 1 ? { ...c, actions: shift(c.actions, 300, 80) } : c
    );
    const late = play(2, lateAmen, runnerOf(2));
    assert.ok(!late.escaped);
    assert.ok(!has(late.events, 'choir-defeated'));
  });

  void it('the Refrain Loops the echo nearest the console while Star sings', () => {
    // P2 with only echo 1 (Crescent): Star is never silenced, so the
    // Refrain (420) rings echo 1 at 375 and Loops it.
    const run = play(1, [clonesOf(1)[0]!], [{ kind: 'wait', ticks: 440 }]);
    assert.ok(has(run.events, 'choir-refrain-ring:0'));
    assert.ok(has(run.events, 'choir-refrain:0'));
    assert.ok(has(run.events, 'clone-fractured:0:loop'));
    assert.equal(ticksOf(run.events, 'choir-refrain:0')[0], 421);
  });

  void it('the Hymn Staff shows the notes in a recording’s own clock', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    for (let t = 0; t < 10; t += 1) stepSimulation(sim, INPUT_NONE);
    const staff = choirStaff(sim);
    assert.ok(staff);
    assert.equal(staff.beats.length, 8);
    assert.equal(staff.beats[0]!.at, 180);
    // P1: Crescent 180, Star 300, Bell 420: an echo hears them at 180,
    // 270, 360 of its own clock.
    assert.deepEqual(
      staff.echoMarks.slice(0, 3).map((m) => m.at),
      [180, 270, 360]
    );
    const notes = choirUpcoming(sim, 0, 700);
    assert.deepEqual(
      notes.map((n) => n.at),
      [180, 300, 420, 540, 660]
    );
  });

  void it('replays are exact (the stutter keeps no hidden state)', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const run = play(seg, clonesOf(seg), runnerOf(seg));
      const again = createInitialSimulation(
        level,
        run.ghostRuns,
        'hooded-runner',
        {
          segment: seg,
        }
      );
      for (const input of run.inputs) stepSimulation(again, input);
      assert.equal(again.status, run.sim.status);
      assert.equal(again.tick, run.sim.tick);
      assert.deepEqual(
        again.ghosts.map((g) => [g.x, g.y]),
        run.sim.ghosts.map((g) => [g.x, g.y])
      );
    }
    // A fire input mid-note from you is one arrow: you never repeat.
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    let shots = 0;
    for (let t = 0; t < 300; t += 1) {
      stepSimulation(sim, t === 230 ? INPUT_FIRE : INPUT_NONE);
      shots += sim.events.filter((e) => e.startsWith('shot-fired:-1')).length;
    }
    assert.equal(shots, 1);
  });
});
