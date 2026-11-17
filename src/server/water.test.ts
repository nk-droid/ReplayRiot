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
import { chainOwner, heldChain } from '../shared/chain';
import { STAGE_081, STAGE_081_SOLUTION } from '../shared/chambers/stage081';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  SHOT_SPEED,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  FLOAT_PROUD,
  actorInWater,
  setWaterTarget,
  tideSurfaceY,
  waterSurfaceY,
  type TideDef,
} from '../shared/water';

/**
 * A harbor lab: a stone bank on the left (top y 380, x 0–300), a pool
 * x 300–1200 (surface y 400, bed y 520, 120 deep), a stone bank on the
 * right (top y 380, x 1200+). Chain II with the ratchet, Echo Vault on.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'water-lab',
  dayLabel: 'Lab',
  title: 'Water Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  width: 1440,
  spawn: { x: 200, y: 342 },
  platforms: [
    { id: 'bank', x: 0, y: 380, width: 300, height: 160, style: 'stone' },
    { id: 'bed', x: 300, y: 520, width: 900, height: 20, style: 'stone' },
    { id: 'rb', x: 1200, y: 380, width: 240, height: 160, style: 'stone' },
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
  chain: { tier: 2, ratchet: true },
  water: [{ id: 'w', x: 300, y: 400, width: 900, height: 120 }],
  ...patch,
});

const run = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number
): void => {
  for (let i = 0; i < ticks; i += 1) stepSimulation(sim, input);
};

/** Strokes on every 8th tick while holding `dir`, for `ticks`. */
const spamStrokes = (
  sim: SimulationState,
  dir: InputBitmask,
  ticks: number,
  until: () => boolean = () => false
): void => {
  for (let i = 0; i < ticks && !until(); i += 1) {
    stepSimulation(sim, dir | (i % 8 === 0 ? INPUT_JUMP : 0));
  }
};

const DOCK_TIDE: TideDef = { lowY: 470, highY: 300, periodTicks: 720 };

void describe('tide', () => {
  void it('is low at phase 0 and high half a period later', () => {
    assert.ok(Math.abs(tideSurfaceY(DOCK_TIDE, 0) - 470) < 1e-6);
    assert.ok(Math.abs(tideSurfaceY(DOCK_TIDE, 180) - 385) < 1e-6);
    assert.ok(Math.abs(tideSurfaceY(DOCK_TIDE, 360) - 300) < 1e-6);
    assert.ok(Math.abs(tideSurfaceY(DOCK_TIDE, 540) - 385) < 1e-6);
    assert.ok(Math.abs(tideSurfaceY(DOCK_TIDE, 720) - 470) < 1e-6);
    // phaseTicks shifts the clock.
    const late = { ...DOCK_TIDE, phaseTicks: 360 };
    assert.ok(Math.abs(tideSurfaceY(late, 0) - 300) < 1e-6);
  });

  void it('a state at tick t shows the tide at t, and a floating crate rides it with its rider', () => {
    const sim = createInitialSimulation(
      lab({
        water: [
          { id: 'w', x: 300, y: 300, width: 900, height: 220, tide: DOCK_TIDE },
        ],
        // Placed above the low water: it snaps onto its float line.
        crates: [{ id: 'raft', x: 600, y: 410, size: 40 }],
        spawn: { x: 606, y: 300 },
      }),
      []
    );
    assert.ok(Math.abs(sim.crates[0]!.y - (470 - FLOAT_PROUD)) < 1e-6);
    run(sim, INPUT_NONE, 40);
    assert.ok(sim.player.onGround, 'the runner stands on the raft');
    let dropped = 0;
    for (let t = 40; t < 720; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      const surface = waterSurfaceY(sim, 'w')!;
      assert.ok(Math.abs(surface - tideSurfaceY(DOCK_TIDE, sim.tick)) < 1e-6);
      assert.ok(Math.abs(sim.crates[0]!.y - (surface - FLOAT_PROUD)) < 1e-9);
      if (!sim.player.onGround) dropped += 1;
      assert.ok(Math.abs(sim.player.y + 38 - sim.crates[0]!.y) < 1);
    }
    assert.equal(dropped, 0, 'the rider never leaves the raft');
  });
});

