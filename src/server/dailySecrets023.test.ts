import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_FIRE, type InputBitmask } from '../shared/api';
import { DAILY_023, DAILY_023_SOLUTION } from '../shared/chambers/daily023';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import type { RookDef } from '../shared/rooks';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 23 · Rook Toppler, and the two rook rules it turns on (`rooks.ts`):
 * `wary` back-stuns and `pushesCrates`. No secrets in this daily (the doc
 * places no gold), so this file proves the solution and its echo jobs.
 */

/** A floor at y 500 (x 0–`floorW`) with a wall on the left; you at x 100. */
const lab = (rook: RookDef, patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'rook-023-lab',
  dayLabel: 'Lab',
  title: 'Rook Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1400,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1400, height: 40, style: 'stone' },
    { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 3000,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 4, resonance: 0 },
  rooks: [rook],
  ...patch,
});

/** Steps `sim` once per input, returning every event with its tick. */
const play = (
  sim: SimulationState,
  inputs: InputBitmask[]
): Array<[number, string]> => {
  const out: Array<[number, string]> = [];
  for (const input of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    for (const e of sim.events) out.push([sim.tick, e]);
  }
  return out;
};

/** A level shot: press Fire one tick, then let go. */
const SHOT: InputBitmask[] = [INPUT_FIRE, 0];
const idle = (ticks: number): InputBitmask[] => Array<number>(ticks).fill(0);

/** Plays until the event (or `limit` ticks); returns its tick or -1. */
const until = (sim: SimulationState, event: string, limit = 300): number => {
  for (let i = 0; i < limit && sim.status === 'running'; i += 1) {
    stepSimulation(sim, 0);
    if (sim.events.some((e) => e.startsWith(event))) return sim.tick;
  }
  return -1;
};

/** Stun lengths: fire, wait for the stun and the wake, `gaps` idle between. */
const stunLengths = (level: LevelDef, gaps: number[]): Array<number | null> => {
  const sim = createInitialSimulation(level, []);
  const out: Array<number | null> = [];
  for (const gap of gaps) {
    play(sim, idle(gap));
    const fired = play(sim, SHOT);
    assert.ok(fired.some(([, e]) => e.startsWith('shot-fired')));
    let stunned = -1;
    for (let i = 0; i < 120 && stunned < 0; i += 1) {
      stepSimulation(sim, 0);
      if (sim.events.some((e) => e.startsWith('rook-wary'))) break;
      if (sim.events.some((e) => e.startsWith('rook-stunned'))) {
        stunned = sim.tick;
      }
      assert.ok(!sim.events.some((e) => e.startsWith('arrow-snap')));
    }
    if (stunned < 0) {
      out.push(null);
      continue;
    }
    out.push(until(sim, 'rook-woke') - stunned);
  }
  return out;
};

void describe('daily 023 rook rules', () => {
  void it('a back shot stuns a walking rook whatever the alignment', () => {
    // Arrows fly after the rook steps, past where it stood at the tick's
    // start: that step must count as its body, never as stone to snap on.
    for (let dx = 0; dx < 10; dx += 1) {
      const level = lab(
        { id: 'rk', x: 500, y: 500, dir: 1 },
        { spawn: { x: 100 + dx, y: 462 } }
      );
      const sim = createInitialSimulation(level, []);
      const events = play(sim, [...SHOT, ...idle(80)]).map(([, e]) => e);
      assert.ok(events.includes('rook-stunned:rk'), `dx ${dx}: ${events}`);
      assert.ok(!events.some((e) => e.startsWith('arrow-snap')), `dx ${dx}`);
    }
  });

  void it('a wary rook: full, half inside the grace, shrugged off, full again', () => {
    const wary = lab({ id: 'rk', x: 500, y: 500, dir: 1, wary: true });
    // Fire again the moment it wakes (twice), then 2 s after the last wake.
    assert.deepEqual(stunLengths(wary, [0, 0, 0, 125]), [60, 30, null, 60]);
    // Unset (stages 105–149): every back-stun is a full second.
    const plain = lab({ id: 'rk', x: 500, y: 500, dir: 1 });
    assert.deepEqual(stunLengths(plain, [0, 0, 0]), [60, 60, 60]);
  });

  void it('a crate-pushing rook shoves its crate off the plate and the edge', () => {
    const ledge: Partial<LevelDef> = {
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 700, height: 40, style: 'stone' },
        { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
      ],
      crates: [{ id: 'c', x: 560, y: 460, size: 40 }],
      switches: [
        {
          id: 'cp',
          x: 560,
          y: 500,
          width: 40,
          color: 'cyan',
          label: 'Crate',
          wirePoints: [],
        },
      ],
    };
    const pusher = lab(
      { id: 'rk', x: 400, y: 500, dir: 1, pushesCrates: true },
      ledge
    );
    const sim = createInitialSimulation(pusher, []);
    play(sim, idle(2));
    assert.equal(sim.activeSwitches.cp, true);
    play(sim, idle(400));
    const crate = sim.crates.find((c) => c.id === 'c')!;
    assert.ok(crate.y > 540, `crate fell (${crate.x}, ${crate.y})`);
    assert.equal(Boolean(sim.activeSwitches.cp), false);
    // It turned at the floor's edge and walks back west.
    assert.equal(sim.rooks![0]!.facing, -1);
    // Without the flag it turns at the crate, which stays on its plate.
    const plain = lab({ id: 'rk', x: 400, y: 500, dir: 1 }, ledge);
    const still = createInitialSimulation(plain, []);
    play(still, idle(400));
    assert.equal(still.crates[0]!.x, 560);
    assert.equal(still.activeSwitches.cp, true);
  });
});

