import * as Phaser from 'phaser';
import type { LevelDef, PlatformDef, Point } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import {
  SLUICE_SLOT_PX,
  sluiceLevels,
  sluiceRingPoint,
  sluiceTargetY,
  type SluiceDef,
} from '../../shared/sluices';
import { waterSurfaceY, type PressureLockDef } from '../../shared/water';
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
const IRON_LIGHT = 0x4a4566;
const SLOT = 0x0b0719;
const CYAN = 0x5ef2ff;
const CYAN_DARK = 0x1a6a78;
const GREEN = 0x5cff8a;
const RED = 0xff3048;
const FOAM = 0xdff9ff;
/** The level gauge: a cyan tube beside the handle (or the water's edge). */
const GAUGE_W = 8;
const GAUGE_H = 44;

/**
 * Sluices (`shared/sluices.ts`), drawn: for a chain-pulled sluice, a dark
 * slot in the lock wall with a brass handle ring that slides along it, the
 * slot's stop lit cyan once the handle is fully pulled; for the heavy gate,
 * an iron gate panel that rises as its ring is reeled; for lever and plate
 * sluices, a small gate in the water's wall. Each has a cyan level gauge
 * (where the water is between its two levels, and an arrow for where it's
 * heading), bubbles at the sluice mouth while the surface moves, and
 * interlock lamps on every gate wired to it (green open, red shut).
 * Presentation only.
 */
