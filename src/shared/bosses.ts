/**
 * Boss chambers: a boss bends how clones replay. Every power is a pure rule
 * over the tick count, so runs stay deterministic and the server can still
 * verify each escape by replaying it.
 */
export type BossPower =
  | CloneFreezePower
  /** Stage 150: the Last Echo's rules live in `lastEcho.ts`, not here. */
  | { kind: 'last-echo' }
  /** Stage 8: the Copycat Automaton's rules live in `copycat.ts`. */
  | { kind: 'mirror-puppet' }
  /** Stage 23: the Orrery Archer (`orrery.ts`). */
  | OrreryPower;

/**
 * Stage 23: an archer on the end of the orrery's arm (rules in `orrery.ts`).
 * The arm carries its perch deck on a circle round `hub`.
 */
export type OrreryPower = {
  kind: 'orrery-archer';
  hub: { x: number; y: number };
  radius: number;
  /** The perch deck (its top is the perch point). */
  deck: { w: number; h: number };
  /** Each draw: tracking, then locked on its target for the last `lockTicks`. */
  drawTicks: number;
  lockTicks: number;
  /** How fast its arrows are drawn flying (presentation; a shot lands at once). */
  arrowPxPerSec: number;
  /** After the kick: the brake screams this long, then the arm swings down. */
  slipTicks: number;
  swingTicks: number;
  /** The Meridian Bow lands on the empty deck this long after it falls. */
  bowDelayTicks: number;
};

export type CloneFreezePower = {
  /**
   * Freezes every clone: once at the start, then in timed pulses. A frozen
   * clone holds its exact position and its recording pauses, so it replays
   * the same run, only later. It keeps holding any switch it stands on.
   */
  kind: 'clone-freeze';
  /** Clones are frozen this many ticks before their recording starts. */
  openingHoldTicks: number;
  /** After the opening hold, a time-stop lands once every this many ticks… */
  pulseEveryTicks: number;
  /** …and freezes clones for this many ticks. */
  pulseHoldTicks: number;
  /** Warning before each time-stop (presentation only). */
  windupTicks: number;
};

export type BossDef = {
  id: string;
  name: string;
  epithet: string;
  /** One line shown on the card, briefing and HUD. */
  powerText: string;
  power: BossPower;
  /**
   * Animation sheet on #00FF00: 16 frames in a 4×4 grid, in this order:
   * idle ×4, emerge, rise, roar, taunt, wind-up, charged, cast, recover,
   * hit, enraged, collapse, disintegrate.
   */
  sheetUrl: string;
  sheetGrid: { cols: number; rows: number };
};

/**
 * The Last Echo (stage 150): a colossus made of every echo you overwrote.
 * Its main sheet follows the standard 16-frame order; the supplementary,
 * hands and core sheets are cut the same way (`LAST_ECHO_SHEETS`).
 */
