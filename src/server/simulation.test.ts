import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { clonesFrozenAt } from '../shared/bosses';
import { getLevelById, LEVELS, type LevelDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  CRUMBLE_DELAY_TICKS,
  CRUMBLE_RESPAWN_TICKS,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
  solveCampaignLevel,
} from '../shared/presets';

void describe('Replay Riot Deterministic Time-Clone Engine', () => {
  void it('records player inputs and deterministically replays them as a Ghost Clone', () => {
    const level = getLevelById('clocktower-tutorial');
    const sim1 = createInitialSimulation(level, []);

    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim1, INPUT_RIGHT);
    }

    const finalXAttempt1 = sim1.player.x;
    const finalYAttempt1 = sim1.player.y;
    const ghost1 = buildGhostRunFromState(sim1, '[BOT] Tester', 1);

    // Start Attempt 2 with ghost1 and verify the ghost reaches the exact same coordinate at tick 40
    const sim2 = createInitialSimulation(level, [ghost1]);
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim2, INPUT_NONE);
    }

    assert.equal(sim2.ghosts.length, 1);
    assert.equal(sim2.ghosts[0]!.x, finalXAttempt1);
    assert.equal(sim2.ghosts[0]!.y, finalYAttempt1);
  });

  void it('lets a boss freeze clones without changing the run they replay', () => {
    const level = getLevelById('archive-relay');
    const boss = level.boss;
    assert.equal(boss?.boss.id, 'lagwarden');
    if (!boss) return;
    const p = boss.boss.power;

    // Opening hold, then a time-stop at the end of every pulse cycle.
    const firstStop = p.openingHoldTicks + p.pulseEveryTicks - p.pulseHoldTicks;
    assert.equal(clonesFrozenAt(boss, 0), true);
    assert.equal(clonesFrozenAt(boss, p.openingHoldTicks - 1), true);
    assert.equal(clonesFrozenAt(boss, p.openingHoldTicks), false);
    assert.equal(clonesFrozenAt(boss, firstStop - 1), false);
    assert.equal(clonesFrozenAt(boss, firstStop), true);
    assert.equal(clonesFrozenAt(boss, firstStop + p.pulseHoldTicks), false);
    assert.equal(clonesFrozenAt(undefined, 0), false);

    // Record a back-and-forth run without the boss (it stays on the start ledge).
    const plain: LevelDef = { ...level };
    delete plain.boss;
    const recording = createInitialSimulation(plain, []);
    const length = 480;
    for (let i = 0; i < length; i += 1) {
      stepSimulation(
        recording,
        Math.floor(i / 25) % 2 === 0 ? INPUT_RIGHT : INPUT_LEFT
      );
    }
    const ghost = buildGhostRunFromState(recording, '[BOT] Tester', 1);

    // Under the boss the clone is held, frozen by time-stops, then finishes
    // exactly where the recording did.
    const held = createInitialSimulation(level, [ghost]);
    for (let i = 0; i < p.openingHoldTicks; i += 1) {
      stepSimulation(held, INPUT_NONE);
    }
    assert.equal(
      held.ghosts[0]!.x,
      level.spawn.x,
      'Clone waits at spawn while held'
    );
    let frozenTicks = 0;
    while (held.ghostClock < length) {
      if (clonesFrozenAt(boss, held.tick)) frozenTicks += 1;
      stepSimulation(held, INPUT_NONE);
    }
    assert.ok(
      frozenTicks >= p.pulseHoldTicks,
      'At least one time-stop landed mid-run'
    );
    assert.equal(
      held.ghosts[0]!.x,
      recording.player.x,
      'Same final x as the recording'
    );
    assert.equal(
      held.ghosts[0]!.y,
      recording.player.y,
      'Same final y as the recording'
    );
  });

  void it('unlocks exit portal and disables security laser when a ghost holds a switch', () => {
    const level = getLevelById('clocktower-tutorial');
    const communityGhosts = buildSeedCommunityGhosts();
    const tutGhost = communityGhosts.find(
      (cg) => cg.levelId === 'clocktower-tutorial'
    );
    if (!tutGhost) {
      throw new Error('Tutorial community ghost should exist');
    }

    for (const cg of communityGhosts) {
      assert.ok(
        cg.username.startsWith('[BOT]'),
        `Seeded ghost should be clearly labelled as a bot: ${cg.username}`
      );
    }

    const sim = createInitialSimulation(level, [tutGhost.ghostRun]);
    for (let i = 0; i < 180; i += 1) {
      stepSimulation(sim, INPUT_NONE);
    }

    assert.equal(
      sim.activeSwitches['sw-main'],
      true,
      'Ghost should hold down the portal switch'
    );
    assert.equal(
      sim.activeLasers['laser-pit'],
      false,
      'Security laser should be turned off while switch is held'
    );
    assert.equal(
      sim.exitUnlocked,
      true,
      'Exit portal should unlock when switch is held by ghost'
    );
  });

  void it('builds seed leaderboard whose recorded inputs deterministically escape', () => {
    const lb = buildSeedLeaderboard();
    assert.ok(lb.length >= 3);
    for (const entry of lb) {
      assert.ok(
        entry.username.startsWith('[BOT]'),
        `Seeded leaderboard entry should be clearly labelled as a bot: ${entry.username}`
      );
      const level = getLevelById(entry.levelId);
      const sim = createInitialSimulation(level, entry.ghostRuns);
      for (const inp of entry.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
      }
      assert.equal(
        sim.status,
        'escaped',
        `Seed leaderboard entry for ${entry.username} should deterministically escape`
      );
    }
  });

  void it('provides 19 distinct, geometrically sound chambers all genuinely solvable under real physics', () => {
    assert.equal(
      LEVELS.length,
      19,
      'Should define 19 curated campaign chambers'
    );

    const ids = new Set<string>();
    const titles = new Set<string>();

    for (const level of LEVELS) {
      assert.ok(!ids.has(level.id), `Duplicate level id: ${level.id}`);
      ids.add(level.id);
      assert.ok(!titles.has(level.title), `Duplicate title: ${level.title}`);
      titles.add(level.title);

      const switchIds = new Set(level.switches.map((s) => s.id));
      for (const reqId of level.exit.requiredSwitchIds) {
        assert.ok(
          switchIds.has(reqId),
          `${level.id}: exit requires missing switch ${reqId}`
        );
      }
      for (const plat of level.platforms) {
        if (plat.controlledBySwitchId) {
          assert.ok(
            switchIds.has(plat.controlledBySwitchId),
            `${level.id}: platform ${plat.id} references missing switch ${plat.controlledBySwitchId}`
          );
        }
      }
      for (const ls of level.lasers) {
        for (const swId of ls.controlledBySwitchIds) {
          assert.ok(
            switchIds.has(swId),
            `${level.id}: laser ${ls.id} references missing switch ${swId}`
          );
        }
      }

      // Verify every switch rests cleanly on a non-bridge platform
      for (const sw of level.switches) {
        const support = level.platforms.find(
          (p) =>
            p.style !== 'bridge' &&
            p.y === sw.y &&
            sw.x >= p.x &&
            sw.x + sw.width <= p.x + p.width
        );
        assert.ok(
          support,
          `${level.id}: switch ${sw.id} must rest cleanly on a platform`
        );
      }

      // Verify exit rests cleanly on a non-bridge platform
      const exitSupport = level.platforms.find(
        (p) =>
          p.style !== 'bridge' &&
          p.y === level.exit.y &&
          level.exit.x >= p.x + 20 &&
          level.exit.x <= p.x + p.width - 20
      );
      assert.ok(
        exitSupport,
        `${level.id}: exit must rest cleanly on a platform`
      );

      // Verify full physics playability from spawn with recorded clone + player inputs (no teleporting)
      const solution = solveCampaignLevel(level);
      assert.equal(
        solution.escaped,
        true,
        `${level.id} must be solvable from spawn via stepSimulation (${solution.failReason})`
      );
      assert.ok(
        solution.ghostRuns.length <= level.maxClones,
        `${level.id} solution uses more clones than maxClones`
      );

      // Independently replay the recorded clone and player input bitmasks from spawn
      const verifySim = createInitialSimulation(level, solution.ghostRuns);
      for (const inp of solution.winningInputs) {
        if (verifySim.status !== 'running') break;
        stepSimulation(verifySim, inp);
      }
      assert.equal(
        verifySim.status,
        'escaped',
        `${level.id} independent physics replay must reach escaped state`
      );
    }
  });
});

