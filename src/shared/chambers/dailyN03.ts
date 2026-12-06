import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The upper storey's walking surface (yours). */
const UP = 280;
/** The lower floor (your echoes'). */
const DOWN = 460;

/** A door on the upper storey, from the ceiling down to its floor. */
const door = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 0,
  width: 40,
  height: UP,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'retract',
});

/** A plate on the lower floor, wired up to its door on the storey above. */
const plate = (
  id: string,
  x: number,
  y: number,
  doorX: number,
  color: SwitchDef['color'],
  label: string
): SwitchDef => ({
  id,
  x,
  y,
  width: 80,
  color,
  label,
  wirePoints: [
    { x: x + 40, y },
    { x: x + 40, y: UP + 40 },
    { x: doorX + 20, y: UP + 40 },
    { x: doorX + 20, y: UP + 20 },
  ],
});

/**
 * Daily N03 · Downstairs (plans/daily/challenges/new_n03.md), Echo Works,
 * Expert. Two storeys. The upper one is now glass end to end: it holds you
 * and nothing else, so every echo drops through it the moment it leaves
 * the spawn landing and lives out your keys on the floor below. Upstairs
 * two doors stand in your way; downstairs, past each door's line, the
 * plate that opens it, with a spike strip to hop, a portcullis and a step
 * up to the far plate.
 *
 * Nobody upstairs can pass a door while you record (no plate is held), so
 * the insight is the desync: walk into the shut door and keep holding.
 * You stand still; your echo, downstairs where no door is, keeps walking
 * to the plate. Every jump you make up here is a jump it makes down there.
 * The favour runs both ways: the portcullis below answers a plate on the
 * glass, and only you can stand on glass, so in the final run you hold it
 * while echo 2 goes under.
 */
export const DAILY_N03: LevelDef = {
  id: 'daily-n03-downstairs',
  dayLabel: 'Daily 46 • Echo Works',
  title: 'Downstairs',
  subtitle: 'Your echo walks your keys on the floor below.',
  bgKey: 'bg-hall-of-mirrors',
  bgAssetUrl: 'assets/backgrounds/hall-of-mirrors.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 10000,
  parMoves: 20,
  echoVault: false,
  spawn: spawnOn(50, UP),
  platforms: [
    // Downstairs: the echoes' floor, a spike strip, the step to P2.
    block('ds-floor', 25, DOWN, 910),
    block('ds-step', 700, DOWN - 40, 235, 40),
    // Upstairs: stone landings at both ends, now glass between them.
    block('ds-landing-w', 25, UP, 95, 20),
    {
      id: 'ds-glass',
      x: 120,
      y: UP,
      width: 700,
      height: 20,
      style: 'stone',
      solidFor: 'runner',
    },
    block('ds-landing-e', 820, UP, 115, 20),
    door('D1', 380, 'P1'),
    door('D2', 600, 'P2'),
    // Downstairs, from the glass's underside to the floor: up while you
    // stand on U.
    {
      id: 'DD',
      x: 640,
      y: UP + 20,
      width: 40,
      height: DOWN - UP - 20,
      style: 'bridge',
      controlledBySwitchId: 'U',
      behavior: 'retract',
      skin: 'portcullis',
    },
  ],
  switches: [
    plate('P1', 460, DOWN, 380, 'amber', 'Below the first door'),
    plate('P2', 780, DOWN - 40, 600, 'cyan', 'Below the second door'),
    // On the glass: yours alone. It lifts the portcullis below.
    {
      id: 'U',
      x: 200,
      y: UP,
      width: 60,
      color: 'magenta',
      label: 'Upstairs',
      wirePoints: [
        { x: 230, y: UP },
        { x: 230, y: UP + 20 },
        { x: 660, y: UP + 20 },
      ],
    },
  ],
  lasers: [],
  spikes: [{ id: 'ds-spikes', x: 300, y: DOWN, width: 60, orientation: 'up' }],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 850,
    y: UP,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The glass holds only you. Your echo falls and walks your keys below.',
    'A shut door stops you, not your echo. Keep holding against it.',
    'Jump where your echo must jump: over the spikes, onto the step.',
    'Only you can stand on the magenta plate. Hold it while echo 2 goes under.',
  ],
};

/**
 * Each echo is you walking into a shut door and holding on: downstairs it
 * hops the spikes and walks on past the door's line onto that door's plate.
 * Echo 2 hops the step to P2 while you lean on D2; in the final run you
 * wait on U until it is under the portcullis, then walk out.
 */
export const DAILY_N03_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Leans on D1 upstairs: downstairs, walks on to P1',
      actions: [
        { kind: 'walk', dir: 1, ticks: 50 },
        // The hop over the spikes below; up here it ends against D1.
        { kind: 'jumpTo', x: 2000, maxTicks: 60 },
      ],
    },
    {
      roleLabel: 'Leans on D2 upstairs: downstairs, hops the step onto P2',
      actions: [
        { kind: 'walk', dir: 1, ticks: 50 },
        { kind: 'jumpTo', x: 2000, maxTicks: 85 },
        // The hop onto the step below; up here it ends against D2.
        { kind: 'jumpTo', x: 2000, maxTicks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 230 },
    { kind: 'waitForSwitch', switchId: 'P2', maxTicks: 400 },
    { kind: 'runTo', x: 880 },
  ],
};
