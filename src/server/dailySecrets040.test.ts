import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_040, DAILY_040_SOLUTION } from '../shared/chambers/daily040';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-040 · Boulder Chase: no secrets (the doc places no gold). These
 * checks pin the design: in each segment a statue stops the first boulder,
 * echo 2's brake stops the second, and the ways found in the build to
 * spend only one brake stay shut (an echo setting a boulder off early,
 * waiting a boulder out from the ledge above, laying an iron crate alone).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
const segment = (i: number): Part => DAILY_040_SOLUTION.segments![i]!;

const escapes = (level: LevelDef, seg: number, part: Part): boolean => {
  const sol = solveLevelWithScript(level, part, seg);
  return (
    sol.escaped &&
    verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment: seg }).escaped
  );
};

/** The final run's events, and its sim at the end. */
const play = (seg: number) => {
  const sol = solveLevelWithScript(DAILY_040, segment(seg), seg);
  const sim = createInitialSimulation(
    DAILY_040,
    sol.ghostRuns,
    'hooded-runner',
    {
      segment: seg,
    }
  );
  const out: string[] = [];
  let turnstile: { feet: number; tick: number } | null = null;
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    out.push(...sim.events);
    const g = sim.ghosts[1];
    if (seg === 2 && g && g.strain === 'stall' && !turnstile) {
      turnstile = { feet: 300 - (g.y + ACTOR_HEIGHT), tick: sim.tick };
    }
  }
  return { sol, sim, out, turnstile };
};

/** Your script from the start up to (and with) the runTo at x. */
const upTo = (part: Part, x: number): WaypointAction[] => {
  const i = part.finalPlayer.findIndex((a) => a.kind === 'runTo' && a.x === x);
  return part.finalPlayer.slice(0, i + 1);
};

/** Each segment's mark: the plate you stand on for the slow thing. */
const MARK = [1433, 3240, 4453];
/** Each segment's first climb mark (its boulder is the statue's). */
const FIRST = [753, 2433, 3753];
const LATE = ['b2', 'b4', 'b6'];
const EARLY = ['b1', 'b3', 'b5'];

const withoutWaits = (a: WaypointAction[]): WaypointAction[] =>
  a.filter((x) => x.kind !== 'waitForClone');

/** Your script without the stone crate (the mark 2899 to the stowed chain). */
const skipCrate = (a: WaypointAction[]): WaypointAction[] => {
  const from = a.findIndex((x) => x.kind === 'runTo' && x.x === 2899);
  if (from < 0) return a;
  const to = a.findIndex((x, i) => i > from && x.kind === 'waitForChain');
  return [...a.slice(0, from), ...a.slice(to + 1)];
};

/**
 * Echo 2 walks your route to the mark and stands on the plate (its boulder
 * goes early); you wait at the first climb until that boulder has stopped.
 */
const sacrifice = (seg: number): Part => {
  const part = segment(seg);
  const mine = skipCrate(withoutWaits(part.finalPlayer));
  const route = skipCrate(withoutWaits(upTo(part, MARK[seg]!)));
  const at = mine.findIndex((a) => a.kind === 'runTo' && a.x === FIRST[seg]);
  return {
    clones: [
      part.clones[0]!,
      { actions: [...route, { kind: 'wait', ticks: 30 }] },
    ],
    finalPlayer: [
      ...mine.slice(0, at + 1),
      {
        kind: 'waitForBoulder',
        id: LATE[seg]!,
        until: 'stopped',
        maxTicks: 1500,
      },
      { kind: 'wait', ticks: 10 },
      ...mine.slice(at + 1),
    ],
  };
};

