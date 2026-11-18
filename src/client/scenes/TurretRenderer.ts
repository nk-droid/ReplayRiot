import * as Phaser from 'phaser';
import { chainHand, postKnot } from '../../shared/chain';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import {
  turretAim,
  turretDefaults,
  turretHousing,
  turretMuzzle,
  turretRingPoint,
  type TurretDef,
} from '../../shared/turrets';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const BRASS_DARK = 0x6e4f22;
const BRASS = 0xb98a3c;
const BRASS_LIGHT = 0xe6c06a;
const IRON = 0x2b2638;
const LENS = 0xff3046;
const LENS_DARK = 0x4a1c24;
const SIGHT = 0xff3046;
const WOOL = 0xe9e4d8;
const WHITE = 0xffffff;

/** A spark or flash. */
type Puff = { x: number; y: number; age: number; life: number; color: number };

/**
 * Bolt turrets (`shared/turrets.ts`), code-drawn: a brass crossbow on a
 * swivel with a red lens, mounted on its wall, pedestal or ceiling; a faint
 * red circle of its reach; a red laser sight to whoever it tracks, brighter
 * as its aim holds; a dark lens and a drooping muzzle while stunned; its
 * tail ring; a dashed fire line once it's tied off; a ghost line from the
 * nearest post through it while a chain holds its ring (where a tie would
 * aim it); and its bolts in flight. Presentation only: the engine owns
 * every rule.
 */
