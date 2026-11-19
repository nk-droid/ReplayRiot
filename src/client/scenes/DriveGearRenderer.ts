import * as Phaser from 'phaser';
import { chainEnds } from '../../shared/chain';
import {
  driveGearDeg,
  rimPoint,
  type DriveGearDef,
} from '../../shared/driveGears';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const BRASS_DARK = 0x5a3f1c;
const BRASS = 0xa87a34;
const BRASS_LIGHT = 0xe6c06a;
const IRON = 0x2b2638;
const IRON_LIGHT = 0x4a4458;
const LAMP_OFF = 0x3a3446;
const WHITE = 0xffffff;
const RED = 0xff4a3a;
const ORANGE = 0xffa040;

/** A flash on a hub (halt) or a ring (a hold starting). */
type Puff = { x: number; y: number; age: number; life: number; color: number };

const TAU = Math.PI * 2;

/**
 * Drive gears (`shared/driveGears.ts`), code-drawn (no art exists yet): a
 * brass wheel on the background layer with teeth, spokes and a hub, turning
 * at the engine's angle; brass rim rings that ride the rim (hook points); a
 * clutch lamp on the hub (dark while turning, red while held short, white
 * while halted); a strain dial over the hub with one pip per point of
 * strain, lit by the taut chains' summed strength (orange while short,
 * white at the strain); and a brass linkage rod to each door it drives.
 * The governor is the small variant. Presentation only: the engine owns
 * every rule.
 */
