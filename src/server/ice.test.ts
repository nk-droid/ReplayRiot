import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { nextArrowKind } from '../shared/anchorArrow';
import {
  ICE_ACCEL_TICK,
  KNOCK_PX,
  iceFloor,
  iceStopDistance,
  shrineTaken,
} from '../shared/ice';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { STAGE_111, STAGE_111_SOLUTION } from '../shared/chambers/stage111';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  MOVE_SPEED,
  buildGhostRunFromState,
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  verifyRun,
  type BowState,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const stone = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: FLOOR,
  width,
  height: 540 - FLOOR,
  style: 'stone',
});

/** Stone 0–200, ice 200–1400, stone 1400–1600 (and walls past both ends). */
const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'ice-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1600,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    stone('s-west', 0, 200),
    iceFloor('ice', 200, FLOOR, 1200),
    stone('s-east', 1400, 200),
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 5000,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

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

const has = (log: string[], prefix: string): boolean =>
  log.some((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix));

const crate = (sim: SimulationState, id: string) => {
  const c = sim.crates.find((k) => k.id === id);
  assert.ok(c, `crate ${id}`);
  return c;
};

/** Spawns the runner standing at x (left edge) on the floor. */
const at = (level: LevelDef, x: number): LevelDef => ({
  ...level,
  spawn: { x, y: FLOOR - ACTOR_HEIGHT },
});

void describe('Ice floors (stage 111)', () => {
  void it('accelerates 5 px/s a tick: full speed after 47 ticks on ice', () => {
    const sim = createInitialSimulation(at(room(), 400), []);
    play(sim, hold(INPUT_NONE, 2));
    assert.equal(sim.player.iceVx, 0);
    play(sim, [INPUT_RIGHT]);
    assert.equal(sim.player.vx, ICE_ACCEL_TICK);
    play(sim, hold(INPUT_RIGHT, 45));
    assert.ok(sim.player.vx < MOVE_SPEED);
    play(sim, [INPUT_RIGHT]);
    assert.equal(sim.player.vx, MOVE_SPEED);
  });

  void it('slides ≈ 90 px when you let go at full speed, and keeps it on stone→ice', () => {
    // Run on stone onto the ice: you keep your speed.
    const sim = createInitialSimulation(room(), []);
    play(sim, hold(INPUT_RIGHT, 60));
    assert.equal(sim.player.groundId, 'ice');
    assert.equal(sim.player.iceVx, MOVE_SPEED);
    const x0 = sim.player.x;
    let ticks = 0;
    while (Math.abs(sim.player.vx) > 0 && ticks < 200) {
      play(sim, [INPUT_NONE]);
      ticks += 1;
    }
    const slide = sim.player.x - x0;
    assert.equal(ticks, 47);
    assert.ok(slide >= 88 && slide <= 100, `slide ${slide}`);
    assert.ok(Math.abs(slide - iceStopDistance(MOVE_SPEED)) < 0.01);
  });

  void it('a jump keeps the slide; landing on stone ends ice mode', () => {
    const sim = createInitialSimulation(at(room(), 900), []);
    play(sim, hold(INPUT_RIGHT, 50));
    assert.equal(sim.player.iceVx, MOVE_SPEED);
    // Jump and let go: in the air the speed still changes only 5 px/s a tick.
    play(sim, [INPUT_JUMP]);
    play(sim, hold(INPUT_JUMP, 4));
    assert.ok(!sim.player.onGround);
    assert.equal(sim.player.vx, MOVE_SPEED - 5 * ICE_ACCEL_TICK);
    play(sim, hold(INPUT_RIGHT | INPUT_JUMP, 10));
    play(sim, hold(INPUT_RIGHT, 100));
    assert.equal(sim.player.groundId, 's-east');
    assert.equal(sim.player.iceVx, undefined);
    // On stone you stop at once.
    play(sim, [INPUT_NONE]);
    assert.equal(sim.player.vx, 0);
  });

  void it('a wall stops you dead', () => {
    const wall: PlatformDef = {
      id: 'wall',
      x: 700,
      y: 300,
      width: 40,
      height: 120,
      style: 'stone',
    };
    const lvl = at(room({ platforms: [...room().platforms, wall] }), 400);
    const sim = createInitialSimulation(lvl, []);
    play(sim, hold(INPUT_RIGHT, 120));
    assert.equal(sim.player.x, 700 - ACTOR_WIDTH);
    assert.equal(sim.player.iceVx, 0);
    // Reversing starts from rest, not from a stored full speed.
    play(sim, [INPUT_LEFT]);
    assert.equal(sim.player.vx, -ICE_ACCEL_TICK);
  });

  void it('echoes slide exactly as you did (recording = replay)', () => {
    const lvl = at(room(), 400);
    const inputs = [
      ...hold(INPUT_RIGHT, 30),
      ...hold(INPUT_NONE, 20),
      ...hold(INPUT_LEFT, 10),
    ];
    const rec = createInitialSimulation(lvl, []);
    play(rec, inputs);
    const run: GhostRun = buildGhostRunFromState(rec, 'test', 1);
    const sim = createInitialSimulation(lvl, [run]);
    play(sim, hold(INPUT_NONE, inputs.length));
    assert.equal(sim.ghosts[0]!.x, rec.player.x);
    assert.equal(sim.ghosts[0]!.iceVx, rec.player.iceVx);
  });
});