export class TurretRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly turrets: TurretDef[];
  private puffs: Puff[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.turrets?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.turrets = level.turrets ?? [];
    this.back = scene.add.graphics().setDepth(9.6);
    this.g = scene.add.graphics().setDepth(10.6);
    this.fx = scene.add.graphics().setDepth(21);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b, c] = ev.split(':');
    const def = this.turrets.find((t) => t.id === a);
    switch (kind) {
      case 'turret-fired': {
        soundManager.playArrowFire();
        if (def) {
          const m = turretMuzzle(sim, def.id);
          this.puffs.push({ x: m.x, y: m.y, age: 0, life: 0.18, color: WHITE });
        }
        break;
      }
      case 'turret-stunned':
        soundManager.playStunHit();
        break;
      case 'turret-woke':
        soundManager.playSentinelWake();
        break;
      case 'turret-locked':
        soundManager.playSwitchOn();
        if (def) {
          this.puffs.push({
            x: def.x,
            y: def.y,
            age: 0,
            life: 0.4,
            color: BRASS_LIGHT,
          });
        }
        break;
      case 'bolt-lodged':
        soundManager.playArrowStick();
        this.puffs.push({
          x: Number(b) + 20,
          y: Number(c),
          age: 0,
          life: 0.25,
          color: BRASS_LIGHT,
        });
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const back = this.back;
    const g = this.g;
    const fx = this.fx;
    back.clear();
    g.clear();
    fx.clear();
    const w = sim.turrets;
    if (!w) return;
    for (const def of this.turrets) {
      const range = turretDefaults(def).range;
      if (
        def.x + range < view.x ||
        def.x - range > view.x + view.width ||
        def.y + range < view.y ||
        def.y - range > view.y + view.height
      ) {
        continue;
      }
      const u = w.units[def.id];
      if (!u) continue;
      const stunned = u.stun > 0;
      const locked = u.locked !== null;
      // Its reach: a faint red circle (dimmer while dark or tied).
      back.lineStyle(1.5, SIGHT, stunned || locked ? 0.08 : 0.2);
      back.strokeCircle(def.x, def.y, range);
      this.drawMount(g, def);
      const aim = turretAim(sim, def.id);
      this.drawBow(g, def, aim.x, aim.y, stunned);
      const ring = turretRingPoint(sim, def.id);
      if (ring) {
        g.lineStyle(2.5, BRASS_LIGHT, 1);
        g.strokeCircle(ring.x, ring.y, 4.5);
      }
      // Its sight: to its mark while it tracks, along its line once tied.
      if (!stunned && !locked && u.target !== null) {
        const who = u.target < 0 ? sim.player : sim.ghosts[u.target];
        if (who) {
          const m = turretMuzzle(sim, def.id);
          const hold = Math.min(1, u.lock / turretDefaults(def).lockTicks);
          fx.lineStyle(1 + hold * 1.5, SIGHT, 0.35 + hold * 0.5);
          fx.lineBetween(m.x, m.y, who.x + 14, who.y + 19);
          fx.fillStyle(SIGHT, 0.5 + hold * 0.5);
          fx.fillCircle(who.x + 14, who.y + 19, 2 + hold * 2);
        }
      }
      if (locked) this.dashed(fx, def.x, def.y, aim.x, aim.y, 900, 0.35);
      this.drawPreview(fx, sim, def);
    }
    // Bolts in flight: a dark shaft with a brass head.
    for (const bolt of w.bolts) {
      const sp = Math.sqrt(bolt.vx * bolt.vx + bolt.vy * bolt.vy) || 1;
      const tx = bolt.x - (bolt.vx / sp) * 16;
      const ty = bolt.y - (bolt.vy / sp) * 16;
      fx.lineStyle(3, IRON, 1);
      fx.lineBetween(tx, ty, bolt.x, bolt.y);
      fx.fillStyle(BRASS_LIGHT, 1);
      fx.fillCircle(bolt.x, bolt.y, 2.5);
    }
    this.drawPuffs(fx, dtSec);
  }

  /** Wall bracket, pedestal stalk or ceiling stem, and the housing. */
  private drawMount(g: Phaser.GameObjects.Graphics, def: TurretDef): void {
    const b = turretHousing(def);
    if (def.mount === 'pedestal') {
      const floor = this.floorBelow(def.x, b.y + b.h);
      g.fillStyle(IRON, 1);
      g.fillRect(def.x - 5, b.y + b.h - 2, 10, floor - (b.y + b.h) + 2);
      g.fillRect(def.x - 16, floor - 6, 32, 6);
    } else if (def.mount === 'ceiling') {
      const roof = this.roofAbove(def.x, b.y);
      g.fillStyle(IRON, 1);
      g.fillRect(def.x - 5, roof, 10, b.y - roof + 2);
    }
    g.fillStyle(BRASS_DARK, 1);
    g.fillRoundedRect(b.x, b.y, b.w, b.h, 6);
    g.fillStyle(BRASS, 1);
    g.fillRoundedRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 5);
    g.lineStyle(1, BRASS_LIGHT, 0.7);
    g.strokeRoundedRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 5);
    // The shepherd's wool caught in T2's swivel (stage 107).
    if (this.level.id === 'bolt-turrets' && def.id === 't2') {
      g.fillStyle(WOOL, 0.9);
      g.fillCircle(def.x + 9, def.y + 12, 3);
      g.fillCircle(def.x + 12, def.y + 15, 2.2);
    }
  }

  /** The crossbow: barrel along the aim, limbs across it, the lens. */
  private drawBow(
    g: Phaser.GameObjects.Graphics,
    def: TurretDef,
    ax: number,
    ay: number,
    stunned: boolean
  ): void {
    const mx = def.x + ax * 24;
    const my = def.y + ay * 24;
    g.lineStyle(5, IRON, 1);
    g.lineBetween(def.x - ax * 8, def.y - ay * 8, mx, my);
    const lx = def.x + ax * 14;
    const ly = def.y + ay * 14;
    g.lineStyle(3, BRASS_LIGHT, 1);
    g.lineBetween(lx - ay * 11, ly + ax * 11, lx + ay * 11, ly - ax * 11);
    g.lineStyle(1, BRASS_DARK, 0.9);
    g.lineBetween(lx - ay * 11, ly + ax * 11, mx, my);
    g.lineBetween(lx + ay * 11, ly - ax * 11, mx, my);
    g.fillStyle(BRASS_DARK, 1);
    g.fillCircle(def.x, def.y, 7);
    const pulse = 0.75 + 0.25 * Math.sin(this.clock * 6);
    g.fillStyle(stunned ? LENS_DARK : LENS, stunned ? 1 : pulse);
    g.fillCircle(def.x, def.y, 4.5);
  }

  /** While a chain holds its ring: where a tie at the nearest knot aims it. */
  private drawPreview(
    fx: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    def: TurretDef
  ): void {
    const held = (sim.chain?.chains ?? []).find(
      (c) =>
        c.phase === 'attached' &&
        c.target?.kind === 'turret' &&
        c.target.id === def.id
    );
    if (!held) return;
    const holder = held.owner < 0 ? sim.player : sim.ghosts[held.owner];
    if (!holder) return;
    const hand = chainHand(holder);
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const p of this.level.posts ?? []) {
      const k = postKnot(p);
      const d = (k.x - hand.x) ** 2 + (k.y - hand.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    }
    if (!best || bestD > 160 * 160) return;
    const dx = def.x - best.x;
    const dy = def.y - best.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    this.dashed(fx, best.x, best.y, dx / d, dy / d, d + 700, 0.3);
  }

  private dashed(
    fx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    ux: number,
    uy: number,
    length: number,
    alpha: number
  ): void {
    fx.lineStyle(1.5, SIGHT, alpha);
    for (let s = 0; s < length; s += 18) {
      const e = Math.min(length, s + 10);
      fx.lineBetween(x + ux * s, y + uy * s, x + ux * e, y + uy * e);
    }
  }

  private floorBelow(x: number, y: number): number {
    let best = y + 40;
    let found = false;
    for (const p of this.level.platforms) {
      if (x < p.x || x > p.x + p.width || p.y < y) continue;
      if (!found || p.y < best) best = p.y;
      found = true;
    }
    return best;
  }

  private roofAbove(x: number, y: number): number {
    let best = Math.max(0, y - 40);
    let found = false;
    for (const p of this.level.platforms) {
      const bottom = p.y + p.height;
      if (x < p.x || x > p.x + p.width || bottom > y) continue;
      if (!found || bottom > best) best = bottom;
      found = true;
    }
    return best;
  }

  private drawPuffs(fx: Phaser.GameObjects.Graphics, dtSec: number): void {
    const kept: Puff[] = [];
    for (const p of this.puffs) {
      p.age += dtSec;
      if (p.age >= p.life) continue;
      const f = p.age / p.life;
      fx.fillStyle(p.color, 0.8 * (1 - f));
      fx.fillCircle(p.x, p.y, 4 + f * 10);
      kept.push(p);
    }
    this.puffs = kept;
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
    this.puffs = [];
  }
}