void describe('swimming', () => {
  void it('a stroke in open water rises about 95 px; walking the bed is 153 px/s', () => {
    const sim = createInitialSimulation(lab({ spawn: { x: 600, y: 482 } }), []);
    run(sim, INPUT_NONE, 5);
    assert.ok(sim.player.onGround);
    assert.ok(actorInWater(sim, sim.player));
    const y0 = sim.player.y;
    let top = y0;
    for (let i = 0; i < 90; i += 1) {
      stepSimulation(sim, INPUT_JUMP);
      top = Math.min(top, sim.player.y);
    }
    assert.ok(y0 - top > 90 && y0 - top < 100, `rose ${y0 - top}`);
    run(sim, INPUT_NONE, 90);
    const x0 = sim.player.x;
    run(sim, INPUT_RIGHT, 60);
    assert.ok(Math.abs(sim.player.x - x0 - 152.75) < 1e-6);
  });

  void it('sinks at water gravity, never faster than 200 px/s', () => {
    // Dropped from the left bank's height into the pool.
    const sim = createInitialSimulation(lab({ spawn: { x: 600, y: 200 } }), []);
    // (The tick it plunges in it still has its air speed; then it's cut.)
    let maxIn = 0;
    let wasIn = false;
    for (let i = 0; i < 120; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      const isIn = actorInWater(sim, sim.player) !== null;
      if (wasIn && isIn) maxIn = Math.max(maxIn, sim.player.vy);
      wasIn = isIn;
    }
    assert.ok(maxIn <= 200 + 1e-9);
    assert.ok(sim.player.onGround, 'it reaches the bed');
  });

  void it('the exit leap lifts your feet about 36 px: 30 px exits work, 60 px ones do not', () => {
    // Treading at the surface, best feet height over it.
    const sim = createInitialSimulation(lab({ spawn: { x: 600, y: 420 } }), []);
    let best = -Infinity;
    for (let i = 0; i < 400; i += 1) {
      stepSimulation(sim, i % 8 === 0 ? INPUT_JUMP : INPUT_NONE);
      best = Math.max(best, 400 - (sim.player.y + 38));
    }
    assert.ok(best > 34 && best < 39.2, `feet apex ${best}`);
    const climbs = (h: number): boolean => {
      const s = createInitialSimulation(
        lab({
          spawn: { x: 1120, y: 440 },
          platforms: [
            {
              id: 'bed',
              x: 300,
              y: 520,
              width: 900,
              height: 20,
              style: 'stone',
            },
            {
              id: 'rb',
              x: 1200,
              y: 400 - h,
              width: 240,
              height: 140 + h,
              style: 'stone',
            },
          ],
        }),
        []
      );
      spamStrokes(
        s,
        INPUT_RIGHT,
        600,
        () => s.player.onGround && s.player.x >= 1180
      );
      return s.player.onGround && s.player.y + 38 <= 400 - h + 0.5;
    };
    assert.ok(climbs(20));
    assert.ok(climbs(30));
    assert.ok(!climbs(60));
  });

  void it('a landing stage 10 px under the waterline is dry footing: Jump is a full jump', () => {
    const sim = createInitialSimulation(
      lab({
        platforms: [
          ...lab().platforms,
          { id: 'ls', x: 500, y: 410, width: 80, height: 10, style: 'ledge' },
        ],
        spawn: { x: 520, y: 372 },
      }),
      []
    );
    run(sim, INPUT_NONE, 5);
    assert.ok(sim.player.onGround && !actorInWater(sim, sim.player));
    const y0 = sim.player.y;
    let top = y0;
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim, INPUT_JUMP);
      top = Math.min(top, sim.player.y);
    }
    assert.ok(y0 - top > 100, `jumped ${y0 - top}`);
  });

  void it('a swimming echo is no launch pad (Echo Vault): its rider can only ride', () => {
    // Echo: dives in and strokes up under the runner standing on its head.
    const level = lab({ spawn: { x: 600, y: 482 } });
    const rec = createInitialSimulation(level, []);
    run(rec, INPUT_NONE, 10);
    for (let i = 0; i < 6; i += 1) {
      stepSimulation(rec, INPUT_JUMP);
      run(rec, INPUT_NONE, 25);
    }
    const echo: GhostRun = buildGhostRunFromState(rec, 'lab', 1);
    // The runner starts on the echo's head (both on the bed: the runner's
    // centre is under water too, so it strokes; lift it above water first).
    const sim = createInitialSimulation(level, [echo]);
    let locked = 0;
    for (let i = 0; i < 160; i += 1) {
      const g = sim.ghosts[0]!;
      // Seat the runner on the echo's head each tick it's in water.
      if (actorInWater(sim, g) && !g.onGround) {
        sim.player.x = g.x;
        sim.player.y = g.y - 38;
        sim.player.vy = 0;
      }
      stepSimulation(sim, i % 2 === 0 ? INPUT_JUMP : INPUT_NONE);
      if (sim.player.rideIdx === 0 && sim.player.mountLocked) locked += 1;
    }
    assert.ok(locked > 0, 'riding a swimming echo locks the rider');
  });
});

