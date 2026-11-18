import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_RIGHT, type GhostRun } from '../shared/api';
import { STAGE_001, STAGE_001_SOLUTION } from '../shared/chambers/stage001';
import { STAGE_100, STAGE_100_SOLUTION } from '../shared/chambers/stage100';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  MEMORY_ECHO_ID,
  createInitialSimulation,
  lockedSlotCount,
  memoryEchoRun,
  stepSimulation,
  verifyRun,
  withLockedSlots,
  type SimulationOptions,
} from '../shared/simulation';

const solve = (
  finalPlayer: WaypointAction[],
  clones = STAGE_100_SOLUTION.clones
) => solveLevelWithScript(STAGE_100, { clones, finalPlayer });

const MAIN = solveLevelWithScript(STAGE_100, STAGE_100_SOLUTION);

/** Replays a run and reports where the runner got to. */
const replay = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  inputs: number[],
  options: SimulationOptions = {}
) => {
  const sim = createInitialSimulation(
    level,
    ghostRuns,
    'hooded-runner',
    options
  );
  let maxX = 0;
  for (const input of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    maxX = Math.max(maxX, sim.player.x + 14);
  }
  return { sim, maxX };
};

const ownRun = (id: string): GhostRun => ({
  id,
  author: 'test',
  levelId: STAGE_100.id,
  attemptNumber: 1,
  inputs: [INPUT_RIGHT],
  keyframes: [],
  durationTicks: 1,
  moves: 1,
  roleLabel: 'Test',
  skinId: 'hooded-runner',
});

/** The runner's script up to the first haul onto the battlement. */
const firstRelease = STAGE_100_SOLUTION.finalPlayer.findIndex(
  (a) => a.kind === 'chain' && a.action === 'release'
);
const UP_TO_BATTLEMENT = STAGE_100_SOLUTION.finalPlayer.slice(
  0,
  firstRelease + 1
);
const REST = STAGE_100_SOLUTION.finalPlayer.slice(firstRelease + 1);

/** From the battlement, an arrow level into the clock-bell, then the gold. */
const goldDetour = (arrow: 'resonance' | 'stun'): WaypointAction[] => [
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow },
  // Back down onto the secret ledge, jump for the lantern's gold...
  { kind: 'runTo', x: 470 },
  { kind: 'runTo', x: 420 },
  { kind: 'jump' },
  // ...and haul up again: your own anchor into the winch beam.
  { kind: 'runTo', x: 380 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 22 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 40 },
  { kind: 'wait', ticks: 12 },
  { kind: 'chain', action: 'release' },
];

