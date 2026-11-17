import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import type { LevelDef, PlatformDef, SwitchDef } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';
import { beaconReady, keyRope } from '../shared/vault';

const floor = (x: number, y: number, width: number): PlatformDef => ({
  id: `f-${x}-${y}`,
  x,
  y,
  width,
  height: 540 - y,
  style: 'stone',
});

const plate = (id: string, x: number, y = 420, patch = {}): SwitchDef => ({
  id,
  x,
  y,
  width: 80,
  color: 'amber',
  label: id,
  wirePoints: [],
  ...patch,
});

/** A flat floor at y 420; you spawn at x 60. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'vault-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  width: 1920,
  spawn: { x: 46, y: 382 },
  platforms: [floor(0, 420, 1920)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 900,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick: (sim: SimulationState) => void = () => {}
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts);
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) events.push(`${sim.tick}:${e}`);
      onTick(sim);
    }
  }
  return { sim, events };
};

const record = (level: LevelDef, steps: Steps): GhostRun =>
  buildGhostRunFromState(play(level, steps).sim, '[BOT] Lab', 1);

/** Walk right this many ticks (≈ 3.9 px a tick). */
const walk = (ticks: number): [InputBitmask, number] => [INPUT_RIGHT, ticks];

void describe('Beacon requirements', () => {
  // Segment 0 ends at a beacon (x 600) that needs plate p (x 300–380).
  const beaconLab = (patch: Partial<LevelDef> = {}): LevelDef =>
    lab({
      switches: [plate('p', 300)],
      segments: [
        {
          id: 's0',
          spawn: { x: 46, y: 382 },
          maxClones: 2,
          beacon: { x: 600, y: 420 },
          requires: { switchIds: ['p'] },
        },
        { id: 's1', spawn: { x: 586, y: 382 }, maxClones: 2 },
      ],
      ...patch,
    });

  void it('stays dark while its plate is up: you walk past it', () => {
    const { sim, events } = play(beaconLab(), [walk(200)]);
    assert.ok(!events.some((e) => e.includes('beacon-lit')));
    assert.equal(sim.status, 'running');
  });

  void it('lights with a crate holding the plate', () => {
    const level = beaconLab({
      crates: [{ id: 'c', x: 320, y: 380, size: 40 }],
    });
    // Hop the crate on the way.
    const { sim } = play(level, [walk(55), [INPUT_RIGHT | 4, 18], walk(120)]);
    assert.equal(sim.status, 'escaped');
    assert.ok(sim.events.includes('beacon-lit:0'));
  });

  void it('ignores an echo standing on the plate', () => {
    const level = beaconLab();
    const echo = record(level, [walk(66), [INPUT_NONE, 300]]);
    let lit = false;
    const { sim } = play(level, [walk(200)], [echo], (s) => {
      if (s.activeSwitches.p && !beaconReady(s)) lit = true;
    });
    assert.ok(lit, 'Plate held by the echo, beacon still not ready');
    assert.equal(sim.status, 'running');
  });

  void it('keeps the exit door shut in its segment', () => {
    const level = beaconLab({
      exit: {
        x: 900,
        y: 420,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiresKey: false,
      },
    });
    const { sim } = play(level, [walk(260)]);
    assert.equal(sim.exitUnlocked, false);
    assert.equal(sim.status, 'running');
  });
});

void describe('A key on a rope', () => {
  const keyLab = (): LevelDef =>
    lab({
      key: { id: 'k', x: 500, y: 250, hangFrom: { x: 500, y: 40 } },
      quiver: { stun: 2, resonance: 0 },
      exit: {
        x: 900,
        y: 420,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiresKey: true,
      },
    });

  void it('hangs out of reach until an arrow cuts its rope', () => {
    // Walk under it: not taken.
    const under = play(keyLab(), [walk(120)]);
    assert.equal(under.sim.keyCollected, false);
    assert.ok(keyRope(under.sim));
  });

  void it('drops to the floor when a 45° arrow parts the rope', () => {
    // From x ≈ 260 a 45° arrow crosses x 500 at y ≈ 161: on the rope.
    const { sim, events } = play(keyLab(), [
      walk(51),
      [INPUT_FIRE, 16],
      [INPUT_NONE, 60],
      walk(200),
    ]);
    const cut = events.find((e) => e.includes('key-rope-cut:k'));
    const landed = events.find((e) => e.includes('key-landed:k'));
    assert.ok(cut, 'Rope cut');
    assert.ok(landed, 'Key landed');
    assert.ok(sim.keyCollected, 'Taken from the floor');
    assert.equal(sim.status, 'escaped');
  });
});

