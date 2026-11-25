import type { LevelDef, PlatformDef, SpikeStripDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, ledge, spawnOn } from './build';

/** A 40 px crumbling floor tile over the void. */
const tile = (id: string, x: number, y: number): PlatformDef => ({
  id,
  x,
  y,
  width: 40,
  height: 24,
  style: 'stone',
  crumble: true,
});

/** A run of crumbling tiles from x0 to x1 (both on the 40 px grid). */
const crumbleRun = (
  prefix: string,
  x0: number,
  x1: number,
  y: number
): PlatformDef[] => {
  const out: PlatformDef[] = [];
  for (let x = x0; x < x1; x += 40) out.push(tile(`${prefix}-${x}`, x, y));
  return out;
};

/** A crumbling step: a one-way ledge that gives way like the floor. */
const crumbleStep = (id: string, x: number, y: number): PlatformDef => ({
  ...ledge(id, x, y, 80),
  crumble: true,
});

/** Room between a barricade's crown and the lintel over it. */
const CROWN_GAP = 40;

/**
 * A thorned barricade standing on the floor at `floorY`: three stacked 40 px
 * crumbling blocks under a stone lintel (hung from the ceiling at `ceilY`)
 * whose thorns reach down to the crown. Whoever lands on the crown meets the
 * thorns: you die, an echo turns to stone, and the statue's weight melts the
 * stack from the top down. Nothing passes over it.
 */
