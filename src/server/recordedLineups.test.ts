import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun } from '../shared/api';
import { STAGE_001 } from '../shared/chambers/stage001';
import {
  parseGhostRun,
  parseGhostRuns,
  parseSegmentRuns,
} from '../shared/guards';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
} from '../shared/simulation';

/**
 * daily-086's `LevelDef.recordedLineups`: a recording keeps the echoes it
 * was recorded behind (`GhostRun.recordedWith`), the server keeps them two
 * levels deep, and the solver pushes the oldest echo out of a full set of
 * slots as the game does. The chamber itself is `dailySecrets086.test.ts`.
 */

const flagged: LevelDef = { ...STAGE_001, maxClones: 2, recordedLineups: true };
const plain: LevelDef = { ...STAGE_001, maxClones: 2 };

/** Records a take of `ticks` ticks walking right, behind `runs`. */
const record = (level: LevelDef, runs: GhostRun[], ticks: number): GhostRun => {
  const sim = createInitialSimulation(level, runs);
  for (let i = 0; i < ticks; i += 1) stepSimulation(sim, 2);
  return buildGhostRunFromState(sim, 'test', runs.length + 1);
};

const walk = (x: number): WaypointAction[] => [{ kind: 'runTo', x }];

void describe('Recorded line-ups (daily 86)', () => {
  void it('keeps who replayed while it was recorded, one level deep', () => {
    const a = record(flagged, [], 10);
    const b = record(flagged, [a], 20);
    const c = record(flagged, [a, b], 30);
    assert.deepEqual(a.recordedWith, []);
    assert.deepEqual(
      b.recordedWith?.map((r) => r.inputs),
      [a.inputs]
    );
    assert.deepEqual(
      c.recordedWith?.map((r) => r.inputs),
      [a.inputs, b.inputs]
    );
    // B's own line-up rides along; nothing deeper, and no keyframes.
    const nested = c.recordedWith![1]!;
    assert.deepEqual(
      nested.recordedWith?.map((r) => r.inputs),
      [a.inputs]
    );
    assert.equal(nested.recordedWith![0]!.recordedWith, undefined);
    assert.deepEqual(nested.keyframes, []);
    // Other chambers record nothing extra.
    assert.equal(record(plain, [a], 10).recordedWith, undefined);
  });

  void it('parses a line-up two levels deep and drops a bad one', () => {
    const a = record(flagged, [], 10);
    const b = record(flagged, [a], 20);
    const c = record(flagged, [a, b], 30);
    const parsed = parseGhostRun(JSON.parse(JSON.stringify(c)), 600);
    assert.deepEqual(
      parsed?.recordedWith?.map((r) => r.inputs),
      [a.inputs, b.inputs]
    );
    assert.deepEqual(
      parsed?.recordedWith?.[1]?.recordedWith?.map((r) => r.inputs),
      [a.inputs]
    );
    // A third level is dropped; so is a malformed or oversized line-up.
    const deep = { ...c, recordedWith: [{ ...b, recordedWith: [b] }] };
    const deepParsed = parseGhostRun(deep, 600);
    assert.equal(
      deepParsed?.recordedWith?.[0]?.recordedWith?.[0]?.recordedWith,
      undefined
    );
    const bad = parseGhostRun({ ...c, recordedWith: [{ inputs: 'x' }] }, 600);
    assert.ok(bad);
    assert.equal(bad.recordedWith, undefined);
    const many = parseGhostRun({ ...c, recordedWith: Array(7).fill(a) }, 600);
    assert.equal(many?.recordedWith, undefined);
    assert.equal(
      parseGhostRun({ ...a, recordedWith: undefined }, 600)?.recordedWith,
      undefined
    );
  });

  void it('keeps submitted line-ups only for chambers that use them', () => {
    const a = record(flagged, [], 10);
    const b = record(flagged, [a], 20);
    const wire: unknown = JSON.parse(JSON.stringify([a, b]));
    // Other chambers' routes (and shared ghosts) drop them before storage.
    const dropped = parseGhostRuns(wire, 2, 600);
    assert.deepEqual(
      dropped?.map((r) => r.recordedWith),
      [undefined, undefined]
    );
    const segDropped = parseSegmentRuns(
      [{ ghostRuns: wire, winningInputs: [2] }],
      () => 2,
      1,
      600
    );
    assert.equal(segDropped?.[0]?.ghostRuns[1]?.recordedWith, undefined);
    // `LevelDef.recordedLineups` chambers opt in and keep them.
    const kept = parseGhostRuns(wire, 2, 600, true);
    assert.deepEqual(
      kept?.[1]?.recordedWith?.map((r) => r.inputs),
      [a.inputs]
    );
  });

  void it('pushes the oldest echo out of full slots only when asked', () => {
    const script = {
      clones: [
        { roleLabel: 'first', actions: walk(200) },
        { roleLabel: 'second', actions: walk(300) },
        { roleLabel: 'third', actions: walk(400) },
      ],
      finalPlayer: walk(840),
    };
    const pushed = solveLevelWithScript(flagged, script);
    assert.deepEqual(
      pushed.ghostRuns.map((g) => g.roleLabel),
      ['second', 'third']
    );
    assert.deepEqual(
      pushed.ghostRuns[1]!.recordedWith?.map((r) => r.roleLabel),
      ['first', 'second']
    );
    const kept = solveLevelWithScript(plain, script);
    assert.equal(kept.ghostRuns.length, 3);
  });
});
