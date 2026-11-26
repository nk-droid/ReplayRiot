import * as Phaser from 'phaser';
import type { FeralBeamPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  shepherdAntlerRings,
  shepherdBeamBand,
  shepherdDark,
  shepherdFinisherPoint,
  shepherdLantern,
  shepherdPhase,
  shepherdPower,
  type ShepherdPhaseDef,
  type ShepherdState,
} from '../../shared/lanternShepherd';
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
  /** Smoke and ash drift up; sparks fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'lantern-shepherd';
/**
 * Cells of his cleaned main sheet (standard order, facing right): idle
 * (0–3, the lantern's glow pulsing), rise (5: crouched, one eye glowing in
 * the hood: the Darkness search), roar (6: relighting), taunt (7: the
 * lantern held out, a beam swing), wind-up (8: the Herd Call), charged (9:
 * the Kindle, the lantern raised), cast (10: rainbow ribbons, a beam
 * flare), recover (11: lantern dark, eye shut: Bound), hit (12), enraged
 * (13: antlers on fire, P3), collapse (14), disintegrate (15). Cell 4 (the
 * emerge, painted on black) is blank.
 */
const FRAME = {
  idle: [0, 1, 2, 3],
  search: 5,
  roar: 6,
  swing: 7,
  herd: 8,
  kindle: 9,
  flare: 10,
  bound: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  ash: 15,
};
const DEFEAT_SEC = 3.4;

const MAGENTA = 0xff3fb4;
const CREAM = 0xffe9c8;
const RIBBONS = [0xffd84a, 0x38e0ff, 0xff6fcf];
const CRIMSON = 0xff3048;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const CYAN = 0x38e0ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const VIOLET = 0x6b5aa6;
const ASH = 0x4a3a72;
const CRYSTAL = 0xb9a7ff;

/**
 * Stage 110's boss on stage: the Lantern Shepherd (his cleaned main sheet,
 * mirrored to face his way) and everything code-drawn around him: the
 * Feral Beam's band along the floor (magenta and cream with rainbow edges,
 * swinging), each body's crimson exposure ring, the gold Kindle lantern,
 * his brass antler rings (cyan pulse while he searches), the gold skull or
 * dark lantern while Bound, the Herd Call's red lines and the crook glyph,
 * the crystal pillar's facets, the tip crystal's flare and the defeat ash.
 * The gloom and lantern crystals are `GloomRenderer`'s; the chains are
 * `ChainRenderer`'s. Presentation only: `lanternShepherd.ts` decides.
 */
export class LanternShepherdStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: FeralBeamPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private swingT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private defeatAt: Point = { x: 0, y: 0 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 81: the geode is always dark (a permanent gloom zone). */
  private readonly gloomy: boolean = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = shepherdPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    // Daily 81: in permanent gloom his beam, lantern, rings and herd lines
    // read over the darkness (`GloomRenderer`, depth 26), as do his outline
    // and the flock's eyes.
    this.gloomy =
      (level.gloom ?? []).some((z) => !z.activeWhen) &&
      Boolean(level.shepherd?.some((p) => p.bindRings));
    if (this.gloomy) {
      this.front.setDepth(27);
      this.light.setDepth(27.2);
    }
    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.meta = meta;
    // His cells hold a ≈ 474 px figure: 210 world px is ≈ 0.44× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 210) / Math.max(1, meta.figureHeight);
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

