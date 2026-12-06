import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  type InputBitmask,
} from '../shared/api';
import { DAILY_051, DAILY_051_SOLUTION } from '../shared/chambers/daily051';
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
import { waterSurfaceY } from '../shared/water';

/**
 * daily-051 · Flood Control places no gold or other secret. These checks pin
 * the one dry spell (echo 1 holds SE's drain, echo 2 crosses D1, you shoot
 * L-SW through the sill slit) and keep the shortcuts found in the build
 * closed: you holding and shooting, echo 2 shooting the lever itself (from
 * the sill's foot, by hook from SE, or after the flood through a reopened
 * or flickering D1), and the doc's role swap.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [HOLDER] = DAILY_051_SOLUTION.clones;
const RUNNER = DAILY_051_SOLUTION.finalPlayer;
const OVER: WaypointAction[] = RUNNER.slice(0, 3);
/** You without the shot: over the ledge, wait, then swim up the flood. */
const SWIM_ONLY: WaypointAction[] = [...RUNNER.slice(0, 4), ...RUNNER.slice(7)];

const run = (
  level: LevelDef,
  part: Part
): { sim: SimulationState; at: Record<string, number>; verified: boolean } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified };
};

/** Echo 1 holds the ring from the brace, then lets go at `release`. */
const holdThenRelease = (release: number): WaypointAction[] => [
  ...(HOLDER?.actions ?? []).slice(0, 5),
  { kind: 'chain', action: 'reel', ticks: 14 },
  { kind: 'waitUntil', tick: release },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 900 },
];

/**
 * Echo 2 shoots L-SW itself as D1 opens, then swims through D1 when it
 * opens again (waiting at the door `wait` ticks first), onto P-NE.
 */
const lateShooter = (wait: number | null): WaypointAction[] => [
  ...OVER,
  { kind: 'runTo', x: 880 },
  { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 600 },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'waitForWater', id: 'w-sw', above: 990 },
  ...(wait === null
    ? []
    : ([
        { kind: 'swimTo', x: 900, feetY: 975, maxTicks: wait },
        { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 900 },
      ] satisfies WaypointAction[])),
  { kind: 'swimTo', x: 1100, feetY: 975, until: 'there', maxTicks: 400 },
  { kind: 'swimTo', x: 1440, feetY: 2000, maxTicks: 600 },
  { kind: 'wait', ticks: 600 },
];

const latePart = (release: number, wait: number | null): Part => ({
  clones: [
    { actions: holdThenRelease(release) },
    { actions: lateShooter(wait) },
  ],
  finalPlayer: SWIM_ONLY,
});

const withLocks = (tolerance: number): LevelDef => ({
  ...DAILY_051,
  pressureLocks: (DAILY_051.pressureLocks ?? []).map((l) => ({
    ...l,
    tolerance,
  })),
});

const withSeRate = (ratePxPerSec: number): LevelDef => ({
  ...DAILY_051,
  sluices: (DAILY_051.sluices ?? []).map((s) =>
    s.id === 's-se' ? { ...s, ratePxPerSec } : s
  ),
});

/** The doc's SE: full at 480, like SW's flood. */
const docSe: LevelDef = {
  ...DAILY_051,
  water: (DAILY_051.water ?? []).map((w) =>
    w.id === 'w-se' ? { ...w, y: 480, height: 540, startY: 480 } : w
  ),
  sluices: (DAILY_051.sluices ?? []).map((s) =>
    s.id === 's-se' ? { ...s, levels: [480, 1020] } : s
  ),
};

/** Replays a recorded prefix, then raw inputs; returns the events seen. */
const replay = (level: LevelDef, part: Part, raw: InputBitmask[]): string[] => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const seen: string[] = [];
  for (const inp of [...sol.winningInputs, ...raw]) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    seen.push(...sim.events);
  }
  return seen;
};

/** From SE's floor east of the pocket: jump, throw the hook level, reel. */
const hookFromSe = (level: LevelDef, x: number): string[] => {
  const prefix: WaypointAction[] = [
    ...OVER,
    { kind: 'runTo', x: 880 },
    { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 600 },
    { kind: 'jumpTo', x: 1010 },
    { kind: 'runTo', x },
  ];
  const events: string[] = [];
  for (const jump of [1, 3]) {
    for (let b = 0; b <= 14; b += 1) {
      const raw: InputBitmask[] = [INPUT_LEFT];
      for (let i = 0; i < jump; i += 1) raw.push(INPUT_JUMP);
      for (let i = 0; i < b; i += 1) raw.push(INPUT_NONE);
      raw.push(INPUT_CHAIN);
      for (let i = 0; i < 20; i += 1) raw.push(INPUT_NONE);
      for (let i = 0; i < 40; i += 1) raw.push(INPUT_CHAIN);
      raw.push(INPUT_NONE);
      const part: Part = {
        clones: [{ actions: HOLDER?.actions ?? [] }],
        finalPlayer: prefix,
      };
      events.push(...replay(level, part, raw));
    }
  }
  return events;
};

