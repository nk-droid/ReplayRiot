/**
 * Boss chambers: a boss bends how clones replay. Every power is a pure rule
 * over the tick count and recorded inputs, so runs stay deterministic and the
 * server can still verify each escape by replaying it.
 */
export type BossPower = {
  /** Clones are held at spawn this many ticks before their recording starts. */
  kind: 'ghost-delay';
  ticks: number;
};

export type BossDef = {
  id: string;
  name: string;
  epithet: string;
  /** One line shown on the card, briefing and HUD. */
  powerText: string;
  power: BossPower;
  /** Turnaround sheet: five poses in a row (front, 3/4, side, back, power). */
  sheetUrl: string;
};

/** Where a boss looms in its chamber (world px, feet position) and how tall. */
export type BossPlacement = {
  boss: BossDef;
  x: number;
  y: number;
  height: number;
};

export const LAGWARDEN: BossDef = {
  id: 'lagwarden',
  name: 'The Lagwarden',
  epithet: 'Jailer of the Archives',
  powerText: 'Holds every clone at the start for 1.5s before it moves.',
  power: { kind: 'ghost-delay', ticks: 90 },
  sheetUrl: 'assets/bosses/lagwarden.jpg',
};

/** Ticks clones wait at spawn before replaying (0 outside boss chambers). */
export const ghostDelayTicks = (
  placement: BossPlacement | undefined
): number =>
  placement?.boss.power.kind === 'ghost-delay' ? placement.boss.power.ticks : 0;
