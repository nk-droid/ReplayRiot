import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { clonesFrozenAt, LAGWARDEN } from '../shared/bosses';
import {
  getLevelById,
  DAILY_LEVELS,
  LEVELS,
  segmentMaxClones,
  type LevelDef,
  type MoverDef,
} from '../shared/levels';
import { moverCenter } from '../shared/fields';
import { stunBat } from '../shared/bats';
import {
  ARROW_STEP_WIDTH,
  buildGhostRunFromState,
  CRUMBLE_DELAY_TICKS,
  CRUMBLE_RESPAWN_TICKS,
  createInitialSimulation,
  DRAWBRIDGE_FALL_TICKS,
  ghostDoesUsefulWork,
  LASER_SHORT_TICKS,
  SENTINEL_STUN_TICKS,
  SHOT_COOLDOWN_TICKS,
  skyStartTickInto,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import {
  claritySaltActive,
  damageWindowMultiplier,
  extraQuiverArrows,
  hasAegisShield,
  isAssistedLoadout,
  sealHitBonus,
  tetherBonusMultiplier,
} from '../shared/satchel';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
  LEVEL_SOLUTIONS,
  solveCampaignLevel,
  solveLevelWithScript,
} from '../shared/presets';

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

/** Records a run from a list of [input, ticks] steps. */
const record = (
  level: LevelDef,
  steps: Array<[InputBitmask, number]>,
  ghosts: GhostRun[] = []
): { run: GhostRun; sim: SimulationState } => {
  const sim = createInitialSimulation(level, ghosts);
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
    }
  }
  return {
    run: buildGhostRunFromState(sim, '[BOT] Lab', ghosts.length + 1),
    sim,
  };
};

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

