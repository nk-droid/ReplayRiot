import * as Phaser from 'phaser';
import type { ProphecyPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  SEER_EYE_WINDUP,
  seerCasting,
  seerCycle,
  seerDial,
  seerEyeCasting,
  seerForesee,
  seerPathX,
  seerPhase,
  seerPower,
  seerTailRing,
  seerTethered,
  seerWouldRead,
  type SeerMark,
  type SeerPhaseDef,
  type SeerState,
} from '../../shared/paradoxSeer';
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
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A lance of light falling on a mark (or on her). */
type Lance = { x: number; y: number; age: number; color: number };

const SHEET = 'paradox-seer';
/** Standard frames of her sheet (`paradox-seer-clean.jpg`). */
const FRAME = {
  idle: 0,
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
const DEFEAT_SEC = 3.6;

// The art spec's palette.
const ROBE = 0x3a2860;
const ROBE_DARK = 0x1d1433;
const DIAL = 0xd8d0ff;
const BEZEL = 0xc9973b;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const LANCE = 0xf0e6ff;
const LANCE_EDGE = 0xb38cff;
const HINDSIGHT = 0xff3f7a;
const BRASS = 0xb8893a;
const CYAN = 0x38e0ff;
/** Slot colours of the marks (slot 1 cyan, slot 2 magenta). */
const SLOT = [0x38e0ff, 0xff3fb4];

/**
 * Stage 142's boss on stage: the Paradox Seer cut from her sheet (or
 * code-drawn without it), and everything code-drawn around her: the
 * prophecy marks (slot-coloured clock glyphs with a draining countdown
 * ring and a dotted line from the echo to its future), hindsight marks
 * (red-violet), the lances and their impacts, her crown and heart dials
 * (gold rims when a broken prophecy opens them, white while armoured),
 * the brass tail ring while she casts (a cyan pulse while hookable), the
 * cast ring on the echo she is about to read, a crossed dial over echoes
 * she won't read again, her fate line on the walk (phase 3, with the
 * spot she'll be at when the next lance falls), the opening's "you will
 * stand here" and the defeat's dial shards. Chains are `ChainRenderer`'s,
 * Stall and drift ghosts `CorruptionRenderer`'s. Presentation only:
 * `paradoxSeer.ts` decides. The supplementary sheet doesn't exist yet
 * (the one in art-source is off-model).
 */
export class ParadoxSeerStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: ProphecyPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private hitT = 0;
  private strikeT = 0;
  private roarT = 0;
  private selfT = 0;
  private defeatT = -1;
  private defeatAt: Point = { x: 0, y: 0 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private lances: Lance[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = seerPower(level);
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
    // ≈ 410 px figures drawn 190 px tall: ≈ 0.46× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 190) / Math.max(1, meta.figureHeight);
    this.sprite = scene.add
      .image(0, 0, `boss-${SHEET}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(this.scale)
      .setDepth(9)
      .setVisible(false);
  }

  private showFrame(frame: number): void {
    if (!this.sprite || this.frame === frame) return;
    const key = `boss-${SHEET}-f${frame}`;
    if (!this.scene.textures.exists(key)) return;
    this.frame = frame;
    this.sprite.setTexture(key);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** She rises out of the black pool under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** A phase broken: a white flash. */
  public phaseBroken(): void {
    this.flashT = 0.5;
  }

  /** You failed: she points. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    const kind = parts[0];
    const g = sim.seer;
    const power = this.power;
    if (!g || !power) return;
    const num = (k: number): number => Number(parts[k] ?? 0);
    const ghost = (i: number): ActorState | null => sim.ghosts[i] ?? null;
    switch (kind) {
      case 'seer-foretell':
        soundManager.playClockTick();
        this.floatLabel('YOU WILL STAND HERE', num(1), num(2) - 34, '#d8d0ff');
        break;
      case 'seer-foretell-end':
        this.floatLabel(
          'She reads your echoes. She can’t read you.',
          sim.player.x + ACTOR_WIDTH / 2,
          sim.player.y - 16,
          '#d8d0ff'
        );
        break;
      case 'seer-cast':
        soundManager.playClockTick();
        break;
      case 'seer-mark': {
        const i = num(1);
        const self = parts[4] === 'self';
        this.rings.push({
          x: num(2),
          y: num(3),
          age: 0,
          color: self ? WHITE : (SLOT[i % 2] ?? CYAN),
          radius: 40,
        });
        if (self) {
          this.floatLabel('SHE FORESEES… HERSELF?', g.x, g.y - 210, '#ffffff');
        }
        break;
      }
      case 'seer-hindsight-mark':
        this.roarT = 0.7;
        soundManager.playBossRoar();
        this.rings.push({
          x: num(1),
          y: num(2),
          age: 0,
          color: HINDSIGHT,
          radius: 40,
        });
        break;
      case 'seer-lance': {
        this.strikeT = 0.4;
        soundManager.playStunHit();
        this.lances.push({
          x: num(1),
          y: num(2),
          age: 0,
          color: num(3) < 0 ? HINDSIGHT : LANCE,
        });
        this.burst(num(1), num(2), 12, LANCE_EDGE, 200);
        break;
      }
      case 'seer-broken': {
        const a = ghost(num(2));
        if (a) {
          const c = this.centreOf(a);
          this.floatLabel(
            parts[1] === 'snag' ? 'FROZEN FUTURE!' : 'WRONG!',
            c.x,
            a.y - 14,
            '#ffd166'
          );
        }
        break;
      }
      case 'seer-double-paradox':
        this.floatLabel('DOUBLE PARADOX', g.x, g.y - 214, '#ffd166');
        break;
      case 'seer-fulfilled': {
        const a = ghost(num(1));
        if (a) {
          const c = this.centreOf(a);
          this.floatLabel('FULFILLED', c.x, a.y - 14, '#e8ecf6');
        }
        break;
      }
      case 'seer-self-strike': {
        this.selfT = 1;
        this.flashT = 0.5;
        soundManager.playBossHit();
        const crown = seerDial(g, power, 'crown');
        this.lances.push({ x: g.x, y: crown.y, age: 0, color: WHITE });
        this.burst(crown.x, crown.y, 22, GOLD, 260);
        this.floatLabel('SHE STRUCK HERSELF', g.x, g.y - 214, '#ffffff');
        break;
      }
      case 'seer-stagger':
        this.hitT = 0.8;
        soundManager.playBossHit();
        for (const dial of ['crown', 'heart'] as const) {
          const d = seerDial(g, power, dial);
          this.rings.push({ x: d.x, y: d.y, age: 0, color: GOLD, radius: 30 });
        }
        break;
      case 'seer-recoil':
        this.hitT = 0.5;
        if (parts[1] === 'armour') {
          this.floatLabel('DIALS ARMOURED', g.x, g.y - 214, '#e8ecf6');
        }
        break;
      case 'seer-dial': {
        this.flashT = 0.25;
        soundManager.playBossHit();
        const d = seerDial(g, power, parts[1] === 'heart' ? 'heart' : 'crown');
        this.burst(d.x, d.y, 18, GOLD, 240);
        this.burst(d.x, d.y, 8, BEZEL, 160);
        break;
      }
      case 'seer-snap':
        if (parts[1] === 'armour' || parts[1] === 'closed') {
          soundManager.playArrowSnap();
          const d = seerDial(
            g,
            power,
            parts[2] === 'heart' ? 'heart' : 'crown'
          );
          this.burst(d.x, d.y, 5, WHITE, 100);
        }
        break;
      case 'seer-tether':
        soundManager.playRopeSnap();
        this.floatLabel('FATE UNREAD', g.x, g.y - 214, '#ffd166');
        break;
      case 'seer-unread':
        this.floatLabel('NO MARKS', g.x, g.y - 214, '#e8ecf6');
        break;
      // Daily 84: an eye found nothing to read, or she corrected a lie.
      case 'seer-mark-none': {
        const a = parts[1] !== undefined ? ghost(num(1)) : null;
        if (a?.alive) {
          const c = this.centreOf(a);
          this.floatLabel('UNREADABLE', c.x, a.y - 14, '#e8ecf6');
        }
        break;
      }
      case 'seer-corrected':
        this.tauntT = 1;
        this.floatLabel(
          parts[1] === 'same' ? 'ONE LIE, SEEN TWICE · CORRECTED' : 'CORRECTED',
          g.x,
          g.y - 214,
          '#e8ecf6'
        );
        break;
      case 'seer-defeated':
        soundManager.playBossDefeat();
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: g.y };
        this.flashT = 0.8;
        break;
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
    this.strikeT = Math.max(0, this.strikeT - dtSec);
    this.roarT = Math.max(0, this.roarT - dtSec);
    this.selfT = Math.max(0, this.selfT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    this.sprite?.setVisible(false);
    const g = sim.seer;
    const power = this.power;
    const def = g ? seerPhase(this.level, g.phase) : null;
    if (!g || !power || !def || this.awaitingEntrance) return;
    const live = sim.status === 'running' && !g.defeated && !g.broken;
    if (live) this.drawFateLine(g, def, power);
    this.drawFigure(g, def, power);
    if (live) {
      this.drawDials(g, def, power);
      this.drawEyes(sim, g, def, power);
      this.drawTail(g, def, power);
      this.drawCastRing(sim, g, def);
      this.drawLiars(sim, g);
      this.drawForetold(g);
      for (const m of g.marks) this.drawMark(sim, g, m);
    }
    if (this.flashT > 0) {
      this.light.fillStyle(WHITE, this.flashT * 0.5);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawLances(dtSec, view);
    this.drawRingFx(dtSec);
    this.drawSparks(dtSec);
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  /** Which frame she shows now. */
  private pickFrame(g: SeerState, def: SeerPhaseDef): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 0.8
        ? FRAME.hit
        : this.defeatT < 2.2
          ? FRAME.collapse
          : FRAME.disintegrate;
    }
    if (this.entranceT >= 0 && this.entranceT < 1.6) {
      if (g.phase > 0 && this.entranceT < 0.7) return FRAME.enraged;
      return this.entranceT < 0.8 ? FRAME.emerge : FRAME.rise;
    }
    if (this.selfT > 0) return FRAME.hit;
    if (this.hitT > 0 || g.window) return FRAME.hit;
    if (this.strikeT > 0) return FRAME.cast;
    if (this.tauntT > 0) return FRAME.taunt;
    if (this.roarT > 0) return FRAME.roar;
    if (g.mode === 'opening') return FRAME.rise;
    if (seerTethered(g)) return FRAME.windup;
    if (seerCasting(g, def)) {
      const { c } = seerCycle(g, def);
      return c < def.markAt * 0.6 ? FRAME.windup : FRAME.charged;
    }
    if (g.marks.some((m) => m.target >= 0)) return FRAME.recover;
    return Math.floor(this.clock * 4) % 4;
  }

  /** Phase 3: her fate line along the walk, and where the next lance finds her. */
  private drawFateLine(
    g: SeerState,
    def: SeerPhaseDef,
    power: ProphecyPower
  ): void {
    const path = def.path;
    if (!path) return;
    const y = g.y - 44;
    this.back.lineStyle(2, LANCE_EDGE, 0.35);
    for (let x = path.x1; x < path.x2; x += 16) {
      this.back.lineBetween(x, y, Math.min(path.x2, x + 8), y);
    }
    for (let x = path.x1; x <= path.x2; x += 60) {
      this.back.strokeCircle(x, y, 3);
    }
    const next = g.marks
      .filter((m) => m.target >= 0)
      .reduce((t, m) => Math.min(t, m.strikeAt), Infinity);
    if (!Number.isFinite(next)) return;
    const x = seerPathX(path, next);
    this.back.lineStyle(2, WHITE, 0.25);
    this.back.strokeRect(
      x - power.body.w / 2,
      g.y - power.body.h,
      power.body.w,
      power.body.h
    );
  }

  /** Her figure: the sheet frame, bobbing as she hovers. */
  private drawFigure(
    g: SeerState,
    def: SeerPhaseDef,
    power: ProphecyPower
  ): void {
    const at = this.defeatT >= 0 ? this.defeatAt : { x: g.x, y: g.y };
    const bob = this.defeatT >= 0 ? 0 : Math.sin(this.clock * 2.2) * 3;
    let alpha = 1;
    if (this.defeatT >= 0) {
      alpha = Math.max(0, 1 - Math.max(0, this.defeatT - 3) / 0.6);
    }
    const frame = this.pickFrame(g, def);
    if (this.sprite && this.meta) {
      this.showFrame(frame);
      this.sprite
        .setVisible(alpha > 0)
        .setPosition(at.x, at.y + bob)
        .setAlpha(alpha);
      if (g.window) this.sprite.setTint(0xfff0c8);
      else this.sprite.clearTint();
    } else if (alpha > 0) {
      this.drawStandIn(at, bob, power);
    }
    // A soft shadow on the floor under her hovering tail.
    this.back.fillStyle(0x000000, 0.22);
    this.back.fillEllipse(at.x, at.y + 38, 110, 12);
    if (this.defeatT >= 0 && this.defeatT < DEFEAT_SEC && Math.random() < 0.5) {
      this.burst(at.x, at.y - power.body.h * 0.7, 2, BEZEL, 220);
    }
  }

  /** No sheet: a hooded robe with four dials in a diamond. */
  private drawStandIn(at: Point, bob: number, power: ProphecyPower): void {
    const { x } = at;
    const y = at.y + bob;
    const h = power.body.h;
    this.fx.fillStyle(ROBE_DARK, 1);
    this.fx.fillTriangle(x - 60, y, x + 60, y, x, y - h + 50);
    this.fx.fillStyle(ROBE, 1);
    this.fx.fillEllipse(x, y - h + 70, 110, 120);
    const dial = (dx: number, dy: number, r: number, col: number): void => {
      this.fx.fillStyle(BEZEL, 1);
      this.fx.fillCircle(x + dx, y + dy, r + 4);
      this.fx.fillStyle(col, 1);
      this.fx.fillCircle(x + dx, y + dy, r);
    };
    dial(0, power.crownDial.dy, power.crownDial.r, DIAL);
    dial(-34, (power.crownDial.dy + power.heartDial.dy) / 2, 15, 0x5e3f8f);
    dial(34, (power.crownDial.dy + power.heartDial.dy) / 2, 15, 0x5e3f8f);
    dial(0, power.heartDial.dy, power.heartDial.r, 0x7a1f36);
  }

  /** Crown and heart dials: gold rims while open, white while armoured. */
  private drawDials(
    g: SeerState,
    def: SeerPhaseDef,
    power: ProphecyPower
  ): void {
    const armoured = g.clock < g.armourUntil && !g.window;
    for (const dial of ['crown', 'heart'] as const) {
      const d = seerDial(g, power, dial);
      const open = g.window?.[dial] === true;
      if (open) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
        this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
        this.light.strokeCircle(d.x, d.y, d.r);
        this.light.lineStyle(2, GOLD, 0.3 * pulse);
        this.light.strokeCircle(d.x, d.y, d.r + 6);
      } else if (armoured) {
        this.fx.lineStyle(2, WHITE, 0.6);
        this.fx.strokeCircle(d.x, d.y, d.r);
      }
    }
    // Her dials flash white while a mark lies on her own path.
    if (def.breakHit === 'self-strike' && g.marks.some((m) => m.self)) {
      const d = seerDial(g, power, 'crown');
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 12);
      this.light.lineStyle(3, WHITE, 0.4 + 0.5 * pulse);
      this.light.strokeCircle(d.x, d.y, d.r + 10);
    }
  }

  /** The brass tail ring while she casts (a cyan pulse while hookable). */
  private drawTail(
    g: SeerState,
    def: SeerPhaseDef,
    power: ProphecyPower
  ): void {
    const casting = seerCasting(g, def);
    const held = seerTethered(g);
    if (!casting && !held) return;
    const r = seerTailRing(g, power);
    this.fx.lineStyle(3, BRASS, 1);
    this.fx.strokeCircle(r.x, r.y, r.r - 4);
    if (casting && !held) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
      this.light.lineStyle(2, CYAN, 0.5 + 0.5 * pulse);
      this.light.strokeCircle(r.x, r.y, r.r + pulse * 3);
    }
    if (held && g.tetherUntil - g.clock <= 60) {
      this.light.lineStyle(2, HINDSIGHT, 0.7);
      this.light.strokeCircle(r.x, r.y, r.r + 4);
    }
  }

  /** While she casts: a ring on each echo she is about to read. */
  private drawCastRing(
    sim: SimulationState,
    g: SeerState,
    def: SeerPhaseDef
  ): void {
    // Daily 84: the eye winding up rings its own echo.
    if (def.eyes) {
      const eye = seerEyeCasting(g, def);
      if (!eye || seerTethered(g)) return;
      const left = eye.markAt - seerCycle(g, def).c;
      this.castRingOn(
        sim,
        eye.slot - 1,
        1 - left / SEER_EYE_WINDUP,
        left + eye.lookahead
      );
      return;
    }
    if (!seerCasting(g, def) || seerTethered(g)) return;
    const t = seerCycle(g, def).c / Math.max(1, def.markAt);
    for (const i of seerWouldRead(sim)) {
      const a = sim.ghosts[i];
      if (!a) continue;
      const c = this.centreOf(a);
      const col = SLOT[i % 2] ?? CYAN;
      this.light.lineStyle(2, col, 0.4 + 0.5 * t);
      this.light.strokeCircle(c.x, c.y, 34 - 10 * t);
      // Where she'll read it: its recording, `lookahead` on.
      const p = seerForesee(
        sim,
        i,
        def.lookahead + def.markAt - seerCycle(g, def).c
      );
      if (p) {
        this.light.lineStyle(1, col, 0.25 * t);
        this.light.strokeCircle(p.x, p.y, 10);
      }
    }
  }

  /** Daily 84: a cast ring on echo `i`, its future `ahead` ticks on. */
  private castRingOn(
    sim: SimulationState,
    i: number,
    t: number,
    ahead: number
  ): void {
    if (!seerWouldRead(sim).includes(i)) return;
    const a = sim.ghosts[i];
    if (!a) return;
    const c = this.centreOf(a);
    const col = SLOT[i % 2] ?? CYAN;
    this.light.lineStyle(2, col, 0.4 + 0.5 * t);
    this.light.strokeCircle(c.x, c.y, 34 - 10 * t);
    const p = seerForesee(sim, i, ahead);
    if (p) {
      this.light.lineStyle(1, col, 0.25 * t);
      this.light.strokeCircle(p.x, p.y, 10);
    }
  }

  /**
   * Daily 84: her two eyes. The one winding up glows in its echo's slot
   * colour (left: the first eye); where each echo's drift began is ringed,
   * since two lies that began in one place are one lie to her.
   */
  private drawEyes(
    sim: SimulationState,
    g: SeerState,
    def: SeerPhaseDef,
    power: ProphecyPower
  ): void {
    const eyes = def.eyes;
    if (!eyes) return;
    const y = g.y + (power.crownDial.dy + power.heartDial.dy) / 2;
    const casting = seerEyeCasting(g, def);
    eyes.eyes.forEach((eye, k) => {
      const x = g.x + (k === 0 ? -34 : 34);
      const col = SLOT[(eye.slot - 1) % 2] ?? CYAN;
      if (casting === eye) {
        const t = 1 - (eye.markAt - seerCycle(g, def).c) / SEER_EYE_WINDUP;
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
        this.light.fillStyle(col, 0.25 + 0.45 * t);
        this.light.fillCircle(x, y, 12 + 4 * pulse);
        this.light.lineStyle(2, col, 0.6 + 0.4 * pulse);
        this.light.strokeCircle(x, y, 18 + 6 * t);
      } else {
        this.fx.lineStyle(1.5, col, 0.45);
        this.fx.strokeCircle(x, y, 15);
      }
    });
    for (const [key, at] of Object.entries(g.driftFrom ?? {})) {
      const i = Number(key);
      const a = sim.ghosts[i];
      const drifting = (sim.snag?.ticks[i] ?? 0) > 0;
      if (!a?.alive || (!drifting && a.strain !== 'stall')) continue;
      const col = SLOT[i % 2] ?? CYAN;
      this.back.lineStyle(1.5, col, 0.5);
      for (let k = 0; k < 8; k += 1) {
        const a0 = (k / 8) * Math.PI * 2;
        this.back.beginPath();
        this.back.arc(at.x, at.y, 12, a0, a0 + Math.PI / 8);
        this.back.strokePath();
      }
    }
  }

  /** A crossed dial over each echo she won't read again. */
  private drawLiars(sim: SimulationState, g: SeerState): void {
    for (const i of g.liars) {
      const a = sim.ghosts[i];
      if (!a?.alive) continue;
      const x = a.x + ACTOR_WIDTH / 2;
      const y = a.y - 14;
      this.front.lineStyle(2, 0x9aa3b5, 0.8);
      this.front.strokeCircle(x, y, 7);
      this.front.lineBetween(x - 6, y - 6, x + 6, y + 6);
    }
  }

  /** The opening's foretelling: a pale mark where you stood. */
  private drawForetold(g: SeerState): void {
    const f = g.foretold;
    if (!f) return;
    this.light.lineStyle(2, DIAL, 0.6);
    this.light.strokeCircle(f.x, f.y, 28);
  }

  /** A mark: slot-coloured dial glyph, countdown ring, line from its echo. */
  private drawMark(sim: SimulationState, g: SeerState, m: SeerMark): void {
    const span = Math.max(1, m.strikeAt - m.at);
    const left = Math.max(0, Math.min(1, (m.strikeAt - g.clock) / span));
    const col =
      m.target < 0 ? HINDSIGHT : m.self ? WHITE : (SLOT[m.target % 2] ?? CYAN);
    const R = this.power?.markR ?? 28;
    this.back.fillStyle(col, 0.1 + 0.15 * (1 - left));
    this.back.fillCircle(m.x, m.y, R);
    this.fx.lineStyle(2, col, 0.85);
    this.fx.strokeCircle(m.x, m.y, R);
    for (let k = 0; k < 12; k += 1) {
      const a = (k / 12) * Math.PI * 2;
      this.fx.lineBetween(
        m.x + Math.cos(a) * (R - 6),
        m.y + Math.sin(a) * (R - 6),
        m.x + Math.cos(a) * R,
        m.y + Math.sin(a) * R
      );
    }
    // The hand sweeps toward the strike.
    const hand = -Math.PI / 2 + Math.PI * 2 * (1 - left);
    this.fx.lineStyle(3, col, 1);
    this.fx.lineBetween(
      m.x,
      m.y,
      m.x + Math.cos(hand) * (R - 8),
      m.y + Math.sin(hand) * (R - 8)
    );
    // The countdown ring drains.
    const a0 = -Math.PI / 2;
    this.light.lineStyle(3, WHITE, 0.8);
    this.light.beginPath();
    this.light.arc(m.x, m.y, R + 6, a0, a0 + Math.PI * 2 * left);
    this.light.strokePath();
    if (m.self) {
      // The red crossing glyph: the lance will fall on her.
      this.front.lineStyle(3, HINDSIGHT, 0.9);
      this.front.lineBetween(m.x - 10, m.y - 10, m.x + 10, m.y + 10);
      this.front.lineBetween(m.x + 10, m.y - 10, m.x - 10, m.y + 10);
    }
    // A dotted line from the echo to the future she read.
    const a = m.target >= 0 ? sim.ghosts[m.target] : null;
    if (!a?.alive) return;
    const c = this.centreOf(a);
    const dx = m.x - c.x;
    const dy = m.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d < R) return;
    this.light.lineStyle(1.5, col, 0.55);
    for (let s = 0; s < d - R; s += 12) {
      const e = Math.min(d - R, s + 6);
      this.light.lineBetween(
        c.x + (dx * s) / d,
        c.y + (dy * s) / d,
        c.x + (dx * e) / d,
        c.y + (dy * e) / d
      );
    }
  }

  /** Lances: a pale shaft from the top of the view onto the mark. */
  private drawLances(dtSec: number, view: ViewRect): void {
    for (let i = this.lances.length - 1; i >= 0; i -= 1) {
      const l = this.lances[i]!;
      l.age += dtSec;
      const t = l.age / 0.35;
      if (t >= 1) {
        this.lances.splice(i, 1);
        continue;
      }
      const w = 18 * (1 - t) + 4;
      this.light.fillStyle(LANCE_EDGE, 0.5 * (1 - t));
      this.light.fillRect(l.x - w, view.y, w * 2, l.y - view.y);
      this.light.fillStyle(l.color, 0.9 * (1 - t));
      this.light.fillRect(l.x - w / 3, view.y, (w * 2) / 3, l.y - view.y);
      this.light.fillCircle(l.x, l.y, 20 * (1 - t) + 6);
    }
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
      s.vy += 520 * dtSec;
      const k = s.age / s.life;
      this.light.fillStyle(s.color, 0.9 * (1 - k));
      this.light.fillRect(s.x, s.y, s.size, s.size);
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
    this.sprite?.destroy();
  }
}