void describe('crates in water', () => {
  void it('wood floats 20 px proud, iron sinks to the bed and holds a plate there', () => {
    const sim = createInitialSimulation(
      lab({
        crates: [
          { id: 'wood', x: 500, y: 200, size: 40 },
          { id: 'iron', x: 700, y: 200, size: 40, material: 'iron' },
        ],
        switches: [
          {
            id: 'p',
            x: 690,
            y: 520,
            width: 60,
            color: 'cyan',
            label: 'Plate',
            wirePoints: [],
          },
        ],
      }),
      []
    );
    let on = -1;
    for (let i = 0; i < 200; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (on < 0 && sim.activeSwitches.p) on = sim.tick;
    }
    assert.equal(sim.crates[0]!.y, 400 - FLOAT_PROUD);
    assert.equal(sim.crates[1]!.y, 520 - 40);
    assert.ok(on > 0 && on < 90, `plate on at tick ${on}`);
    // From its centre at the surface to the bed (100 px) iron takes < 1 s.
    const sink = createInitialSimulation(
      lab({
        crates: [{ id: 'iron', x: 700, y: 380, size: 40, material: 'iron' }],
      }),
      []
    );
    let t = 0;
    while (sink.crates[0]!.y < 480 && t < 200) {
      stepSimulation(sink, INPUT_NONE);
      t += 1;
    }
    assert.ok(t > 30 && t < 60, `iron sank 100 px in ${t} ticks`);
  });

  void it('a current drifts swimmers and floating crates; a raft pins against a wall and passes ledges', () => {
    const sim = createInitialSimulation(
      lab({
        platforms: [
          ...lab().platforms,
          // A landing stage in the raft's path: one-way, it never stops it.
          { id: 'ls', x: 800, y: 410, width: 80, height: 10, style: 'ledge' },
        ],
        crates: [
          { id: 'a', x: 500, y: 380, size: 40 },
          { id: 'b', x: 540, y: 380, size: 40 },
        ],
        currents: [{ x: 300, y: 400, width: 900, height: 120, vx: 120 }],
        spawn: { x: 400, y: 460 },
      }),
      []
    );
    const p0 = sim.player.x;
    run(sim, INPUT_NONE, 60);
    assert.ok(Math.abs(sim.crates[0]!.x - 620) < 1e-6);
    assert.ok(Math.abs(sim.crates[1]!.x - 660) < 1e-6);
    assert.ok(Math.abs(sim.player.x - p0 - 120) < 1e-6);
    run(sim, INPUT_NONE, 600);
    assert.equal(sim.crates[1]!.x, 1160);
    assert.equal(sim.crates[0]!.x, 1120);
    assert.equal(sim.crates[0]!.y, 380);
    // Upstream against vx 90: 153 − 90.
    const up = createInitialSimulation(
      lab({
        currents: [{ x: 300, y: 400, width: 900, height: 120, vx: 90 }],
        spawn: { x: 800, y: 482 },
      }),
      []
    );
    run(up, INPUT_NONE, 3);
    const x0 = up.player.x;
    run(up, INPUT_LEFT, 60);
    assert.ok(Math.abs(x0 - up.player.x - 62.75) < 1e-6);
  });

  void it('a swimmer pushing a floating crate stops it at the next crate', () => {
    for (const vx of [0, 120]) {
      const sim = createInitialSimulation(
        lab({
          crates: [
            { id: 'a', x: 1060, y: 380, size: 40 },
            { id: 'b', x: 1160, y: 380, size: 40 },
          ],
          currents: vx ? [{ x: 300, y: 400, width: 900, height: 120, vx }] : [],
          spawn: { x: 990, y: 470 },
        }),
        []
      );
      let pressed = 0;
      for (let i = 0; i < 150; i += 1) {
        stepSimulation(sim, INPUT_RIGHT | (i % 9 === 0 ? INPUT_JUMP : 0));
        const p = sim.player;
        for (const c of sim.crates) {
          const inside =
            p.x + 28 > c.x + 1 &&
            p.x < c.x + c.size - 1 &&
            p.y + 38 > c.y + 4 &&
            p.y + 4 < c.y + c.size;
          assert.ok(!inside, `tick ${sim.tick}: the swimmer is inside ${c.id}`);
        }
        if (sim.crates[0]!.x > 1060) pressed += 1;
        const [a, b] = sim.crates;
        assert.ok(
          a!.x <= b!.x - 40 + 1e-9,
          `tick ${sim.tick}: ${a!.x} into ${b!.x}`
        );
      }
      assert.equal(sim.crates[1]!.x, 1160);
      assert.equal(sim.crates[0]!.x, 1120);
      assert.ok(pressed > 0, 'it was pushed');
    }
  });

  void it('a raft carries its riders downstream', () => {
    const sim = createInitialSimulation(
      lab({
        crates: [{ id: 'a', x: 500, y: 380, size: 40 }],
        currents: [{ x: 300, y: 400, width: 900, height: 120, vx: 120 }],
        spawn: { x: 506, y: 300 },
      }),
      []
    );
    run(sim, INPUT_NONE, 20);
    assert.ok(sim.player.onGround);
    const dx = sim.player.x - sim.crates[0]!.x;
    run(sim, INPUT_NONE, 120);
    assert.ok(sim.player.onGround);
    assert.ok(Math.abs(sim.player.x - sim.crates[0]!.x - dx) < 1e-6);
  });

  void it('a sluice target drives the surface 1 px a tick and floating crates follow', () => {
    const sim = createInitialSimulation(
      lab({
        water: [
          { id: 'w', x: 300, y: 200, width: 900, height: 320, startY: 450 },
        ],
        crates: [{ id: 'a', x: 500, y: 300, size: 40 }],
      }),
      []
    );
    assert.equal(waterSurfaceY(sim, 'w'), 450);
    assert.equal(sim.crates[0]!.y, 430);
    setWaterTarget(sim, 'w', 250, 1);
    run(sim, INPUT_NONE, 100);
    assert.equal(waterSurfaceY(sim, 'w'), 350);
    assert.equal(sim.crates[0]!.y, 330);
    run(sim, INPUT_NONE, 200);
    assert.equal(waterSurfaceY(sim, 'w'), 250);
  });
});

