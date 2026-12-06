import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_060, DAILY_060_SOLUTION } from '../shared/chambers/daily060';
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
 * daily-060 · One Chain places no gold or other secret. These checks pin the
 * design (only the runner throws, and its one chain does the crate, then
 * the swing; the echoes are a step, a weight and an archer) and keep the
 * shortcuts found in the build closed: echoes with chains of their own,
 * the iron crate towed to the ledge as the step, a crate holding W, the
 * gap jumped, the store gate swung over and a lever shot from the floor.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [STEP, ARCHER] = DAILY_060_SOLUTION.clones;
const RUNNER = DAILY_060_SOLUTION.finalPlayer;

const run = (
  level: LevelDef,
  part: Part
): {
  sim: SimulationState;
  at: Record<string, number>;
  events: string[];
  verified: boolean;
} => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      at[e] ??= sim.tick;
      events.push(e);
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, events, verified };
};

/** From the gap's lip: a 45° hook on R, a short reel, let go at 20°. */
const SWING: WaypointAction[] = [
  { kind: 'runTo', x: 1290, maxTicks: 600 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 24 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 20 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 1834, maxTicks: 400 },
];

/** Hook the iron crate off its shelf and drop it onto H. */
const CRATE_ONTO_H: WaypointAction[] = [
  { kind: 'runTo', x: 820, maxTicks: 400 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 20 },
  { kind: 'chain', action: 'release' },
];

/** Hook the crate off the shelf and tow it west on the chain (Chain II). */
const TOW_WEST: WaypointAction[] = [
  { kind: 'runTo', x: 820, maxTicks: 400 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 20 },
  { kind: 'wait', ticks: 30 },
  { kind: 'runTo', x: 100, maxTicks: 400 },
  { kind: 'chain', action: 'release' },
];

/** An echo that walks onto H's east end, hopping where the crate lands. */
const ONTO_H: WaypointAction[] = [
  { kind: 'runTo', x: 870, maxTicks: 400 },
  { kind: 'jumpTo', x: 1016 },
  { kind: 'runTo', x: 1018 },
];

/**
 * The doc's floor step: no riser, HL 136 px up (a grounded echo's head, or
 * the crate's top, reaches it) and the lever lowered to match its arrow.
 */
const floorStep: LevelDef = {
  ...DAILY_060,
  platforms: DAILY_060.platforms
    .filter((p) => p.id !== 'oc-riser')
    .map((p) =>
      p.id === 'oc-hl'
        ? { ...p, y: 284 }
        : p.id === 'oc-bracket'
          ? { ...p, y: 270 }
          : p
    ),
  switches: DAILY_060.switches.map((sw) =>
    sw.id === 'W' ? { ...sw, y: 284 } : sw
  ),
  levers: (DAILY_060.levers ?? []).map((lv) => ({ ...lv, y: 270 })),
};

