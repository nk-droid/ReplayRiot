import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type CommunityGhost,
  type GhostRun,
} from '../shared/api';
import { DAILY_062, DAILY_062_SOLUTION } from '../shared/chambers/daily062';
import {
  RELAY_BOT_NAME,
  buildBotRelayGhost,
  pickRelayGhost,
} from '../shared/daily';
import type { CrateDef, LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  ghostDoesUsefulWork,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-062 · Relay of Strangers places no gold or other secret. These
 * checks pin the relay day: the bot relay's run, a solvable remainder for
 * each job a relay can take (P1, the rope, P2, P1 late, a step on P1), the
 * relay guard (P1 lit before 20 s), the two-arrow budget, and the ways
 * around it that stay closed (walking or hopping past the bat, hooking it,
 * jumping the pit, climbing over G1 or the tunnel).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const STRUCK = 'Struck by a chime bat!';

const run = (
  level: LevelDef,
  part: Part
): { sim: SimulationState; at: Record<string, number>; verified: boolean } => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified };
};

/** The chamber with you standing at centre x on the y 420 floors. */
const standAt = (level: LevelDef, x: number, y = 382): LevelDef => ({
  ...level,
  spawn: { x: x - 14, y },
});

const withPlatforms = (
  level: LevelDef,
  edit: (p: PlatformDef) => PlatformDef | null
): LevelDef => ({
  ...level,
  platforms: level.platforms.flatMap((p) => {
    const q = edit(p);
    return q ? [q] : [];
  }),
});

const withCrate = (level: LevelDef, crate: CrateDef): LevelDef => ({
  ...level,
  crates: [crate],
});

/** The doc's bat: a plain sine flyer a hook can catch. */
const docBat = (level: LevelDef): LevelDef => ({
  ...level,
  bats: (level.bats ?? []).map(({ swoop: _s, hookProof: _h, ...b }) => b),
});

const noSill = (level: LevelDef): LevelDef =>
  withPlatforms(level, (p) => (p.id === 'rs-sill' ? null : p));

/** A relay ghost recorded alone, as `ghostDoesUsefulWork` replays it. */
const recordRelay = (actions: WaypointAction[]): GhostRun =>
  solveLevelWithScript(DAILY_062, {
    clones: [{ roleLabel: 'Synthetic relay', actions }],
    finalPlayer: [],
  }).ghostRuns[0]!;

/** What a relay leaves done, replayed alone (settled as the picker does). */
const jobsDone = (ghost: GhostRun): string[] => {
  const sim = createInitialSimulation(DAILY_062, [ghost]);
  sim.player.alive = false;
  const jobs = new Set<string>();
  for (let i = 0; i < ghost.inputs.length + 90; i += 1) {
    stepSimulation(sim, INPUT_NONE);
    if (sim.events.includes('rope-cut:db')) jobs.add('rope');
  }
  if (sim.activeSwitches.p1) jobs.add('p1');
  if (sim.activeSwitches.p2) jobs.add('p2');
  return [...jobs].sort();
};

const asCommunityGhost = (id: string, ghost: GhostRun): CommunityGhost => ({
  id,
  username: 'u/stranger',
  levelId: DAILY_062.id,
  title: id,
  roleLabel: ghost.roleLabel,
  upvotes: 5,
  ghostRun: ghost,
});

