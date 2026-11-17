import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { CHAIN_TAP_TICKS } from '../shared/chain';
import { STAGE_049, STAGE_049_SOLUTION } from '../shared/chambers/stage049';
import {
  BLAST_STUN_TICKS,
  BOMB_FUSE_TICKS,
  HOT_HEAT_TICKS,
  HOT_TICKS,
  bombFuse,
  breakablePlatforms,
  chainHotTicks,
  wallBroken,
} from '../shared/fire';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** A bare chamber: floor at y 500, you on it (hand 114, 481), Chain I. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'fire-lab',
  dayLabel: 'Lab',
  title: 'Fire Lab',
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

/**
 * A level chain from your hand to ring R (300, 481) runs through brazier Z
 * (x 150–190) and across drawbridge D's rope (from its top at (260, 391)
 * down to (240, 520)). Post Q's knot is 18 px behind you.
 */
const ropeLab = (patch: Partial<LevelDef> = {}): LevelDef =>
  lab({
    rings: [{ id: 'r', x: 300, y: 481 }],
    posts: [{ id: 'q', x: 96, y: 500 }],
    braziers: [{ id: 'z', x: 150, y: 461, w: 40, h: 40 }],
    drawbridges: [
      {
        id: 'd',
        hingeX: 260,
        y: 500,
        length: 120,
        side: 1,
        anchor: { x: 240, y: 520 },
      },
    ],
    ...patch,
  });

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  events: string[] = []
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      events.push(...sim.events);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  events: string[] = []
): SimulationState =>
  run(createInitialSimulation(level, ghosts), steps, events);

const THROW: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
];
const TAP: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 1],
];

const chainOf = (sim: SimulationState, owner = -1) =>
  sim.chain?.chains.find((c) => c.owner === owner && c.phase !== 'retract');

void describe('Fire · hot chains', () => {
  void it('a tied chain in a flame turns hot after 60 ticks and burns a rope', () => {
    const events: string[] = [];
    const sim = play(ropeLab(), [...THROW, ...TAP], [], events);
    const c = chainOf(sim);
    assert.equal(c?.phase, 'tied');
    assert.equal(sim.drawbridges.d?.phase, 'up');
    run(sim, [[INPUT_NONE, HOT_HEAT_TICKS]], events);
    assert.ok(events.some((e) => e === `chain-hot:${c!.id}`));
    assert.equal(chainOf(sim)?.phase, 'tied', 'a tied chain stays');
    assert.equal(chainHotTicks(sim, c!.id), HOT_TICKS);
    assert.ok(events.includes('rope-cut:d'));
    assert.notEqual(sim.drawbridges.d?.phase, 'up');
  });

  void it('a held chain is dropped the moment it turns hot', () => {
    const events: string[] = [];
    const sim = play(ropeLab(), [...THROW, [INPUT_NONE, 80]], [], events);
    assert.ok(events.some((e) => e.startsWith('chain-hot:')));
    assert.ok(events.includes('chain-released:-1'));
    assert.equal(chainOf(sim), undefined);
    assert.equal(sim.drawbridges.d?.phase, 'up', 'it burnt nothing');
  });

  void it('a brazier on a bellows plate is cold while the plate is up', () => {
    const level = ropeLab({
      braziers: [{ id: 'z', x: 150, y: 461, w: 40, h: 40, switchId: 'p' }],
      switches: [
        {
          id: 'p',
          x: 20,
          y: 500,
          width: 30,
          color: 'amber',
          label: 'Bellows',
          wirePoints: [],
        },
      ],
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TAP, [INPUT_NONE, 150]], [], events);
    assert.ok(!events.some((e) => e.startsWith('chain-hot:')));
    assert.equal(sim.drawbridges.d?.phase, 'up');
  });

  void it('stays hot 240 ticks after the flame goes out', () => {
    // Echo 1 treads the bellows (x 20–50) for a while, then walks off.
    const level = ropeLab({
      braziers: [{ id: 'z', x: 150, y: 461, w: 40, h: 40, switchId: 'p' }],
      switches: [
        {
          id: 'p',
          x: 20,
          y: 500,
          width: 30,
          color: 'amber',
          label: 'Bellows',
          wirePoints: [],
        },
      ],
    });
    const echo = play(level, [
      [INPUT_LEFT, 18],
      [INPUT_NONE, 120],
      [INPUT_RIGHT, 40],
    ]);
    const ghost = buildGhostRunFromState(echo, '[BOT] Lab', 1);
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TAP], [ghost], events);
    const id = chainOf(sim)!.id;
    run(sim, [[INPUT_NONE, 100]], events);
    assert.equal(chainHotTicks(sim, id), HOT_TICKS, 'hot while lit');
    // The echo steps off the bellows: the flame goes out, the chain cools.
    let off = -1;
    let cooled = -1;
    for (let t = 0; t < 400 && cooled < 0; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('switch-off:p')) off = sim.tick;
      if (sim.events.includes(`chain-cooled:${id}`)) cooled = sim.tick;
    }
    assert.ok(off > 0 && cooled > 0);
    // Its last tick in a lit flame was the one before the plate let go.
    assert.equal(cooled - (off - 1), HOT_TICKS, 'hot 240 ticks after');
    assert.equal(chainHotTicks(sim, id), 0);
    assert.equal(chainOf(sim)?.phase, 'tied', 'and stays tied');
  });

  void it('burns a hanging crate’s rope', () => {
    const level = lab({
      rings: [{ id: 'r', x: 300, y: 481 }],
      posts: [{ id: 'q', x: 96, y: 500 }],
      braziers: [{ id: 'z', x: 150, y: 461, w: 40, h: 40 }],
      crates: [
        { id: 'c', x: 220, y: 484, size: 16, hangFrom: { x: 228, y: 300 } },
      ],
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TAP, [INPUT_NONE, 70]], [], events);
    assert.ok(events.includes('crate-cut:c'));
    assert.equal(sim.crates.find((c) => c.id === 'c')?.hung, false);
  });

  void it('never hurts anyone standing in the flame', () => {
    const sim = play(
      lab({ braziers: [{ id: 'z', x: 90, y: 440, w: 60, h: 60 }] }),
      [[INPUT_NONE, 200]]
    );
    assert.equal(sim.status, 'running');
  });
});

