import * as Phaser from 'phaser';
import {
  circuitPoint,
  levelUsesGateSeals,
  sealBroken,
  sealDoor,
  sealInputIds,
  sealProgress,
  type GateSealDef,
} from '../../shared/gateSeals';
import type { LevelDef, PlatformDef, Point } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';
import { WORLD_LABEL_FONT, addWorldPill } from './WorldLabel';

type ViewRect = { x: number; y: number; width: number; height: number };

const IRON_DARK = 0x1c1826;
const IRON = 0x4a4258;
const BRASS = 0xc89b45;
const BRASS_LIGHT = 0xf2d27e;
const SIGIL = 0xffb347;
const CRIMSON = 0xff5a3c;
const SPENT = 0x5a5468;
const SPENT_DARK = 0x2a2633;
const WHITE = 0xffffff;

/** A badge's radius (world px). */
const BADGE_R = 10;
/** The tracker's pips: spacing, radius, and how far below the view top. */
const PIP_GAP = 24;
const PIP_R = 6;
const PIP_Y = 58;
/** Seconds a snap's spark takes from badge to pip. */
const SPARK_SEC = 0.7;
/** A floor timer button's hourglass lamp floats this high (TimerRenderer). */
const TIMER_LAMP_LIFT = 52;

/** One badge: a seal's mark on one of its mechanisms. */
type Badge = {
  seal: number;
  /** The circuit this badge sits on (null: a `from` point). */
  input: string | null;
  at: Point;
  label: Phaser.GameObjects.Text;
};
/** A snap's spark, flying from a badge to its seal's pip. */
type Spark = { seal: number; from: Point; age: number };
type Puff = { x: number; y: number; age: number; life: number; color: number };

/**
 * Gate seals (`shared/gateSeals.ts`), code-drawn without wires: every
 * mechanism a seal listens to wears a brass badge with the seal's numeral
 * (a seal on two circuits has a badge on each). An intact badge glows
 * amber; a ring around it fills crimson as a counting seal counts, a
 * holding seal holds, or a two-part seal's half is on. A broken badge
 * cracks and greys. A snap sends a spark from the badge to its numbered
 * pip in the tracker at the top of the view, and its padlock falls off the
 * door. Presentation only: the engine owns every rule.
 */
export class SealRenderer {
  private readonly badgeG: Phaser.GameObjects.Graphics;
  private readonly lockG: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly seals: GateSealDef[];
  private readonly door: PlatformDef | null;
  private readonly badges: Badge[] = [];
  private readonly pipLabels: Phaser.GameObjects.Text[] = [];
  private readonly lockLabels: Phaser.GameObjects.Text[] = [];
  private sparks: Spark[] = [];
  private puffs: Puff[] = [];
  /** When each pip was last reached by a spark (renderer clock). */
  private pipFlash = new Map<number, number>();
  /** When each padlock fell (seconds on the renderer clock). */
  private fell: Map<string, number> = new Map();
  private clock = 0;

  public static wanted(level: LevelDef): boolean {
    return levelUsesGateSeals(level);
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.seals = level.gateSeals ?? [];
    this.door = sealDoor(level);
    this.badgeG = scene.add.graphics().setDepth(13.5);
    // Over the door's portcullis (Game.ts draws gates at depth 25).
    this.lockG = scene.add.graphics().setDepth(25.5);
    this.fx = scene.add.graphics().setDepth(21);
    // A seal's numeral in its badge ring: heavy Inter in brass.
    const numeral = (
      x: number,
      y: number,
      text: string,
      size: number,
      depth: number
    ): Phaser.GameObjects.Text =>
      scene.add
        .text(x, y, text, {
          fontFamily: WORLD_LABEL_FONT,
          fontSize: `${size}px`,
          fontStyle: '900',
          color: '#f2d27e',
          stroke: '#2a1c0c',
          strokeThickness: 3,
        })
        .setOrigin(0.5, 0.5)
        .setResolution(2)
        .setDepth(depth);
    // One standing free (under a tracker pip, beside a lock): a pill.
    const pill = (
      x: number,
      y: number,
      text: string,
      depth: number
    ): Phaser.GameObjects.Text =>
      addWorldPill(scene, x, y, text, BRASS_LIGHT, 8).setDepth(depth);
    this.seals.forEach((def, i) => {
      for (const { input, at } of this.badgeSpots(def)) {
        this.badges.push({
          seal: i,
          input,
          at,
          label: numeral(at.x, at.y + 0.5, def.id, 9, 13.6),
        });
      }
      this.pipLabels.push(pill(0, 0, def.id, 21.1));
      const lock = this.lockPoint(i);
      if (this.door) {
        this.lockLabels.push(
          pill(lock.x - 18, lock.y + 2, def.id, 25.6).setOrigin(1, 0.5)
        );
      }
    });
  }

