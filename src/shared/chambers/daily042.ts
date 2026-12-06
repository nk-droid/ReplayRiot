import type { LevelDef, PlatformDef, SpikeStripDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import type { PendulumDef } from '../pendulums';
import { block, ledge, spawnOn } from './build';

const FLOOR = 440;

/** A ceiling slab 30 px thick whose underside is `clear` px over a floor. */
const ceiling = (
  id: string,
  x: number,
  width: number,
  floor: number,
  clear = 110
): PlatformDef => ({
  id,
  x,
  y: floor - clear - 30,
  width,
  height: 30,
  style: 'stone',
});

/** A crumbling floor tile over the void. */
const tile = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: FLOOR,
  width,
  height: 24,
  style: 'stone',
  crumble: true,
});

/** A crumbling step: a one-way ledge that gives way like the floor. */
const crumbleStep = (id: string, x: number, y: number): PlatformDef => ({
  ...ledge(id, x, y, 80),
  crumble: true,
});

/**
 * A thorned barricade on the floor: three stacked 40 px crumbling blocks
 * under a stone lintel hung from the sky, its thorns at the crown. An echo
 * that lands on the crown turns to stone and melts the stack top-down.
 */
const barricade = (
  id: string,
  x: number
): { platforms: PlatformDef[]; thorns: SpikeStripDef } => {
  const crown = FLOOR - 120;
  const lintel = crown - 40;
  return {
    platforms: [
      ...(['top', 'mid', 'low'] as const).map((part, i): PlatformDef => ({
        id: `${id}-${part}`,
        x,
        y: crown + i * 40,
        width: 40,
        height: 40,
        style: 'stone',
        crumble: true,
      })),
      block(`${id}-lintel`, x, 0, 40, lintel),
    ],
    thorns: {
      id: `${id}-thorns`,
      x,
      y: lintel,
      width: 40,
      orientation: 'down',
    },
  };
};

const B1 = barricade('b1', 1280);

/** The Sand Hall's gallery floor. */
const GALLERY = 360;
/** Its passage roofs: 30 px of stone, the underside 80 px over the floor. */
const PASSAGE = GALLERY - 110;

/** A low passage roof over a blade's floor zone (you can't jump a blade). */
const passage = (
  id: string,
  x: number,
  width: number,
  floor = GALLERY
): PlatformDef => ({
  id,
  x,
  y: floor - 110,
  width,
  height: 30,
  style: 'stone',
});

/** A passage blade: a 120 px arm, its bottom 20 px over the floor. */
const blade = (
  id: string,
  x: number,
  period: number,
  phase = 0,
  floor = GALLERY
): PendulumDef => ({
  id,
  pivot: { x, y: floor - 140 },
  length: 120,
  amplitude: 70,
  period,
  phase,
});

/** SPb's pedestal (west extreme of Q1a). */
const PED = 2200;
/** Q2's passage. */
const Q2X = 2780;
/** Crusher K. */
const KX = 3160;
/** The wall WW (the Sand Hall's east end) and its timber. */
const WW = 3560;

/** Segment 3: the shaft down from the upper walk (x 3880-3920). */
const SHAFT = 3880;
/** The turnstile door's grey field FT. */
const FT = 4320;
/** The sill where the lane's roof ends (a boulder let through parks here). */
const SILL = 5160;
/** The west lip's edge over chasm X; the lip is 40 px up. */
const LIP = 5320;
const LIP_Y = FLOOR - 40;
/** The east lip. */
const EAST = LIP + 335;
/** Q3's passage on the east lip. */
const Q3X = EAST + 100;
/** The exit door ED, the portal behind it and the east wall. */
const ED = Q3X + 380;
const WALL_E = ED + 140;

