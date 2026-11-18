import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { heldChain } from '../shared/chain';
import { STAGE_091, STAGE_091_SOLUTION } from '../shared/chambers/stage091';
import { plateBodiesOf } from '../shared/heavyCrates';
import type { CrateDef, LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * A bare room with Chain II and the Ratchet (strength 2, reel 6 px/tick):
 * one floor at y 500. Everyone spawns with the left edge at x 600 (hand at
 * x 614, y 481) on a brace, facing west. A stone block at x 300 is 274 px
 * from the hand.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'heavy-lab',
  dayLabel: 'Lab',
  title: 'Heavy Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  // Turning west (one tick of LEFT) brings you to x 600.
  spawn: { x: 600 + 235 / 60, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  echoVault: true,
  chain: { tier: 2, ratchet: true },
  braces: [{ id: 'br', x: 594, y: 500, width: 40 }],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  const sim = createInitialSimulation(level, ghosts);
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const record = (level: LevelDef, steps: Steps, ghosts: GhostRun[] = []) =>
  buildGhostRunFromState(play(level, steps, ghosts), '[BOT] Lab', 1);

const crateOf = (sim: SimulationState, id = 's') =>
  sim.crates.find((c) => c.id === id)!;

const STONE: CrateDef = {
  id: 's',
  x: 300,
  y: 460,
  size: 40,
  material: 'stone',
};

/** Face west, throw level, then hold to reel (from the 9th tick) for `ticks`. */
const pull = (ticks: number, wait = 0): Steps => [
  [INPUT_LEFT, 1],
  [INPUT_NONE, 1 + wait],
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 24],
  [INPUT_CHAIN, 8 + ticks],
  [INPUT_NONE, 1],
];

void describe('Heavy stone crates · pushing and one chain', () => {
  void it('no body shoves one, not even two together: "won’t budge"', () => {
    const level = lab({ spawn: { x: 100, y: 462 }, crates: [STONE] });
    const push: Steps = [[INPUT_RIGHT, 120]];
    const echo = record(level, push);
    const events: string[] = [];
    const sim = play(level, push, [echo], (s) => events.push(...s.events));
    assert.equal(crateOf(sim).x, 300);
    assert.equal(sim.player.x, 272, 'stopped flush, like a wall');
    assert.ok(events.includes('iron-strain:s:0'));
    assert.ok(!events.some((e) => e.startsWith('iron-shove')));
  });

  void it('one braced Chain II reel goes taut and says "too heavy"', () => {
    const events: string[] = [];
    const sim = play(lab({ crates: [STONE] }), pull(60), [], (s) =>
      events.push(...s.events)
    );
    assert.equal(heldChain(sim, sim.player)?.target?.id, 's');
    assert.equal(crateOf(sim).x, 300);
    assert.ok(Math.abs(sim.player.x - 600) < 1e-9, 'braced: never hauled');
    assert.ok(events.includes('chain-heavy:-1:crate:s'));
  });

  void it('unbraced, one reel hauls the reeler to the block instead', () => {
    const sim = play(lab({ crates: [STONE], braces: [] }), pull(30));
    assert.equal(crateOf(sim).x, 300);
    assert.ok(sim.player.x < 480, `hauled to ${sim.player.x}`);
  });
});

void describe('Heavy stone crates · combined strength', () => {
  void it('two Chain II reels at once drag it at 6 px/tick and it stops short of the nearer hand', () => {
    const level = lab({ crates: [STONE] });
    const echo = record(level, pull(80));
    const xs: number[] = [];
    const sim = play(level, pull(80), [echo], (s) => xs.push(crateOf(s).x));
    const moving = xs.findIndex((x) => x > 300);
    assert.ok(moving > 0, 'it moves');
    assert.ok(Math.abs(xs[moving + 10]! - xs[moving]! - 60) < 1e-6);
    // 24 px short of the hand (x 614): flush would be 586.
    assert.ok(Math.abs(crateOf(sim).x + 40 - (614 - 24)) < 1e-6);
    assert.equal(crateOf(sim).y, 460, 'it never left the floor');
    assert.ok(Math.abs(sim.player.x - 600) < 1e-9);
    assert.ok(Math.abs(sim.ghosts[0]!.x - 600) < 1e-9);
  });

  void it('a blind pull: the echo alone moved nothing, the pair moves it', () => {
    const level = lab({ crates: [STONE] });
    const echo = record(level, pull(80));
    // Replayed alone, the echo's pull leaves it where it was.
    const alone = play(level, [[INPUT_NONE, 140]], [echo]);
    assert.equal(crateOf(alone).x, 300);
    // You join late (40 ticks on): it moves while both reel.
    const late = play(level, pull(60, 40), [echo]);
    assert.ok(crateOf(late).x > 400, `moved to ${crateOf(late).x}`);
  });

  void it('it slides only: reelers who stepped up still drag it along the floor', () => {
    // A one-way ledge 30 px up just west of you: hooks fly through it.
    const level = lab({
      crates: [STONE],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'ledge', x: 540, y: 470, width: 60, height: 24, style: 'ledge' },
      ],
      braces: [],
    });
    // Hook from the floor, hop up onto the ledge (toward the block: slack), reel.
    const steps: Steps = [
      [INPUT_LEFT, 1],
      [INPUT_NONE, 1],
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 24],
      [INPUT_LEFT | INPUT_JUMP, 6],
      [INPUT_JUMP, 10],
      [INPUT_NONE, 30],
      [INPUT_CHAIN, 8 + 40],
      [INPUT_NONE, 1],
    ];
    const echo = record(level, steps);
    const events: string[] = [];
    const ys: number[] = [];
    const sim = play(level, steps, [echo], (s) => {
      events.push(...s.events);
      ys.push(crateOf(s).y);
    });
    assert.equal(sim.player.y + 38, 470, 'you reel from the ledge');
    assert.ok(crateOf(sim).x > 400, `dragged to ${crateOf(sim).x}`);
    assert.ok(
      ys.every((y) => y === 460),
      'never lifted'
    );
    assert.ok(!events.some((e) => e.startsWith('heavy-topple')));
  });

  void it('a body in its way stops it flush (it shoves nobody)', () => {
    const level = lab({ crates: [STONE] });
    const a = record(level, pull(80));
    const b = record(level, pull(80), [a]);
    // You stand at x 456–484, between the block and the reelers.
    const sim = play(
      level,
      [
        [INPUT_LEFT, 31],
        [INPUT_NONE, 140],
      ],
      [a, b]
    );
    assert.ok(crateOf(sim).x > 400, `moved to ${crateOf(sim).x}`);
    assert.ok(Math.abs(crateOf(sim).x + 40 - sim.player.x) < 1e-6, 'flush');
    assert.ok(Math.abs(sim.player.x - (600 - 30 * (235 / 60))) < 1e-6);
  });
});

