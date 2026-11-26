import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  type GhostRun,
} from '../shared/api';
import { DAILY_080, DAILY_080_SOLUTION } from '../shared/chambers/daily080';
import { STAGE_102 } from '../shared/chambers/stage102';
import {
  bellringerPhaseLevel,
  bellringerSealCount,
} from '../shared/bellringer';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  isPlatformSolid,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 80 · Bellringer's Round: no secrets (the doc places no gold). These
 * checks pin the round instead: the peal board's three rows and lever
 * starts, the post locks, the ceiling plate that opens the rosette and
 * shuts the niche behind the archer, the doc's lessons (Hush the wrong
 * ring, forget LV), the slow lines, and the cheeses found in the build
 * (one echo: the clapper tier walking into the niche, jump-shooting the
 * crack, or tying the crown at an Anchor ring) staying closed.
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_080_SOLUTION.segments ?? [];

const replay = (
  level: LevelDef,
  segment: number,
  ghostRuns: GhostRun[],
  inputs: number[],
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sim = createInitialSimulation(level, ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
    onTick(sim);
  }
  return { sim, events };
};

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_080,
  onTick: (sim: SimulationState) => void = () => {}
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  return replay(level, segment, sol.ghostRuns, sol.winningInputs, onTick);
};

/** The exact inputs `actions` play as the next actor after `prior`. */
const inputsOf = (
  segment: number,
  prior: Clone[],
  actions: WaypointAction[]
): { ghostRuns: GhostRun[]; inputs: number[] } => {
  const sol = solveLevelWithScript(
    DAILY_080,
    { clones: [...prior, { actions }], finalPlayer: [] },
    segment
  );
  return {
    ghostRuns: sol.ghostRuns.slice(0, -1),
    inputs: sol.ghostRuns.at(-1)?.inputs ?? [],
  };
};