void describe('Replay Riot Deterministic Time-Clone Engine', () => {
  void it('records player inputs and deterministically replays them as a Ghost Clone', () => {
    const level = lab();
    const sim1 = createInitialSimulation(level, []);
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim1, INPUT_RIGHT);
    }
    const ghost1 = buildGhostRunFromState(sim1, '[BOT] Tester', 1);

    // The ghost reaches the exact same spot at tick 40.
    const sim2 = createInitialSimulation(level, [ghost1]);
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim2, INPUT_NONE);
    }
    assert.equal(sim2.ghosts.length, 1);
    assert.equal(sim2.ghosts[0]!.x, sim1.player.x);
    assert.equal(sim2.ghosts[0]!.y, sim1.player.y);
  });

  void it('lets a boss freeze clones without changing the run they replay', () => {
    const level = lab({
      boss: { boss: LAGWARDEN, x: 760, y: 500, height: 200 },
    });
    const boss = level.boss;
    assert.equal(boss?.boss.id, 'lagwarden');
    if (!boss) return;
    const p = LAGWARDEN.power;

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
    const plain = lab();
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

  void it('unlocks the exit and cuts the laser while a clone holds the switch', () => {
    const level = lab({
      switches: [
        {
          id: 'sw',
          x: 300,
          y: 500,
          width: 48,
          color: 'amber',
          label: 'Holds the switch',
          wirePoints: [],
        },
      ],
      lasers: [
        {
          id: 'beam',
          x1: 600,
          y1: 200,
          x2: 600,
          y2: 500,
          controlledBySwitchIds: ['sw'],
        },
      ],
      exit: {
        x: 850,
        y: 500,
        width: 68,
        height: 86,
        requiredSwitchIds: ['sw'],
        requiresKey: false,
      },
    });
    const { run } = record(level, [
      [INPUT_RIGHT, 52],
      [INPUT_NONE, 10],
    ]);
    const sim = play(level, [run], [[INPUT_NONE, 120]]);
    assert.equal(sim.activeSwitches.sw, true, 'The clone holds the switch');
    assert.equal(sim.activeLasers.beam, false, 'The laser is cut');
    assert.equal(sim.exitUnlocked, true, 'The exit is open');

    for (const cg of buildSeedCommunityGhosts()) {
      assert.ok(
        cg.username.startsWith('[BOT]'),
        `Seeded ghost should be clearly labelled as a bot: ${cg.username}`
      );
    }
  });

  void it('builds a seed leaderboard whose recorded inputs deterministically escape', () => {
    for (const entry of buildSeedLeaderboard()) {
      assert.ok(
        entry.username.startsWith('[BOT]'),
        `Seed leaderboard entry should be clearly labelled as a bot: ${entry.username}`
      );
      const level = getLevelById(entry.levelId);
      assert.ok(level, `${entry.levelId} should be a campaign chamber`);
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

  void it('keeps every campaign chamber and daily distinct, well-formed and solvable under real physics', () => {
    const ids = new Set<string>();
    const titles = new Set<string>();

    for (const level of [...LEVELS, ...DAILY_LEVELS]) {
      assert.ok(!ids.has(level.id), `Duplicate level id: ${level.id}`);
      ids.add(level.id);
      assert.ok(!titles.has(level.title), `Duplicate title: ${level.title}`);
      titles.add(level.title);

      const switchIds = new Set(level.switches.map((s) => s.id));
      // A lit bullseye holds a door just like a pressed plate.
      const controllerIds = new Set([
        ...switchIds,
        ...(level.targets ?? []).map((t) => t.id),
        ...(level.levers ?? []).map((lv) => lv.id),
        // Chain sockets publish their id and the AND of every target they feed.
        ...(level.sockets ?? []).flatMap((so) => [so.id, ...(so.targets ?? [])]),
        // Hourglass timer switches hold circuits on their countdown.
        ...(level.timerSwitches ?? []).map((ts) => ts.id),
        // An open sluice counts as a held switch (`sluices.ts`).
        ...(level.sluices ?? []).map((sl) => sl.id),
        // Daily 51: a pressure lock is on while its two waters match.
        ...(level.pressureLocks ?? []).map((pl) => pl.id),
        // A drive gear publishes its id while it is halted (`driveGears.ts`).
        ...(level.driveGears ?? []).map((gear) => gear.id),
        // Daily 56: a flywheel publishes its id while it turns forward.
        ...(level.flywheels ?? []).map((wheel) => wheel.id),
        // Daily 65: a lit beam receiver holds its id and its targets.
        ...(level.receivers ?? []).flatMap((r) => [r.id, ...(r.targets ?? [])]),
        // Daily 90: a crown point publishes its id while held or kept.
        ...(level.crownPoints ?? []).map((cp) => cp.id),
        // A boss can turn a circuit on when it falls (Shacklejaw's kennel gate).
        ...(level.shacklejaw ?? []).flatMap((ph) =>
          ph.defeatSwitch ? [ph.defeatSwitch] : []
        ),
      ]);
      for (const reqId of level.exit.requiredSwitchIds) {
        assert.ok(
          controllerIds.has(reqId),
          `${level.id}: exit requires missing switch ${reqId}`
        );
      }
      for (const plat of level.platforms) {
        if (plat.controlledBySwitchId) {
          assert.ok(
            controllerIds.has(plat.controlledBySwitchId),
            `${level.id}: platform ${plat.id} references missing switch ${plat.controlledBySwitchId}`
          );
        }
      }
      for (const ls of level.lasers) {
        for (const swId of ls.controlledBySwitchIds) {
          // Lasers can be wired to any circuit (stage 68: a bullseye timer).
          assert.ok(
            controllerIds.has(swId),
            `${level.id}: laser ${ls.id} references missing switch ${swId}`
          );
        }
      }

      // Verify every switch rests cleanly on a non-bridge platform
      for (const sw of level.switches) {
        // Fully supported, possibly across touching platforms at one height
        // (stage 90's plate sits on the grate's end and the walkway).
        // Daily 80: a ceiling plate hangs under a platform's underside.
        const face = (p: { y: number; height: number }): number =>
          sw.ceiling ? p.y + p.height : p.y;
        const tops = level.platforms
          .filter((p) => p.style !== 'bridge' && face(p) === sw.y)
          .sort((a, b) => a.x - b.x);
        let reach = sw.x;
        for (const p of tops) {
          if (p.x <= reach && p.x + p.width > reach) reach = p.x + p.width;
        }
        const support = reach >= sw.x + sw.width;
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

      // Independently replay the recorded clone and player input bitmasks
      // from spawn (multi-phase chambers: every phase from its own spawn).
      const parts = solution.segments ?? [
        {
          ghostRuns: solution.ghostRuns,
          winningInputs: solution.winningInputs,
        },
      ];
      parts.forEach((part, segment) => {
        assert.ok(
          part.ghostRuns.length <= segmentMaxClones(level, segment),
          `${level.id} phase ${segment + 1} uses more clones than it allows`
        );
        // Daily 88: a persistent sky starts where the phases before ended.
        const skyStartTick = skyStartTickInto(level, parts, segment);
        const verifySim = createInitialSimulation(
          level,
          part.ghostRuns,
          'hooded-runner',
          { segment, skyStartTick }
        );
        for (const inp of part.winningInputs) {
          if (verifySim.status !== 'running') break;
          stepSimulation(verifySim, inp);
        }
        assert.equal(
          verifySim.status,
          'escaped',
          `${level.id} phase ${segment + 1} independent physics replay must reach escaped state`
        );
      });
    }
  });
});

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

void describe('Clone powers', () => {
  void it('lets you stand on a clone and ride it, and stacks clones only on earlier ones', () => {
    const level = lab();
    // Clone 1 waits a second, then walks right for a second.
    const walker = record(level, [
      [INPUT_NONE, 60],
      [INPUT_RIGHT, 60],
    ]).run;
    // You hop straight up from the shared spawn and land on its head.
    let rode = 0;
    const sim = play(
      level,
      [walker],
      [
        [INPUT_JUMP, 20],
        [INPUT_NONE, 120],
      ],
      (s) => {
        if (s.player.rideIdx === 0) rode += 1;
      }
    );
    assert.ok(rode > 60, 'You stand on the clone');
    assert.ok(
      Math.abs(sim.player.x - sim.ghosts[0]!.x) < 1,
      'The walking clone carried you along'
    );

    // A clone recorded on top of clone 1 replays on top of it…
    const climber = record(
      level,
      [
        [INPUT_JUMP, 20],
        [INPUT_NONE, 60],
      ],
      [walker]
    ).run;
    const stacked = play(level, [walker, climber], [[INPUT_NONE, 90]]);
    assert.equal(stacked.ghosts[1]!.rideIdx, 0, 'Clone 2 stands on clone 1');
    // …but a clone never stands on one recorded after it.
    const swapped = play(level, [climber, walker], [[INPUT_NONE, 90]]);
    assert.equal(swapped.ghosts[0]!.rideIdx, -1, 'Clone 1 ignores clone 2');
  });

  void it('shorts out a laser when a clone runs into it', () => {
    const level = lab({
      lasers: [
        {
          id: 'beam',
          x1: 300,
          y1: 200,
          x2: 300,
          y2: 500,
          controlledBySwitchIds: [],
        },
      ],
    });
    const { run, sim: rec } = record(level, [[INPUT_RIGHT, 120]]);
    assert.equal(rec.failCause, 'laser', 'The recording died in the beam');
    let shortedAt = -1;
    let backOnAt = -1;
    const sim = play(level, [run], [[INPUT_NONE, 300]], (s) => {
      if (
        shortedAt < 0 &&
        s.events.some((e) => e.startsWith('clone-shorted:0:beam'))
      ) {
        shortedAt = s.tick;
      }
      if (shortedAt >= 0 && backOnAt < 0 && s.activeLasers.beam)
        backOnAt = s.tick;
    });
    assert.equal(sim.ghosts[0]!.fate, 'shattered');
    assert.ok(shortedAt > 0);
    assert.equal(
      backOnAt - shortedAt,
      LASER_SHORT_TICKS,
      'Beam is down for the short'
    );
  });

  void it('only vaults off a jumping echo when the level allows the Echo Vault', () => {
    // The echo idles, then jumps; you stand on its head and jump at its apex.
    const peak = (patch: Partial<LevelDef>): { top: number; after: number } => {
      const level = lab(patch);
      const echo = record(level, [
        [INPUT_NONE, 70],
        [INPUT_JUMP, 18],
        [INPUT_NONE, 60],
      ]).run;
      let top = Infinity;
      let after = Infinity;
      play(
        level,
        [echo],
        [
          [INPUT_JUMP, 18],
          [INPUT_NONE, 76],
          [INPUT_JUMP, 18],
          [INPUT_NONE, 40],
          [INPUT_JUMP, 18],
          [INPUT_NONE, 30],
        ],
        (sim) => {
          if (sim.tick <= 150) top = Math.min(top, sim.player.y);
          else after = Math.min(after, sim.player.y);
        }
      );
      return { top, after };
    };
    const vault = peak({});
    const grounded = peak({ echoVault: false });
    assert.ok(
      vault.top < grounded.top - 60,
      `vault ${vault.top} should clear grounded ${grounded.top}`
    );
    // Standing on the echo's head, your top is at 500 - 38 - 38 = 424.
    assert.ok(
      grounded.after < 424 - 60,
      'once the echo has landed you can jump off its head again'
    );
  });

  void it('flips a lever only for bodies walking its armed way, and the last one through decides', () => {
    const level = lab({
      levers: [{ id: 'lv', x: 300, y: 500, state: 'right' }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        {
          id: 'door',
          x: 700,
          y: 300,
          width: 40,
          height: 200,
          style: 'bridge',
          controlledBySwitchId: 'lv',
          behavior: 'retract',
        },
      ],
    });
    const fresh = createInitialSimulation(level, []);
    assert.equal(fresh.activeSwitches.lv, true, 'armed right: the circuit starts on');
    const states: string[] = [];
    play(
      level,
      [],
      [
        [INPUT_RIGHT, 60],
        [INPUT_NONE, 10],
        [INPUT_LEFT, 60],
        [INPUT_NONE, 10],
        [INPUT_RIGHT, 60],
      ],
      (sim) => {
        const ev = sim.events.find((e) => e.startsWith('lever-flipped:'));
        if (ev) states.push(ev.split(':')[2] ?? '');
      }
    );
    assert.deepEqual(states, ['left', 'right', 'left'], 'east, west, east');
    // Stepping in and turning back isn't going through: the flip is undone.
    const turned = play(level, [], [[INPUT_RIGHT, 52], [INPUT_LEFT, 30]]);
    assert.equal(turned.levers.lv?.state, 'right', 'a turn-back leaves it as it was');
    // Standing in the zone doesn't flip it again; jumping over it never touches it.
    const hop = play(level, [], [[INPUT_RIGHT, 10], [INPUT_RIGHT | INPUT_JUMP, 30], [INPUT_RIGHT, 30]]);
    assert.equal(hop.levers.lv?.state, 'right', 'cleared it in the air');
  });

  void it('runs movers on a pure clock (orbit turns clockwise with dir 1) and carries riders', () => {
    const orbit: MoverDef = {
      id: 'g',
      width: 120,
      height: 20,
      mode: 'orbit',
      center: { x: 500, y: 300 },
      radius: 60,
      periodTicks: 240,
      dir: 1,
    };
    const at0 = moverCenter(orbit, 0);
    const at60 = moverCenter(orbit, 60);
    assert.ok(Math.abs(at0.x - 560) < 1e-6 && Math.abs(at0.y - 300) < 1e-6, 'starts east');
    assert.ok(Math.abs(at60.x - 500) < 1e-6 && Math.abs(at60.y - 360) < 1e-6, 'a quarter turn later it is below (y down)');
    // A shuttle under the spawn carries you right while you stand still.
    const level = lab({
      movers: [
        {
          id: 'shuttle',
          width: 100,
          height: 20,
          mode: 'pingpong',
          path: [
            { x: 150, y: 400 },
            { x: 450, y: 400 },
          ],
          speed: 60,
        },
      ],
      spawn: { x: 100, y: 352 },
    });
    const sim = play(level, [], [[INPUT_NONE, 120]]);
    assert.equal(sim.player.groundId, 'shuttle');
    assert.ok(sim.player.x > 200, `carried along (x ${Math.round(sim.player.x)})`);
  });

  void it('cuts a bent rope anywhere along it', () => {
    const level = lab({
      quiver: { stun: 2, resonance: 0 },
      crates: [
        {
          id: 'w',
          x: 690,
          y: 420,
          size: 40,
          rope: [
            { x: 710, y: 420 },
            { x: 710, y: 400 },
            { x: 150, y: 400 },
          ],
        },
      ],
    });
    const before = createInitialSimulation(level, []);
    assert.equal(before.crates[0]!.hung, true);
    const events: string[] = [];
    const sim = play(
      level,
      [],
      [
        [INPUT_RIGHT, 1],
        [INPUT_FIRE, 16],
        [INPUT_NONE, 40],
      ],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('crate-cut:w'), 'the 45° arrow crossed the level stretch');
    assert.ok(sim.crates[0]!.y > 420, 'and the crate fell');
  });

  void it('drops bow arrows as pickups (out of range, out of a panel) that go back in the quiver', () => {
    // A shot flies its 720 px, drops, and you walk over and take it back.
    const open = lab({ quiver: { stun: 1, resonance: 0 } });
    const events: string[] = [];
    const sim = play(
      open,
      [],
      [
        [INPUT_RIGHT, 1],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 80],
        [INPUT_RIGHT, 200],
      ],
      (s) => events.push(...s.events)
    );
    assert.ok(events.some((e) => e.startsWith('pickup-dropped:')), 'it dropped at range');
    assert.ok(events.some((e) => e.startsWith('pickup-taken:')), 'and you took it back');
    assert.equal(sim.player.bow?.stun, 1);
    // A shot into a wooden panel sticks as a step, then drops out as a pickup.
    const paneled = lab({
      quiver: { stun: 1, resonance: 0 },
      panels: [{ id: 'pn', x: 400, y: 440, width: 24, height: 60, stuckTicks: 60 }],
    });
    const seen: string[] = [];
    const s2 = play(
      paneled,
      [],
      [
        [INPUT_RIGHT, 1],
        [INPUT_FIRE, 1],
        [INPUT_NONE, 30],
      ],
      (s) => seen.push(...s.events)
    );
    assert.ok(seen.some((e) => e.startsWith('arrow-stuck:pn')), 'it stuck in the panel');
    assert.equal(s2.stuckArrows[0]?.kind, 'stun');
    const s3 = play(paneled, [], [[INPUT_RIGHT, 1], [INPUT_FIRE, 1], [INPUT_NONE, 100]]);
    assert.equal(s3.stuckArrows.length, 0);
    assert.equal(s3.pickups.length, 1, 'dropped out as a pickup');
    assert.equal(s3.pickups[0]!.y, 500, 'lying on the floor');
  });

  void it('lets your own arrow cut a drawbridge rope', () => {
    const level = lab({
      quiver: { stun: 1, resonance: 0 },
      drawbridges: [{ id: 'db', hingeX: 520, y: 500, length: 160, side: -1, anchor: { x: 440, y: 160 } }],
    });
    const events: string[] = [];
    play(level, [], [[INPUT_RIGHT, 1], [INPUT_FIRE, 16], [INPUT_NONE, 90]], (s) => events.push(...s.events));
    assert.ok(events.includes('rope-cut:db'));
  });

  void it('kills on a chime bat\'s touch, and a stun drops it as a step that rises again', () => {
    // A bat sweeping the spawn at chest height.
    const swept = lab({ bats: [{ id: 'b', minX: 60, maxX: 400, y: 481, startX: 300, dir: -1 }] });
    const hit = play(swept, [], [[INPUT_NONE, 200]]);
    assert.equal(hit.failCause, 'bat');
    // A bat flying overhead: stunned, it lands on the floor, lies there as a
    // step, then rises back onto its path.
    const level = lab({ bats: [{ id: 'b', minX: 200, maxX: 500, y: 300, startX: 250, dir: 1 }] });
    const sim = createInitialSimulation(level, []);
    stepSimulation(sim, INPUT_NONE);
    stunBat(sim.bats[0]!, sim.tick, sim.events);
    const modes: string[] = ['fly'];
    let lyingY = 0;
    for (let i = 0; i < 300; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const b = sim.bats[0]!;
      if (b.mode === 'lie') lyingY = b.y;
      if (modes[modes.length - 1] !== b.mode) modes.push(b.mode);
    }
    assert.deepEqual(modes, ['fly', 'fall', 'lie', 'rise', 'fly']);
    assert.equal(lyingY, 500 - 10, 'it lay on the floor');
    assert.equal(sim.status, 'running');
  });

  void it('launches anyone or any crate standing on a spring pad about 265 px up', () => {
    const level = lab({
      springs: [{ id: 'sp', x: 260, y: 500 }],
      crates: [{ id: 'c', x: 340, y: 460, size: 40 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'shelf', x: 240, y: 300, width: 80, height: 24, style: 'ledge' },
        { id: 'roof', x: 600, y: 200, width: 120, height: 40, style: 'stone' },
      ],
      spawn: { x: 600, y: 462 },
    });
    // You walk onto the pad and fly up; letting go of jump doesn't cut it short.
    let top = Infinity;
    const runner = play({ ...level, crates: [] }, [], [[INPUT_LEFT, 90], [INPUT_NONE, 60]], (s) => {
      top = Math.min(top, s.player.y + 38);
    });
    assert.ok(500 - top > 240, `rose ${Math.round(500 - top)} px`);
    assert.equal(runner.status, 'running');
    // A crate pushed onto it rises through the one-way shelf and lands on it.
    const sim = play({ ...level, spawn: { x: 420, y: 462 } }, [], [[INPUT_LEFT, 30], [INPUT_NONE, 120]]);
    const crate = sim.crates[0]!;
    assert.equal(crate.y + crate.size, 300, 'the crate came to rest on the shelf');
  });

  void it('runs tick mites: sting from the side, ride on top, turn at edges, spring at a ledge, drop to a stun', () => {
    // A mite walking at you stings.
    const sting = play(lab({ mites: [{ id: 'm', x: 400, y: 500, dir: -1 }] }), [], [[INPUT_NONE, 300]]);
    assert.equal(sting.failCause, 'mite');
    // Dropped onto its back from above, you ride it safely.
    const ride = play(
      lab({ mites: [{ id: 'm', x: 114, y: 500, dir: 1 }], spawn: { x: 100, y: 444 } }),
      [],
      [[INPUT_NONE, 120]]
    );
    assert.equal(ride.status, 'running');
    assert.equal(ride.player.groundId, 'mite-m');
    assert.ok(ride.player.x > 150, 'carried along');
    // On a short shelf it turns at the edge instead of falling off.
    const edge = createInitialSimulation(
      lab({
        platforms: [
          { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
          { id: 'shelf', x: 600, y: 400, width: 120, height: 20, style: 'stone' },
        ],
        mites: [{ id: 'm', x: 640, y: 400, dir: 1 }],
        spawn: { x: 100, y: 462 },
      }),
      []
    );
    for (let i = 0; i < 240; i += 1) stepSimulation(edge, INPUT_NONE);
    assert.equal(edge.mites[0]!.y, 400, 'still on the shelf');
    // Someone standing on a ledge 80 px above it: wind-up, spring, land there.
    const leap = createInitialSimulation(
      lab({
        platforms: [
          { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
          { id: 'ledge', x: 360, y: 420, width: 120, height: 24, style: 'ledge' },
        ],
        mites: [{ id: 'm', x: 300, y: 500, dir: 1 }],
        spawn: { x: 440, y: 382 },
      }),
      []
    );
    const events: string[] = [];
    for (let i = 0; i < 120 && leap.status === 'running'; i += 1) {
      stepSimulation(leap, INPUT_NONE);
      events.push(...leap.events);
    }
    assert.ok(events.some((e) => e === 'mite-spring:m'), 'it sprang');
    assert.equal(leap.failCause, 'mite', 'and stung you on the ledge');
    // A level Stun Arrow from the same floor drops it.
    const stun = createInitialSimulation(
      lab({ quiver: { stun: 1, resonance: 0 }, mites: [{ id: 'm', x: 500, y: 500, dir: 1 }] }),
      []
    );
    stepSimulation(stun, INPUT_RIGHT);
    stepSimulation(stun, INPUT_FIRE);
    stepSimulation(stun, INPUT_NONE);
    for (let i = 0; i < 60; i += 1) stepSimulation(stun, INPUT_NONE);
    assert.equal(stun.mites[0]!.mode, 'stunned');
  });

  void it('never pops you through a gate that closes on you', () => {
    // A door held open by a plate the runner stands on; step off it and
    // nose into the doorway as it shuts, then press back the other way.
    const level = lab({
      switches: [
        { id: 'p', x: 300, y: 500, width: 40, color: 'amber', label: 'P', wirePoints: [] },
      ],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        {
          id: 'door',
          x: 400,
          y: 300,
          width: 40,
          height: 200,
          style: 'bridge',
          controlledBySwitchId: 'p',
          behavior: 'retract',
        },
      ],
      spawn: { x: 306, y: 462 },
    });
    const sim = play(level, [], [
      [INPUT_NONE, 5],
      [INPUT_RIGHT, 18],
      [INPUT_LEFT, 20],
    ]);
    assert.ok(sim.player.x + 28 <= 400, `stayed west of the door (x ${Math.round(sim.player.x)})`);
  });

  void it('turns a clone on spikes into a stone step you can stand on', () => {
    const level = lab({
      spikes: [{ id: 'sp', x: 300, y: 500, width: 200, orientation: 'up' }],
    });
    const { run, sim: rec } = record(level, [[INPUT_RIGHT, 60]]);
    assert.equal(rec.failCause, 'spikes', 'The recording ran into the spikes');

    let stoodOnStatue = false;
    const sim = play(
      level,
      [run],
      [
        [INPUT_NONE, 70],
        [INPUT_RIGHT, 33],
        [INPUT_RIGHT | INPUT_JUMP, 12],
        [INPUT_JUMP, 14],
        [INPUT_NONE, 40],
      ],
      (s) => {
        if (s.player.rideIdx === 0 && s.ghosts[0]!.fate === 'petrified') {
          stoodOnStatue = true;
        }
      }
    );
    assert.equal(sim.ghosts[0]!.fate, 'petrified');
    assert.equal(sim.status, 'running', 'Standing on the statue is safe');
    assert.ok(stoodOnStatue, 'You stood on the statue above the spikes');
  });

  void it('puts a sentinel to sleep (harmless) after it eats a clone', () => {
    const level = lab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
      ],
      sentinels: [
        {
          id: 'sen',
          x: 400,
          y: 474,
          minX: 300,
          maxX: 600,
          speed: 110,
          radius: 22,
        },
      ],
    });
    // Walks into the sentinel's patrol (the recording is caught there).
    const { run } = record(level, [
      [INPUT_RIGHT, 70],
      [INPUT_NONE, 200],
    ]);
    let ateAt = -1;
    let wokeAt = -1;
    let passedWhileAsleep = false;
    play(
      level,
      [run],
      [
        [INPUT_NONE, 60],
        [INPUT_RIGHT, 200],
      ],
      (s) => {
        const sen = s.sentinels[0]!;
        if (
          ateAt < 0 &&
          s.events.some((e) => e.startsWith('clone-devoured:0:sen'))
        ) {
          ateAt = s.tick;
        }
        if (
          ateAt >= 0 &&
          wokeAt < 0 &&
          s.events.includes('sentinel-woke:sen')
        ) {
          wokeAt = s.tick;
        }
        if (sen.stunTicks > 0 && Math.abs(s.player.x + 14 - sen.x) < 10) {
          passedWhileAsleep = true;
        }
      }
    );
    assert.ok(ateAt > 0, 'The sentinel ate the clone');
    assert.equal(
      wokeAt - ateAt,
      SENTINEL_STUN_TICKS,
      'It slept for the full nap'
    );
    assert.ok(passedWhileAsleep, 'You walked right through it while it slept');
  });

  void it('keeps the old intangible clones in classic player chambers', () => {
    const level = lab({
      classicClones: true,
      lasers: [
        {
          id: 'beam',
          x1: 300,
          y1: 200,
          x2: 300,
          y2: 500,
          controlledBySwitchIds: ['nope'],
        },
      ],
    });
    const walker = record(lab(), [[INPUT_RIGHT, 120]]).run;
    const sim = play(
      level,
      [walker],
      [
        [INPUT_JUMP, 20],
        [INPUT_NONE, 160],
      ]
    );
    assert.equal(
      sim.ghosts[0]!.fate,
      'active',
      'The beam stops a classic clone, it does not kill it'
    );
    assert.ok(sim.ghosts[0]!.x < 300, 'Clamped outside the beam');
    assert.equal(sim.player.rideIdx, -1, 'Classic clones are not solid');
  });

  void it('needs every clone each campaign and daily solution uses', () => {
    for (const level of [...LEVELS, ...DAILY_LEVELS]) {
      const solution = solveCampaignLevel(level);
      assert.ok(solution.escaped, `${level.id} solves`);
      const parts = solution.segments ?? [
        {
          ghostRuns: solution.ghostRuns,
          winningInputs: solution.winningInputs,
        },
      ];
      parts.forEach((part, segment) => {
        // Daily 88: a persistent sky starts where the phases before ended.
        const skyStartTick = skyStartTickInto(level, parts, segment);
        for (let drop = 0; drop < part.ghostRuns.length; drop += 1) {
          const fewer = part.ghostRuns.filter((_, i) => i !== drop);
          assert.equal(
            verifyRun(level, fewer, part.winningInputs, {
              segment,
              skyStartTick,
            }).escaped,
            false,
            `${level.id} phase ${segment + 1}: still clears without clone ${drop + 1}`
          );
        }
      });
    }
  });
});

void describe('Tripwires, arrows and drawbridges', () => {
  /** A wire on the lab floor (y 500) and a gargoyle it fires. */
  const wired = (
    wire: { x1: number; x2: number },
    trap: { x: number; y: number; dir: 1 | -1 },
    patch: Partial<LevelDef> = {}
  ): LevelDef =>
    lab({
      tripwires: [{ id: 'tw', ...wire, y: 490, trapIds: ['trap'] }],
      arrowTraps: [{ id: 'trap', ...trap }],
      ...patch,
    });

  const countEvents = (sim: SimulationState, prefix: string): number =>
    sim.events.filter((e) => e.startsWith(prefix)).length;

  void it('fires a trap when a body walks through a tripwire, not when it jumps over', () => {
    // The gargoyle shoots straight off the edge of the world.
    const level = wired({ x1: 300, x2: 340 }, { x: 950, y: 100, dir: 1 });
    let walkedFired = 0;
    play(level, [], [[INPUT_RIGHT, 120]], (s) => {
      walkedFired += countEvents(s, 'trap-fired:trap');
    });
    assert.equal(walkedFired, 1, 'Walking through fires it once');

    let jumpedFired = 0;
    let cleared = false;
    play(
      level,
      [],
      [
        [INPUT_RIGHT, 36],
        [INPUT_RIGHT | INPUT_JUMP, 14],
        [INPUT_RIGHT, 70],
      ],
      (s) => {
        jumpedFired += countEvents(s, 'trap-fired:trap');
        if (s.player.x > 360) cleared = true;
      }
    );
    assert.ok(cleared, 'The jump carried you past the wire');
    assert.equal(jumpedFired, 0, 'Jumping over it does not');
  });

  void it('stops an arrow at the first clone in its path', () => {
    // Chest-height arrow along the floor, fired by a wire at x 600.
    const level = wired({ x1: 600, x2: 640 }, { x: 900, y: 481, dir: -1 });
    const { run, sim: rec } = record(level, [[INPUT_RIGHT, 200]]);
    assert.equal(rec.failCause, 'arrow', 'Whoever trips the wire is shot');

    // Replayed as a clone, it trips the wire and takes the arrow; you stand
    // at spawn, further along the same line of fire, and are fine.
    let shotAt = -1;
    const sim = play(level, [run], [[INPUT_NONE, 240]], (s) => {
      if (shotAt < 0 && s.events.includes('clone-shot:0:trap')) shotAt = s.tick;
    });
    assert.ok(shotAt > 0, 'The arrow hit the clone');
    assert.equal(sim.ghosts[0]!.fate, 'shot');
    assert.equal(sim.status, 'running', 'You, behind it, were not hit');
    assert.equal(sim.arrows.length, 0, 'The arrow stopped there');
  });

  void it('turns arrows in wood into one-way steps that drop out after stuckTicks', () => {
    const stuckTicks = 90;
    // A panel left of spawn; the wire under spawn fires on the first tick
    // and the arrow passes over your head into the panel.
    const level = wired(
      { x1: 540, x2: 550 },
      { x: 800, y: 440, dir: -1 },
      {
        spawn: { x: 530, y: 462 },
        panels: [
          { id: 'wood', x: 500, y: 380, width: 24, height: 120, stuckTicks },
        ],
      }
    );
    let stuckAt = -1;
    let droppedAt = -1;
    let stoodOnStep = false;
    play(
      level,
      [],
      [
        [INPUT_NONE, 60],
        [INPUT_JUMP, 12],
        [INPUT_NONE, 160],
      ],
      (s) => {
        if (
          stuckAt < 0 &&
          s.events.some((e) => e.startsWith('arrow-stuck:wood'))
        ) {
          stuckAt = s.tick;
          const step = s.stuckArrows[0]!;
          assert.equal(step.x, 524, 'The step sticks out of the panel face');
          assert.equal(step.y, 440);
          assert.equal(step.dir, -1);
        }
        if (
          droppedAt < 0 &&
          s.events.some((e) => e.startsWith('arrow-drop:'))
        ) {
          droppedAt = s.tick;
        }
        if (
          s.stuckArrows.length > 0 &&
          s.player.onGround &&
          s.player.y === 440 - 38
        ) {
          stoodOnStep = true;
        }
      }
    );
    assert.ok(stuckAt > 0, 'The arrow stuck in the panel');
    assert.ok(stoodOnStep, 'You jumped up through the step and stood on it');
    assert.equal(droppedAt - stuckAt, stuckTicks, 'It dropped out on time');
    assert.ok(ARROW_STEP_WIDTH === 40);
  });

  void it('drops a drawbridge when an arrow cuts its rope', () => {
    // A 300 px gap (400–700) and a bridge standing on the far side, its
    // rope tied back over the gap; the wire at spawn fires an arrow at it.
    const level = wired(
      { x1: 150, x2: 190 },
      { x: 300, y: 220, dir: 1 },
      {
        platforms: [
          { id: 'near', x: 0, y: 500, width: 400, height: 40, style: 'stone' },
          { id: 'far', x: 700, y: 500, width: 260, height: 40, style: 'stone' },
        ],
        drawbridges: [
          {
            id: 'db',
            hingeX: 700,
            y: 500,
            length: 300,
            side: -1,
            anchor: { x: 620, y: 230 },
          },
        ],
      }
    );
    const phases: string[] = [];
    let cutAt = -1;
    let downAt = -1;
    let snapped = false;
    let furthestArrow = 0;
    const sim = play(
      level,
      [],
      [
        [INPUT_RIGHT, 30],
        [INPUT_NONE, 90],
        [INPUT_RIGHT, 150],
      ],
      (s) => {
        const phase = s.drawbridges.db!.phase;
        if (phases[phases.length - 1] !== phase) phases.push(phase);
        if (s.events.includes('rope-cut:db')) cutAt = s.tick;
        if (s.events.includes('drawbridge-down:db')) downAt = s.tick;
        if (s.events.some((e) => e.startsWith('arrow-snap:'))) snapped = true;
        for (const a of s.arrows) furthestArrow = Math.max(furthestArrow, a.x);
      }
    );
    assert.deepEqual(phases, ['up', 'falling', 'down']);
    assert.ok(snapped, 'The arrow broke on the bridge after cutting the rope');
    assert.ok(furthestArrow < 700, 'It did not fly on past the bridge');
    assert.equal(downAt - cutAt, DRAWBRIDGE_FALL_TICKS, 'It falls, then lands');
    assert.equal(sim.status, 'running', 'You crossed on the bridge');
    assert.ok(sim.player.x > 700, 'You reached the far side');
    assert.equal(sim.player.y, 462, 'Walking on the floor, not falling');

    // Without the arrow the gap stays open.
    const noTrap = play(
      { ...level, tripwires: [], arrowTraps: [] },
      [],
      [[INPUT_RIGHT, 200]]
    );
    assert.equal(noTrap.drawbridges.db!.phase, 'up');
    assert.equal(noTrap.status, 'failed', 'You fell into the gap');
  });

  void it('Observatory: tripping the ladder wire yourself strands you in the pit', () => {
    const level = getLevelById('starlight-observatory');
    assert.ok(level);
    // Walk into the pit, trip the wire, then try to jump out to the right.
    const steps: Array<[InputBitmask, number]> = [[INPUT_RIGHT, 70]];
    for (let i = 0; i < 12; i += 1) {
      steps.push([INPUT_RIGHT | INPUT_JUMP, 30], [INPUT_RIGHT, 20]);
    }
    let tripped = false;
    let highestFeet = Infinity;
    const sim = play(level, [], steps, (s) => {
      if (s.events.includes('tripwire:ob-wire-ladder')) tripped = true;
      if (tripped) highestFeet = Math.min(highestFeet, s.player.y + 38);
    });
    assert.ok(tripped, 'You tripped the ladder wire');
    assert.ok(sim.playerTrips > 0);
    assert.ok(highestFeet > 420, 'You never got back up to the corridor');
    assert.equal(sim.keyCollected, false, 'So the key ledge is out of reach');
  });
});

void describe('Stage 150 · The Last Echo', () => {
  const level = getLevelById('the-last-echo');
  const script = LEVEL_SOLUTIONS['the-last-echo'];

  const simIn = (segment: number, runs: GhostRun[] = []): SimulationState => {
    if (!level) throw new Error('missing stage 150');
    return createInitialSimulation(level, runs, 'hooded-runner', { segment });
  };
  const step = (
    sim: SimulationState,
    input: InputBitmask,
    ticks: number
  ): void => {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
    }
  };

  void it('looses a level shot on a tap and a 45° shot after a hold', () => {
    const sim = simIn(0);
    step(sim, INPUT_NONE, 5);
    step(sim, INPUT_FIRE, 1);
    step(sim, INPUT_NONE, 1);
    assert.equal(sim.shots.length, 1);
    assert.equal(sim.shots[0]?.vy, 0, 'a tap fires level');
    assert.equal(sim.player.bow?.stun, 4);
    step(sim, INPUT_NONE, SHOT_COOLDOWN_TICKS);
    step(sim, INPUT_FIRE, 16);
    step(sim, INPUT_NONE, 1);
    const up = sim.shots[sim.shots.length - 1];
    assert.ok(up && up.vy < 0 && up.vx > 0, 'a held shot flies 45° up');
  });

  void it('swaps to Resonance Arrows and back', () => {
    const sim = simIn(0);
    step(sim, INPUT_SWAP, 1);
    step(sim, INPUT_NONE, 1);
    assert.equal(sim.player.bow?.nocked, 'resonance');
    step(sim, INPUT_FIRE, 1);
    step(sim, INPUT_NONE, 1);
    assert.equal(sim.shots[0]?.kind, 'resonance');
    assert.equal(sim.player.bow?.resonance, 1);
  });

  void it('pauses a stalled echo and lets it resume late from where it stands', () => {
    if (!level || !script?.segments)
      throw new Error('missing stage 150 script');
    const phase3 = solveLevelWithScript(
      level,
      { clones: script.segments[2]!.clones, finalPlayer: [] },
      2
    );
    const sim = simIn(2, phase3.ghostRuns);
    // Step aside so the shade (it starts at the spawn at pt 120) walks past.
    step(sim, INPUT_LEFT, 12);
    step(sim, INPUT_NONE, 188);
    const echo = sim.ghosts[0]!;
    assert.equal(
      echo.strain,
      'stall',
      'the Undertow stalls the echo at pt 180'
    );
    const x = echo.x;
    const clock = sim.ghostClocks[0];
    step(sim, INPUT_NONE, 60);
    assert.equal(echo.x, x, 'a stalled echo holds still');
    assert.equal(sim.ghostClocks[0], clock, 'and its recording pauses');
  });

  void it('opens the hourglass for 2 seals when the Grasp crushes its own counterfeit', () => {
    if (!level) throw new Error('missing stage 150');
    const solution = solveCampaignLevel(level);
    const phase1 = solution.segments?.[0];
    assert.ok(phase1);
    const sim = simIn(0, phase1.ghostRuns);
    const events: string[] = [];
    for (const inp of phase1.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      events.push(...sim.events);
    }
    assert.ok(events.some((e) => e.startsWith('grasp-crush:')));
    assert.ok(events.includes('hourglass-open:crush:2'));
    assert.equal(sim.status, 'escaped');
  });

  void it('brings a thrown-away first try back as the shade in phase 3', () => {
    if (!level) throw new Error('missing stage 150');
    const solution = solveCampaignLevel(level);
    const phase3 = solution.segments?.[2];
    assert.ok(phase3?.shadeInputs, 'the rushed first try is kept as the shade');
    const sim = createInitialSimulation(
      level,
      phase3.ghostRuns,
      'hooded-runner',
      {
        segment: 2,
        shadeInputs: phase3.shadeInputs,
      }
    );
    const events: string[] = [];
    for (const inp of phase3.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      events.push(...sim.events);
    }
    assert.ok(
      events.includes('shade-drowned'),
      'it falls where the first try fell'
    );
    assert.equal(sim.status, 'escaped');
    const verified = verifySegmentedRun(level, solution.segments ?? []);
    assert.equal(verified.escaped, true, 'the server accepts all three phases');
  });

  void it('needs the purifying arrow inside its window in phase 3', () => {
    if (!level || !script?.segments)
      throw new Error('missing stage 150 script');
    const seg = script.segments[2]!;
    const withFireAt = (tick: number) =>
      solveLevelWithScript(
        level,
        {
          clones: seg.clones,
          finalPlayer: seg.finalPlayer.map((a) =>
            a.kind === 'waitUntil' && a.tick === 181 ? { ...a, tick } : a
          ),
        },
        2
      ).escaped;
    assert.equal(
      withFireAt(181),
      true,
      'on time: the echo reaches the core in a breath'
    );
    assert.equal(
      withFireAt(150),
      false,
      'too early: the arrow passes through the echo before it stalls'
    );
    assert.equal(withFireAt(225), false, 'too late: the breath has closed');
  });
});

