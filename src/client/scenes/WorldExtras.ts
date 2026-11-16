import * as Phaser from 'phaser';
import { LIFT_THICKNESS, riftBox } from '../../shared/fields';
import type { LevelDef } from '../../shared/levels';
import { LATCHED_TICKS, type SimulationState } from '../../shared/simulation';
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

const CYAN = 0x7fe7ff;
const GOLD = 0xffd166;
const GREY = 0xb9b4cc;
const CRIMSON = 0xff3d5a;
const AMBER = 0xffbe0b;

/**
 * World machines that aren't platforms or props of their own: echo glass
 * and now glass, haste fields, drifting rift wakes, bullseyes (latch and
 * timer), crate ropes, lifts and beacons. Presentation only: the engine
 * owns every rule.
 */
export class WorldExtras {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private sparks: Spark[] = [];
  private clock = 0;
  private beaconFlash = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(9.5);
    this.front = scene.add.graphics().setDepth(22);
  }

  /** Effects and sounds for this tick's engine events. */
  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a] = ev.split(':');
    switch (kind) {
      case 'target-lit': {
        soundManager.playSwitchOn();
        const t = (this.level.targets ?? []).find((x) => x.id === a);
        if (t) this.burst(t.x, t.y, 14, t.latch ? GOLD : AMBER, 150);
        break;
      }
      case 'target-out':
        soundManager.playClockTick();
        break;
      case 'crate-cut': {
        soundManager.playRopeSnap();
        const c = sim.crates.find((x) => x.id === a);
        if (c) this.burst(c.x + c.size / 2, c.y, 8, 0xd8c6a0, 90);
        break;
      }
      case 'rift-smothered': {
        soundManager.playCloneRelease();
        const def = (this.level.rifts ?? []).find((r) => r.id === a);
        const st = sim.rifts[a ?? ''];
        if (def && st) {
          const box = riftBox(def, st);
          for (let i = 0; i < 4; i += 1) {
            this.burst(
              box.x + (box.w * (i + 0.5)) / 4,
              box.y + box.h * 0.6,
              10,
              def.strain === 'feral' ? CRIMSON : GREY,
              120
            );
          }
        }
        break;
      }
      case 'rift-touch':
        soundManager.playPetrify();
        break;
      case 'lift-top':
        soundManager.playPortalUnlock();
        break;
      case 'beacon-lit':
        // The segment-clear chime (Game.handlePhaseCleared) covers the sound.
        this.beaconFlash = 0;
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    const f = this.front;
    g.clear();
    f.clear();
    const inView = (x: number, w: number): boolean =>
      x + w > view.x - 40 && x < view.x + view.width + 40;

    this.drawGlass(g, inView);
    this.drawHaste(g, inView);
    this.drawRifts(sim, f, inView);
    this.drawTargets(sim, g, inView);
    this.drawRopes(sim, g);
    this.drawLifts(sim, g);
    this.drawBeacons(sim, g);
    this.drawSparks(f, dtSec);
  }

  private drawGlass(
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const p of this.level.platforms) {
      if (!p.solidFor || !inView(p.x, p.width)) continue;
      // Echo glass is cyan (it remembers echoes); now glass is gold (you).
      const tint = p.solidFor === 'echoes' ? CYAN : GOLD;
      const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 2.4 + p.x * 0.01);
      g.fillStyle(tint, 0.16 + 0.06 * shimmer);
      g.fillRect(p.x, p.y, p.width, p.height);
      g.lineStyle(2, tint, 0.85);
      g.lineBetween(p.x, p.y, p.x + p.width, p.y);
      g.lineStyle(1, 0xffffff, 0.35);
      g.lineBetween(p.x, p.y + 3, p.x + p.width, p.y + 3);
      // Glints sliding along the pane.
      for (let i = 0; i < Math.max(1, Math.floor(p.width / 120)); i += 1) {
        const t = (this.clock * 0.25 + i * 0.37 + p.x * 0.001) % 1;
        const gx = p.x + t * p.width;
        g.lineStyle(2, 0xffffff, 0.45);
        g.lineBetween(gx, p.y + 2, gx + 14, p.y + p.height - 2);
      }
      // Frame posts at each end.
      g.fillStyle(0x2a2140, 1);
      g.fillRect(p.x - 3, p.y - 4, 6, p.height + 8);
      g.fillRect(p.x + p.width - 3, p.y - 4, 6, p.height + 8);
    }
  }

  private drawHaste(
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const h of this.level.hasteFields ?? []) {
      if (!inView(h.x, h.width)) continue;
      // A long processional field stays a whisper; a short lane reads clearly.
      const express = h.width > 1920;
      const color = express ? GOLD : CYAN;
      g.fillStyle(color, express ? 0.025 : 0.05);
      g.fillRect(h.x, h.y, h.width, h.height);
      const lanes = express ? 2 : 4;
      for (let lane = 0; lane < lanes; lane += 1) {
        const ly =
          h.y + h.height * (express ? 0.55 + lane * 0.3 : (lane + 0.5) / lanes);
        const speed = express ? 260 : 180;
        const span = express ? 220 : 140;
        const offset = (this.clock * speed + lane * 53) % span;
        for (let x = h.x + offset; x < h.x + h.width; x += span) {
          g.lineStyle(2, color, express ? 0.14 : 0.32);
          g.lineBetween(x, ly, x + (express ? 36 : 46), ly);
        }
      }
      if (!express) {
        g.lineStyle(1, color, 0.22);
        g.strokeRect(h.x, h.y, h.width, h.height);
      }
    }
  }

  private drawRifts(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const def of this.level.rifts ?? []) {
      const st = sim.rifts[def.id];
      if (!st || st.smothered) continue;
      const box = riftBox(def, st);
      // Its rail along the floor.
      const lo = Math.min(def.fromX, def.toX) - def.width / 2;
      const hi = Math.max(def.fromX, def.toX) + def.width / 2;
      if (!inView(lo, hi - lo)) continue;
      const color = def.strain === 'feral' ? CRIMSON : GREY;
      f.lineStyle(2, color, 0.35);
      f.lineBetween(lo, box.y + box.h - 3, hi, box.y + box.h - 3);
      // The carriage: a wall of static.
      f.fillStyle(color, 0.16);
      f.fillRoundedRect(box.x, box.y, box.w, box.h, 14);
      for (let i = 0; i < 9; i += 1) {
        const yy =
          box.y + ((i * 37 + Math.floor(this.clock * 30) * 13) % box.h);
        const xx = box.x + ((i * 53 + Math.floor(this.clock * 24) * 7) % box.w);
        f.lineStyle(2, color, 0.55);
        f.lineBetween(xx, yy, Math.min(box.x + box.w, xx + 26), yy);
      }
      f.lineStyle(2, color, 0.7 + 0.2 * Math.sin(this.clock * 9));
      f.strokeRoundedRect(box.x, box.y, box.w, box.h, 14);
      if (Math.random() < 0.6) {
        this.sparks.push({
          x: box.x + Math.random() * box.w,
          y: box.y + Math.random() * box.h,
          vx: st.dir * 40,
          vy: -10 - Math.random() * 20,
          age: 0,
          life: 0.5,
          size: 1.5,
          color,
        });
      }
    }
  }

  private drawTargets(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const t of this.level.targets ?? []) {
      if (!inView(t.x - 30, 60)) continue;
      const left = sim.targetsLit[t.id] ?? 0;
      const lit = left > 0;
      // Bracket from the ceiling.
      g.lineStyle(3, 0x4a3f63, 1);
      g.lineBetween(t.x, t.y - 20, t.x, 160);
      g.fillStyle(0x221a33, 1);
      g.fillCircle(t.x, t.y, 19);
      const ring = lit ? (t.latch ? GOLD : AMBER) : 0xd8c6a0;
      g.fillStyle(ring, 1);
      g.fillCircle(t.x, t.y, 15);
      g.fillStyle(0x221a33, 1);
      g.fillCircle(t.x, t.y, 10);
      g.fillStyle(ring, 1);
      g.fillCircle(t.x, t.y, 5);
      g.fillStyle(lit ? 0xffffff : CRIMSON, 1);
      g.fillCircle(t.x, t.y, 2.5);
      if (lit && left !== LATCHED_TICKS) {
        g.lineStyle(3, AMBER, 0.95);
        g.beginPath();
        g.arc(
          t.x,
          t.y,
          25,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * left) / Math.max(1, t.ticks),
          false
        );
        g.strokePath();
      } else if (lit) {
        g.lineStyle(2, GOLD, 0.5 + 0.3 * Math.sin(this.clock * 4));
        g.strokeCircle(t.x, t.y, 24);
      }
    }
  }

  private drawRopes(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const def of this.level.crates) {
      if (!def.hangFrom) continue;
      const crate = sim.crates.find((c) => c.id === def.id);
      g.fillStyle(0x4a3f63, 1);
      g.fillRect(def.hangFrom.x - 6, def.hangFrom.y, 12, 6);
      if (!crate?.hung) continue;
      g.lineStyle(2, 0xc9a66b, 1);
      g.lineBetween(
        def.hangFrom.x,
        def.hangFrom.y + 4,
        crate.x + crate.size / 2,
        crate.y
      );
    }
  }

  private drawLifts(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const l of this.level.lifts ?? []) {
      const y = sim.lifts[l.id] ?? l.bottomY;
      // The shaft's rails, then the gear deck.
      g.lineStyle(3, 0x3b3352, 1);
      g.lineBetween(l.x + 4, l.topY - 20, l.x + 4, l.bottomY + 120);
      g.lineBetween(
        l.x + l.width - 4,
        l.topY - 20,
        l.x + l.width - 4,
        l.bottomY + 120
      );
      g.fillStyle(0x6d5a3a, 1);
      g.fillRoundedRect(l.x, y, l.width, LIFT_THICKNESS, 4);
      g.fillStyle(0xc9a14a, 1);
      g.fillRect(l.x + 2, y, l.width - 4, 4);
      const spin = this.clock * (y === l.bottomY || y === l.topY ? 0.4 : 4);
      for (const gx of [l.x + 14, l.x + l.width - 14]) {
        g.lineStyle(2, 0xffd166, 0.9);
        g.strokeCircle(gx, y + LIFT_THICKNESS / 2, 6);
        g.lineBetween(
          gx,
          y + LIFT_THICKNESS / 2,
          gx + Math.cos(spin) * 6,
          y + LIFT_THICKNESS / 2 + Math.sin(spin) * 6
        );
      }
    }
  }

  private drawBeacons(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    const segments = this.level.segments ?? [];
    segments.forEach((seg, i) => {
      if (!seg.beacon) return;
      const { x, y } = seg.beacon;
      // Committed (behind you) cyan, this segment's goal amber, ahead grey.
      const color = i < sim.segment ? CYAN : i === sim.segment ? AMBER : GREY;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3 + i);
      g.fillStyle(0x1d1830, 1);
      g.fillRect(x - 12, y - 8, 24, 8);
      g.fillStyle(color, 0.9);
      g.fillTriangle(x - 9, y - 8, x + 9, y - 8, x, y - 64);
      g.fillStyle(0xffffff, 0.35);
      g.fillTriangle(x - 3, y - 12, x + 2, y - 12, x - 1, y - 52);
      g.fillStyle(color, 0.12 + 0.12 * pulse);
      g.fillCircle(x, y - 34, 30);
      if (i === sim.segment && this.beaconFlash >= 0) {
        g.lineStyle(4, CYAN, Math.max(0, 1 - this.beaconFlash));
        g.strokeCircle(x, y - 34, 30 + this.beaconFlash * 90);
      }
    });
    if (this.beaconFlash >= 0) {
      this.beaconFlash += 1 / 60;
      if (this.beaconFlash > 1.2) this.beaconFlash = -1;
    }
  }

  private drawSparks(f: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      f.fillStyle(s.color, 0.8 * (1 - s.age / s.life));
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
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 1.5 + Math.random() * 2,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
  }
}
