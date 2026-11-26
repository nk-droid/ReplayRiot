import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { coneLamp, type RiftZoneDef } from '../shared/corruption';
import {
  eclipseCycle,
  fixedLamp,
  isEclipseDark,
  nextEclipseFlip,
  type EclipseDef,
} from '../shared/eclipse';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  lampLit,
  skyStartTickInto,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

/** A stall field around the spawn (x 0–200), so an idle echo sits in it. */
const FIELD: RiftZoneDef = {
  id: 'f',
  rect: { x: 0, y: 250, w: 200, h: 170 },
  strain: 'stall',
  mode: 'static',
  nodeAt: { x: 100, y: 240 },
  nodeCoverable: false,
};

/** A lamp straight down over the spawn, always lit (in the light). */
const LAMP = coneLamp({
  id: 'L',
  x: 74,
  y: 100,
  halfWidthAtFloor: 80,
  floorY: FLOOR,
});

/** 480 / 180 like stage 135; `offset` shifts it (300 = dark from tick 0). */
const sky = (phaseOffset = 0): EclipseDef => ({
  period: 480,
  darkTicks: 180,
  phaseOffset,
});

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'eclipse-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1200,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1200, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1100,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  riftFields: [FIELD],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

/** Steps the runner, collecting `tick:event` (tick = after the step). */
const play = (
  sim: SimulationState,
  inputs: InputBitmask[],
  log: string[] = []
): string[] => {
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

const ticksOf = (log: string[], event: string): number[] =>
  log
    .filter((e) => e.split(':').slice(1).join(':') === event)
    .map((e) => Number(e.split(':')[0]));

const tickOf = (log: string[], event: string): number =>
  ticksOf(log, event)[0] ?? -1;

/** An echo that stands at the spawn (inside FIELD) for `ticks`. */
const idleEcho = (level: LevelDef, ticks = 700): GhostRun =>
  record(level, hold(INPUT_NONE, ticks));

void describe('eclipse cycle: the sky clock', () => {
  void it('is dark on (t + offset) % period >= period - darkTicks', () => {
    const level = { eclipse: sky() };
    assert.equal(isEclipseDark(level, 0), false);
    assert.equal(isEclipseDark(level, 299), false);
    assert.equal(isEclipseDark(level, 300), true);
    assert.equal(isEclipseDark(level, 479), true);
    assert.equal(isEclipseDark(level, 480), false);
    assert.equal(isEclipseDark(level, 780), true);
    assert.equal(isEclipseDark({ eclipse: sky(300) }, 0), true);
    assert.equal(isEclipseDark({ eclipse: sky(300) }, 180), false);
    assert.equal(isEclipseDark({}, 400), false);
    const t136 = { eclipse: { period: 600, darkTicks: 240 } };
    assert.equal(isEclipseDark(t136, 359), false);
    assert.equal(isEclipseDark(t136, 360), true);
    assert.equal(isEclipseDark(t136, 960), true);
  });

  void it('reports the phase for dials and the next flips for scripts', () => {
    const level = { eclipse: sky() };
    const a = eclipseCycle(level, 150);
    assert.ok(a);
    assert.equal(a.dark, false);
    assert.equal(a.ticksToChange, 150);
    assert.equal(a.phaseFrac, 0.5);
    const b = eclipseCycle(level, 390);
    assert.ok(b);
    assert.equal(b.dark, true);
    assert.equal(b.ticksToChange, 90);
    assert.equal(b.phaseFrac, 0.5);
    assert.equal(eclipseCycle({}, 10), null);
    assert.equal(nextEclipseFlip(level, 0, 'dark'), 300);
    assert.equal(nextEclipseFlip(level, 310, 'light'), 480);
    assert.equal(nextEclipseFlip(level, 500, 'dark'), 780);
  });

  void it('pushes eclipse-dark / eclipse-light on each phase change', () => {
    const level = room({ eclipse: sky(), riftFields: [] });
    const log = play(
      createInitialSimulation(level, []),
      hold(INPUT_NONE, 1000)
    );
    // Steps on ticks 300 / 480 / 780 (labelled one later).
    assert.deepEqual(ticksOf(log, 'eclipse-dark'), [301, 781]);
    assert.deepEqual(ticksOf(log, 'eclipse-light'), [481, 961]);
    const early = play(
      createInitialSimulation(room({ eclipse: sky(300) }), []),
      hold(INPUT_NONE, 5)
    );
    assert.deepEqual(ticksOf(early, 'eclipse-dark'), [1]);
  });
});

void describe('eclipse cycle: exposure counts double in the dark', () => {
  void it('fractures a dark-phase echo in 30 ticks, a light one in 60', () => {
    const light = room({ eclipse: sky() });
    const lightLog = play(
      createInitialSimulation(light, [idleEcho(light)]),
      hold(INPUT_NONE, 100)
    );
    assert.equal(tickOf(lightLog, 'clone-fractured:0:stall'), 60);
    const dark = room({ eclipse: sky(300) });
    const darkLog = play(
      createInitialSimulation(dark, [idleEcho(dark)]),
      hold(INPUT_NONE, 100)
    );
    assert.equal(tickOf(darkLog, 'rift-fracture:f:0'), 30);
    assert.equal(tickOf(darkLog, 'clone-fractured:0:stall'), 30);
  });

  void it('carries a light count into the dark, then gains 2 a tick', () => {
    // Dark from step 20: 20 light ticks (20), then 20 dark ticks (+40).
    const level = room({ eclipse: sky(280) });
    const sim = createInitialSimulation(level, [idleEcho(level)]);
    play(sim, hold(INPUT_NONE, 20));
    assert.equal(sim.corruption?.exposure[0], 20);
    play(sim, hold(INPUT_NONE, 1));
    assert.equal(sim.corruption?.exposure[0], 22);
    const log = play(sim, hold(INPUT_NONE, 40));
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), 40);
  });

  void it('shows the runner the same doubled preview ring', () => {
    const level = room({ eclipse: sky(300) });
    const sim = createInitialSimulation(level, []);
    play(sim, hold(INPUT_NONE, 10));
    assert.equal(sim.corruption?.runnerExposure, 20);
    const lightSim = createInitialSimulation(room({ eclipse: sky() }), []);
    play(lightSim, hold(INPUT_NONE, 10));
    assert.equal(lightSim.corruption?.runnerExposure, 10);
  });
});

