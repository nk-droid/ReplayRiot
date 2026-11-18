import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { STAGE_120, STAGE_120_SOLUTION } from '../shared/chambers/stage120';
import {
  chainEnds,
  heldChain,
  runChainWaypoint,
  type ChainWaypoint,
} from '../shared/chain';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { VENT_LIFT, draftVy, type VentDef } from '../shared/vents';

/** V: a 60 px column over the floor (x 240–300), its top at y 120. */
const V: VentDef = { id: 'v', rect: { x: 240, y: 120, w: 60, h: 300 } };

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'vent-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  spawn: { x: 100, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
    // A shelf east of the column, 20 px under its top edge.
    { id: 'shelf', x: 300, y: 140, width: 220, height: 20, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 880,
    y: 420,
    width: 40,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  vents: [V],
  ...extra,
});

const feet = (sim: SimulationState): number => sim.player.y + ACTOR_HEIGHT;

const step = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number
): void => {
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
  }
};

/** Walk the runner to centre x (within 3 px). */
const walkTo = (sim: SimulationState, x: number): void => {
  for (let i = 0; i < 400; i += 1) {
    const cx = sim.player.x + 14;
    if (Math.abs(cx - x) <= 3) return;
    stepSimulation(sim, cx < x ? INPUT_RIGHT : INPUT_LEFT);
  }
};

const chain = (sim: SimulationState, a: ChainWaypoint): boolean =>
  runChainWaypoint(sim, a, (inp) => {
    stepSimulation(sim, inp);
    return sim.status === 'running';
  });

