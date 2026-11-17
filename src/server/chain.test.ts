import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import {
  CHAIN_MIN_LENGTH,
  CHAIN_OVER_TICKS,
  CHAIN_REFORGE_TICKS,
  CHAIN_RETRACT_TICKS,
  CHAIN_TAP_TICKS,
  MITE_CHEW_TICKS,
  chainEnds,
  cutChainsIn,
  chainOwner,
  chainPlatforms,
  heldChain,
  type ChainState,
} from '../shared/chain';
import type { LevelDef, MoverDef } from '../shared/levels';
import { moverCenter } from '../shared/fields';
import { crusherTelegraph } from '../shared/machines';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * A bare test chamber with Chain I: one long floor at y 500, spawn on the
 * left (hand at x 114, y 481).
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'chain-lab',
  dayLabel: 'Lab',
  title: 'Chain Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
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
  chain: { tier: 1 },
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick?: (sim: SimulationState) => void
): SimulationState =>
  run(createInitialSimulation(level, ghosts), steps, onTick);

const record = (level: LevelDef, steps: Steps, ghosts: GhostRun[] = []) => {
  const sim = play(level, steps, ghosts);
  return {
    sim,
    run: buildGhostRunFromState(sim, '[BOT] Lab', ghosts.length + 1),
  };
};

const chainOf = (sim: SimulationState, owner = -1): ChainState | undefined =>
  sim.chain?.chains.find((c) => c.owner === owner && c.phase !== 'retract');

const crate = (sim: SimulationState, id = 'c') =>
  sim.crates.find((c) => c.id === id)!;

/** Throw level, then wait for the bite. */
const THROW: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
];
/** Throw 45° up (Jump on the same tick only aims), then wait. */
const THROW_UP: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 20],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];
/** Hold to reel for `n` reeling ticks (after the tap window). */
const reel = (n: number): Steps => [
  [INPUT_CHAIN, CHAIN_TAP_TICKS + n],
  [INPUT_NONE, 1],
];

void describe('Gaol Chain · hooking', () => {
  void it('leaves chambers without a chain kit untouched', () => {
    const level = lab({ chain: undefined });
    delete level.chain;
    const sim = play(level, [[INPUT_CHAIN | INPUT_RIGHT, 30]]);
    assert.equal(sim.chain, null);
    assert.ok(sim.player.x > 200, 'the chain bit is just ignored');
  });

  void it('bites a ring in line and sets L from the hand at the bite', () => {
    const level = lab({ rings: [{ id: 'r', x: 290, y: 481 }] });
    const sim = play(level, THROW);
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'attached');
    assert.deepEqual(c.target?.kind, 'ring');
    assert.ok(Math.abs(c.length - 176) < 0.01, `L ${c.length}`);
    assert.equal(chainOwner(sim, sim.player)?.status, 'out');
  });

  void it('throws 45° up without jumping when Jump comes on the same tick', () => {
    const level = lab({ rings: [{ id: 'r', x: 255, y: 340 }] });
    const sim = play(level, THROW_UP);
    assert.equal(sim.player.y, 462, 'still standing');
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'attached');
    assert.ok(Math.abs(c.length - Math.sqrt(141 * 141 * 2)) < 0.01);
    // Jump held from before: you jump and throw from the air.
    const air = play(level, [
      [INPUT_JUMP, 1],
      [INPUT_JUMP | INPUT_CHAIN, 1],
      [INPUT_JUMP, 3],
    ]);
    assert.ok(air.player.y < 462, 'jumped');
  });

  void it('clanks off bare stone and comes back before you can throw again', () => {
    const level = lab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'wall', x: 250, y: 300, width: 40, height: 200, style: 'stone' },
      ],
    });
    const events: string[] = [];
    const sim = play(
      level,
      [
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 9],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 1],
      ],
      [],
      (s) => events.push(...s.events)
    );
    assert.ok(events.some((e) => e.startsWith('chain-clank:-1:250')));
    assert.ok(
      events.includes('chain-dry:-1'),
      'the hook is still on its way back'
    );
    run(sim, [[INPUT_NONE, CHAIN_RETRACT_TICKS]]);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
  });

  void it('falls short of a ring beyond 200 px', () => {
    const level = lab({ rings: [{ id: 'r', x: 330, y: 481 }] });
    const sim = play(level, THROW);
    assert.equal(chainOf(sim), undefined);
  });
});

