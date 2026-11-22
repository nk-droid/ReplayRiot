import * as Phaser from 'phaser';
import type { PhaseLayersPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  duchessCycle,
  duchessFigures,
  duchessLayer,
  duchessPhase,
  duchessPin,
  duchessPinOpen,
  duchessPower,
  duchessWaltzing,
  type DuchessFigure,
  type DuchessPhaseDef,
  type DuchessState,
} from '../../shared/phaseDuchess';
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
  /** Petals drift; sparks fall. */
  petal?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'phase-duchess';
/** Standard frames of her sheet (`phase-duchess-clean.jpg`, faces right). */
const FRAME = {
  idle: 0,
  emerge: 4,
  reform: 5,
  wail: 6,
  veilUp: 7,
  windup: 8,
  charged: 9,
  cast: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  outline: 15,
};
const DEFEAT_SEC = 3.4;

/** Now-layer (violet) and echo-layer (cyan) accents, from the art spec. */
const NOW = 0xb38cff;
const ECHO = 0x38e0ff;
const ECHO_LINE = 0x9fe8ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const BRASS = 0xc9973b;
const VIOLET = 0x8a4dff;
const VIOLET_CORE = 0xd6b8ff;
const ORB_BODY = 0x4a1f7a;
const ORB_RIM = 0xff3fb4;
const ORB_CORE = 0x1a0f2e;
const BRONZE = 0xb8893a;
const PETAL = 0xf2f0ff;

const layerColour = (layer: 'now' | 'echo'): number =>
  layer === 'now' ? NOW : ECHO;

/**
 * Stage 126's boss on stage: the Phase Duchess cut from her sheet, solid
 * in the now-layer and a translucent cyan double in the echo-layer (the
 * art spec's layer shader, done with tint and alpha), and everything
 * code-drawn around her: the floor ring in her layer's colour, the
 * phase-sweep (a fading self, a veil streak, the re-forming self), the
 * gold veil-pin rim (white while armoured), the brass train ring (pulsing
 * in its layer's colour while offered), the orb's aim line and orbs, the
 * wail cone, Last Dance's ring and thread, the torn double and its seam,
 * the bell's reach on a ring, the ring-out burst, the two brides, and the
 * defeat's petals. Chains are `ChainRenderer`'s, the bell `BellRenderer`'s.
 * Presentation only: `phaseDuchess.ts` decides.
 */