void describe('eclipse cycle: lamps go out in the dark', () => {
  void it('turns every lamp off on dark ticks, switched ones too', () => {
    const plateLamp = coneLamp({
      id: 'P',
      x: 600,
      y: 100,
      halfWidthAtFloor: 60,
      floorY: FLOOR,
      switchId: 'S',
    });
    const level = room({
      eclipse: sky(),
      lamps: [LAMP, plateLamp],
      riftFields: [],
      switches: [
        {
          id: 'S',
          x: 40,
          y: FLOOR,
          width: 80,
          color: 'amber',
          label: 'S',
          wirePoints: [],
        },
      ],
    });
    const sim = createInitialSimulation(level, []);
    play(sim, hold(INPUT_NONE, 5));
    assert.equal(lampLit(sim, LAMP), true);
    assert.equal(lampLit(sim, plateLamp), true);
    play(sim, hold(INPUT_NONE, 300));
    assert.equal(sim.tick, 305);
    assert.equal(lampLit(sim, LAMP), false);
    assert.equal(lampLit(sim, plateLamp), false);
    play(sim, hold(INPUT_NONE, 180));
    assert.equal(lampLit(sim, LAMP), true);
    assert.equal(lampLit(sim, plateLamp), true);
  });

  void it('holds a stall through the dark; the light releases it in 30', () => {
    // Dark ticks 0–179: stalled at 30, out lamp; light on step 180.
    const level = room({ eclipse: sky(300), lamps: [LAMP] });
    const sim = createInitialSimulation(level, [idleEcho(level)]);
    const log = play(sim, hold(INPUT_NONE, 300));
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), 30);
    assert.equal(tickOf(log, 'eclipse-light'), 181);
    assert.equal(tickOf(log, 'clone-purified:0'), 210);
    // Its ring restarts at zero inside the lit field: 60 more light ticks.
    assert.deepEqual(ticksOf(log, 'clone-fractured:0:stall'), [30, 269]);
  });

  void it('purifies at once in the light (no eclipse change there)', () => {
    const level = room({ eclipse: sky(), lamps: [LAMP] });
    const log = play(
      createInitialSimulation(level, [idleEcho(level)]),
      hold(INPUT_NONE, 100)
    );
    assert.equal(tickOf(log, 'clone-fractured:0:stall'), 60);
    assert.equal(tickOf(log, 'clone-purified:0'), 90);
  });

  void it('builds a fixed angled lamp from the doc cone form', () => {
    const lamp = fixedLamp({
      id: 'A',
      x: 300,
      y: 100,
      deg: 125,
      halfAngleDeg: 35,
      lengthPx: 420,
    });
    assert.ok(lamp.arc);
    assert.equal(lamp.arc.fromDeg, 125);
    assert.equal(lamp.arc.toDeg, 125);
    // Down-left of (300, 100): purifies an echo stalled at the spawn.
    const level = room({ eclipse: sky(), lamps: [lamp] });
    const log = play(
      createInitialSimulation(level, [idleEcho(level)]),
      hold(INPUT_NONE, 100)
    );
    assert.equal(tickOf(log, 'clone-purified:0'), 90);
  });
});