void describe('Gaol Chain · reeling (weight vs strength)', () => {
  void it('reels a Light crate in at 240 px/s; it stops at your feet', () => {
    const level = lab({ crates: [{ id: 'c', x: 260, y: 460, size: 40 }] });
    const sim = play(level, THROW);
    const c = chainOf(sim)!;
    assert.equal(c.target?.kind, 'crate');
    assert.ok(Math.abs(c.length - 146) < 0.01);
    const x0 = crate(sim).x;
    run(sim, [[INPUT_CHAIN, CHAIN_TAP_TICKS + 5]]);
    assert.ok(Math.abs(x0 - crate(sim).x - 20) < 0.01, '5 reel ticks = 20 px');
    run(sim, [[INPUT_CHAIN, 60]]);
    assert.ok(Math.abs(crate(sim).x - (114 + CHAIN_MIN_LENGTH)) < 0.01);
    assert.equal(sim.player.x, 100, 'you never moved');
  });

  void it("doesn't budge an iron crate with strength 1: braced it goes taut, unbraced you're hauled", () => {
    const iron = {
      id: 'c',
      x: 260,
      y: 460,
      size: 40,
      material: 'iron' as const,
    };
    const braced = play(
      lab({ crates: [iron], braces: [{ id: 'b', x: 80, y: 500, width: 60 }] }),
      [...THROW, ...reel(30)]
    );
    assert.equal(crate(braced).x, 260);
    assert.equal(braced.player.x, 100);
    assert.equal(chainOf(braced)?.tension, 'taut');
    const events: string[] = [];
    play(
      lab({ crates: [iron], braces: [{ id: 'b', x: 80, y: 500, width: 60 }] }),
      [...THROW, ...reel(30)],
      [],
      (s) => events.push(...s.events)
    );
    assert.deepEqual(
      events.filter((e) => e.startsWith('chain-heavy:')),
      ['chain-heavy:-1:crate:c'],
      'says "too heavy" once per reel'
    );
    const hauled = play(lab({ crates: [iron] }), [...THROW, ...reel(10)]);
    assert.equal(crate(hauled).x, 260);
    assert.ok(Math.abs(hauled.player.x - 140) < 0.01, 'hauled 40 px');
    // You can't shove iron either.
    const shove = play(lab({ crates: [iron] }), [[INPUT_RIGHT, 80]]);
    assert.equal(crate(shove).x, 260);
  });

  void it('moves an iron crate when two chains reel it together (strengths add)', () => {
    const level = lab({
      crates: [{ id: 'c', x: 260, y: 460, size: 40, material: 'iron' }],
      braces: [{ id: 'b', x: 80, y: 500, width: 60 }],
    });
    const echo = record(level, [...THROW, ...reel(40)]).run;
    const sim = play(level, [...THROW, ...reel(10)], [echo]);
    assert.ok(
      Math.abs(crate(sim).x - 220) < 0.01,
      '10 shared reel ticks = 40 px'
    );
  });

  void it('opposing reels cancel: one against one is a stalemate', () => {
    const level = lab({
      spawn: { x: 100, y: 462 },
      crates: [{ id: 'c', x: 200, y: 460, size: 40 }],
      braces: [
        { id: 'w', x: 80, y: 500, width: 60 },
        { id: 'e', x: 320, y: 500, width: 100 },
      ],
    });
    // The echo walks to the east brace, turns and reels west… toward itself.
    const echo = record(level, [
      [INPUT_NONE, 1],
      [INPUT_JUMP | INPUT_RIGHT, 30],
      [INPUT_RIGHT, 40],
      [INPUT_LEFT, 1],
      ...THROW,
      ...reel(60),
    ]);
    const ex = echo.sim.player.x + 14;
    assert.ok(ex > 320 && ex < 420, `echo braced at ${ex}`);
    assert.ok(crate(echo.sim).x > 200, 'alone, the echo pulls the crate east');
    const pulls = (steps: Steps): SimulationState =>
      play(level, [[INPUT_NONE, 100], ...steps], [echo.run]);
    const held = crate(pulls(THROW)).x;
    const tug = pulls([...THROW, ...reel(40)]);
    assert.equal(crate(tug).x, held, 'one against one: nothing moves');
    assert.equal(chainOf(tug)?.tension, 'taut');
  });
});

void describe('Gaol Chain · tension and the brake (daily 015)', () => {
  // Iron crate in the middle; pullers braced on the west, the brake holder
  // braced on the east with 60 px of slack (hooked at 600, stepped to 540).
  const level = lab({
    crates: [{ id: 'c', x: 400, y: 460, size: 40, material: 'iron' }],
    braces: [
      { id: 'w', x: 200, y: 500, width: 80 },
      { id: 'e', x: 520, y: 500, width: 40 },
    ],
  });
  const brake = {
    roleLabel: 'Brake',
    actions: [
      { kind: 'runTo' as const, x: 340 },
      { kind: 'jumpTo' as const, x: 520 },
      { kind: 'runTo' as const, x: 600 },
      { kind: 'face' as const, dir: -1 as const },
      { kind: 'chain' as const, action: 'fire' as const },
      { kind: 'runTo' as const, x: 540 },
    ],
  };
  const puller = (reelTicks: number) => [
    { kind: 'runTo' as const, x: 240 },
    { kind: 'waitUntil' as const, tick: 200 },
    { kind: 'chain' as const, action: 'fire' as const },
    { kind: 'chain' as const, action: 'reel' as const, ticks: reelTicks },
  ];

  void it('stops the crate where the brake bit, then lets go inside the red window', () => {
    const sol = solveLevelWithScript(level, {
      clones: [brake, { actions: puller(150) }],
      finalPlayer: [
        ...puller(40),
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 200 },
      ],
    });
    const sim = play(
      level,
      sol.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      sol.ghostRuns
    );
    // Brake: bit the east face (440) from hand ≈ 600 → L ≈ 160; stepped to
    // ≈ 540, so the face stops at (brake hand − L), ≈ 380.
    const brakeChain = chainOf(sim, 0)!;
    assert.equal(brakeChain.phase, 'attached', 'the brake held');
    const brakeHand = sim.ghosts[0]!.x + 14;
    const face = crate(sim).x + 40;
    assert.ok(
      Math.abs(face - (brakeHand - brakeChain.length)) < 0.01,
      `face ${face}`
    );
    assert.ok(face > 370 && face < 390, `face ${face}`);
    assert.equal(chainOwner(sim, sim.ghosts[0]!)?.status, 'out');
  });

  void it('goes red when out-pulled and snaps after 60 ticks', () => {
    const sol = solveLevelWithScript(level, {
      clones: [brake, { actions: puller(150) }],
      finalPlayer: [...puller(150), { kind: 'wait', ticks: 60 }],
    });
    const events: string[] = [];
    let redTicks = 0;
    const sim = play(
      level,
      sol.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      sol.ghostRuns,
      (s) => {
        events.push(...s.events);
        if (chainOf(s, 0)?.tension === 'over') redTicks += 1;
      }
    );
    assert.ok(
      events.some((e) => e.startsWith('chain-break:') && e.endsWith(':tension'))
    );
    assert.equal(redTicks, CHAIN_OVER_TICKS - 1);
    assert.ok(
      crate(sim).x + 40 < 380,
      'the crate slid past once the brake snapped'
    );
    let brokeAt = -1;
    let reforgedAt = -1;
    play(
      level,
      sol.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      sol.ghostRuns,
      (s) => {
        if (s.events.some((e) => e.startsWith('chain-break:')))
          brokeAt = s.tick;
        if (s.events.includes('chain-reforged:0')) reforgedAt = s.tick;
      }
    );
    assert.equal(
      reforgedAt - brokeAt,
      CHAIN_REFORGE_TICKS,
      'the brake reforges in 3 s'
    );
    assert.equal(chainOwner(sim, sim.ghosts[0]!)?.status, 'ready');
  });
});

