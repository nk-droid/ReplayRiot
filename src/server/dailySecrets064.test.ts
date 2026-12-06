import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_064, DAILY_064_SOLUTION } from '../shared/chambers/daily064';
import type { LevelDef, PlatformDef } from '../shared/levels';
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
 * daily-064 · Bank Shot places no gold or other secret. These checks pin the
 * design (six folded lanes, the pedestal, two slit shots a second apart
 * while you wait in the door) and keep the shortcuts found in the build
 * closed: one echo for both slit shots, the runner taking one itself, hops
 * into the echo-head lane, LA hops into the floor-apex lane, Anchor Arrows
 * as hooks, and LB's lane from its west end.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const RUNNER = DAILY_064_SOLUTION.finalPlayer;

const run = (
  level: LevelDef,
  part: Part
): {
  sim: SimulationState;
  at: Record<string, number>;
  verified: boolean;
} => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified };
};

const withPlatforms = (
  level: LevelDef,
  edit: (platforms: PlatformDef[]) => PlatformDef[]
): LevelDef => ({ ...level, platforms: edit(level.platforms) });

/** You wait in the door (it opens the tick all six burn). */
const patientRunner: WaypointAction[] = [
  ...RUNNER,
  { kind: 'wait', ticks: 600 },
];

/** One echo: your pedestal, T5, then up to LB for T4 and T6 on the landing. */
const LONE_ECHO: WaypointAction[] = [
  { kind: 'runTo', x: 350 },
  { kind: 'waitUntil', tick: 150 },
  { kind: 'jumpTo', x: 350, maxTicks: 22 },
  { kind: 'fire' },
  { kind: 'runTo', x: 140, maxTicks: 400 },
  { kind: 'jumpTo', x: 140 },
  { kind: 'jumpTo', x: 105 },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'runTo', x: 210, maxTicks: 120 },
  { kind: 'jumpTo', x: 210, maxTicks: 22 },
  { kind: 'fire' },
  { kind: 'wait', ticks: 60 },
];

/**
 * Fire Jump-tap-and-hold patterns from a standing start at x0 (centre):
 * the release ticks (after the takeoff press) that light `target`, for a
 * Jump held `hold` ticks. The shot leaves on the tick after FIRE.
 */
const litTicks = (
  level: LevelDef,
  x0: number,
  hold: number,
  target: string,
  approach: InputBitmask[] = []
): number[] => {
  const ok: number[] = [];
  for (let f = 0; f <= 50; f += 1) {
    const sim = createInitialSimulation(level, []);
    for (const inp of approach) stepSimulation(sim, inp);
    for (let i = 0; i < 300 && sim.player.x + 14 < x0; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
    }
    let lit = false;
    for (let k = 0; k < 140; k += 1) {
      let inp: InputBitmask = k < hold ? INPUT_JUMP : INPUT_NONE;
      if (k === f) inp |= INPUT_FIRE;
      stepSimulation(sim, inp);
      if (sim.events.includes(`target-lit:${target}`)) lit = true;
    }
    if (lit) ok.push(f);
  }
  return ok;
};

/** The longest run of consecutive ticks in a sorted list. */
const longestRun = (ticks: number[]): number => {
  let best = 0;
  let cur = 0;
  ticks.forEach((t, i) => {
    cur = i > 0 && ticks[i - 1] === t - 1 ? cur + 1 : 1;
    best = Math.max(best, cur);
  });
  return best;
};