  /** He rises out of the dark behind his lantern under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You failed: he holds his lantern out to you. */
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
    const [kind, a] = ev.split(':');
    const g = sim.shepherd;
    const power = this.power;
    const def = g ? shepherdPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const head = def.floorY - 230;
    switch (kind) {
      case 'shepherd-kindle':
        soundManager.playClockTick();
        this.floatLabel('KINDLE', g.x, head, '#ffd166');
        break;
      case 'shepherd-beam':
        this.swingT = 0.33;
        break;
      case 'shepherd-took': {
        const who = Number(a);
        const actor = who < 0 ? sim.player : sim.ghosts[who];
        if (actor) {
          const c = this.centreOf(actor);
          soundManager.playHoundGrowl();
          this.burst(c.x, c.y, 18, CRIMSON, 200);
          this.rings.push({ ...c, age: 0, color: CRIMSON, radius: 40 });
          this.floatLabel(
            who < 0 ? 'TAKEN' : 'FERAL',
            c.x,
            c.y - 30,
            '#ff3048'
          );
        }
        break;
      }
      case 'shepherd-lantern-out': {
        const p = shepherdLantern(g, def, power);
        soundManager.playStunHit();
        this.hitT = 0.5;
        this.burst(p.x, p.y, 20, MAGENTA, 220);
        this.smoke(p.x, p.y, 10);
        this.floatLabel('DARKNESS', g.x, head, '#b9a7ff');
        break;
      }
      case 'shepherd-relight':
        soundManager.playBossRoar();
        break;
      case 'shepherd-bound': {
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(140, 0.004);
        this.floatLabel('BOUND', g.x, head, '#e3b85a');
        break;
      }
      case 'shepherd-wrench':
        soundManager.playRopeSnap();
        this.floatLabel('WRENCHED FREE', g.x, head, '#ff3048');
        break;
      case 'shepherd-herd-call':
        soundManager.playBossRoar();
        this.floatLabel('HERD CALL', g.x, head, '#ff3048');
        break;
      case 'shepherd-flare': {
        const tip = (this.level.lanterns ?? []).find(
          (l) => l.id === def.flareLantern
        );
        if (tip) {
          this.burst(tip.x, tip.y, 30, CRYSTAL, 320);
          this.rings.push({
            x: tip.x,
            y: tip.y,
            age: 0,
            color: WHITE,
            radius: 200,
          });
        }
        this.hitT = 0.7;
        break;
      }
      case 'shepherd-skull':
      case 'shepherd-resonance': {
        const p = shepherdFinisherPoint(g, def, power) ?? {
          x: g.x,
          y: def.floorY - 180,
        };
        this.hitT = 0.7;
        this.burst(p.x, p.y, 26, kind === 'shepherd-skull' ? GOLD : WHITE, 260);
        break;
      }
      case 'shepherd-seal': {
        soundManager.playBossHit();
        this.scene.cameras.main.shake(180, 0.006);
        this.rings.push({
          x: g.x,
          y: def.floorY - 120,
          age: 0,
          color: GOLD,
          radius: 70,
        });
        break;
      }
      case 'shepherd-snap':
        soundManager.playArrowSnap();
        break;
      case 'shepherd-defeated':
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: def.floorY };
        soundManager.playBossDefeat();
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
    this.swingT = Math.max(0, this.swingT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    this.drawPillar();
    const g = sim.shepherd;
    const power = this.power;
    const def = g ? shepherdPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    if (live) this.drawBeam(sim);
    this.drawShepherd(g, def, power);
    if (live) {
      this.drawExposure(sim, g, power);
      this.drawWeakPoints(g, def, power);
      this.drawHerd(sim, g);
      if (this.gloomy) this.drawDarkCues(sim, g);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xf0e6ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  /**
   * Daily 81: what always reads in the permanent dark: his robe and antlers
   * as a faint moonlit outline, and every feral's red eyes.
   */
  private drawDarkCues(sim: SimulationState, g: ShepherdState): void {
    const x = g.x;
    const y = this.level.shepherd?.[g.phase]?.floorY ?? 420;
    this.front.lineStyle(1.5, 0xb8c8ff, 0.35);
    this.front.strokeTriangle(x - 45, y, x + 45, y, x, y - 190);
    this.front.lineBetween(x, y - 185, x - 40, y - 225);
    this.front.lineBetween(x, y - 185, x + 40, y - 225);
    const flick = 0.8 + 0.2 * Math.sin(this.clock * 9);
    for (const f of sim.ghosts) {
      if (!f.alive || f.strain !== 'feral') continue;
      const c = this.centreOf(f);
      for (const dx of [-4, 4]) {
        this.front.fillStyle(CRIMSON, 0.3 * flick);
        this.front.fillCircle(c.x + dx, c.y - 8, 4);
        this.front.fillStyle(0xffd0d6, 0.95);
        this.front.fillCircle(c.x + dx, c.y - 8, 1.6);
      }
    }
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  /** Crystal facets over the hanging pillar (it is stone in the engine). */
  private drawPillar(): void {
    const p = this.level.platforms.find((x) => x.id === 'ls-pillar');
    if (!p) return;
    const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 1.3);
    this.back.fillStyle(0x2a1f4a, 0.55);
    this.back.fillRect(p.x, p.y, p.width, p.height);
    this.back.lineStyle(1.5, CRYSTAL, 0.25 + 0.15 * shimmer);
    for (let y = p.y + 30; y < p.y + p.height - 10; y += 46) {
      this.back.lineBetween(p.x + 4, y, p.x + p.width - 6, y + 20);
      this.back.lineBetween(p.x + p.width - 4, y + 10, p.x + 8, y + 34);
    }
    // The tip: a faceted point hanging over the floor.
    const tipY = p.y + p.height;
    this.back.fillStyle(0x5a4a9a, 0.9);
    this.back.fillTriangle(
      p.x,
      tipY - 6,
      p.x + p.width,
      tipY - 6,
      p.x + p.width / 2,
      tipY + 6
    );
    this.light.fillStyle(CRYSTAL, 0.12 + 0.08 * shimmer);
    this.light.fillTriangle(
      p.x + 6,
      tipY - 8,
      p.x + p.width - 6,
      tipY - 8,
      p.x + p.width / 2,
      tipY + 2
    );
  }

  /** The Feral Beam: a flickering band of magenta and cream with rainbow edges. */
  private drawBeam(sim: SimulationState): void {
    const band = shepherdBeamBand(sim);
    if (!band || band.w <= 0) return;
    const flick = 0.85 + 0.15 * Math.sin(this.clock * 12.6);
    const grow = this.swingT > 0 ? 1 - this.swingT / 0.33 : 1;
    this.light.fillStyle(MAGENTA, 0.16 * flick * grow);
    this.light.fillRect(band.x, band.y, band.w, band.h);
    this.light.fillStyle(CREAM, 0.1 * flick * grow);
    this.light.fillRect(band.x, band.y + band.h * 0.3, band.w, band.h * 0.4);
    RIBBONS.forEach((c, i) => {
      const wave = Math.sin(this.clock * 3 + i * 2) * 3;
      this.light.lineStyle(2, c, 0.5 * grow);
      this.light.lineBetween(
        band.x,
        band.y + 2 + i * 3 + wave,
        band.x + band.w,
        band.y + 2 + i * 3 - wave
      );
    });
    // Motes drifting along it.
    for (let k = 0; k < 6; k += 1) {
      const t = (this.clock * 0.35 + k / 6) % 1;
      const x = band.x + t * band.w;
      const y = band.y + band.h * (0.2 + (0.6 * ((k * 37) % 10)) / 10);
      this.light.fillStyle(CREAM, 0.5 * grow);
      this.light.fillCircle(x, y, 1.6);
    }
  }

  /** A crimson ring filling over each body standing in the beam. */
  private drawExposure(
    sim: SimulationState,
    g: ShepherdState,
    power: FeralBeamPower
  ): void {
    const actors: ActorState[] = [sim.player, ...sim.ghosts];
    actors.forEach((a, slot) => {
      const n = g.exposure[slot] ?? 0;
      if (!a.alive || n <= 0) return;
      const c = this.centreOf(a);
      const t = Math.min(1, n / power.beam.exposureTicks);
      const y = a.y - 12;
      this.front.lineStyle(3, 0x2a0a20, 0.7);
      this.front.strokeCircle(c.x, y, 8);
      this.front.lineStyle(3, CRIMSON, 0.95);
      this.front.beginPath();
      this.front.arc(c.x, y, 8, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2);
      this.front.strokePath();
      if (t > 0.6 && Math.floor(this.clock * 10) % 2 === 0) {
        this.light.fillStyle(CRIMSON, 0.25);
        this.light.fillCircle(c.x, c.y, 22);
      }
    });
  }

  private pickFrame(g: ShepherdState, def: ShepherdPhaseDef): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 1.2
        ? FRAME.hit
        : this.defeatT < 2.2
          ? FRAME.collapse
          : FRAME.ash;
    }
    if (this.hitT > 0.3) return FRAME.hit;
    if (this.entranceT >= 0 && this.entranceT < 1.4) {
      return this.entranceT < 0.8 ? FRAME.search : FRAME.roar;
    }
    if (this.tauntT > 0) return FRAME.swing;
    if (g.herd.mode === 'telegraph') return FRAME.herd;
    switch (g.mode) {
      case 'kindle':
        return FRAME.kindle;
      case 'dark':
        return FRAME.search;
      case 'bound':
        return FRAME.bound;
      case 'relight':
        return FRAME.roar;
      default:
        break;
    }
    if (this.swingT > 0) return this.swingT > 0.18 ? FRAME.flare : FRAME.swing;
    if (def.seek === 'feral') return FRAME.enraged;
    const beat = Math.floor(this.clock * 3.75) % 4;
    return FRAME.idle[beat] ?? 0;
  }

