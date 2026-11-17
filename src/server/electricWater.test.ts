import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { stunBat } from '../shared/bats';
import { SHOCK_STUN_TICKS, arcNodeLive } from '../shared/belfry';
import { STAGE_084, STAGE_084_SOLUTION } from '../shared/chambers/stage084';
import { waterLive } from '../shared/electricWater';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Electrified water (`electricWater.ts`) and node cuts (`belfry.ts`). A lab:
 * a west floor (top y 400) with plate P (x 100–160), a pool x 400–700
 * (surface 420, bed 520) charged by node N on its bed, and an east floor.
 * You spawn at x 300 on the west floor, 100 px from the pool.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'electric-lab',
  dayLabel: 'Lab',
  title: 'Electric Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 960,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 300, y: 362 },
  platforms: [
    { id: 'west', x: 0, y: 400, width: 400, height: 140, style: 'stone' },
    { id: 'bed', x: 400, y: 520, width: 300, height: 20, style: 'stone' },
    { id: 'east', x: 700, y: 400, width: 260, height: 140, style: 'stone' },
  ],
  switches: [
    {
      id: 'p',
      x: 100,
      y: 400,
      width: 60,
      color: 'amber',
      label: 'P',
      wirePoints: [],
    },
  ],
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
  water: [
    {
      id: 'w',
      x: 400,
      y: 420,
      width: 300,
      height: 100,
      lethal: 'electric',
      chargedBy: 'n',
    },
  ],
  arcNodes: [{ id: 'n', x: 680, y: 505, r: 12, cutBySwitchIds: ['p'] }],
  ...patch,
});

/** A crate parked on plate P: the node is cut for good. */
const CUT: Partial<LevelDef> = {
  crates: [{ id: 'k', x: 110, y: 360, size: 40 }],
};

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
  ghosts: GhostRun[] = [],
  onTick?: (sim: SimulationState) => void
): SimulationState =>
  run(createInitialSimulation(level, ghosts), steps, onTick);

/** The tick an event first fired, or -1. */
const firstTick = (
  level: LevelDef,
  steps: Steps,
  match: (ev: string) => boolean,
  ghosts: GhostRun[] = []
): number => {
  let at = -1;
  play(level, steps, ghosts, (s) => {
    if (at < 0 && s.events.some(match)) at = s.tick;
  });
  return at;
};

/** An echo that walks left onto P, holds it `hold` ticks, then walks off. */
const plateEcho = (level: LevelDef, hold: number): GhostRun => {
  const rec = play(level, [
    [INPUT_LEFT, 40],
    [INPUT_NONE, hold],
    [INPUT_LEFT, 40],
  ]);
  return buildGhostRunFromState(rec, '[BOT] Lab', 1);
};

