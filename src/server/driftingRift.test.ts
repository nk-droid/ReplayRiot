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
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_130, STAGE_130_SOLUTION } from '../shared/chambers/stage130';
import {
  CARRIAGE_W,
  RIFT_EXPOSURE_TICKS,
  carriageAt,
  driftingRiftField,
  liveFieldAt,
  riftFieldLive,
  riftFieldRect,
  riftNodeAt,
  type RiftRailDef,
  type RiftStrain,
  type RiftZoneDef,
} from '../shared/corruption';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Drifting rift fields (stage 130): a field box and its node carried by a
 * carriage along a floor rail, the usual 60-tick ring, the carriage halting
 * against bodies on its rail and dying against stone.
 */

const FLOOR = 420;

const rail = (extra: Partial<RiftRailDef> = {}): RiftRailDef => ({
  from: { x: 300, y: FLOOR },
  to: { x: 700, y: FLOOR },
  speed: 120,
  mode: 'pingpong',
  dwellTicks: 30,
  ...extra,
});

const field = (
  strain: RiftStrain = 'stall',
  r: RiftRailDef = rail()
): RiftZoneDef =>
  driftingRiftField({ id: 'df', size: { w: 160, h: 140 }, strain, rail: r });

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'drifting-rift-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1400,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor', x: 0, y: FLOOR, width: 1400, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1340,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  riftFields: [field()],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** Ticks for a body walking right from the spawn until its centre is at x. */
const walkTo = (x: number): number => Math.round((x - 74) / (235 / 60));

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

const DF = (sim: SimulationState): RiftZoneDef => sim.level.riftFields![0]!;

void describe('drifting rift fields: the carriage on its rail', () => {
  void it('rides from end to end, rests at each, and turns', () => {
    const sim = createInitialSimulation(room(), []);
    assert.equal(carriageAt(sim, DF(sim))!.x, 300);
    play(sim, hold(INPUT_NONE, 100));
    // 120 px/s: 2 px a tick, 400 px in 200 ticks.
    assert.equal(carriageAt(sim, DF(sim))!.x, 500);
    play(sim, hold(INPUT_NONE, 100));
    assert.equal(carriageAt(sim, DF(sim))!.x, 700);
    play(sim, hold(INPUT_NONE, 30));
    assert.equal(carriageAt(sim, DF(sim))!.x, 700, 'rests 30 ticks');
    play(sim, hold(INPUT_NONE, 1));
    assert.equal(carriageAt(sim, DF(sim))!.x, 698, 'then heads back');
    play(sim, hold(INPUT_NONE, 199));
    assert.equal(carriageAt(sim, DF(sim))!.x, 300);
  });

  void it('starts at `to` heading west with startAt: to', () => {
    const level = room({
      riftFields: [field('stall', rail({ startAt: 'to' }))],
    });
    const sim = createInitialSimulation(level, []);
    assert.equal(carriageAt(sim, DF(sim))!.x, 700);
    play(sim, hold(INPUT_NONE, 50));
    assert.equal(carriageAt(sim, DF(sim))!.x, 600);
  });

  void it('carries its box and node: static is where the carriage is', () => {
    const sim = createInitialSimulation(room(), []);
    play(sim, hold(INPUT_NONE, 100));
    const def = DF(sim);
    assert.deepEqual(riftFieldRect(sim, def), {
      x: 420,
      y: FLOOR - 140,
      w: 160,
      h: 140,
    });
    assert.deepEqual(riftNodeAt(sim, def), { x: 500, y: FLOOR - 20 });
    assert.equal(liveFieldAt(sim, 500, 400)?.id, 'df');
    assert.equal(liveFieldAt(sim, 300, 400), null, 'gone from its start');
    // Arrows on a moving node aren't built: the node is shielded.
    assert.equal(def.nodeShielded, true);
  });
});

