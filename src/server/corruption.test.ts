import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_059, STAGE_059_SOLUTION } from '../shared/chambers/stage059';
import { STAGE_060, STAGE_060_SOLUTION } from '../shared/chambers/stage060';
import {
  RIFT_EXPOSURE_TICKS,
  coneLamp,
  type RiftZoneDef,
} from '../shared/corruption';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  LAMP_PURIFY_TICKS,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

/** A static stall field over the floor, x 400–600 (tall enough for a jump). */
const FIELD: RiftZoneDef = {
  id: 'f',
  rect: { x: 400, y: 250, w: 200, h: 170 },
  strain: 'stall',
  mode: 'static',
  nodeAt: { x: 620, y: 416 },
};

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'corruption-test',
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

/** Records a run with `inputs` (older runs replaying) as the next echo. */
const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

/** Steps the runner's inputs, collecting `tick:event` strings. */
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

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.split(':').slice(1).join(':') === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** A field a walk takes longer than a second to cross (x 400–800). */
const WIDE: RiftZoneDef = {
  ...FIELD,
  rect: { x: 400, y: 250, w: 400, h: 170 },
};

/** Ticks for an echo walking right from the spawn until its centre is at x. */
const walkTo = (x: number): number => Math.ceil((x - 74) / (235 / 60));

void describe('rift fields: exposure ring', () => {
  void it('fractures an echo whose centre stays inside for 60 ticks', () => {
    const level = room();
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 120),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    let entered = -1;
    const log: string[] = [];
    for (let t = 0; t < 200; t += 1) {
      play(sim, [INPUT_NONE], log);
      if (entered < 0 && (sim.corruption?.exposure[0] ?? 0) > 0) {
        entered = sim.tick;
      }
    }
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    assert.ok(entered > 0 && fractured > 0);
    assert.equal(fractured - entered + 1, RIFT_EXPOSURE_TICKS);
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    assert.equal(sim.corruption?.exposure[0], 0);
  });

  void it('a walk through in under a second leaves it clean and the ring empty', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, walkTo(700)));
    const sim = createInitialSimulation(level, [echo]);
    let peak = 0;
    for (let t = 0; t < 220; t += 1) {
      play(sim, [INPUT_NONE]);
      peak = Math.max(peak, sim.corruption?.exposure[0] ?? 0);
    }
    assert.equal(sim.ghosts[0]!.strain, 'none');
    assert.ok(peak > 40 && peak < RIFT_EXPOSURE_TICKS, `peak ${peak}`);
    assert.equal(sim.corruption?.exposure[0], 0);
  });

  void it('reads the centre point: an echo overlapping the edge builds nothing', () => {
    const level = room();
    // Centre at 390: its right side pokes 4 px into the field.
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(390)),
      ...hold(INPUT_NONE, 120),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, 220));
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('the runner is immune (a preview ring only)', () => {
    const level = room();
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 120),
    ]);
    assert.equal(sim.status, 'running');
    assert.ok(!log.some((e) => e.includes('fract')));
    assert.ok((sim.corruption?.runnerExposure ?? 0) > RIFT_EXPOSURE_TICKS);
    // It walks on as if nothing happened.
    play(sim, hold(INPUT_RIGHT, 30));
    assert.ok(sim.player.x + ACTOR_WIDTH / 2 > 580);
  });

  void it('a pulsing field fills the ring only while on', () => {
    const level = room({
      riftFields: [
        { ...FIELD, mode: 'pulse', pulse: { onTicks: 40, offTicks: 40 } },
      ],
    });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 300),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, 400));
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });
});

void describe('stall: a step in mid-air, solid on every side', () => {
  // Walk in, wait, jump straight up: the ring fills partway up the jump
  // (wait 10: 23 ticks up, near the top; wait 25: 8 ticks up, low).
  const jumper = (level: LevelDef, wait: number): GhostRun =>
    record(level, [
      ...hold(INPUT_RIGHT, walkTo(500)),
      ...hold(INPUT_NONE, wait),
      ...hold(INPUT_JUMP, 18),
      ...hold(INPUT_NONE, 120),
    ]);

  void it('freezes in the air and stays there', () => {
    const level = room();
    const sim = createInitialSimulation(level, [jumper(level, 10)]);
    const log = play(sim, hold(INPUT_NONE, 180));
    assert.ok(tickOf(log, 'clone-fractured:0:stall') > 0);
    const g = sim.ghosts[0]!;
    const feet = g.y + ACTOR_HEIGHT;
    assert.ok(feet < FLOOR - 90, `feet ${feet}`);
    play(sim, hold(INPUT_NONE, 120));
    assert.equal(sim.ghosts[0]!.y + ACTOR_HEIGHT, feet);
  });

  void it('you can land on its head and jump on from it', () => {
    const level = room();
    const sim = createInitialSimulation(level, [jumper(level, 25)]);
    play(sim, hold(INPUT_NONE, 180));
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'stall');
    const cx = g.x + ACTOR_WIDTH / 2;
    play(sim, hold(INPUT_RIGHT, walkTo(cx - 50)));
    play(sim, hold(INPUT_JUMP | INPUT_RIGHT, 18));
    while (sim.player.x + ACTOR_WIDTH / 2 < cx - 4 && sim.tick < 500) {
      play(sim, [INPUT_RIGHT]);
    }
    play(sim, hold(INPUT_NONE, 30));
    assert.equal(sim.player.y + ACTOR_HEIGHT, g.y);
    assert.ok(sim.player.onGround);
    // Held still, it is a step (not a vault): a full jump from its head.
    play(sim, hold(INPUT_JUMP, 10));
    assert.ok(sim.player.y + ACTOR_HEIGHT < g.y - 50);
  });

  void it('blocks you from the side', () => {
    const level = room({
      riftFields: [WIDE],
    });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(500)),
      ...hold(INPUT_NONE, 100),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, 160));
    assert.equal(sim.ghosts[0]!.strain, 'stall');
    play(sim, hold(INPUT_RIGHT, 160));
    assert.equal(sim.player.x + ACTOR_WIDTH, sim.ghosts[0]!.x);
  });
});