void describe('Gaol Chain · tie-off', () => {
  const level = lab({
    crates: [{ id: 'c', x: 260, y: 460, size: 40 }],
    posts: [{ id: 'p', x: 114, y: 500 }],
  });

  void it('ties at a post: the chain is world-owned and holds the crate at L', () => {
    const sim = play(level, [...THROW, ...TAP]);
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'tied');
    assert.equal(c.tie?.id, 'p');
    assert.equal(chainOwner(sim, sim.player)?.status, 'tied');
    // Hop over and shove the crate east: it can't go past L from the post.
    run(sim, [
      [INPUT_RIGHT, 20],
      [INPUT_RIGHT | INPUT_JUMP, 30],
      [INPUT_LEFT, 40],
    ]);
    assert.ok(crate(sim).x <= 260.01, `crate at ${crate(sim).x}`);
    // One chain per actor: a tied chain is spent.
    const events: string[] = [];
    run(sim, TAP, (s) => events.push(...s.events));
    assert.ok(events.includes('chain-dry:-1'));
  });

  void it('outlives the echo that tied it; anyone at the knot unties it', () => {
    const lethal = lab({
      ...level,
      spikes: [{ id: 's', x: 700, y: 500, width: 80, orientation: 'up' }],
    });
    const echo = record(lethal, [
      ...THROW,
      ...TAP,
      [INPUT_NONE, 1],
      [INPUT_RIGHT | INPUT_JUMP, 160],
    ]).run;
    const sim = play(lethal, [[INPUT_NONE, 200]], [echo]);
    assert.equal(sim.ghosts[0]!.fate, 'petrified');
    assert.equal(chainOf(sim, 0)?.phase, 'tied', 'still tied');
    const events: string[] = [];
    run(sim, TAP, (s) => events.push(...s.events));
    assert.ok(events.includes('chain-untied:0:-1'));
    assert.equal(chainOf(sim, 0), undefined);
  });
});

void describe('Gaol Chain · cutting and towing', () => {
  void it('a cutting machine severs a chain crossing it; the owner reforges', () => {
    const level = lab({
      crates: [{ id: 'c', x: 260, y: 460, size: 40 }],
      posts: [{ id: 'p', x: 114, y: 500 }],
    });
    const sim = play(level, [...THROW, ...TAP]);
    const events: string[] = [];
    cutChainsIn(sim, { x: 180, y: 440, w: 20, h: 60 });
    events.push(...sim.events);
    assert.ok(
      events.some((e) => e.startsWith('chain-break:') && e.endsWith(':cut'))
    );
    assert.equal(chainOwner(sim, sim.player)?.status, 'broken');
  });

  void it('hooks an older echo as a moving anchor and is towed behind it', () => {
    const echo = record(lab(), [
      [INPUT_RIGHT, 30],
      [INPUT_NONE, 30],
      [INPUT_RIGHT, 60],
    ]).run;
    const sim = play(lab(), [[INPUT_NONE, 31], ...THROW], [echo]);
    const c = chainOf(sim)!;
    assert.equal(c.target?.kind, 'echo');
    run(sim, [[INPUT_NONE, 70]]);
    const g = sim.ghosts[0]!;
    assert.ok(sim.player.x > 250, `towed to ${sim.player.x}`);
    assert.ok(g.x - sim.player.x <= c.length + 0.5, 'held at L behind it');
  });
});

