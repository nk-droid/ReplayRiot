import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_041,
  DAILY_041_SOLUTION,
  echoStepToCl2,
  haulToCl1,
} from '../shared/chambers/daily041';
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
 * daily-041 · The Gauntlet Clock: no secrets (the doc places no gold). These
 * checks pin the pendulum shaft's purify-then-shoot (every hoppable frozen
 * echo covers the line from CL3, and TBH's timer outlasts only a shot from
 * CL3) and keep the closed routes closed: an echo lighting TBH as it falls,
 * the doc's taller field, one echo, echo 1 shooting from CL1, the west
 * lift on one body, and the clock face without an echo.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
type Clone = Part['clones'][number];

const verified = (level: LevelDef, part: Part, segment = 0): boolean => {
  const sol = solveLevelWithScript(level, part, segment);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment })
    .escaped;
};

/** Plays a part and returns its events (tick:event). */
const events = (level: LevelDef, part: Part, segment = 0): string[] => {
  const sol = solveLevelWithScript(level, part, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const out: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push(`${sim.tick}:${e}`);
  }
  return out;
};

const seg = (i: number): Part => DAILY_041_SOLUTION.segments![i]!;

const stepEcho: Clone = {
  actions: [
    ...haulToCl1,
    { kind: 'runTo', x: 905 },
    { kind: 'wait', ticks: 300 },
  ],
};

/** Echo 2 stands in FC at CL2's east end, then walks off `walk` ticks later. */
const stallEcho = (wait: number): Clone => ({
  actions: [
    ...haulToCl1,
    ...echoStepToCl2,
    { kind: 'runTo', x: 975 },
    { kind: 'wait', ticks: wait },
    { kind: 'walk', dir: 1, ticks: 30 },
    { kind: 'wait', ticks: 60 },
  ],
});

const toCl2: WaypointAction[] = [
  { kind: 'wait', ticks: 20 },
  ...haulToCl1,
  ...echoStepToCl2,
  { kind: 'runTo', x: 985 },
];

/** Its head, then CL3. */
const hop = (head: number): WaypointAction[] => [
  { kind: 'waitForClone', clone: 1, strain: 'stall' },
  { kind: 'jumpTo', x: head },
  { kind: 'jumpTo', x: 1330 },
];

const chimney: WaypointAction[] = [
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1390 },
  { kind: 'face', dir: -1 },
  { kind: 'fire', up: true },
  { kind: 'jumpTo', x: 1355 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1375 },
  { kind: 'jumpTo', x: 1300 },
  { kind: 'runTo', x: 960, maxTicks: 200 },
];

