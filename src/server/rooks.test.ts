import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_105, STAGE_105_SOLUTION } from '../shared/chambers/stage105';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type ScriptedSolution,
  type WaypointAction,
} from '../shared/presets';
import { ROOK_DOWN_TICKS, ROOK_TILT_TICKS, findRook } from '../shared/rooks';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * A floor at y 500 between two walls (x 0–40 and 920–960). Rook `rk`
 * stands at centre x 600 facing east (its ring at 576, 475); you spawn at
 * x 300, behind it. Each test adds what it needs.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'rook-lab',
  dayLabel: 'Lab',
  title: 'Rook Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 300, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
    { id: 'wr', x: 920, y: 0, width: 40, height: 500, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 2000,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { tier: 2, ratchet: true, tempered: true },
  rooks: [{ id: 'rk', x: 600, y: 500, dir: 1 }],
  ...patch,
});

type Frame = {
  tick: number;
  rx: number;
  mode: string;
  block: number | null;
  px: number;
  alive: boolean;
  plates: Record<string, boolean>;
  events: string[];
};

/** Replays a solution's final run, one frame per tick (plus `extra` idle ticks). */
const replay = (level: LevelDef, sol: ScriptedSolution, extra = 0): Frame[] => {
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const out: Frame[] = [];
  const snap = (s: SimulationState): void => {
    const r = findRook(s, 'rk') ?? s.rooks?.[0];
    out.push({
      tick: s.tick,
      rx: r?.x ?? 0,
      mode: r ? (r.stunTicks > 0 ? 'stunned' : r.mode) : '',
      block: r?.blockX ?? null,
      px: s.player.x,
      alive: s.player.alive,
      plates: { ...s.activeSwitches },
      events: [...s.events],
    });
  };
  for (const input of [...sol.winningInputs, ...Array<number>(extra).fill(0)]) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    snap(sim);
  }
  return out;
};

const run = (
  level: LevelDef,
  script: LevelSolutionScript,
  extra = 0
): Frame[] => replay(level, solveLevelWithScript(level, script), extra);

const tickOf = (frames: Frame[], event: string): number =>
  frames.find((f) => f.events.some((e) => e === event || e.startsWith(event)))
    ?.tick ?? -1;

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