const barricade = (
  id: string,
  x: number,
  floorY: number,
  ceilY: number
): { platforms: PlatformDef[]; thorns: SpikeStripDef } => {
  const crown = floorY - 120;
  const lintel = crown - CROWN_GAP;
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
      block(`${id}-lintel`, x, ceilY, 40, lintel - ceilY),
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

/** A timer gate: a bar that drops away while its bullseye is lit. */
const timerGate = (
  id: string,
  x: number,
  y: number,
  height: number,
  target: string
): PlatformDef => ({
  id,
  x,
  y,
  width: 20,
  height,
  style: 'bridge',
  controlledBySwitchId: target,
  behavior: 'retract',
});

/**
 * A gallery's east end: a wall from the sky down to the gallery slab with
 * an arrow slit at the archer's chest. Bodies stop; arrows fly on.
 */
const galleryEnd = (id: string, x: number, slabY: number): PlatformDef => ({
  ...block(id, x, 0, 20, slabY + 20),
  slit: { y: slabY - 32, h: 28 },
});

/** The dome floor and the instrument gallery's lower floor. */
const LOW = 440;
/** The instrument gallery's upper floor and the last span. */
const HIGH = 280;
/** Segment 1's gallery slab (the dome floor's ceiling). */
const G1 = 200;
/** Segments 2 and 3's gallery slabs. */
const G2 = 60;

const B1 = barricade('b1', 1440, LOW, G1 + 20);
const B2 = barricade('b2', 3280, HIGH, G2 + 20);
const B3 = barricade('b3', 4560, HIGH, G2 + 20);

/**
 * Daily 36 · Collapse (plans/daily/challenges/daily_036.md), Week 6 day 1.
 * The Starlight Observatory is crumbling. Every floor tile falls 0.5 s after
 * anyone lands on it and grows back 5 s later. Each segment ends in a
 * barricade of the same stone, crowned with thorns under a lintel: an echo
 * that leaps onto the crown turns to stone, and the statue's weight melts
 * the stack from the top down. Three beacon segments, one grammar: a melter
 * echo runs the floor and gives itself to the barricade; an archer echo
 * walks the gallery overhead to its slit and lights the timer gate's
 * bullseye; you walk in the melter's six-second shadow.
 *
 * - The Dome Floor: the melter runs the 30-tile crumble run C1, hops step
 *   K1 onto the crown of barricade B1 and turns to stone; B1 melts under it
 *   (open from about 2 s to 6 s later). You leave the start six seconds
 *   behind it, when the floor has grown back, hop the statue through the
 *   open barricade, and wait at gate GT1 until the archer, at the gallery's
 *   slit, lights TB1.
 * - The Instrument Gallery: the melter runs C2, shoots two arrow steps into
 *   panel PN and climbs wall W2, runs the upper floor and gives itself to
 *   B2. You follow, shooting your own steps (they last 5 s), and take the
 *   upper floor once it has grown back. The archer climbs to the high
 *   gallery and lights TB2.
 * - The Last Span: the melter runs the 17-tile crumble bridge and gives
 *   itself to B3; you hold the shadow across it, through B3 and into the
 *   exit while the archer's TB3 is lit.
 *
 * Changes from the doc:
 * - One barricade per segment, and it's thorned (doc: five plain stacks,
 *   B1–B5, ridden down by a melter that lives). The doc's plain barricades
 *   needed no echo: you could climb step K yourself and ride the stack
 *   down, or jump it from K, so the archer and you cleared the dome floor
 *   alone. The thorns make melting a stack cost a body, which only an echo
 *   can pay, and the lintel stops anyone jumping it; so each segment's
 *   melter ends at its barricade, and the stacks the doc put before it (B1,
 *   B3) are gone. Here b1, b2, b3 are the doc's B2, B4, B5.
 * - Each gallery is a slab that is also the ceiling of the route below, and
 *   it is a dead end: a wall with an arrow slit closes its east end. The
 *   doc's gallery dropped onto the floor route and skipped the barricades.
 *   Anyone can climb up, but the bullseyes sit past the gates at the
 *   archer's chest height, facing the slit: lit only from there, and from
 *   there the gate is far out of a 4 s reach.
 * - Segments 2 and 3's galleries are at y 60 (doc: 200 and 120), above the
 *   upper floor's barricade.
 * - No drawbridge D1 or pit P1: under the dome floor's ceiling a 240 px
 *   drawbridge can't stand. The dome floor is one long crumble run instead.
 * - The barricades' steps K are crumbling ledges as in the doc; the statue
 *   settles at the barricade's foot, so you hop it on the way through.
 * - No beacon `requires`: each beacon simply sits past its gate.
 * - Left out: the crumble regrow-timer ring (the engine's crumble look is
 *   used) and the Aegis Pip reward.
 */
export const DAILY_036: LevelDef = {
  id: 'daily-036-collapse',
  dayLabel: 'Daily 36 • Clockwork Gauntlet',
  title: 'Collapse',
  subtitle: "Walk in your echo's footsteps, six seconds late.",
  bgKey: 'bg-starlight-observatory',
  bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
  width: 4800,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 72000,
  parMoves: 60,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0 },
  spawn: spawnOn(80, LOW),
  segments: [
    {
      id: 'dome-floor',
      title: 'The Dome Floor',
      spawn: spawnOn(80, LOW),
      maxClones: 2,
      beacon: { x: 1840, y: LOW },
    },
    {
      id: 'instrument-gallery',
      title: 'The Instrument Gallery',
      spawn: spawnOn(1826, LOW),
      maxClones: 2,
      beacon: { x: 3760, y: HIGH },
    },
    {
      id: 'last-span',
      title: 'The Last Span',
      spawn: spawnOn(3746, HIGH),
      maxClones: 2,
    },
  ],
  platforms: [
    block('co-wall-w', 0, 0, 40),
    block('co-wall-e', 4780, 0, 20),

    // Segment 1 · The Dome Floor.
    block('a0', 40, LOW, 200),
    ledge('g1-l1', 40, 360, 80),
    ledge('g1-l2', 40, 280, 80),
    block('g1', 120, G1, 1480, 20),
    galleryEnd('g1-end', 1600, G1),
    ...crumbleRun('c1', 240, 1440, LOW),
    crumbleStep('k1', 1360, 380),
    ...B1.platforms,
    block('a1', 1440, LOW, 480),
    timerGate('gt1', 1680, 230, 210, 'tb1'),

    // Segment 2 · The Instrument Gallery.
    ledge('g2-l1', 1840, 365, 80),
    ledge('g2-l2', 1840, 290, 80),
    ledge('g2-l3', 1840, 215, 80),
    ledge('g2-l4', 1840, 140, 80),
    block('g2', 1920, G2, 1640, 20),
    galleryEnd('g2-end', 3560, G2),
    ...crumbleRun('c2', 1920, 2680, LOW),
    block('a2', 2680, LOW, 200),
    // Wall W2 with panel PN on its face.
    block('w2', 2880, HIGH, 40),
    ...crumbleRun('u', 2920, 3280, HIGH),
    crumbleStep('k2', 3200, 220),
    ...B2.platforms,
    block('a3', 3280, HIGH, 600),
    timerGate('gt2', 3600, 120, 160, 'tb2'),

    // Segment 3 · The Last Span.
    ledge('g3-l1', 3800, 205, 80),
    ledge('g3-l2', 3800, 130, 80),
    block('g3', 3880, G2, 740, 20),
    galleryEnd('g3-end', 4620, G2),
    ...crumbleRun('span', 3880, 4560, HIGH),
    crumbleStep('k3', 4480, 220),
    ...B3.platforms,
    block('a4', 4560, HIGH, 220),
  ],
  spikes: [B1.thorns, B2.thorns, B3.thorns],
  panels: [{ id: 'pn', x: 2880, y: HIGH, width: 20, height: 160 }],
  targets: [
    { id: 'tb1', x: 1760, y: G1 - 19, ticks: 240, facing: 'left' },
    { id: 'tb2', x: 3700, y: G2 - 19, ticks: 240, facing: 'left' },
    { id: 'tb3', x: 4740, y: G2 - 19, ticks: 240, facing: 'left' },
  ],
  switches: [],
  lasers: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 4690,
    y: HIGH,
    width: 68,
    height: 86,
    requiredSwitchIds: ['tb3'],
    requiresKey: false,
  },
  hints: [
    'The thorns kill you and turn an echo to stone. A statue on the crown melts the barricade from the top down; it stays open a few seconds.',
    'Every tile your melter touched is gone for five seconds. Wait on stone until it grows back, then follow.',
    'Only the gallery slit sees the bullseye. The archer lights it for you; four seconds, then the gate drops again.',
  ],
};

