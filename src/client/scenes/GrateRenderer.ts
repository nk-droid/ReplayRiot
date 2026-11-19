import * as Phaser from 'phaser';
import { isGrate } from '../../shared/grates';
import type { LevelDef, PlatformDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';

const IRON_DARK = 0x1c1a24;
const IRON = 0x3a3646;
const IRON_LIGHT = 0x6e6880;
const GILT = 0xc9a24a;
const ARROW = 0x9fe8ff;
const SPARK = 0xffe9a8;

/** A clang where a head hit the bars. */
type Spark = { x: number; y: number; age: number };

const SPARK_LIFE = 0.25;

/**
 * One-way grates (`shared/grates.ts`), code-drawn: an iron frame with
 * gilt corner caps over a row of vertical bars, open between them, and
 * small pulsing chevrons over it pointing down (the only way through). A head
 * that bumps the underside throws a few sparks. Presentation only.
 */
export class GrateRenderer {
  private readonly bars: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly grates: PlatformDef[];
  private sparks: Spark[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return level.platforms.some(isGrate);
  }

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.grates = level.platforms.filter(isGrate);
    this.bars = scene.add.graphics().setDepth(10);
    this.fx = scene.add.graphics().setDepth(21);
    for (const g of this.grates) this.drawGrate(g);
  }

  private drawGrate(p: PlatformDef): void {
    const g = this.bars;
    const h = Math.max(p.height, 10);
    // A shadow of the shaft under it.
    g.fillStyle(0x000000, 0.28);
    g.fillRect(p.x, p.y + h, p.width, 18);
    // Side rails and the cross straps.
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(p.x, p.y, 6, h);
    g.fillRect(p.x + p.width - 6, p.y, 6, h);
    g.fillStyle(IRON, 1);
    g.fillRect(p.x, p.y, p.width, 3);
    g.fillRect(p.x, p.y + h - 3, p.width, 3);
    // Bars every 10 px, light on the left edge.
    for (let x = p.x + 9; x < p.x + p.width - 8; x += 10) {
      g.fillStyle(IRON, 1);
      g.fillRect(x, p.y + 1, 4, h - 2);
      g.fillStyle(IRON_LIGHT, 0.8);
      g.fillRect(x, p.y + 1, 1, h - 2);
    }
    // Gilt caps on the corners.
    g.fillStyle(GILT, 1);
    g.fillRect(p.x - 1, p.y - 2, 8, 4);
    g.fillRect(p.x + p.width - 7, p.y - 2, 8, 4);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, who, id] = ev.split(':');
    if (kind !== 'grate-bump') return;
    const p = this.grates.find((gr) => gr.id === id);
    if (!p) return;
    const i = Number(who);
    const a = i < 0 ? sim.player : sim.ghosts[i];
    this.sparks.push({
      x: a ? a.x + 14 : p.x + p.width / 2,
      y: p.y + Math.max(p.height, 10),
      age: 0,
    });
  }

  public update(dtSec: number): void {
    this.clock += dtSec;
    const fx = this.fx;
    fx.clear();
    // Down chevrons over each grate, pulsing: the only way through.
    const pulse = 0.35 + 0.25 * Math.sin(this.clock * 4);
    for (const p of this.grates) {
      const cx = p.x + p.width / 2;
      const top = p.y - 30;
      for (let k = 0; k < 2; k += 1) {
        const y = top + k * 9 + ((this.clock * 10) % 9);
        fx.lineStyle(3, ARROW, pulse * (1 - k * 0.35));
        fx.beginPath();
        fx.moveTo(cx - 9, y);
        fx.lineTo(cx, y + 7);
        fx.lineTo(cx + 9, y);
        fx.strokePath();
      }
    }
    // Clang sparks.
    this.sparks = this.sparks.filter((s) => s.age < SPARK_LIFE);
    for (const s of this.sparks) {
      s.age += dtSec;
      const t = s.age / SPARK_LIFE;
      fx.fillStyle(SPARK, 1 - t);
      for (let k = 0; k < 6; k += 1) {
        const a = Math.PI * (0.15 + (0.7 * k) / 5);
        const r = 6 + 20 * t;
        fx.fillCircle(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 2);
      }
    }
  }

  public destroy(): void {
    this.bars.destroy();
    this.fx.destroy();
    this.sparks = [];
  }
}
