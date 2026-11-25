import * as Phaser from 'phaser';
import {
  FLYWHEEL_SPIN_DOWN_TICKS,
  type FlywheelDef,
} from '../../shared/flywheels';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const IRON = 0x2b2638;
const IRON_LIGHT = 0x4a4458;
const BRASS = 0xa87a34;
const BRASS_LIGHT = 0xe6c06a;
const LAMP_OFF = 0x3a3446;
const FORWARD = 0x5ef2ff;
const BACKWARD = 0xff4a3a;
const SPARK = 0xffd27a;

const TAU = Math.PI * 2;

/**
 * Flywheels (`shared/flywheels.ts`, daily 56), code-drawn: an iron wheel on
 * the background layer whose spokes turn with the engine (cyan hub lamp
 * forward, red backward, dark idle); a brass brake shoe clamped on the rim
 * while the brake is on (it sparks when water runs against it); a spin-down
 * dial over the hub, the arc left of its 4 s coast; and an iron rod to each
 * door the wheel opens. Presentation only: the engine owns every rule.
 */
export class FlywheelRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly wheels: FlywheelDef[];
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.flywheels?.length ?? 0) > 0;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.wheels = level.flywheels ?? [];
    this.back = scene.add.graphics().setDepth(2);
    this.g = scene.add.graphics().setDepth(10.4);
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    const def = this.wheels.find((d) => d.id === id);
    if (!def) return;
    if (kind === 'flywheel-forward' || kind === 'flywheel-backward') {
      soundManager.playSwitchOn();
      this.label(
        kind === 'flywheel-forward' ? 'Engine forward' : 'Engine backward',
        def,
        kind === 'flywheel-forward' ? '#5ef2ff' : '#ff4a3a'
      );
    } else if (kind === 'flywheel-released') {
      soundManager.playDrawbridgeSlam();
      this.label('Brake off', def, '#e6c06a');
    } else if (kind === 'flywheel-idle') {
      soundManager.playClockTick();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.g.clear();
    for (const def of this.wheels) {
      const reach = def.radius + 60;
      if (
        def.x + reach < view.x ||
        def.x - reach > view.x + view.width ||
        def.y + reach < view.y ||
        def.y - reach > view.y + view.height
      ) {
        continue;
      }
      const st = sim.flywheels?.[def.id];
      const dir = st?.dir ?? 0;
      this.drawLinkage(def, Boolean(sim.activeSwitches[def.id]));
      this.drawWheel(def, st?.deg ?? 0, dir);
      if (st?.braked) this.drawBrake(def, st.flow !== 0);
      const full = def.spinDownTicks ?? FLYWHEEL_SPIN_DOWN_TICKS;
      this.drawDial(def, dir, st?.flow ?? 0, (st?.coast ?? 0) / full);
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    for (const l of this.labels) l.destroy();
  }

  private drawWheel(def: FlywheelDef, deg: number, dir: number): void {
    const b = this.back;
    const { x, y, radius: R } = def;
    const a0 = (deg * TAU) / 360;
    b.lineStyle(14, IRON, 0.95);
    b.strokeCircle(x, y, R);
    b.lineStyle(2, IRON_LIGHT, 0.9);
    b.strokeCircle(x, y, R - 7);
    b.lineStyle(2, BRASS, 0.8);
    b.strokeCircle(x, y, R + 7);
    for (let k = 0; k < 8; k += 1) {
      const a = a0 + (k * TAU) / 8;
      const c = Math.cos(a);
      const s = Math.sin(a);
      b.lineStyle(6, IRON_LIGHT, 0.9);
      b.lineBetween(x + c * 16, y + s * 16, x + c * (R - 7), y + s * (R - 7));
    }
    b.fillStyle(IRON, 1);
    b.fillCircle(x, y, 16);
    b.lineStyle(2, BRASS, 1);
    b.strokeCircle(x, y, 16);
    const lamp = dir > 0 ? FORWARD : dir < 0 ? BACKWARD : LAMP_OFF;
    b.fillStyle(lamp, 1);
    b.fillCircle(x, y, 8);
  }

  /** The brake shoe on the rim's left side; sparks while water fights it. */
  private drawBrake(def: FlywheelDef, straining: boolean): void {
    const g = this.g;
    const x = def.x - def.radius - 10;
    g.fillStyle(BRASS, 1);
    g.fillRect(x - 6, def.y - 18, 12, 36);
    g.lineStyle(2, BRASS_LIGHT, 1);
    g.strokeRect(x - 6, def.y - 18, 12, 36);
    if (!straining) return;
    for (let k = 0; k < 4; k += 1) {
      const a = this.clock * 23 + k * 1.7;
      const len = 6 + 6 * Math.abs(Math.sin(a * 1.3));
      g.lineStyle(2, SPARK, 0.9);
      g.lineBetween(
        x + 6,
        def.y,
        x + 6 + Math.cos(a) * len,
        def.y + Math.sin(a) * len
      );
    }
  }

  /** The spin-down dial: full while water flows, draining over the coast. */
  private drawDial(
    def: FlywheelDef,
    dir: number,
    flow: number,
    coast: number
  ): void {
    if (dir === 0) return;
    const g = this.g;
    const cx = def.x;
    const cy = def.y - def.radius - 24;
    const frac = flow !== 0 ? 1 : Math.max(0, Math.min(1, coast));
    g.fillStyle(IRON, 0.9);
    g.fillCircle(cx, cy, 11);
    g.lineStyle(4, dir > 0 ? FORWARD : BACKWARD, 1);
    g.beginPath();
    g.arc(cx, cy, 8, -Math.PI / 2, -Math.PI / 2 + frac * TAU, false);
    g.strokePath();
  }

  /** An iron rod from the hub to each door the wheel opens (lit forward). */
  private drawLinkage(def: FlywheelDef, on: boolean): void {
    const b = this.back;
    for (const p of this.level.platforms) {
      if (p.controlledBySwitchId !== def.id) continue;
      const tx = p.x + p.width / 2;
      b.lineStyle(4, IRON, 0.8);
      b.lineBetween(def.x, def.y, tx, def.y);
      b.lineBetween(tx, def.y, tx, p.y);
      b.lineStyle(1.5, on ? FORWARD : BRASS, 0.8);
      b.lineBetween(def.x, def.y, tx, def.y);
      b.lineBetween(tx, def.y, tx, p.y);
    }
  }

  private label(text: string, def: FlywheelDef, color: string): void {
    const t = this.scene.add
      .text(def.x, def.y - def.radius - 44, text, {
        fontFamily: 'Georgia, serif',
        fontSize: '14px',
        color,
        stroke: '#1a1420',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 0.5)
      .setDepth(21);
    this.labels.push(t);
    this.scene.tweens.add({
      targets: t,
      y: t.y - 18,
      alpha: 0,
      duration: 1100,
      onComplete: () => {
        t.destroy();
        const i = this.labels.indexOf(t);
        if (i >= 0) this.labels.splice(i, 1);
      },
    });
  }
}
