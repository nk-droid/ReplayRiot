import * as Phaser from 'phaser';
import type { StutterPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import {
  CHOIR_GLYPHS,
  choirBeatAt,
  choirMasks,
  choirNextMasks,
  choirPhase,
  choirPower,
  choirVisorUp,
  type ChoirGlyph,
  type ChoirLine,
  type ChoirMaskBox,
  type ChoirPhaseDef,
  type ChoirState,
} from '../../shared/stutterChoir';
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
  /** Thread ends drift up; ice falls. */
  rise?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A stuttering echo's skip flicker (ticks left) and where it snapped from. */
type Skip = { idx: number; age: number };

const MASKS_KEY = 'stutter-choir-masks';
const MASKS_URL = 'assets/bosses/stutter-choir-masks.png';
/** The mask kit: 3 columns (Crescent, Star, Bell) × 7 rows, 128 × 160. */
const CELL_W = 128;
const CELL_H = 160;
/** Where the painted mouth sits in a kit cell (y). */
const MOUTH_Y = 116;
const ROW = {
  idle: 0,
  dim: 1,
  sing: 2,
  windup: 3,
  red: 4,
  cracked: 5,
  discord: 6,
};
/** Kit cells are drawn at half size (the art rule). */
const KIT_SCALE = 0.5;

const OUTLINE = 0x12101e;
const PIPE_LIGHT = 0x5d5680;
const PIPE_MID = 0x3b3550;
const PIPE_DARK = 0x262238;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const CYAN = 0x38e0ff;
const MAGENTA = 0xff3fb4;
const STITCH_RED = 0xff3048;
const VISOR = 0xbfe9ff;
const VISOR_EDGE = 0xe8f8ff;
const ICE = 0xd9f4ff;
const AMEN = 0xffd166;
const AMEN_CORE = 0xfff3c4;
const AMBER = 0xffb02e;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const GLYPH = 0x9fd8ff;

const GLYPH_NAME: Record<ChoirGlyph, string> = {
  crescent: 'CRESCENT',
  star: 'STAR',
  bell: 'BELL',
};

/** The hymn wall on the nave's west wall (world px). */
const HYMN = { x: 80, y: 80, w: 240, h: 240 };
/** Slack around the camera's view for shake, sway and a lagging pan. */
const CULL_PAD = 64;
/** The handbell glyph's outline, in half sizes. */
const BELL: ReadonlyArray<readonly [number, number]> = [
  [-0.25, -1],
  [0.25, -1],
  [0.6, -0.2],
  [1, 0.6],
  [-1, 0.6],
  [-0.6, -0.2],
];

/**
 * Segments for an arc of `sweep` radians at radius `r`, so the chord sits
 * within a quarter pixel of the curve. Phaser's own `arc` always lays ~100
 * points, re-triangulated every frame, whatever the size.
 */
const arcSteps = (r: number, sweep: number): number =>
  Math.max(2, Math.ceil(Math.abs(sweep) * Math.sqrt(Math.max(r, 0.5) / 2)));

/**
 * Stage 118's boss on stage: the Stutter Choir. A code-drawn organ (slate
 * pipes, brass slots, the cyan/magenta skip fringe) on the console, and
 * the three masks cut from the main sheet (`stutter-choir-masks.png`,
 * drawn at 0.5×) at their gameplay places: idle, wind-up (red stitches),
 * singing, the Chorus's red eyes, cracked when silenced, screaming on a
 * Discord. Around them: frost visors while a plate is up, the mouth rims
 * (gold: the hymn's next; red: out of order), brow glyphs, note rings,
 * the Amen's light, the Chorus aim lines and shards, the Refrain's amber
 * ring, each stuttering echo's skip flicker, the hymn wall and the plate
 * glyphs. Presentation only: `stutterChoir.ts` decides.
 *
 * Everything is redrawn each frame, so it stays cheap: rounded rects,
 * circles and arcs are laid with just enough points (`arcSteps`), and the
 * hymn wall, organ and masks are skipped while off camera (the chamber is
 * twice the screen wide, with the wall and the organ at either end).
 */
export class StutterChoirStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly wall: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly power: StutterPower | null;
  private readonly boxes: ChoirMaskBox[];
  private readonly sprites = new Map<ChoirGlyph, Phaser.GameObjects.Image>();
  private destroyed = false;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private shake = 0;
  private hitAt: Partial<Record<ChoirGlyph, number>> = {};
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private skips: Skip[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private mendShown = false;
  /** Reused points for the shapes below (`beginShape` … `fillShape`). */
  private readonly pts: Phaser.Math.Vector2[] = [];
  private ptsN = 0;
  /** This frame's visible world area (`visibleArea`). */
  private vis: ViewRect = { x: 0, y: 0, width: 0, height: 0 };
  private readonly onLoaded = (): void => this.makeSprites();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = choirPower(level);
    this.boxes = this.power ? choirMasks(level, this.power) : [];
    this.back = scene.add.graphics().setDepth(8.4);
    this.wall = scene.add.graphics().setDepth(1.2);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    if (scene.textures.exists(MASKS_KEY)) {
      this.makeSprites();
    } else {
      const load = scene.load;
      load.image(MASKS_KEY, MASKS_URL);
      load.once(Phaser.Loader.Events.COMPLETE, this.onLoaded);
      load.start();
    }
  }

  /** One image per mask; kit cells become named frames of the texture. */
  private makeSprites(): void {
    if (this.destroyed || this.sprites.size > 0) return;
    const tex = this.scene.textures.exists(MASKS_KEY)
      ? this.scene.textures.get(MASKS_KEY)
      : null;
    if (!tex) return;
    CHOIR_GLYPHS.forEach((m, col) => {
      for (let row = 0; row < 7; row += 1) {
        const name = `${m}-${row}`;
        if (!tex.has(name)) {
          tex.add(name, 0, col * CELL_W, row * CELL_H, CELL_W, CELL_H);
        }
      }
    });
    for (const box of this.boxes) {
      const img = this.scene.add
        .image(box.centre.x, box.centre.y, MASKS_KEY, `${box.mask}-0`)
        .setOrigin(0.5, MOUTH_Y / CELL_H)
        .setScale(KIT_SCALE)
        .setDepth(9);
      this.sprites.set(box.mask, img);
    }
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** The masks wake one by one under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    soundManager.playOrganChord();
  }

  /** You failed: every mask opens its mouth at once. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b, c] = ev.split(':');
    const box = (m: string | undefined): ChoirMaskBox | undefined =>
      this.boxes.find((x) => x.mask === m);
    switch (kind) {
      case 'choir-note':
      case 'choir-chord': {
        const masks = (a ?? '').split('+');
        for (const m of masks) {
          const bx = box(m);
          if (!bx) continue;
          this.rings.push({ ...bx.centre, age: 0, color: CYAN, radius: 90 });
          this.rings.push({
            ...bx.centre,
            age: -0.06,
            color: MAGENTA,
            radius: 84,
          });
        }
        this.shake = 0.18;
        soundManager.playOrganChord();
        break;
      }
      case 'choir-amen':
      case 'choir-amen-glow': {
        const bx = box('star');
        if (bx) this.floatLabel('AMEN', bx.centre.x, bx.face.y - 8, '#ffd166');
        if (kind === 'choir-amen') soundManager.playOrganChord();
        break;
      }
      case 'choir-amen-falter': {
        const bx = box('star');
        if (bx)
          this.floatLabel(
            'THE AMEN FALTERS',
            bx.centre.x,
            bx.face.y - 8,
            '#bfe9ff'
          );
        soundManager.playArrowSnap();
        break;
      }
      case 'choir-stutter': {
        const idx = Number(a);
        this.skips = this.skips.filter((s) => s.idx !== idx);
        this.skips.push({ idx, age: 0 });
        break;
      }
      case 'choir-stitch': {
        const bx = box(a);
        const [cut, need] = (c ?? '0/1').split('/').map(Number);
        if (!bx) break;
        this.burst(bx.centre.x, bx.centre.y, 8, WHITE, 140);
        if ((need ?? 1) > 1 && (cut ?? 0) === 0 && !this.mendShown) {
          this.mendShown = true;
          this.floatLabel(
            'DOUBLE-STITCHED — only an arrow and its echo cut it',
            bx.centre.x - 80,
            bx.face.y - 6,
            '#bfe9ff'
          );
        } else if ((need ?? 1) > 1) {
          this.floatLabel(
            `${cut}/${need}`,
            bx.centre.x,
            bx.face.y - 6,
            '#fff3c4'
          );
        }
        break;
      }
      case 'choir-silenced': {
        const bx = box(a);
        if (!bx) break;
        this.hitAt[bx.mask] = this.clock;
        this.burst(bx.centre.x, bx.centre.y, 22, GOLD, 220);
        this.threads(bx.centre.x, bx.centre.y + 6, 10);
        this.rings.push({ ...bx.centre, age: 0, color: GOLD, radius: 60 });
        this.floatLabel(
          `${GLYPH_NAME[bx.mask]} SILENCED`,
          bx.centre.x,
          bx.face.y - 8,
          '#ffd166'
        );
        soundManager.playBossHit();
        this.scene.cameras.main.shake(160, 0.005);
        break;
      }
      case 'choir-discord': {
        const bx = box(a);
        if (bx) {
          this.burst(bx.centre.x, bx.centre.y, 26, STITCH_RED, 260);
          this.floatLabel(
            'DISCORD — out of order',
            bx.centre.x - 60,
            bx.face.y - 8,
            '#ff3048'
          );
        }
        soundManager.playBossRoar();
        this.scene.cameras.main.shake(220, 0.007);
        break;
      }
      case 'choir-woke': {
        if (a === 'missed') {
          const bx = this.boxes[1];
          if (bx)
            this.floatLabel(
              'THE HYMN MOVED ON — the verse wakes',
              bx.centre.x - 60,
              bx.face.y - 24,
              '#ff9a8a'
            );
        }
        for (const bx of this.boxes)
          this.burst(bx.centre.x, bx.centre.y, 8, MAGENTA, 120);
        break;
      }
      case 'choir-chorus-aim':
        soundManager.playClockTick();
        break;
      case 'choir-chorus':
        soundManager.playArrowFire();
        for (const bx of this.boxes) {
          if (sim.choir?.silenced.includes(bx.mask)) continue;
          this.burst(bx.centre.x, bx.centre.y, 10, ICE, 200);
        }
        break;
      case 'choir-shard-shatter':
        this.burst(Number(a), Number(b), 10, ICE, 160);
        soundManager.playArrowSnap();
        break;
      case 'choir-shard-hit':
        soundManager.playCloneShot();
        break;
      case 'choir-refrain-ring': {
        const g = sim.ghosts[Number(a)];
        if (g)
          this.floatLabel(
            'REFRAIN',
            g.x + ACTOR_WIDTH / 2,
            g.y - 12,
            '#ffb02e'
          );
        break;
      }
      case 'choir-refrain': {
        const g = sim.ghosts[Number(a)];
        if (g) this.burst(g.x + 14, g.y + 19, 16, AMBER, 180);
        soundManager.playOrganChord();
        break;
      }
      case 'choir-snap':
        soundManager.playArrowSnap();
        if (a === 'visor') {
          const bx = box(b);
          if (bx) this.burst(bx.centre.x, bx.centre.y, 8, VISOR_EDGE, 120);
        }
        break;
      case 'choir-defeated':
        this.defeatT = 0;
        for (const bx of this.boxes) this.threads(bx.centre.x, bx.centre.y, 16);
        soundManager.playBossDefeat();
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.vis = this.visibleArea(view);
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.shake = Math.max(0, this.shake - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.wall.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.choir;
    const power = this.power;
    const def = g ? choirPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    if (this.sees(HYMN.x, HYMN.y, HYMN.w, HYMN.h)) this.drawHymnWall(g, def);
    this.drawPlateGlyphs(sim);
    this.drawOrgan(g, def, power);
    this.drawMasks(sim, g, def, power);
    const live = sim.status === 'running' && !g.defeated && !g.broken;
    if (live) {
      this.drawChorus(sim, g, power);
      this.drawRefrain(sim, g, power);
    }
    this.drawShards(g);
    this.drawSkips(sim, dtSec);
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  /**
   * The world area on screen: the scene's view (which also takes in any
   * lesson-picture capture) and the camera's own, padded.
   */
  private visibleArea(view: ViewRect): ViewRect {
    const wv = this.scene.cameras.main.worldView;
    const x0 = Math.min(view.x, wv.width > 0 ? wv.x : view.x);
    const y0 = Math.min(view.y, wv.height > 0 ? wv.y : view.y);
    const x1 = Math.max(view.x + view.width, wv.x + wv.width);
    const y1 = Math.max(view.y + view.height, wv.y + wv.height);
    return {
      x: x0 - CULL_PAD,
      y: y0 - CULL_PAD,
      width: x1 - x0 + CULL_PAD * 2,
      height: y1 - y0 + CULL_PAD * 2,
    };
  }

  private sees(x: number, y: number, w: number, h: number): boolean {
    const v = this.vis;
    return (
      x < v.x + v.width && x + w > v.x && y < v.y + v.height && y + h > v.y
    );
  }

  /** The masks are hidden until the entrance; then they wake in turn. */
  private wakeAlpha(i: number): number {
    if (this.awaitingEntrance) return 0;
    if (this.entranceT < 0) return 1;
    return Phaser.Math.Clamp((this.entranceT - 0.25 * i) / 0.35, 0, 1);
  }

  private drawOrgan(
    g: ChoirState,
    def: ChoirPhaseDef,
    power: StutterPower
  ): void {
    const feet = { x: this.level.boss?.x ?? 0, y: this.level.boss?.y ?? 0 };
    const amen = g.amen !== null;
    const jitter = this.shake > 0 ? Math.sin(this.clock * 90) * 2 : 0;
    const n = 11;
    const span = 270;
    const w = span / n;
    const pipesShown = this.sees(
      feet.x - span / 2 - 8,
      feet.y - 310,
      span + 16,
      314
    );
    for (let i = 0; i < n && pipesShown; i += 1) {
      const k = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
      const top = feet.y - 300 + k * k * 120 + (i % 2) * 12;
      const x = feet.x - span / 2 + i * w + jitter * (i % 2 ? 1 : -1);
      const fade = this.defeatT >= 0 ? Math.max(0.35, 1 - this.defeatT / 3) : 1;
      // The skip fringe: always a little out of sync.
      this.back.fillStyle(CYAN, 0.28 * fade);
      this.back.fillRect(x - 2, top - 2, w - 2, feet.y - top);
      this.back.fillStyle(MAGENTA, 0.28 * fade);
      this.back.fillRect(x + 2, top + 1, w - 2, feet.y - top);
      this.back.fillStyle(OUTLINE, 1);
      this.back.fillRect(x - 1, top - 1, w, feet.y - top + 1);
      this.back.fillStyle(
        i % 3 === 0 ? PIPE_LIGHT : i % 3 === 1 ? PIPE_MID : PIPE_DARK,
        1
      );
      this.back.fillRect(x + 1, top + 1, w - 4, feet.y - top - 2);
      this.back.fillStyle(PIPE_LIGHT, 0.55);
      this.back.fillRect(x + 2, top + 2, 3, feet.y - top - 6);
      // A brass mouth slot two-thirds down.
      const slotY = top + (feet.y - top) * 0.64;
      this.back.fillStyle(amen ? AMEN : BRASS, 1);
      this.ellipse(this.back, x + w / 2 - 1, slotY, w - 8, 14);
      this.back.fillStyle(amen ? AMEN_CORE : BRASS_LIGHT, 0.9);
      this.ellipse(this.back, x + w / 2 - 2, slotY - 2, w - 14, 6);
      if (amen) {
        this.light.fillStyle(AMEN, 0.18 + 0.1 * Math.sin(this.clock * 8 + i));
        this.light.fillRect(x + 2, top, w - 6, slotY - top);
      }
    }
    // The Amen's rays from the Star.
    const star = this.boxes.find((b) => b.mask === 'star');
    if (
      amen &&
      star &&
      this.sees(star.centre.x - 145, star.centre.y - 165, 290, 290)
    ) {
      const t = g.clock - (g.amen?.at ?? g.clock);
      const reach = Math.min(1, t / power.amen.telegraph);
      for (let r = 0; r < 12; r += 1) {
        const a = (r / 12) * Math.PI * 2 + this.clock * 0.6;
        const len = 60 + 80 * reach;
        this.light.lineStyle(3, AMEN, 0.35 * reach);
        this.light.lineBetween(
          star.centre.x,
          star.centre.y - 20,
          star.centre.x + Math.cos(a) * len,
          star.centre.y - 20 + Math.sin(a) * len
        );
      }
    }
    void def;
  }

  private maskRow(
    sim: SimulationState,
    g: ChoirState,
    def: ChoirPhaseDef,
    power: StutterPower,
    m: ChoirGlyph
  ): number {
    if (this.entranceT >= 0 && this.entranceT < 1) return ROW.dim;
    if (g.silenced.includes(m) || g.defeated) return ROW.cracked;
    if (
      g.clock - g.discordAt < power.discord.screamTicks &&
      g.discordMask === m
    ) {
      return ROW.discord;
    }
    if (this.tauntT > 0) return ROW.sing;
    if (g.notes.some((n) => n.mask === m)) return ROW.sing;
    if (g.choruses.some((c) => c.masks.includes(m))) return ROW.red;
    // Wind-up: the stitches glow red before its next note.
    for (let k = 1; k <= power.windupTicks; k += 1) {
      const b = choirBeatAt(def, power, g.clock + k);
      if (!b) continue;
      const beat = b.beat;
      const masks =
        beat === null || beat === 'chorus' || beat === 'refrain'
          ? []
          : Array.isArray(beat)
            ? beat
            : [beat];
      if (masks.includes(m)) return ROW.windup;
      break;
    }
    void sim;
    return ROW.idle;
  }

  private drawMasks(
    sim: SimulationState,
    g: ChoirState,
    def: ChoirPhaseDef,
    power: StutterPower
  ): void {
    const next = choirNextMasks(g, def);
    this.boxes.forEach((box, i) => {
      const m = box.mask;
      const alpha = this.wakeAlpha(i);
      const img = this.sprites.get(m);
      const row = this.maskRow(sim, g, def, power, m);
      const sway = Math.sin(this.clock * 1.6 + i * 2.1) * 1.5;
      const skip = this.shake > 0 ? (Math.random() - 0.5) * 3 : 0;
      if (img) {
        img.setFrame(`${m}-${row}`);
        img.setPosition(box.centre.x + sway + skip, box.centre.y);
        const dim = g.silenced.includes(m) || g.defeated ? 0.82 : 1;
        img.setAlpha(alpha * dim);
        const hit = this.hitAt[m];
        img.setTint(
          hit !== undefined && this.clock - hit < 0.15 ? 0xfff3c4 : WHITE
        );
      }
      if (alpha <= 0 || !this.seesMask(box)) return;
      if (!img) {
        this.back.fillStyle(0xecebf5, alpha);
        this.ellipse(
          this.back,
          box.centre.x,
          box.centre.y - 16,
          box.face.w,
          box.face.h
        );
      }
      // Its glyph on the brow.
      this.glyph(
        this.front,
        m,
        box.centre.x + sway,
        box.face.y + 10,
        7,
        GLYPH,
        alpha
      );
      const singing = g.notes.some((n) => n.mask === m);
      const visor = def.visors?.[m] !== undefined;
      const up = choirVisorUp(sim, def, m);
      // The frost visor over the lower face while its plate is up… down.
      if (visor && !g.silenced.includes(m) && !g.defeated && !up) {
        const vx = box.centre.x + sway;
        const vy = box.centre.y - 4;
        this.front.fillStyle(VISOR, 0.62);
        this.roundRect(
          this.front,
          vx - box.face.w / 2 + 3,
          vy - 14,
          box.face.w - 6,
          36,
          10,
          true
        );
        this.front.lineStyle(2, VISOR_EDGE, 0.95);
        this.roundRect(
          this.front,
          vx - box.face.w / 2 + 3,
          vy - 14,
          box.face.w - 6,
          36,
          10,
          false
        );
        this.glyph(this.front, m, vx, vy + 4, 6, 0x7cc6ea, 0.9);
      } else if (visor && !g.silenced.includes(m) && !g.defeated) {
        // Lifted: a thin rim of ice above the brow.
        this.front.lineStyle(2, VISOR_EDGE, 0.6);
        this.roundRect(
          this.front,
          box.centre.x - box.face.w / 2 + 5,
          box.face.y - 6,
          box.face.w - 10,
          6,
          3,
          false
        );
      }
      // The mouth rim while it sings: gold for the hymn's next line.
      if (singing && up) {
        const wanted = next.includes(m);
        const color = wanted ? GOLD : STITCH_RED;
        const pulse = 0.6 + 0.4 * Math.sin(this.clock * 14);
        this.light.lineStyle(3, color, 0.85 * pulse);
        this.roundRect(
          this.light,
          box.face.x + 6,
          box.mouth.y0,
          box.face.w - 12,
          box.mouth.y1 - box.mouth.y0,
          6,
          false
        );
      }
    });
    // The Amen's count of repeated arrows.
    if (g.amen && g.clock >= g.amen.from) {
      const star = this.boxes.find((b) => b.mask === 'star');
      const hits = g.hits.star ?? {};
      const cut = Object.values(hits).reduce((n, k) => (k >= 2 ? n + k : n), 0);
      if (star && this.seesMask(star)) {
        for (let k = 0; k < power.amen.stitches; k += 1) {
          this.front.fillStyle(k < cut ? AMEN : OUTLINE, 1);
          this.circle(
            this.front,
            star.centre.x - 21 + k * 14,
            star.face.y - 12,
            5,
            true
          );
        }
      }
    }
  }

  /** A mask's face, visor, brow glyph, mouth rim and Amen count. */
  private seesMask(box: ChoirMaskBox): boolean {
    const half = Math.max(box.face.w / 2 + 12, 40);
    const top = Math.min(box.face.y, box.centre.y - 16 - box.face.h / 2) - 24;
    const bottom = Math.max(
      box.centre.y + 30,
      box.mouth.y1 + 6,
      box.face.y + box.face.h + 6
    );
    return this.sees(box.centre.x - half, top, half * 2, bottom - top);
  }

  private drawChorus(
    sim: SimulationState,
    g: ChoirState,
    power: StutterPower
  ): void {
    for (const c of g.choruses) {
      const t = Phaser.Math.Clamp(
        (g.clock - c.aimAt) / power.chorus.telegraph,
        0,
        1
      );
      for (const box of this.boxes) {
        if (!c.masks.includes(box.mask) || g.silenced.includes(box.mask))
          continue;
        this.dashed(this.fx, box.centre, c.aim, STITCH_RED, 0.35 + 0.5 * t, 2);
        this.light.fillStyle(STITCH_RED, 0.5 + 0.4 * t);
        this.circle(this.light, box.centre.x - 9, box.face.y + 30, 3, true);
        this.circle(this.light, box.centre.x + 9, box.face.y + 30, 3, true);
      }
      this.fx.lineStyle(2, STITCH_RED, 0.8);
      this.circle(this.fx, c.aim.x, c.aim.y, 18 - 8 * t, false);
    }
    void sim;
  }

  private drawRefrain(
    sim: SimulationState,
    g: ChoirState,
    power: StutterPower
  ): void {
    const r = g.refrain;
    if (!r) return;
    const echo = sim.ghosts[r.target];
    if (!echo?.alive) return;
    const t = Phaser.Math.Clamp(
      (g.clock - r.at) / power.refrain.telegraph,
      0,
      1
    );
    const c = this.centreOf(echo);
    this.fx.lineStyle(3, AMBER, 0.5 + 0.5 * t);
    this.circle(this.fx, c.x, c.y, 34 - 14 * t, false);
    if (t > 0) {
      this.fx.lineStyle(1, AMBER, 0.6);
      this.beginShape();
      this.addArc(c.x, c.y, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * t);
      this.strokeShape(this.fx, false);
    }
  }

  private drawShards(g: ChoirState): void {
    for (const s of g.shards) {
      const a = Math.atan2(s.vy, s.vx);
      const len = 15;
      const tx = s.x + Math.cos(a) * len * 0.5;
      const ty = s.y + Math.sin(a) * len * 0.5;
      const bx = s.x - Math.cos(a) * len * 0.5;
      const by = s.y - Math.sin(a) * len * 0.5;
      const nx = -Math.sin(a) * 4;
      const ny = Math.cos(a) * 4;
      this.front.fillStyle(0x8fd0f0, 1);
      this.front.fillTriangle(tx, ty, bx + nx, by + ny, bx - nx, by - ny);
      this.front.fillStyle(WHITE, 1);
      this.front.fillTriangle(
        tx,
        ty,
        bx + nx * 0.4,
        by + ny * 0.4,
        bx - nx * 0.4,
        by - ny * 0.4
      );
      this.light.fillStyle(ICE, 0.25);
      this.light.fillCircle(s.x, s.y, 8);
    }
  }

  /** Each stuttering echo skips: cyan/magenta split bars for 10 ticks. */
  private drawSkips(sim: SimulationState, dtSec: number): void {
    for (let i = this.skips.length - 1; i >= 0; i -= 1) {
      const s = this.skips[i]!;
      s.age += dtSec;
      if (s.age > 0.2) {
        this.skips.splice(i, 1);
        continue;
      }
      const g = sim.ghosts[s.idx];
      if (!g?.alive) continue;
      const k = 1 - s.age / 0.2;
      for (let b = 0; b < 5; b += 1) {
        const y = g.y + ((b * 9 + Math.floor(this.clock * 120)) % ACTOR_HEIGHT);
        const dx = (Math.random() - 0.5) * 10;
        this.light.fillStyle(b % 2 ? CYAN : MAGENTA, 0.55 * k);
        this.light.fillRect(g.x - 6 + dx, y, ACTOR_WIDTH + 12, 3);
      }
      this.fx.lineStyle(2, CYAN, 0.7 * k);
      this.fx.strokeRect(g.x - 3, g.y - 1, ACTOR_WIDTH + 6, ACTOR_HEIGHT + 2);
      this.fx.lineStyle(2, MAGENTA, 0.7 * k);
      this.fx.strokeRect(g.x + 1, g.y + 1, ACTOR_WIDTH + 2, ACTOR_HEIGHT - 2);
    }
  }

  /** The hymn wall on the nave's west wall: three rows, this verse glowing. */
  private drawHymnWall(g: ChoirState, def: ChoirPhaseDef): void {
    const { x, y, w, h } = HYMN;
    this.wall.fillStyle(0xbfe9ff, 0.16);
    this.roundRect(this.wall, x, y, w, h, 14, true);
    this.wall.lineStyle(2, VISOR_EDGE, 0.45);
    this.roundRect(this.wall, x, y, w, h, 14, false);
    const verses = (this.level.choir ?? []).map((p) => p.verse);
    verses.forEach((verse, row) => {
      const ry = y + 46 + row * 74;
      const now = row === g.phase;
      if (now) {
        this.wall.fillStyle(GOLD, 0.16 + 0.06 * Math.sin(this.clock * 3));
        this.roundRect(this.wall, x + 10, ry - 28, w - 20, 56, 10, true);
      }
      const items = verse.flatMap((line: ChoirLine, k) =>
        (Array.isArray(line) ? line : [line]).map((m, j) => ({
          m,
          k,
          joined: Array.isArray(line) && j > 0,
        }))
      );
      const step = (w - 40) / Math.max(1, items.length);
      items.forEach((it, j) => {
        const gx = x + 20 + step * (j + 0.5);
        const done = now && it.k < g.line;
        this.glyph(
          this.wall,
          it.m,
          gx,
          ry,
          15,
          done ? GOLD : now ? WHITE : GLYPH,
          now ? 0.95 : 0.5
        );
        if (it.joined) {
          this.wall.lineStyle(2, now ? WHITE : GLYPH, 0.6);
          this.wall.lineBetween(gx - step + 16, ry, gx - 16, ry);
        }
      });
    });
    void def;
  }

  /** A glyph over each live glyph plate (the plates are the engine's). */
  private drawPlateGlyphs(sim: SimulationState): void {
    for (const sw of sim.level.switches) {
      const m = sw.label.toLowerCase().startsWith('cres')
        ? 'crescent'
        : sw.label.toLowerCase().startsWith('star')
          ? 'star'
          : sw.label.toLowerCase().startsWith('bell')
            ? 'bell'
            : null;
      if (!m) continue;
      const gx = sw.x + sw.width / 2;
      if (!this.sees(gx - 12, sw.y - 42, 24, 24)) continue;
      const on = Boolean(sim.activeSwitches[sw.id]);
      this.glyph(this.fx, m, gx, sw.y - 30, 9, on ? GOLD : GLYPH, 0.9);
    }
  }

  // ── Helpers ────────────────────────────────────────────────────────────

  /** Crescent, five-point star or handbell, centred, `r` its half size. */
  private glyph(
    gfx: Phaser.GameObjects.Graphics,
    m: ChoirGlyph,
    x: number,
    y: number,
    r: number,
    color: number,
    alpha: number
  ): void {
    gfx.fillStyle(color, alpha);
    this.beginShape();
    if (m === 'crescent') {
      this.addArc(x, y, r, Math.PI * 0.35, Math.PI * 1.65);
      this.addArc(
        x + r * 0.45,
        y - r * 0.1,
        r * 0.78,
        Math.PI * 1.55,
        Math.PI * 0.45
      );
      this.fillShape(gfx);
    } else if (m === 'star') {
      for (let k = 0; k < 10; k += 1) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 === 0 ? r : r * 0.45;
        this.addPoint(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      this.fillShape(gfx);
    } else {
      for (const [dx, dy] of BELL) this.addPoint(x + dx * r, y + dy * r);
      this.fillShape(gfx);
      this.circle(gfx, x, y + r * 0.85, r * 0.25, true);
    }
  }

  // ── Shapes with just enough points ─────────────────────────────────────

  private beginShape(): void {
    this.ptsN = 0;
  }

  private addPoint(x: number, y: number): void {
    let v = this.pts[this.ptsN];
    if (!v) {
      v = new Phaser.Math.Vector2();
      this.pts.push(v);
    }
    v.set(x, y);
    this.ptsN += 1;
  }

  /** From `a0` to `a1` (either way round), both ends included. */
  private addArc(
    x: number,
    y: number,
    r: number,
    a0: number,
    a1: number
  ): void {
    const n = arcSteps(r, a1 - a0);
    for (let k = 0; k <= n; k += 1) {
      const a = a0 + ((a1 - a0) * k) / n;
      this.addPoint(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }

  private fillShape(gfx: Phaser.GameObjects.Graphics): void {
    if (this.ptsN >= 3) gfx.fillPoints(this.pts, false, false, this.ptsN);
  }

  private strokeShape(gfx: Phaser.GameObjects.Graphics, closed: boolean): void {
    if (this.ptsN >= 2) gfx.strokePoints(this.pts, closed, closed, this.ptsN);
  }

  private circle(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    fill: boolean
  ): void {
    if (r <= 0) return;
    const n = Math.max(8, arcSteps(r, Math.PI * 2));
    this.beginShape();
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * Math.PI * 2;
      this.addPoint(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    if (fill) this.fillShape(gfx);
    else this.strokeShape(gfx, true);
  }

  /** Centred on (`x`, `y`), `w` × `h` across. */
  private ellipse(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const rx = w / 2;
    const ry = h / 2;
    const n = Math.max(8, arcSteps(Math.max(rx, ry), Math.PI * 2));
    this.beginShape();
    for (let k = 0; k < n; k += 1) {
      const a = (k / n) * Math.PI * 2;
      this.addPoint(x + Math.cos(a) * rx, y + Math.sin(a) * ry);
    }
    this.fillShape(gfx);
  }

  private roundRect(
    gfx: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fill: boolean
  ): void {
    const r = Math.min(radius, w / 2, h / 2);
    const q = Math.PI / 2;
    this.beginShape();
    this.addArc(x + w - r, y + r, r, -q, 0);
    this.addArc(x + w - r, y + h - r, r, 0, q);
    this.addArc(x + r, y + h - r, r, q, 2 * q);
    this.addArc(x + r, y + r, r, 2 * q, 3 * q);
    if (fill) this.fillShape(gfx);
    else this.strokeShape(gfx, true);
  }

  private dashed(
    gfx: Phaser.GameObjects.Graphics,
    from: Point,
    to: Point,
    color: number,
    alpha: number,
    width: number
  ): void {
    const d = Math.hypot(to.x - from.x, to.y - from.y);
    const n = Math.max(1, Math.floor(d / 14));
    gfx.lineStyle(width, color, alpha);
    for (let k = 0; k < n; k += 2) {
      const a = k / n;
      const b = Math.min(1, (k + 1) / n);
      gfx.lineBetween(
        from.x + (to.x - from.x) * a,
        from.y + (to.y - from.y) * a,
        from.x + (to.x - from.x) * b,
        from.y + (to.y - from.y) * b
      );
    }
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      if (r.age < 0) continue;
      const t = r.age / 0.6;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      // A skipping-groove ring: dashes.
      const rad = 10 + t * r.radius;
      if (!this.sees(r.x - rad - 4, r.y - rad - 4, rad * 2 + 8, rad * 2 + 8)) {
        continue;
      }
      this.fx.lineStyle(3 * (1 - t) + 1, r.color, 0.75 * (1 - t));
      for (let k = 0; k < 16; k += 2) {
        this.beginShape();
        this.addArc(
          r.x,
          r.y,
          rad,
          (k / 16) * Math.PI * 2,
          ((k + 1) / 16) * Math.PI * 2
        );
        this.strokeShape(this.fx, false);
      }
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
      if (s.rise) {
        s.vy -= 20 * dtSec;
        this.front.lineStyle(1.5, s.color, 0.9 * (1 - k));
        this.front.lineBetween(
          s.x,
          s.y,
          s.x + Math.sin(s.age * 9) * 4,
          s.y + 6
        );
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
        life: 0.45 + Math.random() * 0.45,
        size: 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? WHITE : color,
      });
    }
  }

  /** Cut stitch threads drifting up. */
  private threads(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 30,
        y,
        vx: (Math.random() - 0.5) * 30,
        vy: -30 - Math.random() * 50,
        age: 0,
        life: 1 + Math.random() * 0.8,
        size: 1,
        color: 0x111018,
        rise: true,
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
      delay: 700,
      duration: 500,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== label);
        label.destroy();
      },
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.scene.load.off(Phaser.Loader.Events.COMPLETE, this.onLoaded);
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
    this.labels = [];
    this.back.destroy();
    this.wall.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    for (const img of this.sprites.values()) img.destroy();
    this.sprites.clear();
  }
}
