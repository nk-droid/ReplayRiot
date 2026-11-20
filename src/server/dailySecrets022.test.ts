import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_022, DAILY_022_SOLUTION } from '../shared/chambers/daily022';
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

/** An echo death of any kind. */
const DEATH =
  /clone-(shattered|shorted|died|shot|crushed|drowned|devoured)|player-died/;

/** Solves a script and replays it, logging every event. */
const play = (script: LevelSolutionScript, level: LevelDef = DAILY_022) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
  }
  return { sol, sim, log };
};

const smashed = (log: string[], pin: string): boolean =>
  log.some((l) => l.includes(`crate-smashed:${pin}:`));

const DECOY = DAILY_022_SOLUTION.clones[0]!;

/** Echo 2's route to post T2, hooking H2 once it walks west past `fireX`. */
const bumper = (fireX: number, reel = true): WaypointAction[] => [
  { kind: 'runTo', x: 617 },
  { kind: 'waitUntil', tick: 222 },
  { kind: 'jumpTo', x: 840 },
  { kind: 'runTo', x: 1214 },
  { kind: 'waitForHound', id: 'h2', x: 1165, dir: -1 },
  { kind: 'runTo', x: 1140 },
  { kind: 'waitForHound', id: 'h2', x: fireX, dir: -1 },
  { kind: 'chain', action: 'fire' },
  ...(reel ? [{ kind: 'chain', action: 'reel', ticks: 1 } as const] : []),
  { kind: 'chain', action: 'tie' },
  { kind: 'jumpTo', x: 1210 },
];

/** The runner just waits: what the echoes leave behind. */
const WAIT: WaypointAction[] = [{ kind: 'waitUntil', tick: 700 }];

