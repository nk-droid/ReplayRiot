import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef, SwitchDef } from '../shared/levels';
import {
  GATE_SEALS_CIRCUIT,
  gateSealsBeaconReady,
  sealBroken,
  sealCircuit,
  sealsCarriedInto,
  sealSource,
  type GateSealDef,
} from '../shared/gateSeals';
import { targetEncased } from '../shared/ice';
import { postKnot } from '../shared/chain';
import { turretAim } from '../shared/turrets';
import { STAGE_138, STAGE_138_SOLUTION } from '../shared/chambers/stage138';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  isPlatformSolid,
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

const plate = (id: string, x: number, width = 40): SwitchDef => ({
  id,
  x,
  y: 420,
  width,
  color: 'amber',
  label: id,
  wirePoints: [],
});

/** A flat floor at y 420; you spawn at x 46 (centre 60). */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'seals-lab',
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
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

const step = (sim: SimulationState, input: InputBitmask, n = 1): string[] => {
  const evs: string[] = [];
  for (let i = 0; i < n && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
    evs.push(...sim.events);
  }
  return evs;
};

/** Walks right until the centre reaches x. */
const walkTo = (sim: SimulationState, x: number): string[] => {
  const evs: string[] = [];
  for (let i = 0; i < 600 && sim.player.x + 14 < x; i += 1) {
    evs.push(...step(sim, INPUT_RIGHT));
  }
  return evs;
};

const snaps = (evs: string[]): string[] =>
  evs.filter((e) => e.startsWith('seal-snap:'));