export class SluiceRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly defs: SluiceDef[];
  private readonly gates: Array<{ p: PlatformDef; sluice: string }>;
  /** daily-051: pressure-lock doors and the lock each is wired to. */
  private readonly locks: Array<{ def: PressureLockDef; door: PlatformDef }>;
  private bubbles: Bubble[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private clock = 0;
  private seed = 1;

  public static wanted(level: LevelDef): boolean {
    // daily-051: pressure locks are drawn here too.
    return Boolean(level.sluices?.length || level.pressureLocks?.length);
  }

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.defs = level.sluices ?? [];
    const ids = new Set(this.defs.map((d) => d.id));
    this.gates = level.platforms
      .filter((p) => p.controlledBySwitchId && ids.has(p.controlledBySwitchId))
      .map((p) => ({ p, sluice: p.controlledBySwitchId! }));
    this.locks = (level.pressureLocks ?? []).flatMap((def) =>
      level.platforms
        .filter((p) => p.controlledBySwitchId === def.id)
        .map((door) => ({ def, door }))
    );
    this.g = scene.add.graphics().setDepth(11);
    this.fx = scene.add.graphics().setDepth(12);
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    // daily-051: a pressure lock unseals or slams.
    if (kind === 'lock-open' || kind === 'lock-shut') {
      const lock = this.locks.find((l) => l.def.id === id);
      if (!lock) return;
      const x = lock.door.x + lock.door.width / 2;
      if (kind === 'lock-open') {
        soundManager.playSwitchOn();
        this.label('Pressure equal', x, lock.door.y - 40, CYAN);
      } else {
        soundManager.playDrawbridgeSlam();
        this.label('Sealed', x, lock.door.y - 40, RED);
      }
      return;
    }
    if (kind !== 'sluice-open' && kind !== 'sluice-shut') return;
    const def = this.defs.find((d) => d.id === id);
    if (!def) return;
    const at = def.handle ?? this.mouth(def);
    if (kind === 'sluice-open') {
      soundManager.playSwitchOn();
      this.label('Sluice open', at.x, at.y - 18, CYAN);
    } else {
      soundManager.playDrawbridgeSlam();
      this.label('Shut', at.x, at.y - 18, RED);
    }
  }

  public update(sim: SimulationState, dt: number, view: ViewRect): void {
    this.clock += dt;
    const g = this.g;
    g.clear();
    this.fx.clear();
    for (const def of this.defs) {
      const open = Boolean(sim.sluices?.[def.id]?.open);
      const mouth = this.mouth(def);
      if (def.handle) {
        const ring = sluiceRingPoint(sim, def.id) ?? def.handle;
        if (this.visible(def.handle, view, 120)) {
          if (def.heavyGate) this.drawHeavyGate(def, ring, open);
          else this.drawSlot(def, ring, open);
        }
      } else if (this.visible(mouth, view, 120)) {
        this.drawWallGate(mouth, open);
      }
      const gaugeAt = def.handle
        ? {
            x: def.handle.x + ((def.slotDir ?? -1) < 0 ? 18 : -18),
            y: def.handle.y - 16,
          }
        : { x: mouth.x, y: mouth.y - 60 };
      if (this.visible(gaugeAt, view, 80)) this.drawGauge(sim, def, gaugeAt);
      this.spawnBubbles(sim, def, dt);
    }
    for (const { p, sluice } of this.gates) {
      if (!this.visible({ x: p.x, y: p.y }, view, 80)) continue;
      const on = Boolean(sim.activeSwitches[sluice]);
      const solid = p.behavior === 'retract' ? !on : on;
      this.drawLamp(p, solid);
    }
    for (const { def, door } of this.locks) {
      if (!this.visible({ x: door.x, y: door.y }, view, 120)) continue;
      this.drawLockDials(sim, def, door);
      const on = Boolean(sim.activeSwitches[def.id]);
      this.drawLamp(door, door.behavior === 'retract' ? !on : on);
    }
    this.drawBubbles(dt);
  }

  /** Where the water enters: the bottom of the water's wall nearest the handle. */
  private mouth(def: SluiceDef): Point {
    const w = (this.level.water ?? []).find((x) => x.id === def.waterId);
    if (!w) return def.handle ?? { x: 0, y: 0 };
    const left = def.handle ? def.handle.x <= w.x + w.width / 2 : true;
    return { x: left ? w.x + 6 : w.x + w.width - 6, y: w.y + w.height - 6 };
  }

  private visible(p: Point, view: ViewRect, pad: number): boolean {
    return (
      p.x > view.x - pad &&
      p.x < view.x + view.width + pad &&
      p.y > view.y - pad &&
      p.y < view.y + view.height + pad
    );
  }

  private drawSlot(def: SluiceDef, ring: Point, open: boolean): void {
    const g = this.g;
    const h = def.handle!;
    const len = def.slotPx ?? SLUICE_SLOT_PX;
    const dir = def.slotDir ?? -1;
    const vertical = def.slotAxis === 'y';
    const end = vertical
      ? { x: h.x, y: h.y + dir * len }
      : { x: h.x + dir * len, y: h.y };
    // The brass plate the slot is cut in.
    const x0 = Math.min(h.x, end.x) - 10;
    const y0 = Math.min(h.y, end.y) - 10;
    const pw = Math.abs(end.x - h.x) + 20;
    const ph = Math.abs(end.y - h.y) + 20;
    g.fillStyle(BRASS_DARK, 1);
    g.fillRoundedRect(x0, y0, pw, ph, 5);
    g.lineStyle(1, BRASS, 0.8);
    g.strokeRoundedRect(x0, y0, pw, ph, 5);
    // The slot.
    g.lineStyle(6, SLOT, 1);
    g.lineBetween(h.x, h.y, end.x, end.y);
    // Its stop: lit cyan while fully pulled.
    g.fillStyle(open ? CYAN : IRON_LIGHT, 1);
    g.fillCircle(end.x, end.y, 4);
    // The handle rod and ring.
    g.lineStyle(3, BRASS, 1);
    g.lineBetween(ring.x, ring.y, ring.x, ring.y + (vertical ? 0 : 8));
    g.lineStyle(3, BRASS, 1);
    g.strokeCircle(ring.x, ring.y, 6);
    g.fillStyle(0xfff0b0, 1);
    g.fillCircle(ring.x - 2, ring.y - 2, 1.5);
  }

  private drawHeavyGate(def: SluiceDef, ring: Point, open: boolean): void {
    const g = this.g;
    const h = def.handle!;
    const len = def.slotPx ?? SLUICE_SLOT_PX;
    const pulled = Math.min(
      1,
      Math.sqrt((ring.x - h.x) ** 2 + (ring.y - h.y) ** 2) / Math.max(1, len)
    );
    // An iron panel in the wall under the ring, lifted as it's reeled.
    const w = 28;
    const ht = 70;
    const lift = pulled * 40;
    const x = h.x - w / 2;
    const y = h.y + 6 - lift;
    g.fillStyle(IRON, 1);
    g.fillRect(x, y, w, ht);
    g.lineStyle(2, IRON_LIGHT, 1);
    g.strokeRect(x, y, w, ht);
    for (let k = 1; k < 4; k += 1) {
      g.lineBetween(x + (w * k) / 4, y + 3, x + (w * k) / 4, y + ht - 3);
    }
    g.lineStyle(2, open ? CYAN : BRASS_DARK, 1);
    g.lineBetween(x, y + ht - 1, x + w, y + ht - 1);
    // The brass ring on its lifting eye.
    g.lineStyle(3, BRASS, 1);
    g.strokeCircle(ring.x, ring.y, 7);
    g.lineStyle(2, BRASS_DARK, 1);
    g.lineBetween(ring.x, ring.y + 7, h.x, y);
  }

  private drawWallGate(at: Point, open: boolean): void {
    const g = this.g;
    const lift = open ? 14 : 0;
    g.fillStyle(IRON, 1);
    g.fillRect(at.x - 6, at.y - 22 - lift, 12, 22);
    g.lineStyle(1, IRON_LIGHT, 1);
    g.strokeRect(at.x - 6, at.y - 22 - lift, 12, 22);
    g.fillStyle(open ? CYAN : BRASS_DARK, 1);
    g.fillCircle(at.x, at.y - 28 - lift, 3);
  }

  private drawGauge(sim: SimulationState, def: SluiceDef, at: Point): void {
    const g = this.g;
    const [shut, open] = sluiceLevels(this.level, def);
    const y = waterSurfaceY(sim, def.waterId) ?? shut;
    const lo = Math.max(shut, open);
    const hi = Math.min(shut, open);
    // daily-056: a gate-only sluice (both levels the same) has no gauge.
    if (lo === hi) return;
    const frac = lo === hi ? 0 : (lo - y) / (lo - hi);
    const x = at.x - GAUGE_W / 2;
    const top = at.y - GAUGE_H;
    g.fillStyle(SLOT, 0.85);
    g.fillRoundedRect(x - 2, top - 2, GAUGE_W + 4, GAUGE_H + 4, 3);
    g.fillStyle(CYAN_DARK, 0.9);
    g.fillRect(x, top, GAUGE_W, GAUGE_H);
    const fill = Math.max(0, Math.min(1, frac)) * GAUGE_H;
    g.fillStyle(CYAN, 0.95);
    g.fillRect(x, top + GAUGE_H - fill, GAUGE_W, fill);
    // Where it's heading: a small arrow beside the tube.
    const isOpen = Boolean(sim.sluices?.[def.id]?.open);
    // daily-056: a coupling sluice heads for the other volume, or holds.
    const target =
      def.couples !== undefined
        ? sluiceTargetY(sim, def.id)
        : isOpen
          ? open
          : shut;
    const up = target < y - 0.5;
    const down = target > y + 0.5;
    if (up || down) {
      const ax = x + GAUGE_W + 6;
      const ay = top + GAUGE_H / 2;
      const s = up ? -1 : 1;
      g.fillStyle(CYAN, 0.6 + 0.4 * Math.abs(Math.sin(this.clock * 6)));
      g.fillTriangle(ax - 4, ay - 3 * s, ax + 4, ay - 3 * s, ax, ay + 4 * s);
    }
  }

  /**
   * daily-051: a brass plate over a pressure lock's door with one dial per
   * side. Each needle reads its water's surface on a scale shared by both
   * volumes, so the two needles line up exactly when the door may open.
   */
  private drawLockDials(
    sim: SimulationState,
    def: PressureLockDef,
    door: PlatformDef
  ): void {
    const g = this.g;
    const vols = def.waters.map((id) =>
      (this.level.water ?? []).find((w) => w.id === id)
    );
    const tops = vols.map((w) => w?.y ?? 0);
    const beds = vols.map((w) => (w ? w.y + w.height : 0));
    const top = Math.min(...tops);
    const bed = Math.max(...beds);
    // West volume on the left dial.
    const order = (vols[0]?.x ?? 0) <= (vols[1]?.x ?? 0) ? [0, 1] : [1, 0];
    const cx = door.x + door.width / 2;
    const cy = door.y - 22;
    g.fillStyle(BRASS_DARK, 1);
    g.fillRoundedRect(cx - 26, cy - 12, 52, 20, 5);
    g.lineStyle(1, BRASS, 0.8);
    g.strokeRoundedRect(cx - 26, cy - 12, 52, 20, 5);
    order.forEach((k, side) => {
      const id = def.waters[k] ?? '';
      const y = waterSurfaceY(sim, id) ?? beds[k] ?? bed;
      const frac = bed === top ? 0 : (bed - y) / (bed - top);
      const dx = cx + (side === 0 ? -12 : 12);
      const dy = cy + 4;
      g.fillStyle(SLOT, 0.9);
      g.fillCircle(dx, dy, 9);
      // Empty points left, full points right (half a turn over the dial).
      const a = Math.PI + Math.max(0, Math.min(1, frac)) * Math.PI;
      g.lineStyle(2, BRASS, 1);
      g.lineBetween(dx, dy, dx + Math.cos(a) * 8, dy + Math.sin(a) * 8);
      g.fillStyle(BRASS, 1);
      g.fillCircle(dx, dy, 1.5);
    });
  }

  private drawLamp(p: PlatformDef, solid: boolean): void {
    const g = this.g;
    const x = p.x + p.width / 2;
    const y = p.y - 6;
    g.fillStyle(SLOT, 0.9);
    g.fillCircle(x, y, 5);
    g.fillStyle(solid ? RED : GREEN, 1);
    g.fillCircle(x, y, 3.5);
    g.fillStyle(solid ? RED : GREEN, 0.18);
    g.fillCircle(x, y, 9);
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private spawnBubbles(sim: SimulationState, def: SluiceDef, dt: number): void {
    const lv = sim.waterLevels?.[def.waterId];
    if (!lv || Math.abs(lv.surfaceY - lv.prevY) < 0.01) return;
    const w = (this.level.water ?? []).find((x) => x.id === def.waterId);
    if (!w) return;
    const mouth = this.mouth(def);
    const filling = lv.surfaceY < lv.prevY;
    const n = Math.round(dt * 40);
    for (let i = 0; i < Math.max(1, n); i += 1) {
      const into = (mouth.x < w.x + w.width / 2 ? 1 : -1) * this.rand() * 40;
      this.bubbles.push({
        x: mouth.x + into,
        y: filling ? mouth.y : lv.surfaceY + 6 + this.rand() * 20,
        vy: filling ? -60 - this.rand() * 60 : 20 + this.rand() * 20,
        r: 1 + this.rand() * 2.5,
        age: 0,
        life: filling ? Math.max(0.2, (mouth.y - lv.surfaceY) / 90) : 0.5,
      });
    }
    if (this.bubbles.length > 160) this.bubbles.splice(0, 40);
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
    for (const t of this.labels) t.destroy();
    this.labels = [];
    this.bubbles = [];
  }
}
