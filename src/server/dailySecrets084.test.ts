import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_084, DAILY_084_SOLUTION } from '../shared/chambers/daily084';
import { STAGE_142 } from '../shared/chambers/stage142';
import type { LevelDef } from '../shared/levels';
import {
  seerBar,
  seerSealCount,
  seerSealsIntact,
  type SeerEyesDef,
  type SeerPhaseDef,
} from '../shared/paradoxSeer';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 84 · Seer's Prophecy: no secrets (a boss rehearsal places no gold).
 * These checks pin the rehearsal: her two eyes on two clocks, the
 * correction, the three tool pairs, and the cheeses closed in the build
 * (one gate, one crate, one fold or one stilled field breaking both
 * prophecies; phase 3 played like phase 1).
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_084_SOLUTION.segments ?? [];
const clocks = parts[0]!;
const fold = parts[1]!;
const late = parts[2]!;

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_084,
  onTick: (sim: SimulationState) => void = () => {}
) => {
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
  return { sim, events, sol };
};

const at = (events: string[], event: string): number => {
  const e = events.find((x) => x.slice(x.indexOf(':') + 1) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const has = (events: string[], prefix: string): boolean =>
  events.some((x) => x.slice(x.indexOf(':') + 1).startsWith(prefix));

/** The chamber with every phase's eyes changed (a variant without a fix). */
const withEyes = (patch: (eyes: SeerEyesDef) => SeerEyesDef): LevelDef => ({
  ...DAILY_084,
  seer: (DAILY_084.seer ?? []).map((p): SeerPhaseDef =>
    p.eyes ? { ...p, eyes: patch(p.eyes) } : p
  ),
});
/** No "two places" rule: any two breaks are a double paradox. */
const anyTwo = withEyes((e) => ({ ...e, apart: 0 }));

const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });
const overCrate: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 460 },
];
const upToWalk: WaypointAction[] = [
  { kind: 'runTo', x: 560 },
  { kind: 'jumpTo', x: 640 },
];
const raiseGate: WaypointAction[] = [
  { kind: 'runTo', x: 50 },
  { kind: 'runTo', x: 150 },
];
/** Along the walk east (into the gate, if it's up). */
const walkEast = (start: number): WaypointAction[] => [
  wait(start),
  ...overCrate,
  ...upToWalk,
  { kind: 'runTo', x: 1290 },
];
/** Along the floor east (into the crate, if it's in the way). */
const floorEast = (start: number): WaypointAction[] => [
  wait(start),
  ...overCrate,
  { kind: 'runTo', x: 1500 },
];
const reelCrate = (from: number, at: number): WaypointAction[] => [
  ...overCrate,
  { kind: 'runTo', x: from },
  { kind: 'face', dir: -1 },
  wait(at),
  { kind: 'chain', action: 'fire' },
  { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
  { kind: 'chain', action: 'reel', ticks: 45 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'release' },
  { kind: 'wait', ticks: 25 },
];
/** P2: up onto lg-r, right through the haste lever, onto the fold plate. */
const toFoldPlate: WaypointAction[] = [
  ...overCrate,
  ...upToWalk,
  { kind: 'runTo', x: 1150 },
  { kind: 'jumpTo', x: 1225 },
  { kind: 'runTo', x: 1330 },
];
/** P2: from the floor up east of the field, west through it. */
const westThroughField = (start: number): WaypointAction[] => [
  wait(start),
  ...overCrate,
  { kind: 'runTo', x: 900 },
  { kind: 'jumpTo', x: 940 },
  { kind: 'runTo', x: 400 },
];
/** P2: along the floor under the field, up, over the fold. */
const overTheFold = (start: number): WaypointAction[] => [
  wait(start),
  ...overCrate,
  { kind: 'runTo', x: 940 },
  { kind: 'jumpTo', x: 980 },
  { kind: 'runTo', x: 1290 },
];
const idle = (ticks: number): WaypointAction[] => [{ kind: 'wait', ticks }];

void describe('Daily 84 · Seer’s Prophecy', () => {
  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(DAILY_084, DAILY_084_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 3);
    assert.deepEqual(
      segs.map((s) => s.winningInputs.length),
      [464, 479, 1062]
    );
    const v = verifySegmentedRun(DAILY_084, segs);
    assert.equal(v.escaped, true, v.failReason);
    segs.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(DAILY_084, fewer, part.winningInputs, {
          segment,
        });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1} echo ${drop + 1}`
        );
      });
    });
  });

  void it('six seals (crown and heart a phase); campaign stage 142 keeps twelve', () => {
    assert.equal(seerSealCount(DAILY_084), 6);
    assert.equal(seerSealCount(STAGE_142), 12);
    const sim = createInitialSimulation(DAILY_084, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(seerSealsIntact(sim).length, 6);
    for (let t = 0; t < 130; t += 1) stepSimulation(sim, 0);
    assert.match(seerBar(sim).status, /Two Clocks · Left eye reads echo 2/);
  });

  void it('each phase has only its own tools', () => {
    const ids = (segment: number) => {
      const lv = createInitialSimulation(DAILY_084, [], 'hooded-runner', {
        segment,
      }).level;
      return [
        ...lv.platforms.map((p) => p.id),
        ...lv.switches.map((s) => s.id),
        ...(lv.levers ?? []).map((l) => l.id),
        ...lv.crates.map((c) => c.id),
        ...(lv.hasteFields ?? []).map((h) => h.id),
      ];
    };
    for (const seg of [0, 2]) {
      const got = ids(seg);
      for (const id of ['sp-gate', 'sp-lv', 'sp-ic'])
        assert.ok(got.includes(id));
      for (const id of ['sp-hl', 'sp-hf', 'sp-pr'])
        assert.ok(!got.includes(id));
    }
    const p2 = ids(1);
    for (const id of ['sp-hl', 'sp-hf', 'sp-pr']) assert.ok(p2.includes(id));
    for (const id of ['sp-gate', 'sp-lv', 'sp-ic']) assert.ok(!p2.includes(id));
    // Resonance is phase 3's alone.
    assert.equal(DAILY_084.seer?.[0]?.quiver?.resonance, 0);
    assert.equal(DAILY_084.seer?.[1]?.quiver?.resonance, 0);
    assert.equal(DAILY_084.seer?.[2]?.quiver, undefined);
  });

  void it('Two Clocks: two eyes, one strike; the gate and the crate', () => {
    const { sim, events } = play(0, clocks.clones, clocks.finalPlayer);
    assert.equal(sim.status, 'escaped', sim.failReason);
    // You raise the gate at once; the left eye reads echo 2 at c 36, 240
    // ahead; the right eye reads echo 1 at c 156, 120 ahead: one strike.
    assert.equal(at(events, 'lever-flipped:sp-lv:left'), 37);
    assert.equal(at(events, 'seer-mark:1:1290:341'), 157);
    assert.equal(at(events, 'seer-mark:0:758:421'), 277);
    // Echo 2 walks into the gate and stalls after its mark; echo 1 meets
    // the crate after its own.
    assert.equal(at(events, 'paradox-snag:1'), 322);
    assert.equal(at(events, 'chain-hooked:-1:crate:sp-ic'), 232);
    assert.ok(at(events, 'snag-drift:0') > 277);
    assert.equal(at(events, 'seer-double-paradox'), 397);
    assert.equal(at(events, 'seer-seal:ordinary:crown:-1:1') > 397, true);
    assert.equal(at(events, 'phase-cleared:0'), 464);
  });

  void it('one prophecy broken alone is corrected (no recoil, no seal)', () => {
    // The gate without the crate: echo 1 holds its mark and is shot.
    const gateOnly = play(0, clocks.clones, [
      ...raiseGate,
      ...idle(500),
    ]).events;
    assert.ok(has(gateOnly, 'seer-corrected:single:1'));
    assert.ok(has(gateOnly, 'seer-lance-hit:0'));
    assert.ok(!has(gateOnly, 'seer-stagger'));
    // The crate without the gate.
    const crateOnly = play(0, clocks.clones, [
      ...reelCrate(700, 205),
      ...idle(300),
    ]).events;
    assert.ok(has(crateOnly, 'seer-corrected:single:0'));
    assert.ok(!has(crateOnly, 'seer-stagger'));
  });

  void it('cheese: one gate stopping both echoes on the walk is one lie', () => {
    const clones = [{ actions: walkEast(100) }, { actions: walkEast(0) }];
    const runner = [...raiseGate, ...idle(500)];
    const same = play(0, clones, runner).events;
    assert.ok(has(same, 'seer-broken:snag:1'));
    assert.ok(has(same, 'seer-broken:drift:0'));
    assert.ok(has(same, 'seer-corrected:same:1:0'));
    assert.ok(!has(same, 'seer-stagger'));
    // Without the two-places rule the one gate was a double paradox.
    assert.ok(
      has(play(0, clones, runner, anyTwo).events, 'seer-double-paradox')
    );
  });

  void it('cheese: one crate stopping both echoes on the floor is one lie', () => {
    const clones = [{ actions: floorEast(230) }, { actions: floorEast(160) }];
    const runner = [...reelCrate(700, 150), ...idle(300)];
    const same = play(0, clones, runner).events;
    assert.ok(has(same, 'seer-corrected:same:1:0'));
    assert.ok(
      has(play(0, clones, runner, anyTwo).events, 'seer-double-paradox')
    );
  });

  void it('cheese: echo 2 riding echo 1 into the crate is one lie', () => {
    let rode = 0;
    const clones = [
      { actions: [wait(200), { kind: 'runTo', x: 1500 }] as WaypointAction[] },
      {
        actions: [
          { kind: 'runTo', x: 200 },
          wait(192),
          { kind: 'jumpTo', x: 320 },
          wait(330),
          { kind: 'jumpTo', x: 900 },
          { kind: 'runTo', x: 1500 },
        ] as WaypointAction[],
      },
    ];
    const runner = [...reelCrate(700, 200), ...idle(300)];
    const { events } = play(0, clones, runner, DAILY_084, (s) => {
      if (s.ghosts[1]?.rideIdx === 0) rode += 1;
    });
    assert.ok(rode > 30, `rode ${rode}`);
    assert.ok(has(events, 'seer-corrected:same:1:0'));
    assert.ok(
      has(play(0, clones, runner, anyTwo).events, 'seer-double-paradox')
    );
  });

  void it('Fold and Haste: the stilled field and the fold', () => {
    const { sim, events } = play(1, fold.clones, fold.finalPlayer);
    assert.equal(sim.status, 'escaped', sim.failReason);
    // You still the field (right through the lever on lg-r) before echo 1,
    // recorded hasted, walks west through it; echo 2 walks into the fold
    // under your plate.
    assert.equal(at(events, 'lever-flipped:sp-hl:left'), 307);
    assert.ok(sim.activeSwitches['sp-pr'] === false);
    assert.equal(at(events, 'snag-drift:0'), 352);
    assert.equal(at(events, 'snag-drift:1'), 367);
    assert.equal(at(events, 'seer-double-paradox'), 397);
    assert.equal(at(events, 'phase-cleared:1'), 479);
  });

  void it('Fold and Haste: without stilling the field echo 1 keeps its mark', () => {
    // The haste lever moved off your way (to lg-r's east end): you reach
    // the plate without touching it, and echo 1 runs hasted as recorded.
    const level: LevelDef = {
      ...DAILY_084,
      levers: (DAILY_084.levers ?? []).map((l) =>
        l.id === 'sp-hl' ? { ...l, x: 1390 } : l
      ),
    };
    const { events } = play(
      1,
      fold.clones,
      [...toFoldPlate, ...idle(200)],
      level
    );
    assert.ok(!has(events, 'lever-flipped'));
    assert.ok(has(events, 'seer-fulfilled:0'));
    assert.ok(has(events, 'seer-corrected:single:1'));
  });

  void it('cheese: one fold dropping both echoes is one lie', () => {
    const clones = [{ actions: overTheFold(60) }, { actions: overTheFold(85) }];
    const runner = [...toFoldPlate, ...idle(300)];
    const same = play(1, clones, runner).events;
    assert.ok(has(same, 'seer-corrected:same:1:0'));
    assert.ok(
      has(play(1, clones, runner, anyTwo).events, 'seer-double-paradox')
    );
  });

  void it('cheese: one stilled field slowing both echoes is one lie', () => {
    const clones = [
      { actions: westThroughField(70) },
      { actions: westThroughField(110) },
    ];
    const runner: WaypointAction[] = [
      ...toFoldPlate.slice(0, 7),
      { kind: 'runTo', x: 1400 },
      ...idle(300),
    ];
    const same = play(1, clones, runner).events;
    assert.ok(has(same, 'seer-corrected:same:1:0'));
    assert.ok(
      has(play(1, clones, runner, anyTwo).events, 'seer-double-paradox')
    );
  });

  void it('The Late Echo: stalled early, woken just before the left eye', () => {
    const { sim, events } = play(2, late.clones, late.finalPlayer);
    assert.equal(sim.status, 'escaped', sim.failReason);
    // A longer opening (300): echo 2 stalls at the gate, your Resonance
    // wakes it 5 ticks before the left eye, which reads it off its path.
    assert.equal(at(events, 'seer-act'), 301);
    assert.equal(at(events, 'paradox-snag:1'), 322);
    assert.equal(at(events, 'clone-purified:1'), 332);
    assert.equal(at(events, 'seer-mark:1:1290:341'), 337);
    assert.equal(at(events, 'seer-double-paradox'), 577);
    assert.ok(at(events, 'seer-defeated') > 577);
    assert.ok(at(events, 'level-escaped') > at(events, 'seer-defeated'));
  });

  void it('cheese: phase 3 played like phase 1 leaves her left eye unread', () => {
    const clones = [{ actions: floorEast(420) }, { actions: walkEast(120) }];
    const runner: WaypointAction[] = [
      ...raiseGate,
      ...reelCrate(565, 0),
      ...idle(400),
    ];
    const { events } = play(2, clones, runner);
    // Echo 2 meets the gate after her cast: it was never woken.
    assert.ok(at(events, 'paradox-snag:1') > 337);
    assert.ok(has(events, 'seer-mark-none:1'));
    assert.ok(!has(events, 'seer-double-paradox'));
    // Without the woken rule the same run was a double paradox.
    const unwoken = withEyes((e) => ({
      ...e,
      eyes: e.eyes.map((eye) => ({ ...eye, woken: false })),
    }));
    assert.ok(
      has(play(2, clones, runner, unwoken).events, 'seer-double-paradox')
    );
  });

  void it('The Late Echo: Resonance too late (after her cast) leaves no mark', () => {
    const runner = late.finalPlayer.map((a): WaypointAction =>
      a.kind === 'waitUntil' && a.tick === 325 ? wait(345) : a
    );
    const { events } = play(2, late.clones, runner);
    assert.ok(at(events, 'clone-purified:1') > 337);
    assert.ok(has(events, 'seer-mark-none:1'));
    assert.ok(!has(events, 'seer-double-paradox'));
  });

  void it('she reads nothing of you: stand still and her hindsight finds you', () => {
    const { sim } = play(0, clocks.clones, idle(600));
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'seer');
  });
});