void describe('daily 023 · Rook Toppler', () => {
  const sol = solveLevelWithScript(DAILY_023, DAILY_023_SOLUTION);

  void it('clears with both echoes, and each is needed', () => {
    assert.ok(sol.escaped, sol.failReason);
    assert.equal(sol.ghostRuns.length, 2);
    assert.ok(
      verifyRun(DAILY_023, sol.ghostRuns, sol.winningInputs).escaped,
      'server verify'
    );
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_023, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('topples both rooks onto their heavy plates, before rook L rises', () => {
    const sim = createInitialSimulation(DAILY_023, sol.ghostRuns);
    const events = play(sim, sol.winningInputs);
    const at = (e: string): number =>
      events.find(([, x]) => x.startsWith(e))?.[0] ?? -1;
    assert.ok(at('rook-topple:rook-l:') > 0 && at('switch-on:hl') > 0);
    assert.ok(at('rook-topple:rook-r:') > 0 && at('switch-on:hr') > 0);
    // Rook L lies 300 ticks; you're through the door before it stands.
    assert.ok(at('level-escaped') < at('rook-topple:rook-l:') + 300);
    assert.equal(at('rook-rise:'), -1);
    // No echo dies.
    assert.ok(!events.some(([, e]) => e.startsWith('clone-')));
  });

  void it('fails when echo 2’s second arrow lands inside the wary grace', () => {
    for (const tick of [200, 230]) {
      const actions = DAILY_023_SOLUTION.clones[1]!.actions.map(
        (a): WaypointAction =>
          a.kind === 'waitUntil' && a.tick === 268 ? { ...a, tick } : a
      );
      const script: LevelSolutionScript = {
        ...DAILY_023_SOLUTION,
        clones: [DAILY_023_SOLUTION.clones[0]!, { actions }],
      };
      const early = solveLevelWithScript(DAILY_023, script);
      assert.equal(early.escaped, false, `second shot at ${tick}`);
    }
  });

  void it('one echo can’t do both pulls: rook R is gone before you are back', () => {
    // The echo stuns rook R from the east bay first, then pulls rook L with
    // you and runs back east with you: rook R is past HR by then.
    const one: LevelSolutionScript = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 1030 },
            { kind: 'jumpTo', x: 1180 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'runTo', x: 1210 },
            { kind: 'jumpTo', x: 1000 },
            { kind: 'runTo', x: 890 },
            { kind: 'jumpTo', x: 676 },
            { kind: 'face', dir: -1 },
            {
              kind: 'waitForRook',
              id: 'rook-l',
              x: 340,
              dir: -1,
              maxTicks: 200,
            },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 22 },
            { kind: 'chain', action: 'release' },
            { kind: 'jumpTo', x: 880 },
            { kind: 'runTo', x: 1050 },
            { kind: 'jumpTo', x: 1284 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 40 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 890 },
        { kind: 'jumpTo', x: 682 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForRook', id: 'rook-l', parked: true, maxTicks: 400 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 15 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 880 },
        { kind: 'runTo', x: 1050 },
        { kind: 'jumpTo', x: 1280 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 15 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 1230 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'runTo', x: 990 },
      ],
    };
    assert.equal(solveLevelWithScript(DAILY_023, one).escaped, false);
  });
});
