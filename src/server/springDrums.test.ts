import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import {
  chainOwner,
  chainPlatforms,
  heldChain,
  type CounterweightDef,
} from '../shared/chain';
import { isBind } from '../shared/bind';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import { SPRING_WEIGHT_STOP } from '../shared/springDrums';
import { STAGE_133, STAGE_133_SOLUTION } from '../shared/chambers/stage133';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Spring-drum hanging weights (`springDrums.ts`, stage 133). A bare
 * chamber: a floor at y 500, spawn at x 100 (hand at (114, 481)), a Light
 * weight hanging at (260, 340) from a gantry wheel at (260, 280). A 45°
 * throw from the spawn meets its west face at (240, 355).
 */
const KIT = { tier: 3, ratchet: true } as const;
const BIND_KIT = { ...KIT, tempered: true, bind: true } as const;

const WEIGHT: CounterweightDef = {
  id: 'w',
  x: 260,
  top: 200,
  bottom: 520,
  rest: 340,
  return: 'springDrum',
  pulleys: [{ x: 260, y: 280 }],
};

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'spring-lab',
  dayLabel: 'Lab',
  title: 'Spring Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1200,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1200, height: 40, style: 'stone' },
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
  chain: { ...KIT },
  counterweights: [WEIGHT],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  onTick?: (sim: SimulationState) => void
): SimulationState => run(createInitialSimulation(level, []), steps, onTick);

const at = (sim: SimulationState, id = 'w'): { x: number; y: number } => {
  const st = sim.chain!.weights[id]!;
  return { x: st.x!, y: st.y };
};

/** Walk until your left edge passes x, then stop and settle. */
const walkTo = (sim: SimulationState, x: number): void => {
  const dir = x < sim.player.x ? INPUT_LEFT : INPUT_RIGHT;
  for (let i = 0; i < 600 && sim.status === 'running'; i += 1) {
    if (dir === INPUT_LEFT ? sim.player.x <= x : sim.player.x >= x) break;
    stepSimulation(sim, dir);
  }
  run(sim, [[INPUT_NONE, 10]]);
};

const near = (a: number, b: number, tol = 0.5): boolean =>
  Math.abs(a - b) <= tol;

/** Jump + CHAIN: a 45° throw, then wait for the bite. */
const THROW_UP: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 20],
];
/** Hold to reel: 8 tap ticks, then 40 reeling ticks, then let go. */
const REEL: Steps = [
  [INPUT_CHAIN, 48],
  [INPUT_NONE, 2],
];
const TURN_LEFT: Steps = [
  [INPUT_LEFT, 1],
  [INPUT_NONE, 1],
];
const BIND: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 30],
];