export class PhaseDuchessStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  /** Two figures (solid or now-bride; ghost or echo-bride) and a sweep's fading self. */
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: PhaseLayersPower | null;
  private frames = [-1, -1, -1];
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private hitT = 0;
  private defeatT = -1;
  private defeatAt: Point = { x: 0, y: 0 };
  /** The bell's reach, flashed when a ring was too far from her. */
  private reachT = -1;
  /** The wedding bell cracks and falls (end of the Waltz). */
  private bellFallT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = duchessPower(level);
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
    // ≈ 470 px figures drawn 180 px tall: ≈ 0.38× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 180) / Math.max(1, meta.figureHeight);
    for (let k = 0; k < 3; k += 1) {
      this.sprites.push(
        scene.add
          .image(0, 0, `boss-${SHEET}-f0`)
          .setOrigin(0.5, meta.baseline / meta.height)
          .setScale(this.scale)
          .setDepth(k === 1 ? 9.1 : 9)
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

  /** She glides in, translucent, then solid, under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** A phase broken: a white flash (the Waltz's bell falls on its event). */
  public phaseBroken(): void {
    this.flashT = 0.5;
  }

  /** You failed: she grins under her veil. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    const kind = parts[0];
    const g = sim.duchess;
    const power = this.power;
    if (!g || !power) return;
    const head = (): Point => ({
      x: g.self.x,
      y: g.self.y - power.body.h - 10,
    });
    switch (kind) {
      case 'duchess-sweep':
        soundManager.playClockTick();
        break;
      case 'duchess-reform':
        this.rings.push({
          x: g.self.x,
          y: g.self.y - 90,
          age: 0,
          color: duchessLayerAt(g, this.level) === 'now' ? NOW : ECHO,
          radius: 70,
        });
        break;
      case 'duchess-orb':
        soundManager.playBossLaugh();
        break;
      case 'duchess-orb-burst':
        this.burst(Number(parts[1]), Number(parts[2]), 10, ORB_RIM, 140);
        break;
      case 'duchess-orb-hit':
        this.burst(
          sim.player.x + ACTOR_WIDTH / 2,
          sim.player.y + ACTOR_HEIGHT / 2,
          18,
          ORB_RIM,
          220
        );
        break;
      case 'duchess-wail':
        soundManager.playStunHit();
        break;
      case 'duchess-wail-preview':
        this.floatLabel(
          'AN ECHO HERE WOULD FALL',
          sim.player.x + ACTOR_WIDTH / 2,
          sim.player.y - 12,
          '#9fe8ff'
        );
        break;
      case 'duchess-pass': {
        const p = head();
        this.rings.push({
          x: p.x,
          y: p.y + 40,
          age: 0,
          color: WHITE,
          radius: 30,
        });
        break;
      }
      case 'duchess-would-hit': {
        const p = head();
        this.floatLabel(
          parts[1] === 'echo' ? 'ON REPLAY: HIT' : 'YOURS TO HIT',
          p.x,
          p.y,
          parts[1] === 'echo' ? '#38e0ff' : '#b38cff'
        );
        break;
      }
      case 'duchess-pin': {
        this.hitT = 0.5;
        this.flashT = 0.25;
        soundManager.playBossHit();
        const fig = this.figureAt(sim, parts[1] === 'echo' ? 'echo' : 'now');
        if (fig) {
          const pin = duchessPin(fig, power);
          this.burst(pin.x, pin.y, 14, GOLD, 200);
        }
        break;
      }
      case 'duchess-half': {
        const fig = this.figureAt(sim, parts[1] === 'echo' ? 'echo' : 'now');
        if (fig) {
          this.floatLabel(
            parts[1] === 'echo' ? 'NOW, YOU!' : 'NOW, AN ECHO!',
            fig.x,
            fig.y - power.body.h - 16,
            '#ffd166'
          );
        }
        break;
      }
      case 'duchess-seal': {
        const p = head();
        if (parts[1] === 'break') this.flashT = 0.5;
        this.burst(p.x, p.y + 40, 10, GOLD, 160);
        break;
      }
      case 'duchess-torn':
      case 'duchess-collide': {
        soundManager.playRopeSnap();
        this.flashT = 0.35;
        const figs = this.figures(sim);
        for (const f of figs) {
          this.rings.push({
            x: f.x,
            y: f.y - 90,
            age: 0,
            color: layerColour(f.layer),
            radius: 80,
          });
        }
        const p = figs[0];
        if (p) this.floatLabel('TORN', p.x, p.y - power.body.h - 16, '#ffd166');
        break;
      }
      case 'duchess-ringout': {
        soundManager.playBell();
        this.flashT = 0.6;
        const x = Number(parts[1]);
        this.rings.push({
          x,
          y: g.self.y - 90,
          age: 0,
          color: GOLD,
          radius: 120,
        });
        this.rings.push({
          x,
          y: g.self.y - 90,
          age: -0.1,
          color: WHITE,
          radius: 90,
        });
        this.burst(x, g.self.y - 160, 22, GOLD, 240);
        this.floatLabel(
          'RUNG OUT — VEIL TORN',
          x,
          g.self.y - power.body.h - 16,
          '#ffd166'
        );
        break;
      }
      case 'duchess-ring-far':
        this.reachT = 0;
        break;
      case 'duchess-dance-mark': {
        const i = Number(parts[1]);
        const a = i >= 0 ? sim.ghosts[i] : null;
        if (a) {
          const c = this.centreOf(a);
          this.floatLabel('LAST DANCE', c.x, a.y - 12, '#d6b8ff');
        }
        break;
      }
      case 'duchess-thread-snap': {
        const a = sim.ghosts[Number(parts[1])];
        if (a) {
          const c = this.centreOf(a);
          this.burst(c.x, c.y, 12, VIOLET_CORE, 160);
        }
        break;
      }
      case 'duchess-shook':
        this.burst(g.self.x, g.self.y - 15, 8, BRASS, 120);
        break;
      case 'phase-cleared':
        // The Waltz ends with the wedding bell cracking and falling.
        if (parts[1] === '1') this.bellFallT = 0;
        break;
      case 'duchess-defeated': {
        soundManager.playBossDefeat();
        this.defeatT = 0;
        const f = this.figures(sim)[0];
        this.defeatAt = f ? { x: f.x, y: f.y } : { x: g.self.x, y: g.self.y };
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
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.reachT >= 0) this.reachT += dtSec;
    if (this.bellFallT >= 0) this.bellFallT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.duchess;
    const power = this.power;
    const def = g ? duchessPhase(this.level, g.phase) : null;
    for (const s of this.sprites) s.setVisible(false);
    if (!g || !power || !def) return;
    this.drawBellReach();
    this.drawBellFall();
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    this.drawSelves(sim, g, def, power);
    if (live) {
      this.drawPins(sim, g, def, power);
      this.drawRings(sim);
      this.drawOrbs(sim, g, power);
      this.drawWail(sim, g, power);
      this.drawDance(sim, g, power);
    }
    if (this.flashT > 0) {
      this.light.fillStyle(WHITE, this.flashT * 0.5);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRingFx(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  private figures(sim: SimulationState): DuchessFigure[] {
    const g = sim.duchess;
    const def = g ? duchessPhase(this.level, g.phase) : null;
    if (!g || !def || !this.power) return [];
    return duchessFigures(g, def, this.power);
  }

  private figureAt(
    sim: SimulationState,
    layer: 'now' | 'echo'
  ): DuchessFigure | undefined {
    const figs = this.figures(sim);
    return figs.find((f) => f.layer === layer) ?? figs[0];
  }

  /** Which frame a self shows now. */
  private pickFrame(
    g: DuchessState,
    def: DuchessPhaseDef,
    power: PhaseLayersPower,
    f: DuchessFigure
  ): number {
    if (this.defeatT >= 0) {
      return this.defeatT < 1.2
        ? FRAME.charged
        : this.defeatT < 2.4
          ? FRAME.collapse
          : FRAME.outline;
    }
    if (this.entranceT >= 0 && this.entranceT < 1.4) {
      return this.entranceT < 0.7 ? FRAME.emerge : FRAME.reform;
    }
    if (this.hitT > 0 || g.clock < g.reelUntil) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.recover;
    if (g.mode === 'torn') return FRAME.enraged;
    if (g.mode === 'ringout') return FRAME.veilUp;
    if (g.mode === 'opening') return FRAME.reform;
    if (duchessPinOpen(g, def, power, f.layer)) return FRAME.veilUp;
    if (g.wail) return FRAME.wail;
    if (g.orbAim) return FRAME.windup;
    if (g.dance || duchessWaltzing(g, def, power)) return FRAME.recover;
    if (def.act !== 'brides') {
      const { c } = duchessCycle(g, def);
      if ((c >= 36 && c < 66) || (c >= 216 && c < 246)) return FRAME.reform;
    }
    return FRAME.idle;
  }

  /** Her selves: solid (now), translucent cyan (echo), the sweep's fade. */
  private drawSelves(
    sim: SimulationState,
    g: DuchessState,
    def: DuchessPhaseDef,
    power: PhaseLayersPower
  ): void {
    if (this.hidden()) return;
    let figs: DuchessFigure[] = this.figures(sim);
    if (this.defeatT >= 0) {
      figs = [
        {
          x: this.defeatAt.x,
          y: this.defeatAt.y,
          facing: 1,
          layer: 'now',
          ghost: false,
        },
      ];
    }
    const bob = Math.sin(this.clock * 4) * 2;
    figs.forEach((f, k) => {
      const frame = this.pickFrame(g, def, power, f);
      const echo = f.layer === 'echo';
      let alpha = echo ? 0.55 : 0.98;
      if (this.defeatT >= 0) {
        alpha = Math.max(0, 0.98 - Math.max(0, this.defeatT - 2.6) / 0.8);
      }
      if (this.entranceT >= 0 && this.entranceT < 0.7) alpha = 0.55;
      const x = f.x + (echo ? Math.sin(this.clock * Math.PI) * 1 : 0);
      const y = f.y + bob;
      // Floor ring under her, in her layer's colour.
      this.back.lineStyle(3, layerColour(f.layer), 0.75);
      this.back.strokeEllipse(f.x, f.y - 2, 120, 22);
      this.back.fillStyle(layerColour(f.layer), 0.12);
      this.back.fillEllipse(f.x, f.y - 2, 120, 22);
      const sprite = this.sprites[k];
      if (sprite && this.meta) {
        this.showFrame(k, frame);
        sprite
          .setVisible(true)
          .setPosition(x, y)
          .setFlipX(f.facing < 0)
          .setAlpha(alpha);
        if (echo) sprite.setTint(ECHO_LINE);
        else sprite.clearTint();
      } else {
        // No art: a bell-hem gown, a veiled head and a tiara.
        const col = echo ? ECHO : 0x4a3a78;
        this.fx.fillStyle(col, echo ? 0.45 : 1);
        this.fx.fillTriangle(x - 60, y, x + 60, y, x, y - 120);
        this.fx.fillRect(x - 18, y - 150, 36, 50);
        this.fx.fillStyle(echo ? ECHO_LINE : 0x2a2440, echo ? 0.5 : 1);
        this.fx.fillCircle(x, y - 160, 18);
        this.fx.fillStyle(GOLD, 1);
        this.fx.fillTriangle(x - 10, y - 176, x + 10, y - 176, x, y - 188);
      }
      // Echo-layer glow (the shader's outer line).
      if (echo && this.defeatT < 0) {
        this.light.lineStyle(
          3,
          ECHO_LINE,
          0.25 + 0.1 * Math.sin(this.clock * 3)
        );
        this.light.strokeEllipse(f.x, f.y - 90, 110, 180);
      }
    });
    // Torn: a jagged cyan-violet seam between her two selves.
    if (figs.length === 2 && g.mode === 'torn' && this.defeatT < 0) {
      const [a, b] = figs;
      const mx = (a!.x + b!.x) / 2;
      this.light.lineStyle(2, VIOLET_CORE, 0.8);
      this.light.beginPath();
      for (let k = 0; k <= 10; k += 1) {
        const yy = a!.y - 170 + k * 16;
        const xx = mx + (k % 2 === 0 ? -5 : 5) * Math.sin(this.clock * 12 + k);
        if (k === 0) this.light.moveTo(xx, yy);
        else this.light.lineTo(xx, yy);
      }
      this.light.strokePath();
    }
    // A sweep: her old self fades, a veil streak runs to the new mark.
    const sw = g.sweep;
    if (sw && this.defeatT < 0) {
      const t = Math.min(1, (g.clock - sw.at) / 36);
      const old = this.sprites[2];
      if (old && this.meta) {
        this.showFrame(2, FRAME.idle);
        old
          .setVisible(true)
          .setPosition(sw.from.x, sw.from.y + bob)
          .setFlipX(sw.from.x > sw.to.x)
          .setAlpha(0.9 * (1 - t))
          .setTint(ECHO_LINE);
      }
      const lead = sw.from.x + (sw.to.x - sw.from.x) * t;
      this.light.lineStyle(10, ECHO_LINE, 0.25 * (1 - t) + 0.1);
      this.light.lineBetween(sw.from.x, sw.from.y - 20, lead, sw.to.y - 20);
      this.light.fillStyle(ECHO_LINE, 0.4);
      this.light.fillCircle(lead, sw.to.y - 20, 6);
      this.fx.lineStyle(2, ECHO_LINE, 0.5 * t);
      this.fx.strokeEllipse(sw.to.x, sw.to.y - 90, 120 * t, 180 * t);
    }
    // Defeat: moonbloom petals.
    if (
      this.defeatT > 0.6 &&
      this.defeatT < DEFEAT_SEC &&
      Math.random() < 0.6
    ) {
      this.sparks.push({
        x: this.defeatAt.x + (Math.random() - 0.5) * 100,
        y: this.defeatAt.y - Math.random() * 170,
        vx: (Math.random() - 0.5) * 40,
        vy: -20 - Math.random() * 40,
        age: 0,
        life: 1 + Math.random() * 0.8,
        size: 3 + Math.random() * 3,
        color: Math.random() < 0.7 ? PETAL : ECHO_LINE,
        petal: true,
      });
    }
  }

  /** The veil-pin: gold while open to its layer, white while armoured. */
  private drawPins(
    sim: SimulationState,
    g: DuchessState,
    def: DuchessPhaseDef,
    power: PhaseLayersPower
  ): void {
    for (const f of this.figures(sim)) {
      const pin = duchessPin(f, power);
      const open = duchessPinOpen(g, def, power, f.layer);
      const armoured = g.clock < g.armour[f.layer] && g.mode === 'act';
      // The pin itself: a moon head on a gold shaft.
      this.fx.fillStyle(GOLD, 1);
      this.fx.fillRect(pin.x - 1, pin.y, 2, 9);
      this.fx.fillStyle(0xf2f0ff, 1);
      this.fx.fillCircle(pin.x, pin.y, 4);
      if (open) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
        this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
        this.light.strokeCircle(pin.x, pin.y, power.pin.radius);
        this.light.lineStyle(2, layerColour(f.layer), 0.7);
        this.light.strokeCircle(pin.x, pin.y, power.pin.radius + 5);
      } else if (armoured) {
        this.fx.lineStyle(2, WHITE, 0.7);
        this.fx.strokeCircle(pin.x, pin.y, power.pin.radius);
      }
    }
  }

  /** Her train ring(s): brass, pulsing in the layer that may hook it. */
  private drawRings(sim: SimulationState): void {
    for (const s of sim.shackles ?? []) {
      if (!s.id.startsWith('duchess-train')) continue;
      this.fx.lineStyle(3, BRASS, 1);
      this.fx.strokeCircle(s.x, s.y, 7);
      if (s.hookable) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 9);
        const col = s.layer === 'now' ? NOW : ECHO;
        this.light.lineStyle(2, col, 0.5 + 0.5 * pulse);
        this.light.strokeCircle(s.x, s.y, 12 + pulse * 3);
      }
    }
  }

  /** The orb's aim line in its wind-up, and orbs in flight. */
  private drawOrbs(
    sim: SimulationState,
    g: DuchessState,
    power: PhaseLayersPower
  ): void {
    const aim = g.orbAim;
    const from = g.brides ? g.brides[0] : g.self;
    if (aim) {
      const hx = from.x + from.facing * 30;
      const hy = from.y - power.body.h / 2;
      const t = Math.min(1, (g.clock - aim.at) / power.orb.windup);
      this.fx.fillStyle(ORB_BODY, 0.6 + 0.4 * t);
      this.fx.fillCircle(hx, hy, 4 + t * 8);
      const dx = aim.x - hx;
      const dy = aim.y - hy;
      const d = Math.hypot(dx, dy) || 1;
      this.light.lineStyle(1.5, ORB_RIM, 0.25 + 0.4 * t);
      for (let s = 0; s < d; s += 18) {
        const e = Math.min(d, s + 9);
        this.light.lineBetween(
          hx + (dx * s) / d,
          hy + (dy * s) / d,
          hx + (dx * e) / d,
          hy + (dy * e) / d
        );
      }
      this.light.lineStyle(2, ORB_RIM, 0.6);
      this.light.strokeCircle(aim.x, aim.y, 14);
    }
    for (const o of g.orbs) {
      this.fx.fillStyle(ORB_BODY, 1);
      this.fx.fillCircle(o.x, o.y, power.orb.radius);
      this.fx.fillStyle(ORB_CORE, 1);
      this.fx.fillCircle(o.x, o.y, power.orb.radius * 0.55);
      this.light.lineStyle(2, ORB_RIM, 0.9);
      this.light.strokeCircle(o.x, o.y, power.orb.radius);
      this.light.fillStyle(ORB_RIM, 0.25);
      this.light.fillCircle(
        o.x - o.vx * 2,
        o.y - o.vy * 2,
        power.orb.radius * 0.7
      );
    }
    void sim;
  }

  /** The wail's cone, filling as its telegraph runs. */
  private drawWail(
    sim: SimulationState,
    g: DuchessState,
    power: PhaseLayersPower
  ): void {
    const w = g.wail;
    if (!w) return;
    const t = Math.min(1, (g.clock - w.at) / power.wail.telegraph);
    const half = (power.wail.halfAngle * Math.PI) / 180;
    const R = power.wail.range;
    const preview = w.target < 0;
    this.fx.fillStyle(ECHO, (preview ? 0.06 : 0.1) + 0.2 * t);
    this.fx.beginPath();
    this.fx.moveTo(w.ox, w.oy);
    for (let k = 0; k <= 12; k += 1) {
      const a = w.angle - half + (2 * half * k) / 12;
      this.fx.lineTo(w.ox + Math.cos(a) * R, w.oy + Math.sin(a) * R);
    }
    this.fx.closePath();
    this.fx.fillPath();
    for (let k = 1; k <= 3; k += 1) {
      const r = R * ((k / 3 + t * 0.33) % 1);
      this.light.lineStyle(2, ECHO_LINE, 0.4 * t);
      this.light.beginPath();
      this.light.arc(w.ox, w.oy, r, w.angle - half, w.angle + half);
      this.light.strokePath();
    }
    const a = w.target >= 0 ? sim.ghosts[w.target] : sim.player;
    if (a) {
      const c = this.centreOf(a);
      this.light.lineStyle(2, ECHO, 0.9);
      this.light.strokeCircle(c.x, c.y, 24 - t * 6);
    }
  }

  /** Last Dance: the violet ring on the chosen echo, the thread to her partner. */
  private drawDance(
    sim: SimulationState,
    g: DuchessState,
    power: PhaseLayersPower
  ): void {
    const d = g.dance;
    if (d && d.target !== null && !g.partner) {
      const a = sim.ghosts[d.target];
      if (a) {
        const c = this.centreOf(a);
        const t = Math.min(1, (g.clock - d.at) / power.dance.telegraph);
        this.light.lineStyle(3, VIOLET, 0.5 + 0.5 * t);
        this.light.strokeCircle(c.x, c.y, 26 - 8 * t);
        this.light.lineStyle(1.5, VIOLET_CORE, 0.6 * t);
        this.light.lineBetween(g.self.x, g.self.y - 110, c.x, c.y);
      }
    }
    if (g.partner) {
      const a = sim.ghosts[g.partner.idx];
      if (a) {
        const c = this.centreOf(a);
        const hx = g.self.x + g.self.facing * 26;
        const hy = g.self.y - 110;
        this.light.lineStyle(3, VIOLET, 0.85);
        const n = 10;
        this.light.beginPath();
        for (let k = 0; k <= n; k += 1) {
          const s = k / n;
          const wob =
            Math.sin(this.clock * 10 + k) * 4 * (1 - Math.abs(0.5 - s) * 2);
          const xx = hx + (c.x - hx) * s;
          const yy = hy + (c.y - hy) * s + wob;
          if (k === 0) this.light.moveTo(xx, yy);
          else this.light.lineTo(xx, yy);
        }
        this.light.strokePath();
        this.light.lineStyle(1, VIOLET_CORE, 0.9);
        this.light.lineBetween(hx, hy, c.x, c.y);
      }
    }
  }

  /** A ring too far from her: the bell's reach flashes on the floor. */
  private drawBellReach(): void {
    if (this.reachT < 0 || !this.power) return;
    const g = this.power;
    const bell = (this.level.bells ?? []).find((b) => b.id === 'bell-moon');
    if (!bell || this.reachT > 1) return;
    const k = 1 - this.reachT;
    this.light.lineStyle(3, 0xff6b81, 0.8 * k);
    this.light.strokeCircle(bell.x, bell.y, g.ringOut.radius);
    this.light.fillStyle(0xff6b81, 0.05 * k);
    this.light.fillCircle(bell.x, bell.y, g.ringOut.radius);
  }

  /** The end of the Waltz: the wedding bell cracks and falls. */
  private drawBellFall(): void {
    if (this.bellFallT < 0) return;
    const bell = (this.level.bells ?? []).find((b) => b.id === 'bell-moon');
    if (!bell) return;
    const t = this.bellFallT;
    if (t > 1.6) return;
    const y = bell.y + Math.max(0, t - 0.4) ** 2 * 260;
    const crack = Math.min(1, t / 0.4);
    this.front.fillStyle(BRONZE, 1 - Math.max(0, t - 1.2) / 0.4);
    this.front.fillRoundedRect(bell.x - 20, y - 24, 40, 48, 10);
    this.front.lineStyle(2, 0x2b1b0a, 1);
    this.front.lineBetween(
      bell.x - 4,
      y - 24,
      bell.x + 6 * crack,
      y + 24 * crack
    );
    if (y > 420 && Math.random() < 0.6) {
      this.burst(bell.x, 436, 4, BRONZE, 180);
    }
  }

  private drawRingFx(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      if (r.age < 0) continue;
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
      if (s.petal) {
        s.vx += Math.sin(this.clock * 3 + i) * 10 * dtSec;
        this.front.fillStyle(s.color, 0.8 * (1 - k));
        this.front.fillEllipse(s.x, s.y, s.size * 1.6, s.size);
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

/** Her layer for a flash colour (P3's brides count as both: now). */
const duchessLayerAt = (g: DuchessState, level: LevelDef): 'now' | 'echo' => {
  const def = duchessPhase(level, g.phase);
  if (!def) return 'now';
  const l = duchessLayer(g, def);
  return l === 'echo' ? 'echo' : 'now';
};
