import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_023, STAGE_023_SOLUTION } from '../shared/chambers/stage023';
import {
  orreryAtPointer,
  orreryDeck,
  orreryPhase,
  orreryPhaseLevel,
  orreryPower,
  wrapDeg,
} from '../shared/orrery';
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

void describe('Stage 23 · The Orrery Archer', () => {
  const level = STAGE_023;
  const power = orreryPower(level)!;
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
  const center = (a: { x: number }): number => a.x + ACTOR_WIDTH / 2;
  /** Walks until the centre is at x (± 3 px). */
  const walkTo = (sim: SimulationState, x: number): void => {
    for (let i = 0; i < 600 && Math.abs(center(sim.player) - x) > 3; i += 1) {
      stepSimulation(sim, center(sim.player) < x ? INPUT_RIGHT : INPUT_LEFT);
    }
  };
  /** An echo that walks to x and stands there. */
  const standAt = (segment: number, x: number): GhostRun => {
    const sim = simIn(segment);
    walkTo(sim, x);
    step(sim, INPUT_NONE, 10);
    return buildGhostRunFromState(sim, 'test', 1);
  };

  void it('clears all three phases and the server verifies them', () => {
    const solution = solveLevelWithScript(level, STAGE_023_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const parts = solution.segments ?? [];
    assert.equal(parts.length, 3);
    const verified = verifySegmentedRun(level, parts);
    assert.equal(verified.escaped, true, verified.failReason);
    assert.ok(verified.ticks <= 3000, `${verified.ticks} ticks: par is 50 s`);

    // Two seals a phase: two planets, the pin, then the kick and the bow.
    const marks = parts.map((part, segment) => {
      const sim = simIn(segment, part.ghostRuns);
      const events: string[] = [];
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        events.push(...sim.events);
      }
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      return events.filter(
        (e) =>
          e.startsWith('orrery-planet:') ||
          e === 'orrery-clutch' ||
          e === 'orrery-pin' ||
          e === 'orrery-kick' ||
          e === 'orrery-defeated' ||
          e === 'orrery-bow-taken'
      );
    });
    assert.deepEqual(marks, [
      ['orrery-planet:planet-w', 'orrery-planet:planet-e', 'orrery-clutch'],
      ['orrery-pin'],
      ['orrery-kick', 'orrery-defeated', 'orrery-bow-taken'],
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

  void it('never leaves you standing more than 3 s', () => {
    const solution = solveLevelWithScript(level, STAGE_023_SOLUTION);
    for (const segment of [0, 1, 2]) {
      const part = solution.segments![segment]!;
      const sim = simIn(segment, part.ghostRuns);
      let run = 0;
      let longest = 0;
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        const { x, y } = sim.player;
        stepSimulation(sim, input);
        run = sim.player.x === x && sim.player.y === y ? run + 1 : 0;
        longest = Math.max(longest, run);
      }
      assert.ok(longest <= 180, `phase ${segment + 1}: ${longest} ticks`);
    }
  });

  void it('gives each phase its own pieces', () => {
    const ids = (segment: number) => {
      const l = orreryPhaseLevel(level, segment);
      return {
        plats: l.platforms.map((p) => p.id),
        plates: l.switches.map((s) => s.id),
        panels: (l.panels ?? []).map((p) => p.id),
        crates: l.crates.map((c) => c.id),
        spikes: l.spikes.length,
      };
    };
    const p1 = ids(0);
    assert.deepEqual(p1.crates, ['planet-w', 'planet-e']);
    assert.deepEqual(p1.panels, ['ring-w', 'ring-e']);
    assert.deepEqual(p1.plates, ['star-w', 'star-e']);
    assert.equal(p1.spikes, 0, 'nothing to sacrifice an echo on');
    const p2 = ids(1);
    assert.deepEqual(p2.panels, ['ring-w', 'ring-e']);
    assert.deepEqual(p2.plates, ['brake-w']);
    assert.deepEqual(p2.crates, []);
    assert.equal(p2.spikes, 0);
    assert.deepEqual(ids(2).plates, ['brake-e']);
  });

  void it('cuts the rope on its way to a decoy, and the oak saves the decoy', () => {
    // An echo on the west star, behind the west ring post.
    const sim = simIn(0, [standAt(0, 214)]);
    const events = step(sim, INPUT_NONE, 200);
    assert.ok(events.includes('105:orrery-loose:0'));
    assert.ok(events.includes('105:crate-cut:planet-w'), 'rope cut first');
    assert.ok(events.some((e) => e.startsWith('105:arrow-stuck:ring-w')));
    assert.ok(sim.ghosts[0]!.alive, 'the decoy lives');
    // The gears bite the planet; the arm lurches a notch east.
    assert.ok(events.some((e) => e.endsWith('orrery-jolt')));
    assert.equal(sim.orrery!.angle, orreryPhase(level, 0)!.joltDeg);
    assert.equal(sim.orrery!.sealsBroken, 1);
  });

  void it('holds its shot at you behind wood, and shoots you in the open', () => {
    // You on the west star yourself: it won't waste an arrow through oak.
    const behind = simIn(0);
    walkTo(behind, 214);
    const held = step(behind, INPUT_NONE, 200);
    assert.equal(behind.status, 'running');
    assert.ok(held.includes('105:orrery-hold'));
    assert.ok(!held.some((e) => e.includes('crate-cut')));
    // Still in the open on the catwalk, under it: shot.
    const open = simIn(0);
    open.player.x = 706;
    open.player.y = 730 - ACTOR_HEIGHT;
    step(open, INPUT_NONE, 200);
    assert.equal(open.failReason, 'Shot by the Orrery Archer!');
  });

  void it('never looses at someone moving, nor at someone under stone', () => {
    // You pace back and forth in the open: every draw is held, nothing cut.
    const sim = simIn(0);
    walkTo(sim, 170);
    const events: string[] = [];
    for (let i = 0; i < 260 && sim.status === 'running'; i += 1) {
      step(sim, i % 14 < 7 ? INPUT_RIGHT : INPUT_LEFT, 1, events);
    }
    assert.equal(sim.status, 'running');
    assert.ok(events.includes('105:orrery-hold'));
    assert.ok(!events.some((e) => e.includes('crate-cut')));
    // Under the alcove's roof it never even sees you.
    const hid = simIn(0);
    const seen: number[] = [];
    for (let i = 0; i < 300; i += 1) {
      stepSimulation(hid, INPUT_NONE);
      seen.push(hid.orrery!.focus);
    }
    assert.ok(seen.every((f) => f === -2));
  });

  void it('sticks its arrows in the oak as 40 px steps behind a decoy', () => {
    const sim = simIn(1, [standAt(1, 214)]);
    // Its first two shots (from 8° and 323°) build the ladder's middle and
    // top before the perch first reaches the pointer.
    const events = step(sim, INPUT_NONE, 200);
    const early = sim.stuckArrows.map((a) => Math.round(a.y));
    assert.deepEqual(
      early.sort((a, b) => a - b),
      [449, 526]
    );
    step(sim, INPUT_NONE, 600, events);
    assert.ok(sim.ghosts[0]!.alive, 'the decoy behind the ring lives');
    const steps = sim.stuckArrows.filter((a) => a.panelId === 'ring-w');
    assert.ok(steps.length >= 4, `${steps.length} steps`);
    for (const a of steps) {
      assert.equal(a.x, 384, 'out of the east face');
      assert.ok(a.ticksLeft > 0 && a.ticksLeft <= 900);
    }
    assert.ok(
      events.some((e) => e.endsWith('orrery-hold')),
      'blind spots'
    );
  });

  void it('stops the arm and its draw while the brake is held', () => {
    // An echo steps on the brake at once: the arm never leaves its start.
    const brake = standAt(1, 470);
    const sim = simIn(1, [brake]);
    const events = step(sim, INPUT_NONE, 400);
    assert.ok(sim.orrery!.braked);
    const start = orreryPhase(level, 1)!.startDeg ?? 0;
    assert.ok(Math.abs(wrapDeg(sim.orrery!.angle) - start) < 10);
    assert.ok(!events.some((e) => e.includes('orrery-loose')));
  });

  void it('throws you off its deck while the arm turns', () => {
    const sim = simIn(1);
    step(sim, INPUT_NONE, 1);
    const deck = orreryDeck(power, sim.orrery!.angle + 0.5);
    sim.player.x = deck.x + 26;
    sim.player.y = deck.y - ACTOR_HEIGHT;
    step(sim, INPUT_NONE, 3);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failReason, 'Flung off the orrery arm!');
  });

  void it('gives up its pin only while braked at the pointer', () => {
    const def = orreryPhase(level, 1)!;
    const oa = simIn(1).orrery!;
    oa.braked = true;
    for (const [angle, live] of [
      [180, false],
      [230, false],
      [262, true],
      [270, true],
      [290, false],
    ] as const) {
      oa.angle = angle + 720;
      assert.equal(orreryAtPointer(oa, def), live, `${angle}°`);
    }
    oa.braked = false;
    oa.angle = 262;
    assert.equal(orreryAtPointer(oa, def), false, 'not while it turns');
  });

  void it('builds no ladder for you: you cannot be your own decoy', () => {
    // You stand where the decoy would, behind the west ring post: it holds
    // every shot (never through wood at you), so the oak stays bare.
    const sim = simIn(1);
    walkTo(sim, 214);
    const events = step(sim, INPUT_NONE, 400);
    assert.equal(sim.status, 'running');
    assert.equal(sim.stuckArrows.length, 0);
    assert.ok(!events.some((e) => e.includes('orrery-loose')));
  });

  void it('opens the exit only once you hold the Meridian Bow', () => {
    const solution = solveLevelWithScript(level, STAGE_023_SOLUTION);
    const part = solution.segments![2]!;
    const sim = simIn(2, part.ghostRuns);
    let kickAt = -1;
    let bowAt = -1;
    for (const input of part.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      if (sim.events.includes('orrery-kick')) kickAt = sim.tick - 1;
      if (sim.events.includes('orrery-bow')) {
        bowAt = sim.tick - 1;
        assert.equal(sim.exitUnlocked, false);
        // The empty deck rests at 6 o'clock.
        assert.equal(Math.round(wrapDeg(sim.orrery!.angle)), 180);
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.equal(
      bowAt - kickAt,
      power.slipTicks + power.swingTicks + power.bowDelayTicks
    );
  });
});
