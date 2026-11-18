import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import {
  ACTOR_GLOW_RADIUS,
  BRAZIER_LIGHT_RADIUS,
  LANTERN_LIGHT_RADIUS,
  LANTERN_LIT_TICKS,
  douseLantern,
  gloomFlag,
  hiddenAt,
  inGloom,
  isLit,
  lanternActive,
  lanternLit,
  lanternTicksLeft,
  levelUsesGloom,
  lightLantern,
  lightSources,
  litLanterns,
  setGloomFlag,
} from '../shared/gloom';
import { STAGE_104, STAGE_104_SOLUTION } from '../shared/chambers/stage104';
import type { LevelDef, PlatformDef } from '../shared/levels';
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

const FLOOR: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 420,
  width: 1920,
  height: 120,
  style: 'stone',
};

/**
 * A floor at y 420; you stand at x 100 (centre 114, chest y 401). Lantern
 * `lc` hangs at chest height 400 px east; `hi` 200 px up a 45° line.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'gloom-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1920,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 382 },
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
  quiver: { stun: 3, resonance: 1, anchor: 1 },
  gloom: [{ x: 200, y: 0, w: 1720, h: 540 }],
  lanterns: [
    { id: 'lc', x: 514, y: 395 },
    { id: 'hi', x: 314, y: 201 },
  ],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const flat = (steps: Steps): InputBitmask[] =>
  steps.flatMap(([input, n]) => Array<InputBitmask>(n).fill(input));

/** Plays inputs; returns the sim and every event as `tick:event`. */
const play = (
  level: LevelDef,
  inputs: InputBitmask[],
  ghosts: GhostRun[] = [],
  each?: (sim: SimulationState) => void
): { sim: SimulationState; log: string[] } => {
  const sim = createInitialSimulation(level, ghosts);
  const log: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    each?.(sim);
  }
  return { sim, log };
};

/** The tick (after the step) an event happened, or -1. */
const tickOf = (log: string[], prefix: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix));
  return hit ? Number(hit.split(':')[0]) : -1;
};

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

/** Face east, then a tap of FIRE: a level shot. */
const LEVEL_SHOT: Steps = [
  [INPUT_RIGHT, 1],
  [INPUT_NONE, 1],
  [INPUT_FIRE, 1],
  [INPUT_NONE, 1],
];
/** Face east, then hold FIRE 15 ticks: a 45° shot. */
const HIGH_SHOT: Steps = [
  [INPUT_RIGHT, 1],
  [INPUT_NONE, 1],
  [INPUT_FIRE, 16],
  [INPUT_NONE, 1],
];