void describe('Daily 41 · The Gauntlet Clock', () => {
  void it('freezes echo 2 over the gap, purifies it, lights TBH and climbs', () => {
    const sol = solveLevelWithScript(DAILY_041, DAILY_041_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const ev = events(DAILY_041, seg(0));
    const at = (name: string): number => {
      const hit = ev.find((e) => e.endsWith(`:${name}`));
      assert.ok(hit, `missing ${name}`);
      return Number(hit.split(':')[0]);
    };
    assert.equal(at('clone-fractured:1:stall'), 223);
    // Resonance on the frozen echo, then TBH: the hatch is open for the climb.
    assert.ok(at('clone-purified:1') < at('target-lit:tbh'));
    assert.ok(at('target-lit:tbh') < at('beacon-lit:0'));
    assert.equal(at('beacon-lit:0'), 859);
    assert.ok(at('target-out:tbh') > at('arrow-stuck:pc:1'));
    assert.equal(at('level-escaped'), 859);
    assert.equal(verified(DAILY_041, seg(1), 1), true);
  });

  void it('snaps a Stun Arrow on the frozen echo: Resonance comes first', () => {
    const part: Part = {
      clones: [stepEcho, stallEcho(36)],
      finalPlayer: [
        ...toCl2,
        ...hop(1075),
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        ...chimney,
      ],
    };
    const ev = events(DAILY_041, part);
    assert.ok(ev.some((e) => e.endsWith(':shot-hit-clone:1:stun')));
    assert.ok(!ev.some((e) => e.endsWith(':target-lit:tbh')));
    assert.equal(verified(DAILY_041, part), false);
  });

  void it('puts every freeze you can hop to CL3 from in the line', () => {
    let reached = 0;
    for (const wait of [33, 34, 36, 38, 40]) {
      for (const head of [1060, 1075]) {
        const part: Part = {
          clones: [stepEcho, stallEcho(wait)],
          finalPlayer: [
            ...toCl2,
            ...hop(head),
            { kind: 'face', dir: -1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 40 },
          ],
        };
        const sol = solveLevelWithScript(DAILY_041, part);
        const sim = createInitialSimulation(DAILY_041, sol.ghostRuns);
        let onCl3 = false;
        for (const inp of sol.winningInputs) {
          stepSimulation(sim, inp);
          if (sim.player.groundId === 'cl3') onCl3 = true;
          assert.ok(
            !sim.events.includes('target-lit:tbh'),
            `wait ${wait}: TBH lit past the frozen echo`
          );
        }
        if (onCl3) reached += 1;
      }
    }
    assert.ok(reached >= 5, `only ${reached} runs reached CL3`);
  });

  void it("runs TBH's timer out on an echo that lit it as it froze (a latch didn't)", () => {
    // Echo 2 faces back and shoots on its way down, then freezes where you
    // can hop it; you skip the purify.
    const shooter: Clone = {
      actions: [
        ...haulToCl1,
        ...echoStepToCl2,
        { kind: 'runTo', x: 975 },
        { kind: 'wait', ticks: 33 },
        { kind: 'walk', dir: 1, ticks: 15 },
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        { kind: 'walk', dir: 1, ticks: 6 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const skip: Part = {
      clones: [stepEcho, shooter],
      finalPlayer: [...toCl2, ...hop(1075), ...chimney],
    };
    const ev = events(DAILY_041, skip);
    const lit = ev.find((e) => e.endsWith(':target-lit:tbh'));
    assert.ok(lit && Number(lit.split(':')[0]) < 223, 'echo 2 lit TBH');
    assert.equal(verified(DAILY_041, skip), false);
    const latch: LevelDef = {
      ...DAILY_041,
      targets: DAILY_041.targets!.map((t) => ({ ...t, latch: true })),
    };
    assert.equal(verified(latch, skip), true);
  });

  void it('keeps FC a band, so echo 2 never freezes above the line', () => {
    // On a taller field echo 2 jumps and freezes high; you hop it and shoot
    // TBH straight past it.
    const part: Part = {
      clones: [
        stepEcho,
        {
          actions: [
            ...haulToCl1,
            ...echoStepToCl2,
            { kind: 'runTo', x: 985 },
            { kind: 'wait', ticks: 4 },
            { kind: 'jumpTo', x: 1200, maxTicks: 18 },
            { kind: 'wait', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        ...toCl2,
        ...hop(1075),
        { kind: 'face', dir: -1 },
        { kind: 'fire' },
        ...chimney,
      ],
    };
    assert.equal(verified(DAILY_041, part), false);
    const tall: LevelDef = {
      ...DAILY_041,
      riftFields: DAILY_041.riftFields!.map((f) => ({
        ...f,
        rect: { x: 960, y: 1120, w: 200, h: 181 },
      })),
    };
    assert.equal(verified(tall, part), true);
  });

  void it('needs both echoes in the shaft', () => {
    // From CL2 straight for CL3.
    const direct: Part = {
      clones: [stepEcho],
      finalPlayer: [
        ...toCl2,
        { kind: 'runTo', x: 999, maxTicks: 30 },
        { kind: 'jumpTo', x: 1340 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    assert.equal(verified(DAILY_041, direct), false);
    // Off an echo frozen standing on CL2's edge.
    const edge: Part = {
      clones: [
        stepEcho,
        {
          actions: [
            ...haulToCl1,
            ...echoStepToCl2,
            { kind: 'runTo', x: 1010 },
            { kind: 'wait', ticks: 120 },
          ],
        },
      ],
      finalPlayer: [
        ...toCl2.slice(0, -1),
        { kind: 'runTo', x: 950 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        { kind: 'jumpTo', x: 1020 },
        { kind: 'jumpTo', x: 1340 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const sol = solveLevelWithScript(DAILY_041, edge);
    const sim = createInitialSimulation(DAILY_041, sol.ghostRuns);
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      assert.notEqual(sim.player.groundId, 'cl3');
    }
  });

  void it("keeps echo 1 out of TBH's band from CL1", () => {
    for (const sx of [900, 930, 940]) {
      for (const m of [8, 14, 20, 26]) {
        const part: Part = {
          clones: [
            {
              actions: [
                ...haulToCl1,
                { kind: 'runTo', x: sx },
                { kind: 'waitUntil', tick: 300 },
                { kind: 'jumpTo', x: 1100, maxTicks: m },
                { kind: 'face', dir: -1 },
                { kind: 'fire' },
                { kind: 'wait', ticks: 40 },
              ],
            },
          ],
          finalPlayer: [{ kind: 'wait', ticks: 400 }],
        };
        const ev = events(DAILY_041, part);
        assert.ok(!ev.some((e) => e.endsWith(':target-lit:tbh')), `${sx}/${m}`);
      }
    }
  });

  void it('runs the west lift only on two bodies', () => {
    const onPw: Clone = {
      actions: [
        { kind: 'wait', ticks: 120 },
        { kind: 'runTo', x: 460 },
        { kind: 'wait', ticks: 1200 },
      ],
    };
    const rider: WaypointAction[] = [
      { kind: 'runTo', x: 390 },
      { kind: 'jumpTo', x: 300 },
      { kind: 'waitForMover', moverId: 'glw', at: 'end', maxTicks: 1400 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'runTo', x: 960, maxTicks: 200 },
    ];
    const two = solveLevelWithScript(DAILY_041, {
      clones: [onPw, onPw],
      finalPlayer: rider,
    });
    assert.equal(two.escaped, true, two.failReason);
    assert.ok(two.ticks > 1200, 'the lift is the slow way up');
    assert.equal(
      verified(DAILY_041, { clones: [onPw], finalPlayer: rider }),
      false
    );
  });

  void it('needs an echo on PX to open the exit at the top', () => {
    const ride = seg(1).finalPlayer;
    assert.equal(
      verified(DAILY_041, { clones: [], finalPlayer: ride }, 1),
      false
    );
  });
});