void describe('rift nodes', () => {
  void it('a crate on the node smothers the field', () => {
    const level = room({ crates: [{ id: 'c', x: 600, y: 380, size: 40 }] });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 120),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 220));
    assert.ok(tickOf(log, 'rift-node-smothered:f') > 0);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('a grilled node ignores the crate', () => {
    const level = room({
      crates: [{ id: 'c', x: 600, y: 380, size: 40 }],
      riftFields: [{ ...FIELD, nodeCoverable: false }],
    });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 120),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, 220));
    assert.equal(sim.ghosts[0]!.strain, 'stall');
  });
});

void describe('clarity lamps and resume-late', () => {
  /** A lamp over the wide field at `lampX`, lit by plate P at x 150–210. */
  const lampRoom = (offWhileHeld = false, lampX = 640): LevelDef =>
    room({
      riftFields: [WIDE],
      switches: [
        {
          id: 'P',
          x: 150,
          y: FLOOR,
          width: 60,
          color: 'cyan',
          label: 'P',
          wirePoints: [],
        },
      ],
      lamps: [
        coneLamp({
          id: 'L',
          x: lampX,
          y: 200,
          halfWidthAtFloor: 60,
          floorY: FLOOR,
          switchId: 'P',
          ...(offWhileHeld ? { offWhileHeld: true } : {}),
        }),
      ],
    });
  // Walks right for 150 ticks: the field stalls it at centre ~ 400 + 235.
  const onPlate = hold(INPUT_RIGHT, walkTo(180));
  const walker = (level: LevelDef): GhostRun =>
    record(level, hold(INPUT_RIGHT, 150));

  void it('a stalled walk resumes from where it stands, late, once lit 30 ticks', () => {
    const level = lampRoom();
    const echo = walker(level);
    // Where the recording ends with no corruption at all.
    const clean = createInitialSimulation({ ...level, riftFields: [] }, [echo]);
    play(clean, hold(INPUT_NONE, 200));
    const endX = clean.ghosts[0]!.x;

    const sim = createInitialSimulation(level, [echo]);
    const log: string[] = [];
    // Stand on P only after the echo is frozen inside the cone.
    while (sim.ghosts[0]!.strain === 'none' && sim.tick < 300) {
      play(sim, [INPUT_NONE], log);
    }
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    assert.ok(fractured > 0);
    const frozenX = sim.ghosts[0]!.x + ACTOR_WIDTH / 2;
    assert.ok(Math.abs(frozenX - 640) < 50, `froze at ${frozenX}`);
    play(sim, onPlate, log);
    const clockAtFreeze = sim.ghostClocks[0];
    play(sim, hold(INPUT_NONE, 60), log);
    const purified = tickOf(log, 'clone-purified:0');
    assert.ok(purified > 0);
    assert.equal(sim.ghostClocks[0]! > clockAtFreeze!, true);
    // The last press of P before it (echo 1 walked over P on its way).
    const lit = log
      .filter((e) => e.endsWith(':switch-on:P'))
      .map((e) => Number(e.split(':')[0]))
      .filter((t) => t < purified)
      .pop();
    // Lit from the press's own tick: purified on the 30th lit tick.
    assert.equal(purified - (lit ?? 0) + 1, LAMP_PURIFY_TICKS);
    // It carries on and ends where its recording ends. Still in the static
    // there, it starts a fresh ring (from the purifying tick) and stalls
    // again.
    play(sim, hold(INPUT_NONE, 200), log);
    assert.equal(sim.ghosts[0]!.x, endX);
    const again = log
      .filter((e) => e.endsWith(':clone-fractured:0:stall'))
      .map((e) => Number(e.split(':')[0]));
    // (The lamp is still lit, so it wakes and stalls again in turn.)
    assert.ok(again.length >= 2);
    assert.equal(again[1]! - purified + 1, RIFT_EXPOSURE_TICKS);
  });

  void it('a purified stall keeps the vertical speed it froze with', () => {
    const level = lampRoom(false, 480);
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(480)),
      ...hold(INPUT_NONE, 30),
      ...hold(INPUT_JUMP, 6),
      ...hold(INPUT_NONE, 60),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, walkTo(480) + 44));
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'stall');
    assert.ok(!g.onGround);
    const saved = g.savedVy;
    assert.ok(saved !== 0);
    // On the plate: lit, purified 30 ticks later.
    const log = play(sim, [...onPlate, ...hold(INPUT_NONE, 40)]);
    const purified = tickOf(log, 'clone-purified:0');
    assert.ok(purified > 0);
    // Replay up to the purifying tick: vy is the saved one.
    const again = createInitialSimulation(level, [echo]);
    const inputs = sim.recordedInputs.slice(0, purified);
    play(again, inputs);
    assert.equal(again.ghosts[0]!.vy, saved);
  });

  void it('a switched lamp is dark until its plate is held (offWhileHeld inverts)', () => {
    for (const inverted of [false, true]) {
      const level = lampRoom(inverted);
      const echo = walker(level);
      const sim = createInitialSimulation(level, [echo]);
      const log = play(sim, hold(INPUT_NONE, 300));
      assert.equal(tickOf(log, 'clone-purified:0') > 0, inverted);
    }
  });

  void it('two lamps: one count, so the far lamp listed second never resets it', () => {
    const level = room({
      riftFields: [WIDE],
      lamps: [
        coneLamp({
          id: 'near',
          x: 640,
          y: 200,
          halfWidthAtFloor: 60,
          floorY: FLOOR,
        }),
        coneLamp({
          id: 'far',
          x: 1000,
          y: 200,
          halfWidthAtFloor: 40,
          floorY: FLOOR,
        }),
      ],
    });
    const sim = createInitialSimulation(level, [walker(level)]);
    const log = play(sim, hold(INPUT_NONE, 300));
    const fractured = tickOf(log, 'clone-fractured:0:stall');
    assert.equal(
      tickOf(log, 'clone-purified:0') - fractured,
      LAMP_PURIFY_TICKS
    );
  });
});

