import * as Phaser from 'phaser';
import { levelHeight, levelWidth, type LevelDef } from '../../shared/levels';

/**
 * Backdrops whose painted props look like the chamber's own mechanics:
 * pendulum bobs and a spiked weight, bells bigger than the real ones, and
 * glowing sand-falls. A veil dims them behind the play area.
 */
const BUSY_BACKDROPS = new Set([
  'bg-pendulum-gallery',
  'bg-bell-sanctum',
  'bg-shattered-hourglass-vault',
]);
const VEIL = 0x0b0719;
const VEIL_ALPHA = 0.4;
/** The fog in a deep pit: its colour, its thickest, and how far it fades in. */
const FOG = 0x0d0820;
const FOG_ALPHA = 0.74;
const FOG_RAMP = 90;
const FOG_STEPS = 9;
/** A pit this deep and this wide (world px) is fogged. */
const DEEP_PIT = 160;
/** How far past the chamber the veil and fog reach (the backdrop does). */
const BLEED = 2000;

type Band = { x0: number; x1: number; top: number };

/**
 * The deep open stretches under a chamber's lowest platforms, where the
 * backdrop painted below could pass for a floor: each span of the bottom
 * edge that no grounded platform stands on, fogged from under the lowest
 * platform over it (or the ground beside it), when it is deep and wide.
 */
export const deepPitBands = (level: LevelDef): Band[] => {
  const w = levelWidth(level);
  const h = levelHeight(level);
  const grounded = level.platforms
    .filter((p) => p.y + p.height >= h - 2)
    .sort((a, b) => a.x - b.x);
  const gaps: Array<[number, number]> = [];
  let x = 0;
  for (const p of grounded) {
    if (p.x > x + 1) gaps.push([x, p.x]);
    x = Math.max(x, p.x + p.width);
  }
  if (x < w - 1) gaps.push([x, w]);
  const bands: Band[] = [];
  for (const [x0, x1] of gaps) {
    const tops = [
      ...grounded
        .filter(
          (p) => Math.abs(p.x + p.width - x0) < 2 || Math.abs(p.x - x1) < 2
        )
        .map((p) => p.y),
      ...level.platforms
        .filter((p) => p.y + p.height < h - 2 && p.x < x1 && p.x + p.width > x0)
        .map((p) => p.y + p.height),
    ];
    if (tops.length === 0) continue;
    const top = Math.max(...tops);
    if (h - top >= DEEP_PIT && x1 - x0 >= DEEP_PIT) bands.push({ x0, x1, top });
  }
  return bands;
};

/**
 * Over the backdrop, under everything else: a veil on backdrops whose
 * painted props mimic mechanics, and fog filling deep pits below the
 * lowest platforms. Presentation only; redrawn when the chamber or its
 * backdrop changes.
 */
export class BackdropVeil {
  private readonly g: Phaser.GameObjects.Graphics;
  private drawnFor: { level: LevelDef | null; backdrop: string | null } = {
    level: null,
    backdrop: null,
  };

  constructor(
    scene: Phaser.Scene,
    private readonly current: () => {
      level: LevelDef | null;
      backdrop: string | null;
    }
  ) {
    this.g = scene.add.graphics().setDepth(0.5);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.refresh, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.refresh, this);
      this.g.destroy();
    });
  }

  private refresh(): void {
    const now = this.current();
    if (
      now.level === this.drawnFor.level &&
      now.backdrop === this.drawnFor.backdrop
    ) {
      return;
    }
    this.drawnFor = now;
    const g = this.g;
    g.clear();
    const { level, backdrop } = now;
    if (!level) return;
    const w = levelWidth(level);
    const h = levelHeight(level);
    if (backdrop && BUSY_BACKDROPS.has(backdrop)) {
      g.fillStyle(VEIL, VEIL_ALPHA);
      g.fillRect(-BLEED, -BLEED, w + BLEED * 2, h + BLEED * 2);
    }
    for (const b of deepPitBands(level)) {
      // A pit open at the chamber's side runs on into the backdrop there.
      const x0 = b.x0 <= 0 ? -BLEED : b.x0;
      const x1 = b.x1 >= w ? w + BLEED : b.x1;
      const step = FOG_RAMP / FOG_STEPS;
      for (let i = 0; i < FOG_STEPS; i += 1) {
        g.fillStyle(FOG, (FOG_ALPHA * (i + 1)) / (FOG_STEPS + 1));
        g.fillRect(x0, b.top + i * step, x1 - x0, step);
      }
      g.fillStyle(FOG, FOG_ALPHA);
      g.fillRect(x0, b.top + FOG_RAMP, x1 - x0, BLEED);
    }
  }
}