const at = (events: string[], event: string): number => {
  const e = events.find((x) => x.slice(x.indexOf(':') + 1) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const has = (events: string[], prefix: string): boolean =>
  events.some((x) => x.slice(x.indexOf(':') + 1).startsWith(prefix));

const toGW: WaypointAction[] = [
  { kind: 'runTo', x: 420 },
  { kind: 'jumpTo', x: 480 },
  { kind: 'jumpTo', x: 560 },
  { kind: 'jumpTo', x: 650 },
  { kind: 'runTo', x: 800 },
];
const toFW: WaypointAction[] = [
  { kind: 'runTo', x: 610 },
  { kind: 'jumpTo', x: 750 },
  { kind: 'runTo', x: 808 },
];
const crown: WaypointAction[] = [
  {
    kind: 'waitForShackle',
    id: 'bellringer-crown',
    until: 'hookable',
    maxTicks: 2000,
  },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
];
const clapper: WaypointAction[] = [
  {
    kind: 'waitForShackle',
    id: 'bellringer-clapper',
    until: 'hookable',
    maxTicks: 2000,
  },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'tie' },
];
/** A tier: to its post, then the first wind-up from `tick` on. */
const crownTier = (tick: number): Clone => ({
  actions: [...toGW, { kind: 'waitUntil', tick }, ...crown],
});
const clapperTier = (tick: number): Clone => ({
  actions: [...toFW, { kind: 'waitUntil', tick }, ...clapper],
});
/** You: into the niche, then the 45° crack shot once the crack is open. */
const archer = (maxTicks: number): WaypointAction[] => [
  { kind: 'runTo', x: 750 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForBellringer', until: 'exposed', maxTicks },
  { kind: 'fire', up: true },
  { kind: 'wait', ticks: 30 },
];

/** The chamber with some pieces changed. */
const remix = (change: (p: PlatformDef) => PlatformDef | null): LevelDef => ({
  ...DAILY_080,
  platforms: DAILY_080.platforms.flatMap((p) => change(p) ?? []),
});

void describe('Daily 80 · Bellringer’s Round', () => {
  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(DAILY_080, DAILY_080_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.deepEqual(
      segs.map((s) => s.winningInputs.length),
      [996, 516, 1391]
    );
    assert.equal(verifySegmentedRun(DAILY_080, segs).escaped, true);
    segs.forEach((seg, s) => {
      assert.equal(seg.ghostRuns.length, 2);
      seg.ghostRuns.forEach((_, drop) => {
        const fewer = seg.ghostRuns.filter((__, i) => i !== drop);
        const v = verifyRun(DAILY_080, fewer, seg.winningInputs, {
          segment: s,
        });
        assert.equal(
          v.escaped,
          false,
          `phase ${s + 1} without echo ${drop + 1}`
        );
      });
    });
    assert.equal(bellringerSealCount(DAILY_080), 6);
  });

  void it('rings each row of the board and hushes the ring that would undo you', () => {
    const [p1, p2, p3] = parts.map((p, s) => play(s, p.clones, p.finalPlayer));
    // Rounds: Turnabout at the peal, the Upfall lets K up onto CP, the
    // Counterlever (it would drop LV) is hushed, your arrow breaks it.
    assert.equal(at(p1!.events, 'reversal:turnabout:on'), 121);
    assert.equal(at(p1!.events, 'reversal:upfall:on'), 481);
    assert.equal(at(p1!.events, 'switch-on:cp'), 556);
    assert.equal(at(p1!.events, 'chain-tied:1:post:fw'), 889);
    assert.equal(at(p1!.events, 'chain-tied:0:post:gw'), 891);
    assert.equal(at(p1!.events, 'bellringer-hush:counterlever'), 961);
    assert.equal(at(p1!.events, 'bellringer-crack:-1:stun'), 996);
    assert.equal(at(p1!.events, 'phase-cleared:0'), 996);
    // First change: LV starts off; echo 1 walks left through it, the peal's
    // Upfall opens the rosette, the Turnabout at 480 is hushed.
    assert.equal(at(p2!.events, 'lever-flipped:lv:right'), 40);
    assert.equal(at(p2!.events, 'reversal:upfall:on'), 121);
    assert.equal(at(p2!.events, 'switch-on:cp'), 196);
    assert.equal(at(p2!.events, 'bellringer-hush:turnabout'), 481);
    assert.equal(at(p2!.events, 'bellringer-crack:-1:stun'), 516);
    assert.equal(at(p2!.events, 'phase-cleared:1'), 516);
    assert.equal(has(p2!.events, 'reversal:turnabout'), false);
    // Second change: the peal drops LV, echo 1 re-arms it, the Upfall at
    // 480 opens the rosette, the Turnabout at 960 is hushed.
    assert.equal(at(p3!.events, 'lever-flipped:lv:left'), 121);
    assert.equal(at(p3!.events, 'lever-flipped:lv:right'), 162);
    assert.equal(at(p3!.events, 'switch-on:cp'), 556);
    assert.equal(at(p3!.events, 'bellringer-hush:turnabout'), 961);
    assert.equal(at(p3!.events, 'bellringer-defeated'), 996);
    // K falls back off CP: the niche opens and you walk to the portal.
    assert.equal(at(p3!.events, 'switch-off:cp'), 1000);
    assert.equal(at(p3!.events, 'level-escaped'), 1391);
    for (const [s, r] of [p1!, p2!, p3!].entries()) {
      for (const bad of [
        'clone-',
        'snag',
        'chain-slipped',
        'bellringer-sweep',
      ]) {
        assert.equal(has(r.events, bad), false, `phase ${s + 1}: ${bad}`);
      }
    }
  });

  void it('sets LV from the board each phase; stage 102 keeps its levers', () => {
    const lv = (s: number): string | undefined =>
      bellringerPhaseLevel(DAILY_080, s).levers?.[0]?.state;
    assert.deepEqual([lv(0), lv(1), lv(2)], ['right', 'left', 'right']);
    for (let s = 0; s < 3; s += 1) {
      assert.equal(bellringerPhaseLevel(STAGE_102, s).levers, STAGE_102.levers);
    }
  });

  void it('opens the rosette and shuts the niche door when K falls up onto CP', () => {
    const hatch = DAILY_080.platforms.find((p) => p.id === 'br-hatch');
    const rs = DAILY_080.platforms.find((p) => p.id === 'br-rosette');
    assert.ok(hatch && rs);
    const seen: string[] = [];
    const p1 = parts[0]!;
    play(0, p1.clones, p1.finalPlayer, DAILY_080, (sim) => {
      if (sim.tick !== 555 && sim.tick !== 556) return;
      const k = sim.crates[0]!;
      const door = isPlatformSolid(hatch, sim.activeSwitches);
      const slit = isPlatformSolid(rs, sim.activeSwitches);
      seen.push(`${sim.tick}:${Math.round(k.y)}:${door}:${slit}`);
    });
    // CP is a ceiling plate: only K's top, pressed up against it, holds it.
    assert.deepEqual(seen, ['555:63:false:true', '556:60:true:false']);
  });

  void it('never lets a body hold a ceiling plate (one standing on its slab included)', () => {
    // You stand on a 12 px slab whose underside carries the plate: a floor
    // plate at that y would feel your feet, a ceiling plate doesn't.
    const room = (ceiling: boolean): LevelDef => ({
      ...DAILY_080,
      boss: undefined,
      bellringer: undefined,
      segments: undefined,
      levers: [],
      posts: [],
      crates: [],
      spawn: { x: 186, y: 300 - 38 },
      platforms: [
        { id: 'floor', x: 0, y: 720, width: 1920, height: 90, style: 'stone' },
        { id: 'slab', x: 100, y: 300, width: 200, height: 12, style: 'stone' },
      ],
      switches: [
        {
          id: 'cp',
          x: 170,
          y: 312,
          width: 60,
          color: 'cyan',
          label: 'CP',
          wirePoints: [],
          ...(ceiling ? { ceiling: true } : {}),
        },
      ],
    });
    const held = (ceiling: boolean): boolean => {
      const sim = createInitialSimulation(room(ceiling), []);
      for (let t = 0; t < 30; t += 1) stepSimulation(sim, INPUT_NONE);
      return Boolean(sim.activeSwitches.cp);
    };
    assert.equal(held(false), true);
    assert.equal(held(true), false);
  });

  void it('locks the posts while LV is off: ties slip, and a knot slips when it goes off', () => {
    // First change without re-arming: both ties slip, nothing is hushed.
    const p2 = play(1, [clapperTier(0), crownTier(0)], archer(400));
    assert.equal(at(p2.events, 'chain-slipped:0:fw'), 400);
    assert.equal(at(p2.events, 'chain-slipped:1:gw'), 402);
    assert.equal(has(p2.events, 'chain-tied'), false);
    assert.equal(has(p2.events, 'bellringer-hush'), false);
    // Rounds with the crown alone: the 960 Counterlever rings through and
    // turns LV off, and the lone knot at GW slips at once.
    const p1 = play(0, [crownTier(880)], [{ kind: 'wait', ticks: 1000 }]);
    assert.equal(at(p1.events, 'chain-tied:0:post:gw'), 891);
    assert.equal(at(p1.events, 'lever-flipped:lv:left'), 961);
    assert.equal(at(p1.events, 'chain-slipped:0:gw'), 962);
  });

  void it('teaches the doc’s lessons: Hush the wrong ring, forget LV, walk right through it', () => {
    // Rounds: hushing the 480 Upfall keeps K down and the rosette shut.
    const wrong = play(0, [crownTier(0), clapperTier(0)], archer(1200));
    assert.equal(at(wrong.events, 'bellringer-hush:upfall'), 481);
    assert.equal(has(wrong.events, 'switch-on:cp'), false);
    assert.equal(has(wrong.events, 'bellringer-crack'), false);
    assert.equal(wrong.sim.status, 'running');
    // Second change: no one re-arms LV after the peal, so the ties slip.
    const forgot = play(2, [crownTier(880), clapperTier(880)], archer(1200));
    assert.equal(at(forgot.events, 'chain-slipped:1:fw'), 889);
    assert.equal(at(forgot.events, 'chain-slipped:0:gw'), 891);
    assert.equal(has(forgot.events, 'bellringer-hush'), false);
    // Rounds: walking west and back east through LV (armed right) turns it
    // off, and the posts lock.
    const walked: Clone = {
      actions: [{ kind: 'runTo', x: 50 }, ...crownTier(880).actions],
    };
    const off = play(0, [walked, clapperTier(880)], archer(1200));
    assert.equal(at(off.events, 'lever-flipped:lv:left'), 64);
    assert.equal(at(off.events, 'chain-slipped:0:gw'), 891);
    assert.equal(has(off.events, 'bellringer-hush'), false);
  });

  void it('also wins the slow lines: wait for the Counterlever, Hush the Upfall', () => {
    const p2 = play(1, [clapperTier(1360), crownTier(1360)], archer(1800));
    assert.equal(at(p2.events, 'reversal:turnabout:on'), 481);
    assert.equal(at(p2.events, 'lever-flipped:lv:right'), 961);
    assert.equal(at(p2.events, 'bellringer-hush:upfall'), 1441);
    assert.equal(at(p2.events, 'phase-cleared:1'), 1476);
    const p3 = play(
      2,
      [crownTier(1840), clapperTier(1840)],
      [
        { kind: 'runTo', x: 750 },
        { kind: 'waitUntil', tick: 1900 },
        ...archer(300),
      ]
    );
    assert.equal(at(p3.events, 'lever-flipped:lv:right'), 1441);
    assert.equal(at(p3.events, 'bellringer-hush:upfall'), 1921);
    assert.equal(at(p3.events, 'bellringer-defeated'), 1956);
  });

  void it('keeps the clapper tier out of the niche once the rosette is open', () => {
    // One echo: you tie the clapper, then cross the niche roof to its door.
    const runner: WaypointAction[] = [
      ...clapperTier(880).actions,
      { kind: 'jumpTo', x: 760 },
      { kind: 'runTo', x: 690 },
      { kind: 'runTo', x: 750 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForBellringer', until: 'exposed', maxTicks: 300 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 30 },
    ];
    const shut = play(0, [crownTier(880)], runner);
    assert.equal(at(shut.events, 'bellringer-hush:counterlever'), 961);
    assert.equal(has(shut.events, 'bellringer-crack'), false);
    assert.equal(shut.sim.status, 'running');
    // With no door the same run is a one-echo clear.
    const open = play(
      0,
      [crownTier(880)],
      runner,
      remix((p) => (p.id === 'br-hatch' ? null : p))
    );
    assert.equal(at(open.events, 'bellringer-crack:-1:stun'), 1014);
    assert.equal(open.sim.status, 'escaped');
  });

  void it('takes only arrows through the rosette: a jump-shot from beside FW clangs', () => {
    // One echo: you tie the clapper at FW and jump-shoot the crack at 45°.
    const pre = inputsOf(
      0,
      [crownTier(880)],
      [...clapperTier(880).actions, { kind: 'waitUntil', tick: 962 }]
    );
    const jumpShot = [
      ...pre.inputs,
      ...Array<number>(16).fill(INPUT_FIRE),
      ...Array<number>(9).fill(INPUT_FIRE | INPUT_JUMP),
      ...Array<number>(60).fill(INPUT_NONE),
    ];
    const real = replay(DAILY_080, 0, pre.ghostRuns, jumpShot);
    assert.equal(at(real.events, 'bellringer-clang:rosette:-1'), 998);
    assert.equal(real.sim.status, 'running');
    const noRule: LevelDef = {
      ...DAILY_080,
      bellringer: (DAILY_080.bellringer ?? []).map((p) => ({
        ...p,
        rosette: undefined,
      })),
    };
    const loose = replay(noRule, 0, pre.ghostRuns, jumpShot);
    assert.equal(at(loose.events, 'bellringer-crack:-1:stun'), 998);
    assert.equal(loose.sim.status, 'escaped');
  });

  void it('snaps Anchor Arrows on the metal niche: no unlocked knot for the crown', () => {
    // One echo ties the clapper; you, in the niche, anchor the sill, hook
    // the crown 45° through the open rosette and tie it at the ring.
    const runner: WaypointAction[] = [
      { kind: 'runTo', x: 755 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 800 },
      { kind: 'fire', arrow: 'anchor' },
      { kind: 'runTo', x: 740 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 880 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'wait', ticks: 22 },
      { kind: 'runTo', x: 760 },
      { kind: 'chain', action: 'tie' },
      { kind: 'waitForBellringer', until: 'exposed', maxTicks: 300 },
      { kind: 'wait', ticks: 2 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 30 },
    ];
    const metal = play(0, [clapperTier(880)], runner);
    assert.equal(at(metal.events, 'anchor-snapped:-1:778:701'), 807);
    assert.equal(has(metal.events, 'bellringer-hush'), false);
    assert.equal(metal.sim.status, 'running');
    const stone = play(
      0,
      [clapperTier(880)],
      runner,
      remix((p) =>
        p.id.startsWith('br-niche') ? { ...p, material: 'stone' } : p
      )
    );
    assert.equal(at(stone.events, 'chain-tied:-1:ring:anchor-1'), 923);
    assert.equal(at(stone.events, 'bellringer-crack:-1:stun'), 1002);
    assert.equal(stone.sim.status, 'escaped');
  });
});