void describe('Electric water · live and dead', () => {
  void it('live water kills you the tick your feet dip under its surface', () => {
    let firstWet = -1;
    const sim = play(lab(), [[INPUT_RIGHT, 80]], [], (s) => {
      if (firstWet < 0 && s.player.y + 38 > 420) firstWet = s.tick;
    });
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'arc');
    assert.ok(sim.events.includes('player-died:arc'));
    assert.equal(sim.tick, firstWet, 'on the tick of contact');
  });

  void it('an echo touching it shatters on the same tick you died recording it', () => {
    const rec = play(lab(), [[INPUT_RIGHT, 80]]);
    const diedAt = rec.tick;
    const echo = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    let shockedAt = -1;
    const sim = play(lab(), [[INPUT_NONE, 100]], [echo], (s) => {
      if (shockedAt < 0 && s.events.includes('clone-shocked:0:w')) {
        shockedAt = s.tick;
      }
    });
    // The same step: a step that ends the run doesn't advance the clock.
    assert.equal(shockedAt, diedAt + 1);
    assert.equal(sim.ghosts[0]!.alive, false);
    assert.equal(sim.ghosts[0]!.fate, 'shattered');
    assert.equal(sim.status, 'running', 'you watched from the floor');
  });

  void it('a crate on the cut plate kills the node: the pool is plain water', () => {
    const level = lab(CUT);
    const sim = play(level, [[INPUT_RIGHT, 120]]);
    assert.equal(sim.status, 'running');
    assert.equal(arcNodeLive(sim, 'n'), false);
    assert.equal(waterLive(sim, level.water![0]!), false);
    assert.ok(sim.player.y + 38 > 420, 'swimming in it');
    // Walk the bed into the dead node's body: safe.
    run(sim, [[INPUT_RIGHT, 120]]);
    assert.equal(sim.status, 'running');
  });

  void it('released, the cut plate relights the pool: you die on that very tick', () => {
    const level = lab();
    const echo = plateEcho(level, 150);
    let offAt = -1;
    const sim = play(
      level,
      [
        [INPUT_NONE, 45],
        [INPUT_RIGHT, 40],
        [INPUT_NONE, 400],
      ],
      [echo],
      (s) => {
        if (offAt < 0 && s.events.includes('switch-off:p')) offAt = s.tick;
      }
    );
    assert.ok(offAt > 0, 'the echo stepped off');
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'arc');
    assert.equal(sim.tick, offAt, 'the deadline is the step-off tick');
  });

  void it('a switch-wired node stays dead while its switch is off, cut or not', () => {
    const level = lab({
      arcNodes: [{ id: 'n', x: 680, y: 505, switchId: 'q' }],
    });
    const sim = play(level, [[INPUT_RIGHT, 120]]);
    assert.equal(sim.status, 'running');
    assert.equal(arcNodeLive(sim, 'n'), false);
  });

  void it('electric water without chargedBy is always live', () => {
    const level = lab({
      water: [
        {
          id: 'w',
          x: 400,
          y: 420,
          width: 300,
          height: 100,
          lethal: 'electric',
        },
      ],
      ...CUT,
    });
    const sim = play(level, [[INPUT_RIGHT, 80]]);
    assert.equal(sim.failCause, 'arc');
  });
});

