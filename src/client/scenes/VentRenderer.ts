import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import {
  heavyInDrafts,
  ventActive,
  ventForce,
  type VentDef,
} from '../../shared/vents';

type ViewRect = { x: number; y: number; width: number; height: number };

const IRON = 0x2a2530;
const IRON_LIGHT = 0x5b5464;
const BRASS = 0xc9a24a;
const WARM = 0xffd9a0;
const GLOW = 0xffb86b;
const POLLEN = 0xffe27a;
const FLUFF = 0xf6f1e6;

/** A rising speck: pollen or seed-fluff. */
type Mote = {
  vent: number;
  x: number;
  y: number;
  vy: number;
  sway: number;
  age: number;
  life: number;
  fluff: boolean;
};

const GRAVITY = 1150;
const LIFT = 690;

/**
 * Updraft vents (`shared/vents.ts`), code-drawn: an iron floor grate with a
 * brass rim and a warm glow, a shimmering column of rising air, pollen and
 * seed-fluff that ride it up and bob at its top edge, a faint dashed bob
 * line with chevrons there; a hidden vent shows only a thin trickle of
 * fluff. A dead vent (another segment) is a cold grate. Iron, stone and
 * ferals standing in a live column get a "too heavy for the draft" tag.
 * Presentation only: the engine owns every rule.
 */
