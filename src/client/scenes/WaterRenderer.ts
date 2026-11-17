import * as Phaser from 'phaser';
import type { LevelDef, WaterDef } from '../../shared/levels';
import { ACTOR_WIDTH, type SimulationState } from '../../shared/simulation';
import {
  actorInWater,
  waterBedY,
  waterSurfaceY,
  type CurrentDef,
} from '../../shared/water';
import { isElectricWater, waterLive } from '../../shared/electricWater';

type ViewRect = { x: number; y: number; width: number; height: number };

type Bubble = { x: number; y: number; r: number; vy: number; wob: number };

type Drop = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

// Harbor water: deep teal body, cyan surface (sunken-clock-harbor palette).
const BODY = 0x135a6e;
const DEEP = 0x0a3346;
const SURFACE = 0x9ff3ff;
const FOAM = 0xe6fdff;
const STREAK = 0xbdf6ff;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe0b45c;
const GAUGE = 0x2a2238;

/** Bubbles kept per 100 px of water width. */
const BUBBLES_PER_100PX = 1.4;

/**
 * Water volumes (`shared/water.ts`), drawn: a translucent teal body in
 * front of whatever is under it, down to the bed; a wavy surface line that
 * follows the live level (tide, sluice); bubbles rising off the bed; flow
 * streaks in currents; a brass tide gauge on tidal volumes; and splashes
 * where bodies go in. Time-sand is drawn by `LastEchoStage`, not here.
 * Presentation only: the engine owns every rule.
 */