void describe('chains, arrows and replays in water', () => {
  void it('Chain II reels an iron crate to you', () => {
    const sim = createInitialSimulation(
      lab({
        water: [],
        platforms: [
          { id: 'f', x: 0, y: 500, width: 1440, height: 40, style: 'stone' },
        ],
        spawn: { x: 100, y: 462 },
        crates: [{ id: 'i', x: 300, y: 460, size: 40, material: 'iron' }],
      }),
      []
    );
    stepSimulation(sim, INPUT_CHAIN);
    stepSimulation(sim, INPUT_NONE);
    run(sim, INPUT_NONE, 20);
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
    const c0 = sim.crates[0]!.x;
    const p0 = sim.player.x;
    run(sim, INPUT_CHAIN, 30);
    assert.ok(sim.crates[0]!.x < c0 - 100, 'the crate came');
    assert.equal(sim.player.x, p0, 'you stayed');
  });

  void it('a haul through a current nets reel − current, with no swing', () => {
    const sim = createInitialSimulation(
      lab({
        rings: [{ id: 'r', x: 1196, y: 500 }],
        currents: [{ x: 340, y: 400, width: 860, height: 120, vx: -200 }],
        spawn: { x: 1000, y: 482 },
      }),
      []
    );
    stepSimulation(sim, INPUT_CHAIN);
    run(sim, INPUT_NONE, 12);
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
    run(sim, INPUT_CHAIN, 20);
    const x0 = sim.player.x;
    run(sim, INPUT_CHAIN, 10);
    // 6 px a tick along the (nearly level) chain, less the current's 3.33.
    assert.ok(Math.abs((sim.player.x - x0) / 10 - (6 - 200 / 60)) < 0.01);
    assert.equal(chainOwner(sim, sim.player)?.swing ?? null, null);
  });

  void it('an arrow loosed under water flies at its usual speed', () => {
    const sim = createInitialSimulation(
      lab({ quiver: { stun: 2, resonance: 0 }, spawn: { x: 400, y: 482 } }),
      []
    );
    run(sim, INPUT_RIGHT, 2);
    stepSimulation(sim, INPUT_FIRE);
    stepSimulation(sim, INPUT_NONE);
    const shot = sim.shots[0];
    assert.ok(shot, 'an arrow is out');
    const x0 = shot.x;
    run(sim, INPUT_NONE, 30);
    assert.ok(Math.abs(sim.shots[0]!.x - x0 - (SHOT_SPEED / 60) * 30) < 1e-6);
  });

  void it('a recorded swim replays exactly (server verify)', () => {
    const level = lab({
      water: [
        { id: 'w', x: 300, y: 300, width: 900, height: 220, tide: DOCK_TIDE },
      ],
      crates: [{ id: 'raft', x: 700, y: 400, size: 40 }],
      currents: [{ x: 300, y: 300, width: 600, height: 220, vx: 60 }],
      exit: {
        x: 1300,
        y: 380,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiresKey: false,
      },
    });
    const rec = createInitialSimulation(level, []);
    run(rec, INPUT_RIGHT, 50);
    spamStrokes(rec, INPUT_RIGHT, 300);
    const echo = buildGhostRunFromState(rec, 'lab', 1);
    const live = createInitialSimulation(level, [echo]);
    const inputs: InputBitmask[] = [];
    for (let i = 0; i < 900 && live.status === 'running'; i += 1) {
      const inp =
        INPUT_RIGHT | (i > 40 && i % 8 === 0 ? INPUT_JUMP : INPUT_NONE);
      inputs.push(inp);
      stepSimulation(live, inp);
    }
    assert.equal(live.status, 'escaped');
    const again = createInitialSimulation(level, [echo]);
    for (const inp of inputs) stepSimulation(again, inp);
    assert.deepEqual(again.player, live.player);
    assert.deepEqual(again.ghosts, live.ghosts);
    assert.deepEqual(again.crates, live.crates);
    assert.ok(verifyRun(level, [echo], inputs).escaped);
  });

  void it('time-sand is untouched: no surfaces, still lethal', () => {
    const sim = createInitialSimulation(
      lab({
        water: [
          {
            id: 'sand',
            x: 300,
            y: 400,
            width: 900,
            height: 120,
            lethal: 'timesand',
          },
        ],
        spawn: { x: 600, y: 300 },
      }),
      []
    );
    assert.equal(sim.waterLevels ?? null, null);
    run(sim, INPUT_NONE, 60);
    assert.equal(sim.failCause, 'timesand');
  });
});

