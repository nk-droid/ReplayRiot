import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_047, DAILY_047_SOLUTION } from '../shared/chambers/daily047';
import {
  gaolerKeyholeOpen,
  gaolerPhase,
  rehearsalClock,
} from '../shared/gaoler';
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

/**
 * Daily 47 · Gaoler's Flails: no secrets (the doc places no gold). These
 * checks pin the rehearsal instead: three flails on fixed clocks, a padlock
 * that names A + B, then B + C, then all three, two posts out of C's reach
 * and the brace plate as the third anchor, held for one second.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const echo1 = DAILY_047_SOLUTION.clones[0]!;
const echo2 = DAILY_047_SOLUTION.clones[1]!;

/** Plays a script and returns its events as `tick:event`, and the end. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  let open = -1;
  let shut = -1;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    const g = sim.gaoler;
    const def = gaolerPhase(level, 0);
    if (g && def && g.sealsBroken === 2 && !g.defeated) {
      const isOpen = gaolerKeyholeOpen(sim, g, def);
      if (isOpen && open < 0) open = sim.tick;
      if (!isOpen && open >= 0 && shut < 0) shut = sim.tick;
    }
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, events, verified, lock3: { open, shut } };
};

const at = (events: string[], event: string): number => {
  const e = events.find((x) => x.slice(x.indexOf(':') + 1) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};

/** Echo 1's script with its two C holds thrown from `x` (facing west). */
const holdCFrom = (x: number, third = 1536): Part['clones'][number] => ({
  roleLabel: `Ties A, then holds C from x ${x}`,
  actions: [
    { kind: 'runTo', x: 624 },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: 300 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'waitUntil', tick: 495 },
    { kind: 'runTo', x },
    { kind: 'face', dir: -1 },
    { kind: 'waitUntil', tick: 1140 },
    { kind: 'chain', action: 'fire' },
    { kind: 'waitUntil', tick: third },
    { kind: 'chain', action: 'fire' },
    { kind: 'wait', ticks: 4 },
  ],
});

