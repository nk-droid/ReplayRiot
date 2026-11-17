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