void describe('Memory Echo: the locked clone slot (stage 100)', () => {
  void it("is stage 1's preset recording, from the level itself", () => {
    const stage1 = solveLevelWithScript(STAGE_001, STAGE_001_SOLUTION);
    const memory = memoryEchoRun(STAGE_100);
    assert.ok(memory);
    assert.equal(memory.id, MEMORY_ECHO_ID);
    assert.equal(memory.roleLabel, 'First Echo');
    assert.deepEqual(memory.inputs, stage1.ghostRuns[0]?.inputs);
    assert.equal(STAGE_100.memoryEcho?.from, 'preset:clocktower-tutorial');
    assert.equal(lockedSlotCount(STAGE_100), 1);
    assert.equal(lockedSlotCount(STAGE_001), 0);
    assert.equal(memoryEchoRun(STAGE_001), null);
  });

  void it('takes slot 1 ahead of the submitted clones, idempotently', () => {
    const a = ownRun('a');
    const b = ownRun('b');
    const runs = withLockedSlots(STAGE_100, [a]);
    assert.deepEqual(
      runs.map((r) => r.id),
      [MEMORY_ECHO_ID, 'a']
    );
    // Applying it again (paradox snags re-record behind it) changes nothing.
    assert.deepEqual(withLockedSlots(STAGE_100, runs), runs);
    // It takes one of maxClones: a second own clone is dropped...
    assert.deepEqual(
      withLockedSlots(STAGE_100, [a, b]).map((r) => r.id),
      [MEMORY_ECHO_ID, 'a']
    );
    // ...and a forged "memory" is replaced by the chamber's own.
    const forged = { ...ownRun(MEMORY_ECHO_ID), inputs: [] };
    const fixed = withLockedSlots(STAGE_100, [forged, a]);
    assert.deepEqual(fixed[0]?.inputs, memoryEchoRun(STAGE_100)?.inputs);
    assert.equal(fixed.length, 2);
    // Chambers without a Memory Echo are untouched.
    assert.equal(withLockedSlots(STAGE_001, [a, b]).length, 2);
  });

  void it('walks to the plate and holds the portcullis down for good', () => {
    const sim = createInitialSimulation(STAGE_100, []);
    assert.equal(sim.ghosts.length, 1);
    assert.equal(sim.ghosts[0]?.roleLabel, 'First Echo');
    let downAt = -1;
    for (let t = 0; t < 900; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      if (downAt < 0 && sim.activeSwitches['p-gate']) downAt = sim.tick;
    }
    assert.ok(downAt > 0 && downAt <= 70, `plate held at ${downAt}`);
    assert.ok(sim.activeSwitches['p-gate'], 'still held at 15 s');
    // Running for the open gate from the first tick: you're stopped short.
    assert.ok(sim.player.x + 28 <= 600, `runner at ${sim.player.x}`);
    assert.equal(sim.ghosts[0]?.alive, true);
  });

  void it('records into slot 2 only: the scripted run submits one clone', () => {
    assert.equal(MAIN.escaped, true, MAIN.failReason);
    assert.equal(MAIN.ghostRuns.length, 1);
    assert.notEqual(MAIN.ghostRuns[0]?.id, MEMORY_ECHO_ID);
    // Attempts as the server counts them: your clones + 1 = par.
    assert.equal(MAIN.ghostRuns.length + 1, STAGE_100.parAttempts);
  });

  void it('round-trips through the server verify (JSON, as submitted)', () => {
    const body = JSON.parse(
      JSON.stringify({
        ghostRuns: MAIN.ghostRuns,
        winningInputs: MAIN.winningInputs,
      })
    ) as { ghostRuns: GhostRun[]; winningInputs: number[] };
    const v = verifyRun(STAGE_100, body.ghostRuns, body.winningInputs);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.ticks, MAIN.ticks);
    assert.equal(v.goldFragmentCollected, undefined);
    // A client that also sends the Memory Echo (or a forged one) verifies
    // the same: the chamber's own recording always takes slot 1.
    const memory = memoryEchoRun(STAGE_100);
    assert.ok(memory);
    const forged = { ...memory, inputs: [] };
    for (const runs of [
      [memory, ...body.ghostRuns],
      [forged, ...body.ghostRuns],
    ]) {
      const again = verifyRun(STAGE_100, runs, body.winningInputs);
      assert.equal(again.escaped, true);
      assert.equal(again.ticks, MAIN.ticks);
    }
  });

  void it('needs both: echo 2 and the Memory Echo', () => {
    assert.equal(
      verifyRun(STAGE_100, [], MAIN.winningInputs).escaped,
      false,
      'without echo 2'
    );
    const { sim } = replay(STAGE_100, MAIN.ghostRuns, MAIN.winningInputs, {
      noMemoryEcho: true,
    });
    assert.notEqual(sim.status, 'escaped', 'without the Memory Echo');
    // A second own clone in slot 1's place is dropped, so echo 2 never plays.
    const pushedOut = verifyRun(
      STAGE_100,
      [ownRun('x'), ...MAIN.ghostRuns],
      MAIN.winningInputs
    );
    assert.equal(pushedOut.escaped, false);
  });
});