void describe('Gaol Chain · hang, swing and release', () => {
  // A high lip, a 240 px pit and a lower far floor; a ring 45° up-right of
  // the spawn hand (199 px).
  const level = lab({
    width: 1400,
    spawn: { x: 100, y: 262 },
    platforms: [
      { id: 'lip', x: 0, y: 300, width: 200, height: 240, style: 'stone' },
      { id: 'far', x: 440, y: 400, width: 960, height: 140, style: 'stone' },
    ],
    rings: [{ id: 'r', x: 255, y: 140 }],
  });

  void it('hauls you up to a ring and hangs you; unpumped, you settle within 1.5 s', () => {
    const sim = play(level, [...THROW_UP, ...reel(20)]);
    const o = chainOwner(sim, sim.player)!;
    assert.ok(o.swing, 'hanging');
    let still = -1;
    run(sim, [[INPUT_NONE, 200]], (s) => {
      if (still < 0 && chainOwner(s, s.player)?.swing?.still) still = s.tick;
    });
    const settledAfter =
      still - (THROW_UP[0]![1] + THROW_UP[1]![1] + CHAIN_TAP_TICKS + 21);
    assert.ok(
      still > 0 && settledAfter <= 150,
      `settled after ${settledAfter} ticks`
    );
    const hand = sim.player.x + 14;
    assert.ok(Math.abs(hand - 255) < 1, 'hangs straight under the ring');
    assert.equal(sim.status, 'running');
  });

  void it('pumps the swing (8° each, 60° cap) and a forward release carries you over the pit', () => {
    const maxSin: number[] = [];
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 15 },
        { kind: 'waitForChain', until: 'still' },
        { kind: 'pump', times: 9, dir: 1 },
        { kind: 'waitForSwing', dir: 1, angleDeg: 25 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 90 },
      ],
    });
    let peak = 0;
    let launched = false;
    const sim = play(
      level,
      sol.winningInputs.map((i) => [i, 1] as [InputBitmask, number]),
      [],
      (s) => {
        const sw = chainOwner(s, s.player)?.swing;
        if (sw) peak = Math.max(peak, Math.abs(sw.sin));
        if (s.events.some((e) => e.startsWith('swing-launch:-1:')))
          launched = true;
        maxSin.push(peak);
      }
    );
    assert.ok(launched);
    assert.ok(peak > 0.7, `amplitude ${peak}`);
    assert.ok(peak <= Math.sin(Math.PI / 3) + 0.01, 'capped at 60°');
    assert.equal(sim.status, 'running', 'landed, not fell');
    assert.equal(sim.player.groundId, 'far');
    assert.equal(heldChain(sim, sim.player), null);
  });

  void it('a hanging echo is a platform; settled, it counts as a grounded mount', () => {
    const vaultless = lab({ ...level, echoVault: false });
    const echo = record(vaultless, [
      ...THROW_UP,
      ...reel(20),
      [INPUT_NONE, 200],
    ]);
    assert.ok(chainOwner(echo.sim, echo.sim.player)?.swing?.still);
    // The runner lands on the hanging echo's head and can jump off it.
    const sim = createInitialSimulation(vaultless, [echo.run]);
    run(sim, [[INPUT_NONE, 260]]);
    const g = sim.ghosts[0]!;
    // Drop the runner onto the echo's head.
    sim.player.x = g.x;
    sim.player.y = g.y - 60;
    sim.player.vy = 0;
    run(sim, [[INPUT_NONE, 20]]);
    assert.equal(sim.player.rideIdx, 0);
    const y0 = sim.player.y;
    run(sim, [[INPUT_JUMP, 10]]);
    assert.ok(sim.player.y < y0 - 20, 'jumped off the still mount');
  });
});

void describe('Gaol Chain · tick mites', () => {
  const level = lab({
    posts: [{ id: 'p', x: 114, y: 500 }],
    mites: [{ id: 'm', x: 250, y: 500, dir: 1 }],
    switches: [],
  });

  void it('tethers a mite: it strains at L, then chews free after 6 s', () => {
    const events: string[] = [];
    let tiedAt = -1;
    const sim = play(level, [...THROW, ...TAP], [], (s) => {
      if (s.events.some((e) => e.startsWith('chain-tied:'))) tiedAt = s.tick;
    });
    const c = chainOf(sim)!;
    assert.equal(c.phase, 'tied');
    assert.equal(c.target?.kind, 'mite');
    run(sim, [[INPUT_NONE, 120]]);
    const m = sim.mites[0]!;
    const strainX = m.x;
    const d = Math.sqrt((m.x - 114) ** 2 + (m.y - 14 - 481) ** 2);
    assert.ok(d <= c.length + 0.01, 'within L of the knot');
    run(sim, [[INPUT_NONE, 60]]);
    assert.equal(sim.mites[0]!.x, strainX, 'straining in place');
    run(sim, [[INPUT_NONE, MITE_CHEW_TICKS]], (s) => events.push(...s.events));
    const freed = events.findIndex((e) => e === 'mite-chewed-free:m');
    assert.ok(freed >= 0);
    assert.equal(chainOf(sim), undefined);
    assert.ok(sim.mites[0]!.x > strainX, 'walks on');
    assert.ok(tiedAt > 0);
  });

  void it('a tethered mite holds a plate until it chews free', () => {
    // Where it strains, put a plate.
    const strainX = play(level, [...THROW, ...TAP, [INPUT_NONE, 120]]).mites[0]!
      .x;
    const plated = lab({
      ...level,
      switches: [
        {
          id: 'pl',
          x: strainX - 20,
          y: 500,
          width: 40,
          color: 'amber',
          label: '',
          wirePoints: [],
        },
      ],
    });
    let held = 0;
    const sim = play(plated, [...THROW, ...TAP, [INPUT_NONE, 300]], [], (s) => {
      if (s.activeSwitches.pl) held += 1;
    });
    assert.ok(held > 200, `held ${held} ticks`);
    run(sim, [[INPUT_NONE, 240]]);
    assert.equal(sim.activeSwitches.pl, false, 'free and gone');
  });

  void it('reels a mite in: it arrives stunned for 0.5 s at your feet', () => {
    const sim = play(level, [...THROW, ...reel(60)]);
    const m = sim.mites[0]!;
    assert.ok(Math.abs(m.x - 114) < 32, `mite at ${m.x}`);
    assert.equal(sim.status, 'running', 'not stung');
    const events: string[] = [];
    play(level, [...THROW, ...reel(60)], [], (s) => events.push(...s.events));
    assert.ok(events.includes('mite-stunned:m'));
  });
});