  public destroy(): void {
    this.badgeG.destroy();
    this.lockG.destroy();
    this.fx.destroy();
    for (const b of this.badges) b.label.destroy();
    for (const t of this.pipLabels) t.destroy();
    for (const t of this.lockLabels) t.destroy();
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    const seal = this.seals.findIndex((s) => s.id === id);
    if (kind === 'seal-snap' && seal >= 0) {
      soundManager.playRopeSnap();
      for (const b of this.badges) {
        if (b.seal !== seal) continue;
        this.burst(b.at.x, b.at.y, SIGIL);
        this.sparks.push({ seal, from: b.at, age: 0 });
      }
    } else if (kind === 'seal-count' && seal >= 0) {
      soundManager.playClockTick();
      for (const b of this.badges) {
        if (b.seal === seal) this.burst(b.at.x, b.at.y, CRIMSON);
      }
    } else if (kind === 'gate-seals-open') {
      soundManager.playPortalUnlock();
      const d = this.door;
      if (d) this.burst(d.x + d.width / 2, d.y + d.height / 2, BRASS_LIGHT);
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.badgeG.clear();
    this.lockG.clear();
    this.fx.clear();
    for (const b of this.badges) this.drawBadge(sim, b);
    this.drawDoor(sim);
    this.drawPips(sim, view);
    this.drawSparks(view, dtSec);
    this.drawPuffs(dtSec);
  }

  /**
   * Where a seal's badges sit: one over each mechanism it listens to (a
   * plate or button, a socket, a bullseye), clear of the mechanism's own
   * art and of any block above it; or at its `from` point. A floor timer
   * button's sits beside its hourglass lamp.
   */
  private badgeSpots(
    def: GateSealDef
  ): Array<{ input: string | null; at: Point }> {
    if (def.from) return [{ input: null, at: def.from }];
    const spots: Array<{ input: string | null; at: Point }> = [];
    for (const id of sealInputIds(def)) {
      const p = circuitPoint(this.level, id);
      if (!p) continue;
      const timer = this.level.timerSwitches?.find((t) => t.id === id);
      let at: Point;
      if (timer && (timer.mount ?? 'floor') === 'floor') {
        // Beside the button's hourglass lamp.
        at = { x: p.x + 30, y: p.y - TIMER_LAMP_LIFT };
      } else if (this.level.switches.some((s) => s.id === id)) {
        at = { x: p.x, y: p.y - 26 };
      } else {
        // A bullseye facing sideways wears it behind its face; anything
        // else above it.
        const face = this.level.targets?.find((t) => t.id === id)?.facing;
        if (face === 'left') at = { x: p.x + 30, y: p.y };
        else if (face === 'right') at = { x: p.x - 30, y: p.y };
        else at = { x: p.x, y: p.y - 30 };
      }
      spots.push({ input: id, at: this.clearOfBlocks(at) });
    }
    return spots;
  }

  /** Lifts a badge above any block it would sit inside. */
  private clearOfBlocks(at: Point): Point {
    let y = at.y;
    for (let pass = 0; pass < 3; pass += 1) {
      const hit = this.level.platforms.find(
        (p) =>
          p !== this.door &&
          at.x + BADGE_R > p.x &&
          at.x - BADGE_R < p.x + p.width &&
          y + BADGE_R > p.y &&
          y - BADGE_R < p.y + p.height
      );
      if (!hit) break;
      y = hit.y - BADGE_R - 4;
    }
    return { x: at.x, y };
  }

  private drawBadge(sim: SimulationState, b: Badge): void {
    const def = this.seals[b.seal];
    if (!def) return;
    const g = this.badgeG;
    const { x, y } = b.at;
    const broken = sealBroken(sim, def.id);
    b.label.setAlpha(broken ? 0.4 : 1);
    if (broken) {
      g.fillStyle(SPENT_DARK, 0.85);
      g.fillCircle(x, y, BADGE_R);
      g.lineStyle(1.6, SPENT, 0.85);
      g.strokeCircle(x, y, BADGE_R);
      // The crack.
      g.lineStyle(1.4, SPENT, 0.95);
      g.beginPath();
      g.moveTo(x - 4, y - BADGE_R + 1);
      g.lineTo(x + 1, y - 3);
      g.lineTo(x - 2, y + 2);
      g.lineTo(x + 3, y + BADGE_R - 1);
      g.strokePath();
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3 + b.seal);
    g.fillStyle(SIGIL, 0.12 + 0.12 * pulse);
    g.fillCircle(x, y, BADGE_R + 6);
    g.fillStyle(IRON_DARK, 0.92);
    g.fillCircle(x, y, BADGE_R);
    g.lineStyle(2, BRASS, 1);
    g.strokeCircle(x, y, BADGE_R);
    this.drawProgressRing(sim, def, b);
  }

  /**
   * The ring around an intact badge: a counting seal's presses as
   * segments, a holding seal's hold as a sweep, a two-part seal's half as
   * a full ring while that badge's circuit is on.
   */
  private drawProgressRing(
    sim: SimulationState,
    def: GateSealDef,
    b: Badge
  ): void {
    const g = this.badgeG;
    const inp = def.input;
    const r = BADGE_R + 3.5;
    const top = -Math.PI / 2;
    const arc = (from: number, to: number, color: number, a: number): void => {
      g.lineStyle(2.5, color, a);
      g.beginPath();
      g.arc(b.at.x, b.at.y, r, from, to, false);
      g.strokePath();
    };
    if ('edges' in inp) {
      const n = Math.max(1, inp.count);
      const done = Math.round(sealProgress(sim, def) * n);
      const span = (Math.PI * 2) / n;
      for (let k = 0; k < n; k += 1) {
        const a0 = top + k * span + 0.18;
        const a1 = top + (k + 1) * span - 0.18;
        arc(a0, a1, k < done ? CRIMSON : SPENT, k < done ? 1 : 0.7);
      }
    } else if ('hold' in inp) {
      const f = sealProgress(sim, def);
      arc(0, Math.PI * 2, SPENT, 0.55);
      if (f > 0) arc(top, top + f * Math.PI * 2, CRIMSON, 1);
    } else if ('all' in inp && b.input) {
      if (sim.activeSwitches[b.input]) arc(0, Math.PI * 2, CRIMSON, 1);
      else arc(0, Math.PI * 2, SPENT, 0.55);
    }
  }

  /** Where seal i's padlock hangs on the door. */
  private lockPoint(i: number): Point {
    const d = this.door;
    if (!d) return { x: 0, y: 0 };
    const n = Math.max(1, this.seals.length);
    const top = d.y + Math.max(60, d.height * 0.22);
    const span = Math.min(d.height * 0.6, 40 * n);
    return { x: d.x + d.width / 2, y: top + (span * i) / n };
  }

  /** Numbered padlocks on the door; broken ones have fallen away. */
  private drawDoor(sim: SimulationState): void {
    const d = this.door;
    if (!d) return;
    const g = this.lockG;
    const open = this.seals.every((s) => sealBroken(sim, s.id));
    this.seals.forEach((def, i) => {
      const p = this.lockPoint(i);
      const broken = sealBroken(sim, def.id);
      this.lockLabels[i]?.setAlpha(open ? 0 : broken ? 0.35 : 1);
      if (broken && !this.fell.has(def.id)) this.fell.set(def.id, this.clock);
      if (!broken) this.fell.delete(def.id);
      const since = broken ? this.clock - (this.fell.get(def.id) ?? 0) : 0;
      if (broken && since > 0.8) return;
      const drop = broken ? since * since * 400 : 0;
      const alpha = broken ? Math.max(0, 1 - since / 0.8) : 1;
      const x = p.x;
      const y = p.y + drop;
      g.lineStyle(2.4, IRON, alpha);
      g.strokeCircle(x, y - 6, 5);
      g.fillStyle(BRASS, alpha);
      g.fillRoundedRect(x - 8, y - 4, 16, 13, 3);
      g.fillStyle(IRON_DARK, alpha);
      g.fillCircle(x, y + 2, 2);
      g.fillRect(x - 1, y + 2, 2, 4);
    });
    if (!open) {
      g.lineStyle(2, BRASS_LIGHT, 0.35 + 0.15 * Math.sin(this.clock * 3));
      g.strokeRect(d.x - 2, d.y, d.width + 4, d.height);
    }
  }

  /** Where seal i's pip sits in the tracker at the top of the view. */
  private pipPoint(i: number, view: ViewRect): Point {
    const n = this.seals.length;
    const x0 = view.x + view.width / 2 - ((n - 1) * PIP_GAP) / 2;
    return { x: x0 + i * PIP_GAP, y: view.y + PIP_Y };
  }

  /** The tracker: one numbered pip per seal, at the top of the view. */
  private drawPips(sim: SimulationState, view: ViewRect): void {
    const g = this.fx;
    const n = this.seals.length;
    const first = this.pipPoint(0, view);
    g.fillStyle(IRON_DARK, 0.6);
    g.fillRoundedRect(
      first.x - 15,
      first.y - 11,
      (n - 1) * PIP_GAP + 30,
      36,
      10
    );
    this.seals.forEach((def, i) => {
      const { x, y } = this.pipPoint(i, view);
      const broken = sealBroken(sim, def.id);
      const fill = sealProgress(sim, def);
      g.lineStyle(1.6, broken ? SPENT : BRASS_LIGHT, 0.95);
      g.strokeCircle(x, y, PIP_R);
      if (broken) {
        g.fillStyle(SPENT, 0.9);
        g.fillCircle(x, y, PIP_R - 2.5);
      } else if (fill > 0) {
        g.fillStyle(CRIMSON, 0.85);
        g.fillCircle(x, y, 1.5 + 3.5 * fill);
      } else {
        g.fillStyle(SIGIL, 0.75);
        g.fillCircle(x, y, 2.4);
      }
      const flashed = this.pipFlash.get(i);
      if (flashed !== undefined) {
        const t = (this.clock - flashed) / 0.4;
        if (t < 1) {
          g.lineStyle(2, WHITE, 0.9 * (1 - t));
          g.strokeCircle(x, y, PIP_R + 2 + 10 * t);
        } else {
          this.pipFlash.delete(i);
        }
      }
      this.pipLabels[i]?.setPosition(x, y + 15).setAlpha(broken ? 0.45 : 1);
    });
  }

  /**
   * Sparks arc from a snapped badge to its pip. One that starts off-screen
   * enters from the view's edge nearest its badge.
   */
  private drawSparks(view: ViewRect, dtSec: number): void {
    const g = this.fx;
    const kept: Spark[] = [];
    for (const s of this.sparks) {
      s.age += dtSec;
      const u = Math.min(1, s.age / SPARK_SEC);
      const from = {
        x: Phaser.Math.Clamp(s.from.x, view.x + 16, view.x + view.width - 16),
        y: Phaser.Math.Clamp(s.from.y, view.y + 16, view.y + view.height - 16),
      };
      const to = this.pipPoint(s.seal, view);
      for (let k = 4; k >= 0; k -= 1) {
        const p = arcAt(from, to, Math.max(0, u - k * 0.05));
        g.fillStyle(k === 0 ? WHITE : SIGIL, 0.9 - k * 0.17);
        g.fillCircle(p.x, p.y, 3.5 - k * 0.5);
      }
      if (u < 1) kept.push(s);
      else this.pipFlash.set(s.seal, this.clock);
    }
    this.sparks = kept;
  }

  private burst(x: number, y: number, color: number): void {
    this.puffs.push({ x, y, age: 0, life: 0.45, color });
  }

  private drawPuffs(dtSec: number): void {
    const g = this.fx;
    const kept: Puff[] = [];
    for (const p of this.puffs) {
      p.age += dtSec;
      const t = p.age / p.life;
      if (t >= 1) continue;
      g.lineStyle(2, p.color, 1 - t);
      g.strokeCircle(p.x, p.y, 4 + 22 * t);
      kept.push(p);
    }
    this.puffs = kept;
  }
}

/** A point along an eased, lifted arc from `a` to `b` (u in 0..1). */
const arcAt = (a: Point, b: Point, u: number): Point => {
  const t = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  const lift = Math.min(80, Math.hypot(b.x - a.x, b.y - a.y) * 0.2);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * lift,
  };
};
