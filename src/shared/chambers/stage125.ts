import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/**
 * Midnight bloom openings (ticks). Each breathes once a minute and stays
 * open 2 s, so in a run it opens once. They are at least 3 s apart: the
 * least that stops anyone riding one bloom to its close and leaping onto
 * the next (a leap off at the close lands by +171 ticks).
 */
const T1 = 130;
const T2 = 320;
const T3 = 500;
const MINUTE = 3600;

/**
 * Vault 125 · The Midnight Bloom (plans/campaign/stages/stage_125.md), a
 * vault (14 gold fragments from the Frostbloom Reaches). Three midnight
 * blooms over the bridal chasm open once each, 3 s apart. An echo standing
 * in a bloom's grey static freezes there a second later and stays a stone
 * step after the petals close. The chime bat BT dives at anyone in the air
 * over the steps until it is bound to the ring RB on the clock case.
 *
 * - Echo 1, "twenty", turns back at the spawn and shoots BG: its crate
 *   drops into the cup on `pG` and G1 lifts for good. It runs to the lip,
 *   leaps onto MB1 as it opens and freezes in SF1 (the recorder, immune,
 *   hops back to the lip before MB1 shuts).
 * - Echo 2, "forty", climbs the raised step under the clock case and,
 *   once echo 1 is down on MB1, hooks BT level as it turns at the west end
 *   of its lane, reels it in, turns and binds it 45° up to RB (a chalk mark
 *   on the step). Bound, BT flutters at the end of its link in the porch
 *   under the clock case (x 515–527, y 245–281), clear of the lip's
 *   take-off and above everyone walking under it. Echo 2 walks off the
 *   step (under the bat, still dazed), hops through SF1 on echo 1's head
 *   onto MB2 as it opens and freezes in SF2.
 * - You walk under the bound bat, climb echo 1's head once echo 2 has left
 *   it, then echo 2's once it's frozen, take MB3 in its 2 s and walk to the
 *   arch. BT strains toward each of your hops, but its link holds it.
 *
 * Changes from the doc (each keeps an owner's rule, the engine's physics or
 * a route found in the cheese hunt):
 * - Pace (no idle over ~3 s): the blooms open at 2.2, 5.3 and 8.3 s (doc
 *   20, 40, 58 s), still on one-minute cycles. The spawn is nearer (x 170),
 *   with BG behind it (x 90) and its crate's cup at x 110–150, flush with
 *   the floor once filled, so nobody walks under the falling crate. Longest
 *   still stretch: you 2.7 s (on the lip), echo 2 1.7 s (hooking and
 *   reeling on the step), echo 1 0.8 s. The run is ~10.4 s.
 * - The bind (chime bats on the chain, `BAT_CHAIN_API.md`): a bound bat
 *   flies anywhere inside a circle of its link's length around the ring, so
 *   RB can't hang over the chasm as in the doc (840, 280) with a ~300 px
 *   link. RB is under the clock case at (401, 248), 45° up-west of the
 *   binder's hand on the step; reeled in to 40 px first, the link is 126 px
 *   and the bat rests ~60 px east of the binder, where nobody jumps.
 * - The raised step is a one-way ledge at x 420–480, y 330 (doc a 120 px
 *   block at x 560–600, y 300: too tall to jump, and a bat bound from there
 *   would rest over the lip). Everyone else walks under it.
 * - BT swoops (`BatDef.swoop`) and flies x 785–1601 at y 290 ± 40 (doc a
 *   plain sweep over x 600–1160, y 300–380). With a plain sweep and the
 *   3 s bloom spacing, one Stun Arrow covered every hop it could reach; a
 *   swooper dives at every hop over the steps (its zone runs from x 761,
 *   east of echo 1's leap and of the hop onto echo 1's head, to the east
 *   lip). Stunned over the chasm it falls out and re-forms 4 s later: one
 *   stun lets echo 2 across but not you (tested for every stun echo 2 can
 *   land from the step, against your timings).
 * - BT's lane starts east of MB1's petals (x > 780) and crosses MB2 only
 *   eastbound early (ticks 185–245) and westbound late (after 880): a
 *   stunned bat lying on MB1's or MB2's petals or bud is a 3 s step that
 *   would stand in for an echo (the old build's lesson; tested). Its east
 *   end runs over the hall, so a re-formed bat is still about for your
 *   last hop.
 * - Spacing (measured running jumps: 222 px onto a floor 40 up, 262 onto
 *   one 38 down, ~278 onto one 79 down; an echo can freeze anywhere its
 *   centre stays in a field, mid-hop too): MB2 at x 910 and MB3 at 1150
 *   (doc 880, 1040), the east lip at 1290 (doc 1160) and the arch 280 px
 *   past it, as in the doc. With the doc's spacing the lip reached MB2
 *   without echo 1, echo 1's head reached MB3 without echo 2, and echo 2's
 *   head reached the east lip without MB3.
 * - SF1/SF2 are 60 px tall (y 320–380; doc 100): an echo freezes at most
 *   41 px over the petals. Their nodes are stalactites (uncoverable).
 * - The clock case is iron and reaches x 640 (doc 600), past the lip's
 *   edge: a coyote jump or an Echo Vault off the lip or the step hits it.
 *   The chasm's walls are crystal (20 px strips): no Anchor Arrow ring
 *   anywhere near.
 * - Vaults hide no gold fragment. Left out: the clock face with its
 *   :20/:40/:60 marks and live hand, the midnight-blue bloom skin, the
 *   bride's reflection, the bridal arch and altar decor, the first-clear
 *   Spirit Ink and silver map fragment.
 */
