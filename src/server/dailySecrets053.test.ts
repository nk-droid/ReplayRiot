import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
} from '../shared/api';
import { DAILY_053, DAILY_053_SOLUTION } from '../shared/chambers/daily053';
import { waterLive } from '../shared/electricWater';
import { keyCarriedInto } from '../shared/keyReturn';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-053 · Salvage places no gold or other secret. These checks pin the
 * three segments (the fed sentinel and the winch hold the sea door; the
 * iron crate holds the hatch through the live flood while you ride the
 * raft up with the key; two crow's-nest echoes ring the stern's ironwood)
 * and keep the shortcuts found in the build shut: the doc's bow alone with
 * your own Heavy and Stun Arrows, a stun on the ballast plate, one echo for
 * both hold jobs (either way), you pulling the raft or reeling the crate,
 * an echo carrying the key, an echo on the hatch plate, your own anchors
 * on the stern, and jumping or swinging the stern's gaps. The daily-053
 * engine pieces get a check each: water live from a cable tip
 * (`WaterDef.liveFromY`), ironwood taking only a long Anchor, and the key
 * carried across its beacon (`KeyDef.carried`).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const SEG = DAILY_053_SOLUTION.segments!;
const seg = (i: number): Part => SEG[i]!;

/** Solves one segment's script and replays it, stamping each event's tick. */
const run = (part: Part, s: number, level: LevelDef = DAILY_053) => {
  const sol = solveLevelWithScript(level, part, s);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment: s,
  });
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs, {
    segment: s,
  }).escaped;
  return { sol, sim, at, verified };
};

/** A segment's run with raw inputs appended after a scripted prefix. */
const runRaw = (
  part: Part,
  s: number,
  tail: number[],
  level: LevelDef = DAILY_053
): { sim: SimulationState; at: Record<string, number> } => {
  const sol = solveLevelWithScript(level, part, s);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment: s,
  });
  const at: Record<string, number> = {};
  for (const inp of [...sol.winningInputs, ...tail]) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at };
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

void describe('Daily 53 · Salvage', () => {
  void it('escapes in 1740 ticks, verified, and every echo is needed', () => {
    const sol = solveLevelWithScript(DAILY_053, DAILY_053_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.deepEqual(
      sol.segments?.map((r) => r.winningInputs.length),
      [525, 699, 516]
    );
    const v = verifySegmentedRun(DAILY_053, sol.segments ?? []);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.ticks, 1740);
    SEG.forEach((part, s) => {
      part.clones.forEach((_, c) => {
        const short = {
          ...part,
          clones: part.clones.filter((__, j) => j !== c),
        };
        assert.equal(
          run(short, s).sol.escaped,
          false,
          `segment ${s} echo ${c}`
        );
      });
    });
  });
});

void describe('Daily 53 · Bow Sands', () => {
  void it('the fed sentinel and the winch hold the sea door; B1 before the flood', () => {
    const { at, verified } = run(seg(0), 0);
    assert.equal(verified, true);
    assert.equal(at['wall-broken:planks'], 76);
    assert.equal(at['switch-on:p-winch'], 207);
    assert.equal(at['clone-devoured:0:S1'], 319);
    assert.equal(at['switch-on:p-ballast'], 320);
    assert.equal(at['sentinel-woke:S1'], 499);
    assert.equal(at['beacon-lit:0'], 525);
  });

  void it('alone with your own Heavy and Stun Arrows: only the doc’s open bow', () => {
    const solo: WaypointAction[] = [
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'heavy' },
      { kind: 'runTo', x: 1000, maxTicks: 400 },
      { kind: 'fire' },
      { kind: 'runTo', x: 1800, maxTicks: 400 },
      { kind: 'jumpTo', x: 1860 },
    ];
    const part: Part = { clones: [], finalPlayer: solo };
    const shut = run(part, 0);
    assert.equal(shut.at['sentinel-stunned:S1'], 274);
    assert.equal(shut.verified, false);
    const doc: LevelDef = {
      ...DAILY_053,
      platforms: DAILY_053.platforms.filter((p) => p.id !== 'sv-sea-door'),
    };
    const open = run(part, 0, doc);
    assert.equal(open.verified, true, 'the doc’s bow took no echo');
    assert.equal(open.at['beacon-lit:0'], 464);
  });

  void it('a stunned sentinel or a body never weighs the ballast plate', () => {
    // The winch held, the bait standing on the ballast plate, and you stun
    // S1 as it comes for it: the door stays shut until S1 has eaten.
    const stand: WaypointAction[] = [
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'heavy' },
      { kind: 'runTo', x: 1150, maxTicks: 400 },
      wait(600),
    ];
    const runner: WaypointAction[] = [
      { kind: 'runTo', x: 1000, maxTicks: 400 },
      { kind: 'fire' },
      wait(120),
    ];
    const { at } = run(
      { clones: [{ actions: stand }, seg(0).clones[1]!], finalPlayer: runner },
      0
    );
    assert.equal(at['sentinel-stunned:S1'], 266);
    assert.ok(at['sentinel-woke:S1']! > 266);
    assert.equal(at['switch-on:p-ballast'], undefined);
  });
});

