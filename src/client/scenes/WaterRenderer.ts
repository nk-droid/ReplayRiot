import * as Phaser from 'phaser';
import type { LevelDef, WaterDef } from '../../shared/levels';
import { ACTOR_WIDTH, type SimulationState } from '../../shared/simulation';
import {
  RISE_WARN_TICKS,
  actorInWater,
  currentFlows,
  currentVx,
  riseBaseY,
  riseStopY,
  waterActive,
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

// Rising time-sand (daily-037): a gold body with a pale crest.
const SAND_BODY = 0xb8893a;
const SAND_DEEP = 0x6b4a1c;
const SAND_SURFACE = 0xffe08a;
const SAND_GLINT = 0xfff4cf;

/** Time-sand drawn here: only rising sand (still sand is `LastEchoStage`'s). */
const isSand = (w: WaterDef): boolean => w.lethal === 'timesand';

/** Volumes this renderer draws: water, and time-sand that rises. */
const drawnHere = (w: WaterDef): boolean => !isSand(w) || w.rise !== undefined;

// Rising water (stage 92): the painted wall scale and the warning.
const SCALE_PLATE = 0x0b0719;
const SCALE_MARK = 0xffd166;
const SCALE_WET = 0x5fd8e8;
const WARN = 0xffb03a;

/** A rising volume's wall scale: one mark per second of climb. */
type RiseScale = {
  def: WaterDef;
  /** The marks' y (1 s, 2 s, … of climb). */
  marks: number[];
  labels: Phaser.GameObjects.Text[];
  countdown: Phaser.GameObjects.Text;
};

/** Bubbles kept per 100 px of water width. */
const BUBBLES_PER_100PX = 1.4;

/**
 * Water volumes (`shared/water.ts`), drawn: a translucent teal body in
 * front of whatever is under it, down to the bed; a wavy surface line that
 * follows the live level (tide, sluice); bubbles rising off the bed; flow
 * streaks in currents; a brass tide gauge on tidal volumes; a wall scale
 * and a start warning on rising ones (stage 92); and splashes where bodies
 * go in. Rising time-sand (daily-037) is drawn here too, in gold, with the
 * same scale; still time-sand is drawn by `LastEchoStage`.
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
  /** Rising volumes' wall scales (`WaterDef.rise`). */
  private scales: RiseScale[] = [];

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.defs = (level.water ?? []).filter(drawnHere);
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
      if (w.rise && w.rise.pxPerSec > 0) {
        this.scales.push(makeRiseScale(scene, w));
      }
    }
  }

  public static wanted(level: LevelDef): boolean {
    return (level.water ?? []).some(drawnHere);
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
    for (const scale of this.scales) {
      this.drawRiseScale(back, g, sim, scale, view);
    }
    for (const w of this.defs) {
      const surface = waterSurfaceY(sim, w.id) ?? w.y;
      const bed = waterBedY(w);
      if (w.x > view.x + view.width + 40 || w.x + w.width < view.x - 40) {
        continue;
      }
      if (w.tide) this.drawGauge(back, w, surface);
      if (bed - surface < 0.5) continue;
      this.drawBody(g, w, surface, bed);
      if (!isSand(w)) {
        this.drawCurrents(sim, g, w, surface, bed);
        this.drawBubbles(g, w, surface, bed, dtSec);
      }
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
    const sand = isSand(w);
    g.fillStyle(sand ? SAND_BODY : BODY, sand ? 0.78 : 0.34);
    g.fillRect(w.x, surface, w.width, h);
    // Darker toward the bed.
    const deep = Math.min(h, Math.max(0, h - 24));
    if (deep > 0) {
      g.fillStyle(sand ? SAND_DEEP : DEEP, sand ? 0.45 : 0.22);
      g.fillRect(w.x, bed - deep, w.width, deep);
    }
    // A light band just under the surface.
    g.fillStyle(sand ? SAND_SURFACE : SURFACE, sand ? 0.25 : 0.12);
    g.fillRect(w.x, surface, w.width, Math.min(8, h));
  }

  private drawSurface(
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number
  ): void {
    const t = this.clock;
    const sand = isSand(w);
    g.lineStyle(2, sand ? SAND_SURFACE : SURFACE, 0.85);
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
    g.fillStyle(sand ? SAND_GLINT : FOAM, 0.55);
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
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    w: WaterDef,
    surface: number,
    bed: number
  ): void {
    for (const c of this.currents) {
      // A current that runs only while a cistern fills (stage 94).
      if (!currentFlows(sim, c)) continue;
      const x0 = Math.max(c.x, w.x);
      const x1 = Math.min(c.x + c.width, w.x + w.width);
      const y0 = Math.max(c.y, surface + 4);
      const y1 = Math.min(c.y + c.height, bed - 4);
      // daily-056: a current can turn with a circuit (`currentVx`).
      const vx = currentVx(sim, c);
      if (x1 - x0 < 8 || y1 - y0 < 4 || vx === 0) continue;
      const dir = Math.sign(vx);
      const speed = Math.abs(vx);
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
          g.lineStyle(1, STREAK, 0.5);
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
    // A stepped tide (daily-050): a shorter mark on each level it holds at.
    for (const stop of tide.steps?.stops ?? []) {
      if (stop.y !== tide.highY && stop.y !== tide.lowY) {
        g.lineBetween(x - 5, stop.y, x + 5, stop.y);
      }
    }
    // Barnacle line at high water.
    g.fillStyle(0x6a7a6e, 0.5);
    g.fillRect(w.x, tide.highY - 2, w.width, 3);
    // The float on its post.
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillTriangle(x + 4, surface, x + 11, surface - 5, x + 11, surface + 5);
  }

  /**
   * Rising water: a scale painted on the volume's left wall, one mark per
   * second of climb labelled with the segment second the flood reaches it
   * (flooded marks dim, the next one glows); before the flood starts, a
   * pulsing hazard line on its start level and a countdown; while it
   * climbs, foam and arrows riding the surface.
   */
  private drawRiseScale(
    back: Phaser.GameObjects.Graphics,
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    scale: RiseScale,
    view: ViewRect
  ): void {
    const w = scale.def;
    const rise = w.rise;
    const active = rise !== undefined && waterActive(w, sim.segment);
    const onScreen =
      w.x <= view.x + view.width + 40 && w.x + w.width >= view.x - 40;
    for (const t of scale.labels) t.setVisible(active && onScreen);
    scale.countdown.setVisible(false);
    if (!rise || !active || !onScreen) return;
    const base = riseBaseY(w);
    const stop = riseStopY(w);
    const surface = waterSurfaceY(sim, w.id) ?? base;
    const x = w.x + 2;
    back.fillStyle(SCALE_PLATE, 0.6);
    back.fillRect(x, stop - 6, 10, base - stop + 12);
    let next = true;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    scale.marks.forEach((y, i) => {
      const wet = y >= surface - 0.5;
      const glow = !wet && next;
      if (!wet) next = false;
      const color = wet ? SCALE_WET : SCALE_MARK;
      const alpha = wet ? 0.35 : glow ? 0.6 + 0.4 * pulse : 0.8;
      back.lineStyle(glow ? 3 : 2, color, alpha);
      back.lineBetween(x, y, x + (glow ? 14 : 10), y);
      const label = scale.labels[i];
      if (label) label.setAlpha(wet ? 0.35 : glow ? alpha : 0.85);
    });
    const tick = sim.tick;
    const warn = rise.warnTicks ?? RISE_WARN_TICKS;
    if (tick < rise.startTick) {
      if (tick < rise.startTick - warn) return;
      // The warning: a pulsing hazard line on the start level, a countdown.
      const a = 0.35 + 0.55 * pulse;
      g.lineStyle(3, WARN, a);
      for (let sx = w.x; sx < w.x + w.width; sx += 28) {
        g.lineBetween(sx, base - 2, Math.min(sx + 16, w.x + w.width), base - 2);
      }
      g.fillStyle(WARN, 0.12 * a);
      g.fillRect(w.x, base - 14, w.width, 14);
      const secs = (rise.startTick - tick) / 60;
      const cy = Math.max(stop, base - rise.pxPerSec);
      const nextText = `${isSand(w) ? 'SAND' : 'FLOOD'} ${secs.toFixed(1)}`;
      if (scale.countdown.text !== nextText) scale.countdown.setText(nextText);
      scale.countdown
        .setPosition(w.x + 56, cy)
        .setAlpha(0.6 + 0.4 * pulse)
        .setVisible(true);
      return;
    }
    if (surface <= stop + 0.5 || base - surface < 0.5) return;
    // Climbing: foam on the surface and arrows riding up the wall.
    g.fillStyle(FOAM, 0.22 + 0.1 * Math.sin(this.clock * 11));
    g.fillRect(w.x, surface - 3, w.width, 3);
    const lift = (this.clock * 18) % 12;
    g.lineStyle(2, FOAM, 0.75);
    for (const ax of [w.x + 24, w.x + w.width - 24]) {
      const ay = surface - 6 - lift;
      g.lineBetween(ax - 5, ay + 5, ax, ay);
      g.lineBetween(ax + 5, ay + 5, ax, ay);
    }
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
    for (const scale of this.scales) {
      for (const t of scale.labels) t.destroy();
      scale.countdown.destroy();
    }
    this.scales = [];
    this.back.destroy();
    this.front.destroy();
    this.bubbles.clear();
    this.drops = [];
    this.wasIn.clear();
  }
}

/** A rising volume's wall scale and its (hidden) countdown label. */
const makeRiseScale = (scene: Phaser.Scene, w: WaterDef): RiseScale => {
  const rise = w.rise;
  const base = riseBaseY(w);
  const stop = riseStopY(w);
  const px = rise?.pxPerSec ?? 0;
  const startSec = (rise?.startTick ?? 0) / 60;
  const marks: number[] = [];
  for (let k = 1; px > 0 && base - k * px >= stop - 0.5; k += 1) {
    marks.push(base - k * px);
  }
  // Every mark is labelled unless they sit closer than 22 px.
  const every = px < 22 ? Math.ceil(22 / px) : 1;
  const labels = marks.map((y, i) => {
    const sec = startSec + i + 1;
    const text = Number.isInteger(sec) ? `${sec}s` : `${sec.toFixed(1)}s`;
    return scene.add
      .text(w.x + 16, y, (i + 1) % every === 0 ? text : '', {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: '800',
        color: '#ffd166',
      })
      .setOrigin(0, 0.5)
      .setDepth(9)
      .setResolution(2)
      .setVisible(false);
  });
  const countdown = scene.add
    .text(w.x + 56, base, '', {
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: '13px',
      fontStyle: '900',
      color: '#0b0719',
      backgroundColor: '#ffb03a',
      padding: { x: 6, y: 2 },
    })
    .setOrigin(0, 0.5)
    .setDepth(22)
    .setResolution(2)
    .setVisible(false);
  return { def: w, marks, labels, countdown };
};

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
