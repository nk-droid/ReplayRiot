import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import { INPUT_NONE } from '../../shared/api';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  buildGhostRunFromState,
  calculateStars,
  createInitialSimulation,
  CRUMBLE_DELAY_TICKS,
  CRUMBLE_RESPAWN_TICKS,
  DT,
  isActorOnSwitch,
  isPlatformSolid,
  LASER_SHORT_TICKS,
  laserPulseOn,
  SENTINEL_STUN_TICKS,
  stepSimulation,
  switchWeight,
  ticksToMs,
  type ActorState,
  type CloneFate,
  type SimulationState,
} from '../../shared/simulation';
import {
  describePlacementProblem,
  EDITOR_CELL,
  EDITOR_COLS,
  EDITOR_ROWS,
  laserFloorRow,
} from '../../shared/editor';
import { WORLD_HEIGHT, WORLD_WIDTH, type LevelDef } from '../../shared/levels';
import { canRecordInTutorial } from '../../shared/tutorial';
import {
  clientToGame,
  getStageLayout,
  onStageLayout,
  type StageLayout,
} from '../layout';
import {
  getOrCreatePlatformTexture,
  type CharacterFrame,
  type CharacterVariant,
} from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';
import { BossStage } from './BossStage';
import { gameController } from '../state/GameController';
import type { GameUI } from '../ui/GameUI';

type DustParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: number;
};

type AmbientMote = {
  x: number;
  y: number;
  vy: number;
  size: number;
  color: number;
  phase: number;
};

/** Expanding ring where a clone just pressed a switch. */
type AssistRing = {
  x: number;
  y: number;
  color: number;
  age: number;
};

const ASSIST_RING_SEC = 0.75;

type LaserVisual = {
  id: string;
  turret: Phaser.GameObjects.Image;
  receiver: Phaser.GameObjects.Image;
  beam: Phaser.GameObjects.Image;
  beamHeight: number;
};

let sharedGameUiInstance: GameUI | null = null;

/**
 * Highest thing the player must always be able to see (world y): the exit
 * arch, the key, sentinels and the spawn. Sky and laser-mount ceilings above
 * it may sit under the floating HUD pills or just off the top edge.
 */
/** Runner x limits enforced by the engine (it can never go past these). */
const RUNNER_MIN_X = 32;
const RUNNER_MAX_X = WORLD_WIDTH - 32;

type LevelFrame = { left: number; right: number; bottom: number };

/**
 * The chamber's real extent: outer walls (or the runner's movement limits,
 * whichever reaches further) and its lowest floor. Framing this instead of
 * the full 960x540 world puts the walls on the screen's left/right edges
 * and the floor on the bottom edge, without hiding anything reachable.
 */
const levelFrame = (level: LevelDef): LevelFrame => {
  const plats = level.platforms;
  const left = Math.min(RUNNER_MIN_X, ...plats.map((p) => p.x));
  const right = Math.max(RUNNER_MAX_X, ...plats.map((p) => p.x + p.width));
  const bottom = Math.min(
    WORLD_HEIGHT,
    Math.max(480, ...plats.map((p) => p.y + p.height))
  );
  return {
    left: Math.max(0, left),
    right: Math.min(WORLD_WIDTH, right),
    bottom,
  };
};

const levelGuardTop = (level: LevelDef): number => {
  const tops = [
    level.spawn.y - 20,
    level.exit.y - 125,
    ...level.sentinels.map((sen) => sen.y - sen.radius),
    ...(level.key ? [level.key.y - 30] : []),
    ...(level.boss ? [level.boss.y - level.boss.height - 14] : []),
  ];
  return Phaser.Math.Clamp(Math.min(...tops) - 16, 0, WORLD_HEIGHT - 120);
};

const RELAY_TINT = 0xffd166;
/** Clones turned to stone by spikes. */
const STONE_TINT = 0x8f8a9e;
const CRUMBLE_COLOR = 0xffa45c;
/**
 * The character art stands taller than the 38px hitbox, so whoever rides a
 * clone is drawn this much higher to sit on its hood instead of inside it.
 */
const RIDE_LIFT = 13;

/** Where a run of a clone of this colour is drawn (cyan / purple / relay gold). */
const cloneColor = (idx: number, relaySlot: number): number =>
  idx === relaySlot ? RELAY_TINT : idx % 2 === 0 ? 0x00f5ff : 0xc77dff;

const switchColorHex = (color: string | undefined): number =>
  color === 'cyan' ? 0x00f5d4 : color === 'magenta' ? 0xff2a85 : 0xffbe0b;

export const setSharedGameUI = (ui: GameUI): void => {
  sharedGameUiInstance = ui;
};

export class Game extends Scene {
  private sim!: SimulationState;
  private accumulatorSec = 0;
  private editorGraphics!: Phaser.GameObjects.Graphics;
  private markerLabel!: Phaser.GameObjects.Text;
  private hoverCell: { col: number; row: number } | null = null;

  private bgImage: Phaser.GameObjects.Image | null = null;
  /** World-space rect the camera currently shows (wider than the level). */
  private viewRect = { x: 0, y: 0, width: WORLD_WIDTH, height: WORLD_HEIGHT };
  private frame: LevelFrame = {
    left: 0,
    right: WORLD_WIDTH,
    bottom: WORLD_HEIGHT,
  };
  private frameGraphics!: Phaser.GameObjects.Graphics;
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private fxGraphics!: Phaser.GameObjects.Graphics;

  private platformSprites: Phaser.GameObjects.Image[] = [];
  private bridgeSprites: Map<string, Phaser.GameObjects.Image> = new Map();
  /** Crumbling ledges (also in platformSprites), by platform id. */
  private crumbleSprites: Map<string, Phaser.GameObjects.Image> = new Map();
  /** Clone fates already shown, so each death plays its effect once. */
  private shownFates: CloneFate[] = [];
  /** Current (smoothed) rider lift per sprite. */
  private spriteLift = new Map<Phaser.GameObjects.Image, number>();
  private frameDtSec = 0;
  private switchSprites: Phaser.GameObjects.Image[] = [];
  private spikeSprites: Phaser.GameObjects.Image[] = [];
  private crateSprites: Phaser.GameObjects.Image[] = [];
  private laserVisuals: LaserVisual[] = [];
  private exitDoorSprite: Phaser.GameObjects.Image | null = null;

  private playerSprite!: Phaser.GameObjects.Image;
  private ghostSprites: Phaser.GameObjects.Image[] = [];
  private sentinelSprites: Phaser.GameObjects.Image[] = [];
  private keySprite: Phaser.GameObjects.Image | null = null;
  /** Boss chambers: the boss on stage behind the level. */
  private bossStage: BossStage | null = null;
  /** The boss title card plays once per visit to a boss chamber. */
  private bossIntroShownFor: string | null = null;
  private bossIntroUntil = 0;

  private particles: DustParticle[] = [];
  private assistRings: AssistRing[] = [];
  /** Which ghost (if any) stood on each switch last tick. */
  private ghostOnSwitch = new Map<string, number>();
  private lastAssistAtMs = Number.NEGATIVE_INFINITY;
  /** The runner is stepping into the portal: the sprite is animated, not synced to the sim. */
  private playerExiting = false;
  /** A replay that can't reach the exit is stopped instead of looping. */
  private replayHalted = false;
  private assistLabels: Phaser.GameObjects.Text[] = [];
  private ambientMotes: AmbientMote[] = [];

  // Keyboard keys
  private keyLeft: Phaser.Input.Keyboard.Key | null = null;
  private keyRight: Phaser.Input.Keyboard.Key | null = null;
  private keyUp: Phaser.Input.Keyboard.Key | null = null;
  private keyA: Phaser.Input.Keyboard.Key | null = null;
  private keyD: Phaser.Input.Keyboard.Key | null = null;
  private keyW: Phaser.Input.Keyboard.Key | null = null;
  private keySpace: Phaser.Input.Keyboard.Key | null = null;

  constructor() {
    super('Game');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b0719);

