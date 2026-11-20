import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_028, DAILY_028_SOLUTION } from '../shared/chambers/daily028';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
} from '../shared/simulation';

const SEGS = DAILY_028_SOLUTION.segments!;

type Clone = { roleLabel?: string; actions: WaypointAction[] };

/** Solves one segment and replays it like the server. */
const run = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_028
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment });
  return { sol, v };
};

/** Replays a solved segment: the first tick of every event, and the run. */
const replay = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_028
) => {
  const { sol } = run(segment, clones, finalPlayer, level);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const at: Record<string, number> = {};
  let lowestFeet = Infinity;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
    lowestFeet = Math.min(lowestFeet, sim.player.y + 38);
  }
  return { sim, at, lowestFeet };
};

/** The script up to (not including) the first action matching `pick`. */
const upTo = (
  actions: WaypointAction[],
  pick: (a: WaypointAction) => boolean
): WaypointAction[] => actions.slice(0, actions.findIndex(pick));

const W_ECHO_1 = SEGS[0]!.clones[0]!;
const W_ECHO_2 = SEGS[0]!.clones[1]!;
const W_RUNNER = SEGS[0]!.finalPlayer;
const K_ECHO_1 = SEGS[1]!.clones[0]!;

/** Echo 2's Warren route up to the bat room, the bat stunned at L's foot. */
const TO_BAT = upTo(
  W_ECHO_2.actions,
  (a) => a.kind === 'waitForBat' && a.minY !== undefined
);
/** Your Warren route up to the bat room's doorway. */
const RUNNER_TO_BAT_ROOM = upTo(W_RUNNER, (a) => a.kind === 'waitForBat');

/** The chamber without one creature (`sentinels`, `mites`, …). */
const without = (
  field: 'sentinels' | 'mites' | 'bats' | 'turrets' | 'rooks',
  id: string
): LevelDef => ({
  ...DAILY_028,
  [field]: (DAILY_028[field] ?? []).filter((c: { id: string }) => c.id !== id),
});

