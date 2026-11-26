import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import { DAILY_079, DAILY_079_SOLUTION } from '../shared/chambers/daily079';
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

/**
 * Daily 79 · Abbot's Undertow: no secrets (the doc places no gold). These
 * checks pin the rehearsal instead: the gauge's plants, the still echo that
 * only lags, the placed snag and the dilated pull, and the cheeses closed
 * in the build (a sluice tied off at an Anchor ring, 45° shots that dodge a
 * shut grille, pulling "on time", and waiting the gauge out).
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_079_SOLUTION.segments ?? [];
const rising = parts[0]!;
const undertow = parts[1]!;

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_079,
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
const all = (events: string[], prefix: string): string[] =>
  events.filter((x) => x.slice(x.indexOf(':') + 1).startsWith(prefix));

/** Hourglass contact of any kind: a stagger, a seal, or a snap on it. */
const touchesHourglass = (events: string[]): boolean =>
  events.some((e) =>
    /:abbot-(stagger|seal|snap:(rim|kind|shut))/.test(e.slice(e.indexOf(':')))
  );

/** A lone runner walks (no echoes) to centre x, as the controller would. */
const walkTo = (sim: SimulationState, x: number, limit = 700): boolean => {
  for (let t = 0; t < limit && sim.status === 'running'; t += 1) {
    const d = x - (sim.player.x + 14);
    if (Math.abs(d) < 2.5 && sim.player.onGround) return true;
    stepSimulation(sim, d > 0 ? INPUT_RIGHT : INPUT_LEFT);
  }
  return false;
};

/**
 * A lone runner at x, from `wait` on: a jump held 14 ticks with the bow
 * drawn (45°) and loosed `release` ticks in. True if it reached the hourglass.
 */
const jumpShot = (
  level: LevelDef,
  segment: number,
  x: number,
  face: -1 | 1,
  wait: number,
  release: number
): boolean => {
  const sim = createInitialSimulation(level, [], 'hooded-runner', { segment });
  if (!walkTo(sim, x)) return false;
  stepSimulation(sim, face < 0 ? INPUT_LEFT : INPUT_RIGHT);
  while (sim.tick < wait && sim.status === 'running') stepSimulation(sim, 0);
  const events: string[] = [];
  for (let t = 0; t < 120 && sim.status === 'running'; t += 1) {
    const inp: InputBitmask =
      (t < 14 ? INPUT_JUMP : 0) | (t < release ? INPUT_FIRE : 0);
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
  }
  return touchesHourglass(events);
};

