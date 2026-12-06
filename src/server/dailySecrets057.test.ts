import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_057, DAILY_057_SOLUTION } from '../shared/chambers/daily057';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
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
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-057 · Single Echo places no gold or other secret. These checks pin
 * the three-body lock opened with one echo (the echo on the shelf plate, the
 * tied counterweight and the stunned mite on the heavy plate) and the
 * shortcuts found in the build stay closed: waiting at the gate for the
 * mite's patrol on the doc's plain plate, a long jump-shot from beside the
 * gate, tethering the mite at the post, and a mite pinned under the weight.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const SHELF = DAILY_057_SOLUTION.clones;
const RUNNER = DAILY_057_SOLUTION.finalPlayer;
/** The runner's moves up to the tie, and on to the firing step. */
const TIED = RUNNER.slice(0, 8);
const ON_STEP = RUNNER.slice(0, 13);

const run = (
  level: LevelDef,
  part: Part,
  extra: InputBitmask[] = []
): {
  sim: SimulationState;
  at: Record<string, number>;
  verified: boolean;
  /** The most P2 held while the mite lay stunned. */
  stunnedLoad: number;
} => {
  const sol = solveLevelWithScript(level, part);
  const inputs = [...sol.winningInputs, ...extra];
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  let stunnedLoad = 0;
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
    if (sim.mites[0]!.mode === 'stunned') {
      stunnedLoad = Math.max(stunnedLoad, sim.switchLoad.P2 ?? 0);
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, inputs).escaped;
  return { sim, at, verified, stunnedLoad };
};

/** The doc's heavy plate: any mite on it weighs it, walking or not. */
const docPlate: LevelDef = {
  ...DAILY_057,
  switches: DAILY_057.switches.map((sw) =>
    sw.id === 'P2' ? { ...sw, enemyWeight: undefined } : sw
  ),
};

/** No breastwork behind the firing step. */
const openFloor: LevelDef = {
  ...DAILY_057,
  platforms: DAILY_057.platforms.filter((p) => p.id !== 'se-breastwork'),
};

