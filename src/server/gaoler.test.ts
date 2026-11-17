import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { IRONCHAIN_GAOLER } from '../shared/bosses';
import { shackleChains } from '../shared/chain';
import { STAGE_044, STAGE_044_SOLUTION } from '../shared/chambers/stage044';
import {
  GAOLER_FLAIL_RINGS,
  gaolerBar,
  gaolerKeyhole,
  gaolerKeyholeOpen,
  gaolerPhase,
  gaolerSealCount,
  gaolerSealsIntact,
} from '../shared/gaoler';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 44 · The Ironchain Gaoler', () => {
  const level = STAGE_044;
  const power = IRONCHAIN_GAOLER.power;
  const parts = STAGE_044_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const playP = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[] } => {
    const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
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
    return { sim, events };
  };
  const at = (events: string[], prefix: string): number => {
    const e = events.find((x) =>
      x.split(':').slice(1).join(':').startsWith(prefix)
    );
    return e ? Number(e.split(':')[0]) : -1;
  };
  /** Where flail `i` first landed (its ball's x). */
  const landX = (events: string[], i: number): number => {
    const e = events.find((x) => x.includes(`:gaoler-land:${i}:`));
    return e ? Number(e.split(':').pop()) : NaN;
  };
  /** Ties `ring` from a post at x, facing `dir` (45° up with `up`). */
  const tieAt = (
    x: number,
    ring: string,
    dir: 1 | -1 = 1,
    up = false
  ): WaypointAction[] => [
    { kind: 'runTo', x },
    { kind: 'face', dir },
    { kind: 'waitForShackle', id: ring, until: 'hookable' },
    { kind: 'chain', action: 'fire', ...(up ? { up: true } : {}) },
    { kind: 'chain', action: 'tie' },
  ];
  /** Walks to x, faces `dir`, looses a 45° arrow, waits. */
  const shoot = (x: number, dir: 1 | -1, wait = 80): WaypointAction[] => [
    { kind: 'runTo', x },
    { kind: 'face', dir },
    { kind: 'fire', up: true },
    { kind: 'wait', ticks: wait },
  ];

  void it('clears all three phases, the server verifies, every echo is needed', () => {
    const solution = solveLevelWithScript(level, STAGE_044_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const solved = solution.segments ?? [];
    assert.equal(solved.length, 3);
    const verified = verifySegmentedRun(level, solved);
    assert.equal(verified.escaped, true, verified.failReason);
    solved.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1}, echo ${drop + 1}`
        );
      });
    });
    assert.equal(gaolerSealCount(level), 6);
  });

  void it('P1: both sweeps land short of the baits, the rings tie, the keyhole opens and staggers', () => {
    let open = -1;
    const { sim, events } = playP(0, clonesOf(0), runnerOf(0), (s) => {
      const g = s.gaoler;
      const def = gaolerPhase(level, 0);
      if (g && def && open < 0 && gaolerKeyholeOpen(s, g, def)) {
        open = s.tick - 1;
      }
    });
    assert.equal(sim.status, 'escaped');
    // Telegraphs start 48 ticks early; each throw is clamped to 240 px.
    assert.equal(at(events, 'gaoler-windup:0:sweep'), 152);
    assert.equal(at(events, 'gaoler-land:0:1250'), 200);
    // The second sweep stops 40 px short of the first ball.
    assert.equal(at(events, 'gaoler-land:1:1290'), 260);
    assert.ok(at(events, 'chain-tied:0:post:pa') > 200);
    assert.ok(at(events, 'chain-tied:1:ring:pb') > 260);
    assert.equal(open, at(events, 'chain-tied:1:ring:pb'));
    assert.ok(at(events, 'gaoler-stagger:-1:2') > open);
    assert.ok(events.some((e) => e.endsWith('phase-cleared:0')));
    // No echo is a sacrifice.
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('P1: a tied flail is ripped free 180 ticks after its tie, and only one tie keeps the lock shut', () => {
    const { sim, events } = playP(
      0,
      [clonesOf(0)[0]!],
      [
        { kind: 'runTo', x: 1150 },
        { kind: 'waitUntil', tick: 262 },
        ...shoot(1349, 1, 160),
      ]
    );
    assert.equal(sim.status, 'running');
    const tied = at(events, 'chain-tied:0:post:pa');
    assert.ok(tied > 0);
    assert.equal(at(events, 'gaoler-ripped:0:0'), tied + power.tetherTicks);
    assert.ok(events.some((e) => e.startsWith(`${tied + 180}:chain-break:`)));
    assert.ok(at(events, 'gaoler-snap:shut:-1') > 0);
    // The untied second flail is reeled in after its 90 embedded ticks.
    assert.equal(at(events, 'gaoler-reel:1'), 260 + power.flail.embedTicks);
  });

  void it('his lock knows his chains: a tier’s own arrow snaps (one echo is never enough)', () => {
    // P1: echo 1 ties flail 1; you tie flail 2 and shoot.
    const p1 = playP(
      0,
      [clonesOf(0)[0]!],
      [...tieAt(1180, GAOLER_FLAIL_RINGS[1]), ...shoot(1349, 1)]
    );
    assert.ok(at(p1.events, 'gaoler-anchored:1:-1') > 0);
    assert.ok(at(p1.events, 'gaoler-snap:bound:-1') > 0);
    assert.equal(p1.sim.status, 'running');
    // P2: echo 1 ties the west flail; you tie the east one and shoot east.
    const p2 = playP(
      1,
      [clonesOf(1)[0]!],
      [
        { kind: 'runTo', x: 1470 },
        ...tieAt(1300, GAOLER_FLAIL_RINGS[1], -1),
        ...shoot(1111, -1),
      ]
    );
    assert.ok(at(p2.events, 'gaoler-snap:bound:-1') > 0);
    assert.notEqual(p2.sim.status, 'escaped');
    // P3: echo 1 ties the flail; you tie his shears hand and shoot.
    const p3 = playP(
      2,
      [clonesOf(2)[0]!],
      [...tieAt(880, 'gauntlet-ring', 1, true), ...shoot(969, 1)]
    );
    assert.ok(at(p3.events, 'gaoler-gauntlet-tied:-1') > 0);
    assert.ok(at(p3.events, 'gaoler-snap:bound:-1') > 0);
    assert.equal(p3.sim.gaoler?.defeated, false);
  });

  void it('one chain per actor: you can’t tie both flails yourself', () => {
    const { events } = playP(
      0,
      [],
      [
        ...tieAt(1100, GAOLER_FLAIL_RINGS[0]),
        ...tieAt(1180, GAOLER_FLAIL_RINGS[1]),
        { kind: 'wait', ticks: 20 },
      ]
    );
    assert.ok(at(events, 'chain-tied:-1:post:pa') > 0);
    assert.ok(at(events, 'chain-dry:-1') > 0);
    assert.equal(at(events, 'gaoler-anchored:1'), -1);
  });

  void it('his sweep kills in its path, his body kills on touch, hooks clank off him', () => {
    // Standing between the landing and him when flail 1 sweeps.
    const swept = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 1350 },
        { kind: 'wait', ticks: 300 },
      ]
    );
    assert.equal(swept.sim.status, 'failed');
    assert.equal(swept.sim.failCause, 'gaoler');
    assert.equal(at(swept.events, 'player-died:gaoler'), 200);
    // Walking into him.
    const touched = playP(0, [], [{ kind: 'runTo', x: 1500, maxTicks: 400 }]);
    assert.equal(touched.sim.failCause, 'gaoler');
    // A hook thrown at his body clanks off (from x 1380, before any sweep).
    const hooked = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 1380 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 4 },
      ]
    );
    assert.ok(hooked.events.some((e) => e.includes('chain-clank:-1:1440')));
  });

  void it('P2: the slam lands on the bait’s mark; the bait steps back and ties both sides', () => {
    const { sim, events } = playP(1, clonesOf(1), runnerOf(1));
    assert.equal(sim.status, 'escaped');
    assert.equal(at(events, 'gaoler-windup:0:slam:0'), 252);
    // The ball lies 10 px beyond its ring, on the bait's spot (x ≈ 740).
    assert.equal(at(events, 'gaoler-land:0:'), 300);
    assert.ok(Math.abs(landX(events, 0) - 730) <= 2);
    assert.equal(at(events, 'gaoler-windup:1:slam:1'), 312);
    assert.equal(at(events, 'gaoler-land:1:'), 360);
    assert.ok(Math.abs(landX(events, 1) - 1190) <= 2);
    assert.ok(sim.ghosts.every((g) => g.alive));
    // A bait that stays on its mark is flattened.
    const stay = playP(
      1,
      [],
      [
        { kind: 'runTo', x: 450 },
        { kind: 'runTo', x: 740 },
        { kind: 'wait', ticks: 200 },
      ]
    );
    assert.equal(stay.sim.failCause, 'gaoler');
    assert.equal(at(stay.events, 'player-died:gaoler'), 300);
  });

  void it('P3: tied, he walks in; the shears snip an untied hand’s chain, and a tied hand holds them open', () => {
    let stopX = -1;
    const snip = playP(
      2,
      [clonesOf(2)[0]!],
      [
        { kind: 'runTo', x: 800 },
        { kind: 'wait', ticks: 260 },
      ],
      (s) => {
        if (s.gaoler?.shears === 'telegraph' && stopX < 0) stopX = s.gaoler.x;
      }
    );
    const shears = at(snip.events, 'gaoler-shears');
    assert.ok(shears > 0);
    // His flail's ring is at 960: he stops with it 160 px off.
    assert.equal(stopX, 1120);
    assert.equal(
      at(snip.events, 'gaoler-snip:1'),
      shears + power.shears.telegraph
    );
    assert.ok(snip.events.some((e) => e.includes(':cut')));

    const { sim, events } = playP(2, clonesOf(2), runnerOf(2));
    assert.equal(sim.status, 'escaped');
    assert.ok(at(events, 'gaoler-gauntlet-tied:1') > 0);
    assert.equal(at(events, 'gaoler-snip'), -1);
    assert.ok(
      at(events, 'gaoler-defeated') > at(events, 'gaoler-gauntlet-tied')
    );
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('a held (untied) chain on a ring is torn away when he reels the flail in', () => {
    const { events } = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 1100 },
        { kind: 'face', dir: 1 },
        {
          kind: 'waitForShackle',
          id: GAOLER_FLAIL_RINGS[0],
          until: 'hookable',
        },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 120 },
      ]
    );
    assert.ok(at(events, 'chain-hooked:-1:shackle:flail-1-ring') > 0);
    assert.equal(at(events, 'gaoler-tore:-1'), 200 + power.flail.embedTicks);
  });

  void it('the boss bar counts six seals and says when the keyhole is open', () => {
    let saw = '';
    const { sim } = playP(0, clonesOf(0), runnerOf(0), (s) => {
      const bar = gaolerBar(s);
      if (bar.status.includes('Keyhole open')) saw = bar.status;
    });
    assert.ok(saw.startsWith('Same Side · Keyhole open'));
    assert.deepEqual(gaolerSealsIntact(sim), [
      false,
      false,
      true,
      true,
      true,
      true,
    ]);
    const g = sim.gaoler!;
    assert.deepEqual(gaolerKeyhole(g, power), { x: 1500, y: 250 });
    assert.equal(shackleChains(sim, 'gauntlet-ring').length, 0);
  });
});