export class WaterRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly defs: WaterDef[];
  private readonly currents: CurrentDef[];
  private bubbles = new Map<string, Bubble[]>();
  private drops: Drop[] = [];
  /** Who was in water last frame (splashes on the way in). */
  private wasIn = new Map<string, boolean>();
  private clock = 0;

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.defs = (level.water ?? []).filter((w) => w.lethal !== 'timesand');
    this.currents = level.currents ?? [];
    // The gauge behind the stone; the water in front of bodies in it.
    this.back = scene.add.graphics().setDepth(9);
    this.front = scene.add.graphics().setDepth(21);
    for (const w of this.defs) {
      const n = Math.max(2, Math.round((w.width / 100) * BUBBLES_PER_100PX));
      const list: Bubble[] = [];
      for (let i = 0; i < n; i += 1) {
        list.push(this.newBubble(w, w.y + Math.random() * w.height));
      }
      this.bubbles.set(w.id, list);
    }
  }

  public static wanted(level: LevelDef): boolean {
    return (level.water ?? []).some((w) => w.lethal !== 'timesand');
  }

  private newBubble(w: WaterDef, y: number): Bubble {
    return {
      x: w.x + 6 + Math.random() * Math.max(1, w.width - 12),
      y,
      r: 1.2 + Math.random() * 2.2,
      vy: 18 + Math.random() * 26,
      wob: Math.random() * Math.PI * 2,
    };
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const back = this.back;
    const g = this.front;
    back.clear();
    g.clear();
    for (const w of this.defs) {
      const surface = waterSurfaceY(sim, w.id) ?? w.y;
      const bed = waterBedY(w);
      if (w.x > view.x + view.width + 40 || w.x + w.width < view.x - 40) {
        continue;
      }
      if (w.tide) this.drawGauge(back, w, surface);
      if (bed - surface < 0.5) continue;
      this.drawBody(g, w, surface, bed);
      this.drawCurrents(g, w, surface, bed);
      this.drawBubbles(g, w, surface, bed, dtSec);
      this.drawSurface(g, w, surface);
      if (isElectricWater(w)) drawCharge(g, sim, w, surface, bed, this.clock);
    }
    this.splashes(sim);
    this.drawDrops(g, dtSec);
  }

  private drawBody(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number,
    bed: number
  ): void {
    const h = bed - surface;
    g.fillStyle(BODY, 0.34);
    g.fillRect(w.x, surface, w.width, h);
    // Darker toward the bed.
    const deep = Math.min(h, Math.max(0, h - 24));
    if (deep > 0) {
      g.fillStyle(DEEP, 0.22);
      g.fillRect(w.x, bed - deep, w.width, deep);
    }
    // A light band just under the surface.
    g.fillStyle(SURFACE, 0.12);
    g.fillRect(w.x, surface, w.width, Math.min(8, h));
  }

  private drawSurface(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number
  ): void {
    const t = this.clock;
    g.lineStyle(2, SURFACE, 0.85);
    g.beginPath();
    for (let x = 0; x <= w.width; x += 12) {
      const y =
        surface +
        Math.sin((w.x + x) * 0.05 + t * 2.4) * 1.4 +
        Math.sin((w.x + x) * 0.013 - t * 1.3) * 1.1;
      if (x === 0) g.moveTo(w.x, y);
      else g.lineTo(w.x + x, y);
    }
    g.lineTo(w.x + w.width, surface);
    g.strokePath();
    // Glints riding the surface.
    g.fillStyle(FOAM, 0.55);
    for (let x = 18; x < w.width; x += 46) {
      const k = Math.sin(x * 1.7 + t * 1.9);
      if (k > 0.55) g.fillRect(w.x + x, surface - 1, 6 + k * 6, 1.5);
    }
  }

  private drawBubbles(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number,
    bed: number,
    dtSec: number
  ): void {
    const list = this.bubbles.get(w.id);
    if (!list) return;
    g.lineStyle(1, FOAM, 0.6);
    for (let i = 0; i < list.length; i += 1) {
      const b = list[i]!;
      b.y -= b.vy * dtSec;
      b.wob += dtSec * 3;
      if (b.y < surface + 3 || b.y > bed) {
        list[i] = this.newBubble(w, bed - 4 - Math.random() * 12);
        continue;
      }
      g.strokeCircle(b.x + Math.sin(b.wob) * 2, b.y, b.r);
    }
  }

  private drawCurrents(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number,
    bed: number
  ): void {
    for (const c of this.currents) {
      const x0 = Math.max(c.x, w.x);
      const x1 = Math.min(c.x + c.width, w.x + w.width);
      const y0 = Math.max(c.y, surface + 4);
      const y1 = Math.min(c.y + c.height, bed - 4);
      if (x1 - x0 < 8 || y1 - y0 < 4 || c.vx === 0) continue;
      const dir = Math.sign(c.vx);
      const speed = Math.abs(c.vx);
      // One more chevron for each 70 px/s.
      const chevrons = Math.min(3, 1 + Math.floor(speed / 70));
      const span = x1 - x0;
      const rows = Math.max(1, Math.floor((y1 - y0) / 26));
      for (let r = 0; r < rows; r += 1) {
        const y = y0 + ((r + 0.5) * (y1 - y0)) / rows;
        const shift = (this.clock * speed * 0.6 + r * 53) % 90;
        for (let s = 0; s < span; s += 90) {
          const off = dir > 0 ? s + shift : span - s - shift;
          const x = x0 + off;
          if (x < x0 + 4 || x > x1 - 4) continue;
          g.lineStyle(1.5, STREAK, 0.45);
          g.lineBetween(x - dir * 18, y, x, y);
          for (let k = 0; k < chevrons; k += 1) {
            const cx = x + dir * (4 + k * 5);
            if (cx < x0 || cx > x1) continue;
            g.lineBetween(cx - dir * 4, y - 3, cx, y);
            g.lineBetween(cx - dir * 4, y + 3, cx, y);
          }
        }
      }
    }
  }

  /** A brass gauge post at the volume's left edge: HIGH and LOW marks, a float. */
  private drawGauge(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number
  ): void {
    const tide = w.tide;
    if (!tide) return;
    const x = w.x + 8;
    const top = tide.highY - 12;
    const bottom = tide.lowY + 12;
    g.fillStyle(GAUGE, 0.85);
    g.fillRect(x - 3, top, 6, bottom - top);
    g.lineStyle(2, BRASS, 0.9);
    g.lineBetween(x - 7, tide.highY, x + 7, tide.highY);
    g.lineBetween(x - 7, tide.lowY, x + 7, tide.lowY);
    // Barnacle line at high water.
    g.fillStyle(0x6a7a6e, 0.5);
    g.fillRect(w.x, tide.highY - 2, w.width, 3);
    // The float on its post.
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillTriangle(x + 4, surface, x + 11, surface - 5, x + 11, surface + 5);
  }

  /** A burst of drops where a body's centre crosses into the water. */
  private splashes(sim: SimulationState): void {
    const bodies = [sim.player, ...sim.ghosts];
    for (let i = 0; i < bodies.length; i += 1) {
      const a = bodies[i]!;
      const key = i === 0 ? 'p' : `g${i - 1}`;
      const now = a.alive && actorInWater(sim, a) !== null;
      const was = this.wasIn.get(key) ?? now;
      this.wasIn.set(key, now);
      if (now && !was) {
        const w = actorInWater(sim, a);
        const surface = w ? (waterSurfaceY(sim, w.id) ?? a.y) : a.y;
        this.burst(
          a.x + ACTOR_WIDTH / 2,
          surface,
          Math.abs(a.vy) > 150 ? 12 : 6
        );
      }
    }
  }

  private burst(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const v = 80 + Math.random() * 110;
      this.drops.push({
        x: x + (Math.random() - 0.5) * 16,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.45 + Math.random() * 0.25,
      });
    }
  }

  private drawDrops(g: Phaser.GameObjects.Graphics, dtSec: number): void {
    const kept: Drop[] = [];
    for (const d of this.drops) {
      d.age += dtSec;
      if (d.age >= d.life) continue;
      d.vy += 600 * dtSec;
      d.x += d.vx * dtSec;
      d.y += d.vy * dtSec;
      g.fillStyle(FOAM, 0.85 * (1 - d.age / d.life));
      g.fillCircle(d.x, d.y, 1.8);
      kept.push(d);
    }
    this.drops = kept;
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
    this.bubbles.clear();
    this.drops = [];
    this.wasIn.clear();
  }
}