void describe('Heavy stone crates · topple, sink, plates', () => {
  /** A floor to x 400, a 20 px pit (x 400–560) with a heavy plate, a floor from 560. */
  const pit = (crates: CrateDef[]): LevelDef =>
    lab({
      crates,
      platforms: [
        { id: 'left', x: 0, y: 500, width: 400, height: 40, style: 'stone' },
        { id: 'pit', x: 400, y: 520, width: 160, height: 20, style: 'stone' },
        { id: 'right', x: 560, y: 500, width: 400, height: 40, style: 'stone' },
      ],
      switches: [
        {
          id: 'hp',
          x: 400,
          y: 520,
          width: 80,
          color: 'amber',
          label: '',
          wirePoints: [],
          weight: 2,
        },
      ],
    });

  void it('reeled over an edge it tears free of both hooks and drops straight onto a heavy plate', () => {
    const level = pit([{ ...STONE, x: 340 }]);
    const echo = record(level, pull(80));
    const events: string[] = [];
    const sim = play(level, pull(80), [echo], (s) => events.push(...s.events));
    assert.deepEqual(
      events.filter((e) => /^(heavy-topple|chain-torn)/.test(e)),
      ['chain-torn:0', 'chain-torn:-1', 'heavy-topple:s']
    );
    const c = crateOf(sim);
    assert.ok(c.x >= 400 && c.x < 410, `dropped at the edge (${c.x})`);
    assert.equal(c.y, 480, 'on the pit floor');
    assert.equal(heldChain(sim, sim.player), null, 'your chain came home');
    assert.equal(
      sim.activeSwitches.hp,
      true,
      'one block holds a weight-2 plate'
    );
    assert.equal(sim.switchLoad.hp, 2);
  });

  void it('an iron crate on the same plate is one body; a tied chain is torn too', () => {
    const iron = createInitialSimulation(
      pit([{ id: 'i', x: 420, y: 480, size: 40, material: 'iron' }]),
      []
    );
    stepSimulation(iron, INPUT_NONE);
    assert.equal(iron.switchLoad.hp, 1);
    assert.equal(iron.activeSwitches.hp, false);
    assert.equal(plateBodiesOf(STAGE_091, 'pl-sb1'), 2);

    // A stone block on a bridge, tied off at a post; the bridge goes.
    const level = lab({
      spawn: { x: 416, y: 462 },
      braces: [],
      crates: [{ ...STONE, x: 210 }],
      posts: [{ id: 'p', x: 420, y: 500 }],
      platforms: [
        { id: 'l', x: 0, y: 500, width: 200, height: 40, style: 'stone' },
        { id: 'pitbed', x: 200, y: 520, width: 60, height: 20, style: 'stone' },
        {
          id: 'bridge',
          x: 200,
          y: 500,
          width: 60,
          height: 20,
          style: 'bridge',
          controlledBySwitchId: 'sw',
          behavior: 'retract',
        },
        { id: 'r', x: 260, y: 500, width: 700, height: 40, style: 'stone' },
      ],
      switches: [
        {
          id: 'sw',
          x: 600,
          y: 500,
          width: 40,
          color: 'amber',
          label: '',
          wirePoints: [],
        },
      ],
    });
    const events: string[] = [];
    const sim = play(
      level,
      [
        [INPUT_LEFT, 1],
        [INPUT_NONE, 1],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 20],
        // Tap: tie off at the post beside your hand.
        [INPUT_CHAIN, 2],
        [INPUT_NONE, 2],
        [INPUT_RIGHT, 70],
        [INPUT_NONE, 30],
      ],
      [],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('chain-tied:-1:post:p'));
    assert.ok(events.includes('heavy-topple:s'));
    assert.equal(crateOf(sim).y, 480, 'it fell into the slot');
    assert.equal(sim.chain?.chains.length, 0, 'the tied chain is gone');
  });

  void it('it sinks in water onto a plate on the bed', () => {
    const level = lab({
      crates: [{ ...STONE, x: 420, y: 300 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
      ],
      water: [{ id: 'w', x: 380, y: 360, width: 200, height: 140 }],
      switches: [
        {
          id: 'hp',
          x: 400,
          y: 500,
          width: 80,
          color: 'amber',
          label: '',
          wirePoints: [],
          weight: 2,
        },
      ],
    });
    const sim = play(level, [[INPUT_NONE, 120]]);
    assert.equal(crateOf(sim).y, 460);
    assert.equal(sim.activeSwitches.hp, true);
  });
});

