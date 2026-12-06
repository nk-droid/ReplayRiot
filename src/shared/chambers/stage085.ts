import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 85 · Shipwreck Salvage (plans/campaign/stages/stage_085.md). Six
 * screens of the wrecked galleon *Meridian Gull* in three segments. A
 * three-part chrono-key (`keyParts.ts`) is split across the wreck: each
 * segment hides one part behind two or three routes, its beacon lights
 * only once that part is held, and the crane cage (the exit) wants all
 * three. The main path is solo (the doc's low routes); echoes open faster
 * lines and the crow's-nest gold.
 *
 * Segment 1, the Bow (screens 1–2):
 * - In through the hull breach at low tide, down to the forecastle bed and
 *   under the cargo rack. From the bed, hook iron crate IC1 at 45° and
 *   reel: it slides off the rack onto plate pB, and door D1 opens.
 * - Swim up with the tide (15 s period, low at tick 0; high water 6.4–8.6
 *   s) onto the locker shelf, take the bow shard, step through D1 onto
 *   the midship lower deck, hop mite M5 and the ladder foot to beacon B1.
 * - Upper route: three 45° Stun Arrows from the beach make a ladder up the
 *   hull panel; the crumbling plank drops you onto the shelf.
 * Segment 2, the Hold (screens 3–4):
 * - Hop crate stacks A, B and C over the live bilge (mites M6, M7). On
 *   stack B, hook IC2 and walk it off its bracket onto plate pN: the bilge
 *   breaker cuts the node and the bilge goes dark for the segment.
 * - From stack D, a 45° arrow cuts the purser's cage rope; the cage sinks
 *   into the dead bilge with the hold shard inside. Dive, take it,
 *   climb out by the cargo step and the aft ramp, past mite M8 to B2.
 * - High route: an echo stands in stall field F1 for 53 ticks and jumps,
 *   stalling mid-jump as a step to the hanging cage's roof.
 * Segment 3, the Stern (screens 5–6):
 * - From landing stage LS5, hook the drifting crate C5 back against the
 *   current and tie it at post P5 (mooring, as stage 82). Hop LS5 → C5 →
 *   the coping onto the stern gallery.
 * - Stun chime bat bat-c, put a 45° Stun Arrow in the castle panel, climb
 *   it onto the cabin balcony (the stern shard), cross the gangplank to the
 *   harbor wall and enter the crane cage.
 * - Chain route: an echo moors C5, so your chain is free to hook an
 *   Anchor Arrow in the lantern bracket and haul up onto the balcony.
 *
 * Changes from the doc:
 * - The cargo stack is a 40 px rack (y 380–420) you walk under: as a solid
 *   stack it walled the bed off from x 941 until high tide.
 * - The bulkhead rises to the top of the world and the midship upper deck
 *   has no hatchway: from the forecastle deck the only way on is the
 *   plank, so the shelf always needs D1 (the hatchway, or the deck's east
 *   end, dropped you behind M5 to B1 with the shard, skipping D1 and pB).
 *   M5 turns at a 16 px ladder foot (x 1766) short of B1.
 * - The purser's cage is a 40 px hanging iron crate (top 170 = the doc's
 *   cage floor). The hold shard is inside it (y 180, doc 150), so you take
 *   it standing on the roof; locked in while the cage drops, it can't be
 *   snatched mid-fall (a solo jump from stack D to the cargo step did, and
 *   skipped the breaker), nor off the sunk cage without entering the
 *   water (an echo diving into the live bilge did).
 * - IC2 lands on pN beside you only if you walk back as you reel (stack B
 *   is 80 px wide): reel, step to its west end, reel again.
 * - The crow's nest is at y 40 (doc 50) and the gold at (910, 20) with a
 *   12 px reach: from the deck a jump's apex reached the doc's gold
 *   (reach 30) solo. A stool echo on the deck is now needed (or a vault).
 * - The lantern bracket is at x 4980–5060 (doc 4920–5000), out over the
 *   balcony: hauled to a ring under the doc's bracket you hang 3 px below
 *   the balcony with no swing room, so the chain route never landed.
 * - The bat flies x 4900–4985 (doc 4900–5100): east of 4990 is the castle.
 * - The gun deck's stair is 80 px (x 3840–3920, doc 3880–3920) so the gun
 *   deck has no gap over the tunnel; the bilge ends at the cargo step
 *   (x 3320) where the ramp walls it.
 * - Two-rung one-way ladders on the west faces of stacks C and D: with
 *   the bilge cut, a fall between B and C or C and D was a soft-lock (the
 *   stacks wall the bed). Both lead on to the stack you were jumping for.
 * - Left out: the Drowned Bell mural (no mural object), the wreck dressing.
 */
