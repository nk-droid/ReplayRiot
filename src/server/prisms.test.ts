import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_103, STAGE_103_SOLUTION } from '../shared/chambers/stage103';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  angleDir,
  beamStoppers,
  normAngle,
  rayLaser,
  reelPrism,
  traceRay,
  type PrismDef,
  type ReceiverDef,
} from '../shared/prisms';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  LASER_SHORT_TICKS,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 420,
  width: 960,
  height: 120,
  style: 'stone',
};

/** A floor at y 420 and nothing else; the exit is out of reach. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'prism-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 40, y: 382 },
  platforms: [FLOOR],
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
  chain: { tier: 2, ratchet: true },
  quiver: { stun: 5, resonance: 0 },
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = []
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts);
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    }
  }
  return { sim, events };
};

const only = (events: string[], kind: string): string[] =>
  events.filter((e) => e.split(':')[1] === kind);

const trace = (level: LevelDef, angles: Record<string, number> = {}) =>
  traceRay(
    level,
    level.lasers[0]!.ray!,
    angles,
    beamStoppers(level.platforms),
    960,
    540
  );

/** A 45° up-right shot: hold Fire 16 ticks, release. */
const SHOT_UP: Steps = [
  [INPUT_FIRE, 16],
  [INPUT_NONE, 1],
];

void describe('Prisms · angles and ray lasers', () => {
  void it('snaps angles to the 8 directions, clockwise from east', () => {
    assert.equal(normAngle(-45), 315);
    assert.equal(normAngle(405), 45);
    assert.equal(normAngle(92), 90);
    assert.deepEqual(angleDir(0), { dx: 1, dy: 0 });
    assert.deepEqual(angleDir(135), { dx: -1, dy: 1 });
    assert.deepEqual(angleDir(270), { dx: 0, dy: -1 });
  });

  void it('rayLaser parks x1..y2 on the emitter', () => {
    const ls = rayLaser('r', 25, 900, 0, { controlledBySwitchIds: ['p'] });
    assert.deepEqual(
      [ls.x1, ls.y1, ls.x2, ls.y2, ls.ray],
      [25, 900, 25, 900, { x: 25, y: 900, angle: 0 }]
    );
    assert.deepEqual(ls.controlledBySwitchIds, ['p']);
  });
});

void describe('Prisms · the trace', () => {
  const prism = (angle: number, extra: Partial<PrismDef> = {}): PrismDef => ({
    id: 'P',
    x: 480,
    y: 200,
    angle,
    ...extra,
  });
  const level = (angle: number, patch: Partial<LevelDef> = {}) =>
    lab({
      lasers: [rayLaser('L', 20, 200, 0)],
      prisms: [prism(angle)],
      ...patch,
    });

  void it('re-emits from the prism centre along its facing', () => {
    assert.deepEqual(trace(level(90)).path, [
      { x: 20, y: 200 },
      { x: 480, y: 200 },
      { x: 480, y: 420 },
    ]);
    // Diagonal: SE lands on the floor 220 px further east.
    assert.deepEqual(trace(level(45)).path.at(-1), { x: 700, y: 420 });
    // Off-centre beams still enter within 16 px and leave from the centre.
    const off = lab({
      lasers: [rayLaser('L', 20, 212, 0)],
      prisms: [prism(90)],
    });
    assert.deepEqual(trace(off).path, [
      { x: 20, y: 212 },
      { x: 480, y: 212 },
      { x: 480, y: 200 },
      { x: 480, y: 420 },
    ]);
  });

  void it('folds when the prism points back along the beam', () => {
    const t = trace(level(180));
    assert.deepEqual(t.path, [
      { x: 20, y: 200 },
      { x: 480, y: 200 },
    ]);
    assert.deepEqual(t.prisms, ['P']);
  });

  void it('ends at a prism already on its path (no loops)', () => {
    const loop = lab({
      lasers: [rayLaser('L', 20, 100, 0)],
      prisms: [
        { id: 'A', x: 300, y: 100, angle: 0 },
        { id: 'B', x: 500, y: 100, angle: 90 },
        { id: 'C', x: 500, y: 300, angle: 180 },
        { id: 'D', x: 300, y: 300, angle: 270 },
      ],
    });
    const t = trace(loop);
    assert.deepEqual(t.prisms, ['A', 'B', 'C', 'D']);
    assert.deepEqual(t.path.at(-1), { x: 300, y: 100 });
  });

  void it('passes ledges and glass, stops on stone', () => {
    const ledge: PlatformDef = {
      id: 'l',
      x: 400,
      y: 300,
      width: 160,
      height: 24,
      style: 'ledge',
    };
    const glass: PlatformDef = { ...ledge, id: 'g', y: 340, style: 'glass' };
    const clear = trace(level(90, { platforms: [FLOOR, ledge, glass] }));
    assert.deepEqual(clear.path.at(-1), { x: 480, y: 420 });
    const stone: PlatformDef = { ...ledge, id: 's', style: 'stone' };
    const stopped = trace(level(90, { platforms: [FLOOR, stone] }));
    assert.deepEqual(stopped.path.at(-1), { x: 480, y: 300 });
  });

  void it('lights a receiver only through its lens', () => {
    const rx = (facing: ReceiverDef['facing']): ReceiverDef => ({
      id: 'rx',
      x: 900,
      y: 200,
      facing,
    });
    const lit = trace(level(0, { receivers: [rx('west')] }));
    assert.deepEqual(lit.lit, ['rx']);
    assert.deepEqual(lit.path.at(-1), { x: 900, y: 200 });
    const back = trace(level(0, { receivers: [rx('east')] }));
    assert.deepEqual(back.lit, []);
    assert.deepEqual(back.path.at(-1), { x: 900, y: 200 });
    assert.deepEqual(trace(level(0, { receivers: [rx(undefined)] })).lit, [
      'rx',
    ]);
  });
});

