import * as Phaser from 'phaser';
import {
  ANCHOR_TICKS,
  levelUsesAnchors,
  liveAnchorRings,
  type AnchorRing,
} from '../../shared/anchorArrow';
import type { LevelDef, PlatformDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Falling = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  age: number;
};
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};
type Flash = { x: number; y: number; age: number; white?: boolean };

const BRASS = 0xe3b85a;
const BRASS_LIGHT = 0xffe2a0;
const BRASS_DARK = 0x8a6a2a;
const RUST = 0xb0502a;
const SHAFT = 0x6b4a2a;
const WOOD = 0x7a5432;
const WOOD_DARK = 0x4a3020;
const WOOD_LIGHT = 0xa8794a;
const STEEL = 0x8fa3b8;
const STEEL_DARK = 0x3e4a5a;
const SPARK = 0xdfe6f0;
const CRYSTAL_DEEP = 0x2a2350;
const CRYSTAL = 0x6d5fb8;
const CRYSTAL_MID = 0x8fb6e8;
const CRYSTAL_LIGHT = 0xd6ccff;
const SMOOTH = 0xffffff;

/** Whether a chamber needs this renderer: it hands out anchors, or has wood, metal or crystal to show. */
export const levelShowsAnchors = (level: LevelDef): boolean =>
  levelUsesAnchors(level) ||
  level.platforms.some(
    (p) =>
      p.material === 'wood' ||
      p.material === 'metal' ||
      p.material === 'crystal'
  );

/**
 * Anchor Arrows on screen (`shared/anchorArrow.ts`):
 * - wooden platforms as planked timber (where an anchor bites), metal
 *   ones as riveted steel and crystal ones as faceted geode crystal (where
 *   it snaps, and a hook clanks off with a white spark); stone looks as
 *   before;
 * - Anchor Arrows in flight: a dark shaft with a folded brass hook-head and
 *   a brass glint trail;
 * - embedded anchors: the shaft standing out of the wood, a brass ring at
 *   the bite and a collar arc that drains over its 6 s, going rust-red in
 *   the last 2 s and blinking in the last one;
 * - the thunk where one bites, a spark burst where metal or glass snaps
 *   one, and the shaft dropping away when it rusts through or its wood goes.
 * Presentation only: every rule is in the engine.
 */
