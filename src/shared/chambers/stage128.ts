import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A keystone span: a bridge deck that stands only while its plate is held. */
const span = (id: string, x: number, width: number, plate: string) =>
  ({
    id,
    x,
    y: 420,
    width,
    height: 16,
    style: 'bridge',
    controlledBySwitchId: plate,
    behavior: 'extend',
  }) satisfies PlatformDef;

/**
 * A keystone arch: iron-bound masonry hanging from the top of the world to
 * 180 px over a bridgehead (no anchor bites it, nothing stands on it).
 */
const arch = (id: string, x: number) =>
  ({
    id,
    x,
    y: 0,
    width: 200,
    height: 240,
    style: 'stone',
    material: 'metal',
  }) satisfies PlatformDef;

/** An amber keystone plate, its wire run along the span's hinge. */
const keystone = (
  id: string,
  x: number,
  y: number,
  width: number,
  hinge: { x: number; y: number }
) =>
  ({
    id,
    x,
    y,
    width,
    color: 'amber',
    label: id,
    wirePoints: [
      { x: x + width / 2, y },
      { x: x + width / 2, y: y + 8 },
      { x: hinge.x, y: y + 8 },
      hinge,
    ],
  }) satisfies SwitchDef;

/**
 * Stage 128 · Broken Span (plans/campaign/stages/stage_128.md). Four
 * keystone spans (`extend` bridges), each standing only while its amber
 * plate is held, over a chasm boiling with rift static.
 *
 * Segment A, the Pillar Span:
 * - Echo 1 walks onto K1 and stays: S1 stands.
 * - Echo 2 hops echo 1, stops at the pier's lip and shoots the crimson
 *   field's node (dark for 4 s), walks the dark field across S1 and holds
 *   K2 on the pillar: S2 stands.
 * - You hop both echoes, cross S2, jump the 180 px broken deck and touch
 *   the Sundial Beacon.
 *
 * Segment B, the Hungry Span:
 * - Echo 1 walks onto the grey half of K3 and stalls there: still holding
 *   the plate, and corrupted, so a feral ignores it.
 * - Echo 2 waits a beat, then walks the crimson static over S3 (its node
 *   is caged) and turns feral.
 * - You cross S3 ahead of it and jump the keystone well. The feral hunts
 *   you, drops into the well it can't leave and stands on K4: S4 unfolds.
 *
 * Secret: the gold on the pillar shelf, under S2's root. Re-record echo 2
 * to wait about 1.3 s at the pier: you drop onto the shelf while S2 is
 * folded, take it and jump back up before S2 unfolds over you.
 *
 * Changes from the doc:
 * - S2 is 280 px (doc 240) and the far floor starts at x 1440 (doc 1400):
 *   a frame-tight running jump off the pillar crossed the 240 px gap, and
 *   so did a jump up from the shelf, so one echo on K1 was enough.
 * - The shelf hangs on the pillar's face (x 1160, doc 1170, no crack).
 * - The keystone arches hang from the top of the world to y 240 (doc a
 *   10 px band at y 230): a rider vaulted off an echo just short of the
 *   band landed on top of it and jumped from there to the pillar, over S1
 *   and the crimson field. They are iron (`material: 'metal'`): stone took
 *   Anchor Arrows over each bridgehead.
 * - Echo 2 of segment B waits 1 s (doc 2.5 s): the feral is born 3.3 s in
 *   and you wait 2.1 s on the landing (doc's timing left you idle 3.7 s).
 */
