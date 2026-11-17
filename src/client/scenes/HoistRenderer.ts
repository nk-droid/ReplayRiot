import * as Phaser from 'phaser';
import { CHAIN_TIER_LENGTH } from '../../shared/chain';
import type { LevelDef } from '../../shared/levels';
import {
  gatePlatforms,
  pulleyChainOn,
  pulleyRingPoint,
  type GateDef,
  type PulleyDef,
} from '../../shared/pulleys';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/** `chain-atlas.png` cells used here (160 px cells; see ChainRenderer). */
const ATLAS = 'chain-atlas';
const PULLEY_FRAME = 13;
const PULLEY_ART_W = 75;
const RING_FRAME = 7;
const RING_ART_W = 68;
const LINK_TAUT_FRAME = 22;
const LINK_ECHO_FRAME = 2;
const LINK_ART_W = 156;
/** Wheels are drawn this wide (the art is 75 px: ≤ half its size). */
const WHEEL_W = 28;
const LINK_LEN = 12;
const LINK_PITCH = 9;

const IRON_DARK = 0x221a33;
const IRON = 0x4a3f63;
const IRON_LIGHT = 0x7c76a0;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0x9c7430;
const CYAN = 0x38e0ff;
/** The drowned bell (stage 87): dark bronze, verdigris, barnacles. */
const BELL_DARK = 0x3b2a1a;
const BELL = 0x6b4a2b;
const BELL_LIGHT = 0x9a7446;
const BELL_CRACK = 0x140d07;
const VERDIGRIS = 0x4f8a72;
const BARNACLE = 0xd8cfb2;

/**
 * Pulleys and the loads they lift (`shared/pulleys.ts`), drawn: brass
 * wheels on brackets (a glint when your chain can reach one), portcullises
 * with their lift rings, the far run of a chain over a wheel down to its
 * load, the brass hoist band behind a crate hoist, Fixed load rings, and
 * the rust chain from a counterweight's last wheel down to its gate.
 * Presentation only: the engine owns every rule.
 */