void describe('Ice blocks and curling (stage 111)', () => {
  const blocks = (extra: Partial<LevelDef> = {}): LevelDef =>
    room({
      iceBlocks: [
        { id: 'b1', x: 800, y: FLOOR - 40 },
        { id: 'b2', x: 840, y: FLOOR - 40 },
      ],
      ...extra,
    });

  void it('ice blocks are Light crates that weigh a plate', () => {
    const plate = {
      id: 'p',
      x: 800,
      y: FLOOR,
      width: 40,
      color: 'amber' as const,
      label: '',
      wirePoints: [],
    };
    const sim = createInitialSimulation(blocks({ switches: [plate] }), []);
    play(sim, [INPUT_NONE]);
    assert.equal(sim.crates.length, 2);
    assert.equal(sim.activeSwitches.p, true);
  });

  void it('a pushed block leaves at your speed and slides until a wall', () => {
    const lvl = room({
      iceBlocks: [{ id: 'b', x: 500, y: FLOOR - 40 }],
      platforms: [
        ...room().platforms,
        { id: 'w', x: 1000, y: 300, width: 40, height: 120, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(at(lvl, 300), []);
    const log = play(sim, hold(INPUT_RIGHT, 60));
    const b = crate(sim, 'b');
    assert.ok(has(log, 'ice-curl') === false);
    assert.ok((b.slideVx ?? 0) > 100, `speed ${b.slideVx}`);
    // Let go: you slow down, the block doesn't.
    play(sim, hold(INPUT_NONE, 150));
    assert.equal(b.x, 1000 - 40);
    assert.equal(b.slideVx, 0);
    assert.ok(sim.player.x < 900);
  });

  void it('a loose block stops when it reaches stone', () => {
    const lvl = room({ iceBlocks: [{ id: 'b', x: 1200, y: FLOOR - 40 }] });
    const sim = createInitialSimulation(at(lvl, 1000), []);
    play(sim, hold(INPUT_RIGHT, 50));
    play(sim, hold(INPUT_NONE, 40));
    const b = crate(sim, 'b');
    // Its leading edge rests on the stone at x 1400 within one tick's slide.
    assert.ok(b.x + 40 > 1400 && b.x + 40 < 1410, `x ${b.x}`);
    assert.equal(b.slideVx, undefined);
  });

  void it('curling: the pushed block stops dead, the struck one slides on', () => {
    const sim = createInitialSimulation(at(blocks(), 1000), []);
    // You reach B2 on tick 31 and let go.
    const log = play(sim, hold(INPUT_LEFT, 31));
    assert.ok(has(log, 'ice-curl:b2:b1'));
    play(sim, hold(INPUT_NONE, 5));
    const b1 = crate(sim, 'b1');
    const b2 = crate(sim, 'b2');
    assert.ok(Math.abs(b2.x - 840) < 4, `b2 ${b2.x}`);
    assert.ok((b1.slideVx ?? 0) < -100, `b1 speed ${b1.slideVx}`);
    // B1 slides on all the way to the stone at x 200.
    play(sim, hold(INPUT_NONE, 240));
    assert.ok(b1.x < 200 && b1.x > 190, `b1 ${b1.x}`);
  });

  void it('a faster block catching a slower one: they swap speeds', () => {
    const sim = createInitialSimulation(at(room(), 60), []);
    sim.crates.push(
      { id: 'a', x: 600, y: FLOOR - 40, vy: 0, size: 40, slideVx: 120 },
      { id: 'b', x: 700, y: FLOOR - 40, vy: 0, size: 40, slideVx: 60 }
    );
    const log = play(sim, hold(INPUT_NONE, 120));
    assert.ok(has(log, 'ice-curl:a:b'));
    assert.equal(crate(sim, 'a').slideVx, 60);
    assert.equal(crate(sim, 'b').slideVx, 120);
  });

  void it('a tug in its direction sets it sliding; a pull against it stops it', () => {
    const sim = createInitialSimulation(at(room(), 60), []);
    sim.crates.push({ id: 'c', x: 600, y: FLOOR - 40, vy: 0, size: 40 });
    play(sim, hold(INPUT_NONE, 2));
    const c = crate(sim, 'c');
    assert.equal(c.slideVx, 0);
    // Something (a reel) moves it 6 px between ticks: 360 px/s.
    c.x += 6;
    play(sim, [INPUT_NONE]);
    assert.equal(c.slideVx, 360);
    play(sim, hold(INPUT_NONE, 10));
    assert.ok(Math.abs(c.x - (606 + 11 * 6)) < 0.01, `x ${c.x}`);
    // A taut link pulls it back: it stops dead.
    c.x -= 3;
    play(sim, [INPUT_NONE]);
    assert.equal(c.slideVx, 0);
  });
});

void describe('The Heavy Arrow (stage 111)', () => {
  const bow = (
    nocked: BowState['nocked'],
    heavy: number,
    anchor = 0
  ): BowState => ({
    stun: 3,
    resonance: 1,
    anchor,
    heavy,
    nocked,
    heldTicks: 0,
    cooldown: 0,
    prevFire: false,
    prevSwap: false,
  });

  /** SWAP `swaps` times (to Heavy), then a level shot. */
  const heavyShot = (swaps: number): InputBitmask[] => [
    ...Array.from({ length: swaps }, () => [INPUT_SWAP, INPUT_NONE]).flat(),
    INPUT_FIRE,
    INPUT_NONE,
  ];

  void it('SWAP cycles Stun → Resonance → Anchor → Heavy through what you hold', () => {
    assert.equal(nextArrowKind(bow('anchor', 2, 2)), 'heavy');
    assert.equal(nextArrowKind(bow('heavy', 2, 2)), 'stun');
    assert.equal(nextArrowKind(bow('resonance', 2)), 'heavy');
    assert.equal(nextArrowKind(bow('resonance', 0)), 'stun');
  });

  void it('shatters an ice block and frees its gold; a Stun Arrow passes it', () => {
    const lvl = at(
      room({
        quiver: { stun: 2, resonance: 1, anchor: 0, heavy: 2 },
        iceBlocks: [
          { id: 'g', x: 600, y: FLOOR - 40, contains: 'goldFragment' },
        ],
        goldFragment: { x: 620, y: 396, insideCrateId: 'g' },
      }),
      400
    );
    const sim = createInitialSimulation(lvl, []);
    // A Stun Arrow flies through (bow arrows never hit crates).
    let log = play(sim, [INPUT_FIRE, INPUT_NONE, ...hold(INPUT_NONE, 40)]);
    assert.ok(!has(log, 'ice-block-shattered'));
    log = play(sim, [...heavyShot(2), ...hold(INPUT_NONE, 30)]);
    assert.ok(has(log, 'shot-fired:-1:heavy'));
    assert.ok(has(log, 'ice-block-shattered:g'));
    assert.equal(sim.crates.length, 0);
    assert.deepEqual(sim.goldFragmentPosition, { x: 620, y: 396 });
    assert.equal(sim.player.bow?.heavy, 1);
    // Spent: no Heavy pickup.
    assert.ok(sim.pickups.every((pk) => pk.kind !== 'heavy'));
    play(sim, hold(INPUT_RIGHT, 100));
    assert.equal(sim.goldFragmentCollected, true);
  });

  void it('breaks a cracked ice wall, a breakable wall and a glass pane', () => {
    const lvl = at(
      room({
        quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 3 },
        iceWalls: [{ id: 'iw', x: 600, y: 300, width: 25, height: 120 }],
      }),
      400
    );
    const sim = createInitialSimulation(lvl, []);
    // The wall is solid stone until then.
    play(sim, hold(INPUT_RIGHT, 80));
    assert.equal(sim.player.x, 600 - ACTOR_WIDTH);
    const log = play(sim, [...heavyShot(1), ...hold(INPUT_NONE, 10)]);
    assert.ok(has(log, 'ice-wall-broken:iw'));
    play(sim, hold(INPUT_RIGHT, 30));
    assert.ok(sim.player.x > 600);

    const wallLvl = at(
      room({
        quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 },
        breakables: [{ id: 'bw', x: 600, y: 300, w: 40, h: 120 }],
      }),
      400
    );
    const w = createInitialSimulation(wallLvl, []);
    const wlog = play(w, [...heavyShot(1), ...hold(INPUT_NONE, 20)]);
    assert.ok(has(wlog, 'wall-broken:bw'));

    const pane: PlatformDef = {
      id: 'pane',
      x: 600,
      y: 300,
      width: 20,
      height: 120,
      style: 'glass',
    };
    const glassLvl = at(
      room({
        platforms: [...room().platforms, pane],
        quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 },
      }),
      400
    );
    const g = createInitialSimulation(glassLvl, []);
    const glog = play(g, [...heavyShot(1), ...hold(INPUT_NONE, 20)]);
    assert.ok(has(glog, 'glass-break:pane'));
    assert.equal(g.glass.pane?.phase, 'broken');
  });

  void it('knocks a tick mite back 80 px off ice, and on ice into a pit', () => {
    const stoneRoom = room({
      platforms: [stone('all', 0, 1600)],
      quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 },
      mites: [{ id: 'm', x: 600, y: FLOOR, dir: 1 }],
    });
    const sim = createInitialSimulation(at(stoneRoom, 300), []);
    const log = play(sim, heavyShot(1));
    while (!has(log, 'heavy-knock:mite:m') && sim.tick < 120) {
      play(sim, [INPUT_NONE], log);
    }
    assert.ok(has(log, 'heavy-knock:mite:m'));
    const m = sim.mites[0]!;
    const x0 = m.x;
    play(sim, hold(INPUT_NONE, 30));
    // 80 px of knock plus its own walking (1.5 px a tick).
    const walked = 30 * 1.5;
    assert.ok(Math.abs(m.x - x0 - KNOCK_PX - walked) < 8, `moved ${m.x - x0}`);
    assert.equal(sim.pickups.length, 1);

    // On ice it keeps going, over the edge into the pit.
    const pitRoom = room({
      platforms: [stone('s', 0, 200), iceFloor('ice', 200, FLOOR, 500)],
      quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 },
      mites: [{ id: 'm', x: 500, y: FLOOR, dir: -1 }],
    });
    const p = createInitialSimulation(at(pitRoom, 100), []);
    play(p, [...heavyShot(1), ...hold(INPUT_NONE, 160)]);
    assert.ok(p.mites.length === 0 || p.mites[0]!.y > FLOOR + 40);
  });

  void it('throws a feral echo; ice mode keeps it sliding', () => {
    const lvl = at(
      room({ quiver: { stun: 0, resonance: 0, anchor: 0, heavy: 1 } }),
      400
    );
    // An echo that walks to x ≈ 600 and waits there.
    const rec = createInitialSimulation(at(lvl, 600), []);
    play(rec, hold(INPUT_NONE, 200));
    const run = buildGhostRunFromState(rec, 'test', 1);
    const sim = createInitialSimulation(lvl, [run]);
    play(sim, hold(INPUT_NONE, 2));
    const ghost = sim.ghosts[0]!;
    ghost.strain = 'feral';
    const x0 = ghost.x;
    const log = play(sim, [...heavyShot(1), ...hold(INPUT_NONE, 30)]);
    assert.ok(has(log, 'heavy-knock:actor:0'));
    // Thrown east 80 px, then it slides on, braking only 5 px/s a tick.
    assert.ok(ghost.x - x0 > KNOCK_PX, `moved ${ghost.x - x0}`);
  });
});