void describe('Daily 60 · One Chain', () => {
  void it('plays one chain twice: the crate, then the swing; echoes never throw', () => {
    const { sim, at, events, verified } = run(DAILY_060, DAILY_060_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.equal(verified, true);
    assert.equal(at['level-escaped'], 472);
    // Echo 2 climbs echo 1 on the riser, holds W and shoots the lever.
    assert.equal(at['switch-on:W'], 143);
    assert.equal(at['shot-fired:1:stun:0'], 149);
    assert.equal(at['lever-flipped:L:left'], 204);
    // Your chain: the crate off its shelf onto H, then ring R.
    assert.deepEqual(
      events.filter((e) => e.startsWith('chain-hooked:')),
      ['chain-hooked:-1:crate:IC', 'chain-hooked:-1:ring:R']
    );
    assert.equal(at['chain-hooked:-1:crate:IC'], 146);
    assert.equal(at['chain-released:-1'], 177);
    assert.equal(at['swing-start:-1'], 362);
    // Echo 1 walks from the riser to H and joins the crate there.
    assert.ok(events.includes('switch-on:H'));
    assert.deepEqual(
      [Math.round(sim.crates[0]!.x), sim.crates[0]!.y, sim.switchLoad.H],
      [948, 380, 2]
    );
    assert.deepEqual(
      sim.ghosts.map((g) => [Math.round(g.x), Math.round(g.y)]),
      [
        [1001, 382],
        [177, 218],
      ]
    );
    assert.ok(!events.some((e) => /^chain-\w+:[01]\b/.test(e)));
  });

  void it('gives echoes no chain: their recorded hauls and reels are dry', () => {
    // A hauls up the bait ring onto W and shoots; B reels the crate onto H
    // and stands by it. No echo is a step.
    const chained: Part = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 446 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'chain', action: 'reel', ticks: 60 },
            { kind: 'chain', action: 'release' },
            { kind: 'wait', ticks: 30 },
            { kind: 'runTo', x: 200 },
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          actions: [...CRATE_ONTO_H, { kind: 'wait', ticks: 40 }, ...ONTO_H],
        },
      ],
      finalPlayer: SWING,
    };
    const real = run(DAILY_060, chained);
    assert.equal(real.verified, false);
    assert.ok(real.events.includes('chain-dry:0'));
    assert.ok(real.events.includes('chain-dry:1'));
    assert.equal(real.at['switch-on:W'], undefined);
    // With the ordinary kit (a chain for everyone) it was faster than ours.
    const everyone: LevelDef = {
      ...DAILY_060,
      chain: { tier: 2, showArc: true },
    };
    const open = run(everyone, chained);
    assert.equal(open.verified, true);
    assert.equal(open.at['level-escaped'], 384);
    assert.equal(open.at['chain-hooked:0:ring:bait'], 50);
  });

  void it('lets only an echo be the step: the towed crate is too short', () => {
    // You tow the iron crate to the ledge, echo A climbs it onto W and
    // shoots, echo B stands on H; you tow the crate back onto H and swing.
    const climber: WaypointAction[] = [
      ...TOW_WEST,
      { kind: 'runTo', x: 250 },
      { kind: 'jumpTo', x: 316 },
      { kind: 'jumpTo', x: 200 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 10 },
    ];
    const towBack: WaypointAction[] = [
      ...TOW_WEST,
      { kind: 'waitForSwitch', switchId: 'W', maxTicks: 600 },
      { kind: 'runTo', x: 255 },
      { kind: 'jumpTo', x: 400 },
      { kind: 'runTo', x: 560 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'runTo', x: 1210, maxTicks: 600 },
      { kind: 'chain', action: 'release' },
      ...SWING,
    ];
    const cheese: Part = {
      clones: [{ actions: climber }, { actions: ONTO_H }],
      finalPlayer: towBack,
    };
    const real = run(DAILY_060, cheese);
    assert.equal(real.verified, false);
    assert.equal(real.at['switch-on:W'], undefined);
    // On the doc's floor step the crate was as good as an echo (16 s).
    const doc = run(floorStep, cheese);
    assert.equal(doc.verified, true);
    assert.equal(doc.at['level-escaped'], 975);
  });

  void it('keeps the crate off W: only a body treads it', () => {
    const onW = (level: LevelDef): boolean => {
      const sim = createInitialSimulation(
        {
          ...level,
          crates: [{ id: 'IC', x: 175, y: 216, size: 40, material: 'iron' }],
        },
        []
      );
      for (let i = 0; i < 30; i += 1) stepSimulation(sim, 0);
      return Boolean(sim.activeSwitches.W);
    };
    assert.equal(onW(DAILY_060), false);
    // The doc's plain plate takes the crate (and H then two echoes).
    const plain: LevelDef = {
      ...DAILY_060,
      switches: DAILY_060.switches.map((sw) =>
        sw.id === 'W' ? { ...sw, bellows: false } : sw
      ),
    };
    assert.equal(onW(plain), true);
  });

  void it('keeps the doc’s alternative: your chain flips the lever, slower', () => {
    const holdW = ARCHER!.actions.filter((a) => a.kind !== 'fire');
    const alt: Part = {
      clones: [STEP!, { actions: holdW }],
      finalPlayer: [
        { kind: 'runTo', x: 941, maxTicks: 400 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 10 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 20 },
        ...RUNNER,
      ],
    };
    const r = run(DAILY_060, alt);
    assert.equal(r.verified, true);
    assert.equal(r.at['chain-hooked:-1:lever:L'], 176);
    assert.equal(r.at['level-escaped'], 577);
    // Without the arrow or the chain, the lever leaf stays shut.
    assert.equal(
      run(DAILY_060, {
        clones: [STEP!, { actions: holdW }],
        finalPlayer: RUNNER,
      }).verified,
      false
    );
  });

  void it('gives the crate a 0.45 s release window over H', () => {
    const withReel = (ticks: number, level = DAILY_060): boolean =>
      run(level, {
        clones: DAILY_060_SOLUTION.clones,
        finalPlayer: RUNNER.map((a) =>
          a.kind === 'chain' && a.action === 'reel' && a.ticks === 20
            ? { ...a, ticks }
            : a
        ),
      }).verified;
    // Too short: it never leaves the shelf. Too long: dragged past H.
    assert.deepEqual(
      [15, 16, 42, 43].map((t) => withReel(t)),
      [false, true, true, false]
    );
    // The doc's H (x 960–1080) caught it only through 26 (11 ticks).
    const docH: LevelDef = {
      ...DAILY_060,
      switches: DAILY_060.switches.map((sw) =>
        sw.id === 'H' ? { ...sw, x: 960 } : sw
      ),
    };
    assert.deepEqual(
      [26, 27].map((t) => withReel(t, docH)),
      [true, false]
    );
  });

  void it('needs the swing: the gap is too wide to jump with every lock open', () => {
    const jump: Part = {
      clones: DAILY_060_SOLUTION.clones,
      finalPlayer: [
        ...RUNNER.slice(0, 7),
        { kind: 'runTo', x: 1288 },
        { kind: 'jumpTo', x: 1600 },
        { kind: 'runTo', x: 1834, maxTicks: 300 },
      ],
    };
    const r = run(DAILY_060, jump);
    assert.equal(r.verified, false);
    assert.equal(r.sim.failReason, 'Fell into the Clocktower Abyss!');
  });

  void it('never swings you over the shut store gate', () => {
    for (const reel of [0, 24, 48]) {
      for (const angleDeg of [20, 40, 55]) {
        for (const times of [0, 3]) {
          const pumps: WaypointAction[] =
            times > 0 ? [{ kind: 'pump', times, dir: 1 }] : [];
          const fp: WaypointAction[] = [
            ...SWING.slice(0, 4).map((a) =>
              a.kind === 'chain' && a.action === 'reel'
                ? { ...a, ticks: reel }
                : a
            ),
            ...pumps,
            { kind: 'waitForSwing', dir: 1, angleDeg },
            ...SWING.slice(5),
          ];
          const r = run(DAILY_060, { clones: [], finalPlayer: fp });
          assert.equal(
            r.verified,
            false,
            `reel ${reel} ${angleDeg}° ×${times}`
          );
        }
      }
    }
  });

  void it('takes the lever only from the ledge: floor arrows and jumps pass under', () => {
    const r = run(DAILY_060, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 500 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        // A jump through its column: your head passes under the bracket.
        { kind: 'runTo', x: 700 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(r.at['lever-flipped:L:left'], undefined);
    assert.equal(r.sim.activeSwitches.L, true);
  });
});
