import type * as Phaser from 'phaser';

/** The type every world label uses: heavy Inter. */
export const WORLD_LABEL_FONT = 'Inter, system-ui, sans-serif';

/**
 * The one look for a word or number standing in the world: heavy Inter in
 * dark ink on a pill of the label's colour, as the tags over echoes and
 * chains wear.
 */
export const worldPillStyle = (
  color: number,
  fontPx = 11
): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: WORLD_LABEL_FONT,
  fontSize: `${fontPx}px`,
  fontStyle: '900',
  color: '#0b0719',
  backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
  padding: { x: Math.max(3, Math.round(fontPx * 0.45)), y: 2 },
});

/** A world label pill (crisp at 2× resolution), centred on (x, y). */
export const addWorldPill = (
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  color: number,
  fontPx = 11
): Phaser.GameObjects.Text =>
  scene.add
    .text(x, y, text, worldPillStyle(color, fontPx))
    .setOrigin(0.5, 0.5)
    .setResolution(2);