void describe('Gate seals: inputs', () => {
  void it('a switch seal latches broken the tick its plate is pressed', () => {
    const level = lab({
      switches: [plate('pA', 200)],
      gateSeals: [{ id: 'I', input: { switch: 'pA' } }],
    });
    const sim = createInitialSimulation(level, []);
    const evs = walkTo(sim, 215);
    assert.deepEqual(snaps(evs), ['seal-snap:I']);
    assert.equal(sim.activeSwitches[sealCircuit('I')], true);
    walkTo(sim, 400);
    assert.equal(sim.activeSwitches.pA, false);
    assert.equal(sealBroken(sim, 'I'), true, 'broken for good');
    assert.equal(sim.activeSwitches[GATE_SEALS_CIRCUIT], true);
  });

  void it('an all seal needs every circuit on at the same tick', () => {
    const level = lab({
      switches: [plate('pA', 200), plate('pB', 500)],
      gateSeals: [{ id: 'II', input: { all: ['pA', 'pB'] } }],
    });
    const sim = createInitialSimulation(level, []);
    walkTo(sim, 215);
    walkTo(sim, 515);
    assert.equal(sealBroken(sim, 'II'), false, 'one at a time is not enough');
    // Hold pA with a timer button's sand instead: a timer that runs while
    // the runner reaches pB.
    const timed = lab({
      switches: [plate('pB', 300)],
      timerSwitches: [{ id: 'tb', x: 120, y: 420, durationTicks: 240 }],
      gateSeals: [{ id: 'II', input: { all: ['tb', 'pB'] } }],
    });
    const s2 = createInitialSimulation(timed, []);
    const evs = walkTo(s2, 315);
    assert.deepEqual(snaps(evs), ['seal-snap:II']);
  });

  void it('an edges seal counts separate presses', () => {
    const level = lab({
      switches: [plate('pC', 200)],
      gateSeals: [{ id: 'III', input: { edges: 'pC', count: 3 } }],
    });
    const sim = createInitialSimulation(level, []);
    const evs: string[] = [];
    for (let k = 0; k < 3; k += 1) {
      evs.push(...walkTo(sim, 220)); // onto the plate
      evs.push(...step(sim, INPUT_NONE, 2));
      // Off it to the east and back west onto it.
      evs.push(...walkTo(sim, 280));
      for (let i = 0; i < 60 && sim.player.x + 14 > 220; i += 1) {
        evs.push(...step(sim, INPUT_LEFT));
      }
    }
    const counts = evs.filter((e) => e.startsWith('seal-count:III:'));
    assert.ok(counts.length >= 3, `counted ${counts.join(' ')}`);
    assert.deepEqual(snaps(evs), ['seal-snap:III']);
    assert.equal(counts[2], 'seal-count:III:3');
  });

  void it('a hold seal needs its circuit on N ticks in a row', () => {
    const level = lab({
      switches: [plate('pD', 200)],
      gateSeals: [{ id: 'VI', input: { hold: 'pD', ticks: 60 } }],
    });
    const sim = createInitialSimulation(level, []);
    walkTo(sim, 220);
    step(sim, INPUT_NONE, 40);
    walkTo(sim, 300); // off before 60
    assert.equal(sealBroken(sim, 'VI'), false);
    for (let i = 0; i < 60 && sim.player.x + 14 > 220; i += 1) {
      step(sim, INPUT_LEFT);
    }
    const evs = step(sim, INPUT_NONE, 70);
    assert.deepEqual(snaps(evs), ['seal-snap:VI']);
  });

  void it('a target seal with by: bolt ignores a bow arrow', () => {
    const level = lab({
      targets: [{ id: 'T', x: 300, y: 401, ticks: 0, latch: true }],
      gateSeals: [
        { id: 'A', input: { target: 'T' } },
        { id: 'B', input: { target: 'T', by: 'bolt' } },
      ],
      quiver: { stun: 2, resonance: 0 },
    });
    const sim = createInitialSimulation(level, []);
    step(sim, INPUT_RIGHT);
    step(sim, INPUT_FIRE);
    step(sim, INPUT_NONE, 40);
    assert.ok((sim.targetsLit.T ?? 0) > 0, 'the arrow lit it');
    assert.equal(sealBroken(sim, 'A'), true);
    assert.equal(sealBroken(sim, 'B'), false, 'only a turret bolt counts');
  });

  void it('the seal door retracts and the exit opens once every seal is broken', () => {
    const door: PlatformDef = {
      id: 'door',
      x: 600,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: GATE_SEALS_CIRCUIT,
      behavior: 'retract',
    };
    const level = lab({
      platforms: [floor(0, 420, 1920), door],
      switches: [plate('pA', 200), plate('pB', 400)],
      gateSeals: [
        { id: 'I', input: { switch: 'pA' } },
        { id: 'II', input: { switch: 'pB' } },
      ],
      exit: { ...lab().exit, x: 700, requiredSwitchIds: [GATE_SEALS_CIRCUIT] },
    });
    const sim = createInitialSimulation(level, []);
    walkTo(sim, 215);
    assert.equal(isPlatformSolid(door, sim.activeSwitches), true);
    const evs = walkTo(sim, 415);
    assert.ok(evs.includes('gate-seals-open'));
    assert.equal(isPlatformSolid(door, sim.activeSwitches), false);
    walkTo(sim, 700);
    step(sim, INPUT_NONE, 2);
    assert.equal(sim.status, 'escaped');
  });

  void it('draws each sigil from its mechanism by default', () => {
    const level = lab({
      switches: [plate('pA', 200, 80)],
      targets: [{ id: 'T', x: 500, y: 300, ticks: 0, latch: true }],
    });
    const a: GateSealDef = { id: 'I', input: { switch: 'pA' } };
    const b: GateSealDef = { id: 'V', input: { target: 'T' } };
    assert.deepEqual(sealSource(level, a), { x: 240, y: 420 });
    assert.deepEqual(sealSource(level, b), { x: 500, y: 300 });
  });
});

void describe('Gate seals: beacons', () => {
  const segmented = (): LevelDef =>
    lab({
      switches: [plate('pA', 200)],
      gateSeals: [
        { id: 'I', input: { switch: 'pA' } },
        { id: 'II', input: { switch: 'pB' } },
      ],
      segments: [
        {
          id: 'a',
          spawn: { x: 46, y: 382 },
          maxClones: 2,
          beacon: { x: 600, y: 420 },
          requires: { seals: ['I'] },
        },
        { id: 'b', spawn: { x: 586, y: 382 }, maxClones: 2 },
      ],
    });

  void it('a beacon lights only once its seals are broken', () => {
    const level = segmented();
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(gateSealsBeaconReady(sim), false);
    walkTo(sim, 215);
    assert.equal(gateSealsBeaconReady(sim), true);
    walkTo(sim, 605);
    step(sim, INPUT_NONE, 2);
    assert.equal(sim.status, 'escaped');
  });

  void it('walking past a dark beacon commits nothing', () => {
    const level = segmented();
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    // Jump the plate: the beacon stays dark.
    const runs = solveLevelWithScript(
      level,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 150 },
          { kind: 'jumpTo', x: 300 },
          { kind: 'runTo', x: 605 },
          { kind: 'wait', ticks: 10 },
        ],
      },
      0
    );
    for (const inp of runs.winningInputs) stepSimulation(sim, inp);
    assert.equal(sealBroken(sim, 'I'), false);
    assert.notEqual(sim.status, 'escaped');
  });

  void it('later segments start with the seals earlier beacons named', () => {
    const level = segmented();
    assert.deepEqual([...sealsCarriedInto(level, 1)], ['I']);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    assert.equal(sealBroken(sim, 'I'), true);
    assert.equal(sealBroken(sim, 'II'), false);
    assert.equal(sim.gateSeals?.broken.I, -1, 'carried, not snapped');
  });
});