/**
 * Daily 42 · Clockwork Gauntlet (plans/daily/challenges/daily_042.md), Week
 * 6 day 7, the capstone. Three beacon segments, each setting two of the
 * week's clocks against each other, and every brake is one of your echoes.
 *
 * - The Falling Floor: echo 1 walks back into SPa, stone spikes on the
 *   apron, and turns to stone. Echo 2, the melter, runs the crumble run C1
 *   and gives itself to barricade B1's thorns; B1 melts under the statue. C1
 *   is gone behind it for five seconds, so you wait on the apron in its
 *   shadow. BX1 rolls at 2 s from behind you and stops against echo 1's
 *   statue. At 6.5 s you run the regrown floor, hop the melter's statue
 *   through the open barricade and light BC1 (745 ticks).
 * - The Sand Hall: time-sand climbs the basin under the gallery from 2 s.
 *   Echo 1 dies on SPb, the crystal pedestal at Q1a's west extreme, and
 *   Q1a halts there inside the passage roof. Echo 2 times Q1b and Q2 and
 *   walks into SPc under crusher K as its hammer lifts: the statue jams K.
 *   You follow, hop the statue, anchor into WW's timber and swing up before
 *   the sand covers the gallery (you leave it at 889; it's covered at ~969).
 *   BC2 at 1006.
 * - The Last Hour (960-tick budget): echo 1 breaks cracked wall CW with a
 *   Heavy Arrow and hops in the turnstile door's grey field FT, stalling
 *   41 px up. BX3 rolls at 500 px/s from 2.9 s and stops against it at 250,
 *   just after you pass under. Echo 2 steps off the lip onto the notch in
 *   chasm X, inside grey FX, and leaps: it stalls near the top of the leap,
 *   the bridge. You hop its head to the east lip, turn, purify it with a
 *   Resonance Arrow (it was blocking the line), then latch bullseye TBX
 *   with a Stun Arrow. Door ED opens; time Q3 and exit at 888.
 *   2639 ticks in all (44 s).
 *
 * Changes from the doc:
 * - One barricade, thorned, as in daily 36 (doc: B1 and B2 with a melter
 *   that lives on): the thorns make melting cost a body, so the melter is
 *   spent on B1 and the second crumble run is gone.
 * - The apron and BX1's lane have a roof 110 px up (daily 40's rule): no
 *   one jumps a boulder or stands on it at rest. BX1 rolls at 2 s (doc 7 s)
 *   so it reaches you while you're still waiting for C1 to grow back; the
 *   doc's 7 s release came after you had left the apron, and the boulder
 *   then fell into your own crumble trail (no statue needed). BX2 is gone.
 * - C1 is six 120 px tiles under a roof 80 px up (doc: 40 px tiles, open
 *   sky): a hop under the roof spans 86 px, so the melter can't skip a tile
 *   and leave fresh ones for you to wait on beside B1. Following the melter
 *   closely fails (tested): each tile falls under you.
 * - The Sand Hall reuses daily 38's braked pair and jammed crusher (a
 *   quarter swing apart, 170 px; K slams 40 of every 60 ticks): no route on
 *   foot gets past either unbraked; Q1b and Q2 alone leave 31 ticks. The
 *   braked blade is the west one (Q1a, doc: Q1b), at a pedestal, so it rests
 *   in the roof. The gallery is a slab over the basin; the sand rises
 *   13 px/s (doc 20) and covers it at 16 s (doc 11 s), because the blades'
 *   3.3 s beats make the hall 16.8 s long. WW is 140 px (doc 160).
 * - BX3 rolls at 500 px/s from 2.9 s (doc 200 px/s from 2.5 s) and the
 *   lane has a roof 110 px up: it reaches the turnstile just after you pass
 *   under, and catches anyone who runs on without one before the lip (at
 *   400 px/s from 3.3 s a runner who didn't stop reached the lip first). A
 *   sill at the lip, under the lane's roof, parks any boulder that gets past
 *   and seals the lane: without it, one echo given to CW and you waiting
 *   BX3 out on the upper walk cleared the segment with no turnstile
 *   (tested, with the budget lifted: 1088 ticks).
 * - The bridge leaps from a notch 100 px down the chasm's west face and
 *   stalls near the top of its leap (doc: from the lip, late in the leap).
 *   The leap's top changes slowly, so any jump in the first ~12 ticks on
 *   the notch makes a bridge you can cross that blocks the shot line. The
 *   doc's late freeze falls ~10 px a tick: about four good ticks.
 * - TBX hangs on a bracket at the lip at the lips' height, facing east;
 *   the east lip is 335 px out (doc 240). With it 260 px out, an echo that
 *   leapt late from the notch stalled low, under the shot line, and still
 *   carried you across, so you lit TBX without the purify (tested). At
 *   335 px only bridges that block the line reach the east lip. A shot that
 *   passes under the bridge comes only from a runner already falling into X.
 * - Q3 swings through a low passage on the east lip; the door ED is a full
 *   wall until TBX is latched. 6295 px wide (doc 5760).
 * - The exit budget is `SegmentDef.budgetTicks` 960 (daily 39; doc 840 from
 *   BC2), 72 ticks over the scripted run.
 * - Left out: statues crumbling in the sand (nothing on the gallery
 *   outlives it anyway), roll lines, the budget dial art, Ember Tip × 2.
 */