void describe('Gloom zones and lantern crystals (stage 104)', () => {
  void it('a level shot lights a chest-height lantern; the arrow stops and drops beneath', () => {
    const { sim, log } = play(lab(), flat([...LEVEL_SHOT, [INPUT_NONE, 60]]));
    const lit = tickOf(log, 'lantern-lit:lc:runner');
    assert.ok(lit > 0, 'lantern-lit:lc:runner');
    assert.equal(sim.shots.length, 0, 'the arrow stopped at the lantern');
    assert.equal(sim.pickups.length, 1, 'the arrow dropped as a pickup');
    assert.equal(sim.pickups[0]!.kind, 'stun');
    assert.ok(Math.abs(sim.pickups[0]!.x - 514) < 1, 'beneath the lantern');
    assert.equal(sim.pickups[0]!.y, 420, 'it fell to the floor');
    assert.ok(lanternLit(sim, 'lc'));
    assert.ok(!lanternLit(sim, 'hi'));
    assert.deepEqual(
      litLanterns(sim).map((l) => l.id),
      ['lc']
    );
    assert.equal(sim.gloom?.lanterns.lc?.litBy, 'runner');
  });

  void it('stays lit exactly 360 ticks, then goes out', () => {
    let litAt = -1;
    const seen: Array<[number, boolean, number]> = [];
    const { log } = play(
      lab(),
      flat([...LEVEL_SHOT, [INPUT_NONE, 420]]),
      [],
      (sim) => {
        if (litAt < 0 && sim.gloom?.lanterns.lc?.litTick !== -1)
          litAt = sim.gloom!.lanterns.lc!.litTick;
        seen.push([
          sim.tick,
          lanternLit(sim, 'lc'),
          lanternTicksLeft(sim, 'lc'),
        ]);
      }
    );
    assert.equal(LANTERN_LIT_TICKS, 360);
    const out = tickOf(log, 'lantern-out:lc');
    // Events are logged after the step (tick + 1): the strike was on litAt.
    assert.equal(tickOf(log, 'lantern-lit:lc'), litAt + 1);
    assert.equal(out, litAt + 360 + 1);
    // Still lit on the step that ends at litAt + 360 (state tick litAt + 359 → 360).
    const at = (t: number) => seen.find(([k]) => k === t)!;
    assert.equal(at(litAt + 1)[1], true);
    assert.equal(at(litAt + 1)[2], 359);
    assert.equal(at(litAt + 359)[1], true);
    assert.equal(at(litAt + 360)[1], false);
    assert.equal(log.filter((e) => e.includes('lantern-out:')).length, 1);
  });

  void it('a re-strike while lit resets it to the full 6 s', () => {
    const { log } = play(
      lab(),
      flat([
        ...LEVEL_SHOT,
        [INPUT_NONE, 200],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 500],
      ])
    );
    const strikes = log
      .filter((e) => e.includes('lantern-lit:lc'))
      .map((e) => Number(e.split(':')[0]));
    assert.equal(strikes.length, 2);
    assert.equal(tickOf(log, 'lantern-out:lc'), strikes[1]! + 360);
    assert.equal(log.filter((e) => e.includes('lantern-out:')).length, 1);
  });

  void it('a 45° shot from x0 lights a lantern at (x0 + d, floor − 19 − d)', () => {
    const { sim, log } = play(lab(), flat([...HIGH_SHOT, [INPUT_NONE, 30]]));
    assert.ok(tickOf(log, 'lantern-lit:hi:runner') > 0);
    assert.ok(!lanternLit(sim, 'lc'));
  });

  void it('every bow arrow lights one; an Anchor Arrow is spent, not dropped', () => {
    // SWAP once: Resonance; twice: Anchor.
    const res = play(
      lab(),
      flat([[INPUT_SWAP, 1], [INPUT_NONE, 1], ...LEVEL_SHOT, [INPUT_NONE, 40]])
    );
    assert.ok(tickOf(res.log, 'lantern-lit:lc') > 0);
    assert.equal(res.sim.pickups[0]?.kind, 'resonance');
    const anc = play(
      lab(),
      flat([
        [INPUT_SWAP, 1],
        [INPUT_NONE, 1],
        [INPUT_SWAP, 1],
        [INPUT_NONE, 1],
        ...LEVEL_SHOT,
        [INPUT_NONE, 40],
      ])
    );
    assert.ok(tickOf(anc.log, 'shot-fired:-1:anchor') > 0);
    assert.ok(tickOf(anc.log, 'lantern-lit:lc') > 0);
    assert.equal(anc.sim.pickups.length, 0);
    assert.equal(anc.sim.anchors?.rings.length ?? 0, 0, 'no ring in a lantern');
  });

  void it('the dropped arrow is picked up again by walking over it', () => {
    const { sim, log } = play(
      lab(),
      flat([...LEVEL_SHOT, [INPUT_RIGHT, 110], [INPUT_NONE, 5]])
    );
    assert.ok(tickOf(log, 'pickup-taken:') > 0);
    assert.equal(sim.player.bow?.stun, 3);
  });

  void it('lanterns are not solid: you walk straight through one', () => {
    const level = lab({ lanterns: [{ id: 'lc', x: 300, y: 401 }] });
    const { sim } = play(level, flat([[INPUT_RIGHT, 90]]));
    assert.ok(sim.player.x > 400, `walked past it (x ${sim.player.x})`);
  });

  void it('an echo lights a lantern for whoever comes after it, on the same tick', () => {
    const level = lab();
    const echo = record(level, flat([...LEVEL_SHOT, [INPUT_NONE, 10]]));
    const { sim, log } = play(level, flat([[INPUT_LEFT, 60]]), [echo]);
    const lit = tickOf(log, 'lantern-lit:lc:echo-0');
    assert.ok(lit > 0, 'echo-0 lit it');
    assert.equal(sim.gloom?.lanterns.lc?.litBy, 'echo-0');
    // Same strike tick as when that echo was recorded as the runner.
    const solo = play(level, flat([...LEVEL_SHOT, [INPUT_NONE, 60]]));
    assert.equal(lit, tickOf(solo.log, 'lantern-lit:lc:runner'));
  });

  void it('gloom never changes the simulation: same run with or without zones', () => {
    const inputs = flat([
      ...LEVEL_SHOT,
      [INPUT_RIGHT, 140],
      [INPUT_LEFT, 30],
      [INPUT_NONE, 20],
    ]);
    const a = play(lab(), inputs);
    const b = play(lab({ gloom: [] }), inputs);
    assert.deepEqual(a.log, b.log);
    assert.equal(a.sim.player.x, b.sim.player.x);
    assert.deepEqual(
      verifyRun(lab(), [], inputs),
      verifyRun(lab({ gloom: [] }), [], inputs)
    );
  });

  void it('lights: actors glow 80 px, a lit lantern 200 px, a lit brazier 120 px', () => {
    const level = lab({
      braziers: [{ id: 'br', x: 1400, y: 380, w: 40, h: 40, switchId: 'p' }],
    });
    const echo = record(level, flat([[INPUT_RIGHT, 30]]));
    const { sim } = play(level, flat([...LEVEL_SHOT, [INPUT_NONE, 50]]), [
      echo,
    ]);
    const lights = lightSources(sim);
    const runner = lights.find((l) => l.id === 'runner')!;
    assert.equal(runner.radius, ACTOR_GLOW_RADIUS);
    assert.equal(runner.x, sim.player.x + 14);
    assert.equal(runner.y, sim.player.y + 19);
    assert.ok(lights.some((l) => l.id === 'echo-0' && l.radius === 80));
    const lc = lights.find((l) => l.id === 'lc')!;
    assert.equal(lc.radius, LANTERN_LIGHT_RADIUS);
    assert.ok(!lights.some((l) => l.kind === 'brazier'), 'brazier is cold');
    sim.activeSwitches.p = true;
    const br = lightSources(sim).find((l) => l.kind === 'brazier')!;
    assert.equal(br.radius, BRAZIER_LIGHT_RADIUS);
    assert.deepEqual([br.x, br.y], [1420, 400]);
    // Filters.
    assert.ok(
      lightSources(sim, { actors: false }).every((l) => l.kind !== 'actor')
    );
    // isLit / inGloom / hiddenAt.
    assert.ok(isLit(sim, 514 + 199, 395));
    assert.ok(!isLit(sim, 514 + 201, 395));
    assert.ok(isLit(sim, 514 + 205, 395, { pad: 10 }));
    assert.ok(!inGloom(sim, 150, 300), 'the cave mouth is lit');
    assert.ok(inGloom(sim, 900, 300));
    assert.ok(hiddenAt(sim, 1000, 300));
    assert.ok(!hiddenAt(sim, 600, 395), 'inside the lantern light');
  });

  void it('a dead echo carries no light', () => {
    const level = lab({
      spikes: [{ id: 's', x: 160, y: 420, width: 80, orientation: 'up' }],
    });
    const echo = record(level, flat([[INPUT_RIGHT, 40]]));
    const { sim } = play(level, flat([[INPUT_LEFT, 40]]), [echo]);
    assert.equal(sim.ghosts[0]?.alive, false);
    assert.ok(!lightSources(sim).some((l) => l.id === 'echo-0'));
  });

  void it('flags: zones and lanterns follow activeWhen / activeInPhases', () => {
    const level = lab({
      gloom: [{ x: 0, y: 0, w: 1920, h: 540, activeWhen: 'boss-darkness' }],
      lanterns: [
        { id: 'lc', x: 514, y: 395, activeInPhases: ['p2'] },
        { id: 'far', x: 700, y: 395 },
      ],
    });
    // Inactive: the arrow flies through `lc` and lights `far`.
    const a = play(level, flat([...LEVEL_SHOT, [INPUT_NONE, 90]]));
    assert.equal(tickOf(a.log, 'lantern-lit:lc'), -1);
    assert.ok(tickOf(a.log, 'lantern-lit:far') > 0);
    assert.ok(!inGloom(a.sim, 900, 300), 'zone off without its flag');
    // Set the flags (as a boss module would) and it's live.
    const sim = createInitialSimulation(level, []);
    assert.equal(gloomFlag(sim, 'p2'), false);
    setGloomFlag(sim, 'p2', true);
    setGloomFlag(sim, 'boss-darkness', true);
    assert.ok(inGloom(sim, 900, 300));
    assert.ok(lanternActive(sim, level.lanterns![0]!));
    const log: string[] = [];
    for (const inp of flat([...LEVEL_SHOT, [INPUT_NONE, 60]])) {
      stepSimulation(sim, inp);
      for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    }
    assert.ok(tickOf(log, 'lantern-lit:lc:runner') > 0);
    assert.ok(lanternLit(sim, 'lc'));
    // Phase over: the lit lantern goes out at once.
    sim.events = [];
    setGloomFlag(sim, 'p2', false);
    assert.deepEqual(sim.events, ['lantern-out:lc']);
    assert.ok(!lanternLit(sim, 'lc'));
    // Its old timer never fires a second lantern-out.
    const later: string[] = [];
    for (let i = 0; i < 400; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      later.push(...sim.events);
    }
    assert.ok(!later.includes('lantern-out:lc'));
  });

  void it('boss hooks: lightLantern and douseLantern', () => {
    const level = lab({
      lanterns: [{ id: 'tip', x: 600, y: 330, activeWhen: 'p2', litTicks: 60 }],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(lightLantern(sim, 'tip', 'boss'), false, 'inactive');
    assert.equal(lightLantern(sim, 'nope', 'boss'), false, 'unknown');
    setGloomFlag(sim, 'p2', true);
    assert.equal(lightLantern(sim, 'tip', 'boss'), true);
    assert.equal(sim.gloom?.lanterns.tip?.litTick, sim.tick);
    assert.equal(lanternTicksLeft(sim, 'tip'), 60);
    sim.events = [];
    douseLantern(sim, 'tip');
    assert.deepEqual(sim.events, ['lantern-out:tip']);
    douseLantern(sim, 'tip');
    assert.deepEqual(sim.events, ['lantern-out:tip'], 'only once');
  });

  void it('no gloom state without zones or lanterns', () => {
    const level = lab({ gloom: undefined, lanterns: undefined });
    assert.equal(levelUsesGloom(level), false);
    assert.equal(createInitialSimulation(level, []).gloom, null);
    assert.ok(createInitialSimulation(lab({ gloom: undefined }), []).gloom);
  });
});

/** Plays a scripted solution of stage 104; every event as `tick:event`. */
const playScript = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_104, script, 0);
  const { sim, log } = play(STAGE_104, sol.winningInputs, sol.ghostRuns);
  return { sol, sim, log };
};