void describe('Encased targets (ice)', () => {
  const iced = (): LevelDef =>
    lab({
      iceBlocks: [{ id: 'ib', x: 300, y: 380, encases: 'T' }],
      targets: [{ id: 'T', x: 320, y: 400, ticks: 0, latch: true }],
      quiver: { stun: 3, resonance: 0, anchor: 0, heavy: 1, recover: false },
    });

  /** Fires the nocked arrow level (a tap), then waits for it. */
  const shoot = (sim: SimulationState): string[] => [
    ...step(sim, INPUT_FIRE),
    ...step(sim, INPUT_NONE, 40),
  ];

  void it('a Stun Arrow meets the ice, not the bullseye frozen in it', () => {
    const sim = createInitialSimulation(iced(), []);
    step(sim, INPUT_RIGHT);
    assert.equal(targetEncased(sim, 'T'), true);
    const evs = shoot(sim);
    assert.ok(!evs.some((e) => e.startsWith('target-lit')), evs.join(' '));
    assert.equal(sim.targetsLit.T ?? 0, 0);
  });

  void it('a Heavy Arrow shatters the block, then a Stun lights the target', () => {
    const sim = createInitialSimulation(iced(), []);
    step(sim, INPUT_RIGHT);
    // SWAP Stun → Heavy (it holds no Resonance or Anchor).
    step(sim, INPUT_SWAP);
    step(sim, INPUT_NONE);
    assert.equal(sim.player.bow?.nocked, 'heavy');
    const a = shoot(sim);
    assert.ok(a.includes('ice-block-shattered:ib'), a.join(' '));
    assert.equal(targetEncased(sim, 'T'), false);
    const b = shoot(sim);
    assert.ok(b.includes('target-lit:T'), b.join(' '));
  });

  void it('an encasing block is frozen in place (it never falls)', () => {
    const level = lab({
      iceBlocks: [{ id: 'ib', x: 600, y: 200, encases: 'T' }],
      targets: [{ id: 'T', x: 620, y: 220, ticks: 0, latch: true }],
    });
    const sim = createInitialSimulation(level, []);
    step(sim, INPUT_NONE, 90);
    const c = sim.crates.find((k) => k.id === 'ib');
    assert.equal(c?.y, 200);
    assert.equal(c?.hung, true);
  });
});

/** Stage 138's scripted solution, per segment. */
const solved = (seg: number) => {
  const part = STAGE_138_SOLUTION.segments![seg]!;
  return solveLevelWithScript(
    STAGE_138,
    { clones: part.clones, finalPlayer: part.finalPlayer },
    seg
  );
};

/** Replays a solution and returns the sim and every event. */
const replay = (
  seg: number,
  sol: ReturnType<typeof solved>
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(
    STAGE_138,
    sol.ghostRuns,
    'hooded-runner',
    { segment: seg }
  );
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return { sim, events };
};

