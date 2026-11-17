import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ECHO_THIEF } from '../shared/bosses';
import { STAGE_080, STAGE_080_SOLUTION } from '../shared/chambers/stage080';
import {
  THIEF_RING,
  thiefBar,
  thiefPhase,
  thiefSealCount,
  thiefSealsIntact,
  type ThiefPhaseDef,
} from '../shared/echoThief';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 80 · The Echo Thief', () => {
  const level = STAGE_080;
  const power = ECHO_THIEF.power;
  const parts = STAGE_080_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {},
    lvl: LevelDef = level
  ): { sim: SimulationState; events: string[]; escaped: boolean } => {
    const sol = solveLevelWithScript(lvl, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(lvl, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
      onTick(sim);
    }
    return { sim, events, escaped: sol.escaped };
  };
  const has = (events: string[], prefix: string): boolean =>
    events.some((x) => x.split(':').slice(1).join(':').startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((x) =>
      x.split(':').slice(1).join(':').startsWith(prefix)
    );
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  /** A lab copy of the chamber with phase `segment` changed. */
  const lab = (segment: number, patch: Partial<ThiefPhaseDef>): LevelDef => ({
    ...level,
    echoThief: (level.echoThief ?? []).map((p, i) =>
      i === segment ? { ...p, ...patch } : p
    ),
  });

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_080_SOLUTION);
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
    assert.equal(thiefSealCount(level), 9);
  });

  void it('no echo is killed in the intended solution: hijacked and stalled only', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const { sim, events } = play(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      assert.equal(has(events, 'clone-shot'), false, `phase ${segment + 1}`);
      assert.equal(has(events, 'clone-died'), false, `phase ${segment + 1}`);
      assert.ok(sim.ghosts.every((g) => g.alive && g.fate === 'active'));
      // The stolen echo stalled where the stagger caught it.
      assert.ok(has(events, 'thief-thread-snap'), `phase ${segment + 1}`);
    }
  });

  void it('steals the highest-numbered free echo: slot 2 first, slot 1 when it is alone', () => {
    const p2 = play(1, clonesOf(1), runnerOf(1));
    assert.ok(has(p2.events, 'thief-theft:1:shield'));
    // Without the sacrifice, the bait itself is stolen at 60 (no Snatch).
    const alone = play(1, [clonesOf(1)[0]!], runnerOf(1));
    assert.equal(firstAt(alone.events, 'thief-theft:0:shield'), 60);
    assert.equal(has(alone.events, 'thief-snatch'), false);
    assert.equal(alone.escaped, false);
  });

  void it('hijack: the recording pauses, the puppet walks at 180 px/s and stops rising', () => {
    let clockAtTheft = -1;
    let clockLater = -1;
    let xAt = 0;
    let xLater = 0;
    play(1, clonesOf(1), runnerOf(1), (sim) => {
      const g = sim.ghosts[1];
      if (!g) return;
      if (sim.tick === 62) {
        clockAtTheft = sim.ghostClocks[1] ?? -1;
        xAt = g.x;
      }
      if (sim.tick === 72) {
        clockLater = sim.ghostClocks[1] ?? -1;
        xLater = g.x;
      }
    });
    assert.equal(clockAtTheft, clockLater);
    assert.ok(Math.abs(Math.abs(xLater - xAt) - 30) <= 1, `${xLater - xAt}`);
    // An echo stolen mid-jump drops at once.
    const jumper: Clone = {
      actions: [{ kind: 'wait', ticks: 50 }, { kind: 'jump' }],
    };
    let rising = false;
    play(0, [jumper], [{ kind: 'wait', ticks: 90 }], (sim) => {
      const g = sim.ghosts[0];
      if (g?.hijack && g.vy < 0) rising = true;
    });
    assert.equal(rising, false);
  });

  void it('his stagger snaps every thread: puppets become Stall where they stand', () => {
    let before: { x: number; y: number } | null = null;
    let after: { x: number; y: number; strain: string } | null = null;
    const { events } = play(1, clonesOf(1), runnerOf(1), (sim) => {
      const g = sim.ghosts[1];
      if (!g) return;
      if (sim.events.some((e) => e.startsWith('thief-stagger'))) {
        after = { x: g.x, y: g.y, strain: g.strain };
      } else if (!after) {
        before = { x: g.x, y: g.y };
      }
    });
    assert.ok(has(events, 'clone-fractured:1:stall'));
    assert.ok(before && after);
    const b = before as { x: number; y: number };
    const a = after as { x: number; y: number; strain: string };
    assert.equal(a.strain, 'stall');
    assert.ok(Math.abs(a.x - b.x) <= 3);
  });

  void it('the touch needs loot: a hidden lone echo baits the Snatch, but its sack holds nothing of yours', () => {
    const hidden: Clone = {
      actions: [
        { kind: 'runTo', x: 60 },
        { kind: 'waitUntil', tick: 70 },
        { kind: 'jumpTo', x: 170 },
        { kind: 'runTo', x: 1240 },
      ],
    };
    const { events, escaped } = play(1, [hidden], runnerOf(1));
    assert.ok(has(events, 'thief-sniff'));
    assert.ok(has(events, 'thief-stagger'));
    assert.equal(has(events, 'thief-touch'), false);
    assert.equal(escaped, false);
  });

  void it('a Resonance Arrow into the mouth before the touch snaps and is spent', () => {
    const early: WaypointAction[] = [
      ...runnerOf(1).slice(0, 10),
      { kind: 'runTo', x: 1200 },
      { kind: 'face', dir: -1 },
      { kind: 'fire', arrow: 'resonance' },
      { kind: 'runTo', x: 1090 },
      { kind: 'wait', ticks: 60 },
    ];
    const { events, escaped } = play(1, clonesOf(1), early);
    assert.ok(has(events, 'thief-snap:mouth'));
    assert.ok(has(events, 'thief-touch'));
    assert.equal(has(events, 'thief-mouth'), false);
    assert.equal(escaped, false);
  });

  void it('a puppet takes arrows: a Stun snaps on the Shield, Resonance frees it and it snags late', () => {
    // P2: level shots at his face hit the Shield in front of him.
    const level2 = runnerOf(1).map((a) =>
      a.kind === 'fire' && a.up ? { kind: 'fire' as const } : a
    );
    const blocked = play(1, clonesOf(1), level2);
    assert.ok(has(blocked.events, 'shot-hit-clone:1:stun'));
    assert.equal(has(blocked.events, 'thief-stagger'), false);
    // Resonance on the Shield: freed, it resumes far off its path and snags.
    const rescue: WaypointAction[] = [
      { kind: 'runTo', x: 420 },
      { kind: 'face', dir: -1 },
      { kind: 'waitUntil', tick: 70 },
      { kind: 'fire', arrow: 'resonance' },
      { kind: 'wait', ticks: 160 },
    ];
    const freed = play(1, clonesOf(1), rescue);
    const purified = firstAt(freed.events, 'clone-purified:1');
    assert.ok(purified > 60);
    const snag = firstAt(freed.events, 'paradox-snag:1');
    // The drift count starts on the purifying tick: 60 ticks to Stall.
    assert.equal(snag - purified, 59, `${purified} → ${snag}`);
  });

  void it('line of sight: an echo in the carrel is never stolen; one seen at 150 becomes the Untie puppet', () => {
    const hiddenRun = play(2, clonesOf(2), runnerOf(2));
    assert.ok(has(hiddenRun.events, 'thief-sniff'));
    assert.equal(has(hiddenRun.events, 'thief-theft:0'), false);
    const seen: Clone = {
      actions: [
        { kind: 'runTo', x: 60 },
        { kind: 'waitUntil', tick: 100 },
        { kind: 'jumpTo', x: 170 },
        { kind: 'runTo', x: 730 },
      ],
    };
    const stolen = play(2, [seen, clonesOf(2)[1]!], runnerOf(2));
    assert.equal(firstAt(stolen.events, 'thief-theft:0:untie'), 150);
    assert.equal(stolen.escaped, false);
  });

  void it('the Untie puppet walks to a post holding a tied chain and unties it', () => {
    // A lab: P1 with an Untie script and two close posts; you tie a chain
    // from p1 to p2 and walk off.
    const untie: LevelDef = {
      ...lab(0, { puppets: ['untie'], walk: { x0: 600, x1: 600 } }),
      posts: [
        { id: 'p1', x: 300, y: 420 },
        { id: 'p2', x: 420, y: 420 },
      ],
    };
    const offering: Clone = { actions: [{ kind: 'runTo', x: 440 }] };
    const runner: WaypointAction[] = [
      { kind: 'runTo', x: 300 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 200 },
      { kind: 'wait', ticks: 200 },
    ];
    const { events } = play(0, [offering], runner, () => {}, untie);
    assert.ok(has(events, 'chain-tied:-1:post:p1'));
    assert.ok(has(events, 'thief-theft:0:untie'));
    assert.ok(has(events, 'chain-untied:-1:0'), 'untied by its puppet');
  });

  void it('claw and swing treat you and your echoes alike', () => {
    // An echo left standing in front of him is clawed like you would be.
    const offering: Clone = { actions: [{ kind: 'runTo', x: 400 }] };
    const near: Clone = { actions: [{ kind: 'runTo', x: 540 }] };
    const clawed = play(0, [near, offering], [{ kind: 'wait', ticks: 150 }]);
    assert.ok(has(clawed.events, 'thief-claw:0'));
    assert.ok(has(clawed.events, 'clone-shot:0:thief'));
    // P3: tying after the swing is too late for you, 120 px in front.
    const slow: WaypointAction[] = [
      ...runnerOf(2).slice(0, 5),
      { kind: 'waitForThief', until: 'hookable' },
      { kind: 'wait', ticks: 50 },
      ...runnerOf(2).slice(6),
    ];
    const swung = play(2, clonesOf(2), slow);
    assert.ok(has(swung.events, 'thief-swing'));
    assert.ok(has(swung.events, 'player-died:thief'));
  });

  void it('he re-grabs his sack after 150 ticks, tearing off a chain still tied to it', () => {
    const noUntie = runnerOf(2).filter(
      (a) => !(a.kind === 'chain' && a.action === 'untie')
    );
    const { events } = play(2, clonesOf(2), noUntie);
    const drop = firstAt(events, 'thief-drop');
    const ripped = firstAt(events, 'thief-ripped:-1');
    assert.equal(ripped, drop + power.sackDropTicks);
    assert.ok(has(events, 'chain-break'));
  });

  void it('P1 needs loot to gloat: with no echo stolen he never shows his face', () => {
    const { events } = play(0, [], runnerOf(0));
    assert.equal(has(events, 'thief-gloat'), false);
    assert.equal(has(events, 'thief-stagger'), false);
    const stolen = play(0, clonesOf(0), runnerOf(0));
    assert.equal(firstAt(stolen.events, 'thief-gloat'), 120);
  });

  void it('publishes his drawstring ring only while offered or chained, and keeps the bar honest', () => {
    let offeredSeen = false;
    let strayRing = false;
    const { sim } = play(1, clonesOf(1), runnerOf(1), (s) => {
      const g = s.thief;
      if (!g) return;
      const ring = s.shackles?.find((p) => p.id === THIEF_RING);
      if (g.hookable) offeredSeen = true;
      if (
        ring &&
        g.mode !== 'snatch' &&
        g.mode !== 'inhale' &&
        g.mode !== 'bound' &&
        !g.sackDown
      ) {
        strayRing = true;
      }
    });
    assert.ok(offeredSeen);
    assert.equal(strayRing, false);
    const intact = thiefSealsIntact(sim);
    assert.equal(intact.length, 9);
    assert.deepEqual(intact.slice(0, 5), [false, false, false, false, false]);
    assert.ok(thiefBar(sim).status.length > 0);
    assert.equal(thiefPhase(level, 2)?.mode, 'larceny');
  });
});
