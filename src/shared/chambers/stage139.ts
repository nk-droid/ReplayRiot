import { fixedLamp } from '../eclipse';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The hall is mirror-symmetric about this x. */
const SEAM = 960;

/** Echo glass (cyan): only echoes stand on it. A thin one-way pane. */
const echoGlass = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'ledge',
  solidFor: 'echoes',
});

/** Brass: Anchor Arrows snap on it. */
const brass = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/**
 * A platform's reflection across the seam (x′ = 1920 − x − width). Echo
 * glass comes back as now glass: the left half is the right half's
 * inverted twin.
 */
const reflect = (p: PlatformDef, id: string): PlatformDef => {
  const out: PlatformDef = { ...p, id, x: 2 * SEAM - p.x - p.width };
  if (p.solidFor) out.solidFor = p.solidFor === 'echoes' ? 'runner' : 'echoes';
  return out;
};

/** The right half: the true gate's side, where only echoes walk the glass. */
const RIGHT: PlatformDef[] = [
  brass(block('ig-r1', 960, 420, 280)),
  echoGlass('EG-R', 1240, 420, 320, 16),
  brass(block('ig-r2', 1560, 420, 360)),
  echoGlass('ES1', 1580, 340, 80, 12),
  echoGlass('ES2', 1660, 260, 80, 12),
  block('ig-pedR', 1740, 260, 60, 20),
];

const LEFT: PlatformDef[] = [
  reflect(RIGHT[0]!, 'ig-l1'),
  reflect(RIGHT[1]!, 'NG-L'),
  reflect(RIGHT[2]!, 'ig-l2'),
  reflect(RIGHT[3]!, 'NS1'),
  reflect(RIGHT[4]!, 'NS2'),
  reflect(RIGHT[5]!, 'ig-pedL'),
];

/**
 * Stage 139 · The Inverted Gate (plans/campaign/stages/stage_139.md). The
 * hall folds about x 960: everything on one side is copied on the other in
 * the opposite glass. Amber now glass on the left holds only you; cyan
 * echo glass on the right holds only your echoes. A static Mirror field on
 * the seam (`rf-seam`) flips any echo that stands in it for a second, so a
 * walk rehearsed on the left plays out on the right. One lamp, on the
 * right only, purifies a mirrored echo that spends 30 lit ticks on the
 * stair; the eclipse puts it out. The run opens in the last 0.7 s of an
 * eclipse (dark 0–39, 340–519, 820–999, …), so the seam mirrors in 0.5 s.
 *
 * - Echo 1 stands on the seam 1.1 s (mirrored at 0.5 s) and walks left onto
 *   the amber bridge. Mirrored, it walks the cyan bridge into the cyan
 *   screen `EW` and stops there (x 1400): your step over the chasm.
 * - Echo 2 stands on the seam 2.2 s, walks left, hops twice at x 532 (over
 *   nothing), crosses the bridge and climbs the amber stair onto PL.
 *   Mirrored, it hops onto echo 1's head and over the screen, crosses the
 *   cyan bridge, climbs the cyan stair in the dark and stops on PR: GR
 *   opens. In light the lamp purifies it on the stair and it turns back.
 * - You walk right through the seam (immune), hop onto echo 1 and off it,
 *   walk under the cyan stair and the floating pedestal and out through GR.
 *
 * Changes from the doc:
 * - The spawn's centre is on the seam (left edge 946, doc 960), so a
 *   mirrored walk is the exact reflection of the rehearsal (x′ = 1920 − x).
 * - Bodies don't block each other sideways in this engine (they only stand
 *   on each other), so the doc's snag "echo 2 runs into echo 1" doesn't
 *   exist, and with it echo 1 wasn't needed: you rode echo 2's head across
 *   the cyan bridge, stepped off on the far floor and it climbed to PR (a
 *   one-echo clear). New: `EW`, a cyan screen on the right bridge (x 1414–
 *   1430, top y 296, no amber twin). Echo 1 walks into it and stops; an
 *   echo jumping from the bridge tops out 18 px short, from echo 1's head
 *   it clears it. So the climber needs echo 1 (and must be the newer echo),
 *   and the doc's "hop at x 520" becomes two hops where echo 1 stands.
 * - GR stands at x 1820 (doc 1800), 20 px clear of the pedestal. At 1800 an
 *   echo jumping on the far floor vaulted you onto PR; stepping off it the
 *   closing gate pushed you out on its far side.
 * - The eclipse runs `phaseOffset: 440` (dark 340–519; doc 0: 300–479), so
 *   the run starts in the tail of a dark (0–39). The two hops at the screen
 *   cost echo 2 ~50 ticks: with the doc's phase even the earliest possible
 *   climber climbed in the dark and the lamp never mattered (a later first
 *   dark can't come without a dark start). Now an echo 2 that leaves the
 *   seam before ~1.55 s is purified on the stair; 1.6–3.8 s works.
 * - The lamp is the doc's cone (30° either side, 320 px) tilted 17° west
 *   (engine 107°): straight down, its east edge covered PR (the doc's table
 *   says PR is outside). It now covers the floor from x 1547, ES1 and most
 *   of ES2, never echo 1 or PR.
 * - The ceiling (y 0–100), end walls, both floors and GR are brass, so no
 *   Anchor Arrow bites over the chasm; the pedestals and lintel are stone.
 * - `GL` is a plain sealed portcullis; the doc's cosmetic `shudder` on PL
 *   isn't built (PL is wired to it and does nothing).
 * - Left open (still two echoes): echo 2 recorded live on the right, as a
 *   127-style fall through the cyan stair. The echo lands where you fell
 *   through, snags into Stall 60 ticks later, and the lamp's next light
 *   wakes it to finish the walk onto PR. It skips the mirror and the dark.
 */