void describe('Daily 79 · Abbot’s Undertow', () => {
  void it('clears both phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(DAILY_079, DAILY_079_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.equal(sol.ticks, 2130);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 2);
    const v = verifySegmentedRun(DAILY_079, segs);
    assert.equal(v.escaped, true, v.failReason);
    segs.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(DAILY_079, fewer, part.winningInputs, {
          segment,
        });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1} echo ${drop + 1}`
        );
      });
    });
    assert.equal(abbotSealCount(DAILY_079), 5);
  });

  void it('The Rising: plants on the gauge, a still echo that only lags, the Ebb', () => {
    let lag = 0;
    let drift = 0;
    const { sim, events } = play(
      0,
      rising.clones,
      rising.finalPlayer,
      DAILY_079,
      (s) => {
        lag = Math.max(lag, s.slowField?.lag[0] ?? 0);
        drift = Math.max(drift, s.snag?.drift[0] ?? 0);
      }
    );
    assert.equal(sim.status, 'escaped', sim.failReason);
    // The staff rises 45 ticks before each strike; each strike lifts the
    // slowtide a terrace (460 → 420 → 380).
    assert.equal(at(events, 'abbot-plant-windup:1'), 316);
    assert.equal(at(events, 'abbot-plant:1:420'), 361);
    assert.equal(at(events, 'abbot-plant:2:380'), 721);
    // Your led shot lands 3 ticks into the gold; the seal 60 ticks later.
    assert.equal(at(events, 'abbot-stagger:-1'), 364);
    assert.equal(at(events, 'abbot-seal:arrow:-1:1'), 424);
    // Echo 1 stood on the grille plate before the tide reached T1: it falls
    // behind its recording, but never drifts.
    assert.equal(at(events, 'slow-enter:0:tide'), 397);
    assert.ok(lag > 150, `lag ${lag}`);
    assert.equal(drift, 0);
    // Echo 2 reels sluice-w just after the plant-2 stagger; your Ebb arrow
    // lands while it holds the chain.
    assert.equal(all(events, 'abbot-stagger:-1')[1]?.split(':')[0], '724');
    assert.equal(at(events, 'sluice-open:sluice-w'), 744);
    assert.equal(at(events, 'abbot-seal:ebb:-1:2'), 834);
    assert.equal(at(events, 'phase-cleared:0'), 834);
    assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'none'));
  });

  void it('Undertow: the snag lands 4 tiles past the waterline; the pull lands dilated', () => {
    let stallX = -1;
    const { sim, events } = play(
      1,
      undertow.clones,
      undertow.finalPlayer,
      DAILY_079,
      (s) => {
        const g = s.ghosts[0];
        if (g && g.strain === 'stall' && stallX < 0) stallX = g.x + 14;
      }
    );
    assert.equal(sim.status, 'escaped', sim.failReason);
    // Echo 1 walks off T1 into the tide (196) and keeps walking: its drift
    // ghost shows 25 ticks in and it snags 60 later, 164 px on, on the plate.
    assert.equal(at(events, 'slow-enter:0:tide'), 196);
    assert.equal(at(events, 'snag-drift:0'), 221);
    assert.equal(at(events, 'paradox-snag:0'), 280);
    assert.ok(Math.abs(stallX - 1026) < 1, `stall at ${stallX}`);
    assert.equal(sim.activeSwitches['p-font'], true);
    // Seals 3 and 4 at plants 2 and 3; the rack refills you for the sixth.
    assert.equal(at(events, 'abbot-seal:arrow:-1:1'), 649);
    assert.equal(at(events, 'abbot-seal:arrow:-1:2'), 954);
    assert.equal(at(events, 'rack-used:rack-e:-1'), 956);
    // Echo 2 stands still on T2 until the tide reaches it (637). Its hook,
    // recorded at 920, is thrown at 637 + 2 × (920 − 637) + 2.
    assert.equal(at(events, 'slow-enter:1:tide'), 637);
    assert.equal(at(events, 'chain-fired:1:0'), 1205);
    // You stagger him at plant 4, hold sluice-e, and loose Low Tide while
    // both are open.
    assert.equal(all(events, 'abbot-stagger:-1')[2]?.split(':')[0], '1214');
    assert.equal(at(events, 'sluice-open:sluice-e'), 1215);
    assert.equal(at(events, 'sluice-open:sluice-w'), 1249);
    assert.equal(at(events, 'abbot-seal:ebb:-1:3'), 1296);
    assert.equal(at(events, 'abbot-defeated'), 1296);
    assert.equal(abbotBar(sim).state, 'defeated');
    assert.deepEqual(abbotSealsIntact(sim), [
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  void it('a pull recorded "on time" lands 9 s late, after the gauge runs out', () => {
    const late = undertow.clones.map((c, i) =>
      i === 1
        ? {
            ...c,
            actions: c.actions.map((a) =>
              a.kind === 'waitUntil' ? { ...a, tick: 1205 } : a
            ),
          }
        : c
    );
    const { sim, events } = play(1, late, undertow.finalPlayer);
    assert.notEqual(sim.status, 'escaped');
    assert.equal(at(events, 'sluice-open:sluice-w'), -1);
    // Your Low Tide arrow snaps: the west sluice is still shut.
    assert.equal(at(events, 'abbot-snap:shut:-1'), 1296);
    assert.match(sim.failReason, /gauge has run out/);
  });

  void it('Undertow has no dry perch west: echo 2 waiting on the balcony pulled undilated', () => {
    // Echo 2 waits on the west balcony (never flooded) and comes down to T2
    // only once your east sluice has drained the tide: no lag, no dilation.
    const perch: Clone = {
      actions: [
        { kind: 'runTo', x: 360 },
        { kind: 'jumpTo', x: 446 },
        { kind: 'waitUntil', tick: 1215 },
        { kind: 'runTo', x: 520 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
        { kind: 'chain', action: 'reel', ticks: 10 },
      ],
    };
    const runner = undertow.finalPlayer.map((a) =>
      a.kind === 'waitUntil' && a.tick === 1270 ? { ...a, tick: 1300 } : a
    );
    const kept: LevelDef = {
      ...DAILY_079,
      abbot: (DAILY_079.abbot ?? []).map((p) => ({ ...p, layer: [] })),
    };
    let lag = 0;
    const was = play(1, [undertow.clones[0]!, perch], runner, kept, (s) => {
      lag = Math.max(lag, s.slowField?.lag[1] ?? 0);
    });
    assert.equal(was.sim.status, 'escaped');
    assert.equal(lag, 0);
    assert.equal(at(was.events, 'abbot-seal:ebb:-1:3'), 1326);
    // Now the balcony is The Rising's alone: echo 2 waits on T3, the tide
    // takes it at plant 3, and it snags the moment it moves.
    const now = play(1, [undertow.clones[0]!, perch], runner);
    assert.equal(at(now.events, 'paradox-snag:1'), 1287);
    assert.notEqual(now.sim.status, 'escaped');
  });

  void it('a sluice holds only in a hand: an Anchor-ring tie let the runner Ebb alone', () => {
    // The runner staggers at plant 2, drops to T2, plants an Anchor Arrow in
    // the T3 riser, reels sluice-w and ties it at that ring, hops onto T3
    // and looses the Ebb mid-jump. Without `heldOnly` the tie held.
    const runner: WaypointAction[] = [
      ...rising.finalPlayer.slice(0, 9),
      { kind: 'runTo', x: 497 },
      { kind: 'face', dir: -1 },
      { kind: 'fire', arrow: 'anchor' },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'waitForChain', until: 'attached', maxTicks: 30 },
      { kind: 'chain', action: 'reel', ticks: 10 },
      { kind: 'chain', action: 'tie' },
    ];
    const tieOff = (level: LevelDef) => {
      const sol = solveLevelWithScript(
        level,
        { clones: [rising.clones[0]!], finalPlayer: runner },
        0
      );
      const sim = createInitialSimulation(
        level,
        sol.ghostRuns,
        'hooded-runner',
        {
          segment: 0,
        }
      );
      const events: string[] = [];
      const step = (inp: InputBitmask) => {
        stepSimulation(sim, inp);
        for (const e of sim.events) events.push(`${sim.tick}:${e}`);
      };
      for (const inp of sol.winningInputs) {
        if (events.some((e) => /:chain-tied:/.test(e))) break;
        step(inp);
      }
      // Hop west onto T3 (two SWAPs back to Stun), face east, jump-shoot.
      for (let t = 0; t < 80 && sim.status === 'running'; t += 1) {
        const p = sim.player;
        if (p.onGround && p.y + 38 <= 361 && p.x + 14 <= 470) break;
        const swap = t === 0 || t === 2 ? INPUT_SWAP : 0;
        step(INPUT_LEFT | (t < 12 ? INPUT_JUMP : 0) | swap);
      }
      step(INPUT_RIGHT);
      for (let t = 0; t < 110 && sim.status === 'running'; t += 1) {
        step((t < 22 ? INPUT_JUMP : 0) | (t === 13 ? INPUT_FIRE : 0));
      }
      return { sim, events };
    };
    const loose: LevelDef = {
      ...DAILY_079,
      sluices: (DAILY_079.sluices ?? []).map((s) => ({
        ...s,
        heldOnly: false,
      })),
    };
    const was = tieOff(loose);
    assert.ok(all(was.events, 'chain-tied:-1:ring:anchor-').length > 0);
    assert.equal(was.sim.status, 'escaped');
    assert.equal(at(was.events, 'abbot-seal:ebb:-1:2'), 860);
    const now = tieOff(DAILY_079);
    assert.ok(all(now.events, 'chain-tied:-1:ring:anchor-').length > 0);
    // The tie lets go of the wheel at once, and the arrow finds it shut.
    assert.equal(at(now.events, 'sluice-shut:sluice-w'), 751);
    assert.equal(at(now.events, 'abbot-snap:shut:-1'), 860);
    assert.notEqual(now.sim.status, 'escaped');
  });

  void it('no 45° shot reaches an hourglass past its shut grille', () => {
    // The Rising: jumping under the west grille's lip shoved you out past
    // its east face, and a 45° shot from there hit the hourglass. The grille
    // now overhangs the font by 40 px.
    const narrow: LevelDef = {
      ...DAILY_079,
      platforms: DAILY_079.platforms.map((p) =>
        p.id === 'au-grille-w' ? { ...p, width: 40 } : p
      ),
    };
    const sweep = (
      level: LevelDef,
      segment: number,
      xs: number[],
      face: -1 | 1,
      wait: number
    ) =>
      xs.some((x) =>
        [16, 17, 18, 19, 20, 21, 22, 24, 26].some((r) =>
          jumpShot(level, segment, x, face, wait, r)
        )
      );
    assert.equal(sweep(narrow, 0, [781, 784, 787], 1, 336), true);
    assert.equal(sweep(DAILY_079, 0, [781, 784, 787, 793, 799], 1, 336), false);
    // Undertow: from the font's east end a jumping 45° shot met an
    // hourglass at x 1030; at 1060 it can't.
    const near: LevelDef = {
      ...DAILY_079,
      abbot: (DAILY_079.abbot ?? []).map((p, i) =>
        i === 1 && p.plants
          ? {
              ...p,
              plants: {
                ...p.plants,
                hourglass: { x: 1030, y: 250, radius: 20 },
              },
            }
          : p
      ),
    };
    assert.equal(sweep(near, 1, [1116, 1122], -1, 276), true);
    assert.equal(sweep(DAILY_079, 1, [1110, 1116, 1122, 1125], -1, 276), false);
  });

  void it('an arrow on the telegraph snaps on the white rim; waiting the gauge out fails', () => {
    const early: WaypointAction[] = [
      ...rising.finalPlayer.slice(0, 3),
      { kind: 'waitUntil', tick: 300 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 60 },
    ];
    const { events } = play(0, rising.clones, early);
    assert.equal(at(events, 'abbot-snap:rim:-1'), 344);
    assert.equal(at(events, 'abbot-stagger:-1'), -1);
    const idle = play(0, [], [{ kind: 'wait', ticks: 1400 }]);
    assert.equal(idle.sim.status, 'failed');
    assert.equal(idle.sim.tick, 1170);
    assert.match(idle.sim.failReason, /gauge has run out/);
  });

  void it('Undertow takes six Stun Arrows: without the rack the last is dry', () => {
    const bare: LevelDef = { ...DAILY_079, racks: [] };
    const { sim, events } = play(
      1,
      undertow.clones,
      undertow.finalPlayer,
      bare
    );
    assert.notEqual(sim.status, 'escaped');
    assert.equal(at(events, 'shot-dry:-1'), 1272);
  });
});
