import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { rayLaser } from '../prisms';
import { block, ledge, spawnOn } from './build';

/**
 * Stage 124 · The Gardener's Riddle (plans/campaign/stages/stage_124.md).
 * One screen, every Frostbloom system: ice, an ice wall and the Heavy Arrow,
 * a measured Bind, a brake plate, a dormant rook, an updraft, two blooms (a
 * lid and a hood), a ray laser through a sealed prism, a bolt turret, gloom,
 * a lantern, a tripwire and a boulder.
 *
 * - Echo 1, the gardener ("break the frost"): a 45° Heavy Arrow from the
 *   ice's west end shatters the ice wall IW over the ice block IB (tick 70),
 *   a 45° shot lights the lantern LC over the gloom stair, then it climbs
 *   the stair (round the hidden spikes) to the stool S and fires level
 *   through the alcove's slit and V's slit at BL's petals (382; the lid
 *   shuts at 434, after you've been pressed under it for 0.9 s).
 * - Echo 2, the weight ("bind the stone"): from the chalk mark east of IB it
 *   hooks IB, binds it to the ring RL at 45° (link 220), hops back west,
 *   shoves it from the stone and hops over it as the link stops it dead on
 *   the brake plate `gr-pa`; it lands on `gr-pb` (298). Both halves of the
 *   moon plate held: L1 and L2 go dark.
 * - You: over IB's top onto the bridge over the rook's helm (inside its
 *   overhead swing, so you walk straight on), into the draft under the
 *   housing (L1 dark), along to the throat and up under BL (L2 dark). When
 *   BL shuts, rise; the turret T sees you from just over the fin, so shut
 *   the hood bloom BC over its eye (45° up-left from the throat, or level
 *   west from V's top) and walk the gallery to the moon door. 8.8 s.
 *
 * Changes from the doc (most of them close a route with fewer echoes):
 * - The moon plate is two plates side by side, `gr-pa` (a brake plate: only
 *   a block a bind or tied chain holds) and `gr-pb` (a body), 40 px apart so
 *   no one block weighs both. On the doc's weight-2 plate a body parked IB
 *   unbound (a sliding block stops dead at any body).
 * - IB parks at x 342–382 (doc 380–420), the ring RL is on the stool's
 *   bracket at (200, 278) and the bind's second hook is thrown 45° (a level
 *   hook from beyond IB bites IB itself). The chalk mark is at x 325.
 * - Two lasers, both cut only while both plates are held: L1 (a ray from
 *   V's west wall down to the sealed prism, folded level across V at y 300)
 *   and L2 across the throat at y 210, where a rider waits under BL. V's
 *   grate is a boiler top level with the bridge, and the housing under BL
 *   leaves a 30 px throat at V's east wall (doc: an open 120 px column).
 *   So the only way up is across the bridge, through L1 and L2, and nobody
 *   can wait in V unless both plates are held: one echo can't hold the
 *   plate and then fetch the stool shot (the lid would be open again before
 *   it got back; `chamberSecrets124.test.ts` sweeps it).
 * - Under BL every shot hits metal (the housing, its fin, the gallery
 *   wall), and BL's petals face west only through a 12 px slit in V's west
 *   wall: a level shot at chest y 179–190. Over the room the high shelf
 *   hangs down to y 178 (doc: underside 140), so that band is out of reach
 *   east of the stool's alcove, even vaulting off an echo's head: only the
 *   stool (or a jump off the stair) sees the lid (doc: the open lid could
 *   be shot from beneath, from the bridge and from the ice at 45°; with the
 *   shelf at 140 a vault off the weight hopping on its plate shot it from
 *   mid-air and cleared with one echo).
 * - The turret T (`lattice` isn't built) sits on the loft's post facing
 *   east at (622, 70), with BC's head between it and everything east: any
 *   arrow at it hits BC first (the hood), and a bracket closes the gap under
 *   it. A fin on the housing hides the rider waiting under BL; T sees you
 *   from feet y 202 up. Lock 50 ticks, bolts 720 px/s: unhooded you're shot
 *   on the gallery. The vent's draft is 150 px/s (default 200) so the hood
 *   has ~0.6 s of window.
 * - The hidden spikes are on the low step's west end (doc: the high step's
 *   east half), so S and the stair have a way back down.
 * - Secret: the gold is in the loft over the high shelf, through a gap
 *   above the stool that the gardener's boulder plugs (doc: an alcove at the
 *   shelf's east end beside V, reached from V's top). Walk through the
 *   tripwire on S, the boulder rolls east, smashes the crate WC and stops at
 *   the turret's post; jump up through the gap for the gold. The loft is
 *   shut off from V.
 * - The gardener breaks IW (doc: the weight), so neither echo idles more
 *   than 2.4 s; you wait 2.8 s at the start.
 * - Engine note: a shove into the parked stone (its link taut) bounces it
 *   back west off the plate, so everyone hops it (over it or onto its top).
 */