void describe('daily 22: Hound Bowling', () => {
  void it('escapes with both echoes, each needed, nobody dies', () => {
    const { sol, sim, log } = play(DAILY_022_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sim.status, 'escaped');
    assert.ok(!log.some((l) => DEATH.test(l)), 'no echo dies');
    assert.ok(smashed(log, 'pin-A') && smashed(log, 'pin-B'));
    assert.ok(!smashed(log, 'pin-C'), 'pin C stands');
    const v = verifyRun(DAILY_022, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    sol.ghostRuns.forEach((_, drop) => {
      const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
      const r = verifyRun(DAILY_022, fewer, sol.winningInputs);
      assert.equal(r.escaped, false, `echo ${drop + 1} is needed`);
    });
  });

  void it('is well-formed: plates on platforms, exit inside its floor', () => {
    const ids = new Set(DAILY_022.switches.map((s) => s.id));
    for (const id of DAILY_022.exit.requiredSwitchIds) assert.ok(ids.has(id));
    for (const p of DAILY_022.platforms) {
      if (p.controlledBySwitchId) assert.ok(ids.has(p.controlledBySwitchId));
    }
    for (const ls of DAILY_022.lasers) {
      for (const id of ls.controlledBySwitchIds) assert.ok(ids.has(id));
    }
    for (const sw of DAILY_022.switches) {
      const under = DAILY_022.platforms.find(
        (p) =>
          p.style !== 'bridge' &&
          p.y === sw.y &&
          p.x <= sw.x &&
          p.x + p.width >= sw.x + sw.width
      );
      assert.ok(under, `${sw.id} rests on a platform`);
    }
    const { exit } = DAILY_022;
    assert.ok(
      DAILY_022.platforms.some(
        (p) =>
          p.style !== 'bridge' &&
          p.y === exit.y &&
          exit.x >= p.x + 20 &&
          exit.x <= p.x + p.width - 20
      )
    );
  });

  void it('pins are bolted: a hooked pin is not lifted out of its pit', () => {
    // No hounds: drop to lane 1 west of pin A, hook it level, then jump up
    // under perch P1 holding the chain and reel. (A loose crate comes out.)
    const lift: WaypointAction[] = [
      { kind: 'runTo', x: 655 },
      { kind: 'runTo', x: 625 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'jump' },
      { kind: 'chain', action: 'reel', ticks: 60 },
    ];
    for (const fixed of [true, false]) {
      const lab: LevelDef = {
        ...DAILY_022,
        sentinels: [],
        crates: DAILY_022.crates.map((c) => ({ ...c, fixed })),
      };
      const { sim, log } = play({ clones: [], finalPlayer: lift }, lab);
      assert.ok(log.some((l) => l.includes('chain-hooked:-1:crate:pin-A')));
      const pin = sim.crates.find((c) => c.id === 'pin-A')!;
      const held = pin.x === 700 && pin.y === 420;
      assert.equal(held, fixed, `fixed ${fixed}: pin at ${pin.x},${pin.y}`);
      assert.equal(sim.activeSwitches['p-A'], fixed);
    }
  });

  void it('the hook band: too close leaves pin B, too far takes pin C', () => {
    const close = play({
      clones: [DECOY, { actions: bumper(1070) }],
      finalPlayer: WAIT,
    }).log;
    assert.ok(!smashed(close, 'pin-B') && !smashed(close, 'pin-C'));
    const good = play({
      clones: [DECOY, { actions: bumper(1038) }],
      finalPlayer: WAIT,
    }).log;
    assert.ok(smashed(good, 'pin-B') && !smashed(good, 'pin-C'));
    const far = play({
      clones: [DECOY, { actions: bumper(1004) }],
      finalPlayer: WAIT,
    }).log;
    assert.ok(smashed(far, 'pin-B') && smashed(far, 'pin-C'));
  });

  void it('an untethered strike baited from P2 smashes pin C too', () => {
    for (const cx of [1205, 1225, 1250]) {
      const decoy2: WaypointAction[] = [
        { kind: 'runTo', x: 617 },
        { kind: 'waitUntil', tick: 222 },
        { kind: 'jumpTo', x: 840 },
        { kind: 'runTo', x: 1214 },
        { kind: 'runTo', x: cx },
      ];
      const { log } = play({
        clones: [DECOY, { actions: decoy2 }],
        finalPlayer: WAIT,
      });
      assert.ok(smashed(log, 'pin-B') && smashed(log, 'pin-C'), `cx ${cx}`);
    }
  });

  void it('engine rules: no turn at the tether end; stunned hounds are harmless', () => {
    // Tied without the yank, H2 strains facing west until it gnaws free.
    const sol = solveLevelWithScript(DAILY_022, {
      clones: [DECOY, { actions: bumper(1038, false) }],
      finalPlayer: [{ kind: 'waitUntil', tick: 900 }],
    });
    const sim = createInitialSimulation(DAILY_022, sol.ghostRuns);
    let tiedAt = -1;
    let freedAt = -1;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.events.some((e) => e.startsWith('chain-tied:'))) {
        tiedAt = sim.tick;
      }
      if (sim.events.includes('hound-gnawed-free:h2')) freedAt = sim.tick;
      const h2 = sim.sentinels.find((s) => s.id === 'h2')!;
      if (tiedAt > 0 && freedAt < 0) assert.equal(h2.hound!.facing, -1);
    }
    assert.ok(tiedAt > 0 && freedAt - tiedAt >= 238, `${tiedAt} ${freedAt}`);
    // You stun H2 and walk straight through it.
    const stunWalk: WaypointAction[] = [
      { kind: 'runTo', x: 617 },
      { kind: 'waitUntil', tick: 230 },
      { kind: 'jumpTo', x: 840 },
      { kind: 'runTo', x: 1214 },
      { kind: 'waitForHound', id: 'h2', x: 1100, dir: -1 },
      { kind: 'runTo', x: 1146 },
      { kind: 'face', dir: -1 },
      { kind: 'fire' },
      { kind: 'waitForHound', id: 'h2', mode: 'asleep', maxTicks: 60 },
      { kind: 'runTo', x: 900, maxTicks: 120 },
    ];
    const walk = play({ clones: [DECOY], finalPlayer: stunWalk });
    assert.equal(walk.sim.status, 'running');
    assert.ok(walk.sim.player.x + 14 < 910, 'you walked past the hound');
  });
});
