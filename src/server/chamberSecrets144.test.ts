import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_144, STAGE_144_SOLUTION } from '../shared/chambers/stage144';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const ECHO_1 = STAGE_144_SOLUTION.clones[0]!;
const ECHO_2 = STAGE_144_SOLUTION.clones[1]!;
const RUN = STAGE_144_SOLUTION.finalPlayer;

/** Solves a script, replays it like the server and logs every event. */
const play = (
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = STAGE_144
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer });
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
  const events: Array<{ tick: number; e: string }> = [];
  let onGrate = false;
  let dropped = false;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push({ tick: sim.tick, e });
    if (sim.player.groundId === 'cj-grate') onGrate = true;
    // In the chute's shaft, under the grate (x 860–940, y 472–540).
    const cx = sim.player.x + 14;
    const feet = sim.player.y + 38;
    if (cx > 860 && cx < 940 && feet > 472 && feet < 540) dropped = true;
  }
  const at = (prefix: string): number =>
    events.find((x) => x.e.startsWith(prefix))?.tick ?? -1;
  const has = (prefix: string): boolean => at(prefix) >= 0;
  return { sol, v, sim, events, at, has, onGrate, dropped };
};

const DEATHS = [
  'clone-died',
  'clone-shot',
  'clone-shattered',
  'clone-lost',
  'clone-petrified',
];

/** Index of the first waypoint matching a test. */
const indexOf = (
  acts: WaypointAction[],
  test: (a: WaypointAction) => boolean
): number => {
  const i = acts.findIndex(test);
  assert.ok(i >= 0, 'waypoint not found');
  return i;
};

const tieAt = indexOf(RUN, (a) => a.kind === 'chain' && a.action === 'tie');
const sightAt = indexOf(RUN, (a) => a.kind === 'waitForTurret');

/** Skips the lock: you never touch your chain. */
const NO_LOCK = RUN.filter((a) => a.kind !== 'chain');

/** Echo 2 as recorded up to E3, then a dash for the key and straight back. */
const DASH: Clone = {
  actions: [
    ...ECHO_2.actions.slice(
      0,
      indexOf(ECHO_2.actions, (a) => a.kind === 'jumpTo' && a.x === 1540) + 1
    ),
    { kind: 'runTo', x: 1669 },
    { kind: 'runTo', x: 1495 },
  ],
};
const liftAt = indexOf(RUN, (a) => a.kind === 'waitForMover');

