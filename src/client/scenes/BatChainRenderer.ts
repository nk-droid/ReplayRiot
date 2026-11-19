import type * as Phaser from 'phaser';
import type { BatState } from '../../shared/bats';

/**
 * Chime bats on the Gaol Chain (`BAT_CHAIN_API.md`), code-drawn over the
 * bat sprite (`WorldExtras.drawBats`): the flap and shake of a bat
 * straining at the end of its link, the dazed stars after a reel, the
 * streak of a dragged bat and the sway of a stunned one dangling on its
 * chain. The chain itself is drawn by `ChainRenderer` to the bat's centre.
 */
const BRASS = 0xd9a441;
const GOLD = 0xffd166;
const ICE = 0x9fd8ff;
const AMBER = 0xffbe0b;

/** Wing beats a second: frantic while it strains, slow while dazed. */
export const batFlapRate = (b: BatState): number =>
  (b.dazedTicks ?? 0) > 0 ? 4 : b.taut && b.mode === 'fly' ? 24 : 12;

/** The sprite frame for a bat that's down on a chain (curled), or null. */
export const batChainFrame = (b: BatState): number | null =>
  b.mode === 'dangle' ? 8 : null;

/** A straining bat shakes a little toward and away from its link. */
export const batShake = (
  b: BatState,
  clock: number
): { x: number; y: number } => {
  if (!b.taut || b.mode !== 'fly') return { x: 0, y: 0 };
  const s = Math.sin(clock * 55) * 1.5;
  const l = b.leashes?.[0];
  if (!l) return { x: s, y: 0 };
  const dx = b.x - l.x;
  const dy = b.y - l.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: (dx / d) * s, y: (dy / d) * s };
};

/** Overlays for a bat on (or just off) a chain. */
export const drawBatOnChain = (
  g: Phaser.GameObjects.Graphics,
  b: BatState,
  clock: number,
  last: { x: number; y: number } | undefined
): void => {
  if (b.mode === 'gone') return;
  const dazed = (b.dazedTicks ?? 0) > 0;
  if (dazed) {
    // Three little stars circling its head.
    for (let k = 0; k < 3; k += 1) {
      const a = clock * 5 + (k * Math.PI * 2) / 3;
      const sx = b.x + Math.cos(a) * 13;
      const sy = b.y - 20 + Math.sin(a) * 4;
      g.fillStyle(GOLD, 0.95);
      g.fillCircle(sx, sy, 2.2);
      g.lineStyle(1, GOLD, 0.8);
      g.lineBetween(sx - 3.5, sy, sx + 3.5, sy);
      g.lineBetween(sx, sy - 3.5, sx, sy + 3.5);
    }
    g.lineStyle(1.5, ICE, 0.45);
    g.strokeCircle(b.x, b.y, 16);
  }
  if (b.dragged && last) {
    // Yanked down the chain: a brass streak behind it.
    g.lineStyle(3, BRASS, 0.45);
    g.lineBetween(
      last.x - (b.x - last.x) * 3,
      last.y - (b.y - last.y) * 3,
      b.x,
      b.y
    );
  }
  if (b.taut && b.mode === 'fly') {
    // Straining at the end of its link: wing-beat arcs on the far side.
    const l = b.leashes?.[0];
    const ang = l ? Math.atan2(b.y - l.y, b.x - l.x) : 0;
    const beat = 0.5 + 0.5 * Math.sin(clock * 30);
    g.lineStyle(2, AMBER, 0.35 + 0.4 * beat);
    g.beginPath();
    g.arc(b.x, b.y, 18 + 3 * beat, ang - 0.7, ang + 0.7);
    g.strokePath();
    g.lineStyle(1.5, AMBER, 0.25 + 0.3 * beat);
    g.beginPath();
    g.arc(b.x, b.y, 24 + 3 * beat, ang - 0.45, ang + 0.45);
    g.strokePath();
  }
  if (b.mode === 'dangle') {
    // Stunned, hanging off its chain: the daze ring and a slow sway.
    const sway = Math.sin(clock * 3) * 3;
    g.lineStyle(2, ICE, 0.6);
    g.strokeCircle(b.x + sway, b.y - 4, 18);
    g.fillStyle(ICE, 0.7);
    g.fillCircle(b.x - 8 + sway, b.y - 16, 1.8);
    g.fillCircle(b.x + 8 + sway, b.y - 18, 1.8);
  }
};
