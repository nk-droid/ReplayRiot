import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** One pump of the bell: throw, reel to the collar, hold, let go. */
const pump = (c: number): WaypointAction[] => [
  { kind: 'waitUntil', tick: c },
  { kind: 'chain', action: 'fire' },
  { kind: 'waitUntil', tick: c + 20 },
  { kind: 'chain', action: 'reel', ticks: 32 },
  { kind: 'waitUntil', tick: c + 77 },
  { kind: 'chain', action: 'release' },
];

/**
 * Stage 87 · The Drowned Bell (plans/campaign/stages/stage_087.md), a vault
 * (4 gold fragments from the Drowned Works). The bell is a Heavy (4) pulley
 * load (`pulleys.ts` heavy loads): only two Chain II reels at once on its
 * handle lift it, and a hook bites the handle only from the gallery, inside
 * the amber Loop field.
 *
 * - Echoes 1 and 2 stand on the brace plates and pump once, in phase, in
 *   ticks 240–359 (throw, reel to the collar, hold, let go). The field
 *   switches on at 300 and both fracture at 360 into Loop: that pump
 *   repeats every 2 s, forever. Their manual pump lifts the bell at 269,
 *   before you can reach it.
 * - You dive, swim to the floating crate W (~305), board the bell when it
 *   comes down (~352), ride the first looped lift (389) and, near the top,
 *   jump the loft's iron lip. Exit at ~7.9 s.
 *
 * Changes from the doc (each closes a route found in the cheese hunt):
 * - The step is a one-way ledge: as a block it hung 20 px over the hall
 *   and, under the gallery, walled the hall off.
 * - The Loop field pulses on at 300–419 (doc: 360–479), so echoes fracture
 *   at 360. With the doc's timing the scripted manual pump lifted the bell
 *   at 329 with you already aboard, and the Loop never mattered.
 * - The loft keeps its floor (y 100) but runs to the far wall, and a 20 px
 *   iron lip at its edge stands to y 46: a 2-echo stack on the resting
 *   crown (feet 164) and one echo standing on it (feet 202) both reached
 *   the doc's open loft; only the bell's top near full lift clears the lip.
 *   No roof over the bell's shaft (x 1120–1700), so the rider's jump isn't
 *   capped; the rest of the roof, the loft, lip and far wall are iron
 *   (Anchor Arrows snap). Solo, an anchor in the stone ceiling over the
 *   loft hauled you up there; a ring on the loft's face let a swing pop
 *   you through the slab.
 * - The vault-denial field over the crate and the bell's shaft is cyan
 *   (Mirror), not grey (Stall), and bigger (x 1040–1240, y 60–330): a
 *   stalled echo is stone, and one stalled on (or jumping off) the crown
 *   was a step to the loft. The doc's box also missed vaults off the top
 *   of the crown jump.
 * - An iron collar housing under the handle (x 396–490, y 158–200), and
 *   the Loop field widened to x 100–510 (the gallery's lips and the
 *   housing's top): two echoes on the hall floor reeled the handle at 45°
 *   and pumped by hand, outside the field.
 * - The bell is drawn by `HoistRenderer` as a portcullis (no bell art yet);
 *   its own chain over the two wheels (`via`) isn't drawn. Vaults hide no
 *   gold fragment; the doc's first-clear ink and silver map fragment, the
 *   loft inscription, tide gauge, chapel dressing and bell art are left out.
 */
export const STAGE_087: LevelDef = {
  id: 'the-drowned-bell',
  dayLabel: 'Lv 87 • Vault • Harbor',
  title: 'The Drowned Bell',
  subtitle: 'It took two ringers to lift it. It still does.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 1920,
  maxClones: 2,
  vaultUnlock: { region: 5, goldFragments: 4 },
  parAttempts: 3,
  parTimeMs: 8500,
  parMoves: 18,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(160, 280),
  platforms: [
    block('db-wall', 0, 0, 25),
    block('db-hall', 25, 280, 575),
    ledge('db-step', 360, 220, 80),
    block('db-gallery', 120, 160, 240, 40),
    // The handle's iron collar housing: no hook reaches the handle from
    // below (the hall, the step), only level from the gallery.
    { ...block('db-collar', 396, 158, 94, 42), material: 'metal' },
    block('db-bed', 600, 520, 1100),
    block('db-plinth', 1120, 320, 80, 200),
    // Iron-clad (Anchor Arrows snap): the loft runs to the far wall, and
    // its lip is cleared only from the raised bell.
    { ...block('db-loft', 1240, 100, 460, 40), material: 'metal' },
    { ...block('db-lip', 1240, 46, 20, 54), material: 'metal' },
    { ...block('db-far', 1700, 0, 195), material: 'metal' },
    // An iron roof, open over the bell's shaft.
    { ...block('db-roof', 25, 0, 1095, 20), material: 'metal' },
  ],
  water: [
    {
      id: 'w-belfry',
      x: 600,
      y: 290,
      width: 1100,
      height: 230,
      tide: { lowY: 470, highY: 290, periodTicks: 720, phaseTicks: 0 },
    },
  ],
  braces: [
    { id: 'db-br1', x: 160, y: 160, width: 40 },
    { id: 'db-br2', x: 240, y: 160, width: 40 },
  ],
  pulleys: [
    {
      id: 'db-hr',
      x: 440,
      y: 141,
      load: {
        kind: 'heavy',
        id: 'db-bell',
        weight: 4,
        travelPx: 160,
        toward: { x: 280, y: 141 },
        via: [
          { x: 440, y: 20 },
          { x: 1160, y: 20 },
        ],
      },
    },
  ],
  gates: [
    {
      id: 'db-bell',
      x: 1120,
      y: 240,
      width: 80,
      height: 80,
      liftedBy: 'db-hr',
    },
  ],
  riftFields: [
    {
      id: 'db-sf',
      rect: { x: 1040, y: 60, w: 200, h: 270 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: 1220, y: 300 },
      nodeCoverable: false,
      nodeShielded: true,
    },
    {
      id: 'db-lf',
      // The gallery, its lips and the collar's top: everywhere a hook on
      // the handle can be held from.
      rect: { x: 100, y: 80, w: 410, h: 80 },
      strain: 'loop',
      mode: 'pulse',
      // On for ticks 300–419 of every 600: echoes fracture at 360.
      pulse: { onTicks: 120, offTicks: 480, offsetTicks: 300 },
      nodeAt: { x: 120, y: 120 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'db-w', x: 1080, y: 270, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1400,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'One chain can’t lift the bell. Two at once can.',
    'The static breaks every echo on the gallery: make what it repeats a pump.',
    'Board the bell from the crate at high tide; jump for the loft near the top.',
  ],
};

export const STAGE_087_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Reels from the first brace; loops the pump forever',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 180 },
        { kind: 'face', dir: 1 },
        ...pump(240),
      ],
    },
    {
      roleLabel: 'Reels from the second brace in phase; loops with echo 1',
      actions: [
        { kind: 'runTo', x: 380 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 260 },
        { kind: 'face', dir: 1 },
        ...pump(240),
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 640, maxTicks: 200 },
    { kind: 'swimTo', x: 1100, maxTicks: 400 },
    { kind: 'waitUntil', tick: 352 },
    { kind: 'jumpTo', x: 1170, holdJumpTicks: 8 },
    { kind: 'waitForGate', id: 'db-bell', open: 140, maxTicks: 200 },
    { kind: 'jumpTo', x: 1300 },
    { kind: 'runTo', x: 1434, maxTicks: 200 },
  ],
};
