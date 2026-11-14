/**
 * Boss chambers: a boss bends how clones replay. Every power is a pure rule
 * over the tick count, so runs stay deterministic and the server can still
 * verify each escape by replaying it.
 */
export type BossPower = {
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

/** Where a boss stands in its chamber (world px, feet position) and how tall. */
export type BossPlacement = {
  boss: BossDef;
  x: number;
  y: number;
  height: number;
  /** Mirror the art so the boss faces left (the sheets face right). */
  faceLeft?: boolean;
};

export const LAGWARDEN: BossDef = {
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