void describe('Gaol Chain · pulleys and counterweights (daily 016)', () => {
  // A weight on a track at x 560 (rest centre 360) over a pulley to a door
  // slab; you stand braced with your hand 45° below-left of it.
  const level = lab({
    spawn: { x: 425, y: 462 },
    braces: [{ id: 'b', x: 400, y: 500, width: 80 }],
    counterweights: [
      {
        id: 'w',
        x: 560,
        top: 200,
        bottom: 480,
        rest: 360,
        pulleys: [
          { x: 560, y: 120 },
          { x: 760, y: 120 },
        ],
        lifts: [{ id: 'door', x: 740, y: 300, width: 40, height: 200 }],
      },
    ],
  });
  const door = (s: SimulationState) =>
    chainPlatforms(s).find((p) => p.id === 'door')!;

  void it('reels the weight down its track to your hand height; the door rises 1:1', () => {
    const sim = play(level, [...THROW_UP]);
    const c = chainOf(sim)!;
    assert.equal(c.target?.kind, 'weight');
    assert.ok(Math.abs(c.length - Math.sqrt(2 * 121 * 121)) < 0.01);
    run(sim, reel(40));
    assert.equal(
      sim.chain!.weights.w!.y,
      480,
      'down to the track bottom (≈ hand 481)'
    );
    assert.equal(door(sim).y, 300 - 120);
    assert.equal(sim.player.x, 425, 'braced: never hauled');
    // Held: the door's pull is a stalemate, not red.
    run(sim, [[INPUT_NONE, 90]]);
    assert.equal(sim.chain!.weights.w!.y, 480);
    assert.notEqual(chainOf(sim)?.tension, 'over');
    // Let go: it rises back to rest at 240 px/s.
    run(sim, [...TAP, [INPUT_NONE, 30]]);
    assert.equal(sim.chain!.weights.w!.y, 360);
    assert.equal(door(sim).y, 300);
  });

  void it('stays set when tied off at a post; you walk away', () => {
    const tied = lab({ ...level, posts: [{ id: 'p', x: 439, y: 500 }] });
    const sim = play(tied, [
      ...THROW_UP,
      ...reel(40),
      ...TAP,
      [INPUT_LEFT, 60],
    ]);
    assert.equal(chainOf(sim)?.phase, 'tied');
    assert.ok(sim.player.x < 250);
    assert.equal(sim.chain!.weights.w!.y, 480);
  });

  void it('a lashed weight hangs Fixed until an arrow cuts the lashing', () => {
    const lashed = lab({
      ...level,
      quiver: { stun: 2, resonance: 0 },
      counterweights: [
        {
          ...level.counterweights![0]!,
          lash: {
            y: 250,
            rope: [
              { x: 560, y: 250 },
              { x: 560, y: 480 },
            ],
          },
        },
      ],
    });
    const events: string[] = [];
    const sim = play(
      lashed,
      [
        [INPUT_FIRE, 16],
        [INPUT_NONE, 1],
        [INPUT_NONE, 80],
      ],
      [],
      (s) => events.push(...s.events)
    );
    assert.ok(events.includes('lash-cut:w'));
    assert.equal(sim.chain!.weights.w!.y, 360, 'dropped to rest');
  });
});

void describe('Gaol Chain · electricity (daily 018)', () => {
  const gate = {
    id: 'g',
    x: 700,
    y: 300,
    width: 40,
    height: 200,
    style: 'bridge' as const,
    controlledBySwitchId: 'gx',
    behavior: 'retract' as const,
  };

  void it('a chain from a live arc node tied at a socket powers it', () => {
    const level = lab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        gate,
      ],
      arcNodes: [{ id: 'n', x: 255, y: 340 }],
      sockets: [{ id: 's', x: 114, y: 481, targets: ['gx'] }],
    });
    const sim = play(level, [...THROW_UP, ...TAP]);
    assert.equal(chainOf(sim)?.phase, 'tied');
    assert.equal(chainOf(sim)?.tie?.kind, 'socket');
    assert.equal(sim.activeSwitches.s, true);
    assert.equal(sim.activeSwitches.gx, true);
    run(sim, [[INPUT_RIGHT, 200]]);
    assert.ok(sim.player.x > 740, 'walked through the open gate');
  });

  void it('a live arc node is lethal to touch', () => {
    const level = lab({ arcNodes: [{ id: 'n', x: 300, y: 481 }] });
    const sim = play(level, [[INPUT_RIGHT, 60]]);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'arc');
  });

  void it('a cannon bolt crossing a socket chain charges it for 2 s; circuits AND their sockets', () => {
    const level = lab({
      posts: [{ id: 'p', x: 255, y: 340, bracket: true }],
      sockets: [
        { id: 's', x: 114, y: 481, targets: ['gx'] },
        { id: 's2', x: 900, y: 481, targets: ['gx'] },
      ],
      arcNodes: [{ id: 'n', x: 900, y: 300 }],
      cannons: [
        { id: 'k', x: 900, y: 400, dir: -1, periodTicks: 600, offsetTicks: 30 },
      ],
    });
    const on: number[] = [];
    const sim = play(
      level,
      [...THROW_UP, ...TAP, [INPUT_NONE, 400]],
      [],
      (s) => {
        if (s.activeSwitches.s) on.push(s.tick);
      }
    );
    // The chain runs (114, 481)–(255, 340): it crosses y 400 at x 195.
    // The bolt leaves x 900 at tick 30 at 4 px/tick.
    assert.equal(on.length, 120, 'charged for 2 s');
    assert.ok(Math.abs(on[0]! - (30 + (900 - 195) / 4)) <= 1, `on at ${on[0]}`);
    assert.equal(sim.activeSwitches.gx, false, 's2 was never powered');
    assert.equal(sim.chain!.bolts.length, 0, 'the bolt flew on and out');
  });

  void it('a cannon bolt kills the runner and shoots echoes', () => {
    const level = lab({
      cannons: [{ id: 'k', x: 900, y: 481, dir: -1, periodTicks: 600 }],
    });
    const sim = play(level, [[INPUT_NONE, 300]]);
    assert.equal(sim.failCause, 'bolt');
  });
});