export const STAGE_139: LevelDef = {
  id: 'eclipse-inverted-gate',
  dayLabel: 'Lv 139 • Eclipse Gate',
  title: 'The Inverted Gate',
  subtitle: 'Rehearse on the side only you can walk.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  maxClones: 2,
  parAttempts: 3,
  parTimeMs: 10000,
  parMoves: 26,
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
  eclipse: { period: 480, darkTicks: 180, phaseOffset: 440 },
  // Centre on the seam (x 960), so a mirrored walk is the exact reflection.
  spawn: spawnOn(SEAM - 14, 420),
  platforms: [
    // The hall: brass ceiling (y 100) and end walls, nothing to anchor.
    brass(block('ig-ceiling', 0, 0, 1920, 100)),
    brass(block('ig-wall-l', 0, 100, 25, 320)),
    brass(block('ig-wall-r', 1895, 100, 25, 320)),
    ...RIGHT,
    // The screen: a cyan wall mid-bridge (echoes only) with no amber twin.
    // Echo 1 walks into it and stops; echo 2 gets over only off its head.
    {
      id: 'EW',
      x: 1414,
      y: 296,
      width: 16,
      height: 124,
      style: 'stone',
      solidFor: 'echoes',
    },
    {
      id: 'GR',
      x: 1820,
      y: 100,
      width: 20,
      height: 320,
      style: 'bridge',
      controlledBySwitchId: 'PR',
      behavior: 'retract',
      skin: 'portcullis',
    },
    ...LEFT,
    // The sealed reflection gate: a dead copy of GR that never opens.
    {
      id: 'GL',
      x: 80,
      y: 260,
      width: 20,
      height: 160,
      style: 'stone',
      skin: 'portcullis',
    },
    // The lintel over the sealed gate: the secret, 80 px above PL.
    block('ig-lintel', 25, 180, 95, 16),
  ],
  switches: [
    {
      id: 'PR',
      x: 1740,
      y: 260,
      width: 60,
      color: 'amber',
      label: 'PR',
      wirePoints: [
        { x: 1770, y: 260 },
        { x: 1770, y: 240 },
        { x: 1830, y: 240 },
        { x: 1830, y: 200 },
      ],
    },
    {
      id: 'PL',
      x: 120,
      y: 260,
      width: 60,
      color: 'amber',
      label: 'PL',
      wirePoints: [
        { x: 150, y: 260 },
        { x: 150, y: 240 },
        { x: 90, y: 240 },
        { x: 90, y: 260 },
      ],
    },
  ],
  riftFields: [
    {
      id: 'rf-seam',
      rect: { x: 900, y: 240, w: 120, h: 180 },
      strain: 'mirror',
      mode: 'static',
      nodeAt: { x: SEAM, y: 240 },
      nodeCoverable: false,
      nodeShielded: true,
    },
  ],
  lamps: [
    fixedLamp({
      id: 'lamp-R',
      x: 1700,
      y: 120,
      deg: 107,
      halfAngleDeg: 30,
      lengthPx: 320,
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 70, y: 158 },
  exit: {
    x: 1866,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Stand on the seam a second: your echo leaves mirrored, its lefts become rights.',
    'Rehearse on the amber left. Mirrored, echo 1 walks the cyan bridge into the cyan screen and stops.',
    'Echo 2 climbs the screen off echo 1: hop twice where echo 1 will stand, over nothing on the left.',
    'The lamp purifies a mirrored echo on the stair. Wait longer on the seam and climb in the dark.',
  ],
};

export const STAGE_139_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Mirrored on the seam: stops at the cyan screen as your step',
      actions: [
        { kind: 'wait', ticks: 64 },
        { kind: 'runTo', x: 520 },
      ],
    },
    {
      roleLabel: 'Mirrored on the seam: over the screen off echo 1, onto PR',
      actions: [
        { kind: 'wait', ticks: 130 },
        { kind: 'runTo', x: 532 },
        // Mirrored: up onto echo 1's head…
        { kind: 'jumpTo', x: 532 },
        // …and straight up past the screen's top before moving on.
        { kind: 'jumpTo', x: 532, maxTicks: 16 },
        { kind: 'runTo', x: 300 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'jumpTo', x: 220 },
        { kind: 'runTo', x: 150 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 1226 },
    { kind: 'waitUntil', tick: 178 },
    { kind: 'jumpTo', x: 1400 },
    { kind: 'jumpTo', x: 1590 },
    { kind: 'runTo', x: 1790 },
    { kind: 'waitForSwitch', switchId: 'PR', maxTicks: 400 },
    { kind: 'runTo', x: 1866, maxTicks: 120 },
  ],
};
