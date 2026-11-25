import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_048, DAILY_048_SOLUTION } from '../shared/chambers/daily048';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_WIDTH,
  MOVE_SPEED,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 48 · Prior's Pull: no secrets (the doc places no gold). These
 * checks pin the design: both crates ratchet into the pylon on the halves'
 * beats, his in-breath reaches the floor only through a body on the copper
 * cap, a crate holds its seals only while it rests in the pylon, and the
 * last cycle needs three bodies at once. The cheese routes found in the
 * build stay closed (the doc's one-echo route, one actor running both
 * ratchets in turn, one actor untying both crates in the last cycle).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const tap = (action: 'fire' | 'tie' | 'untie'): WaypointAction => ({
  kind: 'chain',
  action,
});

const [anchor, westRatchet] = DAILY_048_SOLUTION.clones;

/** The East ratchet you run in the scripted solution (up to CE's last untie). */
const eastRatchet: WaypointAction[] = DAILY_048_SOLUTION.finalPlayer.slice(
  0,
  DAILY_048_SOLUTION.finalPlayer.findIndex(
    (a) => a.kind === 'waitUntil' && a.tick === 900
  )
);

/** Your Phase Break from the East half in the 1020 in-breath, then the door. */
const phaseBreak: WaypointAction[] = DAILY_048_SOLUTION.finalPlayer.slice(
  eastRatchet.length
);

/** The doc's cap-less field: every in-breath reaches the floor. */
const noCap: LevelDef = {
  ...DAILY_048,
  magnetPrior: (DAILY_048.magnetPrior ?? []).map((p) =>
    p.halves ? { ...p, halves: { ...p.halves, capSwitch: undefined } } : p
  ),
};

const run = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: Array<[number, string]> = [];
  const capFree: number[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([sim.tick, e]);
    if (!sim.activeSwitches.cap) capFree.push(sim.tick);
  }
  const escaped = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  const at = (ev: string): number[] =>
    events.filter(([, e]) => e === ev).map(([t]) => t);
  return { sol, sim, events, capFree, escaped, at };
};