export const STAGE_128: LevelDef = {
  id: 'rift-broken-span',
  dayLabel: 'Lv 128 • Rift Bridge',
  title: 'Broken Span',
  subtitle: 'The bridge holds while its holders stay themselves.',
  bgKey: 'bg-rift-bridge',
  bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 8,
  parTimeMs: 30000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  teaches: [],
  spawn: spawnOn(180, 420),
  segments: [
    {
      id: 'pillar-span',
      title: 'The Pillar Span',
      spawn: spawnOn(180, 420),
      maxClones: 2,
      beacon: { x: 1860, y: 420 },
    },
    {
      id: 'hungry-span',
      title: 'The Hungry Span',
      spawn: spawnOn(1846, 420),
      maxClones: 2,
    },
  ],
  platforms: [
    block('bs-wall-l', 0, 0, 25),
    // Segment A: the start floor, the pillar, its shelf, the far floor.
    block('bs-start', 25, 420, 735),
    arch('bs-arch-a', 560),
    span('S1', 760, 280, 'K1'),
    block('bs-pillar', 1040, 420, 120),
    { id: 'bs-shelf', x: 1160, y: 500, width: 70, height: 16, style: 'stone' },
    span('S2', 1160, 280, 'K2'),
    block('bs-far-a', 1440, 420, 120),
    // The broken deck (x 1560–1740), then segment B's floor.
    block('bs-far-b', 1740, 420, 500),
    arch('bs-arch-b', 2040),
    span('S3', 2240, 360, 'K3'),
    block('bs-pier', 2600, 420, 120),
    block('bs-well-floor', 2720, 530, 160, 10),
    block('bs-landing', 2880, 420, 120),
    span('S4', 3000, 360, 'K4'),
    block('bs-exit-floor', 3360, 420, 455),
    block('bs-wall-r', 3815, 0, 25),
  ],
  switches: [
    keystone('K1', 600, 420, 80, { x: 760, y: 428 }),
    keystone('K2', 1040, 420, 80, { x: 1160, y: 428 }),
    keystone('K3', 2100, 420, 120, { x: 2240, y: 428 }),
    keystone('K4', 2720, 530, 160, { x: 3000, y: 436 }),
  ],
  riftFields: [
    {
      id: 'rf-a',
      rect: { x: 780, y: 300, w: 250, h: 120 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1030, y: 400 },
      nodeShielded: false,
    },
    {
      id: 'rf-g',
      rect: { x: 2160, y: 300, w: 80, h: 120 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 2240, y: 418 },
    },
    {
      id: 'rf-b',
      rect: { x: 2240, y: 200, w: 320, h: 220 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 2580, y: 400 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 1200, y: 478 },
  exit: {
    x: 3720,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'An echo can clear its own path: one arrow at the crystal darkens the static for 4 s.',
    'A frozen echo still holds its plate, and a feral never hunts a corrupted echo.',
    'Let the feral hunt you over the keystone well: it drops in, can’t climb out, and holds the last plate.',
  ],
};

/** Segment A: two keystone holders; echo 2 darkens the field it crosses. */
const SEGMENT_PILLAR: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Holds K1: S1 stands',
      actions: [{ kind: 'runTo', x: 640 }],
    },
    {
      roleLabel: 'Shoots the crimson node, crosses S1 in the dark, holds K2',
      actions: [
        { kind: 'runTo', x: 560 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'runTo', x: 745 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1080 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 560 },
    { kind: 'jumpTo', x: 720 },
    { kind: 'runTo', x: 1010, maxTicks: 400 },
    { kind: 'waitForSwitch', switchId: 'K2' },
    { kind: 'jumpTo', x: 1200 },
    { kind: 'runTo', x: 1540 },
    { kind: 'jumpTo', x: 1780 },
    { kind: 'runTo', x: 1860 },
  ],
};

/** Segment B: a stalled holder on K3; the feral becomes K4's holder. */
const SEGMENT_HUNGRY: NonNullable<LevelSolutionScript['segments']>[number] = {
  clones: [
    {
      roleLabel: 'Holds K3 in the grey static and stalls there',
      actions: [{ kind: 'runTo', x: 2195 }],
    },
    {
      roleLabel: 'Walks the crimson static over S3: the feral for K4',
      actions: [
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 2060 },
        { kind: 'jumpTo', x: 2260 },
        { kind: 'runTo', x: 2440 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 2060 },
    { kind: 'jumpTo', x: 2260 },
    { kind: 'runTo', x: 2690 },
    { kind: 'jumpTo', x: 2940 },
    { kind: 'waitForSwitch', switchId: 'K4', maxTicks: 600 },
    { kind: 'runTo', x: 3720, maxTicks: 600 },
  ],
};

export const STAGE_128_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [SEGMENT_PILLAR, SEGMENT_HUNGRY],
};