export class DriveGearRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly gears: DriveGearDef[];
  private puffs: Puff[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.driveGears?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.gears = level.driveGears ?? [];
    // Behind the stonework (background layer: nothing collides with it).
    this.back = scene.add.graphics().setDepth(2);
    // Rim rings and the dial in front of the stone, behind bodies.
    this.g = scene.add.graphics().setDepth(10.4);
    this.fx = scene.add.graphics().setDepth(21);
    for (const def of this.gears) {
      const r = def.governor ? 9 : 12;
      const label = scene.add
        .text(def.center.x, def.center.y - r - 30, String(def.strain), {
          fontFamily: 'Georgia, serif',
          fontSize: def.governor ? '12px' : '15px',
          color: '#f3dca0',
          stroke: '#1a1420',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setDepth(10.5);
      this.labels.push(label);
    }
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    const def = this.gears.find((d) => d.id === id);
    if (!def) return;
    switch (kind) {
      case 'gear-held':
        soundManager.playDrawbridgeSlam();
        this.puffs.push({
          x: def.center.x,
          y: def.center.y,
          age: 0,
          life: 0.3,
          color: ORANGE,
        });
        break;
      case 'gear-halted':
        soundManager.playSwitchOn();
        this.puffs.push({
          x: def.center.x,
          y: def.center.y,
          age: 0,
          life: 0.6,
          color: WHITE,
        });
        break;
      case 'gear-turn':
        soundManager.playClockTick();
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.g.clear();
    this.fx.clear();
    this.gears.forEach((def, i) => {
      const reach = def.radius + 40;
      const label = this.labels[i];
      const seen = !(
        def.center.x + reach < view.x ||
        def.center.x - reach > view.x + view.width ||
        def.center.y + reach < view.y ||
        def.center.y - reach > view.y + view.height
      );
      label?.setVisible(seen);
      if (!seen) return;
      const st = sim.chain?.driveGears?.[def.id];
      const deg = driveGearDeg(sim, def.id);
      this.drawWheel(def, deg);
      this.drawLinkage(def);
      this.drawRings(def, deg);
      this.drawHub(def, st?.stopped ?? false, st?.halted ?? false);
      this.drawDial(def, st?.sum ?? 0, st?.halted ?? false);
      if (st) this.drawHoldPips(sim, st.holds, st.halted);
      if (label) {
        label.setColor(st?.halted ? '#ffffff' : '#f3dca0');
      }
    });
    this.drawPuffs(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
    for (const l of this.labels) l.destroy();
  }

  /** The wheel: a toothed rim, spokes and a hub plate, turned to `deg`. */
  private drawWheel(def: DriveGearDef, deg: number): void {
    const b = this.back;
    const { x, y } = def.center;
    const R = def.radius;
    const a0 = (deg * TAU) / 360;
    const rim = def.governor ? 7 : 12;
    // Teeth: one every ~22 px of rim.
    const teeth = Math.max(12, Math.round((TAU * R) / 22));
    b.fillStyle(BRASS_DARK, 0.9);
    for (let k = 0; k < teeth; k += 1) {
      const a = a0 + (k * TAU) / teeth;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const w = (TAU * R) / teeth / 4;
      const r0 = R + rim / 2 - 1;
      const r1 = R + rim / 2 + (def.governor ? 5 : 8);
      b.beginPath();
      b.moveTo(x + c * r0 - s * w, y + s * r0 + c * w);
      b.lineTo(x + c * r1 - s * w * 0.7, y + s * r1 + c * w * 0.7);
      b.lineTo(x + c * r1 + s * w * 0.7, y + s * r1 - c * w * 0.7);
      b.lineTo(x + c * r0 + s * w, y + s * r0 - c * w);
      b.closePath();
      b.fillPath();
    }
    // The rim band.
    b.lineStyle(rim, BRASS, 0.92);
    b.strokeCircle(x, y, R);
    b.lineStyle(1.5, BRASS_LIGHT, 0.6);
    b.strokeCircle(x, y, R - rim / 2);
    b.lineStyle(1.5, BRASS_DARK, 0.9);
    b.strokeCircle(x, y, R + rim / 2);
    // Spokes (chain-link motif: a doubled bar).
    const spokes = def.governor ? 4 : 6;
    for (let k = 0; k < spokes; k += 1) {
      const a = a0 + (k * TAU) / spokes + TAU / (spokes * 2);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const r0 = def.governor ? 10 : 18;
      const r1 = R - rim / 2;
      b.lineStyle(def.governor ? 4 : 7, IRON_LIGHT, 0.9);
      b.lineBetween(x + c * r0, y + s * r0, x + c * r1, y + s * r1);
      b.lineStyle(def.governor ? 1.5 : 2.5, BRASS, 0.85);
      b.lineBetween(x + c * r0, y + s * r0, x + c * r1, y + s * r1);
    }
  }

  /** A brass rod from the hub to the top of each door it drives. */
  private drawLinkage(def: DriveGearDef): void {
    const b = this.back;
    for (const id of def.controls ?? []) {
      const p = this.level.platforms.find((q) => q.id === id);
      if (!p) continue;
      const tx = p.x + p.width / 2;
      const ty = Math.max(p.y, def.center.y);
      b.lineStyle(3, IRON, 0.8);
      b.lineBetween(def.center.x, def.center.y, tx, def.center.y);
      b.lineBetween(tx, def.center.y, tx, ty);
      b.lineStyle(1.2, BRASS, 0.8);
      b.lineBetween(def.center.x, def.center.y, tx, def.center.y);
      b.lineBetween(tx, def.center.y, tx, ty);
    }
  }

  /** Each brass rim ring where it rides now (the engine's hook points). */
  private drawRings(def: DriveGearDef, deg: number): void {
    const g = this.g;
    const r = def.governor ? 7 : 8;
    for (const a of def.rimRings) {
      const p = rimPoint(def, deg + a);
      g.fillStyle(IRON, 1);
      g.fillCircle(p.x, p.y, 4);
      g.lineStyle(3, BRASS_LIGHT, 1);
      g.strokeCircle(p.x, p.y, r);
      g.lineStyle(1, BRASS_DARK, 1);
      g.strokeCircle(p.x, p.y, r + 1.5);
    }
  }

  /** The hub and its clutch lamp: dark turning, red held short, white halted. */
  private drawHub(def: DriveGearDef, stopped: boolean, halted: boolean): void {
    const g = this.back;
    const { x, y } = def.center;
    const r = def.governor ? 9 : 16;
    g.fillStyle(IRON, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(2, BRASS, 1);
    g.strokeCircle(x, y, r);
    const flicker = 0.55 + 0.45 * Math.sin(this.clock * 18);
    const lamp = halted ? WHITE : stopped ? RED : LAMP_OFF;
    const alpha = halted ? 1 : stopped ? flicker : 1;
    g.fillStyle(lamp, alpha);
    g.fillCircle(x, y, r * 0.5);
    if (halted) {
      g.lineStyle(2, WHITE, 0.35);
      g.strokeCircle(x, y, r * 0.5 + 4);
    }
  }

  /**
   * The strain dial over the hub: one pip per point of strain, lit by the
   * summed strength of the taut chains on the rim.
   */
  private drawDial(def: DriveGearDef, sum: number, halted: boolean): void {
    const g = this.g;
    const n = Math.max(1, Math.round(def.strain));
    const r = def.governor ? 9 : 12;
    const cy = def.center.y - r - 14;
    const gap = def.governor ? 7 : 9;
    const x0 = def.center.x - ((n - 1) * gap) / 2;
    const lit = Math.min(n, Math.round(sum));
    g.fillStyle(IRON, 0.9);
    g.fillRoundedRect(x0 - gap, cy - 5, (n + 1) * gap, 10, 4);
    for (let k = 0; k < n; k += 1) {
      const on = k < lit;
      g.fillStyle(on ? (halted ? WHITE : ORANGE) : LAMP_OFF, 1);
      g.fillCircle(x0 + k * gap, cy, def.governor ? 2.2 : 3);
    }
  }

  /**
   * Link-pips on each chain that holds a gear: one per point of its
   * strength (2 for a tie or bind, 4 for a turning winch's line), a third
   * of the way from the rim.
   */
  private drawHoldPips(
    sim: SimulationState,
    holds: Array<{ chainId: number; strength: number }>,
    halted: boolean
  ): void {
    const g = this.g;
    for (const h of holds) {
      const c = sim.chain?.chains.find((x) => x.id === h.chainId);
      const e = c ? chainEnds(sim, c) : null;
      if (!e) continue;
      const dx = e.holder.x - e.target.x;
      const dy = e.holder.y - e.target.y;
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const start = Math.min(40, d * 0.3);
      for (let k = 0; k < h.strength; k += 1) {
        const px = e.target.x + ux * (start + k * 7);
        const py = e.target.y + uy * (start + k * 7) - 7;
        g.fillStyle(IRON, 0.9);
        g.fillCircle(px, py, 3.4);
        g.fillStyle(halted ? WHITE : ORANGE, 1);
        g.fillCircle(px, py, 2.2);
      }
    }
  }

  private drawPuffs(dtSec: number): void {
    const f = this.fx;
    this.puffs = this.puffs.filter((p) => {
      p.age += dtSec;
      if (p.age >= p.life) return false;
      const t = p.age / p.life;
      f.lineStyle(3, p.color, 1 - t);
      f.strokeCircle(p.x, p.y, 10 + 30 * t);
      return true;
    });
  }
}