void describe('Daily 47 · Gaoler’s Flails', () => {
  void it('opens A + B, then B + C, then all three, and the server verifies', () => {
    const { sim, events, verified, lock3 } = play(
      DAILY_047,
      DAILY_047_SOLUTION
    );
    assert.equal(sim.status, 'escaped', sim.failReason ?? '');
    assert.equal(verified, true);
    // Lock 1: echo 1 ties A at post 1, echo 2 ties B at post 2.
    assert.equal(at(events, 'gaoler-r-anchored:A:0:tie'), 311);
    assert.equal(at(events, 'gaoler-r-anchored:B:1:tie'), 369);
    assert.equal(at(events, 'gaoler-stagger:-1:1'), 445);
    // Lock 2: B tied again, C held from the brace for exactly one second.
    assert.equal(at(events, 'gaoler-r-anchored:B:1:tie'), 369);
    assert.ok(events.includes('1089:gaoler-r-anchored:B:1:tie'));
    assert.equal(at(events, 'gaoler-r-anchored:C:0:hold'), 1150);
    assert.equal(at(events, 'gaoler-stagger:-1:2'), 1173);
    assert.equal(at(events, 'gaoler-r-freed:C:snapped'), 1210);
    // Lock 3: you tie A yourself and still shoot it (three anchors, three
    // actors: the archer may have a chain on him here).
    assert.ok(events.includes('1511:gaoler-r-anchored:A:-1:tie'));
    assert.ok(events.includes('1546:gaoler-r-anchored:C:0:hold'));
    assert.ok(events.includes('1569:gaoler-r-anchored:B:1:tie'));
    assert.equal(lock3.open, 1569);
    assert.equal(at(events, 'gaoler-stagger:-1:3'), 1583);
    assert.equal(at(events, 'gaoler-defeated'), 1583);
    assert.equal(at(events, 'level-escaped'), 1905);
  });

  void it('opens the triple lock for 0.6 s: from B’s tie to C’s snap', () => {
    // Hold the third arrow and watch the keyhole: open 1569, shut 1606.
    const runner = DAILY_047_SOLUTION.finalPlayer;
    const lastWalk = runner.findLastIndex(
      (a) => a.kind === 'runTo' && a.x === 609
    );
    const { lock3 } = play(DAILY_047, {
      clones: DAILY_047_SOLUTION.clones,
      finalPlayer: [
        ...runner.slice(0, lastWalk),
        { kind: 'waitUntil', tick: 1650 },
      ],
    });
    assert.deepEqual(lock3, { open: 1569, shut: 1606 });
  });

  void it('needs both echoes: the triple lock takes three chains at once', () => {
    for (const keep of [echo1, echo2]) {
      const { sim } = play(DAILY_047, {
        clones: [keep],
        finalPlayer: DAILY_047_SOLUTION.finalPlayer,
      });
      assert.notEqual(sim.status, 'escaped');
    }
  });

  void it('keeps C out of reach of both posts', () => {
    // From either post's tie spot the hook clanks short of C's ring.
    for (const [x, dir] of [
      [656, 1],
      [1304, -1],
    ] as const) {
      const { events } = play(DAILY_047, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x, maxTicks: 400 },
          { kind: 'face', dir },
          { kind: 'waitUntil', tick: 430 },
          { kind: 'chain', action: 'fire' },
          { kind: 'wait', ticks: 30 },
        ],
      });
      assert.equal(at(events, 'chain-hooked:-1:shackle:flail-c-ring'), -1);
      assert.ok(events.some((e) => e.includes('chain-fired:-1')));
    }
  });

  void it('anchors C only for a body on the brace plate', () => {
    // Echo 1 holds C from the floor just west of the brace: nothing holds.
    const offBrace: Part = {
      clones: [holdCFrom(1100), echo2],
      finalPlayer: DAILY_047_SOLUTION.finalPlayer,
    };
    const off = play(DAILY_047, offBrace);
    assert.notEqual(off.sim.status, 'escaped');
    assert.ok(off.events.includes('1173:gaoler-snap:shut:-1'));
    assert.equal(at(off.events, 'gaoler-r-anchored:C:0:hold'), -1);
    // The same holds from a brace laid under that spot open every lock.
    const moved: LevelDef = {
      ...DAILY_047,
      braces: [{ id: 'brace-c', x: 1080, y: 420, width: 40 }],
    };
    assert.equal(play(moved, offBrace).sim.status, 'escaped');
    // And with no brace at all the intended run never anchors C.
    const bare = play({ ...DAILY_047, braces: [] }, DAILY_047_SOLUTION);
    assert.notEqual(bare.sim.status, 'escaped');
  });

  void it('snaps a brace hold after one second, so C is hooked late', () => {
    // Hooked at the start of C's rest, the hold snaps as B is tied.
    const early = play(DAILY_047, {
      clones: [holdCFrom(1140, 1499), echo2],
      finalPlayer: DAILY_047_SOLUTION.finalPlayer,
    });
    assert.notEqual(early.sim.status, 'escaped');
    assert.ok(early.events.includes('1583:gaoler-snap:shut:-1'));
  });

  void it('runs each flail on its own clock, and a freed one waits a cycle', () => {
    const r = DAILY_047.gaoler?.[0]?.rehearsal;
    assert.ok(r);
    const [a, , c] = r.flails;
    assert.ok(a && c);
    assert.equal(rehearsalClock(r, a, 257).mode, 'up');
    assert.equal(rehearsalClock(r, a, 258).mode, 'windup');
    assert.equal(rehearsalClock(r, a, 294).mode, 'slam');
    assert.equal(rehearsalClock(r, a, 300).mode, 'rest');
    assert.equal(rehearsalClock(r, a, 347).mode, 'rest');
    assert.equal(rehearsalClock(r, a, 348).mode, 'retract');
    assert.equal(rehearsalClock(r, c, 420).mode, 'rest');
    assert.equal(rehearsalClock(r, c, 1547).mode, 'rest');
    assert.equal(rehearsalClock(r, c, 1548).mode, 'retract');
    // A is ripped free at 491 (tied 311): it skips the 540 rest and is back
    // in its zone at 780.
    const sol = solveLevelWithScript(DAILY_047, DAILY_047_SOLUTION);
    const sim = createInitialSimulation(DAILY_047, sol.ghostRuns);
    const modes: Record<number, string> = {};
    for (const inp of sol.winningInputs) {
      const tick = sim.tick;
      if (tick > 790) break;
      stepSimulation(sim, inp);
      modes[tick] = sim.gaoler?.rehearsal?.flails[0]?.mode ?? '';
    }
    assert.equal(modes[500], 'retract');
    assert.equal(modes[540], 'up');
    assert.equal(modes[780], 'rest');
  });

  void it('flattens whoever stands in a zone as it slams', () => {
    const stand = (x: number): WaypointAction[] => [
      { kind: 'runTo', x },
      { kind: 'waitUntil', tick: 320 },
    ];
    const hit = play(DAILY_047, { clones: [], finalPlayer: stand(460) });
    assert.equal(hit.sim.status, 'failed');
    assert.equal(at(hit.events, 'player-died:gaoler'), 294);
    const clear = play(DAILY_047, { clones: [], finalPlayer: stand(560) });
    assert.equal(at(clear.events, 'player-died:gaoler'), -1);
  });
});
