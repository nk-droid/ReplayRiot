import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun } from '../shared/api';
import { DAILY_083, DAILY_083_SOLUTION } from '../shared/chambers/daily083';
import { STAGE_134 } from '../shared/chambers/stage134';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  quickhandBar,
  quickhandSealCount,
  quickhandSealsIntact,
} from '../shared/quickhandRegent';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 83 · Regent's Hands: no secrets (the doc places no gold). These
 * checks pin the remix instead: two hands that each hold one arrow, the
 * third bow's arrow that gets through, the tracking throwback and the
 * column that stops it, the tie that keeps a hand full, the hasted holds,
 * the crate slam that only dazes him, and the cheeses found in the build
 * (one bow volleying alone, an echo shielded by the doc's solid pylon top,
 * the doc's crate already in his lane) staying closed.
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_083_SOLUTION.segments ?? [];
const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
const runnerOf = (segment: number): WaypointAction[] =>
  parts[segment]?.finalPlayer ?? [];

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_083,
  onTick: (sim: SimulationState) => void = () => {}
): {
  sim: SimulationState;
  events: string[];
  escaped: boolean;
  ghostRuns: GhostRun[];
  inputs: number[];
} => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    onTick(sim);
  }
  return {
    sim,
    events,
    escaped: sol.escaped,
    ghostRuns: sol.ghostRuns,
    inputs: sol.winningInputs,
  };
};