/**
 * A mooring slip: a landing stage (one-way, 10 px under the waterline) at
 * x 300–380 with a post, water x 300–660 (surface 400, bed 520), a stone
 * quay from x 660, and a crate pinned against it at x 620 by a current.
 */
const slip = (vx: number): LevelDef =>
  lab({
    width: 960,
    spawn: { x: 330, y: 372 },
    platforms: [
      { id: 'bank', x: 0, y: 380, width: 300, height: 160, style: 'stone' },
      { id: 'ls', x: 300, y: 410, width: 80, height: 24, style: 'ledge' },
      { id: 'bed', x: 300, y: 520, width: 360, height: 20, style: 'stone' },
      { id: 'quay', x: 660, y: 380, width: 300, height: 160, style: 'stone' },
    ],
    water: [{ id: 'w', x: 300, y: 400, width: 360, height: 120 }],
    currents: vx ? [{ x: 380, y: 400, width: 280, height: 120, vx }] : [],
    posts: [{ id: 'post', x: 344, y: 410 }],
    crates: [{ id: 'c', x: 620, y: 380, size: 40 }],
  });

/** Throws level from where you stand and waits for the bite. */
const hookLevel = (sim: SimulationState): void => {
  stepSimulation(sim, INPUT_CHAIN);
  for (let i = 0; i < 30; i += 1) {
    if (heldChain(sim, sim.player)?.phase !== 'flying') break;
    stepSimulation(sim, INPUT_NONE);
  }
  assert.equal(heldChain(sim, sim.player)?.target?.id, 'c');
};

