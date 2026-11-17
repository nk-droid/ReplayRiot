import * as Phaser from 'phaser';
import type { OrreryPower } from '../../shared/bosses';
import type { LevelDef } from '../../shared/levels';
import {
  ORRERY_GRIP,
  orreryAim,
  orreryAtPointer,
  orreryClutchLive,
  orreryPerch,
  orreryPhase,
  orreryPower,
  wrapDeg,
  type OrreryPhaseDef,
  type OrreryShot,
} from '../../shared/orrery';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { bossFrameMeta } from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';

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

/** An arrow streaking along its (already resolved) line. */
type Tracer = { shot: OrreryShot; age: number; dur: number; landed: boolean };

const SHEET = 'orrery-archer';
const STAR = 0x9ff3ff;
const LOCK = 0xff3048;
const GOLD = 0xffd166;
const BRASS = 0xb8893a;
const BRASS_DARK = 0x5a3f16;
const BRASS_LIGHT = 0xe3b85a;
const EMBER = 0xff8a3c;

/**
 * Prop art cut from the props sheet (`orrery-archer-props-2k.jpg`): each a
 * trimmed PNG on alpha, loaded the first time the arena is built.
 */
const PROPS = {
  hub: 'assets/bosses/orrery-hub.png',
  gear: 'assets/bosses/orrery-gear.png',
  deck: 'assets/bosses/orrery-deck.png',
  counterweight: 'assets/bosses/orrery-counterweight.png',
  planet: 'assets/bosses/orrery-planet.png',
  bow: 'assets/bosses/orrery-bow.png',
} as const;
type PropId = keyof typeof PROPS;
const propKey = (id: PropId): string => `orrery-prop-${id}`;

/** Main-sheet cells used for its moods (the sheet's own order). */
const FRAME = {
  idle: [3, 11],
  track: 4,
  locked: 5,
  fanLocked: 8,
  loose: 7,
  fanLoose: 6,
  stalled: 2,
  hit: 1,
  falling: [12, 13, 14],
  gone: 15,
} as const;

/** World sizes (≤ half the art's px, so nothing is upscaled). */
const HUB_SIZE = 140;
const GEAR_SIZE = 120;
const DECK_W = 92;
const PLANET_W = 92;
const BOW_W = 120;
const WEIGHT_W = 44;

/**
 * Stage 23's boss on stage: the orrery (its hub, the turning arm, the perch
 * deck with its gimbal pin or counterweight latch), the Archer riding the
 * deck and drawing on whoever it watches (a dotted cyan aim line while it
 * tracks, solid red once locked), its arrows streaking along the lines the
 * engine resolved, the brake shoe biting the hub, the brass pointer the
 * perch must reach, the planets, the decoy star, and the fall into the
 * gears with the Meridian Bow left on the empty deck. Presentation only.
 */
