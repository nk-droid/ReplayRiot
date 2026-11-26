import * as Phaser from 'phaser';
import type { SovereignPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import {
  SOVEREIGN_STAFF,
  nextSovereignRewind,
  sovereignChest,
  sovereignChestOpen,
  sovereignFreezeWindup,
  sovereignFreezing,
  sovereignHand,
  sovereignHastePhase,
  sovereignNextChime,
  sovereignNextGears,
  sovereignPhase,
  sovereignPower,
  sovereignStaffRing,
  sovereignStopped,
  upcomingSovereignFrame,
  type SovereignHour,
  type SovereignPhaseDef,
  type SovereignState,
} from '../../shared/sovereign';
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
  smoke?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'sovereign-of-hours';
/** Standard frames of his sheet (`sovereign-of-hours-clean.jpg`). */
const FRAME = {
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

const GOLD = 0xffd166;
const BRASS = 0xb8893a;
const WHITE = 0xffffff;
const VIOLET = 0x8a4dff;
const PLATE = 0x2c2347;
const MAROON = 0x6b1f3a;
const RED = 0xff3048;
const SMOKE = 0x6b6470;
/** Each hour's colour (the boss doc's code). */
const HOUR_COLOUR: Record<SovereignHour, number> = {
  freeze: 0x7fe8ff,
  rewind: 0x9b6bff,
  haste: 0xd8f6ff,
  stutter: 0xff4fb8,
};
const HOURS: SovereignHour[] = ['freeze', 'rewind', 'haste', 'stutter'];
/** Daily 89: the Stopped Hour's sepia. */
const SEPIA = 0x7a5230;

/**
 * Stage 149's boss on stage: the Sovereign of Hours cut from his sheet
 * (mirrored to face left; code-drawn without it), and everything
 * code-drawn around him: his chest clock (four hour glyphs, the hand on
 * the active hour, a gold rim when open, white armoured, red-gold for a
 * Break window), the heartbeat's pulse at the pivot (red while jammed),
 * ice rings on frozen echoes and the freeze wind-up, rewind ghost trails
 * to where arrows will return and the violet ripple, gold scythe waves and
 * their floor line, the planted staff and its pendulum ring (a cyan pulse
 * while hookable, brass when tied), his catch ring, held and thrown
 * arrows with aim lines, Lag Hex clock rings, the chimes' magenta rings,
 * gear-rain rings and falling gears, and the defeat's gears and crown.
 * The blade itself is `PendulumRenderer`'s; chains are `ChainRenderer`'s.
 * Presentation only: `sovereign.ts` decides. The supplementary sheet
 * (chest door states, staff planting, scythe wave, gear rain, glyphs)
 * doesn't exist yet.
 */
export class SovereignStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly power: SovereignPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private hitT = 0;
  private chimeT = 0;
  private rewindT = 0;
  private defeatT = -1;
  private crownTo: Point = { x: 0, y: 0 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = sovereignPower(level);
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
    // ≈ 473 px figures drawn 230 px tall: ≈ 0.49× (≤ 0.5×).
    const scale = (level.boss?.height ?? 230) / Math.max(1, meta.figureHeight);
    this.sprite = scene.add
      .image(0, 0, `boss-${SHEET}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(scale)
      .setDepth(9.1)
      .setFlipX(Boolean(level.boss?.faceLeft))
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

  /** He rises from the rune circle under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** An hour broken: the clock hand ticks on and the room flinches. */
  public phaseBroken(): void {
    this.flashT = 0.6;
    soundManager.playClockTick();
  }

  /** You failed: he levels his staff at you. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    const kind = parts[0];
    const power = this.power;
    const s = sim.sovereign;
    if (!power || !s) return;
    const chest = sovereignChest(this.level, power);
    switch (kind) {
      case 'sovereign-jam': {
        soundManager.playTimeStop();
        this.flashT = 0.4;
        this.hitT = 0.8;
        const heart = this.heartPivot();
        this.rings.push({ ...heart, age: 0, color: RED, radius: 60 });
        this.floatLabel('HEART JAMMED', chest.x, chest.y - 60, '#ff8a9a');
        break;
      }
      case 'sovereign-heart-restart':
        soundManager.playClockTick();
        break;
      case 'sovereign-rewind':
        soundManager.playTimeStop();
        this.rewindT = 0.5;
        break;
      case 'sovereign-rewound': {
        const x = Number(parts[2]);
        const y = Number(parts[3]);
        this.rings.push({
          x,
          y,
          age: 0,
          color: HOUR_COLOUR.rewind,
          radius: 26,
        });
        break;
      }
      case 'sovereign-scythe':
        soundManager.playBossRoar();
        break;
      case 'sovereign-window': {
        const n = Number(parts[2]);
        this.burst(chest.x, chest.y, 8, GOLD, 160);
        const need = this.def(s)?.breakArrows ?? 4;
        this.floatLabel(`${n}/${need}`, chest.x, chest.y - 40, '#ffd166');
        break;
      }
      case 'sovereign-chest': {
        this.hitT = 0.6;
        this.flashT = parts[1] === 'break' ? 0.5 : 0.25;
        soundManager.playBossHit();
        this.burst(chest.x, chest.y, 18, GOLD, 240);
        this.burst(chest.x, chest.y, 8, BRASS, 160);
        break;
      }
      case 'sovereign-snap':
        if (parts[1] === 'armour' || parts[1] === 'closed') {
          this.burst(chest.x, chest.y, 5, WHITE, 100);
        }
        // Daily 89: a fresh arrow after the rewind (only the past hits him).
        if (parts[1] === 'present') {
          this.burst(chest.x, chest.y, 6, HOUR_COLOUR.rewind, 110);
          this.floatLabel('ONLY THE PAST', chest.x, chest.y - 40, '#d6b8ff');
        }
        break;
      // Daily 89: the rehearsal's thaw volley, erasures, counts and stop.
      case 'sovereign-loose': {
        const a = sim.ghosts[Number(parts[1])];
        if (a) {
          const c = this.centreOf(a);
          this.rings.push({
            ...c,
            age: 0,
            color: HOUR_COLOUR.freeze,
            radius: 30,
          });
        }
        break;
      }
      case 'sovereign-erased':
        this.burst(
          Number(parts[2]),
          Number(parts[3]),
          6,
          HOUR_COLOUR.rewind,
          90
        );
        break;
      case 'sovereign-mark':
        this.burst(chest.x, chest.y, 8, GOLD, 160);
        this.floatLabel(
          `${parts[1]}/${parts[2]}`,
          chest.x,
          chest.y - 40,
          '#ffd166'
        );
        break;
      case 'sovereign-stopped':
        soundManager.playTimeStop();
        this.flashT = 0.3;
        this.floatLabel('THE STOPPED HOUR', chest.x, chest.y - 90, '#e8c99a');
        break;
      case 'sovereign-resumed':
        soundManager.playClockTick();
        break;
      case 'sovereign-catch': {
        soundManager.playArrowStick();
        const side = Number(parts[2]) < 0 ? -1 : 1;
        const p = sovereignHand(this.level, power, side);
        this.rings.push({ ...p, age: 0, color: RED, radius: 24 });
        this.floatLabel('CAUGHT', p.x, p.y - 20, '#ff8a9a');
        break;
      }
      case 'sovereign-through':
        if (parts[1] === 'reset') {
          this.floatLabel('THROUGH!', chest.x, chest.y - 50, '#ffd166');
        }
        break;
      case 'sovereign-throw':
        soundManager.playArrowFire();
        break;
      case 'sovereign-throw-snap':
        this.burst(Number(parts[1]), Number(parts[2]), 8, RED, 140);
        break;
      case 'sovereign-anchored': {
        soundManager.playRopeSnap();
        const r = sovereignStaffRing(this.level, power);
        this.rings.push({ ...r, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('ANCHORED', r.x, r.y - 26, '#ffd166');
        break;
      }
      case 'sovereign-hex-mark': {
        soundManager.playClockTick();
        const a = sim.ghosts[Number(parts[1])];
        if (a) {
          const c = this.centreOf(a);
          this.floatLabel('LAG HEX', c.x, a.y - 12, '#d6b8ff');
        }
        break;
      }
      case 'sovereign-hex-preview':
        this.floatLabel(
          'AN ECHO HERE WOULD BE HEXED',
          sim.player.x + ACTOR_WIDTH / 2,
          sim.player.y - 12,
          '#d6b8ff'
        );
        break;
      case 'sovereign-chime':
        soundManager.playBell();
        this.chimeT = 0.4;
        this.rings.push({
          ...chest,
          age: 0,
          color: HOUR_COLOUR.stutter,
          radius: parts[1] === 'last' ? 120 : 80,
        });
        break;
      case 'sovereign-stutter': {
        const a = sim.ghosts[Number(parts[1])];
        if (a) {
          const c = this.centreOf(a);
          this.rings.push({
            ...c,
            age: 0,
            color: HOUR_COLOUR.stutter,
            radius: 22,
          });
        }
        break;
      }
      case 'sovereign-gears':
        soundManager.playDrawbridgeSlam();
        for (const x of parts[1]?.split(',') ?? []) {
          this.burst(Number(x), 596, 10, BRASS, 200);
        }
        break;
      case 'sovereign-defeated':
        soundManager.playBossDefeat();
        this.defeatT = 0;
        this.flashT = 0.8;
        this.crownTo = {
          x: sim.player.x + ACTOR_WIDTH / 2,
          y: sim.player.y - 10,
        };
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
    this.chimeT = Math.max(0, this.chimeT - dtSec);
    this.rewindT = Math.max(0, this.rewindT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    this.sprite?.setVisible(false);
    const s = sim.sovereign;
    const power = this.power;
    const def = s ? this.def(s) : null;
    if (!s || !power || !def || this.awaitingEntrance) return;
    const live = sim.status === 'running' && !s.defeated && !s.broken;
    this.drawFigure(sim, s, def, power);
    // Daily 89: the rehearsal draws its keyhole, marks and paired hours.
    if (def.remix) {
      this.drawRemix(sim, s, def, power, view, live);
    } else this.drawChest(sim, s, def, power);
    if (live && !def.remix) {
      this.drawHeart(s);
      if (def.hour === 'freeze') this.drawFreeze(sim, s, def);
      if (def.hour === 'rewind') this.drawRewind(sim, s, def);
      if (def.hour === 'haste') this.drawHaste(sim, s, def, power);
      if (def.hour === 'stutter') this.drawStutter(sim, s, def);
      if (def.gearRain) this.drawGears(s);
    }
    if (this.flashT > 0 || this.rewindT > 0) {
      const col = this.rewindT > this.flashT ? HOUR_COLOUR.rewind : WHITE;
      this.light.fillStyle(col, Math.max(this.flashT, this.rewindT) * 0.4);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRingFx(dtSec);
    this.drawSparks(dtSec);
  }

  private def(s: SovereignState): SovereignPhaseDef | null {
    return sovereignPhase(this.level, s.phase);
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  private heartPivot(): Point {
    const id = this.level.sovereign?.heart;
    const p = (this.level.pendulums ?? []).find((d) => d.id === id);
    return p ? p.pivot : { x: 960, y: 440 };
  }

  /** Which frame he shows now. */
  private pickFrame(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef
  ): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 0.8
        ? FRAME.enraged
        : this.defeatT < 2.6
          ? FRAME.collapse
          : FRAME.disintegrate;
    }
    if (this.entranceT >= 0 && this.entranceT < 1.4) {
      return this.entranceT < 0.7 ? FRAME.emerge : FRAME.rise;
    }
    const t = s.clock;
    // Daily 89: in the Stopped Hour he stands as he was.
    if (sovereignStopped(s, def, t)) return Math.max(0, this.frame);
    if (this.hitT > 0 || t < s.reelUntil) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    if (this.chimeT > 0) return FRAME.roar;
    if (def.hour === 'freeze') {
      if (sovereignFreezeWindup(def, t) !== null) return FRAME.cast;
      if (s.jam && t < s.jam.until) return FRAME.recover;
    }
    if (def.hour === 'rewind' && def.rewind && def.scythe) {
      const left = nextSovereignRewind(def.rewind, t + 1) - t;
      if (left <= def.rewind.telegraph) return FRAME.cast;
      const w = def.scythe;
      const toWave = (w.firstAt - t + w.every * 100) % w.every;
      if (toWave > 0 && toWave <= w.telegraph) return FRAME.windup;
      if (t < s.hitAt + 40) return FRAME.recover;
    }
    if (def.hour === 'haste') {
      const p = sovereignHastePhase(s, def, t);
      if (p === 'windup' || p === 'anchored') return FRAME.taunt;
      if (p === 'hasted') return FRAME.charged;
      if (p === 'overheat') return FRAME.recover;
      if (s.hexes.some((h) => !h.live)) return FRAME.taunt;
    }
    if (def.hour === 'stutter') {
      const next = sovereignNextChime(def, t);
      if (next && next.at - t <= (def.chimes?.windup ?? 36)) return FRAME.roar;
    }
    // Daily 89: a paired phase casts, hastes and vents by its own clocks.
    if (def.remix) {
      if (sovereignFreezeWindup(def, t) !== null) return FRAME.cast;
      const r = def.rewind;
      if (r && nextSovereignRewind(r, t + 1) - t <= r.telegraph) {
        return FRAME.cast;
      }
      const p = def.haste ? sovereignHastePhase(s, def, t) : 'calm';
      if (p === 'windup') return FRAME.taunt;
      if (p === 'hasted') return FRAME.charged;
      if (p === 'overheat') return FRAME.recover;
      if (s.hexes.some((h) => !h.live)) return FRAME.taunt;
    }
    void sim;
    return Math.floor(this.clock * 4) % 4;
  }

  /** His figure (or a stand-in), and the defeat's gears and crown. */
  private drawFigure(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef,
    power: SovereignPower
  ): void {
    const at = { x: this.level.boss?.x ?? 960, y: this.level.boss?.y ?? 360 };
    let alpha = 1;
    if (this.defeatT >= 0) {
      alpha = Math.max(0, 1 - Math.max(0, this.defeatT - 3.4) / 0.8);
    }
    const hour = HOUR_COLOUR[def.hour];
    if (this.sprite && this.meta) {
      this.showFrame(this.pickFrame(sim, s, def));
      this.sprite
        .setVisible(alpha > 0)
        .setPosition(at.x, at.y)
        .setAlpha(alpha);
      if (
        def.hour === 'haste' &&
        sovereignHastePhase(s, def, s.clock) === 'hasted'
      ) {
        this.sprite.setTint(0xe2f8ff);
      } else {
        this.sprite.clearTint();
      }
    } else if (alpha > 0) {
      this.drawStandIn(at, power);
    }
    // His aura in the hour's colour.
    if (this.defeatT < 0) {
      this.light.lineStyle(2, hour, 0.18 + 0.1 * Math.sin(this.clock * 3));
      this.light.strokeEllipse(
        at.x,
        at.y - power.body.h / 2,
        power.body.w + 50,
        power.body.h + 30
      );
    }
    if (this.defeatT >= 0 && this.defeatT < 2.6 && Math.random() < 0.5) {
      // Gears spill from his chest.
      const c = sovereignChest(this.level, power);
      this.burst(c.x, c.y, 2, BRASS, 160);
    }
    if (this.defeatT >= 2.6 && this.defeatT < 6.5) {
      // The halo crown floats free and settles into your hands.
      const k = Math.min(1, (this.defeatT - 2.6) / 2);
      const from = { x: at.x, y: at.y - power.body.h - 10 };
      const x = from.x + (this.crownTo.x - from.x) * k;
      const y =
        from.y + (this.crownTo.y - from.y) * k - Math.sin(k * Math.PI) * 80;
      const fade = this.defeatT < 5.5 ? 1 : 1 - (this.defeatT - 5.5);
      this.front.lineStyle(3, GOLD, Math.max(0, fade));
      this.front.beginPath();
      this.front.arc(x, y, 16, Math.PI, 0);
      this.front.strokePath();
      for (let i = 0; i < 7; i += 1) {
        const a = Math.PI + (i / 6) * Math.PI;
        this.front.lineBetween(
          x + Math.cos(a) * 16,
          y + Math.sin(a) * 16,
          x + Math.cos(a) * 26,
          y + Math.sin(a) * 26
        );
      }
    }
  }

  /** No sheet: an armoured king with a clock chest, halo and staff. */
  private drawStandIn(at: Point, power: SovereignPower): void {
    const { x, y } = at;
    const h = power.body.h;
    this.fx.fillStyle(0x1b2350, 1);
    this.fx.fillTriangle(x - 60, y, x + 60, y, x, y - h + 40);
    this.fx.fillStyle(PLATE, 1);
    this.fx.fillRoundedRect(x - 34, y - h + 40, 68, h - 70, 10);
    this.fx.fillStyle(MAROON, 1);
    this.fx.fillRect(x - 12, y - h + 120, 24, h - 140);
    this.fx.fillStyle(PLATE, 1);
    this.fx.fillCircle(x, y - h + 28, 18);
    this.fx.lineStyle(3, GOLD, 1);
    for (let i = 0; i < 7; i += 1) {
      const a = Math.PI + (i / 6) * Math.PI;
      this.fx.lineBetween(
        x + Math.cos(a) * 22,
        y - h + 26 + Math.sin(a) * 22,
        x + Math.cos(a) * 38,
        y - h + 26 + Math.sin(a) * 38
      );
    }
    this.fx.lineStyle(4, 0x221b33, 1);
    this.fx.lineBetween(x - 46, y - h + 10, x - 46, y - 4);
  }

  /** The chest clock: four hour glyphs, the hand on the active hour. */
  private drawChest(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef,
    power: SovereignPower
  ): void {
    if (this.defeatT >= 1.5) return;
    const c = sovereignChest(this.level, power);
    const open = sovereignChestOpen(sim);
    const armoured = s.clock < s.armourUntil;
    this.fx.lineStyle(2, BRASS, 0.9);
    this.fx.strokeCircle(c.x, c.y, c.r);
    HOURS.forEach((hour, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 2;
      const gx = c.x + Math.cos(a) * (c.r - 8);
      const gy = c.y + Math.sin(a) * (c.r - 8);
      const on = hour === def.hour;
      const done = HOURS.indexOf(def.hour) > k;
      this.light.fillStyle(HOUR_COLOUR[hour], on ? 0.95 : done ? 0.15 : 0.4);
      this.light.fillCircle(gx, gy, on ? 4 : 3);
    });
    // The hand: on the active hour (11:59 after his fall, then it moves).
    const k = HOURS.indexOf(def.hour);
    const a =
      this.defeatT >= 0
        ? -Math.PI / 2 + this.defeatT * 2
        : -Math.PI / 2 + (k * Math.PI) / 2;
    this.fx.lineStyle(3, GOLD, 1);
    this.fx.lineBetween(
      c.x,
      c.y,
      c.x + Math.cos(a) * (c.r - 10),
      c.y + Math.sin(a) * (c.r - 10)
    );
    if (open !== 'closed') {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
      const col = open === 'break' ? RED : GOLD;
      this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.light.strokeCircle(c.x, c.y, c.r);
      this.light.lineStyle(2, col, 0.35 * pulse + 0.2);
      this.light.strokeCircle(c.x, c.y, c.r + 7);
    } else if (armoured) {
      this.fx.lineStyle(2, WHITE, 0.7);
      this.fx.strokeCircle(c.x, c.y, c.r + 3);
    }
  }

  /**
   * Daily 89 · the rehearsal: the painted XV marks and their 45° guide
   * lines, his chest dial (this phase's hours lit) around the hairline
   * keyhole (gold open, red-gold for a Phase Break, white armoured), the
   * paired hours' own effects, his gold catch ring while hasted, and the
   * Stopped Hour's sepia, still dial and countdown.
   */
  private drawRemix(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef,
    power: SovereignPower,
    view: ViewRect,
    live: boolean
  ): void {
    const c = sovereignChest(this.level, power);
    const fight = this.level.sovereign;
    const floorY = fight?.gearRain.floorY ?? 720;
    const midY = floorY - ACTOR_HEIGHT / 2;
    // The marks: XV painted on the floor, a dashed line up to the keyhole.
    for (const x of fight?.marks ?? []) {
      this.back.fillStyle(GOLD, 0.35);
      this.back.fillRect(x - 17, floorY - 3, 34, 3);
      this.back.lineStyle(2, GOLD, 0.55);
      this.back.lineBetween(x - 9, floorY - 16, x - 3, floorY - 6);
      this.back.lineBetween(x - 3, floorY - 16, x - 9, floorY - 6);
      this.back.lineBetween(x + 1, floorY - 16, x + 5, floorY - 6);
      this.back.lineBetween(x + 9, floorY - 16, x + 5, floorY - 6);
      const dx = c.x - x;
      const dy = c.y - midY;
      const d = Math.hypot(dx, dy) || 1;
      this.back.lineStyle(1, GOLD, 0.18);
      for (let k = 30; k < d - 20; k += 18) {
        const e = Math.min(d - 20, k + 8);
        this.back.lineBetween(
          x + (dx * k) / d,
          midY + (dy * k) / d,
          x + (dx * e) / d,
          midY + (dy * e) / d
        );
      }
    }
    if (this.defeatT >= 1.5) return;
    // The dial: four hour glyphs, this phase's lit; the hand on the first.
    const ring = c.r + 22;
    const mine = HOURS.filter(
      (h) =>
        (h === 'freeze' && def.freeze) ||
        (h === 'rewind' && def.rewind) ||
        (h === 'haste' && def.haste) ||
        (h === 'stutter' && def.chimes)
    );
    const stopped = live && sovereignStopped(s, def, s.clock);
    this.fx.lineStyle(2, BRASS, 0.9);
    this.fx.strokeCircle(c.x, c.y, ring);
    HOURS.forEach((hour, k) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 2;
      const on = mine.includes(hour) && !stopped;
      this.light.fillStyle(HOUR_COLOUR[hour], on ? 0.95 : 0.2);
      this.light.fillCircle(
        c.x + Math.cos(a) * (ring - 6),
        c.y + Math.sin(a) * (ring - 6),
        on ? 4 : 3
      );
    });
    // The keyhole: a hairline crack in the clock's door.
    const open = sovereignChestOpen(sim);
    const armoured = s.clock < s.armourUntil;
    this.fx.fillStyle(0x140f22, 1);
    this.fx.fillCircle(c.x, c.y, c.r);
    this.fx.lineStyle(2, open === 'closed' ? BRASS : GOLD, 1);
    this.fx.strokeCircle(c.x, c.y, c.r);
    this.fx.lineBetween(c.x, c.y - c.r - 6, c.x, c.y + c.r + 6);
    if (open !== 'closed') {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
      this.light.lineStyle(3, open === 'break' ? RED : GOLD, 0.5 + 0.5 * pulse);
      this.light.strokeCircle(c.x, c.y, c.r + 4 + pulse * 3);
    } else if (armoured) {
      this.fx.lineStyle(2, WHITE, 0.7);
      this.fx.strokeCircle(c.x, c.y, c.r + 4);
    }
    if (!live) return;
    if (def.freeze) this.drawFreeze(sim, s, def);
    if (def.rewind || def.scythe) this.drawRewind(sim, s, def);
    if (def.haste) {
      this.drawHaste(sim, s, def, power);
      if (sovereignHastePhase(s, def, s.clock) === 'hasted' && !stopped) {
        this.light.lineStyle(2, GOLD, 0.35 + 0.15 * Math.sin(this.clock * 9));
        this.light.strokeCircle(c.x, c.y, power.catchZone);
      }
    }
    if (def.chimes) this.drawStutter(sim, s, def);
    const st = def.remix?.stopped;
    if (st && stopped && def.remix) {
      // The Stopped Hour: sepia, his figure still, the hour running out.
      this.front.fillStyle(SEPIA, 0.16);
      this.front.fillRect(view.x, view.y, view.width, view.height);
      this.sprite?.setTint(0xd8b48a);
      const left = (st.to - (s.clock % def.remix.cycle)) / (st.to - st.from);
      this.light.lineStyle(4, 0xe8c99a, 0.85);
      this.light.beginPath();
      this.light.arc(
        c.x,
        c.y,
        ring + 10,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      this.light.strokePath();
    }
  }

  /** His heartbeat: a pulse at the pivot every pass; red while jammed. */
  private drawHeart(s: SovereignState): void {
    const p = this.heartPivot();
    const jammed = s.jam !== null && s.clock < s.jam.until;
    const beat = (this.clock * 1.33) % 1;
    const col = jammed ? RED : 0xff6fae;
    this.light.fillStyle(col, jammed ? 0.7 : 0.35 * (1 - beat));
    this.light.fillCircle(p.x, p.y + 4, jammed ? 10 : 6 + beat * 6);
  }

  /** Ice rings on frozen echoes; the freeze wind-up's snowflake rings. */
  private drawFreeze(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef
  ): void {
    const ice = HOUR_COLOUR.freeze;
    const windup = sovereignFreezeWindup(def, s.clock);
    const freezing = sovereignFreezing(s, def, s.clock);
    sim.ghosts.forEach((g, i) => {
      if (!g.alive) return;
      const c = this.centreOf(g);
      if (s.frozen[i]) {
        const pinned = s.jam?.pinned === i && s.clock < s.jam.until;
        this.fx.fillStyle(ice, 0.25);
        this.fx.fillRect(g.x - 2, g.y - 2, ACTOR_WIDTH + 4, ACTOR_HEIGHT + 4);
        this.light.lineStyle(2, pinned ? RED : ice, 0.8);
        this.light.strokeCircle(c.x, c.y, 26);
      } else if (windup !== null && def.freeze) {
        const t = 1 - windup / def.freeze.windup;
        this.light.lineStyle(2, ice, 0.3 + 0.6 * t);
        this.light.strokeCircle(c.x, c.y, 40 - 14 * t);
      }
    });
    if (freezing) {
      this.back.fillStyle(ice, 0.05);
      this.back.fillRect(
        0,
        0,
        this.level.width ?? 1920,
        this.level.height ?? 810
      );
    }
  }

  /** Ghost trails to where the rewind puts arrows; the scythe waves. */
  private drawRewind(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef
  ): void {
    const col = HOUR_COLOUR.rewind;
    const r = def.rewind;
    const up = upcomingSovereignFrame(sim);
    if (r && up && up.at - sim.tick <= r.telegraph) {
      const t = 1 - (up.at - sim.tick) / r.telegraph;
      for (const sh of up.frame.world.shots ?? []) {
        this.light.lineStyle(2, col, 0.25 + 0.5 * t);
        this.light.strokeCircle(sh.x, sh.y, 10);
        const v = Math.hypot(sh.vx, sh.vy) || 1;
        this.light.lineBetween(
          sh.x - (sh.vx / v) * 30,
          sh.y - (sh.vy / v) * 30,
          sh.x,
          sh.y
        );
      }
      for (const w of up.frame.waves) {
        this.light.lineStyle(2, col, 0.25 + 0.4 * t);
        this.light.strokeRect(w.x - (w.dir > 0 ? 24 : 0), 550, 24, 50);
      }
    }
    const w = def.scythe;
    if (!w) return;
    const floorY = this.level.sovereign?.gearRain.floorY ?? 600;
    const toWave = (w.firstAt - s.clock + w.every * 100) % w.every;
    if (
      s.clock < w.firstAt + w.every * 100 &&
      toWave > 0 &&
      toWave <= w.telegraph
    ) {
      const t = 1 - toWave / w.telegraph;
      this.light.lineStyle(3, GOLD, 0.25 + 0.5 * t);
      this.light.lineBetween(20, floorY - 2, w.fromX[0], floorY - 2);
      this.light.lineBetween(w.fromX[1], floorY - 2, 1900, floorY - 2);
    }
    for (const wave of s.waves) {
      const x0 = wave.dir < 0 ? wave.x : wave.x - w.w;
      this.fx.fillStyle(GOLD, 0.85);
      this.fx.beginPath();
      this.fx.moveTo(x0 + (wave.dir < 0 ? 0 : w.w), floorY);
      this.fx.lineTo(x0 + w.w / 2, floorY - w.h);
      this.fx.lineTo(x0 + (wave.dir < 0 ? w.w : 0), floorY);
      this.fx.closePath();
      this.fx.fillPath();
      this.light.lineStyle(6, GOLD, 0.3);
      this.light.lineBetween(
        x0 + w.w / 2,
        floorY - w.h,
        x0 + w.w / 2 - wave.dir * 40,
        floorY - 6
      );
    }
  }

  /** The staff and its ring, his catch ring, held and thrown arrows, hexes. */
  private drawHaste(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef,
    power: SovereignPower
  ): void {
    const chest = sovereignChest(this.level, power);
    const phase = sovereignHastePhase(s, def, s.clock);
    // His catch ring (bright while he can catch).
    const catching = phase !== 'anchored';
    this.back.lineStyle(1.5, WHITE, catching ? 0.14 : 0.04);
    this.back.strokeCircle(chest.x, chest.y, power.catchZone);
    // The hex's reach, bright while he points (daily 89: only if he hexes).
    const pointing = s.hexes.some((h) => !h.live);
    if (def.hexAt !== undefined) {
      this.back.lineStyle(pointing ? 3 : 1.5, VIOLET, pointing ? 0.55 : 0.1);
      this.back.strokeCircle(chest.x, chest.y, power.lagHex.range);
    }
    // The planted staff and its pendulum ring.
    const offered = (sim.shackles ?? []).find((p) => p.id === SOVEREIGN_STAFF);
    if (offered) {
      const ring = sovereignStaffRing(this.level, power);
      const hand = sovereignHand(this.level, power, -1);
      this.fx.lineStyle(5, 0x221b33, 1);
      this.fx.lineBetween(hand.x, hand.y, ring.x, ring.y - 12);
      this.fx.lineStyle(3, BRASS, 1);
      this.fx.strokeCircle(ring.x, ring.y, power.staffRing.radius - 4);
      if (offered.hookable) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
        this.light.lineStyle(2, 0x38e0ff, 0.5 + 0.5 * pulse);
        this.light.strokeCircle(
          ring.x,
          ring.y,
          power.staffRing.radius + pulse * 4
        );
      }
    }
    if (phase === 'hasted') {
      this.light.lineStyle(
        3,
        HOUR_COLOUR.haste,
        0.3 + 0.15 * Math.sin(this.clock * 9)
      );
      this.light.strokeEllipse(
        chest.x,
        chest.y + 20,
        power.body.w + 40,
        power.body.h
      );
    }
    if (phase === 'overheat' && Math.random() < 0.35) {
      this.sparks.push({
        x: chest.x + (Math.random() - 0.5) * 40,
        y: chest.y - 10,
        vx: (Math.random() - 0.5) * 20,
        vy: -30 - Math.random() * 30,
        age: 0,
        life: 1 + Math.random() * 0.6,
        size: 5 + Math.random() * 5,
        color: SMOKE,
        smoke: true,
      });
    }
    // Arrows in his hands: red-hot, an aim line to where they will fly.
    for (const h of s.held) {
      const p = sovereignHand(this.level, power, h.side);
      const t = Math.min(1, (s.clock - h.at) / power.throwback.holdTicks);
      this.fx.lineStyle(3, RED, 0.9);
      this.fx.lineBetween(p.x - 12, p.y - 4, p.x + 12, p.y + 4);
      const dx = h.aim.x - p.x;
      const dy = h.aim.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      this.light.lineStyle(1.5, RED, 0.2 + 0.5 * t);
      for (let k = 0; k < d; k += 16) {
        const e = Math.min(d, k + 8);
        this.light.lineBetween(
          p.x + (dx * k) / d,
          p.y + (dy * k) / d,
          p.x + (dx * e) / d,
          p.y + (dy * e) / d
        );
      }
      this.light.lineStyle(2, RED, 0.5 + 0.4 * t);
      this.light.strokeCircle(h.aim.x, h.aim.y, 18 - 6 * t);
    }
    for (const t of s.thrown) {
      const v = Math.hypot(t.vx, t.vy) || 1;
      const ux = t.vx / v;
      const uy = t.vy / v;
      this.light.lineStyle(6, RED, 0.35);
      this.light.lineBetween(t.x - ux * 40, t.y - uy * 40, t.x, t.y);
      this.fx.lineStyle(3, 0xffb02e, 1);
      this.fx.lineBetween(t.x - ux * 18, t.y - uy * 18, t.x, t.y);
    }
    // Lag Hex clock rings on echoes.
    for (const h of s.hexes) {
      const a = sim.ghosts[h.target];
      if (!a?.alive) continue;
      const c = this.centreOf(a);
      if (!h.live) {
        const t = Math.min(1, (s.clock - h.at) / power.lagHex.telegraph);
        this.light.lineStyle(3, VIOLET, 0.5 + 0.5 * t);
        this.light.strokeCircle(c.x, c.y, 40 - 16 * t);
        continue;
      }
      const left = 1 - (s.clock - h.landAt) / power.lagHex.ticks;
      this.light.lineStyle(2, 0xd6b8ff, 0.9);
      this.light.beginPath();
      this.light.arc(
        c.x,
        c.y,
        24,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      this.light.strokePath();
    }
  }

  /** The next chime's magenta rings on echoes; the Last Hour's dial. */
  private drawStutter(
    sim: SimulationState,
    s: SovereignState,
    def: SovereignPhaseDef
  ): void {
    const col = HOUR_COLOUR.stutter;
    const next = sovereignNextChime(def, s.clock);
    const wind = def.chimes?.windup ?? 36;
    if (next && next.at - s.clock <= wind) {
      const t = 1 - (next.at - s.clock) / wind;
      for (const g of sim.ghosts) {
        if (!g.alive) continue;
        const c = this.centreOf(g);
        this.light.lineStyle(2, col, 0.3 + 0.6 * t);
        this.light.strokeCircle(c.x, c.y, 36 - 12 * t);
      }
    }
    const w = s.win;
    if (w && w.kind === 'last-hour' && s.clock < w.until) {
      const power = this.power;
      if (!power) return;
      const c = sovereignChest(this.level, power);
      const left = (w.until - s.clock) / (w.until - w.from);
      this.light.lineStyle(4, col, 0.8);
      this.light.beginPath();
      this.light.arc(
        c.x,
        c.y,
        c.r + 14,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      this.light.strokePath();
    }
  }

  /** Gear rain: rings 45 ticks ahead, gears falling in the last 15. */
  private drawGears(s: SovereignState): void {
    const fight = this.level.sovereign;
    if (!fight) return;
    const g = fight.gearRain;
    const next = sovereignNextGears(fight, s.clock);
    const left = next.at - s.clock;
    if (left > g.telegraph || left < 0) return;
    const t = 1 - left / g.telegraph;
    for (const x of next.spots) {
      this.back.fillStyle(BRASS, 0.08 + 0.15 * t);
      this.back.fillRect(x - g.half, 0, g.half * 2, g.floorY);
      this.light.lineStyle(2, GOLD, 0.4 + 0.5 * t);
      this.light.strokeEllipse(
        x,
        g.floorY - 2,
        g.half * 2 * (1.2 - 0.2 * t),
        14
      );
      if (left <= 15) {
        const y = g.floorY - 20 - left * 30;
        this.fx.fillStyle(BRASS, 1);
        this.fx.fillCircle(x, y, 14);
        this.fx.fillStyle(0x3a2a12, 1);
        this.fx.fillCircle(x, y, 5);
      }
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
      const p = this.sparks[i]!;
      p.age += dtSec;
      if (p.age >= p.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      const k = p.age / p.life;
      if (p.smoke) {
        this.front.fillStyle(p.color, 0.35 * (1 - k));
        this.front.fillCircle(p.x, p.y, p.size * (1 + k));
      } else {
        p.vy += 520 * dtSec;
        this.light.fillStyle(p.color, 0.9 * (1 - k));
        this.light.fillRect(p.x, p.y, p.size, p.size);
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
    this.sprite?.destroy();
  }
}