void describe('chains on floating crates (footing)', () => {
  void it('from footing you reel a crate upstream and hold it; wade in and it tows you away', () => {
    const sim = createInitialSimulation(slip(120), []);
    run(sim, INPUT_NONE, 5);
    hookLevel(sim);
    run(sim, INPUT_CHAIN, 40);
    stepSimulation(sim, INPUT_NONE);
    const crate = sim.crates[0]!;
    const held = crate.x;
    assert.ok(held < 520, `reeled upstream to ${held}`);
    run(sim, INPUT_NONE, 60);
    assert.ok(Math.abs(crate.x - held) < 1, 'held on the landing stage');
    // Off the stage you have no footing: swim upstream all you like, it
    // drifts back to the quay and tows you after it.
    run(sim, INPUT_RIGHT, 20);
    run(sim, INPUT_LEFT, 150);
    assert.equal(crate.x, 620);
    assert.equal(heldChain(sim, sim.player)?.phase, 'attached');
    assert.ok(sim.player.x > 440, 'towed downstream, at the chain length');
  });

  void it('a chain tied at a post still moors a crate in the current', () => {
    const sim = createInitialSimulation(slip(120), []);
    run(sim, INPUT_NONE, 5);
    hookLevel(sim);
    run(sim, INPUT_CHAIN, 40);
    stepSimulation(sim, INPUT_NONE);
    stepSimulation(sim, INPUT_CHAIN);
    stepSimulation(sim, INPUT_NONE);
    assert.equal(chainOwner(sim, sim.player)?.status, 'tied');
    const moored = sim.crates[0]!.x;
    run(sim, INPUT_RIGHT, 20);
    run(sim, INPUT_NONE, 120);
    assert.ok(Math.abs(sim.crates[0]!.x - moored) < 1);
  });

  for (const vx of [120, 0]) {
    void it(`a swimmer's chain never lifts a floating crate (${vx ? 'current' : 'still water'}): no ladder`, () => {
      const sim = createInitialSimulation(slip(vx), []);
      // Into the water beside the crate, then hook it at the surface.
      sim.player.x = 560;
      sim.player.y = 362;
      run(sim, INPUT_NONE, 2);
      hookLevel(sim);
      const x0 = sim.crates[0]!.x;
      let topFeet = Infinity;
      // Strokes with the chain held (reeling), then strokes holding it.
      for (const chain of [INPUT_CHAIN, INPUT_NONE]) {
        for (let i = 0; i < 240; i += 1) {
          const press = i % 9 === 0 ? INPUT_JUMP : INPUT_NONE;
          stepSimulation(sim, chain | press | (i % 30 < 15 ? INPUT_RIGHT : 0));
          assert.ok(sim.crates[0]!.y >= 380 - 1e-6, 'never lifted');
          if (sim.player.onGround) {
            topFeet = Math.min(topFeet, sim.player.y + 38);
          }
        }
      }
      // At most the crate's own top (a climb), never above it.
      assert.ok(topFeet >= 380 - 1e-6, `stood at ${topFeet}`);
      if (vx)
        assert.equal(sim.crates[0]!.x, x0, 'in a current it stays pinned');
    });
  }
});

