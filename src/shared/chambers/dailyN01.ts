import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Daily N01 · Glass Footing (plans/daily/challenges/new_n01.md), Echo
 * Works, Novice. One chasm too wide to jump, spikes at the bottom and a
 * pane of echo glass flush with both lips. The glass holds only echoes:
 * you fall through it, the echo of your fall walks out onto it and stops
 * where you died. Jump out into the chasm far enough, and that echo is a
 * step halfway across.
 */
export const DAILY_N01: LevelDef = {
  id: 'daily-n01-glass-footing',
  dayLabel: 'Daily 1 • Echo Works',
  title: 'Glass Footing',
  subtitle: 'Lose your footing once. Stand on it after.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 960,
  maxClones: 1,
  parAttempts: 5,
  parTimeMs: 7000,
  parMoves: 8,
  echoVault: false,
  spawn: spawnOn(60, 460),
  platforms: [
    block('gf-floor-w', 25, 460, 275),
    // The spike bed, 60 px under the glass.
    block('gf-pit', 300, 520, 320, 20),
    block('gf-floor-e', 620, 460, 315),
    // Echo glass across the whole chasm, flush with both floors.
    {
      id: 'gf-glass',
      x: 300,
      y: 460,
      width: 320,
      height: 16,
      style: 'ledge',
      solidFor: 'echoes',
    },
  ],
  switches: [],
  lasers: [],
  spikes: [{ id: 'gf-spikes', x: 300, y: 520, width: 320, orientation: 'up' }],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 840,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The cyan glass holds echoes, not you.',
    'Your echo stops where your run ended.',
    'Jump far out over the glass before you fall.',
    'An echo standing on the glass is solid under your feet.',
  ],
};

/**
 * The echo is a fall: a running jump from the lip, so the echo lands on the
 * glass near the middle and stops there. You hop onto its head from the lip
 * and jump on to the far floor.
 */
export const DAILY_N01_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Jumps into the chasm: stands on the glass mid-way',
      actions: [
        { kind: 'runTo', x: 280 },
        { kind: 'jumpTo', x: 470, maxTicks: 120 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 284 },
    { kind: 'waitUntil', tick: 130 },
    { kind: 'jumpTo', x: 470 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'runTo', x: 880 },
  ],
};
