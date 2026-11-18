import * as Phaser from 'phaser';
import { boulderMoving, type BoulderState } from '../../shared/boulders';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const STONE_DARK = 0x3a4150;
const STONE = 0x6b7486;
const STONE_LIGHT = 0x9aa4b6;
const BAND = 0x2b2f3a;
const RUNE = 0x7fe9ff;
const FROST = 0xe8f6ff;
const SHADOW = 0x05070c;

/** A puff of snow-dust or grit. */
type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  r: number;
  color: number;
};

/**
 * Rolling boulders (`shared/boulders.ts`), code-drawn: a rune-banded stone
 * that turns as it rolls (its runes glow cyan once it's loose), a shadow on
 * the floor 40 px ahead of it while it rolls (the doc's lead-shadow), a
 * chalk arrow of its way while it waits on its shelf, frost dust on release,
 * landing and stopping, and grit where it crushes a crate. Presentation
 * only: the engine owns every rule.
 */
export class BoulderRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private puffs: Puff[] = [];
  private clock = 0;
  private seed = 1;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.boulders?.length ?? 0) > 0;
  }

  constructor(scene: Phaser.Scene, _level: LevelDef) {
    this.back = scene.add.graphics().setDepth(9.6);
    this.g = scene.add.graphics().setDepth(10.7);
    this.fx = scene.add.graphics().setDepth(21);
  }

  /** A cheap repeatable jitter for dust (presentation only). */
  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private dust(
    x: number,
    y: number,
    n: number,
    spread: number,
    color = FROST
  ): void {
    for (let i = 0; i < n; i += 1) {
      this.puffs.push({
        x: x + (this.rand() - 0.5) * spread,
        y: y - this.rand() * 8,
        vx: (this.rand() - 0.5) * 120,
        vy: -30 - this.rand() * 60,
        age: 0,
        life: 0.5 + this.rand() * 0.4,
        r: 4 + this.rand() * 6,
        color,
      });
    }
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a] = ev.split(':');
    const b = sim.boulders?.find((k) => k.id === a);
    switch (kind) {
      case 'boulder-released':
        soundManager.playCrumbleFall();
        if (b) this.dust(b.x + b.size / 2, b.y + b.size, 10, b.size);
        break;
      case 'boulder-landed':
        soundManager.playDrawbridgeSlam();
        if (b) this.dust(b.x + b.size / 2, b.y + b.size, 14, b.size);
        break;
      case 'boulder-stopped':
        soundManager.playDrawbridgeSlam();
        if (b) {
          const face = b.dir > 0 ? b.x + b.size : b.x;
          this.dust(face, b.y + b.size, 12, 24);
        }
        break;
      case 'boulder-crushed-crate':
        soundManager.playCrumbleFall();
        if (b) {
          const face = b.dir > 0 ? b.x + b.size : b.x;
          this.dust(face, b.y + b.size, 12, 30, 0x9c7a4c);
        }
        break;
      case 'clone-crushed':
        soundManager.playCloneShatter();
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.g.clear();
    this.fx.clear();
    for (const b of sim.boulders ?? []) {
      if (
        b.x + b.size < view.x - 60 ||
        b.x > view.x + view.width + 60 ||
        b.y > view.y + view.height + 60
      ) {
        continue;
      }
      this.drawShadow(b);
      this.drawBoulder(b);
    }
    // Dust drifts and fades.
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    for (const p of this.puffs) {
      p.age += dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 40 * dtSec;
      const t = p.age / p.life;
      this.fx.fillStyle(p.color, 0.55 * (1 - t));
      this.fx.fillCircle(p.x, p.y, p.r * (1 + t));
    }
  }

  /** While it rolls, its shadow leads it by 40 px; resting, a chalk arrow. */
  private drawShadow(b: BoulderState): void {
    const floor = b.y + b.size;
    if (b.mode === 'rolling') {
      const lead = b.dir > 0 ? b.x + b.size + 40 : b.x - 40;
      this.back.fillStyle(SHADOW, 0.35);
      this.back.fillEllipse(lead, floor - 2, 70, 12);
      this.back.fillStyle(SHADOW, 0.25);
      this.back.fillEllipse(b.x + b.size / 2, floor - 2, b.size * 0.9, 10);
      return;
    }
    if (b.mode === 'rest') {
      // A chalk arrow on the shelf: the way it will roll.
      const cx = b.x + b.size / 2 + b.dir * (b.size / 2 + 14);
      const y = floor - 10;
      this.back.lineStyle(2, 0xf2efe6, 0.55);
      this.back.lineBetween(cx - b.dir * 10, y, cx + b.dir * 8, y);
      this.back.lineBetween(cx + b.dir * 8, y, cx + b.dir * 2, y - 5);
      this.back.lineBetween(cx + b.dir * 8, y, cx + b.dir * 2, y + 5);
    }
  }

  private drawBoulder(b: BoulderState): void {
    const g = this.g;
    const r = b.size / 2;
    const cx = b.x + r;
    const cy = b.y + r;
    const turn = (b.rolled / r) * b.dir;
    const loose = b.mode !== 'rest';
    const live = boulderMoving(b);
    // Body: a dark rim, the stone, a frosted highlight.
    g.fillStyle(STONE_DARK, 1);
    g.fillCircle(cx, cy, r);
    g.fillStyle(STONE, 1);
    g.fillCircle(cx - 2, cy - 2, r - 4);
    g.fillStyle(STONE_LIGHT, 0.55);
    g.fillCircle(cx - r * 0.35, cy - r * 0.35, r * 0.38);
    // Two iron bands crossing at right angles, turning with it.
    g.lineStyle(7, BAND, 1);
    for (const k of [0, Math.PI / 2]) {
      const a = turn + k;
      const dx = Math.cos(a) * (r - 3);
      const dy = Math.sin(a) * (r - 3);
      g.lineBetween(cx - dx, cy - dy, cx + dx, cy + dy);
    }
    // Runes on the bands: dull at rest, cyan once it's loose.
    const glow = loose ? (live ? 0.95 : 0.6) : 0.3;
    g.fillStyle(RUNE, glow);
    for (let i = 0; i < 4; i += 1) {
      const a = turn + (i * Math.PI) / 2 + Math.PI / 4;
      const px = cx + Math.cos(a) * r * 0.62;
      const py = cy + Math.sin(a) * r * 0.62;
      g.fillRect(px - 3, py - 3, 6, 6);
    }
    g.fillStyle(RUNE, glow);
    g.fillCircle(cx, cy, 5);
    // Frost on its crown.
    g.fillStyle(FROST, 0.35);
    g.fillEllipse(cx - 4, cy - r + 7, r * 0.9, 8);
    if (live) {
      // A faint motion smear behind it.
      g.fillStyle(STONE_LIGHT, 0.12);
      g.fillCircle(cx - b.dir * 10, cy, r - 2);
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
    this.puffs = [];
  }
}