void describe('stage 81 (Low Tide)', () => {
  void it('escapes with echo 1, needs it, kills nobody and leaves the gold', () => {
    const sol = solveLevelWithScript(STAGE_081, STAGE_081_SOLUTION);
    assert.equal(sol.escaped, true);
    const sim = createInitialSimulation(STAGE_081, sol.ghostRuns);
    const log: string[] = [];
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      log.push(...sim.events);
    }
    assert.equal(sim.status, 'escaped');
    assert.ok(!log.some((e) => /clone-|gold-fragment/.test(e)));
    const v = verifyRun(STAGE_081, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    assert.equal(v.goldFragmentCollected ?? false, false);
    assert.equal(verifyRun(STAGE_081, [], sol.winningInputs).escaped, false);
  });

  void it('the gold: tow W1 to the pile at high tide, climb, jump onto the cap, then to the quay', () => {
    // As the main path to the pile (x 1380, at the surface), then by hand.
    const finalPlayer = STAGE_081_SOLUTION.finalPlayer;
    const cut = finalPlayer.findIndex(
      (a) => a.kind === 'swimTo' && a.x === 1580
    );
    const sol = solveLevelWithScript(STAGE_081, {
      clones: STAGE_081_SOLUTION.clones,
      finalPlayer: [
        ...finalPlayer.slice(0, cut),
        { kind: 'swimTo', x: 1380, until: 'there' },
      ],
    });
    const inputs = [...sol.winningInputs];
    while (inputs.length > 0 && inputs[inputs.length - 1] === INPUT_NONE) {
      inputs.pop();
    }
    const sim = createInitialSimulation(STAGE_081, sol.ghostRuns);
    for (const inp of inputs) stepSimulation(sim, inp);
    const go = (inp: InputBitmask): void => {
      inputs.push(inp);
      stepSimulation(sim, inp);
    };
    const w1 = () => sim.crates.find((c) => c.id === 'lt-w1')!;
    const surface = (): number => waterSurfaceY(sim, 'w-dock')!;
    // Tread until your hand is level with W1, then throw level and reel.
    let pressed = false;
    for (let i = 0; i < 300; i += 1) {
      const hand = sim.player.y + 19;
      if (i > 2 && hand > w1().y + 6 && hand < w1().y + 34) break;
      const stroke: boolean =
        !pressed && sim.player.y + 38 > surface() + 12 && sim.player.vy >= 0;
      pressed = stroke;
      go(stroke ? INPUT_JUMP : INPUT_NONE);
    }
    go(INPUT_CHAIN);
    go(INPUT_NONE);
    for (
      let i = 0;
      i < 30 && heldChain(sim, sim.player)?.phase === 'flying';
      i += 1
    ) {
      go(INPUT_NONE);
    }
    assert.equal(heldChain(sim, sim.player)?.target?.id, 'lt-w1');
    for (let i = 0; i < 48; i += 1) go(INPUT_CHAIN);
    go(INPUT_NONE);
    go(INPUT_CHAIN);
    go(INPUT_NONE);
    // Climb onto it: rise, then steer over it.
    pressed = false;
    for (let i = 0; i < 200; i += 1) {
      const feet = sim.player.y + 38;
      if (sim.player.onGround && Math.abs(feet - w1().y) < 1) break;
      const steer =
        feet < w1().y - 2 && sim.player.x + 14 < w1().x + 20
          ? INPUT_RIGHT
          : INPUT_NONE;
      const stroke: boolean =
        !pressed && feet > w1().y - 2 && sim.player.vy >= 0;
      pressed = stroke;
      go(steer | (stroke ? INPUT_JUMP : INPUT_NONE));
    }
    assert.ok(sim.player.onGround, 'riding W1 beside the pile');
    assert.ok(surface() < 310, 'still high water: no waiting');
    for (let i = 0; i < 18; i += 1) go(INPUT_JUMP | INPUT_LEFT);
    for (let i = 0; i < 60 && !sim.player.onGround; i += 1) {
      go(sim.player.x + 14 > 1340 ? INPUT_LEFT : INPUT_NONE);
    }
    assert.ok(sim.goldFragmentCollected, 'the gold on the cap');
    // A running jump off the cap's edge (coyote) lands on the quay.
    for (let i = 0; i < 60 && sim.player.onGround; i += 1) go(INPUT_RIGHT);
    for (let i = 0; i < 4; i += 1) go(INPUT_RIGHT);
    for (let i = 0; i < 18; i += 1) go(INPUT_RIGHT | INPUT_JUMP);
    for (let i = 0; i < 200 && sim.status === 'running'; i += 1) {
      go(sim.player.x + 14 < 1800 ? INPUT_RIGHT : INPUT_NONE);
    }
    const v = verifyRun(STAGE_081, sol.ghostRuns, inputs);
    assert.ok(v.escaped);
    assert.equal(v.goldFragmentCollected, true);
  });
});
