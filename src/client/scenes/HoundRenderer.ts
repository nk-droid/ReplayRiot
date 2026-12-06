import * as Phaser from 'phaser';
import { HOUND_DAZE_TICKS, HOUND_SIGHT } from '../../shared/hounds';
import type { LevelDef } from '../../shared/levels';
import type { SentinelState, SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Bit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  age: number;
  life: number;
  color: number;
  size: number;
};

const RED = 0xff3048;
const EMBER = 0xff7a45;
const STAR = 0xffd166;
const WOOD = 0xa0703c;
const WOOD_DARK = 0x6b4423;
const SPARK = 0xffe2a0;
const DUST = 0xcdb89a;

/**
 * The gear-hound sheet's frame for a hound's state (`hounds.ts`): idle 0–3,
 * walk 4–7, growl 8–11, head-down daze 14, nap 15.
 */
export const houndFrame = (sen: SentinelState, tick: number): number => {
  const h = sen.hound;
  const step = Math.floor(tick / 8) % 4;
  if (sen.stunTicks > 0) return h?.dazed ? 14 : 15;
  if (!h) {
    if (sen.alerted) return 8 + step;
    return Math.abs(sen.vx) > 1 ? 4 + step : step;
  }
  if (h.mode === 'growl') return 8 + step;
  if (h.mode === 'charge') return 4 + (Math.floor(tick / 3) % 4);
  if (h.mode === 'recover') return step;
  return Math.abs(sen.vx) > 1 ? 4 + step : step;
};

/**
 * Gear hounds (`shared/hounds.ts`), drawn around their sprite (Game.ts):
 * the growl's tightening ring, speed streaks and dust on a charge, stars
 * and a draining ring while it is dazed, a red flash where its chain stops
 * a charge, and the splinters of a smashed crate. Its sight isn't drawn.
 * Presentation only: the engine owns every rule.
 */
export class HoundRenderer {
  private readonly fx: Phaser.GameObjects.Graphics;
  private bits: Bit[] = [];
  private leashedAt = new Map<string, number>();
  private clock = 0;

  constructor(scene: Phaser.Scene, _level: LevelDef) {
    this.fx = scene.add.graphics().setDepth(22);
  }

  /** Whether a chamber has gear hounds to draw. */
  public static wanted(level: LevelDef): boolean {
    return level.sentinels.some((s) => s.hound);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id, a, b, c] = ev.split(':');
    const sen = sim.sentinels.find((s) => s.id === id);
    if (kind === 'hound-charge') {
      soundManager.playHoundLeap();
    } else if (kind === 'hound-dazed' && sen) {
      // Iron rings like a bell; stone and stalled echoes thud.
      if (a === 'iron') soundManager.playDrawbridgeSlam();
      else soundManager.playArrowSnap();
      soundManager.playStunHit();
      const face = sen.hound?.facing ?? 1;
      this.burst(sen.x + face * sen.radius, sen.y - 4, 14, SPARK, 2.2);
    } else if (kind === 'crate-smashed') {
      soundManager.playCrumbleFall();
      const x = Number(b);
      const y = Number(c);
      this.splinters(x, y);
    } else if (kind === 'hound-glance' && sen) {
      // daily-055: a close shot glances off a braced hound's plating.
      this.burst(sen.x, sen.y - 6, 10, SPARK, 1.6);
    } else if (kind === 'hound-leashed' && sen) {
      soundManager.playRopeSnap();
      this.leashedAt.set(sen.id, this.clock);
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const fx = this.fx;
    fx.clear();
    for (const sen of sim.sentinels) {
      const h = sen.hound;
      if (!h || sen.chained?.gone || sen.chained?.falling) continue;
      if (
        sen.x + HOUND_SIGHT < view.x - 20 ||
        sen.x - HOUND_SIGHT > view.x + view.width + 20
      ) {
        continue;
      }
      const asleep = sen.stunTicks > 0;
      if (asleep && h.dazed) this.drawDaze(fx, sen);
      if (!asleep && h.mode === 'charge') this.drawCharge(fx, sen);
      if (!asleep && h.mode === 'growl') this.drawGrowl(fx, sen, h.ticks);
      const leashed = this.leashedAt.get(sen.id);
      if (leashed !== undefined && this.clock - leashed < 0.4) {
        const t = (this.clock - leashed) / 0.4;
        fx.lineStyle(3, RED, 0.9 * (1 - t));
        fx.strokeCircle(sen.x, sen.y - sen.radius - 2, 8 + t * 14);
      }
    }
    // Splinters, sparks and dust.
    const kept: Bit[] = [];
    for (const p of this.bits) {
      p.age += dtSec;
      if (p.age >= p.life) continue;
      p.vy += 900 * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.spin += dtSec * 9;
      const alpha = 1 - p.age / p.life;
      fx.fillStyle(p.color, alpha);
      if (p.size > 3) {
        // A splinter: a short rotated plank.
        const cos = Math.cos(p.spin) * p.size;
        const sin = Math.sin(p.spin) * p.size;
        fx.fillTriangle(
          p.x - cos,
          p.y - sin,
          p.x + cos,
          p.y + sin,
          p.x + sin * 0.4,
          p.y - cos * 0.4
        );
      } else {
        fx.fillCircle(p.x, p.y, p.size);
      }
      kept.push(p);
    }
    this.bits = kept;
  }