void describe('Daily 40 · Boulder Chase', () => {
  void it('stops B1 on a statue and B2 on a stalled echo', () => {
    const { sol, out } = play(0);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 720);
    for (const e of [
      'clone-petrified:0:sp1',
      'boulder-stopped:b1:statue:0',
      'clone-fractured:1:stall',
      'boulder-released:b2',
      'boulder-stopped:b2:stall:1',
      'beacon-lit:0',
    ]) {
      assert.ok(out.includes(e), e);
    }
  });

  void it('stops B3 on a statue and B4 on the stone you and echo 2 reel down', () => {
    const { sol, out } = play(1);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 664);
    for (const e of [
      'boulder-stopped:b3:statue:0',
      'chain-hooked:1:crate:ic',
      'chain-hooked:-1:crate:ic',
      'chain-torn:-1',
      'boulder-stopped:b4:crate:ic',
      'beacon-lit:1',
    ]) {
      assert.ok(out.includes(e), e);
    }
  });

  void it('stops B5 on a statue and B6 on a turnstile you walk under', () => {
    const { sol, out, turnstile } = play(2);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 587);
    for (const e of [
      'boulder-stopped:b5:statue:0',
      'boulder-stopped:b6:stall:1',
    ]) {
      assert.ok(out.includes(e), e);
    }
    // Frozen mid-hop: your 38 px box clears it by at least a pixel.
    assert.ok(turnstile);
    assert.ok(turnstile.feet >= ACTOR_HEIGHT + 1, `feet ${turnstile.feet}`);
    assert.ok(turnstile.feet <= 42, `feet ${turnstile.feet}`);
  });

  void it('parks a boulder set off early on the mark, sealing the segment', () => {
    for (const seg of [0, 1, 2]) {
      assert.equal(escapes(DAILY_040, seg, sacrifice(seg)), false, `${seg}`);
    }
    // Without the sills past the marks, segments 1 and 3 fell to it.
    const noSills: LevelDef = {
      ...DAILY_040,
      platforms: DAILY_040.platforms.filter((p) => !p.id.startsWith('bc-sill')),
    };
    assert.equal(escapes(noSills, 0, sacrifice(0)), true);
    assert.equal(escapes(noSills, 2, sacrifice(2)), true);
  });

  void it('parks B4 in G2 even when an echo shoots TB2 as it sets B4 off', () => {
    const part = segment(1);
    const shooter: WaypointAction[] = [
      ...skipCrate(part.finalPlayer).slice(0, -3),
      { kind: 'runTo', x: 3460, maxTicks: 200 },
    ];
    const base = sacrifice(1);
    // B4 parks past the beacon: step back off it onto BC2.
    const plan: Part = {
      clones: [part.clones[0]!, { actions: shooter }],
      finalPlayer: [...base.finalPlayer, { kind: 'runTo', x: 3420 }],
    };
    assert.equal(escapes(DAILY_040, 1, plan), false);
    const noSill: LevelDef = {
      ...DAILY_040,
      platforms: DAILY_040.platforms.filter((p) => p.id !== 'bc-sill-2'),
    };
    assert.equal(escapes(noSill, 1, plan), true);
  });

  void it('parks a first boulder you let roll past on the first climb’s mark', () => {
    const noLips: LevelDef = {
      ...DAILY_040,
      platforms: DAILY_040.platforms.filter((p) => !p.id.startsWith('bc-lip')),
    };
    for (const seg of [1, 2]) {
      // Everyone waits on the ledge until the boulder below has gone by;
      // echo 1 is left out.
      const late = (a: WaypointAction[]): WaypointAction[] => [
        {
          kind: 'waitForBoulder',
          id: EARLY[seg]!,
          until: 'stopped',
          maxTicks: 600,
        },
        { kind: 'wait', ticks: 60 },
        ...a,
      ];
      const plan: Part = {
        clones: [{ actions: late(segment(seg).clones[1]!.actions) }],
        finalPlayer: late(withoutWaits(segment(seg).finalPlayer)),
      };
      assert.equal(escapes(DAILY_040, seg, plan), false, `${seg}`);
      assert.equal(escapes(noLips, seg, plan), true, `${seg} without lips`);
    }
  });

  void it('needs two chains on the crate: iron you laid alone', () => {
    const part = segment(1);
    const fp = part.finalPlayer;
    const at = fp.findIndex((a) => a.kind === 'runTo' && a.x === 2899) + 3;
    const alone: Part = {
      clones: [part.clones[0]!],
      finalPlayer: [
        ...fp.slice(0, at),
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 2960 },
        { kind: 'jumpTo', x: 3090 },
        ...fp.slice(fp.findIndex((a) => a.kind === 'runTo' && a.x === 3240)),
      ],
    };
    assert.equal(escapes(DAILY_040, 1, alone), false);
    const iron: LevelDef = {
      ...DAILY_040,
      crates: DAILY_040.crates.map((c) => ({
        ...c,
        material: 'iron' as const,
      })),
    };
    assert.equal(escapes(iron, 1, alone), true);
  });
});