export const DAILY_042: LevelDef = {
  id: 'daily-042-clockwork-gauntlet',
  dayLabel: 'Daily 89 • Clockwork Gauntlet',
  title: 'Clockwork Gauntlet',
  subtitle: 'Every clock in the tower at once.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: WALL_E + 20,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 48000,
  parMoves: 80,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(320, FLOOR),
  segments: [
    {
      id: 'falling-floor',
      title: 'The Falling Floor',
      spawn: spawnOn(320, FLOOR),
      maxClones: 2,
      beacon: { x: 1860, y: FLOOR },
    },
    {
      id: 'sand-hall',
      title: 'The Sand Hall',
      spawn: spawnOn(1846, FLOOR),
      maxClones: 2,
      beacon: { x: 3780, y: 220 },
    },
    {
      id: 'last-hour',
      title: 'The Last Hour',
      spawn: spawnOn(3766, 220),
      maxClones: 2,
      budgetTicks: 960,
    },
  ],
  platforms: [
    block('cg-wall-w', 0, 0, 40),
    // Segment 1: the apron under its low roof, the crumble run, B1, A1.
    block('cg-a0', 40, FLOOR, 520),
    ceiling('cg-roof-a0', 40, 520, FLOOR),
    ...[560, 680, 800, 920, 1040, 1160].map((x) => tile(`c1-${x}`, x, 120)),
    ceiling('cg-roof-c1', 560, 600, FLOOR, 80),
    crumbleStep('k1', 1200, 380),
    ...B1.platforms,
    block('cg-a1', 1280, FLOOR, 680),
    // Segment 2: the gallery over the sand basin, its passages, WW.
    block('cg-gallery', 1960, GALLERY, WW - 1960, 30),
    ledge('cg-step', PED - 60, GALLERY - 70, 40),
    {
      id: 'cg-pedestal',
      x: PED,
      y: PASSAGE,
      width: 40,
      height: 30,
      style: 'stone',
    },
    passage('cg-roof-q1', PED + 50, 400),
    passage('cg-roof-q2', Q2X, 300),
    block('cg-ww', WW, 220, 40),
    {
      id: 'cg-timber',
      x: WW - 40,
      y: 80,
      width: 40,
      height: 20,
      style: 'stone',
      material: 'wood',
    },
    // The upper walk (BC2), which roofs segment 3's lane.
    block('cg-upper', WW + 40, 220, SHAFT - WW - 40, 110),
    // Segment 3: the shaft's east wall, the lane under its roof, the
    // turnstile door, the sill and the west lip, the notch in the chasm.
    block('cg-shaft-e', SHAFT + 40, 0, 20, 330),
    block('cg-lane', WW + 40, FLOOR, SILL - WW - 40),
    ceiling('cg-roof-lane', SHAFT + 60, SILL - SHAFT - 60, FLOOR),
    ceiling('cg-door', FT - 30, 110, FLOOR, 80),
    block('cg-lip', SILL, LIP_Y, LIP - SILL),
    block('cg-notch', LIP, LIP_Y + 100, 40),
    block('cg-east', EAST, LIP_Y, WALL_E - EAST),
    passage('cg-roof-q3', Q3X, 300, LIP_Y),
    {
      id: 'ed',
      x: ED,
      y: 0,
      width: 20,
      height: LIP_Y,
      style: 'bridge',
      controlledBySwitchId: 'tbx',
      behavior: 'retract',
    },
    block('cg-wall-e', WALL_E, 0, 20),
  ],
  breakables: [{ id: 'cw', x: 4060, y: FLOOR - 110, w: 20, h: 110 }],
  riftFields: [
    {
      id: 'ft',
      rect: { x: FT, y: FLOOR - 80, w: 60, h: 80 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: FT + 30, y: FLOOR - 110 },
      nodeCoverable: false,
    },
    {
      id: 'fx',
      rect: { x: LIP, y: LIP_Y - 60, w: 160, h: 200 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: LIP + 80, y: LIP_Y + 140 },
      nodeCoverable: false,
    },
  ],
  targets: [
    {
      id: 'tbx',
      x: LIP + 40,
      y: LIP_Y,
      ticks: 240,
      latch: true,
      facing: 'right',
    },
  ],
  spikes: [
    { id: 'spa', x: 240, y: FLOOR, width: 40, orientation: 'up' },
    B1.thorns,
    { id: 'spb', x: PED, y: PASSAGE, width: 40, orientation: 'up' },
    {
      id: 'sp-roof-q1',
      x: PED + 50,
      y: PASSAGE,
      width: 400,
      orientation: 'up',
    },
    { id: 'spc', x: KX + 10, y: GALLERY, width: 40, orientation: 'up' },
  ],
  pendulums: [
    blade('q1a', PED + 140, 200, 150),
    blade('q1b', PED + 310, 200, 0),
    blade('q2', Q2X + 150, 200),
    // Q3 on the east lip's sprint.
    blade('q3', Q3X + 150, 200, 0, LIP_Y),
  ],
  crushers: [
    {
      id: 'k',
      x: KX,
      width: 60,
      topY: GALLERY - 180,
      bottomY: GALLERY,
      periodTicks: 60,
      firstSlamTick: 20,
      slamTicks: 40,
    },
  ],
  water: [
    {
      id: 'sand',
      x: 1960,
      y: 300,
      width: WW - 1960,
      height: 240,
      startY: 540,
      lethal: 'timesand',
      rise: { pxPerSec: 13, startTick: 120 },
      segment: 1,
    },
  ],
  switches: [],
  lasers: [],
  crates: [],
  sentinels: [],
  key: null,
  boulders: [
    {
      id: 'bx1',
      x: 40,
      y: FLOOR - 80,
      dir: 1,
      trigger: { segmentTick: 120 },
      segment: 0,
    },
    {
      id: 'bx3',
      x: WW + 40,
      y: FLOOR - 80,
      dir: 1,
      trigger: { segmentTick: 171 },
      segment: 2,
      speed: 500,
    },
  ],
  exit: {
    x: ED + 60,
    y: LIP_Y,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The floor is gone for five seconds behind your melter. Wait on the apron, and give the boulder a statue to stop on.',
    'Brake the blade and the hammer you can’t time with statues, then beat the sand to the wall.',
    'An echo frozen in the low door is a turnstile: you walk under, the boulder can’t.',
    'Leap from the notch and freeze near the top: that’s your bridge. Across, purify it before you shoot the latch.',
  ],
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

/** Up onto the gallery, under the braked Q1a, Q1b on its own beat. */
const pair: WaypointAction[] = [
  { kind: 'runTo', x: 1930 },
  { kind: 'jumpTo', x: 1990 },
  { kind: 'runTo', x: PED - 80 },
  { kind: 'waitForPendulum', id: 'q1a', until: 'halted' },
  { kind: 'runTo', x: PED + 64 },
  { kind: 'waitForPendulum', id: 'q1b', until: 'leftApex' },
  wait(14),
  { kind: 'runTo', x: PED + 455 },
];

/** Under Q2 behind its blade. */
const q2: WaypointAction[] = [
  { kind: 'runTo', x: Q2X - 30 },
  { kind: 'waitForPendulum', id: 'q2', until: 'leftApex' },
  wait(25),
  { kind: 'runTo', x: Q2X + 330 },
];

/** Anchor at 45° into the timber, hook it, haul and swing up onto the top. */
const anchorClimb = (hand: number, reel = 45): WaypointAction[] => [
  { kind: 'runTo', x: hand },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  wait(40),
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 10 },
  { kind: 'chain', action: 'release' },
  wait(30),
];

