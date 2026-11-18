import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_092, STAGE_092_SOLUTION } from '../shared/chambers/stage092';
import type { LevelDef, WaterDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  FLOAT_PROUD,
  boxTouchesWater,
  clearWaterTarget,
  riseSurfaceY,
  riseTickAt,
  setWaterTarget,
  swimInfo,
  waterActive,
  waterSurfaceY,
} from '../shared/water';

/**
 * A flood shaft: a stone floor at y 500 (x 0–960), a one-way ledge at
 * x 600–760, y 420 with a wooden crate on it, and a flood volume
 * x 40–920, y 100–540 (bed 540, below the floor) that rises at 30 px/s
 * (0.5 px a tick) from tick 60.
 */
const FLOOD: WaterDef = {
  id: 'flood',
  x: 40,
  y: 100,
  width: 880,
  height: 440,
  rise: { pxPerSec: 30, startTick: 60 },
};

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'rise-lab',
  dayLabel: 'Lab',
  title: 'Rise Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  height: 540,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    { id: 'ledge', x: 600, y: 420, width: 160, height: 12, style: 'ledge' },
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
  echoVault: true,
  water: [FLOOD],
  ...patch,
});

const run = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number
): void => {
  for (let i = 0; i < ticks; i += 1) stepSimulation(sim, input);
};

const near = (a: number, b: number, eps = 1e-6): boolean =>
  Math.abs(a - b) < eps;

void describe('rising water: the surface', () => {
  void it('is dry until startTick, then climbs pxPerSec/60 a tick to its stop', () => {
    assert.equal(riseSurfaceY(FLOOD, 0), 540);
    assert.equal(riseSurfaceY(FLOOD, 60), 540);
    assert.equal(riseSurfaceY(FLOOD, 61), 539.5);
    assert.equal(riseSurfaceY(FLOOD, 140), 500);
    // 440 px at 0.5 px/tick: full at tick 940, and it stays there.
    assert.equal(riseSurfaceY(FLOOD, 940), 100);
    assert.equal(riseSurfaceY(FLOOD, 5000), 100);
    // toY stops it lower; startY starts it higher.
    const capped: WaterDef = {
      ...FLOOD,
      startY: 400,
      rise: { pxPerSec: 40, startTick: 0, toY: 300 },
    };
    assert.equal(riseSurfaceY(capped, 0), 400);
    assert.ok(near(riseSurfaceY(capped, 30), 380));
    assert.equal(riseSurfaceY(capped, 600), 300);
  });

  void it('riseTickAt gives the first tick the surface is at or above a line', () => {
    assert.equal(riseTickAt(FLOOD, 500), 140);
    assert.equal(riseTickAt(FLOOD, 540), 0);
    assert.equal(riseTickAt(FLOOD, 99), null);
    const fast: WaterDef = { ...FLOOD, rise: { pxPerSec: 40, startTick: 60 } };
    // 40 px/s = 2/3 px a tick: 80 px takes 120 ticks.
    const t = riseTickAt(fast, 460);
    assert.equal(t, 180);
    assert.ok(riseSurfaceY(fast, 180) <= 460);
    assert.ok(riseSurfaceY(fast, 179) > 460);
  });

  void it('a state at tick t shows the surface at t (the tide convention)', () => {
    const sim = createInitialSimulation(lab(), []);
    for (let t = 0; t < 300; t += 1) {
      assert.equal(waterSurfaceY(sim, 'flood'), riseSurfaceY(FLOOD, sim.tick));
      stepSimulation(sim, INPUT_NONE);
    }
  });

  void it('a sluice target overrides the rise; clearing it hands it back', () => {
    const sim = createInitialSimulation(lab(), []);
    run(sim, INPUT_NONE, 100);
    assert.equal(waterSurfaceY(sim, 'flood'), 520);
    setWaterTarget(sim, 'flood', 530, 1);
    run(sim, INPUT_NONE, 20);
    assert.equal(waterSurfaceY(sim, 'flood'), 530);
    clearWaterTarget(sim, 'flood');
    run(sim, INPUT_NONE, 1);
    assert.equal(waterSurfaceY(sim, 'flood'), riseSurfaceY(FLOOD, sim.tick));
  });
});

