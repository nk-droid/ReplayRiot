import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_016, STAGE_016_SOLUTION } from '../shared/chambers/stage016';
import { echoWorldTick, lagwardenPhaseLevel } from '../shared/lagwarden';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

void describe('Stage 16 · The Lagwarden', () => {
  const level = STAGE_016;
  const boss = level.boss!;
  const simIn = (segment: number, runs: GhostRun[] = []): SimulationState =>
    createInitialSimulation(level, runs, 'hooded-runner', { segment });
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
  /** A clone recorded from a list of [input, ticks] steps. */
  const record = (
    segment: number,
    plan: Array<[InputBitmask, number]>,
    earlier: GhostRun[] = []
  ): GhostRun => {
    const sim = simIn(segment, earlier);
    for (const [input, ticks] of plan) step(sim, input, ticks);
    return buildGhostRunFromState(sim, 'test', earlier.length + 1);
  };
  const feet = (a: { y: number }): number => a.y + ACTOR_HEIGHT;
  const center = (a: { x: number }): number => a.x + ACTOR_WIDTH / 2;

  void it('clears all three phases and the server verifies them', () => {
    const solution = solveLevelWithScript(level, STAGE_016_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const parts = solution.segments ?? [];
    assert.equal(parts.length, 3);
    const verified = verifySegmentedRun(level, parts);
    assert.equal(verified.escaped, true, verified.failReason);
    assert.ok(verified.ticks <= 1800, `${verified.ticks} ticks: par is 30 s`);

    // Each phase snaps both of its seals on one tick; the last defeats him.
    const snaps = parts.map((part, segment) => {
      const sim = simIn(segment, part.ghostRuns);
      const events: string[] = [];
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        events.push(...sim.events);
      }
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      return events.filter(
        (e) => e.startsWith('lagwarden-snap:') || e === 'lagwarden-defeated'
      );
    });
    assert.deepEqual(snaps, [
      ['lagwarden-snap:seal-1', 'lagwarden-snap:seal-2'],
      ['lagwarden-snap:seal-3', 'lagwarden-snap:seal-4'],
      ['lagwarden-snap:seal-5', 'lagwarden-snap:seal-6', 'lagwarden-defeated'],
    ]);

    // Every phase fails with either echo removed.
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

  void it('swaps the floor layer, plates and levers with each phase', () => {
    const ids = (segment: number) => {
      const l = lagwardenPhaseLevel(level, segment);
      return {
        plats: l.platforms.map((p) => p.id),
        plates: l.switches.map((s) => s.id),
        levers: (l.levers ?? []).map((v) => v.id),
        crumbles: l.platforms.filter((p) => p.crumble).length,
      };
    };
    const p1 = ids(0);
    assert.ok(p1.plats.includes('lw-well') && !p1.plats.includes('lw-deck-w'));
    assert.deepEqual(p1.plates, ['seal-1', 'seal-2']);
    assert.deepEqual(p1.levers, []);
    const p2 = ids(1);
    assert.ok(p2.plats.includes('lw-shelf') && !p2.plats.includes('lw-well'));
    assert.deepEqual(p2.plates, ['seal-3', 'seal-4']);
    assert.deepEqual(p2.levers, ['lever-a', 'lever-b']);
    assert.equal(p2.crumbles, 0);
    const p3 = ids(2);
    assert.deepEqual(p3.plates, ['seal-5', 'seal-6']);
    assert.equal(p3.crumbles, 19, 'spans B1 and B2 (span A is solid)');
    // The engine plays each phase on its own layer.
    assert.deepEqual(
      simIn(1).level.platforms.map((p) => p.id),
      p2.plats
    );
  });

  void it('plays an echo late: held 90 ticks, then frozen 60 every 300', () => {
    // An echo walks right from tick 0 and jumps at its recording tick 214.
    const echo = record(0, [
      [INPUT_NONE, 214],
      [INPUT_JUMP, 26],
      [INPUT_NONE, 40],
    ]);
    const sim = simIn(0, [echo]);
    const g = () => sim.ghosts[0]!;
    step(sim, INPUT_NONE, echoWorldTick(boss, 214));
    assert.equal(echoWorldTick(boss, 214), 304);
    assert.ok(g().onGround, 'still on the floor at world 304');
    step(sim, INPUT_NONE, 1);
    assert.ok(g().vy < 0, 'its jump starts at world 304');
    // At world 330 (its recording tick 240) it freezes in mid-air.
    step(sim, INPUT_NONE, 330 - sim.tick);
    const hangY = g().y;
    const clock = sim.ghostClock;
    assert.equal(clock, 240);
    assert.ok(!g().onGround);
    step(sim, INPUT_NONE, 60);
    assert.equal(g().y, hangY, 'it hung still for the whole stop');
    assert.equal(sim.ghostClock, clock, 'and its recording paused');
    step(sim, INPUT_NONE, 1);
    assert.notEqual(g().y, hangY, 'it moves again at world 390');
  });

  void it('phase 1: a frozen echo is a step only the runner can use', () => {
    // Echo 1 walks to the far end of the well and jumps into its freeze mark.
    const echo = record(0, [
      [INPUT_RIGHT, 180],
      [INPUT_NONE, 34],
      [INPUT_JUMP, 26],
      [INPUT_NONE, 40],
    ]);
    /** You wait at the lip, leap at world 300 and land on the echo. */
    const leap = (sim: SimulationState): number => {
      step(sim, INPUT_RIGHT, 132);
      step(sim, INPUT_NONE, 300 - sim.tick);
      for (
        let held = 0;
        sim.status === 'running' && sim.tick < 400;
        held += 1
      ) {
        if (sim.player.rideIdx === 0) return sim.tick;
        const g = sim.ghosts[0]!;
        let input: InputBitmask = held < 26 ? INPUT_JUMP : INPUT_NONE;
        if (center(sim.player) < center(g) - 4) input |= INPUT_RIGHT;
        stepSimulation(sim, input);
      }
      return -1;
    };

    const sim = simIn(0, [echo]);
    const rodeAt = leap(sim);
    const g = sim.ghosts[0]!;
    assert.ok(rodeAt >= 330 && rodeAt < 380, `on the frozen echo at ${rodeAt}`);
    assert.ok(feet(g) < 440 && center(g) > 740, 'frozen near its apex');
    // Jump off before it thaws (release, then press): across the shaft.
    step(sim, INPUT_NONE, 1);
    step(sim, INPUT_RIGHT | INPUT_JUMP, 26);
    step(sim, INPUT_RIGHT, 30);
    assert.equal(sim.status, 'running');
    assert.ok(center(sim.player) > 920 && feet(sim.player) === 380, 'across');

    // Stay on past the thaw (and its coyote ticks): it drops away under
    // you and the jump is gone.
    const late = simIn(0, [echo]);
    leap(late);
    step(late, INPUT_NONE, 400 - late.tick);
    step(late, INPUT_RIGHT | INPUT_JUMP, 26);
    step(late, INPUT_RIGHT, 60);
    assert.ok(
      late.status === 'failed' || feet(late.player) > 380,
      'too late: no step across'
    );
  });

  void it('phase 1: a grounded echo in the well is too low to bridge the shaft', () => {
    // The doc's well (floor y 500) let an echo at its east edge be a step.
    const echo = record(0, [
      [INPUT_RIGHT, 182],
      [INPUT_NONE, 20],
    ]);
    const sim = simIn(0, [echo]);
    step(sim, INPUT_NONE, 330);
    const g = sim.ghosts[0]!;
    assert.ok(g.onGround && center(g) > 760, 'stands at the well edge');
    assert.ok(
      feet(g) - ACTOR_HEIGHT - 106 > 384,
      'a rider could never reach the floor line'
    );
  });

  void it('phase 2: each time-stop snaps flipped levers back to rest', () => {
    const sim = simIn(1);
    // You walk through Lever A at once: pushed over, its seal goes live.
    const events = step(sim, INPUT_RIGHT, 40);
    assert.ok(events.some((e) => e.endsWith('lever-flipped:lever-a:left')));
    assert.equal(sim.levers['lever-a']!.state, 'left');
    step(sim, INPUT_NONE, 330 - sim.tick, events);
    assert.equal(sim.levers['lever-a']!.state, 'left');
    step(sim, INPUT_NONE, 1, events);
    assert.ok(events.includes('330:lever-reset:lever-a'), 'reset at the stop');
    assert.equal(sim.levers['lever-a']!.state, 'right');
  });

  void it('phase 2: a seal counts only while its lever is pushed over', () => {
    // Echo on M1 without flipping Lever A (it jumps over the lever).
    const sim = simIn(1);
    step(sim, INPUT_RIGHT, 20);
    step(sim, INPUT_RIGHT | INPUT_JUMP, 14);
    step(sim, INPUT_RIGHT, 28);
    const events = step(sim, INPUT_NONE, 20);
    assert.ok(sim.activeSwitches['seal-3'], 'you hold M1');
    assert.equal(sim.levers['lever-a']!.state, 'right', 'lever at rest');
    assert.ok(!events.some((e) => e.includes('lagwarden-snap')));
  });

  void it('phase 3: an echo on a slab at its freeze mark is lost', () => {
    // Walks straight across: at recording tick 240 it is on span B1.
    const echo = record(2, [[INPUT_RIGHT, 300]]);
    const sim = simIn(2, [echo]);
    const events = step(sim, INPUT_NONE, 500);
    assert.equal(sim.ghosts[0]!.fate, 'lost');
    assert.ok(events.some((e) => e.endsWith('clone-lost:0')));
  });

  void it('keeps the archive door shut until he is defeated', () => {
    // Phase 2's deck runs to the door, but it stays locked.
    const sim = simIn(1);
    step(sim, INPUT_RIGHT, 180);
    step(sim, INPUT_RIGHT | INPUT_JUMP, 30);
    step(sim, INPUT_RIGHT, 300);
    assert.ok(center(sim.player) > 1800, 'at the door');
    assert.equal(sim.exitUnlocked, false);
    assert.equal(sim.status, 'running');
  });
});
