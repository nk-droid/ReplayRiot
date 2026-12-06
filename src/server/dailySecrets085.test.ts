import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_RIGHT,
  type CommunityGhost,
  type GhostRun,
} from '../shared/api';
import { DAILY_085, DAILY_085_SOLUTION } from '../shared/chambers/daily085';
import {
  RELAY_BOT_NAME,
  buildBotRelayGhost,
  pickRelayGhost,
} from '../shared/daily';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import { gateLiftById } from '../shared/pulleys';
import {
  createInitialSimulation,
  ghostDoesUsefulWork,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-085 · Rift Relay places no gold or other secret. These checks pin
 * the relay day: the bot relay's run; the relays the guard accepts (late,
 * at the notch's west side, one that touched W) and a solvable remainder
 * for each; the relays it turns away (holding W, too late, off PA); the
 * bind as the only way past G1 (a held chain slips); the threading window
 * and the run band; and G3's 1.25 s door, which shuts you out of doing your
 * echo's job yourself.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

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

const centreX = (sim: SimulationState): number => sim.player.x + 14;

/** A relay ghost recorded alone, as `ghostDoesUsefulWork` replays it. */
const recordRelay = (level: LevelDef, actions: WaypointAction[]): GhostRun =>
  solveLevelWithScript(level, {
    clones: [{ roleLabel: 'Synthetic relay', actions }],
    finalPlayer: [],
  }).ghostRuns[0]!;

const asCommunityGhost = (id: string, ghost: GhostRun): CommunityGhost => ({
  id,
  username: 'u/stranger',
  levelId: DAILY_085.id,
  title: id,
  roleLabel: ghost.roleLabel,
  upvotes: 5,
  ghostRun: ghost,
});

const [BOT_RELAY, OWN_ECHO] = DAILY_085_SOLUTION.clones;
const ECHO = OWN_ECHO!.actions;
const RUNNER = DAILY_085_SOLUTION.finalPlayer;

/** Hook W 45° mid-jump from the yard at x 738, then (maybe) let it go. */
const hookW = (letGo: boolean): WaypointAction[] => [
  { kind: 'runTo', x: 744 },
  { kind: 'face', dir: -1 },
  { kind: 'jumpTo', x: 738, maxTicks: 4 },
  { kind: 'chain', action: 'fire', up: true },
  ...(letGo
    ? [
        { kind: 'wait', ticks: 30 } as const,
        { kind: 'chain', action: 'release' } as const,
      ]
    : []),
  { kind: 'runTo', x: 786 },
  { kind: 'wait', ticks: 40 },
];

/** Your echo's leg, its door shot `dt` ticks later. */
const echoShifted = (dt: number): WaypointAction[] =>
  ECHO.map((a) => {
    if (a.kind === 'waitForSwitch') return { ...a, maxTicks: 1500 };
    if (a.kind === 'waitUntil') return { ...a, tick: a.tick + dt };
    return a;
  });
/** Your run: up the relay `climb` later, off the pad `dt` later. */
const runnerShifted = (climb: number, dt: number): WaypointAction[] =>
  RUNNER.map((a) => {
    if (a.kind !== 'waitUntil') return a;
    return { ...a, tick: a.tick + (a.tick < 500 ? climb : dt) };
  });

type RelayDay = {
  name: string;
  relay: WaypointAction[];
  pa: number;
  echo: WaypointAction[];
  finalPlayer: WaypointAction[];
};

const RELAY_DAYS: RelayDay[] = [
  {
    name: 'the bot',
    relay: BOT_RELAY!.actions,
    pa: 172,
    echo: ECHO,
    finalPlayer: RUNNER,
  },
  {
    name: 'at the notch west side (x 774)',
    relay: [
      { kind: 'runTo', x: 774 },
      { kind: 'wait', ticks: 20 },
    ],
    pa: 172,
    echo: ECHO,
    finalPlayer: RUNNER,
  },
  {
    name: 'hooked W mid-jump and let it go',
    relay: hookW(true),
    pa: 227,
    echo: ECHO,
    finalPlayer: RUNNER,
  },
  {
    // Everything after it comes 1,000 ticks later, but the crushers keep
    // their own clock: the door shot and your band come nine 2 s cycles
    // (1,080 ticks) later.
    name: 'late (on PA at 19.5 s)',
    relay: [
      { kind: 'waitUntil', tick: 1000 },
      { kind: 'runTo', x: 786 },
      { kind: 'wait', ticks: 20 },
    ],
    pa: 1172,
    echo: echoShifted(1080),
    finalPlayer: runnerShifted(1000, 1080),
  },
];

/** No crushers, no PA lock: only G3 (if kept) between the row and out. */
const openRow = (keepG3: boolean): LevelDef => ({
  ...DAILY_085,
  crushers: [],
  platforms: DAILY_085.platforms.filter((p) => keepG3 || p.id !== 'g3'),
  exit: { ...DAILY_085.exit, requiredSwitchIds: [] },
});

/**
 * Raw inputs from the plateau at x 1700: run east, jump at `j` (held `h`),
 * fire at `f`. When TC lights, and when you're out.
 */
const jumpShot = (
  level: LevelDef,
  j: number,
  h: number,
  f: number
): { lit: number; out: number } => {
  const sim = createInitialSimulation(
    { ...level, spawn: { x: 1686, y: 262 } },
    []
  );
  let lit = -1;
  for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
    let inp = INPUT_RIGHT;
    if (i >= j && i < j + h) inp |= INPUT_JUMP;
    if (i === f) inp |= INPUT_FIRE;
    stepSimulation(sim, inp);
    if (lit < 0 && sim.events.includes('target-lit:tc')) lit = sim.tick;
  }
  return { lit, out: sim.status === 'escaped' ? sim.tick : -1 };
};