void describe('Daily 57 · Single Echo', () => {
  void it('opens the gate with one echo, a tied weight and a stunned mite', () => {
    const sol = solveLevelWithScript(DAILY_057, DAILY_057_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ghostRuns.length, 1);
    const sim = createInitialSimulation(DAILY_057, sol.ghostRuns);
    const at: Record<string, number> = {};
    let loadAfterTie = -1;
    let westmost = Infinity;
    let stunnedAt = -1;
    let opened = -1;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) at[e] ??= sim.tick;
      if (at['chain-tied:-1:post:T'] !== undefined) {
        if (loadAfterTie < 0) loadAfterTie = sim.switchLoad.P2 ?? 0;
        westmost = Math.min(westmost, sim.mites[0]!.x);
      }
      if (stunnedAt < 0 && sim.mites[0]!.mode === 'stunned') {
        stunnedAt = sim.mites[0]!.x;
      }
      // (You cross P2 on the way east: you and the weight hold it briefly.)
      if (stunnedAt >= 0 && opened < 0 && sim.events.includes('switch-on:P2')) {
        opened = sim.tick;
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.equal(
      verifyRun(DAILY_057, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    // The echo climbs to the shelf plate and stays there.
    assert.equal(at['switch-on:PS'], 104);
    assert.equal(sim.ghosts[0]!.alive, true);
    // The weight comes down onto P2 and is tied: "1 of 2".
    assert.equal(at['chain-hooked:-1:weight:CW'], 180);
    assert.equal(at['chain-tied:-1:post:T'], 217);
    assert.equal(loadAfterTie, 1);
    // From then on the mite turns at the weight's face (x 700), on P2.
    assert.ok(westmost >= 712, `mite reached ${westmost}`);
    // The arrow from the firing step stuns it on P2: the gate opens.
    assert.equal(at['shot-fired:-1:stun:0'], 403);
    assert.equal(at['mite-stunned:M'], 432);
    assert.ok(stunnedAt >= 712 && stunnedAt <= 768, `stunned at ${stunnedAt}`);
    assert.equal(opened, 433);
    // You're out 1 s before it wakes (432 + 180).
    assert.equal(at['level-escaped'], 551);
    assert.equal(at['mite-woke:M'], undefined);
  });

  void it('needs the echo: nothing else can hold the shelf plate', () => {
    // Alone, the weight and the stunned mite still hold P2, but the shelf
    // plate is empty (you only crossed it).
    const alone = run(DAILY_057, { clones: [], finalPlayer: RUNNER });
    assert.equal(alone.verified, false);
    assert.equal(alone.stunnedLoad, 2);
    assert.equal(alone.sim.activeSwitches.PS, false);
  });

  void it('needs the tie: untied, the weight rises off P2', () => {
    const untied = run(DAILY_057, {
      clones: SHELF,
      finalPlayer: [
        ...TIED,
        { kind: 'chain', action: 'untie' },
        ...RUNNER.slice(TIED.length),
      ],
    });
    assert.equal(untied.verified, false);
    assert.equal(untied.sim.chain!.weights.CW!.y, 280);
    // The mite is stunned on P2 all the same: one body of two.
    assert.equal(untied.at['mite-stunned:M'] !== undefined, true);
    assert.equal(untied.stunnedLoad, 1);
  });

  void it('ignores a walking mite on P2, so waiting at the gate fails', () => {
    // Tie the weight, cross, and wait by the gate for the mite's turn.
    const waiter: Part = {
      clones: SHELF,
      finalPlayer: [
        ...ON_STEP,
        { kind: 'jumpTo', x: 1240 },
        { kind: 'runTo', x: 1540 },
        { kind: 'waitForSwitch', switchId: 'P2', maxTicks: 900 },
        { kind: 'runTo', x: 1640, maxTicks: 120 },
      ],
    };
    assert.equal(run(DAILY_057, waiter).verified, false);
    // On the doc's plate the mite's own patrol held the gate open.
    assert.equal(run(docPlate, waiter).verified, true);
  });

  void it('hides the mite from shots beyond the firing step', () => {
    // From the floor beside the dais the arrow hits the dais's face.
    const floorShot = run(DAILY_057, {
      clones: SHELF,
      finalPlayer: [
        ...RUNNER.slice(0, 12),
        { kind: 'runTo', x: 1020 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForMite', id: 'M', x: 800, dir: -1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(floorShot.at['arrow-snap:999:401'] !== undefined, true);
    assert.equal(floorShot.at['mite-stunned:M'], undefined);
    // A jump-shot from beside the gate: release Fire two ticks into a
    // jump, so the arrow flies at the mite's height, then walk out.
    const fromGate: Part = {
      clones: SHELF,
      finalPlayer: [
        ...ON_STEP,
        { kind: 'jumpTo', x: 1240 },
        { kind: 'runTo', x: 1450 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForMite', id: 'M', x: 900, dir: -1 },
      ],
    };
    const jumpShot: InputBitmask[] = [
      INPUT_JUMP | INPUT_FIRE,
      INPUT_JUMP,
      ...Array<InputBitmask>(200).fill(INPUT_RIGHT),
    ];
    const closed = run(DAILY_057, fromGate, jumpShot);
    assert.equal(closed.verified, false);
    assert.equal(closed.at['mite-stunned:M'], undefined);
    // Without the breastwork it stunned the mite on P2 from 620 px off.
    const open = run(openFloor, fromGate, jumpShot);
    assert.equal(open.verified, true);
    assert.equal(open.at['mite-stunned:M'] !== undefined, true);
  });

  void it('cannot tether the mite at the post', () => {
    // A level hook from the post clanks on the dais's face.
    const level: WaypointAction[] = [
      ...RUNNER.slice(0, 4),
      { kind: 'face', dir: 1 },
      { kind: 'waitForMite', id: 'M', x: 740, dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'wait', ticks: 30 },
    ];
    const hooked = run(DAILY_057, { clones: SHELF, finalPlayer: level });
    assert.equal(hooked.at['chain-clank:-1:660:401'] !== undefined, true);
    assert.equal(hooked.at['chain-hooked:-1:mite:M'], undefined);
    // Hooked 45° at the dais's corner, it's dragged off as you walk back
    // to the post to tie.
    const corner = run(DAILY_057, {
      clones: SHELF,
      finalPlayer: [
        ...RUNNER.slice(0, 3),
        { kind: 'runTo', x: 640 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForMite', id: 'M', x: 675, dir: -1, maxTicks: 900 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'runTo', x: 556 },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 30 },
      ],
    });
    assert.equal(corner.at['chain-hooked:-1:mite:M'] !== undefined, true);
    assert.equal(corner.at['chain-tied:-1:post:T'] !== undefined, true);
    const m = corner.sim.mites[0]!;
    assert.equal(m.y, 420, 'on the floor, off the dais');
    assert.equal(corner.sim.switchLoad.P2, 0);
  });

  void it('cannot stun a mite pinned under the weight', () => {
    // Reel the weight down onto the mite at the dais's west end.
    const pinned = run(DAILY_057, {
      clones: SHELF,
      finalPlayer: [
        ...RUNNER.slice(0, 5),
        { kind: 'waitForMite', id: 'M', x: 720, dir: -1, maxTicks: 900 },
        ...TIED.slice(5),
        ...RUNNER.slice(8, 10),
        { kind: 'runTo', x: 990 },
        { kind: 'jumpTo', x: 1075 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    });
    const m = pinned.sim.mites[0]!;
    assert.ok(m.x > 660 && m.x < 700, `pinned at ${m.x}`);
    // The arrow snaps on the weight's face; P2 stays at one body.
    assert.equal(pinned.at['arrow-snap:699:381'] !== undefined, true);
    assert.equal(pinned.at['mite-stunned:M'], undefined);
    assert.equal(pinned.sim.switchLoad.P2, 1);
  });
});