/** After the lock: Quick-Release, Anchor ao-G, swing to the case, the gold. */
const GOLD_ROUTE: WaypointAction[] = [
  ...RUN.slice(0, tieAt + 1),
  { kind: 'runTo', x: 1600 },
  { kind: 'chain', action: 'recall', dir: -1 },
  { kind: 'runTo', x: 960 },
  { kind: 'jumpTo', x: 820 },
  { kind: 'runTo', x: 520 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 22 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 42 },
  { kind: 'waitForChain', until: 'swinging', maxTicks: 60 },
  { kind: 'pump', times: 1, dir: -1 },
  { kind: 'waitForSwing', dir: -1, angleDeg: 30, maxTicks: 200 },
  { kind: 'chain', action: 'release' },
  { kind: 'runTo', x: 180 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', arrow: 'heavy' },
  { kind: 'runTo', x: 135 },
  { kind: 'runTo', x: 300 },
  { kind: 'runTo', x: 900 },
  { kind: 'runTo', x: 720 },
  { kind: 'jumpTo', x: 470 },
  { kind: 'runTo', x: 66 },
];

/**
 * One echo: it binds, rides up and waits at the stair's foot; you hop on
 * its head, ride its hop to E2, jump to the case ledge and go for the key.
 */
const carrier: Clone = {
  actions: [
    ...ECHO_1.actions.slice(
      0,
      indexOf(ECHO_1.actions, (a) => a.kind === 'jumpTo' && a.x === 1314)
    ),
    { kind: 'waitUntil', tick: 700 },
    { kind: 'jumpTo', x: 1314 },
    { kind: 'waitUntil', tick: 740 },
    { kind: 'jumpTo', x: 1466 },
  ],
};
const RIDER: WaypointAction[] = [
  ...RUN.slice(0, liftAt + 6),
  { kind: 'runTo', x: 1270 },
  { kind: 'jumpTo', x: 1290 },
  { kind: 'waitUntil', tick: 752 },
  { kind: 'walk', dir: 1, ticks: 4 },
  { kind: 'wait', ticks: 30 },
  { kind: 'jumpTo', x: 1620 },
  { kind: 'runTo', x: 1690 },
  { kind: 'wait', ticks: 10 },
];

void describe('Stage 144 (Crown Jewels)', () => {
  void it('clears, verifies, needs both echoes, and nobody dies', () => {
    const r = play(STAGE_144_SOLUTION.clones, RUN);
    assert.equal(r.v.escaped, true, r.v.failReason);
    assert.notEqual(r.v.goldFragmentCollected, true);
    for (const d of DEATHS) assert.equal(r.has(d), false, d);
    r.sol.ghostRuns.forEach((_, drop) => {
      const fewer = r.sol.ghostRuns.filter((__, k) => k !== drop);
      assert.equal(
        verifyRun(STAGE_144, fewer, r.sol.winningInputs).escaped,
        false,
        `without echo ${drop + 1}`
      );
    });
  });

  void it("echo 1's Bind holds the weight on PB and the lift up", () => {
    const r = play(STAGE_144_SOLUTION.clones, RUN);
    const bound = r.at('chain-bound:0:weight:HW-L:post:pst-L');
    assert.ok(bound > 0);
    assert.ok(r.at('mover-end:lift-J') > bound);
    // PB never lets go after the Bind, and nobody else's chain binds.
    assert.equal(
      r.events.some((x) => x.e === 'switch-off:PB' && x.tick > bound),
      false
    );
    assert.equal(r.has('chain-bound:-1'), false);
    assert.equal(r.has('chain-bound:1'), false);
  });

  void it('echo 2 takes the key while the cupola is open; you drop the chute', () => {
    const r = play(STAGE_144_SOLUTION.clones, RUN);
    const open = r.at('glass-break:cup-w');
    const key = r.at('key-collected');
    const shut = r.at('glass-regrow:cup-w');
    assert.ok(open > 0 && key > open && shut > key, `${open} ${key} ${shut}`);
    // Echo 2 is the one at the key.
    const g = r.sim.ghosts[1]!;
    assert.ok(r.sim.keyCollected);
    assert.ok(g.alive && g.y + 38 === 180, 'echo 2 stands on E3');
    // The mote is unmade, the turret tied off at pst-T before the pickup.
    assert.ok(r.at('mote-destroyed:mt-J:-1') > 0);
    assert.ok(r.at('chain-tied:-1:post:pst-T') > 0);
    const locked = r.at('turret-locked:TU');
    assert.ok(locked > 0 && locked < key, `${locked} ${key}`);
    // Home through the one-way grate: you fell through it, never stood on it.
    assert.equal(r.onGrate, false);
    assert.equal(r.dropped, true);
  });

  void it('without the Resonance the mote turns echo 2 feral', () => {
    const noRes = RUN.filter(
      (a) => !(a.kind === 'fire' && a.arrow === 'resonance')
    );
    const r = play(STAGE_144_SOLUTION.clones, noRes);
    assert.ok(r.has('clone-fractured:1:feral'));
    assert.equal(r.v.escaped, false);
  });

  void it('skipping the lock fails: echo 2 is shot and the key flies back', () => {
    // As recorded, and with echo 2 dashing straight back out after the key.
    for (const clones of [STAGE_144_SOLUTION.clones, [ECHO_1, DASH]]) {
      const r = play(clones, NO_LOCK);
      const key = r.at('key-collected');
      assert.ok(key > 0, 'echo 2 reached the key');
      assert.ok(r.at('turret-fired:TU') > 0);
      assert.ok(r.at('clone-shot:1:TU') > key);
      assert.ok(r.has('key-returned:1'));
      assert.equal(r.sim.keyCollected, false);
      assert.equal(r.v.escaped, false);
    }
  });

  void it("the doc's timed Stun from under the turret is an equal answer", () => {
    const stun: WaypointAction[] = [
      ...RUN.slice(0, sightAt + 1),
      { kind: 'wait', ticks: 5 },
      { kind: 'fire', up: true },
      ...RUN.slice(tieAt + 1),
    ];
    const r = play(STAGE_144_SOLUTION.clones, stun);
    assert.ok(r.has('turret-stunned:TU'));
    assert.equal(r.v.escaped, true, r.v.failReason);
    for (const d of DEATHS) assert.equal(r.has(d), false, d);
  });

  void it('the gold: Quick-Release, Anchor ao-G, swing onto the case ledge, Heavy the pane', () => {
    const r = play(STAGE_144_SOLUTION.clones, GOLD_ROUTE);
    assert.equal(r.v.escaped, true, r.v.failReason);
    assert.equal(r.v.goldFragmentCollected, true);
    assert.ok(r.has('chain-recalled:-1'));
    assert.ok(
      r.has('anchor-embedded:anchor-1:-1') && r.has('glass-break:jc-e')
    );
    // Echo 2 was out of the freed turret's reach: nobody dies for it.
    for (const d of DEATHS) assert.equal(r.has(d), false, d);
  });

  void it('one echo carrying you up the stair puts you by the key but not at it', () => {
    const lined = play([carrier], RIDER);
    assert.equal(lined.sim.keyCollected, false);
    // Without the amber lining the same ride takes the key.
    const bare: LevelDef = {
      ...STAGE_144,
      platforms: STAGE_144.platforms.filter((p) => !p.id.startsWith('cup-in')),
    };
    const open = play([carrier], RIDER, bare);
    assert.ok(open.has('key-collected'));
  });
});