/** Segment 2's pieces, from the scripted run. */
const hopIron = SEG[1]!.finalPlayer.slice(2, 4);
const crateJob: WaypointAction[] = SEG[1]!.clones[0]!.actions.slice(2, 8);
const raftJob: WaypointAction[] = [
  ...SEG[1]!.clones[1]!.actions.slice(2, 8),
  wait(20),
];
const ride: WaypointAction[] = SEG[1]!.finalPlayer.slice(-4);

void describe('Daily 53 · The Hold', () => {
  void it('the key from the bilge, the crate on the hatch, the raft up through live water', () => {
    const { at, sim, verified } = run(seg(1), 1);
    assert.equal(verified, true);
    assert.equal(at['key-collected'], 133);
    assert.equal(sim.keyCarrier, -1, 'you carry it');
    assert.equal(at['chain-hooked:0:crate:iron'], 238);
    assert.equal(at['chain-hooked:1:crate:raft'], 356);
    // The water reaches the cable tip (440): both echoes shatter after
    // their jobs; the crate holds the hatch plate through it.
    assert.equal(at['clone-shocked:0:hold'], 532);
    assert.equal(at['clone-shocked:1:hold'], 532);
    assert.ok(sim.activeSwitches['p-hatch']);
    assert.equal(at['beacon-lit:1'], 699);
  });

  void it('you can’t pull the raft or reel the crate yourself in time', () => {
    const toKey = SEG[1]!.finalPlayer.slice(0, 2);
    const selfRaft: Part = {
      clones: [SEG[1]!.clones[0]!],
      finalPlayer: [
        ...toKey,
        ...hopIron,
        { kind: 'runTo', x: 2506, maxTicks: 300 },
        { kind: 'jumpTo', x: 2610 },
        ...raftJob,
        { kind: 'runTo', x: 3030, maxTicks: 60 },
        { kind: 'jumpTo', x: 3106 },
        ...ride,
      ],
    };
    const raft = run(selfRaft, 1);
    assert.equal(raft.at['chain-hooked:-1:crate:raft'], 487);
    assert.equal(raft.at['player-died:arc'], 531);
    const selfCrate: Part = {
      clones: [SEG[1]!.clones[1]!],
      finalPlayer: [
        ...toKey,
        ...hopIron,
        ...crateJob,
        { kind: 'jumpTo', x: 2620 },
        { kind: 'runTo', x: 3070, maxTicks: 600 },
        { kind: 'jumpTo', x: 3120, holdJumpTicks: 6 },
        ...ride,
      ],
    };
    assert.equal(run(selfCrate, 1).at['player-died:arc'], 531);
  });

  void it('one echo can’t do both jobs, and an echo on the plate shatters first', () => {
    const both: Part = {
      clones: [
        {
          actions: [
            ...SEG[1]!.clones[0]!.actions.slice(0, -1),
            ...raftJob,
            wait(500),
          ],
        },
      ],
      finalPlayer: SEG[1]!.finalPlayer,
    };
    const one = run(both, 1);
    assert.ok(one.at['chain-hooked:0:crate:raft']! > 450);
    assert.equal(one.at['player-died:arc'], 531);
    // A body on the hatch plate instead of the crate: shattered at 532,
    // and the hatch shuts before you reach it.
    const stand: Part = {
      clones: [
        {
          actions: [
            ...hopIron,
            { kind: 'runTo', x: 2540, maxTicks: 300 },
            wait(800),
          ],
        },
        SEG[1]!.clones[1]!,
      ],
      finalPlayer: SEG[1]!.finalPlayer.filter(
        (a) => a.kind !== 'jumpTo' || a.x !== 2610
      ),
    };
    const plate = run(stand, 1);
    assert.equal(plate.at['switch-off:p-hatch'], 533);
    assert.equal(plate.verified, false);
  });

  void it('the key needs a living hand: an echo that carries it loses it', () => {
    // One echo takes the key and reels the crate; you pull the raft. With
    // a plain key that clears the hold on one echo.
    const echo: WaypointAction[] = [
      ...SEG[1]!.finalPlayer.slice(0, 2),
      ...SEG[1]!.clones[0]!.actions,
    ];
    const runner: WaypointAction[] = [
      ...hopIron,
      ...raftJob,
      { kind: 'runTo', x: 3030, maxTicks: 60 },
      { kind: 'jumpTo', x: 3106 },
      ...ride,
    ];
    const part: Part = { clones: [{ actions: echo }], finalPlayer: runner };
    const kept = run(part, 1);
    assert.equal(kept.at['key-returned:0'], 532);
    assert.equal(kept.verified, false);
    const plain: LevelDef = {
      ...DAILY_053,
      key: { ...DAILY_053.key!, returnsIfCarrierDies: false },
    };
    const lost = run(part, 1, plain);
    assert.equal(lost.verified, true, 'a plain key took one echo');
    assert.equal(lost.at['beacon-lit:1'], 699);
  });

  void it('the hold is live only once the flood reaches the cable tip', () => {
    const sim = createInitialSimulation(DAILY_053, [], 'hooded-runner', {
      segment: 1,
    });
    const hold = DAILY_053.water!.find((w) => w.id === 'hold')!;
    let first = -1;
    for (let t = 0; t < 560; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (first < 0 && waterLive(sim, hold)) first = sim.tick;
    }
    assert.equal(first, 532);
    assert.ok((sim.waterLevels?.['hold']?.surfaceY ?? 0) <= 440);
    // Without the tip it would be live from the start.
    const bare: LevelDef = {
      ...DAILY_053,
      water: DAILY_053.water!.map((w) =>
        w.id === 'hold' ? { ...w, liveFromY: undefined } : w
      ),
    };
    const early = createInitialSimulation(bare, [], 'hooded-runner', {
      segment: 1,
    });
    stepSimulation(early, INPUT_NONE);
    assert.equal(
      waterLive(
        early,
        bare.water!.find((w) => w.id === 'hold')!
      ),
      true
    );
  });
});

