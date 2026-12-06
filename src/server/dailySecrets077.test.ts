import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { DAILY_077, DAILY_077_SOLUTION } from '../shared/chambers/daily077';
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

/**
 * daily-077 · Frost & Bloom places no gold or other secret. These checks pin
 * the capstone's one long moment (the rook down on PH, the bloom bridge open
 * and you hanging at the doorway on an anchor kite, all at once) and keep
 * the shortcuts found in the build closed: your own chain on the rook with
 * one echo, a free ride up the draft without a kite, two echoes standing on
 * the doc's plain plate, and a Stun Arrow that sleeps the hound.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [ECHO_1, ECHO_2] = DAILY_077_SOLUTION.clones;
const RUNNER = DAILY_077_SOLUTION.finalPlayer;

const run = (
  level: LevelDef,
  part: Part
): {
  sim: SimulationState;
  at: Record<string, number>;
  last: Record<string, number>;
  verified: boolean;
} => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  const last: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      at[e] ??= sim.tick;
      last[e] = sim.tick;
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, last, verified };
};

/** The bloom bridge held open: the best case for a late runner. */
const openBridge = (level: LevelDef): LevelDef => ({
  ...level,
  blooms: (level.blooms ?? []).map((b) =>
    b.id === 'bb' ? { ...b, openTicks: b.cycle } : b
  ),
});

/** The doc's rook: it lies 300 ticks. */
const docRook = (level: LevelDef): LevelDef => ({
  ...level,
  rooks: (level.rooks ?? []).map((r) => ({ ...r, downTicks: 300 })),
});

/** The kite room alone: you start on the floor west of the column. */
const kiteRoom = (withPost: boolean): LevelDef =>
  openBridge({
    ...DAILY_077,
    spawn: { x: 2340, y: 442 },
    sentinels: [],
    rooks: [],
    platforms: DAILY_077.platforms.filter(
      (p) => p.id !== 'eg' && (withPost || p.id !== 'fb-post')
    ),
  });

/** Whether a body is through the doorway: past the column, at the bridge. */
const inDoorway = (sim: SimulationState): boolean =>
  sim.player.x + 14 > 2600 && sim.player.y + 38 <= 331;

