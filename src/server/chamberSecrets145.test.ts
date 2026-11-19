import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_145, STAGE_145_SOLUTION } from '../shared/chambers/stage145';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

const [ECHO1] = STAGE_145_SOLUTION.clones.map((c) => c.actions);

const clones = (...actions: WaypointAction[][]) =>
  actions.map((a, i) => ({ roleLabel: `echo ${i + 1}`, actions: a }));

/** Solves a script; replays it like the server; returns every event. */
const run = (script: LevelSolutionScript, level: LevelDef = STAGE_145) => {
  const sol = solveLevelWithScript(level, script);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  let goldBy = '';
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      events.push(`${sim.tick}:${e}`);
      if (e === 'gold-fragment-collected') {
        const p = sim.player;
        const dx = p.x + ACTOR_WIDTH / 2 - 410;
        const dy = p.y + ACTOR_HEIGHT / 2 - 140;
        goldBy = dx * dx + dy * dy <= 30 * 30 ? 'runner' : 'echo';
      }
    }
  }
  return { sol, v, events, goldBy };
};

/** Clears a bit from one actor's inputs (-1: you, else the echo). */
const strip = (
  ghostRuns: GhostRun[],
  winning: InputBitmask[],
  actor: number,
  bit: number
): { ghostRuns: GhostRun[]; winning: InputBitmask[] } => ({
  ghostRuns: ghostRuns.map((g, i) =>
    i === actor ? { ...g, inputs: g.inputs.map((m) => m & ~bit) } : g
  ),
  winning: actor === -1 ? winning.map((m) => m & ~bit) : winning,
});

/** From the spawn, flip LV with your own chain (from east of the echoes). */
const RUNNER_FLIPS_LEVER: WaypointAction[] = [
  { kind: 'runTo', x: 500 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 1 },
  { kind: 'chain', action: 'release' },
];

/** Echo 2's glass and crate, timed past the live mote (no echo 1 shot). */
const GLASS_AND_CRATE: WaypointAction[] = [
  { kind: 'waitUntil', tick: 64 },
  { kind: 'runTo', x: 270 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', arrow: 'heavy', up: true },
  { kind: 'wait', ticks: 22 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 22 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'release' },
];

/** Anchor into SO from where you stand on M, haul, let go, walk out. */
const ANCHOR_AND_HAUL: WaypointAction[] = [
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 22 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 30 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 860 },
  { kind: 'wait', ticks: 120 },
];

/**
 * The secret: echo 1 flips LV, times the mote and spends its arrow as a
 * Heavy on the gold box from x 102; echo 2 times the mote too. You hop
 * from M onto the nub for the gold and back before the anchor.
 */
const SECRET: LevelSolutionScript = {
  clones: clones(
    [
      ...ECHO1!.slice(0, 5),
      { kind: 'waitUntil', tick: 205 },
      { kind: 'runTo', x: 102 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'heavy', up: true },
      { kind: 'runTo', x: 122 },
    ],
    [
      { kind: 'waitUntil', tick: 130 },
      ...GLASS_AND_CRATE.slice(1),
      { kind: 'runTo', x: 500 },
      { kind: 'waitUntil', tick: 350 },
      { kind: 'jump' },
    ]
  ),
  finalPlayer: [
    { kind: 'waitUntil', tick: 150 },
    { kind: 'runTo', x: 545 },
    { kind: 'waitUntil', tick: 300 },
    { kind: 'jumpTo', x: 497 },
    { kind: 'waitUntil', tick: 372 },
    { kind: 'jumpTo', x: 540 },
    { kind: 'jumpTo', x: 425 },
    { kind: 'jumpTo', x: 600 },
    ...ANCHOR_AND_HAUL,
  ],
};