export class OrreryStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly arm: Phaser.GameObjects.Graphics;
  private readonly fore: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly power: OrreryPower | null;
  private readonly def: OrreryPhaseDef | null;
  private readonly phase: number;
  private sprite: Phaser.GameObjects.Image | null = null;
  private props = new Map<PropId, Phaser.GameObjects.Image>();
  private planets = new Map<string, Phaser.GameObjects.Image>();
  private gears: Phaser.GameObjects.Image[] = [];
  private frame = -1;
  private clock = 0;
  private seenShots = new WeakSet<OrreryShot>();
  private tracers: Tracer[] = [];
  private sparks: Spark[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private awaitingEntrance = false;
  private entranceT = -1;
  private hitT = 0;
  private tauntT = 0;
  private brokenT = -1;
  /** The defeat: riding the arm down, then the fall into the gears. */
  private swingT = -1;
  private fallT = -1;
  private fallFrom: Point = { x: 0, y: 0 };
  /** The counterweight dropping after the kick. */
  private weightT = -1;
  private weightFrom: Point = { x: 0, y: 0 };
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    sim: SimulationState,
    private readonly labelScale: () => number
  ) {
    const level: LevelDef = sim.level;
    this.power = orreryPower(level);
    this.phase = sim.orrery?.phase ?? 0;
    this.def = orreryPhase(level, this.phase);
    this.back = scene.add.graphics().setDepth(8.2);
    this.arm = scene.add.graphics().setDepth(8.8);
    this.fore = scene.add.graphics().setDepth(13.9);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    const meta = bossFrameMeta[SHEET] ?? null;
    const placement = level.boss;
    if (meta && placement && scene.textures.exists(`boss-${SHEET}-f0`)) {
      this.sprite = scene.add
        .image(placement.x, placement.y, `boss-${SHEET}-f0`)
        .setOrigin(0.5, meta.baseline / meta.height)
        .setScale(placement.height / Math.max(1, meta.figureHeight))
        .setDepth(13.8);
    }
    this.loadProps();
  }

  // ── Art ────────────────────────────────────────────────────────────────

  /** Loads the prop art once (it stays cached for later visits). */
  private loadProps(): void {
    const missing = (Object.keys(PROPS) as PropId[]).filter(
      (id) => !this.scene.textures.exists(propKey(id))
    );
    if (missing.length === 0) {
      this.buildProps();
      return;
    }
    for (const id of missing) this.scene.load.image(propKey(id), PROPS[id]);
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, () => {
      if (!this.destroyed) this.buildProps();
    });
    this.scene.load.start();
  }

  private addProp(
    id: PropId,
    width: number,
    depth: number
  ): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(propKey(id))) return null;
    const img = this.scene.add.image(0, 0, propKey(id)).setDepth(depth);
    img.setScale(width / Math.max(1, img.width));
    this.props.set(id, img);
    return img;
  }

  private buildProps(): void {
    if (!this.power) return;
    const hub = this.addProp('hub', HUB_SIZE, 8.6);
    hub?.setPosition(this.power.hub.x, this.power.hub.y);
    this.addProp('deck', DECK_W, 13.6)?.setOrigin(0.5, 0.06);
    if (this.def?.takedown?.kind === 'latch') {
      this.addProp('counterweight', WEIGHT_W, 13.5)?.setOrigin(0.5, 0);
    }
    this.addProp('bow', BOW_W, 18.5)?.setVisible(false);
    // The drive gears turning in the pit under the catwalk.
    for (const [x, dir] of [
      [600, 1],
      [720, -1],
      [840, 1],
    ] as const) {
      if (!this.scene.textures.exists(propKey('gear'))) break;
      const g = this.scene.add
        .image(x, 772, propKey('gear'))
        .setDepth(9.2)
        .setAlpha(0.9);
      g.setScale(GEAR_SIZE / Math.max(1, g.width));
      g.setData('dir', dir);
      this.gears.push(g);
    }
    for (const id of this.def?.planets ?? []) {
      if (!this.scene.textures.exists(propKey('planet'))) break;
      const img = this.scene.add.image(0, 0, propKey('planet')).setDepth(14.2);
      img.setScale(PLANET_W / Math.max(1, img.width));
      this.planets.set(id, img);
    }
  }

  private showFrame(index: number): void {
    if (!this.sprite || index === this.frame) return;
    const key = `boss-${SHEET}-f${index}`;
    if (!this.scene.textures.exists(key)) return;
    this.frame = index;
    this.sprite.setTexture(key);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: it lifts its bow. */
  public taunt(): void {
    if (this.swingT >= 0 || this.fallT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind] = ev.split(':');
    const perch = this.perch(sim);
    if (kind === 'orrery-draw') {
      soundManager.playClockTick();
    } else if (kind === 'orrery-loose') {
      soundManager.playArrowFire();
    } else if (kind === 'orrery-planet') {
      soundManager.playDrawbridgeSlam();
      soundManager.playBossHit();
      this.hitT = 0.35;
      this.scene.cameras.main.shake(160, 0.004);
      for (const x of [600, 840]) this.burst(x, 740, 18, GOLD, 220);
    } else if (
      kind === 'switch-on' &&
      ev.endsWith(this.def?.brakeSwitch ?? '#')
    ) {
      soundManager.playCrumbleShake();
      if (this.power)
        this.burst(this.power.hub.x, this.power.hub.y + 50, 22, EMBER, 260);
      this.floatLabel(
        'Braked',
        this.power?.hub.x ?? 720,
        (this.power?.hub.y ?? 380) - 60,
        '#ffb36b'
      );
    } else if (kind === 'orrery-jolt') {
      soundManager.playDrawbridgeSlam();
      this.scene.cameras.main.shake(140, 0.004);
      if (this.power) {
        this.burst(this.power.hub.x, this.power.hub.y, 24, EMBER, 240);
      }
    } else if (kind === 'orrery-clutch') {
      soundManager.playBossHit();
      const c = this.def?.clutch;
      if (c) {
        this.burst(c.x, c.y - 30, 28, GOLD, 260);
        this.floatLabel('Clutch thrown!', c.x, c.y - 70, '#ffd166');
      }
    } else if (kind === 'orrery-pin') {
      soundManager.playBossHit();
      this.hitT = 0.5;
      if (perch) {
        this.burst(perch.x - 36, perch.y - 10, 28, GOLD, 280);
        this.floatLabel('Pin pulled!', perch.x, perch.y - 70, '#ffd166');
      }
    } else if (kind === 'orrery-kick') {
      soundManager.playBossHit();
      this.hitT = 0.5;
      this.weightT = 0;
      if (perch) {
        this.weightFrom = { x: perch.x + 30, y: perch.y + 14 };
        this.burst(perch.x + 36, perch.y, 28, GOLD, 280);
        this.floatLabel(
          'Latch kicked! Get off!',
          perch.x,
          perch.y - 70,
          '#ffd166'
        );
      }
    } else if (kind === 'orrery-swing') {
      soundManager.playBossRoar();
      this.swingT = 0;
    } else if (kind === 'orrery-defeated') {
      soundManager.playBossDefeat();
      this.fallT = 0;
      this.fallFrom = perch ?? { x: 720, y: 640 };
      this.scene.cameras.main.shake(260, 0.006);
      this.burst(720, 760, 40, EMBER, 320);
    } else if (kind === 'orrery-bow') {
      const bow = sim.orrery?.bow;
      if (bow) this.burst(bow.x, bow.y, 30, STAR, 240);
    } else if (kind === 'orrery-bow-taken') {
      soundManager.playKeyPickup();
      const bow = sim.orrery?.bow;
      if (bow) {
        this.burst(bow.x, bow.y, 40, STAR, 300);
        this.floatLabel('The Meridian Bow', bow.x, bow.y - 50, '#9ff3ff');
      }
    } else if (kind === 'orrery-fling') {
      soundManager.playCloneShatter();
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  private perch(sim: SimulationState): Point | null {
    const oa = sim.orrery;
    return oa && this.power ? orreryPerch(this.power, oa.angle) : null;
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    const oa = sim.orrery;
    const power = this.power;
    const def = this.def;
    if (!oa || !power || !def) return;
    this.clock += dtSec;
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.swingT >= 0) this.swingT += dtSec;
    if (this.fallT >= 0) this.fallT += dtSec;
    if (this.weightT >= 0) this.weightT += dtSec;
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.tauntT = Math.max(0, this.tauntT - dtSec);

    // New releases become tracers (the line is already resolved).
    for (const shot of oa.shots) {
      if (this.seenShots.has(shot)) continue;
      this.seenShots.add(shot);
      if (shot.tick < sim.tick - 3) continue;
      const len = Math.hypot(shot.to.x - shot.from.x, shot.to.y - shot.from.y);
      this.tracers.push({
        shot,
        age: 0,
        dur: Math.max(0.08, Math.min(0.35, len / 2400)),
        landed: false,
      });
    }

    const perch = orreryPerch(power, oa.angle);
    this.back.clear();
    this.arm.clear();
    this.fore.clear();
    this.light.clear();

    this.drawPath(def, power, oa.braked && orreryAtPointer(oa, def));
    this.drawDecoyStar(def);
    this.drawClutch(sim, def);
    this.drawArm(power, perch, oa.braked);
    this.drawGears(dtSec, oa.braked || oa.defeated);
    this.placeProps(sim, perch);
    this.drawGrip(sim, def, power);
    this.placeArcher(sim, perch, dtSec);
    this.drawAim(sim);
    this.drawTracers(dtSec);
    this.drawSparks(dtSec);
    void view;
  }

  /** The arm's circle (faint) and the brass pointer the perch must reach. */
  private drawPath(
    def: OrreryPhaseDef,
    power: OrreryPower,
    live: boolean
  ): void {
    const g = this.back;
    const { radius } = power;
    if (def.degPerTick) {
      g.lineStyle(1.5, BRASS_LIGHT, 0.16);
      for (let a = 0; a < 360; a += 6) {
        const p = orreryPerch(power, a);
        const q = orreryPerch(power, a + 3);
        g.lineBetween(p.x, p.y, q.x, q.y);
      }
    }
    const td = def.takedown;
    if (!td) return;
    const mid = (td.fromDeg + td.toDeg) / 2;
    const tip = orreryPerch({ ...power, radius: radius + 70 }, mid);
    const base = orreryPerch({ ...power, radius: radius + 104 }, mid);
    const side = orreryPerch({ ...power, radius: radius + 96 }, mid + 5);
    const side2 = orreryPerch({ ...power, radius: radius + 96 }, mid - 5);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    g.fillStyle(live ? GOLD : BRASS, live ? 0.75 + 0.25 * pulse : 0.85);
    g.fillTriangle(tip.x, tip.y, side.x, side.y, side2.x, side2.y);
    g.lineStyle(3, BRASS_DARK, 0.9);
    g.lineBetween(
      base.x,
      base.y,
      (side.x + side2.x) / 2,
      (side.y + side2.y) / 2
    );
    // The window on the circle, in gold.
    g.lineStyle(4, live ? GOLD : BRASS_LIGHT, live ? 0.7 : 0.3);
    for (let a = td.fromDeg; a < td.toDeg; a += 2) {
      const p = orreryPerch(power, a);
      const q = orreryPerch(power, Math.min(td.toDeg, a + 2));
      g.lineBetween(p.x, p.y + 8, q.x, q.y + 8);
    }
    if (live) {
      this.light.fillStyle(GOLD, 0.25 * pulse);
      this.light.fillCircle(tip.x, tip.y, 16);
    }
  }

  /** The gold star inlay behind the ring post. */
  private drawDecoyStar(def: OrreryPhaseDef): void {
    const s = def.decoyStar;
    if (!s) return;
    const g = this.back;
    g.fillStyle(GOLD, 0.85);
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 14 : 6;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(
        new Phaser.Math.Vector2(
          s.x + Math.cos(a) * r,
          s.y - 1 + Math.sin(a) * r * 0.35
        )
      );
    }
    g.fillPoints(pts, true);
    this.light.fillStyle(GOLD, 0.12 + 0.08 * Math.sin(this.clock * 3));
    this.light.fillEllipse(s.x, s.y - 2, 50, 12);
  }

  /** Phase 1's gear clutch in the east niche: gold once it will engage. */
  private drawClutch(sim: SimulationState, def: OrreryPhaseDef): void {
    const c = def.clutch;
    if (!c) return;
    const live = orreryClutchLive(sim, def);
    const g = this.fore;
    g.fillStyle(0x2b2838, 1);
    g.fillRect(c.x - 12, c.y - 12, 24, 12);
    g.lineStyle(4, live ? GOLD : BRASS, 1);
    const tilt = live ? Math.sin(this.clock * 6) * 2 : 0;
    g.lineBetween(c.x, c.y - 10, c.x - 10 + tilt, c.y - 40);
    g.fillStyle(live ? GOLD : BRASS_LIGHT, 1);
    g.fillCircle(c.x - 10 + tilt, c.y - 42, 5);
    if (live) {
      this.light.fillStyle(GOLD, 0.25 + 0.15 * Math.sin(this.clock * 8));
      this.light.fillCircle(c.x - 6, c.y - 30, 18);
    }
  }

  /** The brass girder from the hub to the perch, and the brake shoe. */
  private drawArm(power: OrreryPower, perch: Point, braked: boolean): void {
    const g = this.arm;
    const { hub } = power;
    g.lineStyle(14, BRASS_DARK, 1);
    g.lineBetween(hub.x, hub.y, perch.x, perch.y + 10);
    g.lineStyle(8, BRASS, 1);
    g.lineBetween(hub.x, hub.y, perch.x, perch.y + 10);
    g.lineStyle(2, BRASS_LIGHT, 0.9);
    g.lineBetween(hub.x, hub.y - 2, perch.x, perch.y + 8);
    // Constellation rivets along it.
    g.fillStyle(GOLD, 0.95);
    for (let f = 0.25; f < 0.95; f += 0.17) {
      g.fillCircle(
        hub.x + (perch.x - hub.x) * f,
        hub.y + (perch.y + 10 - hub.y) * f,
        2.2
      );
    }
    if (!this.props.get('hub')) {
      g.fillStyle(BRASS, 1);
      g.fillCircle(hub.x, hub.y, HUB_SIZE / 2 - 10);
      g.fillStyle(GOLD, 1);
      g.fillCircle(hub.x, hub.y, 14);
    }
    if (braked) {
      // The iron brake shoe clamped on the hub's rim.
      const jitter = Math.sin(this.clock * 40) * 1.2;
      this.fore.fillStyle(0x2b2838, 1);
      this.fore.fillRect(
        hub.x - 22 + jitter,
        hub.y + HUB_SIZE / 2 - 18,
        44,
        22
      );
      this.fore.lineStyle(2, EMBER, 0.8);
      this.fore.strokeRect(
        hub.x - 22 + jitter,
        hub.y + HUB_SIZE / 2 - 18,
        44,
        22
      );
    }
  }

  private drawGears(dtSec: number, still: boolean): void {
    for (const g of this.gears) {
      if (!still) g.rotation += dtSec * 0.6 * Number(g.getData('dir') ?? 1);
    }
  }

  /** Hub, deck, counterweight, planets and the bow follow the engine. */
  private placeProps(sim: SimulationState, perch: Point): void {
    const oa = sim.orrery!;
    const hub = this.props.get('hub');
    if (hub) hub.rotation = (wrapDeg(oa.angle) * Math.PI) / 180;
    const deck = this.props.get('deck');
    if (deck) {
      deck.setPosition(perch.x, perch.y);
      deck.setTint(
        oa.kickedAt >= 0 && Math.sin(this.clock * 18) > 0 ? LOCK : 0xffffff
      );
    } else {
      this.fore.fillStyle(BRASS, 1);
      this.fore.fillRect(perch.x - 40, perch.y, 80, 16);
    }
    const weight = this.props.get('counterweight');
    if (weight) {
      if (this.weightT < 0) {
        weight.setPosition(perch.x + 26, perch.y + 12);
      } else {
        const t = this.weightT;
        weight.setPosition(
          this.weightFrom.x,
          this.weightFrom.y + 300 * t * t + 40 * t
        );
        weight.setAlpha(Math.max(0, 1 - t / 1.4));
      }
    }
    for (const [id, img] of this.planets) {
      const c = sim.crates.find((cr) => cr.id === id);
      img.setVisible(Boolean(c));
      if (c) img.setPosition(c.x + c.size / 2, c.y + c.size / 2);
    }
    const bow = this.props.get('bow');
    if (bow) {
      const at = oa.bow;
      bow.setVisible(Boolean(at) && !oa.bowTaken);
      if (at) {
        bow.setPosition(at.x, at.y - 14 + Math.sin(this.clock * 3) * 2);
        bow.setRotation(-0.6);
        this.light.fillStyle(STAR, 0.18 + 0.1 * Math.sin(this.clock * 5));
        if (!oa.bowTaken) this.light.fillCircle(at.x, at.y - 14, 34);
      }
    }
  }

  /** The gimbal pin (west end) or the counterweight latch (east end). */
  private drawGrip(
    sim: SimulationState,
    def: OrreryPhaseDef,
    power: OrreryPower
  ): void {
    const td = def.takedown;
    const oa = sim.orrery!;
    if (!td || oa.kickedAt >= 0 || oa.defeated) return;
    const perch = orreryPerch(power, oa.angle);
    const x =
      td.kind === 'pin'
        ? perch.x - 40 + ORRERY_GRIP.w / 2
        : perch.x + 40 - ORRERY_GRIP.w / 2;
    const live = orreryAtPointer(oa, def);
    const g = this.fore;
    g.lineStyle(4, live ? GOLD : BRASS, 1);
    if (td.kind === 'pin') {
      g.lineBetween(x, perch.y - 22, x, perch.y + 4);
      g.lineBetween(x - 8, perch.y - 22, x + 8, perch.y - 22);
    } else {
      g.strokeCircle(x, perch.y - 6, 6);
      g.lineBetween(x, perch.y, x, perch.y + 12);
    }
    if (live) {
      this.light.fillStyle(GOLD, 0.3 + 0.2 * Math.sin(this.clock * 10));
      this.light.fillCircle(x, perch.y - 12, 14);
    }
  }

  /** The Archer on its deck: its mood, facing, the fall. */
  private placeArcher(sim: SimulationState, perch: Point, dtSec: number): void {
    const sprite = this.sprite;
    const oa = sim.orrery!;
    if (!sprite) {
      // No sheet: a brass silhouette so the fight still reads.
      if (this.fallT < 0) {
        this.fore.fillStyle(0xece6f4, 1);
        this.fore.fillRect(perch.x - 8, perch.y - 60, 16, 60);
        this.fore.fillStyle(oa.draw?.locked ? LOCK : STAR, 1);
        this.fore.fillCircle(perch.x + 6, perch.y - 52, 4);
      }
      return;
    }
    sprite.setVisible(!this.awaitingEntrance);
    if (this.fallT >= 0) {
      // Torn off the gimbal and into the gears.
      const t = this.fallT;
      const frames = FRAME.falling;
      this.showFrame(
        t < 0.9
          ? (frames[Math.min(frames.length - 1, Math.floor(t / 0.3))] ??
              FRAME.gone)
          : FRAME.gone
      );
      sprite.setPosition(this.fallFrom.x, this.fallFrom.y + 260 * t * t);
      sprite.setRotation(t * 2.2);
      sprite.setAlpha(Math.max(0, 1 - t / 1.2));
      return;
    }
    sprite.setPosition(perch.x, perch.y);
    sprite.setRotation(
      this.swingT >= 0 ? Math.sin(this.swingT * 20) * 0.15 : 0
    );
    if (this.entranceT >= 0 && this.entranceT < 1.2) {
      sprite.setAlpha(Math.min(1, this.entranceT / 0.5));
    } else {
      sprite.setAlpha(1);
    }
    // It faces whoever it watches.
    const target =
      oa.focus === -1
        ? sim.player
        : oa.focus >= 0
          ? sim.ghosts[oa.focus]
          : null;
    if (target) sprite.setFlipX(target.x + ACTOR_WIDTH / 2 < perch.x);
    const fan = (this.def?.fan ?? 1) > 1;
    const loosed =
      oa.shots.length > 0 &&
      sim.tick - oa.shots[oa.shots.length - 1]!.tick < 10;
    let frame: number;
    if (
      this.swingT >= 0 ||
      this.hitT > 0 ||
      (this.brokenT >= 0 && this.brokenT < 1)
    ) {
      frame = this.swingT >= 0 ? FRAME.falling[0] : FRAME.hit;
    } else if (this.tauntT > 0 || (this.entranceT >= 0 && this.entranceT < 1)) {
      frame = FRAME.loose;
    } else if (oa.braked) {
      frame = FRAME.stalled;
    } else if (loosed) {
      frame = fan ? FRAME.fanLoose : FRAME.loose;
    } else if (oa.draw && oa.draw.target !== -2) {
      frame = oa.draw.locked
        ? fan
          ? FRAME.fanLocked
          : FRAME.locked
        : FRAME.track;
    } else {
      frame =
        FRAME.idle[Math.floor(this.clock / 0.45) % FRAME.idle.length] ?? 3;
    }
    this.showFrame(frame);
    sprite.setTint(oa.braked ? 0xb8c2d8 : 0xffffff);
    void dtSec;
  }

  /** Dotted cyan while it tracks, solid red once locked (fans: three). */
  private drawAim(sim: SimulationState): void {
    const aim = orreryAim(sim, ACTOR_WIDTH, ACTOR_HEIGHT);
    if (!aim) return;
    const g = this.light;
    const dx = aim.to.x - aim.from.x;
    const dy = aim.to.y - aim.from.y;
    const fan = this.def?.fan ?? 1;
    const spread = ((this.def?.fanDeg ?? 8) * Math.PI) / 180;
    const angles = [0];
    for (let i = 1; i <= Math.floor(fan / 2); i += 1)
      angles.push(-i * spread, i * spread);
    for (const a of angles) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      const ex = aim.from.x + dx * c - dy * s;
      const ey = aim.from.y + dx * s + dy * c;
      if (aim.locked) {
        g.lineStyle(a === 0 ? 3 : 2, LOCK, a === 0 ? 0.85 : 0.5);
        g.lineBetween(aim.from.x, aim.from.y - 30, ex, ey);
      } else {
        g.lineStyle(2, STAR, 0.7);
        const len = Math.hypot(ex - aim.from.x, ey - (aim.from.y - 30));
        const steps = Math.floor(len / 12);
        for (let k = 0; k < steps; k += 2) {
          const f0 = k / steps;
          const f1 = (k + 1) / steps;
          g.lineBetween(
            aim.from.x + (ex - aim.from.x) * f0,
            aim.from.y - 30 + (ey - aim.from.y + 30) * f0,
            aim.from.x + (ex - aim.from.x) * f1,
            aim.from.y - 30 + (ey - aim.from.y + 30) * f1
          );
        }
      }
    }
    // A reticle on its target.
    const col = aim.locked ? LOCK : STAR;
    g.lineStyle(2, col, 0.9);
    const r = aim.locked ? 14 : 18 - aim.progress * 4;
    g.strokeCircle(aim.to.x, aim.to.y, r);
    g.lineBetween(aim.to.x - r - 4, aim.to.y, aim.to.x - r + 4, aim.to.y);
    g.lineBetween(aim.to.x + r - 4, aim.to.y, aim.to.x + r + 4, aim.to.y);
  }

  /** Each release streaks along its line, then sparks where it stopped. */
  private drawTracers(dtSec: number): void {
    const g = this.light;
    for (let i = this.tracers.length - 1; i >= 0; i -= 1) {
      const t = this.tracers[i]!;
      t.age += dtSec;
      const { from, to, end } = t.shot;
      const f = Math.min(1, t.age / t.dur);
      const hx = from.x + (to.x - from.x) * f;
      const hy = from.y - 30 + (to.y - from.y + 30) * f;
      const tail = Math.max(0, f - 0.25);
      const tx = from.x + (to.x - from.x) * tail;
      const ty = from.y - 30 + (to.y - from.y + 30) * tail;
      if (f < 1) {
        g.lineStyle(3, STAR, 0.9);
        g.lineBetween(tx, ty, hx, hy);
        g.fillStyle(0xffffff, 1);
        g.fillCircle(hx, hy, 2.5);
      } else if (!t.landed) {
        t.landed = true;
        if (end === 'snap') this.burst(to.x, to.y, 10, 0xffffff, 180);
        else if (end === 'stuck') this.burst(to.x, to.y, 6, BRASS_LIGHT, 120);
        else if (end === 'kill') this.burst(to.x, to.y, 12, LOCK, 200);
      }
      // A fading line where it flew.
      const fade = Math.max(0, 1 - (t.age - t.dur) / 0.35);
      if (f >= 1) {
        g.lineStyle(1.5, STAR, 0.35 * fade);
        g.lineBetween(from.x, from.y - 30, to.x, to.y);
      }
      if (t.age > t.dur + 0.35) this.tracers.splice(i, 1);
    }
  }

  // ── Effects ─────────────────────────────────────────────────────────────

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
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
    this.labels = [];
    for (const img of this.props.values()) img.destroy();
    for (const img of this.planets.values()) img.destroy();
    for (const g of this.gears) g.destroy();
    this.props.clear();
    this.planets.clear();
    this.gears = [];
    this.sprite?.destroy();
    this.back.destroy();
    this.arm.destroy();
    this.fore.destroy();
    this.light.destroy();
  }
}