/**
 * Electric water (`electricWater.ts`): live, it glows and crackles cyan;
 * cut, it goes dark and still. A pure function of the clock.
 */
const drawCharge = (
  g: Phaser.GameObjects.Graphics,
  sim: SimulationState,
  w: WaterDef,
  surface: number,
  bed: number,
  clock: number
): void => {
  const h = bed - surface;
  if (!waterLive(sim, w)) {
    g.fillStyle(0x040b14, 0.34);
    g.fillRect(w.x, surface, w.width, h);
    return;
  }
  g.fillStyle(0x5ff0ff, 0.1 + 0.05 * Math.sin(clock * 9));
  g.fillRect(w.x, surface, w.width, h);
  g.lineStyle(2.5, 0x8ff8ff, 0.8);
  g.lineBetween(w.x, surface, w.x + w.width, surface);
  // Forks of current that jump every 3 frames.
  const frame = Math.floor(clock * 20);
  const rnd = (k: number): number => {
    const v = Math.sin(frame * 7.13 + w.x * 0.37 + k * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
  g.lineStyle(1.5, 0xe8fdff, 0.9);
  for (let i = 0; i < Math.max(2, Math.round(w.width / 110)); i += 1) {
    if (rnd(i * 10) < 0.3) continue;
    let x = w.x + rnd(i * 10 + 1) * w.width;
    let y = surface + rnd(i * 10 + 2) * Math.min(h, 50);
    for (let s = 0; s < 4; s += 1) {
      const nx = Math.min(
        w.x + w.width,
        Math.max(w.x, x + (rnd(i * 10 + 3 + s) - 0.5) * 34)
      );
      const ny = Math.min(
        bed,
        Math.max(surface, y + (rnd(i * 10 + 7 + s) - 0.3) * 20)
      );
      g.lineBetween(x, y, nx, ny);
      x = nx;
      y = ny;
    }
  }
};
