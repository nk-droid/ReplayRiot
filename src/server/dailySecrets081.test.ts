import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_081,
  DAILY_081_SOLUTION,
  SHEPHERD_REHEARSAL,
} from '../shared/chambers/daily081';
import { shepherdBar, shepherdSealCount } from '../shared/lanternShepherd';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 81 · Shepherd's Dark: no secrets (the doc places no gold). These
 * checks pin the rehearsal instead: P1's two echo binds and the skull, P2's
 * flock herded into the trough and the runner's lone chain to the crown
 * flare, and the cheeses found in the build staying closed (the runner
 * binding his antlers, a bind from his home with no crystal lit, one
 * feral or healthy echoes on the trough plate, no Herd Call).
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_081_SOLUTION.segments ?? [];
const clonesOf = (s: number): Clone[] => parts[s]?.clones ?? [];
const runnerOf = (s: number): WaypointAction[] => parts[s]?.finalPlayer ?? [];

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_081,
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const input of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    onTick(sim);
  }
  return { sol, sim, events };
};

const body = (e: string): string => e.split(':').slice(1).join(':');
const has = (events: string[], prefix: string): boolean =>
  events.some((e) => body(e).startsWith(prefix));
const at = (events: string[], prefix: string): number => {
  const hit = events.find((e) => body(e).startsWith(prefix));
  return hit ? Number(hit.split(':')[0]) : -1;
};

/** The level with one phase's fields patched. */
const withPhase = (
  i: number,
  patch: Record<string, unknown>,
  base: LevelDef = DAILY_081
): LevelDef => ({
  ...base,
  shepherd: (base.shepherd ?? []).map((p, k) =>
    k === i ? { ...p, ...patch } : p
  ),
});

/** P1: the runner stuns the Kindle lantern from ✕989 and waits. */
const stunOnly = (mark: number, wait: number): WaypointAction[] => [
  { kind: 'runTo', x: wait },
  { kind: 'waitUntil', tick: 300 },
  { kind: 'runTo', x: mark },
  { kind: 'face', dir: 1 },
  { kind: 'waitForShepherd', until: 'kindle', maxTicks: 300 },
  { kind: 'fire', up: true },
  { kind: 'wait', ticks: 300 },
];