void describe('Altar, gate and waypoints (stage 111)', () => {
  void it('the altar fills each actor once; echoes take it as recorded', () => {
    const lvl = at(
      room({
        quiver: { stun: 1, resonance: 0, anchor: 0, heavy: 0 },
        arrowShrines: [{ id: 'alt', x: 600, y: FLOOR, grants: { heavy: 2 } }],
      }),
      400
    );
    const inputs = hold(INPUT_RIGHT, 50);
    const rec = createInitialSimulation(lvl, []);
    assert.equal(rec.player.bow?.heavy, 0);
    const log = play(rec, inputs);
    assert.ok(has(log, 'shrine-granted:alt:-1'));
    assert.equal(rec.player.bow?.heavy, 2);
    assert.ok(shrineTaken(rec, 'alt', -1));
    const run = buildGhostRunFromState(rec, 'test', 1);
    const sim = createInitialSimulation(lvl, [run]);
    const log2 = play(sim, inputs);
    assert.ok(has(log2, 'shrine-granted:alt:0'));
    assert.ok(has(log2, 'shrine-granted:alt:-1'));
    assert.equal(sim.ghosts[0]!.bow?.heavy, 2);
  });

  void it('a door on several switches opens only while all are on', () => {
    const door: PlatformDef = {
      id: 'g',
      x: 0,
      y: 0,
      width: 20,
      height: 100,
      style: 'bridge',
      controlledBySwitchId: 'a',
      controlledBySwitchIds: ['a', 'b'],
      behavior: 'retract',
    };
    assert.equal(isPlatformSolid(door, { a: true }), true);
    assert.equal(isPlatformSolid(door, { b: true }), true);
    assert.equal(isPlatformSolid(door, { a: true, b: true }), false);
  });

  void it('slideTo lets go in time to stop on its mark', () => {
    const script: WaypointAction[] = [{ kind: 'slideTo', x: 900 }];
    const sol = solveLevelWithScript(at(room(), 400), {
      clones: [],
      finalPlayer: script,
    });
    const sim = createInitialSimulation(at(room(), 400), []);
    play(sim, sol.winningInputs);
    assert.ok(Math.abs(sim.player.x + ACTOR_WIDTH / 2 - 900) <= 3);
    assert.equal(sim.player.vx, 0);
  });
});