/** Stage 104's screen 1: over S1, through PL1 on its off beat. */
const S1_PL1: WaypointAction[] = [
  { kind: 'runTo', x: 372 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'runTo', x: 660 },
  { kind: 'waitForLaser', laserId: 'pl1', on: false, maxTicks: 130 },
  { kind: 'runTo', x: 760 },
];

void describe('Stage 104 · Dark Seams', () => {
  void it('the scripted solution clears; nobody dies; the echoes carry every light', () => {
    const { sol, sim, log } = playScript(STAGE_104_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sim.status, 'escaped');
    assert.ok(
      sim.ghosts.every((g) => g.alive),
      'no echo dies'
    );
    assert.ok(!log.some((e) => e.includes('gold-fragment-collected')));
    for (const id of ['lc-1', 'lc-2', 'lc-4', 'lc-3']) {
      assert.ok(
        log.some((e) => new RegExp(`:lantern-lit:${id}:echo-`).test(e)),
        `${id} lit by an echo`
      );
    }
    assert.equal(
      verifyRun(STAGE_104, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_104, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('alone, no jump crosses the seam or reaches its shelf', () => {
    for (const final of [
      [...S1_PL1, { kind: 'runTo', x: 1150 }, { kind: 'jumpTo', x: 1300 }],
      [...S1_PL1, { kind: 'runTo', x: 900 }, { kind: 'jumpTo', x: 1470 }],
    ] as WaypointAction[][]) {
      const { sim } = playScript({ clones: [], finalPlayer: final });
      assert.equal(sim.failCause, 'spikes');
    }
  });

  void it('the seam roof is crystal: an Anchor Arrow snaps on it', () => {
    const { sim, log } = playScript({
      clones: [],
      finalPlayer: [
        ...S1_PL1,
        { kind: 'runTo', x: 1039 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'wait', ticks: 40 },
      ],
    });
    assert.ok(log.some((e) => e.includes('shot-fired:-1:anchor:45')));
    assert.equal(sim.anchors?.rings.length ?? 0, 0);
  });

  void it('one echo as the step: you cross, but the gate stays shut', () => {
    const [step] = STAGE_104_SOLUTION.clones;
    const { sim } = playScript({
      clones: [step!],
      finalPlayer: STAGE_104_SOLUTION.finalPlayer,
    });
    assert.notEqual(sim.status, 'escaped');
    assert.ok(sim.player.x > 1500, 'the seam was crossed');
    assert.ok(sim.player.x < 2740, 'the gate held');
  });

  void it('secret: vault off echo 1 at the top of a hop under the crack for the gold', () => {
    const [, holder] = STAGE_104_SOLUTION.clones;
    const hop = 370;
    const final = STAGE_104_SOLUTION.finalPlayer.slice(6);
    const { sol, sim, log } = playScript({
      clones: [
        {
          roleLabel: 'Hops at the lip',
          actions: [
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            ...S1_PL1,
            { kind: 'runTo', x: 1140 },
            { kind: 'waitUntil', tick: hop },
            { kind: 'jump', holdJumpTicks: 18 },
          ],
        },
        holder!,
      ],
      finalPlayer: [
        ...S1_PL1,
        { kind: 'runTo', x: 1090 },
        { kind: 'waitUntil', tick: 340 },
        { kind: 'jumpTo', x: 1140, holdJumpTicks: 8 },
        { kind: 'waitUntil', tick: hop + 26 },
        { kind: 'jump', holdJumpTicks: 18 },
        ...final,
      ],
    });
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sim.goldFragmentCollected, true);
    assert.ok(
      sim.ghosts.every((g) => g.alive),
      'no echo dies'
    );
    const taken = tickOf(log, 'gold-fragment-collected');
    assert.ok(taken > hop && taken < hop + 120, `taken at ${taken}`);
  });

  void it('the gold is out of reach from a standing echo or the shelf', () => {
    const { sim } = playScript({
      clones: [STAGE_104_SOLUTION.clones[0]!],
      finalPlayer: [
        ...S1_PL1,
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 1100 },
        { kind: 'jumpTo', x: 1146, holdJumpTicks: 8 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'jumpTo', x: 1300, maxTicks: 120 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'wait', ticks: 10 },
      ],
    });
    assert.equal(sim.goldFragmentCollected, false);
  });
});
