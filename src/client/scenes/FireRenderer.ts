import * as Phaser from 'phaser';
import { chainSegments } from '../../shared/chain';
import {
  BLAST_RADIUS,
  BOMB_FUSE_TICKS,
  BOMB_SIZE,
  HOT_HEAT_TICKS,
  brazierLit,
  chainHotTicks,
  type BombDef,
  type BrazierDef,
  type BreakableDef,
} from '../../shared/fire';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: number;
};

type Blast = {
  x: number;
  y: number;
  age: number;
  img: Phaser.GameObjects.Image | null;
};

/**
 * Artifact-sheet frames (`AssetGenerator` ARTIFACT_FRAMES): the clock-bomb
 * barrel (idle, fuse ×2, glowing, explosion) and cracked masonry (intact,
 * cracked, crumbling ×2, rubble ×2). Sources are ≥ 2× the drawn size.
 */
const BOMB_IDLE = 'art-bomb-0';
const BOMB_FUSE = ['art-bomb-1', 'art-bomb-2'] as const;
const BOMB_GLOW = 'art-bomb-3';
const BOMB_BLAST = 'art-bomb-4';
const WALL_CRACKED = 'art-wall-1';
const WALL_RUBBLE = 'art-wall-5';
/** Drawn sizes (world px): the barrel art is ~115 px, the blast ~200 px. */
const BARREL_W = 46;
const BLAST_W = 84;

const FLAME_OUTER = 0xff6a1a;
const FLAME_MID = 0xffa53a;
const FLAME_CORE = 0xffe9a8;
const EMBER = 0x8a2a18;
const IRON_DARK = 0x221a2e;
const IRON = 0x4a3f63;
const HOT = 0xff7a22;
const HOT_CORE = 0xffd8a0;
const RED = 0xff3048;

/**
 * Fire on screen (`shared/fire.ts`): wall braziers (roaring while their
 * bellows plate is held, banked embers when not), chains glowing as they
 * heat and orange-hot once hot, clock-bomb barrels with a ticking fuse
 * dial and their 80 px blast ring once lit, cracked walls, blasts (flash,
 * ring, debris, shake) and rope-burn flares. Presentation only: the engine
 * owns every rule.
 */