void describe('Daily 51 · Flood Control', () => {
  void it('opens D1 for one dry spell: held, crossed and shot through', () => {
    const sol = solveLevelWithScript(DAILY_051, DAILY_051_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const sim = createInitialSimulation(DAILY_051, sol.ghostRuns);
    const at: Record<string, number> = {};
    let d1Opens = 0;
    let seLow = 1020;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) at[e] ??= sim.tick;
      if (sim.events.includes('lock-open:D1')) d1Opens += 1;
      if (sim.tick > 285) seLow = Math.min(seLow, waterSurfaceY(sim, 'w-se')!);
    }
    assert.equal(sim.status, 'escaped');
    // Echo 1 hooks the ring from the brace; SE drains and D1 unseals.
    assert.equal(at['chain-hooked:0:sluice:s-se'], 148);
    assert.equal(at['sluice-open:s-se'], 166);
    assert.equal(at['lock-open:D1'], 285);
    assert.equal(d1Opens, 1, 'one dry spell');
    assert.ok(seLow > 1019.9, 'echo 1 holds SE dry to the end');
    // Echo 2 crosses before your shot; the flood slams D1 behind it.
    assert.equal(at['switch-on:P-NE'], 416);
    assert.equal(at['shot-fired:-1:stun:0'], 333);
    assert.equal(at['lever-flipped:L-SW:left'], 345);
    assert.equal(at['lock-shut:D1'], 348);
    // NE fills from the plate; D2 opens at NE's full line.
    assert.equal(at['lock-open:D2'], 569);
    assert.equal(at['level-escaped'], 854);
    assert.equal(at['paradox-snag:0'], undefined);
    assert.equal(at['paradox-snag:1'], undefined);
    assert.ok(verifyRun(DAILY_051, sol.ghostRuns, sol.winningInputs).escaped);
  });

  void it('shuts echo 2 in SW if you shoot before it is through', () => {
    const early = RUNNER.map((a) =>
      a.kind === 'waitUntil' ? { ...a, tick: 284 } : a
    );
    const { at, verified } = run(DAILY_051, {
      clones: DAILY_051_SOLUTION.clones,
      finalPlayer: early,
    });
    assert.equal(at['switch-on:P-NE'], undefined);
    assert.equal(verified, false);
  });

  void it('gives the holder no line through D1 and the floor no hold', () => {
    // From the brace, holding: the arrow hits the wall over the door.
    const ledge: WaypointAction[] = [
      ...(HOLDER?.actions ?? []).slice(0, 5),
      { kind: 'chain', action: 'reel', ticks: 14 },
      { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 400 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 60 },
    ];
    const shot = run(DAILY_051, { clones: [], finalPlayer: ledge });
    assert.equal(shot.at['lock-open:D1'], 285);
    assert.equal(shot.at['arrow-snap:940:841'], 330);
    assert.equal(shot.at['lever-flipped:L-SW:left'], undefined);
    // From SW's floor a 45° throw bites the ring, but its slot runs toward
    // the ledge: the reel can't open it.
    const floor: WaypointAction[] = [
      ...OVER,
      { kind: 'runTo', x: 825 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 60 },
      { kind: 'wait', ticks: 200 },
    ];
    const hook = run(DAILY_051, { clones: [], finalPlayer: floor });
    assert.ok(hook.at['chain-hooked:-1:sluice:s-se']);
    assert.equal(hook.at['sluice-open:s-se'], undefined);
  });

  void it('hauls a holder off the ledge unless it reels from the brace', () => {
    const off = (HOLDER?.actions ?? []).map((a) =>
      a.kind === 'jumpTo' && a.x === 500 ? { ...a, x: 570 } : a
    );
    const { at } = run(DAILY_051, {
      clones: [{ actions: off }],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    });
    assert.equal(at['sluice-open:s-se'], 172);
    assert.equal(at['sluice-shut:s-se'], 187);
    assert.equal(at['lock-open:D1'], undefined);
  });

  void it('shuts echo 2 out if it shoots the lever itself before crossing', () => {
    const shootThenPass: WaypointAction[] = [
      ...OVER,
      { kind: 'runTo', x: 900 },
      { kind: 'waitForSwitch', switchId: 'D1', maxTicks: 600 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'jumpTo', x: 1010 },
      { kind: 'runTo', x: 1440 },
      { kind: 'wait', ticks: 600 },
    ];
    const part: Part = {
      clones: [{ actions: HOLDER?.actions ?? [] }, { actions: shootThenPass }],
      finalPlayer: SWIM_ONLY,
    };
    const near = run(DAILY_051, part);
    assert.equal(near.at['lever-flipped:L-SW:left'], 296);
    assert.equal(near.at['lock-shut:D1'], 299);
    assert.equal(near.at['switch-on:P-NE'], undefined);
    assert.equal(near.verified, false);
    // With the lever at the doc's x 1100 (its pocket moved with it) the
    // arrow flies longer and echo 2 hops through first: you never shoot.
    const far: LevelDef = {
      ...DAILY_051,
      platforms: DAILY_051.platforms.map((p) => {
        if (p.id === 'fc-hood') return { ...p, width: 160 };
        if (p.id === 'fc-case') return { ...p, x: 1112 };
        return p;
      }),
      levers: (DAILY_051.levers ?? []).map((l) => ({ ...l, x: 1100 })),
    };
    const doc = run(far, part);
    assert.equal(doc.at['lever-flipped:L-SW:left'], 306);
    assert.equal(doc.at['level-escaped'], 815);
    assert.equal(doc.verified, true, 'the doc lever let echo 2 shoot');
  });

  void it('keeps the lever out of a hook thrown from SE', () => {
    const found = hookFromSe(DAILY_051, 1060);
    assert.ok(!found.some((e) => e.includes('lever')), 'no bite, no flip');
    // With the hood 10 px lower the hook passes over it within reach of the
    // lever's ball, and the reel from the east knocks it over.
    const low: LevelDef = {
      ...DAILY_051,
      platforms: DAILY_051.platforms.map((p) => {
        if (p.id === 'fc-hood') return { ...p, y: 980, height: 10 };
        if (p.id === 'fc-sill') return { ...p, y: 980, height: 40 };
        return p;
      }),
    };
    const lowFound = hookFromSe(low, 1060);
    assert.ok(lowFound.includes('chain-hooked:-1:lever:L-SW'));
    assert.ok(lowFound.includes('lever-flipped:L-SW:left'));
  });

  void it('never reopens D1 after the flood: SE fills to its ceiling', () => {
    // Echo 2 shoots, echo 1 lets go, and echo 2 waits at the door to swim
    // through once both rooms are full.
    assert.equal(run(DAILY_051, latePart(330, 5)).verified, false);
    const doc = run(docSe, latePart(330, 5));
    assert.equal(doc.at['switch-on:P-NE'], 745);
    assert.equal(doc.at['level-escaped'], 1103);
    assert.equal(doc.verified, true, 'the doc levels reopened D1 at 557');
  });

  void it('lets no swimmer through a lockstep rise or a crossing', () => {
    // At SE's 220 px/s no release lets echo 2 through after its own shot.
    for (let release = 290; release <= 470; release += 15) {
      for (const wait of [null, 5]) {
        const { at } = run(DAILY_051, latePart(release, wait));
        assert.equal(at['switch-on:P-NE'], undefined, `${release} ${wait}`);
      }
    }
    // At equal rates, letting go as the lever falls holds D1 open.
    const same = run(withSeRate(140), latePart(364, null));
    assert.equal(same.at['lever-flipped:L-SW:left'], 366);
    assert.equal(same.at['lock-shut:D1'], 558);
    assert.equal(same.at['level-escaped'], 926);
    assert.equal(same.verified, true);
    // With the doc's 20 px the crossing stays open 30 ticks.
    const wide = run(withLocks(20), latePart(312, 5));
    assert.equal(wide.at['switch-on:P-NE'], 520);
    assert.equal(wide.at['level-escaped'], 871);
    assert.equal(wide.verified, true);
  });

  void it('snags the doc’s swap: echo 2 recorded before anyone holds', () => {
    const shooter: WaypointAction[] = [
      ...OVER,
      { kind: 'runTo', x: 860 },
      { kind: 'waitUntil', tick: 330 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 60 },
    ];
    const blindPasser: WaypointAction[] = [
      ...OVER,
      { kind: 'runTo', x: 880 },
      { kind: 'waitUntil', tick: 290 },
      { kind: 'jumpTo', x: 1010, maxTicks: 40 },
      { kind: 'runTo', x: 1440, maxTicks: 200 },
      { kind: 'wait', ticks: 600 },
    ];
    const holdThenSwim: WaypointAction[] = [
      ...(HOLDER?.actions ?? []).slice(0, 5),
      { kind: 'chain', action: 'reel', ticks: 14 },
      { kind: 'waitForWater', id: 'w-sw', above: 850, maxTicks: 900 },
      { kind: 'chain', action: 'release' },
      ...RUNNER.slice(8),
    ];
    const { sim, at, verified } = run(DAILY_051, {
      clones: [{ actions: shooter }, { actions: blindPasser }],
      finalPlayer: holdThenSwim,
    });
    assert.equal(at['lever-flipped:L-SW:left'], 345);
    assert.equal(at['paradox-snag:1'], 371);
    assert.ok((sim.ghosts[1]?.x ?? 0) < 1400 - 28, 'stalled short of P-NE');
    assert.equal(at['switch-on:P-NE'], undefined);
    assert.equal(verified, false);
  });
});
