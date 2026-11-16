import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_008, STAGE_008_SOLUTION } from '../shared/chambers/stage008';
import { AFTERIMAGE, COPYCAT, MIRROR_AXIS } from '../shared/copycat';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

void describe('Stage 8 · The Copycat Automaton', () => {
  const level = STAGE_008;
  const simIn = (segment: number, runs: GhostRun[] = []): SimulationState =>
    createInitialSimulation(level, runs, 'hooded-runner', { segment });
  const step = (
    sim: SimulationState,
    input: InputBitmask,
    ticks: number,
    events: string[] = []
  ): string[] => {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events);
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
  const center = (sim: SimulationState): number =>
    sim.player.x + ACTOR_WIDTH / 2;
  const boss = (sim: SimulationState) => {
    const cc = sim.copycat;
    if (!cc) throw new Error('no Automaton in stage 8');
    return cc;
  };

  void it('clears all three phases and the server verifies them', () => {
    const solution = solveLevelWithScript(level, STAGE_008_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const parts = solution.segments ?? [];
    assert.equal(parts.length, 3);
    const verified = verifySegmentedRun(level, parts);
    assert.equal(verified.escaped, true, verified.failReason);

    // Each phase breaks its seals with its takedowns (2 + 4 + 2).
    const takedowns = parts.map((part, segment) => {
      const sim = simIn(segment, part.ghostRuns);
      const events: string[] = [];
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        events.push(...sim.events);
      }
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      return events.filter((e) => e.startsWith('copycat-takedown:'));
    });
    assert.deepEqual(takedowns, [
      ['copycat-takedown:cc-hatch-m:2'],
      ['copycat-takedown:cc-hatch-w:2', 'copycat-takedown:cc-hatch-e:4'],
      ['copycat-takedown:cc-hatch-great:2'],
    ]);

    // Every phase fails with echo 1 removed.
    parts.forEach((part, segment) => {
      const fewer = part.ghostRuns.slice(1);
      assert.equal(
        verifyRun(level, fewer, part.winningInputs, { segment }).escaped,
        false,
        `phase ${segment + 1} still clears without echo 1`
      );
    });
  });

  void it('is blind to echoes in phase 1', () => {
    // An echo walks far toward the fence; you stand at the spawn.
    const echo = record(0, [[INPUT_RIGHT, 140]]);
    const sim = simIn(0, [echo]);
    step(sim, INPUT_NONE, 150);
    assert.ok(sim.ghosts[0]!.x > 500, 'the echo walked toward the fence');
    assert.equal(boss(sim).leader, -1, 'it still copies only you');
    assert.equal(boss(sim).x, MIRROR_AXIS * 2 - center(sim));
  });

  void it('copies whoever is nearest the fence in phase 2', () => {
    // An echo waits a moment, walks to about x 300 and waits.
    const echo = record(1, [
      [INPUT_NONE, 5],
      [INPUT_RIGHT, 63],
      [INPUT_NONE, 10],
    ]);
    const echoX = (sim: SimulationState): number =>
      sim.ghosts[0]!.x + ACTOR_WIDTH / 2;
    const sim = simIn(1, [echo]);
    step(sim, INPUT_NONE, 1);
    assert.equal(boss(sim).leader, -1, 'a tie goes to you');
    step(sim, INPUT_NONE, 79);
    assert.equal(boss(sim).leader, 0, 'the echo is nearer the fence');
    assert.ok(Math.abs(boss(sim).x - (MIRROR_AXIS * 2 - echoX(sim))) < 0.01);
    // You walk past the echo and take the strings back.
    step(sim, INPUT_RIGHT, 100);
    assert.ok(center(sim) > echoX(sim));
    step(sim, INPUT_NONE, 5);
    assert.equal(boss(sim).leader, -1, 'now you are nearest the fence');
    assert.ok(Math.abs(boss(sim).x - (MIRROR_AXIS * 2 - center(sim))) < 0.01);
  });

  void it('reads its leader 60 ticks late in phase 3', () => {
    const sim = simIn(2);
    const centers: number[] = [];
    const events: string[] = [];
    const go = (input: InputBitmask, ticks: number): void => {
      for (let i = 0; i < ticks; i += 1) {
        stepSimulation(sim, input);
        events.push(...sim.events.map((e) => `${sim.tick - 1}:${e}`));
        centers.push(center(sim));
        const t = sim.tick - 1;
        if (t >= COPYCAT.delayTicks) {
          assert.equal(
            boss(sim).targetX,
            MIRROR_AXIS * 2 - centers[t - COPYCAT.delayTicks]!,
            `tick ${t}: it heads for your mirror 60 ticks ago`
          );
        } else {
          assert.equal(boss(sim).x, COPYCAT.cogX, 'it waits a second first');
        }
      }
    };
    go(INPUT_NONE, 10);
    go(INPUT_JUMP | INPUT_RIGHT, 18);
    go(INPUT_RIGHT, 50);
    go(INPUT_NONE, 80);
    assert.equal(sim.status, 'running');
    assert.ok(
      events.includes('70:copycat-jump'),
      'your jump at tick 10 is its jump at tick 70'
    );
    assert.ok(
      Math.abs(boss(sim).x - (MIRROR_AXIS * 2 - center(sim))) < 0.01,
      'and it ends up on your mirror'
    );
  });

  void it('kills a runner who stands still in an Afterimage, and shoots echoes', () => {
    const still = simIn(0);
    const events = step(still, INPUT_NONE, 400);
    const every = AFTERIMAGE.every[0]!;
    assert.ok(events.includes('afterimage-telegraph:54'));
    assert.equal(still.status, 'failed');
    assert.equal(still.failCause, 'copycat');
    assert.equal(still.tick, every, 'the double lands at tick 360');

    // An echo idles at the spawn; you walk off as the outline glows.
    const echo = record(0, [[INPUT_NONE, 20]]);
    const moving = simIn(0, [echo]);
    step(moving, INPUT_NONE, every - AFTERIMAGE.telegraph + 8);
    const later = step(moving, INPUT_RIGHT, 60);
    assert.equal(moving.status, 'running', 'a runner who keeps moving lives');
    assert.ok(later.includes('copycat-shot:0'));
    assert.equal(moving.ghosts[0]!.fate, 'shot');
  });
});
