import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { STAGE_085, STAGE_085_SOLUTION } from '../shared/chambers/stage085';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  KEY_PART_REACH,
  keyPartsBeaconReady,
  keyPartsCarriedInto,
  keyPartsExitReady,
  keyPartsTaken,
} from '../shared/keyParts';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const floor = (x: number, y: number, width: number): PlatformDef => ({
  id: `f-${x}-${y}`,
  x,
  y,
  width,
  height: 540 - y,
  style: 'stone',
});

/** A flat floor at y 420; you spawn at x 46 (centre 60). */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'keyparts-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  width: 1920,
  spawn: { x: 46, y: 382 },
  platforms: [floor(0, 420, 1920)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 900,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

/** Three parts on the floor at x 200, 400 and 600; the exit wants all. */
const threeParts = (patch: Partial<LevelDef> = {}): LevelDef =>
  lab({
    keyParts: [
      { id: 'p-a', x: 200, y: 400 },
      { id: 'p-b', x: 400, y: 400 },
      { id: 'p-c', x: 600, y: 400 },
    ],
    exit: { ...lab().exit, requiresKeyParts: 3 },
    ...patch,
  });

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  segment = 0,
  onTick: (sim: SimulationState) => void = () => {}
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) events.push(`${sim.tick}:${e}`);
      onTick(sim);
    }
  }
  return { sim, events };
};

/** Run right until the runner's centre passes x (or the tick budget ends). */
const runRightTo = (x: number): Steps => [
  [INPUT_RIGHT, Math.ceil(((x - 60) / 235) * 60) + 2],
];