void describe('Stage 131 · The Long Way Round', () => {
  const level = getLevelById('rift-long-way-round');
  const script = LEVEL_SOLUTIONS['rift-long-way-round'];
  const simIn = (segment: number, runs: GhostRun[] = []): SimulationState => {
    if (!level) throw new Error('missing stage 131');
    return createInitialSimulation(level, runs, 'hooded-runner', { segment });
  };
  const run = (sim: SimulationState, inputs: number[]): string[] => {
    const events: string[] = [];
    for (const inp of inputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      events.push(...sim.events);
    }
    return events;
  };

  void it('lets a fallen run stand on the echo glass while you fall through', () => {
    if (!level || !script?.segments) throw new Error('missing script');
    const seg = solveLevelWithScript(
      level,
      { clones: script.segments[0]!.clones.slice(0, 1), finalPlayer: [] },
      0
    );
    const recording = simIn(0);
    run(recording, seg.ghostRuns[0]!.inputs);
    assert.equal(recording.status, 'failed', 'the live run falls through');
    const replay = simIn(0, seg.ghostRuns);
    run(replay, Array(260).fill(INPUT_NONE));
    const echo = replay.ghosts[0]!;
    assert.ok(echo.alive && echo.groundId === 'eg-1', 'the echo stands on it');
  });

  void it('clears all five segments and the server verifies them', () => {
    if (!level) throw new Error('missing stage 131');
    const solution = solveCampaignLevel(level);
    assert.equal(solution.escaped, true, solution.failReason);
    assert.equal(solution.segments?.length, 5);
    const verified = verifySegmentedRun(level, solution.segments ?? []);
    assert.equal(verified.escaped, true, verified.failReason);
  });

  void it('holds the shutter open for good once the latch is hit', () => {
    if (!level) throw new Error('missing stage 131');
    const solution = solveCampaignLevel(level);
    const sim = simIn(0, solution.segments![0]!.ghostRuns);
    const events = run(sim, solution.segments![0]!.winningInputs);
    assert.ok(events.includes('target-lit:T1'));
    assert.equal(sim.activeSwitches.T1, true);
    run(sim, Array(400).fill(INPUT_NONE));
    assert.equal(sim.targetsLit.T1! > 1000, true, 'a latch never runs out');
  });

  void it('needs the hot lane: the 4 s door shuts on a floor run', () => {
    if (!level) throw new Error('missing stage 131');
    const floor = solveLevelWithScript(
      level,
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 2320 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 3785, maxTicks: 400 },
        ],
      },
      1
    );
    assert.equal(floor.escaped, false, 'too slow on the floor');
    const lane = solveCampaignLevel(level).segments![1]!;
    assert.equal(lane.ghostRuns.length, 0, 'the lane needs no echo');
  });

  void it('smothers the wake on the cut crate and weighs the heavy plate', () => {
    if (!level) throw new Error('missing stage 131');
    const part = solveCampaignLevel(level).segments![2]!;
    const sim = simIn(2, part.ghostRuns);
    const events = run(sim, part.winningInputs);
    assert.ok(events.includes('crate-cut:cr-3'));
    assert.ok(events.includes('rift-smothered:df-3'));
    assert.equal(sim.ghosts[0]!.strain, 'none', 'the echo was never touched');
    assert.equal(sim.switchLoad.HP3, 2, 'the echo and the crate');
  });

  void it('gives no free pass on the catwalk: the hound leaps up after you', () => {
    if (!level) throw new Error('missing stage 131');
    const climb = solveLevelWithScript(
      level,
      {
        clones: [],
        finalPlayer: [
          { kind: 'jumpTo', x: 3990 },
          { kind: 'runTo', x: 4390, maxTicks: 200 },
        ],
      },
      2
    );
    const sim = simIn(2);
    const events = run(sim, climb.winningInputs);
    assert.ok(events.includes('hound-growl:hd-3'), 'it growls first');
    assert.ok(events.includes('hound-leap:hd-3'), 'then leaps');
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'sentinel');
    const hound = sim.sentinels.find((s) => s.id === 'hd-3')!;
    assert.equal(
      hound.perchId || hound.leap?.perchId,
      'cat-3',
      'it caught you on (or pouncing onto) the catwalk'
    );
  });

  void it('sleeps 2 s per stun arrow, 1 s on a quick second, and shrugs off a third', () => {
    const sim = simIn(2);
    const hound = sim.sentinels.find((s) => s.id === 'hd-3')!;
    const until = (prefix: string): boolean => {
      for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
        stepSimulation(sim, INPUT_NONE);
        if (sim.events.some((e) => e.startsWith(prefix))) return true;
      }
      return false;
    };
    run(sim, [INPUT_RIGHT, INPUT_FIRE, INPUT_NONE]);
    assert.ok(until('sentinel-stunned:hd-3'));
    assert.ok(hound.stunTicks >= 118, `full stun, got ${hound.stunTicks}`);
    assert.ok(until('sentinel-woke:hd-3'));
    run(sim, [INPUT_FIRE, INPUT_NONE]);
    assert.ok(until('sentinel-stunned:hd-3'));
    assert.ok(hound.stunTicks <= 60, `half stun, got ${hound.stunTicks}`);
    assert.ok(until('sentinel-woke:hd-3'));
    run(sim, [INPUT_FIRE, INPUT_NONE]);
    assert.ok(until('sentinel-wary:hd-3'), 'the third is shrugged off');
    assert.equal(hound.stunTicks, 0);
  });

  void it('turns a clean echo feral when the wake touches it', () => {
    const idle = simIn(2);
    run(idle, Array(400).fill(INPUT_NONE));
    const sim = simIn(2, [buildGhostRunFromState(idle, 'test', 1)]);
    // Park the echo on the wake's rail.
    sim.ghosts[0]!.x = 4600;
    run(sim, Array(200).fill(INPUT_NONE));
    assert.equal(sim.ghosts[0]!.strain, 'feral');
  });

  void it('carries a rider up the lift while its plate is held', () => {
    if (!level) throw new Error('missing stage 131');
    const part = solveCampaignLevel(level).segments![3]!;
    const sim = simIn(3, part.ghostRuns);
    const events = run(sim, part.winningInputs);
    assert.ok(events.includes('lift-top:lift-4'));
    assert.ok(events.includes('beacon-lit:3'), 'the halfway beacon on top');
    assert.equal(sim.status, 'escaped');
  });

  void it('shoots you when you walk through a processional wire', () => {
    const sim = simIn(4);
    sim.player.x = 2700;
    const events = run(sim, Array(200).fill(INPUT_LEFT));
    assert.ok(events.includes('trap-fired:ga-u3'));
    assert.equal(sim.failCause, 'arrow');
  });
});