void describe('rising water: segments', () => {
  const SEGMENTED = (): LevelDef =>
    lab({
      water: [
        { ...FLOOD, id: 'a', segment: 0 },
        { ...FLOOD, id: 'b', segment: [1, 2], startY: 520 },
      ],
    });

  void it('waterActive reads a number or a list', () => {
    assert.equal(waterActive(FLOOD, 3), true);
    assert.equal(waterActive({ ...FLOOD, segment: 1 }, 1), true);
    assert.equal(waterActive({ ...FLOOD, segment: 1 }, 0), false);
    assert.equal(waterActive({ ...FLOOD, segment: [1, 2] }, 2), true);
    assert.equal(waterActive({ ...FLOOD, segment: [1, 2] }, 0), false);
  });

  void it('a volume is dry and inert outside its segment, and its clock starts at the segment tick 0', () => {
    for (const segment of [0, 1, 2]) {
      const sim = createInitialSimulation(SEGMENTED(), [], 'hooded-runner', {
        segment,
      });
      run(sim, INPUT_NONE, 200);
      const a = waterSurfaceY(sim, 'a');
      const b = waterSurfaceY(sim, 'b');
      if (segment === 0) {
        assert.equal(a, riseSurfaceY(FLOOD, 200));
        assert.equal(b, 540);
      } else {
        assert.equal(a, 540);
        // From its startY 520, 70 px over 140 ticks of climb.
        assert.equal(b, 450);
      }
      // A sluice can't fill a volume out of its segment.
      const off = segment === 0 ? 'b' : 'a';
      setWaterTarget(sim, off, 300, 5);
      run(sim, INPUT_NONE, 10);
      assert.equal(waterSurfaceY(sim, off), 540);
    }
  });

  void it('an empty volume touches nothing (no contact, no mid-air stroke at its bed line)', () => {
    const sim = createInitialSimulation(
      lab({
        platforms: [
          { id: 'floor', x: 0, y: 560, width: 960, height: 40, style: 'stone' },
        ],
        height: 600,
      }),
      []
    );
    const p = sim.player;
    // Straddling the bed line (540) of the still-dry flood.
    p.x = 300;
    p.y = 520;
    assert.equal(boxTouchesWater(sim, FLOOD, p.x, p.y, 28, 38), false);
    assert.equal(swimInfo(sim, p), null);
  });
});

void describe('rising electric water', () => {
  const LIVE = (): LevelDef =>
    lab({ water: [{ ...FLOOD, lethal: 'electric' }] });

  void it('shatters an echo and kills the runner on the tick it reaches their feet (recording = replay)', () => {
    // Record: stand on the floor (feet 500) until the flood takes you.
    const rec = createInitialSimulation(LIVE(), []);
    run(rec, INPUT_NONE, 400);
    assert.equal(rec.status, 'failed');
    assert.equal(rec.failCause, 'arc');
    // The surface passes 500 between ticks 140 and 141.
    assert.equal(rec.tick, 140);
    const ghost = buildGhostRunFromState(rec, 'lab', 1);
    // Replay it as an echo while the runner waits on the crate.
    const sim = createInitialSimulation(LIVE(), [ghost]);
    run(sim, INPUT_NONE, 145);
    const g = sim.ghosts[0]!;
    assert.equal(g.alive, false);
    assert.equal(g.fate, 'shattered');
    assert.equal(g.fateTick, 140);
    assert.ok(sim.events.some((e) => e.startsWith('clone-shocked:0:flood')));
  });

  void it('a crate on a ledge waits dry, floats off when the water reaches it, and keeps its rider dry', () => {
    const level = lab({
      water: [{ ...FLOOD, lethal: 'electric' }],
      crates: [{ id: 'raft', x: 660, y: 380, size: 40 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
        { id: 'ledge', x: 600, y: 420, width: 160, height: 12, style: 'ledge' },
        // A stone throat (32 px gap): the crate jams under it, a body passes.
        { id: 'tl', x: 600, y: 200, width: 62, height: 20, style: 'stone' },
        { id: 'tr', x: 694, y: 200, width: 66, height: 20, style: 'stone' },
      ],
      spawn: { x: 664, y: 342 },
    });
    const sim = createInitialSimulation(level, []);
    const crate = sim.crates[0]!;
    // Not snapped to the bed at tick 0: it stays on its ledge.
    assert.equal(crate.y, 380);
    run(sim, INPUT_NONE, 5);
    assert.equal(sim.player.onGround, true);
    assert.equal(sim.player.y + 38, 380);
    // The surface reaches the ledge (420) at tick 220; the crate lifts
    // once the water is 20 px over it (tick 260).
    run(sim, INPUT_NONE, 250);
    assert.equal(crate.y, 380);
    run(sim, INPUT_NONE, 100);
    assert.ok(near(crate.y, (waterSurfaceY(sim, 'flood') ?? 0) - FLOAT_PROUD));
    assert.ok(crate.y < 380);
    // Riding it: on the crate, dry and alive.
    assert.equal(sim.status, 'running');
    assert.ok(near(sim.player.y + 38, crate.y, 1));
    // The throat stops the crate (top 220) with the rider's head through
    // it; the water closes over the crate and reaches the rider's feet.
    const reach = riseTickAt({ ...FLOOD }, 220);
    assert.ok(reach !== null);
    run(sim, INPUT_NONE, reach - sim.tick - 1);
    assert.equal(crate.y, 220);
    assert.equal(sim.status, 'running');
    run(sim, INPUT_NONE, 2);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'arc');
  });

  void it('a swimmer is not safe in it: the touch kills, swim physics or not', () => {
    const sim = createInitialSimulation(LIVE(), []);
    // Climb onto nothing: jump in place as the water arrives.
    for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
      stepSimulation(sim, i % 30 === 0 ? INPUT_JUMP : INPUT_NONE);
    }
    assert.equal(sim.status, 'failed');
  });

  void it('plain rising water (no lethal) just floods: everyone swims', () => {
    const sim = createInitialSimulation(lab(), []);
    run(sim, INPUT_RIGHT, 300);
    assert.equal(sim.status, 'running');
    assert.ok(swimInfo(sim, sim.player)?.swimming);
  });
});

