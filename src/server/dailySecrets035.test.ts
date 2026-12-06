import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_035, DAILY_035_SOLUTION } from '../shared/chambers/daily035';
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
} from '../shared/simulation';

/**
 * daily-035 · Static Bloom: no secrets (the doc places no gold). These checks
 * pin the design instead: two echoes wear all four strains, two each, and
 * the cheese routes found in the build stay closed (a strain skipped on a
 * plain plate, the lower hall as a way up to U, the feral hopping the drop).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const verified = (level: LevelDef, part: Part): boolean => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** The doc's plate: anyone weighs it. */
const plainPlate = (level: LevelDef, id: string): LevelDef => ({
  ...level,
  switches: level.switches.map((sw) =>
    sw.id === id
      ? { ...sw, mirrorOnly: false, loopOnly: false, feralOnly: false }
      : sw
  ),
});

/** The doc's perch U, 130 px over the floor. */
const docPerch = (level: LevelDef): LevelDef => ({
  ...level,
  platforms: level.platforms.map((p) =>
    p.id === 'sb-perch' ? { ...p, y: 310 } : p
  ),
  exit: { ...level.exit, y: 310 },
});

const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

const [STEP, METRONOME] = DAILY_035_SOLUTION.clones;

/** Climb a frozen echo 1 onto the balcony. */
const echoUp: WaypointAction[] = [
  { kind: 'runTo', x: 460 },
  { kind: 'waitUntil', tick: 242 },
  { kind: 'jumpTo', x: 514 },
  { kind: 'jumpTo', x: 625 },
];
const runnerUp: WaypointAction[] = [
  { kind: 'runTo', x: 440 },
  { kind: 'waitUntil', tick: 290 },
  { kind: 'jumpTo', x: 514 },
  { kind: 'jumpTo', x: 625 },
];

/** Strain changes per clone, in order ('none' = purified). */
const strainTrail = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const trail: string[][] = [[], []];
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) {
      const f = /^clone-fractured:(\d):(\w+)$/.exec(e);
      if (f) trail[Number(f[1])]!.push(f[2]!);
      const p = /^clone-purified:(\d)$/.exec(e);
      if (p) trail[Number(p[1])]!.push('none');
      if (/^(clone-|switch-on:(pa|hp))/.test(e)) at[e] ??= sim.tick;
    }
  }
  return { sol, sim, trail, at };
};

/**
 * You skip the lock: echo 2 goes feral without a loop, you drop into the
 * lower hall, stun the feral beside U, stand on its head and jump.
 */
const rideFeral = (level: LevelDef): boolean => {
  const sol = solveLevelWithScript(level, {
    clones: [
      STEP!,
      {
        actions: [
          ...echoUp,
          { kind: 'runTo', x: 1060 },
          { kind: 'wait', ticks: 90 },
        ],
      },
    ],
    finalPlayer: [
      ...runnerUp,
      { kind: 'runTo', x: 1340, maxTicks: 400 },
      { kind: 'runTo', x: 2700, maxTicks: 600 },
      { kind: 'face', dir: -1 },
    ],
  });
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const inputs: InputBitmask[] = [];
  const step = (inp: InputBitmask) => {
    inputs.push(inp);
    stepSimulation(sim, inp);
  };
  for (const inp of sol.winningInputs) step(inp);
  const feral = () => sim.ghosts[1]!;
  for (let i = 0; i < 75; i += 1) step(INPUT_NONE);
  step(INPUT_FIRE);
  step(INPUT_NONE);
  for (let k = 0; k < 200 && sim.status === 'running'; k += 1) {
    if (feral().stunTicks > 0) break;
    step(INPUT_NONE);
  }
  // Onto its head, beside U.
  for (let k = 0; k < 100 && sim.status === 'running'; k += 1) {
    const dx = feral().x - sim.player.x;
    if (
      sim.player.onGround &&
      Math.abs(dx) < 3 &&
      sim.player.y < feral().y - 30
    ) {
      break;
    }
    const dir = dx > 2 ? INPUT_RIGHT : dx < -2 ? INPUT_LEFT : INPUT_NONE;
    step(dir | (Math.abs(dx) < 40 && sim.player.onGround ? INPUT_JUMP : 0));
  }
  // Straight up, drift onto U, walk into the portal.
  for (let i = 0; i < 14 && sim.status === 'running'; i += 1) step(INPUT_JUMP);
  for (let i = 0; i < 50 && sim.status === 'running'; i += 1) {
    step(INPUT_LEFT | (i < 6 ? INPUT_JUMP : 0));
  }
  for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
    step(sim.player.onGround && sim.player.x < 2562 ? INPUT_RIGHT : INPUT_NONE);
  }
  return verifyRun(level, sol.ghostRuns, inputs).escaped;
};

