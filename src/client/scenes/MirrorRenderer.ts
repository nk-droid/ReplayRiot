import * as Phaser from 'phaser';
import type { LevelDef, PlatformDef, Point } from '../../shared/levels';
import { MIRROR_SIZE, type MirrorDef } from '../../shared/mirrors';
import {
  PORTAL_RADIUS,
  portalLit,
  ringAt,
  type PortalTrack,
} from '../../shared/portals';
import {
  LASER_SHORT_TICKS,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

type Flash = { x: number; y: number; age: number; color: number };

const IRON = 0x2e2a44;
const SILVER = 0xc9d3e6;
const SILVER_BRIGHT = 0xf2f8ff;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe0b45c;
const BEAM = 0xff1e56;
const GLASS = 0xbfefff;
/** Each ring pair's glow, in order (`stage_069.md`: amber, grey, cyan, magenta, white). */
const PAIR_COLORS = [0xffbe0b, 0xb9b4cc, 0x7fe7ff, 0xff5ad1, 0xffffff];

/** Whether a chamber has anything this renderer draws. */
export const levelShowsMirrors = (level: LevelDef): boolean =>
  Boolean(level.mirrors?.length) ||
  Boolean(level.portals?.length) ||
  level.lasers.some((ls) => ls.reflect) ||
  level.platforms.some((p) => p.skin === 'glass-case') ||
  Boolean(level.targets?.some((t) => t.facing));

/**
 * The Hall of Mirrors' objects (`shared/mirrors.ts`, `shared/portals.ts`),
 * drawn: silver mirror blocks with their diagonal face and a painted turn
 * mark, folded laser beams along their traced path (a breaker ring draining
 * on the emitter while the beam is dark), portal rings as brass hoops of
 * rippling glass tinted per pair (both rings of a pair glow alike), clear
 * glass cases, and a face notch on bullseyes that take arrows from one
 * side only. Presentation only: the engine owns every rule.
 */
export class MirrorRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly mid: Phaser.GameObjects.Graphics;
  private readonly beam: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly cases: PlatformDef[];
  private sparks: Spark[] = [];
  private flashes: Flash[] = [];
  private clock = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(9.6);
    this.mid = scene.add.graphics().setDepth(12.5);
    this.beam = scene.add.graphics().setDepth(14);
    this.front = scene.add.graphics().setDepth(22);
    this.cases = level.platforms.filter((p) => p.skin === 'glass-case');
  }

  /** Bursts for this tick's mirror and ring events. */
  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    if (kind === 'mirror-bounce') {
      const m = (this.level.mirrors ?? []).find((x) => x.id === a);
      if (m) {
        const c = this.centre(m);
        this.burst(c.x, c.y, SILVER_BRIGHT, 6);
      }
      return;
    }
    if (kind === 'portal-pass') {
      const idx = (this.level.portals ?? []).findIndex((p) => p.id === a);
      const pair = this.level.portals?.[idx];
      if (!pair) return;
      const color = PAIR_COLORS[idx % PAIR_COLORS.length]!;
      // daily-066: a sliding ring flashes where it is now.
      const from = ringAt(pair, b === 'a' ? 'a' : 'b', sim.tick);
      const to = ringAt(pair, b === 'a' ? 'b' : 'a', sim.tick);
      this.flashes.push({ x: from.x, y: from.y, age: 0, color });
      this.flashes.push({ x: to.x, y: to.y, age: 0, color });
      this.burst(to.x, to.y, color, 8);
      if (!ev.endsWith(':shot') && sim.tick % 2 === 0) {
        soundManager.playCloneRelease();
      }
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.mid.clear();
    this.beam.clear();
    this.front.clear();
    const inView = (x: number, y: number, w: number, h: number): boolean =>
      x + w > view.x - 60 &&
      x < view.x + view.width + 60 &&
      y + h > view.y - 60 &&
      y < view.y + view.height + 60;
    for (const p of this.cases) {
      if (inView(p.x, p.y, p.width, p.height)) this.drawGlass(p);
    }
    for (const ls of this.level.lasers) {
      if (ls.reflect) this.drawFoldedBeam(sim, ls.id);
    }
    for (const m of this.level.mirrors ?? []) {
      if (inView(m.x, m.y, MIRROR_SIZE, MIRROR_SIZE)) this.drawMirror(m);
    }
    (this.level.portals ?? []).forEach((pair, i) => {
      const color = PAIR_COLORS[i % PAIR_COLORS.length]!;
      // daily-070: a switch-gated pair is dark until its circuits hold.
      const lit = portalLit(pair, sim.activeSwitches);
      // daily-066: a sliding ring's gear track, then the ring where it is.
      for (const track of [pair.aTrack, pair.bTrack]) {
        if (track) this.drawTrack(track, color);
      }
      for (const side of ['a', 'b'] as const) {
        const at = ringAt(pair, side, sim.tick);
        if (!inView(at.x - 20, at.y - 40, 40, 80)) continue;
        if (lit) this.drawRing(at, color, i);
        else this.drawDarkRing(at);
      }
    });
    for (const t of this.level.targets ?? []) {
      if (t.facing) this.drawFace(t.x, t.y, t.facing);
    }
    this.drawSparks(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.mid.destroy();
    this.beam.destroy();
    this.front.destroy();
  }

  private centre(m: MirrorDef): Point {
    return { x: m.x + MIRROR_SIZE / 2, y: m.y + MIRROR_SIZE / 2 };
  }

  private burst(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n + this.clock;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * 90,
        vy: Math.sin(a) * 90 - 20,
        age: 0,
        life: 0.4,
        color,
      });
    }
  }

  /** Clear glass: a pale fill, a bright rim and two diagonal glints. */
  private drawGlass(p: PlatformDef): void {
    const g = this.back;
    g.fillStyle(GLASS, 0.16);
    g.fillRect(p.x, p.y, p.width, p.height);
    g.lineStyle(1.5, 0xffffff, 0.55);
    g.strokeRect(p.x + 0.5, p.y + 0.5, p.width - 1, p.height - 1);
    g.lineStyle(2, 0xffffff, 0.22);
    const long = Math.max(p.width, p.height);
    for (const f of [0.25, 0.6]) {
      if (p.width >= p.height) {
        const x = p.x + p.width * f;
        g.lineBetween(x, p.y + p.height, x + p.height, p.y);
      } else {
        const y = p.y + long * f;
        g.lineBetween(p.x, y + p.width, p.x + p.width, y);
      }
    }
  }

  /** An iron block with a silver diagonal face and a painted turn mark. */
  private drawMirror(m: MirrorDef): void {
    const g = this.mid;
    const s = MIRROR_SIZE;
    g.fillStyle(IRON, 1);
    g.fillRect(m.x, m.y, s, s);
    g.lineStyle(2, SILVER, 0.9);
    g.strokeRect(m.x + 1, m.y + 1, s - 2, s - 2);
    // The silvered face: "/" bottom-left to top-right, "\" the other way.
    const lo = s - 3;
    const a = { x: m.x + 3, y: m.angle === 45 ? m.y + lo : m.y + 3 };
    const b = { x: m.x + lo, y: m.angle === 45 ? m.y + 3 : m.y + lo };
    g.lineStyle(5, SILVER_BRIGHT, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    const glint = 0.5 + 0.5 * Math.sin(this.clock * 3 + m.x * 0.01);
    g.lineStyle(2, 0xffffff, 0.4 + 0.5 * glint);
    g.lineBetween(
      a.x + (b.x - a.x) * 0.3,
      a.y + (b.y - a.y) * 0.3,
      a.x + (b.x - a.x) * 0.45,
      a.y + (b.y - a.y) * 0.45
    );
    // The painted turn mark: → into the face, then out up ("/") or down.
    const c = this.centre(m);
    const out = m.angle === 45 ? -1 : 1;
    g.lineStyle(1.5, 0x7fe7ff, 0.85);
    g.lineBetween(m.x + 4, c.y, c.x - 5, c.y);
    g.lineBetween(c.x, c.y + out * 5, c.x, c.y + out * 13);
    g.fillStyle(0x7fe7ff, 0.85);
    g.fillTriangle(
      c.x - 3,
      c.y + out * 13,
      c.x + 3,
      c.y + out * 13,
      c.x,
      c.y + out * 17
    );
  }

  /** The traced beam: lit (glow, core), or a faint dashed path while dark. */
  private drawFoldedBeam(sim: SimulationState, id: string): void {
    const path = sim.foldedBeams?.[id];
    const ls = this.level.lasers.find((l) => l.id === id);
    if (!ls) return;
    const on = Boolean(sim.activeLasers[id]);
    const g = this.beam;
    if (path && path.length > 1) {
      if (on) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 14);
        this.polyline(g, path, 10 + pulse * 3, BEAM, 0.22);
        this.polyline(g, path, 4, BEAM, 0.95);
        this.polyline(g, path, 1.5, 0xffffff, 0.9);
        for (let i = 1; i < path.length - 1; i += 1) {
          const p = path[i]!;
          g.fillStyle(0xffffff, 0.9);
          g.fillCircle(p.x, p.y, 3 + pulse);
          g.fillStyle(BEAM, 0.35);
          g.fillCircle(p.x, p.y, 9 + pulse * 2);
        }
      } else {
        for (let i = 1; i < path.length; i += 1) {
          this.dashed(g, path[i - 1]!, path[i]!, BEAM, 0.3);
        }
      }
    }
    // The emitter on the wall, and a ring draining while the beam is dark.
    const m = this.mid;
    m.fillStyle(IRON, 1);
    m.fillRect(ls.x1 - 4, ls.y1 - 12, 14, 24);
    m.fillStyle(on ? BEAM : 0x5a2233, 1);
    m.fillCircle(ls.x1 + 8, ls.y1, 5);
    const breaker = ls.controlledBySwitchIds[0];
    const target = (this.level.targets ?? []).find((t) => t.id === breaker);
    const shortLeft = sim.laserShorts[id] ?? 0;
    const lit = target ? (sim.targetsLit[target.id] ?? 0) : 0;
    const frac =
      shortLeft > 0
        ? shortLeft / LASER_SHORT_TICKS
        : target && lit > 0
          ? lit / Math.max(1, target.ticks)
          : 0;
    if (frac > 0) {
      const f = this.front;
      f.lineStyle(3, 0x7fe7ff, 0.95);
      f.beginPath();
      f.arc(
        ls.x1 + 8,
        ls.y1,
        13,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac),
        false
      );
      f.strokePath();
    }
  }

  /** A brass hoop of rippling glass, glowing its pair's colour. */
  private drawRing(at: Point, color: number, pairIdx: number): void {
    const r = PORTAL_RADIUS;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3 + pairIdx);
    const b = this.back;
    b.fillStyle(color, 0.1 + 0.08 * pulse);
    b.fillEllipse(at.x, at.y, 34, r * 2 + 14);
    b.fillStyle(color, 0.22);
    b.fillEllipse(at.x, at.y, 16, r * 2 - 4);
    // Ripples drifting through the glass.
    b.lineStyle(1.2, 0xffffff, 0.35);
    for (let k = 0; k < 3; k += 1) {
      const t = (this.clock * 0.6 + k / 3) % 1;
      const y = at.y - r + 6 + t * (r * 2 - 12);
      const half = 7 * Math.sqrt(Math.max(0, 1 - ((y - at.y) / r) ** 2));
      b.lineBetween(at.x - half, y, at.x + half, y);
    }
    const m = this.mid;
    m.lineStyle(4, BRASS, 1);
    m.strokeEllipse(at.x, at.y, 20, r * 2);
    m.lineStyle(1.5, BRASS_LIGHT, 0.9);
    m.strokeEllipse(at.x, at.y, 14, r * 2 - 6);
    m.fillStyle(color, 0.9);
    m.fillCircle(at.x, at.y - r - 1, 3);
  }

  /**
   * daily-070: a switch-gated ring while its circuits don't all hold: dull
   * brass round clear air, no glow, no ripples (it carries nothing).
   */
  private drawDarkRing(at: Point): void {
    const r = PORTAL_RADIUS;
    const m = this.mid;
    m.lineStyle(4, IRON, 0.9);
    m.strokeEllipse(at.x, at.y, 20, r * 2);
    m.lineStyle(1.5, BRASS, 0.45);
    m.strokeEllipse(at.x, at.y, 14, r * 2 - 6);
    m.fillStyle(0x5a5470, 0.9);
    m.fillCircle(at.x, at.y - r - 1, 3);
  }

  /**
   * daily-066: a sliding ring's gear track, a dashed rail in its pair's
   * colour with a brass cap at each end.
   */
  private drawTrack(track: PortalTrack, color: number): void {
    const g = this.back;
    for (let k = 1; k < track.path.length; k += 1) {
      this.dashed(g, track.path[k - 1]!, track.path[k]!, color, 0.55);
    }
    for (const end of [track.path[0], track.path[track.path.length - 1]]) {
      if (!end) continue;
      g.fillStyle(BRASS, 0.9);
      g.fillCircle(end.x, end.y, 4);
      g.lineStyle(1, BRASS_LIGHT, 0.9);
      g.strokeCircle(end.x, end.y, 4);
    }
  }

  /** A brass notch beside a bullseye's face: arrows only from that side. */
  private drawFace(
    x: number,
    y: number,
    facing: 'up' | 'down' | 'left' | 'right'
  ): void {
    const g = this.mid;
    const dx = facing === 'left' ? -1 : facing === 'right' ? 1 : 0;
    const dy = facing === 'up' ? -1 : facing === 'down' ? 1 : 0;
    const tipX = x + dx * 30;
    const tipY = y + dy * 30;
    const baseX = x + dx * 23;
    const baseY = y + dy * 23;
    g.fillStyle(BRASS_LIGHT, 0.9);
    g.fillTriangle(
      tipX,
      tipY,
      baseX + dy * 6,
      baseY + dx * 6,
      baseX - dy * 6,
      baseY - dx * 6
    );
  }

  private polyline(
    g: Phaser.GameObjects.Graphics,
    pts: readonly Point[],
    width: number,
    color: number,
    alpha: number
  ): void {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i]!.x, pts[i]!.y);
    g.strokePath();
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    p: Point,
    q: Point,
    color: number,
    alpha: number
  ): void {
    const len = Math.sqrt((q.x - p.x) ** 2 + (q.y - p.y) ** 2);
    if (len <= 0) return;
    g.lineStyle(1.5, color, alpha);
    for (let d = 0; d < len; d += 16) {
      const e = Math.min(len, d + 8);
      g.lineBetween(
        p.x + ((q.x - p.x) * d) / len,
        p.y + ((q.y - p.y) * d) / len,
        p.x + ((q.x - p.x) * e) / len,
        p.y + ((q.y - p.y) * e) / len
      );
    }
  }

  private drawSparks(dtSec: number): void {
    const f = this.front;
    for (const fl of this.flashes) {
      fl.age += dtSec;
      const t = fl.age / 0.4;
      f.lineStyle(3 * (1 - t), fl.color, 0.9 * (1 - t));
      f.strokeEllipse(fl.x, fl.y, 20 + 30 * t, PORTAL_RADIUS * 2 + 30 * t);
    }
    this.flashes = this.flashes.filter((fl) => fl.age < 0.4);
    if (this.sparks.length > 200)
      this.sparks.splice(0, this.sparks.length - 200);
    for (const s of this.sparks) {
      s.age += dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      f.fillStyle(s.color, 0.85 * (1 - s.age / s.life));
      f.fillRect(s.x - 1, s.y - 1, 2.5, 2.5);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
  }
}
