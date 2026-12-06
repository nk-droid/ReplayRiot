import * as Phaser from 'phaser';
import {
  SHRINE_HALF,
  iceStopDistance,
  isIceBlock,
  levelUsesIce,
  shrineTaken,
  type ArrowShrineDef,
} from '../../shared/ice';
import type { LevelDef, PlatformDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Shard = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  size: number;
  color: number;
};

const ICE = 0xbfe6ff;
const ICE_DEEP = 0x5aa7d6;
const ICE_EDGE = 0xeaf8ff;
const FROST = 0xffffff;
const IRON = 0x2f4256;
const IRON_LIGHT = 0x7fa3c4;
const GOLD = 0xf2c14e;
const ALTAR = 0x3a4458;
const ALTAR_LIGHT = 0x6e7d99;

/**
 * Ice (`shared/ice.ts`), code-drawn: a cold sheen and glints over ice
 * floors (the stone tile stays underneath), ice blocks as translucent cubes
 * (a dark gold shape frozen inside the gold block, streaks while one
 * slides), cracked ice walls, the Heavy Arrow altar, Heavy Arrows in flight
 * (an iron head), shards when something shatters, and the runner's
 * frost-ring and slide chevron (where a release would stop you). The
 * engine owns every rule.
 */
export class IceRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly floors: PlatformDef[];
  private shards: Shard[] = [];
  private clock = 0;
  private granted = false;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return levelUsesIce(level);
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef,
    /** The runner took an altar's arrows: play the grant (title card). */
    private readonly onGrant: (shrine: ArrowShrineDef) => void = () => {}
  ) {
    this.floors = level.platforms.filter((p) => p.surface === 'ice');
    this.back = scene.add.graphics().setDepth(10.4);
    this.g = scene.add.graphics().setDepth(14.2);
    this.fx = scene.add.graphics().setDepth(21);
  }

  public onEvent(ev: string): void {
    const [kind, a, b] = ev.split(':');
    switch (kind) {
      case 'ice-block-shattered': {
        soundManager.playCloneShatter();
        // The block is gone from the sim: burst where it last stood.
        const def = (this.level.iceBlocks ?? []).find((k) => k.id === a);
        const at = this.lastBlocks.get(a ?? '') ?? def;
        if (at) this.burst(at.x + 20, at.y + 20, 14, ICE);
        break;
      }
      case 'ice-wall-broken': {
        soundManager.playCloneShatter();
        const w = (this.level.iceWalls ?? []).find((k) => k.id === a);
        if (w) {
          for (let y = w.y + 10; y < w.y + w.height; y += 30) {
            this.burst(w.x + w.width / 2, y, 5, ICE);
          }
        }
        break;
      }
      case 'ice-curl':
        soundManager.playArrowStick();
        break;
      case 'heavy-knock':
        soundManager.playStunHit();
        break;
      case 'shrine-granted': {
        if (b !== '-1' || this.granted) break;
        const shrine = (this.level.arrowShrines ?? []).find((s) => s.id === a);
        if (!shrine) break;
        this.granted = true;
        soundManager.playPortalUnlock();
        this.burst(shrine.x, shrine.y - 40, 10, IRON_LIGHT);
        this.onGrant(shrine);
        break;
      }
      default:
        break;
    }
  }

  /** Where each ice block stood last frame (for its shatter burst). */
  private lastBlocks = new Map<string, { x: number; y: number }>();

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    if (sim.tick === 0) this.granted = false;
    this.back.clear();
    this.g.clear();
    this.fx.clear();
    const seen = (x: number, w: number): boolean =>
      x + w > view.x - 40 && x < view.x + view.width + 40;
    for (const p of this.floors) {
      if (seen(p.x, p.width)) this.drawFloor(p);
    }
    for (const w of this.level.iceWalls ?? []) {
      if (sim.ice?.wallsBroken[w.id] || !seen(w.x, w.width)) continue;
      this.drawWall(w.x, w.y, w.width, w.height);
    }
    for (const s of this.level.arrowShrines ?? []) {
      if (seen(s.x - 40, 80)) this.drawAltar(sim, s);
    }
    this.lastBlocks.clear();
    for (const c of sim.crates) {
      if (!isIceBlock(this.level, c.id)) continue;
      this.lastBlocks.set(c.id, { x: c.x, y: c.y });
      if (!seen(c.x, c.size)) continue;
      const gold =
        (this.level.iceBlocks ?? []).find((k) => k.id === c.id)?.contains ===
          'goldFragment' && !sim.goldFragmentCrushed;
      this.drawBlock(c.x, c.y, c.size, c.slideVx ?? 0, gold);
      // A bullseye frozen inside (stage 138, `encases`): a dim red eye.
      const enc = (this.level.iceBlocks ?? []).find((k) => k.id === c.id);
      if (enc?.encases) this.drawFrozenEye(c.x + c.size / 2, c.y + c.size / 2);
      // daily-071: rime glaze (hooks skid off it).
      if (enc?.glazed) this.drawGlaze(c.x, c.y, c.size);
    }
    for (const shot of sim.shots) {
      if (shot.kind === 'heavy')
        this.drawHeavyHead(shot.x, shot.y, shot.vx, shot.vy);
    }
    this.drawRunnerFrost(sim.player);
    this.drawShards(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
  }

  /** A cold sheen, a bright lip and slow glints over the stone tile. */
  private drawFloor(p: PlatformDef): void {
    const g = this.back;
    g.fillStyle(ICE, 0.32);
    g.fillRect(p.x, p.y, p.width, Math.min(p.height, 14));
    g.fillStyle(ICE_DEEP, 0.18);
    g.fillRect(p.x, p.y + 14, p.width, Math.min(p.height, 24) - 14);
    g.lineStyle(2, ICE_EDGE, 0.85);
    g.lineBetween(p.x, p.y + 1, p.x + p.width, p.y + 1);
    // Diagonal streaks, drifting slowly so the floor reads as glassy.
    g.lineStyle(1.5, FROST, 0.35);
    const drift = (this.clock * 14) % 60;
    for (let x = p.x - 60 + drift; x < p.x + p.width; x += 60) {
      const x0 = Math.max(p.x, x);
      const x1 = Math.min(p.x + p.width, x + 22);
      if (x1 > x0) g.lineBetween(x0, p.y + 10, x1, p.y + 4);
    }
    const tw = 0.5 + 0.5 * Math.sin(this.clock * 2.3 + p.x * 0.01);
    g.fillStyle(FROST, 0.25 + 0.5 * tw);
    for (let x = p.x + 17; x < p.x + p.width; x += 83) {
      g.fillCircle(x, p.y + 5, 1.5);
    }
  }

  /** A translucent cube: deep body, bright top bevel, a crack, a glint. */
  private drawBlock(
    x: number,
    y: number,
    s: number,
    vx: number,
    gold: boolean
  ): void {
    const g = this.g;
    g.fillStyle(ICE_DEEP, 0.55);
    g.fillRect(x, y, s, s);
    g.fillStyle(ICE, 0.45);
    g.fillRect(x + 3, y + 3, s - 6, s - 6);
    if (gold) {
      // The frosted block: a dark gold shape inside.
      const cx = x + s / 2;
      const cy = y + s / 2;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3);
      g.fillStyle(GOLD, 0.35 + 0.2 * pulse);
      g.fillTriangle(cx, cy - 9, cx + 6, cy, cx - 6, cy);
      g.fillTriangle(cx, cy + 9, cx + 6, cy, cx - 6, cy);
      g.fillStyle(FROST, 0.4);
      g.fillRect(x + 3, y + 3, s - 6, s - 6);
    }
    g.fillStyle(ICE_EDGE, 0.8);
    g.fillRect(x, y, s, 4);
    g.lineStyle(1.5, ICE_EDGE, 0.9);
    g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    g.lineStyle(1, FROST, 0.6);
    g.lineBetween(x + 8, y + 10, x + 16, y + 20);
    g.lineBetween(x + 16, y + 20, x + 13, y + 30);
    const tw = 0.5 + 0.5 * Math.sin(this.clock * 2.7 + x * 0.05);
    g.fillStyle(FROST, 0.4 + 0.5 * tw);
    g.fillCircle(x + s - 9, y + 9, 2);
    if (Math.abs(vx) > 1) {
      // Sliding: frost streaks behind it.
      const back = vx > 0 ? x : x + s;
      const dir = vx > 0 ? -1 : 1;
      const len = Math.min(36, Math.abs(vx) / 8);
      g.lineStyle(2, FROST, 0.5);
      for (let k = 0; k < 3; k += 1) {
        const yy = y + 10 + k * 10;
        g.lineBetween(back, yy, back + dir * len, yy);
      }
    }
  }

  /** The bullseye under the ice: rings seen through frost. */
  private drawFrozenEye(cx: number, cy: number): void {
    const g = this.g;
    g.lineStyle(2, 0xd8c6a0, 0.55);
    g.strokeCircle(cx, cy, 12);
    g.strokeCircle(cx, cy, 6);
    g.fillStyle(0xff3046, 0.6);
    g.fillCircle(cx, cy, 2.5);
    g.fillStyle(FROST, 0.25);
    g.fillRect(cx - 17, cy - 17, 34, 34);
  }

  /** daily-071: a glazed block's rime, a milky skin and a white rim. */
  private drawGlaze(x: number, y: number, s: number): void {
    const g = this.g;
    g.fillStyle(FROST, 0.22);
    g.fillRect(x + 2, y + 2, s - 4, s - 4);
    g.lineStyle(2, FROST, 0.9);
    g.strokeRect(x + 1, y + 1, s - 2, s - 2);
    g.lineStyle(1, FROST, 0.6);
    g.lineBetween(x + 6, y + s - 8, x + 14, y + s - 14);
    g.lineBetween(x + s - 12, y + 7, x + s - 6, y + 12);
  }

  /** A cracked ice wall: frosted slab, a web of cracks, cold rim. */
  private drawWall(x: number, y: number, w: number, h: number): void {
    const g = this.g;
    g.fillStyle(ICE_DEEP, 0.75);
    g.fillRect(x, y, w, h);
    g.fillStyle(ICE, 0.4);
    g.fillRect(x + 3, y + 3, w - 6, h - 6);
    g.lineStyle(2, ICE_EDGE, 0.9);
    g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.lineStyle(1.5, FROST, 0.75);
    const cx = x + w / 2;
    const cy = y + h * 0.45;
    const spokes = [
      [-0.45, -0.3],
      [0.45, -0.25],
      [-0.4, 0.3],
      [0.4, 0.35],
      [0, -0.45],
      [0.05, 0.45],
    ];
    for (const [fx, fy] of spokes) {
      const ex = cx + (fx ?? 0) * w;
      const ey = cy + (fy ?? 0) * h;
      g.lineBetween(cx, cy, (cx + ex) / 2 + 3, (cy + ey) / 2);
      g.lineBetween((cx + ex) / 2 + 3, (cy + ey) / 2, ex, ey);
    }
    g.fillStyle(FROST, 0.8);
    g.fillCircle(cx, cy, 2.5);
  }

  /** The altar: a stone plinth with the iron-headed quiver until taken. */
  private drawAltar(sim: SimulationState, s: ArrowShrineDef): void {
    const g = this.back;
    const taken = shrineTaken(sim, s.id, -1);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.6);
    g.fillStyle(IRON_LIGHT, taken ? 0.05 : 0.1 + 0.08 * pulse);
    g.fillRect(s.x - SHRINE_HALF, s.y - 110, SHRINE_HALF * 2, 110);
    g.fillStyle(ALTAR, 1);
    g.fillRect(s.x - 14, s.y - 26, 28, 26);
    g.fillStyle(ALTAR_LIGHT, 1);
    g.fillRect(s.x - 17, s.y - 30, 34, 6);
    if (taken) return;
    // Two heavy arrows standing in a quiver, iron heads up.
    g.fillStyle(0x5a3d22, 1);
    g.fillRect(s.x - 6, s.y - 52, 12, 22);
    for (const dx of [-3, 3]) {
      g.lineStyle(2, 0xc9b38a, 1);
      g.lineBetween(s.x + dx, s.y - 52, s.x + dx, s.y - 66);
      g.fillStyle(IRON, 1);
      g.fillTriangle(
        s.x + dx - 4,
        s.y - 66,
        s.x + dx + 4,
        s.y - 66,
        s.x + dx,
        s.y - 76
      );
      g.fillStyle(IRON_LIGHT, 0.6 + 0.4 * pulse);
      g.fillCircle(s.x + dx, s.y - 70, 1.5);
    }
  }

  /** A Heavy Arrow's blue-black head over the shared arrow art. */
  private drawHeavyHead(x: number, y: number, vx: number, vy: number): void {
    const g = this.fx;
    const len = Math.sqrt(vx * vx + vy * vy) || 1;
    const ux = vx / len;
    const uy = vy / len;
    g.fillStyle(IRON, 1);
    g.fillTriangle(
      x + ux * 6,
      y + uy * 6,
      x - ux * 6 - uy * 5,
      y - uy * 6 + ux * 5,
      x - ux * 6 + uy * 5,
      y - uy * 6 - ux * 5
    );
    g.fillStyle(IRON_LIGHT, 0.5);
    g.fillCircle(x, y, 2);
  }

  /** The runner on ice: a frost ring at the boots and a slide chevron. */
  private drawRunnerFrost(p: ActorState): void {
    if (!p.alive || p.iceVx === undefined || !p.onGround) return;
    const g = this.fx;
    const cx = p.x + ACTOR_WIDTH / 2;
    const feet = p.y + ACTOR_HEIGHT;
    g.lineStyle(1.5, ICE_EDGE, 0.7);
    g.strokeEllipse(cx, feet - 1, 30, 7);
    const v = p.iceVx;
    if (Math.abs(v) < 20) return;
    const stopX = cx + Math.sign(v) * iceStopDistance(v);
    const d = Math.sign(v);
    g.lineStyle(2, ICE_EDGE, 0.75);
    g.lineBetween(stopX - d * 6, feet - 9, stopX, feet - 4);
    g.lineBetween(stopX, feet - 4, stopX - d * 6, feet + 1);
    g.lineStyle(1, ICE_EDGE, 0.3);
    g.lineBetween(cx, feet + 2, stopX, feet + 2);
  }

  private burst(x: number, y: number, n: number, color: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 90 + Math.random() * 140;
      this.shards.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 12,
        age: 0,
        life: 0.55 + Math.random() * 0.3,
        size: 3 + Math.random() * 4,
        color,
      });
    }
  }

  private drawShards(dtSec: number): void {
    const g = this.fx;
    this.shards = this.shards.filter((s) => {
      s.age += dtSec;
      if (s.age >= s.life) return false;
      s.vy += 700 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.rot += s.spin * dtSec;
      const k = 1 - s.age / s.life;
      g.fillStyle(s.color, 0.85 * k);
      const c = Math.cos(s.rot) * s.size;
      const si = Math.sin(s.rot) * s.size;
      g.fillTriangle(s.x + c, s.y + si, s.x - si, s.y + c, s.x - c, s.y - si);
      return true;
    });
  }
}