export const STAGE_125: LevelDef = {
  id: 'midnight-bloom',
  dayLabel: 'Lv 125 • Vault • Conservatory',
  title: 'The Midnight Bloom',
  subtitle: 'It opens once a minute, and never twice.',
  bgKey: 'bg-moonbloom-conservatory',
  bgAssetUrl: 'assets/backgrounds/moonbloom-conservatory.jpg',
  width: 1920,
  maxClones: 2,
  // 16 Region-6 fragments come before it (103–108, 111–113, 115, 116,
  // 119, 120, 122–124).
  vaultUnlock: { region: 6, goldFragments: 14 },
  parAttempts: 10,
  parTimeMs: 14000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, ratchet: true, tempered: true, bind: true },
  spawn: spawnOn(170, 420),
  platforms: [
    block('mb-w', 25, 420, 85),
    block('mb-cup', 110, 460, 40),
    block('mb-w2', 150, 420, 430),
    // The raised step: the bat-binder's perch, level with BT's lane.
    ledge('mb-step', 420, 330, 60),
    // The chasm's walls are crystal and the clock case is iron: no Anchor
    // Arrow bites anywhere a falling or leaping actor could shoot.
    { ...block('mb-lip-w', 580, 420, 20), material: 'crystal' },
    { ...block('mb-case', 380, 220, 260, 20), material: 'metal' },
    { ...block('mb-lip-e', 1290, 420, 20), material: 'crystal' },
    block('mb-e', 1310, 420, 610),
    {
      id: 'g1',
      x: 360,
      y: 0,
      width: 20,
      height: 420,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'pG',
      behavior: 'retract',
    },
  ],
  blooms: [
    { id: 'bg', x: 90, y: 280, cycle: 240, openTicks: 240 },
    { id: 'mb1', x: 720, y: 380, cycle: MINUTE, openTicks: 120, phase: T1 },
    { id: 'mb2', x: 910, y: 380, cycle: MINUTE, openTicks: 120, phase: T2 },
    { id: 'mb3', x: 1150, y: 380, cycle: MINUTE, openTicks: 120, phase: T3 },
  ],
  riftFields: [
    {
      id: 'sf1',
      rect: { x: 660, y: 320, w: 120, h: 60 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 780, y: 320 },
      nodeCoverable: false,
    },
    {
      id: 'sf2',
      rect: { x: 850, y: 320, w: 120, h: 60 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 970, y: 320 },
      nodeCoverable: false,
    },
  ],
  // At its west turn (x 785) on tick 152, in front of the step. It dives
  // at anyone in the air from x 761 to 1625 (its span ± 24).
  bats: [
    {
      id: 'bt',
      minX: 785,
      maxX: 1601,
      y: 290,
      startX: 1089,
      dir: -1,
      phaseDeg: 75,
      swoop: true,
    },
  ],
  rings: [{ id: 'rb', x: 401, y: 248 }],
  bindMarks: [{ x: 460, y: 330, label: 'RB 45°' }],
  switches: [
    {
      id: 'pG',
      x: 110,
      y: 460,
      width: 40,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 130, y: 460 },
        { x: 130, y: 480 },
        { x: 370, y: 480 },
        { x: 370, y: 420 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [{ id: 'c', x: 110, y: 240, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1570,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'A midnight bloom opens once a minute, for two seconds. Freeze an echo on it in the static and it stays a step.',
    'The chime bat dives at anyone in the air over the steps. From the raised step, hook it, reel it in and bind it to the ring.',
    'Hop through the static on a frozen echo quickly: linger a second and you freeze there too.',
  ],
};

export const STAGE_125_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Twenty: drops the crate on the gate plate, freezes on MB1',
      actions: [
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 560 },
        { kind: 'waitUntil', tick: T1 - 22 },
        // A low leap: down on MB1 by tick 145, under the step's hook line.
        { kind: 'jumpTo', x: 720, holdJumpTicks: 6 },
        // Frozen a second after landing (the replay); live, you're immune
        // and hop back before MB1 shuts.
        { kind: 'wait', ticks: 60 },
        { kind: 'jumpTo', x: 560 },
      ],
    },
    {
      roleLabel: 'Forty: binds the bat to RB, freezes on MB2',
      actions: [
        { kind: 'runTo', x: 400 },
        { kind: 'jumpTo', x: 460 },
        { kind: 'face', dir: 1 },
        // Thrown as BT nears its west turn: it bites at x 785, tick 152.
        { kind: 'waitForBat', id: 'bt', maxX: 822, dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 50 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind', up: true },
        // Off the step under the dazed bat, then through SF1 on echo 1's
        // head onto MB2 as it opens.
        { kind: 'runTo', x: 576 },
        { kind: 'waitUntil', tick: T2 - 75 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'jumpTo', x: 910 },
        { kind: 'wait', ticks: 62 },
      ],
    },
  ],
  finalPlayer: [
    // Under the bound bat, then up each head as it's ready: echo 1's once
    // echo 2 has left it, echo 2's once it's frozen, then MB3 in its 2 s.
    { kind: 'runTo', x: 576 },
    { kind: 'waitUntil', tick: T2 - 40 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'waitUntil', tick: T2 + 35 },
    { kind: 'jumpTo', x: 910 },
    { kind: 'waitUntil', tick: T3 - 45 },
    { kind: 'jumpTo', x: 1150 },
    { kind: 'jumpTo', x: 1330 },
    { kind: 'runTo', x: 1604 },
  ],
};
