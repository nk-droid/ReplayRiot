import * as Phaser from 'phaser';
import type { ArrowCatchPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  quickhandCycle,
  quickhandDashing,
  quickhandDazed,
  quickhandExposed,
  quickhandHand,
  quickhandHands,
  quickhandHasted,
  quickhandHexed,
  quickhandMainspring,
  quickhandOverheated,
  quickhandPhase,
  quickhandPower,
  quickhandWinding,
  quickhandZone,
  type HandGlow,
  type QuickhandPhaseDef,
  type QuickhandState,
} from '../../shared/quickhandRegent';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import { bossFrameMeta, type BossFrameMeta } from '../assets/AssetGenerator';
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
  /** Smoke rises and grows; sparks fall. */
  smoke?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'quickhand-regent';
/** Standard frames of his sheet (`quickhand-regent-clean.jpg`). */
const FRAME = {
  idle: 0,
  emerge: 4,
  rise: 5,
  roar: 6,
  overheat: 7,
  windup: 8,
  charged: 9,
  dash: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  crumble: 15,
};
const DEFEAT_SEC = 3.6;

// The art spec's palette.
const BONE = 0xc9cfe0;
const MANTLE = 0x2e2a5c;
const GOLD = 0xffd166;
const BRASS = 0xb8893a;
const WHITE = 0xffffff;
const HOLD_RED = 0xff3048;
const RESET_GREY = 0x8a8e99;
const HASTE = 0x38e0ff;
const OVERHEAT = 0xffb02e;
const SMOKE = 0x6b6470;
const VIOLET = 0x8a4dff;
const VIOLET_CORE = 0xd6b8ff;

const glowColour = (g: HandGlow): number =>
  g === 'free'
    ? WHITE
    : g === 'holding'
      ? HOLD_RED
      : g === 'tangled'
        ? BRASS
        : RESET_GREY;

/**
 * Stage 134's boss on stage: the Quickhand Regent cut from his sheet (or
 * code-drawn without it), and everything code-drawn around him: his catch
 * ring, the faint violet Lag Hex range ring (bright while he points), the
 * hand glows (white free, red holding, grey resetting), arrows in his
 * claws with their throwback aim lines, thrown arrows, the brass wrist
 * cuffs (a cyan pulse while hookable), the mainspring (gold rim open,
 * white armoured), haste (cyan) and overheat (amber, smoke), the dash
 * lane line, afterimages and slam stars, the claw sweep, the hex clock
 * rings on echoes, and the defeat's sparks and crown. Chains are
 * `ChainRenderer`'s, the rift field `CorruptionRenderer`'s. Presentation
 * only: `quickhandRegent.ts` decides. The supplementary sheet (catch
 * poses, throwback, tangle, dash, slam, hex VFX) doesn't exist yet.
 */