/** A bare test chamber: one long floor at y 500, spawn on the left. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 3,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  rewardRelicId: 'echo-hourglass',
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

const play = (
  level: LevelDef,
  ghosts: GhostRun[],
  steps: Array<[InputBitmask, number]>,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  const sim = createInitialSimulation(level, ghosts);
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

void describe('Hazards', () => {
  void it('needs two bodies on a heavy plate', () => {
    const heavy = {
      id: 'heavy',
      x: 200,
      y: 500,
      width: 76,
      color: 'magenta' as const,
      label: 'Heavy',
      wirePoints: [],
      weight: 2,
    };
    const alone = play(
      lab({ spawn: { x: 224, y: 462 }, switches: [heavy] }),
      [],
      [[INPUT_NONE, 10]]
    );
    assert.equal(alone.switchLoad.heavy, 1);
    assert.equal(alone.activeSwitches.heavy, false, 'One body is not enough');
    const withCrate = play(
      lab({
        spawn: { x: 210, y: 462 },
        switches: [heavy],
        crates: [{ id: 'c', x: 236, y: 462, size: 38 }],
      }),
      [],
      [[INPUT_NONE, 10]]
    );
    assert.equal(withCrate.switchLoad.heavy, 2);
    assert.equal(
      withCrate.activeSwitches.heavy,
      true,
      'You and a crate are enough'
    );
  });

  void it('drops crumbling ledges after a delay and grows them back', () => {
    const level = lab({
      spawn: { x: 400, y: 362 },
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        {
          id: 'brittle',
          x: 360,
          y: 400,
          width: 120,
          height: 24,
          style: 'ledge',
          crumble: true,
        },
      ],
    });
    const phases: string[] = [];
    play(
      level,
      [],
      [[INPUT_NONE, CRUMBLE_DELAY_TICKS + CRUMBLE_RESPAWN_TICKS + 20]],
      (s) => {
        const phase = s.crumbles.brittle!.phase;
        if (phases[phases.length - 1] !== phase) phases.push(phase);
      }
    );
    assert.deepEqual(
      phases,
      ['shaking', 'gone', 'solid'],
      'Shakes, falls, grows back'
    );
  });

  void it('cycles pulsing lasers on their own', () => {
    const level = lab({
      lasers: [
        {
          id: 'pulse',
          x1: 700,
          y1: 200,
          x2: 700,
          y2: 500,
          controlledBySwitchIds: ['nope'],
          pulse: { onTicks: 30, offTicks: 20 },
        },
      ],
    });
    const states: boolean[] = [];
    play(level, [], [[INPUT_NONE, 100]], (s) =>
      states.push(Boolean(s.activeLasers.pulse))
    );
    assert.equal(states.filter(Boolean).length, 60, '30 on, 20 off, twice');
  });
});