void describe('Daily 35 · Static Bloom', () => {
  void it('wears all four strains on two echoes, two each', () => {
    const { sol, sim, trail, at } = strainTrail(DAILY_035, DAILY_035_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(sim.status, 'escaped');
    assert.equal(sol.ticks, 1378);
    // Echo 1: the step, woken by Λ1, mirrored by the mote, home on PA.
    // Echo 2: the metronome, woken by ΛB, the feral on HP.
    assert.deepEqual(trail, [
      ['stall', 'none', 'mirror'],
      ['loop', 'none', 'feral'],
    ]);
    assert.equal(at['clone-fractured:0:stall'], 240);
    assert.equal(at['clone-fractured:0:mirror'], 463);
    assert.ok(at['switch-on:pa']! > 463);
    assert.equal(at['clone-fractured:1:loop'], 557);
    assert.ok(at['switch-on:hp']! > at['clone-fractured:1:feral']!);
    assert.equal(sim.events.includes('level-escaped'), true);
    const [one, two] = sim.ghosts;
    assert.equal(one!.strain, 'mirror');
    assert.ok(one!.x < 80, 'echo 1 stands on PA');
    assert.equal(two!.strain, 'feral');
    assert.ok(two!.y > 400, 'the feral is treed on the lower floor');
  });

  void it('keys each plate to its strain: on plain plates each was skippable', () => {
    // PA: echo 1 records walking straight home; you let the feral drop into
    // the lower hall before heading for U, so it never turns on echo 1.
    const cleanHome: Part = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 514 },
            { kind: 'waitUntil', tick: 233 },
            { kind: 'jump' },
            hold(-1, 700),
          ],
        },
        METRONOME!,
      ],
      finalPlayer: [
        ...DAILY_035_SOLUTION.finalPlayer.slice(0, -2),
        { kind: 'waitForClone', clone: 1, strain: 'feral' },
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 2580, maxTicks: 400 },
        { kind: 'wait', ticks: 800 },
      ],
    };
    assert.equal(verified(DAILY_035, cleanHome), false);
    assert.equal(verified(plainPlate(DAILY_035, 'pa'), cleanHome), true);

    // PB: a clean echo 2 steps onto PB as you jump the lock, then walks
    // into FC and goes feral. No Loop, no ΛB.
    const stepOn: Part = {
      clones: [
        STEP!,
        {
          actions: [
            ...echoUp,
            { kind: 'runTo', x: 1200 },
            { kind: 'waitUntil', tick: 690 },
            { kind: 'runTo', x: 1150 },
            { kind: 'wait', ticks: 40 },
            { kind: 'runTo', x: 1058 },
            { kind: 'wait', ticks: 90 },
          ],
        },
      ],
      finalPlayer: [
        ...runnerUp,
        { kind: 'runTo', x: 660 },
        { kind: 'waitForClone', clone: 0, strain: 'none' },
        { kind: 'runTo', x: 1250 },
        { kind: 'waitUntil', tick: 660 },
        { kind: 'runTo', x: 1290 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'runTo', x: 2580, maxTicks: 400 },
        { kind: 'wait', ticks: 800 },
      ],
    };
    assert.equal(verified(DAILY_035, stepOn), false);
    assert.equal(verified(plainPlate(DAILY_035, 'pb'), stepOn), true);

    // HP: woken by ΛB, echo 2 plays a recorded walk down the hole to HP.
    const walkToHp: Part = {
      clones: [
        STEP!,
        {
          actions: [
            ...METRONOME!.actions.slice(0, -2),
            { kind: 'runTo', x: 1290 },
            hold(1, 120),
            { kind: 'runTo', x: 2580, maxTicks: 600 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: DAILY_035_SOLUTION.finalPlayer,
    };
    assert.equal(verified(DAILY_035, walkToHp), false);
    assert.equal(verified(plainPlate(DAILY_035, 'hp'), walkToHp), true);
  });

  void it('keeps U out of reach from the lower hall', () => {
    // Standing on a stunned feral beside U and jumping up: at the doc's
    // perch (130 px) it skipped the loop, the mirror, the lock and GC.
    assert.equal(rideFeral(docPerch(DAILY_035)), true);
    assert.equal(rideFeral(DAILY_035), false);
    // Nothing else stands in the lower hall: no crate C.
    assert.deepEqual(DAILY_035.crates, []);
  });

  void it('drops the feral through the hole, under the beam', () => {
    const { trail } = strainTrail(DAILY_035, DAILY_035_SOLUTION);
    assert.equal(trail[1]!.at(-1), 'feral');
    // Over a 160 px hole (beam at 1440) it hops across into LB's line.
    const narrow: LevelDef = {
      ...DAILY_035,
      platforms: DAILY_035.platforms.map((p) =>
        p.id === 'sb-balcony-e' ? { ...p, x: 1460, width: 1060 } : p
      ),
      lasers: DAILY_035.lasers.map((l) => ({ ...l, x1: 1440, x2: 1440 })),
    };
    const hop = strainTrail(narrow, DAILY_035_SOLUTION);
    assert.equal(hop.sol.escaped, false);
    assert.ok(hop.at['clone-shorted:1:lb'] !== undefined);
  });

  void it('runs on the bloom: freeze inside one, wake late in one', () => {
    // Woken early in an open bloom, echo 1 freezes again and never goes home.
    const early = strainTrail(DAILY_035, {
      clones: DAILY_035_SOLUTION.clones,
      finalPlayer: [
        { kind: 'runTo', x: 440 },
        { kind: 'waitUntil', tick: 250 },
        { kind: 'jumpTo', x: 514 },
        { kind: 'jumpTo', x: 625 },
        ...DAILY_035_SOLUTION.finalPlayer.slice(4),
      ],
    });
    assert.equal(early.sol.escaped, false);
    assert.deepEqual(early.trail[0], ['stall', 'none', 'stall']);
    // Waiting at the wall's foot while the bloom is shut, echo 1 meets the
    // mote and turns Mirror before it can freeze: no step.
    const late = strainTrail(DAILY_035, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 546 },
            { kind: 'waitUntil', tick: 233 },
            { kind: 'jump' },
            hold(1, 700),
          ],
        },
        METRONOME!,
      ],
      finalPlayer: DAILY_035_SOLUTION.finalPlayer,
    });
    assert.equal(late.sol.escaped, false);
    assert.deepEqual(late.trail[0], ['mirror']);
  });

  void it('walks the lock in one beat: no ledge between GB and the hole', () => {
    // Through GB before the loop runs, then stop on the lip: you fall.
    const sol = solveLevelWithScript(DAILY_035, {
      clones: DAILY_035_SOLUTION.clones,
      finalPlayer: [
        ...runnerUp,
        { kind: 'runTo', x: 1305 },
        { kind: 'wait', ticks: 120 },
      ],
    });
    const sim = createInitialSimulation(DAILY_035, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.ok(sim.player.y > 360, 'down in the lower hall');
    // FL ends short of PB's reach: no Loop stands still on PB.
    const fl = DAILY_035.riftFields!.find((f) => f.id === 'fl')!;
    const pb = DAILY_035.switches.find((s) => s.id === 'pb')!;
    assert.ok(fl.rect.x + fl.rect.w < pb.x - 10);
  });
});