    // 1. Parallax Moonlit Clocktower Background
    if (this.textures.exists('clocktower-bg')) {
      this.bgImage = this.add
        .image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 'clocktower-bg')
        .setDisplaySize(WORLD_WIDTH + 60, WORLD_HEIGHT + 30)
        .setAlpha(0.92)
        .setDepth(0);
    }

    // Initialize drifting starlight motes
    this.ambientMotes = [];
    const moteColors = [0x00f5ff, 0xc77dff, 0xffbe0b];
    for (let i = 0; i < 34; i += 1) {
      this.ambientMotes.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        vy: -12 - Math.random() * 18,
        size: 1.5 + Math.random() * 2.2,
        color: moteColors[i % moteColors.length] ?? 0x00f5ff,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Vignette around the level where the backdrop extends to the screen edge
    this.frameGraphics = this.add.graphics().setDepth(1);

    // The canvas fills the screen; the camera keeps the level in the
    // HUD-free playfield and backdrop art covers the rest.
    this.applyViewport(getStageLayout());
    const unsubscribeLayout = onStageLayout((layout) =>
      this.applyViewport(layout)
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribeLayout);

    // 2. Graphics Layers: worldGraphics (depth 11, over stone for embedded wires) and fxGraphics (depth 25)
    this.worldGraphics = this.add.graphics().setDepth(11);
    this.fxGraphics = this.add.graphics().setDepth(25);
    this.editorGraphics = this.add.graphics().setDepth(40);
    this.markerLabel = this.add
      .text(0, 0, '', {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#1a0c30',
        backgroundColor: '#ffd670',
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(41)
      .setResolution(2)
      .setVisible(false);

    // Chamber editor: paint cells with the pointer (mouse or touch drag).
    // DOM events + clientToGame, because the stage may be rotated 90° on
    // phones and Phaser's own pointer maths assumes an unrotated canvas.
    const canvasEl = this.game.canvas;
    let painting = false;
    const onEditorPointer = (
      e: PointerEvent,
      phase: 'down' | 'move' | 'up'
    ): void => {
      if (gameController.mode !== 'edit' || gameController.pausedForModal) {
        this.hoverCell = null;
        painting = false;
        return;
      }
      if (phase === 'down') {
        painting = true;
        canvasEl.setPointerCapture(e.pointerId);
      }
      const gamePt = clientToGame(e.clientX, e.clientY);
      const wp = this.cameras.main.getWorldPoint(gamePt.x, gamePt.y);
      const col = Math.floor(wp.x / EDITOR_CELL);
      const row = Math.floor(wp.y / EDITOR_CELL);
      const inside =
        col >= 0 && col < EDITOR_COLS && row >= 0 && row < EDITOR_ROWS;
      this.hoverCell =
        inside && e.pointerType !== 'touch' ? { col, row } : null;
      if (phase === 'up') {
        painting = false;
        gameController.applyEditorPointer(col, row, 'up');
      } else if (inside && (phase === 'down' || painting)) {
        gameController.applyEditorPointer(col, row, phase);
      }
    };
    const onDown = (e: PointerEvent): void => onEditorPointer(e, 'down');
    const onMove = (e: PointerEvent): void => onEditorPointer(e, 'move');
    const onUp = (e: PointerEvent): void => onEditorPointer(e, 'up');
    canvasEl.addEventListener('pointerdown', onDown);
    canvasEl.addEventListener('pointermove', onMove);
    canvasEl.addEventListener('pointerup', onUp);
    canvasEl.addEventListener('pointercancel', onUp);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      canvasEl.removeEventListener('pointerdown', onDown);
      canvasEl.removeEventListener('pointermove', onMove);
      canvasEl.removeEventListener('pointerup', onUp);
      canvasEl.removeEventListener('pointercancel', onUp);
    });

    // 3. Keyboard Input Setup
    if (this.input.keyboard) {
      this.keyLeft = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.LEFT
      );
      this.keyRight = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.RIGHT
      );
      this.keyUp = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.UP
      );
      this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
      this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
      this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
      this.keySpace = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.SPACE
      );

      this.input.keyboard.on('keydown-R', () => {
        if (
          !gameController.pausedForModal &&
          !gameController.isWatchingReplay
        ) {
          this.recordCurrentAttemptAndOpenModal();
        }
      });
      // Phaser captures WASD/Space/arrows (so Space can't re-click a focused
      // HUD button). Release that only while typing in a field, e.g. the
      // chamber title, so those letters reach the input.
      const keyboard = this.input.keyboard;
      const isTextField = (el: EventTarget | null): boolean =>
        el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      document.addEventListener('focusin', (e) => {
        if (isTextField(e.target)) keyboard.disableGlobalCapture();
      });
      document.addEventListener('focusout', (e) => {
        if (isTextField(e.target)) keyboard.enableGlobalCapture();
      });
    }

    gameController.registerSceneHandlers({
      onResetSimulation: () => {
        this.resetLevelSimulation();
      },
      onRecordCurrentAttempt: () => {
        if (
          !gameController.pausedForModal &&
          !gameController.isWatchingReplay
        ) {
          this.recordCurrentAttemptAndOpenModal();
        }
      },
    });

    this.resetLevelSimulation();
  }

  private clearDynamicSprites(): void {
    for (const ps of this.platformSprites) {
      ps.destroy();
    }
    this.platformSprites = [];

    for (const bs of this.bridgeSprites.values()) {
      bs.destroy();
    }
    this.bridgeSprites.clear();
    this.crumbleSprites.clear();

    for (const sw of this.switchSprites) {
      sw.destroy();
    }
    this.switchSprites = [];

    for (const spk of this.spikeSprites) {
      spk.destroy();
    }
    this.spikeSprites = [];

    for (const cr of this.crateSprites) {
      cr.destroy();
    }
    this.crateSprites = [];

    for (const lv of this.laserVisuals) {
      lv.turret.destroy();
      lv.receiver.destroy();
      lv.beam.destroy();
    }
    this.laserVisuals = [];

    if (this.exitDoorSprite) {
      this.exitDoorSprite.destroy();
      this.exitDoorSprite = null;
    }

    if (this.playerSprite) {
      this.tweens.killTweensOf(this.playerSprite);
      this.playerSprite.destroy();
    }
    for (const gs of this.ghostSprites) {
      this.tweens.killTweensOf(gs);
      gs.destroy();
    }
    this.ghostSprites = [];

    for (const sp of this.sentinelSprites) {
      sp.destroy();
    }
    this.sentinelSprites = [];

    if (this.keySprite) {
      this.keySprite.destroy();
      this.keySprite = null;
    }

    if (this.bossStage) {
      this.bossStage.destroy();
      this.bossStage = null;
    }
  }

  public resetLevelSimulation(): void {
    this.clearDynamicSprites();
    this.particles = [];
    this.assistRings = [];
    this.ghostOnSwitch.clear();
    for (const label of this.assistLabels) {
      this.tweens.killTweensOf(label);
      label.destroy();
    }
    this.assistLabels = [];
    this.playerExiting = false;
    this.replayHalted = false;
    sharedGameUiInstance?.setReplayResult(null);
    this.accumulatorSec = 0;

    const activeGhosts = gameController.isWatchingReplay
      ? gameController.replayGhostRuns
      : gameController.ghostRuns;

    this.sim = createInitialSimulation(
      gameController.currentLevel,
      activeGhosts,
      gameController.profile.selectedSkin
    );

    const { level } = this.sim;
    this.applyViewport(getStageLayout());

    // 0. Switch parallax backdrop to match the current level's biome
    // (newer backdrops load on first visit instead of at boot).
    this.showBackdrop(level);

    // 1. Create High-DPI Painted Stone Platform & Walkway Slab Sprites (depth 10)
    for (const plat of level.platforms) {
      if (plat.style === 'bridge') {
        const isHorizontal = plat.width >= plat.height;
        const texKey = getOrCreatePlatformTexture(
          this,
          plat.width,
          Math.max(plat.height, 26),
          isHorizontal ? 'ledge' : 'stone'
        );
        const displayH = isHorizontal
          ? Math.max(plat.height + 6, 26)
          : plat.height;
        const bSprite = this.add
          .image(plat.x, plat.y - 2, texKey)
          .setOrigin(0, 0)
          .setDisplaySize(plat.width, displayH)
          .setDepth(10);
        this.bridgeSprites.set(plat.id, bSprite);
        continue;
      }
      const texKey = getOrCreatePlatformTexture(
        this,
        plat.width,
        plat.height,
        plat.style
      );
      const displayH =
        plat.style === 'ledge' ? Math.max(plat.height, 32) : plat.height;
      const pSprite = this.add
        .image(plat.x, plat.y - 2, texKey)
        .setOrigin(0, 0)
        .setDisplaySize(plat.width, displayH)
        .setDepth(10);
      this.platformSprites.push(pSprite);
      if (plat.crumble) this.crumbleSprites.set(plat.id, pSprite);
    }

    // 2. Create Painted Ornate Gothic Archway Exit Door (depth 12)
    this.exitDoorSprite = this.add
      .image(level.exit.x, level.exit.y + 3, 'prop-door-locked')
      .setOrigin(0.5, 1)
      .setDisplaySize(108, 118)
      .setDepth(12);

    // 3. Create Flat Orthogonal 2D Pressure Switch Sprites (depth 13)
    this.switchSprites = level.switches.map((sw) => {
      const sprite = this.add
        .image(sw.x + sw.width / 2, sw.y + 3, 'prop-switch')
        .setOrigin(0.5, 1)
        .setDisplaySize(sw.width + 14, 22)
        .setDepth(13);
      if (sw.color === 'cyan') {
        sprite.setTint(0x80ffea);
      } else if (sw.color === 'magenta') {
        sprite.setTint(0xff85b3);
      }
      return sprite;
    });

    // 4. Create Painted Crystal Spike Strip Sprites (depth 13)
    this.spikeSprites = level.spikes.map((sp) => {
      const isDown = sp.orientation === 'down';
      const sprite = this.add
        .image(sp.x + sp.width / 2, isDown ? sp.y - 3 : sp.y + 3, 'prop-spikes')
        .setOrigin(0.5, isDown ? 0 : 1)
        .setDisplaySize(sp.width + 8, 30)
        .setDepth(13);
      if (isDown) {
        sprite.setFlipY(true);
      }
      return sprite;
    });

    // 5. Create Flat Orthogonal 2D Wooden Crate Sprites (depth 14)
    this.crateSprites = this.sim.crates.map((c) =>
      this.add
        .image(c.x + c.size / 2, c.y + c.size + 2, 'prop-crate')
        .setOrigin(0.5, 1)
        .setDisplaySize(c.size + 4, c.size + 4)
        .setDepth(14)
    );

    // 6. Create Mechanical Laser Turret, Floor Receiver & Plasma Beam Sprites (depth 14–15)
    this.laserVisuals = level.lasers.map((ls) => {
      const turretH = 38;
      const beamTop = ls.y1 + turretH - 6;
      const beamBottom = ls.y2 - 2;
      const beamHeight = Math.max(10, beamBottom - beamTop);

      const beam = this.add
        .image(ls.x1, (beamTop + beamBottom) / 2, 'laser-beam-tex')
        .setOrigin(0.5, 0.5)
        .setDisplaySize(26, beamHeight)
        .setDepth(14);

      const turret = this.add
        .image(ls.x1, ls.y1 - 4, 'prop-laser-turret')
        .setOrigin(0.5, 0)
        .setDisplaySize(38, turretH)
        .setDepth(15);

      const receiver = this.add
        .image(ls.x2, ls.y2 + 3, 'laser-receiver-tex')
        .setOrigin(0.5, 1)
        .setDisplaySize(46, 13)
        .setDepth(15);

      return {
        id: ls.id,
        turret,
        receiver,
        beam,
        beamHeight,
      };
    });

    // 7. Create Ghost Sprites (depth 16) — clean, no floating text boxes.
    // On the daily chamber, slot 1 is the community relay ghost (gold).
    // The relay uses the white runner art so a gold tint reads as gold (tinting
    // the cyan ghost art would turn it green).
    const relaySlot = gameController.isRelayRun() ? 0 : -1;
    this.ghostSprites = this.sim.ghosts.map((_, idx) => {
      const sprite = this.add
        .image(0, 0, `char-${this.ghostVariant(idx, relaySlot)}-idle-0`)
        .setOrigin(0.5, 1)
        .setDisplaySize(64, 64)
        .setDepth(16);
      if (idx === relaySlot) sprite.setTint(RELAY_TINT).setAlpha(0.82);
      return sprite;
    });

    this.shownFates = this.sim.ghosts.map(() => 'active');
    this.spriteLift.clear();

    // 8. Create Live Player Sprite (depth 20) — clean, no floating text box
    this.playerSprite = this.add
      .image(0, 0, `char-${this.sim.player.skinId}-idle-0`)
      .setOrigin(0.5, 1)
      .setDisplaySize(64, 64)
      .setDepth(20);

    // 9. Create Painted Spiky Sentinel Sprites (depth 18)
    this.sentinelSprites = this.sim.sentinels.map((s) =>
      this.add
        .image(s.x, s.y, 'prop-sentinel')
        .setDisplaySize(56, 56)
        .setDepth(18)
    );

    // 10. Create Golden Key Sprite (depth 18)
    if (this.sim.level.key) {
      this.keySprite = this.add
        .image(this.sim.level.key.x, this.sim.level.key.y, 'prop-key')
        .setDisplaySize(46, 46)
        .setDepth(18);
    }

    // 11. Boss (depth 8–9): on stage behind the platforms, never in the way
    const boss = this.sim.level.boss;
    if (boss && this.textures.exists(`boss-${boss.boss.id}-f0`)) {
      this.bossStage = new BossStage(this, boss, () => this.worldTextScale());
      // First visit: the boss stays off stage until its entrance plays.
      if (
        this.bossIntroShownFor !== this.sim.level.id &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.bossStage.awaitEntrance();
      }
    }

    if (sharedGameUiInstance) {
      sharedGameUiInstance.refreshStaticHud();
      sharedGameUiInstance.updateLiveFrame(this.sim, 0);
    }

    this.renderWorldAndActors(0);
  }

  private recordCurrentAttemptAndOpenModal(): void {
    const mode = gameController.mode;
    if (mode === 'edit' || this.sim.status !== 'running') {
      return;
    }

    // Tutorial: R only counts while standing on the switch, and skips the modal
    // so the very next thing the player sees is their clone at work.
    if (mode === 'tutorial') {
      if (!canRecordInTutorial(gameController.tutorialStep)) {
        gameController.setTutorialNotice(
          gameController.ghostRuns.length > 0
            ? 'Your clone already has the switch. Head for the portal!'
            : 'Stand on the golden switch first, then press R.'
        );
        return;
      }
      soundManager.playRecordClone();
      const ghost = buildGhostRunFromState(
        this.sim,
        gameController.username,
        1
      );
      ghost.roleLabel = 'Holds the switch';
      gameController.addRecordedGhostAndContinue(ghost);
      return;
    }

    if (this.sim.tick < 6) {
      return;
    }
    if (gameController.ownCloneSlots() <= 0) {
      sharedGameUiInstance?.flashHint(
        'Your relay ghost fills the only clone slot here.'
      );
      return;
    }
    soundManager.playRecordClone();
    const attemptNumber = gameController.ghostRuns.length + 1;
    const ghost = buildGhostRunFromState(
      this.sim,
      gameController.username,
      attemptNumber
    );

    if (sharedGameUiInstance) {
      sharedGameUiInstance.openAttemptRecordedModal({
        level: this.sim.level,
        attemptNumber,
        reason: `Locked in your timeline (${ghost.roleLabel})`,
        wasManualRecord: true,
        moves: ghost.moves,
        timeMs: ticksToMs(this.sim.tick),
        recordedGhost: ghost,
      });
    }
  }

  override update(): void {
    if (!this.sim) return;

    // Real elapsed time, not Phaser's smoothed delta: after a slow frame
    // Phaser clamps its delta to 16.7ms for up to 120 frames, which made the
    // game run in slow motion on 30fps devices (e.g. iOS Low Power Mode).
    // The simulation still advances in fixed 1/60s ticks, so it stays
    // deterministic; this only keeps the pacing honest.
    const clampedDeltaSec = Math.min(this.game.loop.rawDelta / 1000, 0.1);

    if (gameController.mode === 'edit') {
      this.renderWorldAndActors(clampedDeltaSec);
      return;
    }

    this.maybeShowBossIntro();
    const bossIntroPlaying = performance.now() < this.bossIntroUntil;

    if (
      !gameController.pausedForModal &&
      this.sim.status === 'running' &&
      !this.replayHalted &&
      !bossIntroPlaying
    ) {
      this.accumulatorSec += clampedDeltaSec;

      while (
        this.accumulatorSec >= DT &&
        this.sim.status === 'running' &&
        !gameController.pausedForModal
      ) {
        this.accumulatorSec -= DT;

        let inputMask: number;
        if (gameController.isWatchingReplay) {
          inputMask =
            gameController.replayPlayerInputs[this.sim.tick] ?? INPUT_NONE;
        } else {
          const kbLeft = Boolean(
            (this.keyLeft && this.keyLeft.isDown) ||
            (this.keyA && this.keyA.isDown)
          );
          const kbRight = Boolean(
            (this.keyRight && this.keyRight.isDown) ||
            (this.keyD && this.keyD.isDown)
          );
          const kbJump = Boolean(
            (this.keyUp && this.keyUp.isDown) ||
            (this.keyW && this.keyW.isDown) ||
            (this.keySpace && this.keySpace.isDown)
          );
          inputMask = gameController.getCombinedInput(kbLeft, kbRight, kbJump);
        }

        const wasOnGround = this.sim.player.onGround;
        const wasRiding = this.sim.player.rideIdx;
        stepSimulation(this.sim, inputMask);
        if (wasRiding < 0 && this.sim.player.rideIdx >= 0) {
          this.celebrateEchoStep(this.sim.player.rideIdx);
        }
        gameController.onTutorialTick(this.sim);

        if (
          wasOnGround &&
          !this.sim.player.onGround &&
          this.sim.player.vy < 0
        ) {
          soundManager.playJump();
          this.spawnJumpDust(
            this.sim.player.x + ACTOR_WIDTH / 2,
            this.sim.player.y + ACTOR_HEIGHT,
            0xffffff
          );
        }

        // A clone landing on a switch gets its own celebration (and replaces
        // the plain switch click for that switch on this tick).
        const assistedSwitches = this.detectGhostAssists();

        for (const ev of this.sim.events) {
          this.showWorldEvent(ev);
          // Boss chambers: every exit seal a clone (or you) takes hurts it.
          if (
            this.bossStage &&
            ev.startsWith('switch-on:') &&
            this.sim.level.exit.requiredSwitchIds.includes(
              ev.slice('switch-on:'.length)
            )
          ) {
            this.bossStage.sealBroken(
              ev.slice('switch-on:'.length),
              this.sim.level
            );
          }
          if (
            ev.startsWith('switch-on:') &&
            !assistedSwitches.has(ev.slice('switch-on:'.length))
          ) {
            soundManager.playSwitchOn();
          } else if (ev === 'key-collected') {
            soundManager.playKeyPickup();
          } else if (ev === 'exit-unlocked') {
            soundManager.playPortalUnlock();
          } else if (ev.startsWith('player-died:')) {
            soundManager.playLaserDeath();
            this.spawnDeathBurst(
              this.sim.player.x + ACTOR_WIDTH / 2,
              this.sim.player.y + ACTOR_HEIGHT / 2
            );
            this.handleSimulationFailed();
          } else if (ev === 'level-escaped') {
            soundManager.playVictory();
            this.bossStage?.defeat();
            this.playEscapeAnimation();
            this.handleSimulationEscaped();
          }
        }

        // A replay that runs out of inputs without escaping can't be
        // trusted (e.g. recorded on an older build): stop and say so.
        if (
          gameController.isWatchingReplay &&
          this.sim.status === 'running' &&
          this.sim.tick > gameController.replayPlayerInputs.length + 45
        ) {
          this.haltBrokenReplay();
          break;
        }
      }

      if (sharedGameUiInstance) {
        sharedGameUiInstance.updateLiveFrame(
          this.sim,
          ticksToMs(this.sim.tick)
        );
      }
    }

    this.renderWorldAndActors(clampedDeltaSec);
  }

  private handleSimulationFailed(): void {
    if (gameController.isWatchingReplay) {
      this.haltBrokenReplay();
      return;
    }

    // Tutorial: no failure screen and no junk clone, just a quick retry.
    if (gameController.mode === 'tutorial') {
      gameController.setTutorialNotice('Oops! Try that again.');
      this.time.delayedCall(650, () => {
        if (gameController.mode === 'tutorial') {
          gameController.restartCurrentAttemptOnly();
        }
      });
      return;
    }

    this.bossStage?.taunt();
    const attemptNumber = gameController.ghostRuns.length + 1;
    const recordedGhost = buildGhostRunFromState(
      this.sim,
      gameController.username,
      attemptNumber
    );

    if (sharedGameUiInstance) {
      sharedGameUiInstance.openAttemptRecordedModal({
        level: this.sim.level,
        attemptNumber,
        reason: this.sim.failReason,
        wasManualRecord: false,
        moves: recordedGhost.moves,
        timeMs: ticksToMs(this.sim.tick),
        recordedGhost,
      });
    }
  }

  private handleSimulationEscaped(): void {
    if (gameController.isWatchingReplay) {
      // Show the clear (time, clones, stars), then loop the replay.
      const sim = this.sim;
      const attempts = sim.ghostRuns.length + 1;
      const timeMs = ticksToMs(sim.tick);
      sharedGameUiInstance?.setReplayResult({
        escaped: true,
        timeMs,
        attempts,
        stars: calculateStars(sim.level, attempts, timeMs),
      });
      this.time.delayedCall(2600, () => {
        if (gameController.isWatchingReplay && this.sim === sim) {
          this.resetLevelSimulation();
        }
      });
      return;
    }

    const sim = this.sim;

    // Creator test run: this escape becomes the chamber's official solution.
    if (gameController.mode === 'verify') {
      const solution = gameController.captureVerifiedSolution(sim);
      this.time.delayedCall(this.escapeHoldMs(), () =>
        sharedGameUiInstance?.openPublishModal(solution)
      );
      return;
    }

    const attempts = gameController.ghostRuns.length + 1;
    const stars = calculateStars(sim.level, attempts, ticksToMs(sim.tick));
    const wasTutorial = gameController.mode === 'tutorial';

    void (async () => {
      // Submit right away, but let the escape (and any clone assist that
      // opened the portal) play out on screen before the modal covers it.
      const [victorySummary] = await Promise.all([
        gameController.submitVictoryRun(sim, stars),
        new Promise((resolve) =>
          window.setTimeout(resolve, this.escapeHoldMs())
        ),
      ]);
      if (!sharedGameUiInstance) return;
      if (wasTutorial) {
        sharedGameUiInstance.openTutorialCompleteModal();
      } else {
        sharedGameUiInstance.openVictoryModal(victorySummary);
      }
    })();
  }

  private spawnJumpDust(x: number, y: number, color: number): void {
    for (let i = 0; i < 7; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 65,
        vy: -15 - Math.random() * 40,
        radius: 3 + Math.random() * 3,
        alpha: 0.85,
        color,
      });
    }
  }

  private spawnDeathBurst(x: number, y: number): void {
    for (let i = 0; i < 20; i += 1) {
      const angle = (i / 20) * Math.PI * 2;
      const spd = 40 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: 3.5 + Math.random() * 4,
        alpha: 1,
        color: i % 2 === 0 ? 0xff2a55 : 0x00f5ff,
      });
    }
  }

  private selectActorFrame(actor: ActorState): CharacterFrame {
    if (!actor.alive) {
      return 'dead';
    }
    if (!actor.onGround) {
      return 'jump';
    }
    if (Math.abs(actor.vx) > 5) {
      const runIdx = Math.floor(this.sim.tick / 6) % 4;
      if (runIdx === 0) return 'run-0';
      if (runIdx === 1) return 'run-1';
      if (runIdx === 2) return 'run-2';
      return 'run-3';
    }
    return Math.floor(this.sim.tick / 24) % 2 === 0 ? 'idle-0' : 'idle-1';
  }

  private updateActorSprite(
    sprite: Phaser.GameObjects.Image,
    actor: ActorState,
    variant: CharacterVariant
  ): void {
    const frame = this.selectActorFrame(actor);
    const texKey = `char-${variant}-${frame}`;
    if (this.textures.exists(texKey)) {
      sprite.setTexture(texKey);
    }

    const centerX = actor.x + ACTOR_WIDTH / 2;
    const target = this.visualLift(actor);
    const current = this.spriteLift.get(sprite) ?? target;
    const lift =
      current + (target - current) * (1 - Math.exp(-this.frameDtSec * 28));
    this.spriteLift.set(sprite, lift);
    const bottomY = actor.y + ACTOR_HEIGHT + 3 - lift;
    sprite.setPosition(centerX, bottomY);
    sprite.setFlipX(actor.facing < 0);

    if (actor.alive && Math.abs(actor.vx) > 10 && this.sim.tick % 4 === 0) {
      const trailCol =
        variant === 'ghost-cyan'
          ? 0x00f5ff
          : variant === 'ghost-purple'
            ? 0xc77dff
            : 0xffffff;
      this.particles.push({
        x: centerX - actor.facing * 12,
        y: actor.y + ACTOR_HEIGHT - 2,
        vx: -actor.facing * 22,
        vy: -8 - Math.random() * 12,
        radius: 2.6,
        alpha: 0.7,
        color: trailCol,
      });
    }
  }

  /** How far up to draw an actor standing on clones (stacks add up). */
  private visualLift(actor: ActorState, depth = 0): number {
    if (actor.rideIdx < 0 || depth > 4) return 0;
    const mount = this.sim.ghosts[actor.rideIdx];
    return mount ? RIDE_LIFT + this.visualLift(mount, depth + 1) : 0;
  }

  private renderWorldAndActors(dtSec: number): void {
    this.frameDtSec = dtSec;
    const g = this.worldGraphics;
    const fx = this.fxGraphics;
    g.clear();
    fx.clear();

    const { level } = this.sim;
    const pulse = 0.5 + 0.5 * Math.sin(this.sim.tick * 0.12);

    this.fitBackground(
      ((this.sim.player.x - WORLD_WIDTH / 2) / WORLD_WIDTH) * -24
    );

    // 1. Ambient Starlight Motes (across the whole visible view)
    const view = this.viewRect;
    for (const mote of this.ambientMotes) {
      mote.y += mote.vy * dtSec;
      if (mote.y < view.y + 20) {
        mote.y = view.y + view.height - 20;
        mote.x = view.x + Math.random() * view.width;
      }
      const mAlpha = 0.35 + 0.3 * Math.sin(this.sim.tick * 0.05 + mote.phase);
      fx.fillStyle(mote.color, mAlpha);
      fx.fillCircle(mote.x, mote.y, mote.size);
    }

    // 2. Ghost Dotted Trajectory Arcs (dots a clone has already replayed are
    // brighter; a boss can pause clones, so use their own clock)
    const relaySlot = gameController.isRelayRun() ? 0 : -1;
    for (let i = 0; i < this.sim.ghostRuns.length; i += 1) {
      const run = this.sim.ghostRuns[i]!;
      const arcColor =
        i === relaySlot ? RELAY_TINT : i % 2 === 0 ? 0x00f5ff : 0xc77dff;
      for (let k = 0; k < run.keyframes.length; k += 1) {
        const kf = run.keyframes[k]!;
        const isPast = kf.tick <= this.sim.ghostClock;
        g.fillStyle(arcColor, isPast ? 0.62 : 0.28);
        g.fillCircle(kf.x + ACTOR_WIDTH / 2, kf.y + ACTOR_HEIGHT / 2, 2.5);
      }
    }

    // 3. Embedded Neon Circuit Wires Inside Stone Platforms
    for (const sw of level.switches) {
      const isPressed = Boolean(this.sim.activeSwitches[sw.id]);
      const wireCol =
        sw.color === 'cyan'
          ? 0x00f5d4
          : sw.color === 'magenta'
            ? 0xff2a85
            : 0xffbe0b;

      const pts = sw.wirePoints;
      if (pts.length >= 2) {
        g.lineStyle(5, 0x12092b, 0.92);
        g.beginPath();
        g.moveTo(pts[0]!.x, pts[0]!.y);
        for (let i = 1; i < pts.length; i += 1) {
          g.lineTo(pts[i]!.x, pts[i]!.y);
        }
        g.strokePath();

        g.lineStyle(isPressed ? 3 : 1.8, wireCol, isPressed ? 0.95 : 0.38);
        g.beginPath();
        g.moveTo(pts[0]!.x, pts[0]!.y);
        for (let i = 1; i < pts.length; i += 1) {
          g.lineTo(pts[i]!.x, pts[i]!.y);
        }
        g.strokePath();

        if (isPressed) {
          g.lineStyle(8, wireCol, 0.22 + 0.1 * pulse);
          g.strokePath();
        }
      }
    }

    // 4. Switch-Controlled Disappearing Walls & Holographic Stone Bridges
    for (const plat of level.platforms) {
      if (plat.style !== 'bridge') continue;
      const solid = isPlatformSolid(plat, this.sim.activeSwitches);
      const isHorizontal = plat.width >= plat.height;
      const ctrlSw = level.switches.find(
        (s) => s.id === plat.controlledBySwitchId
      );
      const accentCol =
        ctrlSw?.color === 'amber'
          ? 0xffbe0b
          : ctrlSw?.color === 'magenta'
            ? 0xff2a85
            : 0x00f5d4;

      const bSprite = this.bridgeSprites.get(plat.id);
      if (bSprite) {
        if (solid) {
          // Solid Materialized State: crisp painted stone/walkway at 100% opacity
          bSprite.setVisible(true);
          bSprite.setAlpha(1);
          bSprite.clearTint();
        } else {
          // Phased-Out / Disappeared State: faint holographic stone silhouette
          bSprite.setVisible(true);
          bSprite.setAlpha(0.16 + 0.05 * pulse);
          bSprite.setTint(accentCol);
        }
      }

      if (solid) {
        // Solidified Neon Reinforcement Frame
        fx.lineStyle(2, accentCol, 0.85);
        fx.strokeRoundedRect(
          plat.x,
          plat.y - 1,
          plat.width,
          plat.height + 2,
          5
        );
        fx.fillStyle(accentCol, 0.14 + 0.06 * pulse);
        fx.fillRoundedRect(plat.x, plat.y - 1, plat.width, plat.height + 2, 5);

        // If this is a vertical blocking gate (retractable wall), draw diagonal lock stripes
        if (!isHorizontal) {
          const stripeCount = 4;
          const stepY = plat.height / (stripeCount + 1);
          fx.lineStyle(2, accentCol, 0.72);
          for (let s = 1; s <= stripeCount; s += 1) {
            const sy = plat.y + s * stepY;
            fx.beginPath();
            fx.moveTo(plat.x + 5, sy - 6);
            fx.lineTo(plat.x + plat.width - 5, sy + 6);
            fx.strokePath();
          }
          const cx = plat.x + plat.width / 2;
          const cy = plat.y + plat.height / 2;
          fx.fillStyle(0x160a2c, 0.92);
          fx.fillCircle(cx, cy, 8);
          fx.lineStyle(2, accentCol, 1);
          fx.strokeCircle(cx, cy, 8);
          fx.fillStyle(accentCol, 1);
          fx.fillCircle(cx, cy, 3);
        }
      } else {
        // Phased-Out State: single clean outer energy rail + evenly spaced centerline dashes
        fx.lineStyle(1.6, accentCol, 0.55);
        fx.strokeRoundedRect(
          plat.x + 1,
          plat.y,
          plat.width - 2,
          plat.height,
          4
        );

        const dashStep = 18;
        if (isHorizontal) {
          const centerY = plat.y + plat.height / 2;
          for (
            let dx = plat.x + 12;
            dx < plat.x + plat.width - 14;
            dx += dashStep
          ) {
            const dashAlpha =
              0.4 + 0.35 * Math.sin(this.sim.tick * 0.14 - dx * 0.05);
            fx.fillStyle(accentCol, dashAlpha);
            fx.fillRoundedRect(dx, centerY - 1.5, 10, 3, 1.5);
          }
        } else {
          const centerX = plat.x + plat.width / 2;
          for (
            let dy = plat.y + 12;
            dy < plat.y + plat.height - 14;
            dy += dashStep
          ) {
            const dashAlpha =
              0.4 + 0.35 * Math.sin(this.sim.tick * 0.14 - dy * 0.05);
            fx.fillStyle(accentCol, dashAlpha);
            fx.fillRoundedRect(centerX - 1.5, dy, 3, 10, 1.5);
          }
        }
      }

      // Compact Emitter End-Caps on Both Ends of the Bridge / Gate
      if (isHorizontal) {
        const clampW = 6;
        const clampH = plat.height + 4;
        const clampY = plat.y - 2;
        for (const ex of [plat.x - 1, plat.x + plat.width - clampW + 1]) {
          fx.fillStyle(0x1f113c, 0.96);
          fx.fillRoundedRect(ex, clampY, clampW, clampH, 2);
          fx.lineStyle(1.5, accentCol, solid ? 0.95 : 0.65);
          fx.strokeRoundedRect(ex, clampY, clampW, clampH, 2);
          fx.fillStyle(solid ? 0xffffff : accentCol, solid ? 1 : 0.8);
          fx.fillCircle(ex + clampW / 2, plat.y + plat.height / 2, 1.8);
        }
      } else {
        const clampW = plat.width + 4;
        const clampH = 6;
        const clampX = plat.x - 2;
        for (const ey of [plat.y - 1, plat.y + plat.height - clampH + 1]) {
          fx.fillStyle(0x1f113c, 0.96);
          fx.fillRoundedRect(clampX, ey, clampW, clampH, 2);
          fx.lineStyle(1.5, accentCol, solid ? 0.95 : 0.65);
          fx.strokeRoundedRect(clampX, ey, clampW, clampH, 2);
          fx.fillStyle(solid ? 0xffffff : accentCol, solid ? 1 : 0.8);
          fx.fillCircle(plat.x + plat.width / 2, ey + clampH / 2, 1.8);
        }
      }
    }

    // 4b. Crumbling ledges: cracked, shaking once stood on, gone for a while
    this.drawCrumblingLedges(fx);

    // 5. Update Flat Orthogonal Pressure Switches & Soft Glow
    for (let i = 0; i < level.switches.length; i += 1) {
      const sw = level.switches[i]!;
      const isPressed = Boolean(this.sim.activeSwitches[sw.id]);
      const swSprite = this.switchSprites[i];
      if (swSprite) {
        swSprite.setDisplaySize(sw.width + 14, isPressed ? 16 : 22);
        if (sw.color === 'cyan') {
          swSprite.setTint(0x80ffea);
        } else if (sw.color === 'magenta') {
          swSprite.setTint(0xff85b3);
        } else {
          swSprite.clearTint();
        }
      }
      const swGlowCol =
        sw.color === 'cyan'
          ? 0x00f5d4
          : sw.color === 'magenta'
            ? 0xff2a85
            : 0xffbe0b;
      fx.fillStyle(swGlowCol, isPressed ? 0.26 : 0.1);
      fx.fillEllipse(sw.x + sw.width / 2, sw.y - 4, sw.width + 12, 16);

      // Heavy plates: one pip per body they need, lit as bodies arrive.
      const weight = switchWeight(sw);
      if (weight > 1) {
        const load = this.sim.switchLoad[sw.id] ?? 0;
        const cx = sw.x + sw.width / 2;
        for (let k = 0; k < weight; k += 1) {
          const px = cx + (k - (weight - 1) / 2) * 14;
          const py = sw.y + 14;
          fx.fillStyle(0x12092b, 0.9);
          fx.fillCircle(px, py, 5.5);
          fx.lineStyle(1.5, swGlowCol, 0.9);
          fx.strokeCircle(px, py, 5.5);
          if (k < load) {
            fx.fillStyle(swGlowCol, 1);
            fx.fillCircle(px, py, 3.6);
          }
        }
      }
    }

    // 6. Update Painted Wooden Crates
    for (let i = 0; i < this.sim.crates.length; i += 1) {
      const crate = this.sim.crates[i]!;
      const cSprite = this.crateSprites[i];
      if (cSprite) {
        cSprite.setPosition(crate.x + crate.size / 2, crate.y + crate.size + 2);
      }
    }

    // 7. Update Painted Exit Archway Door
    if (this.exitDoorSprite) {
      const doorTex = this.sim.exitUnlocked
        ? 'prop-door-unlocked'
        : 'prop-door-locked';
      if (this.textures.exists(doorTex)) {
        this.exitDoorSprite.setTexture(doorTex);
      }
    }

    // 8. Update Mechanical Laser Turret & Smooth Plasma Beam
    for (let i = 0; i < level.lasers.length; i += 1) {
      const ls = level.lasers[i]!;
      const lv = this.laserVisuals[i];
      if (!lv) continue;

      const isOn = Boolean(this.sim.activeLasers[ls.id]);
      lv.beam.setVisible(isOn);

      // Colour pip on the emitter: which switch colour turns this laser off.
      // No switch: a white pip, only a short circuit stops this one.
      const ctrl = level.switches.find(
        (sw) => sw.id === ls.controlledBySwitchIds[0]
      );
      fx.fillStyle(0x12092b, 0.95);
      fx.fillCircle(ls.x1, ls.y1 + 14, 5.5);
      if (ctrl) {
        fx.fillStyle(switchColorHex(ctrl.color), 1);
        fx.fillCircle(ls.x1, ls.y1 + 14, 3.6);
      } else {
        fx.fillStyle(0xffffff, 0.9);
        fx.fillCircle(ls.x1, ls.y1 + 14, 3.2);
        fx.lineStyle(1.4, 0xff1e56, 0.9);
        fx.strokeCircle(ls.x1, ls.y1 + 14, 5.5);
      }

      const shortLeft = this.sim.laserShorts[ls.id] ?? 0;
      const beamTop = ls.y1 + 32;
      if (shortLeft > 0) {
        // Shorted out by a clone: sparks and a countdown ring on the emitter.
        const frac = shortLeft / LASER_SHORT_TICKS;
        fx.lineStyle(3, 0x7fe7ff, 0.95);
        fx.beginPath();
        fx.arc(
          ls.x1,
          ls.y1 + 14,
          11,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * frac,
          false
        );
        fx.strokePath();
        if (this.sim.tick % 3 === 0) {
          this.particles.push({
            x: ls.x1 + (Math.random() - 0.5) * 12,
            y: ls.y1 + 28,
            vx: (Math.random() - 0.5) * 90,
            vy: 20 + Math.random() * 60,
            radius: 1.4 + Math.random() * 1.6,
            alpha: 1,
            color: Math.random() < 0.5 ? 0xffffff : 0x7fe7ff,
          });
        }
        if (shortLeft < 30 && Math.floor(this.sim.tick / 3) % 2 === 0) {
          fx.lineStyle(1.5, 0xff1e56, 0.5);
          fx.lineBetween(ls.x1, beamTop, ls.x2, ls.y2);
        }
      } else if (ls.pulse && !isOn) {
        // Pulsing beam between pulses: its path, then a warning flicker.
        const period = ls.pulse.onTicks + ls.pulse.offTicks;
        const phase = (this.sim.tick + (ls.pulse.offsetTicks ?? 0)) % period;
        const toOn = period - phase;
        if (laserPulseOn(ls, this.sim.tick + 24) && toOn <= 24) {
          const flicker = Math.floor(this.sim.tick / 2) % 2 === 0;
          fx.lineStyle(flicker ? 3 : 1.5, 0xff1e56, flicker ? 0.75 : 0.4);
          fx.lineBetween(ls.x1, beamTop, ls.x2, ls.y2);
        } else {
          for (let y = beamTop; y < ls.y2; y += 14) {
            fx.fillStyle(0xff1e56, 0.22);
            fx.fillRect(ls.x1 - 1, y, 2, 7);
          }
        }
      }

      if (isOn) {
        const beamWidth = 26 + pulse * 5;
        lv.beam.setDisplaySize(beamWidth, lv.beamHeight);
        lv.beam.setAlpha(0.92 + 0.08 * pulse);

        // Sleek horizontal plasma contact flare at the receiver pad (no circular lollipop blobs!)
        fx.fillStyle(0xffffff, 0.9);
        fx.fillEllipse(ls.x2, ls.y2 - 2, 22 + pulse * 6, 5);
        fx.fillStyle(0xff1e56, 0.45);
        fx.fillEllipse(ls.x2, ls.y2 - 2, 36 + pulse * 8, 9);
      }
    }

    // 9. Update Painted Spiky Sentinel & Golden Key
    for (let i = 0; i < this.sim.sentinels.length; i += 1) {
      const sen = this.sim.sentinels[i]!;
      const sp = this.sentinelSprites[i];
      if (sp) {
        sp.setPosition(sen.x, sen.y);
        sp.setFlipX(sen.vx > 0);

        // Asleep after eating a clone: tipped over, harmless, counting down.
        const asleep = sen.stunTicks > 0;
        sp.setAngle(asleep ? 16 : 0);
        sp.setAlpha(asleep ? 0.78 : 1);
        if (asleep) {
          const frac = sen.stunTicks / SENTINEL_STUN_TICKS;
          fx.lineStyle(3, 0x9fd8ff, 0.9);
          fx.beginPath();
          fx.arc(
            sen.x,
            sen.y,
            sen.radius + 10,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * frac,
            false
          );
          fx.strokePath();
          for (let z = 0; z < 3; z += 1) {
            const t = (((this.sim.tick / 50 + z / 3) % 1) + 1) % 1;
            const zx = sen.x + 14 + t * 18 + z * 2;
            const zy = sen.y - 30 - t * 34;
            const size = 4 + z * 1.6;
            fx.lineStyle(2, 0xc9ecff, 0.9 * (1 - t));
            fx.beginPath();
            fx.moveTo(zx - size, zy - size);
            fx.lineTo(zx + size, zy - size);
            fx.lineTo(zx - size, zy + size);
            fx.lineTo(zx + size, zy + size);
            fx.strokePath();
          }
        }

        if (sen.alerted) {
          fx.fillStyle(0xff1e56, 0.95);
          fx.fillRoundedRect(sen.x - 10, sen.y - 42, 4, 11, 2);
          fx.fillRoundedRect(sen.x - 2, sen.y - 44, 4, 11, 2);
          fx.fillRoundedRect(sen.x + 6, sen.y - 42, 4, 11, 2);
          fx.fillCircle(sen.x - 8, sen.y - 27, 2);
          fx.fillCircle(sen.x, sen.y - 29, 2);
          fx.fillCircle(sen.x + 8, sen.y - 27, 2);
        }
      }
    }

    if (this.keySprite && this.sim.keyPosition) {
      if (!this.sim.keyCollected) {
        const bobY = Math.sin(this.sim.tick * 0.08) * 5;
        this.keySprite.setVisible(true);
        this.keySprite.setDisplaySize(46, 46);
        this.keySprite.setPosition(
          this.sim.keyPosition.x,
          this.sim.keyPosition.y + bobY
        );
      } else {
        this.keySprite.setVisible(true);
        this.keySprite.setDisplaySize(28, 28);
        this.keySprite.setPosition(
          this.sim.player.x + ACTOR_WIDTH / 2 + 22,
          this.sim.player.y - 8
        );
      }
    }

    // 10. Update Ghost & Player Sprites. Living clones are solid: a cap of
    // light on their heads shows where you can stand. Statues stay as stone;
    // shattered, eaten and lost clones are gone.
    for (let i = 0; i < this.sim.ghosts.length; i += 1) {
      const ghost = this.sim.ghosts[i]!;
      const gs = this.ghostSprites[i];
      if (!gs) continue;
      const variant = this.ghostVariant(i, relaySlot);
      if (ghost.fate === 'active') {
        this.updateActorSprite(gs, ghost, variant);
        if (!this.sim.level.classicClones) {
          const color = cloneColor(i, relaySlot);
          const ridden =
            this.sim.player.rideIdx === i ||
            this.sim.ghosts.some((g) => g.alive && g.rideIdx === i);
          const capY = ghost.y + 3 - RIDE_LIFT - this.visualLift(ghost);
          const cx = ghost.x + ACTOR_WIDTH / 2;
          fx.fillStyle(color, ridden ? 0.35 : 0.18);
          fx.fillEllipse(cx, capY, ACTOR_WIDTH + 6, 7);
          fx.lineStyle(ridden ? 3 : 2.2, color, ridden ? 1 : 0.8);
          fx.lineBetween(cx - 10, capY, cx + 10, capY);
        }
      } else if (ghost.fate === 'petrified') {
        // A solid stone silhouette (the ghost art is see-through), cracked.
        const tex = 'char-hooded-runner-idle-0';
        if (this.textures.exists(tex)) gs.setTexture(tex);
        gs.setTint(STONE_TINT).setTintMode(Phaser.TintModes.FILL).setAlpha(1);
        gs.setPosition(ghost.x + ACTOR_WIDTH / 2, ghost.y + ACTOR_HEIGHT + 3);
        gs.setVisible(true);
        const sx = ghost.x + ACTOR_WIDTH / 2;
        const top = ghost.y + 3 - RIDE_LIFT;
        fx.lineStyle(1.6, 0x4a4558, 0.9);
        fx.beginPath();
        fx.moveTo(sx - 5, top + 8);
        fx.lineTo(sx - 1, top + 18);
        fx.lineTo(sx - 6, top + 28);
        fx.lineTo(sx - 2, top + 40);
        fx.strokePath();
        fx.beginPath();
        fx.moveTo(sx + 6, top + 22);
        fx.lineTo(sx + 2, top + 32);
        fx.lineTo(sx + 7, top + 44);
        fx.strokePath();
        fx.lineStyle(2, 0xe6e1f2, 0.7);
        fx.lineBetween(sx - 10, top, sx + 10, top);
      } else {
        gs.setVisible(false);
      }
    }

    this.sim.player.skinId = gameController.profile.selectedSkin;
    if (!this.playerExiting) {
      this.updateActorSprite(
        this.playerSprite,
        this.sim.player,
        this.sim.player.skinId
      );
    }

    this.drawTutorialMarker(fx, pulse);
    this.bossStage?.update(
      this.sim,
      dtSec,
      fx,
      this.ghostSprites,
      (idx) =>
        this.sim.ghosts[idx]?.fate === 'petrified'
          ? { alpha: 1, tint: STONE_TINT }
          : idx === relaySlot
            ? { alpha: 0.82, tint: RELAY_TINT }
            : { alpha: 1, tint: null },
      this.viewRect
    );
    this.drawEditorOverlay();

    // 10b. Clone-assist rings
    for (let i = this.assistRings.length - 1; i >= 0; i -= 1) {
      const ring = this.assistRings[i]!;
      ring.age += dtSec;
      const t = ring.age / ASSIST_RING_SEC;
      if (t >= 1) {
        this.assistRings.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      fx.lineStyle(4 * fade + 1, ring.color, 0.9 * fade);
      fx.strokeCircle(ring.x, ring.y, 12 + t * 70);
      fx.lineStyle(2, 0xffffff, 0.7 * fade);
      fx.strokeCircle(ring.x, ring.y, 6 + t * 42);
      fx.fillStyle(ring.color, 0.22 * fade);
      fx.fillEllipse(ring.x, ring.y + 2, 70 + t * 40, 16);
    }

    // 11. Step & Draw Dust / Burst Particles
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const pt = this.particles[i]!;
      pt.x += pt.vx * dtSec;
      pt.y += pt.vy * dtSec;
      pt.alpha -= dtSec * 1.9;
      if (pt.alpha <= 0) {
        this.particles.splice(i, 1);
      } else {
        fx.fillStyle(pt.color, pt.alpha);
        fx.fillCircle(pt.x, pt.y, pt.radius);
      }
    }
  }

  /** Shows the chamber's backdrop, loading it first if boot didn't. */
  private showBackdrop(level: LevelDef): void {
    const apply = (key: string): void => {
      if (!this.bgImage || !this.textures.exists(key)) return;
      this.bgImage.setTexture(key);
      this.fitBackground(0);
    };
    if (this.textures.exists(level.bgKey)) {
      apply(level.bgKey);
      return;
    }
    apply('clocktower-bg');
    this.load.image(level.bgKey, level.bgAssetUrl);
    this.load.once(`filecomplete-image-${level.bgKey}`, () => {
      if (this.sim?.level.bgKey === level.bgKey) apply(level.bgKey);
    });
    this.load.start();
  }

  /** Cracks on crumbling ledges; they shake, fall, and fade back in. */
  private drawCrumblingLedges(fx: Phaser.GameObjects.Graphics): void {
    for (const plat of this.sim.level.platforms) {
      if (!plat.crumble) continue;
      const state = this.sim.crumbles[plat.id];
      const sprite = this.crumbleSprites.get(plat.id);
      if (!state || !sprite) continue;
      const shaking = state.phase === 'shaking';
      const gone = state.phase === 'gone';
      const jitter = shaking ? Math.sin(this.sim.tick * 2.3) * 1.6 : 0;
      sprite.setPosition(plat.x + jitter, plat.y - 2);
      sprite.setAlpha(gone ? 0.14 : 1);
      if (gone) sprite.setTint(CRUMBLE_COLOR);
      else sprite.clearTint();

      if (gone) {
        // Ghost outline and a bar filling up until it grows back.
        fx.lineStyle(1.5, CRUMBLE_COLOR, 0.45);
        fx.strokeRoundedRect(plat.x, plat.y, plat.width, plat.height, 4);
        const regrow = 1 - state.ticks / CRUMBLE_RESPAWN_TICKS;
        fx.fillStyle(0x12092b, 0.7);
        fx.fillRect(plat.x + 6, plat.y + plat.height - 6, plat.width - 12, 3);
        fx.fillStyle(CRUMBLE_COLOR, 0.8);
        fx.fillRect(
          plat.x + 6,
          plat.y + plat.height - 6,
          (plat.width - 12) * Phaser.Math.Clamp(regrow, 0, 1),
          3
        );
        continue;
      }

      // Cracks: deeper and wider while it's giving way.
      const depth = shaking
        ? 0.5 + 0.5 * (1 - state.ticks / CRUMBLE_DELAY_TICKS)
        : 0.35;
      fx.lineStyle(shaking ? 2.2 : 1.6, 0x1a0b06, 0.85);
      for (const f of [0.22, 0.5, 0.79]) {
        const cx = plat.x + jitter + plat.width * f;
        const top = plat.y + 1;
        const len = (plat.height + 6) * depth;
        fx.beginPath();
        fx.moveTo(cx, top);
        fx.lineTo(cx - 4, top + len * 0.35);
        fx.lineTo(cx + 3, top + len * 0.65);
        fx.lineTo(cx - 2, top + len);
        fx.strokePath();
      }
      fx.lineStyle(1.4, CRUMBLE_COLOR, shaking ? 0.95 : 0.55);
      fx.lineBetween(
        plat.x + jitter + 4,
        plat.y + 1,
        plat.x + jitter + plat.width - 4,
        plat.y + 1
      );
      if (shaking && this.sim.tick % 4 === 0) {
        this.particles.push({
          x: plat.x + Math.random() * plat.width,
          y: plat.y + plat.height,
          vx: (Math.random() - 0.5) * 20,
          vy: 30 + Math.random() * 40,
          radius: 1.5 + Math.random() * 1.5,
          alpha: 0.9,
          color: 0xc79a6b,
        });
      }
    }
  }

  /** You landed on a clone's head. */
  private celebrateEchoStep(ghostIdx: number): void {
    const ghost = this.sim.ghosts[ghostIdx];
    if (!ghost) return;
    const relaySlot = gameController.isRelayRun() ? 0 : -1;
    const color =
      ghost.fate === 'petrified' ? 0xd9d4e8 : cloneColor(ghostIdx, relaySlot);
    const x = ghost.x + ACTOR_WIDTH / 2;
    soundManager.playEchoStep();
    this.assistRings.push({ x, y: ghost.y, color, age: 0.35 });
    for (let i = 0; i < 8; i += 1) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 22,
        y: ghost.y,
        vx: (Math.random() - 0.5) * 70,
        vy: -10 - Math.random() * 30,
        radius: 1.8 + Math.random() * 1.6,
        alpha: 0.9,
        color,
      });
    }
  }

  /** Clone deaths, short circuits, crumbling ledges and waking sentinels. */
  private showWorldEvent(ev: string): void {
    const [kind, a, b] = ev.split(':');
    const relaySlot = gameController.isRelayRun() ? 0 : -1;
    const cloneAt = (
      idx: string | undefined
    ): { ghost: ActorState; i: number } | null => {
      const i = Number(idx);
      const ghost = this.sim.ghosts[i];
      return ghost ? { ghost, i } : null;
    };
    const burst = (
      x: number,
      y: number,
      count: number,
      colors: number[],
      speed: number
    ): void => {
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
        const v = speed * (0.4 + Math.random() * 0.6);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v - 20,
          radius: 1.8 + Math.random() * 2.6,
          alpha: 1,
          color: colors[i % colors.length]!,
        });
      }
    };

    if (kind === 'clone-shorted') {
      const hit = cloneAt(a);
      const laser = this.sim.level.lasers.find((ls) => ls.id === b);
      if (!hit) return;
      const cx = hit.ghost.x + ACTOR_WIDTH / 2;
      const cy = hit.ghost.y + ACTOR_HEIGHT / 2;
      const color = cloneColor(hit.i, relaySlot);
      soundManager.playCloneShatter();
      burst(cx, cy, 26, [color, 0xffffff, 0xff1e56], 190);
      this.cameras.main.shake(140, 0.003);
      if (laser) {
        burst(laser.x1, laser.y1 + 28, 12, [0x7fe7ff, 0xffffff], 120);
      }
      this.floatWorldLabel('SHORTED!', cx, hit.ghost.y - 8, 0x7fe7ff);
      this.markCloneFate(hit.i, 'shattered');
    } else if (kind === 'clone-petrified') {
      const hit = cloneAt(a);
      if (!hit) return;
      const cx = hit.ghost.x + ACTOR_WIDTH / 2;
      soundManager.playPetrify();
      burst(cx, hit.ghost.y + ACTOR_HEIGHT - 6, 18, [0xb8b2c8, 0x6f6a80], 110);
      this.ghostSprites[hit.i]?.setTint(STONE_TINT).setAlpha(1);
      this.floatWorldLabel('STONE STEP', cx, hit.ghost.y - 8, 0xd9d4e8);
      this.markCloneFate(hit.i, 'petrified');
    } else if (kind === 'clone-devoured') {
      const hit = cloneAt(a);
      const sen = this.sim.sentinels.find((s) => s.id === b);
      if (!hit) return;
      const x = sen ? sen.x : hit.ghost.x + ACTOR_WIDTH / 2;
      const y = sen ? sen.y : hit.ghost.y + ACTOR_HEIGHT / 2;
      soundManager.playDevour();
      burst(x, y, 20, [cloneColor(hit.i, relaySlot), 0xff8a3d, 0xffffff], 150);
      this.floatWorldLabel('GULP! Zzz', x, y - 34, 0x9fd8ff);
      this.markCloneFate(hit.i, 'devoured');
    } else if (kind === 'clone-lost') {
      const hit = cloneAt(a);
      if (hit) this.markCloneFate(hit.i, 'lost');
    } else if (kind === 'crumble-shake') {
      soundManager.playCrumbleShake();
    } else if (kind === 'crumble-fall') {
      const plat = this.sim.level.platforms.find((p) => p.id === a);
      soundManager.playCrumbleFall();
      if (plat) {
        for (let i = 0; i < 16; i += 1) {
          this.particles.push({
            x: plat.x + Math.random() * plat.width,
            y: plat.y + Math.random() * plat.height,
            vx: (Math.random() - 0.5) * 60,
            vy: 40 + Math.random() * 120,
            radius: 2 + Math.random() * 3,
            alpha: 1,
            color: i % 2 === 0 ? 0x8a6a4c : CRUMBLE_COLOR,
          });
        }
      }
    } else if (kind === 'crumble-restore') {
      soundManager.playCrumbleRestore();
    } else if (kind === 'laser-restored') {
      soundManager.playLaserRestore();
    } else if (kind === 'sentinel-woke') {
      soundManager.playSentinelWake();
    }
  }

  /** Records a clone's death once (HUD slot + sprite). */
  private markCloneFate(idx: number, fate: CloneFate): void {
    if (this.shownFates[idx] === fate) return;
    this.shownFates[idx] = fate;
    sharedGameUiInstance?.markCloneFate(idx, fate);
  }

  /** A short tag that pops up in the world and floats away. */
  private floatWorldLabel(
    text: string,
    x: number,
    y: number,
    color: number
  ): void {
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2);
    const k = this.worldTextScale();
    label.setScale(0.6 * k);
    this.assistLabels.push(label);
    this.tweens.add({
      targets: label,
      scale: k,
      duration: 160,
      ease: 'Back.Out',
    });
    this.tweens.add({
      targets: label,
      y: y - 30,
      alpha: 0,
      delay: 650,
      duration: 480,
      onComplete: () => {
        this.assistLabels = this.assistLabels.filter((l) => l !== label);
        label.destroy();
      },
    });
  }

  /**
   * Fires when a clone *arrives* on a switch, even if you're already on it:
   * that hand-off ("my past self has this now") is the moment that matters.
   */
  private detectGhostAssists(): Set<string> {
    const assisted = new Set<string>();
    for (const sw of this.sim.level.switches) {
      const idx = this.sim.ghosts.findIndex((g) => isActorOnSwitch(g, sw));
      const before = this.ghostOnSwitch.get(sw.id);
      if (idx === -1) {
        this.ghostOnSwitch.delete(sw.id);
      } else {
        this.ghostOnSwitch.set(sw.id, idx);
        if (before === undefined) {
          assisted.add(sw.id);
          this.celebrateGhostAssist(sw.id, idx);
        }
      }
    }
    return assisted;
  }

  /**
   * The key "aha" moment: a past run presses a switch for you. Distinct chime,
   * ring burst + sparkles at the plate, a floating tag, a pop on the clone,
   * and a pulse on its HUD slot.
   */
  private celebrateGhostAssist(switchId: string, ghostIdx: number): void {
    const sw = this.sim.level.switches.find((s) => s.id === switchId);
    if (!sw) return;
    const isRelay = gameController.isRelayRun() && ghostIdx === 0;
    const color = isRelay
      ? RELAY_TINT
      : ghostIdx % 2 === 0
        ? 0x00f5ff
        : 0xc77dff;
    const x = sw.x + sw.width / 2;
    const y = sw.y - 4;

    soundManager.playGhostAssist();
    this.lastAssistAtMs = performance.now();
    this.assistRings.push({ x, y, color, age: 0 });
    for (let i = 0; i < 16; i += 1) {
      const angle = Math.PI + (i / 15) * Math.PI;
      const speed = 70 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.5,
        alpha: 1,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }

    const label = this.add
      .text(x, y - 44, isRelay ? 'RELAY!' : 'CLONE!', {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2);
    const k = this.worldTextScale();
    label.setScale(0.6 * k);
    this.assistLabels.push(label);
    this.tweens.add({
      targets: label,
      scale: k,
      duration: 160,
      ease: 'Back.Out',
    });
    this.tweens.add({
      targets: label,
      y: y - 74,
      alpha: 0,
      delay: 520,
      duration: 480,
      onComplete: () => {
        this.assistLabels = this.assistLabels.filter((l) => l !== label);
        label.destroy();
      },
    });

    const sprite = this.ghostSprites[ghostIdx];
    if (sprite) {
      const baseX = sprite.scaleX;
      const baseY = sprite.scaleY;
      this.tweens.add({
        targets: sprite,
        scaleX: baseX * 1.18,
        scaleY: baseY * 1.18,
        duration: 110,
        yoyo: true,
        onComplete: () => sprite.setScale(baseX, baseY),
      });
    }

    sharedGameUiInstance?.pulseCloneSlot(ghostIdx);
  }

  /**
   * World-space labels shrink with the canvas; on a phone the 960px world is
   * drawn ~400px wide, so scale labels back up to stay readable.
   */
  private worldTextScale(): number {
    const cssPxPerWorldPx =
      this.cameras.main.zoom / Math.max(0.01, getStageLayout().renderScale);
    return Phaser.Math.Clamp(1.3 / cssPxPerWorldPx, 1, 2.4);
  }

  /**
   * Sizes the canvas to the screen and lays the level out full width with
   * its floor on the bottom edge (centred with backdrop on the sides only in
   * the editor, or on extreme ultra-wide screens).
   */
  private applyViewport(layout: StageLayout): void {
    const scale = layout.renderScale;
    const width = Math.max(1, Math.round(layout.stageWidth * scale));
    const height = Math.max(1, Math.round(layout.stageHeight * scale));
    if (this.scale.width !== width || this.scale.height !== height) {
      this.scale.resize(width, height);
    }
    const cam = this.cameras.main;
    cam.setSize(width, height);

    // The chamber's walls span the screen width and its floor sits on the
    // bottom edge. The editor must keep every grid row clear of its
    // toolbars; play only guarantees the exit, key, sentinels and spawn stay
    // on screen (true for every chamber on common phones and desktops).
    const level = this.sim?.level ?? gameController.currentLevel;
    const editing = gameController.mode === 'edit';
    const frame: LevelFrame = editing
      ? { left: 0, right: WORLD_WIDTH, bottom: EDITOR_ROWS * EDITOR_CELL }
      : levelFrame(level);
    this.frame = frame;
    const frameWidth = frame.right - frame.left;
    const cssPerWorld = editing
      ? Math.min(
          layout.stageWidth / frameWidth,
          Math.max(1, layout.stageHeight - layout.safeTop) / frame.bottom
        )
      : Math.min(
          layout.stageWidth / frameWidth,
          layout.stageHeight / Math.max(1, frame.bottom - levelGuardTop(level))
        );
    const zoom = cssPerWorld * scale;
    cam.setZoom(zoom);

    const viewWidth = width / zoom;
    const viewHeight = height / zoom;
    const centerX = (frame.left + frame.right) / 2;
    const centerY = frame.bottom - viewHeight / 2;
    cam.centerOn(centerX, centerY);

    this.viewRect = {
      x: centerX - viewWidth / 2,
      y: centerY - viewHeight / 2,
      width: viewWidth,
      height: viewHeight,
    };
    for (const mote of this.ambientMotes) {
      if (
        mote.x < this.viewRect.x ||
        mote.x > this.viewRect.x + viewWidth ||
        mote.y < this.viewRect.y ||
        mote.y > this.viewRect.y + viewHeight
      ) {
        mote.x = this.viewRect.x + Math.random() * viewWidth;
        mote.y = this.viewRect.y + Math.random() * viewHeight;
      }
    }
    this.drawLevelFrame();
    this.fitBackground(0);
  }

  /** Backdrop art covers the full visible view (plus room for parallax). */
  private fitBackground(offsetX: number): void {
    const bg = this.bgImage;
    if (!bg) return;
    const view = this.viewRect;
    const needW = view.width + 60;
    const needH = view.height + 30;
    const aspect = bg.frame.width / Math.max(1, bg.frame.height);
    const width = Math.max(needW, needH * aspect);
    bg.setDisplaySize(width, width / aspect);
    bg.setPosition(view.x + view.width / 2 + offsetX, view.y + view.height / 2);
  }

  /**
   * When the level is narrower than the screen, soften its left/right edges
   * into the backdrop. (Above the level the backdrop simply continues.)
   */
  private drawLevelFrame(): void {
    const g = this.frameGraphics;
    g.clear();
    const v = this.viewRect;
    const { left, right } = this.frame;
    // Walls already touch the screen edges: nothing to soften.
    if (v.x >= left - 1 && v.x + v.width <= right + 1) return;
    const steps = 8;
    const band = 6;
    const maxAlpha = 0.45;
    const ring = steps * band;
    const top = v.y;
    const h = v.height;
    for (let i = 0; i < steps; i += 1) {
      const d0 = i * band;
      g.fillStyle(0x07040f, (maxAlpha * (i + 0.5)) / steps);
      g.fillRect(left - d0 - band, top, band, h);
      g.fillRect(right + d0, top, band, h);
    }
    g.fillStyle(0x07040f, maxAlpha);
    g.fillRect(v.x, top, Math.max(0, left - ring - v.x), h);
    g.fillRect(
      right + ring,
      top,
      Math.max(0, v.x + v.width - (right + ring)),
      h
    );
  }

  /** The runner steps into the portal: a clear, readable "escaped" beat. */
  private playEscapeAnimation(): void {
    const exit = this.sim.level.exit;
    const doorY = exit.y - 40;
    this.playerExiting = true;
    this.assistRings.push({ x: exit.x, y: doorY, color: 0xffd166, age: 0 });
    for (let i = 0; i < 22; i += 1) {
      const angle = (i / 22) * Math.PI * 2;
      const speed = 60 + Math.random() * 90;
      this.particles.push({
        x: exit.x,
        y: doorY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.5,
        alpha: 1,
        color: i % 2 === 0 ? 0xffd166 : 0x00f5ff,
      });
    }
    const sprite = this.playerSprite;
    this.tweens.add({
      targets: sprite,
      x: exit.x,
      y: exit.y - 4,
      scaleX: sprite.scaleX * 0.55,
      scaleY: sprite.scaleY * 0.55,
      alpha: 0,
      duration: 420,
      ease: 'Quad.In',
    });
  }

  private haltBrokenReplay(): void {
    if (this.replayHalted) return;
    this.replayHalted = true;
    sharedGameUiInstance?.setReplayResult({ escaped: false });
  }

  /**
   * Longer beat when a clone assist just opened the way, or a boss is
   * being defeated, so the moment is seen.
   */
  private escapeHoldMs(): number {
    if (this.bossStage) return 1700;
    return performance.now() - this.lastAssistAtMs < 1200 ? 1100 : 450;
  }

  /** Boss chambers open with a title card; the run waits until it clears. */
  private maybeShowBossIntro(): void {
    const boss = this.sim.level.boss;
    if (!boss) {
      this.bossIntroShownFor = null;
      return;
    }
    if (gameController.isWatchingReplay || gameController.mode !== 'play') {
      this.bossStage?.cancelEntrance();
      return;
    }
    if (
      this.bossIntroShownFor === this.sim.level.id ||
      gameController.pausedForModal
    ) {
      return;
    }
    this.bossIntroShownFor = this.sim.level.id;
    // The boss performs its entrance (emerge → rise → roar → taunt) while
    // the title card is up; the run starts once it has finished.
    this.bossIntroUntil = performance.now() + 2300;
    this.bossStage?.playEntrance();
    sharedGameUiInstance?.showBossIntro(boss.boss);
  }

  private ghostVariant(idx: number, relaySlot: number): CharacterVariant {
    if (idx === relaySlot) return 'hooded-runner';
    return idx % 2 === 0 ? 'ghost-cyan' : 'ghost-purple';
  }

  /** Bouncing pointer + label that tells first-time players exactly where to go. */
  private drawTutorialMarker(
    fx: Phaser.GameObjects.Graphics,
    pulse: number
  ): void {
    if (gameController.mode !== 'tutorial' || gameController.isWatchingReplay) {
      this.markerLabel.setVisible(false);
      return;
    }
    const step = gameController.tutorialStep;
    const sw = this.sim.level.switches[0];
    let target: { x: number; y: number; label: string } | null = null;
    if ((step === 'reach-switch' || step === 'record') && sw) {
      target = {
        x: sw.x + sw.width / 2,
        y: sw.y - (step === 'record' ? 78 : 30),
        label:
          step === 'record'
            ? getStageLayout().controls === 'touch'
              ? 'TAP RECORD'
              : 'PRESS  R'
            : 'SWITCH',
      };
    } else if (step === 'watch-clone' || step === 'escape') {
      target = {
        x: this.sim.level.exit.x,
        y: this.sim.level.exit.y - 118,
        label: step === 'escape' ? 'GO!' : 'EXIT',
      };
      const ghost = this.sim.ghosts[0];
      if (ghost && step === 'watch-clone') {
        const gx = ghost.x + ACTOR_WIDTH / 2;
        const gy = ghost.y + ACTOR_HEIGHT / 2;
        fx.lineStyle(2.5, 0x00f5ff, 0.55 + 0.35 * pulse);
        fx.strokeCircle(gx, gy, 30 + pulse * 5);
      }
    }
    if (!target || step === 'done') {
      this.markerLabel.setVisible(false);
      return;
    }
    const bob = Math.sin(this.sim.tick * 0.15) * 5;
    const tipY = target.y + bob;
    const k = this.worldTextScale();
    fx.fillStyle(0xffd670, 0.95);
    fx.fillTriangle(
      target.x - 10 * k,
      tipY - 12 * k,
      target.x + 10 * k,
      tipY - 12 * k,
      target.x,
      tipY
    );
    this.markerLabel
      .setText(target.label)
      .setScale(k)
      .setPosition(target.x, tipY - 13 * k)
      .setVisible(true);
  }

  /** Grid, hover cursor and placement problems while editing a chamber. */
  private drawEditorOverlay(): void {
    const g = this.editorGraphics;
    g.clear();
    if (gameController.mode !== 'edit') return;

    const width = EDITOR_COLS * EDITOR_CELL;
    const height = EDITOR_ROWS * EDITOR_CELL;
    g.fillStyle(0x0b0719, 0.28);
    g.fillRect(0, 0, width, height);
    g.lineStyle(1, 0xffffff, 0.09);
    for (let c = 0; c <= EDITOR_COLS; c += 1) {
      g.lineBetween(c * EDITOR_CELL, 0, c * EDITOR_CELL, height);
    }
    for (let r = 0; r <= EDITOR_ROWS; r += 1) {
      g.lineBetween(0, r * EDITOR_CELL, width, r * EDITOR_CELL);
    }
    g.lineStyle(2, 0xc77dff, 0.7);
    g.strokeRect(0, 0, width, height);

    const spec = gameController.editorSpec;

    // Laser beams preview (they are off-screen data until play, so sketch them)
    for (const ls of spec.lasers) {
      const floor = laserFloorRow(spec, ls);
      const cx = ls.col * EDITOR_CELL + EDITOR_CELL / 2;
      g.lineStyle(3, switchColorHex(ls.color), 0.5);
      g.lineBetween(cx, ls.row * EDITOR_CELL + 30, cx, floor * EDITOR_CELL);
    }

    // Spawn marker
    if (spec.spawn) {
      const x = spec.spawn.col * EDITOR_CELL;
      const y = spec.spawn.row * EDITOR_CELL;
      g.lineStyle(2, 0xffffff, 0.85);
      g.strokeRoundedRect(x + 3, y + 3, EDITOR_CELL - 6, EDITOR_CELL - 6, 6);
    }

    // Objects that are no longer valid (e.g. the floor under a switch was erased)
    const flagIfInvalid = (
      kind: 'switch' | 'laser' | 'spawn' | 'exit',
      pos: { col: number; row: number }
    ): void => {
      if (describePlacementProblem(spec, kind, pos)) {
        const x = pos.col * EDITOR_CELL;
        const y = pos.row * EDITOR_CELL;
        g.lineStyle(3, 0xff2a55, 0.95);
        g.strokeRect(x + 2, y + 2, EDITOR_CELL - 4, EDITOR_CELL - 4);
        g.lineBetween(x + 8, y + 8, x + EDITOR_CELL - 8, y + EDITOR_CELL - 8);
        g.lineBetween(x + EDITOR_CELL - 8, y + 8, x + 8, y + EDITOR_CELL - 8);
      }
    };
    if (spec.spawn) flagIfInvalid('spawn', spec.spawn);
    if (spec.exit) flagIfInvalid('exit', spec.exit);
    for (const sw of spec.switches) flagIfInvalid('switch', sw);
    for (const ls of spec.lasers) flagIfInvalid('laser', ls);

    // Hover cursor, red when the current tool can't go there
    const hover = this.hoverCell;
    if (hover) {
      const tool = gameController.editorTool;
      const isObject =
        tool === 'switch' ||
        tool === 'laser' ||
        tool === 'spawn' ||
        tool === 'exit';
      const blocked =
        isObject &&
        describePlacementProblem(spec, tool, {
          ...hover,
          color: gameController.editorColor,
        }) !== null;
      const color = blocked
        ? 0xff2a55
        : tool === 'erase'
          ? 0xff85b3
          : isObject && (tool === 'switch' || tool === 'laser')
            ? switchColorHex(gameController.editorColor)
            : 0x00f5ff;
      g.fillStyle(color, 0.18);
      g.fillRect(
        hover.col * EDITOR_CELL,
        hover.row * EDITOR_CELL,
        EDITOR_CELL,
        EDITOR_CELL
      );
      g.lineStyle(2, color, 0.95);
      g.strokeRect(
        hover.col * EDITOR_CELL,
        hover.row * EDITOR_CELL,
        EDITOR_CELL,
        EDITOR_CELL
      );
    }
  }
}