  private drawShepherd(
    g: ShepherdState,
    def: ShepherdPhaseDef,
    power: FeralBeamPower
  ): void {
    let x = this.defeatT >= 0 ? this.defeatAt.x : g.x;
    const y = def.floorY;
    if (this.hitT > 0) x += Math.sin(this.clock * 70) * 4 * (this.hitT / 0.7);
    // Bound: he strains against the chain.
    if (g.mode === 'bound') x += Math.sin(this.clock * 18) * 1.5;
    const frame = this.pickFrame(g, def);
    if (this.sprite && this.meta) {
      this.showFrame(frame);
      const flip = g.facing < 0;
      this.sprite.setPosition(x, y).setFlipX(flip);
      this.glow?.setPosition(x, y).setFlipX(flip);
      let alpha = 0.98;
      if (this.hidden()) alpha = 0;
      else if (this.entranceT >= 0 && this.entranceT < 0.8) {
        alpha = Math.min(0.98, this.entranceT / 0.8);
      } else if (g.broken && this.brokenT > 0.6) {
        alpha = Math.max(0, 0.98 - (this.brokenT - 0.6) / 0.6);
      } else if (this.defeatT >= 0) {
        alpha = Math.max(0, 0.98 - Math.max(0, this.defeatT - 2.6) / 0.8);
      }
      this.sprite.setAlpha(alpha);
      const dark = shepherdDark(g);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
      this.glow
        ?.setTint(
          this.hitT > 0
            ? WHITE
            : g.mode === 'kindle'
              ? GOLD
              : dark
                ? VIOLET
                : MAGENTA
        )
        .setAlpha(
          alpha *
            (g.mode === 'kindle'
              ? 0.3 + 0.2 * pulse
              : dark
                ? 0.06
                : 0.1 + 0.06 * pulse)
        );
    } else if (!this.hidden()) {
      // No art: a violet robe, antlers and a lantern.
      this.fx.fillStyle(ASH, 1);
      this.fx.fillTriangle(x - 45, y, x + 45, y, x, y - 190);
      this.fx.lineStyle(4, 0x5a4a46, 1);
      this.fx.lineBetween(x, y - 185, x - 40, y - 225);
      this.fx.lineBetween(x, y - 185, x + 40, y - 225);
    }
    // His lantern's light while lit (the eye), and the Kindle's glow.
    if (!this.hidden() && this.defeatT < 0 && !shepherdDark(g)) {
      const p = shepherdLantern(g, def, power);
      const k = g.mode === 'kindle' ? 1 : 0.5;
      this.light.fillStyle(CREAM, 0.12 * k);
      this.light.fillCircle(p.x, p.y, 34);
      this.light.fillStyle(MAGENTA, 0.18 * k);
      this.light.fillCircle(p.x, p.y, 14);
    }
    // Defeat: violet ash and smoke.
    if (
      this.defeatT > 0.6 &&
      this.defeatT < DEFEAT_SEC &&
      Math.random() < 0.4
    ) {
      this.smoke(
        x + (Math.random() - 0.5) * 60,
        y - 40 - Math.random() * 120,
        1
      );
    }
  }