void describe('A fed plate', () => {
  // A sentinel patrols x 400–900 over plate p (x 520–600), from the east end.
  const fedLab = (): LevelDef =>
    lab({
      quiver: { stun: 2, resonance: 0 },
      switches: [plate('p', 520, 420, { enemyWeight: 'fed' })],
      sentinels: [
        {
          id: 's',
          x: 900,
          y: 394,
          minX: 400,
          maxX: 900,
          speed: 100,
          radius: 22,
        },
      ],
    });

  void it('is not held by a stunned sentinel', () => {
    let held = false;
    let stunned = 0;
    const steps: Steps = [
      walk(80),
      [INPUT_NONE, 78],
      [INPUT_FIRE, 1],
      [INPUT_NONE, 200],
    ];
    play(fedLab(), steps, [], (s) => {
      const sen = s.sentinels[0]!;
      if (s.activeSwitches.p) held = true;
      if (sen.stunTicks > 0 && sen.x >= 512 && sen.x <= 608) stunned += 1;
    });
    assert.ok(stunned > 100, `Stunned over the plate (${stunned} ticks)`);
    assert.equal(held, false);
  });

  void it('is held while the sentinel dozes on it after a meal', () => {
    const level = fedLab();
    // The echo walks into the patrol and stands on the plate.
    const echo = record(level, [walk(128), [INPUT_NONE, 200]]);
    let held = 0;
    play(level, [[INPUT_NONE, 300]], [echo], (s) => {
      const sen = s.sentinels[0]!;
      if (s.activeSwitches.p && sen.dozing && !s.ghosts[0]!.alive) held += 1;
    });
    assert.ok(held > 100, `Held by the dozing sentinel (${held} ticks)`);
  });
});

void describe('A fed sentinel on glass', () => {
  // A gallery at y 260 with pane g (x 400–520) over a cell (floor y 420).
  const glassLab = (): LevelDef =>
    lab({
      spawn: { x: 46, y: 222 },
      quiver: { stun: 2, resonance: 0 },
      platforms: [
        floor(0, 260, 400),
        { id: 'g', x: 400, y: 260, width: 120, height: 20, style: 'glass' },
        floor(400, 420, 120),
        floor(520, 260, 1400),
      ],
      sentinels: [
        {
          id: 's',
          x: 600,
          y: 234,
          minX: 340,
          maxX: 700,
          speed: 100,
          radius: 22,
        },
      ],
    });

  void it('breaks the pane while it dozes there and drops onto the floor', () => {
    const level = glassLab();
    // The echo stops short of the pane; the sentinel eats it over the pane.
    const echo = record(level, [walk(82), [INPUT_NONE, 200]]);
    const { sim, events } = play(level, [[INPUT_NONE, 400]], [echo]);
    const ate = events.find((e) => e.includes('clone-devoured'));
    const brk = events.find((e) => e.endsWith('glass-break:g'));
    assert.ok(ate && brk, 'Fed, then the pane broke');
    assert.equal(
      Number(brk.split(':')[0]) - Number(ate.split(':')[0]),
      150,
      'Broken after 2.5 s of the doze'
    );
    assert.ok(events.some((e) => e.endsWith('sentinel-landed:s')));
    const sen = sim.sentinels[0]!;
    assert.equal(sen.y + sen.radius, 420, 'On the cell floor');
    assert.ok(sen.minX >= 422 && sen.maxX <= 498, 'Keeps to the cell');
  });

  void it('is no weight while stunned by an arrow', () => {
    const { events } = play(glassLab(), [
      walk(40),
      [INPUT_FIRE, 1],
      [INPUT_NONE, 200],
    ]);
    assert.ok(events.some((e) => e.includes('sentinel-stunned')));
    assert.ok(!events.some((e) => e.includes('glass-')));
  });
});