void describe('spring-drum hanging weights', () => {
  void it('hangs at rest, takes a 45° hook and is no platform', () => {
    const events: string[] = [];
    const sim = play(lab(), THROW_UP, (s) => events.push(...s.events));
    assert.ok(events.some((e) => e.startsWith('chain-hooked:-1:weight:w')));
    assert.deepEqual(at(sim), { x: 260, y: 340 });
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
  });

  void it('reeled, it comes to your side and rests on your floor', () => {
    const sim = play(lab(), [...THROW_UP, ...REEL]);
    const p = at(sim);
    const hand = { x: sim.player.x + 14, y: sim.player.y + 19 };
    assert.ok(near(p.y + 20, 500), `bottom on the floor (${p.y + 20})`);
    assert.ok(near(Math.hypot(p.x - hand.x, p.y - hand.y), SPRING_WEIGHT_STOP));
    assert.ok(p.x > hand.x, 'on the side it came from');
    // The reeler stood its ground.
    assert.equal(sim.player.x, 100);
  });

  void it('let go, the drum winds it straight home at reel speed', () => {
    const events: string[] = [];
    const sim = play(lab(), [...THROW_UP, ...REEL]);
    const from = at(sim);
    // A tap lets go (no bind in this kit).
    run(sim, [[INPUT_CHAIN, 1]]);
    let ticks = 0;
    let home = -1;
    run(sim, [[INPUT_NONE, 80]], (s) => {
      ticks += 1;
      if (home < 0 && s.events.includes('spring-drum-home:w')) home = ticks;
      events.push(...s.events);
    });
    assert.deepEqual(at(sim), { x: 260, y: 340 });
    const d = Math.hypot(260 - from.x, 340 - from.y);
    // 6 px a tick (Chain III with the Ratchet); it may wait a tick for the
    // chain to leave.
    assert.ok(home >= Math.ceil(d / 6) && home <= Math.ceil(d / 6) + 3);
    assert.equal(events.filter((e) => e === 'spring-drum-home:w').length, 1);
  });

  void it('a held chain holds it; walking away drags it', () => {
    const sim = play(lab(), [...THROW_UP, ...REEL, [INPUT_NONE, 60]]);
    const held = at(sim);
    const hand0 = sim.player.x + 14;
    assert.ok(near(held.x - hand0, Math.sqrt(36 * 36 - 1), 0.6), 'held put');
    // Walk away (west): it is dragged along the floor behind you.
    run(sim, [[INPUT_LEFT, 20]]);
    const dragged = at(sim);
    assert.ok(dragged.x < held.x - 40, `dragged (${held.x} → ${dragged.x})`);
    assert.ok(near(dragged.y + 20, 500, 1), 'still on the floor');
  });

  void it('walking toward it, the drum takes up the slack', () => {
    const sim = play(lab(), [...THROW_UP, ...REEL]);
    const hand = (): { x: number; y: number } => ({
      x: sim.player.x + 14,
      y: sim.player.y + 19,
    });
    run(sim, [[INPUT_RIGHT, 30]]);
    const c = heldChain(sim, sim.player)!;
    const p = at(sim);
    assert.ok(p.x > 150, 'it moved home-ward');
    assert.ok(Math.hypot(p.x - hand().x, p.y - hand().y) <= c.length + 0.01);
  });

  void it('reeled onto a plate, it weighs it', () => {
    const level = lab({
      switches: [
        {
          id: 'pl',
          x: 120,
          y: 500,
          width: 80,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
    });
    const sim = play(level, [...THROW_UP, ...REEL]);
    assert.equal(sim.activeSwitches.pl, true);
  });

  void it('bound to a post it stays down after its maker walks off', () => {
    const level = lab({
      chain: { ...BIND_KIT },
      posts: [{ id: 'p', x: 60, y: 500 }],
      switches: [
        {
          id: 'pl',
          x: 120,
          y: 500,
          width: 80,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
    });
    const sim = play(level, [...THROW_UP, ...REEL, ...TURN_LEFT, ...BIND]);
    const c = sim.chain!.chains.find((x) => isBind(x));
    assert.ok(c, 'bound');
    assert.equal(chainOwner(sim, sim.player)?.status, 'tied');
    const p = at(sim);
    // Walk right through the weight and on: it stays on the plate.
    run(sim, [[INPUT_RIGHT, 120]]);
    assert.ok(sim.player.x > 400, 'walked through it');
    assert.ok(near(at(sim).x, p.x, 0.5) && near(at(sim).y, p.y, 0.5));
    assert.equal(sim.activeSwitches.pl, true);
    // Untied (walk back, press at the post), the drum winds it home.
    walkTo(sim, 40);
    assert.ok(Math.abs(sim.player.x + 14 - 60) <= 24, 'hand at the knot');
    run(sim, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 60],
    ]);
    assert.deepEqual(at(sim), { x: 260, y: 340 });
    assert.equal(sim.activeSwitches.pl, false);
  });

  void it('bound to an Anchor ring it lasts as long as the ring', () => {
    const level = lab({
      chain: { ...BIND_KIT },
      quiver: { stun: 0, resonance: 0, anchor: 1 },
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 1200, height: 40, style: 'stone' },
        { id: 'wall', x: 20, y: 380, width: 20, height: 120, style: 'stone' },
      ],
    });
    const events: string[] = [];
    const sim = createInitialSimulation(level, []);
    // Swap to the anchor, turn west and loose it level into the wall.
    run(
      sim,
      [
        [INPUT_LEFT, 1],
        [INPUT_NONE, 1],
        [INPUT_SWAP, 1],
        [INPUT_NONE, 1],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 10],
      ],
      (s) => events.push(...s.events)
    );
    const embedded = events.find((e) => e.startsWith('anchor-embedded:'));
    assert.ok(embedded, `anchored (${events.join(' ')})`);
    run(sim, [
      [INPUT_RIGHT, 1],
      [INPUT_NONE, 1],
      ...THROW_UP,
      ...REEL,
      ...TURN_LEFT,
      ...BIND,
    ]);
    assert.ok(
      sim.chain!.chains.some((x) => isBind(x)),
      'bound to the ring'
    );
    const p = at(sim);
    let rusted = -1;
    let ticks = 0;
    run(sim, [[INPUT_NONE, 400]], (s) => {
      ticks += 1;
      if (rusted < 0 && s.events.some((e) => e.startsWith('anchor-rusted:'))) {
        rusted = ticks;
      }
      if (rusted < 0) {
        assert.ok(near(at(s).x, p.x, 0.5) && near(at(s).y, p.y, 0.5));
      }
    });
    assert.ok(rusted > 0, 'the ring rusted');
    assert.deepEqual(at(sim), { x: 260, y: 340 });
  });

  void it("an echo's bind replays exactly and outlives it", () => {
    const level = lab({
      chain: { ...BIND_KIT },
      posts: [{ id: 'p', x: 60, y: 500 }],
    });
    const rec = play(level, [...THROW_UP, ...REEL, ...TURN_LEFT, ...BIND]);
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [ghost]);
    run(sim, [[INPUT_NONE, 600]]);
    assert.ok(sim.chain!.chains.some((x) => isBind(x) && x.owner === 0));
    assert.ok(near(at(sim).x, at(rec).x, 0.01));
    assert.ok(near(at(sim).y, at(rec).y, 0.01));
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    const v = verifyRun(level, [ghost], sim.recordedInputs);
    assert.equal(v.escaped, false);
  });

  void it('a track counterweight keeps its track and its platform', () => {
    const level = lab({
      counterweights: [{ ...WEIGHT, return: undefined }],
    });
    const sim = play(level, [...THROW_UP, ...REEL]);
    const st = sim.chain!.weights.w!;
    assert.equal(st.x, undefined);
    // Along its track only, level with the hand.
    assert.ok(near(st.y, 481, 1));
    assert.ok(chainPlatforms(sim).some((p) => p.id === 'cw-w'));
    const spring = play(lab(), THROW_UP);
    assert.ok(!chainPlatforms(spring).some((p) => p.id === 'cw-w'));
  });

  void it('statues: an older echo never stands on a newer statue', () => {
    // Echo 1 (newer) turns to stone on a pylon in a pit; echo 0 (older)
    // was recorded jumping onto that spot before any statue was there.
    const level = lab({
      platforms: [
        { id: 'a', x: 0, y: 500, width: 200, height: 40, style: 'stone' },
        { id: 'py', x: 286, y: 520, width: 28, height: 20, style: 'stone' },
        { id: 'b', x: 500, y: 500, width: 700, height: 40, style: 'stone' },
      ],
      spikes: [{ id: 'sp', x: 286, y: 520, width: 28, orientation: 'up' }],
      counterweights: [],
      chain: undefined,
    });
    const leap: Steps = [
      [INPUT_RIGHT, 22],
      [INPUT_RIGHT | INPUT_JUMP, 18],
      [INPUT_RIGHT, 6],
      [INPUT_NONE, 60],
    ];
    const older = play(level, [[INPUT_NONE, 120], ...leap]);
    const g0 = buildGhostRunFromState(older, '[BOT] Lab', 1);
    const newer = run(createInitialSimulation(level, [g0]), leap);
    assert.equal(newer.status, 'failed', 'the newer echo dies on the spikes');
    const g1 = buildGhostRunFromState(newer, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [g0, g1]);
    run(sim, [[INPUT_NONE, 200]]);
    assert.equal(sim.ghosts[1]!.fate, 'petrified');
    // Echo 0 lands where the statue stands, but not on it: spikes again.
    assert.equal(sim.ghosts[0]!.fate, 'petrified');
    assert.ok(sim.ghosts[0]!.y > sim.ghosts[1]!.y - 30);
    // The runner (newest) stands on the statue's head.
    const runner = run(createInitialSimulation(level, [g1]), [
      [INPUT_NONE, 120],
      ...leap,
    ]);
    assert.equal(runner.status, 'running');
    assert.equal(runner.player.rideIdx, 0);
  });
});