void describe('stage 91 (Pressure Lines)', () => {
  void it('escapes with both echoes, needs each, kills nobody and leaves the gold', () => {
    const sol = solveLevelWithScript(STAGE_091, STAGE_091_SOLUTION);
    assert.equal(sol.escaped, true);
    const sim = createInitialSimulation(STAGE_091, sol.ghostRuns);
    const log: string[] = [];
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      log.push(...sim.events);
    }
    assert.equal(sim.status, 'escaped');
    assert.ok(!log.some((e) => /clone-|gold-fragment/.test(e)));
    assert.ok(log.includes('heavy-topple:pl-sb1'));
    const v = verifyRun(STAGE_091, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    assert.equal(v.goldFragmentCollected ?? false, false);
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_091, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    // Echo 1's own recording: a blind pull, SB1 never moves.
    const one = createInitialSimulation(STAGE_091, []);
    for (const inp of sol.ghostRuns[0]!.inputs) stepSimulation(one, inp);
    assert.equal(crateOf(one, 'pl-sb1').x, 400);
    // Echo 2's own: SB1 moves with echo 1, SB2 never moves for it alone.
    const two = createInitialSimulation(STAGE_091, sol.ghostRuns.slice(0, 1));
    for (const inp of sol.ghostRuns[1]!.inputs) stepSimulation(two, inp);
    assert.equal(two.activeSwitches['pl-hp1'], true);
    assert.equal(crateOf(two, 'pl-sb2').x, 1300);
  });

  void it('the gold: SB1 is a step to the ledge before the echoes drag it away', () => {
    const main = STAGE_091_SOLUTION.finalPlayer;
    const cut = main.findIndex((a) => a.kind === 'runTo' && a.x === 860);
    const script: LevelSolutionScript = {
      clones: STAGE_091_SOLUTION.clones,
      finalPlayer: [
        { kind: 'runTo', x: 380 },
        { kind: 'jumpTo', x: 420 },
        // Leap left off the block: the gold is at the top of the arc.
        { kind: 'jumpTo', x: 330, maxTicks: 20 },
        { kind: 'runTo', x: 480, maxTicks: 60 },
        { kind: 'swimTo', x: 662 },
        ...main.slice(cut),
      ],
    };
    const sol = solveLevelWithScript(STAGE_091, script);
    assert.equal(sol.escaped, true);
    const v = verifyRun(STAGE_091, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('the gold is out of reach from the floor, and SB1 is gone once dragged', () => {
    // A full jump straight up under the ledge.
    const floor = play(STAGE_091, [
      [INPUT_RIGHT, 60],
      [INPUT_JUMP, 30],
      [INPUT_NONE, 40],
    ]);
    assert.ok(floor.player.x + 14 > 320 && floor.player.x + 14 < 360);
    assert.equal(floor.goldFragmentCollected ?? false, false);
    // After the echoes' pull, the block is in the canal on HP1.
    const sol = solveLevelWithScript(STAGE_091, STAGE_091_SOLUTION);
    const late = play(STAGE_091, [[INPUT_NONE, 260]], sol.ghostRuns);
    assert.ok(crateOf(late, 'pl-sb1').y > 400);
    assert.equal(late.activeSwitches['pl-hp1'], true);
  });
});