void describe('Prisms · receivers in play', () => {
  void it('a lit receiver holds its switch; targets AND every receiver', () => {
    const level = lab({
      lasers: [rayLaser('L', 20, 200, 0)],
      prisms: [{ id: 'P', x: 480, y: 200, angle: 0 }],
      receivers: [
        { id: 'r1', x: 900, y: 200, facing: 'west', targets: ['door'] },
        { id: 'r2', x: 480, y: 60, facing: 'south', targets: ['door'] },
      ],
    });
    const { sim, events } = play(level, [[INPUT_NONE, 2]]);
    assert.equal(sim.activeSwitches.r1, true);
    assert.equal(sim.activeSwitches.r2, false);
    assert.equal(sim.activeSwitches.door, false);
    assert.equal(only(events, 'receiver-lit').length, 1);
    // Point it north instead: r2 lit, r1 out, the door still needs both.
    sim.prisms!.angles.P = 270;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.activeSwitches.r1, false);
    assert.equal(sim.activeSwitches.r2, true);
    assert.equal(sim.activeSwitches.door, false);
  });
});

/** A prism at (240, 280); its SW firing mark is centre x 119 (left 105). */
const shootLab = (extra: Partial<PrismDef> = {}) =>
  lab({
    spawn: { x: 105, y: 382 },
    lasers: [rayLaser('L', 0, 280, 0)],
    prisms: [{ id: 'P', x: 240, y: 280, angle: 0, ...extra }],
  });

void describe('Prisms · arrows', () => {
  void it('an arrow snaps on a prism and turns it 45° clockwise', () => {
    // Centre (119, 401): 119 + 401 = 240 + 280, P's SW diagonal.
    const level = shootLab();
    const { sim, events } = play(level, [...SHOT_UP, [INPUT_NONE, 30]]);
    const turns = only(events, 'prism-turn');
    assert.equal(turns.length, 1, events.join(' '));
    assert.match(turns[0]!, /prism-turn:P:45:arrow$/);
    assert.equal(sim.prisms!.angles.P, 45);
    assert.equal(sim.shots.length, 0);
    assert.equal(sim.pickups.length, 0, 'a snapped arrow is gone');
  });

  void it('a sealed prism snaps the arrow without turning', () => {
    const { sim, events } = play(shootLab({ sealed: true }), [
      ...SHOT_UP,
      [INPUT_NONE, 30],
    ]);
    assert.deepEqual(only(events, 'prism-turn'), []);
    assert.equal(sim.prisms!.angles.P, 0);
    assert.equal(only(events, 'arrow-snap').length, 1);
  });

  void it('the third click from the SW diagonal fires back down the shot line', () => {
    const shots: Steps = [];
    for (let k = 0; k < 3; k += 1) shots.push(...SHOT_UP, [INPUT_NONE, 30]);
    const { sim, events } = play(shootLab(), shots);
    assert.equal(only(events, 'prism-turn').length, 3);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'laser');
  });

  void it('…but a shooter who steps off the line right after the shot lives', () => {
    const steps: Steps = [];
    for (let k = 0; k < 2; k += 1) steps.push(...SHOT_UP, [INPUT_NONE, 30]);
    steps.push(...SHOT_UP, [INPUT_LEFT, 20], [INPUT_NONE, 30]);
    const { sim } = play(shootLab(), steps);
    assert.equal(sim.prisms!.angles.P, 135);
    assert.equal(sim.status, 'running');
  });
});