void describe('the Echo Vault in static', () => {
  /**
   * The runner rides an echo that walks right (carrying it) and jumps;
   * at the echo's apex the runner jumps. Returns the runner's best height.
   * The locked field holds the echo's whole jump, but its ring is short of
   * full at the apex (it walked in late), so the echo is never stalled.
   */
  const vaultHeight = (riftFields: RiftZoneDef[]): number => {
    const level = room({ riftFields });
    const echo = record(level, [
      ...hold(INPUT_NONE, 60),
      ...hold(INPUT_RIGHT, walkTo(250)),
      ...hold(INPUT_JUMP, 18),
      ...hold(INPUT_NONE, 60),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    play(sim, hold(INPUT_NONE, 2));
    play(sim, [...hold(INPUT_JUMP, 18), ...hold(INPUT_NONE, 6)]);
    const g = sim.ghosts[0]!;
    while (g.vy >= 0 && sim.tick < 200) play(sim, [INPUT_NONE]);
    while (g.vy < 0 && sim.tick < 200) play(sim, [INPUT_NONE]);
    assert.equal(g.strain, 'none');
    let top = sim.player.y;
    for (let t = 0; t < 50; t += 1) {
      play(sim, [t < 18 ? INPUT_JUMP : INPUT_NONE]);
      top = Math.min(top, sim.player.y);
    }
    return FLOOR - (top + ACTOR_HEIGHT);
  };

  void it('vaults off a jumping echo, but never off one inside a rift field', () => {
    const far = { ...FIELD, rect: { x: 800, y: 0, w: 100, h: 100 } };
    const free = vaultHeight([far]);
    const locked = vaultHeight([
      { ...FIELD, rect: { x: 200, y: 0, w: 200, h: 420 } },
    ]);
    assert.ok(free > 230, `free vault ${free}`);
    assert.ok(locked < 160, `locked ${locked}`);
  });
});

void describe('stages 59 and 60', () => {
  for (const [level, script] of [
    [STAGE_059, STAGE_059_SOLUTION],
    [STAGE_060, STAGE_060_SOLUTION],
  ] as const) {
    void it(`${level.id}: solves, verifies, needs both echoes, kills none`, () => {
      const sol = solveLevelWithScript(level, script);
      assert.ok(sol.escaped, sol.failReason);
      assert.ok(verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped);
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.ok(!verifyRun(level, fewer, sol.winningInputs).escaped);
      }
      const sim = createInitialSimulation(level, sol.ghostRuns);
      play(sim, sol.winningInputs);
      assert.equal(sim.status, 'escaped');
      assert.ok(sim.ghosts.every((g) => g.alive));
    });
  }
});
