import * as Phaser from 'phaser';
import {
  cisternLevels,
  cisternNature,
  type CisternDef,
  type CisternNature,
  type ValveDef,
} from '../../shared/cisterns';
import type { LevelDef, LeverDef, Point, WaterDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { waterSurfaceY, type CurrentDef } from '../../shared/water';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Bubble = {
  x: number;
  y: number;
  vy: number;
  r: number;
  age: number;
  life: number;
};

const BRASS = 0xe3b85a;
const BRASS_DARK = 0x8a6a2a;
const IRON = 0x2e2a44;
const SLOT = 0x0b0719;
const CLEAN = 0x4aa3ff;
const LIVE = 0x5ef2ff;
const EMPTY = 0x2a2840;
const FOAM = 0xdff9ff;
const GREY = 0xb9b4cc;
const GAUGE_W = 8;
const GAUGE_H = 48;
const PLATE_W = 70;
const PLATE_H = 24;

/**
 * Linked cisterns (`shared/cisterns.ts`), drawn: a brass valve plate by each
 * valve's lever with a lamp for each end (blue clean, cyan live, dark empty)
 * and the valve's name, a level gauge on each side of every cistern, the
 * cistern's name on its wall, a cyan glow and crackle over live cisterns, a
 * guide rail under currents that run while a cistern fills, a flow burst on
 * `valve-flow` and a gurgle puff on `valve-gurgle`. Presentation only; the
 * water itself is `WaterRenderer`'s.
 */
export class CisternRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly cisterns: CisternDef[];
  private readonly valves: ValveDef[];
  private readonly guides: CurrentDef[];
  private readonly plates = new Map<string, Point>();
  private readonly texts: Phaser.GameObjects.Text[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private bubbles: Bubble[] = [];
  private clock = 0;
  private seed = 7;

  public static wanted(level: LevelDef): boolean {
    return Boolean(level.cisterns?.length);
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.cisterns = level.cisterns ?? [];
    this.valves = level.valves ?? [];
    this.guides = (level.currents ?? []).filter(
      (c) => c.activeWhileFilling !== undefined
    );
    this.g = scene.add.graphics().setDepth(11);
    this.fx = scene.add.graphics().setDepth(22);
    for (const v of this.valves) {
      const lever = (level.levers ?? []).find((l) => l.id === v.leverId);
      if (!lever) continue;
      const at = this.plateSpot(lever);
      this.plates.set(v.id, at);
      this.texts.push(
        this.text(
          `${v.id}  ${v.a.toUpperCase()} ⇄ ${v.b.toUpperCase()}`,
          at.x,
          at.y - PLATE_H / 2 + 2,
          '#f6e7c1',
          '9px'
        ).setOrigin(0.5, 0)
      );
    }
    for (const c of this.cisterns) {
      const w = this.water(c);
      if (!w) continue;
      this.texts.push(
        this.text(c.id.toUpperCase(), w.x + w.width - 30, w.y + 8, '#c9c3e6')
          .setOrigin(1, 0)
          .setAlpha(0.55)
      );
    }
  }

  public onEvent(ev: string): void {
    const [kind, id, load, from, to] = ev.split(':');
    if (kind !== 'valve-flow' && kind !== 'valve-gurgle') return;
    const at = id ? this.plates.get(id) : undefined;
    if (!at) return;
    if (kind === 'valve-gurgle') {
      soundManager.playCrumbleShake();
      this.label('gurgle…', at.x, at.y - PLATE_H, GREY);
      for (let i = 0; i < 10; i += 1) this.bubble(at.x, at.y, 0.6);
      return;
    }
    soundManager.playSwitchOn();
    const live =
      (this.level.loads ?? []).find((l) => l.id === load)?.lethal ===
      'electric';
    this.label(
      `${(from ?? '').toUpperCase()} → ${(to ?? '').toUpperCase()}`,
      at.x,
      at.y - PLATE_H,
      live ? LIVE : CLEAN
    );
    for (const c of [from, to]) {
      const def = this.cisterns.find((x) => x.id === c);
      const w = def ? this.water(def) : undefined;
      if (!def || !w) continue;
      const bed = cisternLevels(this.level, def)[1];
      for (let i = 0; i < 24; i += 1) {
        this.bubble(w.x + this.rand() * w.width, bed - 4, 1.2);
      }
    }
  }

  public update(sim: SimulationState, dt: number, view: ViewRect): void {
    this.clock += dt;
    this.g.clear();
    this.fx.clear();
    for (const c of this.cisterns) {
      const w = this.water(c);
      if (!w) continue;
      const nature = cisternNature(sim, c.id);
      if (!this.visible(w.x, w.y, w.width, w.height, view)) continue;
      if (nature === 'live') this.drawLive(sim, c, w);
      this.drawGauge(sim, c, w, nature, w.x + 10);
      this.drawGauge(sim, c, w, nature, w.x + w.width - 10);
    }
    for (const v of this.valves) {
      const at = this.plates.get(v.id);
      if (!at || !this.visible(at.x - 60, at.y - 40, 120, 80, view)) continue;
      this.drawPlate(
        at,
        cisternNature(sim, v.a),
        cisternNature(sim, v.b),
        sim.cisterns?.holds[v.a] != null,
        sim.cisterns?.holds[v.b] != null
      );
    }
    for (const c of this.guides) this.drawGuide(sim, c);
    this.drawBubbles(dt);
  }

  private water(c: CisternDef): WaterDef | undefined {
    return (this.level.water ?? []).find((w) => w.id === c.waterId);
  }

  /** Over the lever, or on the wall under its floor if a slab is in the way. */
  private plateSpot(lever: LeverDef): Point {
    const above = { x: lever.x, y: lever.y - 70 };
    const blocked = this.level.platforms.some(
      (p) =>
        p.style !== 'ledge' &&
        above.x + PLATE_W / 2 > p.x &&
        above.x - PLATE_W / 2 < p.x + p.width &&
        above.y + PLATE_H / 2 > p.y &&
        above.y - PLATE_H / 2 < p.y + p.height
    );
    return blocked ? { x: lever.x, y: lever.y + 26 } : above;
  }

  private visible(
    x: number,
    y: number,
    w: number,
    h: number,
    view: ViewRect
  ): boolean {
    return (
      x + w > view.x - 40 &&
      x < view.x + view.width + 40 &&
      y + h > view.y - 40 &&
      y < view.y + view.height + 40
    );
  }

  private colour(n: CisternNature): number {
    return n === 'live' ? LIVE : n === 'clean' ? CLEAN : EMPTY;
  }

  /** The valve plate: a lamp for each end, an arrow between them. */
  private drawPlate(
    at: Point,
    a: CisternNature,
    b: CisternNature,
    aHolds: boolean,
    bHolds: boolean
  ): void {
    const g = this.g;
    const x = at.x - PLATE_W / 2;
    const y = at.y - PLATE_H / 2;
    g.fillStyle(BRASS_DARK, 0.95);
    g.fillRoundedRect(x - 2, y - 2, PLATE_W + 4, PLATE_H + 4, 4);
    g.fillStyle(IRON, 0.95);
    g.fillRoundedRect(x, y, PLATE_W, PLATE_H, 3);
    // The pipe across the plate.
    g.fillStyle(SLOT, 0.9);
    g.fillRect(x + 12, y + 15, PLATE_W - 24, 4);
    const pulse = 0.65 + 0.35 * Math.abs(Math.sin(this.clock * 7));
    const lamp = (lx: number, n: CisternNature, holds: boolean): void => {
      g.fillStyle(SLOT, 1);
      g.fillCircle(lx, y + 17, 6);
      g.fillStyle(
        this.colour(n),
        n === 'live' ? pulse : n === 'empty' ? 1 : 0.95
      );
      g.fillCircle(lx, y + 17, 4.5);
      if (holds) {
        g.lineStyle(1.5, BRASS, 0.9);
        g.strokeCircle(lx, y + 17, 6.5);
      }
    };
    lamp(x + 8, a, aHolds);
    lamp(x + PLATE_W - 8, b, bHolds);
    // Which way a flip would send a load (exactly one side holding one).
    if (aHolds !== bHolds) {
      const dir = aHolds ? 1 : -1;
      const cx = at.x;
      const cy = y + 17;
      g.fillStyle(BRASS, 0.9);
      g.fillTriangle(
        cx - 5 * dir,
        cy - 4,
        cx - 5 * dir,
        cy + 4,
        cx + 5 * dir,
        cy
      );
    }
  }

  /** A gauge tube: how full the cistern is, its colour its load's nature. */
  private drawGauge(
    sim: SimulationState,
    c: CisternDef,
    w: WaterDef,
    nature: CisternNature,
    gx: number
  ): void {
    const g = this.g;
    const [full, empty] = cisternLevels(this.level, c);
    const y = waterSurfaceY(sim, c.waterId) ?? empty;
    const frac = empty === full ? 0 : (empty - y) / (empty - full);
    const top = Math.min(empty, w.y + w.height) - GAUGE_H - 10;
    const x = gx - GAUGE_W / 2;
    g.fillStyle(SLOT, 0.85);
    g.fillRoundedRect(x - 2, top - 2, GAUGE_W + 4, GAUGE_H + 4, 3);
    g.fillStyle(EMPTY, 0.9);
    g.fillRect(x, top, GAUGE_W, GAUGE_H);
    const fill = Math.max(0, Math.min(1, frac)) * GAUGE_H;
    g.fillStyle(this.colour(nature === 'empty' ? 'clean' : nature), 0.95);
    g.fillRect(x, top + GAUGE_H - fill, GAUGE_W, fill);
    g.lineStyle(1, BRASS, 0.8);
    g.lineBetween(x - 2, top, x + GAUGE_W + 2, top);
    const holds = sim.cisterns?.holds[c.id] != null;
    const target = holds ? full : empty;
    if (Math.abs(target - y) > 0.5) {
      const s = target < y ? -1 : 1;
      const ay = top + GAUGE_H / 2;
      g.fillStyle(BRASS, 0.6 + 0.4 * Math.abs(Math.sin(this.clock * 6)));
      g.fillTriangle(gx - 4, ay - 3 * s, gx + 4, ay - 3 * s, gx, ay + 4 * s);
    }
  }

  /** Live water: a cyan glow and forks of current that jump every 3 frames. */
  private drawLive(sim: SimulationState, c: CisternDef, w: WaterDef): void {
    const surface = waterSurfaceY(sim, c.waterId) ?? w.y + w.height;
    const bed = w.y + w.height;
    const h = bed - surface;
    if (h <= 0.5) return;
    const g = this.fx;
    g.fillStyle(LIVE, 0.1 + 0.05 * Math.sin(this.clock * 9));
    g.fillRect(w.x, surface, w.width, h);
    g.lineStyle(2.5, 0x8ff8ff, 0.8);
    g.lineBetween(w.x, surface, w.x + w.width, surface);
    const frame = Math.floor(this.clock * 20);
    const rnd = (k: number): number => {
      const v = Math.sin(frame * 7.13 + w.x * 0.37 + k * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    };
    g.lineStyle(1.5, 0xe8fdff, 0.9);
    for (let i = 0; i < Math.max(2, Math.round(w.width / 110)); i += 1) {
      if (rnd(i * 10) < 0.3) continue;
      let x = w.x + rnd(i * 10 + 1) * w.width;
      let y = surface + rnd(i * 10 + 2) * Math.min(h, 60);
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
  }

  /** A guide channel: a brass rail along the current's floor, lit while it runs. */
  private drawGuide(sim: SimulationState, c: CurrentDef): void {
    const g = this.g;
    const id = c.activeWhileFilling ?? '';
    const lv = sim.waterLevels?.[id];
    const running = lv !== undefined && lv.surfaceY < lv.prevY;
    const y = c.y + c.height - 6;
    g.lineStyle(3, running ? BRASS : BRASS_DARK, running ? 0.95 : 0.6);
    g.lineBetween(c.x, y, c.x + c.width, y);
    const dir = Math.sign(c.vx) || 1;
    const shift = running ? (this.clock * 60) % 40 : 0;
    for (let s = 0; s < c.width; s += 40) {
      const x = dir > 0 ? c.x + s + shift : c.x + c.width - s - shift;
      if (x < c.x + 4 || x > c.x + c.width - 4) continue;
      g.lineBetween(x - dir * 5, y - 4, x, y);
    }
  }

  private bubble(x: number, y: number, life: number): void {
    this.bubbles.push({
      x: x + (this.rand() - 0.5) * 16,
      y,
      vy: -40 - this.rand() * 60,
      r: 1 + this.rand() * 2.5,
      age: 0,
      life: life * (0.6 + this.rand() * 0.6),
    });
    if (this.bubbles.length > 200) this.bubbles.splice(0, 50);
  }

  private drawBubbles(dt: number): void {
    const fx = this.fx;
    this.bubbles = this.bubbles.filter((b) => {
      b.age += dt;
      b.y += b.vy * dt;
      if (b.age >= b.life) return false;
      fx.lineStyle(1, FOAM, 0.7 * (1 - b.age / b.life));
      fx.strokeCircle(b.x, b.y, b.r);
      return true;
    });
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private text(
    s: string,
    x: number,
    y: number,
    color: string,
    size = '11px'
  ): Phaser.GameObjects.Text {
    return this.scene.add
      .text(x, y, s, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: size,
        fontStyle: '900',
        color,
      })
      .setDepth(11)
      .setResolution(2);
  }

  private label(text: string, x: number, y: number, color: number): void {
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2);
    this.labels.push(t);
    this.scene.tweens.add({
      targets: t,
      y: y - 24,
      alpha: 0,
      delay: 600,
      duration: 450,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== t);
        t.destroy();
      },
    });
  }

  public destroy(): void {
    this.g.destroy();
    this.fx.destroy();
    for (const t of this.texts) t.destroy();
    for (const t of this.labels) t.destroy();
    this.labels = [];
    this.bubbles = [];
  }
}