void describe('Gold fragments, ink caches, slot shrines, satchel and vault rules', () => {
  void it('collects floating and rope-hung gold fragments when cut', () => {
    const floating = lab({
      goldFragment: { x: 160, y: 480 },
    });
    const s1 = createInitialSimulation(floating, []);
    for (let i = 0; i < 40 && !s1.goldFragmentCollected; i += 1) {
      stepSimulation(s1, INPUT_RIGHT);
    }
    assert.equal(s1.goldFragmentCollected, true);

    const hung = lab({
      quiver: { stun: 2, resonance: 0 },
      goldFragment: { x: 240, y: 440, hangFrom: { x: 240, y: 200 } },
    });
    const s2 = createInitialSimulation(hung, []);
    s2.player.x = 140;
    s2.player.y = 462;
    for (let i = 0; i < 18; i += 1) {
      stepSimulation(s2, INPUT_FIRE);
    }
    stepSimulation(s2, INPUT_NONE);
    let fell = false;
    for (let i = 0; i < 90; i += 1) {
      stepSimulation(s2, INPUT_RIGHT);
      if (s2.events.includes('gold-fragment-rope-cut')) fell = true;
    }
    assert.equal(fell, true);
    assert.equal(s2.goldFragmentCollected, true);
  });

  void it('tracks gilded mites and insideBreakableId gold fragments', () => {
    const simStun = createInitialSimulation(
      lab({
        mites: [{ id: 'gm', x: 220, y: 500, dir: 1, gilded: true }],
        goldFragment: { x: 220, y: 482, carriedByMiteId: 'gm' },
      }),
      []
    );
    simStun.mites[0]!.mode = 'stunned';
    simStun.mites[0]!.stunTicks = 120;
    for (let i = 0; i < 60 && !simStun.goldFragmentCollected; i += 1) {
      stepSimulation(simStun, INPUT_RIGHT);
    }
    assert.equal(simStun.goldFragmentCollected, true);

    const hiddenLevel = lab({
      breakables: [{ id: 'bw-1', x: 180, y: 440, w: 30, h: 60 }],
      goldFragment: { x: 195, y: 480, insideBreakableId: 'bw-1' },
    });
    const simHidden = createInitialSimulation(hiddenLevel, []);
    // Blocked while wall stands; collected once wall is broken.
    assert.equal(simHidden.goldFragmentCollected, false);
    simHidden.fire!.broken['bw-1'] = true;
    for (let i = 0; i < 40 && !simHidden.goldFragmentCollected; i += 1) {
      stepSimulation(simHidden, INPUT_RIGHT);
    }
    assert.equal(simHidden.goldFragmentCollected, true);
  });

  void it('collects ink caches once and triggers slot shrines', () => {
    const level = lab({
      inkCaches: [{ id: 'ic-1', x: 160, y: 480, amount: 25 }],
      slotShrine: {
        id: 'shrine',
        x: 200,
        y: 440,
        width: 40,
        height: 60,
        grantsSlots: 2,
        label: 'Test Shrine',
      },
    });
    const sim = createInitialSimulation(level, []);
    const events: string[] = [];
    for (let i = 0; i < 50; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      events.push(...sim.events);
    }
    assert.ok(sim.collectedInkCaches?.includes('ic-1'));
    assert.equal(sim.slotShrineTouched, true);
    assert.ok(events.includes('ink-cache-collected:ic-1'));
    assert.ok(events.includes('slot-shrine-touched'));
  });

  void it('keeps exit locked until requiredSentinelGoneIds are gone', () => {
    const level = lab({
      sentinels: [{ id: 's1', x: 500, y: 478, minX: 460, maxX: 540, speed: 40, radius: 22 }],
      exit: {
        x: 240,
        y: 500,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiredSentinelGoneIds: ['s1'],
        requiresKey: false,
      },
    });
    const sim = createInitialSimulation(level, []);
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
    }
    assert.equal(sim.exitUnlocked, false);
    assert.equal(sim.status, 'running');
    sim.sentinels[0]!.chained = {
      displaced: true,
      leashes: [],
      straining: false,
      falling: false,
      vy: 0,
      gone: true,
    };
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.exitUnlocked, true);
    assert.equal(sim.status, 'escaped');
  });

  void it('enforces relayJob event and beforeTick in ghostDoesUsefulWork', () => {
    const level = lab({
      switches: [
        {
          id: 'p1',
          x: 180,
          y: 500,
          width: 40,
          color: 'amber',
          label: 'P1',
          wirePoints: [],
        },
      ],
      relayJob: { event: 'switch-on:p1', beforeTick: 50 },
    });
    const lateSim = createInitialSimulation(level, []);
    for (let i = 0; i < 65; i += 1) {
      stepSimulation(lateSim, i < 55 ? INPUT_NONE : INPUT_RIGHT);
    }
    const lateGhost = buildGhostRunFromState(lateSim, 'late', 1);
    assert.equal(ghostDoesUsefulWork(level, lateGhost), false);

    const earlySim = createInitialSimulation(level, []);
    for (let i = 0; i < 35; i += 1) {
      stepSimulation(earlySim, INPUT_RIGHT);
    }
    const earlyGhost = buildGhostRunFromState(earlySim, 'early', 1);
    assert.equal(ghostDoesUsefulWork(level, earlyGhost), true);
  });

  void it('computes satchel loadout modifiers accurately', () => {
    assert.equal(isAssistedLoadout(undefined), false);
    assert.equal(isAssistedLoadout({ spoil: 'ember-tip' }), true);
    assert.equal(isAssistedLoadout({ bossRelic: 'sundial-aegis' }), true);
    assert.equal(hasAegisShield({ spoil: 'aegis-pip' }), true);
    assert.equal(hasAegisShield({ bossRelic: 'sundial-aegis' }), true);
    assert.equal(tetherBonusMultiplier({ bossRelic: 'wardens-shackle' }), 1.5);
    assert.equal(damageWindowMultiplier({ bossRelic: 'stillwater-hourglass' }), 1.35);
    assert.equal(sealHitBonus({ bossRelic: 'gearbreaker-bolts' }), 1);
    assert.equal(sealHitBonus({ bossRelic: 'chrono-lance' }), 1);
    assert.equal(extraQuiverArrows({ spoil: 'spare-quiver' }), 1);
    assert.equal(claritySaltActive({ spoil: 'clarity-salt' }), true);
  });

  void it('unlocks Stage 54 preTied keepers-chain secret and frees gold fragment', () => {
    const stage54 = getLevelById('breach-the-glass')!;
    const sim = createInitialSimulation(stage54, []);
    assert.equal(sim.chain?.chains.length, 1);
    assert.equal(sim.chain?.chains[0]?.owner, -99);
    assert.equal(sim.chain?.chains[0]?.phase, 'tied');
    const crate = sim.crates.find((c) => c.id === 'k-s')!;
    assert.equal(crate.hung, true);

    // Move near post q-s (x 420, y 260) and tap Chain to untie the keepers' chain.
    sim.player.x = 406;
    sim.player.y = 260 - 38;
    sim.player.onGround = true;
    stepSimulation(sim, INPUT_CHAIN);
    assert.ok(sim.events.includes('chain-untied:-99:-1'));

    // Crate drops onto glass pane gs, cracks & breaks it (150 ticks + fall), landing on switch p-s.
    let pSwitchActive = false;
    for (let i = 0; i < 240; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.activeSwitches['p-s']) pSwitchActive = true;
    }
    assert.equal(sim.glass['gs']?.phase, 'broken');
    assert.equal(pSwitchActive, true);
    assert.ok(crate.y >= 380);

    // Entering the open alcove collects the Gold Fragment.
    sim.player.x = 665;
    sim.player.y = 170 - 38;
    sim.player.vy = 0;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.goldFragmentCollected, true);
  });

  void it('gates Stage 55 gold fragment until strongbox is crushed and supports waitForCrusher', () => {
    const stage55 = getLevelById('crusher-corridor')!;
    const sim = createInitialSimulation(stage55, []);
    // Advance safely to tick 70 when c1 is up, then check uncrushed strongbox blocks pickup.
    for (let i = 0; i < 70; i += 1) {
      stepSimulation(sim, INPUT_NONE);
    }
    sim.player.x = 326;
    sim.player.y = 360;
    sim.player.vy = -100;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.goldFragmentCollected, false);
    assert.equal(sim.status, 'running');

    // Return player to safe floor, push strongbox under c1, and step past c1 slam at tick 150.
    sim.player.x = 200;
    sim.player.y = 420 - 38;
    sim.player.vy = 0;
    const strongbox = sim.crates.find((c) => c.id === 'strongbox')!;
    strongbox.x = 324;
    strongbox.y = 420 - strongbox.size;
    let freed = false;
    for (let i = 0; i < 145; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('gold-fragment-freed')) freed = true;
    }
    assert.equal(freed, true);
    assert.equal(sim.goldFragmentCrushed, true);
    const freedPos = sim.goldFragmentPosition;
    assert.ok(freedPos !== null && freedPos !== undefined);

    // Grabbing freed fragment safely above sp1 on c1's up-beat (tick > 210) collects it.
    sim.player.x = freedPos.x - 14;
    sim.player.y = 364;
    sim.player.vy = -60;
    stepSimulation(sim, INPUT_NONE);
    assert.equal(sim.goldFragmentCollected, true);

    // waitForCrusher waypoint advances simulation until crusher enters glow/up.
    const solved = solveLevelWithScript(
      lab({
        width: 960,
        crushers: [
          {
            id: 'c-test',
            x: 200,
            width: 60,
            topY: 360,
            bottomY: 500,
            periodTicks: 120,
            firstSlamTick: 60,
            slamTicks: 20,
          },
        ],
        exit: {
          x: 280,
          y: 500,
          width: 60,
          height: 80,
          requiredSwitchIds: [],
          requiresKey: false,
        },
      }),
      {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 150 },
          { kind: 'waitForCrusher', id: 'c-test', phase: 'slam', maxTicks: 120 },
          { kind: 'waitForCrusher', id: 'c-test', phase: 'up', maxTicks: 120 },
          { kind: 'runTo', x: 300 },
        ],
      }
    );
    assert.equal(solved.escaped, true);
  });

  void it('reflects trap arrows off mirrors, teleports arrows and bats through portals, and tethers ferals', () => {
    // 1) Trap arrow reflects 90 deg downward off 135-deg mirror.
    const mirrorLevel = lab({
      mirrors: [{ id: 'm1', x: 240, y: 300, angle: 135 }],
    });
    const mSim = createInitialSimulation(mirrorLevel, []);
    mSim.arrows.push({ id: 1, trapId: 'tr1', x: 180, y: 320, vx: 420 });
    let bounced = false;
    for (let i = 0; i < 30; i += 1) {
      stepSimulation(mSim, INPUT_NONE);
      if (mSim.events.includes('mirror-arrow-reflect')) {
        bounced = true;
        break;
      }
    }
    assert.equal(bounced, true);
    assert.equal(mSim.arrows[0]?.vx, 0);
    assert.equal(mSim.arrows[0]?.vy, 420);

    // 2) Trap arrow & chime bat teleport across portal pair and keep offset.
    const portalLevel = lab({
      portals: [{ id: 'p1', a: { x: 220, y: 320 }, b: { x: 620, y: 320 } }],
      bats: [{ id: 'b1', minX: 130, maxX: 280, y: 320, startX: 130, dir: 1 }],
    });
    const pSim = createInitialSimulation(portalLevel, []);
    pSim.arrows.push({ id: 2, trapId: 'tr2', x: 190, y: 320, vx: 420 });
    let arrowPortaled = false;
    let batPortaled = false;
    for (let i = 0; i < 65; i += 1) {
      stepSimulation(pSim, INPUT_NONE);
      if (pSim.events.includes('portal-pass:p1:a:arrow')) arrowPortaled = true;
      if (pSim.events.includes('portal-pass:p1:a:bat:b1')) batPortaled = true;
    }
    assert.equal(arrowPortaled, true);
    assert.equal(batPortaled, true);
    assert.ok((pSim.bats[0]?.x ?? 0) >= 500);

    // 3) Tethered feral echo is clamped to post length, then gnaws free after 240 ticks.
    const feralLevel = lab({
      chain: { tier: 1 },
      posts: [{ id: 'q1', x: 200, y: 500 }],
    });
    const runFrames: InputBitmask[] = Array.from({ length: 120 }, () => INPUT_RIGHT);
    const feralGhost: GhostRun = {
      id: 'g0',
      author: 'tester',
      levelId: feralLevel.id,
      attemptNumber: 1,
      inputs: runFrames,
      keyframes: [],
      durationTicks: runFrames.length,
      moves: 1,
      roleLabel: 'G0',
      skinId: 'chronos-default',
    };
    const fSim = createInitialSimulation(feralLevel, [feralGhost]);
    const g = fSim.ghosts[0]!;
    g.strain = 'feral';
    g.x = 220;
    g.y = 500 - 38;
    fSim.player.x = 700;
    fSim.chain!.chains.push({
      id: 99,
      owner: -1,
      phase: 'tied',
      x: 200,
      y: 481,
      vx: 0,
      vy: 0,
      ticks: 0,
      blocking: false,
      target: { kind: 'echo', id: '0', ox: 0, oy: 0 },
      tie: { kind: 'post', id: 'q1', x: 200, y: 481 },
      length: 80,
      tension: 'slack',
      overTicks: 0,
      charged: 0,
      chewTicks: 0,
      reeling: false,
      hauled: false,
      strained: false,
      arrived: false,
      heavyShown: false,
      hx: 200,
      hy: 481,
      tx: 234,
      ty: 481,
    });
    for (let i = 0; i < 120; i += 1) {
      stepSimulation(fSim, INPUT_NONE);
    }
    // Feral must be clamped inside the 80 px tether from post (200, 481).
    assert.ok(g.x + 14 <= 286);
    assert.equal(fSim.chain!.chains.length, 1);

    let gnawedFree = false;
    for (let i = 0; i < 130; i += 1) {
      stepSimulation(fSim, INPUT_NONE);
      if (fSim.events.includes('feral-gnawed-free:0')) gnawedFree = true;
    }
    assert.equal(gnawedFree, true);
    assert.equal(fSim.chain!.chains.length, 0);
  });
});