  public destroy(): void {
    this.fx.destroy();
    this.bits = [];
  }

  /** The growl: a red ring tightening on its head over the 0.5 s tell. */
  private drawGrowl(
    g: Phaser.GameObjects.Graphics,
    sen: SentinelState,
    left: number
  ): void {
    const t = Math.max(0, Math.min(1, left / 30));
    const face = sen.hound!.facing;
    g.lineStyle(2.5, RED, 0.85);
    g.strokeCircle(sen.x + face * 14, sen.y - 14, 6 + t * 16);
    g.fillStyle(EMBER, 0.9);
    g.fillCircle(sen.x + face * 14, sen.y - 14, 2.5);
  }

  /** A charge: speed streaks behind it and kicked-up dust. */
  private drawCharge(g: Phaser.GameObjects.Graphics, sen: SentinelState): void {
    const face = sen.hound!.facing;
    for (let i = 0; i < 4; i += 1) {
      const y = sen.y - 14 + i * 9;
      const len = 26 + ((i * 13 + Math.floor(this.clock * 40)) % 18);
      const x0 = sen.x - face * (sen.radius + 4);
      g.lineStyle(2, i % 2 ? EMBER : RED, 0.45);
      g.lineBetween(x0, y, x0 - face * len, y);
    }
    if (Math.random() < 0.5) {
      this.bits.push({
        x: sen.x - face * sen.radius,
        y: sen.y + sen.radius - 2,
        vx: -face * (40 + Math.random() * 60),
        vy: -60 - Math.random() * 80,
        spin: 0,
        age: 0,
        life: 0.35,
        color: DUST,
        size: 2.5,
      });
    }
  }

  /** Dazed: three stars circling its head and the daze draining away. */
  private drawDaze(g: Phaser.GameObjects.Graphics, sen: SentinelState): void {
    const cx = sen.x;
    const cy = sen.y - sen.radius - 10;
    for (let i = 0; i < 3; i += 1) {
      const a = this.clock * 5 + (i * Math.PI * 2) / 3;
      const x = cx + Math.cos(a) * 16;
      const y = cy + Math.sin(a) * 5;
      this.star(g, x, y, 4.5);
    }
    const f = Math.min(1, sen.stunTicks / HOUND_DAZE_TICKS);
    g.lineStyle(2, STAR, 0.6);
    g.beginPath();
    g.arc(cx, cy, 22, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2, false);
    g.strokePath();
  }

  private star(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number
  ): void {
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k += 1) {
      const rr = k % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      pts.push(
        new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      );
    }
    g.fillStyle(STAR, 0.95);
    g.fillPoints(pts, true);
  }

  private burst(
    x: number,
    y: number,
    n: number,
    color: number,
    size: number
  ): void {
    for (let i = 0; i < n; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = 80 + Math.random() * 160;
      this.bits.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 80,
        spin: 0,
        age: 0,
        life: 0.35 + Math.random() * 0.25,
        color,
        size,
      });
    }
  }

  /** A wooden crate bursting into planks. */
  private splinters(x: number, y: number): void {
    for (let i = 0; i < 16; i += 1) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
      const s = 140 + Math.random() * 200;
      this.bits.push({
        x: x + (Math.random() - 0.5) * 30,
        y: y + (Math.random() - 0.5) * 30,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        spin: Math.random() * 6,
        age: 0,
        life: 0.7 + Math.random() * 0.4,
        color: i % 3 === 0 ? WOOD_DARK : WOOD,
        size: 5 + Math.random() * 4,
      });
    }
  }
}