void describe('Gaol Chain · echoes replay their own chains', () => {
  const level = lab({
    width: 1400,
    spawn: { x: 100, y: 262 },
    platforms: [
      { id: 'lip', x: 0, y: 300, width: 200, height: 240, style: 'stone' },
      { id: 'far', x: 440, y: 400, width: 960, height: 140, style: 'stone' },
    ],
    rings: [{ id: 'r', x: 255, y: 140 }],
    crates: [{ id: 'c', x: 900, y: 360, size: 40 }],
  });
  // Swing over the pit (pumps and a timed release), then reel a crate in.
  const steps: Steps = solveLevelWithScript(level, {
    clones: [],
    finalPlayer: [
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 15 },
      { kind: 'pump', times: 7, dir: 1 },
      { kind: 'waitForSwing', dir: 1, angleDeg: 25 },
      { kind: 'chain', action: 'release' },
      { kind: 'wait', ticks: 50 },
      { kind: 'runTo', x: 780 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 40 },
    ],
  }).winningInputs.map((i) => [i, 1] as [InputBitmask, number]);

  void it('records a chain run and replays it as an echo, position for position', () => {
    const trail: Array<[number, number]> = [];
    const crates: number[] = [];
    const rec = play(level, steps, [], (s) => {
      trail.push([s.player.x, s.player.y]);
      crates.push(s.crates[0]!.x);
    });
    assert.equal(rec.status, 'running');
    assert.ok(crates[crates.length - 1]! < 900, 'it reeled the crate');
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const replay = play(
      level,
      [[INPUT_NONE, steps.reduce((n, [, t]) => n + t, 0)]],
      [ghost]
    );
    assert.equal(replay.status, 'running');
    // Same positions, tick for tick.
    const again = createInitialSimulation(level, [ghost]);
    for (let i = 0; i < trail.length; i += 1) {
      stepSimulation(again, INPUT_NONE);
      const g = again.ghosts[0]!;
      assert.equal(g.x, trail[i]![0], `x at tick ${i}`);
      assert.equal(g.y, trail[i]![1], `y at tick ${i}`);
      assert.equal(again.crates[0]!.x, crates[i], `crate at tick ${i}`);
    }
    assert.ok(chainEnds(again, chainOf(again, 0)!));
  });
});