export class VentRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly grate: Phaser.GameObjects.Graphics;
  private readonly tags: Phaser.GameObjects.Text[] = [];
  private readonly vents: VentDef[];
  private motes: Mote[] = [];
  private spawnClock: number[];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.vents?.length ?? 0) > 0;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelDef
  ) {
    this.vents = level.vents ?? [];
    this.spawnClock = this.vents.map((_, i) => i * 0.07);
    this.back = scene.add.graphics().setDepth(9.4);
    this.grate = scene.add.graphics().setDepth(10.7);
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const { back, grate } = this;
    back.clear();
    grate.clear();
    this.vents.forEach((v, i) => {
      const live = ventActive(v, sim.segment);
      const r = v.rect;
      const seen =
        r.x + r.w > view.x - 40 &&
        r.x < view.x + view.width + 40 &&
        r.y + r.h > view.y - 40 &&
        r.y < view.y + view.height + 40;
      if (live) this.spawn(i, v, dtSec);
      if (!seen) return;
      if (!v.hidden) {
        if (live) this.drawColumn(v);
        this.drawGrate(v, live);
      }
    });
    this.stepMotes(dtSec);
    this.drawTags(sim);
  }

  /** The column: warm haze, swaying heat lines, the bob line at its top. */
  private drawColumn(v: VentDef): void {
    const { back } = this;
    const r = v.rect;
    const t = this.clock;
    const bands = 6;
    for (let k = 0; k < bands; k += 1) {
      const y0 = r.y + (r.h * k) / bands;
      const alpha = 0.03 + 0.05 * (k / (bands - 1));
      back.fillStyle(WARM, alpha);
      back.fillRect(r.x, y0, r.w, r.h / bands + 1);
    }
    // Heat lines: thin wavering verticals drifting up.
    const lines = Math.max(2, Math.round(r.w / 20));
    back.lineStyle(1.5, WARM, 0.16);
    for (let k = 0; k < lines; k += 1) {
      const baseX = r.x + ((k + 0.5) * r.w) / lines;
      back.beginPath();
      for (let s = 0; s <= 12; s += 1) {
        const y = r.y + r.h - (r.h * s) / 12;
        const x = baseX + Math.sin(t * 3.1 + k * 1.7 + (y / 38) * 1.3) * 3.5;
        if (s === 0) back.moveTo(x, y);
        else back.lineTo(x, y);
      }
      back.strokePath();
    }
    // The bob line: where riders float.
    back.lineStyle(1, WARM, 0.45);
    for (let x = r.x + 2; x < r.x + r.w - 2; x += 10) {
      back.lineBetween(x, r.y, Math.min(x + 5, r.x + r.w - 2), r.y);
    }
    const chev = Math.max(1, Math.floor(r.w / 40));
    back.lineStyle(1.5, WARM, 0.5);
    for (let k = 0; k < chev; k += 1) {
      const cx = r.x + ((k + 0.5) * r.w) / chev;
      const cy = r.y - 6 - ((t * 10 + k * 4) % 6);
      back.lineBetween(cx - 4, cy + 3, cx, cy);
      back.lineBetween(cx, cy, cx + 4, cy + 3);
    }
  }

  /** The grate in the floor: iron bars, brass rim, a glow while it blows. */
  private drawGrate(v: VentDef, live: boolean): void {
    const { grate } = this;
    const r = v.rect;
    const bottom = r.y + r.h;
    if (live) {
      const pulse = 0.25 + 0.1 * Math.sin(this.clock * 4);
      grate.fillStyle(GLOW, pulse);
      grate.fillRect(r.x + 2, bottom - 10, r.w - 4, 8);
    }
    grate.fillStyle(IRON, 1);
    grate.fillRect(r.x - 3, bottom - 3, r.w + 6, 6);
    grate.lineStyle(2, BRASS, 0.9);
    grate.strokeRect(r.x - 3, bottom - 3, r.w + 6, 6);
    grate.lineStyle(2, live ? IRON_LIGHT : IRON, 1);
    for (let x = r.x + 6; x < r.x + r.w - 2; x += 8) {
      grate.lineBetween(x, bottom - 2, x, bottom + 2);
    }
  }

  /** New specks at the grate (a trickle from a hidden vent). */
  private spawn(i: number, v: VentDef, dtSec: number): void {
    const r = v.rect;
    const every = v.hidden ? 0.45 : Math.max(0.05, 0.6 / (r.w / 20));
    this.spawnClock[i] = (this.spawnClock[i] ?? 0) + dtSec;
    while ((this.spawnClock[i] ?? 0) >= every) {
      this.spawnClock[i] = (this.spawnClock[i] ?? 0) - every;
      if (this.motes.length > 260) return;
      const fluff = v.hidden || Math.random() < 0.4;
      this.motes.push({
        vent: i,
        x: r.x + 4 + Math.random() * (r.w - 8),
        y: r.y + r.h - 4,
        vy: -20 - Math.random() * 40,
        sway: Math.random() * Math.PI * 2,
        age: 0,
        life: 3 + Math.random() * 3,
        fluff,
      });
    }
  }

  /** Specks ride the draft (a gentler copy of the engine's) and bob on top. */
  private stepMotes(dtSec: number): void {
    const { back } = this;
    const kept: Mote[] = [];
    for (const m of this.motes) {
      m.age += dtSec;
      if (m.age >= m.life) continue;
      const v = this.vents[m.vent];
      if (!v) continue;
      const cap = ventForce(v) * (m.fluff ? 0.45 : 0.6);
      const inside = m.y > v.rect.y;
      m.vy = inside
        ? Math.max(m.vy - LIFT * 0.25 * dtSec, -cap)
        : m.vy + GRAVITY * 0.12 * dtSec;
      m.y += m.vy * dtSec;
      m.sway += dtSec * (m.fluff ? 2.2 : 3.4);
      const x = m.x + Math.sin(m.sway) * (m.fluff ? 5 : 2.5);
      const fade = Math.min(1, m.age / 0.4, (m.life - m.age) / 0.8);
      if (m.fluff) {
        back.lineStyle(1, FLUFF, 0.75 * fade);
        back.lineBetween(x - 2.5, m.y, x + 2.5, m.y);
        back.lineBetween(x, m.y - 2.5, x, m.y + 2.5);
        back.lineBetween(x - 1.8, m.y - 1.8, x + 1.8, m.y + 1.8);
      } else {
        back.fillStyle(POLLEN, 0.85 * fade);
        back.fillCircle(x, m.y, 1.4);
      }
      kept.push(m);
    }
    this.motes = kept;
  }

  /** "too heavy for the draft" over iron, stone and ferals in a column. */
  private drawTags(sim: SimulationState): void {
    const heavy = heavyInDrafts(sim);
    while (this.tags.length < heavy.length) {
      this.tags.push(
        this.scene.add
          .text(0, 0, 'too heavy for the draft', {
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: '11px',
            fontStyle: '800',
            color: '#2a1d10',
            backgroundColor: '#ffd9a0',
            padding: { x: 5, y: 2 },
          })
          .setOrigin(0.5, 1)
          .setDepth(22)
          .setResolution(2)
      );
    }
    this.tags.forEach((tag, k) => {
      const at = heavy[k];
      tag.setVisible(Boolean(at));
      if (at) tag.setPosition(at.x, at.y - 6);
    });
  }

  public destroy(): void {
    this.back.destroy();
    this.grate.destroy();
    for (const t of this.tags) t.destroy();
    this.motes = [];
  }
}