// Moves the relays and the remainders share.
const crateOntoP1: WaypointAction[] = [
  { kind: 'runTo', x: 430 },
  { kind: 'face', dir: -1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 32 },
  { kind: 'chain', action: 'release' },
];
const cutRope: WaypointAction[] = [
  { kind: 'runTo', x: 600 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
];
/** From G2: stun the bat on its low westward swing, hop the sill, out. */
const tunnel: WaypointAction[] = [
  { kind: 'runTo', x: 1266 },
  { kind: 'face', dir: 1 },
  { kind: 'waitForBat', id: 'b', dir: -1, maxX: 1480, minY: 385 },
  { kind: 'fire' },
  { kind: 'waitForBat', id: 'b', awake: false },
  { kind: 'runTo', x: 1310 },
  { kind: 'jumpTo', x: 1400 },
  { kind: 'runTo', x: 1850 },
];

const [BOT_RELAY, OWN_ECHO] = DAILY_062_SOLUTION.clones;

type RelayDay = {
  name: string;
  relay: WaypointAction[];
  jobs: string[];
  /** Your own echoes, then your run. */
  echoes: WaypointAction[][];
  finalPlayer: WaypointAction[];
};

const RELAY_DAYS: RelayDay[] = [
  {
    name: 'holds P1 (the bot fallback)',
    relay: BOT_RELAY!.actions,
    jobs: ['p1'],
    echoes: [OWN_ECHO!.actions],
    finalPlayer: DAILY_062_SOLUTION.finalPlayer,
  },
  {
    // Crate onto P1, through G1, the rope; back west, shoving the crate
    // off P1 (G1 shuts behind it).
    name: 'cut the rope only',
    relay: [
      ...crateOntoP1,
      ...cutRope,
      { kind: 'runTo', x: 230 },
      { kind: 'wait', ticks: 60 },
    ],
    jobs: ['rope'],
    // Your echo shoves the crate back onto P1, hops it and holds P2.
    echoes: [
      [
        { kind: 'waitUntil', tick: 300 },
        { kind: 'runTo', x: 300 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 1060 },
        { kind: 'wait', ticks: 30 },
      ],
    ],
    finalPlayer: [
      { kind: 'runTo', x: 240 },
      { kind: 'waitUntil', tick: 380 },
      { kind: 'jumpTo', x: 430 },
      { kind: 'runTo', x: 1160 },
      { kind: 'waitForSwitch', switchId: 'p2' },
      ...tunnel,
    ],
  },
  {
    // Crate onto P1, the rope, then onto P2: only the bat is left.
    name: 'holds P2',
    relay: [
      ...crateOntoP1,
      ...cutRope,
      { kind: 'waitForDrawbridge', id: 'db' },
      { kind: 'runTo', x: 1060 },
      { kind: 'wait', ticks: 60 },
    ],
    jobs: ['p1', 'p2', 'rope'],
    echoes: [],
    finalPlayer: [
      { kind: 'runTo', x: 240 },
      { kind: 'waitUntil', tick: 170 },
      { kind: 'jumpTo', x: 430 },
      { kind: 'waitForSwitch', switchId: 'p2' },
      { kind: 'runTo', x: 1160 },
      ...tunnel,
    ],
  },
  {
    // As above, but from x 600 it hooks the crate through G1 and drags it
    // off P1 (G1 shuts and stops it), then holds P2.
    name: 'holds P2, crate dragged off P1',
    relay: [
      ...crateOntoP1,
      ...cutRope,
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 20 },
      { kind: 'chain', action: 'release' },
      { kind: 'waitForDrawbridge', id: 'db' },
      { kind: 'runTo', x: 1060 },
      { kind: 'wait', ticks: 60 },
    ],
    jobs: ['p2', 'rope'],
    // The doc's "No own echo": you reel the crate back onto P1 yourself.
    echoes: [],
    finalPlayer: [
      { kind: 'runTo', x: 250 },
      { kind: 'waitUntil', tick: 260 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 20 },
      { kind: 'chain', action: 'release' },
      { kind: 'jumpTo', x: 420 },
      { kind: 'waitForSwitch', switchId: 'p2' },
      { kind: 'runTo', x: 1160 },
      ...tunnel,
    ],
  },
  {
    name: 'holds P1 late',
    relay: [
      { kind: 'wait', ticks: 360 },
      { kind: 'runTo', x: 326 },
      { kind: 'waitUntil', tick: 1200 },
    ],
    jobs: ['p1'],
    // Your echo waits at G1 for it.
    echoes: [
      [
        { kind: 'runTo', x: 480 },
        { kind: 'waitForSwitch', switchId: 'p1' },
        ...cutRope,
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 1046 },
        { kind: 'wait', ticks: 30 },
      ],
    ],
    finalPlayer: [
      { kind: 'runTo', x: 470 },
      { kind: 'waitForDrawbridge', id: 'db' },
      { kind: 'runTo', x: 1160 },
      { kind: 'waitForSwitch', switchId: 'p2' },
      ...tunnel,
    ],
  },
  {
    // It lights P1 (the guard) and walks home: no job is left done.
    name: 'steps on P1 and leaves',
    relay: [
      { kind: 'runTo', x: 326 },
      { kind: 'wait', ticks: 10 },
      { kind: 'runTo', x: 100 },
      { kind: 'wait', ticks: 60 },
    ],
    jobs: [],
    // Your echo puts the crate on P1, cuts the rope and holds P2.
    echoes: [
      [
        ...crateOntoP1,
        ...cutRope,
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 1046 },
        { kind: 'wait', ticks: 30 },
      ],
    ],
    finalPlayer: [
      { kind: 'runTo', x: 470 },
      { kind: 'waitForDrawbridge', id: 'db' },
      { kind: 'runTo', x: 1160 },
      { kind: 'waitForSwitch', switchId: 'p2' },
      ...tunnel,
    ],
  },
];