void describe('Daily 77 · Frost & Bloom', () => {
  void it('lines up the rook, the bridge and the kite on one moment', () => {
    const { sim, at, last, verified } = run(DAILY_077, DAILY_077_SOLUTION);
    assert.equal(sim.status, 'escaped', sim.failReason);
    assert.equal(verified, true);
    // Screen 1: echo 1 tugs IB1 out of its nook; the strip stops it on P1.
    assert.equal(at['chain-hooked:0:crate:ib1'], 79);
    assert.equal(sim.activeSwitches.p1, true);
    assert.ok(sim.crates.some((c) => c.id === 'ib1' && c.x === 294));
    // Screen 2: echo 1's level shot snaps BL under the hound.
    assert.equal(at['shot-fired:0:stun:0'], 319);
    assert.equal(at['bloom-snap:bl:1501:461'], 350);
    assert.equal(at['sentinel-lost:h'], 384);
    assert.equal(at['bloom-open:bl'], 471);
    // Screen 3: your anchor goes into the post and you hook it from the mark.
    assert.equal(at['anchor-embedded:anchor-1:-1:2570:461:fb-post'], 902);
    assert.equal(at['chain-hooked:-1:ring:anchor-1'], 911);
    // Both echoes' chains topple the rook onto PH while you rise.
    assert.equal(at['chain-hooked:1:rook:r'], 931);
    assert.equal(at['chain-hooked:0:rook:r'], 933);
    assert.equal(at['rook-topple:r:2120'], 956);
    assert.equal(at['switch-on:ph'], 956);
    // BB opens at 1001 (it's been open since) and you're through at 1073.
    assert.equal(last['bloom-open:bb'], 1001);
    assert.equal(sim.blooms?.bb?.open, true);
    assert.equal(sim.tick, 1073);
    // The rook is still down (it rises at 956 + 180) and nobody snagged.
    assert.equal(sim.rooks?.[0]?.mode, 'down');
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'none'],
        [true, 'none'],
      ]
    );
  });

  void it('hangs you at the doorway from the 165 mark', () => {
    const sol = solveLevelWithScript(DAILY_077, DAILY_077_SOLUTION);
    const sim = createInitialSimulation(DAILY_077, sol.ghostRuns);
    for (const inp of sol.winningInputs.slice(0, 990)) {
      stepSimulation(sim, inp);
    }
    // Held by the chain over the post, under the lintel, before BB opens.
    assert.equal(Math.round(sim.player.y + 38), 316);
    assert.equal(Math.round(sim.player.x + 14), 2556);
    assert.equal(sim.player.vy > -1, true);
    assert.equal(sim.activeSwitches.ph, true);
    assert.equal(sim.blooms?.bb?.open, false);
  });

  void it('needs both echoes', () => {
    for (let drop = 0; drop < 2; drop += 1) {
      const clones = DAILY_077_SOLUTION.clones.filter((_, i) => i !== drop);
      const { sim } = run(DAILY_077, { clones, finalPlayer: RUNNER });
      assert.notEqual(sim.status, 'escaped', `without echo ${drop + 1}`);
    }
  });

  void it('lets the rook up after 3 s even if the echoes keep reeling', () => {
    const keepReeling = (actions: WaypointAction[]): WaypointAction[] => [
      ...actions.slice(0, -1),
      { kind: 'chain', action: 'reel', ticks: 400 },
    ];
    // You hang at the doorway and never go in.
    const part: Part = {
      clones: [
        { actions: keepReeling(ECHO_1!.actions) },
        { actions: keepReeling(ECHO_2!.actions) },
      ],
      finalPlayer: [
        ...RUNNER.slice(0, RUNNER.length - 4),
        { kind: 'wait', ticks: 300 },
      ],
    };
    // The stage 105 rule: still pulled as it would stand, it's down again.
    const unguarded: LevelDef = {
      ...DAILY_077,
      rooks: (DAILY_077.rooks ?? []).map((r) => ({
        ...r,
        riseGuardTicks: undefined,
      })),
    };
    const doc = run(unguarded, part);
    assert.equal(doc.at['rook-retopple:r'], 956 + 180);
    assert.equal(doc.at['switch-off:ph'], undefined);
    assert.equal(doc.sim.activeSwitches.ph, true);
    // Guarded, it stands at 1136, the door shuts and the held chains snap.
    const { sim, at } = run(DAILY_077, part);
    assert.equal(at['rook-topple:r:2120'], 956);
    assert.equal(at['rook-retopple:r'], undefined);
    assert.equal(at['rook-rise:r'], 956 + 180);
    assert.equal(at['switch-off:ph'], 956 + 180);
    assert.equal(at['chain-break:4:2075:321:tension'], 1256);
    assert.equal(sim.activeSwitches.ph, false);
  });

  void it('is too slow with one echo and your own chain on the rook', () => {
    // You reel beside echo 1, then hop the fallen rook, drop off the
    // terrace, anchor the post from the mark, kite and go.
    const race: WaypointAction[] = [
      ...ECHO_2!.actions.slice(0, -1),
      { kind: 'chain', action: 'reel', ticks: 22 },
      { kind: 'chain', action: 'release' },
      { kind: 'jumpTo', x: 2250 },
      { kind: 'runTo', x: 2403, maxTicks: 90 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'anchor' },
      { kind: 'wait', ticks: 19 },
      { kind: 'chain', action: 'fire', maxTicks: 60 },
      { kind: 'runTo', x: 2556, maxTicks: 90 },
      { kind: 'waitForChain', until: 'taut', maxTicks: 80 },
      { kind: 'waitForBloom', id: 'bb', until: 'open' },
      { kind: 'runTo', x: 2618, maxTicks: 30 },
      { kind: 'chain', action: 'release' },
      { kind: 'runTo', x: 2830, maxTicks: 120 },
    ];
    const part: Part = { clones: [ECHO_1!], finalPlayer: race };
    // On the doc's 300-tick rook (bridge held open) it works: through EG
    // just before the rook stands at 1256.
    const doc = run(openBridge(docRook(DAILY_077)), part);
    assert.equal(doc.at['rook-topple:r:2120'], 956);
    assert.equal(doc.sim.status, 'escaped', doc.sim.failReason);
    assert.equal(doc.sim.tick, 1255);
    // Lying 180 ticks it's back up long before you get there.
    const built = run(openBridge(DAILY_077), part);
    assert.equal(built.at['rook-topple:r:2120'], 956);
    assert.notEqual(built.sim.status, 'escaped');
    assert.notEqual(run(DAILY_077, part).sim.status, 'escaped');
  });

  void it('lets nobody into the doorway on a free ride up the draft', () => {
    // Walk into the column and press east from tick k (with or without a
    // jump): only a kite holds you in the 16 px band over the post.
    const sweep = (level: LevelDef): number => {
      let wins = 0;
      for (const x0 of [2490, 2556]) {
        for (let k = 0; k < 120; k += 1) {
          for (const jump of [false, true]) {
            const sim = createInitialSimulation(level, []);
            while (sim.player.x + 14 < x0) stepSimulation(sim, INPUT_RIGHT);
            for (let i = 0; i < 260 && sim.status === 'running'; i += 1) {
              const press = i >= k ? INPUT_RIGHT : INPUT_NONE;
              stepSimulation(sim, jump && i === k ? press | INPUT_JUMP : press);
              if (inDoorway(sim)) {
                wins += 1;
                break;
              }
              // Past the lintel still in the draft: you only rise from here.
              if (sim.player.y + 38 < 280) break;
            }
          }
        }
      }
      return wins;
    };
    // Without the post you're pressed under the roof and slide in.
    assert.ok(sweep(kiteRoom(false)) > 100);
    assert.equal(sweep(kiteRoom(true)), 0);
  });

  void it('takes the kite from anywhere within 15 px of the mark', () => {
    const from = (x: number): boolean => {
      const sol = solveLevelWithScript(kiteRoom(true), {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 2330 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', arrow: 'anchor' },
          { kind: 'wait', ticks: 40 },
          { kind: 'runTo', x },
          { kind: 'face', dir: 1 },
          { kind: 'chain', action: 'fire' },
          { kind: 'runTo', x: 2556, maxTicks: 60 },
          { kind: 'wait', ticks: 50 },
          { kind: 'runTo', x: 2618, maxTicks: 30 },
          { kind: 'chain', action: 'release' },
          { kind: 'runTo', x: 2830, maxTicks: 120 },
        ],
      });
      return sol.escaped;
    };
    for (const x of [2390, 2403, 2416]) assert.equal(from(x), true, `${x}`);
    for (const x of [2380, 2426]) assert.equal(from(x), false, `${x}`);
  });

  void it('weighs PH with the fallen rook only, not two echoes', () => {
    // Both echoes step onto PH's west end behind the rook as it walks east
    // and leave before its slam.
    const stand = (x: number): WaypointAction[] => [
      { kind: 'waitUntil', tick: 920 },
      { kind: 'waitForRook', id: 'r', x: 2165, dir: 1 },
      { kind: 'runTo', x },
      { kind: 'waitUntil', tick: 1062 },
      { kind: 'runTo', x: 2000 },
    ];
    const part: Part = {
      clones: [
        { actions: [...ECHO_1!.actions.slice(0, -4), ...stand(2094)] },
        { actions: [...ECHO_2!.actions.slice(0, -4), ...stand(2122)] },
      ],
      finalPlayer: RUNNER,
    };
    const plain: LevelDef = {
      ...DAILY_077,
      switches: DAILY_077.switches.map((sw) =>
        sw.id === 'ph' ? { ...sw, blocksOnly: false } : sw
      ),
    };
    const doc = run(plain, part);
    assert.equal(doc.at['switch-on:ph'], 947);
    assert.equal(doc.at['rook-topple:r:2120'], undefined);
    assert.equal(doc.sim.status, 'escaped');
    const built = run(DAILY_077, part);
    assert.equal(built.at['switch-on:ph'], undefined);
    assert.notEqual(built.sim.status, 'escaped');
  });

  void it('braces the hound: arrows glance, only the bloom drops it', () => {
    // From BL's west end, a level Stun Arrow into the hound's back.
    const level = (braced: boolean): LevelDef => ({
      ...DAILY_077,
      spawn: { x: 1420, y: 442 },
      blooms: (DAILY_077.blooms ?? []).map((b) =>
        b.id === 'bg2' ? { ...b, openTicks: b.cycle } : b
      ),
      sentinels: braced
        ? DAILY_077.sentinels
        : DAILY_077.sentinels.map((s) => ({ ...s, hound: { dir: 1 } })),
    });
    const shot: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'waitForHound', id: 'h', x: 1650, dir: 1 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 20 },
      ],
    };
    const doc = run(level(false), shot);
    assert.ok((doc.sim.sentinels[0]?.stunTicks ?? 0) > 0, 'asleep');
    const built = run(level(true), shot);
    assert.ok(built.at['hound-glance:h'] !== undefined);
    assert.equal(built.sim.sentinels[0]?.stunTicks, 0);
  });
});