  /** The gold Kindle lantern, antler rings, and the Bound finisher target. */
  private drawWeakPoints(
    g: ShepherdState,
    def: ShepherdPhaseDef,
    power: FeralBeamPower
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    if (g.mode === 'kindle') {
      const p = shepherdLantern(g, def, power);
      this.front.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.front.strokeCircle(p.x, p.y, power.lantern.radius);
      // The hypnotic spiral of the Kindle.
      for (let i = 0; i < 3; i += 1) {
        const a = this.clock * 4 + (i * Math.PI * 2) / 3;
        this.light.fillStyle(RIBBONS[i] ?? CYAN, 0.5);
        this.light.fillCircle(
          p.x + Math.cos(a) * 26,
          p.y + Math.sin(a) * 26,
          3
        );
      }
    }
    if (g.mode === 'dark' || g.mode === 'bound') {
      for (const r of shepherdAntlerRings(g, def, power)) {
        this.front.lineStyle(3, BRASS, 1);
        this.front.strokeCircle(r.at.x, r.at.y, 7);
        this.front.lineStyle(1.5, BRASS_LIGHT, 1);
        this.front.strokeCircle(r.at.x, r.at.y, 5);
        if (g.mode === 'dark') {
          this.light.lineStyle(2, CYAN, 0.35 + 0.35 * pulse);
          this.light.strokeCircle(r.at.x, r.at.y, 11 + 3 * pulse);
          // Daily 81: rings only an echo's hook takes wear a ghost halo.
          if (def.antlerLayer === 'echo') {
            this.light.lineStyle(1.5, 0x9fd8ff, 0.5);
            this.light.strokeCircle(r.at.x, r.at.y, 18);
          }
        }
      }
    }
    const fin = shepherdFinisherPoint(g, def, power);
    if (fin) {
      const r =
        def.finisher === 'skull'
          ? power.skull.radius
          : power.darkLantern.radius;
      this.front.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.front.strokeCircle(fin.x, fin.y, r);
      // An arrow mark on its open side (it takes arrows from in front).
      const side = g.facing;
      this.front.fillStyle(GOLD, 0.8);
      this.front.fillTriangle(
        fin.x + side * (r + 10),
        fin.y,
        fin.x + side * (r + 18),
        fin.y - 5,
        fin.x + side * (r + 18),
        fin.y + 5
      );
    }
  }

