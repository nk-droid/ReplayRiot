import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type Loadout,
} from '../shared/api';
import { STAGE_030 } from '../shared/chambers/stage030';
import { STAGE_036, STAGE_036_SOLUTION } from '../shared/chambers/stage036';
import { STAGE_041, STAGE_041_SOLUTION } from '../shared/chambers/stage041';
import { STAGE_044 } from '../shared/chambers/stage044';
import { STAGE_058 } from '../shared/chambers/stage058';
import { leechBar, leechPower, leechWaitDone } from '../shared/hourglassLeech';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/** Stage 30 P1: build your own two steps and climb onto the gantry. */
const gantryClimb = (x: number, until: number): WaypointAction[] => [
  { kind: 'runTo', x: 462 },
  { kind: 'jumpTo', x: 1006, holdJumpTicks: 26, maxTicks: 300 },
  { kind: 'waitUntil', tick: 284 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 922 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 1040 },
  { kind: 'jump', holdJumpTicks: 26 },
  { kind: 'jump', holdJumpTicks: 26 },
  { kind: 'waitUntil', tick: 470 },
  { kind: 'jumpTo', x: 1110, holdJumpTicks: 26 },
  { kind: 'waitUntil', tick: 536 },
  { kind: 'runTo', x, maxTicks: 200 },
  { kind: 'waitUntil', tick: until },
];

const gantryInputs = (x: number, until: number) =>
  solveLevelWithScript(STAGE_030, {
    clones: [],
    finalPlayer: gantryClimb(x, until),
  }).winningInputs.slice(0, until);

void describe('Boss loadouts (satchel spoils and boss relics)', () => {
  void it('a seal-bonus relic never costs a phase its breaking hit (36, 41)', () => {
    const relics: Loadout[] = [
      { bossRelic: 'gearbreaker-bolts' },
      { bossRelic: 'chrono-lance' },
      { spoil: 'ember-tip' },
    ];
    for (const [level, script] of [
      [STAGE_036, STAGE_036_SOLUTION],
      [STAGE_041, STAGE_041_SOLUTION],
    ] as const) {
      const parts = solveLevelWithScript(level, script).segments ?? [];
      assert.ok(parts.length > 0);
      assert.equal(verifySegmentedRun(level, parts).escaped, true);
      for (const loadout of relics) {
        const v = verifySegmentedRun(level, parts, { loadout });
        assert.equal(
          v.escaped,
          true,
          `${level.id} with ${JSON.stringify(loadout)}: ${v.failReason}`
        );
      }
    }
  });

  void it("the Wraith's rewind never hands back a spent Aegis (30)", () => {
    const sim = createInitialSimulation(STAGE_030, [], 'hooded-runner', {
      segment: 0,
      loadout: { bossRelic: 'sundial-aegis' },
    });
    // Waits on the gantry in the open: the 840 spear finds you.
    const inputs = gantryInputs(1300, 700);
    const absorbed: number[] = [];
    for (let t = 0; t < 1600 && sim.status === 'running'; t += 1) {
      stepSimulation(sim, inputs[t] ?? INPUT_NONE);
      if (sim.events.some((e) => e.startsWith('aegis-absorbed'))) {
        absorbed.push(sim.tick);
        // The spear it caught is spent, not flying on.
        assert.equal(
          sim.wraith?.spears.some((s) => !s.stuck),
          false
        );
      }
    }
    assert.equal(absorbed.length, 1, `absorbed at ${absorbed.join(', ')}`);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failReason, 'Run through by the Hand-Spear!');
  });

  void it('Wraith P1: a 45° shot from the alley below the gantry snaps (30)', () => {
    // Run off the gantry's east end and loose a 45° shot while falling,
    // released anywhere across the 660 exposure.
    const base = gantryInputs(1440, 640);
    let staggers = 0;
    for (let release = 20; release <= 110; release += 1) {
      const sim = createInitialSimulation(STAGE_030, [], 'hooded-runner', {
        segment: 0,
      });
      for (const input of base) stepSimulation(sim, input);
      assert.equal(sim.status, 'running');
      for (let k = 0; k < 160 && sim.status === 'running'; k += 1) {
        const fire = k >= release - 16 && k < release ? INPUT_FIRE : 0;
        stepSimulation(sim, INPUT_RIGHT | fire);
        if (sim.events.some((e) => e.startsWith('wraith-stagger'))) {
          staggers += 1;
        }
      }
    }
    assert.equal(staggers, 0);
  });

  void it('an Aegis-absorbed Sword Slam still ends in its roar (36)', () => {
    const sim = createInitialSimulation(STAGE_036, [], 'hooded-runner', {
      segment: 2,
      loadout: { bossRelic: 'sundial-aegis' },
    });
    let slamAt = -1;
    for (let t = 0; t < 520 && sim.status === 'running'; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('stoneheart-slam')) {
        slamAt = sim.tick;
        assert.ok(sim.events.some((e) => e.startsWith('aegis-absorbed')));
        assert.equal(sim.stoneheart?.mode, 'roar');
      }
    }
    assert.ok(slamAt > 0);
    assert.equal(sim.status, 'running');
  });

  void it("the Leech's bar and waits use the loadout's stagger (58)", () => {
    const power = leechPower(STAGE_058)!;
    const loadout: Loadout = { bossRelic: 'stillwater-hourglass' };
    const sim: SimulationState = createInitialSimulation(
      STAGE_058,
      [],
      'hooded-runner',
      { segment: 0, loadout }
    );
    const g = sim.leech!;
    // Past a plain stagger, still inside the Hourglass's longer one.
    g.staggerAt = g.clock - power.staggerTicks - 2;
    assert.ok(leechBar(sim).status.includes('Reeling'));
    assert.equal(leechWaitDone(sim, { until: 'staggered' }), true);
  });

  void it("an echo whose Aegis takes a boss's hit isn't counted dead (41, 44)", () => {
    const loadout: Loadout = { bossRelic: 'sundial-aegis' };
    for (const level of [STAGE_041, STAGE_044]) {
      // Recorded walking straight into the boss's lethal body.
      const rec = createInitialSimulation(level, [], 'hooded-runner', {
        segment: 0,
        loadout,
      });
      for (let t = 0; t < 220; t += 1) stepSimulation(rec, INPUT_RIGHT);
      const run = buildGhostRunFromState(rec, 'walker', 1);
      const sim = createInitialSimulation(level, [run], 'hooded-runner', {
        segment: 0,
        loadout,
      });
      const events: string[] = [];
      for (let t = 0; t < 220; t += 1) {
        stepSimulation(sim, INPUT_NONE);
        events.push(...sim.events);
      }
      assert.ok(events.includes('aegis-absorbed:shot:0'), level.id);
      assert.equal(sim.ghosts[0]?.alive, true, level.id);
      assert.deepEqual(
        events.filter((e) => e.startsWith('clone-shot:0')),
        [],
        level.id
      );
      assert.equal(sim.shacklejaw?.lastBiteAt ?? -1, -1);
      assert.equal(sim.gaoler?.lastKillAt ?? -1, -1);
    }
  });
});