void describe('Foundry machines · carts, belts and crushers (daily 020)', () => {
  // A cart (160 px deck, top 460) between two docks over a pit.
  const cart: MoverDef = {
    id: 'm',
    width: 160,
    height: 20,
    mode: 'pingpong',
    path: [
      { x: 280, y: 470 },
      { x: 600, y: 470 },
    ],
    speed: 160,
    pauseTicks: 60,
    startTick: 30,
    carriesCrates: true,
  };
  const docks = [
    { id: 'a', x: 0, y: 460, width: 200, height: 80, style: 'stone' as const },
    {
      id: 'b',
      x: 680,
      y: 460,
      width: 280,
      height: 80,
      style: 'stone' as const,
    },
  ];

  void it('pauses at each end and starts late; plain movers are unchanged', () => {
    // Sits at its start until 30, pauses 60, travels 320 px in 120 ticks.
    assert.equal(moverCenter(cart, 0).x, 280);
    assert.equal(moverCenter(cart, 89).x, 280);
    assert.ok(Math.abs(moverCenter(cart, 150).x - 440) < 1e-9);
    assert.equal(moverCenter(cart, 210).x, 600);
    assert.equal(moverCenter(cart, 269).x, 600);
    assert.ok(moverCenter(cart, 300).x < 600);
    const plain: MoverDef = { ...cart };
    delete plain.pauseTicks;
    delete plain.startTick;
    const d = (160 * 77) / 60;
    assert.ok(Math.abs(moverCenter(plain, 77).x - (280 + d)) < 1e-9);
  });

  void it('carries a crate on its deck (and whoever rides the crate)', () => {
    const level = lab({
      platforms: docks,
      spawn: { x: 230, y: 382 },
      movers: [cart],
      crates: [{ id: 'k', x: 300, y: 420, size: 40 }],
    });
    const sim = play(level, [[INPUT_NONE, 220]]);
    assert.ok(
      Math.abs(crate(sim, 'k').x - 620) < 0.01,
      `crate ${crate(sim, 'k').x}`
    );
    assert.ok(Math.abs(sim.player.x - 550) < 0.01, `rider ${sim.player.x}`);
  });

  void it('a belt carries whoever stands on it and crates, until a wall', () => {
    const level = lab({
      conveyors: [{ id: 'cv', x: 0, y: 500, width: 600, speed: 60 }],
      crates: [{ id: 'k', x: 300, y: 460, size: 40 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'wall', x: 400, y: 300, width: 40, height: 200, style: 'stone' },
      ],
    });
    const sim = play(level, [[INPUT_NONE, 40]]);
    assert.ok(Math.abs(sim.player.x - 140) < 1.5, `rider ${sim.player.x}`);
    assert.equal(crate(sim, 'k').x, 340);
    run(sim, [[INPUT_NONE, 60]]);
    assert.equal(crate(sim, 'k').x, 360, 'stopped at the wall');
  });

  void it('a chain holding a crate on a belt goes red at once and snaps after 60 ticks', () => {
    const level = lab({
      conveyors: [{ id: 'cv', x: 200, y: 500, width: 400, speed: 60 }],
      crates: [{ id: 'k', x: 240, y: 460, size: 40 }],
      braces: [{ id: 'b', x: 80, y: 500, width: 60 }],
    });
    let red = 0;
    const events: string[] = [];
    play(level, [...THROW, [INPUT_NONE, 120]], [], (s) => {
      if (chainOf(s)?.tension === 'over') red += 1;
      events.push(...s.events);
    });
    assert.equal(red, CHAIN_OVER_TICKS - 1);
    assert.ok(
      events.some((e) => e.startsWith('chain-break:') && e.endsWith(':tension'))
    );
  });

  void it('a tied crate on a departing cart is held; it drops once the deck slides out', () => {
    // Crate near the cart's east end; tied from a post on dock b; the cart
    // leaves west (its second leg) and the crate falls into the pit gap.
    const tied = lab({
      platforms: [
        ...docks,
        { id: 'slot', x: 480, y: 520, width: 200, height: 20, style: 'stone' },
      ],
      spawn: { x: 686, y: 422 },
      posts: [{ id: 'p', x: 700, y: 460 }],
      movers: [{ ...cart, startTick: -150 }],
      crates: [{ id: 'k', x: 630, y: 420, size: 40 }],
    });
    const sim = createInitialSimulation(tied, []);
    // Face west, throw at the crate, tie.
    run(sim, [[INPUT_LEFT, 1], ...THROW, ...TAP]);
    assert.equal(chainOf(sim)?.phase, 'tied');
    let red = 0;
    run(sim, [[INPUT_NONE, 120]], (s) => {
      if (chainOf(s)?.tension === 'over') red += 1;
    });
    assert.ok(red > 0 && red < CHAIN_OVER_TICKS, `red ${red}`);
    assert.equal(chainOf(sim)?.phase, 'tied', 'it held');
    assert.ok(crate(sim, 'k').y + 40 > 470, 'dropped off the deck');
  });

  void it('a crusher kills, flattens wooden crates and cuts chains; iron jams it', () => {
    const crusher = {
      id: 'x',
      x: 300,
      topY: 380,
      bottomY: 500,
      periodTicks: 200,
      firstSlamTick: 60,
    };
    const dead = play(lab({ crushers: [crusher] }), [
      [INPUT_RIGHT, 50],
      [INPUT_NONE, 40],
    ]);
    assert.equal(dead.failCause, 'crusher');
    const flat = play(
      lab({
        crushers: [crusher],
        crates: [{ id: 'w', x: 300, y: 460, size: 40 }],
      }),
      [[INPUT_NONE, 70]]
    );
    assert.ok(crate(flat, 'w').y > 540, 'flattened');
    const jam = play(
      lab({
        crushers: [crusher],
        crates: [{ id: 'i', x: 300, y: 460, size: 40, material: 'iron' }],
      }),
      [[INPUT_NONE, 70]]
    );
    assert.equal(crate(jam, 'i').y, 460, 'iron jams it');
    // A tied chain through the column is cut.
    const cut = play(
      lab({
        crushers: [{ ...crusher, x: 200 }],
        posts: [{ id: 'p', x: 114, y: 500 }],
        crates: [{ id: 'c', x: 260, y: 460, size: 40 }],
      }),
      [...THROW, ...TAP, [INPUT_NONE, 60]]
    );
    assert.equal(chainOf(cut), undefined);
    assert.equal(chainOwner(cut, cut.player)?.status, 'broken');
  });
});

