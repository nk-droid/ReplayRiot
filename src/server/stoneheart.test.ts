import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STONEHEART_KNIGHT } from '../shared/bosses';
import { STAGE_036, STAGE_036_SOLUTION } from '../shared/chambers/stage036';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import {
  beatIn,
  stoneheartBar,
  stoneheartHeart,
  stoneheartPhaseLevel,
  stoneheartSealCount,
  stoneheartSealsIntact,
} from '../shared/stoneheart';

void describe('Stage 36 · The Stoneheart Knight', () => {
  const level = STAGE_036;
  const power = STONEHEART_KNIGHT.power;
  /** The hall without its crystal bed (walks need no jump). */
  const open: LevelDef = { ...STAGE_036, spikes: [] };
  const simIn = (
    segment: number,
    runs: GhostRun[] = [],
    lvl: LevelDef = level
  ): SimulationState =>
    createInitialSimulation(lvl, runs, 'hooded-runner', { segment });
  const ghost = (inputs: InputBitmask[], i = 0): GhostRun => ({
    id: `g${i}`,
    author: 'test',
    levelId: level.id,
    attemptNumber: i + 1,
    inputs,
    keyframes: [],
    durationTicks: inputs.length,
    moves: 1,
    roleLabel: '',
    skinId: 'hooded-runner',
  });
  /** Walk right `ticks` ticks, then stand. */
  const walk = (ticks: number): InputBitmask[] =>
    Array.from({ length: ticks }, () => INPUT_RIGHT);
  /** Steps one input for `ticks` ticks, collecting `tick:event` strings. */
  const step = (
    sim: SimulationState,
    input: InputBitmask,
    ticks: number,
    events: string[] = []
  ): string[] => {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
    }
    return events;
  };
  const until = (sim: SimulationState, tick: number, input = INPUT_NONE) =>
    step(sim, input, tick - sim.tick);
  /** The solution's clones for a phase, with your own script. */
  const playP = (
    segment: number,
    finalPlayer: WaypointAction[]
  ): { sim: SimulationState; events: string[] } => {
    const part = STAGE_036_SOLUTION.segments?.[segment];
    assert.ok(part);
    const sol = solveLevelWithScript(
      level,
      { clones: part.clones, finalPlayer },
      segment
    );
    const sim = simIn(segment, sol.ghostRuns);
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
    }
    return { sim, events };
  };
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => e.split(':').slice(1).join(':').startsWith(prefix));

  void it('clears all three phases, the server verifies, every echo is needed', () => {
    const solution = solveLevelWithScript(level, STAGE_036_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const parts = solution.segments ?? [];
    assert.equal(parts.length, 3);
    const verified = verifySegmentedRun(level, parts);
    assert.equal(verified.escaped, true, verified.failReason);

    const beats = parts.map((part, segment) => {
      const sim = simIn(segment, part.ghostRuns);
      const events: string[] = [];
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        events.push(...sim.events);
      }
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      return events
        .filter((e) =>
          /^stoneheart-(crack|shatter|smash|stagger|takedown|slam|defeated)/.test(
            e
          )
        )
        .map((e) => e.split(':')[0]);
    });
    assert.deepEqual(beats, [
      [
        'stoneheart-crack',
        'stoneheart-stagger',
        'stoneheart-shatter',
        'stoneheart-stagger',
      ],
      [
        'stoneheart-crack',
        'stoneheart-stagger',
        'stoneheart-shatter',
        'stoneheart-takedown',
      ],
      ['stoneheart-slam', 'stoneheart-stagger', 'stoneheart-defeated'],
    ]);

    parts.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        assert.equal(
          verifyRun(level, fewer, part.winningInputs, { segment }).escaped,
          false,
          `phase ${segment + 1} still clears without echo ${drop + 1}`
        );
      });
    });
  });

  void it('plays each phase on its own layer', () => {
    const ids = (segment: number) => {
      const l = stoneheartPhaseLevel(level, segment);
      return {
        plats: l.platforms.map((p) => p.id),
        crates: l.crates.map((c) => c.id),
        spikes: l.spikes.map((s) => s.id),
        pendulums: (l.pendulums ?? []).map((p) => p.id),
      };
    };
    assert.deepEqual(ids(0), {
      plats: ['sk-floor', 'pl-1'],
      crates: [],
      spikes: ['cr-hall'],
      pendulums: [],
    });
    assert.deepEqual(ids(1), {
      plats: ['sk-floor', 'ledge-2'],
      crates: [],
      spikes: ['cr-hall'],
      pendulums: ['pd-1'],
    });
    assert.deepEqual(ids(2), {
      plats: ['sk-floor', 'pl-3', 'perch-3', 'dais', 'dais-step'],
      crates: ['crate-3'],
      spikes: ['cr-hall'],
      pendulums: [],
    });
    // It stands at each phase's post.
    assert.deepEqual(
      [0, 1, 2].map((s) => {
        const sk = simIn(s).stoneheart;
        return sk ? [sk.x, sk.feet, sk.facing] : null;
      }),
      [
        [1250, 420, -1],
        [1600, 420, -1],
        [1600, 300, -1],
      ]
    );
  });

  void it('its gaze turns echoes to stone and kills you; a statue shields whoever is behind it', () => {
    // Echo 1 stops at the plinth's east end; echo 2 just behind it.
    const runs = [ghost(walk(222), 0), ghost(walk(210), 1)];
    const sim = simIn(0, runs, open);
    const events = until(sim, 241);
    assert.ok(events.includes('240:stoneheart-gaze'));
    assert.ok(events.includes('240:clone-petrified:0:knight-gaze'));
    assert.equal(sim.ghosts[0]?.fate, 'petrified');
    assert.equal(sim.ghosts[1]?.alive, true, 'shielded by the new statue');

    // You, in the zone: dead on the gaze.
    const you = simIn(0, [], open);
    step(you, INPUT_RIGHT, 230);
    until(you, 241);
    assert.equal(you.status, 'failed');
    assert.equal(you.failCause, 'knight');
    // (it dies on the gaze's own tick, 240)
    assert.equal(you.tick, 240);
    // Out of the zone (west of x 840): untouched.
    const safe = simIn(0, [], open);
    step(safe, INPUT_RIGHT, 180);
    until(safe, 260);
    assert.equal(safe.status, 'running');
  });

  void it('a statue stops its charge (crack, then shatter); without one it smashes the plinth', () => {
    const sim = simIn(0, [ghost(walk(222))], open);
    const events = until(sim, 1000);
    const face = (sim.ghosts[0]?.x ?? 0) + 28;
    assert.ok(has(events, 'stoneheart-crack:0'));
    assert.ok(has(events, 'stoneheart-shatter:0'));
    assert.equal(sim.ghosts[0]?.fate, 'shattered');
    // It stopped against the statue's face both times.
    assert.equal(sim.stoneheart?.x, face + power.bodyW / 2);
    const crackAt = events.find((e) => e.includes('stoneheart-crack'));
    const shatterAt = events.find((e) => e.includes('stoneheart-shatter'));
    assert.ok(crackAt && Number(crackAt.split(':')[0]) < 470);
    assert.ok(shatterAt && Number(shatterAt.split(':')[0]) < 950);

    // Nothing in its way: it rams and smashes the plinth.
    const bare = simIn(0, [], open);
    const rammed = until(bare, 500);
    assert.ok(has(rammed, 'stoneheart-smash:pl-1'));
    assert.deepEqual(bare.stoneheart?.smashed, ['pl-1']);
    assert.equal(bare.stoneheart?.x, 900 + power.bodyW / 2);
    assert.equal(bare.stoneheart?.mode, 'roar');
  });

  void it('only a level Stun Arrow at heart height reaches its heart, and only in a roar', () => {
    const climb: WaypointAction[] = [
      { kind: 'runTo', x: 378 },
      { kind: 'jumpTo', x: 600 },
      { kind: 'runTo', x: 860 },
      { kind: 'waitUntil', tick: 241 },
      { kind: 'runTo', x: 952 },
      { kind: 'jumpTo', x: 922 },
      { kind: 'jumpTo', x: 872 },
      { kind: 'runTo', x: 886 },
      { kind: 'face', dir: 1 },
    ];
    // Too early: the breastplate is shut.
    const early = playP(0, [
      ...climb,
      { kind: 'waitUntil', tick: 430 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 30 },
    ]);
    assert.ok(has(early.events, 'stoneheart-snap:closed'));
    // At 45°: it snaps on stone.
    const angled = playP(0, [
      ...climb,
      { kind: 'waitUntil', tick: 450 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(angled.events, 'stoneheart-snap:stone'));
    assert.ok(!has(angled.events, 'stoneheart-stagger'));
    // Level, in the roar: a stagger and a seal; again in the white rim: snap.
    const hit = playP(0, [
      ...climb,
      { kind: 'waitUntil', tick: 466 },
      { kind: 'fire' },
      { kind: 'waitUntil', tick: 640 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(hit.events, 'stoneheart-stagger:-1:1'));
    assert.ok(has(hit.events, 'stoneheart-snap:rim'));
    assert.equal(hit.sim.stoneheart?.sealsBroken, 1);
  });

  void it('a jump from the floor (or a shelf) never reaches the heart', () => {
    // Highest point of your centre on a full jump from a floor.
    const peak = (segment: number, lvl: LevelDef, floorY: number): number => {
      const sim = simIn(segment, [], lvl);
      step(sim, INPUT_NONE, 5);
      let top = Infinity;
      for (let i = 0; i < 40; i += 1) {
        stepSimulation(sim, INPUT_JUMP);
        top = Math.min(top, sim.player.y + 19);
      }
      return floorY - top;
    };
    const rise = peak(0, open, 420);
    const sk = simIn(0).stoneheart;
    assert.ok(sk);
    const heart = stoneheartHeart(sk, power);
    // P1–P2: heart 140 above the floor; P3: 140 above the dais (the plinth
    // is the dais's height).
    assert.ok(420 - rise > heart.y + power.heartRadius);
    assert.ok(300 - rise > 300 - power.heartHeight + power.heartRadius);
    // Standing on a 120 px shelf, your centre is at heart height.
    assert.ok(Math.abs(300 - 19 - heart.y) <= power.heartRadius);
  });

  void it('P2: only a blade its own charge set free takes it down', () => {
    // No statue: the blade swings through it harmlessly and it smashes the
    // ledge.
    const bare = simIn(1, [], open);
    const events = until(bare, 700);
    assert.ok(has(events, 'stoneheart-smash:ledge-2'));
    assert.ok(!has(events, 'stoneheart-takedown'));
    assert.equal(bare.stoneheart?.sealsBroken, 0);
  });

  void it('P3: the Sword Slam kills on the floor; the crate is safe', () => {
    const floor = simIn(2, [], open);
    step(floor, INPUT_RIGHT, 150);
    until(floor, 481);
    assert.equal(floor.status, 'failed');
    assert.equal(floor.tick, 480);
    assert.match(floor.failReason, /shockwave/);
    assert.equal(beatIn(level.stoneheart?.[2]?.slam, 480), 0);

    // On the crate (40 px up): the slam passes under you.
    const crate = playP(2, [
      { kind: 'runTo', x: 378 },
      { kind: 'jumpTo', x: 600 },
      { kind: 'runTo', x: 940 },
      { kind: 'jumpTo', x: 975 },
      { kind: 'waitUntil', tick: 500 },
    ]);
    assert.equal(crate.sim.status, 'running');
    assert.ok(has(crate.events, 'stoneheart-slam'));
  });

  void it('counts seven seals and opens the gallery door only at defeat', () => {
    assert.equal(stoneheartSealCount(level), 7);
    const sim = simIn(0);
    assert.deepEqual(stoneheartSealsIntact(sim), Array(7).fill(true));
    assert.match(stoneheartBar(sim).status, /^Exhibit · Gaze in/);

    const solution = solveLevelWithScript(level, STAGE_036_SOLUTION);
    const last = solution.segments?.[2];
    assert.ok(last);
    const p3 = simIn(2, last.ghostRuns);
    let openedAt = -1;
    let defeatedAt = -1;
    for (const input of last.winningInputs) {
      if (p3.status !== 'running') break;
      stepSimulation(p3, input);
      if (p3.events.includes('stoneheart-defeated')) defeatedAt = p3.tick;
      if (p3.exitUnlocked && openedAt < 0) openedAt = p3.tick;
    }
    assert.ok(defeatedAt > 0);
    assert.equal(openedAt, defeatedAt);
    assert.equal(p3.status, 'escaped');
    assert.deepEqual(
      stoneheartSealsIntact(p3),
      Array(7).fill(false),
      'every seal broken'
    );
  });

  void it('tells the firing window: a level shot from in front during the roar', () => {
    const sim = simIn(0, [ghost(walk(222))], open);
    until(sim, 470);
    assert.equal(sim.stoneheart?.mode, 'roar');
    assert.match(stoneheartBar(sim).status, /Heart open/);
    // An arrow from behind it (flying west into its back) snaps.
    const sk = sim.stoneheart;
    assert.ok(sk);
    const heart = stoneheartHeart(sk, power);
    const arrow = (x: number, vx: number) => ({
      id: 90 + sim.shots.length,
      owner: -1,
      kind: 'stun' as const,
      x,
      y: heart.y,
      vx,
      vy: 0,
      travelled: 0,
    });
    sim.shots.push(arrow(sk.x + 40, -600));
    assert.ok(has(step(sim, INPUT_NONE, 1), 'stoneheart-snap:stone'));
    // The same arrow into its front (flying east): a stagger.
    sim.shots.push(arrow(sk.x - power.bodyW / 2 + 2, 600));
    assert.ok(has(step(sim, INPUT_NONE, 1), 'stoneheart-stagger:-1:1'));
  });
});
