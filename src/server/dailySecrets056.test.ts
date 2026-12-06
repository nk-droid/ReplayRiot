import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_056, DAILY_056_SOLUTION } from '../shared/chambers/daily056';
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
 * daily-056 · The Drowned Engine places no gold or other secret. These
 * checks pin the machine's order (drain and lock at low tide, the brake,
 * the fill at high tide that turns the engine forward, the raft, the race)
 * and the shortcuts found in the build stay closed: holding the sluice
 * through the rise, one echo binding the culvert gate open, a run without
 * the brake, a late swim against the race, a jump from the raft at low
 * water, and the doc's level gate ring (hooked through the brake lever).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [SLUICE, GATE] = DAILY_056_SOLUTION.clones.map((c) => c.actions);
const RUNNER = DAILY_056_SOLUTION.finalPlayer;
const sluice = SLUICE ?? [];
const gate = GATE ?? [];

type Played = {
  sim: SimulationState;
  /** Each event's first tick. */
  at: Record<string, number>;
  verified: boolean;
  /** The farthest east your centre got. */
  farthest: number;
};

const run = (level: LevelDef, part: Part): Played => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  let farthest = 0;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
    farthest = Math.max(farthest, sim.player.x + 14);
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified, farthest };
};

/** The doc's tide: LOW for 6 s (not 4). */
const docTide: LevelDef = {
  ...DAILY_056,
  water: (DAILY_056.water ?? []).map((w) =>
    w.tide?.steps
      ? {
          ...w,
          tide: {
            ...w.tide,
            steps: {
              ...w.tide.steps,
              stops: w.tide.steps.stops.map((s, i) =>
                i === 0 ? { ...s, holdTicks: 360 } : s
              ),
            },
          },
        }
      : w
  ),
};

/** Ties and binds hold the rings, as on any other sluice. */
const tiedRings: LevelDef = {
  ...DAILY_056,
  sluices: (DAILY_056.sluices ?? []).map((s) => ({ ...s, heldOnly: false })),
};

/** The doc's open tail-race: no siphon roof. */
const openRace: LevelDef = {
  ...DAILY_056,
  platforms: DAILY_056.platforms.filter((p) => p.id !== 'de-siphon'),
};

/** The doc's sill at 340 (the culvert opening 240–340). */
const docSill: LevelDef = {
  ...DAILY_056,
  platforms: DAILY_056.platforms.map((p) =>
    p.id === 'de-sill'
      ? { ...p, y: 340, height: 200 }
      : p.id === 'de-gate-g'
        ? { ...p, height: 100 }
        : p
  ),
};

/** The doc's culvert gate ring: level with E's hand, its slot running west. */
const levelRing: LevelDef = {
  ...DAILY_056,
  sluices: (DAILY_056.sluices ?? []).map((s) =>
    s.id === 'de-g'
      ? { ...s, handle: { x: 1870, y: 201 }, slotAxis: 'x', slotDir: -1 }
      : s
  ),
};

/** Echo 2 crosses to E and shoots the brake (the first nine steps). */
const TO_E = gate.slice(0, 9);
/** Echo 1 drains and lets go (the first six steps). */
const DRAIN = sluice.slice(0, 6);

