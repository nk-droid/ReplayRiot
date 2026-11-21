import * as Phaser from 'phaser';
import type { CenserPower } from '../../shared/bosses';
import {
  BISHOP_CENSER,
  annulusLive,
  bishopBinds,
  bishopExposed,
  bishopFace,
  bishopFaceY,
  bishopPhase,
  bishopPower,
  bishopRimmed,
  bishopTetherLeft,
  bodyActor,
  bodyStill,
  stillestBody,
  type BishopPhaseDef,
  type BishopState,
} from '../../shared/graveboundBishop';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import {
  bossFrameMeta,
  cutBossCells,
  isRawImageQueued,
  type BossFrameMeta,
} from '../assets/AssetGenerator';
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
  /** Smoke puffs grow and drift up; sparks fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** Texture ids this stage cuts (`cutBossCells`). */
const MAIN = 'gravebound-bishop-main';
const SUPP = 'gravebound-bishop-supp';
const RAW_MAIN = 'raw-boss-gravebound-bishop';
const RAW_SUPP = 'raw-boss-gravebound-bishop-supp';
const MAIN_URL = 'assets/bosses/gravebound-bishop.jpg';
const SUPP_URL = 'assets/bosses/gravebound-bishop-supp.jpg';

/** A 4×4 sheet's 512 px cells, row-major. */
const grid = (
  rows: number
): Array<{ x: number; y: number; w: number; h: number }> =>
  Array.from({ length: rows * 4 }, (_, i) => ({
    x: (i % 4) * 512,
    y: Math.floor(i / 4) * 512,
    w: 512,
    h: 512,
  }));

/**
 * The main sheet: rows 0–2 on the 512 grid, and row 3 re-packed from its
 * own ~408 px grid (lines at x 410, 819, 1228, 1637; the fifth cell empty).
 */
const MAIN_CELLS = [
  ...grid(3),
  { x: 4, y: 1544, w: 400, h: 500 },
  { x: 418, y: 1544, w: 396, h: 500 },
  { x: 826, y: 1544, w: 396, h: 500 },
  { x: 1234, y: 1544, w: 396, h: 500 },
];

/**
 * Main frames: hanging idle ×4, emerge, rise, roar, taunt, wind-up,
 * charged, cast, recover, hit, enraged, collapse, disintegrate. Hanging
 * frames are frontal; upright ones face left.
 */
const M = {
  idle: [0, 1, 2, 3],
  emerge: 4,
  rise: 5,
  roar: 6,
  taunt: 7,
  windup: 8,
  charged: 9,
  recover: 11,
  hit: 12,
  collapse: 14,
  disintegrate: 15,
};
/**
 * Supplementary frames (an upright bishop with a crozier, facing right):
 * floating idle ×4, gliding with smoke ×4, crozier raised ×4, the swing ×4.
 */
const S = {
  idle: [0, 1, 2, 3],
  glide: [4, 5, 6, 7],
  raise: [8, 9, 10, 11],
  swing: [12, 13, 14, 15],
};

/** Hanging: a ~480 px figure drawn 236 px; upright supp: ~436 px → 216. */
const HANGING_H = 236;
const UPRIGHT_H = 216;
/** The face sits this far above the mitre tip (hanging). */
const FACE_ABOVE_TIP = 41;

const AMBER = 0xffbe0b;
const AMBER_SOFT = 0xffd27a;
const GOLD = 0xffd166;
const BRASS = 0xe3b85a;
const BRASS_MID = 0xb8893a;
const BRASS_DARK = 0x7a5520;
const COALS = 0x2a1238;
const IRON = 0x3b3f4b;
const IRON_LIGHT = 0x6f7584;
const CYAN = 0x46e3ff;
const WHITE = 0xffffff;
const STONE = 0x9a93b3;

/**
 * Stage 66's boss on stage: the ceiling rail and trolley (P1), the hanging
 * bishop (P1–P2) and the fallen one (P3), the brass censer on its chain (a
 * pendulum in P2, an orbit in P3), the amber slab glow / Sanctus ring, the
 * Loop smoke with each echo's ring, the gold face turned away from the pin
 * (white rim after a wasted pin), the blessed echo's candle, and the padlock
 * over a bound pinner. Presentation only: `graveboundBishop.ts` decides.
 */