/** A 10 px one-way ladder rung, 40 px wide (thin, so rungs stack). */
const rung = (id: string, x: number, y: number): PlatformDef => ({
  ...ledge(id, x, y, 40),
  height: 10,
});

export const STAGE_085: LevelDef = {
  id: 'shipwreck-salvage',
  dayLabel: 'Lv 85 • Wreck',
  title: 'Shipwreck Salvage',
  subtitle: 'Three shards, one wreck, many ways in.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 5760,
  maxClones: 2,
  parAttempts: 4,
  parTimeMs: 55000,
  parMoves: 70,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(160, 420),
  segments: [
    {
      id: 'the-bow',
      title: 'The Bow',
      spawn: spawnOn(160, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 290 },
      requires: { keyParts: ['part-bow'] },
    },
    {
      id: 'the-hold',
      title: 'The Hold',
      spawn: spawnOn(1846, 290),
      maxClones: 2,
      beacon: { x: 3800, y: 220 },
      requires: { keyParts: ['part-hold'] },
    },
    {
      id: 'the-stern',
      title: 'The Stern',
      spawn: spawnOn(3786, 220),
      maxClones: 2,
    },
  ],
  keyParts: [
    { id: 'part-bow', x: 1320, y: 258 },
    // Inside the cage, 10 px under its roof: stand on the cage to take it.
    { id: 'part-hold', x: 3200, y: 180, attachedTo: 'ss-cage' },
    { id: 'part-stern', x: 5120, y: 58 },
  ],
  platforms: [
    block('ss-wall-l', 0, 0, 25),
    block('ss-wall-r', 5735, 0, 25),
    // Screen 1: the beach and the bow.
    block('ss-beach', 25, 420, 615),
    { ...block('ss-hull-wall', 600, 120, 40, 220), material: 'wood' },
    { ...block('ss-fore-deck', 640, 160, 660, 40), material: 'wood' },
    {
      id: 'ss-plank',
      x: 1300,
      y: 160,
      width: 40,
      height: 40,
      style: 'stone',
      crumble: true,
      material: 'wood',
    },
    { ...block('ss-fore-deck-b', 1340, 160, 60, 40), material: 'wood' },
    { ...block('ss-nook', 640, 280, 80, 20), material: 'wood' },
    // A cargo rack: you walk the bed under it.
    block('ss-cargo', 760, 380, 80, 40),
    block('ss-fore-bed', 640, 520, 760),
    // The crow's nest: 120 px over the deck (a stool's jump, not a hop).
    ledge('ss-crow', 860, 40, 100),
    // Screen 2: the bosun's locker and the midship lower deck.
    { ...block('ss-shelf', 1240, 280, 160, 20), material: 'wood' },
    // The bulkhead rises to the poop: the forecastle deck is a dead end, so
    // its only way on is the crumbling plank down onto the locker shelf.
    { ...block('ss-bulkhead', 1400, 0, 40, 210), material: 'wood' },
    {
      id: 'ss-d1',
      x: 1400,
      y: 210,
      width: 40,
      height: 80,
      style: 'bridge',
      controlledBySwitchId: 'ss-pb',
      behavior: 'retract',
    },
    { ...block('ss-mid-deck', 1440, 160, 480, 40), material: 'wood' },
    block('ss-lower-deck', 1400, 290, 600),
    // A ladder foot: M5 turns here, short of the beacon.
    block('ss-ladder-post', 1766, 274, 12, 16),
    // Screen 3: the live hold.
    block('ss-bilge-bed', 2000, 520, 1280),
    block('ss-stack-a', 2120, 330, 120),
    block('ss-stack-b', 2400, 300, 80),
    block('ss-bracket', 2480, 260, 80, 20),
    block('ss-stack-c', 2640, 330, 120),
    // One-way ladder rungs on stack C's west face (30 px over the bilge,
    // then 55 and 55): a body in the dead bilge climbs back out.
    rung('ss-rung-c1', 2600, 440),
    rung('ss-rung-c2', 2600, 385),
    // Screen 4: the purser's cage and the aft ramp.
    // The same on stack D's west face (30 px over the bilge, 52, 48).
    rung('ss-rung-d1', 2880, 440),
    rung('ss-rung-d2', 2880, 388),
    block('ss-stack-d', 2920, 340, 160),
    block('ss-cargo-step', 3280, 440, 40),
    block('ss-ramp-1', 3320, 360, 160),
    block('ss-ramp-2', 3480, 290, 160),
    block('ss-gun-deck', 3640, 220, 80),
    // Over the gun-deck tunnel (x 3720–3920, y 460–520).
    block('ss-gun-deck-b', 3720, 220, 120, 240),
    block('ss-bollard', 3744, 204, 12, 16),
    // Screen 5: the flooded quarterdeck.
    block('ss-step', 3840, 280, 80, 180),
    block('ss-tunnel-bed', 3720, 520, 560),
    ledge('ss-ls5', 3920, 330, 80),
    block('ss-coping', 4240, 240, 40, 30),
    block('ss-gallery', 4280, 240, 720),
    // Screen 6: the stern castle and the crane.
    // The stern lantern's bracket juts out over the cabin balcony.
    { ...block('ss-bracket-lantern', 4980, 20, 80, 20), material: 'wood' },
    { ...block('ss-castle', 5000, 80, 240), material: 'wood' },
    ledge('ss-gangplank', 5240, 120, 200),
    block('ss-harbor-wall', 5440, 160, 295),
  ],
  panels: [
    { id: 'ss-hull', x: 600, y: 160, width: 20, height: 180, stuckTicks: 420 },
    { id: 'ss-castle-panel', x: 4990, y: 80, width: 10, height: 160 },
  ],
  water: [
    {
      id: 'w-fore',
      x: 640,
      y: 300,
      width: 760,
      height: 220,
      tide: { lowY: 500, highY: 300, periodTicks: 900, phaseTicks: 0 },
    },
    {
      id: 'w-bilge',
      x: 2000,
      y: 470,
      width: 1280,
      height: 50,
      lethal: 'electric',
      chargedBy: 'node-hold',
    },
    { id: 'w-qd', x: 3920, y: 320, width: 360, height: 200 },
    { id: 'w-tunnel', x: 3720, y: 460, width: 200, height: 60 },
  ],
  currents: [
    { id: 'qd-current', x: 4000, y: 320, width: 280, height: 200, vx: 90 },
  ],
  arcNodes: [{ id: 'node-hold', x: 2600, y: 500, cutBySwitchIds: ['ss-pn'] }],
  riftFields: [
    {
      id: 'ss-f1',
      rect: { x: 3040, y: 200, w: 160, h: 140 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 3200, y: 200 },
      nodeCoverable: false,
    },
  ],
  switches: [
    {
      id: 'ss-pb',
      x: 840,
      y: 520,
      width: 80,
      color: 'cyan',
      label: 'Bulkhead',
      // Along the bed to the bulkhead, up to D1.
      wirePoints: [
        { x: 920, y: 520 },
        { x: 1396, y: 520 },
        { x: 1396, y: 290 },
      ],
    },
    {
      id: 'ss-pn',
      x: 2400,
      y: 300,
      width: 80,
      color: 'amber',
      label: 'Bilge breaker',
      // Down stack B to the node on the bed.
      wirePoints: [
        { x: 2480, y: 300 },
        { x: 2480, y: 500 },
        { x: 2600, y: 500 },
      ],
    },
  ],
  crates: [
    { id: 'ss-ic1', x: 780, y: 340, size: 40, material: 'iron' },
    { id: 'ss-ic2', x: 2500, y: 220, size: 40, material: 'iron' },
    // The purser's cage: it hangs from the deck beam until an arrow cuts
    // its rope; the hold shard rides inside it.
    {
      id: 'ss-cage',
      x: 3180,
      y: 170,
      size: 40,
      material: 'iron',
      hangFrom: { x: 3200, y: 0 },
    },
    { id: 'ss-c5', x: 4240, y: 300, size: 40 },
  ],
  posts: [{ id: 'ss-p5', x: 3980, y: 330 }],
  mites: [
    { id: 'M5', x: 1600, y: 290 },
    { id: 'M6', x: 2160, y: 330 },
    { id: 'M7', x: 2700, y: 330, dir: -1 },
    { id: 'M8', x: 3690, y: 220 },
  ],
  bats: [{ id: 'bat-c', minX: 4900, maxX: 4985, y: 160, startX: 4940 }],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  // In the crow's nest: from the deck a jump's apex stops 15 px short.
  goldFragment: { x: 910, y: 20, radius: 12 },
  inkCaches: [
    { id: 'ss-ink-1', x: 680, y: 260, amount: 25 },
    { id: 'ss-ink-2', x: 3740, y: 500, amount: 25 },
  ],
  exit: {
    x: 5600,
    y: 160,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
    requiresKeyParts: 3,
  },
  // One hint per segment, in order: each segment's title card shows its own.
  hints: [
    'Reel the iron crate off the rack onto the plate by the door, then ride the tide up. Each beacon lights only once you hold its key part.',
    'In the hold, walk the iron crate off its bracket onto the plate before you touch the water.',
    'A tied mooring holds the crate where you can hop it to the gallery.',
  ],
};