export class QuickhandRegentStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  /** His figure and a dash afterimage. */
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: ArrowCatchPower | null;
  private frames = [-1, -1];
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private hitT = 0;
  private catchT = 0;
  private defeatT = -1;
  private defeatAt: Point = { x: 0, y: 0 };
  private crownTo = 0;
  /** Where he was last frame (afterimages while he dashes). */
  private trail: Point[] = [];
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = quickhandPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.meta = meta;
    // ≈ 460 px figures drawn 210 px tall: ≈ 0.46× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 210) / Math.max(1, meta.figureHeight);
    for (let k = 0; k < 2; k += 1) {
      this.sprites.push(
        scene.add
          .image(0, 0, `boss-${SHEET}-f0`)
          .setOrigin(0.5, meta.baseline / meta.height)
          .setScale(this.scale)
          .setDepth(k === 0 ? 9.1 : 9)
          .setVisible(false)
      );
    }
  }

  private showFrame(k: number, frame: number): void {
    const sprite = this.sprites[k];
    if (!sprite || this.frames[k] === frame) return;
    const key = `boss-${SHEET}-f${frame}`;
    if (!this.scene.textures.exists(key)) return;
    this.frames[k] = frame;
    sprite.setTexture(key);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** He unfolds his four arms under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** A phase broken: a white flash and a burst of brass. */
  public phaseBroken(): void {
    this.flashT = 0.5;
  }

  /** You failed: he grins and flexes a claw. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    const kind = parts[0];
    const g = sim.quickhand;
    const power = this.power;
    if (!g || !power) return;
    const head = (): Point => ({ x: g.x, y: g.y - power.body.h - 14 });
    const actor = (owner: number): ActorState | null =>
      owner < 0 ? sim.player : (sim.ghosts[owner] ?? null);
    switch (kind) {
      case 'quickhand-catch': {
        this.catchT = 0.3;
        soundManager.playArrowStick();
        const side = Number(parts[2]) < 0 ? -1 : 1;
        const pair = Number(parts[3]) === 1 ? 1 : 0;
        const p = quickhandHand(g, power, side, pair);
        this.rings.push({
          x: p.x,
          y: p.y,
          age: 0,
          color: HOLD_RED,
          radius: 24,
        });
        this.floatLabel('CAUGHT', p.x, p.y - 20, '#ff8a9a');
        break;
      }
      case 'quickhand-swat': {
        soundManager.playArrowSnap();
        const z = quickhandZone(g, power);
        this.burst(z.x, z.y - 40, 6, WHITE, 140);
        this.floatLabel('SAME BOW — SWATTED', z.x, z.y - z.r, '#e8ecf6');
        break;
      }
      case 'quickhand-through': {
        if (parts[1] === 'reset') {
          const p = head();
          this.floatLabel('THROUGH!', p.x, p.y, '#ffd166');
        } else if (parts[1] === 'full') {
          // Daily 83: both hands hold, so the third arrow passes.
          const p = head();
          this.floatLabel('HANDS FULL — THROUGH!', p.x, p.y, '#ffd166');
        }
        break;
      }
      case 'quickhand-throw':
        soundManager.playArrowFire();
        break;
      case 'quickhand-throw-snap':
        this.burst(Number(parts[1]), Number(parts[2]), 8, OVERHEAT, 140);
        break;
      case 'quickhand-throw-hit': {
        const a = actor(Number(parts[1]));
        if (a) {
          const c = this.centreOf(a);
          this.burst(c.x, c.y, 16, HOLD_RED, 220);
        }
        break;
      }
      case 'quickhand-spring': {
        this.hitT = 0.6;
        this.flashT = parts[1] === 'break' ? 0.5 : 0.25;
        soundManager.playBossHit();
        const m = quickhandMainspring(g, power);
        this.burst(m.x, m.y, 18, GOLD, 240);
        this.burst(m.x, m.y, 8, BRASS, 160);
        if (parts[1] === 'stagger') {
          this.floatLabel('NO SEAL — VOLLEY IT', m.x, m.y - 30, '#e8ecf6');
        }
        break;
      }
      case 'quickhand-snap':
        if (parts[1] === 'armour' || parts[1] === 'closed') {
          const m = quickhandMainspring(g, power);
          this.burst(m.x, m.y, 5, WHITE, 100);
        }
        break;
      case 'quickhand-tangle': {
        soundManager.playRopeSnap();
        const side = Number(parts[1]) < 0 ? -1 : 1;
        const p = quickhandHand(g, power, side, 0);
        this.rings.push({ x: p.x, y: p.y, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('TANGLED', p.x, p.y - 26, '#ffd166');
        break;
      }
      case 'quickhand-hex-mark': {
        soundManager.playClockTick();
        const a = sim.ghosts[Number(parts[1])];
        if (a) {
          const c = this.centreOf(a);
          this.floatLabel('LAG HEX', c.x, a.y - 12, '#d6b8ff');
        }
        break;
      }
      case 'quickhand-hex-preview':
        this.floatLabel(
          'AN ECHO HERE WOULD BE HEXED',
          sim.player.x + ACTOR_WIDTH / 2,
          sim.player.y - 12,
          '#d6b8ff'
        );
        break;
      case 'quickhand-sweep':
        soundManager.playStunHit();
        this.rings.push({
          x: g.x,
          y: g.y - power.body.h / 2,
          age: 0,
          color: BONE,
          radius: power.sweep.radius,
        });
        break;
      case 'quickhand-haste':
        soundManager.playBossRoar();
        break;
      case 'quickhand-overheat':
        this.burst(g.x, g.y - power.mainspring.up, 14, OVERHEAT, 180);
        break;
      case 'quickhand-dash':
        soundManager.playHoundLeap();
        this.trail = [];
        break;
      case 'quickhand-slam': {
        soundManager.playDrawbridgeSlam();
        this.flashT = 0.4;
        this.burst(g.x + g.facing * 60, g.y - 30, 18, BRASS, 220);
        this.floatLabel('SLAM!', g.x, g.y - power.body.h - 10, '#ffd166');
        break;
      }
      case 'quickhand-trample': {
        // His lunge crushes the vent's node crystal: the field dies.
        const f = (sim.level.riftFields ?? []).find((r) => r.id === parts[1]);
        if (f) {
          this.burst(f.nodeAt.x, f.nodeAt.y - 6, 14, SMOKE, 160);
          this.floatLabel(
            'VENT CRUSHED',
            f.nodeAt.x,
            f.nodeAt.y - 40,
            '#c9cfe0'
          );
        }
        break;
      }
      case 'quickhand-defeated': {
        soundManager.playBossDefeat();
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: g.y };
        this.crownTo = sim.player.x + ACTOR_WIDTH / 2;
        this.flashT = 0.8;
        break;
      }
      default:
        break;
    }
  }

  // ── Frame ──────────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.catchT = Math.max(0, this.catchT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    for (const s of this.sprites) s.setVisible(false);
    const g = sim.quickhand;
    const power = this.power;
    const def = g ? quickhandPhase(this.level, g.phase) : null;
    if (!g || !power || !def || this.awaitingEntrance) return;
    const live = sim.status === 'running' && !g.defeated && !g.broken;
    if (live) {
      this.drawRanges(g, def, power);
      this.drawDashLane(g, def);
    }
    this.drawFigure(g, def, power);
    if (live) {
      this.drawMainspring(g, def, power);
      this.drawHands(g, def, power);
      this.drawHeld(g, def, power);
      this.drawCrownPips(g, def, power);
      this.drawThrown(g);
      this.drawHexes(sim, g, power);
      this.drawSweep(g, power);
    }
    if (this.flashT > 0) {
      this.light.fillStyle(WHITE, this.flashT * 0.5);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRingFx(dtSec);
    this.drawSparks(dtSec);
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  /** Which frame he shows now. */
  private pickFrame(g: QuickhandState, def: QuickhandPhaseDef): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 1
        ? FRAME.enraged
        : this.defeatT < 2.2
          ? FRAME.collapse
          : FRAME.crumble;
    }
    if (this.entranceT >= 0 && this.entranceT < 1.4) {
      return this.entranceT < 0.7 ? FRAME.emerge : FRAME.rise;
    }
    if (this.hitT > 0 || g.clock < g.reelUntil) return FRAME.hit;
    if (quickhandDazed(g)) return FRAME.recover;
    if (quickhandDashing(g)) return FRAME.dash;
    if (this.tauntT > 0) return FRAME.overheat;
    if (g.tangle) return FRAME.roar;
    if (g.sweep) return FRAME.rise;
    if (g.mode === 'opening') return FRAME.rise;
    if (g.hexes.some((h) => !h.live)) return FRAME.windup;
    if (quickhandWinding(g, def)) return FRAME.windup;
    if (quickhandOverheated(g, def)) {
      const { c } = quickhandCycle(g, def);
      return def.overheat && c >= def.overheat[1] - 30
        ? FRAME.recover
        : FRAME.overheat;
    }
    if (def.haste) {
      const { c } = quickhandCycle(g, def);
      if (c < def.haste[0]) return c < 25 ? FRAME.roar : FRAME.charged;
    }
    if (g.dash) return FRAME.charged;
    if (this.catchT > 0) return FRAME.roar;
    const rate = quickhandHasted(g, def) ? 8 : 4;
    return Math.floor(this.clock * rate) % 4;
  }

  /** His catch ring, and the Lag Hex's reach on the deck. */
  private drawRanges(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    const z = quickhandZone(g, power);
    this.back.lineStyle(1.5, WHITE, 0.12);
    this.back.strokeCircle(z.x, z.y, z.r);
    // The hex's reach: a faint violet clock ring, bright while he points.
    const pointing = g.hexes.some((h) => !h.live);
    const R = power.lagHex.range;
    this.back.lineStyle(pointing ? 3 : 1.5, VIOLET, pointing ? 0.55 : 0.14);
    this.back.strokeCircle(z.x, z.y, R);
    for (let k = 0; k < 12; k += 1) {
      const a =
        (k / 12) * Math.PI * 2 + (quickhandHasted(g, def) ? this.clock : 0);
      this.back.lineBetween(
        z.x + Math.cos(a) * (R - 8),
        z.y + Math.sin(a) * (R - 8),
        z.x + Math.cos(a) * R,
        z.y + Math.sin(a) * R
      );
    }
  }

  /** The dash telegraph: a lane line along the deck to the perch. */
  private drawDashLane(g: QuickhandState, def: QuickhandPhaseDef): void {
    const d = g.dash;
    if (!d || !def.dash || quickhandDashing(g)) return;
    const y = def.dash.floorY - 4;
    const t = Math.min(1, (g.clock - d.at) / Math.max(1, d.go - d.at));
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 14);
    this.light.lineStyle(4, HASTE, 0.25 + 0.5 * t * pulse);
    this.light.lineBetween(g.x, y, d.to, y);
    this.light.fillStyle(HASTE, 0.5);
    this.light.fillTriangle(
      d.to,
      y - 8,
      d.to,
      y + 8,
      d.to + (d.to < g.x ? -14 : 14),
      y
    );
  }

  /** His figure: the sheet frame, tinted hasted or overheated. */
  private drawFigure(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    const at = this.defeatT >= 0 ? this.defeatAt : { x: g.x, y: g.y };
    const frame = this.pickFrame(g, def);
    const hasted = quickhandHasted(g, def);
    const hot = quickhandOverheated(g, def);
    const dashing = quickhandDashing(g);
    let alpha = 1;
    if (this.defeatT >= 0) {
      alpha = Math.max(0, 1 - Math.max(0, this.defeatT - 3) / 0.6);
    }
    if (dashing) {
      this.trail.push({ x: g.x, y: g.y });
      if (this.trail.length > 4) this.trail.shift();
    } else if (this.trail.length > 0) {
      this.trail.shift();
    }
    const sprite = this.sprites[0];
    if (sprite && this.meta) {
      this.showFrame(0, frame);
      sprite
        .setVisible(alpha > 0)
        .setPosition(at.x, at.y)
        .setFlipX(g.facing < 0)
        .setAlpha(alpha);
      if (hot) sprite.setTint(0xffe2b0);
      else if (hasted || dashing) sprite.setTint(0xc8f6ff);
      else sprite.clearTint();
      const ghost = this.sprites[1];
      const old = this.trail[0];
      if (ghost && dashing && old) {
        this.showFrame(1, FRAME.dash);
        ghost
          .setVisible(true)
          .setPosition(old.x, old.y)
          .setFlipX(g.facing < 0)
          .setAlpha(0.35)
          .setTint(HASTE);
      }
    } else if (alpha > 0) {
      this.drawStandIn(at, g, power, hasted || dashing, hot);
    }
    // Floor shadow, and his aura while hasted or overheated.
    this.back.fillStyle(0x000000, 0.25);
    this.back.fillEllipse(at.x, at.y - 2, 120, 16);
    if ((hasted || dashing) && this.defeatT < 0) {
      this.light.lineStyle(3, HASTE, 0.25 + 0.15 * Math.sin(this.clock * 9));
      this.light.strokeEllipse(
        at.x,
        at.y - power.body.h / 2,
        130,
        power.body.h + 20
      );
    }
    if (hot && this.defeatT < 0 && Math.random() < 0.35) {
      this.sparks.push({
        x: at.x + (Math.random() - 0.5) * 60,
        y: at.y - power.mainspring.up - 10,
        vx: (Math.random() - 0.5) * 20,
        vy: -30 - Math.random() * 30,
        age: 0,
        life: 1 + Math.random() * 0.6,
        size: 5 + Math.random() * 5,
        color: SMOKE,
        smoke: true,
      });
    }
    if (quickhandDazed(g)) {
      for (let k = 0; k < 3; k += 1) {
        const a = this.clock * 4 + (k * Math.PI * 2) / 3;
        this.light.fillStyle(GOLD, 0.9);
        this.light.fillCircle(
          at.x + Math.cos(a) * 34,
          at.y - power.body.h - 6 + Math.sin(a) * 8,
          4
        );
      }
    }
    // Defeat: sparks from the gears, then his crown rolls to you.
    if (this.defeatT >= 0 && this.defeatT < DEFEAT_SEC) {
      if (this.defeatT < 1.4 && Math.random() < 0.6) {
        this.burst(at.x, at.y - power.mainspring.up, 3, GOLD, 220);
      }
    }
    if (this.defeatT >= 2.6 && this.defeatT < 6) {
      const t = Math.min(1, (this.defeatT - 2.6) / 1.4);
      const x = at.x + (this.crownTo - at.x) * t;
      const fade = this.defeatT < 5 ? 1 : 1 - (this.defeatT - 5);
      this.front.fillStyle(GOLD, Math.max(0, fade));
      this.front.fillTriangle(x - 12, 436, x + 12, 436, x - 12, 420);
      this.front.fillTriangle(x - 6, 436, x + 12, 436, x + 4, 418);
      this.front.fillRect(x - 12, 430, 24, 6);
    }
  }

  /** No sheet: a hunched crowned skeleton with a gear fan. */
  private drawStandIn(
    at: Point,
    g: QuickhandState,
    power: ArrowCatchPower,
    hasted: boolean,
    hot: boolean
  ): void {
    const { x, y } = at;
    const h = power.body.h;
    const m = quickhandMainspring(g, power);
    // Gear fan behind the shoulders.
    this.fx.fillStyle(hot ? OVERHEAT : BRASS, 1);
    this.fx.fillCircle(x - 34, y - h + 40, 16);
    this.fx.fillCircle(x + 32, y - h + 46, 20);
    this.fx.fillCircle(m.x, m.y, 28);
    this.fx.fillStyle(MANTLE, 1);
    this.fx.fillTriangle(x - 50, y, x + 50, y, x, y - h + 40);
    this.fx.fillStyle(hasted ? 0xc8f6ff : BONE, 1);
    this.fx.fillRect(x - 10, y - h + 30, 20, h - 60);
    this.fx.fillCircle(x + g.facing * 6, y - h + 30, 18);
    this.fx.fillStyle(GOLD, 1);
    this.fx.fillTriangle(x - 14, y - h + 14, x + 14, y - h + 14, x, y - h - 6);
    // Four arms.
    this.fx.lineStyle(5, BONE, 1);
    for (const side of [-1, 1] as const) {
      for (const pair of [0, 1] as const) {
        const p = quickhandHand(g, power, side, pair);
        this.fx.lineBetween(x + side * 14, y - h + 60 + pair * -10, p.x, p.y);
      }
    }
  }

  /** The mainspring: gold rim open, white armoured, spinning when wound. */
  private drawMainspring(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    const m = quickhandMainspring(g, power);
    const open = quickhandExposed(g, def);
    const armoured = g.clock < g.armourUntil;
    const spin = this.clock * (quickhandWinding(g, def) ? 9 : 2);
    this.fx.lineStyle(2, BRASS, 0.9);
    for (let k = 0; k < 8; k += 1) {
      const a = spin + (k / 8) * Math.PI * 2;
      this.fx.lineBetween(
        m.x + Math.cos(a) * 6,
        m.y + Math.sin(a) * 6,
        m.x + Math.cos(a) * (m.r - 4),
        m.y + Math.sin(a) * (m.r - 4)
      );
    }
    if (open) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
      this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.light.strokeCircle(m.x, m.y, m.r);
      this.light.lineStyle(2, GOLD, 0.3 * pulse);
      this.light.strokeCircle(m.x, m.y, m.r + 6);
    } else if (armoured) {
      this.fx.lineStyle(2, WHITE, 0.7);
      this.fx.strokeCircle(m.x, m.y, m.r);
    }
  }

  /** Hand glows (white free, red holding, grey reset) and the cuffs. */
  private drawHands(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    const hands = quickhandHands(g, def);
    hands.forEach((pair, p) => {
      pair.forEach((glow, s) => {
        const side = s === 0 ? -1 : 1;
        const pt = quickhandHand(g, power, side, p === 0 ? 0 : 1);
        const col = glowColour(glow);
        this.light.fillStyle(col, glow === 'free' ? 0.35 : 0.55);
        this.light.fillCircle(pt.x, pt.y, 9);
        this.light.lineStyle(1.5, col, 0.8);
        this.light.strokeCircle(pt.x, pt.y, 12);
      });
    });
    for (const s of sim2shackles(g, power)) {
      if (!s.shows) continue;
      this.fx.lineStyle(3, BRASS, 1);
      this.fx.strokeCircle(s.x, s.y, power.cuffs.radius - 4);
      if (s.hookable) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
        this.light.lineStyle(2, HASTE, 0.5 + 0.5 * pulse);
        this.light.strokeCircle(s.x, s.y, power.cuffs.radius + pulse * 3);
      }
    }
  }

  /** Arrows in his claws: red-hot, an aim line to where they will fly. */
  private drawHeld(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    for (const h of g.held) {
      const p = quickhandHand(g, power, h.side, h.pair);
      const throwAt = h.throwAt ?? h.at + power.throwback.holdTicks;
      const t = Math.min(1, (g.clock - h.at) / Math.max(1, throwAt - h.at));
      this.fx.lineStyle(3, HOLD_RED, 0.9);
      this.fx.lineBetween(p.x - 12, p.y - 4, p.x + 12, p.y + 4);
      const tangled = g.tangle?.side === h.side && h.pair === 0;
      if (tangled) continue;
      const dx = h.aim.x - p.x;
      const dy = h.aim.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      // Daily 83: the tracking aim line is faint until it locks, then solid.
      if (def.hands) {
        const locked = g.clock >= throwAt - def.hands.lockTicks;
        if (locked) {
          const pulse = 0.5 + 0.5 * Math.sin(this.clock * 16);
          this.light.lineStyle(2.5, HOLD_RED, 0.55 + 0.35 * pulse);
          this.light.lineBetween(p.x, p.y, h.aim.x, h.aim.y);
          this.light.lineStyle(2, HOLD_RED, 0.9);
          this.light.strokeCircle(h.aim.x, h.aim.y, 12);
          this.light.lineBetween(h.aim.x - 16, h.aim.y, h.aim.x + 16, h.aim.y);
          this.light.lineBetween(h.aim.x, h.aim.y - 16, h.aim.x, h.aim.y + 16);
          continue;
        }
      }
      this.light.lineStyle(1.5, HOLD_RED, 0.2 + 0.5 * t);
      for (let s = 0; s < d; s += 16) {
        const e = Math.min(d, s + 8);
        this.light.lineBetween(
          p.x + (dx * s) / d,
          p.y + (dy * s) / d,
          p.x + (dx * e) / d,
          p.y + (dy * e) / d
        );
      }
      this.light.lineStyle(2, HOLD_RED, 0.5 + 0.4 * t);
      this.light.strokeCircle(h.aim.x, h.aim.y, 18 - 6 * t);
    }
  }

  /**
   * Daily 83: three pips above his crown. The first two light red as his
   * hands fill; the third lights gold while both hold (the third lands).
   */
  private drawCrownPips(
    g: QuickhandState,
    def: QuickhandPhaseDef,
    power: ArrowCatchPower
  ): void {
    if (!def.hands) return;
    const full = Math.min(2, g.held.length);
    const x = g.x;
    const y = g.y - power.body.h - 30;
    for (let k = 0; k < 3; k += 1) {
      const px = x + (k - 1) * 16;
      const lit = k < 2 ? k < full : full >= 2;
      const col = k < 2 ? HOLD_RED : GOLD;
      this.fx.fillStyle(0x0b0719, 0.8);
      this.fx.fillCircle(px, y, 6);
      this.fx.lineStyle(1.5, k < 2 ? BONE : GOLD, 0.9);
      this.fx.strokeCircle(px, y, 6);
      if (lit) {
        this.light.fillStyle(col, 0.9);
        this.light.fillCircle(px, y, 4.5);
      }
    }
  }

  /** Thrown arrows: red-hot shafts with a short streak. */
  private drawThrown(g: QuickhandState): void {
    for (const t of g.thrown) {
      const v = Math.hypot(t.vx, t.vy) || 1;
      const ux = t.vx / v;
      const uy = t.vy / v;
      this.light.lineStyle(6, HOLD_RED, 0.35);
      this.light.lineBetween(t.x - ux * 40, t.y - uy * 40, t.x, t.y);
      this.fx.lineStyle(3, OVERHEAT, 1);
      this.fx.lineBetween(t.x - ux * 18, t.y - uy * 18, t.x, t.y);
    }
  }

  /** Lag Hex clock rings on echoes: growing while he points, ticking after. */
  private drawHexes(
    sim: SimulationState,
    g: QuickhandState,
    power: ArrowCatchPower
  ): void {
    for (const h of g.hexes) {
      const a = sim.ghosts[h.target];
      if (!a?.alive) continue;
      const c = this.centreOf(a);
      if (!h.live) {
        const t = Math.min(1, (g.clock - h.at) / power.lagHex.telegraph);
        this.light.lineStyle(3, VIOLET, 0.5 + 0.5 * t);
        this.light.strokeCircle(c.x, c.y, 40 - 16 * t);
        const z = quickhandZone(g, power);
        this.light.lineStyle(1, VIOLET_CORE, 0.5 * t);
        this.light.lineBetween(z.x, z.y, c.x, c.y);
        continue;
      }
      if (!quickhandHexed(g, h.target)) continue;
      const left = 1 - (g.clock - h.landAt) / power.lagHex.ticks;
      this.light.lineStyle(2, VIOLET, 0.7);
      this.light.strokeCircle(c.x, c.y, 24);
      this.light.lineStyle(2, VIOLET_CORE, 0.9);
      const a0 = -Math.PI / 2;
      this.light.beginPath();
      this.light.arc(c.x, c.y, 24, a0, a0 + Math.PI * 2 * left);
      this.light.strokePath();
      const hand = a0 + this.clock * 3;
      this.light.lineBetween(
        c.x,
        c.y,
        c.x + Math.cos(hand) * 16,
        c.y + Math.sin(hand) * 16
      );
    }
  }

  /** The claw sweep's wind-up: a bone-white arc closing in. */
  private drawSweep(g: QuickhandState, power: ArrowCatchPower): void {
    const s = g.sweep;
    if (!s) return;
    const t = Math.min(1, (g.clock - s.at) / power.sweep.telegraph);
    const cx = g.x;
    const cy = g.y - power.body.h / 2;
    this.light.lineStyle(3, HOLD_RED, 0.3 + 0.5 * t);
    this.light.strokeCircle(cx, cy, power.sweep.radius);
    this.fx.fillStyle(HOLD_RED, 0.06 + 0.12 * t);
    this.fx.fillCircle(cx, cy, power.sweep.radius);
  }

  private drawRingFx(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.6;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      this.front.lineStyle(4 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      this.front.strokeCircle(r.x, r.y, 10 + t * r.radius);
    }
  }

  private drawSparks(dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      const k = s.age / s.life;
      if (s.smoke) {
        this.front.fillStyle(s.color, 0.35 * (1 - k));
        this.front.fillCircle(s.x, s.y, s.size * (1 + k));
      } else {
        s.vy += 520 * dtSec;
        this.light.fillStyle(s.color, 0.9 * (1 - k));
        this.light.fillRect(s.x, s.y, s.size, s.size);
      }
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
        life: 0.4 + Math.random() * 0.4,
        size: 2 + Math.random() * 2,
        color,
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
      y: y - 30,
      alpha: 0,
      delay: 650,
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
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    for (const s of this.sprites) s.destroy();
  }
}

/** His cuffs: where they are, shown (a hand holds), hookable. */
const sim2shackles = (
  g: QuickhandState,
  power: ArrowCatchPower
): Array<Point & { shows: boolean; hookable: boolean }> =>
  ([-1, 1] as const).map((side) => {
    const p = quickhandHand(g, power, side, 0);
    const shows =
      g.held.some((h) => h.side === side && h.pair === 0) ||
      g.tangle?.side === side;
    return {
      ...p,
      shows,
      hookable:
        shows && !g.tangle && !quickhandDashing(g) && !quickhandDazed(g),
    };
  });
