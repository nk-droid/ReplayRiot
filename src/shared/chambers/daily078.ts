import { ECHO_THIEF } from '../bosses';
import type { ThiefHeistDef, ThiefPhaseDef } from '../echoThief';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** The Long Reading Room's floor: the hijack road. */
const FLOOR = 480;
/** The perch, the gallery bridge and the east ledge (arrow line y 301). */
const GALLERY = 320;

/** Her alcove, the same in both phases. */
const ALCOVE: Omit<ThiefHeistDef, 'thefts' | 'gloat' | 'ring'> = {
  windupTicks: 45,
  hopPx: 80,
  bag: { x: 1650, y: 400, w: 50, h: 80 },
  knot: { x: 1680, y: 290, w: 40, h: 40 },
  sack: { x: 1640, y: 331, w: 80, h: 149 },
  body: { x: 1720, y: 120, w: 80, h: 360 },
  windowTicks: 150,
  cooldownTicks: 300,
};

/** Campaign fields a Heist leaves idle (`ThiefPhaseDef.heist`). */
const IDLE: Pick<
  ThiefPhaseDef,
  | 'mode'
  | 'floorY'
  | 'startX'
  | 'facing'
  | 'opening'
  | 'thefts'
  | 'puppets'
  | 'range'
  | 'walk'
> = {
  mode: 'pickpocket',
  floorY: FLOOR,
  startX: 1760,
  facing: -1,
  opening: 0,
  thefts: [],
  puppets: ['haul'],
  range: 0,
  walk: { x0: 1760, x1: 1760 },
};

/** A bridge deck switched by a plate or a lever. */
const deck = (
  id: string,
  x: number,
  width: number,
  sw: string,
  behavior: 'extend' | 'retract'
): PlatformDef => ({
  id,
  x,
  y: GALLERY,
  width,
  height: 20,
  style: 'bridge',
  controlledBySwitchId: sw,
  behavior,
});