void describe('Stage 111 · Black Ice', () => {
  const lvl = STAGE_111;

  void it('the scripted solution escapes and verifies; the echo is needed', () => {
    const sol = solveLevelWithScript(lvl, STAGE_111_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(lvl, sol.ghostRuns, sol.winningInputs).escaped);
    assert.ok(!verifyRun(lvl, [], sol.winningInputs).escaped);
  });

  const TO_SHRINE: WaypointAction[] = [
    { kind: 'walk', dir: 1, ticks: 119 },
    { kind: 'jumpTo', x: 760 },
    { kind: 'runTo', x: 820 },
    { kind: 'jumpTo', x: 912 },
  ];
  const TO_HALL: WaypointAction[] = [
    { kind: 'jumpTo', x: 975 },
    { kind: 'jumpTo', x: 1030 },
    { kind: 'runTo', x: 1440 },
  ];

  void it('alone, the runner holds pA but cannot pass G', () => {
    const sol = solveLevelWithScript(lvl, {
      clones: [],
      finalPlayer: [
        ...TO_SHRINE,
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        ...TO_HALL,
        { kind: 'runTo', x: 1300, maxTicks: 42 },
        { kind: 'waitForSwitch', switchId: 'pB', maxTicks: 200 },
        { kind: 'slideTo', x: 1720 },
        { kind: 'runTo', x: 1870, maxTicks: 200 },
      ],
    });
    assert.equal(sol.escaped, false);
  });

  void it('a block tugged onto pA does not hold it (no echo-free route)', () => {
    const sol = solveLevelWithScript(lvl, {
      clones: [],
      finalPlayer: [
        ...TO_SHRINE,
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'heavy' },
        ...TO_HALL,
        { kind: 'runTo', x: 1300, maxTicks: 42 },
        { kind: 'slideTo', x: 1600 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 60 },
        { kind: 'slideTo', x: 1745 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 8 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 1870, maxTicks: 200 },
      ],
    });
    assert.equal(sol.escaped, false);
    const sim = createInitialSimulation(lvl, []);
    play(sim, sol.winningInputs);
    // The tug did put B2 on the plate's span.
    const b2 = crate(sim, 'b2');
    assert.ok(b2.x + 20 >= 1692 && b2.x + 20 <= 1748, `b2 ${b2.x}`);
    assert.equal(sim.activeSwitches.pA, false);
  });

  void it('gold: hop the blocks, shatter GB, then the two-push line', () => {
    const echo = STAGE_111_SOLUTION.clones[0]!.actions;
    const sol = solveLevelWithScript(lvl, {
      clones: [{ actions: echo }],
      finalPlayer: [
        ...TO_SHRINE,
        ...TO_HALL,
        { kind: 'runTo', x: 1402, maxTicks: 120 },
        { kind: 'jumpTo', x: 1295, maxTicks: 90 },
        { kind: 'runTo', x: 1250, maxTicks: 60 },
        { kind: 'fire', arrow: 'heavy' },
        { kind: 'slideTo', x: 1020 },
        { kind: 'runTo', x: 1236, maxTicks: 120 },
        { kind: 'jumpTo', x: 1345, maxTicks: 90 },
        { kind: 'runTo', x: 1385, maxTicks: 60 },
        { kind: 'slideTo', x: 1400 },
        { kind: 'runTo', x: 1300, maxTicks: 200 },
        { kind: 'waitForSwitch', switchId: 'pB', maxTicks: 200 },
        { kind: 'runTo', x: 1870, maxTicks: 300 },
      ],
    });
    assert.ok(sol.escaped, sol.failReason);
    const sim = createInitialSimulation(lvl, sol.ghostRuns);
    play(sim, sol.winningInputs);
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.goldFragmentCollected, true);
    assert.ok(verifyRun(lvl, sol.ghostRuns, sol.winningInputs).escaped);
  });

  void it('the main path leaves the gold frozen in GB', () => {
    const sol = solveLevelWithScript(lvl, STAGE_111_SOLUTION);
    const sim = createInitialSimulation(lvl, sol.ghostRuns);
    play(sim, sol.winningInputs);
    assert.equal(sim.goldFragmentCollected ?? false, false);
    assert.ok(sim.crates.some((c) => c.id === 'gb'));
  });
});
