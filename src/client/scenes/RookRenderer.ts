import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import {
  ROOK_DOWN_TICKS,
  ROOK_H,
  ROOK_SLAM_REACH,
  ROOK_SWING_HALF,
  ROOK_SWING_REACH,
  ROOK_TILT_TICKS,
  ROOK_W,
  ROOK_WINDUP_TICKS,
  rookBlock,
  rookRingAt,
  type RookState,
} from '../../shared/rooks';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Bit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
  size: number;
};

/** The rook atlas (cut from `art-source/flow-2k/sprites/iron-rook-sheet-2k.jpg`). */
const ATLAS_KEY = 'iron-rook-atlas';
const ATLAS_URL = 'assets/sprites/iron-rook-atlas.png';
const CELL_W = 250;
const CELL_H = 215;
/** Feet sit 8 px above a cell's bottom; the standing figure is 177 px tall. */
const CELL_FEET = 207;
const FIGURE_PX = 177;
/** The lying figure is 241 px long in its cell. */
const LYING_PX = 241;
/** On-screen height of a standing rook (its body is 80; the helm's crenels top it). */
const DRAW_H = 86;
/** On-screen length of a lying rook (its block is 80). */
const DRAW_LYING = 88;

/** Frames in the atlas. */
const F = {
  walk: 0,
  windup: 8,
  slam: 11,
  shield: 15,
  lean: 17,
  stun: 18,
  swing: 20,
  lying: 22,
  rise: 23,
  dormant: 25,
} as const;

const IRON_DARK = 0x1c1828;
const IRON = 0x3b3550;
const IRON_LIGHT = 0x77708f;
const BRASS = 0xe3b85a;
const EMBER = 0xff7a2f;
const RED = 0xff3048;
const AMBER = 0xffbe0b;
const DUST = 0xb9b0c8;
const CRACK = 0x2a2233;

/**
 * Iron rooks (`shared/rooks.ts`): the sprite (walk, mace raised and slam,
 * overhead swing, leaning against a chain, stunned, toppled and getting up,
 * the dormant pose), its brass back ring, the glowing mace and its red reach
 * through the 0.75 s tell, a tilt ring while it's pulled over, dust where
 * it falls, a draining ring and two weight pips while it lies, and a crack
 * painted across the middle of each two-body plate (where a toppled rook's
 * centre must land). Code-drawn until the atlas loads. Presentation only:
 * the engine owns every rule.
 */