void describe('Daily 85 · Rift Relay', () => {
  void it('plays the bot relay day: the relay is the step, the stand and the post', () => {
    const { sim, at, verified } = run(DAILY_085, DAILY_085_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.ok(verified);
    assert.equal(sim.tick, 965);
    assert.equal(at['switch-on:pa'], 172);
    assert.equal(at['chain-hooked:1:weight:w'], 250);
    // Bound to the relay at 238 px: W hangs at y 334, G1 is up 179 px.
    assert.equal(at['chain-bound:1:echo:0:weight:w:238'], 315);
    assert.equal(Math.round(sim.chain?.weights.w?.y ?? 0), 334);
    assert.equal(Math.round(gateLiftById(sim, 'g1')), 179);
    assert.equal(at['shot-fired:1:stun:45'], 495);
    assert.equal(at['rift-node-hit:rf:1'], 513);
    assert.equal(at['shot-fired:1:stun:0'], 825);
    assert.equal(at['target-lit:tc'], 895);
    assert.equal(at['target-out:tc'], undefined);
    // Your echo never stalled in the field.
    assert.equal(sim.ghosts[1]?.strain, 'none');

    const bot = buildBotRelayGhost(DAILY_085);
    assert.ok(bot);
    assert.equal(bot.id, 'relay-bot-daily-085-rift-relay');
    assert.equal(bot.username, RELAY_BOT_NAME);
    assert.equal(bot.roleLabel, 'Holds the Post');
    assert.equal(bot.ghostRun.inputs.length, 204);
    assert.ok(ghostDoesUsefulWork(DAILY_085, bot.ghostRun));
    assert.equal(pickRelayGhost(DAILY_085, [])?.id, bot.id);
  });

  void it('leaves the same puzzle whichever relay the guard takes', () => {
    for (const day of RELAY_DAYS) {
      const ghost = recordRelay(DAILY_085, day.relay);
      assert.ok(ghostDoesUsefulWork(DAILY_085, ghost), `${day.name}: useful`);
      const picked = pickRelayGhost(DAILY_085, [
        asCommunityGhost(day.name, ghost),
      ]);
      assert.equal(picked?.id, day.name);
      const { sim, at, verified } = run(DAILY_085, {
        clones: [{ actions: day.relay }, { actions: day.echo }],
        finalPlayer: day.finalPlayer,
      });
      assert.equal(at['switch-on:pa'], day.pa, `${day.name}: on PA`);
      assert.equal(
        sim.status,
        'escaped',
        `${day.name}: ${sim.failReason} x ${centreX(sim)} t ${sim.tick}`
      );
      assert.ok(verified, `${day.name}: verified`);
    }
  });

  void it('turns away relays that change the puzzle or leave PA', () => {
    const bot = buildBotRelayGhost(DAILY_085)!;
    // Hooked W mid-jump and stands on PA holding it: G1 is up 122 px.
    const holdsW = recordRelay(DAILY_085, hookW(false));
    const sim = createInitialSimulation(DAILY_085, [holdsW]);
    sim.player.alive = false;
    for (let i = 0; i < holdsW.inputs.length + 90; i += 1)
      stepSimulation(sim, 0);
    assert.ok(sim.activeSwitches.pa);
    assert.equal(Math.round(gateLiftById(sim, 'g1')), 122);
    assert.equal(ghostDoesUsefulWork(DAILY_085, holdsW), false);
    // Without `shutAtEnd` it would hand you lock B.
    const noShut: LevelDef = {
      ...DAILY_085,
      relayJob: { event: 'switch-on:pa', beforeTick: 1200, heldAtEnd: ['pa'] },
    };
    assert.ok(ghostDoesUsefulWork(noShut, holdsW));

    const turnedAway: Record<string, WaypointAction[]> = {
      'on PA after 20 s': [
        { kind: 'waitUntil', tick: 1050 },
        { kind: 'runTo', x: 786 },
        { kind: 'wait', ticks: 20 },
      ],
      'hops back out of the notch': [
        { kind: 'runTo', x: 786 },
        { kind: 'wait', ticks: 20 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'wait', ticks: 20 },
      ],
      'never reaches PA': [{ kind: 'runTo', x: 600 }],
    };
    for (const [name, actions] of Object.entries(turnedAway)) {
      const ghost = recordRelay(DAILY_085, actions);
      assert.equal(ghostDoesUsefulWork(DAILY_085, ghost), false, name);
    }
    // The press alone (the old `relayJob`) let one that left PA through.
    const eventOnly: LevelDef = {
      ...DAILY_085,
      relayJob: { event: 'switch-on:pa', beforeTick: 1200 },
    };
    const hopsOut = recordRelay(
      DAILY_085,
      turnedAway['hops back out of the notch']!
    );
    assert.ok(ghostDoesUsefulWork(eventOnly, hopsOut));
    // The bot steps in for each.
    assert.equal(
      pickRelayGhost(DAILY_085, [asCommunityGhost('holds W', holdsW)])?.id,
      bot.id
    );
  });

  void it('opens G1 only with the bind: a held chain slips off W', () => {
    // Hook W from the relay's head, reel some, climb onto the Riser still
    // holding it and walk on.
    const holdOn = (level: LevelDef, reel: number): number =>
      centreX(
        run(level, {
          clones: [BOT_RELAY!],
          finalPlayer: [
            { kind: 'runTo', x: 700 },
            { kind: 'waitForSwitch', switchId: 'pa' },
            { kind: 'runTo', x: 745 },
            { kind: 'jumpTo', x: 776 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire', up: true },
            ...(reel > 0
              ? [{ kind: 'chain', action: 'reel', ticks: reel } as const]
              : []),
            { kind: 'jumpTo', x: 830 },
            { kind: 'runTo', x: 1300, maxTicks: 400 },
          ],
        }).sim
      );
    const plainWeight: LevelDef = {
      ...DAILY_085,
      counterweights: DAILY_085.counterweights!.map(
        ({ slipsHeld: _s, ...w }) => w
      ),
    };
    for (const reel of [0, 20]) {
      // The engine's weight stays put while you walk off holding it.
      assert.ok(holdOn(plainWeight, reel) > 1290, `plain, reel ${reel}`);
      // It slips: G1 drops before you get there.
      assert.equal(Math.round(holdOn(DAILY_085, reel)), 986, `reel ${reel}`);
    }
  });

  void it('needs the bind short: reel W down first', () => {
    const bindAfter = (reel: number) =>
      run(DAILY_085, {
        clones: [BOT_RELAY!],
        finalPlayer: [
          { kind: 'runTo', x: 700 },
          { kind: 'waitForSwitch', switchId: 'pa' },
          { kind: 'runTo', x: 745 },
          { kind: 'jumpTo', x: 776 },
          { kind: 'face', dir: -1 },
          { kind: 'chain', action: 'fire', up: true },
          ...(reel > 0
            ? [{ kind: 'chain', action: 'reel', ticks: reel } as const]
            : []),
          { kind: 'runTo', x: 740 },
          { kind: 'face', dir: 1 },
          { kind: 'chain', action: 'bind' },
          { kind: 'runTo', x: 745 },
          { kind: 'jumpTo', x: 778 },
          { kind: 'jumpTo', x: 830 },
          { kind: 'runTo', x: 1148 },
        ],
      });
    const loose = bindAfter(0);
    assert.ok(loose.at['chain-bound:-1:echo:0:weight:w:347']);
    assert.equal(gateLiftById(loose.sim, 'g1'), 0);
    assert.equal(Math.round(centreX(loose.sim)), 986);
    const short = bindAfter(10);
    assert.ok(short.at['chain-bound:-1:echo:0:weight:w:308']);
    assert.equal(Math.round(gateLiftById(short.sim, 'g1')), 48);
    assert.ok(centreX(short.sim) > 1140);
  });

  void it('threads the crusher row on 18 ticks of each 120 from the mark', () => {
    const fromMark = (level: LevelDef): number[] => {
      const ticks: number[] = [];
      for (let p = 208; p < 328; p += 1) {
        const { at } = run(
          { ...level, spawn: { x: 1866, y: 262 } },
          {
            clones: [],
            finalPlayer: [
              { kind: 'face', dir: 1 },
              { kind: 'waitUntil', tick: p - 1 },
              { kind: 'fire' },
              { kind: 'wait', ticks: 80 },
            ],
          }
        );
        const shot = at['shot-fired:-1:stun:0'];
        if (at['target-lit:tc'] && shot) ticks.push(shot % 120);
      }
      return ticks;
    };
    const window = fromMark(DAILY_085);
    window.sort((a, b) => a - b);
    assert.deepEqual(
      [window[0], window[window.length - 1], window.length],
      [88, 105, 18]
    );
    // Engine crushers let arrows through: every tick threaded the row.
    const plain: LevelDef = {
      ...DAILY_085,
      crushers: DAILY_085.crushers!.map(({ snapsArrows: _s, ...k }) => k),
    };
    assert.equal(fromMark(plain).length, 120);

    // Your echo's door shot 20 ticks late snaps on a crusher.
    const late = run(DAILY_085, {
      clones: [
        BOT_RELAY!,
        {
          actions: ECHO.map((a) =>
            a.kind === 'waitUntil' ? { ...a, tick: a.tick + 20 } : a
          ),
        },
      ],
      finalPlayer: RUNNER,
    });
    assert.equal(late.at['shot-fired:1:stun:0'], 845);
    assert.ok(Object.keys(late.at).some((e) => e.startsWith('arrow-snap:')));
    assert.equal(late.at['target-lit:tc'], undefined);
    assert.notEqual(late.sim.status, 'escaped');
  });

  void it('gives you a band off the pad, cut by G3 to 14 ticks', () => {
    // From the pad, no G3 or PA lock: set off at s (one 2 s cycle).
    const pad: LevelDef = {
      ...DAILY_085,
      platforms: DAILY_085.platforms.filter((p) => p.id !== 'g3'),
      exit: { ...DAILY_085.exit, requiredSwitchIds: [] },
      spawn: { x: 1946, y: 432 },
    };
    const band: number[] = [];
    for (let s = 161; s < 281; s += 1) {
      const { sim } = run(pad, {
        clones: [],
        finalPlayer: [
          { kind: 'waitUntil', tick: s },
          { kind: 'runTo', x: 2814 },
        ],
      });
      if (sim.status === 'escaped') band.push(s % 120);
    }
    assert.deepEqual(
      [band[0], band[band.length - 1], band.length],
      [41, 73, 33]
    );
    // With your echo's shot at 825, the door takes you from 762 to 775.
    const setOff = (s: number) =>
      run(DAILY_085, {
        clones: [BOT_RELAY!, OWN_ECHO!],
        finalPlayer: RUNNER.map((a) =>
          a.kind === 'waitUntil' && a.tick === 764 ? { ...a, tick: s } : a
        ),
      }).sim;
    assert.equal(setOff(761).failReason, 'Flattened by the crusher!');
    assert.equal(setOff(762).status, 'escaped');
    assert.equal(setOff(775).status, 'escaped');
    const tooLate = setOff(776);
    assert.equal(tooLate.status, 'running');
    assert.equal(Math.round(centreX(tooLate)), 2686, 'G3 shut in front of you');
  });

  void it("shuts you out of your echo's job with G3's 1.25 s door", () => {
    // Alone with the relay: bind W yourself, thread your own shot from the
    // mark at 705, drop to the pad and run in the band.
    const solo: WaypointAction[] = [
      ...ECHO.slice(
        0,
        ECHO.findIndex((a) => a.kind === 'fire')
      ),
      { kind: 'runTo', x: 1880 },
      { kind: 'waitUntil', tick: 703 },
      { kind: 'fire' },
      { kind: 'runTo', x: 1960 },
      { kind: 'waitUntil', tick: 770 },
      { kind: 'runTo', x: 2814 },
    ];
    // The doc's latched TC: out with no echo of yours.
    const latched: LevelDef = {
      ...DAILY_085,
      targets: DAILY_085.targets!.map((t) => ({ ...t, latch: true })),
    };
    const docDay = run(latched, { clones: [BOT_RELAY!], finalPlayer: solo });
    assert.equal(docDay.at['target-lit:tc'], 775);
    assert.equal(docDay.sim.status, 'escaped');
    assert.equal(docDay.sim.tick, 971);
    // Timed, G3 is shut again when you get there.
    const ours = run(DAILY_085, { clones: [BOT_RELAY!], finalPlayer: solo });
    assert.equal(ours.at['target-lit:tc'], 775);
    assert.equal(ours.at['target-out:tc'], 849);
    assert.equal(ours.sim.status, 'running');
    assert.ok(centreX(ours.sim) < 2700);

    // Your best own shot (a sweep of run-and-jump paths off the plateau's
    // end): fired falling into the row at x 2127, it lights TC 114 ticks
    // before you're out through G3, and the door stays open 75.
    const best = jumpShot(openRow(false), 58, 14, 107);
    assert.deepEqual([best.lit, best.out], [154, 268]);
    assert.equal(jumpShot(openRow(true), 58, 14, 107).out, -1);

    // In the row you can't get into TC's line (y 250-290), even off an
    // echo's head on the walkway.
    const walk: LevelDef = { ...openRow(true), spawn: { x: 2516, y: 432 } };
    const step = solveLevelWithScript(walk, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 2560 },
            { kind: 'wait', ticks: 300 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 20 },
        { kind: 'jumpTo', x: 2560 },
        { kind: 'wait', ticks: 5 },
      ],
    });
    const sim = createInitialSimulation(walk, step.ghostRuns);
    for (const inp of step.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.player.y + 38, 432, 'on its head');
    let top = Infinity;
    for (let i = 0; i < 60; i += 1) {
      stepSimulation(sim, i < 20 ? INPUT_JUMP : 0);
      top = Math.min(top, sim.player.y + 19);
    }
    assert.equal(Math.round(top), 311);
  });
});