  /** Herd Call: red dotted lines to each spot, the crook glyph there. */
  private drawHerd(sim: SimulationState, g: ShepherdState): void {
    if (g.herd.mode === 'none') return;
    for (const [key, spot] of Object.entries(g.herd.points)) {
      const f = sim.ghosts[Number(key)];
      if (!f) continue;
      const from = this.centreOf(f);
      const dash = g.herd.mode === 'telegraph' ? 0.9 : 0.5;
      const n = Math.max(2, Math.floor(Math.abs(spot.x - from.x) / 12));
      for (let i = 0; i < n; i += 2) {
        const t0 = i / n;
        const t1 = Math.min(1, (i + 1) / n);
        this.front.lineStyle(2, CRIMSON, dash);
        this.front.lineBetween(
          from.x + (spot.x - from.x) * t0,
          from.y + (spot.y - from.y) * t0,
          from.x + (spot.x - from.x) * t1,
          from.y + (spot.y - from.y) * t1
        );
      }
      // The crook glyph at the spot.
      this.front.lineStyle(3, CRIMSON, 0.95);
      this.front.lineBetween(spot.x, spot.y + 16, spot.x, spot.y - 10);
      this.front.beginPath();
      this.front.arc(spot.x + 7, spot.y - 10, 7, Math.PI, Math.PI * 2);
      this.front.strokePath();
    }
  }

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
        this.front.fillStyle(s.color, 0.5 * (1 - k));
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

  /** Black-violet smoke lobes (the lantern going out, the ash). */
  private smoke(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 10,
        y,
        vx: (Math.random() - 0.5) * 40,
        vy: -50 - Math.random() * 80,
        age: 0,
        life: 0.7 + Math.random() * 0.6,
        size: 4 + Math.random() * 4,
        color: i % 2 === 0 ? 0x1c1640 : ASH,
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