const PLATE_IDS = ['gr-pa', 'gr-pb'];

export const STAGE_124: LevelDef = {
  id: 'gardeners-riddle',
  dayLabel: 'Lv 124 • Conservatory',
  title: 'The Gardener’s Riddle',
  subtitle: 'Break the frost and bind the stone.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 960,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 22000,
  parMoves: 30,
  teaches: [],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  rewardSkinId: 'bloom-keeper',
  spawn: spawnOn(60, 420),
  platforms: [
    { ...block('gr-ww', 0, 0, 25), material: 'metal' },
    block('gr-w', 25, 420, 175),
    { ...block('gr-ice', 200, 420, 352, 120), surface: 'ice' },
    block('gr-e', 552, 420, 408),
    // The high shelf over the shed (no echo vault from the bridge or S), with
    // a gap over the stool that the gardener's boulder plugs, and the loft
    // above it (the secret), shut to the east by the turret's post.
    { ...block('gr-hs1', 25, 110, 111, 30), material: 'metal' },
    { ...block('gr-hs2', 176, 110, 464, 30), material: 'metal' },
    // Over the room the shelf hangs down to y 178: the stool's shot runs
    // just under it, and nobody out here gets a chest that high.
    { ...block('gr-hs3', 200, 140, 420, 38), material: 'metal' },
    { ...block('gr-post', 580, 0, 25, 110), material: 'metal' },
    { ...block('gr-brk', 605, 92, 35, 18), material: 'metal' },
    // The gloom stair and the stool S in its alcove: shut to the east but
    // for a 12 px slit at chest height.
    ledge('gr-st1', 25, 340, 75),
    ledge('gr-st2', 25, 280, 45),
    { ...block('gr-s', 100, 203, 80, 20), material: 'metal' },
    { ...block('gr-sw1', 180, 140, 20, 38), material: 'metal' },
    { ...block('gr-sw2', 180, 190, 20, 100), material: 'metal' },
    // The boiler under V: its grate is level with the bridge, so the only
    // way into the draft is across the bridge, under the housing (L1).
    { ...block('gr-boil', 600, 330, 160, 90), material: 'metal' },
    // The bridge over the rook's helm.
    { ...ledge('gr-br', 540, 320, 100), height: 16 },
    // V's west wall with the slit for the stool's shot at BL's petals.
    { ...block('gr-vw1', 620, 140, 20, 38), material: 'metal' },
    { ...block('gr-vw2', 620, 190, 20, 50), material: 'metal' },
    // The boiler housing under BL: riders rise only in the throat (x 730–760).
    { ...block('gr-hous', 640, 190, 90, 80), material: 'metal' },
    { ...block('gr-fin', 715, 170, 15, 20), material: 'metal' },
    // The gallery and the moon door.
    { ...block('gr-gal', 760, 100, 200, 320), material: 'metal' },
  ],
  iceBlocks: [{ id: 'gr-ib', x: 240, y: 380 }],
  iceWalls: [{ id: 'gr-iw', x: 300, y: 300, width: 20, height: 120 }],
  rings: [{ id: 'gr-rl', x: 200, y: 278, mount: 'wall' }],
  rooks: [{ id: 'gr-rk', x: 576, y: 420, dir: -1, dormant: true }],
  vents: [{ id: 'gr-v', rect: { x: 640, y: 70, w: 120, h: 260 }, force: 150 }],
  lasers: [
    rayLaser('gr-l1', 630, 235, 90, { controlledBySwitchIds: PLATE_IDS }),
    rayLaser('gr-l2', 775, 210, 180, { controlledBySwitchIds: PLATE_IDS }),
  ],
  prisms: [
    { id: 'gr-gp', x: 630, y: 300, angle: 0, hookable: false, sealed: true },
  ],
  blooms: [
    { id: 'gr-bl', x: 700, y: 178, cycle: 240, openTicks: 240, width: 120 },
    {
      id: 'gr-bc',
      x: 660,
      y: 46,
      cycle: 240,
      openTicks: 240,
      width: 40,
      hanging: true,
    },
  ],
  turrets: [
    {
      id: 'gr-t',
      x: 622,
      y: 70,
      mount: 'wall',
      face: 1,
      range: 400,
      lockTicks: 50,
      boltSpeed: 720,
      ring: false,
    },
  ],
  gloom: [{ x: 25, y: 140, w: 175, h: 280 }],
  lanterns: [{ id: 'gr-lc', x: 150, y: 297 }],
  spikes: [{ id: 'gr-hid', x: 25, y: 340, width: 25, orientation: 'up' }],
  boulders: [{ id: 'gr-gb', x: 116, y: 30, dir: 1, trigger: 'gr-tw' }],
  tripwires: [{ id: 'gr-tw', x1: 150, x2: 170, y: 193, trapIds: ['gr-gb'] }],
  crates: [{ id: 'gr-wc', x: 400, y: 70, size: 40 }],
  switches: [
    {
      id: 'gr-pa',
      x: 360,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Moon',
      blocksOnly: 'bound',
      enemyWeight: 'none',
      wirePoints: [
        { x: 380, y: 420 },
        { x: 380, y: 436 },
        { x: 630, y: 436 },
      ],
    },
    {
      id: 'gr-pb',
      x: 440,
      y: 420,
      width: 40,
      color: 'amber',
      label: 'Moon',
      enemyWeight: 'none',
      wirePoints: [
        { x: 460, y: 420 },
        { x: 460, y: 436 },
        { x: 630, y: 436 },
      ],
    },
  ],
  sentinels: [],
  key: null,
  goldFragment: { x: 205, y: 92 },
  exit: {
    x: 924,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  bindMarks: [{ x: 325, y: 420, label: '45' }],
  hints: [
    'Break the frost, bind the stone: the moon plate wants a bound block on its west half and a body on its east half.',
    'From the chalk mark, hook the block, then the ring at 45°. Shove it from the stone and hop it: the link parks it.',
    'Only the stool sees the lid, through the slits. A past self shoots while you wait pressed under it.',
    'Rising, the turret sees you: shut the bloom on its eye, 45° from the throat or level from the top.',
  ],
};

export const STAGE_124_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'The gardener: breaks the frost, lights the lantern, shoots the lid from the stool',
      actions: [
        { kind: 'runTo', x: 207 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'runTo', x: 46 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 66 },
        { kind: 'jump' },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 114 },
        { kind: 'runTo', x: 114 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 380 },
        { kind: 'fire' },
      ],
    },
    {
      roleLabel:
        'The weight: binds the stone, parks it on the brake plate, holds the other half',
      actions: [
        { kind: 'runTo', x: 170 },
        { kind: 'waitUntil', tick: 60 },
        { kind: 'jumpTo', x: 323 },
        { kind: 'slideTo', x: 323 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'bind', up: true },
        { kind: 'waitForChain', until: 'bound' },
        { kind: 'jumpTo', x: 186 },
        { kind: 'runTo', x: 186 },
        { kind: 'walk', dir: 1, ticks: 31 },
        { kind: 'jump' },
        { kind: 'slideTo', x: 460 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'waitUntil', tick: 170 },
    { kind: 'runTo', x: 175 },
    { kind: 'jumpTo', x: 372 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 630 },
    { kind: 'rideVent', x: 745, feetY: 230, maxTicks: 200 },
    { kind: 'waitForBloom', id: 'gr-bl', until: 'closed' },
    { kind: 'face', dir: -1 },
    { kind: 'wait', ticks: 4 },
    { kind: 'fire', up: true },
    { kind: 'runTo', x: 924 },
  ],
};
