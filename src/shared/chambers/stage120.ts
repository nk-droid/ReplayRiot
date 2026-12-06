import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/**
 * Stage 120 · Updraft Gardens (plans/campaign/stages/stage_120.md).
 * Updraft vents (`vents.ts`): columns of warm air that lift you, echoes,
 * wooden crates and loose arrows, but not iron or anything Medium.
 *
 * - Echo 1 (the courier, then the dog) shoves C1 east into V1's west lane
 *   (it floats up), rides V1's east lane beside it, drifts onto S1a, reels
 *   C1 out of the draft and drops it into the pit on S1a: p1 is the pit's
 *   floor and g1 opens for good (tick 274). It goes on over V2 (the iron
 *   crate IC1 on its grate is too heavy for the draft), through g1, and
 *   drops into the kennel while the rim bloom is shut; the crimson static
 *   breaks it Feral (616). Penned by
 *   160 px walls, it waits under whoever it hunts, so once everyone is
 *   east of it it sits on p2 and G2 opens.
 * - Echo 2 (the gardener), then you, ride V1 and V2 and pass g1; at the
 *   lip you step in front of it and you cross the rim bloom B-k together
 *   while it's open (680), into V3 and up past the
 *   Feral's reach onto TL. You lead, so it follows you east onto p2 and G2
 *   is open for both. Echo 2 stops on the ledge LB; you drop to the bed,
 *   rise up V4's east lane (past B-a's bud) into the 30 px throat and are
 *   pressed under B-b's petals until echo 2's level arrow snaps it (1180).
 *   Rise, step onto EL, exit.
 *
 * Changes from the doc:
 * - p1 is a 48 px pit at S1a's west end (doc: a plate on S1a's east end),
 *   C1 starts west of V1 and rides it (doc: pushed into V2), and V1 is
 *   80 px wide (doc 60) so the courier rides beside the crate: the crate
 *   job is done 4.5 s in and nobody waits long for it. Reeled onto the
 *   doc's plate the crate sat
 *   between you and the next vent: everyone after shoved it off the plate
 *   or had to hop it. In the pit it sits flush with the shelf, can't be
 *   shoved, hooked or lifted out, and nobody passes it.
 * - V2 (x 520–560) touches S1a's east end, S1b starts at its east edge and
 *   IC1 sits on its grate (doc: beside it), tagged "too heavy for the
 *   draft". Vent tops are 30 px over the shelves (y 110; doc 120), so the
 *   whole bob clears the shelf lips and a reeled crate slides over them.
 * - The potting shed (x 1100–1340, down to y 300) roofs the approach's
 *   east end and the rim bloom: a 60 px tunnel. Without it a jump from the
 *   lip into V3's draft skipped B-k. F2 covers the whole kennel floor
 *   (doc: its west half): a clean echo could cross V3 low and stand on p2
 *   without ever turning.
 * - Screen 3 is a sunken bed (y 520) with V4 at x 2530–2650 (doc 2370–
 *   2490 over a floor at 420) and an iron boiler housing under B-b that
 *   leaves only a 30 px throat at V4's east wall. Under B-b's open petals
 *   anyone could shoot its own lid: a 45° shot from under any petal slab
 *   hits it, and so does a level shot at the bloom's head. In the throat
 *   every shot hits iron, and the extra distance means a self-shot from
 *   LB (standing or mid-jump) shuts B-b too early: you arrive as it
 *   reopens. Only a level shot from LB (chest y 181) reaches the petals.
 * - The glasshouse roof, the shed, the housing and EL are iron (Anchor
 *   Arrows snap), so nothing near V4 can host a swing.
 * - Secret: the gold is in a pocket under the bench over the spawn (doc:
 *   a roof alcove at (430, 36), which a plain jump on S1a reached under the
 *   roof). Walk left from the spawn into the hidden vent (seed-fluff only)
 *   and drift right into the pocket; from V1's top the bench and its wall
 *   keep you out.
 * - B-k opens at phase 150 (the window after the Feral wakes) and B-a at
 *   phase 210, so the scripted run passes B-a's bud closed; arrive 2 s
 *   later and its petals hold you. Nobody stands still longer than 2.8 s.
 */
