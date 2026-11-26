import * as Phaser from 'phaser';
import type { ReversalPower } from '../../shared/bosses';
import {
  BELL_CLAPPER,
  BELL_CROWN,
  bellClapperPoint,
  bellCrackPoint,
  bellCrownPoint,
  bellRingCentre,
  bellringerBell,
  bellringerCrackOpen,
  bellringerFeet,
  bellringerHushed,
  bellringerPhase,
  bellringerPower,
  bellringerRimmed,
  bellringerStaggered,
  bellringerWindup,
  malletZone,
  nextRingInfo,
  weightHemp,
  type BellringerPhaseDef,
  type BellringerState,
  type Reversal,
} from '../../shared/bellringer';
import { shackleChains } from '../../shared/chain';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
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
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  life: number;
  color: number;
  radius: number;
};

/** A clock face flung out of an unhushed ring, its hands running backwards. */
type Face = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  spin: number;
};

const SHEET = 'bellringer-of-reversal';
/**
 * Cells of his main sheet (standard order, facing right): idle (0–3),
 * emerge (4), rise (5), roar (6, no mallet), taunt (7, mallet low, pointing
 * east: the Mallet Sweep), wind-up (8, bell violet), charged (9, bell cyan,
 * mallet overhead), cast (10, the strike, clock faces), recover (11, green
 * breath), hit (12: the Hush recoil), enraged (13: P3 idle, the sweep's
 * wind-up), collapse (14: the bell splits in gold), disintegrate (15).
 */
const FRAME = {
  idle: [0, 1, 2, 3],
  emerge: 4,
  rise: 5,
  roar: 6,
  taunt: 7,
  windup: 8,
  charged: 9,
  cast: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  disintegrate: 15,
};
const DEFEAT_SEC = 3;

const IRON = 0x2a2d3a;
const IRON_LIGHT = 0x6b7186;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const BRONZE = 0xa8743a;
const HEMP = 0xc9a66b;
const HEMP_DARK = 0x8a6a3a;
const VIOLET = 0x8a4dff;
const CYAN = 0x38e0ff;
const AMBER = 0xffb02e;
const GOLD = 0xffd166;
const RED = 0xff3048;
const GREY = 0xb9b4c8;
const WHITE = 0xffffff;
const INK = 0x1c1640;

const REVERSAL_COLOR: Record<Reversal, number> = {
  turnabout: VIOLET,
  upfall: CYAN,
  counterlever: BRASS_LIGHT,
  unring: AMBER,
};
const REVERSAL_LABEL: Record<Reversal, string> = {
  turnabout: 'TURNABOUT — LEFT IS RIGHT',
  upfall: 'UPFALL — CRATES FALL UP',
  counterlever: 'COUNTERLEVER — EVERY LEVER FLIPS',
  unring: 'UNRING — ECHOES NEAR HIM LOOP',
};

/**
 * Stage 102's boss on stage: the Bellringer of Reversal (his main sheet,
 * facing east on the forge plinth) and everything code-drawn around him:
 * the bell's glow through a ring's telegraph (violet, then cyan), the next
 * reversal's glyph over his head with its fill arc, the brass crown loop and
 * clapper ring (cyan pulse while offered), the crack (gold while it takes an
 * arrow, white rimmed), the Hush shock ring, unhushed rings (a violet burst,
 * backward clock faces, the purify circle or the amber Unring circle), the
 * Mallet Sweep's red zone, Turnabout badges over every body, Upfall glyphs
 * on crates, the rosette mark, and P3's great weight on its chain over two
 * wheels down to the hemp lashing at the cleat (its 0.3 s fall, the shadow,
 * the smash). Presentation only: `bellringer.ts` decides.
 */