/**
 * Daily 78 · Thief's Heist (plans/daily/challenges/daily_078.md), Week 12
 * day 1: the Echo Thief rehearsed as a two-phase Heist. Rules:
 * `echoThief.ts` (`ThiefPhaseDef.heist`). She hovers in her alcove behind
 * an iron shutter that lifts only while a body stands on its magenta plate,
 * and steals by slot on her belt clock: the echo in that slot hauls itself
 * right along the floor to her sack (3 px a tick, deadly to touch), its
 * knot gold. A Stun Arrow in the gold knot staggers her: the thread snaps,
 * the echo stalls where it stands, and a 150-tick window takes one knot
 * arrow (one seal). The knot's white rim lasts 300 ticks from the stagger.
 *
 * - The Pickpocket (1 seal): echo 1 (the bait) parks at 1237, west of the
 *   plate; echo 2 holds the perch plate. You climb step-w and the perch
 *   (arrow line y 301) and loose the stagger at 601, before she has even
 *   stolen (600): it flies into the shut shutter, which lifts at 633 as the
 *   bait walks onto the plate, and lands at 657 with the bait on it (1408).
 *   It stalls there, the shutter stays open, and the seal arrow (641) lands
 *   at 697. The firing window is 589–622 (0.57 s).
 * - The Heist (3 seals): echo 1 walks through the gallery lever (279,
 *   latching the gallery bridge) to the same spot; stolen at 480, staggered
 *   at 537 on the plate, seal at 577. You cross to the east ledge and take
 *   the rack. Theft 2 takes echo 2 off the perch plate at 960; you stagger
 *   it at 1002 (it stalls at 772) and seal at 1037. She hoists the sack at
 *   1326 and gloats (knot gold) at 1362; your stagger at 1385 opens the last
 *   window with her drawstring ring up: hooked at 1398, tied at the post at
 *   1400. The Sack Snatch ends the rehearsal. 2099 ticks (35.0 s).
 *
 * Changes from the doc:
 * - The engine is the campaign Thief with a Heist switched on per phase
 *   (`ThiefPhaseDef.heist`): thefts by slot on a fixed clock, hauls (a new
 *   `haul` puppet script), the knot, windows, Gorge, gloats and the Sack
 *   Snatch. The doc's `power: 'theft-hijack'` would have been a new boss;
 *   stage 80 runs exactly as before.
 * - No reading ledge (doc: ledge-w, y 360 at x 880–1000). A jump on its east
 *   end put your arrow at knot height inside the bow's 720 px: the bait
 *   alone and two jump-shots broke the Pickpocket (tested, 717 ticks), the
 *   perch keeper unneeded. Now step-w is 60 px up (x 620–740) and the perch
 *   100 px above it (x 870–1120): from step-w your arrow line is never at
 *   knot height east of x 918 (it must reach 970 to carry), so only the
 *   perch, its east half, puts an arrow on the knot. p-perch moved to
 *   480–600, clear of step-w.
 * - The east ledge spans 1320–1520 (doc 1400–1520) and the gallery bridge
 *   1120–1320 (doc 1120–1400). With the doc's ledge a bait stalled on the
 *   plate's west end was a pedestal you jumped from to knot height (tested:
 *   centre 321); now whoever stands on a stall anywhere on the plate has
 *   the ledge overhead (centre 359 at best).
 * - The knot takes only level arrows: a rising (45°) one clanks on the
 *   sack's lip, and so does any arrow below the knot (the sack, x 1640–1720
 *   from y 331). A 45° jump-shot from just east of the shutter skimmed 1 px
 *   over the knot's corner with the shutter shut; the rule closes it.
 * - The east ledge and the shutter are iron (`material: 'metal'`): an
 *   Anchor Arrow snaps on them. An anchor ring under the ledge or on the
 *   shutter's face would be a chain ring to hang or swing at knot height.
 * - Riding a stolen echo kills you: standing on its head counts as the
 *   touch, or you could ride the bait toward the plate and jump from it.
 * - The doc's "no progress" on an empty-handed theft is strict: gloats
 *   count only from the last theft's stall. Were an empty theft to start
 *   them, phase 2's slot 2 would be optional (gloat windows for seals 3
 *   and 4).
 * - A haul hops a stall or a low wall (≤ 80 px) in its path: stalls are
 *   solid, and an unstaggered second haul stopped dead at the bait on the
 *   plate (the knot gold for good) instead of reaching the sack (now bagged
 *   at 1330, 22.2 s; doc ≈ 21.7 s).
 * - Phase 1 has no gallery: the lever and bridge belong to phase 2 only
 *   (the phase `layer`), in place of the doc's padlock and the shriek that
 *   snaps it. The rack is on the east ledge (centre y 280).
 * - The Sack Snatch escapes at once (status escaped); the exit (behind her)
 *   is never reached. Touching her body kills you, and an echo.
 * - Left out: the Ember Tip reward and the Chrono Lance (no engine fields),
 *   gap hops for hauls (the road is flat), the HUD portrait pulse, and the
 *   supplementary sheet (the hook-hand, thread, knot rims, swollen sack and
 *   ring are code-drawn over the main sheet; she is drawn 360 px tall).
 */