void describe('Electric water · enemies and crates', () => {
  void it('a mite dropped into live water fizzes; in dead water it walks the bed', () => {
    const mites = [{ id: 'm', x: 550, y: 300, dir: 1 as const }];
    const at = firstTick(
      lab({ mites }),
      [[INPUT_NONE, 120]],
      (e) => e === 'mite-destroyed:m:water'
    );
    assert.ok(at > 0, 'destroyed');
    const live = play(lab({ mites }), [[INPUT_NONE, 120]]);
    assert.equal(live.mites.length, 0);
    const dead = play(lab({ mites, ...CUT }), [[INPUT_NONE, 120]]);
    assert.equal(dead.mites.length, 1);
    assert.equal(dead.mites[0]!.y, 520, 'on the bed');
    assert.equal(dead.mites[0]!.mode, 'walk');
  });

  void it('a mite on the bed of a dead pool fizzes when the pool relights', () => {
    // Everyone spawns on P; the echo holds it 100 ticks, then walks off.
    const level = lab({
      spawn: { x: 116, y: 362 },
      mites: [{ id: 'm', x: 550, y: 520, dir: 1 }],
    });
    const rec = play(level, [
      [INPUT_NONE, 100],
      [INPUT_RIGHT, 30],
    ]);
    const echo = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    let offAt = -1;
    let gone = -1;
    play(level, [[INPUT_LEFT, 300]], [echo], (s) => {
      if (offAt < 0 && s.events.includes('switch-off:p')) offAt = s.tick;
      if (gone < 0 && s.events.includes('mite-destroyed:m:water')) {
        gone = s.tick;
      }
    });
    assert.ok(offAt > 0);
    assert.equal(gone, offAt);
  });

  void it('a stunned bat falling into live water is destroyed for good', () => {
    const level = lab({
      bats: [{ id: 'b', minX: 500, maxX: 600, y: 300, startX: 550 }],
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 5]]);
    stunBat(sim.bats[0]!, sim.tick, sim.events);
    let at = -1;
    run(sim, [[INPUT_NONE, 600]], (s) => {
      if (at < 0 && s.events.includes('bat-destroyed:b:water')) at = s.tick;
    });
    assert.ok(at > 0);
    assert.equal(sim.bats[0]!.mode, 'gone', 'never re-forms');
    assert.equal(sim.bats[0]!.destroyed, true);
  });

  void it('in dead water a stunned bat lies on the bed and rises again', () => {
    const level = lab({
      bats: [{ id: 'b', minX: 500, maxX: 600, y: 300, startX: 550 }],
      ...CUT,
    });
    const sim = createInitialSimulation(level, []);
    run(sim, [[INPUT_NONE, 5]]);
    stunBat(sim.bats[0]!, sim.tick, sim.events);
    run(sim, [[INPUT_NONE, 60]]);
    assert.equal(sim.bats[0]!.mode, 'lie');
    run(sim, [[INPUT_NONE, 300]]);
    assert.equal(sim.bats[0]!.mode, 'fly');
  });

  void it('a sentinel in live water sleeps while it touches it, and 2 s after', () => {
    const sentinels = [
      {
        id: 's',
        x: 550,
        y: 498,
        minX: 440,
        maxX: 640,
        speed: 60,
        radius: 22,
      },
    ];
    const live = play(lab({ sentinels }), [[INPUT_NONE, 200]]);
    assert.ok(live.sentinels[0]!.stunTicks > 0, 'asleep');
    assert.ok(Math.abs(live.sentinels[0]!.x - 550) <= 2, 'never got going');
    // The pool dies with the echo on P: it wakes 2 s later.
    const level = lab({ sentinels });
    const echo = plateEcho(level, 300);
    let onAt = -1;
    let wokeAt = -1;
    play(level, [[INPUT_NONE, 400]], [echo], (s) => {
      if (onAt < 0 && s.events.includes('switch-on:p')) onAt = s.tick;
      if (wokeAt < 0 && s.events.includes('sentinel-woke:s')) wokeAt = s.tick;
    });
    assert.ok(onAt > 0);
    // Its last shock was the tick before the plate went down.
    assert.equal(wokeAt - (onAt - 1), SHOCK_STUN_TICKS);
  });

  void it('floating wood and sunk iron are unaffected', () => {
    const level = lab({
      crates: [
        { id: 'wood', x: 450, y: 300, size: 40 },
        { id: 'iron', x: 600, y: 300, size: 40, material: 'iron' },
      ],
    });
    const sim = play(level, [[INPUT_NONE, 240]]);
    assert.equal(sim.crates.length, 2);
    const wood = sim.crates.find((c) => c.id === 'wood')!;
    const iron = sim.crates.find((c) => c.id === 'iron')!;
    assert.equal(wood.y + 40, 440, 'floats 20 px proud');
    assert.equal(iron.y + 40, 520, 'on the bed');
    assert.ok(waterLive(sim, level.water![0]!));
  });
});