/** A prism with its collar at chest height on either side of a gap. */
const reelLab = (hookable = true): LevelDef =>
  lab({
    // Dark (on only while a switch nobody holds is held): turns only.
    lasers: [
      rayLaser('L', 480, 0, 90, {
        controlledBySwitchIds: ['nobody'],
        onWhileHeld: true,
      }),
    ],
    prisms: [
      {
        id: 'P',
        x: 480,
        y: 380,
        angle: 0,
        hookable,
        collar: { x: 480, y: 360 },
      },
    ],
    platforms: [
      FLOOR,
      { id: 'left', x: 300, y: 380, width: 100, height: 24, style: 'ledge' },
      { id: 'right', x: 560, y: 380, width: 100, height: 24, style: 'ledge' },
    ],
  });

const REEL: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 14],
  [INPUT_CHAIN, CHAIN_TAP_TICKS + 2],
  [INPUT_NONE, 4],
];

void describe('Prisms · chain reels', () => {
  void it('a reel from the left turns it counter-clockwise and pops the hook', () => {
    const level = { ...reelLab(), spawn: { x: 360, y: 342 } };
    const { sim, events } = play(level, [[INPUT_RIGHT, 1], ...REEL]);
    assert.ok(
      events.some((e) => e.endsWith('chain-hooked:-1:prism:P')),
      events.join(' ')
    );
    assert.equal(sim.prisms!.angles.P, 315);
    assert.equal(sim.player.y, 342, 'not hauled');
    const again = play(level, [[INPUT_RIGHT, 1], ...REEL, ...REEL]);
    assert.equal(again.sim.prisms!.angles.P, 270);
  });

  void it('a reel from the right turns it clockwise', () => {
    const level = { ...reelLab(), spawn: { x: 580, y: 342 } };
    const { sim } = play(level, [[INPUT_LEFT, 1], ...REEL]);
    assert.equal(sim.prisms!.angles.P, 45);
  });

  void it('no collar, no hook; straight below, no turn', () => {
    const level = { ...reelLab(false), spawn: { x: 360, y: 342 } };
    const { sim, events } = play(level, [[INPUT_RIGHT, 1], ...REEL]);
    assert.ok(!events.some((e) => e.includes(':prism:')), events.join(' '));
    assert.equal(sim.prisms!.angles.P, 0);
    const s = createInitialSimulation(reelLab(), []);
    assert.equal(reelPrism(s, 'P', [490]), false);
    assert.equal(s.prisms!.angles.P, 0);
    assert.equal(reelPrism(s, 'P', [400]), true);
    assert.equal(s.prisms!.angles.P, 315);
  });
});