void describe('Daily 81 · Shepherd’s Dark', () => {
  void it('clears both phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(DAILY_081, DAILY_081_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 2);
    assert.equal(verifySegmentedRun(DAILY_081, segs).escaped, true);
    segs.forEach((seg, s) => {
      assert.equal(seg.ghostRuns.length, 2);
      seg.ghostRuns.forEach((_, drop) => {
        const fewer = seg.ghostRuns.filter((__, i) => i !== drop);
        const v = verifyRun(DAILY_081, fewer, seg.winningInputs, {
          segment: s,
        });
        assert.equal(
          v.escaped,
          false,
          `phase ${s + 1} without echo ${drop + 1}`
        );
      });
    });
    // The doc's five seals: two in P1 (its Bind breaks none), three in P2.
    assert.equal(shepherdSealCount(DAILY_081), 5);
    assert.deepEqual(
      segs.map((s) => s.winningInputs.length),
      [780, 1470]
    );
  });

  void it('P1: you put out the lantern, echo 1 lights C1, both echoes bind, you Stun the skull', () => {
    const { events, sim } = play(0, clonesOf(0), runnerOf(0));
    assert.equal(sim.status, 'escaped');
    assert.equal(at(events, 'lantern-lit:C1:echo-0'), 503);
    assert.equal(at(events, 'shepherd-lantern-out:-1'), 521);
    assert.equal(at(events, 'shepherd-seek:940'), 521);
    assert.equal(at(events, 'shepherd-arrive:'), 694);
    assert.equal(
      at(
        events,
        'chain-bound:0:shackle:shepherd-antler-front:ring:pillar-ring'
      ),
      704
    );
    assert.equal(
      at(events, 'chain-bound:1:shackle:shepherd-antler-rear:ring:pillar-ring'),
      743
    );
    // Two binds share the pillar ring (each its own knot); one isn't
    // enough: Bound only once both antlers are bound.
    assert.equal(at(events, 'shepherd-bound:'), 743);
    assert.ok(!has(events, 'shepherd-seal:bind'));
    assert.equal(at(events, 'shepherd-seal:skull:-1:2'), 780);
    assert.ok(!has(events, 'clone-fractured'));
  });

  void it('P1: your hook flies through his antlers; without that rule one echo cleared it', () => {
    const runnerBinds: WaypointAction[] = [
      ...stunOnly(989, 640).slice(0, -1),
      { kind: 'runTo', x: 800 },
      { kind: 'jump' },
      { kind: 'jumpTo', x: 886 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 735 },
      { kind: 'chain', action: 'fire', maxTicks: 8 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'bind', maxTicks: 10 },
      { kind: 'runTo', x: 930 },
      { kind: 'runTo', x: 1121 },
      { kind: 'face', dir: -1 },
      { kind: 'waitForShepherd', until: 'bound', maxTicks: 200 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 60 },
    ];
    const e1 = clonesOf(0)[0]!;
    const shut = play(0, [e1], runnerBinds);
    assert.equal(shut.sol.escaped, false);
    assert.ok(has(shut.events, 'chain-short:-1'));
    assert.ok(!has(shut.events, 'chain-hooked:-1:shackle'));
    assert.ok(!has(shut.events, 'shepherd-bound'));
    // The antler points carry the echo layer in P1 only.
    const p1 = createInitialSimulation(DAILY_081, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(DAILY_081.shepherd?.[0]?.antlerLayer, 'echo');
    assert.equal(DAILY_081.shepherd?.[1]?.antlerLayer, undefined);
    assert.equal(p1.shackles?.length ?? 0, 0);
    // Without the rule: you bind the rear antler and Stun the skull.
    const open = play(
      0,
      [e1],
      runnerBinds,
      withPhase(0, { antlerLayer: undefined })
    );
    assert.equal(open.sol.escaped, true);
    assert.equal(at(open.events, 'shepherd-bound:'), 746);
    assert.equal(at(open.events, 'shepherd-seal:skull:-1:2'), 865);
  });

  void it('P1: with no crystal lit no bind reaches him at home 1200 (from the doc’s 1100 it did)', () => {
    const e2 = clonesOf(0)[1]!;
    const one = withPhase(0, { ties: 1 });
    const home = play(0, [e2], stunOnly(989, 640), one);
    assert.ok(has(home.events, 'shepherd-lantern-out'));
    assert.ok(!has(home.events, 'shepherd-seek'));
    assert.ok(has(home.events, 'chain-hooked:0:shackle:shepherd-antler-rear'));
    assert.ok(has(home.events, 'chain-short:0'));
    assert.ok(!has(home.events, 'shepherd-bound'));
    // The doc's home x 1100: the same echo bound him unled (link 328).
    const doc = play(
      0,
      [e2],
      stunOnly(889, 560),
      withPhase(0, { ties: 1, startX: 1100 })
    );
    assert.ok(!has(doc.events, 'shepherd-seek'));
    assert.ok(
      has(
        doc.events,
        'chain-bound:0:shackle:shepherd-antler-rear:ring:pillar-ring:328'
      )
    );
    assert.ok(has(doc.events, 'shepherd-bound:0'));
  });

  void it('P2: the beam takes both echoes, the Herd Call drops them in the trough, you finish alone', () => {
    let held = 0;
    const { events, sim } = play(
      1,
      clonesOf(1),
      runnerOf(1),
      DAILY_081,
      (s) => {
        if (s.activeSwitches.tr) held += 1;
      }
    );
    assert.equal(sim.status, 'escaped');
    assert.equal(at(events, 'clone-fractured:0:feral'), 425);
    assert.equal(at(events, 'clone-fractured:1:feral'), 425);
    assert.equal(at(events, 'shepherd-herd-call:0,1'), 481);
    assert.equal(at(events, 'shepherd-herd-charge:2'), 526);
    assert.equal(at(events, 'switch-on:tr'), 578);
    assert.equal(at(events, 'shepherd-lantern-out:-1'), 641);
    assert.equal(at(events, 'lantern-lit:C1:runner'), 775);
    assert.equal(at(events, 'shepherd-arrive:'), 948);
    assert.equal(at(events, 'shepherd-seal:bind:-1:2'), 959);
    assert.equal(at(events, 'shepherd-flare:runner'), 1107);
    assert.equal(at(events, 'shepherd-defeated'), 1107);
    // The flock is purified at the defeat; the plate held until then.
    assert.ok(
      has(events, 'clone-purified:0') && has(events, 'clone-purified:1')
    );
    assert.equal(held, 1107 - 578 + 1);
    assert.equal(sim.tick, 1470);
  });

  void it('P2: one feral, or two clean echoes, leave the trough plate empty: no flare', () => {
    const one = play(1, [clonesOf(1)[0]!], runnerOf(1));
    assert.equal(one.sol.escaped, false);
    assert.ok(has(one.events, 'shepherd-bound:-1'));
    assert.ok(!has(one.events, 'switch-on:tr'));
    assert.equal(at(one.events, 'shepherd-flare-unheld:runner'), 1107);
    assert.ok(!has(one.events, 'shepherd-defeated'));
    // Two echoes walk into the trough clean (the beam never takes them).
    const intoTrough = (x: number): Clone => ({
      actions: [
        { kind: 'runTo', x: 640 },
        { kind: 'waitUntil', tick: 182 },
        { kind: 'runTo', x },
        { kind: 'wait', ticks: 1200 },
      ],
    });
    const clean = play(1, [intoTrough(1200), intoTrough(1240)], runnerOf(1));
    assert.equal(clean.sol.escaped, false);
    assert.ok(!has(clean.events, 'clone-fractured'));
    assert.ok(!has(clean.events, 'switch-on:tr'));
    assert.ok(has(clean.events, 'shepherd-flare-unheld:runner'));
  });

  void it('P2: hunting, the flock hops the trough; only the Herd Call’s charge drops them in', () => {
    const { events, sim } = play(
      1,
      clonesOf(1),
      runnerOf(1),
      withPhase(1, { herd: undefined })
    );
    assert.equal(sim.status, 'failed');
    assert.equal(at(events, 'player-died:feral'), 623);
    assert.ok(!has(events, 'switch-on:tr'));
  });

  void it('P2: at the doc’s 60 px/s search the Darkness ends before he reaches C1', () => {
    const slow: LevelDef = {
      ...DAILY_081,
      boss: {
        ...DAILY_081.boss!,
        boss: {
          ...SHEPHERD_REHEARSAL,
          power: {
            ...SHEPHERD_REHEARSAL.power,
            search: { speed: 1, feralStop: 40 },
          },
        },
      },
    };
    const { events } = play(1, clonesOf(1), runnerOf(1), slow);
    assert.equal(at(events, 'lantern-lit:C1:runner'), 775);
    assert.equal(at(events, 'shepherd-relight'), 1001);
    assert.ok(
      at(events, 'shepherd-arrive:') < 0 ||
        at(events, 'shepherd-arrive:') > 1001
    );
    assert.ok(!has(events, 'shepherd-bound'));
  });

  void it('the boss bar names the trough plate while Bound in P2', () => {
    const seen = new Set<string>();
    play(1, [clonesOf(1)[0]!], runnerOf(1), DAILY_081, (s) => {
      if (s.shepherd?.mode === 'bound') seen.add(shepherdBar(s).status);
    });
    assert.ok(
      [...seen].some((t) =>
        /Lost Flock · Bound · .*the trough plate is empty/.test(t)
      )
    );
    const full = new Set<string>();
    play(1, clonesOf(1), runnerOf(1), DAILY_081, (s) => {
      if (s.shepherd?.mode === 'bound') full.add(shepherdBar(s).status);
    });
    assert.ok([...full].some((t) => /strike the crown crystal/.test(t)));
  });
});