/** Raw inputs from spawn: hold right, Jump from tick k for `hold` ticks. */
const leapEscapes = (level: LevelDef, k: number, hold: number): boolean => {
  const sim = createInitialSimulation(level, []);
  for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
    stepSimulation(
      sim,
      i >= k && i < k + hold ? INPUT_RIGHT | INPUT_JUMP : INPUT_RIGHT
    );
  }
  return sim.status === 'running' && sim.player.onGround;
};

/** Takeoff ticks (from spawn) on which a running jump clears the pit. */
const pitLeaps = (level: LevelDef): number[] => {
  const ks: number[] = [];
  for (let k = 0; k < 40; k += 1) {
    if ([6, 14, 30].some((hold) => leapEscapes(level, k, hold))) ks.push(k);
  }
  return ks;
};

void describe('Daily 62 · Relay of Strangers', () => {
  void it('plays the bot relay day: P1 by the relay, the rope and P2 by your echo, the bat by you', () => {
    const { sim, at, verified } = run(DAILY_062, DAILY_062_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.ok(verified);
    assert.equal(sim.tick, 600);
    assert.equal(at['switch-on:p1'], 51);
    assert.equal(at['shot-fired:1:stun:45'], 147);
    assert.equal(at['rope-cut:db'], 190);
    assert.equal(at['drawbridge-down:db'], 262);
    assert.equal(at['switch-on:p2'], 366);
    assert.equal(at['shot-fired:-1:stun:0'], 453);
    assert.equal(at['bat-stunned:b'], 464);
    // Your two arrows are spent; the relay never draws its own.
    assert.deepEqual(
      [
        sim.ghosts[0]?.bow?.stun,
        sim.ghosts[1]?.bow?.stun,
        sim.player.bow?.stun,
      ],
      [1, 0, 0]
    );

    // The bot fallback is the doc's: its id, author, label and 20 s run.
    const bot = buildBotRelayGhost(DAILY_062);
    assert.ok(bot);
    assert.equal(bot.id, 'relay-bot-daily-062-relay-of-strangers');
    assert.equal(bot.username, RELAY_BOT_NAME);
    assert.equal(bot.roleLabel, 'Holds the first gate');
    assert.equal(bot.ghostRun.inputs.length, 1200);
    assert.ok(ghostDoesUsefulWork(DAILY_062, bot.ghostRun));
    assert.equal(pickRelayGhost(DAILY_062, [])?.id, bot.id);
  });

  void it('leaves a solvable remainder whichever job the relay took', () => {
    for (const day of RELAY_DAYS) {
      const ghost = recordRelay(day.relay);
      assert.ok(ghostDoesUsefulWork(DAILY_062, ghost), `${day.name}: useful`);
      assert.deepEqual(jobsDone(ghost), day.jobs, `${day.name}: its jobs`);
      // A Redditor's relay that does a job beats the bot.
      const picked = pickRelayGhost(DAILY_062, [
        asCommunityGhost(day.name, ghost),
      ]);
      assert.equal(picked?.id, day.name);
      // The relay in slot 1, at most one echo of yours, and you.
      assert.ok(day.echoes.length <= 1);
      const { sim, verified } = run(DAILY_062, {
        clones: [
          { actions: day.relay },
          ...day.echoes.map((actions) => ({ actions })),
        ],
        finalPlayer: day.finalPlayer,
      });
      assert.equal(sim.status, 'escaped', `${day.name}: ${sim.failReason}`);
      assert.ok(verified, `${day.name}: verified`);
    }
  });

  void it('turns away a relay that never lights P1 in its first 20 s', () => {
    assert.deepEqual(DAILY_062.relayJob, {
      event: 'switch-on:p1',
      beforeTick: 1200,
    });
    const idle = recordRelay([{ kind: 'wait', ticks: 120 }]);
    const late = recordRelay([
      { kind: 'wait', ticks: 1250 },
      { kind: 'runTo', x: 326 },
      { kind: 'wait', ticks: 60 },
    ]);
    for (const [name, ghost] of [
      ['idle', idle],
      ['late', late],
    ] as const) {
      assert.equal(ghostDoesUsefulWork(DAILY_062, ghost), false, name);
      // The bot steps in.
      assert.equal(
        pickRelayGhost(DAILY_062, [asCommunityGhost(name, ghost)])?.id,
        buildBotRelayGhost(DAILY_062)?.id
      );
    }
  });

  void it('needs both arrows you control: alone, one arrow is the rope or the bat', () => {
    // The bot relay holds P1. You reel the crate down, hop it, shove it
    // through G1, cut the rope with your arrow and shove the crate over the
    // bridge onto P2. G2 opens, and the bat takes you at the sill.
    const { sim, at } = run(DAILY_062, {
      clones: [BOT_RELAY!],
      finalPlayer: [
        ...crateOntoP1,
        { kind: 'jumpTo', x: 290 },
        { kind: 'runTo', x: 560 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'waitForDrawbridge', id: 'db' },
        { kind: 'runTo', x: 1020 },
        { kind: 'jumpTo', x: 1130 },
        { kind: 'runTo', x: 1310 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'runTo', x: 1850 },
      ],
    });
    assert.ok(at['rope-cut:db']);
    assert.ok(sim.activeSwitches.p2, 'the crate holds P2');
    assert.ok(sim.player.x > 1300, 'you got into the tunnel');
    assert.equal(sim.player.bow?.stun, 0);
    assert.equal(sim.failReason, STRUCK);
  });

  void it('guards the tunnel: no walk or hop gets past the bat unstunned', () => {
    // From the tunnel mouth, set off at tick t (every t of a 280-tick round).
    const lives = (level: LevelDef, go: WaypointAction[]): number => {
      let alive = 0;
      for (let t = 0; t < 280; t += 1) {
        const { sim } = run(standAt(level, 1266), {
          clones: [],
          finalPlayer: [{ kind: 'waitUntil', tick: t }, ...go],
        });
        if (sim.status === 'escaped') alive += 1;
        else assert.equal(sim.failReason, STRUCK);
      }
      return alive;
    };
    const walk: WaypointAction[] = [{ kind: 'runTo', x: 1850 }];
    const hop = (from: number, holdJumpTicks?: number): WaypointAction[] => [
      { kind: 'runTo', x: from },
      holdJumpTicks === undefined
        ? { kind: 'jumpTo', x: from + 90 }
        : { kind: 'jumpTo', x: from + 90, holdJumpTicks },
      { kind: 'runTo', x: 1850 },
    ];
    // The doc's bat (14 px of reach) and floor: you walk under it.
    assert.equal(lives(noSill(docBat(DAILY_062)), walk), 88);
    // A swoop alone doesn't do it (you never leave the floor), nor a sill
    // alone (the plain bat misses the hop).
    assert.equal(lives(noSill(DAILY_062), walk), 88);
    assert.equal(lives(docBat(DAILY_062), hop(1310)), 86);
    // The swoop and the sill: none of 1,680 tries.
    let alive = 0;
    for (const from of [1290, 1310, 1330]) {
      for (const holdJumpTicks of [undefined, 3]) {
        alive += lives(DAILY_062, hop(from, holdJumpTicks));
      }
    }
    assert.equal(alive, 0);
  });

  void it('lets no hook catch the bat', () => {
    // Throw the chain at it in the arrow's line, reel, let go and run.
    const hookRun = (level: LevelDef, t: number) =>
      run(standAt(level, 1266), {
        clones: [],
        finalPlayer: [
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: t },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'reel', ticks: 60 },
          { kind: 'chain', action: 'release' },
          { kind: 'runTo', x: 1310 },
          { kind: 'jumpTo', x: 1400 },
          { kind: 'runTo', x: 1850 },
        ],
      });
    let hooked = 0;
    let through = 0;
    for (let t = 0; t < 280; t += 2) {
      const ours = hookRun(DAILY_062, t);
      assert.equal(ours.at['chain-hooked:-1:bat:b'], undefined);
      const hookable = hookRun(
        {
          ...DAILY_062,
          bats: (DAILY_062.bats ?? []).map(({ hookProof: _h, ...b }) => b),
        },
        t
      );
      if (hookable.at['chain-hooked:-1:bat:b']) hooked += 1;
      if (hookable.sim.status === 'escaped') through += 1;
    }
    // A catchable bat takes the hook, but that never got you through.
    assert.ok(hooked > 0);
    assert.equal(through, 0);
  });

  void it('makes the pit too wide to jump, from the lip or from the crate', () => {
    // You at the lip's run-up, or on the crate (bolted) at the lip.
    const lip = standAt(DAILY_062, 574);
    const crate = standAt(
      withCrate(DAILY_062, { id: 'c', x: 600, y: 380, size: 40, fixed: true }),
      618,
      342
    );
    const docPit = (level: LevelDef): LevelDef =>
      withPlatforms(level, (p) =>
        p.id === 'rs-floor-b' ? { ...p, x: 880, width: p.width + 60 } : p
      );
    // The doc's 240 px pit (coyote time helps): from the lip on one
    // takeoff tick, from the crate on seven.
    assert.equal(pitLeaps(docPit(lip)).length, 1);
    assert.equal(pitLeaps(docPit(crate)).length, 7);
    // 300 px: none.
    assert.deepEqual(pitLeaps(lip), []);
    assert.deepEqual(pitLeaps(crate), []);
  });

  void it('walls G1 and the tunnel up to the top of the hall', () => {
    // The crate shoved against G1: hop onto it, then onto the gate.
    const overG1: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 430 },
        { kind: 'jumpTo', x: 490 },
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 530 },
        { kind: 'runTo', x: 620 },
        { kind: 'wait', ticks: 20 },
      ],
    };
    const atG1 = standAt(
      withCrate(DAILY_062, { id: 'c', x: 476, y: 380, size: 40 }),
      414
    );
    const open = run(
      withPlatforms(atG1, (p) => (p.id === 'rs-lintel-1' ? null : p)),
      overG1
    );
    assert.ok(open.sim.player.x > 560, 'over the doc gate');
    assert.equal(open.at['switch-on:p1'], undefined);
    assert.ok(run(atG1, overG1).sim.player.x < 520);

    // The crate at the tunnel mouth: hop from it onto the roof.
    const roofHops = (level: LevelDef): number => {
      let up = 0;
      for (const x of [1254, 1260, 1266, 1272, 1276]) {
        for (let k = 0; k < 30; k += 1) {
          const sim = createInitialSimulation(standAt(level, x, 342), []);
          for (let i = 0; i < 160 && sim.status === 'running'; i += 1) {
            stepSimulation(
              sim,
              (i < 20 ? INPUT_JUMP : INPUT_NONE) |
                (i >= k ? INPUT_RIGHT : INPUT_NONE)
            );
            if (sim.player.onGround && sim.player.y < 260) {
              up += 1;
              break;
            }
          }
        }
      }
      return up;
    };
    const atMouth = withCrate(
      withPlatforms(DAILY_062, (p) => (p.id === 'g2' ? null : p)),
      { id: 'c', x: 1250, y: 380, size: 40, fixed: true }
    );
    const docRoof = withPlatforms(atMouth, (p) =>
      p.id === 'rs-tunnel' ? { ...p, y: 280, height: 40 } : p
    );
    assert.equal(roofHops(docRoof), 135);
    assert.equal(roofHops(atMouth), 0);
  });

  void it('takes the crate onto P1 with a 45° hook from x 430, not the doc 420', () => {
    const reel = (x: number, ticks: number): Record<string, number> =>
      run(DAILY_062, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x },
          { kind: 'face', dir: -1 },
          { kind: 'chain', action: 'fire', up: true },
          { kind: 'chain', action: 'reel', ticks },
          { kind: 'chain', action: 'release' },
          { kind: 'wait', ticks: 60 },
        ],
      }).at;
    // From x 420 the hook clanks on the shelf's corner.
    const from420 = reel(420, 30);
    assert.equal(from420['chain-hooked:-1:crate:c'], undefined);
    assert.ok(Object.keys(from420).some((e) => e.startsWith('chain-clank:-1')));
    // From 430, let go after 26 to 49 ticks of reel: it tips onto P1.
    const lands: number[] = [];
    for (let ticks = 20; ticks <= 56; ticks += 1) {
      const sol = solveLevelWithScript(DAILY_062, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 430 },
          { kind: 'face', dir: -1 },
          { kind: 'chain', action: 'fire', up: true },
          { kind: 'chain', action: 'reel', ticks },
          { kind: 'chain', action: 'release' },
          { kind: 'wait', ticks: 60 },
        ],
      });
      const sim = createInitialSimulation(DAILY_062, sol.ghostRuns);
      for (const inp of sol.winningInputs) stepSimulation(sim, inp);
      if (sim.activeSwitches.p1) lands.push(ticks);
    }
    assert.deepEqual(
      [lands[0], lands[lands.length - 1], lands.length],
      [26, 49, 24]
    );
  });
});