void describe('Node cuts · chains and sockets', () => {
  // The belfry lab: a floor at 500, node N's lug at hand height 176 px
  // east, socket S under your hand. Plate P (x 20–80) cuts N.
  const belfry = (patch: Partial<LevelDef> = {}): LevelDef =>
    lab({
      spawn: { x: 100, y: 462 },
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
      ],
      switches: [
        {
          id: 'p',
          x: 20,
          y: 500,
          width: 60,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
      water: [],
      chain: { tier: 1 },
      arcNodes: [
        {
          id: 'n',
          x: 290,
          y: 440,
          r: 12,
          lug: { x: 290, y: 481 },
          cutBySwitchIds: ['p'],
        },
      ],
      sockets: [{ id: 's', x: 114, y: 497 }],
      ...patch,
    });
  const TIE: Steps = [
    [INPUT_CHAIN, 1],
    [INPUT_NONE, 20],
    [INPUT_CHAIN, 1],
    [INPUT_NONE, 1],
  ];

  void it('a line tied to a cut node is dead: no socket power', () => {
    const level = belfry({ crates: [{ id: 'k', x: 30, y: 460, size: 40 }] });
    const sim = play(level, TIE);
    const c = sim.chain!.chains.find((x) => x.owner === -1)!;
    assert.equal(c.phase, 'tied', 'a cut node is still hookable');
    assert.equal(sim.activeSwitches.s, false);
  });

  void it('the line powers the socket once nothing cuts the node', () => {
    const level = belfry();
    // An echo stands on P for 60 ticks, then walks off east.
    const rec = play(level, [
      [INPUT_LEFT, 12],
      [INPUT_NONE, 60],
      [INPUT_RIGHT, 30],
    ]);
    const echo = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    let poweredAt = -1;
    let offAt = -1;
    const sim = play(
      level,
      [[INPUT_NONE, 14], ...TIE, [INPUT_NONE, 120]],
      [echo],
      (s) => {
        if (offAt < 0 && s.events.includes('switch-off:p')) offAt = s.tick;
        if (poweredAt < 0 && s.events.includes('socket-on:s')) {
          poweredAt = s.tick;
        }
      }
    );
    assert.equal(sim.status, 'running');
    assert.ok(offAt > 0);
    assert.equal(
      poweredAt,
      offAt + 1,
      'one tick after the plate (chains step first)'
    );
  });
});

void describe('Stage 84 · Barnacle Bay', () => {
  type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
  /** Solves a script, replays it like the server, and reports the run. */
  const clear = (part: Part) => {
    const sol = solveLevelWithScript(STAGE_084, part, 0);
    const v = verifyRun(STAGE_084, sol.ghostRuns, sol.winningInputs, {
      segment: 0,
    });
    const sim = createInitialSimulation(STAGE_084, sol.ghostRuns);
    let offAt = -1;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      if (offAt < 0 && sim.events.includes('switch-off:ba-pc')) {
        offAt = sim.tick;
      }
    }
    return {
      escaped: v.escaped,
      gold: sim.goldFragmentCollected === true,
      echoesLive: sim.ghosts.every((g) => g.alive),
      sim,
      offAt,
    };
  };
  const fin = STAGE_084_SOLUTION.finalPlayer;
  const at = (x: number): number =>
    fin.findIndex((a) => a.kind === 'runTo' && a.x === x);
  /** You, from the start to the shore (behind echo 1). */
  const toShore = fin.slice(0, at(2080));
  /** You, from the shore: the dive, the tie and the exit. */
  const fromShore = fin.slice(at(2080));
  /** Echo 1, stepping off plate C at `tick` instead. */
  const echo1 = (tick: number): { actions: WaypointAction[] } => ({
    actions: STAGE_084_SOLUTION.clones[0]!.actions.map((a) =>
      a.kind === 'waitUntil' ? { ...a, tick } : a
    ),
  });

  void it('the scripted run clears with one echo, every echo alive, the gold left', () => {
    const r = clear(STAGE_084_SOLUTION);
    assert.equal(r.escaped, true);
    assert.equal(r.echoesLive, true);
    assert.equal(r.gold, false);
    assert.equal(r.sim.mites.length, 1, 'M2 and M3 fizzed in the lagoon');
    assert.equal(r.sim.bats[0]!.destroyed, true, 'bat-a fizzed in pool A');
  });

  void it('still in pool C when echo 1 steps off: you die on that tick', () => {
    const r = clear({
      clones: STAGE_084_SOLUTION.clones,
      finalPlayer: [
        ...toShore,
        // Dive, walk the bed toward node C, and stay.
        ...fromShore.slice(0, 4),
        { kind: 'wait', ticks: 900 },
      ],
    });
    assert.equal(r.escaped, false);
    assert.equal(r.sim.failCause, 'arc');
    assert.equal(r.sim.tick, r.offAt);
  });

  void it('the pipe-roof gold: from a second echo on the far rock, onto the roof', () => {
    const climb: WaypointAction[] = [
      { kind: 'runTo', x: 1900 },
      { kind: 'jumpTo', x: 1854 },
      { kind: 'jumpTo', x: 1740 },
      { kind: 'runTo', x: 1440 },
      { kind: 'runTo', x: 1745 },
      { kind: 'jumpTo', x: 1900 },
    ];
    const echo2 = {
      actions: [
        ...toShore,
        { kind: 'runTo', x: 1854 },
        { kind: 'wait', ticks: 200 },
      ] as WaypointAction[],
    };
    const r = clear({
      clones: [echo1(1500), echo2],
      finalPlayer: [...toShore, ...climb, ...fromShore],
    });
    assert.equal(r.escaped, true);
    assert.equal(r.gold, true);
    assert.equal(r.echoesLive, true);
    // Without the second echo the roof is out of reach.
    const alone = clear({
      clones: [echo1(1500)],
      finalPlayer: [...toShore, ...climb],
    });
    assert.equal(alone.gold, false);
  });
});