export class HoistRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly hasArt: boolean;
  private readonly pulleys: PulleyDef[];
  private readonly gates: GateDef[];
  private wheels = new Map<string, Phaser.GameObjects.Image>();
  private rings: Phaser.GameObjects.Image[] = [];
  private links: Phaser.GameObjects.Image[] = [];
  /** Wheel spin (radians) by id: it turns as its far segment changes. */
  private spin = new Map<string, number>();
  private lastFar = new Map<string, number>();
  private clock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.pulleys = level.pulleys ?? [];
    this.gates = level.gates ?? [];
    this.back = scene.add.graphics().setDepth(12.6);
    this.front = scene.add.graphics().setDepth(17.4);
    this.hasArt = scene.textures.exists(ATLAS);
    if (!this.hasArt) return;
    for (const p of this.pulleys) {
      // A Heavy load's handle is a ring; the wheels are on its own chain.
      if (p.load.kind === 'heavy') {
        (p.load.via ?? []).forEach((v, i) => {
          this.wheels.set(
            `${p.id}:via${i}`,
            scene.add
              .image(v.x, v.y, ATLAS, PULLEY_FRAME)
              .setScale(WHEEL_W / PULLEY_ART_W)
              .setDepth(17.3)
          );
        });
        continue;
      }
      this.wheels.set(
        p.id,
        scene.add
          .image(p.x, p.y, ATLAS, PULLEY_FRAME)
          .setScale(WHEEL_W / PULLEY_ART_W)
          .setDepth(17.3)
      );
      if (p.load.kind === 'ring') {
        this.rings.push(
          scene.add
            .image(p.load.ring.x, p.load.ring.y + 2, ATLAS, RING_FRAME)
            .setScale(16 / RING_ART_W)
            .setDepth(12.9)
        );
      }
    }
  }

  public onEvent(ev: string): void {
    const kind = ev.split(':')[0];
    if (kind === 'gate-lift') soundManager.playClockTick();
    else if (kind === 'gate-shut') soundManager.playDrawbridgeSlam();
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    const f = this.front;
    g.clear();
    f.clear();
    const inView = (x: number, w = 0): boolean =>
      x + w > view.x - 80 && x < view.x + view.width + 80;
    this.drawMarks(sim, g, inView);
    this.drawGates(sim, g, inView);
    this.drawHeavy(sim, g, f, inView);
    this.drawWheels(sim, g, f);
    this.drawFarRuns(sim);
    if (this.level.id === 'the-lightning-organ') {
      this.drawOrganHarmonics(sim, g, f);
    }
  }

  /** Stage 50: pipe bridges glow warm amber-cyan and vent rising chord motes when powered. */
  private drawOrganHarmonics(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics
  ): void {
    const powered = sim.chain?.powered ?? {};
    const pipes: Array<{
      sw: string;
      x: number;
      y: number;
      w: number;
      freq: number;
    }> = [
      { sw: 's-a', x: 660, y: 460, w: 120, freq: 1 },
      { sw: 's-b', x: 1400, y: 500, w: 120, freq: 1.33 },
      { sw: 's-c', x: 1700, y: 500, w: 60, freq: 1.5 },
    ];
    for (const p of pipes) {
      if (!powered[p.sw]) continue;
      const pulse = 0.55 + 0.45 * Math.sin(this.clock * 8 * p.freq);
      g.fillStyle(CYAN, 0.18 * pulse);
      g.fillRoundedRect(p.x - 4, p.y - 6, p.w + 8, 30, 6);
      for (let i = 0; i < 4; i += 1) {
        const phase = (this.clock * 0.9 * p.freq + i * 0.25) % 1;
        const nx =
          p.x + ((i + 0.5) / 4) * p.w + Math.sin(phase * Math.PI * 2) * 5;
        const ny = p.y - phase * 48;
        const alpha = (1 - phase) * 0.85;
        f.fillStyle(i % 2 === 0 ? CYAN : BRASS, alpha);
        f.fillCircle(nx, ny, 2.5);
        f.lineStyle(1.4, CYAN, alpha);
        f.lineBetween(nx + 2, ny, nx + 2, ny - 8);
      }
    }
  }

  /** The brass band behind a crate hoist: where its bottom should hang. */
  private drawMarks(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    for (const p of this.pulleys) {
      if (!p.mark || p.load.kind !== 'crate' || !inView(p.x - 40, 80)) continue;
      const id = p.load.id;
      const crate = sim.crates.find((c) => c.id === id);
      const bottom = crate ? crate.y + crate.size : 0;
      const inBand = bottom >= p.mark.top && bottom <= p.mark.bottom;
      const h = p.mark.bottom - p.mark.top;
      g.fillStyle(BRASS_DARK, 0.35);
      g.fillRect(p.x - 34, p.mark.top, 68, h);
      g.lineStyle(2, inBand ? BRASS : BRASS_DARK, inBand ? 1 : 0.8);
      g.lineBetween(p.x - 34, p.mark.top, p.x + 34, p.mark.top);
      g.lineBetween(p.x - 34, p.mark.bottom, p.x + 34, p.mark.bottom);
      // Rivets along the band.
      g.fillStyle(inBand ? BRASS : BRASS_DARK, 1);
      for (let x = p.x - 30; x <= p.x + 30; x += 12) {
        g.fillCircle(x, p.mark.top + 3, 1.3);
        g.fillCircle(x, p.mark.bottom - 3, 1.3);
      }
    }
  }

  /** Portcullises: an iron grate with spiked feet and a brass lift ring. */
  private drawGates(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    const plats = gatePlatforms(sim);
    for (const gate of this.gates) {
      const p = plats.find((x) => x.id === gate.id);
      if (!p || !inView(p.x, p.width)) continue;
      // A Heavy load is a bell, not a portcullis (`drawHeavy`).
      if (this.isHeavy(gate.liftedBy)) continue;
      g.fillStyle(IRON_DARK, 0.9);
      g.fillRect(p.x, p.y, p.width, p.height);
      g.lineStyle(3, IRON, 1);
      const bars = Math.max(2, Math.round(p.width / 7));
      for (let i = 0; i < bars; i += 1) {
        const x = p.x + 3 + ((p.width - 6) * i) / (bars - 1);
        g.lineBetween(x, p.y, x, p.y + p.height);
      }
      g.lineStyle(2, IRON_LIGHT, 1);
      for (let y = p.y + 12; y < p.y + p.height - 4; y += 22) {
        g.lineBetween(p.x, y, p.x + p.width, y);
      }
      // Spiked feet.
      g.fillStyle(IRON_LIGHT, 1);
      for (let i = 0; i < bars; i += 1) {
        const x = p.x + 3 + ((p.width - 6) * i) / (bars - 1);
        g.fillTriangle(
          x - 2.5,
          p.y + p.height - 4,
          x + 2.5,
          p.y + p.height - 4,
          x,
          p.y + p.height + 3
        );
      }
      // A pulley gate's lift ring; a counterweight gate's rust chain.
      const pl = this.pulleys.find((x) => x.id === gate.liftedBy);
      if (pl?.load.kind === 'gate') {
        const ring = pulleyRingPoint(sim, pl.id);
        if (ring) {
          g.lineStyle(2.5, BRASS, 1);
          g.strokeCircle(ring.x, ring.y + 4, 4.5);
        }
      }
      const cw = (this.level.counterweights ?? []).find(
        (x) => x.id === gate.liftedBy
      );
      const top = cw?.pulleys?.[cw.pulleys.length - 1];
      if (top) {
        this.rustLine(g, top, { x: p.x + p.width / 2, y: p.y });
      }
    }
  }

  /** Whether a gate is a Heavy load's (drawn as a bell). */
  private isHeavy(liftedBy: string): boolean {
    return this.pulleys.some(
      (p) => p.id === liftedBy && p.load.kind === 'heavy'
    );
  }

  /**
   * Heavy loads (stage 87): the drowned bell, its own rust chain from the
   * handle over its wheels down to the bell's crown, the wheels turning as
   * it moves, the brass handle ring where it has travelled, and the stop
   * collar at the end of its travel.
   */
  private drawHeavy(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    const plats = gatePlatforms(sim);
    const p = sim.player;
    const tier = this.level.chain?.tier;
    const reach = tier ? CHAIN_TIER_LENGTH[tier] + 40 : 0;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
    for (const pl of this.pulleys) {
      const load = pl.load;
      if (load.kind !== 'heavy') continue;
      const bell = plats.find((x) => x.id === load.id);
      const handle = pulleyRingPoint(sim, pl.id);
      if (!bell || !handle) continue;
      const via = load.via ?? [];
      // The bell's own chain: handle → wheels → the ring on its crown.
      const run = [handle, ...via, { x: bell.x + bell.width / 2, y: bell.y }];
      for (let i = 0; i + 1 < run.length; i += 1) {
        this.rustLine(g, run[i]!, run[i + 1]!);
      }
      // Its wheels turn as the chain runs.
      const far = sim.chain?.pulleys?.[pl.id]?.far ?? 0;
      const was = this.lastFar.get(pl.id) ?? far;
      this.lastFar.set(pl.id, far);
      const turn = (this.spin.get(pl.id) ?? 0) + (was - far) / (WHEEL_W / 2);
      this.spin.set(pl.id, turn);
      via.forEach((v, i) => {
        g.fillStyle(IRON, 1);
        g.fillRect(v.x - 2, v.y - 22, 4, 22);
        g.fillStyle(IRON_LIGHT, 1);
        g.fillRect(v.x - 7, v.y - 24, 14, 4);
        const img = this.wheels.get(`${pl.id}:via${i}`);
        if (img) {
          img.setRotation(turn);
        } else {
          g.fillStyle(BRASS_DARK, 1);
          g.fillCircle(v.x, v.y, WHEEL_W / 2);
          g.fillStyle(BRASS, 1);
          g.fillCircle(v.x, v.y, WHEEL_W / 2 - 3);
          g.fillStyle(IRON_DARK, 1);
          g.fillCircle(v.x, v.y, 3);
        }
      });
      // The handle's travel, and the brass stop collar at its end.
      const t = load.toward;
      g.lineStyle(1, BRASS_DARK, 0.45);
      for (let k = 0; k < 1; k += 0.1) {
        g.lineBetween(
          pl.x + (t.x - pl.x) * k,
          pl.y + (t.y - pl.y) * k,
          pl.x + (t.x - pl.x) * (k + 0.05),
          pl.y + (t.y - pl.y) * (k + 0.05)
        );
      }
      f.fillStyle(BRASS_DARK, 1);
      f.fillRect(t.x - 4, t.y - 8, 8, 16);
      f.fillStyle(BRASS, 1);
      f.fillRect(t.x - 2, t.y - 7, 2, 14);
      // The handle ring (it glints while your chain can reach its hook).
      f.lineStyle(3, BRASS_DARK, 1);
      f.strokeCircle(handle.x, handle.y, 7);
      f.lineStyle(1.5, BRASS, 1);
      f.strokeCircle(handle.x, handle.y, 7);
      if (
        reach > 0 &&
        p.alive &&
        Math.hypot(pl.x - p.x - 14, pl.y - p.y - 19) <= reach
      ) {
        f.lineStyle(2, CYAN, 0.55 * pulse);
        f.strokeCircle(pl.x, pl.y, 11);
      }
      if (inView(bell.x, bell.width)) {
        this.drawBell(g, bell.x, bell.y, bell.width, bell.height);
      }
    }
  }

  /**
   * A cracked, barnacled bronze bell under a flat iron headstock (its top is
   * what you stand on), with its weight painted on the collar: four links.
   */
  private drawBell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const cx = x + w / 2;
    const top = y + 8;
    // Half-width down the body: waist at the shoulder, flaring to the lip.
    const half = (k: number): number => w * (0.3 + 0.06 * k + 0.14 * k ** 4);
    const side = (
      dir: -1 | 1,
      from: number,
      to: number,
      out: Phaser.Math.Vector2[]
    ): void => {
      const n = 10;
      for (let i = 0; i <= n; i += 1) {
        const k =
          dir < 0 ? from + ((to - from) * i) / n : to - ((to - from) * i) / n;
        out.push(
          new Phaser.Math.Vector2(cx + dir * half(k), top + 6 + (h - 14) * k)
        );
      }
    };
    const outline: Phaser.Math.Vector2[] = [
      new Phaser.Math.Vector2(cx - w * 0.24, top),
    ];
    side(-1, 0, 1, outline);
    outline.push(
      new Phaser.Math.Vector2(x, y + h),
      new Phaser.Math.Vector2(x + w, y + h)
    );
    side(1, 0, 1, outline);
    outline.push(new Phaser.Math.Vector2(cx + w * 0.24, top));
    g.fillStyle(BELL_DARK, 1);
    g.fillPoints(outline, true);
    // Light down its left flank.
    const sheen: Phaser.Math.Vector2[] = [
      new Phaser.Math.Vector2(cx - w * 0.2, top + 2),
    ];
    for (let i = 0; i <= 8; i += 1) {
      const k = i / 8;
      sheen.push(
        new Phaser.Math.Vector2(cx - half(k) + 5, top + 6 + (h - 20) * k)
      );
    }
    sheen.push(new Phaser.Math.Vector2(cx - w * 0.12, y + h - 14));
    g.fillStyle(BELL, 1);
    g.fillPoints(sheen, true);
    // Verdigris where the tide has had it.
    const low: Phaser.Math.Vector2[] = [];
    side(-1, 0.55, 1, low);
    side(1, 0.55, 1, low);
    g.fillStyle(VERDIGRIS, 0.4);
    g.fillPoints(low, true);
    // The lip, crusted with barnacles.
    g.fillStyle(BELL_LIGHT, 1);
    g.fillRect(x + 1, y + h - 6, w - 2, 4);
    g.fillStyle(BARNACLE, 1);
    for (let bx = x + 4; bx < x + w - 2; bx += 7) {
      const r = (bx - x) % 3 === 0 ? 2.4 : 1.6;
      g.fillCircle(bx, y + h - 5 - ((bx - x) % 2), r);
    }
    for (const [dx, dy] of [
      [-22, -18],
      [-18, -14],
      [16, -20],
      [24, -13],
      [-6, -11],
    ] as const) {
      g.fillCircle(cx + dx, y + h + dy, 1.5);
    }
    // The crack, from the lip up into the waist.
    g.lineStyle(1.5, BELL_CRACK, 1);
    g.beginPath();
    g.moveTo(cx + 12, y + h - 2);
    g.lineTo(cx + 7, y + h - 16);
    g.lineTo(cx + 11, y + h - 26);
    g.lineTo(cx + 4, y + h - 40);
    g.strokePath();
    // The collar band and its four painted links: Heavy, two chains.
    const band = top + 16;
    g.lineStyle(2, BRASS_DARK, 1);
    g.lineBetween(cx - half(0.12), band + 6, cx + half(0.12), band + 6);
    g.lineStyle(2, BRASS, 1);
    for (let i = 0; i < 4; i += 1) {
      const lx = cx - 15 + i * 10;
      if (i % 2 === 0) g.strokeEllipse(lx, band, 9, 6);
      else g.strokeEllipse(lx, band, 6, 9);
    }
    // The headstock (a flat iron yoke) and the ring its chain hangs from.
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(x + 6, y, w - 12, 9);
    g.fillStyle(IRON_LIGHT, 1);
    g.fillRect(x + 6, y, w - 12, 2);
    g.lineStyle(2.5, BRASS, 1);
    g.strokeCircle(cx, y - 3, 3.5);
  }

  /** A dull rust-iron chain line (scenery, as in ChainRenderer). */
  private rustLine(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number }
  ): void {
    g.lineStyle(4, 0x4a2e2a, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(2, 0xa8653f, 0.9);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.floor(len / 10));
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      g.lineBetween(
        a.x + (b.x - a.x) * t0,
        a.y + (b.y - a.y) * t0,
        a.x + (b.x - a.x) * t1,
        a.y + (b.y - a.y) * t1
      );
    }
  }

  /** Wheels on their brackets; they turn as the load moves and glint in reach. */
  private drawWheels(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics
  ): void {
    const tier = this.level.chain?.tier;
    const p = sim.player;
    const reach = tier ? CHAIN_TIER_LENGTH[tier] + 40 : 0;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
    for (const pl of this.pulleys) {
      if (pl.load.kind === 'heavy') continue;
      // Bracket arm up to the stone above.
      g.fillStyle(IRON, 1);
      g.fillRect(pl.x - 2, pl.y - 22, 4, 22);
      g.fillStyle(IRON_LIGHT, 1);
      g.fillRect(pl.x - 7, pl.y - 24, 14, 4);
      const far = sim.chain?.pulleys?.[pl.id]?.far ?? 0;
      const was = this.lastFar.get(pl.id) ?? far;
      this.lastFar.set(pl.id, far);
      const turn = (this.spin.get(pl.id) ?? 0) + (was - far) / (WHEEL_W / 2);
      this.spin.set(pl.id, turn);
      const img = this.wheels.get(pl.id);
      if (img) {
        img.setRotation(turn);
      } else {
        g.fillStyle(BRASS_DARK, 1);
        g.fillCircle(pl.x, pl.y, WHEEL_W / 2);
        g.fillStyle(BRASS, 1);
        g.fillCircle(pl.x, pl.y, WHEEL_W / 2 - 3);
        g.fillStyle(IRON_DARK, 1);
        g.fillCircle(pl.x, pl.y, 3);
      }
      // A Fixed load ring hangs on its own bracket.
      if (pl.load.kind === 'ring' && !this.hasArt) {
        g.lineStyle(2.5, BRASS, 1);
        g.strokeCircle(pl.load.ring.x, pl.load.ring.y + 2, 6);
      }
      if (
        reach > 0 &&
        p.alive &&
        !pulleyChainOn(sim, pl.id) &&
        Math.hypot(pl.x - p.x - 14, pl.y - p.y - 19) <= reach
      ) {
        f.lineStyle(2, CYAN, 0.55 * pulse);
        f.strokeCircle(pl.x, pl.y, WHEEL_W / 2 + 3);
      }
    }
  }

  /** The far run of each chain over a wheel: wheel → the load's ring. */
  private drawFarRuns(sim: SimulationState): void {
    let n = 0;
    for (const pl of this.pulleys) {
      if (pl.load.kind === 'heavy') continue;
      const c = pulleyChainOn(sim, pl.id);
      const ring = c ? pulleyRingPoint(sim, pl.id) : null;
      if (!c || !ring) continue;
      const a = { x: pl.x, y: pl.y };
      const dx = ring.x - a.x;
      const dy = ring.y - a.y;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const steps = Math.max(1, Math.floor(d / LINK_PITCH));
      const frame =
        c.owner >= 0 && c.phase !== 'tied' ? LINK_ECHO_FRAME : LINK_TAUT_FRAME;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        let img = this.links[n];
        if (!img) {
          if (!this.hasArt) break;
          img = this.scene.add.image(0, 0, ATLAS, frame).setDepth(17);
          this.links.push(img);
        }
        n += 1;
        img
          .setVisible(true)
          .setFrame(frame)
          .setScale(LINK_LEN / LINK_ART_W)
          .setRotation(ang)
          .setPosition(a.x + dx * t, a.y + dy * t);
        img.setScale(img.scaleX, img.scaleY * (i % 2 === 0 ? 1 : 0.5));
      }
      if (!this.hasArt) {
        this.front.lineStyle(3, 0xff8a2a, 0.9);
        this.front.lineBetween(a.x, a.y, ring.x, ring.y);
      }
    }
    for (let i = n; i < this.links.length; i += 1)
      this.links[i]!.setVisible(false);
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
    for (const img of [...this.wheels.values(), ...this.rings, ...this.links]) {
      img.destroy();
    }
  }
}