void describe('iron rooks', () => {
  void it('walks 60 px/s and turns round at a curb and at a floor’s edge', () => {
    const level = lab({
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 760, height: 40, style: 'stone' },
        { id: 'wl', x: 0, y: 0, width: 40, height: 500, style: 'stone' },
        { id: 'curb', x: 200, y: 460, width: 40, height: 40, style: 'stone' },
      ],
      spawn: { x: 60, y: 462 },
    });
    const frames = run(level, { clones: [], finalPlayer: [wait(600)] });
    // 1 px a tick east until its face meets the floor's end (736 + 24).
    assert.equal(frames[99]!.rx, 700);
    const east = Math.max(...frames.map((f) => f.rx));
    assert.ok(east <= 760 - 24 + 4 && east >= 760 - 24 - 4, `east ${east}`);
    // Back west to the curb (its back face never enters it).
    const west = Math.min(
      ...frames.filter((f) => f.tick > 200).map((f) => f.rx)
    );
    assert.ok(west >= 240 + 24 - 1, `west ${west}`);
    assert.ok(frames.every((f) => f.mode === 'walk'));
  });

  void it('anyone in front sees the mace raised for 45 ticks, then the slam kills', () => {
    // You stand 20 px in front of a dormant rook's face (624).
    const level = lab({
      spawn: { x: 644, y: 462 },
      rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, dormant: true }],
    });
    const frames = run(level, { clones: [], finalPlayer: [wait(120)] });
    const up = frames.findIndex((f) =>
      f.events.includes('rook-windup:rk:front')
    );
    assert.equal(up, 0);
    const last = frames[frames.length - 1]!;
    assert.equal(last.alive, false);
    // The blow lands on the 45th tick after the tell starts.
    assert.equal(frames.length - 1 - up, 45);
    assert.ok(last.events.includes('rook-slam:rk'));
    assert.ok(last.events.includes('player-died:rook'));
    // 70 px in front is out of reach: it never stirs.
    const far = run(
      lab({
        spawn: { x: 694, y: 462 },
        rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, dormant: true }],
      }),
      { clones: [], finalPlayer: [wait(120)] }
    );
    assert.equal(tickOf(far, 'rook-windup'), -1);
    assert.ok(far[far.length - 1]!.alive);
  });

  void it('a shelf 60 px over its top is inside the overhead swing; 120 px over it is not', () => {
    const shelf = (y: number): LevelDef =>
      lab({
        platforms: [
          ...lab().platforms,
          { id: 'shelf', x: 560, y, width: 80, height: 24, style: 'ledge' },
        ],
        spawn: { x: 586, y: y - 38 },
        rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, dormant: true }],
      });
    const near = run(shelf(360), { clones: [], finalPlayer: [wait(80)] });
    assert.equal(tickOf(near, 'rook-windup:rk:over'), 1);
    assert.ok(near[near.length - 1]!.events.includes('rook-swing:rk'));
    assert.equal(near[near.length - 1]!.alive, false);
    const high = run(shelf(300), { clones: [], finalPlayer: [wait(80)] });
    assert.equal(tickOf(high, 'rook-windup'), -1);
    assert.ok(high[high.length - 1]!.alive);
    // Standing on its own top draws the swing too.
    const top = run(
      lab({
        spawn: { x: 586, y: 420 - 38 },
        rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, dormant: true }],
      }),
      { clones: [], finalPlayer: [wait(80)] }
    );
    assert.equal(tickOf(top, 'rook-windup:rk:over'), 1);
    assert.equal(top[top.length - 1]!.alive, false);
  });

  void it('one Chain II parks it: too heavy, red, and Tempered Links snap after 120 ticks', () => {
    const level = lab({
      braces: [{ id: 'br', x: 300, y: 500, width: 80 }],
    });
    const frames = run(level, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 330 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 200 },
      ],
    });
    const hooked = tickOf(frames, 'chain-hooked:-1:rook:rk');
    const parked = tickOf(frames, 'rook-strain:rk');
    const heavy = tickOf(frames, 'chain-heavy:-1:rook:rk');
    const snap = tickOf(frames, 'chain-break:');
    assert.ok(hooked > 0 && parked >= hooked && heavy > hooked);
    const at = frames.find((f) => f.tick === parked)!.rx;
    // Parked: it doesn't advance while the chain holds.
    for (const f of frames.filter((g) => g.tick > parked && g.tick < snap)) {
      assert.equal(f.rx, at);
    }
    assert.ok(snap - parked >= 119 && snap - parked <= 122, `${snap - parked}`);
    // Freed, it walks on.
    assert.ok(frames[frames.length - 1]!.rx > at);
    assert.equal(tickOf(frames, 'rook-topple'), -1);
  });

  void it('unbraced, one reel hauls you to its back', () => {
    const frames = run(lab(), {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 460 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
      ],
    });
    const last = frames[frames.length - 1]!;
    const ring = last.rx - 24;
    // Hand (x + 14) within the shortest chain of the ring.
    assert.ok(
      Math.abs(last.px + 14 - ring) <= 26,
      `${last.px + 14} vs ${ring}`
    );
    assert.ok(last.alive);
    assert.equal(tickOf(frames, 'rook-topple'), -1);
  });

  void it('two reels from behind topple it after 15 ticks onto two tiles; it weighs two bodies; it rises after 300', () => {
    // Echo 1 braced far back, you nearer (a hook bites older echoes in its
    // path, so the newer actor stands nearer).
    const level = lab({
      braces: [{ id: 'br', x: 340, y: 500, width: 80 }],
      switches: [
        {
          id: 'p2',
          x: 560,
          y: 500,
          width: 80,
          color: 'amber',
          label: 'Two',
          weight: 2,
          wirePoints: [],
        },
      ],
      spawn: { x: 120, y: 462 },
      rooks: [{ id: 'rk', x: 560, y: 500, dir: 1 }],
    });
    const script: LevelSolutionScript = {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 380 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 40 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 70 },
            { kind: 'chain', action: 'release' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 470 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 70 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'chain', action: 'release' },
        wait(400),
      ],
    };
    const frames = run(level, script);
    const tilt = tickOf(frames, 'rook-tilt:rk');
    const fall = frames.find((f) =>
      f.events.some((e) => e.startsWith('rook-topple:rk:'))
    )!;
    assert.ok(tilt > 0);
    assert.equal(fall.tick - tilt, ROOK_TILT_TICKS - 1);
    // Its tile plus the tile behind it (pulled from the west).
    const stood = frames.find((f) => f.tick === tilt)!.rx;
    const tile = Math.floor(stood / 40) * 40;
    assert.equal(fall.block, tile - 40);
    assert.ok(fall.events.includes(`rook-topple:rk:${tile - 40}`));
    // The plate under the block's centre holds with no one on it.
    const on = tickOf(frames, 'switch-on:p2');
    assert.equal(on, fall.tick);
    // A lying rook is Fixed: the reels go on, it doesn't budge.
    const down = frames.filter((f) => f.mode === 'down');
    assert.ok(down.every((f) => f.block === tile - 40));
    // Up again after 300 ticks, at its old centre; the plate lets go.
    const rise = tickOf(frames, 'rook-rise:rk');
    assert.equal(rise - fall.tick, ROOK_DOWN_TICKS);
    assert.equal(frames.find((f) => f.tick === rise)!.rx, stood);
    assert.equal(tickOf(frames, 'switch-off:p2'), rise);
    // Echo 1 alone never topples it.
    const alone = run(level, {
      clones: [],
      finalPlayer: script.clones[0]!.actions,
    });
    assert.equal(tickOf(alone, 'rook-topple'), -1);
  });

  void it('a held winch topples a dormant rook and keeps it down; off the treadle it stands', () => {
    // Winch post at x 420 (knot 420, 481); its treadle at x 160–240.
    const level = lab({
      spawn: { x: 400, y: 462 },
      rooks: [{ id: 'rk', x: 600, y: 500, dir: 1, dormant: true }],
      winches: [{ id: 'w', x: 420, y: 500, plateId: 'pw' }],
      switches: [
        {
          id: 'pw',
          x: 160,
          y: 500,
          width: 80,
          color: 'cyan',
          label: 'Winch',
          wirePoints: [],
        },
        {
          id: 'heart',
          x: 560,
          y: 500,
          width: 80,
          color: 'amber',
          label: 'Vault',
          weight: 2,
          wirePoints: [],
        },
      ],
    });
    const tie: WaypointAction[] = [
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'tie' },
    ];
    // Tied but no one on the treadle: nothing happens.
    const idle = run(level, { clones: [], finalPlayer: [...tie, wait(120)] });
    assert.ok(tickOf(idle, 'chain-tied:-1:winch:w') > 0);
    assert.equal(tickOf(idle, 'rook-tilt'), -1);
    // On the treadle for good: it falls, and every rise tick it falls again.
    const held = run(level, {
      clones: [],
      finalPlayer: [...tie, { kind: 'runTo', x: 200 }, wait(800)],
    });
    const fall = tickOf(held, 'rook-topple:rk:560');
    const again = tickOf(held, 'rook-retopple:rk');
    assert.ok(fall > 0, 'toppled onto its tile and the one behind');
    assert.equal(again - fall, ROOK_DOWN_TICKS);
    assert.equal(tickOf(held, 'rook-rise'), -1);
    const heart = held.filter((f) => f.tick >= fall);
    assert.ok(
      heart.every((f) => f.plates['heart']),
      'the vault plate never lifts'
    );
    // Off the treadle before the rise tick: it stands.
    const off = run(level, {
      clones: [],
      finalPlayer: [
        ...tie,
        { kind: 'runTo', x: 200 },
        { kind: 'waitForRook', id: 'rk', mode: 'down' },
        { kind: 'runTo', x: 300 },
        wait(400),
      ],
    });
    const f2 = tickOf(off, 'rook-topple');
    assert.equal(tickOf(off, 'rook-rise:rk') - f2, ROOK_DOWN_TICKS);
    assert.equal(tickOf(off, 'rook-retopple'), -1);
  });

  void it('an arrow in its back stuns it 1 s; its shield snaps one', () => {
    const level = lab({ quiver: { stun: 2, resonance: 0 } });
    const back = run(level, {
      clones: [],
      finalPlayer: [{ kind: 'face', dir: 1 }, { kind: 'fire' }, wait(90)],
    });
    const stun = tickOf(back, 'rook-stunned:rk');
    assert.ok(stun > 0);
    const at = back.find((f) => f.tick === stun)!.rx;
    const still = back.filter((f) => f.tick > stun && f.tick <= stun + 60);
    assert.ok(still.every((f) => f.rx === at));
    assert.equal(tickOf(back, 'rook-woke:rk'), stun + 60);
    // From in front (it faces west at you): the arrow snaps.
    const front = run(
      lab({
        quiver: { stun: 2, resonance: 0 },
        rooks: [{ id: 'rk', x: 600, y: 500, dir: -1, dormant: true }],
      }),
      {
        clones: [],
        finalPlayer: [{ kind: 'face', dir: 1 }, { kind: 'fire' }, wait(60)],
      }
    );
    assert.equal(tickOf(front, 'rook-stunned'), -1);
    assert.ok(tickOf(front, 'arrow-snap') > 0);
  });

  void it('stage 105: the scripted run escapes; both echoes are needed', () => {
    const sol = solveLevelWithScript(STAGE_105, STAGE_105_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_105, sol.ghostRuns, sol.winningInputs).escaped);
    const sim = (ghosts: typeof sol.ghostRuns): SimulationState => {
      const s = createInitialSimulation(STAGE_105, ghosts);
      for (const inp of sol.winningInputs) {
        if (s.status !== 'running') break;
        stepSimulation(s, inp);
      }
      return s;
    };
    // Without echo 1, R1 never falls (echo 2 alone is too weak).
    const noAnchor = createInitialSimulation(STAGE_105, [sol.ghostRuns[1]!]);
    let fell = false;
    for (let t = 0; t < 600; t += 1) {
      stepSimulation(noAnchor, 0);
      if (noAnchor.events.some((e) => e.startsWith('rook-topple:rk-postern'))) {
        fell = true;
      }
    }
    assert.equal(fell, false);
    // Without echo 2, the portcullis plate never holds.
    const noRelay = sim([sol.ghostRuns[0]!]);
    assert.notEqual(noRelay.status, 'escaped');
    assert.equal(noRelay.activeSwitches['p-garrison'], false);
    // Nobody takes the gold on the main path.
    assert.equal(sim(sol.ghostRuns).goldFragmentCollected, false);
  });
  void it('stage 105 gold: echo 2 pauses under the chimney as your step; you crawl to the gold and still make R2 (verifyRun)', () => {
    const toBridge: WaypointAction[] = [
      { kind: 'runTo', x: 850 },
      { kind: 'jumpTo', x: 960 },
      { kind: 'runTo', x: 1050 },
      { kind: 'jumpTo', x: 1150 },
    ];
    const script: LevelSolutionScript = {
      clones: [
        STAGE_105_SOLUTION.clones[0]!,
        {
          actions: [
            { kind: 'runTo', x: 220 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 90 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 22 },
            { kind: 'chain', action: 'release' },
            { kind: 'jumpTo', x: 420 },
            // A step under the chimney for 20 ticks.
            { kind: 'runTo', x: 462 },
            wait(20),
            ...toBridge,
            { kind: 'runTo', x: 1340 },
            { kind: 'face', dir: 1 },
            // Later in the crack window: the chain snaps later for you.
            { kind: 'waitForRook', id: 'rk-bridge', x: 1620, dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 110 },
            { kind: 'chain', action: 'release' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 280 },
        { kind: 'waitForRook', id: 'rk-postern', mode: 'down' },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 425 },
        { kind: 'waitUntil', tick: 160 },
        // Onto echo 2's head, up to the chimney ledge, onto the arch tops.
        { kind: 'jumpTo', x: 462 },
        { kind: 'jumpTo', x: 462 },
        { kind: 'jumpTo', x: 540 },
        { kind: 'runTo', x: 575 },
        // Back down the chimney's open half before R1 stands.
        { kind: 'runTo', x: 505 },
        ...toBridge,
        { kind: 'runTo', x: 1400 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'rk-bridge', parked: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForSwitch', switchId: 'p-garrison' },
        { kind: 'runTo', x: 1530 },
        { kind: 'jumpTo', x: 1660 },
        { kind: 'runTo', x: 1730 },
        { kind: 'jumpTo', x: 1800 },
        { kind: 'runTo', x: 1870 },
      ],
    };
    const sol = solveLevelWithScript(STAGE_105, script);
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_105, sol.ghostRuns, sol.winningInputs).escaped);
    const sim = createInitialSimulation(STAGE_105, sol.ghostRuns);
    let goldTick = -1;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      if (sim.events.includes('gold-fragment-collected')) goldTick = sim.tick;
    }
    assert.equal(sim.status, 'escaped');
    assert.ok(goldTick > 0 && sim.goldFragmentCollected);
    // Nobody dies or stalls on the way.
    assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'none'));
  });
});