/** Segment 3's runner, from the deck edge on. */
const STERN = SEG[2]!.finalPlayer;

void describe('Daily 53 · The Stern', () => {
  void it('two crow’s-nest echoes ring the ironwood; two hauls onto the castle', () => {
    const { at, sim, verified } = run(seg(2), 2);
    assert.equal(verified, true);
    assert.equal(at['exit-unlocked'], 1, 'the key came across B2');
    assert.equal(at['anchor-embedded:anchor-1:0:4260:85:panel:p1'], 198);
    assert.equal(at['anchor-embedded:anchor-2:1:4600:120:panel:p2'], 230);
    assert.equal(at['chain-hooked:-1:ring:anchor-1'], 216);
    assert.equal(at['chain-hooked:-1:ring:anchor-2'], 340);
    assert.equal(at['level-escaped'], 516);
    // Each echo is still in its nest.
    assert.ok(sim.ghosts.every((g) => g.alive && g.y < 110));
  });

  void it('your own anchor is too short for the ironwood', () => {
    // 45° from the deck edge at the yard: it snaps; R2 alone is no road.
    const selfR1: WaypointAction[] = [
      { kind: 'runTo', x: 4064, maxTicks: 300 },
      { kind: 'fire', arrow: 'anchor', up: true },
      wait(25),
      ...STERN.slice(2),
    ];
    const part: Part = { clones: [SEG[2]!.clones[1]!], finalPlayer: selfR1 };
    const iron = run(part, 2);
    assert.equal(iron.at['arrow-snap:4261:83'], 161);
    assert.equal(iron.verified, false);
    // Plain wood would have taken it, and one echo cleared the stern.
    const soft: LevelDef = {
      ...DAILY_053,
      panels: (DAILY_053.panels ?? []).map((p) => ({
        ...p,
        minFlight: undefined,
      })),
    };
    const wood = run(part, 2, soft);
    assert.equal(wood.verified, true, 'plain wood took one echo');
    assert.equal(wood.at['level-escaped'], 475);
    // On the gallery, a jump-shot level with the stern post snaps too.
    const onGallery: Part = {
      clones: [SEG[2]!.clones[0]!],
      finalPlayer: [
        ...STERN.slice(0, 7),
        { kind: 'runTo', x: 4224, maxTicks: 100 },
      ],
    };
    // Face east, nock the Anchor, loose it on the jump's first tick (chest
    // 115, in P2's band) from the gallery's west end: 386 px, short of 420.
    const jumpShot = [
      INPUT_RIGHT,
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_JUMP | INPUT_FIRE,
      INPUT_JUMP,
      ...Array<number>(60).fill(INPUT_NONE),
    ];
    const shot = runRaw(onGallery, 2, jumpShot);
    assert.ok(shot.at['shot-fired:-1:anchor:0'], 'fired');
    assert.ok(shot.at['arrow-snap:4601:115'], 'snapped on P2');
    assert.equal(
      Object.keys(shot.at).filter((e) => e.startsWith('anchor-embedded'))
        .length,
      1
    );
  });

  void it('a nest keeps whoever climbs it; no jump or swing crosses the gaps', () => {
    // An echo that climbed nest A can't come back down for nest B.
    const back: WaypointAction[] = [
      ...SEG[2]!.clones[0]!.actions.slice(0, 6),
      { kind: 'walk', dir: -1, ticks: 60 },
      { kind: 'walk', dir: 1, ticks: 60 },
      { kind: 'jump' },
      wait(30),
    ];
    const { sim } = run({ clones: [], finalPlayer: back }, 2);
    assert.ok(sim.player.y < 70 && sim.player.x > 3779 && sim.player.x < 3793);
    // Only R1: jump gap 2 from the gallery's lip, or swing on R1.
    const jump: Part = {
      clones: [SEG[2]!.clones[0]!],
      finalPlayer: [
        ...STERN.slice(0, 7),
        { kind: 'runTo', x: 4305, maxTicks: 100 },
        { kind: 'jumpTo', x: 4600 },
        { kind: 'runTo', x: 4934, maxTicks: 300 },
      ],
    };
    assert.equal(run(jump, 2).at['player-died:arc'], 386);
    for (const reel of [0, 20, 40]) {
      const swing: Part = {
        clones: [SEG[2]!.clones[0]!],
        finalPlayer: [
          ...STERN.slice(0, 3),
          { kind: 'chain', action: 'reel', ticks: reel },
          { kind: 'pump', times: 6, dir: 1 },
          { kind: 'waitForSwing', dir: 1, angleDeg: 35 },
          { kind: 'chain', action: 'release' },
          { kind: 'runTo', x: 4934, maxTicks: 300 },
        ],
      };
      assert.equal(run(swing, 2).verified, false, `reel ${reel}`);
    }
  });

  void it('the key stays in your hand across B2 (only with KeyDef.carried)', () => {
    assert.equal(keyCarriedInto(DAILY_053, 0), false);
    assert.equal(keyCarriedInto(DAILY_053, 1), false);
    assert.equal(keyCarriedInto(DAILY_053, 2), true);
    const sim = createInitialSimulation(DAILY_053, [], 'hooded-runner', {
      segment: 2,
    });
    assert.equal(sim.keyCollected, true);
    assert.equal(sim.keyCarrier, -1);
    assert.equal(sim.keyPosition, null);
    const loose: LevelDef = {
      ...DAILY_053,
      key: { ...DAILY_053.key!, carried: undefined },
    };
    assert.equal(keyCarriedInto(loose, 2), false);
    const locked = run(seg(2), 2, loose);
    assert.equal(locked.at['exit-unlocked'], undefined);
    assert.equal(locked.verified, false);
  });
});