void describe('drifting rift fields: relative motion', () => {
  void it('an echo meeting it head-on passes clean', () => {
    const level = room({
      riftFields: [field('stall', rail({ startAt: 'to' }))],
    });
    const echo = record(level, hold(INPUT_RIGHT, walkTo(1100)));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, walkTo(1100) + 20));
    assert.ok(!log.some((e) => e.includes('clone-fractured')), log.join(' '));
    assert.ok(sim.ghosts[0]!.x + 14 > 1090);
  });

  void it('an echo walking with it fractures inside it', () => {
    const level = room();
    const echo = record(level, hold(INPUT_RIGHT, walkTo(1100)));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, walkTo(1100) + 20));
    const at = tickOf(log, 'clone-fractured:0:stall');
    assert.ok(at > 0, log.join(' '));
    // It overtook the carriage and stalled on the rail, short of x 1100.
    assert.ok(sim.ghosts[0]!.x + 14 < 1000);
  });

  void it('a standing echo holds the carriage, breaks, and smothers it', () => {
    // The echo stands at centre 400 long before the westbound carriage
    // comes; the sled reaches its east face at centre 434.
    const level = room({
      riftFields: [
        field('stall', rail({ to: { x: 1100, y: FLOOR }, startAt: 'to' })),
      ],
    });
    const echo = record(level, hold(INPUT_RIGHT, walkTo(400)));
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, 420));
    const halted = tickOf(log, 'rift-carriage-halted:df:body');
    const broke = tickOf(log, 'clone-fractured:0:stall');
    const smothered = tickOf(log, 'rift-node-smothered:df');
    assert.ok(halted > 0 && broke > halted && smothered > broke, log.join(' '));
    // Its box reached the echo's centre 46 px (23 ticks) before the sled
    // did; the rest of the ring filled against the waiting carriage.
    const rest = broke - halted;
    assert.ok(
      rest > RIFT_EXPOSURE_TICKS - 26 && rest < RIFT_EXPOSURE_TICKS - 20
    );
    const gap =
      carriageAt(sim, DF(sim))!.x -
      CARRIAGE_W / 2 -
      (sim.ghosts[0]!.x + ACTOR_WIDTH);
    assert.ok(gap >= 0 && gap < 2, `stopped ${gap} px short of the stall`);
    assert.equal(riftFieldLive(sim, DF(sim)), false);
    // Dead for as long as the stall holds it: it never moves again.
    const x = carriageAt(sim, DF(sim))!.x;
    play(sim, hold(INPUT_NONE, 300));
    assert.equal(carriageAt(sim, DF(sim))!.x, x);
    assert.equal(riftFieldLive(sim, DF(sim)), false);
  });

  void it('a later echo walks through the smothered field untouched', () => {
    const level = room();
    const first = record(level, hold(INPUT_RIGHT, walkTo(600)));
    // The second waits for the first to stall, then hops it and walks on.
    const second = record(
      level,
      [
        ...hold(INPUT_NONE, 160),
        ...hold(INPUT_RIGHT, walkTo(540)),
        ...hold(INPUT_RIGHT | INPUT_JUMP, 18),
        ...hold(INPUT_RIGHT, walkTo(1100) - walkTo(540) - 18),
      ],
      [first]
    );
    const sim = createInitialSimulation(level, [first, second]);
    const log = play(sim, hold(INPUT_NONE, 600));
    assert.ok(log.some((e) => e.endsWith('clone-fractured:0:stall')));
    assert.ok(!log.some((e) => e.endsWith('clone-fractured:1:stall')));
    assert.ok(sim.ghosts[1]!.x + 14 > 1000);
  });

  void it('a resting crate on its rail stops it and smothers it', () => {
    const level = room({
      crates: [{ id: 'c', x: 560, y: FLOOR - 40, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, hold(INPUT_NONE, 200));
    assert.ok(tickOf(log, 'rift-carriage-halted:df:stone') > 0);
    assert.ok(tickOf(log, 'rift-node-smothered:df') > 0);
    assert.equal(carriageAt(sim, DF(sim))!.x + CARRIAGE_W / 2, 560);
    assert.equal(riftFieldLive(sim, DF(sim)), false);
  });

  void it('a Mirror wake mirrors an echo standing in its path', () => {
    const level = room({ riftFields: [field('mirror')] });
    const echo = record(level, [
      ...hold(INPUT_RIGHT, walkTo(600)),
      ...hold(INPUT_NONE, 200),
      ...hold(INPUT_RIGHT, 60),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, hold(INPUT_NONE, walkTo(600) + 262));
    assert.ok(tickOf(log, 'clone-fractured:0:mirror') > 0, log.join(' '));
    // Its recorded walk east plays west.
    assert.ok(sim.ghosts[0]!.x + 14 < 600 - 200, `${sim.ghosts[0]!.x}`);
  });
});

void describe('drifting rift fields: you hold it like an echo', () => {
  void it('a carriage moves the same in a recording and its replay', () => {
    // Walk onto the rail and stand: the carriage waits against you while
    // you record, and against your echo in the replay, tick for tick, up
    // to the echo's fracture (you are immune).
    const level = room({
      riftFields: [
        field('mirror', rail({ to: { x: 1100, y: FLOOR }, startAt: 'to' })),
      ],
    });
    const inputs = [
      ...hold(INPUT_RIGHT, walkTo(400)),
      ...hold(INPUT_NONE, 330),
    ];
    const live = createInitialSimulation(level, []);
    const rec: number[] = [];
    for (const inp of inputs) {
      stepSimulation(live, inp);
      rec.push(carriageAt(live, DF(live))!.x);
    }
    const echo = buildGhostRunFromState(live, 'test', 1);
    const sim = createInitialSimulation(level, [echo]);
    const rep: number[] = [];
    const log: string[] = [];
    for (let i = 0; i < inputs.length; i += 1) {
      play(sim, [INPUT_NONE], log);
      rep.push(carriageAt(sim, DF(sim))!.x);
    }
    assert.deepEqual(rep, rec);
    assert.ok(tickOf(log, 'rift-carriage-halted:df:body') > 0);
    assert.ok(tickOf(log, 'clone-fractured:0:mirror') > 0);
  });

  void it('a body passing through the sled never holds it', () => {
    // You walk east through it head-on, then back west through it.
    const level = room({
      riftFields: [field('stall', rail({ startAt: 'to' }))],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, [
      ...hold(INPUT_RIGHT, walkTo(1000)),
      ...hold(INPUT_LEFT, walkTo(1000) - walkTo(200)),
    ]);
    assert.ok(
      !log.some((e) => e.includes('rift-carriage-halted')),
      log.join(' ')
    );
  });
});

void describe('stage 130 Paradox Wake', () => {
  const sol = solveLevelWithScript(STAGE_130, STAGE_130_SOLUTION);
  const P = (id: string) => STAGE_130.switches.find((s) => s.id === id)!;
  const onPlate = (x: number, id: string): boolean =>
    x >= P(id).x - 10 && x <= P(id).x + P(id).width + 10;

  void it('clears with both echoes needed, no deaths and no gold', () => {
    assert.ok(sol.escaped, sol.failReason);
    const v = verifyRun(STAGE_130, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    assert.ok(!v.goldFragmentCollected);
    sol.ghostRuns.forEach((_, drop) => {
      const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
      assert.ok(!verifyRun(STAGE_130, fewer, sol.winningInputs).escaped);
    });
  });

  void it('echo 1 stalls on P1 and kills the grey wake; echo 2 is mirrored on P3', () => {
    const sim = createInitialSimulation(STAGE_130, sol.ghostRuns);
    const log: string[] = [];
    let g1 = -1;
    let g2 = -1;
    const fracturedAt: number[] = [];
    for (const inp of sol.winningInputs) {
      play(sim, [inp], log);
      for (const e of sim.events) {
        if (e === 'clone-fractured:0:stall') g1 = sim.ghosts[0]!.x + 14;
        if (e === 'clone-fractured:1:mirror') g2 = sim.ghosts[1]!.x + 14;
        if (e.startsWith('clone-fractured')) fracturedAt.push(sim.tick);
      }
    }
    assert.ok(onPlate(g1, 'pw-p1'), `echo 1 stalled at ${g1}`);
    assert.ok(onPlate(g2, 'pw-p3'), `echo 2 mirrored at ${g2}`);
    assert.equal(fracturedAt.length, 2, 'no other fracture');
    assert.ok(tickOf(log, 'rift-node-smothered:df-g') > 0);
    assert.ok(!log.some((e) => /clone-(died|shot|shattered|lost)/.test(e)));
    // Echo 2 ends on P2 (its mirrored walk).
    assert.ok(onPlate(sim.ghosts[1]!.x + 14, 'pw-p2'));
  });

  /** Steps `sim` with the runner walking to centre x. */
  const runTo = (sim: SimulationState, x: number, out: InputBitmask[]) => {
    for (let i = 0; i < 600 && sim.status === 'running'; i += 1) {
      const cx = sim.player.x + ACTOR_WIDTH / 2;
      if (Math.abs(cx - x) <= 2 && sim.player.onGround) return;
      const inp = cx < x ? INPUT_RIGHT : INPUT_LEFT;
      stepSimulation(sim, inp);
      out.push(inp);
    }
  };
  const press = (
    sim: SimulationState,
    bits: InputBitmask[],
    out: InputBitmask[]
  ) => {
    for (const b of bits) {
      if (sim.status !== 'running') return;
      stepSimulation(sim, b);
      out.push(b);
    }
  };

  void it('secret: an Anchor Arrow in the ceiling hauls you onto the niche', () => {
    // Play the solution until you're past G3, then use the wait at G2:
    // jump, loose an Anchor 45° up at the top of the jump (it bites the
    // ceiling over the shelf), jump again and hook it, haul up onto the
    // shelf and take the gold; drop back and walk out once G2 rises.
    const sim = createInitialSimulation(STAGE_130, sol.ghostRuns);
    const inputs: InputBitmask[] = [];
    for (const inp of sol.winningInputs) {
      if (sim.player.x + 14 > 2370) break;
      stepSimulation(sim, inp);
      inputs.push(inp);
    }
    runTo(sim, 2384, inputs);
    press(
      sim,
      [
        INPUT_SWAP,
        INPUT_NONE,
        INPUT_SWAP,
        INPUT_NONE,
        INPUT_RIGHT,
        ...hold(INPUT_JUMP | INPUT_FIRE, 16),
        INPUT_JUMP,
        ...hold(INPUT_NONE, 41),
      ],
      inputs
    );
    assert.ok(sim.anchors?.rings.some((r) => r.y === 110 && r.x > 2520));
    press(
      sim,
      [
        ...hold(INPUT_JUMP, 17),
        INPUT_JUMP | INPUT_CHAIN,
        ...hold(INPUT_NONE, 18),
        ...hold(INPUT_CHAIN, 48),
        INPUT_NONE,
        INPUT_CHAIN,
        INPUT_NONE,
      ],
      inputs
    );
    assert.ok(sim.goldFragmentCollected, 'took the gold');
    runTo(sim, 2500, inputs);
    runTo(sim, 2586, inputs);
    for (let i = 0; i < 400 && !sim.activeSwitches['pw-p2']; i += 1) {
      press(sim, [INPUT_NONE], inputs);
    }
    runTo(sim, 2780, inputs);
    press(sim, hold(INPUT_RIGHT, 10), inputs);
    const v = verifyRun(STAGE_130, sol.ghostRuns, inputs);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
  });

  void it('secret: no plain jump from the floor reaches the gold', () => {
    for (let x = 2380; x <= 2586; x += 6) {
      const level: LevelDef = {
        ...STAGE_130,
        spawn: { x: x - 14, y: FLOOR - ACTOR_HEIGHT },
      };
      const sim = createInitialSimulation(level, []);
      play(sim, [...hold(INPUT_JUMP, 18), ...hold(INPUT_NONE, 40)]);
      play(sim, [
        ...hold(INPUT_JUMP | INPUT_RIGHT, 18),
        ...hold(INPUT_RIGHT, 40),
      ]);
      assert.ok(!sim.goldFragmentCollected, `jump at ${x}`);
    }
  });
});