/** Stage 133 · The Unfinished Bridge: the spring drums in the chamber. */
void describe('stage 133 spring drums', () => {
  const echo2 = STAGE_133_SOLUTION.clones[1]!.actions;
  const cut = (
    actions: WaypointAction[],
    upTo: (a: WaypointAction) => boolean
  ): WaypointAction[] => actions.slice(0, actions.findIndex(upTo));
  const replay = (
    script: LevelSolutionScript,
    extra = 0
  ): { sim: SimulationState; events: string[] } => {
    const sol = solveLevelWithScript(STAGE_133, script);
    const sim = createInitialSimulation(STAGE_133, sol.ghostRuns);
    const events: string[] = [];
    run(
      sim,
      [...sol.winningInputs.map((i): [InputBitmask, number] => [i, 1])],
      (s) => events.push(...s.events)
    );
    run(sim, [[INPUT_NONE, extra]], (s) => events.push(...s.events));
    return { sim, events };
  };
  const cw = (sim: SimulationState, id: string) => sim.chain!.weights[id]!;

  void it('the scripted run binds CW-B on PS-B and HW-D on PD', () => {
    const sol = solveLevelWithScript(STAGE_133, STAGE_133_SOLUTION);
    assert.ok(sol.escaped);
    assert.ok(verifyRun(STAGE_133, sol.ghostRuns, sol.winningInputs).escaped);
    const { sim, events } = replay(STAGE_133_SOLUTION);
    assert.ok(
      events.some((e) => e.startsWith('chain-bound:1:weight:CW-B:post:pst-B'))
    );
    assert.ok(
      events.some((e) => e.startsWith('chain-bound:-1:weight:HW-D:ring:'))
    );
    assert.ok(!events.some((e) => e.startsWith('clone-fractured:1:feral')));
    // CW-B is down on PS-B for good; echo 2 stalled on the echo glass.
    assert.ok(cw(sim, 'CW-B').x! >= 870 && cw(sim, 'CW-B').x! <= 970);
    assert.ok(near(cw(sim, 'CW-B').y, 400, 0.01));
    assert.equal(sim.ghosts[1]!.strain, 'stall');
  });

  void it('an echo caught holding (not bound) drops it: it springs home', () => {
    // Echo 2 comes straight to pier 2, reels CW-B down and just holds it as
    // the crimson wake arrives.
    const early: WaypointAction[] = [
      { kind: 'wait', ticks: 75 },
      { kind: 'runTo', x: 466 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'jumpTo', x: 830 },
      { kind: 'runTo', x: 874 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 30 },
      { kind: 'wait', ticks: 240 },
    ];
    const { events } = replay({
      clones: [STAGE_133_SOLUTION.clones[0]!, { actions: early }],
      finalPlayer: [{ kind: 'wait', ticks: 700 }],
    });
    const feral = events.findIndex((e) => e === 'clone-fractured:1:feral');
    const home = events.findIndex((e) => e === 'spring-drum-home:CW-B');
    assert.ok(feral >= 0, 'the wake turned it feral');
    assert.ok(events.indexOf('chain-released:1') > feral, 'it let go');
    assert.ok(home > feral, 'the drum wound the weight home after the drop');
  });

  void it('a bound weight outlives its feral maker', () => {
    // Echo 2 binds, then lingers on pier 2 until the wake comes back.
    const linger: WaypointAction[] = [
      ...cut(echo2, (a) => a.kind === 'waitUntil' && a.tick === 470),
      { kind: 'wait', ticks: 600 },
    ];
    const { sim, events } = replay({
      clones: [STAGE_133_SOLUTION.clones[0]!, { actions: linger }],
      finalPlayer: [{ kind: 'wait', ticks: 1100 }],
    });
    assert.ok(events.includes('clone-fractured:1:feral'));
    assert.ok(!events.includes('spring-drum-home:CW-B'));
    assert.equal(sim.activeSwitches['PS-B'], true);
  });

  void it('HW-D springs home when the anchor ring rusts', () => {
    const fp = STAGE_133_SOLUTION.finalPlayer;
    const stay = [
      ...fp.slice(
        0,
        fp.findIndex((a) => a.kind === 'runTo' && a.x === 2814)
      ),
      // Step off PD (west, by the pillar) and watch.
      { kind: 'runTo', x: 2040 },
      { kind: 'wait', ticks: 420 },
    ] satisfies WaypointAction[];
    const { sim, events } = replay(
      { clones: STAGE_133_SOLUTION.clones, finalPlayer: stay },
      0
    );
    const rust = events.findIndex((e) => e.startsWith('anchor-rusted:'));
    const off = events.findIndex((e) => e === 'switch-off:PD');
    assert.ok(rust >= 0 && off > rust, 'PD lets go after the ring rusts');
    assert.deepEqual(
      { x: cw(sim, 'HW-D').x, y: cw(sim, 'HW-D').y },
      { x: 2280, y: 240 }
    );
  });
});