void describe('eclipse cycle: dark-phase mid-air stalls and lamp release', () => {
  /** A pit x 400–760 with a cloud over the far half of a jump's arc. */
  const pitRoom = (): LevelDef =>
    room({
      eclipse: sky(),
      width: 1200,
      platforms: [
        { id: 'near', x: 0, y: FLOOR, width: 400, height: 120, style: 'stone' },
        {
          id: 'far',
          x: 760,
          y: FLOOR,
          width: 440,
          height: 120,
          style: 'stone',
        },
        { id: 'catch', x: 540, y: 530, width: 200, height: 10, style: 'stone' },
      ],
      riftFields: [
        {
          id: 'cloud',
          rect: { x: 460, y: 280, w: 160, h: 140 },
          strain: 'stall',
          mode: 'static',
          nodeAt: { x: 620, y: 280 },
          nodeCoverable: false,
        },
      ],
      lamps: [
        fixedLamp({
          id: 'L',
          x: 700,
          y: 120,
          deg: 125,
          halfAngleDeg: 35,
          lengthPx: 360,
        }),
      ],
    });

  /** Walk to the lip, wait for `jumpAt`, jump right held until the end. */
  const jumper = (level: LevelDef, jumpAt: number): GhostRun => {
    const walk = Math.ceil((400 - 2 - 60 - 28) / (235 / 60));
    const inputs = [
      ...hold(INPUT_RIGHT, walk),
      ...hold(INPUT_NONE, Math.max(0, jumpAt - walk)),
      ...hold(INPUT_RIGHT | INPUT_JUMP, 140),
    ];
    return record(level, inputs);
  };

  void it('stalls a dark jumper mid-arc; a light jumper falls through', () => {
    const level = pitRoom();
    const dark = createInitialSimulation(level, [jumper(level, 305)]);
    const log = play(dark, hold(INPUT_NONE, 360));
    const stallAt = tickOf(log, 'clone-fractured:0:stall');
    assert.ok(stallAt > 305 && stallAt < 360, `stall at ${stallAt}`);
    const g = dark.ghosts[0];
    assert.ok(g?.alive && g.strain === 'stall');
    assert.ok(g.y + ACTOR_HEIGHT < FLOOR, 'stalled above the pit floor line');
    const light = createInitialSimulation(level, [jumper(level, 100)]);
    const lightLog = play(light, hold(INPUT_NONE, 300));
    assert.equal(tickOf(lightLog, 'clone-fractured:0:stall'), -1);
  });

  void it('stays a step through the dark and drops when the lamp frees it', () => {
    const level = pitRoom();
    const sim = createInitialSimulation(level, [jumper(level, 305)]);
    const log = play(sim, hold(INPUT_NONE, 700));
    assert.equal(tickOf(log, 'clone-purified:0'), 510);
    const g = sim.ghosts[0];
    assert.ok(g?.alive, 'it lands on the catch shelf alive');
    assert.equal(g.y + ACTOR_HEIGHT, 530);
  });

  void it('a dark stall is a step; the server replay escapes over it', () => {
    const level = pitRoom();
    const sol = solveLevelWithScript(level, {
      clones: [
        {
          roleLabel: 'dark jumper',
          actions: [
            { kind: 'runTo', x: 398, maxTicks: 400 },
            { kind: 'waitUntil', tick: 305 },
            { kind: 'jumpTo', x: 660, holdJumpTicks: 30, maxTicks: 140 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 398, maxTicks: 400 },
        { kind: 'waitUntil', tick: 360 },
        { kind: 'jumpTo', x: 576 },
        { kind: 'jumpTo', x: 820 },
        { kind: 'runTo', x: 1134 },
      ],
    });
    assert.equal(sol.escaped, true, sol.failReason);
    const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    assert.equal(v.ticks, sol.ticks);
    // Without the echo there is no step over the pit.
    assert.equal(verifyRun(level, [], sol.winningInputs).escaped, false);
  });
});

void describe('eclipse cycle: daily 88, a sky beacons don’t reset', () => {
  /** Two segments: walk to the beacon at x 300, then on to the exit. */
  const beacons = (eclipse: EclipseDef, requiresLight = false): LevelDef =>
    room({
      eclipse,
      riftFields: [],
      segments: [
        {
          id: 'a',
          spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
          maxClones: 0,
          beacon: { x: 300, y: FLOOR },
          ...(requiresLight ? { requiresLight } : {}),
        },
        { id: 'b', spawn: { x: 286, y: FLOOR - ACTOR_HEIGHT }, maxClones: 0 },
      ],
    });

  void it('starts each segment’s sky where the last one ended', () => {
    const level = beacons({ ...sky(), persistAcrossBeacons: true });
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [],
      segments: [
        { clones: [], finalPlayer: [{ kind: 'runTo', x: 300 }] },
        {
          clones: [],
          finalPlayer: [
            { kind: 'waitUntil', tick: 400 },
            { kind: 'runTo', x: 1134, maxTicks: 400 },
          ],
        },
      ],
    });
    assert.equal(sol.escaped, true, sol.failReason);
    const parts = sol.segments ?? [];
    const first = verifyRun(level, [], parts[0]!.winningInputs, {
      segment: 0,
    });
    assert.equal(skyStartTickInto(level, parts, 1), first.ticks);
    const log = play(
      createInitialSimulation(level, [], 'hooded-runner', {
        segment: 1,
        skyStartTick: first.ticks,
      }),
      parts[1]!.winningInputs
    );
    // Dark from chamber tick 300: segment tick 300 − its start.
    assert.equal(tickOf(log, 'eclipse-dark'), 300 - first.ticks + 1);
    assert.equal(verifySegmentedRun(level, parts).escaped, true);
    // Without the flag each segment's sky starts over, as before.
    const reset = beacons(sky());
    assert.equal(skyStartTickInto(reset, parts, 1), 0);
    const plain = play(
      createInitialSimulation(reset, [], 'hooded-runner', {
        segment: 1,
        skyStartTick: first.ticks,
      }),
      parts[1]!.winningInputs
    );
    assert.equal(tickOf(plain, 'eclipse-dark'), 301);
  });

  void it('keeps a requiresLight beacon dormant until the light', () => {
    // Dark for chamber ticks 0–179: you reach the beacon at night.
    const lit = (level: LevelDef): number =>
      tickOf(
        play(createInitialSimulation(level, [], 'hooded-runner'), [
          ...hold(INPUT_RIGHT, 60),
          ...hold(INPUT_NONE, 300),
        ]),
        'beacon-lit:0'
      );
    assert.equal(lit(beacons(sky(300), true)), 181);
    const early = lit(beacons(sky(300)));
    assert.ok(early > 0 && early < 180, `${early}`);
  });
});
