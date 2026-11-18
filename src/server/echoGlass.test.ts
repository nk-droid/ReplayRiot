import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  STAGE_127,
  STAGE_127_SECRET_ROUTES,
  STAGE_127_SOLUTION,
} from '../shared/chambers/stage127';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

// ---------------------------------------------------------------------------
// Lab: echo glass and now glass (`PlatformDef.solidFor`)
// ---------------------------------------------------------------------------

const FLOOR = 300;

/** An upright pane: solid on every side, but only for its layer. */
const upright = (
  id: string,
  x: number,
  holds: 'echoes' | 'runner'
): PlatformDef => ({
  id,
  x,
  y: FLOOR - 100,
  width: 16,
  height: 100,
  style: 'stone',
  solidFor: holds,
});

const lab = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'echo-glass-lab',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1400,
  spawn: { x: 200, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    { id: 'floor-a', x: 0, y: FLOOR, width: 600, height: 240, style: 'stone' },
    // Echo glass over a bottomless gap.
    {
      id: 'pane',
      x: 600,
      y: FLOOR,
      width: 200,
      height: 16,
      style: 'ledge',
      solidFor: 'echoes',
    },
    {
      id: 'floor-b',
      x: 800,
      y: FLOOR,
      width: 600,
      height: 240,
      style: 'stone',
    },
    upright('now-wall', 300, 'runner'),
    upright('echo-wall', 500, 'echoes'),
    // Within an arrow's 720 px range of the spawn.
    { id: 'back', x: 840, y: 0, width: 40, height: FLOOR, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1300,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...extra,
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** Plays inputs (stopping when the run ends) and logs every event. */
const play = (
  level: LevelDef,
  runs: GhostRun[],
  inputs: InputBitmask[]
): { sim: SimulationState; log: string[] } => {
  const sim = createInitialSimulation(level, runs);
  const log: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events);
  }
  return { sim, log };
};

const record = (
  level: LevelDef,
  prior: GhostRun[],
  inputs: InputBitmask[]
): GhostRun => buildGhostRunFromState(play(level, prior, inputs).sim, 'lab', 1);