void describe('Fire · clock-bombs and breakable walls', () => {
  /**
   * Bomb B (x 300–340) drops into a lit brazier (a flame lights a barrel on
   * the move); walls 70 and 100 px from where it lands.
   */
  const bombLab = (patch: Partial<LevelDef> = {}): LevelDef =>
    lab({
      braziers: [{ id: 'z', x: 300, y: 460, w: 40, h: 40 }],
      bombs: [{ id: 'b', x: 300, y: 440 }],
      breakables: [
        { id: 'near', x: 390, y: 420, w: 20, h: 80 },
        { id: 'far', x: 420, y: 420, w: 20, h: 80 },
      ],
      ...patch,
    });

  void it('lights in a flame, blows 180 ticks later and breaks walls in reach', () => {
    const events: string[] = [];
    const sim = play(bombLab(), [[INPUT_NONE, 1]], [], events);
    assert.ok(events.includes('bomb-lit:b'));
    assert.equal(bombFuse(sim, 'b'), BOMB_FUSE_TICKS);
    assert.ok(breakablePlatforms(sim).some((p) => p.id === 'breakable-near'));
    // Lit on tick 1, it blows on tick 181.
    run(sim, [[INPUT_NONE, BOMB_FUSE_TICKS - 1]], events);
    assert.ok(!events.some((e) => e.startsWith('bomb-blast:')));
    run(sim, [[INPUT_NONE, 1]], events);
    assert.ok(events.includes('bomb-blast:b:320:480'));
    assert.equal(wallBroken(sim, 'near'), true);
    assert.equal(wallBroken(sim, 'far'), false, '100 px off: out of reach');
    assert.equal(
      sim.crates.some((c) => c.id === 'b'),
      false,
      'the barrel is gone'
    );
    const ids = breakablePlatforms(sim).map((p) => p.id);
    assert.deepEqual(ids, ['breakable-far']);
    assert.equal(sim.status, 'running', 'you were far away');
  });

  void it('kills you inside the radius, and shoots an echo there', () => {
    const near = bombLab({ spawn: { x: 240, y: 462 } });
    const died = play(near, [[INPUT_NONE, BOMB_FUSE_TICKS + 5]]);
    assert.equal(died.status, 'failed');
    assert.equal(died.failCause, 'blast');

    const echo = play(near, [[INPUT_NONE, 10]]);
    const ghost = buildGhostRunFromState(echo, '[BOT] Lab', 1);
    const events: string[] = [];
    const sim = play(
      near,
      [
        [INPUT_LEFT, 40],
        [INPUT_NONE, BOMB_FUSE_TICKS],
      ],
      [ghost],
      events
    );
    assert.equal(sim.status, 'running');
    assert.ok(events.includes('clone-shot:0:blast-b'));
    assert.equal(sim.ghosts[0]?.alive, false);
  });

  void it('isn’t lit sitting in a flame that comes on, only on the move', () => {
    // The flame burns only while you stand on the bellows at x 60–100.
    const level = lab({
      spawn: { x: 200, y: 462 },
      switches: [
        {
          id: 'p',
          x: 60,
          y: 500,
          width: 40,
          color: 'amber',
          label: 'Bellows',
          wirePoints: [],
          bellows: true,
        },
      ],
      braziers: [{ id: 'z', x: 300, y: 460, w: 40, h: 40, switchId: 'p' }],
      bombs: [{ id: 'b', x: 300, y: 460 }],
    });
    const events: string[] = [];
    const sim = play(
      level,
      [
        [INPUT_LEFT, 30],
        [INPUT_NONE, 30],
      ],
      [],
      events
    );
    assert.equal(sim.activeSwitches.p, true, 'the flame is up');
    assert.equal(bombFuse(sim, 'b'), null, 'the parked barrel didn’t catch');
  });

  void it('is lit by being reeled through a flame', () => {
    const level = lab({
      bombs: [{ id: 'b', x: 270, y: 460 }],
      braziers: [{ id: 'z', x: 200, y: 460, w: 30, h: 40 }],
    });
    const events: string[] = [];
    const sim = play(level, THROW, [], events);
    assert.equal(chainOf(sim)?.target?.kind, 'crate');
    assert.equal(bombFuse(sim, 'b'), null);
    run(sim, [[INPUT_CHAIN, CHAIN_TAP_TICKS + 20]], events);
    assert.ok(events.includes('bomb-lit:b'));
  });

  void it('is lit by a cannon bolt', () => {
    const level = lab({
      bombs: [{ id: 'b', x: 300, y: 460 }],
      cannons: [
        { id: 'k', x: 600, y: 480, dir: -1, periodTicks: 1000, offsetTicks: 1 },
      ],
    });
    const events: string[] = [];
    play(level, [[INPUT_NONE, 120]], [], events);
    assert.ok(events.some((e) => e.startsWith('bolt-snap:')));
    assert.ok(events.includes('bomb-lit:b'));
  });

  void it('destroys tick mites and stuns sentinels in the blast', () => {
    // The mite paces a pen beside the barrel (a wall at x 220–230).
    const level = bombLab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'pen', x: 220, y: 440, width: 10, height: 60, style: 'stone' },
      ],
      mites: [{ id: 'm', x: 260, y: 500, dir: -1 }],
      sentinels: [
        {
          id: 's',
          x: 380,
          y: 470,
          minX: 360,
          maxX: 400,
          speed: 0,
          radius: 18,
        },
      ],
    });
    const events: string[] = [];
    const sim = play(level, [[INPUT_NONE, BOMB_FUSE_TICKS + 2]], [], events);
    assert.ok(events.includes('mite-destroyed:m'));
    assert.equal(sim.mites.length, 0);
    const sen = sim.sentinels.find((s) => s.id === 's');
    assert.ok((sen?.stunTicks ?? 0) > BLAST_STUN_TICKS - 5);
  });
});

