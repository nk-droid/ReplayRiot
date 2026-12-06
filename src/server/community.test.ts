import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT, type CommunityGhost } from '../shared/api';
import {
  compileCustomLevel,
  createBlankSpec,
  createStarterSpec,
  EDITOR_COLS,
  EDITOR_MAX_CRATES,
  EDITOR_MAX_SPIKES,
  EDITOR_MAX_SPRINGS,
  parseCustomLevelSpec,
  validateCustomLevelSpec,
  withTile,
  type CustomLevelSpec,
} from '../shared/editor';
import {
  buildBotRelayGhost,
  describeFastest,
  dailyUsesRelay,
  getDailyEligibleLevels,
  getDailyLevelIdForDate,
  pickDailyLevelId,
  pickRelayGhost,
  previousUtcDate,
  renderDailyResultsComment,
  renderDailyScoreboard,
} from '../shared/daily';
import { computeRiotFlair, isRiotFlairText } from '../shared/flair';
import { parseGhostRun, sanitizeText } from '../shared/guards';
import { reverifyLeaderboard } from '../shared/leaderboard';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  ghostDoesUsefulWork,
  stepSimulation,
  ticksToMs,
  verifyRun,
} from '../shared/simulation';
import { nextTutorialStep, type TutorialStep } from '../shared/tutorial';

const compileDraft = (spec: CustomLevelSpec) =>
  compileCustomLevel(spec, {
    id: 'custom-test',
    title: 'Test Chamber',
    creator: 'u/tester',
    parClones: 1,
    parTimeMs: 10000,
  });

const solveStarter = () =>
  solveLevelWithScript(compileDraft(createStarterSpec()), {
    clones: [
      {
        actions: [
          { kind: 'runTo', x: 460, stopOnSwitch: 'sw-c0' },
          { kind: 'wait', ticks: 20 },
        ],
      },
    ],
    finalPlayer: [
      { kind: 'runTo', x: 540 },
      { kind: 'waitForSwitch', switchId: 'sw-c0' },
      { kind: 'runTo', x: 615 },
      { kind: 'jumpTo', x: 660 },
      { kind: 'jumpTo', x: 820 },
    ],
  });

const asCommunityGhost = (
  id: string,
  username: string,
  upvotes: number,
  ghost: CommunityGhost['ghostRun']
): CommunityGhost => ({
  id,
  username,
  levelId: ghost.levelId,
  title: id,
  roleLabel: ghost.roleLabel,
  upvotes,
  ghostRun: ghost,
});