void describe('Daily 56 · The Drowned Engine', () => {
  void it('runs the machine in order: drain, lock, brake, fill, raft, race', () => {
    const sol = solveLevelWithScript(DAILY_056, DAILY_056_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const sim = createInitialSimulation(DAILY_056, sol.ghostRuns);
    const at: Record<string, number> = {};
    const last: Record<string, number> = {};
    let pitAtRise = -1;
    let onSill = -1;
    let liveAt = -1;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) {
        at[e] ??= sim.tick;
        last[e] = sim.tick;
      }
      // The harbor is high again (tick 360), the locked pit isn't.
      if (sim.tick === 400) pitAtRise = waterSurfaceY(sim, 'de-pit') ?? -1;
      const p = sim.player;
      if (onSill < 0 && p.onGround && p.y + 38 === 320 && p.x + 14 > 1880) {
        onSill = sim.tick;
      }
      // The pit goes live again once the flood covers the node (y 380).
      const pit = waterSurfaceY(sim, 'de-pit') ?? 999;
      if (liveAt < 0 && sim.tick > 444 && pit <= 380) {
        liveAt = sim.tick;
      }
    }
    assert.equal(sim.status, 'escaped');
    assert.equal(at['level-escaped'], 688);
    // Echo 1 drains the pit at low tide and lets go: it's locked low.
    assert.equal(at['sluice-open:de-s'], 32);
    assert.equal(at['sluice-shut:de-s'], 212);
    assert.equal(pitAtRise, 460, 'still low with the harbor high');
    // Echo 2's level shot from E releases the brake; then it holds G.
    assert.equal(at['lever-flipped:de-brake:left'], 417);
    assert.equal(at['flywheel-released:de-wheel'], 418);
    assert.equal(at['sluice-open:de-g'], 437);
    // The high tide pours in: the engine turns forward, the race turns.
    assert.equal(last['sluice-open:de-s'], 443);
    assert.equal(at['flywheel-forward:de-wheel'], 444);
    // You leave the raft for the sill before the pit goes live.
    assert.ok(onSill > 444 && onSill < liveAt, `${onSill} < ${liveAt}`);
    assert.equal(liveAt, 523);
    // The forward spin outlasts the swim: you leave with it still turning.
    assert.equal(sim.flywheels?.['de-wheel']?.dir, 1);
    assert.equal(waterSurfaceY(sim, 'de-pit'), 300);
    assert.ok(verifyRun(DAILY_056, sol.ghostRuns, sol.winningInputs).escaped);
  });

  void it('floods the walkway if the sluice is held through the rise', () => {
    // Echo 1 never lets go: the pit drains, then follows the tide back up.
    const hold: WaypointAction[] = [
      ...sluice.slice(0, 4),
      { kind: 'waitForWater', id: 'de-pit', above: 300, maxTicks: 1200 },
      { kind: 'chain', action: 'release' },
      { kind: 'wait', ticks: 400 },
    ];
    const g2: WaypointAction[] = [...TO_E, ...gate.slice(9)];
    const ride: WaypointAction[] = [
      { kind: 'waitForWater', id: 'de-pit', above: 440, maxTicks: 1200 },
      ...RUNNER.slice(5),
    ];
    /** You cross once the pit is dry (or, `early`, the moment it's dead). */
    const part = (early: boolean): Part => ({
      clones: [{ actions: hold }, { actions: g2 }],
      finalPlayer: [
        { kind: 'runTo', x: 1080 },
        { kind: 'waitForWater', id: 'de-pit', below: early ? 381 : 460 },
        ...RUNNER.slice(2, 4),
        ...ride,
      ],
    });
    for (const early of [false, true]) {
      const now = run(DAILY_056, part(early));
      assert.equal(now.verified, false);
      assert.equal(now.sim.failReason, 'Electrocuted in live water!');
      assert.equal(now.sim.tick, 320, 'on the walkway as the flood goes live');
    }
    // With the doc's 6 s low tide, holding straight through worked.
    const doc = run(docTide, part(false));
    assert.equal(doc.verified, true, 'the doc tide never needed the lock');
    assert.equal(doc.at['level-escaped'], 641);
  });

  void it('needs two echoes: a bound gate ring no longer holds', () => {
    // One echo drains and fills late. You cross to E, shoot the brake, open
    // G and bind its ring to the lever, then ride the raft up.
    const late: WaypointAction[] = [
      ...DRAIN,
      { kind: 'waitUntil', tick: 560 },
      ...sluice.slice(7),
    ];
    const runner: WaypointAction[] = [
      ...TO_E,
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 12 },
      { kind: 'chain', action: 'bind' },
      { kind: 'runTo', x: 1560 },
      { kind: 'runTo', x: 1740 },
      { kind: 'jumpTo', x: 1820 },
      { kind: 'waitForWater', id: 'de-pit', above: 440, maxTicks: 900 },
      ...RUNNER.slice(5),
    ];
    const part: Part = { clones: [{ actions: late }], finalPlayer: runner };
    const now = run(DAILY_056, part);
    assert.equal(now.at['chain-bound:-1:sluice:de-g:lever:de-brake:185'], 445);
    assert.equal(now.at['sluice-shut:de-g'], 445, 'it shuts as it is bound');
    assert.equal(now.verified, false);
    const tied = run(tiedRings, part);
    assert.equal(tied.verified, true, 'a bind held the gate: one echo');
    assert.equal(tied.at['level-escaped'], 1212);
  });

  void it('never turns the engine without the brake shot', () => {
    const noShot = gate.filter((a) => a.kind !== 'fire');
    const r = run(DAILY_056, {
      clones: [{ actions: sluice }, { actions: noShot }],
      finalPlayer: RUNNER,
    });
    assert.equal(r.at['flywheel-forward:de-wheel'], undefined);
    assert.ok(r.at['sluice-open:de-g'] && r.at['sluice-open:de-s']);
    // Into the race on the backward current: swept back to the culvert.
    assert.ok(r.farthest < 2000, `${r.farthest}`);
    assert.equal(r.verified, false);
  });

  void it('sweeps you back once the engine has run down', () => {
    // Wait on the sill until the flywheel idles (843), then swim.
    const late = (feetY?: number): WaypointAction[] => [
      ...RUNNER.slice(0, 6),
      { kind: 'waitUntil', tick: 900 },
      feetY === undefined
        ? { kind: 'swimTo', x: 2660, maxTicks: 400 }
        : { kind: 'swimTo', x: 2660, feetY, maxTicks: 400 },
    ];
    const holdOn: WaypointAction[] = [
      ...gate.slice(0, -1),
      { kind: 'wait', ticks: 1200 },
    ];
    const part = (actions: WaypointAction[]): Part => ({
      clones: [{ actions: sluice }, { actions: holdOn }],
      finalPlayer: actions,
    });
    const under = run(DAILY_056, part(late(600)));
    assert.equal(under.at['flywheel-idle:de-wheel'], 843);
    assert.ok(under.farthest < 2000, `${under.farthest}`);
    // Breaching like a dolphin doesn't help under the siphon's roof...
    const breach = run(DAILY_056, part(late()));
    assert.ok(breach.farthest < 2000, `${breach.farthest}`);
    // ...but in the doc's open race it made headway against the current.
    const open = run(openRace, part(late()));
    assert.ok(open.farthest > 2600, `${open.farthest}`);
  });

  void it('keeps the culvert out of reach from the raft at low water', () => {
    // Echo 1 only drains; echo 2 holds G; you jump from the raft at 470.
    const drainOnly: WaypointAction[] = [
      ...DRAIN,
      { kind: 'wait', ticks: 600 },
    ];
    const jump: WaypointAction[] = [
      ...RUNNER.slice(0, 4),
      { kind: 'waitUntil', tick: 470 },
      { kind: 'jumpTo', x: 1900 },
      { kind: 'wait', ticks: 60 },
    ];
    const part: Part = {
      clones: [{ actions: drainOnly }, { actions: gate }],
      finalPlayer: jump,
    };
    const now = run(DAILY_056, part);
    assert.equal(now.sim.player.y + 38, 500, 'back down in the trench');
    // At the doc's sill (340) the same jump landed in the culvert.
    const doc = run(docSill, part);
    assert.equal(doc.sim.player.y + 38, 340);
    assert.ok(doc.sim.player.x + 14 > 1880);
  });

  void it('puts the gate ring above the brake lever, not level with it', () => {
    // Hooked level from E (the doc), the hook bites the lever's ball first
    // and the reel knocks it back: the brake is on again.
    const levelHook: WaypointAction[] = [
      ...TO_E,
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 12 },
      { kind: 'wait', ticks: 400 },
    ];
    const r = run(levelRing, {
      clones: [{ actions: sluice }, { actions: levelHook }],
      finalPlayer: RUNNER,
    });
    assert.ok(r.at['chain-hooked:1:lever:de-brake']);
    assert.equal(r.at['lever-flipped:de-brake:right'], 424);
    assert.equal(r.at['flywheel-forward:de-wheel'], undefined);
    assert.equal(r.verified, false);
  });
});