export class GraveboundBishopStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly smoke: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly power: CenserPower | null;
  private mainMeta: BossFrameMeta | null = null;
  private suppMeta: BossFrameMeta | null = null;
  private frameKey = '';
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private slamT = -1;
  private brokenT = -1;
  private defeatT = -1;
  /** Eased figure position (P2's drag to the pin). */
  private hang = { x: 960, y: 340 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private destroyed = false;
  /** Cuts the sheets once a lazy load finishes (removed on destroy). */
  private readonly onLoaded = (): void => this.cutSheets();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = bishopPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.smoke = scene.add.graphics().setDepth(14.5);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add.image(0, 0, '__DEFAULT').setDepth(9).setAlpha(0);
    this.loadSheets();
  }

  /** Cuts both sheets (loading either one Boot didn't load). */
  private loadSheets(): void {
    this.cutSheets();
    if (this.mainMeta && this.suppMeta) return;
    const load = this.scene.load;
    let needStart = false;
    if (!this.scene.textures.exists(RAW_MAIN) && !isRawImageQueued(RAW_MAIN)) {
      load.image(RAW_MAIN, MAIN_URL);
      needStart = true;
    }
    if (!this.scene.textures.exists(RAW_SUPP) && !isRawImageQueued(RAW_SUPP)) {
      load.image(RAW_SUPP, SUPP_URL);
      needStart = true;
    }
    load.once(Phaser.Loader.Events.COMPLETE, this.onLoaded);
    if (needStart) load.start();
  }

  private cutSheets(): void {
    if (this.destroyed) return;
    if (cutBossCells(this.scene, RAW_MAIN, MAIN, MAIN_CELLS)) {
      this.mainMeta = bossFrameMeta[MAIN] ?? null;
    }
    if (cutBossCells(this.scene, RAW_SUPP, SUPP, grid(4))) {
      this.suppMeta = bossFrameMeta[SUPP] ?? null;
    }
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** He drops out of the vault's vortex (P1–P2) or rises upright (P3). */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: he taunts. */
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
    const g = sim.bishop;
    const def = g ? bishopPhase(this.level, g.phase) : null;
    if (!g || !def) return;
    const face = bishopFace(g, def);
    switch (kind) {
      case 'bishop-telegraph':
      case 'bishop-sanctus':
        soundManager.playClockTick();
        this.floatLabel(
          c === 'swipe'
            ? 'SWIPE · NOBODY IS STILL'
            : kind === 'bishop-sanctus'
              ? 'SANCTUS'
              : 'LOW MASS',
          Number(b ?? g.aimX),
          def.floorY - 120,
          '#ffbe0b'
        );
        break;
      case 'bishop-slam': {
        const x = Number(a ?? g.aimX);
        this.slamT = 0;
        soundManager.playCrumbleFall();
        this.scene.cameras.main.shake(200, 0.006);
        this.rings.push({
          x,
          y: def.floorY - 4,
          age: 0,
          color: AMBER,
          radius: 110,
        });
        this.burst(x, def.floorY - 10, 16, AMBER, 220);
        break;
      }
      case 'bishop-rest':
        this.puffs(g.aimX, def.floorY - 30, 8);
        break;
      case 'bishop-apex':
        this.puffs(g.censer.x, g.censer.y + 20, 10);
        break;
      case 'bishop-pinned':
        soundManager.playSwitchOn();
        this.rings.push({ ...g.censer, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('PINNED', g.censer.x, g.censer.y - 28, '#e3b85a');
        break;
      case 'bishop-ripped':
      case 'bishop-tore':
        soundManager.playRopeSnap();
        this.burst(g.censer.x, g.censer.y, 10, BRASS, 160);
        if (kind === 'bishop-ripped') {
          this.floatLabel('TORN FREE', g.censer.x, g.censer.y - 30, '#ff9a5a');
        }
        break;
      case 'bishop-stirred': {
        const body = bodyActor(sim, Number(a));
        if (body) {
          this.floatLabel(
            'IT STIRRED · HE HAULS UP',
            body.x + ACTOR_WIDTH / 2,
            body.y - 14,
            '#ffd27a'
          );
        }
        break;
      }
      case 'bishop-loop': {
        const echo = sim.ghosts[Number(a)];
        if (echo) {
          this.floatLabel(
            'LOOPED',
            echo.x + ACTOR_WIDTH / 2,
            echo.y - 14,
            '#ffbe0b'
          );
        }
        break;
      }
      case 'bishop-snap': {
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          shut: 'NOT PINNED · HIS FACE IS SHUT',
          rim: 'WHITE RIM',
          bound: 'YOUR CHAIN HOLDS HIM · A FREE HAND MUST SHOOT',
          mitre: 'HIS FACE IS TURNED AWAY · SHOOT FROM THE FAR SIDE',
          stirred: 'HIS BLESSED ONE STIRRED',
          robes: 'ONLY A STUN ARROW',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, face.x, face.y - 36, '#ffffff');
        this.rings.push({
          x: face.x,
          y: face.y,
          age: 0,
          color: WHITE,
          radius: 30,
        });
        break;
      }
      case 'bishop-hit':
        this.hitT = 0.5;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(260, 0.007);
        this.rings.push({
          x: face.x,
          y: face.y,
          age: 0,
          color: GOLD,
          radius: 120,
        });
        this.burst(face.x, face.y, 18, GOLD, 240);
        break;
      case 'bishop-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(520, 0.01);
        this.scene.cameras.main.flash(260, 255, 255, 255);
        this.puffs(g.censer.x, g.censer.y, 14);
        this.floatLabel(
          'The Gravebound Bishop — laid to rest.',
          face.x,
          face.y - 130,
          '#ffd166'
        );
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.slamT >= 0) this.slamT += dtSec;
    this.back.clear();
    this.smoke.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.bishop;
    const power = this.power;
    const def = g ? bishopPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const live = sim.status === 'running' && !g.defeated && !g.broken;

    this.drawNave(g, def);
    this.drawTelegraph(g, def, power);
    this.drawSmoke(g, def);
    this.drawBishop(g, def, dtSec);
    if (!g.defeated) this.drawCenser(sim, g, def, power);
    if (live) {
      this.drawFace(sim, g, def);
      if (def.mode !== 'pendulum') this.drawBlessed(sim, g, power);
      this.drawExposure(sim, g, power);
      this.drawBound(sim);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xffe2c4, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  // ── The nave ───────────────────────────────────────────────────────────

  /** Slab inlays, rosettes, the ceiling rail (P1) and the pendulum arc (P2). */
  private drawNave(g: BishopState, def: BishopPhaseDef): void {
    const gfx = this.back;
    const floor = def.floorY;
    // Censing slabs (engraved inlays) and the P3 rosettes.
    for (const x of [560, 1360]) {
      const lit =
        (g.mode === 'telegraph' || g.mode === 'rest') &&
        Math.abs(g.aimX - x) < 2;
      gfx.fillStyle(lit ? AMBER : STONE, lit ? 0.45 : 0.22);
      gfx.fillRect(x - 60, floor - 3, 120, 6);
      gfx.lineStyle(1.5, lit ? AMBER_SOFT : STONE, lit ? 0.9 : 0.4);
      gfx.strokeRect(x - 60, floor - 3, 120, 6);
    }
    for (const x of [800, 1120]) {
      gfx.lineStyle(1.5, BRASS_MID, def.mode === 'walker' ? 0.7 : 0.3);
      gfx.strokeEllipse(x, floor - 1, 30, 8);
      gfx.lineBetween(x - 15, floor - 1, x + 15, floor - 1);
    }
    if (def.mode === 'low-mass') {
      // The ceiling rail and the trolley he hangs from.
      gfx.lineStyle(6, IRON, 1);
      gfx.lineBetween(def.rail.x0, def.rail.y, def.rail.x1, def.rail.y);
      gfx.lineStyle(2, IRON_LIGHT, 0.8);
      gfx.lineBetween(def.rail.x0, def.rail.y - 3, def.rail.x1, def.rail.y - 3);
      if (!g.broken && !g.defeated) {
        gfx.fillStyle(IRON, 1);
        gfx.fillRoundedRect(g.x - 26, def.rail.y - 8, 52, 18, 4);
        gfx.fillStyle(IRON_LIGHT, 1);
        for (const dx of [-16, 16]) gfx.fillCircle(g.x + dx, def.rail.y - 6, 5);
      }
    }
    if (def.mode === 'pendulum' && !g.broken) {
      // The arc traced faintly on the back wall.
      const amp = (def.amplitudeDeg * Math.PI) / 180;
      gfx.lineStyle(2, AMBER, 0.18);
      gfx.beginPath();
      gfx.arc(
        def.pivot.x,
        def.pivot.y,
        def.length + 20,
        Math.PI / 2 - amp,
        Math.PI / 2 + amp,
        false
      );
      gfx.strokePath();
      // The lethal stretch of floor.
      gfx.fillStyle(AMBER, 0.08);
      gfx.fillRect(836, floor - 6, 248, 6);
    }
    if (def.mode === 'walker' && g.mode === 'walk') {
      // The orbit's ring on the floor.
      gfx.lineStyle(1.5, AMBER, 0.35);
      gfx.strokeEllipse(g.x, floor - 2, def.orbit.radius * 2 + 44, 22);
    }
  }

  /** The amber ring where the censer will land, filling over the telegraph. */
  private drawTelegraph(
    g: BishopState,
    def: BishopPhaseDef,
    power: CenserPower
  ): void {
    if (g.mode !== 'telegraph' || g.broken || g.defeated) return;
    const k = Math.min(1, (g.clock - g.modeAt) / power.telegraph);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 14);
    const r = power.slamKillRadius;
    const y = def.floorY - 2;
    this.back.fillStyle(AMBER, 0.12 + 0.18 * k);
    this.back.fillEllipse(g.aimX, y, r * 2, 18);
    this.front.lineStyle(3, AMBER, 0.55 + 0.4 * pulse);
    this.front.strokeEllipse(g.aimX, y, r * 2 * k, 18 * k);
    this.front.lineStyle(2, AMBER_SOFT, 0.8);
    this.front.strokeEllipse(g.aimX, y, r * 2, 18);
  }

  // ── Loop smoke ─────────────────────────────────────────────────────────

  private drawSmoke(g: BishopState, def: BishopPhaseDef): void {
    const s = this.smoke;
    for (const z of g.smoke) {
      const age = g.clock - z.from;
      if (age < 0) {
        // Pouring: a thin column before the cloud catches anything.
        s.fillStyle(AMBER, 0.08);
        s.fillCircle(z.x, z.y, z.r * 0.4);
        continue;
      }
      const left = z.until - g.clock;
      const fade = Math.min(1, age / 15, left / 30);
      this.cloud(z.x, z.y, z.r, fade, z.from);
    }
    if (def.mode === 'walker' && annulusLive(g, def)) {
      const fade =
        g.mode === 'walk'
          ? 1
          : Math.max(0, 1 - (g.clock - g.orbitStopAt) / def.annulus.fadeTicks);
      const y = def.floorY - def.annulus.h / 2;
      for (const side of [-1, 1]) {
        const cx = g.x + (side * (def.annulus.inner + def.annulus.outer)) / 2;
        const w = def.annulus.outer - def.annulus.inner;
        s.fillStyle(AMBER, 0.16 * fade);
        s.fillRoundedRect(
          cx - w / 2,
          y - def.annulus.h / 2,
          w,
          def.annulus.h,
          18
        );
        for (let i = 0; i < 4; i += 1) {
          const ox = Math.sin(this.clock * 2 + i * 1.7 + side) * (w / 2 - 10);
          s.fillStyle(AMBER_SOFT, 0.18 * fade);
          s.fillCircle(cx + ox, y + Math.cos(this.clock * 3 + i) * 10, 14);
        }
      }
    }
  }

  /** An amber cloud: lobes, crackling specks and a faint loop glyph. */
  private cloud(
    x: number,
    y: number,
    r: number,
    k: number,
    seed: number
  ): void {
    const s = this.smoke;
    s.fillStyle(AMBER, 0.12 * k);
    s.fillCircle(x, y, r);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + this.clock * 0.4 + seed;
      const d = r * (0.45 + 0.15 * Math.sin(this.clock * 1.3 + i));
      s.fillStyle(i % 2 ? AMBER_SOFT : AMBER, 0.14 * k);
      s.fillCircle(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, r * 0.38);
    }
    s.lineStyle(2, AMBER, 0.45 * k);
    s.strokeCircle(x, y, r);
    // The Loop glyph: a vinyl ring turning.
    s.lineStyle(2, AMBER_SOFT, 0.5 * k);
    s.beginPath();
    s.arc(x, y, 12, this.clock * 3, this.clock * 3 + Math.PI * 1.6, false);
    s.strokePath();
    for (let i = 0; i < 5; i += 1) {
      const a = this.clock * 7 + i * 2.3 + seed;
      this.light.fillStyle(WHITE, 0.5 * k);
      this.light.fillRect(
        x + Math.cos(a) * r * 0.7,
        y + Math.sin(a * 1.3) * r * 0.5,
        2,
        2
      );
    }
  }

  // ── The Bishop ─────────────────────────────────────────────────────────

  private drawBishop(g: BishopState, def: BishopPhaseDef, dtSec: number): void {
    const hidden = this.awaitingEntrance;
    const hanging = def.mode !== 'walker';
    const meta = this.mainMeta;
    if (!meta) {
      this.sprite.setAlpha(0);
      if (!hidden) this.drawPlaceholder(g, def);
      return;
    }
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.5)
        : g.pinned
          ? Math.sin(this.clock * 55) * 2
          : 0;
    if (hanging) {
      // P1: his face height comes from the engine; P2: the eased pin drag.
      const face = bishopFace(g, def);
      const target = {
        x: def.mode === 'pendulum' ? face.x : g.x,
        y: def.mode === 'pendulum' ? face.y : bishopFaceY(g, def),
      };
      const k = Math.min(1, dtSec * (def.mode === 'pendulum' ? 6 : 30));
      this.hang.x += (target.x - this.hang.x) * k;
      this.hang.y += (target.y - this.hang.y) * k;
      const frame = this.pickHanging(g, def);
      this.show(MAIN, frame);
      const scale = HANGING_H / Math.max(1, meta.figureHeight);
      const tilt =
        def.mode === 'low-mass' && g.mode === 'glide'
          ? Phaser.Math.Clamp((g.aimX - g.x) / 400, -1, 1) * 0.1
          : g.pinned
            ? (g.pinSide < 0 ? -1 : 1) * 0.12
            : 0;
      this.sprite
        .setOrigin(0.5, meta.baseline / meta.height)
        .setScale(scale)
        .setFlipX(false)
        .setRotation(tilt)
        .setPosition(this.hang.x + shake, this.hang.y + FACE_ABOVE_TIP);
      this.drawHangChains(g, def, scale, meta);
    } else {
      const { key, frame, faceLeftArt } = this.pickUpright(g);
      const m = key === SUPP ? this.suppMeta : meta;
      if (!m) return;
      this.show(key, frame);
      const scale =
        key === SUPP
          ? UPRIGHT_H / Math.max(1, m.figureHeight)
          : HANGING_H / Math.max(1, meta.figureHeight);
      // Supplementary art faces right, the main upright frames face left.
      // Pinned, he looks away from the pin; otherwise toward his target.
      const looks = g.pinned ? bishopFace(g, def).looks : g.dir;
      const flip = faceLeftArt ? looks > 0 : looks < 0;
      const melt = this.defeatT >= 0 ? Math.min(40, this.defeatT * 24) : 0;
      this.sprite
        .setOrigin(0.5, m.baseline / m.height)
        .setScale(scale)
        .setFlipX(flip)
        .setRotation(0)
        .setPosition(g.x + shake, def.floorY + melt);
    }
    let alpha = 1;
    if (hidden) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.4);
    else if (this.defeatT >= 1.6)
      alpha = Math.max(0, 1 - (this.defeatT - 1.6) / 1.4);
    else if (g.broken && this.brokenT >= 0)
      alpha = Math.max(0.3, 1 - this.brokenT);
    this.sprite.setAlpha(alpha);
    const tint =
      this.hitT > 0 ? 0xfff2c0 : g.mode === 'telegraph' ? 0xffe0a0 : 0xffffff;
    this.sprite.setTint(tint);
  }

  private show(key: string, frame: number): void {
    const tex = `boss-${key}-f${frame}`;
    if (tex === this.frameKey || !this.scene.textures.exists(tex)) return;
    this.frameKey = tex;
    this.sprite.setTexture(tex);
  }

  private pickHanging(g: BishopState, def: BishopPhaseDef): number {
    const t = this.clock;
    if (this.entranceT >= 0) {
      if (this.entranceT < 0.7) return M.emerge;
      this.entranceT = -1;
    }
    if (this.hitT > 0 || this.brokenT >= 0) return M.windup;
    if (g.mode === 'telegraph' || this.tauntT > 0) return M.windup;
    void def;
    return M.idle[Math.floor(t * 4) % M.idle.length] ?? 0;
  }

  private pickUpright(g: BishopState): {
    key: string;
    frame: number;
    faceLeftArt: boolean;
  } {
    const main = (frame: number) => ({ key: MAIN, frame, faceLeftArt: true });
    const supp = (frame: number) =>
      this.suppMeta ? { key: SUPP, frame, faceLeftArt: false } : main(M.taunt);
    const t = this.clock;
    if (this.defeatT >= 0) {
      if (this.defeatT < 0.5) return main(M.hit);
      return main(this.defeatT < 1.5 ? M.collapse : M.disintegrate);
    }
    if (this.entranceT >= 0) {
      if (this.entranceT < 0.7) return main(M.rise);
      if (this.entranceT < 1.3) return main(M.roar);
      this.entranceT = -1;
    }
    if (this.hitT > 0) return main(M.hit);
    if (g.mode === 'opening') return main(g.clock < 15 ? M.rise : M.roar);
    if (g.pinned) return main(M.recover);
    if (g.mode === 'telegraph') {
      return supp(
        S.raise[Math.min(3, Math.floor((g.clock - g.modeAt) / 15))] ?? 8
      );
    }
    if (g.mode === 'rest') return supp(S.swing[3] ?? 15);
    if (g.mode === 'haul')
      return supp(S.swing[(Math.floor(t * 8) % 2) + 1] ?? 13);
    if (this.tauntT > 0) return main(M.taunt);
    if (g.mode === 'walk') return supp(S.glide[Math.floor(t * 6) % 4] ?? 4);
    return supp(S.idle[Math.floor(t * 4) % 4] ?? 0);
  }

  /** Chains from the vault (or trolley) to his boots, swaying. */
  private drawHangChains(
    g: BishopState,
    def: BishopPhaseDef,
    scale: number,
    meta: BossFrameMeta
  ): void {
    const tipY = this.hang.y + FACE_ABOVE_TIP;
    const bootY = tipY - meta.figureHeight * scale + 6;
    const top = def.mode === 'low-mass' ? def.rail.y + 8 : 0;
    if (g.defeated || bootY <= top) return;
    for (const dx of [-14, 14]) {
      this.links(this.hang.x + dx * 0.6, top, this.hang.x + dx, bootY);
    }
  }

  /** Iron links along a line. */
  private links(x0: number, y0: number, x1: number, y1: number): void {
    const len = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    const n = Math.floor(len / 9);
    this.fx.lineStyle(2, IRON, 0.95);
    this.fx.lineBetween(x0, y0, x1, y1);
    for (let i = 0; i < n; i += 2) {
      const t = i / n;
      this.fx.fillStyle(IRON_LIGHT, 0.9);
      this.fx.fillEllipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 4, 7);
    }
  }

  /** Without his sheets: a dark robe and a skull (only while loading). */
  private drawPlaceholder(g: BishopState, def: BishopPhaseDef): void {
    const face = bishopFace(g, def);
    const gfx = this.back;
    gfx.fillStyle(0x1d1a2b, 0.95);
    if (def.mode === 'walker') {
      gfx.fillTriangle(
        face.x - 50,
        def.floorY,
        face.x + 50,
        def.floorY,
        face.x,
        face.y - 10
      );
    } else {
      gfx.fillTriangle(
        face.x - 50,
        face.y - 200,
        face.x + 50,
        face.y - 200,
        face.x,
        face.y + 10
      );
    }
    gfx.fillStyle(0x8b90a6, 1);
    gfx.fillCircle(face.x, face.y, 16);
  }

  // ── The censer ─────────────────────────────────────────────────────────

  private drawCenser(
    sim: SimulationState,
    g: BishopState,
    def: BishopPhaseDef,
    power: CenserPower
  ): void {
    const ring = g.censer;
    // Its chain: from his hand (the pivot in P2) to the ring.
    const hand = this.handPoint(g, def);
    if (hand) this.links(hand.x, hand.y, ring.x, ring.y);
    // Any player chain on the ring is drawn by the ChainRenderer.
    const w = power.censer.halfW;
    const h = power.censer.ringUp;
    const x = ring.x;
    const y = ring.y;
    const f = this.fx;
    // Three short chains to the lid, the domed lid, the bowl and the base.
    f.lineStyle(1.5, BRASS_DARK, 1);
    f.lineBetween(x, y + 4, x - w * 0.6, y + 14);
    f.lineBetween(x, y + 4, x, y + 12);
    f.lineBetween(x, y + 4, x + w * 0.6, y + 14);
    f.fillStyle(BRASS_MID, 1);
    f.fillEllipse(x, y + 18, w * 1.5, 16);
    f.fillStyle(BRASS, 1);
    f.fillRoundedRect(x - w * 0.85, y + 18, w * 1.7, h * 0.45, 6);
    f.fillStyle(BRASS_DARK, 1);
    f.fillRect(x - w * 0.55, y + 18 + h * 0.45, w * 1.1, 4);
    f.fillStyle(BRASS_MID, 1);
    f.fillRoundedRect(x - w * 0.5, y + h - 6, w, 6, 2);
    // Star holes glowing amber (hot coals inside).
    const glow = 0.6 + 0.4 * Math.sin(this.clock * 6 + x);
    for (const dx of [-8, 0, 8]) {
      f.fillStyle(COALS, 1);
      f.fillCircle(x + dx, y + 26, 2.4);
      this.light.fillStyle(AMBER, 0.6 * glow);
      this.light.fillCircle(x + dx, y + 26, 2.2);
    }
    // The brass ring on top: cyan while it takes a hook.
    f.lineStyle(3.5, BRASS, 1);
    f.strokeCircle(x, y, 7);
    const hookable = Boolean(
      sim.shackles?.find((s) => s.id === BISHOP_CENSER)?.hookable
    );
    if (hookable) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 12);
      this.light.lineStyle(3, CYAN, 0.5 + 0.4 * pulse);
      this.light.strokeCircle(x, y, 12 + 3 * pulse);
    }
    if (g.pinned) {
      // The tether's clock round the ring.
      const frac = bishopTetherLeft(g, def) / Math.max(1, def.tetherTicks);
      f.lineStyle(3, 0xff9a5a, 0.9);
      f.beginPath();
      f.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
      f.strokePath();
    }
    // A wisp of smoke rising from it.
    if (Math.random() < 0.15) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y + 10,
        vx: (Math.random() - 0.5) * 20,
        vy: -30 - Math.random() * 30,
        age: 0,
        life: 0.9,
        size: 4 + Math.random() * 3,
        color: AMBER_SOFT,
        puff: true,
      });
    }
  }

  /** Where his censer chain leaves his hand (none while it rests). */
  private handPoint(
    g: BishopState,
    def: BishopPhaseDef
  ): { x: number; y: number } | null {
    if (def.mode === 'pendulum') {
      return g.pinned ? { x: this.hang.x + 18, y: this.hang.y - 6 } : def.pivot;
    }
    if (def.mode === 'walker') {
      if (g.mode === 'rest')
        return { x: g.x + g.dir * 30, y: def.floorY - 120 };
      return { x: g.x + g.dir * 34, y: def.floorY - 110 };
    }
    return { x: this.hang.x + 24, y: this.hang.y - 8 };
  }

  // ── The face, his blessed echo, exposure rings, bound pinners ──────────

  private drawFace(
    sim: SimulationState,
    g: BishopState,
    def: BishopPhaseDef
  ): void {
    const face = bishopFace(g, def);
    const r = this.power?.faceRadius ?? 24;
    if (bishopRimmed(g)) {
      this.front.lineStyle(3, WHITE, 0.85);
      this.front.strokeCircle(face.x, face.y, r);
      return;
    }
    if (!g.pinned) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
    if (!bishopExposed(sim)) {
      this.front.lineStyle(2, GOLD, 0.35);
      this.front.strokeCircle(face.x, face.y, r);
      return;
    }
    this.light.fillStyle(GOLD, 0.2 + 0.12 * pulse);
    this.light.fillCircle(face.x, face.y, r + 6);
    this.front.lineStyle(3, GOLD, 0.75 + 0.25 * pulse);
    this.front.strokeCircle(face.x, face.y, r);
    // A gold chevron on the side the face looks: shoot from there.
    const side = face.looks;
    const ax = face.x + side * (r + 14);
    this.front.fillStyle(GOLD, 0.9);
    this.front.fillTriangle(
      ax,
      face.y,
      ax + side * 12,
      face.y - 8,
      ax + side * 12,
      face.y + 8
    );
  }

  /**
   * A small amber candle over the body he blesses (an echo or you), its
   * stillness filling: the one he'll cense if nothing changes.
   */
  private drawBlessed(
    sim: SimulationState,
    g: BishopState,
    power: CenserPower
  ): void {
    const locked =
      !g.swipe &&
      g.target !== -2 &&
      (g.mode === 'telegraph' || g.mode === 'rest');
    const idx = locked ? g.target : stillestBody(sim, g, 1);
    const body = idx === -2 ? undefined : bodyActor(sim, idx);
    if (!body?.alive || bodyStill(g, idx) <= 0) return;
    const x = body.x + ACTOR_WIDTH / 2;
    const y = body.y - 22;
    const frac = Math.min(1, bodyStill(g, idx) / power.stillThreshold);
    const flicker = 0.8 + 0.2 * Math.sin(this.clock * 13);
    this.front.fillStyle(0xdfe3f2, 0.95);
    this.front.fillRect(x - 2.5, y - 2, 5, 9);
    this.light.fillStyle(AMBER, 0.85 * flicker * frac + 0.15);
    this.light.fillCircle(x, y - 5, 3.5);
    this.front.lineStyle(2, AMBER, 0.85);
    this.front.beginPath();
    this.front.arc(
      x,
      y + 2,
      9,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * frac,
      false
    );
    this.front.strokePath();
  }

  /** Each echo's smoke ring (Loop at full), and your dashed preview ring. */
  private drawExposure(
    sim: SimulationState,
    g: BishopState,
    power: CenserPower
  ): void {
    const ring = (a: ActorState, frac: number, dashed: boolean): void => {
      const cx = a.x + ACTOR_WIDTH / 2;
      const cy = a.y + ACTOR_HEIGHT / 2;
      this.front.lineStyle(3, 0x161126, 0.5);
      this.front.strokeCircle(cx, cy, 25);
      const end = -Math.PI / 2 + Math.PI * 2 * frac;
      const steps = dashed ? 12 : 1;
      for (let i = 0; i < steps; i += 1) {
        const a0 = -Math.PI / 2 + ((end + Math.PI / 2) * i) / steps;
        const a1 =
          -Math.PI / 2 +
          ((end + Math.PI / 2) * (i + (dashed ? 0.55 : 1))) / steps;
        this.front.lineStyle(3, AMBER, dashed ? 0.6 : 0.95);
        this.front.beginPath();
        this.front.arc(cx, cy, 25, a0, a1, false);
        this.front.strokePath();
      }
    };
    sim.ghosts.forEach((gh, i) => {
      const e = g.exposure[i] ?? 0;
      if (gh.alive && gh.strain === 'none' && e > 0) {
        ring(gh, Math.min(1, e / power.loopExposureTicks), false);
      }
    });
    if (sim.player.alive && g.runnerExposure > 0) {
      ring(
        sim.player,
        Math.min(1, g.runnerExposure / power.loopExposureTicks),
        true
      );
    }
  }

  /** A brass padlock over anyone whose chain holds the censer (bound phases). */
  private drawBound(sim: SimulationState): void {
    const g = sim.bishop;
    const def = g ? bishopPhase(this.level, g.phase) : null;
    if (!def?.bound) return;
    const mark = (a: ActorState, owner: number): void => {
      if (!a.alive || !bishopBinds(sim, owner)) return;
      const x = a.x + ACTOR_WIDTH / 2;
      const y = a.y - 18;
      this.front.lineStyle(2, BRASS, 0.9);
      this.front.strokeCircle(x, y - 4, 4);
      this.front.fillStyle(BRASS, 0.9);
      this.front.fillRect(x - 5, y - 2, 10, 7);
    };
    mark(sim.player, -1);
    sim.ghosts.forEach((gh, i) => mark(gh, i));
  }

  // ── Effects ────────────────────────────────────────────────────────────

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.7;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      this.front.lineStyle(5 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      this.front.strokeCircle(r.x, r.y, 14 + t * r.radius);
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
        s.vy *= 0.97;
        this.smoke.fillStyle(s.color, 0.5 * (1 - k));
        this.smoke.fillCircle(s.x, s.y, s.size * (1 + k));
      } else {
        s.vy += 420 * dtSec;
        this.light.fillStyle(s.color, 0.9 * (1 - k));
        this.light.fillRect(s.x, s.y, s.size, s.size);
      }
    }
    if (this.sparks.length > 220)
      this.sparks.splice(0, this.sparks.length - 220);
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

  /** Amber smoke billowing out (a slam's rest, an apex puff). */
  private puffs(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 30,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 80,
        vy: -20 - Math.random() * 40,
        age: 0,
        life: 1 + Math.random() * 0.8,
        size: 8 + Math.random() * 8,
        color: i % 2 ? AMBER : AMBER_SOFT,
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
      delay: 650,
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
    this.smoke.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite.destroy();
  }
}
