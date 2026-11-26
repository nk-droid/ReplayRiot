import * as Phaser from 'phaser';
import {
  CARRIAGE_H,
  CARRIAGE_W,
  RIFT_EXPOSURE_TICKS,
  carriageAt,
  lampAimPoint,
  lampAngleDeg,
  riftFieldLive,
  riftFieldRect,
  riftNodeAt,
  type RiftStrain,
  type RiftZoneDef,
} from '../../shared/corruption';
import type { LampDef, LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  LAMP_PURIFY_TICKS,
  lampLit,
  type SimulationState,
} from '../../shared/simulation';
import { isEclipseDark, lampIsFixed, skyTick } from '../../shared/eclipse';
import { soundManager } from '../audio/SoundManager';
import { drawColdLens } from './EclipseRenderer';
import { StrainRenderer } from './StrainRenderer';
import { MoteFeralRenderer } from './MoteFeralRenderer';
import { MirrorStrainRenderer, drawMirrorIcon } from './MirrorStrainRenderer';

type ViewRect = { x: number; y: number; width: number; height: number };

type Mote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

/** A wisp of static rising off a rift field's seam, gone by its top. */
type Wisp = {
  x: number;
  y: number;
  vy: number;
  sway: number;
  phase: number;
  age: number;
  life: number;
  color: number;
  core: boolean;
};