void describe('Daily 48 · Prior’s Pull', () => {
  void it('ratchets both crates into the pylon on the beats, then breaks his gem', () => {
    const r = run(DAILY_048, DAILY_048_SOLUTION);
    assert.equal(r.sol.escaped, true, r.sol.failReason ?? '');
    assert.equal(r.escaped, true);
    // The anchor never leaves the cap, so no in-breath is lost.
    assert.deepEqual(r.capFree, []);
    assert.deepEqual(r.at('magnet-draw-lost:W'), []);
    assert.deepEqual(r.at('magnet-draw-lost:E'), []);
    // Each ratchet ties after a pull and unties before the next: West on
    // echo 2's chain (owner 1), East on yours (−1), a beat apart.
    const ties = r.events
      .filter(([, e]) => e.startsWith('chain-tied:'))
      .map(([, e]) => e);
    assert.deepEqual(ties, [
      'chain-tied:1:post:pw1',
      'chain-tied:-1:post:pe1',
      'chain-tied:1:post:pw2',
      'chain-tied:-1:post:pe2',
    ]);
    // CW goes in at 760 and CE at 830, before the West throw at 840.
    assert.deepEqual(r.at('magnet-home:cw'), [760]);
    assert.deepEqual(r.at('magnet-home:ce'), [830]);
    assert.deepEqual(r.at('magnet-cracked'), [830]);
    assert.deepEqual(r.at('magnet-out:cw'), []);
    // The gem breaks in the East in-breath (1020–1079).
    const [won] = r.at('magnet-defeated');
    assert.ok(won !== undefined && won >= 1020 && won < 1080, `${won}`);
    assert.equal(r.sim.magnetPrior?.sealsBroken, 5);
  });

  void it('pulls nothing without a body on the cap (the doc’s one-echo route)', () => {
    // Echo 1 runs the West ratchet, you the East, then you shoot.
    const oneEcho: Part = {
      clones: westRatchet ? [westRatchet] : [],
      finalPlayer: [...eastRatchet, ...phaseBreak],
    };
    const real = run(DAILY_048, oneEcho);
    assert.equal(real.escaped, false);
    assert.ok(real.at('magnet-draw-lost:W').length > 0);
    assert.deepEqual(real.at('magnet-home:cw'), []);
    // On the doc's field (no cap) that one echo was enough.
    assert.equal(run(noCap, oneEcho).escaped, true);
  });

  void it('throws a crate back out of the pylon unless the other is in by then', () => {
    // With the anchor on the cap you run the West ratchet, then the East.
    const westThenEast: Part = {
      clones: anchor ? [anchor] : [],
      finalPlayer: [
        ...(westRatchet?.actions ?? []),
        // Over CW and the pylon, then the East ratchet a cycle later.
        { kind: 'jumpTo', x: 830 },
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'runTo', x: 1620 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'waitUntil', tick: 1028 },
        { kind: 'jumpTo', x: 1660 },
        { kind: 'runTo', x: 1520 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 1100 },
        tap('fire'),
        tap('tie'),
        { kind: 'waitUntil', tick: 1210 },
        tap('untie'),
        { kind: 'waitUntil', tick: 1270 },
        { kind: 'runTo', x: 1340 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 1340 },
        tap('fire'),
        tap('tie'),
        { kind: 'waitUntil', tick: 1450 },
        tap('untie'),
        { kind: 'wait', ticks: 150 },
      ],
    };
    const r = run(DAILY_048, westThenEast);
    assert.equal(r.escaped, false);
    // CW is in at 772 and thrown out by the West throw at 840 …
    assert.deepEqual(r.at('magnet-home:cw'), [772]);
    assert.deepEqual(r.at('magnet-out:cw'), [841]);
    // … and CE, in at 1550, by the East throw at 1620: never both at once.
    assert.deepEqual(r.at('magnet-home:ce'), [1550]);
    assert.deepEqual(r.at('magnet-out:ce'), [1621]);
    assert.deepEqual(r.at('magnet-cracked'), []);
    assert.equal(r.sim.magnetPrior?.sealsBroken, 0);
  });

  void it('keeps his gem behind the halo, then open only to a half breathing in', () => {
    // Before the crates crack it, his halo snaps a curving arrow.
    const early = run(DAILY_048, {
      clones: anchor ? [anchor] : [],
      finalPlayer: [
        { kind: 'runTo', x: 1160 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 305 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.deepEqual(
      early.events.filter(([, e]) => e.startsWith('magnet-snap')),
      [[348, 'magnet-snap:nails:-1']]
    );
    // After it, the scripted shot loosed 35 ticks late reaches the gem as
    // the East in-breath ends (1080): it snaps.
    const late = run(DAILY_048, {
      clones: DAILY_048_SOLUTION.clones,
      finalPlayer: DAILY_048_SOLUTION.finalPlayer.map((a) =>
        a.kind === 'waitUntil' && a.tick === 1005 ? { ...a, tick: 1040 } : a
      ),
    });
    assert.deepEqual(late.at('magnet-cracked'), [830]);
    assert.deepEqual(late.at('magnet-snap:closed:-1'), [1095]);
    assert.deepEqual(late.at('magnet-defeated'), []);
    assert.equal(late.escaped, false);
  });

  void it('puts the last-cycle knots too far apart for one actor to untie both', () => {
    // In the last cycle CW can be untied no earlier than the end of the
    // West throw before its pull (60 ticks before it), and CE must be in
    // before the next West throw (120 ticks after it). A tie at PE2 holds
    // CE at most chain + tie slack (224 px) from its knot, plus half a
    // crate, so it still needs that far to the face at 240 px/s.
    const window = (level: LevelDef): number => {
      const knot = (id: string) =>
        (level.posts ?? []).find((p) => p.id === id)?.x ?? 0;
      const homeCentre = 1000;
      const need = Math.max(0, (knot('pe2') - 224 - 20 - homeCentre) / 4);
      return 60 + 120 - Math.ceil(need);
    };
    // The dash: from in reach of PW2's knot to in reach of PE2's, over the pylon.
    const dash = (level: LevelDef): number => {
      const knot = (id: string) =>
        (level.posts ?? []).find((p) => p.id === id)?.x ?? 0;
      const from = knot('pw2') + 24;
      const to = knot('pe2') - 24;
      const part: Part = {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: from },
          { kind: 'waitUntil', tick: 200 },
          { kind: 'runTo', x: 850 },
          { kind: 'jumpTo', x: 1070 },
          { kind: 'runTo', x: to + 2, maxTicks: 400 },
        ],
      };
      const sol = solveLevelWithScript(level, part);
      const sim: SimulationState = createInitialSimulation(level, []);
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        if (sim.tick > 200 && sim.player.x + ACTOR_WIDTH / 2 >= to) {
          return sim.tick - 200;
        }
      }
      return Infinity;
    };
    const flat = (level: LevelDef): number => {
      const knot = (id: string) =>
        (level.posts ?? []).find((p) => p.id === id)?.x ?? 0;
      return (knot('pe2') - 24 - (knot('pw2') + 24)) / (MOVE_SPEED / 60);
    };
    const real = dash(DAILY_048);
    assert.ok(real >= Math.floor(flat(DAILY_048)), `${real}`);
    assert.ok(real > window(DAILY_048), `${real} vs ${window(DAILY_048)}`);
    // With the doc's knots (PW2 680, PE2 1280) it fitted.
    const doc: LevelDef = {
      ...DAILY_048,
      posts: (DAILY_048.posts ?? []).map((p) =>
        p.id === 'pw2'
          ? { ...p, x: 680 }
          : p.id === 'pe2'
            ? { ...p, x: 1280 }
            : p
      ),
    };
    assert.ok(dash(doc) <= window(doc), `${dash(doc)} vs ${window(doc)}`);
  });
});