void describe('echo glass and now glass (stage 127 rules)', () => {
  void it('now glass stops you; your echo walks through it', () => {
    const level = lab();
    const walk = hold(INPUT_RIGHT, 60);
    const mine = play(level, [], walk).sim;
    assert.equal(mine.player.x, 300 - 28, 'you stop at the amber wall');
    const echo = record(level, [], walk);
    const replay = play(level, [echo], hold(INPUT_NONE, 60)).sim;
    assert.ok(replay.ghosts[0]!.x > 316, 'the echo passed the amber wall');
    assert.ok(replay.ghosts[0]!.alive);
  });

  void it('a run that falls through echo glass comes back standing on it', () => {
    // Walk off floor A: you fall through the pane and out of the world.
    const level = lab({ spawn: { x: 520, y: FLOOR - ACTOR_HEIGHT } });
    const fall = play(level, [], hold(INPUT_RIGHT, 40)).sim;
    // Stop pressing Right partway out: the echo stops there too.
    const run = [...hold(INPUT_RIGHT, 40), ...hold(INPUT_NONE, 80)];
    const failed = play(level, [], run).sim;
    assert.equal(failed.status, 'failed');
    assert.equal(failed.failCause, 'fall');
    const echo = record(level, [], run);
    const { sim } = play(level, [echo], hold(INPUT_NONE, 200));
    const g = sim.ghosts[0]!;
    assert.ok(g.alive, 'the echo is not lost');
    assert.equal(g.y + ACTOR_HEIGHT, FLOOR, 'it stands on the pane');
    assert.equal(g.groundId, 'pane');
    assert.equal(Math.round(g.x), Math.round(fall.player.x));
  });

  void it('a stalled echo stays on echo glass and holds you up', () => {
    const level = lab({
      spawn: { x: 520, y: FLOOR - ACTOR_HEIGHT },
      corruption: true,
    });
    const run = [...hold(INPUT_RIGHT, 40), ...hold(INPUT_NONE, 80)];
    const echo = record(level, [], run);
    // You wait, then hop from the end of floor A onto the echo's head.
    const mine = [
      ...hold(INPUT_NONE, 150),
      ...hold(INPUT_RIGHT, 14),
      ...hold(INPUT_RIGHT | INPUT_JUMP, 16),
      ...hold(INPUT_RIGHT, 10),
      ...hold(INPUT_NONE, 40),
    ];
    const { sim, log } = play(level, [echo], mine);
    assert.ok(
      log.some((e) => e === 'clone-fractured:0:stall'),
      'its memory fell: it snagged and stalled'
    );
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'stall');
    assert.equal(g.y + ACTOR_HEIGHT, FLOOR, 'still on the pane');
    assert.equal(sim.status, 'running');
    assert.equal(
      sim.player.y + ACTOR_HEIGHT,
      g.y,
      'you stand on the grey echo'
    );
  });

  void it('arrows fly through both kinds of glass', () => {
    const level = lab({ quiver: { stun: 1, resonance: 0 } });
    const { log } = play(
      level,
      [],
      [...hold(INPUT_FIRE, 2), ...hold(INPUT_NONE, 90)]
    );
    const snaps = log.filter((e) => e.startsWith('arrow-snap:'));
    assert.equal(snaps.length, 1, log.join(' '));
    const x = Number(snaps[0]!.split(':')[1]);
    assert.ok(x >= 840, `it snapped on the stone beyond (x ${x})`);
  });

  void it('an Anchor Arrow passes glass and bites the stone beyond', () => {
    const level = lab({ quiver: { stun: 0, resonance: 0, anchor: 1 } });
    const { log } = play(
      level,
      [],
      [INPUT_SWAP, INPUT_NONE, ...hold(INPUT_FIRE, 2), ...hold(INPUT_NONE, 90)]
    );
    const bites = log.filter((e) => e.startsWith('anchor-embedded:'));
    assert.equal(bites.length, 1, log.join(' '));
    assert.ok(bites[0]!.endsWith(':back'), bites[0]);
  });

  void it('a chain hook flies through now glass to the ring behind it', () => {
    const level = lab({
      chain: { tier: 3, ratchet: true },
      rings: [{ id: 'r1', x: 470, y: FLOOR - 19 }],
    });
    const { log } = play(
      level,
      [],
      [...hold(INPUT_CHAIN, 2), ...hold(INPUT_NONE, 30)]
    );
    assert.ok(
      log.some((e) => e.startsWith('chain-hooked:') && e.endsWith(':r1')),
      log.join(' ')
    );
    assert.ok(!log.some((e) => e.startsWith('chain-clank:')));
  });
});

// ---------------------------------------------------------------------------
// Stage 127 · Echo Glass
// ---------------------------------------------------------------------------

const GOLD = { x: 260, y: 248 };

const playScript = (script: LevelSolutionScript, level = STAGE_127) => {
  const sol = solveLevelWithScript(level, script);
  const { sim, log } = play(level, sol.ghostRuns, sol.winningInputs);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  const needed = sol.ghostRuns.map(
    (_, drop) =>
      !verifyRun(
        level,
        sol.ghostRuns.filter((__, i) => i !== drop),
        sol.winningInputs
      ).escaped
  );
  const nearGold = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  return { sol, sim, log, v, needed, runnerNearGold: nearGold(sim.player) };
};

const noEchoDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

const plate: LevelSolutionScript['clones'][number] = {
  actions: [{ kind: 'walk', dir: 1, ticks: 145 }],
};