void describe('Key parts (stage 85)', () => {
  void it('leaves a chamber without parts untouched', () => {
    const sim = createInitialSimulation(lab(), []);
    assert.equal(sim.keyParts, null);
    assert.ok(keyPartsExitReady(sim));
    assert.ok(keyPartsBeaconReady(sim));
  });

  void it('collects each part once, and the exit opens at the last', () => {
    const level = threeParts();
    let unlockedWith = -1;
    const { sim, events } = play(level, runRightTo(960), [], 0, (s) => {
      if (s.exitUnlocked && unlockedWith < 0) unlockedWith = keyPartsTaken(s);
    });
    const got = events.filter((e) => e.includes('key-part-collected:'));
    assert.deepEqual(
      got.map((e) => e.split(':').slice(1).join(':')),
      [
        'key-part-collected:p-a',
        'key-part-collected:p-b',
        'key-part-collected:p-c',
      ]
    );
    assert.equal(keyPartsTaken(sim), 3);
    assert.equal(unlockedWith, 3);
    assert.equal(sim.status, 'escaped');
  });

  void it('keeps the exit shut with a part missing', () => {
    // The runner jumps the middle part (its centre passes > 34 px over it).
    const level = threeParts({
      keyParts: [
        { id: 'p-a', x: 200, y: 400 },
        { id: 'p-b', x: 700, y: 300 },
        { id: 'p-c', x: 600, y: 400 },
      ],
    });
    const { sim } = play(level, runRightTo(1000));
    assert.equal(keyPartsTaken(sim), 2);
    assert.equal(sim.exitUnlocked, false);
    assert.equal(sim.status, 'running');
  });

  void it('lets an echo collect a part for everyone', () => {
    // The echo walks to the far part; the runner never goes near it.
    const level = threeParts({
      keyParts: [{ id: 'p-far', x: 600, y: 400 }],
      exit: { ...lab().exit, x: 120, requiresKeyParts: 1 },
    });
    const rec = play(level, runRightTo(620));
    assert.equal(keyPartsTaken(rec.sim), 1);
    const echo = buildGhostRunFromState(rec.sim, 'test', 1);
    const live = play(level, [[INPUT_NONE, 150]], [echo]);
    assert.equal(keyPartsTaken(live.sim), 1);
    assert.ok(live.sim.player.x < 60, 'the runner stayed home');
    assert.ok(keyPartsExitReady(live.sim));
  });

  void it('uses the key reach', () => {
    const level = threeParts({
      keyParts: [{ id: 'p-up', x: 400, y: 401 - KEY_PART_REACH - 2 }],
    });
    const { sim } = play(level, runRightTo(500));
    assert.equal(keyPartsTaken(sim), 0, 'just out of reach');
  });

  void describe('beacons', () => {
    const segmented = lab({
      keyParts: [
        { id: 'p-1', x: 600, y: 400 },
        { id: 'p-2', x: 1200, y: 400 },
      ],
      exit: { ...lab().exit, x: 1800, requiresKeyParts: 2 },
      segments: [
        {
          id: 's1',
          spawn: { x: 46, y: 382 },
          maxClones: 2,
          beacon: { x: 400, y: 420 },
          requires: { keyParts: ['p-1'] },
        },
        { id: 's2', spawn: { x: 386, y: 382 }, maxClones: 2 },
      ],
    });

    void it('stays dark until its part is held', () => {
      // Run past the beacon (dark), take p-1, come back: it lights.
      const dark = play(segmented, runRightTo(450));
      assert.equal(dark.sim.status, 'running');
      assert.equal(keyPartsBeaconReady(dark.sim), false);
      const lit = play(segmented, [...runRightTo(640), [INPUT_LEFT, 80]]);
      assert.ok(keyPartsBeaconReady(lit.sim));
      assert.equal(lit.sim.status, 'escaped');
      assert.ok(lit.events.some((e) => e.endsWith('beacon-lit:0')));
    });

    void it('carries the parts its beacon named into the next segment', () => {
      assert.deepEqual([...keyPartsCarriedInto(segmented, 1)], ['p-1']);
      const sim = createInitialSimulation(segmented, [], 'hooded-runner', {
        segment: 1,
      });
      assert.equal(keyPartsTaken(sim), 1);
      const seg0 = createInitialSimulation(segmented, []);
      assert.equal(keyPartsTaken(seg0), 0);
      // Segment 2 takes p-2 and leaves by the exit with both.
      const { sim: end } = play(segmented, runRightTo(1840), [], 1);
      assert.equal(keyPartsTaken(end), 2);
      assert.equal(end.status, 'escaped');
    });
  });

  void it('rides a hanging crate down when its rope is cut', () => {
    // A cage crate hangs from the ceiling; its part sits on its roof.
    const level = threeParts({
      crates: [
        {
          id: 'cage',
          x: 400,
          y: 200,
          size: 40,
          material: 'iron',
          hangFrom: { x: 420, y: 0 },
        },
      ],
      keyParts: [{ id: 'p-cage', x: 420, y: 180, attachedTo: 'cage' }],
      quiver: { stun: 1, resonance: 0 },
      exit: { ...lab().exit, requiresKeyParts: 1 },
    });
    // Hold FIRE 16 ticks, release: a 45° arrow from (60, 401) crosses the
    // rope at x 420 near y 41, and the cage drops onto the floor.
    const { sim, events } = play(level, [
      [INPUT_FIRE, 16],
      [INPUT_NONE, 90],
    ]);
    assert.ok(
      events.some((e) => e.includes('crate-cut:cage')),
      events.join(' ')
    );
    const cage = sim.crates.find((c) => c.id === 'cage')!;
    assert.equal(cage.y, 380);
    const part = sim.keyParts!.parts[0]!;
    assert.deepEqual({ x: part.x, y: part.y }, { x: 420, y: 360 });
    assert.equal(part.taken, false);
    // Jump onto the fallen cage: its roof part is in reach.
    const climb = play(level, [
      [INPUT_FIRE, 16],
      [INPUT_NONE, 90],
      [INPUT_RIGHT, 100],
      [INPUT_RIGHT | INPUT_JUMP, 12],
      [INPUT_RIGHT, 6],
      [INPUT_NONE, 30],
    ]);
    assert.equal(keyPartsTaken(climb.sim), 1);
  });
});