void describe('Daily 28 (Hunting Grounds): the food chain', () => {
  void it('lights the beacon, then escapes; both echoes needed in each segment, none dies', () => {
    const parts = SEGS.map((seg, i) => {
      const { sol, v } = run(i, seg.clones, seg.finalPlayer);
      assert.equal(v.escaped, true, `segment ${i}`);
      const { sim, at } = replay(i, seg.clones, seg.finalPlayer);
      assert.ok(
        sim.ghosts.every((g) => g.alive),
        `segment ${i}: no echo dies`
      );
      assert.equal(
        Object.keys(at).some((e) => e.startsWith('clone-')),
        false,
        `segment ${i}: no clone event`
      );
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, k) => k !== drop);
        assert.equal(
          verifyRun(DAILY_028, fewer, sol.winningInputs, { segment: i })
            .escaped,
          false,
          `segment ${i}: echo ${drop + 1} is needed`
        );
      }
      return { ghostRuns: sol.ghostRuns, winningInputs: sol.winningInputs };
    });
    assert.equal(verifySegmentedRun(DAILY_028, parts).escaped, true);
  });

  void it('uses every creature: H1 smashes pin A, the leashed mite holds BM, the bat is a step, S holds GS', () => {
    const { at } = replay(0, SEGS[0]!.clones, SEGS[0]!.finalPlayer);
    assert.ok(
      at['crate-smashed:pin-a:h1:620:440']! < at['switch-off:p-a']! + 1
    );
    assert.ok(at['hound-off-edge:h1'] !== undefined, 'H1 falls into gutter 1');
    assert.ok(at['chain-tied:1:post:tm'] !== undefined, 'echo 2 ties the mite');
    assert.ok(at['switch-on:p-m']! < at['mite-chewed-free:m']!);
    assert.ok(at['bat-landed:bt'] !== undefined);
    assert.ok(at['sentinel-stunned:s']! < at['beacon-lit:0']!);
    assert.ok(at['switch-on:p-s']! <= at['beacon-lit:0']!);
  });

  void it('uses every creature: T keeps TB lit from PT2, R holds BC, H2 smashes pin X and falls', () => {
    const { at } = replay(1, SEGS[1]!.clones, SEGS[1]!.finalPlayer);
    assert.ok(at['turret-locked:t'] !== undefined);
    assert.ok(at['target-lit:tb'] !== undefined);
    assert.ok(at['rook-topple:r:2600'] !== undefined, 'the block lands on HP');
    assert.ok(at['switch-on:hp'] !== undefined);
    assert.ok(at['crate-smashed:pin-x:h2:3060:440'] !== undefined);
    assert.ok(at['sentinel-lost:h2'] !== undefined, 'H2 runs off into C2');
  });

  void it('breaks without any one creature', () => {
    const cases: Array<[number, LevelDef, string]> = [
      [0, without('sentinels', 'h1'), 'no hound: pin A stands'],
      [0, without('mites', 'm'), 'no mite: BM never spans C1'],
      [0, without('bats', 'bt'), 'no bat: no step to L'],
      [0, without('sentinels', 's'), 'no sentinel: GS stays shut'],
      [1, without('turrets', 't'), 'no turret: TB never lit'],
      [1, without('rooks', 'r'), 'no rook: BC never spans C2'],
      [1, without('sentinels', 'h2'), 'no hound: pin X holds the door'],
    ];
    for (const [segment, level, why] of cases) {
      const seg = SEGS[segment]!;
      const { v } = run(segment, seg.clones, seg.finalPlayer, level);
      assert.equal(v.escaped, false, why);
    }
  });

  void it('L takes the whole stack: neither the bat alone nor an echo on the floor lifts you there', () => {
    // You stun the bat and jump from it.
    const batOnly = replay(
      0,
      [W_ECHO_1],
      [
        ...TO_BAT,
        { kind: 'waitForBat', id: 'bt', minY: 428, maxTicks: 60 },
        { kind: 'jumpTo', x: 1684, holdJumpTicks: 4 },
        { kind: 'jumpTo', x: 1726 },
        { kind: 'jump' },
        { kind: 'runTo', x: 1912 },
      ]
    );
    assert.notEqual(batOnly.sim.status, 'escaped');
    assert.ok(batOnly.sim.player.y + 38 > 400, 'you never reach L');
    // Echo 2 stands on the floor under L; you jump from its head.
    const echoStep = replay(
      0,
      [
        W_ECHO_1,
        {
          actions: [
            ...TO_BAT,
            { kind: 'runTo', x: 1730 },
            { kind: 'wait', ticks: 120 },
          ],
        },
      ],
      [
        ...RUNNER_TO_BAT_ROOM,
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 1712 },
        { kind: 'jumpTo', x: 1730 },
        { kind: 'jump' },
        { kind: 'runTo', x: 1912 },
      ]
    );
    assert.notEqual(echoStep.sim.status, 'escaped');
    assert.ok(echoStep.sim.player.y + 38 >= 400, 'you never reach L');
  });

  void it('only PT2 lines the turret up on TB', () => {
    const lockAt = (x: number) =>
      replay(
        1,
        [],
        [
          ...upTo(K_ECHO_1.actions, (a) => a.kind === 'runTo' && a.x === 2100),
          { kind: 'runTo', x },
          { kind: 'chain', action: 'tie' },
          { kind: 'wait', ticks: 400 },
        ]
      ).at;
    const pt1 = lockAt(2004);
    assert.ok(pt1['chain-tied:-1:post:pt1'] !== undefined);
    assert.ok(pt1['turret-fired:t'] !== undefined);
    assert.equal(pt1['target-lit:tb'], undefined, 'from PT1 the bolts miss');
    const pt2 = lockAt(2100);
    assert.ok(pt2['chain-tied:-1:post:pt2'] !== undefined);
    assert.ok(pt2['target-lit:tb'] !== undefined);
  });

  void it('a reel never pulls pin X from its cup', () => {
    const level: LevelDef = {
      ...DAILY_028,
      rooks: [],
      sentinels: DAILY_028.sentinels.filter((s) => s.id !== 'h2'),
      segments: [
        DAILY_028.segments![0]!,
        { ...DAILY_028.segments![1]!, spawn: { x: 3006, y: 402 } },
      ],
    };
    const { sim, at } = replay(
      1,
      [],
      [
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'wait', ticks: 20 },
      ],
      level
    );
    assert.ok(at['chain-hooked:-1:crate:pin-x'] !== undefined);
    const pin = sim.crates.find((c) => c.id === 'pin-x')!;
    assert.deepEqual([pin.x, pin.y], [3040, 420]);
    assert.equal(sim.activeSwitches['p-x'], true);
  });

  void it('no swing out of C2 on bolted pin X: the chasm beam takes you first', () => {
    // Rook gone, so you can reach C2's edge; leap and throw at X as you fall.
    const level: LevelDef = { ...DAILY_028, rooks: [] };
    const leap = (k: number, beam: boolean) =>
      replay(
        1,
        [K_ECHO_1],
        [
          { kind: 'runTo', x: 2600 },
          { kind: 'waitUntil', tick: 200 },
          { kind: 'face', dir: 1 },
          { kind: 'runTo', x: 2712 },
          { kind: 'jumpTo', x: 3100, maxTicks: k },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'reel', ticks: 40 },
          { kind: 'pump', times: 3, dir: 1 },
          { kind: 'chain', action: 'release' },
          { kind: 'jumpTo', x: 3020 },
          { kind: 'runTo', x: 3720 },
        ],
        beam ? level : { ...level, lasers: [] }
      );
    // Without the beam the swing lands you on the exit platform.
    const open = leap(51, false);
    assert.ok(open.at['chain-hooked:-1:crate:pin-x'] !== undefined);
    assert.ok(open.sim.player.x + 14 > 3000 && open.sim.player.y + 38 <= 440);
    for (const k of [49, 50, 51, 52, 53]) {
      const { sim, at } = leap(k, true);
      assert.notEqual(sim.status, 'escaped');
      assert.equal(at['swing-start:-1'], undefined, `throw after ${k}`);
    }
  });

  void it('rests every plate and the exit on a platform (the chamber validator)', () => {
    for (const sw of DAILY_028.switches) {
      const tops = DAILY_028.platforms
        .filter((p) => p.style !== 'bridge' && p.y === sw.y)
        .sort((a, b) => a.x - b.x);
      let reach = sw.x;
      for (const p of tops) {
        if (p.x <= reach && p.x + p.width > reach) reach = p.x + p.width;
      }
      assert.ok(reach >= sw.x + sw.width, `switch ${sw.id}`);
    }
    const ex = DAILY_028.exit;
    assert.ok(
      DAILY_028.platforms.some(
        (p) =>
          p.style !== 'bridge' &&
          p.y === ex.y &&
          ex.x >= p.x + 20 &&
          ex.x <= p.x + p.width - 20
      )
    );
    const ids = new Set([
      ...DAILY_028.switches.map((s) => s.id),
      ...(DAILY_028.targets ?? []).map((t) => t.id),
    ]);
    for (const p of DAILY_028.platforms) {
      if (p.controlledBySwitchId) assert.ok(ids.has(p.controlledBySwitchId));
    }
    for (const id of ex.requiredSwitchIds) assert.ok(ids.has(id));
  });
});
