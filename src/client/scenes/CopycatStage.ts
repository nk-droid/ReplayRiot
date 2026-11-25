import * as Phaser from 'phaser';
import {
  AFTERIMAGE,
  COPY_DUEL,
  COPYCAT,
  COPYCAT_HATCHES,
  duelFaceOpen,
  duelFacePoint,
  hatchOpen,
  hatchWire,
  MIRROR_AXIS,
  MIRROR_FENCE,
  PLATE_B,
  type CopycatDuelDef,
  type CopycatHatch,
  type CopycatState,
} from '../../shared/copycat';
import type { LevelDef, SwitchDef } from '../../shared/levels';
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

type Wave = {
  x: number;
  y: number;
  age: number;
  radius: number;
  color: number;
};

const SHEET = 'copycat-automaton';
/** Frames on the standard 16-frame boss sheet. */
const FRAME = {
  idle: [0, 1, 3],
  clock: 2,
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
/** Entrance at its cog: emerge → rise → roar → taunt (under the title card). */
const ENTRANCE: Array<[number, number]> = [
  [FRAME.emerge, 0.4],
  [FRAME.rise, 0.45],
  [FRAME.roar, 0.85],
  [FRAME.taunt, 0.6],
];
const ROAR_AT_SEC = 0.85;
const IDLE_FRAME_SEC = 0.26;
const WALK_FRAME_SEC = 0.12;
const DEFEAT_COLLAPSE_SEC = 0.5;
const DEFEAT_DISINTEGRATE_SEC = 0.85;
const DEFEAT_FADE_SEC = 0.5;
const FENCE_SINK_TICKS = 60;
/**
 * The Automaton's drawn height (world px). Its 512 px cells hold a figure
 * about 430 px tall, so it is drawn at ~0.35× (the 1080p rule is ≤ 0.5×).
 */
const COPYCAT_HEIGHT = 150;

const MAGENTA = 0xff3fb4;
const MAGENTA_EDGE = 0xffd0ec;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe0b864;
const IRON = 0x3b3a4f;
const IRON_DARK = 0x2d2a45;
const OUTLINE = 0x14102a;
const GLASS = 0xc9d6ff;
const GOLD = 0xffd166;
const PORTAL_CYAN = 0x00f5ff;
const WELD = 0xffa63d;
const WIRE_COLORS: Record<SwitchDef['color'], number> = {
  amber: 0xffbe0b,
  cyan: 0x00f5d4,
  magenta: 0xff2a85,
};

/**
 * Stage 8's boss on stage: the Copycat Automaton walking its mirror chase,
 * the Mirror Fence (and its sinking), the gear hatches (open, closed,
 * bolted, freshly welded) with their live wires, the iron cap over the
 * heavy plate outside phase 2, the copy thread to its leader, the
 * Afterimage's outline and double, its falls, its cog-hatch and the exit
 * portal it becomes. Presentation only: the engine decides everything.
 */
export class CopycatStage {
  private readonly pits: Phaser.GameObjects.Graphics;
  private readonly props: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly scale: number;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly double: Phaser.GameObjects.Image | null = null;
  private readonly doubleGlow: Phaser.GameObjects.Image | null = null;
  private frame = -1;
  private clock = 0;
  /** Its x when last drawn, and when it last moved (walk vs idle frames). */
  private seenX: number = COPYCAT.cogX;
  private movedAt = -1;
  private lastTick = -1;
  private awaitingEntrance = false;
  private entranceT = -1;
  private roared = false;
  private tauntT = 0;
  private flickerT = 0;
  private hitT = 0;
  private defeatT = -1;
  private defeatX: number = COPYCAT.cogX;
  private sinkT = -1;
  private brokenT = -1;
  private weldAt = new Map<string, number>();
  private sparks: Spark[] = [];
  private waves: Wave[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 43's copy-thread duel (null: stage 8). */
  private readonly duel: CopycatDuelDef | null;
  /** Its drawn height, and its pedestal (where it stands and reassembles). */
  private readonly figure: number;
  private readonly homeX: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.duel = level.copycatDuel ?? null;
    this.figure = this.duel ? COPY_DUEL.height : COPYCAT_HEIGHT;
    this.homeX = this.duel ? this.duel.home.x : COPYCAT.cogX;
    this.seenX = this.homeX;
    this.defeatX = this.homeX;
    this.pits = scene.add.graphics().setDepth(9.4);
    this.props = scene.add.graphics().setDepth(13.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    const meta = bossFrameMeta[SHEET] ?? null;
    this.scale = meta ? this.figure / Math.max(1, meta.figureHeight) : 1;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;

    const glowOrigin = this.glowOrigin(meta);
    const makeGlow = (depth: number): Phaser.GameObjects.Image =>
      scene.add
        .image(this.homeX, COPYCAT.floorY, `boss-${SHEET}-g0`)
        .setOrigin(glowOrigin.x, glowOrigin.y)
        .setScale(glowOrigin.scale)
        .setDepth(depth)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setVisible(false);
    const makeSprite = (depth: number): Phaser.GameObjects.Image =>
      scene.add
        .image(this.homeX, COPYCAT.floorY, `boss-${SHEET}-f0`)
        .setOrigin(0.5, meta.baseline / meta.height)
        .setScale(this.scale)
        .setDepth(depth);

    this.glow = makeGlow(14.9);
    this.sprite = makeSprite(15).setFlipX(true);
    // The Afterimage: a flat magenta double and its outline glow.
    this.doubleGlow = makeGlow(15.4);
    this.double = makeSprite(15.5)
      .setTint(MAGENTA)
      .setTintMode(Phaser.TintModes.FILL)
      .setVisible(false);
  }

  /** Where the glow canvas (cut at 1/glowScale with padding) lines up. */
  private glowOrigin(meta: BossFrameMeta): {
    x: number;
    y: number;
    scale: number;
  } {
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    return {
      x: (meta.glowPad + smallW / 2) / glowW,
      y: (meta.glowPad + meta.baseline / meta.glowScale) / glowH,
      scale: this.scale * (meta.width / smallW),
    };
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

  /** Keeps it hidden in its cog until the entrance plays. */
  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** Climbs out of its cog under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.roared = false;
  }

  /** You died: it points and laughs. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  /** A Phase Break: a flash, and the phase is committed. */
  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine (once per tick they happen) ─────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const cc = sim.copycat;
    const hatch = COPYCAT_HATCHES.find((h) => h.id === a);
    switch (kind) {
      case 'copycat-leader':
        this.flickerT = 0.18;
        break;
      case 'copycat-fall':
        soundManager.playCrumbleFall();
        if (hatch) {
          // Gear teeth and bolts burst up from the hatch mouth.
          this.burst(hatch.x + hatch.width / 2, COPYCAT.floorY, 18, BRASS, 170);
        }
        break;
      case 'copycat-takedown': {
        soundManager.playBossHit();
        this.hitT = 0.45;
        this.scene.cameras.main.shake(260, 0.006);
        const x = hatch ? hatch.x + hatch.width / 2 : (cc?.x ?? 0);
        this.burst(x, COPYCAT.floorY + 8, 26, GOLD, 220);
        this.waves.push({
          x,
          y: COPYCAT.floorY,
          age: 0,
          radius: 140,
          color: MAGENTA,
        });
        this.floatLabelAt(
          `TAKEDOWN — ${b ?? ''} SEALS`,
          x,
          COPYCAT.floorY - 40,
          '#ffd166'
        );
        break;
      }
      case 'hatch-weld':
        soundManager.playDrawbridgeSlam();
        if (a) this.weldAt.set(a, this.clock);
        if (hatch) {
          this.burst(
            hatch.x + hatch.width / 2,
            COPYCAT.floorY + 10,
            16,
            WELD,
            140
          );
        }
        break;
      case 'hatch-open':
        soundManager.playCrumbleShake();
        break;
      case 'hatch-shut':
        soundManager.playArrowStick();
        break;
      case 'afterimage-telegraph':
        soundManager.playClockTick();
        break;
      case 'afterimage-strike': {
        soundManager.playTimeStop();
        const x = Number(a);
        this.waves.push({
          x,
          y: COPYCAT.floorY - AFTERIMAGE.height / 2,
          age: 0,
          radius: 90,
          color: MAGENTA,
        });
        this.burst(x, COPYCAT.floorY - AFTERIMAGE.height / 2, 14, MAGENTA, 160);
        break;
      }
      case 'copycat-shot': {
        const g = sim.ghosts[Number(a)];
        soundManager.playCloneShatter();
        if (g) {
          const cx = g.x + ACTOR_WIDTH / 2;
          this.burst(cx, g.y + ACTOR_HEIGHT / 2, 22, MAGENTA, 170);
          this.floatLabelAt('SHOT!', cx, g.y - 8, '#ff85c8');
        }
        break;
      }
      case 'copycat-emerge':
      case 'copycat-reassemble':
        soundManager.playCloneRelease();
        this.burst(this.homeX, COPYCAT.floorY, 14, BRASS, 120);
        break;
      case 'copycat-defeated':
        soundManager.playBossDefeat();
        this.defeatT = 0;
        this.defeatX = cc?.x ?? MIRROR_AXIS;
        this.scene.cameras.main.shake(420, 0.008);
        this.burst(this.homeX, COPYCAT.floorY - 20, 30, BRASS, 220);
        break;
      // Daily 43: the thread jumps and its mirror face swings open.
      case 'copycat-rethread':
        soundManager.playTimeStop();
        if (cc) {
          const face = duelFacePoint(cc);
          this.burst(face.x, face.y, 12, GOLD, 120);
          this.floatLabelAt('FACE OPEN', face.x, face.y - 34, '#ffd166');
        }
        break;
      case 'copycat-face-hit':
        soundManager.playBossHit();
        this.hitT = 0.45;
        if (cc) {
          const face = duelFacePoint(cc);
          this.burst(face.x, face.y, 24, GOLD, 200);
          this.floatLabelAt('MIRROR CRACKED', face.x, face.y - 34, '#ffd166');
        }
        break;
      case 'copycat-bolt':
        soundManager.playArrowStick();
        this.burst(Number(a), Number(b), 8, BRASS_LIGHT, 90);
        break;
      case 'bolt-snap':
        this.burst(Number(a), Number(b), 8, BRASS, 80);
        break;
      case 'copycat-cold-again':
        this.floatLabelAt(
          'COLD FURNACE',
          cc?.x ?? this.homeX,
          COPYCAT.floorY - 40,
          '#ff9a6b'
        );
        break;
      case 'phase-cleared':
        // Phase 2's break: the Mirror Fence sinks into its plinth.
        if (Number(a) === 1) this.sinkT = 0;
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.flickerT = Math.max(0, this.flickerT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.sinkT >= 0) this.sinkT += dtSec;
    const cc = sim.copycat;
    this.pits.clear();
    this.props.clear();
    this.front.clear();
    this.light.clear();
    if (!cc) return;
    this.fireTickEvents(sim, cc);

    if (this.duel) {
      // Daily 43: its furnace, its open face and its mirrored bolts.
      this.drawFurnace(sim, cc, this.duel);
    } else {
      this.drawPits();
      this.drawWires(sim, cc);
      this.drawHatches(sim, cc);
      this.drawFence(sim, cc);
      this.drawPlateCap(cc);
    }
    this.drawCog(sim, cc);
    this.drawAutomaton(sim, cc);
    this.drawAfterimage(sim, cc);
    this.drawThread(sim, cc);
    if (this.duel) {
      this.drawFace(sim, cc);
      this.drawBolts(cc);
    }
    this.drawWaves(dtSec);
    this.drawSparks(dtSec);

    if (this.brokenT >= 0) {
      this.brokenT += dtSec;
      const alpha = Math.max(0, 0.4 - this.brokenT * 0.5);
      this.front.fillStyle(0xffe3f3, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
  }

  /** A rising chime through each Afterimage telegraph. */
  private fireTickEvents(sim: SimulationState, cc: CopycatState): void {
    if (this.lastTick < 0 || sim.tick < this.lastTick) {
      this.lastTick = sim.tick;
      return;
    }
    const ai = cc.afterimage;
    for (let t = this.lastTick + 1; t <= sim.tick; t += 1) {
      if (!ai || t <= ai.telegraphAt || t >= ai.strikeAt) continue;
      const left = ai.strikeAt - t;
      if (left % (left > 24 ? 12 : 6) === 0) soundManager.playClockTick();
    }
    this.lastTick = sim.tick;
  }

  /** The dark shafts under the Automaton's hatches. */
  private drawPits(): void {
    const g = this.pits;
    for (const h of COPYCAT_HATCHES) {
      g.fillStyle(0x07040d, 1);
      g.fillRect(h.x, COPYCAT.floorY, h.width, 120);
      g.fillStyle(0x1b1229, 0.9);
      g.fillRect(h.x, COPYCAT.floorY, h.width, 10);
      // Clockwork glinting far below.
      g.lineStyle(2, BRASS, 0.18);
      g.strokeCircle(h.x + h.width * 0.35, COPYCAT.floorY + 92, 18);
      g.strokeCircle(h.x + h.width * 0.7, COPYCAT.floorY + 104, 12);
    }
  }

  private plate(id: string): SwitchDef | undefined {
    return this.level.switches.find((s) => s.id === id);
  }

  /** Live wires run under the floor from each plate to its hatch this phase. */
  private drawWires(sim: SimulationState, cc: CopycatState): void {
    const g = this.props;
    COPYCAT_HATCHES.forEach((h, i) => {
      const wire = hatchWire(cc.phase, h);
      const sw = wire ? this.plate(wire) : undefined;
      if (!sw) return;
      const welded = cc.welded.includes(h.id);
      const pressed = Boolean(sim.activeSwitches[sw.id]);
      const color = WIRE_COLORS[sw.color];
      const depthY = COPYCAT.floorY + 30 + i * 8;
      const sx = sw.x + sw.width / 2;
      const hx = h.x + 10;
      const path = [
        { x: sx, y: COPYCAT.floorY + 4 },
        { x: sx, y: depthY },
        { x: hx, y: depthY },
        { x: hx, y: COPYCAT.floorY + 12 },
      ];
      const stroke = (width: number, col: number, alpha: number): void => {
        g.lineStyle(width, col, alpha);
        g.beginPath();
        g.moveTo(path[0]!.x, path[0]!.y);
        for (const p of path.slice(1)) g.lineTo(p.x, p.y);
        g.strokePath();
      };
      stroke(5, 0x12092b, 0.92);
      if (welded) {
        stroke(1.6, 0x4a4360, 0.8);
        return;
      }
      stroke(pressed ? 3 : 1.8, color, pressed ? 0.95 : 0.4);
      if (pressed) stroke(8, color, 0.2 + 0.1 * Math.sin(this.clock * 8));
    });
  }

  /** Closed (riveted lid in a brass cog rim), open, bolted or welded. */
  private drawHatches(sim: SimulationState, cc: CopycatState): void {
    const g = this.props;
    for (const h of COPYCAT_HATCHES) {
      // The Great Hatch is only the fence's plinth until phase 3.
      if (h.id === 'cc-hatch-great' && cc.phase < 2) {
        this.drawPlinth(h);
        continue;
      }
      const wire = hatchWire(cc.phase, h);
      const welded = cc.welded.includes(h.id);
      const open = hatchOpen(cc, h);
      const y = COPYCAT.floorY;
      const color = wire ? WIRE_COLORS[this.plate(wire)?.color ?? 'amber'] : 0;
      if (open) {
        // Two leaves hinged down into the dark.
        g.fillStyle(IRON, 1);
        g.fillRect(h.x + 3, y, 9, 58);
        g.fillRect(h.x + h.width - 12, y, 9, 58);
        g.lineStyle(2, BRASS, 0.9);
        g.strokeRect(h.x + 3, y, 9, 58);
        g.strokeRect(h.x + h.width - 12, y, 9, 58);
        g.lineStyle(3, color, 0.5 + 0.3 * Math.sin(this.clock * 9));
        g.lineBetween(h.x, y + 1, h.x + h.width, y + 1);
        this.drawRim(h, true);
        continue;
      }
      // Lid and the shaft wall below it.
      g.fillStyle(0x16121f, 1);
      g.fillRect(h.x, y + 22, h.width, 120 - 22);
      g.lineStyle(1, 0x2a2338, 0.8);
      g.lineBetween(h.x, y + 60, h.x + h.width, y + 60);
      g.lineBetween(h.x, y + 98, h.x + h.width, y + 98);
      g.fillStyle(IRON, 1);
      g.fillRect(h.x + 3, y, h.width - 6, 22);
      g.fillStyle(0x4b4a63, 1);
      g.fillRect(h.x + 3, y, h.width - 6, 4);
      g.lineStyle(1.5, OUTLINE, 0.9);
      g.lineBetween(h.x + h.width / 2, y + 2, h.x + h.width / 2, y + 22);
      g.fillStyle(BRASS, 0.95);
      for (let rx = h.x + 14; rx < h.x + h.width - 8; rx += 22) {
        g.fillCircle(rx, y + 15, 1.8);
      }
      this.drawRim(h, false);
      if (welded || !wire) {
        // Two brass bolts; a fresh weld glows along its seam.
        for (const bx of [h.x + 32, h.x + h.width - 32]) {
          g.fillStyle(BRASS_LIGHT, 1);
          g.fillCircle(bx, y + 11, 5.5);
          g.fillStyle(OUTLINE, 1);
          g.fillCircle(bx, y + 11, 2);
        }
      }
      if (welded) {
        const since = this.clock - (this.weldAt.get(h.id) ?? -10);
        const hot = Math.max(0, 1 - since / 1.5);
        g.lineStyle(2.5, WELD, 0.55 + 0.4 * hot);
        g.lineBetween(h.x + 8, y + 19, h.x + h.width - 8, y + 19);
        if (hot > 0 && Math.random() < 0.4) {
          this.burst(
            h.x + 8 + Math.random() * (h.width - 16),
            y + 19,
            1,
            WELD,
            60
          );
        }
      } else if (wire) {
        // The wire's socket gem on the lid's left edge.
        const lit = Boolean(sim.activeSwitches[wire]);
        g.fillStyle(color, lit ? 1 : 0.45);
        g.fillTriangle(h.x + 10, y + 5, h.x + 15, y + 11, h.x + 5, y + 11);
        g.fillTriangle(h.x + 5, y + 11, h.x + 15, y + 11, h.x + 10, y + 17);
      }
    }
  }

  /** A brass cog rim around a hatch mouth (12 teeth along its lip). */
  private drawRim(h: CopycatHatch, open: boolean): void {
    const g = this.props;
    const y = COPYCAT.floorY;
    g.lineStyle(3, BRASS, 0.95);
    g.lineBetween(h.x, y - 1, h.x, y + (open ? 14 : 22));
    g.lineBetween(h.x + h.width, y - 1, h.x + h.width, y + (open ? 14 : 22));
    g.fillStyle(BRASS, 0.9);
    const teeth = 12;
    for (let i = 0; i < teeth; i += 1) {
      const tx = h.x + 4 + (i * (h.width - 8)) / (teeth - 1);
      g.fillRect(tx - 2, y + 22, 4, 3);
    }
  }

  /** Phases 1–2: the fence stands on a plain stone plinth. */
  private drawPlinth(h: CopycatHatch): void {
    const g = this.props;
    const y = COPYCAT.floorY;
    g.fillStyle(0x2a2438, 1);
    g.fillRect(h.x, y, h.width, 120);
    g.fillStyle(0x3a3350, 1);
    g.fillRect(h.x, y, h.width, 5);
    g.lineStyle(2, BRASS, 0.75);
    g.strokeRect(h.x + 1, y, h.width - 2, 26);
  }

  /** Wrought-iron bars, brass caps and pale glass panes; it sinks for P3. */
  private drawFence(sim: SimulationState, cc: CopycatState): void {
    let shown = 1;
    if (cc.phase >= 2) {
      shown = Math.max(0, 1 - sim.tick / FENCE_SINK_TICKS);
    } else if (this.sinkT >= 0) {
      shown = Math.max(0, 1 - this.sinkT / 1.0);
    }
    if (shown <= 0) return;
    const g = this.props;
    const x = MIRROR_FENCE.x;
    const w = MIRROR_FENCE.width;
    const bottom = COPYCAT.floorY;
    const h = MIRROR_FENCE.height * shown;
    const top = bottom - h;
    // Glass panes with a slow sheen running down them.
    g.fillStyle(GLASS, 0.2);
    g.fillRect(x + 2, top, w - 4, h);
    const sheen = (this.clock * 70) % (MIRROR_FENCE.height + 60);
    if (sheen - 30 < h) {
      g.fillStyle(0xffffff, 0.12);
      g.fillRect(x + 2, top + Math.max(0, sheen - 60), w - 4, 30);
    }
    // Bars and rails.
    g.fillStyle(IRON_DARK, 1);
    for (const bx of [x, x + 12, x + 24, x + 36]) g.fillRect(bx, top, 4, h);
    for (let ry = bottom - 18; ry > top; ry -= 140) g.fillRect(x, ry, w, 4);
    g.fillRect(x, top, w, 5);
    g.lineStyle(1.5, OUTLINE, 0.9);
    g.strokeRect(x, top, w, h);
    g.fillStyle(BRASS, 1);
    for (const bx of [x + 2, x + 14, x + 26, x + 38])
      g.fillCircle(bx, top, 3.2);
    if (shown < 1) {
      // Grinding into its plinth: dust at the floor.
      if (Math.random() < 0.5) {
        this.burst(x + Math.random() * w, bottom - 2, 1, 0x9f93b8, 50);
      }
    }
  }

  /** The heavy plate is capped with iron outside phase 2. */
  private drawPlateCap(cc: CopycatState): void {
    if (cc.phase === 1) return;
    const sw = this.plate(PLATE_B);
    if (!sw) return;
    const g = this.props;
    g.fillStyle(IRON, 1);
    g.fillRoundedRect(sw.x - 8, sw.y - 12, sw.width + 16, 14, 3);
    g.lineStyle(1.5, OUTLINE, 0.9);
    g.strokeRoundedRect(sw.x - 8, sw.y - 12, sw.width + 16, 14, 3);
    g.fillStyle(BRASS, 0.9);
    for (let rx = sw.x; rx <= sw.x + sw.width; rx += 30) {
      g.fillCircle(rx, sw.y - 5, 2);
    }
  }

  /** Its cog-hatch on the floor; after the last fall it opens into the exit. */
  private drawCog(sim: SimulationState, cc: CopycatState): void {
    const g = this.props;
    const x = this.homeX;
    const y = COPYCAT.floorY + 2;
    const spinning = cc.mode === 'emerging' || this.entranceT >= 0;
    const spin = this.clock * (spinning ? 4 : 0.3);
    g.fillStyle(0x0b0614, 0.85);
    g.fillEllipse(x, y, 76, 14);
    for (let i = 0; i < 12; i += 1) {
      const a = spin + (i / 12) * Math.PI * 2;
      g.fillStyle(BRASS, 0.9);
      g.fillCircle(x + Math.cos(a) * 40, y + Math.sin(a) * 8, 2.6);
    }
    g.lineStyle(2, BRASS, 0.9);
    g.strokeEllipse(x, y, 72, 12);
    if (!sim.exitUnlocked) return;
    // The gold-and-cyan exit portal, rising out of the cog.
    const rise =
      this.defeatT < 0 ? 1 : Math.min(1, Math.max(0, this.defeatT - 0.8) / 0.6);
    if (rise <= 0) return;
    const ph = 86 * rise;
    const cy = COPYCAT.floorY - ph / 2;
    const l = this.light;
    l.fillStyle(GOLD, 0.16);
    l.fillEllipse(x, cy, 70, ph + 10);
    for (let i = 0; i < 4; i += 1) {
      const k = 1 - i * 0.2;
      l.lineStyle(2.5, i % 2 === 0 ? GOLD : PORTAL_CYAN, 0.75);
      l.strokeEllipse(
        x,
        cy,
        60 * k * (0.9 + 0.1 * Math.sin(this.clock * 5 + i)),
        ph * k
      );
    }
  }

  private drawAutomaton(sim: SimulationState, cc: CopycatState): void {
    const sprite = this.sprite;
    const glow = this.glow;
    if (!sprite || !glow) {
      this.drawPlaceholder(cc);
      return;
    }
    // Defeat: it rises briefly from the hatch edge, collapses and fades.
    if (this.defeatT >= 0) {
      const t = this.defeatT;
      const end =
        DEFEAT_COLLAPSE_SEC + DEFEAT_DISINTEGRATE_SEC + DEFEAT_FADE_SEC;
      if (t >= end) {
        sprite.setVisible(false);
        glow.setVisible(false);
        return;
      }
      this.showFrame(
        t < DEFEAT_COLLAPSE_SEC ? FRAME.collapse : FRAME.disintegrate
      );
      const fade = Math.max(
        0,
        1 -
          (t - DEFEAT_COLLAPSE_SEC - DEFEAT_DISINTEGRATE_SEC) / DEFEAT_FADE_SEC
      );
      sprite
        .setVisible(true)
        .setDepth(15)
        .setPosition(this.defeatX, COPYCAT.floorY)
        .setAlpha(Math.min(1, fade));
      glow.setVisible(false);
      return;
    }
    if (cc.mode === 'down' || cc.mode === 'defeated' || this.awaitingEntrance) {
      sprite.setVisible(false);
      glow.setVisible(false);
      return;
    }

    const running = sim.status === 'running';
    if (Math.abs(cc.x - this.seenX) > 0.01) {
      this.seenX = cc.x;
      this.movedAt = this.clock;
    }
    const moving = running && this.clock - this.movedAt < 0.1;
    const ai = cc.afterimage;
    const entrance = this.entranceFrame();
    let frame: number;
    let alpha = 1;
    if (entrance >= 0) {
      frame = entrance;
      alpha = Math.min(1, this.entranceT / 0.3);
    } else if (cc.mode === 'falling') {
      frame = FRAME.hit;
      alpha = Math.max(0, 1 - (cc.y - COPYCAT.floorY) / 110);
    } else if (cc.mode === 'emerging') {
      const p =
        (sim.tick - cc.emergedAt) /
        (this.duel ? COPY_DUEL.reassembleTicks : COPYCAT.emergeTicks);
      frame = p < 0.6 ? FRAME.emerge : FRAME.rise;
      alpha = Math.min(1, 0.3 + p);
    } else if (this.hitT > 0) {
      frame = FRAME.hit;
    } else if (this.tauntT > 0) {
      frame = FRAME.taunt;
    } else if (ai && running && sim.tick < ai.strikeAt) {
      const half = AFTERIMAGE.telegraph / 2;
      frame = sim.tick - ai.telegraphAt < half ? FRAME.windup : FRAME.charged;
    } else if (ai && running && sim.tick < ai.endAt) {
      frame = FRAME.cast;
    } else if (!cc.onGround) {
      frame = FRAME.rise;
    } else if (this.flickerT > 0) {
      frame = FRAME.clock;
    } else if (cc.phase >= 2 && !moving) {
      frame = FRAME.enraged;
    } else {
      const sec = moving ? WALK_FRAME_SEC : IDLE_FRAME_SEC;
      const loop = FRAME.idle;
      frame = loop[Math.floor(this.clock / sec) % loop.length] ?? 0;
    }
    this.showFrame(frame);

    const bob =
      moving && cc.onGround ? Math.abs(Math.sin(this.clock * 13)) * 2 : 0;
    const shudder =
      this.hitT > 0 ? Math.sin(this.clock * 70) * 6 * (this.hitT / 0.45) : 0;
    const faceLeft = cc.facing < 0;
    sprite
      .setVisible(true)
      .setFlipX(faceLeft)
      .setPosition(cc.x + shudder, cc.y - bob)
      .setAlpha(alpha)
      // Into the pit: behind the floor so the shaft swallows it.
      .setDepth(cc.mode === 'falling' ? 9.6 : 15);
    glow
      .setFlipX(faceLeft)
      .setPosition(cc.x + shudder, cc.y - bob)
      .setDepth(cc.mode === 'falling' ? 9.55 : 14.9);

    // Rim light: magenta edges in phase 3 (its touch kills), gold on the
    // Afterimage wind-up, a faint violet otherwise.
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    let glowColor = 0x8a6fd6;
    let glowAlpha = 0.18;
    if (ai && running && sim.tick < ai.strikeAt) {
      glowColor =
        sim.tick - ai.telegraphAt < AFTERIMAGE.telegraph / 2 ? GOLD : MAGENTA;
      glowAlpha = 0.6;
    } else if (cc.phase >= 2 && cc.mode === 'active') {
      glowColor = MAGENTA;
      glowAlpha = 0.45 + 0.3 * pulse;
    }
    glow
      .setVisible(cc.mode !== 'falling')
      .setTint(glowColor)
      .setAlpha(glowAlpha * alpha);

    // Distinct dark-silver mirror aura & crimson optical visor gleam on the Copycat.
    if (running && cc.mode !== 'falling' && this.defeatT < 0) {
      const m = this.mirrorPoint(cc);
      // Faded in with the figure (entrance, rising from the floor).
      this.light.lineStyle(2, 0xc9d6ff, (0.28 + 0.14 * pulse) * alpha);
      this.light.strokeEllipse(
        cc.x,
        cc.y - this.figure * 0.5,
        58,
        this.figure + 10
      );
      this.light.fillStyle(0xff2a55, (0.65 + 0.25 * pulse) * alpha);
      this.light.fillCircle(m.x + cc.facing * 2, m.y, 4.5);
    }
  }

  /** The entrance frame right now, or -1 once the entrance has played. */
  private entranceFrame(): number {
    if (this.entranceT < 0) return -1;
    if (!this.roared && this.entranceT >= ROAR_AT_SEC) this.onRoar();
    let t = this.entranceT;
    for (const [frame, sec] of ENTRANCE) {
      if (t < sec) return frame;
      t -= sec;
    }
    this.entranceT = -1;
    return -1;
  }

  /** Without its sheet: a slim slate-and-brass mannequin with a mirror. */
  private drawPlaceholder(cc: CopycatState): void {
    if (cc.mode === 'down' || cc.mode === 'defeated' || this.defeatT >= 0) {
      return;
    }
    const g = this.front;
    const x = cc.x;
    const top = cc.y - COPYCAT.height;
    g.fillStyle(0x6f7bb0, 1);
    g.fillRect(x - 10, top + 30, 20, 40);
    g.fillStyle(0xc19a4b, 1);
    g.fillRect(x - 8, top + 70, 5, 26);
    g.fillRect(x + 3, top + 70, 5, 26);
    g.fillStyle(0x5a4f9a, 1);
    g.fillEllipse(x, top + 16, 26, 32);
    g.lineStyle(3, BRASS, 1);
    g.strokeEllipse(x, top + 16, 26, 32);
  }

  /** Where its mirror face is (copy-thread origin). */
  private mirrorPoint(cc: CopycatState): { x: number; y: number } {
    return {
      x: cc.x + cc.facing * this.figure * 0.1,
      y: cc.y - this.figure * 0.83,
    };
  }

  /** Telegraph: a magenta outline on the floor; strike: the magenta double. */
  private drawAfterimage(sim: SimulationState, cc: CopycatState): void {
    const ai = cc.afterimage;
    const double = this.double;
    const doubleGlow = this.doubleGlow;
    const running = sim.status === 'running' || sim.failCause === 'copycat';
    if (!ai || !running || sim.tick >= ai.endAt) {
      double?.setVisible(false);
      doubleGlow?.setVisible(false);
      return;
    }
    const g = this.front;
    const left = ai.x - AFTERIMAGE.halfWidth;
    const top = COPYCAT.floorY - AFTERIMAGE.height;
    const telegraph = sim.tick < ai.strikeAt;
    const p = telegraph
      ? (sim.tick - ai.telegraphAt) / AFTERIMAGE.telegraph
      : 1;
    // Floor glow under the outline.
    g.fillStyle(MAGENTA, telegraph ? 0.12 + 0.25 * p : 0.4);
    g.fillEllipse(ai.x, COPYCAT.floorY, 60 + 10 * p, 10);
    if (telegraph) {
      // A dashed outline of the double's box, the exact kill zone.
      const flicker = Math.floor(sim.tick / 4) % 2 === 0 ? 1 : 0.65;
      g.lineStyle(2, MAGENTA, (0.4 + 0.5 * p) * flicker);
      const dash = 8;
      const edge = (x1: number, y1: number, x2: number, y2: number): void => {
        const len = Math.hypot(x2 - x1, y2 - y1);
        for (let d = 0; d < len; d += dash * 2) {
          const t1 = d / len;
          const t2 = Math.min(1, (d + dash) / len);
          g.lineBetween(
            x1 + (x2 - x1) * t1,
            y1 + (y2 - y1) * t1,
            x1 + (x2 - x1) * t2,
            y1 + (y2 - y1) * t2
          );
        }
      };
      const right = left + AFTERIMAGE.halfWidth * 2;
      edge(left, top, right, top);
      edge(right, top, right, COPYCAT.floorY);
      edge(right, COPYCAT.floorY, left, COPYCAT.floorY);
      edge(left, COPYCAT.floorY, left, top);
      double?.setVisible(false);
      if (doubleGlow) {
        const key = `boss-${SHEET}-g${FRAME.idle[0]}`;
        if (doubleGlow.texture.key !== key) doubleGlow.setTexture(key);
        doubleGlow
          .setVisible(true)
          .setFlipX(false)
          .setPosition(ai.x, COPYCAT.floorY)
          .setTint(MAGENTA)
          .setAlpha(0.2 + 0.55 * p * flicker);
      }
      return;
    }
    // The double stands for its 24 ticks, fading at the end.
    const fade = 1 - (sim.tick - ai.strikeAt) / AFTERIMAGE.active;
    g.lineStyle(2, MAGENTA_EDGE, 0.8 * fade);
    g.strokeRect(left, top, AFTERIMAGE.halfWidth * 2, AFTERIMAGE.height);
    if (double && doubleGlow) {
      const key = `boss-${SHEET}-f${FRAME.idle[0]}`;
      if (double.texture.key !== key) double.setTexture(key);
      double
        .setVisible(true)
        .setFlipX(false)
        .setPosition(ai.x, COPYCAT.floorY)
        .setAlpha(0.8 * Math.max(0.3, fade));
      doubleGlow
        .setVisible(true)
        .setPosition(ai.x, COPYCAT.floorY)
        .setTint(MAGENTA_EDGE)
        .setAlpha(0.9 * fade);
    } else {
      g.fillStyle(MAGENTA, 0.6 * fade);
      g.fillRect(left, top, AFTERIMAGE.halfWidth * 2, AFTERIMAGE.height);
    }
  }

  /** The copy thread: a beaded magenta line from its mirror to its leader. */
  private drawThread(sim: SimulationState, cc: CopycatState): void {
    if (sim.status !== 'running') return;
    if (cc.mode !== 'active' && cc.mode !== 'emerging') return;
    if (this.entranceT >= 0 || this.awaitingEntrance) return;
    // Daily 43: mid-jump the thread is loose (its face is open instead).
    if (this.duel && duelFaceOpen(sim, cc)) return;
    const leader: ActorState | undefined =
      cc.leader === -1 ? sim.player : sim.ghosts[cc.leader];
    if (!leader?.alive) return;
    const from = this.mirrorPoint(cc);
    // Phase 3: it follows where its leader stood a second ago.
    const delayed = cc.phase >= 2;
    const to = delayed
      ? {
          x: MIRROR_AXIS * 2 - cc.targetX,
          y: COPYCAT.floorY - ACTOR_HEIGHT / 2,
        }
      : { x: leader.x + ACTOR_WIDTH / 2, y: leader.y + 8 };
    const g = this.front;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const sag = Math.min(40, len * 0.08);
    const at = (t: number): { x: number; y: number } => ({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * sag,
    });
    // Daily 43's thread is brass; stage 8's magenta.
    const threadColor = this.duel ? BRASS_LIGHT : MAGENTA;
    g.lineStyle(1.4, threadColor, cc.mode === 'emerging' ? 0.25 : 0.55);
    g.beginPath();
    const steps = 18;
    for (let i = 0; i <= steps; i += 1) {
      const p = at(i / steps);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.strokePath();
    // Diamond beads drifting along the thread toward the mirror.
    const beads = Math.max(2, Math.floor(len / 70));
    for (let i = 0; i < beads; i += 1) {
      const t = 1 - ((i / beads + this.clock * 0.35) % 1);
      const p = at(t);
      g.fillStyle(threadColor, 0.85);
      g.fillTriangle(p.x, p.y - 4, p.x + 3, p.y, p.x - 3, p.y);
      g.fillTriangle(p.x - 3, p.y, p.x + 3, p.y, p.x, p.y + 4);
    }
    // The mirror shows who it copies (you white, echoes in their colour).
    const tint =
      cc.leader === -1 ? 0xffffff : cc.leader % 2 === 0 ? 0x7fe7ff : 0xc77dff;
    this.light.fillStyle(tint, 0.3 + 0.15 * Math.sin(this.clock * 7));
    this.light.fillEllipse(from.x, from.y, 14, 18);
    if (delayed) {
      // A faint marker where the leader stood 60 ticks ago.
      g.lineStyle(1.5, MAGENTA, 0.6);
      g.strokeEllipse(to.x, COPYCAT.floorY - 1, 30, 8);
      g.lineBetween(
        leader.x + ACTOR_WIDTH / 2,
        leader.y + ACTOR_HEIGHT - 2,
        to.x,
        COPYCAT.floorY - 2
      );
    }
  }

  /**
   * Daily 43: the furnace under its crumble lid. Its coals glow dull red
   * while cold, white-orange while lit (its face broken and the bellows
   * held, after its first fall).
   */
  private drawFurnace(
    sim: SimulationState,
    cc: CopycatState,
    duel: CopycatDuelDef
  ): void {
    const lid = this.level.platforms.find((p) => p.id === duel.lidId);
    if (!lid) return;
    const d = cc.duel;
    const lit =
      Boolean(d?.coldTaken && d.faceBroken) &&
      Boolean(sim.activeSwitches[duel.bellowsId]);
    const g = this.pits;
    const top = lid.y + lid.height;
    g.fillStyle(0x07040d, 1);
    g.fillRect(lid.x, top, lid.width, 540 - top);
    const flicker = 0.75 + 0.25 * Math.sin(this.clock * (lit ? 11 : 3));
    const coal = lit ? 0xffb347 : 0x8a2a1c;
    for (let i = 0; i < 4; i += 1) {
      const k = 1 - i * 0.22;
      g.fillStyle(
        i === 0 && lit ? 0xfff1d0 : coal,
        (lit ? 0.5 : 0.28) * k * flicker
      );
      g.fillEllipse(lid.x + lid.width / 2, 540 - 6, lid.width * k, 40 * k);
    }
    if (lit) {
      this.light.fillStyle(0xffb347, 0.12 * flicker);
      this.light.fillRect(lid.x, top, lid.width, 540 - top);
    }
  }

  /** Daily 43: its open mirror face, a gold rim that drains as it closes. */
  private drawFace(sim: SimulationState, cc: CopycatState): void {
    if (!duelFaceOpen(sim, cc) || !cc.duel) return;
    const face = duelFacePoint(cc);
    const left = Math.max(0, cc.duel.rethreadUntil - sim.tick);
    const frac = left / COPY_DUEL.rethreadTicks;
    const r = COPY_DUEL.face.r;
    const pulse = 0.6 + 0.4 * Math.sin(this.clock * 12);
    this.light.fillStyle(GOLD, 0.25 * pulse);
    this.light.fillCircle(face.x, face.y, r);
    this.light.lineStyle(3, GOLD, 0.9);
    this.light.beginPath();
    this.light.arc(
      face.x,
      face.y,
      r + 3,
      -Math.PI / 2,
      -Math.PI / 2 + frac * Math.PI * 2,
      false
    );
    this.light.strokePath();
  }

  /** Daily 43: its mirrored bolts, brass darts flying back at the shooter. */
  private drawBolts(cc: CopycatState): void {
    const g = this.front;
    for (const bolt of cc.duel?.bolts ?? []) {
      const dir = Math.sign(bolt.vx) || 1;
      g.lineStyle(3, BRASS_LIGHT, 0.95);
      g.lineBetween(bolt.x - dir * 18, bolt.y, bolt.x, bolt.y);
      g.fillStyle(GOLD, 1);
      g.fillTriangle(
        bolt.x + dir * 6,
        bolt.y,
        bolt.x,
        bolt.y - 4,
        bolt.x,
        bolt.y + 4
      );
    }
  }

  private onRoar(): void {
    this.roared = true;
    soundManager.playBossRoar();
    this.scene.cameras.main.shake(420, 0.006);
    this.waves.push({
      x: this.homeX,
      y: COPYCAT.floorY - this.figure * 0.6,
      age: 0,
      radius: 300,
      color: MAGENTA,
    });
    this.burst(
      this.homeX,
      COPYCAT.floorY - this.figure * 0.6,
      22,
      MAGENTA,
      180
    );
  }

  private drawWaves(dtSec: number): void {
    const g = this.light;
    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      const w = this.waves[i]!;
      w.age += dtSec;
      const t = w.age / 0.6;
      if (t >= 1) {
        this.waves.splice(i, 1);
        continue;
      }
      g.lineStyle(5 * (1 - t) + 1, w.color, 0.8 * (1 - t));
      g.strokeCircle(w.x, w.y, 12 + t * w.radius);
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
      s.vy += 260 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      g.fillStyle(s.color, 0.9 * (1 - s.age / s.life));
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
      const a = -Math.PI * (0.1 + 0.8 * Math.random());
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.5 + Math.random() * 0.5,
        size: 1.5 + Math.random() * 2,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }
  }

  /** A tag at a world point that floats away. */
  private floatLabelAt(
    text: string,
    x: number,
    y: number,
    color: string
  ): void {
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
      y: label.y - 30,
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
    this.pits.destroy();
    this.props.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite?.destroy();
    this.glow?.destroy();
    this.double?.destroy();
    this.doubleGlow?.destroy();
  }
}