export const THE_LAST_ECHO: BossDef = {
  id: 'the-last-echo',
  name: 'The Last Echo',
  epithet: 'Everything You Left Behind',
  powerText:
    'Copies the echoes you keep, takes the ones you throw it and corrupts the ones you guard.',
  power: { kind: 'last-echo' },
  sheetUrl: 'assets/bosses/the-last-echo.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/** Extra 4×4 sheets for the Last Echo, cut like boss sheets (texture keys `boss-<id>-f<n>`). */
export const LAST_ECHO_SHEETS = [
  { id: 'the-last-echo-supp', url: 'assets/bosses/the-last-echo-supp.jpg' },
  { id: 'the-last-echo-hands', url: 'assets/bosses/the-last-echo-hands.jpg' },
  { id: 'the-last-echo-core', url: 'assets/bosses/the-last-echo-core.jpg' },
] as const;

/** Where a boss stands in its chamber (world px, feet position) and how tall. */
export type BossPlacement = {
  boss: BossDef;
  x: number;
  y: number;
  height: number;
  /** Mirror the art so the boss faces left (the sheets face right). */
  faceLeft?: boolean;
};

/**
 * The Copycat Automaton (stage 8): a brass mannequin with a mirror for a
 * face that walks to the reflection of its leader across the Mirror Fence.
 * Standard 16-frame sheet.
 */
export const COPYCAT_AUTOMATON: BossDef = {
  id: 'copycat-automaton',
  name: 'The Copycat Automaton',
  epithet: 'Drillmaster of the Gatehold',
  powerText:
    'Copies whoever leads it, mirrored across the fence. Walk it into its own gear hatches.',
  power: { kind: 'mirror-puppet' },
  sheetUrl: 'assets/bosses/copycat-automaton.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Orrery Archer (stage 23): a porcelain-and-brass archer bolted to the
 * perch deck on the end of the observatory's orrery arm. Standard 16-frame
 * sheet (plus a props sheet drawn by OrreryStage); it faces right.
 */
export const ORRERY_ARCHER: BossDef & { power: OrreryPower } = {
  id: 'orrery-archer',
  name: 'The Orrery Archer',
  epithet: 'Keeper of the Falling Stars',
  powerText:
    'Shoots the nearest thing it can see that stands still. Stone hides you; wood catches its arrows as steps.',
  power: {
    kind: 'orrery-archer',
    hub: { x: 720, y: 380 },
    radius: 260,
    deck: { w: 80, h: 16 },
    drawTicks: 45,
    lockTicks: 24,
    arrowPxPerSec: 480,
    slipTicks: 60,
    swingTicks: 40,
    bowDelayTicks: 40,
  },
  sheetUrl: 'assets/bosses/orrery-archer.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

export const LAGWARDEN: BossDef & { power: CloneFreezePower } = {
  id: 'lagwarden',
  name: 'The Lagwarden',
  epithet: 'Jailer of the Archives',
  powerText:
    'Holds your clones for 1.5s at the start, then stops time every 5s, freezing them for 1s.',
  power: {
    kind: 'clone-freeze',
    openingHoldTicks: 90,
    pulseEveryTicks: 300,
    pulseHoldTicks: 60,
    windupTicks: 60,
  },
  sheetUrl: 'assets/bosses/lagwarden.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/** What the boss is doing on a given tick (progress runs 0 → 1). */
export type BossPhase =
  | { kind: 'opening'; progress: number; ticksLeft: number }
  | { kind: 'calm'; ticksToWindup: number }
  | { kind: 'windup'; progress: number; ticksLeft: number }
  | { kind: 'stop'; progress: number; ticksLeft: number };

export const bossPhaseAt = (
  placement: BossPlacement,
  tick: number
): BossPhase => {
  const p = placement.boss.power;
  if (p.kind !== 'clone-freeze') {
    return { kind: 'calm', ticksToWindup: Number.MAX_SAFE_INTEGER };
  }
  if (tick < p.openingHoldTicks) {
    return {
      kind: 'opening',
      progress: tick / p.openingHoldTicks,
      ticksLeft: p.openingHoldTicks - tick,
    };
  }
  const cycle = (tick - p.openingHoldTicks) % p.pulseEveryTicks;
  const stopAt = p.pulseEveryTicks - p.pulseHoldTicks;
  const windupAt = Math.max(0, stopAt - p.windupTicks);
  if (cycle >= stopAt) {
    return {
      kind: 'stop',
      progress: (cycle - stopAt) / p.pulseHoldTicks,
      ticksLeft: p.pulseEveryTicks - cycle,
    };
  }
  if (cycle >= windupAt) {
    return {
      kind: 'windup',
      progress: (cycle - windupAt) / Math.max(1, stopAt - windupAt),
      ticksLeft: stopAt - cycle,
    };
  }
  return { kind: 'calm', ticksToWindup: windupAt - cycle };
};

/** True on ticks when a boss holds every clone still (never outside boss chambers). */
export const clonesFrozenAt = (
  placement: BossPlacement | undefined,
  tick: number
): boolean => {
  if (!placement) return false;
  const phase = bossPhaseAt(placement, tick).kind;
  return phase === 'opening' || phase === 'stop';
};
