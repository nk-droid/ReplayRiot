import * as Phaser from 'phaser';
import {
  BELL_SIZES,
  bellCrown,
  sanctumBells,
  type BellRing,
} from '../../shared/bells';
import type { BellDef, LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/** A pulse ring sweeping out from a struck bell. */
type Wave = {
  x: number;
  y: number;
  radius: number;
  resonance: boolean;
  age: number;
};

// Sanctum bronze, verdigris and the pulse's white (cyan-white: Resonance).
const BRONZE_DARK = 0x5a3b1c;
const BRONZE = 0x9c6a2e;
const BRONZE_LIGHT = 0xd9a85a;
const VERDIGRIS = 0x5fae9a;
const IRON = 0x2e2a3a;
const WHITE = 0xffffff;
const RESONANCE = 0xbff4ff;
const SILENT = 0xd8435a;

/** Seconds a pulse takes to sweep out to its radius, and a swing to settle. */
const WAVE_SECONDS = 0.45;
const SWING_TICKS = 90;
/** The hanger chain above the crown ring. */
const HANGER = 36;

/**
 * Sanctum bells (`shared/bells.ts`), code-drawn: a bronze bell hung from an
 * iron bracket by its crown ring, a faint circle of its 160 px reach, a
 * swing and a white pulse ring sweeping out when it's struck (cyan-white
 * and twice as wide for a Resonance strike), and a red rim on a bell that
 * must never ring. The swing reads the engine's last ring, so it holds up
 * across replays. Presentation only: the engine owns every rule.
 */
export class BellRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly bells: BellDef[];
  private waves: Wave[] = [];
  private clock = 0;

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.bells = sanctumBells(level);
    this.back = scene.add.graphics().setDepth(9.6);
    this.g = scene.add.graphics().setDepth(10.4);
    this.fx = scene.add.graphics().setDepth(21);
  }

  public static wanted(level: LevelDef): boolean {
    return sanctumBells(level).length > 0;
  }

  /** A struck bell: its note and a pulse ring. */
  public onEvent(ev: string): void {
    const [kind, id, radius] = ev.split(':');
    if (kind !== 'bell-pulse') return;
    const bell = this.bells.find((b) => b.id === id);
    if (!bell) return;
    const r = Number(radius) || bell.radius;
    const resonance = r > bell.radius;
    soundManager.playBell(
      bell.size ?? 'small',
      bell.failOnRing ? 'silent' : resonance ? 'resonance' : 'plain'
    );
    this.waves.push({ x: bell.x, y: bell.y, radius: r, resonance, age: 0 });
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.g.clear();
    this.fx.clear();
    for (const bell of this.bells) {
      const reach = bell.radius;
      if (
        bell.x + reach < view.x - 40 ||
        bell.x - reach > view.x + view.width + 40
      ) {
        continue;
      }
      const ring = sim.bells?.rung[bell.id];
      this.drawReach(bell);
      this.drawBell(bell, this.swingAngle(sim.tick, ring));
    }
    this.drawWaves(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
    this.waves = [];
  }

  /** Radians of swing about the crown ring, from the bell's last ring. */
  private swingAngle(tick: number, ring: BellRing | undefined): number {
    if (!ring) return 0;
    const t = tick - ring.tick;
    if (t < 0 || t > SWING_TICKS) return 0;
    const decay = 1 - t / SWING_TICKS;
    return 0.38 * decay * decay * Math.sin(t * 0.32);
  }

  /** A faint circle of the pulse's reach, so you can read what it touches. */
  private drawReach(bell: BellDef): void {
    const g = this.back;
    const silent = Boolean(bell.failOnRing);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 1.6 + bell.x * 0.01);
    g.lineStyle(1.5, silent ? SILENT : WHITE, 0.08 + 0.05 * pulse);
    g.strokeCircle(bell.x, bell.y, bell.radius);
    g.fillStyle(silent ? SILENT : WHITE, 0.025);
    g.fillCircle(bell.x, bell.y, bell.radius);
  }

  /**
   * The bell: a bracket and chain to its crown ring, then the bronze cup
   * (shoulder, waist, flared lip), swung about the ring by `angle`, with a
   * clapper under its mouth.
   */
  private drawBell(bell: BellDef, angle: number): void {
    const g = this.g;
    const { w, h } = BELL_SIZES[bell.size ?? 'small'];
    const crown = bellCrown(bell);
    const k = w / 40;
    // Bracket and hanger chain.
    g.fillStyle(IRON, 1);
    g.fillRect(crown.x - 14 * k, crown.y - HANGER - 4, 28 * k, 5);
    g.lineStyle(2, IRON, 1);
    for (let y = crown.y - HANGER; y < crown.y - 4; y += 6) {
      g.strokeEllipse(crown.x, y + 3, 4, 6);
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const at = (dx: number, dy: number): Phaser.Math.Vector2 =>
      new Phaser.Math.Vector2(
        crown.x + dx * cos - dy * sin,
        crown.y + dx * sin + dy * cos
      );
    // Crown ring.
    g.lineStyle(3, BRONZE_DARK, 1);
    const ring = at(0, -2);
    g.strokeCircle(ring.x, ring.y, 4 * k);
    // The cup, as offsets from the crown (y down to the lip at h).
    const half = w / 2;
    const outline: Array<[number, number]> = [
      [-0.3 * half, 2],
      [-0.62 * half, 0.12 * h],
      [-0.66 * half, 0.5 * h],
      [-0.8 * half, 0.82 * h],
      [-half, 0.96 * h],
      [-half, h],
      [half, h],
      [half, 0.96 * h],
      [0.8 * half, 0.82 * h],
      [0.66 * half, 0.5 * h],
      [0.62 * half, 0.12 * h],
      [0.3 * half, 2],
    ];
    const pts = outline.map(([dx, dy]) => at(dx, dy));
    // The clapper hangs straight down under the mouth (it lags the swing).
    const clap = at(-angle * 30 * k, h + 3);
    g.fillStyle(BRONZE_DARK, 1);
    g.fillCircle(clap.x, clap.y, 4 * k);
    g.fillStyle(BRONZE, 1);
    g.fillPoints(pts, true);
    g.lineStyle(2, BRONZE_DARK, 1);
    g.strokePoints(pts, true);
    // Lit flank and a verdigris band at the waist.
    const shine = [
      at(-0.45 * half, 0.14 * h),
      at(-0.2 * half, 0.14 * h),
      at(-0.3 * half, 0.8 * h),
      at(-0.62 * half, 0.8 * h),
    ];
    g.fillStyle(BRONZE_LIGHT, 0.55);
    g.fillPoints(shine, true);
    const band0 = at(-0.7 * half, 0.66 * h);
    const band1 = at(0.7 * half, 0.66 * h);
    g.lineStyle(3 * k, VERDIGRIS, 0.8);
    g.lineBetween(band0.x, band0.y, band1.x, band1.y);
    const lip0 = at(-half, h - 1);
    const lip1 = at(half, h - 1);
    g.lineStyle(2, bell.failOnRing ? SILENT : BRONZE_LIGHT, 1);
    g.lineBetween(lip0.x, lip0.y, lip1.x, lip1.y);
    if (bell.failOnRing) {
      g.lineStyle(2, SILENT, 0.7 + 0.3 * Math.sin(this.clock * 3));
      g.strokePoints(pts, true);
    }
  }

  /** Pulse rings sweeping out to their radius and fading. */
  private drawWaves(dtSec: number): void {
    const f = this.fx;
    this.waves = this.waves.filter((wv) => {
      wv.age += dtSec;
      const t = wv.age / WAVE_SECONDS;
      if (t >= 1.4) return false;
      const r = wv.radius * Math.min(1, t);
      const a = t < 1 ? 0.9 : 0.9 * (1 - (t - 1) / 0.4);
      const color = wv.resonance ? RESONANCE : WHITE;
      f.lineStyle(4, color, a);
      f.strokeCircle(wv.x, wv.y, r);
      f.lineStyle(10, color, a * 0.18);
      f.strokeCircle(wv.x, wv.y, Math.max(0, r - 6));
      if (t < 0.3) {
        f.fillStyle(color, 0.35 * (1 - t / 0.3));
        f.fillCircle(wv.x, wv.y, 26);
      }
      return true;
    });
  }
}