/** Stand still for n ticks. */
const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

export const DAILY_036_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Archer: lights TB1 through the gallery slit',
          actions: [
            { kind: 'jumpTo', x: 80 },
            { kind: 'jumpTo', x: 80 },
            { kind: 'jumpTo', x: 150 },
            { kind: 'runTo', x: 1580, maxTicks: 500 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 760 },
            { kind: 'fire' },
            wait(10),
          ],
        },
        {
          roleLabel: 'Melter: gives itself to barricade B1',
          actions: [
            { kind: 'runTo', x: 1330, maxTicks: 400 },
            { kind: 'jumpTo', x: 1400 },
            { kind: 'jumpTo', x: 1460 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 340 },
        { kind: 'runTo', x: 1400, maxTicks: 400 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'runTo', x: 1650 },
        { kind: 'waitForSwitch', switchId: 'tb1', maxTicks: 600 },
        { kind: 'runTo', x: 1840 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Archer: lights TB2 through the high slit',
          actions: [
            { kind: 'jumpTo', x: 1880 },
            { kind: 'jumpTo', x: 1880 },
            { kind: 'jumpTo', x: 1880 },
            { kind: 'jumpTo', x: 1880 },
            { kind: 'jumpTo', x: 1950 },
            { kind: 'runTo', x: 3540, maxTicks: 600 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 880 },
            { kind: 'fire' },
            wait(10),
          ],
        },
        {
          roleLabel: 'Melter: climbs W2 and gives itself to B2',
          actions: [
            { kind: 'runTo', x: 2769, maxTicks: 400 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 2839 },
            { kind: 'fire', up: true },
            { kind: 'jumpTo', x: 2860 },
            { kind: 'jumpTo', x: 2860 },
            { kind: 'jumpTo', x: 2940 },
            { kind: 'runTo', x: 3170 },
            { kind: 'jumpTo', x: 3240 },
            { kind: 'jumpTo', x: 3300 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 340 },
        { kind: 'runTo', x: 2769, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 2839 },
        { kind: 'fire', up: true },
        { kind: 'jumpTo', x: 2860 },
        { kind: 'jumpTo', x: 2860 },
        { kind: 'jumpTo', x: 2900 },
        { kind: 'waitUntil', tick: 760 },
        { kind: 'runTo', x: 3240 },
        { kind: 'jumpTo', x: 3360 },
        { kind: 'runTo', x: 3570 },
        { kind: 'waitForSwitch', switchId: 'tb2', maxTicks: 600 },
        { kind: 'runTo', x: 3760 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Archer: lights TB3 over the exit',
          actions: [
            { kind: 'runTo', x: 3840 },
            { kind: 'jumpTo', x: 3840 },
            { kind: 'jumpTo', x: 3840 },
            { kind: 'jumpTo', x: 3910 },
            { kind: 'runTo', x: 4600 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 560 },
            { kind: 'fire' },
            wait(10),
          ],
        },
        {
          roleLabel: 'Melter: runs the span and gives itself to B3',
          actions: [
            { kind: 'runTo', x: 4450 },
            { kind: 'jumpTo', x: 4520 },
            { kind: 'jumpTo', x: 4580 },
            wait(10),
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 340 },
        { kind: 'runTo', x: 4520 },
        { kind: 'jumpTo', x: 4640 },
        { kind: 'runTo', x: 4700 },
      ],
    },
  ],
};