void describe('stage 127 Echo Glass', () => {
  void it('the solution clears with both echoes needed, none lost, no gold', () => {
    const { v, needed, log } = playScript(STAGE_127_SOLUTION);
    assert.ok(v.escaped, v.failReason);
    assert.ok(!v.goldFragmentCollected);
    assert.deepEqual(needed, [true, true]);
    noEchoDeaths(log);
    // Echo 2's memory fell into the chasm: it stalls on the bridge.
    assert.ok(log.includes('clone-fractured:1:stall'));
  });

  void it('gold: you ride echo 1 on the cyan step up to the amber loft', () => {
    const { v, needed, log } = playScript(STAGE_127_SECRET_ROUTES.gold);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
    assert.deepEqual(needed, [true, true]);
    noEchoDeaths(log);
  });

  void it('the loft is out of reach from an echo on the floor or the alcove roof', () => {
    const fromHead = playScript({
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 260 },
            { kind: 'wait', ticks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 70 },
        { kind: 'runTo', x: 225 },
        { kind: 'jumpTo', x: 262 },
        { kind: 'jump' },
      ],
    });
    assert.ok(!fromHead.sim.goldFragmentCollected);
    const fromSide = playScript({
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 180 },
            { kind: 'wait', ticks: 400 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 50 },
        { kind: 'runTo', x: 140 },
        { kind: 'jumpTo', x: 182 },
        { kind: 'jumpTo', x: 262, maxTicks: 120 },
      ],
    });
    assert.ok(!fromSide.sim.goldFragmentCollected);
    assert.ok(fromSide.sim.player.y + ACTOR_HEIGHT > 270, 'not on the loft');
    const fromRoof = playScript({
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 580 },
        { kind: 'jumpTo', x: 262, maxTicks: 150 },
      ],
    });
    assert.ok(!fromRoof.sim.goldFragmentCollected);
  });

  void it('one echo is not enough, and the bridge echo must come second', () => {
    const hop: LevelSolutionScript['finalPlayer'] = [
      { kind: 'runTo', x: 470 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'runTo', x: 1100 },
    ];
    const jumpAcross = playScript({
      clones: [plate],
      finalPlayer: [...hop, { kind: 'jumpTo', x: 1480, maxTicks: 200 }],
    });
    assert.ok(!jumpAcross.v.escaped);
    const reversed = playScript({
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 470 },
            { kind: 'jumpTo', x: 640 },
            { kind: 'runTo', x: 1270, maxTicks: 400 },
          ],
        },
        plate,
      ],
      finalPlayer: [
        ...hop,
        { kind: 'waitUntil', tick: 400 },
        { kind: 'jumpTo', x: 1262, maxTicks: 200 },
        { kind: 'jumpTo', x: 1480, maxTicks: 200 },
      ],
    });
    assert.ok(!reversed.v.escaped);
    // Recorded first, it was stopped at the shut gate: it stalls on the pier.
    const g = reversed.sim.ghosts[0]!;
    assert.ok(g.x + 14 < 1120, `stalled at x ${Math.round(g.x + 14)}`);
  });

  void it('an echo that never leaves the pier is no launch pad across', () => {
    // Echo 2 stands at the pier's lip and jumps in place; you ride it, run
    // off its head and jump. Under the doc's shorter arch (to x 1160) this
    // lands on the far floor; under the built one (to x 1200) it can't.
    const sol0 = solveLevelWithScript(STAGE_127, {
      clones: [plate],
      finalPlayer: [
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 640 },
        { kind: 'runTo', x: 1000 },
      ],
    });
    const toPier = sol0.winningInputs.slice(0, -60);
    const attempt = (level: LevelDef): SimulationState => {
      const e1 = record(level, [], hold(INPUT_RIGHT, 145));
      const walk = Math.round((1134 - 1000) / (235 / 60));
      const pad = [
        ...toPier,
        ...hold(INPUT_RIGHT, walk),
        ...hold(INPUT_NONE, 60),
        ...hold(INPUT_JUMP, 20),
        ...hold(INPUT_NONE, 40),
      ];
      const padRun = play(level, [e1], pad).sim;
      assert.equal(padRun.status, 'running', 'the pad echo is no failed run');
      const e2 = buildGhostRunFromState(padRun, 'lab', 2);
      const jumpTick = toPier.length + walk + 60;
      const approach = Math.round((1134 - 40 - 1000) / (235 / 60));
      const mine = [
        ...toPier,
        ...hold(INPUT_RIGHT, approach),
        ...hold(INPUT_NONE, jumpTick + 12 - toPier.length - approach - 30),
        ...hold(INPUT_RIGHT | INPUT_JUMP, 12),
        ...hold(INPUT_NONE, 18),
        ...hold(INPUT_RIGHT, 10),
        ...hold(INPUT_RIGHT | INPUT_JUMP, 30),
        ...hold(INPUT_RIGHT, 90),
      ];
      return play(level, [e1, e2], mine).sim;
    };
    const docArch: LevelDef = {
      ...STAGE_127,
      platforms: STAGE_127.platforms.map((p) =>
        p.id === 'eg-arch' ? { ...p, width: 200 } : p
      ),
    };
    const under = attempt(docArch);
    assert.equal(under.status, 'running');
    assert.ok(under.player.x > 1414 && under.player.onGround, 'doc arch');
    const built = attempt(STAGE_127);
    assert.equal(built.status, 'failed', 'you fall into the chasm');
  });
});
