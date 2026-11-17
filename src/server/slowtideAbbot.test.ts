import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SLOWTIDE_ABBOT } from '../shared/bosses';
import { STAGE_088, STAGE_088_SOLUTION } from '../shared/chambers/stage088';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import {
  abbotBar,
  abbotSealCount,
  abbotSealsIntact,
} from '../shared/slowtideAbbot';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 88 · The Slowtide Abbot', () => {
  const level = STAGE_088;
  const power = SLOWTIDE_ABBOT.power;
  const parts = STAGE_088_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    lvl: LevelDef = level,
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[]; escaped: boolean } => {
    const sol = solveLevelWithScript(lvl, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(lvl, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
      onTick(sim);
    }
    return { sim, events, escaped: sol.escaped };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((e) => body(e).startsWith(prefix));
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  /** The runner just stands at x. */
  const standAt = (x: number, ticks = 500): WaypointAction[] => [
    { kind: 'runTo', x },
    { kind: 'wait', ticks },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_088_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 3);
    const v = verifySegmentedRun(level, segs);
    assert.equal(v.escaped, true, v.failReason);
    segs.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1} echo ${drop + 1}`
        );
      });
    });
    assert.equal(abbotSealCount(level), 9);
  });

  void it('in order each phase: stagger, strand, finisher; no wave rolls, no echo dies, wades or snags', () => {
    const finisher = ['arrow', 'chain', 'resonance'];
    for (let segment = 0; segment < 3; segment += 1) {
      const { sim, events } = play(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      const seals = events
        .map(body)
        .filter((e) => e.startsWith('abbot-seal:'))
        .map((e) => e.split(':')[1]);
      assert.deepEqual(seals, ['stagger', 'strand', finisher[segment]]);
      for (const bad of [
        'clone-died',
        'clone-shot',
        'clone-shattered',
        'abbot-wave:',
        'paradox-snag',
      ]) {
        assert.equal(has(events, bad), false, `phase ${segment + 1}: ${bad}`);
      }
      // No echo ever enters a basin (P3's tide film over the banks is
      // allowed: a still echo doesn't drift in it).
      assert.equal(
        events.some((e) => /slow-enter:\d+:w-/.test(body(e))),
        false,
        `phase ${segment + 1}`
      );
      assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'none'));
    }
  });

  void it('he only flees into full water: without the plate holder, P1 sends him to E', () => {
    const { events, escaped } = play(0, [], runnerOf(0));
    assert.equal(escaped, false);
    assert.ok(has(events, 'abbot-escape:W:E'));
    assert.equal(has(events, 'abbot-seal:strand'), false);
  });

  void it('the Undertow: 72-tick tell, sweeps away you and echoes alike, refills the basin it crosses', () => {
    // P1 with nobody shooting: the wave from W reaches you on the bank.
    const p1 = play(0, [], standAt(600));
    const windup = firstAt(p1.events, 'abbot-windup:1:W');
    const wave = firstAt(p1.events, 'abbot-wave:');
    assert.equal(windup, 181);
    assert.equal(wave - windup, power.undertow.windup + power.undertow.charged);
    assert.equal(p1.sim.failCause, 'abbot');
    // P2: the Anchor echo on plate-E is the nearest body; the wave rolls
    // east and shatters it on the plate (recording matches replay: it
    // would have killed you there), then pours drained E full again.
    const p2 = play(1, [clonesOf(1)[0]!], standAt(560));
    assert.ok(has(p2.events, 'abbot-windup:1:C'));
    const hit = firstAt(p2.events, 'clone-shattered:0:undertow');
    assert.ok(hit > 0);
    assert.ok(firstAt(p2.events, 'abbot-wave-refill:1:E') >= hit);
    assert.equal(p2.sim.ghosts[0]!.alive, false);
    assert.equal(p2.sim.ghosts[0]!.fate, 'shattered');
    // A jump clears it: the same echo hops the wave on its plate and lives.
    const hop: Clone = {
      actions: [
        ...(clonesOf(1)[0]?.actions ?? []),
        { kind: 'waitUntil', tick: 318 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 50 },
      ],
    };
    const p2b = play(1, [hop], standAt(560));
    assert.ok(has(p2b.events, 'abbot-wave:'));
    assert.equal(has(p2b.events, 'clone-shattered'), false);
    assert.ok(p2b.sim.ghosts[0]!.alive);
  });

  void it('the hourglass staggers only in his wind-up; Stranded before the stagger it is shut and no seal falls', () => {
    // P1 with the lever walked at once: W dries before any Undertow.
    const early: WaypointAction[] = [
      { kind: 'waitUntil', tick: 200 },
      { kind: 'runTo', x: 500 },
      { kind: 'waitForAbbot', until: 'stranded', maxTicks: 300 },
      { kind: 'face', dir: -1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ];
    const { events } = play(0, clonesOf(0), early);
    assert.ok(has(events, 'abbot-stranded:W'));
    assert.ok(has(events, 'abbot-snap:shut:-1'));
    assert.equal(has(events, 'abbot-seal:'), false);
    // A Resonance Arrow in the wind-up snaps (only Stun staggers).
    const wrong = runnerOf(0).map((a) =>
      a.kind === 'fire' && a.up ? { ...a, arrow: 'resonance' as const } : a
    );
    const r = play(0, clonesOf(0), wrong);
    assert.ok(has(r.events, 'abbot-snap:kind:-1'));
    assert.equal(has(r.events, 'abbot-stagger'), false);
  });

  void it('the white rim: the stranded hourglass takes the finisher only after the cooldown', () => {
    const { events } = play(0, clonesOf(0), runnerOf(0));
    const stagger = firstAt(events, 'abbot-stagger:');
    const finish = firstAt(events, 'abbot-hourglass:');
    assert.ok(finish - stagger >= power.staggerCooldownTicks);
    // Shot at once, the arrow snaps on the rim.
    const hasty = runnerOf(0).map((a) =>
      a.kind === 'waitForAbbot' && a.until === 'finisher'
        ? ({ kind: 'waitForAbbot', until: 'stranded' } as const)
        : a
    );
    const h = play(0, clonesOf(0), hasty);
    assert.ok(has(h.events, 'abbot-snap:rim:-1'));
  });

  void it('Stranded ends when his water comes back, or when another basin is full again', () => {
    // P1: the plate holder steps off 40 ticks into the strand: E refills,
    // and he sinks away to it.
    const fickle: Clone = {
      actions: [
        { kind: 'runTo', x: 1410, maxTicks: 400 },
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 1300 },
      ],
    };
    const { events } = play(0, [fickle], runnerOf(0));
    const stranded = firstAt(events, 'abbot-stranded:W');
    assert.ok(stranded > 0);
    const end = firstAt(events, 'abbot-strand-end');
    assert.ok(end > 300 && end <= 300 + 80, `strand end ${end}`);
    assert.ok(has(events, 'abbot-escape:W:E'));
    // P1: you walk back east through lever-W: W refills and he rises.
    const back = [
      ...runnerOf(0).slice(0, 6),
      { kind: 'waitForAbbot', until: 'stranded', maxTicks: 200 } as const,
      { kind: 'runTo', x: 620 } as const,
      { kind: 'wait', ticks: 30 } as const,
    ];
    const b = play(0, clonesOf(0), back);
    assert.ok(has(b.events, 'abbot-strand-end'));
    assert.ok(
      firstAt(b.events, 'abbot-emerge:W') >
        firstAt(b.events, 'abbot-stranded:W')
    );
  });

  void it('P2: the staff ring is offered only Stranded after both seals; the tie disarms him', () => {
    let offeredEarly = false;
    const { events } = play(1, clonesOf(1), runnerOf(1), level, (sim) => {
      const g = sim.abbot!;
      if (g.ringOffered && !(g.sealStagger && g.sealStrand))
        offeredEarly = true;
    });
    assert.equal(offeredEarly, false);
    assert.ok(has(events, 'chain-hooked:-1:shackle:abbot-staff-ring'));
    const tie = firstAt(events, 'chain-tied:-1:post:post-S');
    assert.equal(firstAt(events, 'abbot-disarmed:-1'), tie);
    assert.equal(firstAt(events, 'phase-cleared:1'), tie);
  });

  void it('P3: a drain he can answer brings the emergency refill; one inside his window must also end inside it', () => {
    // The gate echo alone (no stagger): its tie is answered at once.
    const alone = play(2, clonesOf(2), standAt(1250, 400));
    const open = firstAt(alone.events, 'sluice-open:s-C');
    assert.ok(open > 0);
    assert.ok(firstAt(alone.events, 'abbot-refill:C') >= open);
    assert.ok(has(alone.events, 'abbot-refilled:C'));
    assert.equal(has(alone.events, 'abbot-stranded'), false);
    // A slower gate (200 ticks): the drain starts inside his window but
    // would end after it, so he refills when the window closes.
    const late: LevelDef = {
      ...level,
      sluices: (level.sluices ?? []).map((sl) =>
        sl.id === 's-C' ? { ...sl, drainTicks: { p2: 60, p3: 200 } } : sl
      ),
    };
    const l = play(2, clonesOf(2), runnerOf(2), late);
    const stagger = firstAt(l.events, 'abbot-stagger:');
    const refill = firstAt(l.events, 'abbot-refill:C');
    assert.ok(firstAt(l.events, 'sluice-open:s-C') < stagger + 60);
    assert.equal(refill, stagger + power.damageWindowTicks, `refill ${refill}`);
    assert.equal(has(l.events, 'abbot-seal:strand'), false);
  });

  void it('faces the nearest body at each wind-up (you first on a tie): P2 turns west for you, east for the plate echo', () => {
    const solved = play(1, clonesOf(1), runnerOf(1));
    assert.ok(has(solved.events, 'abbot-windup:-1:C'));
    const east = play(1, [clonesOf(1)[0]!], standAt(560));
    assert.ok(has(east.events, 'abbot-windup:1:C'));
  });

  void it('P3 tide: the bank film rises at 300 for 240 ticks and slows echoes standing in it (no drift)', () => {
    let filmUp = -1;
    let filmDown = -1;
    let maxDrift = 0;
    const { sim } = play(2, clonesOf(2), standAt(1250, 600), level, (s) => {
      const y = s.waterLevels?.['tide-1']?.surfaceY ?? 420;
      if (filmUp < 0 && y < 420) filmUp = s.tick;
      if (filmUp > 0 && filmDown < 0 && s.tick > 400 && y >= 420) {
        filmDown = s.tick;
      }
      maxDrift = Math.max(maxDrift, s.snag?.drift[0] ?? 0);
    });
    assert.ok(filmUp >= 300 && filmUp <= 302, `up ${filmUp}`);
    assert.ok(filmDown > 540 && filmDown <= 572, `down ${filmDown}`);
    assert.ok(maxDrift < 48);
    assert.equal(sim.ghosts[0]!.strain, 'none');
  });

  void it('the boss bar counts 9 pips and names the finisher', () => {
    const { sim } = play(0, clonesOf(0), runnerOf(0));
    assert.deepEqual(abbotSealsIntact(sim), [
      false,
      false,
      false,
      true,
      true,
      true,
      true,
      true,
      true,
    ]);
    const mid = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 2,
    });
    assert.match(abbotBar(mid).status, /Matins of the Drowned/);
  });
});