void describe('Stage 100: no way out without echo 2', () => {
  // The runner alone, with both anchors: over the gatehouse, across the
  // rampart gap and past the mirrored gatehouse, as echo 2 goes.
  const echo2 = STAGE_100_SOLUTION.clones[0]!.actions;
  const toSlot = echo2.slice(
    0,
    echo2.findIndex((a) => a.kind === 'jumpTo' && a.x === 1376)
  );

  void it('the slot and the roof keep you off the mirrored ledge', () => {
    for (const [name, tail] of Object.entries({
      'slot, steering east': [
        { kind: 'jumpTo', x: 1376 },
        { kind: 'walk', dir: 1, ticks: 90 },
      ],
      "roof's end, steering west": [
        { kind: 'jumpTo', x: 1340 },
        { kind: 'jumpTo', x: 1500 },
        { kind: 'runTo', x: 1630 },
        { kind: 'walk', dir: 1, ticks: 8 },
        { kind: 'walk', dir: -1, ticks: 90 },
      ],
      'floor jumps under the ledge': [
        { kind: 'jumpTo', x: 1376 },
        { kind: 'runTo', x: 1376 },
        { kind: 'runTo', x: 1460 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 1490 },
        { kind: 'jumpTo', x: 1430 },
      ],
    } satisfies Record<string, WaypointAction[]>)) {
      const run = solve([...toSlot, ...tail], []);
      assert.equal(run.escaped, false, name);
      const { sim } = replay(STAGE_100, [], run.winningInputs);
      const p = sim.player;
      assert.ok(
        !(p.onGround && (p.y + 38 === 300 || p.y + 38 === 270)),
        `${name}: on the mirrored ledge or the dais`
      );
    }
  });

  void it('the rampart gap is no running jump', () => {
    const run = solve(
      [
        ...UP_TO_BATTLEMENT,
        { kind: 'runTo', x: 878 },
        { kind: 'jumpTo', x: 1200, holdJumpTicks: 20 },
      ],
      []
    );
    const { sim } = replay(STAGE_100, [], run.winningInputs);
    assert.notEqual(sim.status, 'escaped');
    assert.ok(sim.player.y + 38 > 200, 'never reaches the far rampart');
  });
});

void describe('Stage 100: the lantern gold', () => {
  void it('a Resonance ring breaks the lantern; you take the gold and escape', () => {
    const run = solve([
      ...UP_TO_BATTLEMENT,
      ...goldDetour('resonance'),
      ...REST,
    ]);
    assert.equal(run.escaped, true, run.failReason);
    const v = verifyRun(STAGE_100, run.ghostRuns, run.winningInputs);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.goldFragmentCollected, true);
    // Echo 2 never takes it.
    const { sim } = replay(STAGE_100, [], run.ghostRuns[0]!.inputs);
    assert.ok(!sim.goldFragmentCollected);
  });

  void it('a plain ring falls short, so the gold stays shut in', () => {
    const run = solve([...UP_TO_BATTLEMENT, ...goldDetour('stun'), ...REST]);
    const { sim } = replay(STAGE_100, run.ghostRuns, run.winningInputs);
    assert.ok(sim.events.length >= 0 && sim.glass['hh-lantern']);
    assert.notEqual(sim.glass['hh-lantern']?.phase, 'broken');
    assert.ok(!sim.goldFragmentCollected);
  });

  void it('the lantern is no step: a jump on the ledge passes through it', () => {
    const run = solve(
      [
        ...UP_TO_BATTLEMENT.slice(0, 4),
        { kind: 'runTo', x: 420 },
        { kind: 'jump' },
      ],
      []
    );
    const sim = createInitialSimulation(STAGE_100, []);
    let top = 999;
    for (const input of run.winningInputs) {
      stepSimulation(sim, input);
      top = Math.min(top, sim.player.y);
    }
    // Its head went up through the lantern (y 220–260) and it landed back.
    assert.ok(top < 220, `head reached ${top}`);
    assert.equal(sim.player.y + 38, 300);
    assert.ok(!sim.goldFragmentCollected);
  });
});