export const STAGE_120: LevelDef = {
  id: 'updraft-gardens',
  dayLabel: 'Lv 120 • Conservatory',
  title: 'Updraft Gardens',
  subtitle: 'The garden lifts what is light. Use what it can’t.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 6,
  parTimeMs: 36000,
  parMoves: 34,
  teaches: ['updraft-vent'],
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(90, 420),
  platforms: [
    // The glasshouse roof: iron ribs (Anchor Arrows snap on them).
    { ...block('ug-roof', 0, 0, 2880, 20), material: 'metal' },
    // Screen 1: the First Breath.
    block('ug-f1', 25, 420, 935),
    // The potting-bench pocket over the spawn (the secret): open only to
    // the west, where the hidden vent rises.
    block('ug-pocket', 70, 240, 100, 20),
    block('ug-pocket-e', 150, 180, 20, 60),
    { ...block('ug-bench', 70, 20, 100, 160), material: 'metal' },
    // S1a, with the crate pit at its west end: p1 is the pit's floor, 40 px
    // down, so the crate sits flush with the shelf and nobody can shove it.
    block('ug-s1a-lip', 320, 140, 20, 40),
    block('ug-pit', 340, 180, 48, 20),
    block('ug-s1a', 388, 140, 132, 40),
    block('ug-s1b', 560, 140, 400, 40),
    // Under S1b's east end: no floor route into screen 2.
    block('ug-w1', 920, 180, 40, 240),
    {
      id: 'ug-g1',
      x: 880,
      y: 20,
      width: 20,
      height: 120,
      style: 'bridge',
      controlledBySwitchId: 'ug-p1',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Screen 2: the Kennel.
    block('ug-app', 960, 360, 280),
    // The potting shed over the approach's east end: a 60 px tunnel to the
    // rim bloom (no jump across the kennel's mouth).
    { ...block('ug-shed', 1100, 20, 240, 280), material: 'metal' },
    block('ug-ken', 1240, 520, 240, 20),
    block('ug-tl', 1400, 160, 520, 20),
    block('ug-kew', 1480, 180, 440),
    {
      id: 'ug-g2',
      x: 1560,
      y: 20,
      width: 20,
      height: 140,
      style: 'bridge',
      controlledBySwitchId: 'ug-p2',
      behavior: 'retract',
      skin: 'portcullis',
    },
    // Screen 3: the Bloom Lift.
    block('ug-lb', 1920, 200, 80, 20),
    // The sunken bed (y 520) between the ledge and V4.
    block('ug-f3', 1920, 520, 730),
    // The boiler housing under B-b: only a 30 px throat at V4's east wall.
    { ...block('ug-throat', 2490, 192, 130, 78), material: 'metal' },
    // 30 px under the vent's top (doc 110), so the exit's arch clears the
    // roof; B-b still shuts the throat below it.
    { ...block('ug-el', 2650, 140, 230), material: 'metal' },
  ],
  vents: [
    { id: 'v1', rect: { x: 240, y: 110, w: 80, h: 310 } },
    { id: 'v2', rect: { x: 520, y: 110, w: 40, h: 310 } },
    { id: 'v3', rect: { x: 1340, y: 130, w: 60, h: 390 } },
    { id: 'v4', rect: { x: 2530, y: 30, w: 120, h: 490 } },
    { id: 'v-hidden', rect: { x: 30, y: 230, w: 40, h: 190 }, hidden: true },
  ],
  blooms: [
    { id: 'b-k', x: 1290, y: 360, cycle: 240, phase: 150, width: 100 },
    { id: 'b-a', x: 2590, y: 300, cycle: 240, phase: 210, width: 120 },
    { id: 'b-b', x: 2590, y: 180, cycle: 240, openTicks: 240, width: 120 },
  ],
  riftFields: [
    {
      id: 'f2',
      rect: { x: 1240, y: 400, w: 240, h: 120 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1240, y: 400 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  switches: [
    {
      id: 'ug-p1',
      x: 340,
      y: 180,
      width: 48,
      color: 'amber',
      label: 'First gate',
      wirePoints: [
        { x: 364, y: 180 },
        { x: 364, y: 30 },
        { x: 890, y: 30 },
      ],
    },
    {
      id: 'ug-p2',
      x: 1400,
      y: 520,
      width: 80,
      color: 'amber',
      label: 'Kennel gate',
      wirePoints: [
        { x: 1440, y: 520 },
        { x: 1440, y: 190 },
        { x: 1570, y: 190 },
      ],
    },
  ],
  crates: [
    { id: 'c1', x: 150, y: 380, size: 40 },
    // On V2's grate: too heavy for the draft.
    { id: 'ic1', x: 520, y: 380, size: 40, material: 'iron' },
  ],
  lasers: [],
  spikes: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 110, y: 215 },
  exit: {
    x: 2780,
    y: 140,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Vents lift you and light things, not heavy ones. Float up, then step sideways off the top.',
    'Shove the crate into a vent, then reel it out of the draft into the pit from the shelf.',
    'A Feral can’t ride a vent. Penned in the kennel, it waits under whoever it hunts.',
    'Pressed under a bloom in the throat, you can’t shoot it. A past self can, from the ledge.',
  ],
};

export const STAGE_120_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Floats the crate into the pit; turns Feral in the kennel',
      actions: [
        { kind: 'runTo', x: 216 },
        { kind: 'wait', ticks: 20 },
        { kind: 'rideVent', x: 304 },
        { kind: 'runTo', x: 410 },
        { kind: 'face', dir: -1 },
        { kind: 'waitUntil', tick: 210 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForChain', until: 'stowed' },
        { kind: 'rideVent', x: 540 },
        { kind: 'runTo', x: 1010 },
        { kind: 'runTo', x: 1256 },
        { kind: 'waitForBloom', id: 'b-k', until: 'closed' },
        { kind: 'wait', ticks: 36 },
      ],
    },
    {
      roleLabel: 'Follows you over the rim bloom; shuts B-b from the ledge',
      actions: [
        { kind: 'wait', ticks: 130 },
        { kind: 'rideVent', x: 304 },
        { kind: 'runTo', x: 500 },
        { kind: 'rideVent', x: 540 },
        { kind: 'runTo', x: 1190 },
        { kind: 'waitUntil', tick: 680 },
        { kind: 'rideVent', x: 1356 },
        { kind: 'runTo', x: 1986 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 1125 },
        { kind: 'fire' },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'wait', ticks: 170 },
    { kind: 'rideVent', x: 290 },
    { kind: 'runTo', x: 500 },
    { kind: 'rideVent', x: 540 },
    { kind: 'runTo', x: 1226 },
    { kind: 'waitUntil', tick: 680 },
    { kind: 'rideVent', x: 1386 },
    { kind: 'rideVent', x: 2636, feetY: 114, maxTicks: 900 },
    { kind: 'runTo', x: 2780 },
  ],
};