void describe('Player-made chamber editor', () => {
  void it('ships a starter chamber that validates, compiles and is solvable', () => {
    const spec = createStarterSpec();
    assert.deepEqual(validateCustomLevelSpec(spec), []);

    const level = compileDraft(spec);
    assert.equal(level.switches.length, 1);
    assert.equal(level.lasers.length, 1);
    assert.equal(level.maxClones, 1);
    assert.deepEqual(level.exit.requiredSwitchIds, ['sw-c0']);
    assert.deepEqual(level.lasers[0]!.controlledBySwitchIds, ['sw-c0']);
    // Stone rows merge into rectangles instead of one platform per cell.
    assert.equal(level.platforms.filter((p) => p.style === 'stone').length, 4);

    const solution = solveStarter();
    assert.equal(solution.escaped, true, solution.failReason);
    assert.equal(solution.ghostRuns.length, 1);
  });

  void it('verifies the creator run server-side and rejects a run without the clone', () => {
    const level = compileDraft(createStarterSpec());
    const solution = solveStarter();

    const verified = verifyRun(
      level,
      solution.ghostRuns,
      solution.winningInputs
    );
    assert.equal(verified.escaped, true);
    assert.equal(verified.ticks, solution.ticks);
    assert.equal(ticksToMs(60), 1000);

    // Same inputs without the switch-holding clone: the portal stays locked.
    const tampered = verifyRun(level, [], solution.winningInputs);
    assert.equal(tampered.escaped, false);
  });

  void it('explains what is missing or misplaced', () => {
    const blank = validateCustomLevelSpec(createBlankSpec());
    assert.ok(blank.some((e) => e.includes('spawn')));
    assert.ok(blank.some((e) => e.includes('exit')));
    assert.ok(blank.some((e) => e.includes('switch')));

    const starter = createStarterSpec();
    // Remove the floor under the switch.
    const floating = withTile(starter, 11, 12, '.');
    assert.ok(
      validateCustomLevelSpec(floating).some((e) =>
        e.includes('Switches must sit')
      )
    );

    const orphanLaser: CustomLevelSpec = {
      ...starter,
      lasers: [...starter.lasers, { col: 5, row: 4, color: 'cyan' }],
    };
    assert.ok(
      validateCustomLevelSpec(orphanLaser).some((e) =>
        e.includes('cyan switch')
      )
    );

    const spawnInBeam: CustomLevelSpec = {
      ...starter,
      spawn: { col: 14, row: 9 },
    };
    assert.ok(
      validateCustomLevelSpec(spawnInBeam).some((e) => e.includes('laser beam'))
    );
  });

  void it('rejects malformed specs from untrusted clients', () => {
    const good = createStarterSpec();
    assert.ok(parseCustomLevelSpec(JSON.parse(JSON.stringify(good))));
    assert.equal(
      parseCustomLevelSpec({ ...good, tiles: good.tiles.slice(1) }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({ ...good, tiles: `<${good.tiles.slice(1)}` }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({
        ...good,
        switches: [{ col: 1, row: 1, color: 'red' }],
      }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({ ...good, exit: { col: EDITOR_COLS, row: 0 } }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({
        ...good,
        switches: [0, 1, 2, 3].map((c) => ({ col: c, row: 1, color: 'amber' })),
      }),
      null
    );
  });

  void it('validates, compiles, and parses spikes, crates, springs, and Chrono-Key', () => {
    const base = createBlankSpec();
    const fullSpec: CustomLevelSpec = {
      ...base,
      spawn: { col: 2, row: 11 },
      switches: [{ col: 3, row: 11, color: 'amber' }],
      spikes: [{ col: 6, row: 11 }],
      crates: [{ col: 8, row: 11 }],
      springs: [{ col: 10, row: 11 }],
      key: { col: 10, row: 7 },
      exit: { col: 16, row: 11 },
    };
    assert.deepEqual(validateCustomLevelSpec(fullSpec), []);

    const compiled = compileDraft(fullSpec);
    assert.equal(compiled.spikes.length, 1);
    assert.deepEqual(compiled.spikes[0], {
      id: 'sp-c0',
      x: 240,
      y: 480,
      width: 40,
      orientation: 'up',
    });
    assert.equal(compiled.crates.length, 1);
    assert.deepEqual(compiled.crates[0], {
      id: 'cr-c0',
      x: 322,
      y: 444,
      size: 36,
    });
    assert.equal(compiled.springs?.length, 1);
    assert.deepEqual(compiled.springs?.[0], {
      id: 'spr-c0',
      x: 400,
      y: 480,
      width: 40,
      power: 1,
    });
    assert.deepEqual(compiled.key, { id: 'key-c0', x: 420, y: 306 });
    assert.equal(compiled.exit.requiresKey, true);

    // Legacy specs missing optional fields parse with empty defaults.
    const starter = createStarterSpec();
    const parsedLegacy = parseCustomLevelSpec({
      tiles: starter.tiles,
      switches: starter.switches,
      lasers: starter.lasers,
      spawn: starter.spawn,
      exit: starter.exit,
      theme: starter.theme,
    });
    assert.ok(parsedLegacy);
    assert.deepEqual(parsedLegacy.spikes, []);
    assert.deepEqual(parsedLegacy.crates, []);
    assert.deepEqual(parsedLegacy.springs, []);
    assert.equal(parsedLegacy.key, null);

    // Reject oversized or malformed gadget lists.
    assert.equal(
      parseCustomLevelSpec({
        ...fullSpec,
        spikes: Array.from({ length: EDITOR_MAX_SPIKES + 1 }, (_, i) => ({
          col: i,
          row: 11,
        })),
      }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({
        ...fullSpec,
        crates: Array.from({ length: EDITOR_MAX_CRATES + 1 }, (_, i) => ({
          col: i,
          row: 11,
        })),
      }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({
        ...fullSpec,
        springs: Array.from({ length: EDITOR_MAX_SPRINGS + 1 }, (_, i) => ({
          col: i,
          row: 11,
        })),
      }),
      null
    );
    assert.equal(
      parseCustomLevelSpec({ ...fullSpec, key: { col: EDITOR_COLS, row: 2 } }),
      null
    );

    // Floating spikes/crates/springs fail validation, while floating keys are allowed.
    assert.ok(
      validateCustomLevelSpec({
        ...fullSpec,
        spikes: [{ col: 6, row: 9 }],
      }).some((e) => e.includes('Spikes must sit'))
    );
    assert.ok(
      validateCustomLevelSpec({
        ...fullSpec,
        crates: [{ col: 8, row: 9 }],
      }).some((e) => e.includes('Crates must start'))
    );
    assert.ok(
      validateCustomLevelSpec({
        ...fullSpec,
        springs: [{ col: 10, row: 9 }],
      }).some((e) => e.includes('Springs must sit'))
    );
  });

  void it('simulates compiled springs, spikes, and key-gated exits deterministically', () => {
    const base = createBlankSpec();
    const springKeySpec: CustomLevelSpec = {
      ...base,
      spawn: { col: 2, row: 11 },
      switches: [{ col: 3, row: 11, color: 'amber' }],
      springs: [{ col: 10, row: 11 }],
      key: { col: 11, row: 7 },
      exit: { col: 19, row: 11 },
    };
    const level = compileDraft(springKeySpec);
    const cloneInputs = Array.from({ length: 240 }, (_, i) =>
      i < 16 ? INPUT_RIGHT : INPUT_NONE
    );
    const cloneGhost = {
      id: 'clone-sw',
      author: 'u/tester',
      levelId: level.id,
      attemptNumber: 1,
      inputs: cloneInputs,
      keyframes: [],
      durationTicks: cloneInputs.length,
      moves: 16,
      roleLabel: 'Holds Amber Switch',
      skinId: 'hooded-runner',
    };
    const playerInputs = Array.from({ length: 240 }, () => INPUT_RIGHT);

    const cleared = verifyRun(level, [cloneGhost], playerInputs);
    assert.equal(cleared.escaped, true, cleared.failReason);

    // Put key behind exit so player reaches portal without key: portal stays locked.
    const uncollectedKeyLevel = compileDraft({
      ...springKeySpec,
      springs: [],
      key: { col: 22, row: 11 },
    });
    const blocked = verifyRun(uncollectedKeyLevel, [cloneGhost], playerInputs);
    assert.equal(blocked.escaped, false);

    // Touching compiled spikes kills the runner.
    const spikedLevel = compileDraft({
      ...base,
      spawn: { col: 2, row: 11 },
      switches: [{ col: 18, row: 11, color: 'amber' }],
      spikes: [{ col: 5, row: 11 }],
      exit: { col: 20, row: 11 },
    });
    const sim = createInitialSimulation(spikedLevel, []);
    for (let t = 0; t < 120 && sim.status === 'running'; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
    }
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'spikes');
  });
});

void describe('Daily Relay Chain', () => {
  void it('rotates deterministically through chambers with room for a relay clone', () => {
    // daily-057: only relay days need the room (Week 9 seals slots).
    for (const lvl of getDailyEligibleLevels().filter(dailyUsesRelay)) {
      assert.ok(
        lvl.maxClones >= 2,
        `${lvl.id} needs 2+ clone slots for a relay`
      );
    }
    const starter = compileDraft(createStarterSpec());
    const rotation = ['a', 'b', 'c'].map((id) => ({
      ...starter,
      id,
      maxClones: 2,
    }));
    const today = pickDailyLevelId('2026-11-13', rotation);
    assert.ok(today);
    assert.equal(pickDailyLevelId('2026-11-13', rotation), today);
    assert.notEqual(
      pickDailyLevelId(previousUtcDate('2026-11-13'), rotation),
      today
    );
    assert.equal(
      pickDailyLevelId('2026-11-13', []),
      null,
      'No relay day without a chamber'
    );
    assert.equal(
      getDailyLevelIdForDate('2026-11-13'),
      pickDailyLevelId('2026-11-13', getDailyEligibleLevels())
    );
    assert.equal(previousUtcDate('2026-03-01'), '2026-02-28');
  });

  void it('numbers 90 boss-free dailies by their place in the rotation', () => {
    const rotation = getDailyEligibleLevels();
    assert.equal(rotation.length, 90);
    rotation.forEach((lvl, idx) => {
      assert.equal(lvl.boss, undefined, `${lvl.id} is a boss daily`);
      assert.match(lvl.dayLabel, new RegExp(`^Daily ${idx + 1} • \\S`));
    });
    // Day 1 is the gentlest; 2026-12-03 is a cycle start.
    assert.equal(rotation[0]?.id, 'daily-n01-glass-footing');
    assert.equal(getDailyLevelIdForDate('2026-12-03'), rotation[0]?.id);
  });

  void it('always has a working bot relay to fall back on', () => {
    for (const lvl of getDailyEligibleLevels().filter(dailyUsesRelay)) {
      const relay = buildBotRelayGhost(lvl);
      assert.ok(relay, `${lvl.id} should have a bot relay ghost`);
      assert.ok(
        ghostDoesUsefulWork(lvl, relay.ghostRun),
        `${lvl.id} bot relay should hold a switch, bait a sentinel or grab the key`
      );
    }
  });

  void it('prefers the most-upvoted useful Redditor ghost for the chamber', () => {
    const level = compileDraft(createStarterSpec());
    const useful = solveStarter().ghostRuns[0]!;

    const idleSim = createInitialSimulation(level, []);
    for (let i = 0; i < 30; i += 1) stepSimulation(idleSim, INPUT_NONE);
    const idle = { ...useful, id: 'idle', inputs: idleSim.recordedInputs };

    const ghosts: CommunityGhost[] = [
      asCommunityGhost('bot-top', '[BOT] Seed', 50, useful),
      asCommunityGhost('human-idle', 'u/idler', 40, idle),
      asCommunityGhost('human-good', 'u/helper', 3, useful),
      asCommunityGhost('other-level', 'u/elsewhere', 99, {
        ...useful,
        levelId: 'relay-tower',
      }),
    ];
    ghosts[3] = { ...ghosts[3]!, levelId: 'relay-tower' };

    assert.equal(pickRelayGhost(level, ghosts)?.id, 'human-good');
    assert.equal(
      pickRelayGhost(
        level,
        ghosts.filter((g) => g.id !== 'human-good')
      )?.id,
      'bot-top'
    );
    assert.equal(
      pickRelayGhost(level, [ghosts[1]!]),
      null,
      'no relay when no community ghost helps and there is no bot solution'
    );
  });

  void it('renders a scoreboard comment that names the fastest runner', () => {
    const level = compileDraft(createStarterSpec());
    const entries = [
      { username: 'u/swift_one', clones: 2, timeMs: 12400, stars: 3 },
      { username: 'u/second', clones: 2, timeMs: 15000, stars: 3 },
      { username: 'u/third', clones: 3, timeMs: 9000, stars: 2 },
    ];
    assert.equal(
      describeFastest(entries[0]!),
      'Fastest: u/swift_one in 2 clones (12.40s)'
    );
    const md = renderDailyScoreboard({
      date: '2026-11-13',
      level,
      relay: {
        id: 'r',
        username: 'u/helper',
        levelId: level.id,
        title: 'Hold *this* [link]',
        roleLabel: 'Holds switch',
        upvotes: 4,
        ghostRun: solveStarter().ghostRuns[0]!,
      },
      entries,
      runners: 3,
      final: false,
    });
    assert.ok(md.includes('Live scoreboard'));
    assert.ok(md.includes('Fastest: u/swift_one in 2 clones (12.40s)'));
    assert.ok(md.includes('| 🥇 | u/swift_one | 2 | 12.40s |'));
    assert.ok(
      md.includes('Hold \\*this\\* \\[link\\]'),
      'user text is markdown-escaped'
    );
    assert.ok(md.includes('| 🥇 |'));
    assert.ok(
      md.includes('**3 runners** escaped with the relay ghost so far.')
    );

    const final = renderDailyScoreboard({
      date: '2026-11-13',
      level,
      relay: null,
      entries: [],
      runners: 0,
      final: true,
      nextPostUrl: 'https://reddit.com/r/x/comments/abc',
    });
    assert.ok(final.includes('Final results'));
    assert.ok(final.includes('https://reddit.com/r/x/comments/abc'));
    assert.ok(
      final.includes('**0 runners** escaped.'),
      'no relay talk on a solo day'
    );

    const solo = renderDailyResultsComment({
      date: '2026-11-13',
      entries,
      runners: 3,
    });
    assert.ok(solo.endsWith('3 runners escaped.'));
    const relayDay = renderDailyResultsComment({
      date: '2026-11-13',
      entries,
      runners: 3,
      relay: true,
    });
    assert.ok(relayDay.endsWith('3 runners escaped with a relay ghost.'));
  });
});

void describe('Reddit-native rewards', () => {
  void it('formats streak and clear flair with escalating colours', () => {
    assert.equal(computeRiotFlair(0, 0), null);
    assert.equal(computeRiotFlair(1, 1)?.text, '🏁 1 Clear');
    const week = computeRiotFlair(7, 12);
    assert.equal(week?.text, '⏳ 7-Day Riot | 🏁 12 Clears');
    assert.equal(week?.backgroundColor, '#d6246e');
    assert.equal(computeRiotFlair(30, 40)?.textColor, 'dark');
    assert.ok(isRiotFlairText('⏳ 7-Day Riot | 🏁 12 Clears'));
    assert.ok(isRiotFlairText('🏁 1 Clear'));
    assert.equal(isRiotFlairText('Mod - Clockmaker'), false);
  });
});

void describe('First 30 seconds tutorial', () => {
  void it('walks reach-switch → record → watch-clone → escape → done on a one-switch run', () => {
    const level = compileDraft(createStarterSpec());
    const solution = solveStarter();

    // Attempt 1: run to the switch (the clone's own inputs).
    const seen: TutorialStep[] = [];
    let step: TutorialStep = 'reach-switch';
    const first = createInitialSimulation(level, []);
    for (const input of solution.ghostRuns[0]!.inputs) {
      stepSimulation(first, input);
      step = nextTutorialStep(step, first, 0);
      if (seen[seen.length - 1] !== step) seen.push(step);
    }
    assert.equal(
      step,
      'record',
      'ends standing on the switch, ready to press R'
    );

    // Attempt 2: the clone holds the switch while the player escapes.
    const second = createInitialSimulation(level, solution.ghostRuns);
    for (const input of solution.winningInputs) {
      if (second.status !== 'running') break;
      stepSimulation(second, input);
      step = nextTutorialStep(step, second, 1);
      if (seen[seen.length - 1] !== step) seen.push(step);
    }
    assert.deepEqual(seen, [
      'reach-switch',
      'record',
      'watch-clone',
      'escape',
      'done',
    ]);
  });
});

void describe('Untrusted input guards', () => {
  void it('rejects bad ghost runs and strips markup from text', () => {
    // daily-058: fire, swap and chain are real input bits; past them is junk.
    assert.equal(parseGhostRun({ inputs: [1, 2, 64] }, 100), null);
    assert.ok(parseGhostRun({ inputs: [8, 16, 32, 63] }, 100));
    assert.equal(parseGhostRun({ inputs: 'nope' }, 100), null);
    assert.equal(parseGhostRun({ inputs: new Array(101).fill(0) }, 100), null);
    const ok = parseGhostRun(
      { inputs: [0, 2, 6], roleLabel: '<b>hi</b>' },
      100
    );
    assert.equal(ok?.durationTicks, 3);
    assert.equal(ok?.roleLabel, 'b hi /b');
    assert.equal(sanitizeText('  a\n\tb  <script>  ', 20), 'a b script');
  });
});

void describe('Leaderboard integrity', () => {
  void it('keeps only runs that reach the exit and recomputes their stars', () => {
    const level = compileDraft(createStarterSpec());
    const solution = solveStarter();
    const base = {
      rank: 1,
      username: 'u/runner',
      levelId: level.id,
      moves: 5,
      skinId: 'hooded-runner' as const,
      ghostRuns: solution.ghostRuns,
      winningInputs: solution.winningInputs,
    };
    const entries = [
      // Real clear, but stored with stale numbers.
      { ...base, attempts: 9, timeMs: 99999, stars: 1 },
      // Claims 3 stars, but without its clones the run never reaches the exit.
      {
        ...base,
        username: 'u/broken',
        ghostRuns: [],
        attempts: 1,
        timeMs: 1000,
        stars: 3,
      },
      // Unknown chamber.
      {
        ...base,
        username: 'u/ghost',
        levelId: 'gone',
        attempts: 2,
        timeMs: 1000,
        stars: 3,
      },
    ];
    const kept = reverifyLeaderboard(entries, (id) =>
      id === level.id ? level : null
    );
    assert.deepEqual(
      kept.map((e) => e.username),
      ['u/runner']
    );
    assert.equal(kept[0]!.attempts, solution.ghostRuns.length + 1);
    assert.equal(kept[0]!.timeMs, ticksToMs(solution.ticks));
    assert.equal(kept[0]!.stars, 3);
  });
});