export const DAILY_078: LevelDef = {
  id: 'daily-078-thiefs-heist',
  dayLabel: 'Daily 78 • Warden Rehearsals II',
  title: 'Thief’s Heist',
  subtitle: 'She steals slot 1 first. Let her.',
  bgKey: 'bg-arcane-archives',
  bgAssetUrl: 'assets/backgrounds/arcane-archives.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 45000,
  parMoves: 60,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  // She hovers in her alcove, drawn 360 px tall, facing the room.
  boss: { boss: ECHO_THIEF, x: 1760, y: FLOOR, height: 360, faceLeft: true },
  spawn: spawnOn(66, FLOOR),
  segments: [
    {
      id: 'pickpocket',
      title: 'The Pickpocket',
      spawn: spawnOn(66, FLOOR),
      maxClones: 2,
    },
    {
      id: 'heist',
      title: 'The Heist',
      spawn: spawnOn(66, FLOOR),
      maxClones: 2,
    },
  ],
  echoThief: [
    {
      ...IDLE,
      rule: 'At 10.0 s she steals the echo in slot 1 and it hauls itself along the floor to her sack, her knot gold. The shutter lifts only while a body holds its plate. Lead the stagger: her stolen echo stalls where it stands. Then one knot arrow in the window.',
      seals: ['knot'],
      heist: { ...ALCOVE, thefts: [{ slot: 1, tick: 600 }] },
    },
    {
      ...IDLE,
      rule: 'She steals slot 1 at 8.0 s and slot 2 at 16.0 s. Stall the first on the shutter plate, stagger the second before it reaches the sack, then stagger her gloat: hook the drawstring ring and tie it at the post.',
      seals: ['knot', 'knot', 'snatch'],
      layer: ['bridge-gal', 'lever-gal'],
      heist: {
        ...ALCOVE,
        thefts: [
          { slot: 1, tick: 480 },
          { slot: 2, tick: 960 },
        ],
        gloat: {
          afterTicks: 360,
          everyTicks: 360,
          hoistTicks: 36,
          exposeTicks: 90,
        },
        ring: { x: 1690, y: 300 },
      },
    },
  ],
  platforms: [
    block('th-wall-w', 0, 0, 20),
    block('th-wall-e', 1900, 0, 20),
    block('th-floor', 20, FLOOR, 1880),
    ledge('step-w', 620, 420, 120),
    deck('perch', 870, 250, 'p-perch', 'extend'),
    // Phase 2: the lever is armed right; a body walking right latches it.
    deck('bridge-gal', 1120, 200, 'lever-gal', 'retract'),
    { ...block('ledge-e', 1320, GALLERY, 200, 20), material: 'metal' },
    {
      id: 'shutter',
      x: 1560,
      y: 120,
      width: 40,
      height: 300,
      style: 'bridge',
      controlledBySwitchId: 'p-shutter',
      behavior: 'retract',
      material: 'metal',
    },
  ],
  switches: [
    {
      id: 'p-perch',
      x: 480,
      y: FLOOR,
      width: 120,
      color: 'cyan',
      label: 'PERCH',
      wirePoints: [],
    },
    {
      id: 'p-shutter',
      x: 1360,
      y: FLOOR,
      width: 120,
      color: 'magenta',
      label: 'SHUTTER',
      wirePoints: [],
    },
  ],
  levers: [
    {
      id: 'lever-gal',
      x: 1200,
      y: FLOOR,
      state: 'right',
      targets: ['bridge-gal'],
    },
  ],
  posts: [{ id: 'post-snatch', x: 1460, y: GALLERY }],
  racks: [{ id: 'rack-e', x: 1500, y: GALLERY - 40 }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // Behind her: never reached (the Sack Snatch ends the rehearsal).
  exit: {
    x: 1828,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'She steals by slot on her belt clock: slot 1 first. Put the echo you mean to lose there.',
    'The shutter lifts only while a body stands on its plate. Fire before it opens: from the perch the arrow needs 0.75 s to reach it.',
    'Her stolen echo stalls exactly where it stands when she staggers. Stall it on the plate and the shutter stays open.',
    'Only the perch’s east half puts a level arrow on the knot. In phase 2, stagger her gloat: the drawstring ring shows, hook it and tie it at the post.',
  ],
};

/** Spawn → step-w → the perch's east end, facing her. */
const toPerch: WaypointAction[] = [
  { kind: 'runTo', x: 580 },
  { kind: 'jumpTo', x: 680, holdJumpTicks: 10 },
  { kind: 'runTo', x: 752 },
  { kind: 'jumpTo', x: 960, holdJumpTicks: 30 },
  { kind: 'runTo', x: 1106 },
  { kind: 'face', dir: 1 },
];

export const DAILY_078_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel:
            'The bait: parked west of the shutter plate, stolen at 10 s',
          actions: [{ kind: 'runTo', x: 1254 }],
        },
        {
          roleLabel: 'The perch keeper: holds the perch plate',
          actions: [{ kind: 'runTo', x: 540 }],
        },
      ],
      finalPlayer: [
        ...toPerch,
        { kind: 'waitUntil', tick: 600 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 640 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'The bait: latches the gallery lever, stolen at 8 s',
          actions: [{ kind: 'runTo', x: 1254 }],
        },
        {
          roleLabel: 'The perch keeper: stolen from the plate at 16 s',
          actions: [{ kind: 'runTo', x: 540 }],
        },
      ],
      finalPlayer: [
        ...toPerch,
        { kind: 'waitUntil', tick: 480 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 520 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1488 },
        { kind: 'runTo', x: 1460 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 980 },
        { kind: 'fire' },
        { kind: 'waitUntil', tick: 1015 },
        { kind: 'fire' },
        { kind: 'waitForThief', until: 'gloat', maxTicks: 600 },
        { kind: 'fire' },
        {
          kind: 'waitForShackle',
          id: 'thief-drawstring',
          until: 'hookable',
          maxTicks: 120,
        },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 30 },
      ],
    },
  ],
};