void describe('Updraft vents', () => {
  void it('draftVy: 690 px/s² up, capped at the force; a faster rise slows to it', () => {
    assert.equal(VENT_LIFT, 690);
    assert.equal(draftVy(0, 200), -11.5);
    assert.equal(draftVy(-195, 200), -200);
    assert.ok(Math.abs(draftVy(-300, 200) - (-300 + 1150 / 60)) < 1e-9);
    assert.equal(draftVy(-205, 200), -200);
    assert.ok(Math.abs(draftVy(640, 200) - (640 - 11.5)) < 1e-9);
  });

  void it('lifts the runner off the grate at up to 200 px/s; it bobs around the top edge', () => {
    const sim = createInitialSimulation(room(), []);
    walkTo(sim, 270);
    assert.ok(!sim.player.onGround || feet(sim) === 420);
    let fastest = 0;
    let top = -1;
    for (let i = 0; i < 400; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      fastest = Math.min(fastest, sim.player.vy);
      assert.equal(sim.player.onGround, false, `grounded at ${sim.tick}`);
      if (top < 0 && feet(sim) <= 120) top = sim.tick;
    }
    assert.equal(fastest, -200);
    // 300 px from the grate: about 1.6 s.
    assert.ok(top > 0 && top - 40 <= 100, `reached the top at ${top}`);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 240; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      lo = Math.min(lo, feet(sim));
      hi = Math.max(hi, feet(sim));
    }
    // Feet bob from ~17 px above the top edge to ~30 px below it.
    assert.ok(lo >= 100 && lo <= 110, `highest feet ${lo}`);
    assert.ok(hi >= 135 && hi <= 152, `lowest feet ${hi}`);
  });

  void it('no jump while floating; step sideways to leave the column onto a shelf', () => {
    const sim = createInitialSimulation(room(), []);
    walkTo(sim, 270);
    step(sim, INPUT_NONE, 150);
    const vy = sim.player.vy;
    stepSimulation(sim, INPUT_JUMP);
    // No −495 take-off: just the draft (or gravity over the top edge).
    assert.ok(sim.player.vy > -250, `vy ${vy} → ${sim.player.vy}`);
    step(sim, INPUT_NONE, 2);
    let landed = false;
    for (let i = 0; i < 90 && !landed; i += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      landed = sim.player.onGround && sim.player.groundId === 'shelf';
    }
    assert.ok(landed, 'drifted onto the shelf');
    assert.equal(feet(sim), 140);
  });

  void it('a wooden crate pushed onto the grate rises and bobs; an iron one stays down', () => {
    const level = room({
      spawn: { x: 120, y: 382 },
      crates: [
        { id: 'w', x: 180, y: 380, size: 40 },
        { id: 'i', x: 600, y: 380, size: 40, material: 'iron' },
      ],
      vents: [V, { id: 'v2', rect: { x: 590, y: 120, w: 60, h: 300 } }],
    });
    const sim = createInitialSimulation(level, []);
    walkTo(sim, 210); // pushes the crate's centre into the column
    step(sim, INPUT_NONE, 150);
    const w = sim.crates.find((c) => c.id === 'w')!;
    const iron = sim.crates.find((c) => c.id === 'i')!;
    assert.ok(w.y + 40 < 160, `wooden crate bottom ${w.y + 40}`);
    assert.equal(iron.y, 380);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 120; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      lo = Math.min(lo, w.y + 40);
      hi = Math.max(hi, w.y + 40);
    }
    assert.ok(lo < 120 && hi > 120 && hi < 155, `crate bob ${lo}–${hi}`);
  });

  void it('a feral (Medium) walks the grate unlifted', () => {
    const level = room({ spawn: { x: 256, y: 382 } });
    const rec = createInitialSimulation(level, []);
    step(rec, INPUT_NONE, 60);
    const run = buildGhostRunFromState(rec, 'echo', 1);
    const sim = createInitialSimulation(level, [run]);
    sim.ghosts[0]!.strain = 'feral';
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim, INPUT_LEFT);
      assert.equal(sim.ghosts[0]!.y, 382, `feral lifted at ${sim.tick}`);
    }
    // ...while the runner, standing on the same grate, rose.
    assert.ok(sim.player.y < 382 || sim.player.x < 240);
  });

  void it('water wins: a swimmer and a floating crate under a column stay the water’s', () => {
    const level = room({
      spawn: { x: 516, y: 382 },
      water: [{ id: 'pool', x: 400, y: 300, width: 300, height: 120 }],
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
      ],
      crates: [{ id: 'f', x: 600, y: 280, size: 40 }],
      vents: [{ id: 'wet', rect: { x: 500, y: 100, w: 140, h: 320 } }],
    });
    const sim = createInitialSimulation(level, []);
    step(sim, INPUT_NONE, 120);
    const f = sim.crates.find((c) => c.id === 'f')!;
    assert.equal(f.y, 280); // its float line: top 20 px over the surface
    assert.ok(sim.player.y + 19 > 300, 'still swimming (centre under)');
  });

  void it('a breaching swimmer is lifted once its centre is out of the water', () => {
    const level = room({
      spawn: { x: 516, y: 382 },
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
      ],
      water: [{ id: 'pool', x: 400, y: 340, width: 300, height: 80 }],
      vents: [{ id: 'wet', rect: { x: 500, y: 100, w: 60, h: 320 } }],
    });
    const sim = createInitialSimulation(level, []);
    step(sim, INPUT_NONE, 20);
    // Stroke up until the draft has us.
    for (let i = 0; i < 60; i += 1) {
      stepSimulation(sim, i % 8 === 0 ? INPUT_JUMP : INPUT_NONE);
    }
    step(sim, INPUT_NONE, 120);
    assert.ok(feet(sim) < 160, `feet ${feet(sim)}`);
  });

  void it('from a draft a chain never hoists: a crate hooked below holds you at length; a reel hauls you down', () => {
    const level = room({
      spawn: { x: 300, y: 382 },
      chain: { tier: 3, ratchet: true },
      crates: [{ id: 'c', x: 160, y: 380, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    stepSimulation(sim, INPUT_LEFT);
    assert.ok(chain(sim, { kind: 'chain', action: 'fire' }));
    const c = heldChain(sim, sim.player);
    assert.equal(c?.phase, 'attached');
    // Into the column, holding the chain.
    walkTo(sim, 270);
    step(sim, INPUT_NONE, 180);
    const crate = sim.crates[0]!;
    assert.equal(crate.y, 380, 'the crate stays on the floor');
    const held = heldChain(sim, sim.player)!;
    const ends = chainEnds(sim, held)!;
    const d = Math.hypot(
      ends.holder.x - ends.target.x,
      ends.holder.y - ends.target.y
    );
    assert.ok(
      d <= held.length + 1,
      `held at its length (${d}, ${held.length})`
    );
    assert.ok(feet(sim) > 200, `held below the top (feet ${feet(sim)})`);
    // Reeling from the draft hauls you down to it.
    const before = feet(sim);
    assert.ok(chain(sim, { kind: 'chain', action: 'reel', ticks: 20 }));
    assert.equal(crate.y, 380);
    assert.ok(
      feet(sim) > before + 20,
      `hauled down (${before} → ${feet(sim)})`
    );
  });

  void it('from a shelf you reel a floating crate sideways out of a column; it lands on the shelf', () => {
    const level = room({
      spawn: { x: 440, y: 102 },
      chain: { tier: 3, ratchet: true },
      crates: [{ id: 'c', x: 640, y: 380, size: 40 }],
      // Its top 30 px over the shelf: the crate's bob clears the shelf.
      vents: [{ id: 'v2', rect: { x: 640, y: 110, w: 40, h: 310 } }],
    });
    const sim = createInitialSimulation(level, []);
    step(sim, INPUT_NONE, 150);
    const crate = sim.crates[0]!;
    assert.ok(crate.y + 40 < 155, 'it floats at the column top');
    // Face right and throw when the crate spans the hand's line (y 121).
    stepSimulation(sim, INPUT_RIGHT);
    for (let i = 0; i < 120; i += 1) {
      if (crate.y <= 121 && crate.y + 40 >= 125 && crate.vy > 0) break;
      stepSimulation(sim, INPUT_NONE);
    }
    assert.ok(chain(sim, { kind: 'chain', action: 'fire' }));
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
    assert.ok(chain(sim, { kind: 'chain', action: 'reel', ticks: 30 }));
    assert.ok(chain(sim, { kind: 'chain', action: 'release' }));
    step(sim, INPUT_NONE, 60);
    assert.equal(crate.y + 40, 140, `rests on the shelf (x ${crate.x})`);
    assert.ok(crate.x + 20 < 520);
  });

  void it('a crate bound into a draft rises only until its link is taut (Bind)', () => {
    const level = room({
      spawn: { x: 300, y: 382 },
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
      ],
      chain: { tier: 3, ratchet: true, tempered: true, bind: true },
      rings: [{ id: 'r', x: 520, y: 401, mount: 'wall' }],
      crates: [{ id: 'c', x: 140, y: 380, size: 40 }],
      vents: [{ id: 'v', rect: { x: 180, y: 120, w: 60, h: 300 } }],
    });
    const sim = createInitialSimulation(level, []);
    stepSimulation(sim, INPUT_LEFT);
    assert.ok(chain(sim, { kind: 'chain', action: 'fire' }));
    // Walk back east: the hooked crate is dragged onto the grate.
    step(sim, INPUT_RIGHT, 12);
    assert.ok(chain(sim, { kind: 'chain', action: 'bind' }));
    const bind = sim.chain!.chains.find((c) => c.phase === 'tied')!;
    assert.ok(bind, 'bound to the ring');
    for (let i = 0; i < 180; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const ends = chainEnds(sim, bind)!;
      const d = Math.hypot(
        ends.holder.x - ends.target.x,
        ends.holder.y - ends.target.y
      );
      assert.ok(d <= bind.length + 1, `link stretched to ${d}`);
    }
    assert.ok(sim.crates[0]!.y > 300, `held low (${sim.crates[0]!.y})`);
  });

  void it('a loose arrow in a column rises and stops under stone', () => {
    const level = room({
      platforms: [
        { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
        { id: 'lid', x: 230, y: 180, width: 80, height: 20, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(level, []);
    sim.pickups.push({
      id: 99,
      kind: 'stun',
      x: 270,
      y: 420,
      vy: 0,
      ticksLeft: 300,
    });
    step(sim, INPUT_NONE, 120);
    assert.equal(sim.pickups[0]?.y, 200);
  });

  void it('an echo floats exactly as it was recorded', () => {
    const level = room();
    const rec = createInitialSimulation(level, []);
    const path: Array<[number, number]> = [];
    const inputs: InputBitmask[] = [];
    for (let i = 0; i < 300; i += 1) {
      const inp =
        (rec.player.x < 256 && i < 60) || (i > 200 && i < 240)
          ? INPUT_RIGHT
          : INPUT_NONE;
      inputs.push(inp);
      stepSimulation(rec, inp);
      path.push([rec.player.x, rec.player.y]);
    }
    const run = buildGhostRunFromState(rec, 'echo', 1);
    const sim = createInitialSimulation(level, [run]);
    for (let i = 0; i < 300; i += 1) {
      stepSimulation(sim, INPUT_LEFT);
      const g = sim.ghosts[0]!;
      assert.equal(g.x, path[i]![0], `x at ${i}`);
      assert.equal(g.y, path[i]![1], `y at ${i}`);
    }
    assert.equal(sim.ghosts[0]!.groundId, 'shelf');
  });

  void it('activeInSegments: a vent is dead outside its segments', () => {
    const level = room({
      spawn: { x: 256, y: 382 },
      vents: [{ ...V, activeInSegments: [1] }],
    });
    const off = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    step(off, INPUT_NONE, 30);
    assert.equal(off.player.y, 382);
    const on = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    step(on, INPUT_NONE, 30);
    assert.ok(on.player.y < 382 - 20);
  });
});

/** Stage 120's run from the spawn (no echoes unless given), as the runner. */
const play120 = (
  actions: WaypointAction[],
  clones: typeof STAGE_120_SOLUTION.clones = []
): SimulationState => {
  const sol = solveLevelWithScript(STAGE_120, { clones, finalPlayer: actions });
  const sim = createInitialSimulation(STAGE_120, sol.ghostRuns);
  for (const inp of sol.winningInputs) stepSimulation(sim, inp);
  return sim;
};

void describe('Stage 120 · Updraft Gardens', () => {
  void it('the scripted solution escapes, verifies, and needs both echoes', () => {
    const sol = solveLevelWithScript(STAGE_120, STAGE_120_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_120, sol.ghostRuns, sol.winningInputs).escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      const v = verifyRun(STAGE_120, fewer, sol.winningInputs);
      assert.equal(v.escaped, false, `echo ${drop + 1} not needed`);
    }
    // Nobody dies, and nobody takes the gold.
    const sim = createInitialSimulation(STAGE_120, sol.ghostRuns);
    const events: string[] = [];
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      events.push(...sim.events);
    }
    assert.ok(!events.some((e) => /clone-(died|shot|shattered)/.test(e)));
    assert.ok(events.includes('clone-fractured:0:feral'));
    assert.equal(Boolean(sim.goldFragmentCollected), false);
  });

  void it('the gold: the hidden vent behind the spawn lifts you into the pocket', () => {
    const sim = play120([
      { kind: 'rideVent', x: 50 },
      { kind: 'runTo', x: 110 },
    ]);
    assert.equal(sim.goldFragmentCollected, true);
    // From V1's top, drifting west, the bench and its wall keep you out.
    const west = play120([
      { kind: 'rideVent', x: 270 },
      { kind: 'walk', dir: -1, ticks: 120 },
    ]);
    assert.equal(Boolean(west.goldFragmentCollected), false);
  });

  void it('the crate sits flush in the pit: walking over it, the vent and a hook leave it', () => {
    const sol = solveLevelWithScript(STAGE_120, {
      clones: [STAGE_120_SOLUTION.clones[0]!],
      finalPlayer: [
        { kind: 'wait', ticks: 400 },
        { kind: 'rideVent', x: 270 },
        { kind: 'runTo', x: 470 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 360 },
      ],
    });
    const sim = createInitialSimulation(STAGE_120, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    const c1 = sim.crates.find((c) => c.id === 'c1')!;
    assert.deepEqual([Math.round(c1.x), c1.y], [342, 140]);
    assert.ok(sim.activeSwitches['ug-p1']);
  });

  void it('B-b snaps only from the ledge: no shot from the bed, the throat or TL reaches it', () => {
    const spots: Array<[number, number]> = [];
    for (let x = 1924; x <= 2640; x += 6) spots.push([x, 520]);
    for (let x = 1500; x <= 1892; x += 24) spots.push([x, 160]);
    for (const [x, floor] of spots) {
      for (const dir of [1, -1]) {
        for (const up of [false, true]) {
          const sim = createInitialSimulation(
            { ...STAGE_120, spawn: { x, y: floor - 38 } },
            []
          );
          stepSimulation(sim, dir > 0 ? INPUT_RIGHT : INPUT_LEFT);
          step(sim, INPUT_FIRE, up ? 16 : 1);
          let snapped = false;
          for (let i = 0; i < 90 && sim.status === 'running'; i += 1) {
            stepSimulation(sim, INPUT_NONE);
            snapped ||= sim.events.some((e) => e.startsWith('bloom-snap:b-b'));
          }
          assert.equal(snapped, false, `snapped from ${x},${floor} ${dir}`);
        }
      }
    }
    // Pressed under B-b in the throat, every shot hits iron.
    const sol = solveLevelWithScript(STAGE_120, {
      clones: [STAGE_120_SOLUTION.clones[0]!],
      finalPlayer: STAGE_120_SOLUTION.finalPlayer.slice(0, -1),
    });
    for (const [dir, up] of [
      [1, false],
      [-1, false],
      [1, true],
      [-1, true],
    ] as const) {
      const sim = createInitialSimulation(STAGE_120, sol.ghostRuns);
      for (const inp of sol.winningInputs) stepSimulation(sim, inp);
      assert.equal(sim.player.y + ACTOR_HEIGHT, 230, 'pressed under B-b');
      stepSimulation(sim, dir > 0 ? INPUT_RIGHT : INPUT_LEFT);
      step(sim, INPUT_FIRE, up ? 16 : 1);
      step(sim, INPUT_NONE, 60);
      assert.equal(sim.player.y + ACTOR_HEIGHT, 230, `escaped (${dir}, ${up})`);
    }
  });

  void it('without the archer, a shot from the ledge (standing or mid-jump) shuts B-b too early', () => {
    const fp = STAGE_120_SOLUTION.finalPlayer;
    const upToTL = fp.slice(
      0,
      fp.findIndex((a) => a.kind === 'rideVent' && a.x === 2636)
    );
    const sol = solveLevelWithScript(STAGE_120, {
      clones: [STAGE_120_SOLUTION.clones[0]!],
      finalPlayer: [...upToTL, { kind: 'runTo', x: 1986 }],
    });
    let snaps = 0;
    for (let delay = 0; delay < 240; delay += 12) {
      for (const jump of [false, true]) {
        const sim = createInitialSimulation(STAGE_120, sol.ghostRuns);
        for (const inp of sol.winningInputs) stepSimulation(sim, inp);
        step(sim, INPUT_NONE, delay);
        let fired = false;
        for (let t = 0; t < 600 && sim.status === 'running'; t += 1) {
          const p = sim.player;
          let inp: InputBitmask = INPUT_RIGHT;
          if (!fired) {
            // The shot leaves on the release tick, one step later.
            const next = p.y + 19 + (2 * p.vy) / 60;
            if (!jump) {
              inp = INPUT_FIRE;
              fired = true;
            } else if (t < 2 || p.vy < 0) inp |= INPUT_JUMP;
            else if (next > 180.5 && next < 191.5) {
              inp |= INPUT_FIRE;
              fired = true;
            }
          }
          stepSimulation(sim, inp);
          if (sim.events.some((e) => e.startsWith('bloom-snap:b-b'))) {
            snaps += 1;
          }
        }
        assert.notEqual(sim.status, 'escaped', `delay ${delay} jump ${jump}`);
        assert.ok(sim.player.y + ACTOR_HEIGHT >= 230);
      }
    }
    assert.ok(snaps >= 20, `the shots did snap it (${snaps})`);
  });
});
