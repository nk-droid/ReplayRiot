import * as Phaser from 'phaser';
import { bossPhaseAt, type BossPlacement } from '../../shared/bosses';
import {
  CAGE_RADIUS,
  FACE_RADIUS,
  cageBeatOf,
  cageBrokenAt,
  cageOpen,
  faceOpen,
  isFreezeMark,
  lagwardenPhase,
  lagwardenPhaseLevel,
  leverFlipped,
  sealHeld,
  sealLive,
  timeStopCycle,
  type LagwardenPhaseDef,
} from '../../shared/lagwarden';
import type { LevelDef, LeverDef, SwitchDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';
import type { BossStage } from './BossStage';

type ViewRect = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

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

type Ring = { x: number; y: number; age: number; color: number };

const ICE = 0x7fe7ff;
const GOLD = 0xffd166;
const CRIMSON = 0xff2a55;
const EMBER = 0xff5a3c;
const IRON = 0x4a4560;
const IRON_DARK = 0x0b0614;
const LINK = 0x8a789f;
const DECK = 0x3b3a4f;
const DECK_LIGHT = 0x5d5577;
/** Seconds for a flipped lever to swing its chain over to the plate. */
const SWING_SEC = 0.25;
/** The iron deck that slams over the well after phase 1 (40 ticks). */
const DECK_SLAM_SEC = 40 / 60;
/** The deck cracking into crumbling spans after phase 2 (60 ticks). */
const CRACK_SEC = 1;

/**
 * Stage 16's boss on stage, on top of the generic `BossStage` (his sheet,
 * the opening hold, every time-stop and the defeat): the phase's seal
 * chains from their plates to his dais (dead chains to an iron ring while a
 * wired lever rests; taut and sparking while a plate is held), the Lever
 * Reset (ice chains from his lantern to every flipped lever through the
 * wind-up, then the yank), the freeze mark on your own clock, and the
 * transitions: the iron deck slamming over the well, the deck cracking
 * into spans, the chains snapping on his defeat. Presentation only.
 */
export class LagwardenStage {
  private readonly chains: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly placement: BossPlacement;
  private readonly phase: LagwardenPhaseDef | null;
  /** This phase's plates and levers (and the next phase's, for transitions). */
  private readonly plates: SwitchDef[];
  private readonly levers: LeverDef[];
  private readonly nextLevel: LevelDef | null;
  private clock = 0;
  private lastTick = -1;
  /** How far each wired seal's chain has swung toward its plate (0–1). */
  private swing = new Map<string, number>();
  private brokenT = -1;
  private slammed = false;
  private defeatT = -1;
  /** The floor line, and the stretches below it this phase (the well). */
  private readonly floorY: number;
  private readonly wells: Array<[number, number]>;
  /** This phase's floor at the floor line (the deck that cracks). */
  private readonly floors: Array<[number, number]>;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 44: each caged lantern's beat number, by cage id. */
  private cageDials = new Map<string, Phaser.GameObjects.Text>();

  constructor(
    private readonly scene: Phaser.Scene,
    chamber: LevelDef,
    private readonly segment: number,
    private readonly boss: BossStage | null,
    private readonly labelScale: () => number
  ) {
    const placement = chamber.boss;
    if (!placement) throw new Error('The Lagwarden needs a boss placement');
    this.placement = placement;
    const level = lagwardenPhaseLevel(chamber, segment);
    this.phase = lagwardenPhase(chamber, segment);
    this.plates = level.switches;
    this.levers = level.levers ?? [];
    this.floorY = placement.y;
    this.floors = level.platforms
      .filter((p) => p.y === placement.y)
      .map((p): [number, number] => [p.x, p.x + p.width]);
    const sunk = level.platforms.filter((p) => p.y > placement.y && p.y < 540);
    this.wells =
      sunk.length > 0
        ? [
            [
              Math.min(...sunk.map((p) => p.x)),
              Math.max(...sunk.map((p) => p.x + p.width)),
            ],
          ]
        : [];
    this.nextLevel =
      segment + 1 < (chamber.lagwarden?.length ?? 0)
        ? lagwardenPhaseLevel(chamber, segment + 1)
        : null;
    // In front of the floor (10–12), behind the plates (13) and bodies.
    this.chains = scene.add.graphics().setDepth(12.5);
    this.props = scene.add.graphics().setDepth(13.5);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    // The last phase: he rises enraged and stays that way.
    if (this.isFinal()) boss?.enrage();
    // Daily 44: a numbered dial beside each caged lantern (its beat).
    for (const cage of this.phase?.cages ?? []) {
      const dial = scene.add
        .text(cage.x + CAGE_RADIUS + 10, cage.y, String(cage.beat), {
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '13px',
          fontStyle: '900',
          color: '#0b0719',
          backgroundColor: '#8a789f',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0, 0.5)
        .setDepth(13.6)
        .setResolution(2);
      this.cageDials.set(cage.id, dial);
    }
  }

  private isFinal(): boolean {
    return this.nextLevel === null;
  }

  // ── Anchors on his sprite (it faces left in stage 16) ──────────────────

  private side(): number {
    return this.placement.faceLeft ? -1 : 1;
  }

  /** His watch dial (the time-stop's source). */
  private dial(): Point {
    const { x, y, height } = this.placement;
    return { x, y: y - height * 0.78 };
  }

  /** His lantern (the Lever Reset's chains come from here). */
  private lantern(): Point {
    const { x, y, height } = this.placement;
    return { x: x + this.side() * height * 0.3, y: y - height * 0.37 };
  }

  /**
   * A point on the chain from (sx, sy) to his dais. It lies along the
   * floor in front of it (so you can see which plate it holds and where a
   * dead one is ringed), sagging a little over the shafts.
   */
  private chainPoint(sx: number, sy: number, t: number): Point {
    const { x, y, height } = this.placement;
    const ex = x + (sx < x ? -1 : 1) * height * 0.3;
    const ey = y - 4;
    const cx = (sx + ex) / 2;
    const cy = Math.max(sy, ey) + 12;
    const u = 1 - t;
    return {
      x: u * u * sx + 2 * u * t * cx + t * t * ex,
      y: u * u * sy + 2 * u * t * cy + t * t * ey,
    };
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  /** A Phase Break: a flash while the phase is committed. */
  public phaseBroken(): void {
    if (this.brokenT < 0) this.brokenT = 0;
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a] = ev.split(':');
    switch (kind) {
      case 'lagwarden-snap': {
        const sw = this.plates.find((s) => s.id === a);
        if (!sw) break;
        // He recoils once per break; every chain bursts where it snaps.
        if (sw.id === this.phase?.seals[0])
          this.boss?.sealBroken(sw.id, sim.level);
        for (let k = 1; k <= 3; k += 1) {
          const p = this.chainPoint(sw.x + sw.width / 2, sw.y - 6, k / 4);
          this.burst(p.x, p.y, 8, k === 2 ? CRIMSON : EMBER, 130);
        }
        break;
      }
      case 'phase-cleared':
        this.phaseBroken();
        if (Number(a) === 1) {
          soundManager.playCrumbleShake();
          // The levers shatter.
          for (const lv of this.levers)
            this.burst(lv.x, lv.y - 24, 18, ICE, 170);
        }
        break;
      case 'lagwarden-cage': {
        // Daily 44: a lantern shatters in its open cage.
        const cage = this.phase?.cages?.find((c) => c.id === a);
        if (!cage) break;
        soundManager.playBossHit();
        this.burst(cage.x, cage.y, 18, GOLD, 170);
        this.rings.push({ x: cage.x, y: cage.y, age: 0, color: GOLD });
        break;
      }
      case 'lagwarden-face': {
        const face = this.phase?.face;
        if (!face) break;
        this.burst(face.x, face.y, 24, GOLD, 200);
        this.rings.push({ x: face.x, y: face.y, age: 0, color: GOLD });
        break;
      }
      case 'lever-reset': {
        const lv = this.levers.find((l) => l.id === a);
        if (!lv) break;
        soundManager.playArrowSnap();
        this.burst(lv.x, lv.y - 30, 14, ICE, 150);
        this.rings.push({ x: lv.x, y: lv.y - 26, age: 0, color: ICE });
        this.floatLabel('RESET', lv.x, lv.y - 70, '#7fe7ff');
        break;
      }
      case 'lagwarden-defeated': {
        this.defeatT = 0;
        this.boss?.defeat();
        this.scene.cameras.main.shake(420, 0.007);
        // The last chains whip back to the dais; every echo flashes gold.
        for (const id of this.phase?.seals ?? []) {
          const sw = this.plates.find((s) => s.id === id);
          if (!sw) continue;
          for (let k = 1; k <= 4; k += 1) {
            const p = this.chainPoint(sw.x + sw.width / 2, sw.y - 6, k / 5);
            this.burst(p.x, p.y, 6, GOLD, 120);
          }
        }
        for (const g of sim.ghosts) {
          if (!g.alive) continue;
          const gx = g.x + ACTOR_WIDTH / 2;
          const gy = g.y + ACTOR_HEIGHT / 2;
          this.rings.push({ x: gx, y: gy, age: 0, color: GOLD });
          this.burst(gx, gy, 10, GOLD, 90);
        }
        const dial = this.dial();
        this.floatLabel('CAUGHT UP', dial.x, dial.y - 30, '#ffd166');
        break;
      }
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.chains.clear();
    this.props.clear();
    this.light.clear();
    this.fireTickEvents(sim);

    this.drawSealChains(sim, dtSec);
    this.drawCages(sim);
    this.drawLeverReset(sim);
    this.drawTransition();
    this.drawRings(dtSec);
    this.drawSparks(dtSec);

    if (this.brokenT >= 0 && this.brokenT < 0.8) {
      this.props.fillStyle(0xffe9c2, Math.max(0, 0.35 - this.brokenT * 0.45));
      this.props.fillRect(view.x, view.y, view.width, view.height);
    }
  }

  /** The freeze mark: a chime on your own clock where an echo would freeze. */
  private fireTickEvents(sim: SimulationState): void {
    if (this.lastTick < 0 || sim.tick < this.lastTick) {
      this.lastTick = sim.tick;
      return;
    }
    for (let t = this.lastTick + 1; t <= sim.tick; t += 1) {
      if (sim.status !== 'running' || !isFreezeMark(this.placement, t))
        continue;
      soundManager.playClockTick();
      const p = sim.player;
      this.rings.push({
        x: p.x + ACTOR_WIDTH / 2,
        y: p.y + ACTOR_HEIGHT / 2,
        age: 0,
        color: ICE,
      });
    }
    this.lastTick = sim.tick;
  }

  /**
   * Seal chains from each plate of this phase to his dais. A wired seal's
   * chain runs to an iron ring at its lever while the lever rests and
   * swings onto the plate once it is pushed over. A held, live seal pulls
   * taut and sparks; at the Phase Break they all snap.
   */
  private drawSealChains(sim: SimulationState, dtSec: number): void {
    const phase = this.phase;
    if (!phase || this.defeatT >= 0) return;
    const g = this.chains;
    const snapped = sim.lagwarden?.broken || sim.lagwarden?.defeated;
    for (const id of phase.seals) {
      const sw = this.plates.find((s) => s.id === id);
      if (!sw) continue;
      const leverId = phase.sealWiring?.[id];
      const lever = leverId ? this.levers.find((l) => l.id === leverId) : null;
      const live = sealLive(sim, phase, id);
      // Ease the swing toward its state.
      const target = live ? 1 : 0;
      const was = this.swing.get(id) ?? target;
      const step = dtSec / SWING_SEC;
      const swing =
        was + Math.sign(target - was) * Math.min(step, Math.abs(target - was));
      this.swing.set(id, swing);

      const plate = { x: sw.x + sw.width / 2, y: sw.y - 6 };
      const ring = lever ? { x: lever.x, y: lever.y - 4 } : plate;
      const start = {
        x: ring.x + (plate.x - ring.x) * swing,
        y: ring.y + (plate.y - ring.y) * swing,
      };
      if (lever) {
        // The iron ring in the floor at the lever.
        g.lineStyle(3, IRON_DARK, 0.9);
        g.strokeCircle(ring.x, ring.y + 2, 6);
        g.lineStyle(1.6, IRON, 0.95);
        g.strokeCircle(ring.x, ring.y + 2, 6);
      }
      const held = sealHeld(sim, phase, id);
      const end = this.chainPoint(start.x, start.y, 1);
      const links = Math.max(
        8,
        Math.floor(Math.hypot(end.x - start.x, end.y - start.y) / 11)
      );
      const pulseAt = (this.clock * 7) % 9;
      for (let k = 0; k <= links; k += 1) {
        if (snapped && k > 2 && k < links - 2) continue;
        const p = this.chainPoint(start.x, start.y, k / links);
        // Taut while held: it shivers.
        const shiver =
          held && !snapped ? Math.sin(this.clock * 60 + k) * 1.2 : 0;
        g.lineStyle(3.4, IRON_DARK, live ? 0.9 : 0.6);
        g.strokeCircle(p.x, p.y + shiver, 3.4);
        g.lineStyle(
          1.5,
          snapped ? 0x5a4a6e : held ? CRIMSON : live ? LINK : 0x5a5468,
          live ? 0.95 : 0.6
        );
        g.strokeCircle(p.x, p.y + shiver, 3.4);
        if (live && !held && !snapped && Math.abs((k % 9) - pulseAt) < 1) {
          g.fillStyle(CRIMSON, 0.85);
          g.fillCircle(p.x, p.y, 2.4);
        }
      }
      if (held && !snapped && Math.random() < 0.25) {
        const p = this.chainPoint(start.x, start.y, 0.15 + Math.random() * 0.7);
        this.burst(p.x, p.y, 1, EMBER, 60);
      }
    }
  }

  /**
   * Daily 44: the caged lanterns on his chains and his watch-face. A cage
   * is armoured white with its bars across in the calm, and swings open
   * gold through its own time-stops (its dial lights through the wind-up
   * before). A broken one hangs as an empty hoop. The face's crystal is
   * white until a stop begins with all four dark, then gold.
   */
  private drawCages(sim: SimulationState): void {
    const phase = this.phase;
    const lw = sim.lagwarden;
    if (!phase?.cages || !lw) return;
    const g = this.props;
    const glow = this.light;
    const now = bossPhaseAt(this.placement, sim.tick);
    const next = timeStopCycle(this.placement, sim.tick) + 1;
    const twinkle = Math.sin(this.clock * 12);
    for (const cage of phase.cages) {
      const broken = cageBrokenAt(lw, cage.id) >= 0;
      const open = !broken && cageOpen(sim, phase, cage);
      const cued =
        !broken && now.kind === 'windup' && cageBeatOf(phase, cage, next);
      const dial = this.cageDials.get(cage.id);
      if (dial) {
        dial.setVisible(!broken && this.defeatT < 0);
        dial.setBackgroundColor(
          open ? '#ffd166' : cued ? '#ffe9c2' : '#8a789f'
        );
      }
      // The chain it hangs from, down from the roof.
      for (let y = 6; y < cage.y - CAGE_RADIUS - 2; y += 9) {
        g.lineStyle(1.6, broken ? 0x5a4a6e : LINK, 0.85);
        g.strokeCircle(cage.x, y, 3);
      }
      if (broken) {
        g.lineStyle(2, 0x5a4a6e, 0.9);
        g.strokeCircle(cage.x, cage.y, CAGE_RADIUS - 3);
        continue;
      }
      glow.fillStyle(open ? GOLD : 0xfff0d0, open ? 0.5 : 0.16);
      glow.fillCircle(
        cage.x,
        cage.y,
        open ? CAGE_RADIUS + 6 + twinkle * 2 : CAGE_RADIUS - 6
      );
      g.fillStyle(IRON_DARK, 0.55);
      g.fillCircle(cage.x, cage.y, CAGE_RADIUS);
      g.fillStyle(open ? GOLD : 0xfff0d0, open ? 0.95 : 0.5);
      g.fillCircle(cage.x, cage.y, 5);
      g.lineStyle(2.4, open ? GOLD : 0xeef2ff, 0.95);
      g.strokeCircle(cage.x, cage.y, CAGE_RADIUS);
      if (!open) {
        // Bars across the lantern: an arrow snaps on them.
        g.lineStyle(2, 0xeef2ff, 0.9);
        for (const dx of [-8, 0, 8]) {
          const h = Math.sqrt(CAGE_RADIUS * CAGE_RADIUS - dx * dx);
          g.lineBetween(cage.x + dx, cage.y - h, cage.x + dx, cage.y + h);
        }
      }
    }
    const face = phase.face;
    if (!face || this.defeatT >= 0) return;
    const exposed = faceOpen(sim, phase);
    glow.fillStyle(exposed ? GOLD : 0xeef2ff, exposed ? 0.45 : 0.12);
    glow.fillCircle(
      face.x,
      face.y,
      FACE_RADIUS + (exposed ? 6 + twinkle * 3 : 2)
    );
    g.lineStyle(2.6, exposed ? GOLD : 0xeef2ff, 0.95);
    g.strokeCircle(face.x, face.y, FACE_RADIUS);
  }

  /**
   * Lever Reset's telegraph: through each wind-up, an ice-blue chain
   * uncoils from his lantern to every flipped lever.
   */
  private drawLeverReset(sim: SimulationState): void {
    if (!this.phase?.leverReset || sim.status !== 'running') return;
    const now = bossPhaseAt(this.placement, sim.tick);
    if (now.kind !== 'windup') return;
    const from = this.lantern();
    const g = this.light;
    for (const lv of this.levers) {
      if (!leverFlipped(sim, lv.id)) continue;
      const to = { x: lv.x, y: lv.y - 34 };
      const reach = Math.min(1, now.progress * 1.6);
      const links = Math.max(
        6,
        Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 14)
      );
      const shown = Math.floor(links * reach);
      for (let k = 1; k <= shown; k += 1) {
        const t = k / links;
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t - Math.sin(t * Math.PI) * 30;
        g.lineStyle(1.8, ICE, 0.45 + 0.4 * now.progress);
        g.strokeCircle(x, y, 3.2);
      }
      if (reach >= 1) {
        // The hook clamps the lever ball.
        g.lineStyle(2.4, 0xffffff, 0.8);
        g.strokeCircle(to.x, to.y, 7 + Math.sin(this.clock * 20));
      }
    }
  }

  /**
   * Between phases: after phase 1 an iron deck slams over the well; after
   * phase 2 the deck cracks where the next phase's spans will crumble.
   */
  private drawTransition(): void {
    if (this.brokenT < 0 || !this.nextLevel) return;
    const g = this.props;
    if (this.segment === 0) {
      // The next phase's deck drops over the well (what lies below the
      // floor line now), riveted iron, and lands with a slam.
      const t = Math.min(1, this.brokenT / DECK_SLAM_SEC);
      const y = this.floorY - (1 - t * t) * 260;
      for (const [x0, x1] of this.wells) {
        g.fillStyle(DECK, 1);
        g.fillRect(x0, y, x1 - x0, 24);
        g.lineStyle(2, DECK_LIGHT, 1);
        g.strokeRect(x0, y, x1 - x0, 24);
        for (let rx = x0 + 12; rx < x1; rx += 26) {
          g.fillStyle(0xb8893a, 0.9);
          g.fillCircle(rx, y + 12, 2.6);
        }
        if (t >= 1 && !this.slammed) {
          this.burst((x0 + x1) / 2, this.floorY + 4, 18, 0xb8893a, 160);
        }
      }
      if (t >= 1 && !this.slammed) {
        this.slammed = true;
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(200, 0.006);
      }
      return;
    }
    // Phase 2 → 3: glowing seams split the deck into the coming slabs,
    // spreading out from under him.
    const t = Math.min(1, this.brokenT / CRACK_SEC);
    const glow = this.light;
    const reach = t * 1100;
    for (const p of this.nextLevel.platforms) {
      if (!p.crumble) continue;
      const mid = p.x + p.width / 2;
      if (Math.abs(mid - this.placement.x) > reach) continue;
      // Only the deck that is there now cracks (not the open shaft).
      if (!this.floors.some(([a, b]) => mid > a && mid < b)) continue;
      const top = p.y + 2;
      // A seam down each slab's edge, and a zigzag across its face.
      g.lineStyle(2.4, 0x14102a, 0.95);
      g.lineBetween(p.x, top, p.x, top + 18);
      g.beginPath();
      g.moveTo(p.x + 3, top + 6);
      g.lineTo(p.x + p.width * 0.35, top + 11);
      g.lineTo(p.x + p.width * 0.6, top + 4);
      g.lineTo(p.x + p.width - 3, top + 9);
      g.strokePath();
      glow.lineStyle(1.4, EMBER, 0.55 + 0.3 * Math.sin(this.clock * 12));
      glow.lineBetween(p.x, top, p.x, top + 18);
    }
  }

  // ── Effects ─────────────────────────────────────────────────────────────

  private drawRings(dtSec: number): void {
    const g = this.light;
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.7;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      g.lineStyle(3 * fade + 1, r.color, 0.85 * fade);
      g.strokeCircle(r.x, r.y, 14 + t * 46);
      // A snowflake tick at the centre (the freeze mark's glyph).
      if (r.color === ICE) {
        g.lineStyle(1.6, 0xffffff, 0.8 * fade);
        for (let k = 0; k < 3; k += 1) {
          const a = (k / 3) * Math.PI;
          const dx = Math.cos(a) * 9;
          const dy = Math.sin(a) * 9;
          g.lineBetween(r.x - dx, r.y - 30 - dy, r.x + dx, r.y - 30 + dy);
        }
      }
    }
  }

  private drawSparks(dtSec: number): void {
    const g = this.light;
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vy += 220 * dtSec;
      g.fillStyle(s.color, 0.85 * (1 - s.age / s.life));
      g.fillCircle(s.x, s.y, s.size);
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
        life: 0.45 + Math.random() * 0.45,
        size: 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }
  }

  private floatLabel(text: string, x: number, y: number, color: string): void {
    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: color,
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2)
      .setScale(this.labelScale());
    this.labels.push(label);
    this.scene.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      delay: 550,
      duration: 500,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== label);
        label.destroy();
      },
    });
  }

  public destroy(): void {
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
    this.labels = [];
    for (const dial of this.cageDials.values()) dial.destroy();
    this.cageDials.clear();
    this.chains.destroy();
    this.props.destroy();
    this.light.destroy();
  }
}