void describe('Stage 138 · Seven Seals', () => {
  void it('each seal breaks exactly once, in segment order', () => {
    const order: string[] = [];
    for (const seg of [0, 1]) {
      const sol = solved(seg);
      assert.equal(sol.escaped, true, `segment ${seg}: ${sol.failReason}`);
      const v = verifyRun(STAGE_138, sol.ghostRuns, sol.winningInputs, {
        segment: seg,
      });
      assert.equal(v.escaped, true);
      const { events } = replay(seg, sol);
      order.push(...snaps(events).map((e) => e.split(':')[1]!));
      assert.ok(
        !events.some((e) => /clone-(shot|died|shocked)|clone-lost/.test(e)),
        'no echo dies'
      );
    }
    assert.deepEqual(
      [...order.slice(0, 4)].sort(),
      ['I', 'II', 'III', 'IV'],
      'segment A breaks I–IV'
    );
    assert.deepEqual([...order.slice(4)].sort(), ['V', 'VI', 'VII']);
    assert.equal(new Set(order).size, 7);
  });

  void it('a tied turret aims along the ray from its knot through its pivot', () => {
    const sol = solved(1);
    const sim = createInitialSimulation(
      STAGE_138,
      sol.ghostRuns,
      'hooded-runner',
      { segment: 1 }
    );
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.events.some((e) => e.startsWith('turret-locked'))) break;
    }
    const tu = STAGE_138.turrets![0]!;
    const k = postKnot(STAGE_138.posts!.find((p) => p.id === 'alpha')!);
    const d = Math.hypot(tu.x - k.x, tu.y - k.y);
    const aim = turretAim(sim, tu.id);
    assert.ok(Math.abs(aim.x - (tu.x - k.x) / d) < 1e-9);
    assert.ok(Math.abs(aim.y - (tu.y - k.y) / d) < 1e-9);
    // That line passes T-VII.
    const t7 = STAGE_138.targets!.find((t) => t.id === 'T-VII')!;
    const along = (t7.x - tu.x) / aim.x;
    assert.ok(Math.abs(tu.y + aim.y * along - t7.y) < 4);
  });

  void it('seal VII only snaps to the bolt (an arrow on T-VII does not)', () => {
    const def = STAGE_138.gateSeals!.find((s) => s.id === 'VII')!;
    assert.deepEqual(def.input, { target: 'T-VII', by: 'bolt' });
  });

  void it('the gold: tie the turret at β first and its bolt cuts the rope', () => {
    const part = STAGE_138_SOLUTION.segments![1]!;
    const head = part.finalPlayer.slice(
      0,
      part.finalPlayer.findIndex((a) => a.kind === 'waitForTurret')
    );
    const route: WaypointAction[] = [
      ...head,
      { kind: 'waitForTurret', id: 'TU', until: 'aiming', who: 0 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'runTo', x: 3168 },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 3080 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForTurret', id: 'TU', until: 'fired' },
      { kind: 'wait', ticks: 30 },
      { kind: 'chain', action: 'recall' },
      { kind: 'waitForTurret', id: 'TU', until: 'aiming', who: 0 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 3680 },
      { kind: 'waitForSwitch', switchId: GATE_SEALS_CIRCUIT, maxTicks: 400 },
      { kind: 'runTo', x: 3780 },
    ];
    const sol = solveLevelWithScript(
      STAGE_138,
      { clones: part.clones, finalPlayer: route },
      1
    );
    assert.equal(sol.escaped, true, sol.failReason);
    const v = verifyRun(STAGE_138, sol.ghostRuns, sol.winningInputs, {
      segment: 1,
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
    const { events } = replay(1, sol);
    assert.ok(events.includes('gold-fragment-rope-cut'));
    assert.ok(events.includes('chain-tied:-1:post:beta'));
  });

  void it('the main path leaves the gold hanging', () => {
    const sol = solved(1);
    const v = verifyRun(STAGE_138, sol.ghostRuns, sol.winningInputs, {
      segment: 1,
    });
    assert.notEqual(v.goldFragmentCollected, true);
  });

  void it('a 45° arrow never reaches the gold rope (its hood)', () => {
    const noTurret: LevelDef = { ...STAGE_138, turrets: [] };
    const approach: WaypointAction[] = [
      { kind: 'runTo', x: 2420 },
      { kind: 'jumpTo', x: 2550 },
      { kind: 'runTo', x: 2680 },
      { kind: 'jumpTo', x: 2730 },
      { kind: 'jumpTo', x: 2850 },
    ];
    for (const [x, dir] of [
      [2900, 1],
      [2925, 1],
      [2950, 1],
      [2965, 1],
      [3600, -1],
      [3625, -1],
      [3650, -1],
    ] as const) {
      const sol = solveLevelWithScript(
        noTurret,
        {
          clones: [],
          finalPlayer: [
            ...approach,
            { kind: 'runTo', x },
            { kind: 'face', dir },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 60 },
          ],
        },
        1
      );
      const sim = createInitialSimulation(noTurret, [], 'hooded-runner', {
        segment: 1,
      });
      const evs: string[] = [];
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        evs.push(...sim.events);
      }
      assert.ok(
        evs.some((e) => e.startsWith('shot-fired')),
        `fired at ${x}`
      );
      assert.ok(!evs.includes('gold-fragment-rope-cut'), `cut from ${x}`);
    }
  });

  void it('one echo cannot clear segment A (the fence and the loop pit)', () => {
    const part = STAGE_138_SOLUTION.segments![0]!;
    for (const keep of [0, 1]) {
      const sol = solveLevelWithScript(
        STAGE_138,
        { clones: [part.clones[keep]!], finalPlayer: part.finalPlayer },
        0
      );
      assert.equal(sol.escaped, false, `with only echo ${keep + 1}`);
    }
  });
});
