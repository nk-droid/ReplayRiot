import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { ghostDelayTicks } from '../shared/bosses';
import { getLevelById, LEVELS, type LevelDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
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

  void it('lets a boss hold clones at spawn before their recording replays', () => {
    const level = getLevelById('archive-relay');
    const delay = ghostDelayTicks(level.boss);
    assert.equal(level.boss?.boss.id, 'lagwarden');
    assert.ok(delay > 0);
    const plain: LevelDef = { ...level };
    delete plain.boss;

    const recording = createInitialSimulation(plain, []);
    for (let i = 0; i < 30; i += 1) {
      stepSimulation(recording, INPUT_RIGHT);
    }
    const ghost = buildGhostRunFromState(recording, '[BOT] Tester', 1);

    const held = createInitialSimulation(level, [ghost]);
    for (let i = 0; i < delay; i += 1) {
      stepSimulation(held, INPUT_NONE);
    }
    assert.equal(held.ghosts[0]!.x, level.spawn.x, 'Clone waits at spawn while held');

    for (let i = 0; i < 30; i += 1) {
      stepSimulation(held, INPUT_NONE);
    }
    assert.equal(held.ghosts[0]!.x, recording.player.x, 'Then replays the exact same run');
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
    assert.equal(LEVELS.length, 19, 'Should define 19 curated campaign chambers');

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