/** A cheap, stable 0..1 hash for jagged seams and crackle spots. */
const hash01 = (a: number, b: number): number => {
  const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

type Flash = { x: number; y: number; age: number; color: number };

/** Each strain's colour (`corrupted_clones.md` §4): shape first, colour second. */
const STRAIN_COLOR: Record<RiftStrain, number> = {
  stall: 0xb9b4cc,
  loop: 0xffbe0b,
  mirror: 0x7fe7ff,
  feral: 0xff3d5a,
};
/** A stalled echo: desaturated stone-grey, a shade bluer than a statue. */
const STALL_TINT = 0xa7a3bf;
const LAMP_LIGHT = 0xfff1c9;
const BRASS = 0xb8893a;
const BRASS_DARK = 0x6e5124;
const IRON = 0x2e2a44;

/** Whether a chamber needs this renderer (Lv 150 draws its own lamp). */
export const levelShowsCorruption = (level: LevelDef): boolean =>
  Boolean(level.riftFields?.length) ||
  Boolean(level.rifts?.length) ||
  Boolean(level.motes?.length) ||
  level.corruption === true ||
  // Stage 66: the Bishop's Loop smoke (no snags in his arena).
  Boolean(level.bishop?.length) ||
  // Stage 73: the Matron's shards hex echoes Mirror (no snags in her hall).
  Boolean(level.matron?.length) ||
  (!level.lastEcho && Boolean(level.lamps?.length));

/**
 * Corruption, drawn (`shared/corruption.ts`): grey static boiling in each
 * rift field, its node crystal (behind a bone grille when it can't be
 * covered, dark once smothered), the exposure ring filling around an echo
 * in static, stalled echoes in cracked grey with a stopped clock on the
 * chest, clarity lamps with their cones (faint when dark) and the white
 * purify ring inside the exposure ring. While you're in static a dashed
 * ring shows what an echo of your run would feel there (you're immune).
 * Presentation only: the engine owns every rule.
 */
export class CorruptionRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly mid: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private motes: Mote[] = [];
  private wisps: Wisp[] = [];
  /** Wisps owed to each field (fractions carry to the next frame). */
  private wispDebt = new Map<string, number>();
  /** This frame's step, for spawning wisps while drawing fields. */
  private frameDt = 0;
  private flashes: Flash[] = [];
  /** Ghost sprites this renderer tinted (cleared again when they wake). */
  private tinted = new Set<number>();
  private clock = 0;
  /** The last tick a sweeping lamp chimed at the end of its sweep. */
  private chimeTick = -1;
  /** Drift ghosts, Loop rings and trails, press plates (`StrainRenderer`). */
  private readonly strains: StrainRenderer;
  /** Rift motes, arrow-darkened nodes, ferals (`MoteFeralRenderer`). */
  private readonly hunt: MoteFeralRenderer;
  /** Mirror echoes' glass seam and dotted path (`MirrorStrainRenderer`). */
  private readonly mirrored: MirrorStrainRenderer;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(9.6);
    this.mid = scene.add.graphics().setDepth(12);
    this.front = scene.add.graphics().setDepth(22);
    this.strains = new StrainRenderer(scene, level);
    this.hunt = new MoteFeralRenderer(scene, level);
    this.mirrored = new MirrorStrainRenderer(scene, level);
  }

  /** Sounds and bursts for this tick's corruption events. */
  public onEvent(ev: string, sim: SimulationState): void {
    this.strains.onEvent(ev);
    this.hunt.onEvent(ev, sim);
    const [kind, a, b] = ev.split(':');
    switch (kind) {
      case 'clone-fractured': {
        soundManager.playTimeStop();
        const g = sim.ghosts[Number(a)];
        const color =
          b === 'loop' || b === 'mirror' || b === 'feral'
            ? STRAIN_COLOR[b]
            : STRAIN_COLOR.stall;
        if (g) this.flash(g.x + ACTOR_WIDTH / 2, g.y + ACTOR_HEIGHT / 2, color);
        break;
      }
      case 'clone-purified': {
        if (this.level.lastEcho) break;
        soundManager.playCloneRelease();
        const g = sim.ghosts[Number(a)];
        if (g) {
          this.flash(g.x + ACTOR_WIDTH / 2, g.y + ACTOR_HEIGHT / 2, LAMP_LIGHT);
        }
        break;
      }
      case 'rift-node-smothered': {
        soundManager.playCrumbleFall();
        const def = (this.level.riftFields ?? []).find((f) => f.id === a);
        if (def) {
          const n = riftNodeAt(sim, def);
          this.flash(n.x, n.y, STRAIN_COLOR[def.strain]);
        }
        break;
      }
      case 'rift-carriage-halted': {
        // A drifting field's carriage bumps into something on its rail.
        const def = (this.level.riftFields ?? []).find((f) => f.id === a);
        const c = def ? carriageAt(sim, def) : null;
        if (c) this.flash(c.x, c.y - CARRIAGE_H / 2, BRASS);
        break;
      }
      default:
        break;
    }
  }

  public update(
    sim: SimulationState,
    dtSec: number,
    view: ViewRect,
    ghostSprites: Phaser.GameObjects.Image[]
  ): void {
    this.clock += dtSec;
    this.frameDt = dtSec;
    this.back.clear();
    this.mid.clear();
    this.front.clear();
    const inView = (x: number, w: number): boolean =>
      x + w > view.x - 60 && x < view.x + view.width + 60;
    for (const def of this.level.riftFields ?? []) {
      if (def.rail) {
        // Stage 130: a drifting field, its rail and its carriage.
        const lo = Math.min(def.rail.from.x, def.rail.to.x) - def.rect.w / 2;
        const hi = Math.max(def.rail.from.x, def.rail.to.x) + def.rect.w / 2;
        if (!inView(lo, hi - lo)) continue;
        this.drawRail(def);
        this.drawField(sim, def);
        this.drawCarriage(sim, def);
      } else if (inView(def.rect.x, def.rect.w)) this.drawField(sim, def);
    }
    if (!this.level.lastEcho) {
      for (const lamp of this.level.lamps ?? []) {
        if (lamp.arc) this.drawSweepLamp(sim, lamp);
        else if (inView(lamp.x - 120, 240)) this.drawLamp(sim, lamp);
      }
    }
    this.drawEchoes(sim, ghostSprites);
    this.strains.update(sim, dtSec);
    this.hunt.update(sim, dtSec, view);
    this.mirrored.update(sim, dtSec);
    this.drawRunnerPreview(sim);
    this.drawWisps(dtSec);
    this.drawMotes(dtSec);
  }

  public destroy(): void {
    this.strains.destroy();
    this.hunt.destroy();
    this.mirrored.destroy();
    this.back.destroy();
    this.mid.destroy();
    this.front.destroy();
  }

  private flash(x: number, y: number, color: number): void {
    this.flashes.push({ x, y, age: 0, color });
    for (let i = 0; i < 10; i += 1) {
      const a = (Math.PI * 2 * i) / 10;
      this.motes.push({
        x,
        y,
        vx: Math.cos(a) * 70,
        vy: Math.sin(a) * 70 - 20,
        age: 0,
        life: 0.5,
        color,
      });
    }
  }

  /**
   * A rift field without a box: a glowing seam along its floor (its lower
   * edge when it hangs in the air), wisps of static rising off the seam and
   * fading out at the field's top, a few crackling sparks, and its node.
   */
  private drawField(sim: SimulationState, def: RiftZoneDef): void {
    const { x, y, w, h } = riftFieldRect(sim, def);
    const color = STRAIN_COLOR[def.strain];
    const live = riftFieldLive(sim, def);
    // Stage 135: static thickens in the eclipse's dark (exposure ×2).
    const thick = live && isEclipseDark(sim.level, skyTick(sim)) ? 2 : 1;
    const g = this.back;
    const bottom = y + h;
    const flick = 0.75 + 0.25 * Math.sin(this.clock * 9 + x * 0.01);
    const seam = (): void => {
      g.beginPath();
      g.moveTo(x, bottom - 1);
      for (let k = 1, px = x + 12; px < x + w; k += 1, px += 12) {
        g.lineTo(px, bottom - 1 - hash01(k, x) * 3);
      }
      g.lineTo(x + w, bottom - 1);
      g.strokePath();
    };
    g.lineStyle(6, color, (live ? 0.16 * thick : 0.05) * flick);
    seam();
    g.lineStyle(1.5, live ? 0xffffff : color, live ? 0.7 * flick : 0.3);
    seam();
    if (live) {
      // Wisps rise off the seam; denser in the dark.
      const owed =
        (this.wispDebt.get(def.id) ?? 0) + (w / 24) * thick * this.frameDt;
      let n = Math.floor(owed);
      this.wispDebt.set(def.id, owed - n);
      while (n > 0 && this.wisps.length < 260) {
        n -= 1;
        const vy = -(34 + Math.random() * 30);
        this.wisps.push({
          x: x + 4 + Math.random() * Math.max(1, w - 8),
          y: bottom - 2 - Math.random() * 6,
          vy,
          sway: 2 + Math.random() * 4,
          phase: Math.random() * Math.PI * 2,
          age: 0,
          life: ((h - 8) / -vy) * (0.75 + Math.random() * 0.25),
          color,
          core: Math.random() < 0.25,
        });
      }
      // A few sparks that crackle and jump about inside.
      const frame = Math.floor(this.clock * 15);
      const count = Math.max(2, Math.floor((w * h) / 9000)) * thick;
      for (let i = 0; i < count; i += 1) {
        const sx = x + 6 + hash01(i, frame) * Math.max(1, w - 12);
        const sy = y + 6 + hash01(frame, i + 7) * Math.max(1, h - 12);
        const d = hash01(i + 3, frame) < 0.5 ? -1 : 1;
        g.lineStyle(1, i % 2 === 0 ? 0xffffff : color, 0.55);
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + 3, sy - 3 * d);
        g.lineTo(sx + 6, sy + 2 * d);
        g.lineTo(sx + 9, sy - 1 * d);
        g.strokePath();
      }
    }
    this.drawNode(def, live, riftNodeAt(sim, def));
  }

  /** Steps and draws every field's wisps: short swaying strokes, fading. */
  private drawWisps(dtSec: number): void {
    const g = this.back;
    for (const wp of this.wisps) {
      wp.age += dtSec;
      wp.y += wp.vy * dtSec;
      const t = wp.age / wp.life;
      const sx = wp.x + Math.sin(this.clock * 3 + wp.phase) * wp.sway;
      const alpha = Math.sin(Math.PI * Math.min(1, t)) * 0.5;
      g.lineStyle(1.5, wp.core ? 0xffffff : wp.color, alpha);
      g.lineBetween(
        sx,
        wp.y,
        sx - Math.cos(this.clock * 3 + wp.phase) * 2,
        wp.y + 8
      );
    }
    this.wisps = this.wisps.filter((wp) => wp.age < wp.life);
  }

  /**
   * A drifting field's rail (stage 130): a brass track inlaid in the floor,
   * worn grooves where the sled runs, and an iron stop at each end.
   */
  private drawRail(def: RiftZoneDef): void {
    const rail = def.rail;
    if (!rail) return;
    const g = this.back;
    const a = rail.from.x <= rail.to.x ? rail.from : rail.to;
    const b = rail.from.x <= rail.to.x ? rail.to : rail.from;
    const x0 = a.x - CARRIAGE_W / 2 - 8;
    const x1 = b.x + CARRIAGE_W / 2 + 8;
    const y = a.y;
    g.fillStyle(BRASS_DARK, 0.95);
    g.fillRect(x0, y - 3, x1 - x0, 5);
    g.lineStyle(1.2, BRASS, 0.9);
    g.lineBetween(x0, y - 3, x1, y - 3);
    // Worn grooves where the sled runs.
    g.lineStyle(1, 0x2a2238, 0.6);
    for (let gx = a.x - CARRIAGE_W / 2; gx < b.x + CARRIAGE_W / 2; gx += 14) {
      g.lineBetween(gx, y - 1, gx + 7, y - 1);
    }
    // End-stops.
    for (const sx of [x0, x1 - 8]) {
      g.fillStyle(IRON, 1);
      g.fillRect(sx, y - 14, 8, 14);
      g.lineStyle(1.2, BRASS, 0.8);
      g.strokeRect(sx, y - 14, 8, 14);
    }
  }

  /**
   * The carriage: a brass sled under the node crystal, its runners turning
   * as it moves; dull and dark once stone holds it (smothered).
   */
  private drawCarriage(sim: SimulationState, def: RiftZoneDef): void {
    const c = carriageAt(sim, def);
    if (!c) return;
    const st = sim.corruption?.drift[def.id];
    const dead = st?.halt === 'stone';
    const g = this.mid;
    const x = c.x - CARRIAGE_W / 2;
    const y = c.y - CARRIAGE_H;
    g.fillStyle(dead ? 0x3d3528 : BRASS_DARK, 1);
    g.fillRoundedRect(x, y + 4, CARRIAGE_W, CARRIAGE_H - 8, 4);
    g.fillStyle(dead ? 0x5b5040 : BRASS, 1);
    g.fillRect(x + 3, y + 4, CARRIAGE_W - 6, 4);
    g.lineStyle(1.2, IRON, 1);
    g.strokeRoundedRect(x, y + 4, CARRIAGE_W, CARRIAGE_H - 8, 4);
    // Two runners whose spokes turn with the distance travelled.
    const turn = st && !st.halt && !st.dwell ? (c.x / 6) % (Math.PI * 2) : 0;
    for (const wx of [x + 9, x + CARRIAGE_W - 9]) {
      g.fillStyle(IRON, 1);
      g.fillCircle(wx, c.y - 4, 4);
      g.lineStyle(1, dead ? 0x5b5040 : BRASS, 1);
      g.lineBetween(
        wx - 3 * Math.cos(turn),
        c.y - 4 - 3 * Math.sin(turn),
        wx + 3 * Math.cos(turn),
        c.y - 4 + 3 * Math.sin(turn)
      );
    }
    if (st?.halt === 'body' && !dead) {
      // Straining against whoever stands in its way.
      g.lineStyle(1.5, BRASS, 0.5 + 0.4 * Math.sin(this.clock * 20));
      g.strokeRoundedRect(x - 2, y + 2, CARRIAGE_W + 4, CARRIAGE_H - 4, 5);
    }
  }

  /** The emitter crystal, its strain icon, and a grille if it can't be covered. */
  private drawNode(def: RiftZoneDef, live: boolean, at: Point): void {
    const g = this.mid;
    const { x, y } = at;
    const color = STRAIN_COLOR[def.strain];
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
    if (live) {
      g.fillStyle(color, 0.18 + 0.12 * pulse);
      g.fillCircle(x, y - 8, 15);
    }
    // The crystal: a violet-grey shard standing on its point.
    g.fillStyle(live ? 0x8d7fb8 : 0x3a3450, 1);
    g.fillTriangle(x, y - 22, x - 7, y - 8, x + 7, y - 8);
    g.fillTriangle(x - 7, y - 8, x + 7, y - 8, x, y);
    g.fillStyle(live ? 0xe6defa : 0x5a5370, live ? 0.8 : 0.6);
    g.fillTriangle(x, y - 20, x - 3, y - 9, x + 2, y - 9);
    if (def.nodeCoverable === false) {
      // A bone grille in front of it.
      g.lineStyle(2, 0xd9cfb8, 0.9);
      g.strokeRect(x - 10, y - 26, 20, 26);
      for (const bx of [-5, 0, 5]) g.lineBetween(x + bx, y - 26, x + bx, y);
      g.lineBetween(x - 10, y - 13, x + 10, y - 13);
    }
    // Its strain icon floats above: a stopped clock for Stall.
    this.drawStrainIcon(g, def.strain, x, y - 38, live ? 0.95 : 0.35);
  }

  private drawStrainIcon(
    g: Phaser.GameObjects.Graphics,
    strain: RiftStrain,
    x: number,
    y: number,
    alpha: number
  ): void {
    const color = STRAIN_COLOR[strain];
    g.fillStyle(0x161126, 0.75 * alpha);
    g.fillCircle(x, y, 9);
    g.lineStyle(1.8, color, alpha);
    g.strokeCircle(x, y, 8);
    if (strain === 'stall') {
      // Hands stopped at ten to two, and a crack across the face.
      g.lineBetween(x, y, x - 4, y - 3);
      g.lineBetween(x, y, x + 3, y - 5);
      g.lineStyle(1, 0xffffff, 0.7 * alpha);
      g.lineBetween(x + 2, y + 2, x + 6, y + 5);
    } else if (strain === 'loop') {
      // A ring that chases its own tail.
      g.beginPath();
      g.arc(x, y, 4.5, -Math.PI * 0.35, Math.PI * 1.35);
      g.strokePath();
      g.fillStyle(color, alpha);
      g.fillTriangle(x + 2, y - 7, x + 6.5, y - 3.5, x + 1, y - 2);
    } else if (strain === 'mirror') {
      drawMirrorIcon(g, x, y, alpha);
    } else if (strain === 'feral') {
      // A red eye, slit like a hunter's.
      g.fillStyle(color, alpha);
      g.fillEllipse(x, y, 11, 6);
      g.fillStyle(0x161126, alpha);
      g.fillEllipse(x, y, 2.5, 5.5);
    } else {
      g.fillStyle(color, alpha);
      g.fillCircle(x, y, 3);
    }
  }

  /** A brass lantern, its cone (faint while dark), and the pool it lights. */
  private drawLamp(sim: SimulationState, lamp: LampDef): void {
    const lit = lampLit(sim, lamp);
    const aim = lampAimPoint(lamp, sim.tick);
    const ux = aim.x - lamp.x;
    const uy = aim.y - lamp.y;
    const norm = Math.max(1, Math.sqrt(ux * ux + uy * uy));
    const dx = ux / norm;
    const dy = uy / norm;
    const spread = lamp.halfWidthRatio;
    const L = lamp.length;
    const ax = lamp.x + (L * (dx - spread * dy)) / Math.sqrt(1 + spread ** 2);
    const ay = lamp.y + (L * (dy + spread * dx)) / Math.sqrt(1 + spread ** 2);
    const bx = lamp.x + (L * (dx + spread * dy)) / Math.sqrt(1 + spread ** 2);
    const by = lamp.y + (L * (dy - spread * dx)) / Math.sqrt(1 + spread ** 2);
    const g = this.back;
    const flicker = 0.9 + 0.1 * Math.sin(this.clock * 11 + lamp.x);
    g.fillStyle(LAMP_LIGHT, lit ? 0.16 * flicker : 0.035);
    g.fillTriangle(lamp.x, lamp.y, ax, ay, bx, by);
    g.lineStyle(1.5, LAMP_LIGHT, lit ? 0.45 : 0.14);
    g.lineBetween(lamp.x, lamp.y, ax, ay);
    g.lineBetween(lamp.x, lamp.y, bx, by);
    if (lit) {
      // The pool of light where the cone meets the floor.
      const half = Math.abs(bx - ax) / 2;
      g.fillStyle(LAMP_LIGHT, 0.22 * flicker);
      g.fillEllipse((ax + bx) / 2, Math.max(ay, by) - 2, half * 2, 10);
    }
    // The lantern: a bracket, a brass cage and a white glass lens.
    const m = this.mid;
    m.lineStyle(2, IRON, 1);
    m.lineBetween(lamp.x, lamp.y - 16, lamp.x, lamp.y - 30);
    m.fillStyle(BRASS_DARK, 1);
    m.fillRoundedRect(lamp.x - 10, lamp.y - 16, 20, 18, 4);
    m.fillStyle(BRASS, 1);
    m.fillRect(lamp.x - 12, lamp.y - 18, 24, 4);
    m.fillStyle(lit ? 0xffffff : 0x6c6688, lit ? 1 : 0.9);
    m.fillRoundedRect(lamp.x - 6, lamp.y - 12, 12, 11, 3);
    if (lit) {
      m.fillStyle(LAMP_LIGHT, 0.35 * flicker);
      m.fillCircle(lamp.x, lamp.y - 6, 14);
    } else if (isEclipseDark(sim.level, skyTick(sim))) {
      drawColdLens(m, lamp.x, lamp.y - 6, 5.5);
    }
  }

  /**
   * A sweeping lamp, angle form (stage 86's Keeper's Eye): the faint fan
   * of its sweep painted on the wall, a white blade turning about a brass
   * lens drum, and a low chime at each end of the sweep.
   */
  private drawSweepLamp(sim: SimulationState, lamp: LampDef): void {
    const deg = lampAngleDeg(lamp, sim.tick);
    if (deg === null || !lamp.arc) return;
    const lit = lampLit(sim, lamp);
    const rad = Math.PI / 180;
    const half =
      lamp.cone?.halfAngleDeg ?? Math.atan(lamp.halfWidthRatio) / rad;
    const L = lamp.length;
    const { x, y } = lamp;
    const ray = (a: number, r: number): [number, number] => [
      x + Math.cos(a * rad) * r,
      y + Math.sin(a * rad) * r,
    ];
    const g = this.back;
    // The painted fan: where the blade will pass, with its two end rays.
    const lo = Math.min(lamp.arc.fromDeg, lamp.arc.toDeg) - half;
    const hi = Math.max(lamp.arc.fromDeg, lamp.arc.toDeg) + half;
    const fixed = lampIsFixed(lamp);
    g.fillStyle(LAMP_LIGHT, 0.025);
    g.slice(x, y, L, lo * rad, hi * rad, false);
    g.fillPath();
    g.lineStyle(1, LAMP_LIGHT, 0.12);
    for (const a of fixed ? [] : [lamp.arc.fromDeg, lamp.arc.toDeg]) {
      for (let r = 40; r < L; r += 36) {
        const [x0, y0] = ray(a, r);
        const [x1, y1] = ray(a, r + 16);
        g.lineBetween(x0, y0, x1, y1);
      }
    }
    // The blade: a soft outer cone, a brighter core.
    const flicker = 0.92 + 0.08 * Math.sin(this.clock * 9 + x);
    const layers: [number, number][] = lit
      ? [
          [1, 0.1 * flicker],
          [0.6, 0.1 * flicker],
          [0.25, 0.16 * flicker],
        ]
      : [[1, 0.03]];
    for (const [k, alpha] of layers) {
      const [ax, ay] = ray(deg - half * k, L);
      const [bx, by] = ray(deg + half * k, L);
      g.fillStyle(LAMP_LIGHT, alpha);
      g.fillTriangle(x, y, ax, ay, bx, by);
    }
    const [ax, ay] = ray(deg - half, L);
    const [bx, by] = ray(deg + half, L);
    g.lineStyle(1.5, LAMP_LIGHT, lit ? 0.4 : 0.12);
    g.lineBetween(x, y, ax, ay);
    g.lineBetween(x, y, bx, by);
    // The lens drum: brass, iron-rimmed, its glass face turned to the blade.
    const m = this.mid;
    m.fillStyle(BRASS_DARK, 1);
    m.fillCircle(x, y, 17);
    m.lineStyle(3, IRON, 1);
    m.strokeCircle(x, y, 17);
    m.fillStyle(BRASS, 1);
    m.fillCircle(x, y, 9);
    const [lx, ly] = ray(deg, 11);
    m.fillStyle(lit ? 0xffffff : 0x6c6688, lit ? 1 : 0.9);
    m.fillCircle(lx, ly, 6);
    if (lit) {
      m.fillStyle(LAMP_LIGHT, 0.3 * flicker);
      m.fillCircle(lx, ly, 15);
    } else if (isEclipseDark(sim.level, skyTick(sim))) {
      drawColdLens(m, lx, ly, 6);
    }
    // A low chime as it turns back at either end.
    const period = Math.max(2, lamp.arc.periodTicks);
    const phase = sim.tick % period;
    if (
      !fixed &&
      sim.tick > 0 &&
      sim.tick !== this.chimeTick &&
      (phase === 0 || phase === Math.floor(period / 2))
    ) {
      this.chimeTick = sim.tick;
      if (lit) soundManager.playClockTick();
    }
  }

  /**
   * Exposure rings round clean echoes in static, purify rings round
   * corrupted echoes in a lit cone, and the stalled look (grey, cracked,
   * a stopped clock on the chest).
   */
  private drawEchoes(
    sim: SimulationState,
    ghostSprites: Phaser.GameObjects.Image[]
  ): void {
    const f = this.front;
    const fields = this.level.riftFields ?? [];
    sim.ghosts.forEach((ghost, i) => {
      const cx = ghost.x + ACTOR_WIDTH / 2;
      const cy = ghost.y + ACTOR_HEIGHT / 2;
      const sprite = ghostSprites[i];
      const exposure = sim.corruption?.exposure[i] ?? 0;
      if (ghost.alive && ghost.strain === 'none' && exposure > 0) {
        const field = fields.find(
          (d) => d.id === sim.corruption?.exposureField[i]
        );
        const color = field ? STRAIN_COLOR[field.strain] : 0xb9b4cc;
        const frac = Math.min(1, exposure / RIFT_EXPOSURE_TICKS);
        f.lineStyle(3, 0x161126, 0.55);
        f.strokeCircle(cx, cy, 25);
        f.lineStyle(3, color, 0.95);
        f.beginPath();
        f.arc(cx, cy, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        f.strokePath();
      }
      const strain = ghost.strain;
      const corrupted = ghost.alive && strain !== 'none';
      if (corrupted && ghost.lampTicks > 0) {
        f.lineStyle(2.5, LAMP_LIGHT, 0.95);
        f.beginPath();
        f.arc(
          cx,
          cy,
          20,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * ghost.lampTicks) / LAMP_PURIFY_TICKS
        );
        f.strokePath();
      }
      if (!sprite) return;
      if (ghost.alive && strain !== 'none' && !this.level.lastEcho) {
        if (strain === 'stall') {
          sprite.setTint(STALL_TINT).setTintMode(Phaser.TintModes.FILL);
          this.drawStallMarks(cx, ghost.y);
        } else {
          sprite.setTint(STRAIN_COLOR[strain]);
          sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        }
        this.drawStrainIcon(f, strain, cx, ghost.y - 16, 0.95);
        this.tinted.add(i);
      } else if (this.tinted.has(i)) {
        this.tinted.delete(i);
        if (ghost.fate === 'active') {
          sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }
    });
  }

  /** Cracked glass and a frozen clock face over a stalled echo's chest. */
  private drawStallMarks(cx: number, top: number): void {
    const f = this.front;
    f.lineStyle(1.4, 0x4a4558, 0.9);
    f.beginPath();
    f.moveTo(cx - 9, top + 6);
    f.lineTo(cx - 4, top + 14);
    f.lineTo(cx - 8, top + 22);
    f.lineTo(cx - 3, top + 32);
    f.strokePath();
    f.beginPath();
    f.moveTo(cx + 9, top + 10);
    f.lineTo(cx + 5, top + 18);
    f.lineTo(cx + 9, top + 28);
    f.strokePath();
    f.fillStyle(0xe8e4f4, 0.9);
    f.fillCircle(cx, top + 21, 6);
    f.lineStyle(1.2, 0x4a4558, 1);
    f.strokeCircle(cx, top + 21, 6);
    f.lineBetween(cx, top + 21, cx - 3, top + 18);
    f.lineBetween(cx, top + 21, cx + 2, top + 17);
  }

  /** You're immune, but a dashed ring shows what an echo of you would feel. */
  private drawRunnerPreview(sim: SimulationState): void {
    const n = sim.corruption?.runnerExposure ?? 0;
    if (n <= 0 || !sim.player.alive) return;
    const cx = sim.player.x + ACTOR_WIDTH / 2;
    const cy = sim.player.y + ACTOR_HEIGHT / 2;
    const frac = Math.min(1, n / RIFT_EXPOSURE_TICKS);
    const f = this.front;
    const full = n >= RIFT_EXPOSURE_TICKS;
    f.lineStyle(
      2,
      0xb9b4cc,
      full ? 0.25 + 0.2 * Math.sin(this.clock * 8) : 0.5
    );
    const steps = 24;
    const shown = Math.ceil(steps * frac);
    for (let s = 0; s < shown; s += 2) {
      const a0 = -Math.PI / 2 + (Math.PI * 2 * s) / steps;
      const a1 = -Math.PI / 2 + (Math.PI * 2 * (s + 1)) / steps;
      f.beginPath();
      f.arc(cx, cy, 27, a0, a1);
      f.strokePath();
    }
  }

  private drawMotes(dtSec: number): void {
    const f = this.front;
    for (const fl of this.flashes) {
      fl.age += dtSec;
      const t = fl.age / 0.45;
      f.lineStyle(3 * (1 - t), fl.color, 0.9 * (1 - t));
      f.strokeCircle(fl.x, fl.y, 12 + 30 * t);
    }
    this.flashes = this.flashes.filter((fl) => fl.age < 0.45);
    if (this.motes.length > 220) this.motes.splice(0, this.motes.length - 220);
    for (const m of this.motes) {
      m.age += dtSec;
      m.x += m.vx * dtSec;
      m.y += m.vy * dtSec;
      f.fillStyle(m.color, 0.7 * (1 - m.age / m.life));
      f.fillRect(m.x, m.y, 2, 2);
    }
    this.motes = this.motes.filter((m) => m.age < m.life);
  }
}