void describe('Daily 64 · Bank Shot', () => {
  void it('folds all six lanes: a pedestal, two static archers and two slit shots at once', () => {
    const { sim, at, verified } = run(DAILY_064, DAILY_064_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.equal(verified, true);
    assert.equal(sim.tick, 362);
    // You loose T2 standing on echo 1's head (feet 442) in the pocket.
    assert.equal(at['shot-fired:-1:stun:0'], 82);
    assert.equal(at['target-lit:t2'], 116);
    // Echo 2 from LB's lip, down the long lane.
    assert.equal(at['shot-fired:1:stun:0'], 97);
    assert.equal(at['target-lit:t4'], 168);
    assert.equal(at['target-lit:t1'], 313);
    assert.equal(at['target-lit:t3'], 347);
    // Both slit shots leave at 324 and land six ticks apart.
    assert.equal(at['shot-fired:0:stun:0'], 324);
    assert.equal(at['target-lit:t6'], 356);
    assert.equal(at['target-lit:t5'], 362);
    assert.equal(at['level-escaped'], 362);
    for (const kind of ['mirror-bounce:m3', 'mirror-bounce:m4']) {
      assert.ok(at[kind] !== undefined && at[kind] < 116, kind);
    }
    assert.ok(at['mirror-bounce:m9']! > 324 && at['mirror-bounce:m10']! > 324);
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'none'],
        [true, 'none'],
      ]
    );
    // Without either echo it fails (echo 1 is the pedestal and T5).
    const [first, second] = DAILY_064_SOLUTION.clones;
    for (const clones of [[first!], [second!]]) {
      assert.equal(
        run(DAILY_064, { clones, finalPlayer: RUNNER }).verified,
        false
      );
    }
  });

  void it('keeps one echo from firing both slit shots inside their second', () => {
    const latched: LevelDef = {
      ...DAILY_064,
      targets: (DAILY_064.targets ?? []).map((t) => ({ ...t, latch: true })),
    };
    const lone: Part = {
      clones: [{ actions: LONE_ECHO }],
      finalPlayer: patientRunner,
    };
    // With the doc's latches one echo was enough.
    const docRun = run(latched, lone);
    assert.equal(docRun.verified, true);
    assert.equal(docRun.sim.tick, 405);
    // Here T5 has gone out (271) long before T6 lights (405).
    const real = run(DAILY_064, lone);
    assert.equal(real.verified, false);
    assert.equal(real.at['target-out:t5'], 271);
    assert.equal(real.at['target-lit:t6'], 405);
    // The fastest route between the lanes: T5 late in the pocket, straight
    // up through LA's one-way half, T6 off the first jump on LA.
    const fast = run(DAILY_064, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 350 },
            { kind: 'waitUntil', tick: 200 },
            { kind: 'jumpTo', x: 350, maxTicks: 30 },
            { kind: 'fire' },
            { kind: 'runTo', x: 146, maxTicks: 400 },
            { kind: 'jumpTo', x: 140 },
            { kind: 'face', dir: 1 },
            { kind: 'jumpTo', x: 150, maxTicks: 17 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: patientRunner,
    });
    assert.equal(fast.verified, false);
    assert.equal(fast.at['target-lit:t6']! - fast.at['target-lit:t5']!, 118);
  });

  void it('leaves you too far from the door to loose a slit shot yourself', () => {
    const open: LevelDef = {
      ...DAILY_064,
      exit: { ...DAILY_064.exit, requiredSwitchIds: [] },
    };
    const { at } = run(open, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 336 },
        { kind: 'jumpTo', x: 336, maxTicks: 30 },
        { kind: 'fire' },
        { kind: 'runTo', x: 445 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'runTo', x: 610 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'jumpTo', x: 800 },
        { kind: 'runTo', x: 868, maxTicks: 400 },
      ],
    });
    assert.equal(at['target-lit:t5'], 105);
    assert.equal(at['target-out:t5'], 164);
    // Even with the door open from the start you reach it at 286.
    assert.equal(at['level-escaped'], 286);
  });

  void it('makes the echo-head lane a hairline that only a pedestal hits easily', () => {
    // On echo 1's head you stand at 423, inside 421–425. From the pocket
    // floor a jump threads it only on an exact hold, for 3 ticks at most.
    let widest = 0;
    for (let hold = 1; hold <= 18; hold += 1) {
      widest = Math.max(
        widest,
        longestRun(litTicks(DAILY_064, 340, hold, 't2'))
      );
    }
    assert.equal(widest, 3);
    // With no hairline (the doc's baffle ends at 400 over the 40 px M3) a
    // light hop lit it over 10 ticks or more.
    const open = withPlatforms(DAILY_064, (ps) =>
      ps
        .filter((p) => p.id !== 'bs-baffle-sill')
        .map((p) => (p.id === 'bs-baffle-mid' ? { ...p, height: 33 } : p))
    );
    assert.ok(longestRun(litTicks(open, 340, 3, 't2')) >= 10);
  });

  void it('lips the curtain so a jump under it never bonks into the hairline', () => {
    assert.deepEqual(litTicks(DAILY_064, 296, 18, 't2'), []);
    // Ending at y 400, a jump under it hung at the hairline's height.
    const short = withPlatforms(DAILY_064, (ps) =>
      ps.map((p) => (p.id === 'bs-curtain-low' ? { ...p, height: 91 } : p))
    );
    assert.deepEqual(litTicks(short, 296, 18, 't2'), [3, 8, 9]);
  });

  void it('walls the gallery off from the floor-apex lane', () => {
    // From LA's landing (x 250, facing the curtain) no jump of any height
    // reaches T5's lane.
    const toLanding = (level: LevelDef): InputBitmask[] => {
      const sol = solveLevelWithScript(level, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 130 },
          { kind: 'jumpTo', x: 130 },
          { kind: 'runTo', x: 250 },
          { kind: 'wait', ticks: 18 },
        ],
      });
      // Drop the 60 idle ticks the solver adds after the script.
      return sol.winningInputs.slice(0, -60);
    };
    const any = (level: LevelDef): boolean => {
      const approach = toLanding(level);
      for (let hold = 1; hold <= 18; hold += 1) {
        if (litTicks(level, 0, hold, 't5', approach).length > 0) return true;
      }
      return false;
    };
    assert.equal(any(DAILY_064), false);
    // A curtain hanging free (no low piece) let LA hops into it.
    const hanging = withPlatforms(DAILY_064, (ps) =>
      ps.filter((p) => p.id !== 'bs-curtain-low' && p.id !== 'bs-curtain-bar')
    );
    assert.equal(any(hanging), true);
  });

  void it('silvers every surface, so an Anchor Arrow finds nothing to bite', () => {
    const shoot: WaypointAction[] = [
      { kind: 'runTo', x: 720 },
      { kind: 'jumpTo', x: 800 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'anchor' },
      { kind: 'wait', ticks: 40 },
    ];
    const { at } = run(DAILY_064, { clones: [], finalPlayer: shoot });
    assert.ok(
      Object.keys(at).some((e) => e.startsWith('anchor-snapped:')),
      'it snaps on the silvered wall'
    );
    assert.ok(!Object.keys(at).some((e) => e.startsWith('anchor-embedded:')));
    // In plain stone it would have become a chain ring.
    const stone = withPlatforms(DAILY_064, (ps) =>
      ps.map((p) => (p.material === 'glass' ? { ...p, material: 'stone' } : p))
    );
    const plain = run(stone, { clones: [], finalPlayer: shoot });
    assert.ok(
      Object.keys(plain.at).some((e) => e.startsWith('anchor-embedded:'))
    );
  });

  void it('reaches T4 down the long lane only from LB’s east lip', () => {
    const fromLB = (x: number): Record<string, number> =>
      run(DAILY_064, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 130 },
          { kind: 'jumpTo', x: 130 },
          { kind: 'jumpTo', x: 105 },
          { kind: 'runTo', x },
          { kind: 'face', dir: 1 },
          { kind: 'fire' },
          { kind: 'wait', ticks: 100 },
        ],
      }).at;
    assert.ok(fromLB(110)['target-lit:t4'] !== undefined);
    const west = fromLB(60);
    assert.equal(west['target-lit:t4'], undefined);
    assert.ok(Object.keys(west).some((e) => e.startsWith('pickup-dropped:')));
  });
});
