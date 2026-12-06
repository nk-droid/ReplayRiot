import type * as Phaser from 'phaser';

/**
 * Where a texture's end-caps end, as fractions of its frame width: the
 * left cap is `[0, left)`, the right cap `[1 - right, 1)`, and the middle
 * between them is what repeats.
 */
export type StripCuts = { left: number; right: number };

/**
 * Art laid along a horizontal strip at one fixed scale (its height decides
 * it), never stretched to the strip's width: the left and right end-caps at
 * its ends and the middle repeated between them, the last repeat cropped. A
 * strip narrower than its two caps shows the outer half-width of each.
 * Presentation only.
 */
export class TiledStrip {
  public readonly parts: Phaser.GameObjects.Image[] = [];
  private key: string;
  private height: number;
  private dx = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    key: string,
    private readonly cuts: StripCuts,
    /** The strip's left edge and width (world px). */
    private readonly x: number,
    private readonly width: number,
    /** Where its anchor row sits (world px), and which row that is (0–1). */
    private readonly y: number,
    height: number,
    private readonly originY: number,
    private readonly depth: number,
    private readonly flipY = false
  ) {
    this.key = key;
    this.height = height;
    this.layout();
  }

  /** Swaps the art (frames may differ in size): lays the strip out again. */
  public setTexture(key: string): this {
    if (key === this.key) return this;
    this.key = key;
    this.layout();
    return this;
  }

  /** A new display height (the caps keep their width; only y scales). */
  public setDisplayHeight(height: number): this {
    if (height === this.height) return this;
    this.height = height;
    const sy = height / this.frameHeight();
    for (const p of this.parts) p.setScale(p.scaleX, sy);
    return this;
  }

  /** Nudges the whole strip sideways (a shake), from where it was laid. */
  public setOffsetX(dx: number): this {
    const d = dx - this.dx;
    this.dx = dx;
    if (d !== 0) for (const p of this.parts) p.x += d;
    return this;
  }

  public setVisible(v: boolean): this {
    for (const p of this.parts) p.setVisible(v);
    return this;
  }

  public setAlpha(a: number): this {
    for (const p of this.parts) p.setAlpha(a);
    return this;
  }

  public setTint(c: number): this {
    for (const p of this.parts) p.setTint(c);
    return this;
  }

  public clearTint(): this {
    for (const p of this.parts) p.clearTint();
    return this;
  }

  public destroy(): void {
    for (const p of this.parts) p.destroy();
    this.parts.length = 0;
  }

  private frameHeight(): number {
    if (!this.scene.textures.exists(this.key)) return 1;
    return Math.max(1, this.scene.textures.getFrame(this.key).realHeight);
  }

  private layout(): void {
    const keep = this.parts[0];
    const visible = keep?.visible ?? true;
    const alpha = keep?.alpha ?? 1;
    const tint = keep?.isTinted ? keep.tintTopLeft : null;
    this.destroy();
    // No art (yet): nothing to lay out.
    if (!this.scene.textures.exists(this.key)) return;
    const frame = this.scene.textures.getFrame(this.key);
    const fw = Math.max(1, frame.realWidth);
    const s = this.height / this.frameHeight();
    const capL = Math.round(fw * this.cuts.left);
    const capR = Math.round(fw * this.cuts.right);
    const mid = Math.max(1, fw - capL - capR);
    const add = (srcX: number, srcW: number, atX: number): void => {
      if (srcW <= 0) return;
      const img = this.scene.add
        .image(atX - srcX * s + this.dx, this.y, this.key)
        .setOrigin(0, this.originY)
        .setScale(s)
        .setFlipY(this.flipY)
        .setDepth(this.depth)
        .setCrop(srcX, 0, srcW, frame.realHeight);
      this.parts.push(img);
    };
    const w = this.width;
    if (w <= (capL + capR) * s) {
      // Too narrow for both caps: the outer half of each, meeting midway.
      const half = w / 2 / s;
      add(0, Math.min(capL, half), this.x);
      const r = Math.min(capR, half);
      add(fw - r, r, this.x + w - r * s);
    } else {
      add(0, capL, this.x);
      let at = this.x + capL * s;
      const end = this.x + w - capR * s;
      while (end - at > 0.5) {
        const srcW = Math.min(mid, (end - at) / s);
        add(capL, srcW, at);
        at += srcW * s;
      }
      add(fw - capR, capR, end);
    }
    this.setVisible(visible).setAlpha(alpha);
    if (tint !== null) this.setTint(tint);
  }
}
