import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_069, DAILY_069_SOLUTION } from '../shared/chambers/daily069';
import type { LevelDef } from '../shared/levels';
import { ballPartners } from '../shared/mirrorMatron';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Daily 69 · Matron's Ball: no secrets (the doc places no gold). These
 * checks pin the Ball instead: one echo is two bodies (its glass partner
 * holds her east plates), the partners move with her along the dance card,
 * the shard always finds the echo nearest her, and the cheeses found in the
 * build stay closed (echoes that never move waiting for the card to repeat,
 * a hop in place of a dodge, you standing in for an echo).
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_069_SOLUTION.segments ?? [];
const minuet = parts[0]!;
const waltz = parts[1]!;
const [echoA, echoB] = waltz.clones;

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_069,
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
  return { sim, events };
};

const at = (events: string[], event: string): number => {
  const e = events.find((x) => x.slice(x.indexOf(':') + 1) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const all = (events: string[], prefix: string): string[] =>
  events.filter((x) => x.slice(x.indexOf(':') + 1).startsWith(prefix));

/** Spawn → S1 → S2 → the west balcony, then to centre x `mark`. */
const toBalcony = (mark: number): WaypointAction[] => [
  { kind: 'runTo', x: 585 },
  { kind: 'jumpTo', x: 650, holdJumpTicks: 6 },
  { kind: 'jumpTo', x: 580, holdJumpTicks: 7 },
  { kind: 'jumpTo', x: 470, holdJumpTicks: 10 },
  { kind: 'runTo', x: mark },
];

/** Steps out of the ring painted at `ring` and back to `mark`. */
const sidestep = (ring: number, mark: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: ring },
  { kind: 'runTo', x: mark + 60 },
  { kind: 'waitUntil', tick: ring + 46 },
  { kind: 'runTo', x: mark },
];

/** Your line in the Waltz up to the shot: onto PW3 on RL, facing her. */
const toPW3: WaypointAction[] = waltz.finalPlayer.slice(
  0,
  waltz.finalPlayer.findIndex((a) => a.kind === 'waitUntil')
);

/** You stand on PW3 until `tick`. */
const holdPW3 = (tick: number): WaypointAction[] => [
  ...toPW3,
  { kind: 'waitUntil', tick },
];

/** You hold PW3 and loose Resonance at `tick`, then walk to the portal. */
const shootAt = (tick: number): WaypointAction[] => [
  ...toPW3,
  // A `waitUntil` idles at most 2400 ticks.
  { kind: 'waitUntil', tick: Math.min(tick, 2000) },
  { kind: 'waitUntil', tick },
  { kind: 'fire', arrow: 'resonance' },
  { kind: 'waitForMatron', until: 'defeated', maxTicks: 120 },
  { kind: 'runTo', x: 1840, maxTicks: 500 },
  { kind: 'wait', ticks: 30 },
];

void describe('Daily 69 · Matron’s Ball', () => {
  void it('breaks the Minuet with one echo and the Waltz in bars 1, 3 and 5', () => {
    const p1 = play(0, minuet.clones, minuet.finalPlayer);
    assert.equal(p1.sim.status, 'escaped', p1.sim.failReason);
    // The first shard is painted at echo 1's feet and lands behind it.
    assert.equal(at(p1.events, 'matron-ring:0'), 46);
    assert.equal(at(p1.events, 'matron-shard-land:240:480'), 91);
    // Echo 1 steps on PW; its partner steps on PE in the same tick, in
    // bar 1's curtsy (240–329): both hand-mirrors, the Phase Break.
    assert.equal(at(p1.events, 'switch-on:pw'), 249);
    assert.equal(at(p1.events, 'switch-on:pe'), 249);
    assert.equal(at(p1.events, 'matron-pair-strike'), 249);
    assert.equal(at(p1.events, 'phase-cleared:0'), 249);

    const p2 = play(1, waltz.clones, waltz.finalPlayer);
    assert.equal(p2.sim.status, 'escaped', p2.sim.failReason);
    assert.equal(at(p2.events, 'matron-spotlight:1'), 269);
    assert.equal(at(p2.events, 'matron-spotlight:3'), 841);
    assert.equal(at(p2.events, 'matron-transfix:5'), 1441);
    assert.equal(at(p2.events, 'matron-heart:-1'), 1451);
    assert.equal(at(p2.events, 'matron-defeated'), 1451);
    assert.equal(at(p2.events, 'level-escaped'), 1723);
    // Every shard was painted on echo A, the nearer; none struck.
    assert.deepEqual(
      all(p2.events, 'matron-ring:').map((e) => e.split(':')[0]),
      ['46', '346', '646', '946', '1246']
    );
    assert.equal(all(p2.events, 'matron-ring:1').length, 0);
    assert.equal(all(p2.events, 'matron-shard-hit').length, 0);

    const sol = solveLevelWithScript(DAILY_069, DAILY_069_SOLUTION);
    assert.equal(sol.ticks, 1972);
    assert.equal(
      verifySegmentedRun(DAILY_069, sol.segments ?? []).escaped,
      true
    );
  });

  void it('stands each partner at her mirror point, moving with her', () => {
    const seen: Record<number, { her: number; partners: number[] }> = {};
    play(1, waltz.clones, waltz.finalPlayer, DAILY_069, (sim) => {
      if (![300, 721, 841, 1441].includes(sim.tick)) return;
      seen[sim.tick] = {
        her: Math.round(sim.matron?.ball?.x ?? 0),
        partners: ballPartners(sim).map((p) => Math.round(p.x + 14)),
      };
    });
    // Bar 1 at 960: echoes on 362 and 201, partners on PE3 and PX3.
    assert.deepEqual(seen[300], { her: 960, partners: [1558, 1719] });
    // Half-way through the glide to 1040 the partners have moved 40 px.
    assert.equal(seen[721]?.her, 1000);
    // Bar 3 at 1040 (echoes on 518 and 358); bar 5 at 880 (201 and 46).
    assert.deepEqual(seen[841], { her: 1040, partners: [1562, 1722] });
    assert.deepEqual(seen[1441], { her: 880, partners: [1559, 1714] });
  });

  void it('gives you no partner: alone on PW you light one beam', () => {
    const { sim, events } = play(
      0,
      [],
      [...toBalcony(280), { kind: 'waitUntil', tick: 700 }]
    );
    assert.equal(sim.status, 'running');
    assert.ok(at(events, 'switch-on:pw') > 0);
    assert.equal(at(events, 'switch-on:pe'), -1);
    // Her west hand shatters every curtsy and grows back on the downbeat.
    assert.deepEqual(
      all(events, 'matron-hand:').map((e) => e.split(':').slice(1).join(':')),
      ['matron-hand:l', 'matron-hand:l']
    );
    assert.equal(at(events, 'matron-pair-strike'), -1);
  });

  void it('keeps bar 3 dark when an echo keeps its bar-1 mark', () => {
    // Echo B stays on 200: its partner stands at 1880 in bar 3, off PX3.
    const stayB: Clone = {
      actions: [...toBalcony(200), { kind: 'waitUntil', tick: 1540 }],
    };
    const { sim, events } = play(1, [echoA!, stayB], holdPW3(1950));
    assert.equal(at(events, 'matron-spotlight:1'), 269);
    assert.equal(at(events, 'matron-spotlight:3'), -1);
    assert.equal(at(events, 'matron-transfix:5'), -1);
    // At bar 7 the music stops.
    assert.equal(sim.status, 'failed');
    assert.equal(at(events, 'matron-ball-over'), 1890);
  });

  void it('ends the dance after six bars, so echoes that never move lose', () => {
    // Echoes on their bar-1 marks all phase, A sidestepping every shard:
    // bars 1, 7 and 13 are all at 960. With the doc's repeating card that
    // won at bar 13; the six-bar card stops the music at bar 7.
    const staticA: Clone = {
      actions: [
        ...toBalcony(360),
        ...Array.from({ length: 12 }, (_, k) =>
          sidestep(345 + 300 * k, 360)
        ).flat(),
        { kind: 'waitUntil', tick: 3940 },
      ],
    };
    const staticB: Clone = {
      actions: [
        ...toBalcony(200),
        { kind: 'waitUntil', tick: 2000 },
        { kind: 'waitUntil', tick: 3940 },
      ],
    };
    const repeating: LevelDef = {
      ...DAILY_069,
      matron: DAILY_069.matron?.map((p) => {
        if (!p.ball) return p;
        const { bars: _bars, ...card } = p.ball;
        return { ...p, ball: card };
      }),
    };
    const cheese = play(1, [staticA, staticB], shootAt(3836), repeating);
    assert.equal(cheese.sim.status, 'escaped', cheese.sim.failReason);
    assert.equal(at(cheese.events, 'matron-spotlight:7'), 2041);
    assert.equal(at(cheese.events, 'matron-transfix:13'), 3841);
    assert.equal(at(cheese.events, 'level-escaped'), 4131);
    const closed = play(1, [staticA, staticB], shootAt(3836));
    assert.equal(closed.sim.status, 'failed');
    assert.equal(at(closed.events, 'matron-spotlight:1'), 269);
    assert.equal(at(closed.events, 'matron-ball-over'), 1890);
  });

  void it('strikes the nearest echo on the downbeat, and a hop is no dodge', () => {
    // Echo A holds 360 through the 390 downbeat: struck, its partner gone.
    const stand: Clone = {
      actions: [...toBalcony(360), { kind: 'waitUntil', tick: 600 }],
    };
    const hop: Clone = {
      actions: [
        ...toBalcony(360),
        { kind: 'waitUntil', tick: 378 },
        { kind: 'jump' },
        { kind: 'waitUntil', tick: 600 },
      ],
    };
    // Its feet on the downbeat: on the balcony, then 60+ px up a hop.
    const feet: number[] = [];
    for (const a of [stand, hop]) {
      let partners = -1;
      const { events } = play(
        1,
        [a, echoB!],
        holdPW3(600),
        DAILY_069,
        (sim) => {
          if (sim.tick === 391) feet.push(Math.round(sim.ghosts[0]!.y + 38));
          if (sim.tick === 400) partners = ballPartners(sim).length;
        }
      );
      assert.equal(at(events, 'matron-ring:0'), 46);
      assert.ok(events.includes('346:matron-ring:0'));
      assert.equal(at(events, 'matron-hex:0'), 391);
      assert.equal(partners, 1, 'only echo B still has a partner');
    }
    assert.equal(feet[0], 280);
    assert.ok((feet[1] ?? 280) < 220, `hop feet ${feet[1]}`);
  });

  void it('lets a Resonance Arrow heal a struck echo: its partner re-forms', () => {
    // The doc's alternative: echo B purifies echo A from 200.
    const stand: Clone = {
      actions: [...toBalcony(360), { kind: 'waitUntil', tick: 600 }],
    };
    const healer: Clone = {
      actions: [
        ...toBalcony(200),
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 395 },
        { kind: 'fire', arrow: 'resonance' },
        { kind: 'waitUntil', tick: 600 },
      ],
    };
    const counts: number[] = [];
    const { events } = play(
      1,
      [stand, healer],
      holdPW3(600),
      DAILY_069,
      (sim) => {
        if (sim.tick === 400 || sim.tick === 430) {
          counts.push(ballPartners(sim).length);
        }
      }
    );
    assert.equal(at(events, 'matron-hex:0'), 391);
    assert.ok(at(events, 'clone-purified:0') > 391);
    assert.deepEqual(counts, [1, 2]);
  });

  void it('opens the heart only to Resonance, only while transfixed', () => {
    // A Resonance Arrow at bar 1's hit (an ordinary seal) snaps.
    const early = play(1, waltz.clones, [
      ...toPW3,
      { kind: 'waitUntil', tick: 262 },
      { kind: 'fire', arrow: 'resonance' },
      { kind: 'wait', ticks: 30 },
    ]);
    assert.equal(at(early.events, 'matron-spotlight:1'), 269);
    assert.ok(
      early.events.some((e) => e.endsWith('matron-snap:heart-shut:-1'))
    );
    // A Stun Arrow into the transfixed heart snaps too.
    const stun = play(1, waltz.clones, [
      ...toPW3,
      { kind: 'waitUntil', tick: 1436 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.equal(at(stun.events, 'matron-transfix:5'), 1441);
    assert.ok(stun.events.some((e) => e.endsWith('matron-snap:heart-kind:-1')));
    assert.equal(at(stun.events, 'matron-defeated'), -1);
  });

  void it('needs you on PW3: on the balcony you have no partner', () => {
    // An echo holds PW3 and you take echo B's mark: PX3 never lights.
    const onRL: Clone = {
      actions: [...toPW3, { kind: 'waitUntil', tick: 600 }],
    };
    const { events } = play(
      1,
      [echoA!, onRL],
      [...toBalcony(200), { kind: 'waitUntil', tick: 600 }]
    );
    assert.ok(at(events, 'switch-on:pw3') > 0);
    assert.ok(at(events, 'switch-on:pe3') > 0);
    assert.equal(at(events, 'switch-on:px3'), -1);
    assert.equal(all(events, 'matron-spotlight:').length, 0);
  });
});
