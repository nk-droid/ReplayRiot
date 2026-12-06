import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type { TideDef } from '../water';
import { block, spawnOn } from './build';

/** A wooden block (Anchor Arrows bite it). */
const wood = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 540 - y
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'wood',
});

/** An iron-sheathed block: Anchor Arrows snap on it. */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 540 - y
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'metal',
});

/**
 * A crow's-nest shaft on the main deck: three one-way rungs you jump up
 * through (the lowest 70 px over the deck), iron sides from the top rung's
 * kerb down to the lowest rung, and a grate roof over the top that stops a
 * jump (arrows pass it). Whoever climbs in stays: from the top rung (the
 * nest, `floor` its top) a level shot clears the kerbs. You walk under it.
 */
const crowsNest = (
  id: string,
  x: number,
  floor: number,
  mid: number
): PlatformDef[] => [
  { id: `${id}-rung-1`, x, y: 230, width: 40, height: 24, style: 'ledge' },
  { id: `${id}-rung-2`, x, y: mid, width: 40, height: 24, style: 'ledge' },
  { id: `${id}-floor`, x, y: floor, width: 40, height: 24, style: 'ledge' },
  {
    id: `${id}-roof`,
    x: x - 10,
    y: floor - 52,
    width: 60,
    height: 10,
    style: 'ledge',
    oneWay: 'down',
  },
  iron(`${id}-side-w`, x - 10, floor - 12, 10, 254 - (floor - 12)),
  iron(`${id}-side-e`, x + 40, floor - 12, 10, 254 - (floor - 12)),
];

/** A tide that holds at low water, then floods for good (segment clock). */
const flood = (low: number, high: number, lowTicks: number): TideDef => ({
  lowY: low,
  highY: high,
  periodTicks: lowTicks + 120 + 6000,
  steps: {
    stops: [
      { y: low, holdTicks: lowTicks },
      { y: high, holdTicks: 6000 },
    ],
    moveTicks: 120,
  },
});

// Segment 1: the bow sands.
const QUAY = 300;
const BAR = 460;
const HULL = 760;
const SEA_DOOR = 1560;
const ROCK = 1820;

// Segment 2: the hold.
const HOLD = 2100;
const HOLD_FLOOR = 500;
/** X: the ledge out of the hold (the main deck's west end). */
const X = 3150;
const TUNNEL_END = 3450;
const HATCH = 3500;
const B2 = 3620;

// Segment 3: the stern.
const DECK = 300;
const DECK_EDGE = 4100;
const GALLERY = 4210;
const DECKS_UP = 150;
const CASTLE = 4540;
const P1_X = 4260;
const P2_X = 4600;