void describe('stage 92: Spillway', () => {
  type Clone = { roleLabel?: string; actions: WaypointAction[] };
  const part = (i: number) => STAGE_092_SOLUTION.segments![i]!;
  const solve = (seg: number, clones: Clone[], finalPlayer: WaypointAction[]) =>
    solveLevelWithScript(STAGE_092, { clones, finalPlayer }, seg);
  /** Replays a solved segment; true if no echo died. */
  const noEchoDies = (seg: number, sol: ReturnType<typeof solve>): boolean => {
    const sim = createInitialSimulation(
      STAGE_092,
      sol.ghostRuns,
      'hooded-runner',
      {
        segment: seg,
      }
    );
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
    }
    return sim.ghosts.every((g) => g.alive);
  };

  void it('the scripted solution clears all three storeys, verified, and no echo dies', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const sol = solve(seg, part(seg).clones, part(seg).finalPlayer);
      assert.equal(sol.escaped, true, `segment ${seg}: ${sol.failReason}`);
      const v = verifyRun(STAGE_092, sol.ghostRuns, sol.winningInputs, {
        segment: seg,
      });
      assert.equal(v.escaped, true, `segment ${seg} verify`);
      assert.ok(noEchoDies(seg, sol), `segment ${seg}: an echo died`);
    }
  });

  void it('each storey floods only on its own clock', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const sim = createInitialSimulation(STAGE_092, [], 'hooded-runner', {
        segment: seg,
      });
      run(sim, INPUT_NONE, 30);
      for (const w of STAGE_092.water ?? []) {
        const y = waterSurfaceY(sim, w.id);
        if (w.segment === seg) assert.equal(y, riseSurfaceY(w, 30));
        else assert.equal(y, w.y + w.height);
      }
    }
  });

  /** The runner's Chimney script up to (not including) the vault. */
  const chimney = part(1).finalPlayer;
  const vaultAt = chimney.findIndex(
    (a) => a.kind === 'waitUntil' && a.tick > 540
  );
  // Alone on the crate, slits shot, to the jam.
  const ride: WaypointAction[] = [
    ...chimney.slice(0, vaultAt),
    { kind: 'waitUntil', tick: 600 },
  ];

  void it('the Chimney: every slit is needed (each holds one lock gate)', () => {
    const fires = chimney
      .map((a, i) => (a.kind === 'fire' ? i : -1))
      .filter((i) => i >= 0);
    assert.equal(fires.length, 4);
    for (const skip of fires) {
      const sol = solve(
        1,
        part(1).clones,
        chimney.filter((_, i) => i !== skip)
      );
      assert.equal(sol.escaped, false, `without shot ${skip}`);
    }
  });

  void it('the Chimney: alone on the crate you are stranded under L6', () => {
    for (const out of [
      [
        { kind: 'jumpTo', x: 690 },
        { kind: 'jumpTo', x: 600 },
      ],
      [
        { kind: 'jumpTo', x: 750 },
        { kind: 'jumpTo', x: 800 },
      ],
      [{ kind: 'jump', holdJumpTicks: 18 }],
    ] satisfies WaypointAction[][]) {
      const sol = solve(1, [], [...ride, ...out, { kind: 'runTo', x: 100 }]);
      assert.equal(sol.escaped, false);
    }
  });

  void it('the Chimney: an echo standing on the crate (no vault) is not enough', () => {
    // It rides to the jam and stands there (a recording that ends early
    // would be a paradox snag, not this test).
    const echo: Clone = {
      actions: part(1).clones[0]!.actions.map((a) =>
        a.kind === 'jump' ? { kind: 'wait', ticks: 80 } : a
      ),
    };
    // The runner shoots every slit and jumps off its head at the jam.
    const sol = solve(1, [echo], chimney);
    assert.equal(sol.escaped, false);
    assert.ok(noEchoDies(1, sol));
  });

  void it('the Hatch: the runner on P3 can’t climb, and one echo can’t do both jobs', () => {
    const stall = part(2).clones[1]!;
    const fin = part(2).finalPlayer.map((a) =>
      a.kind === 'waitForClone' ? { ...a, clone: 0 } : a
    );
    // P3 under your own feet first: the hatch shuts as you leave it.
    const onPlate = solve(2, [stall], [{ kind: 'runTo', x: 520 }, ...fin]);
    assert.equal(onPlate.escaped, false);
    // One echo vaults you up the shaft, then walks to P3: the static
    // locks the mount.
    const both = solve(
      2,
      [
        {
          actions: [
            { kind: 'runTo', x: 290 },
            { kind: 'wait', ticks: 15 },
            { kind: 'jump', holdJumpTicks: 18 },
            { kind: 'runTo', x: 520 },
          ],
        },
      ],
      [
        { kind: 'runTo', x: 240 },
        { kind: 'waitUntil', tick: 20 },
        { kind: 'jumpTo', x: 290 },
        { kind: 'waitUntil', tick: 95 },
        { kind: 'jumpTo', x: 340 },
        ...fin.slice(fin.findIndex((a) => a.kind === 'runTo' && a.x === 540)),
      ]
    );
    assert.equal(both.escaped, false);
    // An echo vaulting you from beside P3 hits the roof.
    const atPlate = solve(
      2,
      [
        {
          actions: [
            { kind: 'runTo', x: 520 },
            { kind: 'wait', ticks: 30 },
            { kind: 'jump', holdJumpTicks: 18 },
          ],
        },
      ],
      [
        { kind: 'runTo', x: 470 },
        { kind: 'waitUntil', tick: 112 },
        { kind: 'jumpTo', x: 520 },
        { kind: 'waitUntil', tick: 140 },
        { kind: 'jump', holdJumpTicks: 18 },
        { kind: 'jumpTo', x: 600 },
        { kind: 'runTo', x: 760, maxTicks: 300 },
      ]
    );
    assert.equal(atPlate.escaped, false);
  });

  void it('the niche gold: stepped into off echo A’s head as it passes, then back on, and you still escape', () => {
    // Between slits 2 and 3: in at 5.7 s, out before the niche floods.
    const fin = part(1).finalPlayer;
    const slit3 = fin.findIndex(
      (a) => a.kind === 'waitUntil' && a.tick === 431
    );
    const route: WaypointAction[] = [
      ...fin.slice(0, slit3),
      { kind: 'waitUntil', tick: 342 },
      { kind: 'runTo', x: 790, maxTicks: 40 },
      { kind: 'jumpTo', x: 720 },
      ...fin.slice(slit3),
    ];
    const sol = solve(1, part(1).clones, route);
    assert.equal(sol.escaped, true);
    const sim = createInitialSimulation(
      STAGE_092,
      sol.ghostRuns,
      'hooded-runner',
      {
        segment: 1,
      }
    );
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
    }
    assert.equal(sim.goldFragmentCollected, true);
    assert.ok(sim.ghosts.every((g) => g.alive));
    // The main path (echo A included) leaves it.
    const main = solve(1, part(1).clones, fin);
    const plain = createInitialSimulation(
      STAGE_092,
      main.ghostRuns,
      'hooded-runner',
      {
        segment: 1,
      }
    );
    for (const inp of main.winningInputs) {
      if (plain.status !== 'running') break;
      stepSimulation(plain, inp);
    }
    assert.equal(plain.goldFragmentCollected, false);
  });
});