export class FireRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly braziers: BrazierDef[];
  private readonly bombs: BombDef[];
  private readonly walls: BreakableDef[];
  private barrels = new Map<string, Phaser.GameObjects.Image>();
  private wallTiles = new Map<string, Phaser.GameObjects.Image[]>();
  private rubble: Phaser.GameObjects.Image[] = [];
  private blasts: Blast[] = [];
  private sparks: Spark[] = [];
  private clock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelDef
  ) {
    this.braziers = level.braziers ?? [];
    this.bombs = level.bombs ?? [];
    this.walls = level.breakables ?? [];
    this.back = scene.add.graphics().setDepth(12.4);
    this.fx = scene.add.graphics().setDepth(17.6);
    if (scene.textures.exists(BOMB_IDLE)) {
      for (const b of this.bombs) {
        const img = scene.add
          .image(b.x + BOMB_SIZE / 2, b.y + BOMB_SIZE + 2, BOMB_IDLE)
          .setOrigin(0.5, 1)
          .setDepth(14.2);
        img.setScale(BARREL_W / img.width);
        this.barrels.set(b.id, img);
      }
    }
    if (scene.textures.exists(WALL_CRACKED)) {
      for (const w of this.walls) {
        const n = Math.max(1, Math.round(w.h / w.w));
        const tiles: Phaser.GameObjects.Image[] = [];
        for (let i = 0; i < n; i += 1) {
          tiles.push(
            scene.add
              .image(w.x + w.w / 2, w.y + (w.h / n) * (i + 0.5), WALL_CRACKED)
              .setDisplaySize(w.w + 2, w.h / n + 2)
              .setDepth(10.4)
          );
        }
        this.wallTiles.set(w.id, tiles);
      }
    }
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    switch (parts[0]) {
      case 'bomb-lit': {
        soundManager.playClockTick();
        const c = sim.crates.find((x) => x.id === parts[1]);
        if (c) this.burst(c.x + c.size / 2, c.y - 4, 8, FLAME_MID, 80);
        break;
      }
      case 'bomb-blast': {
        const x = Number(parts[2]);
        const y = Number(parts[3]);
        soundManager.playBossHit();
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(260, 0.01);
        let img: Phaser.GameObjects.Image | null = null;
        if (this.scene.textures.exists(BOMB_BLAST)) {
          img = this.scene.add.image(x, y, BOMB_BLAST).setDepth(18.5);
          img.setScale(BLAST_W / img.width);
        }
        this.blasts.push({ x, y, age: 0, img });
        this.burst(x, y, 26, FLAME_MID, 260);
        this.burst(x, y, 14, 0x6a5a78, 200);
        this.barrels.get(parts[1] ?? '')?.setVisible(false);
        break;
      }
      case 'wall-broken': {
        const w = this.walls.find((x) => x.id === parts[1]);
        if (!w) break;
        for (const t of this.wallTiles.get(w.id) ?? []) t.setVisible(false);
        if (this.scene.textures.exists(WALL_RUBBLE)) {
          const img = this.scene.add
            .image(w.x + w.w / 2, w.y + w.h + 2, WALL_RUBBLE)
            .setOrigin(0.5, 1)
            .setDepth(10.5);
          img.setScale((w.w + 24) / img.width);
          this.rubble.push(img);
        }
        this.burst(w.x + w.w / 2, w.y + w.h / 2, 18, 0x5a4a6e, 220);
        break;
      }
      case 'chain-hot': {
        soundManager.playStunHit();
        const c = sim.chain?.chains.find((x) => x.id === Number(parts[1]));
        for (const [a, b] of c ? chainSegments(sim, c) : []) {
          this.burst((a.x + b.x) / 2, (a.y + b.y) / 2, 6, HOT, 90);
        }
        break;
      }
      case 'rope-burnt': {
        soundManager.playRopeSnap();
        const at = this.burnPoint(sim, parts[1] ?? '', parts[2] ?? '');
        if (at) this.burst(at.x, at.y, 16, FLAME_MID, 140);
        break;
      }
      default:
        break;
    }
  }

  /** Where a hot chain crosses the rope it just burnt (for the flare). */
  private burnPoint(
    sim: SimulationState,
    kind: string,
    id: string
  ): { x: number; y: number } | null {
    if (kind !== 'drawbridge') {
      const c = sim.crates.find((x) => x.id === id);
      return c ? { x: c.x + c.size / 2, y: c.y - 10 } : null;
    }
    const db = (sim.level.drawbridges ?? []).find((d) => d.id === id);
    if (!db) return null;
    const p = { x: db.hingeX, y: db.y + 11 - db.length };
    const q = db.anchor;
    for (const c of sim.chain?.chains ?? []) {
      if (chainHotTicks(sim, c.id) <= 0) continue;
      for (const [a, b] of chainSegments(sim, c)) {
        const d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x);
        if (Math.abs(d) < 1e-9) continue;
        const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d;
        if (t >= 0 && t <= 1) {
          return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        }
      }
    }
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.fx.clear();
    const inView = (x: number, w = 0): boolean =>
      x + w > view.x - 100 && x < view.x + view.width + 100;
    this.drawBraziers(sim, inView);
    this.drawWalls(sim, inView);
    this.drawHotChains(sim);
    this.drawBombs(sim);
    this.drawBlasts(dtSec);
    this.drawSparks(dtSec);
  }

  /** A wall basket under each flame zone: roaring flames, or banked embers. */
  private drawBraziers(
    sim: SimulationState,
    inView: (x: number, w?: number) => boolean
  ): void {
    const g = this.back;
    const f = this.fx;
    for (const b of this.braziers) {
      if (!inView(b.x, b.w)) continue;
      const lit = brazierLit(sim, b);
      const bowlY = b.y + b.h - 6;
      // The iron basket and its wall bracket.
      g.fillStyle(IRON_DARK, 1);
      g.fillTriangle(b.x, bowlY, b.x + b.w, bowlY, b.x + b.w / 2, bowlY + 14);
      g.fillStyle(IRON, 1);
      g.fillRect(b.x - 2, bowlY - 3, b.w + 4, 4);
      g.fillRect(b.x + b.w / 2 - 2, bowlY + 10, 4, 10);
      if (!lit) {
        for (let i = 0; i < 4; i += 1) {
          const glow = 0.35 + 0.2 * Math.sin(this.clock * 3 + i * 1.7);
          g.fillStyle(EMBER, glow);
          g.fillCircle(b.x + 7 + i * ((b.w - 14) / 3), bowlY - 2, 3);
        }
        continue;
      }
      // Flames: a few flickering tongues filling the zone.
      f.fillStyle(FLAME_OUTER, 0.16);
      f.fillEllipse(b.x + b.w / 2, b.y + b.h / 2, b.w + 18, b.h + 14);
      const tongues = 5;
      for (let i = 0; i < tongues; i += 1) {
        const cx = b.x + 4 + ((b.w - 8) * i) / (tongues - 1);
        const t = this.clock * 9 + i * 1.9;
        const h = b.h * (0.55 + 0.3 * Math.sin(t) + 0.15 * Math.sin(t * 2.3));
        const sway = 3 * Math.sin(t * 0.7);
        f.fillStyle(FLAME_OUTER, 0.85);
        f.fillTriangle(cx - 6, bowlY, cx + 6, bowlY, cx + sway, bowlY - h);
        f.fillStyle(FLAME_MID, 0.9);
        f.fillTriangle(
          cx - 3.5,
          bowlY,
          cx + 3.5,
          bowlY,
          cx + sway * 0.6,
          bowlY - h * 0.7
        );
        f.fillStyle(FLAME_CORE, 0.9);
        f.fillTriangle(cx - 1.5, bowlY, cx + 1.5, bowlY, cx, bowlY - h * 0.4);
      }
      if (Math.random() < 0.12) {
        this.sparks.push({
          x: b.x + Math.random() * b.w,
          y: b.y + 6,
          vx: (Math.random() - 0.5) * 20,
          vy: -60 - Math.random() * 40,
          age: 0,
          life: 0.6,
          size: 1.2,
          color: FLAME_MID,
        });
      }
    }
  }

  /** Cracked masonry (drawn in code when the art isn't loaded). */
  private drawWalls(
    sim: SimulationState,
    inView: (x: number, w?: number) => boolean
  ): void {
    if (this.wallTiles.size > 0) {
      for (const [id, tiles] of this.wallTiles) {
        const up = !sim.fire?.broken[id];
        for (const t of tiles) t.setVisible(up);
      }
      return;
    }
    const g = this.back;
    for (const w of this.walls) {
      if (!inView(w.x, w.w)) continue;
      if (sim.fire?.broken[w.id]) {
        g.fillStyle(0x3a3048, 1);
        g.fillTriangle(
          w.x - 10,
          w.y + w.h,
          w.x + w.w + 10,
          w.y + w.h,
          w.x + w.w / 2,
          w.y + w.h - 16
        );
        continue;
      }
      g.fillStyle(0x4a4060, 1);
      g.fillRect(w.x, w.y, w.w, w.h);
      g.lineStyle(1.5, 0x2a2238, 1);
      for (let y = w.y + 12; y < w.y + w.h; y += 12) {
        g.lineBetween(w.x, y, w.x + w.w, y);
      }
      g.lineStyle(1.5, 0xff8a3a, 0.7);
      g.lineBetween(w.x + 6, w.y + 8, w.x + w.w / 2, w.y + w.h / 2);
      g.lineBetween(
        w.x + w.w / 2,
        w.y + w.h / 2,
        w.x + w.w - 8,
        w.y + w.h - 10
      );
    }
  }

  /** Chains warming in a flame, and orange-hot ones. */
  private drawHotChains(sim: SimulationState): void {
    const f = this.fx;
    for (const c of sim.chain?.chains ?? []) {
      if (c.phase !== 'attached' && c.phase !== 'tied') continue;
      const hot = chainHotTicks(sim, c.id) > 0;
      const heat = sim.fire?.heat[c.id] ?? 0;
      if (!hot && heat <= 0) continue;
      const k = hot ? 1 : heat / HOT_HEAT_TICKS;
      const pulse = 0.75 + 0.25 * Math.sin(this.clock * 14);
      for (const [a, b] of chainSegments(sim, c)) {
        f.lineStyle(8, HOT, 0.22 * k * pulse);
        f.lineBetween(a.x, a.y, b.x, b.y);
        f.lineStyle(3, hot ? HOT_CORE : HOT, 0.55 * k);
        f.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  /** Barrels, their fuse dial and blast ring once lit. */
  private drawBombs(sim: SimulationState): void {
    const f = this.fx;
    for (const b of this.bombs) {
      const c = sim.crates.find((x) => x.id === b.id);
      const img = this.barrels.get(b.id);
      if (!c) {
        img?.setVisible(false);
        continue;
      }
      const cx = c.x + c.size / 2;
      const cy = c.y + c.size / 2;
      const fuse = sim.fire?.fuses[b.id];
      const lit = fuse !== undefined;
      if (img) {
        const key = !lit
          ? BOMB_IDLE
          : fuse < 60
            ? BOMB_GLOW
            : BOMB_FUSE[Math.floor(this.clock * 8) % 2]!;
        if (img.texture.key !== key && this.scene.textures.exists(key)) {
          img.setTexture(key);
          img.setScale(BARREL_W / img.width);
        }
        img.setPosition(cx, c.y + c.size + 2);
      } else {
        this.back.fillStyle(0x6a4628, 1);
        this.back.fillRoundedRect(c.x + 2, c.y + 2, c.size - 4, c.size - 2, 8);
        this.back.lineStyle(3, 0x3a3048, 1);
        this.back.lineBetween(c.x + 2, c.y + 12, c.x + c.size - 2, c.y + 12);
        this.back.lineBetween(c.x + 2, c.y + 30, c.x + c.size - 2, c.y + 30);
      }
      if (!lit) continue;
      const left = fuse / BOMB_FUSE_TICKS;
      const urgent = fuse < 60;
      // The fuse dial: what's left of 3 s, round the barrel's clock face.
      f.lineStyle(3, urgent ? RED : FLAME_MID, 0.95);
      f.beginPath();
      f.arc(cx, cy, 16, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      f.strokePath();
      // The blast ring: everything inside it is caught.
      const blink = urgent ? 0.5 + 0.5 * Math.sin(this.clock * 30) : 0.6;
      f.lineStyle(2, RED, 0.55 * blink);
      const dashes = 36;
      for (let i = 0; i < dashes; i += 2) {
        const a0 = (i / dashes) * Math.PI * 2 + this.clock * 0.6;
        const a1 = ((i + 1) / dashes) * Math.PI * 2 + this.clock * 0.6;
        f.lineBetween(
          cx + Math.cos(a0) * BLAST_RADIUS,
          cy + Math.sin(a0) * BLAST_RADIUS,
          cx + Math.cos(a1) * BLAST_RADIUS,
          cy + Math.sin(a1) * BLAST_RADIUS
        );
      }
      if (Math.random() < 0.3) {
        this.sparks.push({
          x: cx + 6,
          y: c.y - 6,
          vx: (Math.random() - 0.5) * 50,
          vy: -40 - Math.random() * 50,
          age: 0,
          life: 0.35,
          size: 1.3,
          color: FLAME_CORE,
        });
      }
    }
  }

  private drawBlasts(dtSec: number): void {
    const f = this.fx;
    for (let i = this.blasts.length - 1; i >= 0; i -= 1) {
      const b = this.blasts[i]!;
      b.age += dtSec;
      const t = b.age / 0.5;
      if (t >= 1) {
        b.img?.destroy();
        this.blasts.splice(i, 1);
        continue;
      }
      f.fillStyle(FLAME_CORE, 0.5 * (1 - t));
      f.fillCircle(b.x, b.y, 18 + 40 * t);
      f.lineStyle(4, FLAME_OUTER, 0.8 * (1 - t));
      f.strokeCircle(b.x, b.y, BLAST_RADIUS * Math.min(1, t * 1.6));
      b.img
        ?.setAlpha(1 - t)
        .setScale((BLAST_W / (b.img.width || 1)) * (0.8 + 0.3 * t));
    }
  }

  private drawSparks(dtSec: number): void {
    const f = this.fx;
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vy += 300 * dtSec;
      f.fillStyle(s.color, 0.9 * (1 - s.age / s.life));
      f.fillCircle(s.x, s.y, s.size);
    }
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        age: 0,
        life: 0.35 + Math.random() * 0.3,
        size: 1.5 + Math.random(),
        color,
      });
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.fx.destroy();
    for (const img of this.barrels.values()) img.destroy();
    for (const tiles of this.wallTiles.values()) {
      for (const t of tiles) t.destroy();
    }
    for (const img of this.rubble) img.destroy();
    for (const b of this.blasts) b.img?.destroy();
  }
}