const body = (e: string): string => e.slice(e.indexOf(':') + 1);
const at = (events: string[], event: string): number => {
  const e = events.find((x) => body(x) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const has = (events: string[], prefix: string): boolean =>
  events.some((x) => body(x).startsWith(prefix));
const count = (events: string[], prefix: string): number =>
  events.filter((x) => body(x).startsWith(prefix)).length;
const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

const crossWest: WaypointAction[] = [
  { kind: 'runTo', x: 300 },
  { kind: 'jumpTo', x: 460 },
];
const upWest: WaypointAction[] = [
  { kind: 'jumpTo', x: 500 },
  { kind: 'jumpTo', x: 540 },
];
/** You wait on the west deck, out of everything. */
const idle = (until: number): WaypointAction[] => [
  { kind: 'runTo', x: 150 },
  wait(until),
];
/** Echo 1 without its step down behind the column. */
const noDuck = (c: Clone): Clone => ({
  actions: c.actions.filter((a) => !(a.kind === 'runTo' && a.x === 500)),
});

void describe('Daily 83 · Regent’s Hands', () => {
  void it('both phases of the scripted solution clear and verify, no echo is shot', () => {
    const lengths: number[] = [];
    for (let seg = 0; seg < 2; seg += 1) {
      const r = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(r.escaped, true, `phase ${seg + 1} clears`);
      const v = verifyRun(DAILY_083, r.ghostRuns, r.inputs, { segment: seg });
      assert.equal(v.escaped, true, `phase ${seg + 1} verifies`);
      assert.equal(has(r.events, 'clone-shot'), false, 'no echo is shot');
      lengths.push(r.inputs.length);
    }
    assert.deepEqual(lengths, [988, 1662]);
  });

  void it('Two Hands: two decoys fill his hands, the third arrow lands; then the tie and the Break', () => {
    const r = play(0, clonesOf(0), runnerOf(0));
    const e = r.events;
    // Cycle 2: left hand, right hand, then yours gets through in his winding.
    assert.equal(at(e, 'quickhand-catch:0:-1:0'), 558);
    assert.equal(at(e, 'quickhand-catch:1:1:0'), 581);
    assert.equal(at(e, 'quickhand-through:full:-1'), 603);
    assert.equal(at(e, 'quickhand-seal:ordinary:volley:-1:1'), 618);
    // He doesn't drop them: both are thrown 90 ticks after their catch and
    // snap on the columns the echoes stepped behind.
    assert.equal(at(e, 'quickhand-throw:0:-1'), 558 + 90);
    assert.equal(at(e, 'quickhand-throw:1:1'), 581 + 90);
    assert.equal(at(e, 'quickhand-throw-snap:558:293'), 676);
    assert.equal(at(e, 'quickhand-throw-snap:1362:293'), 699);
    // Cycle 3: the tie, the other hand, the Break.
    assert.equal(at(e, 'quickhand-catch:0:-1:0') < 900, true);
    assert.equal(at(e, 'quickhand-tangle:-1:-1'), 945);
    assert.equal(at(e, 'quickhand-seal:break:tangle:-1:2'), 988);
    assert.equal(has(e, 'quickhand-hex-mark'), false, 'no echo in his ring');
  });

  void it('Quickening: the crate slam only dazes him; dazed, any arrow is the Break; two overheat volleys', () => {
    const r = play(1, clonesOf(1), runnerOf(1));
    const e = r.events;
    assert.equal(at(e, 'quickhand-slam:ic:633'), 241);
    assert.equal(has(e, 'quickhand-seal:break:slam:ic'), false, 'no seal yet');
    // Dazed he can't catch: your lone arrow passes and is the Break.
    assert.equal(at(e, 'quickhand-through:blind:-1'), 268);
    assert.equal(at(e, 'quickhand-seal:break:slam:-1:1'), 282);
    assert.equal(at(e, 'quickhand-seal:ordinary:volley:-1:2'), 919);
    assert.equal(at(e, 'quickhand-seal:ordinary:volley:-1:3'), 1408);
    assert.equal(at(e, 'quickhand-defeated'), 1408);
    assert.equal(at(e, 'level-escaped'), 1662);
    // Overheated, hands hold 90 again.
    assert.equal(at(e, 'quickhand-throw:0:-1'), 858 + 90);
  });

  void it('five seals, two then three; the bar reads the remix', () => {
    assert.equal(quickhandSealCount(DAILY_083), 5);
    assert.equal(quickhandSealCount(STAGE_134), 12, 'stage 134 keeps 12');
    assert.equal(
      STAGE_134.quickhand?.some((p) => p.hands),
      false,
      'stage 134 has no remix'
    );
    const sim = createInitialSimulation(DAILY_083, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(quickhandSealsIntact(sim).filter(Boolean).length, 5);
    assert.match(quickhandBar(sim).status, /two hands/);
    for (let t = 0; t < 250; t += 1) stepSimulation(sim, 0);
    assert.match(
      quickhandBar(sim).status,
      /Two Hands · Winding · fill both hands, then a third arrow \+ tie the hand that holds/
    );
  });

  void it('one bow never fills both hands: alone or with one echo, the third arrow is swatted', () => {
    // You fire both decoys from pylon W's column and the third from post PW.
    const solo = play(
      0,
      [],
      [
        ...crossWest,
        ...upWest,
        { kind: 'face', dir: 1 },
        wait(525),
        { kind: 'fire' },
        wait(556),
        { kind: 'fire' },
        { kind: 'runTo', x: 600 },
        { kind: 'runTo', x: 700 },
        { kind: 'runTo', x: 774 },
        { kind: 'face', dir: 1 },
        wait(578),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 80 },
      ]
    );
    assert.equal(at(solo.events, 'quickhand-catch:-1:-1:0'), 558);
    assert.equal(at(solo.events, 'quickhand-swat:-1'), 589);
    assert.equal(has(solo.events, 'quickhand-seal'), false);
    // Echo 1's decoy and two of yours: your second is swatted.
    const one = play(
      0,
      [clonesOf(0)[0]!],
      [
        ...crossWest,
        { kind: 'runTo', x: 774 },
        { kind: 'face', dir: 1 },
        wait(545),
        { kind: 'fire', up: true },
        wait(578),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 80 },
      ]
    );
    assert.equal(has(one.events, 'quickhand-catch:0:-1'), true);
    assert.equal(has(one.events, 'quickhand-catch:-1:1'), true);
    assert.equal(has(one.events, 'quickhand-swat:-1'), true);
    assert.equal(has(one.events, 'quickhand-through:full'), false);
    assert.equal(has(one.events, 'quickhand-seal'), false);
  });

  void it('your arrow is caught if it arrives before either decoy', () => {
    const r = play(0, clonesOf(0), [
      ...crossWest,
      { kind: 'runTo', x: 774 },
      { kind: 'face', dir: 1 },
      wait(500),
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 200 },
    ]);
    assert.equal(at(r.events, 'quickhand-catch:-1:-1:0'), 528);
    // Echo 2's decoy is now the third arrow, and early: no seal.
    assert.equal(has(r.events, 'quickhand-seal'), false);
    assert.equal(r.sim.failCause, 'quickhand', 'and it comes back at you');
  });

  void it('the throwback tracks its archer until the lock: safe at the catch is not enough', () => {
    // Echo 1 fires, steps down behind the column before the catch, then
    // climbs back onto it before the aim locks (36 ticks before the throw).
    const echo: Clone = {
      actions: [
        ...crossWest,
        ...upWest,
        { kind: 'face', dir: 1 },
        wait(525),
        { kind: 'fire' },
        { kind: 'runTo', x: 500 },
        wait(560),
        { kind: 'jumpTo', x: 540 },
        { kind: 'wait', ticks: 120 },
      ],
    };
    const aims: Array<{ tick: number; y: number; echoY: number }> = [];
    const r = play(0, [echo], idle(720), DAILY_083, (sim) => {
      const h = sim.quickhand?.held[0];
      if (h) {
        aims.push({
          tick: sim.tick,
          y: Math.round(h.aim.y),
          echoY: Math.round(sim.ghosts[0]!.y + 19),
        });
      }
    });
    const caught = at(r.events, 'quickhand-catch:0:-1:0');
    assert.equal(caught, 558);
    // At the catch the line ran to the step behind the column (y 291) ...
    assert.equal(aims[0]!.y, 291);
    // ... then followed the echo up, and froze at the lock.
    const lock = caught + 90 - 36;
    const atLock = aims.find((a) => a.tick === lock)!;
    assert.equal(atLock.y, 221, 'it locks on the column top');
    assert.equal(aims.at(-1)!.y, 221);
    assert.equal(has(r.events, 'clone-shot:0:throwback'), true, 'shot');
  });

  void it('an echo on the column through its lock is shot; the doc’s solid pylon top would have shielded it', () => {
    const r = play(0, [noDuck(clonesOf(0)[0]!), clonesOf(0)[1]!], runnerOf(0));
    assert.equal(at(r.events, 'clone-shot:0:throwback'), 677);
    assert.equal(r.escaped, false, 'cycle 3 lacks its first decoy');
    // The doc's pylon top as one block: the line from his hand to its far
    // end clips the block's own corner, so the echo never has to duck.
    const solid: LevelDef = {
      ...DAILY_083,
      platforms: [
        ...DAILY_083.platforms.filter(
          (p) => p.id !== 'pw-col' && p.id !== 'pw-top'
        ),
        {
          id: 'pw-top',
          x: 520,
          y: 240,
          width: 120,
          height: 70,
          style: 'stone',
        },
      ],
    };
    const lab = play(
      0,
      [noDuck(clonesOf(0)[0]!), clonesOf(0)[1]!],
      runnerOf(0),
      solid
    );
    assert.equal(has(lab.events, 'clone-shot'), false);
    assert.equal(lab.escaped, true, 'it cleared without ducking');
  });

  void it('the tie keeps a hand full for 240 ticks; without it the second volley earns nothing', () => {
    let span = -1;
    play(0, clonesOf(0), runnerOf(0), DAILY_083, (sim) => {
      const t = sim.quickhand?.tangle;
      if (t && span < 0) span = t.until - t.at;
    });
    assert.equal(span, 240, 'Tempered Links: 120 × 2');
    const untied = runnerOf(0).filter(
      (a) => a.kind !== 'chain' && a.kind !== 'waitForRegent'
    );
    const r = play(0, clonesOf(0), untied);
    assert.equal(count(r.events, 'quickhand-seal:ordinary'), 1);
    assert.equal(has(r.events, 'quickhand-through:full:-1'), true);
    assert.equal(has(r.events, 'quickhand-spring:stagger'), true);
    assert.equal(has(r.events, 'quickhand-seal:break'), false);
    assert.equal(r.escaped, false);
  });

  void it('hasted, a hand holds only 60 ticks; unslammed at his perch, he hexes pylon W', () => {
    // On pylon W's column through cycle 1, with no crate in his lane: from
    // his west perch the column is in his ring.
    const early: Clone = {
      actions: [...crossWest, ...upWest, wait(300)],
    };
    const hexed = play(1, [early], idle(300));
    assert.equal(at(hexed.events, 'quickhand-hex-mark:0'), 241);
    assert.equal(at(hexed.events, 'quickhand-hex:0'), 286);
    // Echo 1 climbs after his hex, then fires early in cycle 2's haste,
    // before his dash.
    const echo: Clone = {
      actions: [
        { kind: 'runTo', x: 150 },
        wait(250),
        ...crossWest,
        ...upWest,
        { kind: 'face', dir: 1 },
        wait(598),
        { kind: 'fire' },
        { kind: 'runTo', x: 500 },
        wait(720),
      ],
    };
    const r = play(1, [echo], idle(720));
    assert.equal(has(r.events, 'quickhand-hex-mark'), false);
    const caught = at(r.events, 'quickhand-catch:0:-1:0');
    assert.ok(caught > 616 && caught < 710, `caught hasted (${caught})`);
    assert.equal(at(r.events, 'quickhand-throw:0:-1'), caught + 60);
  });

  void it('the crate must be reeled in: left alone his dash reaches its perch; in his lane it would be a free slam', () => {
    const r = play(1, [], idle(400));
    assert.equal(has(r.events, 'quickhand-slam'), false);
    assert.equal(at(r.events, 'quickhand-perch:600'), 242);
    // The doc's crate stood in his lane: slammed with no one touching it.
    const lane: LevelDef = {
      ...DAILY_083,
      crates: [{ id: 'ic', x: 540, y: 400, size: 40, material: 'iron' }],
    };
    const lab = play(1, [], idle(400), lane);
    assert.equal(at(lab.events, 'quickhand-slam:ic:640'), 241);
  });

  void it('echo 2 hexed on pylon E in cycle 2 fires late and your arrow is caught', () => {
    const e2 = clonesOf(1)[1]!.actions;
    const hide = e2.findIndex((a) => a.kind === 'jumpTo' && a.x === 1660);
    const shot = e2.findIndex((a) => a.kind === 'face');
    const stay: Clone = {
      actions: [
        ...e2.slice(0, hide),
        { kind: 'runTo', x: 1430 },
        { kind: 'jumpTo', x: 1460 },
        { kind: 'jumpTo', x: 1420 },
        { kind: 'jumpTo', x: 1380 },
        ...e2.slice(shot),
      ],
    };
    const r = play(1, [clonesOf(1)[0]!, stay], runnerOf(1));
    assert.equal(at(r.events, 'quickhand-hex:1'), 766);
    assert.equal(at(r.events, 'shot-fired:1:stun:0'), 928);
    assert.equal(at(r.events, 'quickhand-catch:-1:1:0'), 906);
    assert.equal(has(r.events, 'quickhand-seal:ordinary'), false);
  });
});