export class AnchorRenderer {
  private readonly planks: Phaser.GameObjects.Graphics;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private clock = 0;
  private known = new Map<string, AnchorRing>();
  private falling: Falling[] = [];
  private sparks: Spark[] = [];
  private flashes: Flash[] = [];
  private trails = new Map<number, Array<{ x: number; y: number }>>();

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.planks = scene.add.graphics().setDepth(10.5);
    this.back = scene.add.graphics().setDepth(12.4);
    this.front = scene.add.graphics().setDepth(17.2);
    for (const p of level.platforms) {
      if (p.material === 'wood') this.drawTimber(p);
      else if (p.material === 'metal') this.drawSteel(p);
      else if (p.material === 'crystal') this.drawCrystal(p);
    }
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, , x, y] = ev.split(':');
    if (kind === 'anchor-embedded') {
      const r = liveAnchorRings(sim).find((ring) => ring.id === a);
      const px = r?.x ?? Number(x);
      const py = r?.y ?? Number(y);
      this.flashes.push({ x: px, y: py, age: 0 });
      this.burst(px, py, BRASS_LIGHT, 8, 90);
      soundManager.playArrowStick();
    } else if (kind === 'anchor-snapped') {
      // anchor-snapped:<owner>:<x>:<y>
      const [, , sx, sy] = ev.split(':');
      this.burst(Number(sx), Number(sy), SPARK, 10, 140);
    } else if (kind === 'chain-smooth') {
      // chain-smooth:<owner>:<x>:<y>: the hook skids off crystal.
      const [, , sx, sy] = ev.split(':');
      this.flashes.push({ x: Number(sx), y: Number(sy), age: 0, white: true });
      this.burst(Number(sx), Number(sy), SMOOTH, 12, 170);
    } else if (kind === 'anchor-rusted' || kind === 'anchor-fell') {
      const r = a ? this.known.get(a) : undefined;
      if (!r) return;
      this.known.delete(r.id);
      this.falling.push({
        x: r.x - r.dx * 14,
        y: r.y - r.dy * 14,
        vx: -r.dx * 40,
        vy: -20,
        angle: Math.atan2(r.dy, r.dx),
        spin: r.dx >= 0 ? 4 : -4,
        age: 0,
      });
      this.burst(r.x, r.y, RUST, 6, 50);
      soundManager.playRopeSnap();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.front.clear();
    const live = liveAnchorRings(sim);
    this.known = new Map(live.map((r) => [r.id, { ...r }]));
    for (const r of live) {
      if (
        r.x < view.x - 60 ||
        r.x > view.x + view.width + 60 ||
        r.y < view.y - 60 ||
        r.y > view.y + view.height + 60
      ) {
        continue;
      }
      this.drawEmbedded(r);
    }
    this.drawArrows(sim);
    this.drawFalling(dtSec);
    this.drawFlashes(dtSec);
    this.drawSparks(dtSec);
  }

  public destroy(): void {
    this.planks.destroy();
    this.back.destroy();
    this.front.destroy();
  }

  /** Planked timber with grain and two iron straps. */
  private drawTimber(p: PlatformDef): void {
    const g = this.planks;
    g.fillStyle(WOOD, 1);
    g.fillRect(p.x, p.y, p.width, p.height);
    const horizontal = p.width >= p.height;
    const along = horizontal ? p.width : p.height;
    const across = horizontal ? p.height : p.width;
    // Planks along the long side, a seam every ~10 px across.
    const seams = Math.max(1, Math.round(across / 10));
    g.lineStyle(1, WOOD_DARK, 0.9);
    for (let i = 1; i < seams; i += 1) {
      const t = (across * i) / seams;
      if (horizontal) g.lineBetween(p.x, p.y + t, p.x + p.width, p.y + t);
      else g.lineBetween(p.x + t, p.y, p.x + t, p.y + p.height);
    }
    // Grain: short light strokes, staggered.
    g.lineStyle(1, WOOD_LIGHT, 0.45);
    for (let s = 0; s < seams; s += 1) {
      for (let u = 6 + ((s * 13) % 17); u < along - 6; u += 23) {
        const v = (across * (s + 0.5)) / seams;
        if (horizontal) g.lineBetween(p.x + u, p.y + v, p.x + u + 9, p.y + v);
        else g.lineBetween(p.x + v, p.y + u, p.x + v, p.y + u + 9);
      }
    }
    // Iron straps near each end.
    g.fillStyle(STEEL_DARK, 0.85);
    for (const f of [0.12, 0.88]) {
      if (horizontal) g.fillRect(p.x + p.width * f - 3, p.y, 6, p.height);
      else g.fillRect(p.x, p.y + p.height * f - 3, p.width, 6);
    }
    g.lineStyle(2, WOOD_DARK, 1);
    g.strokeRect(p.x, p.y, p.width, p.height);
  }

  /**
   * Iron trim on a metal platform (anchors snap on it). The platform keeps
   * its painted stone, tinted iron by Game.ts; this adds an iron band under
   * its top edge with a row of rivets, and rivets down the sides of a tall
   * block, so it reads as iron without hiding the art.
   */
  private drawSteel(p: PlatformDef): void {
    const g = this.planks;
    const bandY = p.y + Math.min(8, Math.max(3, p.height * 0.3));
    g.fillStyle(STEEL_DARK, 0.55);
    g.fillRect(p.x + 3, bandY - 1.5, p.width - 6, 3);
    for (let x = p.x + 9; x < p.x + p.width - 6; x += 22) {
      g.fillStyle(STEEL_DARK, 0.8);
      g.fillCircle(x, bandY, 2.2);
      g.fillStyle(STEEL, 0.95);
      g.fillCircle(x - 0.5, bandY - 0.5, 1.2);
    }
    if (p.height > 60) {
      for (let y = bandY + 28; y < p.y + p.height - 10; y += 28) {
        for (const x of [p.x + 7, p.x + p.width - 7]) {
          g.fillStyle(STEEL_DARK, 0.8);
          g.fillCircle(x, y, 2.2);
          g.fillStyle(STEEL, 0.95);
          g.fillCircle(x - 0.5, y - 0.5, 1.2);
        }
      }
    }
  }

  /**
   * Smooth geode crystal (anchors snap, hooks skid off): a deep violet body
   * cut into slanted facets along its long side, a pale sheen along the
   * top and a few fixed glints.
   */
  private drawCrystal(p: PlatformDef): void {
    const g = this.planks;
    g.fillStyle(CRYSTAL_DEEP, 1);
    g.fillRect(p.x, p.y, p.width, p.height);
    const horizontal = p.width >= p.height;
    const along = horizontal ? p.width : p.height;
    const across = horizontal ? p.height : p.width;
    const at = (u: number, v: number): { x: number; y: number } =>
      horizontal ? { x: p.x + u, y: p.y + v } : { x: p.x + v, y: p.y + u };
    const step = Math.max(16, Math.min(40, across));
    const tones = [CRYSTAL, CRYSTAL_MID, CRYSTAL_LIGHT];
    for (let u = 0, i = 0; u < along; u += step, i += 1) {
      const u1 = Math.min(along, u + step);
      const tip = u + (u1 - u) * (i % 2 === 0 ? 0.35 : 0.65);
      const a = at(u, 0);
      const b = at(u1, 0);
      const c = at(tip, across);
      g.fillStyle(tones[i % 3]!, 0.32);
      g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
      const d = at(u1, across);
      g.fillStyle(tones[(i + 1) % 3]!, 0.18);
      g.fillTriangle(b.x, b.y, d.x, d.y, c.x, c.y);
      g.lineStyle(1, CRYSTAL_LIGHT, 0.35);
      g.lineBetween(a.x, a.y, c.x, c.y);
    }
    // The sheen: smooth, nothing to catch on.
    g.fillStyle(CRYSTAL_LIGHT, 0.45);
    if (horizontal) g.fillRect(p.x + 2, p.y + 1, p.width - 4, 2);
    else g.fillRect(p.x + 1, p.y + 2, 2, p.height - 4);
    // Glints: small four-point stars every ~70 px.
    g.fillStyle(SMOOTH, 0.85);
    for (let u = 22 + ((p.x + p.y) % 31); u < along - 8; u += 71) {
      const v = across * (0.3 + ((u * 7) % 40) / 100);
      const q = at(u, v);
      g.fillTriangle(q.x - 4, q.y, q.x + 4, q.y, q.x, q.y - 1.2);
      g.fillTriangle(q.x - 4, q.y, q.x + 4, q.y, q.x, q.y + 1.2);
      g.fillTriangle(q.x, q.y - 4, q.x, q.y + 4, q.x - 1.2, q.y);
      g.fillTriangle(q.x, q.y - 4, q.x, q.y + 4, q.x + 1.2, q.y);
    }
    g.lineStyle(1.5, CRYSTAL_LIGHT, 0.6);
    g.strokeRect(p.x, p.y, p.width, p.height);
  }

  /** The shaft out of the wood, the brass ring and its draining collar. */
  private drawEmbedded(r: AnchorRing): void {
    const g = this.back;
    const left = r.ticksLeft / ANCHOR_TICKS;
    const late = r.ticksLeft < 120;
    const blink = r.ticksLeft < 60 && Math.floor(r.ticksLeft / 6) % 2 === 0;
    const alpha = blink ? 0.45 : 1;
    // The shaft stands out of the face, back along its flight.
    const tx = r.x - r.dx * 30;
    const ty = r.y - r.dy * 30;
    g.lineStyle(3, SHAFT, alpha);
    g.lineBetween(r.x - r.dx * 3, r.y - r.dy * 3, tx, ty);
    for (const side of [-1, 1]) {
      g.lineStyle(2, BRASS_LIGHT, 0.8 * alpha);
      g.lineBetween(
        tx,
        ty,
        tx - r.dx * 6 + r.dy * 5 * side,
        ty - r.dy * 6 - r.dx * 5 * side
      );
    }
    // The ring at the bite.
    const ringColor = late ? RUST : BRASS;
    g.lineStyle(3, ringColor, alpha);
    g.strokeCircle(r.x, r.y, 6);
    g.lineStyle(1, BRASS_LIGHT, 0.7 * alpha);
    g.strokeCircle(r.x - 1, r.y - 1, 4.5);
    // The collar: how much of its 6 s is left.
    g.lineStyle(2, BRASS_DARK, 0.5);
    g.strokeCircle(r.x, r.y, 11);
    g.lineStyle(2.5, late ? RUST : BRASS_LIGHT, 0.95 * alpha);
    g.beginPath();
    g.arc(r.x, r.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    g.strokePath();
  }

  /** Anchor Arrows in flight: shaft, hook-head, brass glints. */
  private drawArrows(sim: SimulationState): void {
    const live = new Set<number>();
    const g = this.front;
    for (const shot of sim.shots) {
      if (shot.kind !== 'anchor') continue;
      live.add(shot.id);
      const trail = this.trails.get(shot.id) ?? [];
      trail.push({ x: shot.x, y: shot.y });
      if (trail.length > 8) trail.shift();
      this.trails.set(shot.id, trail);
      trail.forEach((p, i) => {
        const f = (i + 1) / trail.length;
        g.fillStyle(BRASS, 0.3 * f);
        g.fillCircle(p.x, p.y, 1 + 1.5 * f);
      });
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      const ux = shot.vx / speed;
      const uy = shot.vy / speed;
      const tailX = shot.x - ux * 30;
      const tailY = shot.y - uy * 30;
      g.lineStyle(2.5, SHAFT, 1);
      g.lineBetween(tailX, tailY, shot.x - ux * 4, shot.y - uy * 4);
      for (const side of [-1, 1]) {
        g.lineStyle(2, BRASS_LIGHT, 0.9);
        g.lineBetween(
          tailX,
          tailY,
          tailX - ux * 6 + uy * 5 * side,
          tailY - uy * 6 - ux * 5 * side
        );
        // The folded hook-head: two barbs swept back.
        g.lineStyle(2.5, BRASS, 1);
        g.lineBetween(
          shot.x,
          shot.y,
          shot.x - ux * 8 + uy * 6 * side,
          shot.y - uy * 8 - ux * 6 * side
        );
      }
      g.fillStyle(BRASS_LIGHT, 1);
      g.fillCircle(shot.x - ux * 2, shot.y - uy * 2, 2.5);
    }
    for (const id of [...this.trails.keys()]) {
      if (!live.has(id)) this.trails.delete(id);
    }
  }

  private drawFalling(dtSec: number): void {
    const g = this.front;
    for (const f of this.falling) {
      f.age += dtSec;
      f.vy += 900 * dtSec;
      f.x += f.vx * dtSec;
      f.y += f.vy * dtSec;
      f.angle += f.spin * dtSec;
      const a = Math.max(0, 1 - f.age / 1.2);
      const cx = Math.cos(f.angle) * 15;
      const cy = Math.sin(f.angle) * 15;
      g.lineStyle(3, SHAFT, a);
      g.lineBetween(f.x - cx, f.y - cy, f.x + cx, f.y + cy);
      g.lineStyle(2.5, RUST, a);
      g.strokeCircle(f.x + cx, f.y + cy, 4);
    }
    this.falling = this.falling.filter((f) => f.age < 1.2);
  }

  private drawFlashes(dtSec: number): void {
    const g = this.front;
    for (const fl of this.flashes) {
      fl.age += dtSec;
      const t = fl.age / 0.35;
      const color = fl.white ? SMOOTH : BRASS_LIGHT;
      g.lineStyle(2.5 * (1 - t) + 0.5, color, 0.9 * (1 - t));
      g.strokeCircle(fl.x, fl.y, 6 + 22 * t);
    }
    this.flashes = this.flashes.filter((fl) => fl.age < 0.35);
  }

  private burst(
    x: number,
    y: number,
    color: number,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + 0.3;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed - 30,
        age: 0,
        life: 0.45,
        color,
      });
    }
  }

  private drawSparks(dtSec: number): void {
    const g = this.front;
    for (const s of this.sparks) {
      s.age += dtSec;
      s.vy += 400 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      g.fillStyle(s.color, 0.9 * (1 - s.age / s.life));
      g.fillCircle(s.x, s.y, 1.6);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
  }
}