export const STAGE_085_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [],
      finalPlayer: [
        // In through the breach, down to the bed, under the cargo rack.
        { kind: 'runTo', x: 971, maxTicks: 400 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForSwitch', switchId: 'ss-pb', maxTicks: 120 },
        // Ride the tide to the locker shelf.
        { kind: 'swimTo', x: 1320, maxTicks: 400 },
        // Through D1, over M5, to B1.
        { kind: 'runTo', x: 1610, maxTicks: 200 },
        { kind: 'jumpTo', x: 1740 },
        { kind: 'jumpTo', x: 1810 },
        { kind: 'runTo', x: 1860, maxTicks: 120 },
      ],
    },
    {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 1985 },
        // Onto stack A as M6 turns at its far end, and straight on to B.
        { kind: 'waitUntil', tick: 62 },
        { kind: 'jumpTo', x: 2215 },
        { kind: 'runTo', x: 2228 },
        { kind: 'jumpTo', x: 2430 },
        { kind: 'runTo', x: 2448 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'runTo', x: 2414, maxTicks: 30 },
        { kind: 'chain', action: 'reel', ticks: 12 },
        { kind: 'chain', action: 'release' },
        // Up over IC2 and along the empty bracket to stack C.
        { kind: 'jumpTo', x: 2470 },
        { kind: 'runTo', x: 2546 },
        // Down onto stack C's far end as M7 walks away, and on to D.
        { kind: 'waitUntil', tick: 372 },
        { kind: 'jumpTo', x: 2740 },
        { kind: 'jumpTo', x: 2940 },
        { kind: 'runTo', x: 2940 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        // Into the dead bilge, onto the sunk cage (the shard), out again.
        { kind: 'runTo', x: 3200, maxTicks: 200 },
        { kind: 'swimTo', x: 3200, maxTicks: 120 },
        { kind: 'swimTo', x: 3300, maxTicks: 200 },
        { kind: 'jumpTo', x: 3400 },
        { kind: 'jumpTo', x: 3560 },
        // Up past M8 (it walks away), and over the bollard to B2.
        { kind: 'jumpTo', x: 3700 },
        { kind: 'jumpTo', x: 3800 },
        { kind: 'runTo', x: 3800, maxTicks: 60 },
      ],
    },
    {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 3880 },
        { kind: 'runTo', x: 3980 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 27 },
        { kind: 'chain', action: 'tie' },
        { kind: 'jumpTo', x: 4137 },
        { kind: 'jumpTo', x: 4300 },
        { kind: 'runTo', x: 4860 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 4919 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 4960 },
        { kind: 'jumpTo', x: 5120 },
        { kind: 'runTo', x: 5600, maxTicks: 300 },
      ],
    },
  ],
};