/**
 * Daily 53 · Salvage (plans/daily/challenges/daily_053.md), Week 8 day 4.
 * A clipper wrecked across a sandbar, in three beacon segments, each with
 * its own water on the segment clock: low water that is a road, then a
 * flood that doesn't go back down. Every echo job leaves behind something
 * the water can't undo.
 *
 * - Bow Sands: the bar is dry for 10 s, then a −240 px/s flood current
 *   sweeps it. Echo 1 breaks the cracked planking under the bow hull with a
 *   Heavy Arrow from the quay (76), runs on and stands on the ballast plate
 *   in S1's beat; S1 eats it there (319) and dozes on the plate. Echo 2
 *   holds the winch plate (207). The sea door opens while both are weighed
 *   (320–499); you pass the dozing sentinel, the door, and light B1 (525).
 * - The Hold: a 10 px film at low water, flooding at 8.3 s; it goes live
 *   when the flood reaches the storm cable's tip (y 440, tick 532). You
 *   duck into the bilge under the companionway for the chrono-key (133; it
 *   needs a living hand). Echo 1 reels the iron crate onto the hatch plate
 *   (238). Echo 2 reels the raft out of its tunnel under X (356). You hop
 *   on (498), ride the flood up through the live water, jump onto X and
 *   pass the hatch the crate still holds to B2 with the key (699).
 * - The Stern: the water rises live from tick 0 (live at 2.5 s, over the
 *   deck at 5.5 s). Two crow's nests: echo 1 climbs A and anchors the yard's
 *   ironwood P1 (198); echo 2 climbs B and anchors P2 on the stern post
 *   (230). You haul up the yard ring at 45° from the deck edge (216), drop
 *   onto the gallery, haul across to the stern post ring (340) onto the
 *   castle, and the carried key opens the cabin door (516).
 *   1740 ticks in all (29.0 s).
 *
 * Changes from the doc:
 * - The bow's sea door (a bulkhead at x 1560) opens only while S1 dozes off
 *   a meal on the ballast plate (`enemyWeight: 'fed'`, `blocksOnly`: no
 *   body, no stunned sentinel) and a body holds the winch plate. Arrows
 *   cost no time (you nock and loose on the run), so with the doc's open
 *   bow your own Heavy and Stun Arrows cleared it alone (tested, B1 at
 *   464). A stun on S1 doesn't weigh the ballast plate (tested).
 * - Each flood holds once it comes (`TideDef.steps`, a 100 s high stop):
 *   no second low water to wait for.
 * - The hold's low water is a 10 px film (490, doc 460): in water deep
 *   enough to swim, quick strokes cross at full run speed (234 px/s), so the
 *   doc's wading clock didn't hold. Its low water lasts 8.3 s (doc 10 s)
 *   and the cable tip is at 440 (doc 380): live 32 ticks after the flood
 *   starts.
 * - The key lies in the bilge west of the drop (doc: mid-floor) and needs
 *   a living hand (`returnsIfCarrierDies`): an echo that takes it drowns
 *   with it at 532 and it flies back. The detour is what lets echo 2 pull
 *   the raft before you arrive. With a plain key one echo took the key and
 *   reeled the crate while you pulled the raft (tested, 699 ticks).
 * - The raft waits in a 40 px tunnel under X (doc: under a beam, where
 *   anyone wading into it pushed it out); it comes out only on a chain.
 *   Pulling it yourself you hook it at 487 and drown at 531; reeling the
 *   crate yourself, or one echo doing both jobs, also drowns you (tested).
 * - The crate lies west of the plate (x 2220, plate 2500) and the hatch
 *   350 px along X: an echo standing on the plate shatters at 532 and the
 *   hatch shuts before you get there (tested).
 * - The stern's rings are fired from two one-way crow's nests into
 *   ironwood panels (`PanelDef.minFlight` 320 and 420; Anchor Arrows now
 *   need a long shot on ironwood). In the doc echo 1 fired R1 from the deck
 *   edge and echo 2 R2 from the gallery, both places you reach at the same
 *   moment: on plain wood your own 45° anchor from the deck edge plus one
 *   echo cleared the stern (tested, 475 ticks). Now your shots are too
 *   short (deck edge 277 px, gallery at most 386) and snap; whoever climbs
 *   a nest stays in it, so one echo can't ring both.
 * - Stern geometry: the gallery is 150 px up (x 4210–4320), the castle 220
 *   px past it at the same height; haul 1 runs 45° up the yard (R1 at
 *   (4260, 85)), haul 2 level across to the stern post (R2 at (4600, 120)).
 *   The water stops at 170 (doc 140), under both. The cabin door is at
 *   x 4900 (doc 5400); the chrono-key comes across B2 (`KeyDef.carried`).
 * - Missing: the tide gauge and its LIVE AT mark, the current's foam
 *   lines, the cable's spark tell, the mast stub, and the Rift Fragment
 *   reward (no engine field).
 */