void describe('Fire · bellows pedals and barrels on chains', () => {
  const pedal = {
    id: 'p',
    x: 300,
    y: 500,
    width: 40,
    color: 'amber' as const,
    label: 'Bellows',
    wirePoints: [],
    bellows: true,
  };

  void it('a barrel resting on a bellows pedal doesn’t work it', () => {
    const level = lab({
      switches: [pedal],
      bombs: [{ id: 'b', x: 300, y: 460 }],
    });
    const sim = play(level, [[INPUT_NONE, 5]]);
    assert.equal(sim.activeSwitches.p, false);
    // An ordinary plate takes it as one body.
    const plain = play(
      lab({
        switches: [{ ...pedal, bellows: false }],
        bombs: [{ id: 'b', x: 300, y: 460 }],
      }),
      [[INPUT_NONE, 5]]
    );
    assert.equal(plain.activeSwitches.p, true);
  });

  void it('works only while someone stands on it, not jumping past', () => {
    const level = lab({ switches: [{ ...pedal, x: 90 }] });
    const sim = play(level, [[INPUT_NONE, 2]]);
    assert.equal(sim.activeSwitches.p, true, 'standing on it');
    let airborneOn = false;
    run(sim, [[INPUT_JUMP, 1]]);
    for (let i = 0; i < 3; i += 1) {
      stepSimulation(sim, INPUT_JUMP);
      if (!sim.player.onGround && sim.activeSwitches.p) airborneOn = true;
    }
    assert.equal(airborneOn, false, 'lifting off lets it go');
  });

  void it('standing on the crate you hold doesn’t lift you with it', () => {
    // Hook the barrel, then stand on top of it holding a chain shorter than
    // hand-to-hook (as after dragging it up behind you). Pulling it toward
    // your hand would lift you, and you'd ride it up to the ceiling.
    const level = lab({ bombs: [{ id: 'b', x: 160, y: 460 }] });
    const sim = play(level, [
      [INPUT_CHAIN, 1],
      [INPUT_NONE, 10],
    ]);
    const c = chainOf(sim)!;
    assert.equal(c.target?.kind, 'crate');
    sim.player.x = 170;
    sim.player.y = 460 - 38;
    sim.player.onGround = true;
    c.length = 30;
    run(sim, [[INPUT_NONE, 90]]);
    const crate = sim.crates.find((x) => x.id === 'b')!;
    assert.equal(crate.y, 460, 'the barrel stays on the floor');
    assert.equal(sim.player.y + 38, 460, 'and you on it');
    assert.equal(chainOf(sim)?.phase, 'attached');
  });
});

void describe('Fire · stage 49', () => {
  void it('clears with its scripted solution, and every echo is needed', () => {
    const sol = solveLevelWithScript(STAGE_049, STAGE_049_SOLUTION);
    assert.equal(sol.escaped, true);
    assert.equal(
      verifyRun(STAGE_049, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_049, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });
});