export class BellringerStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: ReversalPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private faces: Face[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 80: rings hushed this run (`phase:ring`), for the peal board. */
  private hushedRings = new Set<string>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = bellringerPower(level);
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
    // His cells hold a ≈ 455 px figure: 224 world px is ≈ 0.49× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 224) / Math.max(1, meta.figureHeight);
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    this.glow = scene.add
      .image(0, 0, `boss-${SHEET}-g0`)
      .setOrigin(
        (meta.glowPad + smallW / 2) / glowW,
        (meta.glowPad + meta.baseline / meta.glowScale) / glowH
      )
      .setScale(this.scale * (meta.width / smallW))
      .setDepth(8.5)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add
      .image(0, 0, `boss-${SHEET}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(this.scale)
      .setDepth(9);
  }

  private showFrame(index: number): void {
    if (!this.sprite || index === this.frame) return;
    const key = `boss-${SHEET}-f${index}`;
    if (!this.scene.textures.exists(key)) return;
    this.frame = index;
    this.sprite.setTexture(key);
    this.glow?.setTexture(`boss-${SHEET}-g${index}`);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** He climbs out of a violet portal onto his plinth under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You failed: he points at you and grins. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const g = sim.bellringer;
    const power = this.power;
    if (!g || !power) return;
    const feet = bellringerFeet(this.level);
    const centre = bellRingCentre(this.level, power);
    const head = feet.y - 250;
    switch (kind) {
      case 'bellringer-ring': {
        const reversal = (b ?? 'turnabout') as Reversal;
        soundManager.playBell(
          'large',
          reversal === 'unring' ? 'silent' : 'plain'
        );
        this.scene.cameras.main.shake(180, 0.005);
        this.rings.push({
          ...centre,
          age: 0,
          life: 0.9,
          color: REVERSAL_COLOR[reversal],
          radius:
            reversal === 'unring' ? power.unringRadius : power.purifyRadius,
        });
        for (let i = 0; i < 9; i += 1) {
          const ang = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
          const v = 120 + Math.random() * 120;
          this.faces.push({
            x: centre.x,
            y: centre.y,
            vx: Math.cos(ang) * v,
            vy: Math.sin(ang) * v - 40,
            age: 0,
            spin: Math.random() * Math.PI * 2,
          });
        }
        this.burst(centre.x, centre.y, 20, REVERSAL_COLOR[reversal], 260);
        this.floatLabel(
          REVERSAL_LABEL[reversal],
          feet.x,
          Math.max(90, head - 20),
          reversal === 'unring' ? '#ffb02e' : '#c9a8ff'
        );
        break;
      }
      case 'bellringer-hush': {
        // Daily 80: the peal board marks the hushed ring.
        this.hushedRings.add(`${g.phase}:${g.nextRing - 1}`);
        soundManager.playDrawbridgeSlam();
        soundManager.playBossHit();
        this.hitT = 0.6;
        this.rings.push({
          ...centre,
          age: 0,
          life: 0.8,
          color: GREY,
          radius: 90,
        });
        this.floatLabel('HUSH!', feet.x, Math.max(90, head - 20), '#ffd166');
        break;
      }
      case 'bellringer-lone':
        this.floatLabel(
          'ONE CHAIN ALONE — IT WILL SNAP',
          feet.x - 80,
          Math.max(90, head + 10),
          '#ff8a5c'
        );
        break;
      case 'bellringer-tore':
      case 'bellringer-hush-snap':
        soundManager.playRopeSnap();
        break;
      case 'bellringer-crack': {
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.hitT = 0.5;
        const c = bellCrackPoint(this.level, power);
        this.burst(c.x, c.y, 22, a === undefined ? GOLD : GOLD, 240);
        this.rings.push({ ...c, age: 0, life: 0.6, color: GOLD, radius: 70 });
        break;
      }
      case 'bellringer-clang': {
        soundManager.playArrowSnap();
        const c = bellCrackPoint(this.level, power);
        if (a === 'kind') {
          this.floatLabel(
            sim.level.bellringer?.[g.phase]?.seals[g.sealsBroken] ===
              'resonance'
              ? 'RESONANCE ONLY'
              : 'STUN ARROWS ONLY',
            c.x,
            c.y - 30,
            '#c9c4dc'
          );
        } else if (a === 'rosette') {
          // Daily 80: the crack takes only arrows through the rosette.
          this.floatLabel('THROUGH THE ROSETTE ONLY', c.x, c.y - 30, '#c9c4dc');
        } else if (a === 'rim') {
          this.floatLabel('WHITE RIM', c.x, c.y - 30, '#ffffff');
        } else if (a === 'shut' || a === 'bronze') {
          this.floatLabel(
            'BRONZE — HUSH THE BELL FIRST',
            c.x,
            c.y - 30,
            '#c9c4dc'
          );
        }
        break;
      }
      case 'bellringer-sweep-windup':
        soundManager.playHoundGrowl();
        break;
      case 'bellringer-sweep': {
        soundManager.playBossRoar();
        const z = malletZone(this.level, power);
        this.dust(z.x + z.w / 2, feet.y, 12);
        break;
      }
      case 'clone-shot': {
        const ghost = sim.ghosts[Number(a)];
        if (ghost && b === 'bellringer') {
          this.burst(
            ghost.x + ACTOR_WIDTH / 2,
            ghost.y + ACTOR_HEIGHT / 2,
            14,
            RED,
            200
          );
        }
        break;
      }
      case 'bellringer-rope-cut': {
        soundManager.playRopeSnap();
        const def = this.phaseDef(g);
        if (def?.weight) {
          const [, cleat] = weightHemp(def.weight);
          this.burst(cleat.x, cleat.y - 24, 12, HEMP, 160);
          this.floatLabel('CUT!', cleat.x - 40, cleat.y - 50, '#ffd166');
        }
        break;
      }
      case 'bellringer-weight-smash': {
        soundManager.playDrawbridgeSlam();
        soundManager.playBell('large', 'silent');
        this.scene.cameras.main.shake(380, 0.012);
        const bell = bellringerBell(this.level, power);
        this.burst(bell.x + bell.w / 2, bell.y, 36, GOLD, 320);
        this.burst(bell.x + bell.w / 2, bell.y, 20, BRONZE, 260);
        this.rings.push({
          x: bell.x + bell.w / 2,
          y: bell.y + 40,
          age: 0,
          life: 1,
          color: GOLD,
          radius: 220,
        });
        break;
      }
      case 'bellringer-weight-wasted':
        soundManager.playBell('large', 'plain');
        this.floatLabel(
          'THE RINGING BELL THROWS IT OFF',
          feet.x,
          Math.max(90, head - 20),
          '#ff8a5c'
        );
        break;
      case 'bellringer-weight-floor':
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(220, 0.008);
        this.dust(feet.x + 20, feet.y, 22);
        break;
      case 'bellringer-seal':
        soundManager.playBossHit();
        break;
      case 'bellringer-defeated': {
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.flash(300, 255, 230, 160);
        this.floatLabel(
          'The Bellringer of Reversal — the false bell splits.',
          feet.x,
          Math.max(90, head - 30),
          '#ffd166'
        );
        break;
      }
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        this.rings.push({
          ...centre,
          age: 0,
          life: 1.2,
          color: WHITE,
          radius: 900,
        });
        break;
      default:
        break;
    }
  }

  private phaseDef(g: BellringerState): BellringerPhaseDef | null {
    return bellringerPhase(this.level, g.phase);
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.bellringer;
    const power = this.power;
    const def = g ? this.phaseDef(g) : null;
    this.drawRosette(power);
    this.drawPealBoard(g ?? null);
    if (!g || !power || !def) return;
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    this.drawWeight(sim, g, def, power);
    if (live) this.drawMallet(g, power);
    this.drawBellringer(sim, g, def, power);
    if (live) {
      this.drawPoints(sim, g, def, power);
      this.drawCrack(sim, g, power);
      this.drawGlyph(g, def, power);
      this.drawReversalBadges(sim, g);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xf4ecff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawFaces(dtSec);
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  /** The rosette: where a 45° arrow meets the crack (a floor inlay). */
  private drawRosette(power: ReversalPower | null): void {
    if (!power) return;
    // Daily 80: the rosette is a shutter in the niche, not a floor inlay.
    if (this.level.bellringer?.some((p) => p.rosette)) return;
    const crack = bellCrackPoint(this.level, power);
    const floor = (this.level.boss?.y ?? 690) + 30;
    const x = crack.x - (floor - 19 - crack.y);
    this.back.lineStyle(2, BRASS, 0.7);
    this.back.strokeEllipse(x, floor - 2, 22, 6);
    for (let k = 0; k < 4; k += 1) {
      const ang = (k * Math.PI) / 4;
      this.back.lineBetween(
        x - Math.cos(ang) * 11,
        floor - 2 - Math.sin(ang) * 3,
        x + Math.cos(ang) * 11,
        floor - 2 + Math.sin(ang) * 3
      );
    }
  }

  /**
   * Daily 80: the peal board on the tower wall. A slate in a wooden frame,
   * one chalked row per phase (its numeral in strokes, then the peal and
   * three rings as reversal glyphs). This phase's row is lit: rings struck
   * are dimmed (a hushed one ringed in gold), the next one marked.
   */
  private drawPealBoard(g: BellringerState | null): void {
    const phases = this.level.bellringer ?? [];
    const board = phases.find((p) => p.pealBoard)?.pealBoard;
    if (!board || phases.length === 0) return;
    const b = this.back;
    b.fillStyle(0x1e2622, 0.94);
    b.fillRect(board.x, board.y, board.w, board.h);
    b.lineStyle(5, 0x6b4a2a, 1);
    b.strokeRect(board.x, board.y, board.w, board.h);
    const rowH = board.h / phases.length;
    const left = board.x + 34;
    const step = (board.w - 52) / 3;
    phases.forEach((p, i) => {
      const y = board.y + rowH * (i + 0.5);
      const live = g?.phase === i && !g.defeated;
      const past = g !== null && i < g.phase;
      // The row's numeral: one chalk stroke per phase number.
      b.lineStyle(2, 0xe8e4d8, live ? 0.95 : 0.4);
      for (let s = 0; s <= i; s += 1) {
        b.lineBetween(board.x + 10 + s * 5, y - 8, board.x + 10 + s * 5, y + 8);
      }
      if (live) {
        b.lineStyle(1.5, 0xe8e4d8, 0.35);
        b.strokeRect(board.x + 6, y - rowH / 2 + 4, board.w - 12, rowH - 8);
      }
      for (let k = 0; k < 4; k += 1) {
        const r = p.order[k % p.order.length] ?? 'turnabout';
        const x = left + k * step;
        const struck = past || (live && g !== null && k < g.nextRing);
        const alpha = live ? (struck ? 0.35 : 1) : past ? 0.25 : 0.5;
        this.drawReversalIcon(b, r, x, y, REVERSAL_COLOR[r], alpha);
        if (this.hushedRings.has(`${i}:${k}`)) {
          b.lineStyle(2, GOLD, 0.9);
          b.strokeCircle(x, y, 13);
        }
        if (live && g !== null && k === g.nextRing) {
          b.fillStyle(0xe8e4d8, 0.9);
          b.fillTriangle(x - 6, y - 22, x + 6, y - 22, x, y - 15);
        }
      }
    });
  }

  private pickFrame(
    g: BellringerState,
    def: BellringerPhaseDef,
    power: ReversalPower
  ): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 1.2 ? FRAME.collapse : FRAME.disintegrate;
    }
    if (this.entranceT >= 0 && this.entranceT < 1.6) {
      const t = this.entranceT;
      return t < 0.5
        ? FRAME.emerge
        : t < 0.9
          ? FRAME.rise
          : t < 1.3
            ? FRAME.roar
            : FRAME.taunt;
    }
    if (g.broken) return FRAME.roar;
    if (this.hitT > 0 || bellringerStaggered(g)) return FRAME.hit;
    const n = nextRingInfo(g, def, power);
    if (g.clock >= n.from && g.clock < n.at) {
      return g.clock - n.from < (n.at - n.from) / 2
        ? FRAME.windup
        : FRAME.charged;
    }
    const since = g.clock - g.lastRingAt;
    if (!g.lastHushed && since >= 0 && since < 30) return FRAME.cast;
    if (since >= 0 && since < 70 && !g.lastHushed) return FRAME.recover;
    if (bellringerHushed(g)) return FRAME.recover;
    if (g.sweepAt >= 0) {
      return g.clock - g.sweepAt < power.mallet.telegraph
        ? FRAME.enraged
        : FRAME.taunt;
    }
    if (this.tauntT > 0) return FRAME.taunt;
    if (def.weight) return FRAME.enraged;
    const beat = Math.floor(this.clock * 3.75) % 4;
    return FRAME.idle[beat] ?? 0;
  }

  private drawBellringer(
    sim: SimulationState,
    g: BellringerState,
    def: BellringerPhaseDef,
    power: ReversalPower
  ): void {
    const feet = bellringerFeet(this.level);
    let x = feet.x;
    const y = feet.y;
    if (this.hitT > 0) x += Math.sin(this.clock * 70) * 3 * (this.hitT / 0.6);
    const frame = this.pickFrame(g, def, power);
    const n = nextRingInfo(g, def, power);
    const telling =
      !g.defeated && !g.broken && g.clock >= n.from && g.clock < n.at;
    const bell = bellringerBell(this.level, power);
    // The bell's glow through a telegraph: violet, then cyan.
    if (telling && !this.hidden()) {
      const t = (g.clock - n.from) / Math.max(1, n.at - n.from);
      const col = t < 0.5 ? VIOLET : CYAN;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * (6 + 10 * t));
      this.light.fillStyle(col, 0.08 + 0.12 * pulse);
      this.light.fillEllipse(
        bell.x + bell.w / 2,
        bell.y + bell.h / 2,
        bell.w + 30,
        bell.h + 30
      );
    }
    if (this.sprite && this.meta) {
      this.showFrame(frame);
      this.sprite.setPosition(x, y).setFlipX(false);
      this.glow?.setPosition(x, y).setFlipX(false);
      let alpha = 0.98;
      if (this.hidden()) alpha = 0;
      else if (this.entranceT >= 0 && this.entranceT < 0.5) {
        alpha = Math.min(0.98, this.entranceT / 0.5);
      } else if (g.broken && this.brokenT > 0.8) {
        alpha = Math.max(0, 0.98 - (this.brokenT - 0.8) / 0.6);
      } else if (this.defeatT >= 0) {
        alpha = Math.max(0, 0.98 - Math.max(0, this.defeatT - 1.6) / 1.2);
      }
      this.sprite.setAlpha(alpha);
      const open = bellringerCrackOpen(sim);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
      const tint =
        this.hitT > 0 ? WHITE : open ? GOLD : telling ? CYAN : 0x9a8ac8;
      this.glow
        ?.setTint(tint)
        .setAlpha(
          alpha * (open || telling ? 0.25 + 0.2 * pulse : 0.07 + 0.05 * pulse)
        );
    } else if (!this.hidden()) {
      // No art: a hunched robe and a bronze bell.
      this.fx.fillStyle(0x2f2a3d, 1);
      this.fx.fillEllipse(x, y - 90, 120, 180);
      this.fx.fillStyle(BRONZE, 1);
      this.fx.fillEllipse(
        bell.x + bell.w / 2,
        bell.y + bell.h / 2,
        bell.w,
        bell.h
      );
    }
    // Defeat: the bell splits along its crack in gold light, ash and gears.
    if (this.defeatT >= 0 && this.defeatT < DEFEAT_SEC) {
      if (Math.random() < 0.5) {
        this.sparks.push({
          x: x + (Math.random() - 0.5) * 120,
          y: y - Math.random() * 200,
          vx: (Math.random() - 0.5) * 30,
          vy: -30 - Math.random() * 50,
          age: 0,
          life: 0.9,
          size: 3 + Math.random() * 3,
          color: this.defeatT < 1.2 ? GOLD : 0x2b2433,
          puff: true,
        });
      }
    }
  }

  /** The crown loop and the clapper ring: brass, cyan pulse while offered. */
  private drawPoints(
    sim: SimulationState,
    g: BellringerState,
    def: BellringerPhaseDef,
    power: ReversalPower
  ): void {
    const offered = bellringerWindup(g, def, power);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6.3);
    const draw = (id: string, p: Point): void => {
      const chains = shackleChains(sim, id);
      const tied = chains.some((c) => c.phase === 'tied');
      const strained = chains.some((c) => c.strained);
      this.fx.lineStyle(3.5, offered || tied ? BRASS : BRONZE, 1);
      this.fx.strokeCircle(p.x, p.y, 6);
      this.fx.lineStyle(1.2, offered || tied ? BRASS_LIGHT : 0xd9a35a, 1);
      this.fx.strokeCircle(p.x, p.y, 6);
      if (offered && !tied) {
        this.light.lineStyle(2, CYAN, 0.45 + 0.45 * pulse);
        this.light.strokeCircle(p.x, p.y, 11 + 3 * pulse);
        this.light.lineStyle(2, BRASS_LIGHT, 0.4 + 0.3 * pulse);
        this.light.strokeCircle(p.x, p.y, 17 + 2 * pulse);
      }
      if (strained) {
        this.light.fillStyle(RED, 0.25 + 0.25 * pulse);
        this.light.fillCircle(p.x, p.y, 10);
        if (Math.random() < 0.3) this.burst(p.x, p.y, 2, RED, 120);
      } else if (tied && bellringerHushed(g)) {
        this.light.lineStyle(2, GOLD, 0.5);
        this.light.strokeCircle(p.x, p.y, 10);
      }
    };
    draw(BELL_CROWN, bellCrownPoint(this.level, power));
    draw(BELL_CLAPPER, bellClapperPoint(this.level, power));
  }

  /** The crack: gold while it takes an arrow, white while rimmed. */
  private drawCrack(
    sim: SimulationState,
    g: BellringerState,
    power: ReversalPower
  ): void {
    const c = bellCrackPoint(this.level, power);
    const r = power.crack.r;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    if (bellringerCrackOpen(sim)) {
      this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.light.strokeCircle(c.x, c.y, r);
      this.light.fillStyle(GOLD, 0.14 + 0.12 * pulse);
      this.light.fillCircle(c.x, c.y, r);
      this.light.lineStyle(2, 0xfff2c0, 0.8);
      this.light.lineBetween(c.x - 4, c.y - 14, c.x + 3, c.y - 2);
      this.light.lineBetween(c.x + 3, c.y - 2, c.x - 3, c.y + 13);
    } else if (bellringerHushed(g)) {
      this.light.lineStyle(2, GOLD, 0.35);
      this.light.strokeCircle(c.x, c.y, r);
    } else if (bellringerRimmed(g)) {
      this.front.lineStyle(3, WHITE, 0.7);
      this.front.strokeCircle(c.x, c.y, r);
    }
  }

  /** The next reversal's glyph over his head, filling through the telegraph. */
  private drawGlyph(
    g: BellringerState,
    def: BellringerPhaseDef,
    power: ReversalPower
  ): void {
    const n = nextRingInfo(g, def, power);
    const feet = bellringerFeet(this.level);
    const x = feet.x;
    const y = Math.max(40, feet.y - 268);
    const telling = g.clock >= n.from && g.clock < n.at;
    const col = REVERSAL_COLOR[n.reversal];
    const alpha = telling ? 1 : bellringerHushed(g) ? 0.35 : 0.6;
    this.front.fillStyle(INK, 0.75 * alpha);
    this.front.fillCircle(x, y, 17);
    this.front.lineStyle(2, col, alpha);
    this.front.strokeCircle(x, y, 17);
    if (telling) {
      const t = (g.clock - n.from) / Math.max(1, n.at - n.from);
      this.light.lineStyle(4, col, 0.9);
      this.light.beginPath();
      this.light.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
      this.light.strokePath();
    }
    this.drawReversalIcon(this.front, n.reversal, x, y, col, alpha);
  }

  private drawReversalIcon(
    gr: Phaser.GameObjects.Graphics,
    r: Reversal,
    x: number,
    y: number,
    col: number,
    alpha: number
  ): void {
    gr.lineStyle(2.5, col, alpha);
    gr.fillStyle(col, alpha);
    if (r === 'turnabout') {
      gr.beginPath();
      gr.arc(x, y, 8, Math.PI * 1.1, Math.PI * 1.9, false);
      gr.strokePath();
      gr.beginPath();
      gr.arc(x, y, 8, Math.PI * 0.1, Math.PI * 0.9, false);
      gr.strokePath();
      gr.fillTriangle(x + 7, y - 7, x + 11, y - 1, x + 3, y - 2);
      gr.fillTriangle(x - 7, y + 7, x - 11, y + 1, x - 3, y + 2);
    } else if (r === 'upfall') {
      gr.strokeRect(x - 6, y - 1, 12, 9);
      gr.lineBetween(x, y - 3, x, y - 11);
      gr.fillTriangle(x - 5, y - 8, x + 5, y - 8, x, y - 13);
    } else if (r === 'counterlever') {
      gr.lineBetween(x - 8, y + 8, x + 8, y + 8);
      gr.lineBetween(x, y + 8, x + 6, y - 6);
      gr.fillCircle(x + 6, y - 7, 3);
      gr.beginPath();
      gr.arc(x - 2, y - 2, 7, Math.PI * 1.15, Math.PI * 1.75, false);
      gr.strokePath();
    } else {
      // Unring: a bell with its purify ring struck through.
      gr.fillTriangle(x - 7, y + 5, x + 7, y + 5, x, y - 8);
      gr.strokeCircle(x, y, 12);
      gr.lineBetween(x - 10, y + 10, x + 10, y - 10);
    }
  }

  /** Turnabout: a ⇄ badge over every body; Upfall: an ↑ on every crate. */
  private drawReversalBadges(sim: SimulationState, g: BellringerState): void {
    if (g.turnabout) {
      for (const a of [sim.player, ...sim.ghosts]) {
        if (!a.alive) continue;
        const x = a.x + ACTOR_WIDTH / 2;
        const y = a.y - 12;
        this.front.fillStyle(INK, 0.7);
        this.front.fillRoundedRect(x - 10, y - 6, 20, 12, 4);
        this.front.lineStyle(1.5, VIOLET, 1);
        this.front.lineBetween(x - 6, y - 2, x + 6, y - 2);
        this.front.lineBetween(x - 6, y + 2, x + 6, y + 2);
        this.front.fillStyle(VIOLET, 1);
        this.front.fillTriangle(x + 7, y - 2, x + 3, y - 5, x + 3, y + 1);
        this.front.fillTriangle(x - 7, y + 2, x - 3, y - 1, x - 3, y + 5);
      }
    }
    if (g.upfall) {
      for (const c of sim.crates) {
        const x = c.x + c.size / 2;
        const y = c.y + c.size / 2;
        this.front.lineStyle(2, CYAN, 0.8);
        this.front.lineBetween(x, y + 8, x, y - 8);
        this.front.fillStyle(CYAN, 0.8);
        this.front.fillTriangle(x - 5, y - 5, x + 5, y - 5, x, y - 11);
      }
    }
  }

  /** The Mallet Sweep: a red zone in front of him, filling through its warning. */
  private drawMallet(g: BellringerState, power: ReversalPower): void {
    if (g.sweepAt < 0) return;
    const z = malletZone(this.level, power);
    const t = (g.clock - g.sweepAt) / Math.max(1, power.mallet.telegraph);
    const feet = bellringerFeet(this.level);
    if (t <= 1) {
      this.back.fillStyle(RED, 0.08 + 0.2 * t);
      this.back.fillRect(z.x, z.y + 60, z.w * Math.min(1, t + 0.2), z.h - 60);
      this.front.lineStyle(2, RED, 0.5 + 0.5 * t);
      this.front.strokeRect(z.x, z.y + 60, z.w, z.h - 60);
    } else {
      const k = Math.min(1, (t - 1) * 3);
      this.light.lineStyle(6, WHITE, 0.6 * (1 - k));
      this.light.beginPath();
      this.light.arc(feet.x, feet.y - 60, z.w * 0.9, -0.9, 0.5, false);
      this.light.strokePath();
    }
  }

  /** P3: the great weight on its iron chain, the wheels, the hemp lashing, the cleat. */
  private drawWeight(
    sim: SimulationState,
    g: BellringerState,
    def: BellringerPhaseDef,
    power: ReversalPower
  ): void {
    const wd = def.weight;
    const w = g.weight;
    if (!wd || !w) return;
    // After the smash, as he crumbles, the weight settles onto the plinth.
    const feetY = bellringerFeet(this.level).y;
    const settle =
      w.phase === 'resting' && this.defeatT > 1.2
        ? Math.min(1, (this.defeatT - 1.2) / 0.5)
        : 0;
    const wy = w.y + (feetY - wd.h - w.y) * settle;
    const top = { x: w.x + wd.w / 2, y: wy };
    const [hempA, cleat] = weightHemp(wd);
    const hung = w.phase === 'hung';
    // Iron chain: weight → wheels → down to the hemp (whole only while hung).
    const pts: Point[] = hung
      ? [top, ...wd.pulleys, hempA]
      : [top, wd.pulleys[0] ?? top];
    for (let k = 1; k < pts.length; k += 1)
      this.chainLine(pts[k - 1]!, pts[k]!);
    if (!hung && wd.pulleys.length > 1) {
      // The cut end whipped over the far wheel and hangs.
      const p = wd.pulleys[wd.pulleys.length - 1]!;
      this.chainLine(p, { x: p.x, y: p.y + 70 });
    }
    // The wheels.
    for (const p of wd.pulleys) {
      this.fx.fillStyle(IRON, 1);
      this.fx.fillCircle(p.x, p.y, 13);
      this.fx.lineStyle(2, IRON_LIGHT, 1);
      this.fx.strokeCircle(p.x, p.y, 13);
      this.fx.fillStyle(BRASS, 1);
      this.fx.fillCircle(p.x, p.y, 4);
    }
    // The hemp lashing and its brass cleat on the wall.
    if (hung) {
      this.fx.lineStyle(4, HEMP_DARK, 1);
      this.fx.lineBetween(hempA.x, hempA.y, cleat.x, cleat.y);
      this.fx.lineStyle(2, HEMP, 1);
      this.fx.lineBetween(hempA.x - 1, hempA.y, cleat.x - 1, cleat.y);
      for (let y = hempA.y + 4; y < cleat.y; y += 7) {
        this.fx.lineStyle(1, HEMP_DARK, 1);
        this.fx.lineBetween(cleat.x - 3, y, cleat.x + 3, y + 3);
      }
      if (bellringerHushed(g)) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
        this.light.lineStyle(3, GOLD, 0.35 + 0.45 * pulse);
        this.light.strokeRect(
          cleat.x - 9,
          hempA.y - 4,
          18,
          cleat.y - hempA.y + 8
        );
      }
    } else {
      this.fx.lineStyle(3, HEMP, 1);
      this.fx.lineBetween(cleat.x, cleat.y - 10, cleat.x - 4, cleat.y - 2);
    }
    this.fx.fillStyle(BRASS, 1);
    this.fx.fillRect(cleat.x - 8, cleat.y - 2, 16, 6);
    this.fx.fillRect(cleat.x - 3, cleat.y - 8, 6, 14);
    // The weight: a riveted iron block with a ring on top.
    const bx = w.x;
    const by = wy;
    this.fx.fillStyle(IRON, 1);
    this.fx.fillRoundedRect(bx, by, wd.w, wd.h, 8);
    this.fx.fillStyle(0x3b3f50, 1);
    this.fx.fillRoundedRect(bx + 8, by + 8, wd.w - 16, wd.h - 16, 6);
    this.fx.lineStyle(2, IRON_LIGHT, 1);
    this.fx.strokeRoundedRect(bx, by, wd.w, wd.h, 8);
    this.fx.fillStyle(IRON_LIGHT, 1);
    for (const [rx, ry] of [
      [14, 14],
      [wd.w - 14, 14],
      [14, wd.h - 14],
      [wd.w - 14, wd.h - 14],
    ] as const) {
      this.fx.fillCircle(bx + rx, by + ry, 3);
    }
    this.fx.lineStyle(4, BRASS, 1);
    this.fx.strokeCircle(top.x, by - 6, 7);
    // Its shadow on the bell while it falls (0.3 s).
    if (w.phase === 'falling') {
      const bell = bellringerBell(this.level, power);
      const k = Math.min(1, (bell.y - (by + wd.h)) / 230);
      this.back.fillStyle(0x000000, 0.35 + 0.35 * (1 - k));
      this.back.fillEllipse(
        bx + wd.w / 2,
        bell.y + 6,
        wd.w * (0.7 + 0.3 * (1 - k)),
        14
      );
    }
    void sim;
  }

  /** An iron chain, link by link, between two points. */
  private chainLine(from: Point, to: Point): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const n = Math.max(1, Math.floor(len / 10));
    for (let k = 0; k <= n; k += 1) {
      const t = k / n;
      const x = from.x + dx * t;
      const y = from.y + dy * t;
      const horiz = Math.abs(dx) > Math.abs(dy);
      const w = k % 2 ? (horiz ? 9 : 4) : horiz ? 4 : 9;
      const h = k % 2 ? (horiz ? 4 : 9) : horiz ? 9 : 4;
      this.back.lineStyle(2.5, IRON, 1);
      this.back.strokeEllipse(x, y, w, h);
      this.back.lineStyle(1, IRON_LIGHT, 0.8);
      this.back.strokeEllipse(x, y, w, h);
    }
  }

  /** Clock faces flung out of an unhushed ring, hands running backwards. */
  private drawFaces(dtSec: number): void {
    for (let i = this.faces.length - 1; i >= 0; i -= 1) {
      const f = this.faces[i]!;
      f.age += dtSec;
      if (f.age >= 1.1) {
        this.faces.splice(i, 1);
        continue;
      }
      f.x += f.vx * dtSec;
      f.y += f.vy * dtSec;
      f.vx *= 0.97;
      f.vy *= 0.97;
      f.spin -= dtSec * 9;
      const a = 1 - f.age / 1.1;
      this.light.fillStyle(0xe9ddff, 0.25 * a);
      this.light.fillCircle(f.x, f.y, 8);
      this.front.lineStyle(1.5, 0xe9ddff, 0.9 * a);
      this.front.strokeCircle(f.x, f.y, 8);
      this.front.lineBetween(
        f.x,
        f.y,
        f.x + Math.cos(f.spin) * 6,
        f.y + Math.sin(f.spin) * 6
      );
      this.front.lineBetween(
        f.x,
        f.y,
        f.x + Math.cos(f.spin * 0.2) * 4,
        f.y + Math.sin(f.spin * 0.2) * 4
      );
    }
  }

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / r.life;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      this.front.lineStyle(5 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      this.front.strokeCircle(
        r.x,
        r.y,
        14 + Math.min(1, t * 1.6) * (r.radius - 14)
      );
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
      if (s.puff) {
        this.front.fillStyle(s.color, 0.55 * (1 - k));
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
        life: 0.5 + Math.random() * 0.5,
        size: 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? WHITE : color,
      });
    }
  }

  /** Stone dust where the mallet or the weight lands. */
  private dust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 60,
        y: y - 4,
        vx: (Math.random() - 0.5) * 160,
        vy: -60 - Math.random() * 90,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 3 + Math.random() * 3,
        color: 0x9a92b8,
        puff: true,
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
      delay: 900,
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
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