void describe('Stage 145: The Last Lesson', () => {
  void it('the scripted solution escapes, needs both echoes and leaves the gold', () => {
    const { sol, v, goldBy, events } = run(STAGE_145_SOLUTION);
    assert.equal(v.escaped, true);
    assert.equal(goldBy, '');
    assert.notEqual(v.goldFragmentCollected, true);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_145, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    // No echo dies, is shot or turns feral; echo 1's freeze is the plan.
    assert.ok(!events.some((e) => /clone-(died|shot|shattered)|feral/.test(e)));
    assert.ok(events.some((e) => e.endsWith('clone-fractured:0:stall')));
  });

  void it('every actor fires exactly once, and every one of the six spends is needed', () => {
    const { sol, events } = run(STAGE_145_SOLUTION);
    const shots = (owner: number) =>
      events.filter((e) => e.includes(`shot-fired:${owner}:`));
    assert.equal(shots(-1).length, 1);
    assert.ok(shots(-1)[0]!.includes(':anchor:'));
    assert.equal(shots(0).length, 1);
    assert.ok(shots(0)[0]!.includes(':resonance:'));
    assert.equal(shots(1).length, 1);
    assert.ok(shots(1)[0]!.includes(':heavy:'));
    for (const actor of [-1, 0, 1]) {
      for (const bit of [INPUT_FIRE, INPUT_CHAIN]) {
        const cut = strip(sol.ghostRuns, sol.winningInputs, actor, bit);
        assert.equal(
          verifyRun(STAGE_145, cut.ghostRuns, cut.winning).escaped,
          false,
          `actor ${actor} without its ${bit === INPUT_FIRE ? 'arrow' : 'chain'}`
        );
      }
    }
  });

  void it('the plate raises the walkway and lifts the shutter (with LV) only while it holds two', () => {
    const plat = (id: string) => STAGE_145.platforms.find((p) => p.id === id)!;
    const none = {};
    assert.equal(isPlatformSolid(plat('ll-m'), none), false);
    assert.equal(isPlatformSolid(plat('ll-m'), { 'll-hp': true }), true);
    assert.equal(isPlatformSolid(plat('ll-shu'), { 'll-lv': true }), true);
    assert.equal(isPlatformSolid(plat('ll-shu'), { 'll-hp': true }), true);
    assert.equal(
      isPlatformSolid(plat('ll-shu'), { 'll-lv': true, 'll-hp': true }),
      false
    );
    // Each actor holds one arrow, whatever the Satchel adds.
    const sim = createInitialSimulation(STAGE_145, [], 'hooded-runner', {
      loadout: { spoil: 'spare-quiver' },
    });
    assert.equal(sim.player.bow?.capLeft, 1);
  });

  void it('secret: echo 1 saves its arrow for the gold box; you take the gold', () => {
    const { v, goldBy, events } = run(SECRET);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    assert.equal(goldBy, 'runner');
    assert.ok(events.some((e) => e.endsWith('glass-break:ll-gbox')));
    assert.ok(!events.some((e) => e.includes('mote-destroyed')));
    assert.ok(!events.some((e) => /clone-(died|shot|shattered)|feral/.test(e)));
  });

  void it('one echo is not enough: launch you, then freeze on the plate', () => {
    const { v } = run({
      clones: clones([
        ...GLASS_AND_CRATE,
        { kind: 'runTo', x: 500 },
        { kind: 'wait', ticks: 20 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 50 },
        { kind: 'runTo', x: 232 },
      ]),
      finalPlayer: [
        ...RUNNER_FLIPS_LEVER,
        { kind: 'runTo', x: 545 },
        { kind: 'waitUntil', tick: 225 },
        { kind: 'jumpTo', x: 497 },
        { kind: 'waitUntil', tick: 307 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'waitUntil', tick: 400 },
        ...ANCHOR_AND_HAUL,
      ],
    });
    assert.equal(v.escaped, false);
  });

  void it('one echo is not enough: an anchor from the floor while the walkway is away', () => {
    const { v, events } = run({
      clones: clones([...GLASS_AND_CRATE, { kind: 'runTo', x: 236 }]),
      finalPlayer: [
        ...RUNNER_FLIPS_LEVER,
        { kind: 'runTo', x: 420 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(v.escaped, false);
    assert.ok(events.some((e) => e.includes('anchor-snapped')));
  });

  void it('from the walkway a running jump falls short of the exit ledge', () => {
    // Stand on M (held up), run east and jump at every tick in reach.
    const level: LevelDef = {
      ...STAGE_145,
      motes: [],
      platforms: STAGE_145.platforms.map((p) =>
        p.id === 'll-m'
          ? { ...p, controlledBySwitchId: undefined, behavior: undefined }
          : p
      ),
    };
    for (let x = 520; x <= 625; x += 15) {
      for (let jt = 0; jt < 36; jt += 1) {
        const sim = createInitialSimulation(
          { ...level, spawn: { x, y: 240 - ACTOR_HEIGHT } },
          []
        );
        for (let t = 0; t < 110; t += 1) {
          stepSimulation(
            sim,
            INPUT_RIGHT | (t >= jt && t < jt + 18 ? INPUT_JUMP : 0)
          );
          assert.ok(
            !(sim.player.onGround && sim.player.y + ACTOR_HEIGHT <= 125),
            `jumped onto the ledge from x ${x} (jump at ${jt})`
          );
        }
      }
    }
  });
});