void it('locks a part in its cage while the cage falls', () => {
  // You stand on a block beside the cage's drop line (centres 30 px apart);
  // the cut cage falls past you, then you hop onto it where it lands.
  const level = lab({
    spawn: { x: 362, y: 262 },
    platforms: [floor(0, 420, 1920), floor(0, 300, 400)],
    crates: [
      {
        id: 'cage',
        x: 400,
        y: 100,
        size: 40,
        material: 'iron',
        hangFrom: { x: 420, y: 0 },
      },
    ],
    keyParts: [{ id: 'p-in', x: 406, y: 110, attachedTo: 'cage' }],
    exit: { ...lab().exit, requiresKeyParts: 1 },
  });
  const sim = createInitialSimulation(level, []);
  stepSimulation(sim, INPUT_NONE);
  sim.crates[0]!.hung = false;
  let closest = Infinity;
  for (let i = 0; i < 60; i += 1) {
    stepSimulation(sim, INPUT_NONE);
    const p = sim.keyParts!.parts[0]!;
    closest = Math.min(closest, Math.hypot(376 - p.x, 281 - p.y));
  }
  assert.ok(closest < KEY_PART_REACH, `passed ${closest} px away`);
  assert.equal(keyPartsTaken(sim), 0, 'not snatched mid-fall');
  assert.equal(sim.crates[0]!.y, 380);
  // Step off the block and drop straight onto the cage's roof.
  for (let i = 0; i < 10; i += 1) stepSimulation(sim, INPUT_RIGHT);
  for (let i = 0; i < 30; i += 1) stepSimulation(sim, INPUT_NONE);
  assert.equal(
    keyPartsTaken(sim),
    1,
    `taken from the landed cage (runner ${sim.player.x},${sim.player.y})`
  );
});

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solve one stage-85 segment, verify it like the server, replay it. */
const stage85 = (segment: number, part: Part) => {
  const sol = solveLevelWithScript(STAGE_085, part, segment);
  const verify = verifyRun(STAGE_085, sol.ghostRuns, sol.winningInputs, {
    segment,
  });
  const sim = createInitialSimulation(STAGE_085, sol.ghostRuns, undefined, {
    segment,
  });
  const events: string[] = [];
  for (const input of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    events.push(...sim.events);
  }
  return { sol, verify, sim, events };
};

/** Nobody dies: no echo shot, shattered, shocked or lost. */
const noDeaths = (events: string[]): void => {
  const bad = events.filter((e) =>
    /^(clone-(died|shot|shocked|shattered|lost|stung)|player-died)/.test(e)
  );
  assert.deepEqual(bad, []);
};

const LADDER: WaypointAction[] = [
  { kind: 'runTo', x: 369 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 449 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 529 },
  { kind: 'fire', up: true },
];
const CLIMB: WaypointAction[] = [
  { kind: 'runTo', x: 545 },
  { kind: 'jumpTo', x: 580 },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jumpTo', x: 625 },
];
const REEL_IC1: WaypointAction[] = [
  { kind: 'runTo', x: 971, maxTicks: 400 },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 30 },
  { kind: 'chain', action: 'release' },
];
/** Segment 2, from B1 onto stack B (M6 timed). */
const TO_STACK_B: WaypointAction[] = [
  { kind: 'runTo', x: 1985 },
  { kind: 'waitUntil', tick: 62 },
  { kind: 'jumpTo', x: 2215 },
  { kind: 'runTo', x: 2228 },
  { kind: 'jumpTo', x: 2430 },
];
/** Segment 2, from stack B over IC2 (still on its bracket) to stack D. */
const B_TO_D = (wait: number): WaypointAction[] => [
  { kind: 'runTo', x: 2460 },
  { kind: 'jumpTo', x: 2515 },
  { kind: 'waitUntil', tick: wait },
  { kind: 'jumpTo', x: 2740 },
  { kind: 'jumpTo', x: 2950 },
];
const MOOR_C5: WaypointAction[] = [
  { kind: 'runTo', x: 3880 },
  { kind: 'runTo', x: 3980 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 27 },
  { kind: 'chain', action: 'tie' },
];