export const DAILY_042_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Statue on SPa: BX1 stops behind it',
          actions: [{ kind: 'runTo', x: 240, maxTicks: 60 }, wait(10)],
        },
        {
          roleLabel: 'Melter: gives itself to barricade B1',
          actions: [
            { kind: 'runTo', x: 1170, maxTicks: 400 },
            { kind: 'jumpTo', x: 1240 },
            { kind: 'jumpTo', x: 1300 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 520 },
        { kind: 'waitForCrumble', platformId: 'c1-560', phase: 'gone' },
        { kind: 'waitForCrumble', platformId: 'c1-560', phase: 'solid' },
        { kind: 'runTo', x: 1250, maxTicks: 400 },
        { kind: 'jumpTo', x: 1360 },
        { kind: 'runTo', x: 1860, maxTicks: 400 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Statue on SPb: brakes Q1a high',
          actions: [
            { kind: 'runTo', x: 1930 },
            { kind: 'jumpTo', x: 1990 },
            { kind: 'runTo', x: PED - 85 },
            { kind: 'jumpTo', x: PED - 40 },
            { kind: 'jumpTo', x: PED + 20 },
            wait(10),
          ],
        },
        {
          roleLabel: 'Times Q1b and Q2, statue on SPc: jams K',
          actions: [
            ...pair,
            ...q2,
            { kind: 'runTo', x: KX - 38 },
            { kind: 'waitForCrusher', id: 'k', phase: 'slam' },
            { kind: 'waitForCrusher', id: 'k', phase: 'glow' },
            { kind: 'runTo', x: KX + 30, maxTicks: 30 },
          ],
        },
      ],
      finalPlayer: [
        ...pair,
        ...q2,
        { kind: 'runTo', x: KX - 38 },
        { kind: 'waitForCrusher', id: 'k', phase: 'jammed' },
        { kind: 'jumpTo', x: KX + 130 },
        ...anchorClimb(WW - 247),
        { kind: 'runTo', x: 3780, maxTicks: 200 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Breaks CW, freezes mid-hop in FT: the turnstile',
          actions: [
            { kind: 'runTo', x: SHAFT + 10 },
            { kind: 'runTo', x: 4020 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', arrow: 'heavy' },
            { kind: 'waitForBreakable', id: 'cw' },
            { kind: 'runTo', x: FT + 30 },
            wait(44),
            { kind: 'jump' },
            wait(30),
          ],
        },
        {
          roleLabel: 'Leaps from the notch and freezes: the bridge',
          actions: [
            { kind: 'runTo', x: SHAFT + 10 },
            { kind: 'runTo', x: SILL - 30, maxTicks: 600 },
            { kind: 'jumpTo', x: SILL + 40 },
            { kind: 'runTo', x: LIP + 20 },
            wait(10),
            { kind: 'jumpTo', x: LIP + 120, maxTicks: 60 },
            wait(30),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: SHAFT + 10 },
        { kind: 'runTo', x: FT - 20, maxTicks: 300 },
        { kind: 'waitForClone', clone: 0, strain: 'stall', maxTicks: 300 },
        { kind: 'runTo', x: SILL - 30, maxTicks: 400 },
        { kind: 'jumpTo', x: SILL + 40 },
        { kind: 'runTo', x: LIP - 30 },
        { kind: 'waitForClone', clone: 1, strain: 'stall', maxTicks: 300 },
        { kind: 'jumpTo', x: LIP + 110 },
        { kind: 'jumpTo', x: EAST + 20 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', arrow: 'resonance' },
        wait(30),
        { kind: 'fire' },
        { kind: 'waitForSwitch', switchId: 'tbx', maxTicks: 120 },
        { kind: 'runTo', x: Q3X - 30 },
        { kind: 'waitForPendulum', id: 'q3', until: 'leftApex' },
        wait(25),
        { kind: 'runTo', x: ED + 70, maxTicks: 300 },
      ],
    },
  ],
};