void describe('Prisms · shorts', () => {
  void it('an echo in any segment shatters and darkens the whole ray', () => {
    const level = lab({
      spawn: { x: 40, y: 382 },
      lasers: [rayLaser('L', 20, 200, 0)],
      prisms: [{ id: 'P', x: 480, y: 200, angle: 90 }],
      receivers: [{ id: 'rx', x: 480, y: 404, facing: 'up' }],
    });
    // The echo walks right into the pillar under P.
    const script: LevelSolutionScript = {
      clones: [{ actions: [{ kind: 'runTo', x: 600 }] }],
      finalPlayer: [{ kind: 'wait', ticks: 300 }],
    };
    const solved = solveLevelWithScript(level, script);
    const { sim, events } = play(
      level,
      solved.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      solved.ghostRuns
    );
    const shorted = only(events, 'clone-shorted');
    assert.equal(shorted.length, 1, events.join(' '));
    const at = Number(shorted[0]!.split(':')[0]);
    assert.ok(only(events, 'receiver-out').length === 1);
    const back = only(events, 'laser-restored');
    assert.equal(Number(back[0]!.split(':')[0]) - at, LASER_SHORT_TICKS);
    assert.equal(sim.activeSwitches.rx, true, 'lit again after the short');
  });
});

void describe('Stage 103 · Prism Hollow', () => {
  const solved = solveLevelWithScript(STAGE_103, STAGE_103_SOLUTION);

  void it('escapes with two echoes, verifies, and needs both', () => {
    assert.ok(solved.escaped, solved.failReason);
    const v = verifyRun(STAGE_103, solved.ghostRuns, solved.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.equal(v.goldFragmentCollected ?? false, false, 'gold is a secret');
    assert.equal(solved.ghostRuns.length, 2);
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = solved.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_103, fewer, solved.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('no echo dies; P1 turns once by arrow, P2 twice by chain', () => {
    const { sim, events } = play(
      STAGE_103,
      solved.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      solved.ghostRuns
    );
    assert.equal(sim.status, 'escaped');
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.deepEqual(
      only(events, 'prism-turn').map((e) => e.split(':').slice(1).join(':')),
      [
        'prism-turn:pr-wild:45:arrow',
        'prism-turn:pr-crown:315:chain',
        'prism-turn:pr-crown:270:chain',
      ]
    );
  });

  void it('the glass shield snaps an arrow from the east floor', () => {
    const script: LevelSolutionScript = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 341 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 30 },
      ],
    };
    const s = solveLevelWithScript(STAGE_103, script);
    const { sim, events } = play(
      STAGE_103,
      s.winningInputs.map((i) => [i, 1] as [InputBitmask, number])
    );
    assert.equal(sim.prisms!.angles['pr-wild'], 0);
    assert.equal(only(events, 'arrow-snap').length, 1, events.join(' '));
  });

  void it('whoever turns P1 is sealed behind its SE beam', () => {
    const script: LevelSolutionScript = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 139 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForPrism', id: 'pr-wild', angle: 45 },
        { kind: 'runTo', x: 600 },
      ],
    };
    const s = solveLevelWithScript(STAGE_103, script);
    assert.equal(s.escaped, false);
    assert.match(s.failReason, /Laser/);
  });

  void it('the Eye niche gold: a ring hook from the nub, not a jump', () => {
    const fp = STAGE_103_SOLUTION.finalPlayer;
    const cut = fp.findIndex((a) => a.kind === 'runTo' && a.x === 320);
    const toNiche: WaypointAction[] = [
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 30 },
      { kind: 'chain', action: 'release' },
      { kind: 'wait', ticks: 10 },
      { kind: 'runTo', x: 80 },
      { kind: 'runTo', x: 300 },
    ];
    const secret = solveLevelWithScript(STAGE_103, {
      clones: STAGE_103_SOLUTION.clones,
      finalPlayer: [...fp.slice(0, cut), ...toNiche, ...fp.slice(cut + 1)],
    });
    assert.ok(secret.escaped, secret.failReason);
    const v = verifyRun(STAGE_103, secret.ghostRuns, secret.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.equal(v.goldFragmentCollected, true);
    // A full jump from the nub tops out under the niche.
    const jump = solveLevelWithScript(STAGE_103, {
      clones: STAGE_103_SOLUTION.clones,
      finalPlayer: [
        ...fp.slice(0, cut),
        { kind: 'runTo', x: 352 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 10 },
      ],
    });
    const j = createInitialSimulation(STAGE_103, jump.ghostRuns);
    let best = Infinity;
    for (const i of jump.winningInputs) {
      stepSimulation(j, i);
      best = Math.min(best, j.player.y + 38);
    }
    assert.ok(best > 266, `feet reached ${best}`);
    assert.equal(j.goldFragmentCollected, false);
  });
});