void describe('Stage 85: Shipwreck Salvage', () => {
  const segs = STAGE_085_SOLUTION.segments!;

  void it('clears each segment solo, one key part a segment', () => {
    const want = [['part-bow'], ['part-bow', 'part-hold']];
    segs.forEach((part, seg) => {
      const run = stage85(seg, part);
      assert.ok(run.verify.escaped, `segment ${seg}: ${run.sol.failReason}`);
      noDeaths(run.events);
      const held = run.sim.keyParts!.parts.filter((p) => p.taken);
      assert.deepEqual(
        held.map((p) => p.id),
        want[seg] ?? ['part-bow', 'part-hold', 'part-stern']
      );
      // The main path finds no secret.
      assert.ok(!run.verify.goldFragmentCollected);
      assert.equal(run.verify.collectedInkCaches, undefined);
    });
  });

  void it('keeps each beacon dark without its part', () => {
    // Segment 2 walked to B2 the high way without the shard: no light.
    const sim = createInitialSimulation(STAGE_085, [], undefined, {
      segment: 1,
    });
    assert.equal(keyPartsTaken(sim), 1);
    sim.keyParts!.parts[1]!.taken = false;
    assert.equal(keyPartsBeaconReady(sim), false);
  });

  void it('gold: a stool echo on the deck lifts you into the crow’s nest', () => {
    // The doc's split: echo 1 reels IC1, echo 2 climbs the arrow ladder and
    // stands on the deck; you climb, take the gold, drop through the plank.
    const run = stage85(0, {
      clones: [
        { actions: REEL_IC1 },
        { actions: [...LADDER, ...CLIMB, { kind: 'runTo', x: 905 }] },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 20 },
        ...CLIMB,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 900 },
        { kind: 'jumpTo', x: 910 },
        { kind: 'runTo', x: 1320, maxTicks: 300 },
        {
          kind: 'waitForCrumble',
          platformId: 'ss-plank',
          phase: 'gone',
          maxTicks: 120,
        },
        { kind: 'wait', ticks: 20 },
        { kind: 'runTo', x: 1530, maxTicks: 200 },
        { kind: 'jumpTo', x: 1650 },
        { kind: 'runTo', x: 1745, maxTicks: 60 },
        { kind: 'jumpTo', x: 1820 },
        { kind: 'runTo', x: 1860, maxTicks: 120 },
      ],
    });
    assert.ok(run.verify.escaped, run.sol.failReason);
    assert.ok(run.verify.goldFragmentCollected);
    noDeaths(run.events);
  });

  void it('gold: out of reach from the deck alone', () => {
    for (const x of [890, 905, 910, 915, 930]) {
      const run = stage85(0, {
        clones: [],
        finalPlayer: [
          ...LADDER,
          ...CLIMB,
          { kind: 'runTo', x },
          { kind: 'jump', holdJumpTicks: 30 },
          { kind: 'wait', ticks: 40 },
        ],
      });
      assert.ok(!run.sim.goldFragmentCollected, `jump at x ${x}`);
    }
  });

  void it('ink cache 1: from the cargo rack up into the anchor-locker nook', () => {
    const run = stage85(0, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 650 },
        { kind: 'jumpTo', x: 766 },
        { kind: 'face', dir: -1 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'wait', ticks: 5 },
        ...segs[0]!.finalPlayer,
      ],
    });
    assert.ok(run.verify.escaped, run.sol.failReason);
    assert.deepEqual(run.verify.collectedInkCaches, ['ss-ink-1']);
  });

  void it('ink cache 2: a dive into the gun-deck tunnel', () => {
    const run = stage85(2, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 3880 },
        { kind: 'runTo', x: 4016 },
        { kind: 'swimTo', x: 3940, feetY: 600, maxTicks: 120 },
        { kind: 'swimTo', x: 3740, feetY: 600, maxTicks: 200 },
        { kind: 'swimTo', x: 3960, feetY: 600, maxTicks: 200 },
        { kind: 'swimTo', x: 3960, maxTicks: 200 },
        ...segs[2]!.finalPlayer.slice(1),
      ],
    });
    assert.ok(run.verify.escaped, run.sol.failReason);
    assert.deepEqual(run.verify.collectedInkCaches, ['ss-ink-2']);
  });

  void it('high route: an echo stalled mid-jump is the step to the cage', () => {
    const run = stage85(1, {
      clones: [
        {
          actions: [
            ...TO_STACK_B,
            ...B_TO_D(300),
            { kind: 'runTo', x: 3074 },
            // 53 ticks inside F1, then jump: it stalls 7 ticks up.
            { kind: 'waitUntil', tick: 490 },
            { kind: 'jumpTo', x: 3120 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 128 },
        ...TO_STACK_B.map((a) =>
          a.kind === 'waitUntil' ? { ...a, tick: a.tick + 128 } : a
        ),
        ...B_TO_D(428),
        { kind: 'runTo', x: 3040 },
        { kind: 'jumpTo', x: 3090 },
        { kind: 'jumpTo', x: 3200 },
        { kind: 'wait', ticks: 10 },
        { kind: 'jumpTo', x: 3400 },
        { kind: 'jumpTo', x: 3560 },
        { kind: 'jumpTo', x: 3700 },
        { kind: 'jumpTo', x: 3800 },
        { kind: 'runTo', x: 3800, maxTicks: 60 },
      ],
    });
    assert.ok(run.verify.escaped, run.sol.failReason);
    assert.ok(run.events.includes('clone-fractured:0:stall'));
    // The bilge stayed live: nobody cut it, and nobody touched it.
    assert.ok(!run.sim.activeSwitches['ss-pn']);
    noDeaths(run.events);
  });

  void it('no snatching the falling shard on a jump from stack D', () => {
    // Cut the rope from the mark, run and jump for the cargo step at once:
    // the cage falls through your arc, but its shard stays locked in.
    for (const wait of [0, 2, 4, 6]) {
      const run = stage85(1, {
        clones: [],
        finalPlayer: [
          ...TO_STACK_B,
          ...B_TO_D(300),
          { kind: 'runTo', x: 2940 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 3060 },
          { kind: 'wait', ticks: wait },
          { kind: 'jumpTo', x: 3300 },
          { kind: 'wait', ticks: 30 },
        ],
      });
      assert.ok(run.events.includes('crate-cut:ss-cage'));
      assert.equal(keyPartsTaken(run.sim), 1, `wait ${wait}`);
    }
  });

  void it('climbs out of the dead bilge between the stacks', () => {
    // IC2 on the breaker, a body on the bed: stroke right, up the rungs.
    for (const [x, stack] of [
      [2506, 'ss-stack-c'], // between B and C: the rungs up stack C
      [2790, 'ss-stack-d'], // between C and D: the rungs up stack D
    ] as const) {
      const sim = createInitialSimulation(STAGE_085, [], undefined, {
        segment: 1,
      });
      const ic2 = sim.crates.find((c) => c.id === 'ss-ic2')!;
      ic2.x = 2438;
      ic2.y = 260;
      sim.mites = sim.mites.filter((m) => m.id !== 'M7');
      sim.player.x = x - 14;
      sim.player.y = 520 - 38;
      // Hold right; Jump held 18 ticks in 24 (a stroke in water, a full
      // jump on a rung).
      const stood = new Set<string>();
      for (let i = 0; i < 300 && !stood.has(stack); i += 1) {
        stepSimulation(sim, INPUT_RIGHT | (i % 24 < 18 ? INPUT_JUMP : 0));
        if (sim.player.onGround) stood.add(sim.player.groundId);
      }
      assert.equal(sim.status, 'running', sim.failReason);
      assert.ok(sim.activeSwitches['ss-pn'], 'the bilge is cut');
      assert.ok(stood.has(stack), `from x ${x}: ${[...stood].join(' ')}`);
    }
  });

  void it('low route without the breaker: the live bilge kills', () => {
    const run = stage85(1, {
      clones: [],
      finalPlayer: [
        ...TO_STACK_B,
        ...B_TO_D(300),
        { kind: 'runTo', x: 3200, maxTicks: 200 },
      ],
    });
    assert.equal(run.sim.status, 'failed');
    assert.equal(run.sim.failCause, 'arc');
  });

  void it('chain route: an echo moors C5, your chain hauls you up', () => {
    const run = stage85(2, {
      clones: [{ actions: MOOR_C5 }],
      finalPlayer: [
        { kind: 'wait', ticks: 125 },
        { kind: 'runTo', x: 3880 },
        { kind: 'runTo', x: 3980 },
        { kind: 'jumpTo', x: 4137 },
        { kind: 'jumpTo', x: 4300 },
        { kind: 'runTo', x: 4860 },
        { kind: 'waitUntil', tick: 517 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 4820 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 26 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 5120, maxTicks: 120 },
        { kind: 'runTo', x: 5600, maxTicks: 300 },
      ],
    });
    assert.ok(run.verify.escaped, run.sol.failReason);
    assert.ok(
      run.events.some((e) => e.startsWith('anchor-embedded:anchor-1:-1:'))
    );
    assert.ok(run.events.includes('chain-hooked:-1:ring:anchor-1'));
    noDeaths(run.events);
  });
});