void describe('Foundry hooks · switch belts, weigh belts, drop-hammers, the forged chain (stages 37 and 40)', () => {
  void it('a switch-driven belt runs forward while its plate is held and back while it isn’t', () => {
    const level = lab({
      switches: [
        {
          id: 'p',
          x: 80,
          y: 500,
          width: 70,
          color: 'amber',
          label: 'P',
          wirePoints: [],
        },
      ],
      conveyors: [
        { id: 'cv', x: 300, y: 500, width: 400, speed: 60, switchId: 'p' },
      ],
      crates: [{ id: 'k', x: 450, y: 460, size: 40 }],
    });
    // You spawn on the plate: the belt carries the crate east at 1 px a tick.
    const sim = play(level, [[INPUT_NONE, 41]]);
    assert.ok(
      Math.abs(crate(sim, 'k').x - 490) < 1.5,
      `east ${crate(sim, 'k').x}`
    );
    // Walk off it (stop short of the belt): the belt runs back west.
    run(sim, [[INPUT_RIGHT, 20]]);
    const x0 = crate(sim, 'k').x;
    run(sim, [[INPUT_NONE, 40]]);
    assert.ok(
      Math.abs(crate(sim, 'k').x - (x0 - 40)) < 1.5,
      `west ${crate(sim, 'k').x}`
    );
  });

  void it('a weigh belt slides under a tied crate: the chain never strains (other belts still snap it)', () => {
    const tied = (slip: boolean) =>
      lab({
        conveyors: [{ id: 'cv', x: 200, y: 500, width: 400, speed: 60, slip }],
        crates: [{ id: 'k', x: 240, y: 460, size: 40 }],
        posts: [{ id: 'p', x: 114, y: 500 }],
      });
    let red = 0;
    const events: string[] = [];
    const sim = play(
      tied(true),
      [...THROW, ...TAP, [INPUT_NONE, 300]],
      [],
      (s) => {
        if (chainOf(s)?.tension === 'over') red += 1;
        events.push(...s.events);
      }
    );
    assert.equal(red, 0, 'never red');
    assert.equal(chainOf(sim)?.phase, 'tied');
    assert.ok(crate(sim, 'k').x < 262, `held at L: ${crate(sim, 'k').x}`);
    assert.ok(!events.some((e) => e.startsWith('chain-break:')));
    // Daily 020's belts (no slip) still out-pull a tied chain.
    const snapped: string[] = [];
    play(tied(false), [...THROW, ...TAP, [INPUT_NONE, 120]], [], (s) =>
      snapped.push(...s.events)
    );
    assert.ok(
      snapped.some(
        (e) => e.startsWith('chain-break:') && e.endsWith(':tension')
      )
    );
  });

  void it('a drop-hammer strikes once per lever change (telegraph, then slam); a change mid-stroke queues one more', () => {
    const hammer = {
      id: 'h',
      x: 600,
      width: 80,
      topY: 300,
      bottomY: 500,
      periodTicks: 240,
      firstSlamTick: 0,
      triggerSwitchId: 'lv',
    };
    const level = lab({
      levers: [{ id: 'lv', x: 300, y: 500, state: 'right' }],
      crushers: [hammer],
      crates: [
        { id: 'a', x: 620, y: 460, size: 40 },
        { id: 'b', x: 760, y: 460, size: 40 },
      ],
    });
    const slams: number[] = [];
    let glowed = false;
    const onTick = (s: SimulationState) => {
      for (const e of s.events) if (e === 'crusher-slam:h') slams.push(s.tick);
      if (crusherTelegraph(hammer, s.tick, s.crusherStrokes?.h)) glowed = true;
    };
    // Idle: its cycle is ignored.
    const sim = play(level, [[INPUT_NONE, 300]], [], onTick);
    assert.deepEqual(slams, []);
    assert.equal(glowed, false);
    // Walk east through the lever: one stroke, 30 ticks of glow first.
    run(
      sim,
      [
        [INPUT_RIGHT, 60],
        [INPUT_NONE, 40],
      ],
      onTick
    );
    assert.equal(slams.length, 1);
    assert.ok(glowed, 'it glowed first');
    assert.ok(crate(sim, 'a').y > 540, 'flattened in its column');
    assert.equal(crate(sim, 'b').y, 460, 'outside it, untouched');
    // Back west through it and east again within one stroke: two more.
    run(
      sim,
      [
        [INPUT_LEFT, 40],
        [INPUT_RIGHT, 50],
        [INPUT_NONE, 150],
      ],
      onTick
    );
    assert.equal(slams.length, 3);
    assert.ok(slams[2]! - slams[1]! >= 60, 'the queued one waits its turn');
  });

  void it('a forged key appears when its crusher flattens its crate; a fromKey chain works only once it’s held', () => {
    const level = lab({
      chain: { tier: 1, fromKey: true },
      crates: [{ id: 'c', x: 200, y: 460, size: 40 }],
      crushers: [
        {
          id: 'h',
          x: 190,
          width: 60,
          topY: 400,
          bottomY: 500,
          periodTicks: 2000,
          firstSlamTick: 20,
        },
      ],
      key: {
        id: 'gaol-chain',
        x: 300,
        y: 480,
        forgedBy: { crateId: 'c', crusherId: 'h' },
      },
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, [INPUT_NONE, 40]], [], (s) =>
      events.push(...s.events)
    );
    assert.ok(
      !events.some((e) => e.startsWith('chain-fired:-1:')),
      'no chain before the key'
    );
    assert.ok(events.includes('key-forged:gaol-chain'));
    assert.deepEqual(sim.keyPosition, { x: 300, y: 480 });
    run(sim, [[INPUT_RIGHT, 50]], (s) => events.push(...s.events));
    assert.ok(sim.keyCollected);
    run(sim, THROW, (s) => events.push(...s.events));
    assert.ok(
      events.some((e) => e.startsWith('chain-fired:-1:')),
      'the chain works once held'
    );
    // Without its forge the key never appears.
    const unforged = play(lab({ ...level, crushers: [] }), [[INPUT_RIGHT, 80]]);
    assert.equal(unforged.keyPosition, null);
    assert.equal(unforged.keyCollected, false);
  });
});