export const DAILY_053: LevelDef = {
  id: 'daily-053-salvage',
  dayLabel: 'Daily 79 • Deep Water',
  title: 'Salvage',
  subtitle: 'Leave behind what the water can’t undo.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 5760,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 31000,
  parMoves: 45,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, bind: true, quickRelease: true, showArc: true },
  spawn: spawnOn(66, 420),
  segments: [
    {
      id: 'bow-sands',
      title: 'Bow Sands',
      spawn: spawnOn(66, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 420 },
    },
    {
      id: 'the-hold',
      title: 'The Hold',
      spawn: spawnOn(1846, 420),
      maxClones: 2,
      beacon: { x: B2, y: DECK },
      requires: { key: true },
    },
    {
      id: 'the-stern',
      title: 'The Stern',
      spawn: spawnOn(B2 - 14, DECK),
      maxClones: 2,
    },
  ],
  platforms: [
    block('sv-wall-w', 0, 0, 25),
    // Segment 1.
    block('sv-quay', 25, 420, QUAY - 25),
    block('sv-bar', QUAY, BAR, ROCK - QUAY),
    wood('sv-hull', HULL, 140, 60, 240),
    {
      id: 'sv-sea-door',
      x: SEA_DOOR,
      y: 0,
      width: 20,
      height: BAR,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-ballast',
      controlledBySwitchIds: ['p-ballast', 'p-winch'],
      material: 'metal',
    },
    block('sv-rock', ROCK, 420, 80),
    // Segment 2: the companionway roofs the bilge where the key lies.
    wood('sv-companionway', 1900, 420, HOLD - 1900, 30),
    block('sv-hold-floor', 1900, HOLD_FLOOR, TUNNEL_END - 1900),
    iron('sv-deck', X, DECK, DECK_EDGE - X, 160),
    iron('sv-tunnel-end', TUNNEL_END, 460, DECK_EDGE - TUNNEL_END, 80),
    {
      id: 'sv-hatch',
      x: HATCH,
      y: 0,
      width: 20,
      height: DECK,
      style: 'bridge',
      behavior: 'retract',
      controlledBySwitchId: 'p-hatch',
      material: 'metal',
    },
    // Segment 3: two crow's nests.
    ...crowsNest('sv-nest-a', 3780, 104, 172),
    ...crowsNest('sv-nest-b', 3960, 139, 185),
    iron('sv-gallery', GALLERY, DECKS_UP, 110),
    iron('sv-castle', CASTLE, DECKS_UP, 5760 - CASTLE - 20),
    block('sv-wall-e', 5740, 0, 20),
  ],
  breakables: [{ id: 'planks', x: HULL, y: 380, w: 60, h: 80 }],
  panels: [
    { id: 'p1', x: P1_X, y: 70, width: 20, height: 25, minFlight: 320 },
    { id: 'p2', x: P2_X, y: 106, width: 20, height: 20, minFlight: 420 },
  ],
  water: [
    {
      id: 'bow',
      x: QUAY,
      y: 300,
      width: ROCK - QUAY,
      height: 240,
      tide: flood(480, 300, 600),
      segment: 0,
    },
    {
      id: 'hold',
      x: 1900,
      y: 300,
      width: TUNNEL_END - 1900,
      height: HOLD_FLOOR - 300,
      tide: flood(490, 300, 500),
      lethal: 'electric',
      chargedBy: 'n-cable',
      liveFromY: 440,
      segment: 1,
    },
    {
      id: 'stern',
      x: 3700,
      y: 170,
      width: 2040,
      height: 370,
      startY: 520,
      rise: { pxPerSec: 40, startTick: 0 },
      lethal: 'electric',
      chargedBy: 'n-stern',
      liveFromY: 420,
      segment: 2,
    },
  ],
  currents: [
    { id: 'flood', x: QUAY, y: 300, width: ROCK - QUAY, height: 160, vx: -240 },
  ],
  arcNodes: [
    { id: 'n-cable', x: 2800, y: 440, r: 12, lug: null },
    { id: 'n-stern', x: 4150, y: 420, r: 12, lug: null },
  ],
  switches: [
    {
      id: 'p-winch',
      x: 900,
      y: BAR,
      width: 80,
      color: 'cyan',
      label: 'Winch',
      wirePoints: [],
      enemyWeight: 'none',
    },
    {
      id: 'p-ballast',
      x: 1110,
      y: BAR,
      width: 80,
      color: 'magenta',
      label: 'Ballast',
      wirePoints: [],
      blocksOnly: true,
      enemyWeight: 'fed',
    },
    {
      id: 'p-hatch',
      x: 2500,
      y: HOLD_FLOOR,
      width: 80,
      color: 'amber',
      label: 'Hatch',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [
    { id: 'iron', x: 2220, y: 460, size: 40, material: 'iron' },
    { id: 'raft', x: 3410, y: 460, size: 40 },
  ],
  sentinels: [
    {
      id: 'S1',
      x: 1250,
      y: 438,
      minX: 1100,
      maxX: 1400,
      speed: 120,
      radius: 22,
    },
  ],
  key: {
    id: 'k',
    x: 1915,
    y: 480,
    returnsIfCarrierDies: true,
    carried: true,
  },
  exit: {
    x: 4900,
    y: DECKS_UP,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: true,
  },
  hints: [
    'The sea door wants its ballast sunk by a sentinel sleeping off a meal, and a body on the winch. A stunned sentinel is too light.',
    'Fetch the key from the bilge yourself: an echo that carries it drowns with it when the hold goes live.',
    'Only iron holds the hatch plate through live water. Have the raft out of its tunnel before you get there.',
    'Ironwood takes only a long shot. Send your echoes up the crow’s nests to ring the yard and the stern post.',
  ],
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

/** Segment 2: hop the iron crate on the way in. */
const hopIron: WaypointAction[] = [
  { kind: 'runTo', x: 2196, maxTicks: 200 },
  { kind: 'jumpTo', x: 2290 },
];

/** Segment 3: up a crow's-nest shaft (three one-way rungs) and shoot east. */
const climbNest = (x: number): WaypointAction[] => [
  { kind: 'runTo', x, maxTicks: 300 },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'jump' },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor' },
  wait(600),
];

export const DAILY_053_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Breaks the planks, feeds S1 on the ballast plate',
          actions: [
            { kind: 'face', dir: 1 },
            { kind: 'fire', arrow: 'heavy' },
            { kind: 'runTo', x: 1150, maxTicks: 400 },
            wait(600),
          ],
        },
        {
          roleLabel: 'Holds the winch plate',
          actions: [{ kind: 'runTo', x: 940, maxTicks: 400 }, wait(700)],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1050, maxTicks: 400 },
        { kind: 'waitForSwitch', switchId: 'p-ballast', maxTicks: 400 },
        { kind: 'runTo', x: 1800, maxTicks: 400 },
        { kind: 'jumpTo', x: 1860 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Reels the iron crate onto the hatch plate',
          actions: [
            ...hopIron,
            { kind: 'runTo', x: 2600, maxTicks: 300 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 72 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'release' },
            wait(600),
          ],
        },
        {
          roleLabel: 'Reels the raft out of the tunnel',
          actions: [
            ...hopIron,
            { kind: 'runTo', x: 3060, maxTicks: 600 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 80 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'release' },
            wait(600),
          ],
        },
      ],
      finalPlayer: [
        // Into the bilge under the companionway for the key.
        { kind: 'runTo', x: 2130, maxTicks: 200 },
        { kind: 'runTo', x: 1940, maxTicks: 200 },
        ...hopIron,
        { kind: 'runTo', x: 2506, maxTicks: 300 },
        { kind: 'jumpTo', x: 2610 },
        { kind: 'runTo', x: 3070, maxTicks: 600 },
        { kind: 'jumpTo', x: 3120, holdJumpTicks: 6 },
        // Ride the flood up through the live water and step onto X.
        { kind: 'waitForWater', id: 'hold', above: 400 },
        { kind: 'jumpTo', x: 3190 },
        { kind: 'runTo', x: B2, maxTicks: 300 },
      ],
    },
    {
      clones: [
        { roleLabel: 'Nest A: R1 in the yard', actions: climbNest(3800) },
        { roleLabel: 'Nest B: R2 on the stern post', actions: climbNest(3980) },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 4064, maxTicks: 300 },
        { kind: 'waitUntil', tick: 200 },
        // Haul up the yard ring and drop onto the gallery.
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 70 },
        { kind: 'chain', action: 'release' },
        wait(20),
        { kind: 'runTo', x: 4292, maxTicks: 100 },
        // Across to the stern post ring and onto the castle.
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 80 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 4934, maxTicks: 300 },
      ],
    },
  ],
};