export class RookRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly imgs = new Map<string, Phaser.GameObjects.Image>();
  private readonly riseAt = new Map<string, number>();
  /** Each rook's last blow: the overhead swing or the slam in front. */
  private readonly lastBlow = new Map<string, 'front' | 'over'>();
  private bits: Bit[] = [];
  private clock = 0;
  private ready = false;

  /** Whether a chamber has rooks to draw. */
  public static wanted(level: LevelDef): boolean {
    return (level.rooks?.length ?? 0) > 0;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(12.4);
    this.front = scene.add.graphics().setDepth(21.5);
    if (scene.textures.exists(ATLAS_KEY)) {
      this.ready = true;
    } else {
      scene.load.spritesheet(ATLAS_KEY, ATLAS_URL, {
        frameWidth: CELL_W,
        frameHeight: CELL_H,
      });
      scene.load.once(`filecomplete-spritesheet-${ATLAS_KEY}`, () => {
        this.ready = true;
      });
      scene.load.start();
    }
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id] = ev.split(':');
    const r = sim.rooks?.find((k) => k.id === id);
    if (!r) return;
    switch (kind) {
      case 'rook-windup':
        soundManager.playHoundGrowl();
        break;
      case 'rook-slam':
      case 'rook-swing': {
        soundManager.playDrawbridgeSlam();
        const fx = r.x + (r.facing * (ROOK_W / 2 + ROOK_SLAM_REACH)) / 2;
        const over = kind === 'rook-swing';
        this.lastBlow.set(r.id, over ? 'over' : 'front');
        this.burst(
          over ? r.x : fx,
          over ? r.y - ROOK_H - 30 : r.y - 4,
          12,
          EMBER,
          160
        );
        break;
      }
      case 'rook-topple':
      case 'rook-retopple': {
        soundManager.playDrawbridgeSlam();
        const b = rookBlock(r);
        if (b) {
          for (let i = 0; i < 5; i += 1) {
            this.burst(b.x + (b.w * (i + 0.5)) / 5, r.y - 2, 5, DUST, 90);
          }
        }
        break;
      }
      case 'rook-rise':
        soundManager.playClockTick();
        this.riseAt.set(r.id, sim.tick);
        break;
      case 'rook-stunned':
        soundManager.playStunHit();
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    const f = this.front;
    g.clear();
    f.clear();
    this.drawPlateCracks(g, view);
    for (const r of sim.rooks ?? []) {
      const near =
        r.x > view.x - 160 &&
        r.x < view.x + view.width + 160 &&
        r.y > view.y - 40 &&
        r.y - ROOK_H < view.y + view.height + 40;
      const img = this.imgs.get(r.id);
      if (!near) {
        img?.setVisible(false);
        continue;
      }
      this.drawTell(g, f, sim, r);
      if (this.ready) this.drawSprite(sim, r);
      else this.drawFallback(f, r);
      this.drawRing(f, sim, r);
      this.drawStatus(f, r);
    }
    this.drawBits(f, dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
    for (const img of this.imgs.values()) img.destroy();
    this.imgs.clear();
  }

  /** A painted crack across the middle of each two-body plate. */
  private drawPlateCracks(
    g: Phaser.GameObjects.Graphics,
    view: ViewRect
  ): void {
    for (const sw of this.level.switches) {
      if ((sw.weight ?? 1) < 2) continue;
      const cx = sw.x + sw.width / 2;
      if (cx < view.x - 60 || cx > view.x + view.width + 60) continue;
      g.lineStyle(2, CRACK, 0.85);
      g.beginPath();
      g.moveTo(cx - 3, sw.y - 7);
      g.lineTo(cx + 2, sw.y - 4);
      g.lineTo(cx - 2, sw.y - 1);
      g.lineTo(cx + 3, sw.y + 3);
      g.strokePath();
    }
  }

  /** Which atlas frame shows a rook's state this tick. */
  private frameOf(sim: SimulationState, r: RookState): number {
    const t = sim.tick;
    if (r.mode === 'down') return F.lying;
    const risen = this.riseAt.get(r.id);
    if (risen !== undefined && t - risen < 14) {
      return t - risen < 7 ? F.rise + 1 : F.rise;
    }
    if (r.stunTicks > 0) return F.stun + (Math.floor(t / 10) % 2);
    if (r.tilt > 0 || r.parked) return F.lean;
    if (r.mode === 'windup') {
      const k = 1 - r.ticks / ROOK_WINDUP_TICKS;
      if (r.attack === 'over') return F.swing + (k < 0.5 ? 0 : 1);
      return F.windup + Math.min(2, Math.floor(k * 3));
    }
    if (r.mode === 'rest') {
      const since = t - r.struckTick;
      if (since < 12) return F.slam + Math.min(3, Math.floor(since / 3));
      return F.slam + 3;
    }
    const def = (this.level.rooks ?? []).find((d) => d.id === r.id);
    if (def?.dormant) return F.dormant;
    // One walk frame per 6 px of its march.
    return F.walk + (Math.floor(Math.abs(r.x) / 6) % 8);
  }

  private drawSprite(sim: SimulationState, r: RookState): void {
    let img = this.imgs.get(r.id);
    if (!img) {
      img = this.scene.add
        .image(r.x, r.y, ATLAS_KEY, 0)
        .setOrigin(0.5, CELL_FEET / CELL_H)
        .setDepth(17.5);
      this.imgs.set(r.id, img);
    }
    img.setVisible(true);
    const frame = this.frameOf(sim, r);
    img.setFrame(frame);
    const block = rookBlock(r);
    if (block) {
      img.setScale(DRAW_LYING / LYING_PX);
      img.setPosition(block.x + block.w / 2, r.y + 2);
      // It fell on its back, toward the pull: head behind it.
      img.setFlipX(r.facing > 0);
      img.setRotation(0);
      return;
    }
    img.setScale(DRAW_H / FIGURE_PX);
    img.setFlipX(r.facing < 0);
    img.setPosition(r.x, r.y + 1);
    // Pulled over, it leans back toward the chains.
    const lean = (r.tilt / ROOK_TILT_TICKS) * 0.45;
    img.setRotation(-r.facing * lean);
  }

  /** A plain iron tower until the atlas is in. */
  private drawFallback(f: Phaser.GameObjects.Graphics, r: RookState): void {
    const block = rookBlock(r);
    if (block) {
      f.fillStyle(IRON_DARK, 1);
      f.fillRect(block.x, block.y, block.w, block.h);
      f.fillStyle(IRON, 1);
      f.fillRect(block.x + 3, block.y + 3, block.w - 6, block.h - 8);
      return;
    }
    const x = r.x - ROOK_W / 2;
    const top = r.y - ROOK_H;
    f.fillStyle(IRON_DARK, 1);
    f.fillRect(x, top + 8, ROOK_W, ROOK_H - 8);
    for (let i = 0; i < 3; i += 1) f.fillRect(x + i * 18, top, 12, 10);
    f.fillStyle(IRON, 1);
    f.fillRect(x + 4, top + 12, ROOK_W - 8, ROOK_H - 16);
    // The tower shield on its front.
    const sx = r.facing > 0 ? x + ROOK_W - 14 : x + 2;
    f.fillStyle(IRON_LIGHT, 1);
    f.fillRect(sx, top + 22, 12, 44);
  }

  /** Its brass back ring (bright while a hook could bite it). */
  private drawRing(
    f: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    r: RookState
  ): void {
    const p = rookRingAt(sim, r);
    f.lineStyle(3, BRASS, 1);
    f.strokeCircle(p.x, p.y, 5);
    f.fillStyle(0xfff1c9, 0.6);
    f.fillCircle(p.x - 1, p.y - 2, 1.5);
  }

  /** The mace's glow and its reach in red, brightening through the tell. */
  private drawTell(
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    r: RookState
  ): void {
    const since = sim.tick - r.struckTick;
    if (r.mode !== 'windup' && !(r.mode === 'rest' && since < 10)) return;
    const over =
      r.mode === 'windup'
        ? r.attack === 'over'
        : this.lastBlow.get(r.id) === 'over';
    const k = r.mode === 'windup' ? 1 - r.ticks / ROOK_WINDUP_TICKS : 1;
    const zone = over
      ? {
          x: r.x - ROOK_SWING_HALF,
          y: r.y - ROOK_H - ROOK_SWING_REACH,
          w: ROOK_SWING_HALF * 2,
          h: ROOK_SWING_REACH,
        }
      : {
          x:
            r.facing > 0
              ? r.x + ROOK_W / 2
              : r.x - ROOK_W / 2 - ROOK_SLAM_REACH,
          y: r.y - ROOK_H,
          w: ROOK_SLAM_REACH,
          h: ROOK_H,
        };
    const flash = r.mode === 'rest';
    g.fillStyle(flash ? EMBER : RED, flash ? 0.35 : 0.06 + 0.22 * k);
    g.fillRect(zone.x, zone.y, zone.w, zone.h);
    g.lineStyle(2, RED, 0.25 + 0.5 * k);
    g.strokeRect(zone.x, zone.y, zone.w, zone.h);
    if (r.mode !== 'windup') return;
    // The mace head, raised behind its helm, glows hotter.
    const mx = r.x - r.facing * (over ? 6 : 26);
    const my = r.y - ROOK_H - (over ? 18 : 6);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 18);
    f.fillStyle(EMBER, 0.25 + 0.3 * k);
    f.fillCircle(mx, my, 10 + 6 * k + 2 * pulse);
    f.fillStyle(AMBER, 0.5 + 0.4 * k);
    f.fillCircle(mx, my, 4 + 3 * k);
  }

  /** The tilt ring while it's pulled over; the down ring and pips while it lies. */
  private drawStatus(f: Phaser.GameObjects.Graphics, r: RookState): void {
    if (r.tilt > 0 && r.mode !== 'down') {
      const k = r.tilt / ROOK_TILT_TICKS;
      const cx = r.x;
      const cy = r.y - ROOK_H - 16;
      f.lineStyle(3, AMBER, 0.9);
      f.beginPath();
      f.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      f.strokePath();
    }
    const b = rookBlock(r);
    if (!b) return;
    const def = (this.level.rooks ?? []).find((d) => d.id === r.id);
    const total = def?.downTicks ?? ROOK_DOWN_TICKS;
    const k = Math.max(0, r.ticks) / total;
    const cx = b.x + b.w / 2;
    const cy = b.y - 14;
    f.lineStyle(3, IRON_LIGHT, 0.35);
    f.strokeCircle(cx, cy, 8);
    f.lineStyle(3, k < 0.2 ? RED : BRASS, 0.9);
    f.beginPath();
    f.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    f.strokePath();
    // Two bodies' weight.
    f.fillStyle(AMBER, 0.95);
    f.fillCircle(cx - 6, b.y + b.h - 6, 2.5);
    f.fillCircle(cx + 6, b.y + b.h - 6, 2.5);
  }

  private burst(
    x: number,
    y: number,
    n: number,
    color: number,
    speed: number
  ): void {
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.3,
        age: 0,
        life: 0.35 + Math.random() * 0.25,
        color,
        size: 1.5 + Math.random() * 2,
      });
    }
  }

  private drawBits(f: Phaser.GameObjects.Graphics, dtSec: number): void {
    const kept: Bit[] = [];
    for (const b of this.bits) {
      b.age += dtSec;
      if (b.age >= b.life) continue;
      b.x += b.vx * dtSec;
      b.y += b.vy * dtSec;
      b.vy += 600 * dtSec;
      f.fillStyle(b.color, 1 - b.age / b.life);
      f.fillCircle(b.x, b.y, b.size);
      kept.push(b);
    }
    this.bits = kept;
  }
}
