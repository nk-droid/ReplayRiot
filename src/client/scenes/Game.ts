import { Scene } from 'phaser';
import * as Phaser from 'phaser';
import { INPUT_NONE } from '../../shared/api';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  ARROW_SPEED,
  ARROW_STEP_WIDTH,
  buildGhostRunFromState,
  calculateStars,
  createInitialSimulation,
  CRUMBLE_DELAY_TICKS,
  CRUMBLE_RESPAWN_TICKS,
  DRAWBRIDGE_FALL_TICKS,
  DRAWBRIDGE_THICKNESS,
  drawbridgeDeck,
  DT,
  isActorOnSwitch,
  isPlatformSolid,
  LASER_SHORT_TICKS,
  laserPulseOn,
  lockedSlotCount,
  SENTINEL_STUN_TICKS,
  stepSimulation,
  switchWeight,
  TICK_RATE,
  ticksToMs,
  type ActorState,
  type CloneFate,
  type SimulationState,
} from '../../shared/simulation';
import { bossPhaseAt } from '../../shared/bosses';
import {
  describePlacementProblem,
  EDITOR_CELL,
  EDITOR_COLS,
  EDITOR_ROWS,
  laserFloorRow,
  type EditorObjectKind,
} from '../../shared/editor';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type ArrowTrapDef,
  type DrawbridgeDef,
  type LevelDef,
  type PlatformDef,
  type TripwireDef,
} from '../../shared/levels';
import {
  frameChamber,
  levelBand,
  levelContentBottom,
  levelContentTop,
  levelFrame,
  type LevelFrame,
} from '../../shared/framing';
import { canRecordInTutorial } from '../../shared/tutorial';
import {
  clientToGame,
  getStageLayout,
  onStageLayout,
  type StageLayout,
} from '../layout';
import {
  PLATE_TEXTURES,
  getOrCreatePlatformTexture,
  ghostVariantForSkin,
  type CharacterFrame,
  type CharacterVariant,
} from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';
import { BossStage } from './BossStage';
import { LastEchoStage } from './LastEchoStage';
import { CopycatStage } from './CopycatStage';
import { LagwardenStage } from './LagwardenStage';
import { WraithStage } from './WraithStage';
import { OrreryStage } from './OrreryStage';
import { StoneheartStage } from './StoneheartStage';
import { ShacklejawStage } from './ShacklejawStage';
import { GaolerStage } from './GaolerStage';
import { MagnetPriorStage } from './MagnetPriorStage';
import { HourglassLeechStage } from './HourglassLeechStage';
import { HollowTwinStage } from './HollowTwinStage';
import { GraveboundBishopStage } from './GraveboundBishopStage';
import { EchoThiefStage } from './EchoThiefStage';
import { SlowWaterLayer, SlowtideAbbotStage } from './SlowtideAbbotStage';
import { LeadenCollectorStage } from './LeadenCollectorStage';
import { BellringerStage } from './BellringerStage';
import { LanternShepherdStage } from './LanternShepherdStage';
import { JestersStage } from './JestersStage';
import { StutterChoirStage } from './StutterChoirStage';
import { PhaseDuchessStage } from './PhaseDuchessStage';
import { QuickhandRegentStage } from './QuickhandRegentStage';
import { SovereignStage } from './SovereignStage';
import { WardensRepriseStage } from './WardensRepriseStage';
import { ParadoxSeerStage } from './ParadoxSeerStage';
import { slowFieldsIn } from '../../shared/slowField';
import { MirrorMatronStage } from './MirrorMatronStage';
import { WorldExtras } from './WorldExtras';
import { GlassRenderer } from './GlassRenderer';
import { BellRenderer } from './BellRenderer';
import { TurretRenderer } from './TurretRenderer';
import { GrateRenderer } from './GrateRenderer';
import {
  SwitchLinkRenderer,
  badgeWallAnchorY,
  circuitColor,
  drawCarvedGlyph,
  drawFaintGlyph,
  glyphFor,
  glyphOrder,
} from './SwitchLinkRenderer';
import { TiledStrip } from './TiledStrip';
import { BackdropVeil } from './BackdropVeil';
import { isGrate } from '../../shared/grates';
import { SealRenderer } from './SealRenderer';
// Daily 90: crown points' lamps, held or kept.
import { CrownRenderer } from './CrownRenderer';
import { KeyPromptRenderer } from './KeyPromptRenderer';
import { DriveGearRenderer } from './DriveGearRenderer';
import { EclipseRenderer } from './EclipseRenderer';
import { eclipseCycle, skyTick } from '../../shared/eclipse';
import { BoulderRenderer } from './BoulderRenderer';
import { BloomRenderer } from './BloomRenderer';
import { IceRenderer } from './IceRenderer';
import { VentRenderer } from './VentRenderer';
import { LatticeRenderer } from './LatticeRenderer';
import { FrozenEchoRenderer } from './FrozenEchoRenderer';
import { GloomRenderer } from './GloomRenderer';
import { TimerRenderer } from './TimerRenderer';
import { PendulumRenderer } from './PendulumRenderer';
import { WaterRenderer } from './WaterRenderer';
import { BridgeRenderer } from './BridgeRenderer';
import { SluiceRenderer } from './SluiceRenderer';
// Daily 56: the drowned engine's flywheel.
import { FlywheelRenderer } from './FlywheelRenderer';
import { CisternRenderer } from './CisternRenderer';
import { CorruptionRenderer, levelShowsCorruption } from './CorruptionRenderer';
import { MirrorRenderer, levelShowsMirrors } from './MirrorRenderer';
import { ResonanceRenderer, levelShowsResonance } from './ResonanceRenderer';
import { AnchorRenderer, levelShowsAnchors } from './AnchorRenderer';
import { HoistRenderer } from './HoistRenderer';
import { FireRenderer } from './FireRenderer';
import { HoundRenderer, houndFrame } from './HoundRenderer';
import { RookRenderer } from './RookRenderer';
import { isBomb, levelUsesFire } from '../../shared/fire';
import { isIceBlock } from '../../shared/ice';
import { ChainRenderer, crusherHeadBox } from './ChainRenderer';
import { levelUsesChain } from '../../shared/chain';
import { levelHasMachines } from '../../shared/machines';
import {
  bossFrameMeta,
  ensureBossPreviewUrl,
  ensureLevelAssets,
  ensureRewardSkinLoaded,
  prunePlatformTextures,
  startBackgroundAssetWarmup,
} from '../assets/AssetGenerator';
import {
  CORE,
  LAST_ECHO_PHASE_NAMES,
  LAST_ECHO_PHASE_RULES,
} from '../../shared/lastEcho';
import {
  COPY_DUEL_RULE,
  COPYCAT_PHASE_NAMES,
  COPYCAT_PHASE_RULES,
  COPYCAT_PROP_IDS,
} from '../../shared/copycat';
import { stoneheartDrawsPlatform } from '../../shared/stoneheart';
import { gameController } from '../state/GameController';
import type { GameUI } from '../ui/GameUI';
import type { WorldBox } from '../ui/lessonSpots';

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

/** Points around a mote: Phaser's `fillCircle` lays ~100 whatever the size. */
const DOT_SIDES = 8;
const DOT_UNIT = Array.from({ length: DOT_SIDES }, (_, k) => ({
  x: Math.cos((k / DOT_SIDES) * Math.PI * 2),
  y: Math.sin((k / DOT_SIDES) * Math.PI * 2),
}));
const dotPoints = DOT_UNIT.map(() => new Phaser.Math.Vector2());

/** A few-pixel disc drawn with just enough points (reused every frame). */
const fillDot = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number
): void => {
  for (let k = 0; k < DOT_SIDES; k += 1) {
    const unit = DOT_UNIT[k]!;
    const point = dotPoints[k]!;
    point.x = x + unit.x * r;
    point.y = y + unit.y * r;
  }
  g.fillPoints(dotPoints, true);
};

/** Part of the chamber the camera keeps in view until `untilTick`. */
type ActionFocus = { minX: number; maxX: number; untilTick: number };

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

const RELAY_TINT = 0xffd166;
/** A gear hound stands this tall (world px; about its sheet's native size). */
const HOUND_HEIGHT = 70;
/** Clones turned to stone by spikes. */
const STONE_TINT = 0x8f8a9e;
const CRUMBLE_COLOR = 0xffa45c;
/**
 * The character art stands taller than the 38px hitbox, so whoever rides a
 * clone is drawn higher to stand on its hood instead of inside it. The lift
 * is measured from the art (see `rideStep`); this is the fallback.
 */
const RIDE_LIFT = 13;
/** Characters are drawn this size (world px), feet at the bottom edge. */
const CHARACTER_SIZE = 64;
/** A Heavy Arrow's iron head (as `IceRenderer` draws it in flight). */
const ARROW_IRON = 0x2f4256;
const ARROW_IRON_LIGHT = 0x7fa3c4;
/** A Resonance Arrow's shaft and glow (as `ResonanceRenderer` draws it). */
const ARROW_NOTE = 0xf4f0ff;
const ARROW_HUM = 0xc9d8ff;

/** A Heavy Arrow's iron head at (x, y), pointing along `dir`. */
const drawIronHead = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  dir: number,
  alpha: number
): void => {
  g.fillStyle(ARROW_IRON, alpha);
  g.fillTriangle(x + dir * 6, y, x - dir * 6, y - 5, x - dir * 6, y + 5);
  g.fillStyle(ARROW_IRON_LIGHT, 0.5 * alpha);
  g.fillCircle(x, y, 2);
};

/**
 * A level Resonance Arrow from tail to tip: white shaft and fletching,
 * and its note-shaped head unless the tip is buried in a panel.
 */
const drawWhiteArrow = (
  g: Phaser.GameObjects.Graphics,
  tailX: number,
  tipX: number,
  y: number,
  alpha: number,
  head: boolean
): void => {
  const dir = Math.sign(tipX - tailX) || 1;
  g.fillStyle(ARROW_HUM, 0.25 * alpha);
  g.fillCircle(tipX - dir * 4, y, 7);
  g.lineStyle(2, ARROW_NOTE, alpha);
  g.lineBetween(tailX, y, tipX - dir * (head ? 4 : 0), y);
  g.lineStyle(2, 0xffffff, 0.95 * alpha);
  for (const side of [-1, 1]) {
    g.lineBetween(tailX, y, tailX - dir * 6, y + 5 * side);
  }
  if (head) {
    g.fillStyle(ARROW_NOTE, alpha);
    g.fillEllipse(tipX - dir * 2, y, 8, 6);
  }
};

/** Tint that turns painted stone into iron for metal platforms. */
const METAL_TINT = 0xaeb8d4;
/** A pressure plate's art height, up and pressed (world px). */
const PLATE_HEIGHT = 22;
const PLATE_PRESSED_HEIGHT = 16;
/** The plate art's sloped ends (fractions of its 240 px frame). */
const PLATE_CUTS = { left: 0.3, right: 0.3 };
/**
 * A crystal spike cluster's height, and the width of its crystals (not its
 * frame's empty margins) at that height.
 */
const SPIKE_CLUSTER_HEIGHT = 30;
const SPIKE_ART_WIDTH = 56;
/** A wooden panel's board art is this wide (world px), whatever the panel. */
const PANEL_BOARD_WIDTH = 30;
/** The sprite's bottom edge sits this far below the hitbox's feet. */
const CHARACTER_FOOT_DROP = 3;

/** Where a run of a clone of this colour is drawn (cyan / purple / relay gold). */
const cloneColor = (idx: number, relaySlot: number): number =>
  idx === relaySlot ? RELAY_TINT : idx % 2 === 0 ? 0x00f5ff : 0xc77dff;

/** Each tripwire and the gargoyles it fires share a colour pip. */
const WIRE_COLORS = [0xffbe0b, 0xff2a85, 0x00f5d4, 0xc77dff];

/**
 * Gargoyle art (artifacts sheet): the mouth sits this far (source px) from
 * the frame's top-left in both the idle and firing frames, so swapping
 * frames keeps the arrow leaving the same spot.
 */
const GARGOYLE_MOUTH = { x: 154, y: 118 };
const GARGOYLE_HEIGHT = 44;
/** How long the firing frame shows after a gargoyle shoots. */
const GARGOYLE_FIRE_TICKS = 16;
/** Where the arrowhead enters the wood in the stuck-arrow art (0–1). */
const STUCK_ARROW_TIP = 0.82;
const STUCK_ARROW_WIDTH = 54;
/** A loose arrow lying on the floor. */
const PICKUP_ARROW_WIDTH = 40;
const ARROW_SPRITE_WIDTH = 50;
/** The collected key at the runner's hip (offsets from the sprite's feet). */
const CARRIED_KEY_SIZE = 20;
const CARRIED_KEY_OFFSET = { x: 7, y: 17 };
const CARRIED_KEY_ANGLE = 100;
/** Wide chambers: how far ahead of the runner the camera looks. */
const CAMERA_LOOK_AHEAD = 140;
/** Showing a tripwire's action: room around it, and around the runner. */
const ACTION_MARGIN = 70;
const RUNNER_MARGIN = 60;
/** The camera zooms out at most this far (screens wide) to show an action. */
const MAX_ACTION_ZOOM_OUT = 2;
/** How long the camera glides to the next segment after a beacon commit. */
const BEACON_PAN_SEC = 1.1;
/** The boss shot: glide to the boss and back, and where it's framed. */
const BOSS_SHOT_GLIDE_SEC = 0.6;
const BOSS_SHOT_EYE_LINE = 0.4;
/** The title card covers the screen below this share of its height. */
const BOSS_SHOT_CARD_TOP = 0.68;
/** The longest a chamber waits for its lazily loaded art before it starts. */
const LEVEL_ART_WAIT_MS = 5000;
/** The stage preview: holds on the exit and each beacon, and sweep speed. */
const PREVIEW_EXIT_HOLD = 0.5;
const PREVIEW_BEACON_HOLD = 0.25;
const PREVIEW_SPEED = 1400;
/** A plate's link tour: how long it holds on the plaque, and the glide back. */
const LINK_HOLD_SEC = 0.5;
const LINK_RETURN_SEC = 0.7;
/** The action stays framed this long after it's over. */
const ACTION_HOLD_TICKS = 50;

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
  /** Art extent per character texture (see `characterArtBounds`). */
  private artBounds = new Map<string, { top: number; bottom: number } | null>();
  /** Current (smoothed) rider lift per sprite. */
  private spriteLift = new Map<Phaser.GameObjects.Image, number>();
  private frameDtSec = 0;
  private switchSprites: TiledStrip[] = [];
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
  /** Stage 150: hourglass, hands, core, counterfeits, shade, arrows… */
  private lastEchoStage: LastEchoStage | null = null;
  /** Stage 8: the Copycat Automaton, its fence, hatches and Afterimage. */
  private copycatStage: CopycatStage | null = null;
  /** Stage 16: the Lagwarden's seal chains, Lever Reset and transitions. */
  private lagwardenStage: LagwardenStage | null = null;
  /** Stage 30: the Rewind Wraith, its rewinds, clasp and Hand-Spear. */
  private wraithStage: WraithStage | null = null;
  /** Stage 23: the Orrery Archer, its arm, aim lines and arrows. */
  private orreryStage: OrreryStage | null = null;
  /** Stage 36: the Stoneheart Knight, its gaze, charges, slams and heart. */
  private stoneheartStage: StoneheartStage | null = null;
  /** Stage 41: Shacklejaw, its charges, leashes, latch and escape ring. */
  private shacklejawStage: ShacklejawStage | null = null;
  /** Stage 44: the Ironchain Gaoler, his flails, shears and keyhole. */
  private gaolerStage: GaolerStage | null = null;
  /** Stage 51: the Magnet Prior, his breath, nails, keeper and copper rods. */
  private magnetPriorStage: MagnetPriorStage | null = null;
  /** Stage 58: the Hourglass Leech, its sucker, drinks, lurches and sac. */
  private leechStage: HourglassLeechStage | null = null;
  /** Stage 62: the Hollow Twin, its hunt, stomps, puddles, burns and pin. */
  private hollowTwinStage: HollowTwinStage | null = null;
  /** Stage 66: the Gravebound Bishop, his censer, pin, face and smoke. */
  private bishopStage: GraveboundBishopStage | null = null;
  /** Stage 80: the Echo Thief, his thefts, puppets, sack and face. */
  private thiefStage: EchoThiefStage | null = null;
  /** Stage 88: the Slowtide Abbot, his waves, hourglass and staff ring. */
  private abbotStage: SlowtideAbbotStage | null = null;
  /** Stage 95: the Leaden Collector, his anchors, ledger, buoys and valve. */
  private collectorStage: LeadenCollectorStage | null = null;
  /** Stage 102: the Bellringer of Reversal, his bell, rings and great weight. */
  private bellringerStage: BellringerStage | null = null;
  /** Stage 110: the Lantern Shepherd, his beam, antler rings and herd. */
  private shepherdStage: LanternShepherdStage | null = null;
  /** Stage 114: the Twinswap Jesters, their swaps, balls and rope. */
  private jestersStage: JestersStage | null = null;
  /** Stage 118: the Stutter Choir, its masks, visors, shards and skips. */
  private choirStage: StutterChoirStage | null = null;
  /** Stage 126: the Phase Duchess, her layers, orbs, wail and dance. */
  private duchessStage: PhaseDuchessStage | null = null;
  /** Stage 134: the Quickhand Regent, his hands, throwbacks, hexes and dash. */
  private quickhandStage: QuickhandRegentStage | null = null;
  /** Stage 149: the Sovereign of Hours and his four hours. */
  private sovereignStage: SovereignStage | null = null;
  /** Stage 146: Wardens' Reprise, three memories and their encore. */
  private repriseStage: WardensRepriseStage | null = null;
  /** Stage 142: the Paradox Seer, her marks, lances and dials. */
  private seerStage: ParadoxSeerStage | null = null;
  /** Slow water (`WaterDef.slow`) and the echoes on a half clock in it. */
  private slowWater: SlowWaterLayer | null = null;
  /** Stage 73: the Mirror Matron, her Reflections, shards, Waltz and pools. */
  private matronStage: MirrorMatronStage | null = null;
  /** Glass, haste fields, rift wakes, bullseyes, ropes, lifts, beacons. */
  private worldExtras: WorldExtras | null = null;
  /** The Gaol Chain and its machines (`ChainRenderer`). */
  private chainRenderer: ChainRenderer | null = null;
  /** Cracking glass panes (`GlassRenderer`). */
  private glassRenderer: GlassRenderer | null = null;
  /** Sanctum bells (`BellRenderer`). */
  private bellRenderer: BellRenderer | null = null;
  /** Bolt turrets and their bolts (`TurretRenderer`). */
  private turretRenderer: TurretRenderer | null = null;
  /** One-way grates (`GrateRenderer`). */
  private grateRenderer: GrateRenderer | null = null;
  /** Plate glyphs, target plaques and press sparks (`SwitchLinkRenderer`). */
  private switchLinks: SwitchLinkRenderer | null = null;
  /** Keyboard players' first-use key prompts (`KeyPromptRenderer`). */
  private keyPrompts: KeyPromptRenderer | null = null;
  /** Lesson pictures taken so far (their texture keys stay unique). */
  private captureSeq = 0;
  /** Lesson pictures waiting for the next frame (`captureWorld`). */
  private captureQueue: Array<{
    levelId: string;
    box: WorldBox;
    width: number;
    height: number;
    resolve: (url: string | null) => void;
  }> = [];
  /** The real view while a frame is drawn for lesson pictures. */
  private captureRealView: {
    x: number;
    y: number;
    width: number;
    height: number;
  } | null = null;
  /** Gate seals: badges, padlocks, pips (`SealRenderer`). */
  private sealRenderer: SealRenderer | null = null;
  /** Daily 90: crown points' lamps, dark, held or kept (`CrownRenderer`). */
  private crownRenderer: CrownRenderer | null = null;
  /** Drive gears: wheel, rim rings, clutch lamp, strain dial (`DriveGearRenderer`). */
  private driveGearRenderer: DriveGearRenderer | null = null;
  /** The eclipse cycle: sky disc, indigo grade (`EclipseRenderer`). */
  private eclipseRenderer: EclipseRenderer | null = null;
  /** Rolling boulders (`BoulderRenderer`). */
  private boulderRenderer: BoulderRenderer | null = null;
  /** Bloom platforms: petals, buds, vines (`BloomRenderer`). */
  private bloomRenderer: BloomRenderer | null = null;
  /** Ice floors, ice blocks, ice walls, the Heavy Arrow altar (`IceRenderer`). */
  private iceRenderer: IceRenderer | null = null;
  /** Updraft vents (`VentRenderer`). */
  private ventRenderer: VentRenderer | null = null;
  /** Stage 136: moon lattices and arrow slits (`LatticeRenderer`). */
  private latticeRenderer: LatticeRenderer | null = null;
  /** Stage 148: the Kneeling Keeper and its memory-line (`FrozenEchoRenderer`). */
  private frozenEchoRenderer: FrozenEchoRenderer | null = null;
  /** Gloom zones and lantern crystals (`GloomRenderer`). */
  private gloomRenderer: GloomRenderer | null = null;
  /** Hourglass buttons and their slits (`TimerRenderer`). */
  private timerRenderer: TimerRenderer | null = null;
  /** Pendulum blades (`PendulumRenderer`). */
  private pendulumRenderer: PendulumRenderer | null = null;
  /** Water, tides and currents (`WaterRenderer`). */
  private waterRenderer: WaterRenderer | null = null;
  /** Chain bridges (`BridgeRenderer`). */
  private bridgeRenderer: BridgeRenderer | null = null;
  /** Sluice handles, gauges and interlock lamps (`SluiceRenderer`). */
  private sluiceRenderer: SluiceRenderer | null = null;
  /** Daily 56: flywheels, their brake and spin-down dial (`FlywheelRenderer`). */
  private flywheelRenderer: FlywheelRenderer | null = null;
  /** Cistern valve plates, gauges and live water (`CisternRenderer`). */
  private cisternRenderer: CisternRenderer | null = null;
  /** Rift fields, exposure rings, stalls and lamps (`CorruptionRenderer`). */
  private corruptionRenderer: CorruptionRenderer | null = null;
  /** Mirrors, folded beams, portal rings, glass cases (`MirrorRenderer`). */
  private mirrorRenderer: MirrorRenderer | null = null;
  /** The tuning-fork shrine and Resonance Arrows (`ResonanceRenderer`). */
  private resonanceRenderer: ResonanceRenderer | null = null;
  /** Anchor Arrows, their rings, timber and steel (`AnchorRenderer`). */
  private anchorRenderer: AnchorRenderer | null = null;
  /** Pulley wheels and portcullises (`HoistRenderer`). */
  private hoistRenderer: HoistRenderer | null = null;
  /** Braziers, hot chains, clock-bombs, cracked walls (`FireRenderer`). */
  private fireRenderer: FireRenderer | null = null;
  /** Gear hounds' growls, charges, dazes (`HoundRenderer`). */
  private houndRenderer: HoundRenderer | null = null;
  /** Iron rooks: sprite, mace tell, topple and lying block (`RookRenderer`). */
  private rookRenderer: RookRenderer | null = null;
  /** The chamber whose lazily loaded art is still on its way (`ensureLevelAssets`). */
  private artPendingFor: LevelDef | null = null;
  /** Until when (performance.now()) the run waits for that art. */
  private artWaitUntil = 0;
  /** That art arrived: rebuild the chamber if its run hasn't started. */
  private artArrived = false;
  /** The exit opens on the first step: drawn open before it too. */
  private exitOpenAtStart = false;
  /** The boss title card plays once per visit to a boss chamber (and once per phase). */
  private bossIntroShownFor: string | null = null;
  private bossIntroUntil = 0;
  /** The camera's visit to the boss during its entrance (`startBossShot`). */
  private bossShot: {
    at: { x: number; y: number };
    start: number;
    until: number;
  } | null = null;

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

  /**
   * Wide chambers frame one screen and the camera follows the runner
   * (null when the whole chamber fits on screen).
   */
  private scroll: {
    viewWidth: number;
    minCenter: number;
    maxCenter: number;
  } | null = null;
  private camCenterX = WORLD_WIDTH / 2;
  private camCenterY = WORLD_HEIGHT / 2;
  /** After a beacon commit: an eased glide from the old view to the new spawn. */
  private camPan: { fromX: number; fromY: number; age: number } | null = null;
  /**
   * A plate's first press sent its spark off-screen: the camera follows it
   * to the plaque, holds, then glides back (time stands still meanwhile).
   */
  /**
   * The stage preview: when a chamber bigger than the screen opens, the
   * camera starts on the exit and sweeps back along its beacons to the
   * spawn (time stands still; any key or tap skips).
   */
  private preview: {
    points: Array<{ at: { x: number; y: number } | null; hold: number }>;
    leg: number;
    t: number;
    holding: boolean;
  } | null = null;
  /** The chamber last previewed (once per visit, not on every retry). */
  private previewedLevelId: string | null = null;
  private linkTour: {
    phase: 'follow' | 'hold' | 'return';
    t: number;
    fromX: number;
    fromY: number;
  } | null = null;
  /**
   * Chambers taller than the screen shows (most of them on a phone) follow
   * the runner up and down.
   */
  private vScroll: { minY: number; maxY: number } | null = null;
  /** World y of the view's bottom when the camera rests (no vScroll). */
  private restBottomY = WORLD_HEIGHT;
  /** World px of the view under the HUD. */
  private hudWorld = 0;
  /** The runner's centre y when last on firm footing (a jump keeps it). */
  private camGroundY = WORLD_HEIGHT;
  private lookAhead = 0;
  /**
   * Stretches of the chamber where a tripwire's gargoyles are acting (the
   * gargoyles, the arrows' flight and what they hit, a falling bridge). The
   * camera widens to keep these and the runner in view until they're done.
   */
  private actionFocus: ActionFocus[] = [];
  /** How far the camera is zoomed out to show an action (1 = one screen). */
  private camZoomOut = 1;
  /** Zoom that frames one screen of the chamber. */
  private baseZoom = 1;

  // Tripwires, gargoyles, arrows, panels and drawbridges
  private panelSprites: Phaser.GameObjects.Image[] = [];
  private gargoyleSprites = new Map<string, Phaser.GameObjects.Image>();
  private arrowSprites = new Map<number, Phaser.GameObjects.Image>();
  /** Your and your echoes' bow arrows in flight, by shot id. */
  private shotSprites = new Map<number, Phaser.GameObjects.Image>();
  private stuckArrowSprites = new Map<number, Phaser.GameObjects.Image>();
  /** Loose bow arrows lying where they fell (pickups), by id. */
  private pickupSprites = new Map<number, Phaser.GameObjects.Image>();
  /** Stuck bow arrows: they come back as pickups, not falling debris. */
  private stuckBowArrows = new Set<number>();
  private drawbridgeSprites = new Map<string, Phaser.GameObjects.Image>();
  /** Short-lived props (snapped and falling arrows), cleared on reset. */
  private debrisSprites: Phaser.GameObjects.Image[] = [];
  /** When each tripwire was last tripped (performance.now()), for the twang. */
  private wireTwangAt = new Map<string, number>();
  /** Volleys fire, stick and snap together: one sound per tick each. */
  private arrowSoundTick = { fire: -1, stick: -1, snap: -1 };

  // Keyboard keys
  private keyLeft: Phaser.Input.Keyboard.Key | null = null;
  private keyRight: Phaser.Input.Keyboard.Key | null = null;
  private keyUp: Phaser.Input.Keyboard.Key | null = null;
  private keyA: Phaser.Input.Keyboard.Key | null = null;
  private keyD: Phaser.Input.Keyboard.Key | null = null;
  private keyW: Phaser.Input.Keyboard.Key | null = null;
  private keySpace: Phaser.Input.Keyboard.Key | null = null;
  /** The Meridian Bow (chambers with a quiver): F fires, Q swaps arrows. */
  private keyFire: Phaser.Input.Keyboard.Key | null = null;
  private keySwap: Phaser.Input.Keyboard.Key | null = null;
  /** The Gaol Chain (chambers with a chain kit): E throws, taps, reels. */
  private keyChain: Phaser.Input.Keyboard.Key | null = null;

  constructor() {
    super('Game');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b0719);

    // 1. Parallax Moonlit Clocktower Background
    if (this.textures.exists('bg-moonlit-courtyard')) {
      this.bgImage = this.add
        .image(WORLD_WIDTH / 2, WORLD_HEIGHT / 2, 'bg-moonlit-courtyard')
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

    // A veil over backdrops whose painted props pass for mechanics, and fog
    // in deep pits (depth 0.5, over the backdrop and under everything else).
    new BackdropVeil(this, () => ({
      level: this.sim?.level ?? null,
      backdrop: this.bgImage?.texture.key ?? null,
    }));

    // Vignette around the level where the backdrop extends to the screen edge
    this.frameGraphics = this.add.graphics().setDepth(1);

    // The canvas fills the screen; the camera keeps the level in the
    // HUD-free playfield and backdrop art covers the rest.
    this.applyViewport(getStageLayout());
    startBackgroundAssetWarmup(this);
    const unsubscribeLayout = onStageLayout((layout) =>
      this.applyViewport(layout)
    );
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribeLayout);
    // The briefing's lesson pictures are drawn from this chamber.
    sharedGameUiInstance?.setWorldCapture((levelId, box, width, height) =>
      this.captureWorld(levelId, box, width, height)
    );
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.flushCaptures, this);
    this.keyPrompts = new KeyPromptRenderer(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.keyPrompts?.destroy();
      this.keyPrompts = null;
      sharedGameUiInstance?.setWorldCapture(null);
      this.events.off(
        Phaser.Scenes.Events.POST_UPDATE,
        this.flushCaptures,
        this
      );
      for (const c of this.captureQueue) c.resolve(null);
      this.captureQueue = [];
      this.captureRealView = null;
    });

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
      this.keyFire = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.F
      );
      this.keySwap = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.Q
      );
      this.keyChain = this.input.keyboard.addKey(
        Phaser.Input.Keyboard.KeyCodes.E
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

  /**
   * Draws a box of the running chamber into a small picture (the
   * briefing's lesson cards) at the end of the next frame, on the backdrop
   * as the camera would show it there; a thing that moves is framed where
   * it is now. Null if another chamber is running by then.
   */
  private captureWorld(
    levelId: string,
    box: WorldBox,
    width: number,
    height: number
  ): Promise<string | null> {
    const frame = (this.sim.level.id === levelId && box.now?.(this.sim)) || box;
    // The backdrop is fitted to the screen's view, so a box off screen
    // would have none: it sits out the frame drawn for the picture and is
    // painted in under it, centred on the box at the size it has on screen.
    const bg = this.bgImage;
    const src = bg?.visible ? bg.texture.getSourceImage() : null;
    const backdrop =
      bg &&
      (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement)
        ? (() => {
            const f = bg.frame;
            const kx = f.cutWidth / Math.max(1, bg.displayWidth);
            const ky = f.cutHeight / Math.max(1, bg.displayHeight);
            const viewH = (height * frame.w) / width;
            return {
              src,
              alpha: bg.alpha,
              sx: f.cutX + ((bg.displayWidth - frame.w) / 2) * kx,
              sy: f.cutY + ((bg.displayHeight - viewH) / 2) * ky,
              sw: frame.w * kx,
              sh: viewH * ky,
            };
          })()
        : null;
    return new Promise((resolve) => {
      let hidden = false;
      const entry = {
        levelId,
        box: frame,
        width,
        height,
        resolve: (snap: string | null): void => {
          this.events.off(Phaser.Scenes.Events.UPDATE, hide);
          this.events.off(Phaser.Scenes.Events.POST_UPDATE, show);
          show();
          if (!snap || !backdrop) {
            resolve(snap);
            return;
          }
          const img = new Image();
          img.onerror = () => resolve(snap);
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(snap);
              return;
            }
            ctx.fillStyle = '#0b0719';
            ctx.fillRect(0, 0, width, height);
            ctx.globalAlpha = backdrop.alpha;
            ctx.drawImage(
              backdrop.src,
              backdrop.sx,
              backdrop.sy,
              backdrop.sw,
              backdrop.sh,
              0,
              0,
              width,
              height
            );
            ctx.globalAlpha = 1;
            ctx.drawImage(img, 0, 0, width, height);
            try {
              resolve(canvas.toDataURL());
            } catch {
              resolve(snap);
            }
          };
          img.src = snap;
        },
      };
      // Hidden from the scene's update until the frame drawn for the
      // picture is taken (`flushCaptures`, the POST_UPDATE before render).
      const hide = (): void => {
        if (!backdrop || !bg?.visible || !this.captureQueue.includes(entry)) {
          return;
        }
        bg.setVisible(false);
        hidden = true;
      };
      const show = (): void => {
        if (hidden) bg?.setVisible(true);
        hidden = false;
      };
      this.events.on(Phaser.Scenes.Events.UPDATE, hide);
      this.events.on(Phaser.Scenes.Events.POST_UPDATE, show);
      this.captureQueue.push(entry);
    });
  }

  /**
   * A tool's first-use key prompt over the runner's head, on a keyboard
   * layout while play is running (`KeyPromptRenderer`).
   */
  private updateKeyPrompts(dtSec: number): void {
    const prompts = this.keyPrompts;
    if (!prompts) return;
    const p = this.sim.player;
    const view = this.captureRealView ?? this.viewRect;
    const active =
      getStageLayout().controls === 'keyboard' &&
      gameController.mode !== 'edit' &&
      !gameController.pausedForModal &&
      !gameController.isWatchingReplay &&
      this.sim.status === 'running' &&
      p.alive &&
      !this.preview &&
      !this.camPan &&
      !this.linkTourActive() &&
      performance.now() >= this.bossIntroUntil;
    const head = {
      x: p.x + ACTOR_WIDTH / 2,
      y: p.y + ACTOR_HEIGHT - CHARACTER_SIZE - 6,
    };
    prompts.update(this.sim, dtSec, head, view, active, {
      fire: Boolean(this.keyFire?.isDown),
      swap: Boolean(this.keySwap?.isDown),
      chain: Boolean(this.keyChain?.isDown),
    });
  }

  /** After a frame drawn for lesson pictures: take them, restore the view. */
  private flushCaptures(): void {
    const real = this.captureRealView;
    if (!real) return;
    this.captureRealView = null;
    const queue = this.captureQueue;
    this.captureQueue = [];
    this.children.depthSort();
    for (const c of queue) {
      if (this.sim.level.id !== c.levelId || c.box.w <= 0) {
        c.resolve(null);
        continue;
      }
      this.captureSeq += 1;
      const key = `rr-lesson-pic-${this.captureSeq}`;
      const dt = this.textures.addDynamicTexture(key, c.width, c.height);
      if (!dt) {
        c.resolve(null);
        continue;
      }
      dt.camera.setZoom(c.width / c.box.w);
      dt.camera.centerOn(c.box.x + c.box.w / 2, c.box.y + c.box.h / 2);
      dt.draw(this.children);
      dt.render();
      dt.snapshot((snap) => {
        c.resolve(snap instanceof HTMLImageElement ? snap.src : null);
        this.textures.remove(key);
      });
    }
    this.viewRect = real;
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
    this.badgeWallOpen.clear();
    this.bridgeBuilt.clear();
    for (const rs of this.bridgeRightSprites.values()) rs.destroy();
    this.bridgeRightSprites.clear();
    this.crumbleSprites.clear();
    prunePlatformTextures(this);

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
    if (this.lastEchoStage) {
      this.lastEchoStage.destroy();
      this.lastEchoStage = null;
    }
    this.copycatStage?.destroy();
    this.copycatStage = null;
    this.lagwardenStage?.destroy();
    this.lagwardenStage = null;
    this.wraithStage?.destroy();
    this.wraithStage = null;
    this.orreryStage?.destroy();
    this.orreryStage = null;
    this.stoneheartStage?.destroy();
    this.stoneheartStage = null;
    this.shacklejawStage?.destroy();
    this.shacklejawStage = null;
    this.gaolerStage?.destroy();
    this.gaolerStage = null;
    this.magnetPriorStage?.destroy();
    this.magnetPriorStage = null;
    this.leechStage?.destroy();
    this.leechStage = null;
    this.hollowTwinStage?.destroy();
    this.hollowTwinStage = null;
    this.bishopStage?.destroy();
    this.bishopStage = null;
    this.thiefStage?.destroy();
    this.thiefStage = null;
    this.abbotStage?.destroy();
    this.abbotStage = null;
    this.collectorStage?.destroy();
    this.collectorStage = null;
    this.bellringerStage?.destroy();
    this.bellringerStage = null;
    this.shepherdStage?.destroy();
    this.shepherdStage = null;
    this.jestersStage?.destroy();
    this.jestersStage = null;
    this.choirStage?.destroy();
    this.choirStage = null;
    this.duchessStage?.destroy();
    this.duchessStage = null;
    this.quickhandStage?.destroy();
    this.quickhandStage = null;
    this.sovereignStage?.destroy();
    this.sovereignStage = null;
    this.repriseStage?.destroy();
    this.repriseStage = null;
    this.seerStage?.destroy();
    this.seerStage = null;
    this.slowWater?.destroy();
    this.slowWater = null;
    this.matronStage?.destroy();
    this.matronStage = null;
    if (this.worldExtras) {
      this.worldExtras.destroy();
      this.worldExtras = null;
    }
    this.chainRenderer?.destroy();
    this.chainRenderer = null;
    this.glassRenderer?.destroy();
    this.glassRenderer = null;
    this.bellRenderer?.destroy();
    this.bellRenderer = null;
    this.turretRenderer?.destroy();
    this.turretRenderer = null;
    this.grateRenderer?.destroy();
    this.grateRenderer = null;
    this.switchLinks?.destroy();
    this.switchLinks = null;
    this.sealRenderer?.destroy();
    this.sealRenderer = null;
    this.crownRenderer?.destroy();
    this.crownRenderer = null;
    this.driveGearRenderer?.destroy();
    this.driveGearRenderer = null;
    this.eclipseRenderer?.destroy();
    this.eclipseRenderer = null;
    this.boulderRenderer?.destroy();
    this.boulderRenderer = null;
    this.bloomRenderer?.destroy();
    this.bloomRenderer = null;
    this.iceRenderer?.destroy();
    this.iceRenderer = null;
    this.ventRenderer?.destroy();
    this.ventRenderer = null;
    this.latticeRenderer?.destroy();
    this.latticeRenderer = null;
    this.frozenEchoRenderer?.destroy();
    this.frozenEchoRenderer = null;
    this.gloomRenderer?.destroy();
    this.gloomRenderer = null;
    this.timerRenderer?.destroy();
    this.timerRenderer = null;
    this.pendulumRenderer?.destroy();
    this.pendulumRenderer = null;
    this.waterRenderer?.destroy();
    this.waterRenderer = null;
    this.bridgeRenderer?.destroy();
    this.bridgeRenderer = null;
    this.sluiceRenderer?.destroy();
    this.sluiceRenderer = null;
    this.flywheelRenderer?.destroy();
    this.flywheelRenderer = null;
    this.cisternRenderer?.destroy();
    this.cisternRenderer = null;
    this.corruptionRenderer?.destroy();
    this.corruptionRenderer = null;
    this.mirrorRenderer?.destroy();
    this.mirrorRenderer = null;
    this.resonanceRenderer?.destroy();
    this.resonanceRenderer = null;
    this.anchorRenderer?.destroy();
    this.anchorRenderer = null;
    this.hoistRenderer?.destroy();
    this.hoistRenderer = null;
    this.fireRenderer?.destroy();
    this.fireRenderer = null;
    this.houndRenderer?.destroy();
    this.houndRenderer = null;
    this.rookRenderer?.destroy();
    this.rookRenderer = null;

    for (const img of this.panelSprites) img.destroy();
    this.panelSprites = [];
    const spriteMaps: Array<Map<unknown, Phaser.GameObjects.Image>> = [
      this.gargoyleSprites,
      this.arrowSprites,
      this.shotSprites,
      this.stuckArrowSprites,
      this.drawbridgeSprites,
      this.pickupSprites,
    ];
    this.stuckBowArrows.clear();
    for (const map of spriteMaps) {
      for (const img of map.values()) img.destroy();
      map.clear();
    }
    for (const img of this.debrisSprites) {
      this.tweens.killTweensOf(img);
      img.destroy();
    }
    this.debrisSprites = [];
    this.wireTwangAt.clear();
    this.arrowSoundTick = { fire: -1, stick: -1, snap: -1 };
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

    // Multi-phase chambers: the phase being played (replays show the last).
    const phaseCount = gameController.currentLevel.segments?.length ?? 1;
    const segment = gameController.isWatchingReplay
      ? phaseCount - 1
      : gameController.currentSegment;
    const shadeInputs = gameController.isWatchingReplay
      ? gameController.replayShadeInputs
      : gameController.shadeInputs();
    // Beacon stages: crates brought past the last beacon (the server
    // rebuilds the same list from the committed phases).
    const carriedCrates = gameController.isWatchingReplay
      ? gameController.replayCarriedCrates
      : gameController.carriedCrates;
    // Daily 88: a persistent sky starts where the committed phases left it.
    const skyStartTick = gameController.isWatchingReplay
      ? gameController.replaySkyStartTick
      : gameController.skyStartTick;
    // A beacon just committed: the camera glides on to the next segment's
    // spawn instead of cutting there.
    const prev = this.sim;
    const beaconAdvance =
      !gameController.isWatchingReplay &&
      prev?.level.id === gameController.currentLevel.id &&
      segment === prev.segment + 1 &&
      Boolean(prev.level.segments?.[prev.segment]?.beacon);
    // A reset during the glide (recording right away) lets it finish.
    const panGoesOn =
      !beaconAdvance &&
      this.camPan !== null &&
      prev?.level.id === gameController.currentLevel.id &&
      segment === prev.segment;
    const panFrom = beaconAdvance
      ? { x: this.camCenterX, y: this.camCenterY }
      : null;
    const panKept = panGoesOn ? this.camPan : null;
    const panKeptAt = { x: this.camCenterX, y: this.camCenterY };
    // A new chamber doesn't wait on the last one's boss entrance.
    if (prev?.level.id !== gameController.currentLevel.id) {
      this.bossIntroUntil = 0;
    }
    this.sim = createInitialSimulation(
      gameController.currentLevel,
      activeGhosts,
      gameController.profile.selectedSkin,
      {
        segment,
        ...(shadeInputs ? { shadeInputs } : {}),
        ...(carriedCrates.length > 0 ? { carriedCrates } : {}),
        ...(skyStartTick > 0 ? { skyStartTick } : {}),
      }
    );

    const { level } = this.sim;
    this.actionFocus = [];
    this.camZoomOut = 1;
    this.applyViewport(getStageLayout());
    this.snapCamera();
    this.camPan = null;
    this.linkTour = null;
    this.bossShot = null;
    this.clearPreview();
    if (panFrom) {
      this.camPan = { fromX: panFrom.x, fromY: panFrom.y, age: 0 };
      this.camCenterX = panFrom.x;
      this.camCenterY = panFrom.y;
      this.placeCamera();
    } else if (panKept) {
      this.camPan = panKept;
      this.camCenterX = panKeptAt.x;
      this.camCenterY = panKeptAt.y;
      this.placeCamera();
    }

    // 0. Switch parallax backdrop to match the current level's biome
    // (newer backdrops load on first visit instead of at boot), and ensure any
    // boss/creature/reward-skin sheets needed by this chamber are loaded/cut.
    this.showBackdrop(level);
    if (level.boss && (level.bishop || level.matron) && !level.reprise) {
      ensureBossPreviewUrl(level.boss.boss.artFrom ?? level.boss.boss.id, () => {
        if (this.sim?.level === level) sharedGameUiInstance?.refreshStaticHud();
      });
    }
    // Art that loads on first visit: the stage preview, the boss's entrance
    // and the run wait for it (a few seconds at most), and the chamber is
    // rebuilt with it before anything moves. Art that arrives once the run
    // is going shows from the next attempt; a run is never restarted.
    this.artArrived = false;
    const artReady = ensureLevelAssets(
      this,
      level,
      this.sim.player.skinId,
      () => {
        if (this.artPendingFor === level) this.artPendingFor = null;
        if (this.sim?.level === level) this.artArrived = true;
      }
    );
    this.artPendingFor = artReady ? null : level;
    if (!artReady) this.artWaitUntil = performance.now() + LEVEL_ART_WAIT_MS;

    // 1. Create High-DPI Painted Stone Platform & Walkway Slab Sprites (depth 10)
    // (a multi-phase chamber shows only its phase's band: the hall's floor
    // doesn't hang over the sea when the camera widens).
    const band = levelBand(level, this.sim.segment);
    for (const plat of level.platforms) {
      if (band && (plat.y >= band.bottom || plat.y + plat.height <= band.top)) {
        continue;
      }
      // Echo glass and now glass are drawn by WorldExtras.
      if (plat.solidFor) continue;
      // One-way grates are drawn by GrateRenderer.
      if (isGrate(plat)) continue;
      // Cracking glass is drawn by GlassRenderer.
      if (plat.style === 'glass') continue;
      // Glass cases are drawn by MirrorRenderer.
      if (plat.skin === 'glass-case') continue;
      // The Copycat's fence and gear hatches are drawn by CopycatStage.
      if (level.copycat && COPYCAT_PROP_IDS.has(plat.id)) continue;
      // Shelves the Stoneheart Knight can smash are drawn by StoneheartStage.
      if (level.stoneheart && stoneheartDrawsPlatform(level, plat.id)) continue;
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
      // Metal (anchors snap on it): the same painted stone, cooled to iron;
      // AnchorRenderer adds rivets and an iron band.
      if (plat.material === 'metal') pSprite.setTint(METAL_TINT);
      this.platformSprites.push(pSprite);
      if (plat.crumble) this.crumbleSprites.set(plat.id, pSprite);
    }

    // 2. Create Painted Ornate Gothic Archway Exit Door (depth 12). The
    // Last Echo has no door: breaking its seals ends each phase. The
    // Copycat's exit is its cog-hatch (drawn by CopycatStage).
    // A door with nothing left to unlock opens on the first step: it shows
    // open from the start (the stage preview included), not padlocked.
    this.exitOpenAtStart = this.exitOpensOnFirstStep();
    if (!level.lastEcho && !level.copycat && !level.wraith) {
      const doorKey =
        this.exitOpenAtStart && this.textures.exists('prop-door-unlocked')
          ? 'prop-door-unlocked'
          : 'prop-door-locked';
      this.exitDoorSprite = this.add
        .image(level.exit.x, level.exit.y + 3, doorKey)
        .setOrigin(0.5, 1)
        .setDisplaySize(108, 118)
        .setDepth(12);
    }

    // 3. Pressure plates (depth 13): the plate art in its circuit's own
    // colour at one scale, its sloped ends as caps and its flat middle
    // repeated to the plate's width. Daily 80: a ceiling plate hangs face
    // down under the vault.
    this.switchSprites = level.switches.map(
      (sw) =>
        new TiledStrip(
          this,
          PLATE_TEXTURES[sw.color],
          PLATE_CUTS,
          sw.x - 8,
          sw.width + 16,
          sw.ceiling ? sw.y - 3 : sw.y + 3,
          PLATE_HEIGHT,
          sw.ceiling ? 0 : 1,
          13,
          Boolean(sw.ceiling)
        )
    );

    // 4. Crystal spike strips (depth 13): crystal clusters at one size,
    // never stretched, spread from end to end of the strip (overlapping a
    // little where it isn't a whole number of them). A strip narrower than
    // a cluster shows the middle of one.
    this.spikeSprites = level.spikes.flatMap((sp) => {
      const isDown = sp.orientation === 'down';
      const span = sp.width + 4;
      const count = Math.max(1, Math.ceil(span / SPIKE_ART_WIDTH));
      const step = count > 1 ? (span - SPIKE_ART_WIDTH) / (count - 1) : 0;
      return Array.from({ length: count }, (_, k) => {
        const img = this.add
          .image(
            count > 1
              ? sp.x - 2 + SPIKE_ART_WIDTH / 2 + k * step
              : sp.x + sp.width / 2,
            isDown ? sp.y - 3 : sp.y + 3,
            'prop-spikes'
          )
          .setOrigin(0.5, isDown ? 0 : 1)
          .setFlip(k % 2 === 1, isDown)
          .setDepth(13);
        img.setScale(SPIKE_CLUSTER_HEIGHT / Math.max(1, img.frame.realHeight));
        if (span < SPIKE_ART_WIDTH) {
          const w = span / img.scaleX;
          const fw = img.frame.realWidth;
          img.setCrop((fw - w) / 2, 0, w, img.frame.realHeight);
        }
        return img;
      });
    });

    // 5. Create Flat Orthogonal 2D Wooden Crate Sprites (depth 14)
    this.crateSprites = this.sim.crates.map((c) =>
      this.add
        .image(c.x + c.size / 2, c.y + c.size + 2, 'prop-crate')
        .setOrigin(0.5, 1)
        .setDisplaySize(c.size + 4, c.size + 4)
        .setDepth(14)
        // Stage 23: the planets are drawn by OrreryStage.
        .setVisible(!level.orrery?.some((p) => p.planets?.includes(c.id)))
    );
    // Clock-bomb barrels are drawn by FireRenderer.
    this.sim.crates.forEach((c, i) => {
      if (isBomb(level, c.id) || isIceBlock(level, c.id)) {
        this.crateSprites[i]?.setVisible(false);
      }
    });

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
    // On the daily chamber, slot 1 is the community relay ghost (gold);
    // on stage 100 it's the Memory Echo, drawn the same way.
    // The relay uses the white runner art so a gold tint reads as gold (tinting
    // the cyan ghost art would turn it green).
    const relaySlot = gameController.lockedSlotIndex();
    this.ghostSprites = this.sim.ghosts.map((_, idx) => {
      const variant = this.ghostVariant(idx, relaySlot);
      const startKey = `char-${variant}-idle-0`;
      const fallbackKey = this.ghostFallbackKey(variant, 'idle-0');
      const sprite = this.add
        .image(0, 0, this.textures.exists(startKey) ? startKey : fallbackKey)
        .setOrigin(0.5, 1)
        .setDisplaySize(CHARACTER_SIZE, CHARACTER_SIZE)
        .setDepth(16);
      if (idx === relaySlot) sprite.setTint(RELAY_TINT).setAlpha(0.82);
      return sprite;
    });

    this.shownFates = this.sim.ghosts.map(() => 'active');
    this.spriteLift.clear();

    // 8. Create Live Player Sprite (depth 20) — clean, no floating text box
    const playerStartKey = `char-${this.sim.player.skinId}-idle-0`;
    this.playerSprite = this.add
      .image(
        0,
        0,
        this.textures.exists(playerStartKey)
          ? playerStartKey
          : 'char-hooded-runner-idle-0'
      )
      .setOrigin(0.5, 1)
      .setDisplaySize(CHARACTER_SIZE, CHARACTER_SIZE)
      .setDepth(20);

    // 9. Create Painted Spiky Sentinel Sprites (depth 18)
    this.sentinelSprites = this.sim.sentinels.map((s, i) => {
      const def = level.sentinels[i];
      const hound = bossFrameMeta['gear-hound'];
      if (
        def?.look === 'gear-hound' &&
        hound &&
        this.textures.exists('hound-f0')
      ) {
        // A chained gear hound: walk, growl and nap frames from its sheet.
        return this.add
          .image(s.x, s.y + s.radius, 'hound-f0')
          .setOrigin(0.5, hound.baseline / hound.height)
          .setScale(HOUND_HEIGHT / Math.max(1, hound.figureHeight))
          .setDepth(18);
      }
      return this.add
        .image(s.x, s.y, 'prop-sentinel')
        .setDisplaySize(56, 56)
        .setDepth(18);
    });

    // 10. Create Golden Key Sprite (depth 18)
    if (this.sim.level.key) {
      this.keySprite = this.add
        .image(this.sim.level.key.x, this.sim.level.key.y, 'prop-key')
        .setDisplaySize(46, 46)
        .setDepth(18)
        // A forged key (stage 37) appears only once it's cast.
        .setVisible(!this.sim.level.key.forgedBy);
    }

    // 11. Boss (depth 8–9): on stage behind the platforms, never in the way
    // The Last Echo's choir towers over the hall in phases 1–2; in phase 3
    // only its kneeling core is left (drawn by LastEchoStage).
    const boss = this.sim.level.boss;
    const choirGone = Boolean(level.lastEcho) && this.sim.segment >= 2;
    // The Copycat walks the arena itself (CopycatStage), not on a sigil.
    if (
      boss &&
      !choirGone &&
      !level.copycat &&
      !level.wraith &&
      !level.orrery &&
      !level.stoneheart &&
      !level.shacklejaw &&
      !level.gaoler &&
      !level.magnetPrior &&
      !level.leech &&
      !level.hollowTwin &&
      !level.bishop &&
      !level.echoThief &&
      !level.abbot &&
      !level.collector &&
      !level.bellringer &&
      !level.shepherd &&
      !level.jesters &&
      !level.choir &&
      !level.duchess &&
      !level.quickhand &&
      !level.sovereign &&
      !level.seer &&
      !level.matron &&
      !level.reprise &&
      this.textures.exists(`boss-${boss.boss.id}-f0`)
    ) {
      this.bossStage = new BossStage(this, boss, () => this.worldTextScale());
      // First visit: the boss stays off stage until its entrance plays.
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.bossStage.awaitEntrance();
      }
    }

    const hasMachines =
      level.platforms.some((p) => p.solidFor) ||
      Boolean(level.hasteFields?.length) ||
      Boolean(level.rifts?.length) ||
      Boolean(level.lifts?.length) ||
      Boolean(level.levers?.length) ||
      Boolean(level.bats?.length) ||
      Boolean(level.racks?.length) ||
      Boolean(level.springs?.length) ||
      Boolean(level.mites?.length) ||
      level.crates.some((c) => c.hangFrom || c.rope) ||
      Boolean(level.movers?.length) ||
      Boolean(level.segments?.some((sg) => sg.beacon)) ||
      Boolean(level.keyParts?.length) ||
      Boolean(level.cageLifts?.length || level.winches?.length) ||
      Boolean(level.prisms?.length || level.receivers?.length) ||
      level.lasers.some((l) => l.ray) ||
      (!level.lastEcho && Boolean(level.targets?.length));
    if (hasMachines) this.worldExtras = new WorldExtras(this, level);
    if (GlassRenderer.wanted(level)) {
      this.glassRenderer = new GlassRenderer(this, level);
    }
    if (BellRenderer.wanted(level)) {
      this.bellRenderer = new BellRenderer(this, level);
    }
    if (TurretRenderer.wanted(level)) {
      this.turretRenderer = new TurretRenderer(this, level);
    }
    if (GrateRenderer.wanted(level)) {
      this.grateRenderer = new GrateRenderer(this, level);
    }
    if (gameController.mode !== 'edit' && SwitchLinkRenderer.wanted(level)) {
      this.switchLinks = new SwitchLinkRenderer(this, level);
    }
    if (SealRenderer.wanted(level)) {
      this.sealRenderer = new SealRenderer(this, level);
    }
    if (CrownRenderer.wanted(level)) {
      this.crownRenderer = new CrownRenderer(this, level);
    }
    if (DriveGearRenderer.wanted(level)) {
      this.driveGearRenderer = new DriveGearRenderer(this, level);
    }
    if (EclipseRenderer.wanted(level)) {
      this.eclipseRenderer = new EclipseRenderer(
        this,
        level,
        () => this.bgImage
      );
    }
    if (BoulderRenderer.wanted(level)) {
      this.boulderRenderer = new BoulderRenderer(this, level);
    }
    if (BloomRenderer.wanted(level)) {
      this.bloomRenderer = new BloomRenderer(this, level);
    }
    if (IceRenderer.wanted(level)) {
      this.iceRenderer = new IceRenderer(this, level, () => {
        if (gameController.isWatchingReplay || gameController.mode !== 'play') {
          return;
        }
        sharedGameUiInstance?.showTitleCard({
          kicker: 'Winter shrine',
          title: 'Heavy Arrow',
          epithet: 'Arrows that break what stands in your way',
          power: 'SWAP (Q) to nock it. F fires.',
        });
      });
    }
    if (LatticeRenderer.wanted(level)) {
      this.latticeRenderer = new LatticeRenderer(this, level);
    }
    if (FrozenEchoRenderer.wanted(level)) {
      this.frozenEchoRenderer = new FrozenEchoRenderer(this, level);
    }
    if (VentRenderer.wanted(level)) {
      this.ventRenderer = new VentRenderer(this, level);
    }
    if (GloomRenderer.wanted(level)) {
      this.gloomRenderer = new GloomRenderer(this, level);
    }
    if (level.timerSwitches?.length) {
      this.timerRenderer = new TimerRenderer(this, level);
    }
    if (level.pendulums?.length) {
      this.pendulumRenderer = new PendulumRenderer(this, level);
    }
    if (WaterRenderer.wanted(level)) {
      this.waterRenderer = new WaterRenderer(this, level);
    }
    if (levelShowsCorruption(level)) {
      this.corruptionRenderer = new CorruptionRenderer(this, level);
    }
    if (levelShowsMirrors(level)) {
      this.mirrorRenderer = new MirrorRenderer(this, level);
    }
    if (levelShowsAnchors(level)) {
      this.anchorRenderer = new AnchorRenderer(this, level);
    }
    if (levelShowsResonance(level)) {
      this.resonanceRenderer = new ResonanceRenderer(this, level, () => {
        if (gameController.isWatchingReplay || gameController.mode !== 'play') {
          return false;
        }
        sharedGameUiInstance?.showTitleCard(
          {
            kicker: 'Tuning-fork shrine',
            title: 'Resonance Arrow',
            epithet: 'One note that brings an echo back',
            power: 'SWAP (Q) to nock it. F fires.',
          },
          undefined,
          'segment'
        );
        return true;
      });
    }
    if (level.pulleys?.length || level.gates?.length) {
      this.hoistRenderer = new HoistRenderer(this, level);
    }
    if (levelUsesFire(level)) this.fireRenderer = new FireRenderer(this, level);
    if (HoundRenderer.wanted(level)) {
      this.houndRenderer = new HoundRenderer(this, level);
    }
    if (RookRenderer.wanted(level)) {
      this.rookRenderer = new RookRenderer(this, level);
    }
    if (level.chainBridges?.length) {
      this.bridgeRenderer = new BridgeRenderer(this, level);
    }
    if (SluiceRenderer.wanted(level)) {
      this.sluiceRenderer = new SluiceRenderer(this, level);
    }
    if (FlywheelRenderer.wanted(level)) {
      this.flywheelRenderer = new FlywheelRenderer(this, level);
    }
    if (CisternRenderer.wanted(level)) {
      this.cisternRenderer = new CisternRenderer(this, level);
    }
    if (levelUsesChain(level) || levelHasMachines(level)) {
      // Stage 95: buoy rings ride their water (`LeadenCollectorStage`).
      const fixedRings = level.rings?.filter((r) => !r.floatsOn);
      this.chainRenderer = new ChainRenderer(
        this,
        fixedRings ? { ...level, rings: fixedRings } : level
      );
    }

    if (level.lastEcho) {
      this.lastEchoStage = new LastEchoStage(
        this,
        level,
        this.sim.segment,
        () => this.worldTextScale()
      );
    }

    if (level.copycat) {
      this.copycatStage = new CopycatStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.copycatStage.awaitEntrance();
      }
    }

    // Stage 30: the Rewind Wraith hovers and drifts itself (WraithStage).
    if (level.wraith) {
      this.wraithStage = new WraithStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.wraithStage.awaitEntrance();
      }
    }

    // Stage 23: the Orrery Archer rides its arm (OrreryStage).
    if (level.orrery) {
      this.orreryStage = new OrreryStage(this, this.sim, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.orreryStage.awaitEntrance();
      }
    }

    // Stage 36: the Stoneheart Knight walks, charges and roars itself.
    if (level.stoneheart) {
      this.stoneheartStage = new StoneheartStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.stoneheartStage.awaitEntrance();
      }
    }

    // Stage 41: Shacklejaw growls, charges, strains and rears itself.
    if (level.shacklejaw) {
      this.shacklejawStage = new ShacklejawStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.shacklejawStage.awaitEntrance();
      }
    }

    // Stage 44: the Ironchain Gaoler swings, walks and staggers himself.
    if (level.gaoler) {
      this.gaolerStage = new GaolerStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.gaolerStage.awaitEntrance();
      }
    }

    // Stage 51: the Magnet Prior breathes, bursts his nails and staggers himself.
    if (level.magnetPrior) {
      this.magnetPriorStage = new MagnetPriorStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.magnetPriorStage.awaitEntrance();
      }
    }

    // Stage 58: the Hourglass Leech reaches, drinks and chokes itself.
    if (level.leech) {
      this.leechStage = new HourglassLeechStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.leechStage.awaitEntrance();
      }
    }

    // Stage 62: the Hollow Twin hunts echoes, stomps, burns and kneels.
    if (level.hollowTwin) {
      this.hollowTwinStage = new HollowTwinStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.hollowTwinStage.awaitEntrance();
      }
    }

    // Stage 66: the Gravebound Bishop censes, swings, walks and smokes.
    if (level.bishop) {
      this.bishopStage = new GraveboundBishopStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.bishopStage.awaitEntrance();
      }
    }

    // Stage 80: the Echo Thief steals, claws, Snatches, Bags and drops his sack.
    if (level.echoThief) {
      this.thiefStage = new EchoThiefStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.thiefStage.awaitEntrance();
      }
    }

    // Stage 88: the Slowtide Abbot wades, rolls his Undertow and is Stranded.
    if (level.abbot) {
      this.abbotStage = new SlowtideAbbotStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.abbotStage.awaitEntrance();
      }
    }

    // Stage 95: the Leaden Collector wades, steals, casts and is hauled out.
    if (level.collector) {
      this.collectorStage = new LeadenCollectorStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.collectorStage.awaitEntrance();
      }
    }

    // Stage 102: the Bellringer rings, is hushed, and turns the tower around.
    if (level.bellringer) {
      this.bellringerStage = new BellringerStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.bellringerStage.awaitEntrance();
      }
    }

    // Stage 110: the Lantern Shepherd's beam, Darkness, Bind and herd.
    if (level.shepherd) {
      this.shepherdStage = new LanternShepherdStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.shepherdStage.awaitEntrance();
      }
    }

    // Stage 114: the Twinswap Jesters' masks, swaps, balls and rope.
    if (level.jesters) {
      this.jestersStage = new JestersStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.jestersStage.awaitEntrance();
      }
    }

    // Stage 118: the Stutter Choir's masks, visors, Chorus and skips.
    if (level.choir) {
      this.choirStage = new StutterChoirStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.choirStage.awaitEntrance();
      }
    }

    // Stage 126: the Phase Duchess, her layers, orbs, wail and Last Dance.
    if (level.duchess) {
      this.duchessStage = new PhaseDuchessStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.duchessStage.awaitEntrance();
      }
    }
    // Stage 134: the Quickhand Regent, his catches, throwbacks, hex and dash.
    if (level.quickhand) {
      this.quickhandStage = new QuickhandRegentStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.quickhandStage.awaitEntrance();
      }
    }
    // Stage 149: the Sovereign of Hours, his chest clock and four hours.
    if (level.sovereign) {
      this.sovereignStage = new SovereignStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.sovereignStage.awaitEntrance();
      }
    }
    // Stage 146: Wardens' Reprise, the three memories and their encore.
    if (level.reprise) {
      this.repriseStage = new WardensRepriseStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.repriseStage.awaitEntrance();
      }
    }
    // Stage 142: the Paradox Seer, her prophecies, lances and dials.
    if (level.seer) {
      this.seerStage = new ParadoxSeerStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.seerStage.awaitEntrance();
      }
    }
    if (slowFieldsIn(level)) this.slowWater = new SlowWaterLayer(this, level);

    // Stage 73: the Mirror Matron watches, hexes, waltzes and guards her pools.
    if (level.matron) {
      this.matronStage = new MirrorMatronStage(this, level, () =>
        this.worldTextScale()
      );
      if (
        this.bossIntroShownFor !== this.introKey() &&
        gameController.mode === 'play' &&
        !gameController.isWatchingReplay
      ) {
        this.matronStage.awaitEntrance();
      }
    }

    // Stage 16: the Lagwarden's phase rules, on top of his BossStage.
    if (level.lagwarden) {
      this.lagwardenStage = new LagwardenStage(
        this,
        gameController.currentLevel,
        this.sim.segment,
        this.bossStage,
        () => this.worldTextScale()
      );
    }

    // 12. Wooden panels, gargoyles and drawbridges (arrows come and go)
    this.createArrowWorks(level);

    if (sharedGameUiInstance) {
      sharedGameUiInstance.refreshStaticHud();
      sharedGameUiInstance.updateLiveFrame(this.sim, 0);
    }

    this.renderWorldAndActors(0);
  }

  /** Whether the exit opens on the run's first step (in a copy of the world). */
  private exitOpensOnFirstStep(): boolean {
    if (this.sim.exitUnlocked) return true;
    try {
      const ahead = structuredClone(this.sim);
      stepSimulation(ahead, INPUT_NONE);
      return ahead.exitUnlocked;
    } catch {
      return false;
    }
  }

  /** An artifact sprite at a set width or height, keeping its aspect. */
  private addArt(
    key: string,
    x: number,
    y: number,
    size: { width: number } | { height: number },
    depth: number
  ): Phaser.GameObjects.Image | null {
    if (!this.textures.exists(key)) return null;
    const img = this.add.image(x, y, key).setDepth(depth);
    const aspect = img.frame.width / Math.max(1, img.frame.height);
    if ('width' in size) img.setDisplaySize(size.width, size.width / aspect);
    else img.setDisplaySize(size.height * aspect, size.height);
    return img;
  }

  private createArrowWorks(level: LevelDef): void {
    // Wooden panels: the board art at one size, tiled over the panel from
    // its top (centred across it) and cropped at its edges, never stretched.
    for (const panel of level.panels ?? []) {
      if (!this.textures.exists('art-panel')) break;
      const frame = this.textures.getFrame('art-panel');
      const s = PANEL_BOARD_WIDTH / Math.max(1, frame.realWidth);
      const tileW = PANEL_BOARD_WIDTH;
      const tileH = frame.realHeight * s;
      const left = panel.x - 3;
      const right = panel.x + panel.width + 3;
      const bottom = panel.y + panel.height + 1;
      const cols = Math.max(1, Math.ceil((right - left) / tileW - 0.01));
      const x0 = (left + right) / 2 - (cols * tileW) / 2;
      for (let ty = panel.y; ty < bottom - 0.5; ty += tileH) {
        for (let c = 0; c < cols; c += 1) {
          const tx = x0 + c * tileW;
          const from = Math.max(tx, left);
          const to = Math.min(tx + tileW, right);
          const img = this.add
            .image(tx, ty, 'art-panel')
            .setOrigin(0, 0)
            .setScale(s)
            .setDepth(11)
            .setCrop(
              (from - tx) / s,
              0,
              (to - from) / s,
              (Math.min(ty + tileH, bottom) - ty) / s
            );
          // Ironwood (daily 37): dark, iron-grey; only long shots hold.
          if (panel.minFlight !== undefined) img.setTint(0x8a8f9c);
          this.panelSprites.push(img);
        }
      }
    }

    for (const trap of level.arrowTraps ?? []) {
      const img = this.addArt(
        'art-gargoyle-idle',
        trap.x,
        trap.y,
        { height: GARGOYLE_HEIGHT },
        12
      );
      if (!img) break;
      this.gargoyleSprites.set(trap.id, img);
      this.setGargoyleFrame(img, trap, false);
    }

    for (const db of level.drawbridges ?? []) {
      const img = this.add
        .image(
          db.hingeX,
          db.y + DRAWBRIDGE_THICKNESS / 2,
          this.drawbridgeTexture(db.length)
        )
        .setOrigin(db.side < 0 ? 1 : 0, 0.5)
        .setDisplaySize(db.length, DRAWBRIDGE_THICKNESS + 4)
        .setDepth(10);
      this.drawbridgeSprites.set(db.id, img);
    }
  }

  /**
   * Idle or firing gargoyle. Both frames keep the mouth on the trap point;
   * the art faces right, so left-facing traps are mirrored.
   */
  private setGargoyleFrame(
    img: Phaser.GameObjects.Image,
    trap: ArrowTrapDef,
    firing: boolean
  ): void {
    const key =
      firing && this.textures.exists('art-gargoyle-fire')
        ? 'art-gargoyle-fire'
        : 'art-gargoyle-idle';
    if (img.texture.key !== key) img.setTexture(key);
    const idle = this.textures.getFrame('art-gargoyle-idle');
    img.setScale(GARGOYLE_HEIGHT / Math.max(1, idle.height));
    const mouthX = Phaser.Math.Clamp(
      GARGOYLE_MOUTH.x / Math.max(1, img.frame.width),
      0,
      1
    );
    const mouthY = Phaser.Math.Clamp(
      GARGOYLE_MOUTH.y / Math.max(1, img.frame.height),
      0,
      1
    );
    img.setFlipX(trap.dir < 0);
    img.setOrigin(trap.dir < 0 ? 1 - mouthX : mouthX, mouthY);
  }

  /** Plank deck for a drawbridge (drawn at 2x for sharpness). */
  private drawbridgeTexture(length: number): string {
    const len = Math.max(40, Math.round(length));
    const key = `drawbridge-deck-${len}`;
    if (this.textures.exists(key)) return key;
    const k = 2;
    const w = len * k;
    const h = (DRAWBRIDGE_THICKNESS + 4) * k;
    const tex = this.textures.createCanvas(key, w, h);
    if (!tex) return key;
    const ctx = tex.getContext();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#a36a37');
    grad.addColorStop(0.45, '#7d4b25');
    grad.addColorStop(1, '#4a2912');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Plank seams and grain
    ctx.strokeStyle = 'rgba(32, 15, 5, 0.85)';
    ctx.lineWidth = 2 * k;
    for (let x = 24 * k; x < w - 6 * k; x += 24 * k) {
      ctx.beginPath();
      ctx.moveTo(x, 3 * k);
      ctx.lineTo(x, h - 3 * k);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 210, 150, 0.16)';
    ctx.lineWidth = k;
    for (let x = 8 * k; x < w; x += 24 * k) {
      ctx.beginPath();
      ctx.moveTo(x, 7 * k);
      ctx.lineTo(x + 9 * k, 7 * k);
      ctx.moveTo(x + 4 * k, h - 9 * k);
      ctx.lineTo(x + 12 * k, h - 9 * k);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 220, 160, 0.35)';
    ctx.fillRect(2 * k, 2 * k, w - 4 * k, 2 * k);
    // Iron straps with rivets at both ends and the middle
    for (const sx of [12 * k, w / 2, w - 12 * k]) {
      ctx.fillStyle = '#3b3846';
      ctx.fillRect(sx - 5 * k, 0, 10 * k, h);
      ctx.fillStyle = '#5c5868';
      ctx.fillRect(sx - 5 * k, 0, 10 * k, 2 * k);
      ctx.fillStyle = '#c9c4d8';
      for (const ry of [6 * k, h - 6 * k]) {
        ctx.beginPath();
        ctx.arc(sx, ry, 1.8 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#1e0f05';
    ctx.lineWidth = 2 * k;
    ctx.strokeRect(k, k, w - 2 * k, h - 2 * k);
    tex.refresh();
    return key;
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
        // Daily 58: both slots sealed, so there's nothing to record into.
        gameController.echoesSealed()
          ? 'No echoes turn here: this run is the only one.'
          : 'Your relay ghost fills the only clone slot here.'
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

    // Recording a run you're still alive in is direct: the clone joins and
    // the next attempt starts at once, with a moment to undo it. (A death
    // still opens the card, where a bad run can be thrown away.)
    const recorded = gameController.recordCloneNow(ghost);
    sharedGameUiInstance?.showRecordToast(recorded);
  }

  override update(): void {
    if (!this.sim) return;
    // A title card (boss, phase, segment, shrine) never sits over a modal.
    if (sharedGameUiInstance?.isModalOpen()) this.dropTitleCard();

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

    const now = performance.now();
    // Late art for a chamber whose run hasn't started: rebuild it with it
    // (after the stage preview or the boss's entrance, if one is playing).
    if (this.artArrived && this.sim.tick > 0) this.artArrived = false;
    if (this.artArrived && !this.preview && now >= this.bossIntroUntil) {
      this.artArrived = false;
      this.resetLevelSimulation();
    }
    const artWaiting =
      this.artPendingFor === this.sim.level &&
      this.sim.tick === 0 &&
      now < this.artWaitUntil;
    if (!artWaiting) {
      this.maybeStartPreview();
      // The boss's entrance (or a segment's card) waits for the preview.
      if (!this.preview) this.maybeShowBossIntro();
    }
    const bossIntroPlaying = performance.now() < this.bossIntroUntil;

    if (
      !gameController.pausedForModal &&
      this.sim.status === 'running' &&
      !this.replayHalted &&
      !artWaiting &&
      !bossIntroPlaying &&
      !this.preview &&
      !this.linkTourActive()
    ) {
      this.accumulatorSec += clampedDeltaSec;

      while (
        this.accumulatorSec >= DT &&
        this.sim.status === 'running' &&
        !gameController.pausedForModal &&
        !this.preview &&
        !this.linkTourActive()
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
          inputMask = gameController.getCombinedInput(
            kbLeft,
            kbRight,
            kbJump,
            Boolean(this.keyFire?.isDown),
            Boolean(this.keySwap?.isDown),
            Boolean(this.keyChain?.isDown)
          );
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

        const phaseOver =
          Boolean(this.sim.level.segments) &&
          !gameController.isWatchingReplay &&
          !gameController.isFinalSegment();
        for (const ev of this.sim.events) {
          this.showWorldEvent(ev);
          this.lastEchoStage?.onEvent(ev, this.sim);
          this.copycatStage?.onEvent(ev, this.sim);
          this.lagwardenStage?.onEvent(ev, this.sim);
          this.wraithStage?.onEvent(ev, this.sim);
          this.orreryStage?.onEvent(ev, this.sim);
          this.stoneheartStage?.onEvent(ev, this.sim);
          this.shacklejawStage?.onEvent(ev, this.sim);
          this.gaolerStage?.onEvent(ev, this.sim);
          this.magnetPriorStage?.onEvent(ev, this.sim);
          this.leechStage?.onEvent(ev, this.sim);
          this.hollowTwinStage?.onEvent(ev, this.sim);
          this.bishopStage?.onEvent(ev, this.sim);
          this.thiefStage?.onEvent(ev, this.sim);
          this.abbotStage?.onEvent(ev, this.sim);
          this.collectorStage?.onEvent(ev, this.sim);
          this.bellringerStage?.onEvent(ev, this.sim);
          this.shepherdStage?.onEvent(ev, this.sim);
          this.jestersStage?.onEvent(ev, this.sim);
          this.choirStage?.onEvent(ev, this.sim);
          this.duchessStage?.onEvent(ev, this.sim);
          this.quickhandStage?.onEvent(ev, this.sim);
          this.sovereignStage?.onEvent(ev, this.sim);
          this.repriseStage?.onEvent(ev, this.sim);
          this.seerStage?.onEvent(ev, this.sim);
          this.matronStage?.onEvent(ev, this.sim);
          this.worldExtras?.onEvent(ev, this.sim);
          this.chainRenderer?.onEvent(ev, this.sim);
          this.glassRenderer?.onEvent(ev);
          this.bellRenderer?.onEvent(ev);
          this.turretRenderer?.onEvent(ev, this.sim);
          this.grateRenderer?.onEvent(ev, this.sim);
          this.sealRenderer?.onEvent(ev);
          this.frozenEchoRenderer?.onEvent(ev, this.sim);
          this.driveGearRenderer?.onEvent(ev);
          this.eclipseRenderer?.onEvent(ev);
          this.boulderRenderer?.onEvent(ev, this.sim);
          this.bloomRenderer?.onEvent(ev);
          this.iceRenderer?.onEvent(ev);
          this.gloomRenderer?.onEvent(ev);
          this.timerRenderer?.onEvent(ev);
          this.pendulumRenderer?.onEvent(ev, this.sim);
          this.bridgeRenderer?.onEvent(ev);
          this.sluiceRenderer?.onEvent(ev);
          this.flywheelRenderer?.onEvent(ev);
          this.cisternRenderer?.onEvent(ev);
          this.corruptionRenderer?.onEvent(ev, this.sim);
          this.mirrorRenderer?.onEvent(ev, this.sim);
          this.resonanceRenderer?.onEvent(ev, this.sim);
          this.anchorRenderer?.onEvent(ev, this.sim);
          this.markCloneStrain(ev);
          this.hoistRenderer?.onEvent(ev);
          this.fireRenderer?.onEvent(ev, this.sim);
          this.houndRenderer?.onEvent(ev, this.sim);
          this.rookRenderer?.onEvent(ev, this.sim);
          this.focusLastEchoAction(ev);
          if (ev.startsWith('seal-broken:')) {
            this.bossStage?.sealBroken('', this.sim.level);
          }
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
          } else if (ev === 'gold-fragment-collected') {
            soundManager.playGoldFragmentPickup();
          } else if (
            ev === 'switch-on:chord' &&
            this.sim.level.id === 'the-lightning-organ'
          ) {
            soundManager.playOrganChord();
          } else if (ev === 'exit-unlocked') {
            // A door with nothing to unlock is open from the first tick: no chime.
            const exit = this.sim.level.exit;
            if (exit.requiredSwitchIds.length > 0 || exit.requiresKey) {
              soundManager.playPortalUnlock();
            }
          } else if (ev.startsWith('player-died:')) {
            soundManager.playLaserDeath();
            this.spawnDeathBurst(
              this.sim.player.x + ACTOR_WIDTH / 2,
              this.sim.player.y + ACTOR_HEIGHT / 2
            );
            this.handleSimulationFailed();
          } else if (ev === 'level-escaped' && phaseOver) {
            this.handlePhaseCleared();
          } else if (ev === 'level-escaped') {
            soundManager.playVictory();
            this.bossStage?.defeat();
            if (!this.sim.level.lastEcho) this.playEscapeAnimation();
            this.handleSimulationEscaped();
          }
        }
        // Clones taken by the Last Echo (grasped, lashed, absorbed, drowned)
        // or shot by the Copycat.
        if (this.sim.level.lastEcho || this.sim.level.copycat) {
          this.sim.ghosts.forEach((g, i) => {
            if (g.fate !== 'active') this.markCloneFate(i, g.fate);
          });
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
    this.copycatStage?.taunt();
    this.wraithStage?.taunt();
    this.orreryStage?.taunt();
    this.stoneheartStage?.taunt();
    this.shacklejawStage?.taunt();
    this.gaolerStage?.taunt();
    this.magnetPriorStage?.taunt();
    this.leechStage?.taunt();
    this.hollowTwinStage?.taunt();
    this.bishopStage?.taunt();
    this.thiefStage?.taunt();
    this.abbotStage?.taunt();
    this.collectorStage?.taunt();
    this.bellringerStage?.taunt();
    this.shepherdStage?.taunt();
    this.jestersStage?.taunt();
    this.choirStage?.taunt();
    this.duchessStage?.taunt();
    this.quickhandStage?.taunt();
    this.sovereignStage?.taunt();
    this.repriseStage?.taunt();
    this.seerStage?.taunt();
    this.matronStage?.taunt();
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
      // (stage 100's Memory Echo is the chamber's, not an attempt)
      const attempts = sim.ghostRuns.length + 1 - lockedSlotCount(sim.level);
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

    // Multi-phase chambers count every phase's clones and time.
    const totals = gameController.runTotals(sim);
    const stars = calculateStars(sim.level, totals.attempts, totals.timeMs);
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
      // The Last Echo falls: its ending plays before the victory card.
      if (sim.level.lastEcho) await sharedGameUiInstance.playEnding();
      if (wasTutorial) {
        sharedGameUiInstance.openTutorialCompleteModal();
      } else {
        // Its replay shows the last phase, with what the beacons carried in.
        sharedGameUiInstance.openVictoryModal(
          totals.segments
            ? { ...victorySummary, segments: totals.segments }
            : victorySummary
        );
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
    const fallbackKey = this.ghostFallbackKey(variant, frame);
    if (this.textures.exists(texKey)) {
      sprite.setTexture(texKey);
    } else {
      ensureRewardSkinLoaded(this, variant);
      if (this.textures.exists(fallbackKey)) {
        sprite.setTexture(fallbackKey);
      }
    }

    const centerX = actor.x + ACTOR_WIDTH / 2;
    const target = this.visualLift(actor, variant);
    const current = this.spriteLift.get(sprite) ?? target;
    const lift =
      current + (target - current) * (1 - Math.exp(-this.frameDtSec * 28));
    this.spriteLift.set(sprite, lift);
    const bottomY = actor.y + ACTOR_HEIGHT + CHARACTER_FOOT_DROP - lift;
    sprite.setPosition(centerX, bottomY);
    sprite.setFlipX(actor.facing < 0);

    if (actor.alive && Math.abs(actor.vx) > 10 && this.sim.tick % 4 === 0) {
      const trailCol =
        variant === 'ghost-cyan' || variant.endsWith('-ghost-cyan')
          ? 0x00f5ff
          : variant === 'ghost-purple' || variant.endsWith('-ghost-purple')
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

  /**
   * Once collected, the key rides small at the runner's hip, hanging from
   * the belt on the side they're running away from, and jiggles as they run.
   */
  private placeCarriedKey(): void {
    const key = this.keySprite;
    if (!key || !this.sim.keyCollected) return;
    // Stage 95: the key rides whoever carries it (`keyCarrier`).
    const carrier = this.sim.collector ? (this.sim.keyCarrier ?? -1) : -1;
    const runner =
      (carrier >= 0 ? this.ghostSprites[carrier] : null) ?? this.playerSprite;
    const p =
      (carrier >= 0 ? this.sim.ghosts[carrier] : null) ?? this.sim.player;
    const running = p.onGround && Math.abs(p.vx) > 5;
    const jiggle = running ? Math.sin(this.sim.tick * 0.55) * 1.5 : 0;
    key
      .setVisible(true)
      .setDepth(21)
      .setDisplaySize(CARRIED_KEY_SIZE, CARRIED_KEY_SIZE)
      .setAngle(CARRIED_KEY_ANGLE * p.facing + jiggle * 4)
      .setFlipX(p.facing < 0)
      .setAlpha(runner.alpha)
      .setPosition(
        runner.x - p.facing * CARRIED_KEY_OFFSET.x,
        runner.y - CARRIED_KEY_OFFSET.y + jiggle
      );
  }

  /** How far up to draw an actor standing on clones (stacks add up). */
  private visualLift(
    actor: ActorState,
    variant: CharacterVariant,
    depth = 0
  ): number {
    if (actor.rideIdx < 0 || depth > 4) return 0;
    const mount = this.sim.ghosts[actor.rideIdx];
    if (!mount) return 0;
    const relaySlot = gameController.lockedSlotIndex();
    const mountVariant: CharacterVariant =
      mount.fate === 'petrified'
        ? gameController.profile.selectedSkin
        : this.ghostVariant(actor.rideIdx, relaySlot);
    return (
      this.rideStep(mountVariant, variant) +
      this.visualLift(mount, mountVariant, depth + 1)
    );
  }

  /**
   * How much higher than its hitbox a rider is drawn so the feet in its
   * art land exactly on the top of the head in its mount's art.
   */
  private rideStep(mount: CharacterVariant, rider: CharacterVariant): number {
    const head = this.characterArtBounds(`char-${mount}-idle-0`);
    const feet = this.characterArtBounds(`char-${rider}-idle-0`);
    if (!head || !feet) return RIDE_LIFT;
    // Both sprites hang the same foot drop below their hitboxes, so it
    // cancels: head height over the mount's hitbox, less the rider's
    // padding below its feet.
    const riderPadding = (1 - feet.bottom) * CHARACTER_SIZE;
    return this.headAboveSpriteBottom(head) - ACTOR_HEIGHT - riderPadding;
  }

  /** Height of the art's head top above the sprite's bottom edge. */
  private headAboveSpriteBottom(bounds: { top: number }): number {
    return (1 - bounds.top) * CHARACTER_SIZE;
  }

  /**
   * Where a character texture's art starts and ends (0–1 of its height),
   * read once from its pixels. Faint hologram edges count as art.
   */
  private characterArtBounds(
    key: string
  ): { top: number; bottom: number } | null {
    const cached = this.artBounds.get(key);
    if (cached !== undefined) return cached;
    let bounds: { top: number; bottom: number } | null = null;
    const src = this.textures.exists(key)
      ? this.textures.get(key).getSourceImage()
      : null;
    if (src instanceof HTMLCanvasElement && src.width > 0 && src.height > 0) {
      const ctx = src.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const { width: w, height: h } = src;
        const data = ctx.getImageData(0, 0, w, h).data;
        const rowHasArt = (y: number): boolean => {
          for (let x = 0; x < w; x += 1) {
            if ((data[(y * w + x) * 4 + 3] ?? 0) > 40) return true;
          }
          return false;
        };
        let top = 0;
        while (top < h && !rowHasArt(top)) top += 1;
        let bottom = h - 1;
        while (bottom > top && !rowHasArt(bottom)) bottom -= 1;
        if (top < h) bounds = { top: top / h, bottom: (bottom + 1) / h };
      }
    }
    this.artBounds.set(key, bounds);
    return bounds;
  }

  private renderWorldAndActors(dtSec: number): void {
    this.frameDtSec = dtSec;
    const g = this.worldGraphics;
    const fx = this.fxGraphics;
    g.clear();
    fx.clear();

    const { level } = this.sim;
    const pulse = 0.5 + 0.5 * Math.sin(this.sim.tick * 0.12);

    this.keepLastEchoCoreInView();
    if (
      !this.updatePreview(dtSec) &&
      !this.updateBossShot() &&
      !this.updateLinkTour(dtSec) &&
      !this.updateBeaconPan(dtSec)
    ) {
      this.updateCamera(dtSec);
      this.updateVerticalCamera(dtSec);
    }
    this.fitBackground(this.backdropOffset());

    // 1. Ambient Starlight Motes (across the whole visible view; they wrap
    // around as the camera scrolls)
    const view = this.viewRect;
    for (const mote of this.ambientMotes) {
      mote.y += mote.vy * dtSec;
      if (mote.y < view.y + 20) {
        mote.y = view.y + view.height - 20;
        mote.x = view.x + Math.random() * view.width;
      }
      if (mote.x < view.x) mote.x += view.width;
      else if (mote.x > view.x + view.width) mote.x -= view.width;
      const mAlpha = 0.35 + 0.3 * Math.sin(this.sim.tick * 0.05 + mote.phase);
      fx.fillStyle(mote.color, mAlpha);
      fillDot(fx, mote.x, mote.y, mote.size);
    }

    // Lesson pictures pending: this frame draws as if the view also took
    // in their boxes, so things off-screen are drawn for them too. The
    // view goes back after the frame (`flushCaptures`).
    if (this.captureQueue.length > 0) {
      this.captureRealView = this.viewRect;
      this.viewRect = this.captureQueue.reduce((v, c) => {
        const x0 = Math.min(v.x, c.box.x);
        const y0 = Math.min(v.y, c.box.y);
        return {
          x: x0,
          y: y0,
          width: Math.max(v.x + v.width, c.box.x + c.box.w) - x0,
          height: Math.max(v.y + v.height, c.box.y + c.box.h) - y0,
        };
      }, this.viewRect);
    }

    const relaySlot = gameController.lockedSlotIndex();

    // 3. Circuit wires, in the editor only: in play, plates and what they
    // open are paired by glyphs and lamps (`SwitchLinkRenderer`).
    const showWires = gameController.mode === 'edit';
    for (const sw of showWires ? level.switches : []) {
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
      if (level.copycat && COPYCAT_PROP_IDS.has(plat.id)) continue;
      const solid = isPlatformSolid(plat, this.sim.activeSwitches);
      const isHorizontal = plat.width >= plat.height;
      // Edged in its first circuit's colour, as its carved glyphs are: a
      // plate's colour, amber for a lever or any other circuit.
      const ctrlId =
        plat.controlledBySwitchId ?? plat.controlledBySwitchIds?.[0];
      const accentCol =
        ctrlId !== undefined ? circuitColor(level, ctrlId) : 0x00f5d4;

      const bSprite = this.bridgeSprites.get(plat.id);
      // Upright button walls of the default skin: a stone slab wearing a
      // tiny plate badge, sinking into its foot cap as it opens.
      if (!isHorizontal && plat.skin !== 'portcullis') {
        this.drawBadgeWall(fx, plat, bSprite, solid, accentCol);
      } else if (isHorizontal) {
        // Switch bridges build in from both ends and break from the middle.
        this.drawBuildingBridge(fx, plat, bSprite, solid, accentCol, pulse);
      } else {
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
          fx.fillRoundedRect(
            plat.x,
            plat.y - 1,
            plat.width,
            plat.height + 2,
            5
          );

          // A portcullis gate (upright walls of the default skin wear the plate badge)
          if (!isHorizontal) {
            if (plat.skin === 'portcullis') {
              fx.fillStyle(0x181326, 0.85);
              fx.fillRect(plat.x, plat.y, plat.width, plat.height);
              fx.lineStyle(2.5, 0x7c76a0, 0.95);
              const bars = Math.max(2, Math.round(plat.width / 7));
              for (let b = 0; b < bars; b += 1) {
                const bx =
                  plat.x + 3 + ((plat.width - 6) * b) / Math.max(1, bars - 1);
                fx.lineBetween(bx, plat.y + 2, bx, plat.y + plat.height - 2);
                fx.fillStyle(0xb9b4cc, 1);
                fx.fillTriangle(
                  bx - 2,
                  plat.y + plat.height - 3,
                  bx + 2,
                  plat.y + plat.height - 3,
                  bx,
                  plat.y + plat.height + 3
                );
              }
              fx.lineStyle(1.8, 0xe3b85a, 0.85);
              for (let y = plat.y + 14; y < plat.y + plat.height - 6; y += 22) {
                fx.lineBetween(plat.x + 1, y, plat.x + plat.width - 1, y);
              }
            }
          }
        } else {
          // Phased-Out State: a faint solid outline and a soft wash, no dashes.
          fx.fillStyle(accentCol, 0.06);
          fx.fillRoundedRect(
            plat.x + 1,
            plat.y,
            plat.width - 2,
            plat.height,
            4
          );
          fx.lineStyle(1, accentCol, 0.4);
          fx.strokeRoundedRect(
            plat.x + 1,
            plat.y,
            plat.width - 2,
            plat.height,
            4
          );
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
      } else if (plat.skin === 'portcullis') {
        // (Upright button walls draw their own lintel and floor slot.)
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

    // 4c. Tripwires, gargoyles, arrows, stuck-arrow steps and drawbridges
    this.drawArrowWorks(g, fx);

    // 5. Update Flat Orthogonal Pressure Switches & Soft Glow
    for (let i = 0; i < level.switches.length; i += 1) {
      const sw = level.switches[i]!;
      const isPressed = Boolean(this.sim.activeSwitches[sw.id]);
      this.switchSprites[i]?.setDisplayHeight(
        isPressed ? PLATE_PRESSED_HEIGHT : PLATE_HEIGHT
      );
      const swGlowCol =
        sw.color === 'cyan'
          ? 0x00f5d4
          : sw.color === 'magenta'
            ? 0xff2a85
            : 0xffbe0b;
      fx.fillStyle(swGlowCol, isPressed ? 0.26 : 0.1);
      // Daily 80: a ceiling plate glows below it.
      const glowY = sw.ceiling ? sw.y + 4 : sw.y - 4;
      fx.fillEllipse(sw.x + sw.width / 2, glowY, sw.width + 12, 16);
      // A feral plate (stage 115's pen) wears a crimson rim.
      if (sw.feralOnly) {
        fx.lineStyle(2, 0xe0303a, 0.9);
        fx.strokeEllipse(sw.x + sw.width / 2, sw.y - 4, sw.width + 12, 16);
      }
      // A loop plate (daily 30) wears the Loop strain's amber rim.
      if (sw.loopOnly) {
        fx.lineStyle(2, 0xffbe0b, 0.9);
        fx.strokeEllipse(sw.x + sw.width / 2, sw.y - 4, sw.width + 12, 16);
      }
      // A mirror plate (daily 35) wears the Mirror strain's cyan rim.
      if (sw.mirrorOnly) {
        fx.lineStyle(2, 0x7fe7ff, 0.9);
        fx.strokeEllipse(sw.x + sw.width / 2, sw.y - 4, sw.width + 12, 16);
      }
      // Daily 67: a clean plate (only the uncorrupted) wears a white rim.
      if (sw.cleanOnly) {
        fx.lineStyle(2, 0xf4f1ff, 0.9);
        fx.strokeEllipse(sw.x + sw.width / 2, sw.y - 4, sw.width + 12, 16);
      }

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
      const open =
        this.sim.exitUnlocked || (this.sim.tick === 0 && this.exitOpenAtStart);
      const doorTex = open ? 'prop-door-unlocked' : 'prop-door-locked';
      if (this.textures.exists(doorTex)) {
        this.exitDoorSprite.setTexture(doorTex);
      }
    }

    // 8. Update Mechanical Laser Turret & Smooth Plasma Beam
    for (let i = 0; i < level.lasers.length; i += 1) {
      const ls = level.lasers[i]!;
      const lv = this.laserVisuals[i];
      if (!lv) continue;
      // A beam folded by mirrors is drawn along its path by MirrorRenderer;
      // a ray (prisms) by PrismRenderer.
      if (ls.reflect || ls.ray) {
        lv.beam.setVisible(false);
        lv.turret.setVisible(false);
        lv.receiver.setVisible(false);
        continue;
      }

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
      } else if (ls.offWhileClonesFrozen && !isOn) {
        // Daily 44: a metronome beam, dark while time is stopped.
        for (let y = beamTop; y < ls.y2; y += 14) {
          fx.fillStyle(0xff1e56, 0.22);
          fx.fillRect(ls.x1 - 1, y, 2, 7);
        }
      }
      // ...and it flickers amber through his wind-up before it drops.
      if (
        ls.offWhileClonesFrozen &&
        isOn &&
        level.boss &&
        bossPhaseAt(level.boss, this.sim.tick).kind === 'windup' &&
        Math.floor(this.sim.tick / 3) % 2 === 0
      ) {
        fx.lineStyle(4, 0xffbe0b, 0.7);
        fx.lineBetween(ls.x1, beamTop, ls.x2, ls.y2);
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
      if (sp && sp.texture.key.startsWith('hound-f')) {
        // Walk while patrolling, growl when it has seen you, nap after a meal
        // (a charging hound runs, a dazed one hangs its head: `HoundRenderer`).
        const asleep = sen.stunTicks > 0;
        const key = `hound-f${houndFrame(sen, this.sim.tick)}`;
        if (sp.texture.key !== key && this.textures.exists(key))
          sp.setTexture(key);
        sp.setPosition(sen.x, sen.y + sen.radius);
        if (sen.hound) sp.setFlipX(sen.hound.facing < 0);
        else if (Math.abs(sen.vx) > 1) sp.setFlipX(sen.vx < 0);
        if (asleep && !sen.hound?.dazed) {
          this.drawSleepRing(fx, sen, sen.x, sen.y - 8);
        }
      } else if (sp) {
        sp.setPosition(sen.x, sen.y);
        sp.setFlipX(sen.vx > 0);

        // Asleep after eating a clone: tipped over, harmless, counting down.
        const asleep = sen.stunTicks > 0;
        sp.setAngle(asleep ? 16 : 0);
        sp.setAlpha(asleep ? 0.78 : 1);
        if (asleep) this.drawSleepRing(fx, sen, sen.x, sen.y);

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
      // Dragged off its floor by a chain it tumbles, then it's gone.
      if (sp && sen.chained) {
        sp.setVisible(!sen.chained.gone);
        if (sen.chained.falling) sp.setAngle((this.sim.tick * 14) % 360);
      }
    }

    if (this.keySprite && !this.sim.keyPosition && !this.sim.keyCollected) {
      this.keySprite.setVisible(false);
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
      }
    }

    // 10. Update Ghost & Player Sprites. Living clones are solid (you and
    // later clones can stand on their heads). Statues stay as stone;
    // shattered, eaten and lost clones are gone.
    const selectedSkin = gameController.profile.selectedSkin;
    for (let i = 0; i < this.sim.ghosts.length; i += 1) {
      const ghost = this.sim.ghosts[i]!;
      const gs = this.ghostSprites[i];
      if (!gs) continue;
      ghost.skinId = selectedSkin;
      const variant = this.ghostVariant(i, relaySlot);
      if (ghost.fate === 'active') {
        this.updateActorSprite(gs, ghost, variant);
      } else if (ghost.fate === 'petrified') {
        // A solid stone silhouette (the ghost art is see-through), cracked.
        const skinTex = `char-${selectedSkin}-idle-0`;
        const tex = this.textures.exists(skinTex)
          ? skinTex
          : 'char-hooded-runner-idle-0';
        if (this.textures.exists(tex)) gs.setTexture(tex);
        gs.setTint(STONE_TINT).setTintMode(Phaser.TintModes.FILL).setAlpha(1);
        gs.setPosition(ghost.x + ACTOR_WIDTH / 2, ghost.y + ACTOR_HEIGHT + 3);
        gs.setVisible(true);
        const sx = ghost.x + ACTOR_WIDTH / 2;
        const stoneArt = this.characterArtBounds(tex);
        const top = stoneArt
          ? ghost.y +
            ACTOR_HEIGHT +
            CHARACTER_FOOT_DROP -
            this.headAboveSpriteBottom(stoneArt)
          : ghost.y + 3 - RIDE_LIFT;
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
      } else {
        gs.setVisible(false);
      }
    }

    this.sim.player.skinId = selectedSkin;
    if (!this.playerExiting) {
      this.updateActorSprite(
        this.playerSprite,
        this.sim.player,
        this.sim.player.skinId
      );
    }
    this.placeCarriedKey();

    this.drawTutorialMarker(fx, pulse);
    this.drawEdgeMarkers(fx, relaySlot);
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
    this.worldExtras?.update(this.sim, dtSec, this.viewRect);
    this.chainRenderer?.update(this.sim, dtSec, this.viewRect);
    this.glassRenderer?.update(this.sim, dtSec, this.viewRect);
    this.bellRenderer?.update(this.sim, dtSec, this.viewRect);
    this.turretRenderer?.update(this.sim, dtSec, this.viewRect);
    this.grateRenderer?.update(dtSec);
    this.switchLinks?.update(
      this.sim,
      dtSec,
      this.viewRect,
      !gameController.isWatchingReplay
    );
    this.sealRenderer?.update(this.sim, dtSec, this.viewRect);
    this.crownRenderer?.update(this.sim, dtSec);
    this.driveGearRenderer?.update(this.sim, dtSec, this.viewRect);
    this.eclipseRenderer?.update(this.sim, dtSec, this.viewRect);
    this.boulderRenderer?.update(this.sim, dtSec, this.viewRect);
    this.bloomRenderer?.update(this.sim, dtSec, this.viewRect);
    this.iceRenderer?.update(this.sim, dtSec, this.viewRect);
    this.ventRenderer?.update(this.sim, dtSec, this.viewRect);
    this.latticeRenderer?.update(this.sim, dtSec, this.viewRect);
    this.frozenEchoRenderer?.update(this.sim, dtSec, this.viewRect);
    this.gloomRenderer?.update(this.sim, dtSec, this.viewRect);
    this.updateKeyPrompts(dtSec);
    this.timerRenderer?.update(this.sim, dtSec, this.viewRect);
    this.pendulumRenderer?.update(this.sim, dtSec, this.viewRect);
    this.waterRenderer?.update(this.sim, dtSec, this.viewRect);
    this.bridgeRenderer?.update(this.sim, dtSec, this.viewRect);
    this.sluiceRenderer?.update(this.sim, dtSec, this.viewRect);
    this.flywheelRenderer?.update(this.sim, dtSec, this.viewRect);
    this.cisternRenderer?.update(this.sim, dtSec, this.viewRect);
    this.corruptionRenderer?.update(
      this.sim,
      dtSec,
      this.viewRect,
      this.ghostSprites
    );
    this.hoistRenderer?.update(this.sim, dtSec, this.viewRect);
    this.fireRenderer?.update(this.sim, dtSec, this.viewRect);
    this.houndRenderer?.update(this.sim, dtSec, this.viewRect);
    this.rookRenderer?.update(this.sim, dtSec, this.viewRect);
    this.mirrorRenderer?.update(this.sim, dtSec, this.viewRect);
    this.resonanceRenderer?.update(this.sim, dtSec, this.viewRect);
    this.anchorRenderer?.update(this.sim, dtSec, this.viewRect);
    this.lastEchoStage?.update(
      this.sim,
      dtSec,
      this.ghostSprites,
      (sprite, actor, variant) =>
        this.updateActorSprite(sprite, actor, variant),
      this.viewRect
    );
    this.copycatStage?.update(this.sim, dtSec, this.viewRect);
    this.lagwardenStage?.update(this.sim, dtSec, this.viewRect);
    this.wraithStage?.update(this.sim, dtSec, this.viewRect);
    this.orreryStage?.update(this.sim, dtSec, this.viewRect);
    this.stoneheartStage?.update(this.sim, dtSec, this.viewRect);
    this.shacklejawStage?.update(this.sim, dtSec, this.viewRect);
    this.gaolerStage?.update(this.sim, dtSec, this.viewRect);
    this.magnetPriorStage?.update(this.sim, dtSec, this.viewRect);
    this.leechStage?.update(this.sim, dtSec, this.viewRect);
    this.hollowTwinStage?.update(this.sim, dtSec, this.viewRect);
    this.bishopStage?.update(this.sim, dtSec, this.viewRect);
    this.thiefStage?.update(this.sim, dtSec, this.viewRect);
    this.abbotStage?.update(this.sim, dtSec, this.viewRect);
    this.collectorStage?.update(this.sim, dtSec, this.viewRect);
    this.bellringerStage?.update(this.sim, dtSec, this.viewRect);
    this.shepherdStage?.update(this.sim, dtSec, this.viewRect);
    this.jestersStage?.update(this.sim, dtSec, this.viewRect);
    this.choirStage?.update(this.sim, dtSec, this.viewRect);
    this.duchessStage?.update(this.sim, dtSec, this.viewRect);
    this.quickhandStage?.update(this.sim, dtSec, this.viewRect);
    this.sovereignStage?.update(this.sim, dtSec, this.viewRect);
    this.repriseStage?.update(
      this.sim,
      dtSec,
      this.viewRect,
      this.ghostSprites,
      this.playerSprite
    );
    this.seerStage?.update(this.sim, dtSec, this.viewRect);
    this.slowWater?.update(this.sim, dtSec);
    this.matronStage?.update(
      this.sim,
      dtSec,
      this.viewRect,
      this.ghostSprites,
      this.playerSprite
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
    // A multi-phase chamber's phase may bring its own backdrop.
    const phase = level.segments?.[this.sim?.segment ?? 0]?.backdrop;
    const key = phase?.key ?? level.bgKey;
    const url = phase?.url ?? level.bgAssetUrl;
    const apply = (k: string): void => {
      if (!this.bgImage || !this.textures.exists(k)) return;
      this.bgImage.setTexture(k);
      this.fitBackground(0);
    };
    if (this.textures.exists(key)) {
      apply(key);
      return;
    }
    apply('bg-moonlit-courtyard');
    this.load.image(key, url);
    this.load.once(`filecomplete-image-${key}`, () => {
      if (this.sim?.level === level) apply(key);
    });
    this.load.start();
  }

  /** Cracks on crumbling ledges; they shake, fall, and fade back in. */
  /** How much of each switch bridge is built (0 gone, 1 whole), eased per frame. */
  private bridgeBuilt = new Map<string, number>();
  /** Each switch bridge's right-hand half, shown while it builds or breaks. */
  private bridgeRightSprites = new Map<string, Phaser.GameObjects.Image>();

  /**
   * A switch bridge. Appearing, its stone grows in from both end caps and
   * meets in the middle (under a quarter of a second); vanishing, a gap
   * opens at the centre and runs out to both ends (under a fifth). Bright
   * seams ride the moving edges. Gone, it is a faint tinted silhouette with
   * an outline, as before.
   * Its plates' glyphs are carved into the middle of the slab.
   */
  private drawBuildingBridge(
    fx: Phaser.GameObjects.Graphics,
    plat: PlatformDef,
    sprite: Phaser.GameObjects.Image | undefined,
    solid: boolean,
    accent: number,
    pulse: number
  ): void {
    const dt = Math.min(0.05, this.game.loop.delta / 1000);
    const was = this.bridgeBuilt.get(plat.id) ?? (solid ? 1 : 0);
    const built = solid
      ? Math.min(1, was + dt / 0.22)
      : Math.max(0, was - dt / 0.18);
    this.bridgeBuilt.set(plat.id, built);
    const whole = built >= 0.999;
    const gone = built <= 0.001;
    const half = (plat.width / 2) * built * built * (3 - 2 * built);

    let right = this.bridgeRightSprites.get(plat.id);
    if (sprite) {
      if (gone || whole) {
        sprite.setCrop().setVisible(true);
        if (gone) sprite.setAlpha(0.16 + 0.05 * pulse).setTint(accent);
        else sprite.setAlpha(1).clearTint();
        right?.setVisible(false);
      } else {
        if (!right) {
          right = this.add
            .image(sprite.x, sprite.y, sprite.texture.key)
            .setOrigin(0, 0)
            .setDisplaySize(sprite.displayWidth, sprite.displayHeight)
            .setDepth(sprite.depth);
          this.bridgeRightSprites.set(plat.id, right);
        }
        const fw = sprite.frame.realWidth;
        const fh = sprite.frame.realHeight;
        const cut = Math.min(fw / 2, half / sprite.scaleX);
        sprite.setVisible(true).setAlpha(1).clearTint().setCrop(0, 0, cut, fh);
        right
          .setVisible(true)
          .setAlpha(1)
          .clearTint()
          .setCrop(fw - cut, 0, cut, fh);
      }
    }

    // The glyphs of its plates, carved into the slab's middle: cut into
    // the stone once it is whole, faint over its silhouette until then.
    const ids =
      plat.controlledBySwitchIds ??
      (plat.controlledBySwitchId ? [plat.controlledBySwitchId] : []);
    const carve = (): void => {
      const level = this.sim.level;
      const r = Phaser.Math.Clamp(plat.height * 0.28, 3.5, 5.5);
      const step = r * 2 + 7;
      ids.forEach((id, k) => {
        const gx = plat.x + plat.width / 2 + (k - (ids.length - 1) / 2) * step;
        const gy = plat.y + plat.height / 2;
        const glyph = this.glyphIndex(id);
        const color = circuitColor(level, id);
        const on = Boolean(this.sim.activeSwitches[id]);
        if (whole) drawCarvedGlyph(fx, glyph, gx, gy, r, color, on);
        else drawFaintGlyph(fx, glyph, gx, gy, r, color, on);
      });
    };

    const y = plat.y - 1;
    const h = plat.height + 2;
    if (!whole) {
      fx.fillStyle(accent, gone ? 0.06 : 0.04);
      fx.fillRoundedRect(plat.x + 1, plat.y, plat.width - 2, plat.height, 4);
      fx.lineStyle(1, accent, gone ? 0.4 : 0.3);
      fx.strokeRoundedRect(plat.x + 1, plat.y, plat.width - 2, plat.height, 4);
    }
    if (gone) {
      carve();
      return;
    }
    const segments: Array<[number, number]> = whole
      ? [[plat.x, plat.width]]
      : [
          [plat.x, half],
          [plat.x + plat.width - half, half],
        ];
    for (const [sx, sw] of segments) {
      if (sw < 1) continue;
      const r = Math.min(5, sw / 2, h / 2);
      fx.fillStyle(accent, 0.14 + 0.06 * pulse);
      fx.fillRoundedRect(sx, y, sw, h, r);
      fx.lineStyle(2, accent, 0.85);
      fx.strokeRoundedRect(sx, y, sw, h, r);
    }
    if (!whole) {
      for (const ex of [plat.x + half, plat.x + plat.width - half]) {
        fx.lineStyle(6, accent, 0.35);
        fx.lineBetween(ex, y - 2, ex, y + h + 2);
        fx.lineStyle(2, 0xffffff, 0.9);
        fx.lineBetween(ex, y - 2, ex, y + h + 2);
      }
    }
    carve();
  }

  /** How far each upright button wall has sunk (0 shut, 1 gone), eased per frame. */
  private badgeWallOpen = new Map<string, number>();

  /**
   * An upright button wall: a plain stone slab with a crisp edge in its
   * plate's colour, hanging from a dark lintel and standing in a slot in
   * the floor. The glyphs of the plates it needs are carved into the stone
   * near its top, one under another, each lit in its plate's colour while
   * that plate is held (the lintel's pip lights once all are). Opening, the
   * slab sinks into its floor slot in a fifth of a second, glyphs and all;
   * shutting, it rises in under a tenth so it never looks open while it
   * blocks. A wall that rises only while its plates are held shows its
   * glyphs faintly where it will stand.
   */
  private drawBadgeWall(
    fx: Phaser.GameObjects.Graphics,
    plat: PlatformDef,
    sprite: Phaser.GameObjects.Image | undefined,
    solid: boolean,
    accent: number
  ): void {
    const ids =
      plat.controlledBySwitchIds ??
      (plat.controlledBySwitchId ? [plat.controlledBySwitchId] : []);
    const held = ids.filter((id) => this.sim.activeSwitches[id]).length;
    const dt = Math.min(0.05, this.game.loop.delta / 1000);
    const was = this.badgeWallOpen.get(plat.id) ?? (solid ? 0 : 1);
    const open = solid
      ? Math.max(0, was - dt / 0.08)
      : Math.min(1, was + dt / 0.2);
    this.badgeWallOpen.set(plat.id, open);
    const sink = open * open * (3 - 2 * open) * plat.height;
    const shown = plat.height - sink;
    const top = plat.y + sink;

    if (sprite) {
      sprite
        .clearTint()
        .setAlpha(1)
        .setY(plat.y - 2 + sink);
      if (shown < 1) {
        sprite.setVisible(false);
      } else {
        sprite.setVisible(true);
        if (sink < 0.5) sprite.setCrop();
        else
          sprite.setCrop(0, 0, sprite.frame.realWidth, shown / sprite.scaleY);
      }
    }

    const lit = ids.length > 0 && held >= ids.length;
    if (shown >= 3) {
      // A crisp edge in the plate's colour; the stone itself stays untinted.
      fx.lineStyle(2, accent, 0.9);
      fx.strokeRect(plat.x + 1, top + 1, plat.width - 2, shown - 2);
    }
    // The carved glyphs start where the wall's plaque would (sparks land
    // there) and ride the slab down.
    const level = this.sim.level;
    const cx = plat.x + plat.width / 2;
    const r = Phaser.Math.Clamp(plat.width * 0.15, 3.5, 6);
    const step = r * 2 + 7;
    const firstOffset = badgeWallAnchorY(plat) - plat.y;
    ids.forEach((id, k) => {
      const offset = firstOffset + k * step;
      const glyph = this.glyphIndex(id);
      const color = circuitColor(level, id);
      const on = Boolean(this.sim.activeSwitches[id]);
      if (shown >= offset + r + 3) {
        drawCarvedGlyph(fx, glyph, cx, top + offset, r, color, on);
      } else if (!solid && plat.behavior !== 'retract') {
        drawFaintGlyph(fx, glyph, cx, plat.y + offset, r, color, false);
      }
    });
    // The slot in the floor it sinks into.
    fx.fillStyle(0x12082a, 1);
    fx.fillRect(plat.x - 2, plat.y + plat.height - 1, plat.width + 4, 3);
    // The lintel it hangs from, its pip lit while the plates are held.
    const lintelW = plat.width + 6;
    fx.fillStyle(0x1f113c, 0.96);
    fx.fillRoundedRect(plat.x - 3, plat.y - 4, lintelW, 7, 2);
    fx.lineStyle(1.5, accent, 0.95);
    fx.strokeRoundedRect(plat.x - 3, plat.y - 4, lintelW, 7, 2);
    fx.fillStyle(lit ? 0xffffff : accent, 1);
    fx.fillCircle(plat.x + plat.width / 2, plat.y - 0.5, 1.9);
  }

  /** Plate and lever glyph indices for the chamber on screen (cached per level). */
  private glyphCache: { level: LevelDef; order: Map<string, number> } | null =
    null;

  /**
   * A plate's or lever's glyph index, as SwitchLinkRenderer assigns it, or
   * the mechanism mark for any other circuit (a target, a timer...).
   */
  private glyphIndex(id: string): number {
    const level = this.sim.level;
    if (this.glyphCache?.level !== level) {
      this.glyphCache = { level, order: glyphOrder(level) };
    }
    return glyphFor(this.glyphCache.order, id);
  }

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

  /**
   * Tripwires (brass posts, a wire that sags under a body and twangs when
   * tripped), gargoyles, arrows in flight, stuck-arrow steps and
   * drawbridges with their ropes.
   */
  private drawArrowWorks(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics
  ): void {
    const { level } = this.sim;
    const now = performance.now();

    const wireColorOf = new Map<string, number>();
    (level.tripwires ?? []).forEach((tw, i) => {
      const color = WIRE_COLORS[i % WIRE_COLORS.length] ?? 0xffbe0b;
      for (const id of tw.trapIds) wireColorOf.set(id, color);
      const floorY = tw.y + 10;
      for (const px of [tw.x1, tw.x2]) {
        g.fillStyle(0x24160a, 1);
        g.fillRect(px - 3, tw.y - 10, 6, floorY - tw.y + 10);
        g.fillStyle(0xc9a227, 1);
        g.fillRect(px - 1.5, tw.y - 9, 3, floorY - tw.y + 8);
        g.fillStyle(color, 1);
        g.fillCircle(px, tw.y - 11, 3.4);
        g.lineStyle(1.2, 0x24160a, 1);
        g.strokeCircle(px, tw.y - 11, 3.4);
      }
      const since = (now - (this.wireTwangAt.get(tw.id) ?? -1e9)) / 1000;
      const twang =
        since < 0.55 ? Math.sin(since * 55) * 6 * (1 - since / 0.55) : 0;
      const sag = (this.sim.tripwiresHeld[tw.id] ? 4 : 0) + twang;
      const wire = (): void => {
        g.beginPath();
        for (let k = 0; k <= 8; k += 1) {
          const x = tw.x1 + ((tw.x2 - tw.x1) * k) / 8;
          const y = tw.y + sag * Math.sin((Math.PI * k) / 8);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.strokePath();
      };
      g.lineStyle(4, color, 0.22);
      wire();
      g.lineStyle(1.6, 0xf6e7bd, 0.95);
      wire();
    });

    // Gargoyles: the firing frame shows briefly after each shot; a pip in
    // their tripwire's colour says which wire sets them off.
    for (const trap of level.arrowTraps ?? []) {
      const img = this.gargoyleSprites.get(trap.id);
      const fired = this.sim.trapFiredTick[trap.id] ?? -1;
      const firing = fired >= 0 && this.sim.tick - fired < GARGOYLE_FIRE_TICKS;
      if (img) this.setGargoyleFrame(img, trap, firing);
      const color = wireColorOf.get(trap.id);
      if (color !== undefined) {
        const px = trap.x - trap.dir * 25;
        const py = trap.y - 20;
        fx.fillStyle(0x12092b, 0.9);
        fx.fillCircle(px, py, 4.6);
        fx.fillStyle(color, 1);
        fx.fillCircle(px, py, 3);
      }
    }

    // Arrows in flight ((x, y) is the tip).
    const liveArrows = new Set<number>();
    for (const a of this.sim.arrows) {
      liveArrows.add(a.id);
      let img = this.arrowSprites.get(a.id) ?? null;
      if (!img) {
        img = this.addArt(
          'art-arrow',
          a.x,
          a.y,
          { width: ARROW_SPRITE_WIDTH },
          17
        );
        if (img) {
          img.setFlipX(a.vx < 0).setOrigin(a.vx < 0 ? 0 : 1, 0.5);
          this.arrowSprites.set(a.id, img);
        }
      }
      if (img) {
        const ang = Math.atan2(a.vy ?? 0, a.vx);
        img.setFlipX(false).setOrigin(1, 0.5).setRotation(ang).setPosition(a.x, a.y);
      } else {
        const speed = Math.hypot(a.vx, a.vy ?? 0) || 1;
        const ux = a.vx / speed;
        const uy = (a.vy ?? 0) / speed;
        fx.lineStyle(2, 0xd8c6a0, 1);
        fx.lineBetween(a.x, a.y, a.x - ux * 34, a.y - uy * 34);
        fx.fillStyle(0xdedce6, 1);
        fx.fillTriangle(
          a.x,
          a.y,
          a.x - ux * 8 - uy * 4,
          a.y - uy * 8 + ux * 4,
          a.x - ux * 8 + uy * 4,
          a.y - uy * 8 - ux * 4
        );
      }
    }
    for (const [id, img] of this.arrowSprites) {
      if (liveArrows.has(id)) continue;
      img.destroy();
      this.arrowSprites.delete(id);
    }

    // Your and your echoes' bow arrows in flight ((x, y) is the tip). Boss
    // arenas that draw their own shots skip this, and Resonance and Anchor
    // Arrows are drawn by ResonanceRenderer and AnchorRenderer.
    const lvl = this.sim.level;
    const bossDrawsShots = Boolean(
      lvl.wraith?.length || lvl.magnetPrior?.length || lvl.lastEcho
    );
    const liveShots = new Set<number>();
    if (!bossDrawsShots) {
      for (const shot of this.sim.shots) {
        if (shot.kind === 'resonance' || shot.kind === 'anchor') continue;
        liveShots.add(shot.id);
        let img = this.shotSprites.get(shot.id) ?? null;
        if (!img) {
          img = this.addArt(
            'art-arrow',
            shot.x,
            shot.y,
            { width: ARROW_SPRITE_WIDTH },
            17
          );
          if (img) this.shotSprites.set(shot.id, img);
        }
        img
          ?.setFlipX(false)
          .setOrigin(1, 0.5)
          .setRotation(Math.atan2(shot.vy, shot.vx))
          .setPosition(shot.x, shot.y);
      }
    }
    for (const [id, img] of this.shotSprites) {
      if (liveShots.has(id)) continue;
      img.destroy();
      this.shotSprites.delete(id);
    }

    // Stuck arrows: one-way steps out of the panel face, blinking before
    // they drop out.
    const liveStuck = new Set<number>();
    for (const st of this.sim.stuckArrows) {
      liveStuck.add(st.id);
      if (st.kind) this.stuckBowArrows.add(st.id);
      const faceX = st.dir < 0 ? st.x : st.x + ARROW_STEP_WIDTH;
      let img = this.stuckArrowSprites.get(st.id) ?? null;
      if (!img) {
        img = this.addArt(
          'art-arrow-stuck',
          faceX,
          st.y + 3,
          { width: STUCK_ARROW_WIDTH },
          13
        );
        if (img) {
          img
            .setFlipX(st.dir < 0)
            .setOrigin(st.dir < 0 ? 1 - STUCK_ARROW_TIP : STUCK_ARROW_TIP, 0.5);
          this.stuckArrowSprites.set(st.id, img);
        }
      }
      const blink = st.ticksLeft < 60 && Math.floor(st.ticksLeft / 5) % 2 === 0;
      // It keeps the look it flew with: white for Resonance, an iron head
      // for Heavy.
      const tailX = faceX - st.dir * (STUCK_ARROW_WIDTH * STUCK_ARROW_TIP);
      if (st.kind === 'resonance') {
        img?.setVisible(false);
        drawWhiteArrow(fx, tailX, faceX, st.y + 3, blink ? 0.35 : 1, false);
      } else if (img) {
        img.setAlpha(blink ? 0.35 : 1);
        if (st.kind === 'heavy') {
          // On the sprite's tip, which pokes into the panel.
          const tipX =
            faceX + st.dir * STUCK_ARROW_WIDTH * (1 - STUCK_ARROW_TIP);
          drawIronHead(fx, tipX, st.y + 3, st.dir, blink ? 0.35 : 1);
        }
      } else {
        fx.lineStyle(3, 0xb08a4a, blink ? 0.35 : 1);
        fx.lineBetween(st.x, st.y + 3, st.x + ARROW_STEP_WIDTH, st.y + 3);
      }
      fx.lineStyle(1.6, 0xffe9b0, blink ? 0.15 : 0.5);
      fx.lineBetween(st.x + 3, st.y + 1, st.x + ARROW_STEP_WIDTH - 3, st.y + 1);
    }
    for (const [id, img] of this.stuckArrowSprites) {
      if (liveStuck.has(id)) continue;
      this.stuckArrowSprites.delete(id);
      if (this.stuckBowArrows.delete(id)) img.destroy();
      else this.dropDebris(img, img.flipX ? -1 : 1);
    }

    // Loose bow arrows: lying flat with a soft glow, blinking before they go.
    const livePickups = new Set<number>();
    for (const pk of this.sim.pickups) {
      livePickups.add(pk.id);
      let img = this.pickupSprites.get(pk.id) ?? null;
      if (!img) {
        img = this.addArt('art-arrow', pk.x, pk.y - 4, { width: PICKUP_ARROW_WIDTH }, 13);
        if (img) this.pickupSprites.set(pk.id, img);
      }
      const blink = pk.ticksLeft < 60 && Math.floor(pk.ticksLeft / 5) % 2 === 0;
      const glow = 0.25 + 0.15 * Math.sin(this.sim.tick / 9);
      const glowColor =
        pk.kind === 'resonance'
          ? 0x7fe7ff
          : pk.kind === 'heavy'
            ? ARROW_IRON_LIGHT
            : 0xffd166;
      fx.fillStyle(glowColor, blink ? 0.05 : glow);
      fx.fillEllipse(pk.x, pk.y - 3, 40, 12);
      // Lying, it keeps the look it flew with (tip to the right).
      const half = PICKUP_ARROW_WIDTH / 2;
      if (pk.kind === 'resonance') {
        img?.setVisible(false);
        drawWhiteArrow(
          fx,
          pk.x - half,
          pk.x + half,
          pk.y - 4,
          blink ? 0.35 : 1,
          true
        );
      } else if (img) {
        img.setPosition(pk.x, pk.y - 4).setAlpha(blink ? 0.35 : 1);
        if (pk.kind === 'heavy') {
          drawIronHead(fx, pk.x + half, pk.y - 4, 1, blink ? 0.35 : 1);
        }
      } else {
        fx.lineStyle(3, 0xb08a4a, blink ? 0.35 : 1);
        fx.lineBetween(pk.x - 14, pk.y - 3, pk.x + 14, pk.y - 3);
      }
    }
    for (const [id, img] of this.pickupSprites) {
      if (livePickups.has(id)) continue;
      this.pickupSprites.delete(id);
      img.destroy();
    }

    for (const db of level.drawbridges ?? []) {
      this.drawDrawbridge(g, fx, db);
    }
  }

  /** A drawbridge, its hinge, its rope (or the cut ends) and the anchor. */
  private drawDrawbridge(
    g: Phaser.GameObjects.Graphics,
    fx: Phaser.GameObjects.Graphics,
    db: DrawbridgeDef
  ): void {
    const state = this.sim.drawbridges[db.id];
    if (!state) return;
    // Raised angle: 90° standing, falling with gravity, 0° once down.
    let raised = 90;
    if (state.phase === 'falling') {
      const p = 1 - state.ticks / DRAWBRIDGE_FALL_TICKS;
      raised = 90 * (1 - p * p);
    } else if (state.phase === 'down') {
      raised = 0;
    }
    this.drawbridgeSprites.get(db.id)?.setAngle(db.side < 0 ? raised : -raised);

    const hx = db.hingeX;
    const hy = db.y + DRAWBRIDGE_THICKNESS / 2;
    const rad = (raised * Math.PI) / 180;
    const topX = hx + db.side * db.length * Math.cos(rad);
    const topY = hy - db.length * Math.sin(rad);
    const { x: ax, y: ay } = db.anchor;

    // Chain from the anchor ring up out of view
    let link = 0;
    for (let y = ay - 10; y > this.viewRect.y - 12; y -= 9) {
      g.lineStyle(2, 0x6f6b7d, 1);
      if (link % 2 === 0) g.strokeEllipse(ax, y, 6, 11);
      else g.lineBetween(ax, y - 5, ax, y + 5);
      link += 1;
    }

    if (state.phase === 'up') {
      this.drawRope(g, topX, topY, ax, ay, false);
    } else {
      // Cut: one frayed end hangs from the ring, one trails the deck.
      const sway = Math.sin(this.sim.tick * 0.09) * 4;
      this.drawRope(g, ax, ay + 5, ax + sway, ay + 34, true);
      this.drawRope(g, topX, topY, topX - db.side * 3, topY + 18, true);
    }

    g.lineStyle(3, 0x24202c, 1);
    g.strokeCircle(ax, ay, 6.5);
    g.lineStyle(2, 0xa9a4b8, 1);
    g.strokeCircle(ax, ay, 6.5);

    fx.fillStyle(0x24202c, 1);
    fx.fillCircle(hx, hy, 6);
    fx.lineStyle(2, 0xa9a4b8, 1);
    fx.strokeCircle(hx, hy, 6);
  }

  private drawRope(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    frayed: boolean
  ): void {
    g.lineStyle(4.5, 0x3a2410, 1);
    g.lineBetween(x1, y1, x2, y2);
    g.lineStyle(2.6, 0xc9a063, 1);
    g.lineBetween(x1, y1, x2, y2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    // Twist marks
    g.lineStyle(1.2, 0x7a5a2c, 0.95);
    for (let t = 4; t < len - 2; t += 7) {
      const cx = x1 + ux * t;
      const cy = y1 + uy * t;
      g.lineBetween(
        cx - uy * 1.6 - ux * 1.6,
        cy + ux * 1.6 - uy * 1.6,
        cx + uy * 1.6 + ux * 1.6,
        cy - ux * 1.6 + uy * 1.6
      );
    }
    if (frayed) {
      g.lineStyle(1.2, 0xc9a063, 1);
      for (const side of [-1, 0, 1]) {
        g.lineBetween(
          x2,
          y2,
          x2 + ux * 6 - uy * side * 3,
          y2 + uy * 6 + ux * side * 3
        );
      }
    }
  }

  /** A prop that drops away, spins and fades (then is destroyed). */
  private dropDebris(img: Phaser.GameObjects.Image, spin: number): void {
    this.debrisSprites.push(img);
    this.tweens.add({
      targets: img,
      y: img.y + 70,
      angle: img.angle + spin * 55,
      alpha: 0,
      duration: 520,
      ease: 'Quad.In',
      onComplete: () => {
        this.debrisSprites = this.debrisSprites.filter((d) => d !== img);
        img.destroy();
      },
    });
  }

  /** An arrow that broke on something: the broken arrow drops away. */
  private spawnSnappedArrow(x: number, y: number): void {
    const img = this.addArt('art-arrow-snapped', x, y, { width: 30 }, 17);
    const spin = Math.random() < 0.5 ? -1 : 1;
    if (img) {
      img.setFlipX(spin < 0);
      this.dropDebris(img, spin);
    }
    for (let i = 0; i < 6; i += 1) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 120,
        vy: -30 - Math.random() * 60,
        radius: 1.2 + Math.random() * 1.4,
        alpha: 1,
        color: i % 2 === 0 ? 0xffe9b0 : 0xb08a4a,
      });
    }
  }

  /** Off-screen clones in wide chambers: a chevron at the screen edge. */
  private drawEdgeMarkers(
    fx: Phaser.GameObjects.Graphics,
    relaySlot: number
  ): void {
    if (!this.scroll) return;
    const v = this.viewRect;
    const k = this.worldTextScale();
    this.sim.ghosts.forEach((ghost, i) => {
      if (ghost.fate !== 'active' && ghost.fate !== 'petrified') return;
      const cx = ghost.x + ACTOR_WIDTH / 2;
      const left = cx < v.x;
      const right = cx > v.x + v.width;
      if (!left && !right) return;
      const color =
        ghost.fate === 'petrified' ? 0xd9d4e8 : cloneColor(i, relaySlot);
      const s = 8 * k;
      const d = left ? -1 : 1;
      const x = left ? v.x + 6 * k : v.x + v.width - 6 * k;
      const y = Phaser.Math.Clamp(
        ghost.y + ACTOR_HEIGHT / 2,
        v.y + 80,
        v.y + v.height - 30
      );
      fx.fillStyle(0x0b0719, 0.72);
      fx.fillCircle(x - d * s * 1.1, y, s * 1.35);
      fx.fillStyle(color, 0.95);
      fx.fillTriangle(x, y, x - d * s * 1.5, y - s, x - d * s * 1.5, y + s);
    });
  }

  /**
   * Chambers taller than the view: the camera eases after the runner
   * vertically, keeping a little more room above than below.
   */
  private updateVerticalCamera(dtSec: number): void {
    const v = this.vScroll;
    if (!v) return;
    const p = this.sim.player;
    const py = p.y + ACTOR_HEIGHT / 2;
    if (p.onGround || p.rideIdx >= 0 || !p.alive || py > this.camGroundY) {
      this.camGroundY = py;
    }
    const target = this.verticalRestY();
    this.camCenterY += (target - this.camCenterY) * (1 - Math.exp(-dtSec * 6));
    this.camCenterY = Phaser.Math.Clamp(this.camCenterY, v.minY, v.maxY);
    this.placeCamera();
  }

  /**
   * Where the camera rests vertically on the runner: framed on the ledge it
   * last stood on (a jump doesn't drag the view up and down), unless it
   * climbs to within reach of the HUD.
   */
  private verticalRestY(): number {
    const v = this.vScroll;
    const cam = this.cameras.main;
    const viewHeight = cam.height / cam.zoom;
    if (!v) return this.restBottomY - viewHeight / 2;
    const py = this.sim.player.y + ACTOR_HEIGHT / 2;
    const onLedge = Math.max(py, this.camGroundY) - viewHeight * 0.08;
    // Keep the runner's head at least this far below the HUD.
    const headroom = this.hudWorld + 40 + ACTOR_HEIGHT / 2;
    const target = Math.min(onLedge, py - headroom + viewHeight / 2);
    return Phaser.Math.Clamp(target, v.minY, v.maxY);
  }

  /** Centres the camera on (camCenterX, camCenterY) and records the view. */
  private placeCamera(): void {
    const cam = this.cameras.main;
    const viewWidth = cam.width / cam.zoom;
    const viewHeight = cam.height / cam.zoom;
    cam.centerOn(this.camCenterX, this.camCenterY);
    this.viewRect = {
      x: this.camCenterX - viewWidth / 2,
      y: this.camCenterY - viewHeight / 2,
      width: viewWidth,
      height: viewHeight,
    };
  }

  private lookAheadDistance(): number {
    return this.scroll
      ? Math.min(CAMERA_LOOK_AHEAD, this.scroll.viewWidth * 0.15)
      : 0;
  }

  /** Where the camera wants to be: the runner, a little ahead, with slack. */
  private followTarget(): number {
    const s = this.scroll;
    if (!s) return this.camCenterX;
    const focus = this.sim.player.x + ACTOR_WIDTH / 2 + this.lookAhead;
    const slack = s.viewWidth * 0.08;
    let target = this.camCenterX;
    if (focus > target + slack) target = focus - slack;
    else if (focus < target - slack) target = focus + slack;
    return Phaser.Math.Clamp(target, s.minCenter, s.maxCenter);
  }

  /**
   * Wide chambers: follow the runner smoothly across screens. While a
   * tripwire's gargoyles are acting, widen and shift the view so the action
   * and the runner are both on screen, then settle back.
   */
  private updateCamera(dtSec: number): void {
    const s = this.scroll;
    if (!s) return;
    const cam = this.cameras.main;
    const ahead = this.lookAheadDistance() * this.sim.player.facing;
    this.lookAhead += (ahead - this.lookAhead) * (1 - Math.exp(-dtSec * 2.5));

    // (The Last Echo keeps its finale framed after the run ends.)
    if (this.sim.status !== 'running' && !this.sim.level.lastEcho) {
      this.actionFocus = [];
    }
    this.actionFocus = this.actionFocus.filter(
      (f) => f.untilTick >= this.sim.tick
    );

    let target = this.followTarget();
    let zoomOut = 1;
    if (this.actionFocus.length > 0) {
      const half = s.viewWidth / 2;
      let lo = target - half;
      let hi = target + half;
      for (const f of this.actionFocus) {
        lo = Math.min(lo, f.minX - ACTION_MARGIN);
        hi = Math.max(hi, f.maxX + ACTION_MARGIN);
      }
      const frameWidth = this.frame.right - this.frame.left;
      zoomOut = Phaser.Math.Clamp(
        (hi - lo) / s.viewWidth,
        1,
        Math.max(1, Math.min(MAX_ACTION_ZOOM_OUT, frameWidth / s.viewWidth))
      );
      // If it can't all fit, show as much of the action as possible
      // without losing the runner.
      const width = s.viewWidth * zoomOut;
      const px = this.sim.player.x + ACTOR_WIDTH / 2;
      target = Phaser.Math.Clamp(
        (lo + hi) / 2,
        px + RUNNER_MARGIN - width / 2,
        px - RUNNER_MARGIN + width / 2
      );
    }

    // Out fast so the gargoyles are on screen as they fire; back gently.
    const acting = this.actionFocus.length > 0;
    const ease = 1 - Math.exp(-dtSec * (acting ? 9 : 4));
    this.camZoomOut += (zoomOut - this.camZoomOut) * ease;
    if (Math.abs(zoomOut - this.camZoomOut) < 0.002) this.camZoomOut = zoomOut;
    cam.setZoom(this.baseZoom / this.camZoomOut);
    const viewWidth = cam.width / cam.zoom;
    const viewHeight = cam.height / cam.zoom;
    if (!this.vScroll) this.camCenterY = this.restBottomY - viewHeight / 2;

    const rate = acting ? 9 : 7;
    this.camCenterX +=
      (target - this.camCenterX) * (1 - Math.exp(-dtSec * rate));
    const minCenter = this.frame.left + viewWidth / 2;
    const maxCenter = this.frame.right - viewWidth / 2;
    this.camCenterX =
      minCenter <= maxCenter
        ? Phaser.Math.Clamp(this.camCenterX, minCenter, maxCenter)
        : (this.frame.left + this.frame.right) / 2;
    this.placeCamera();
  }

  /**
   * A tripwire just fired: keep its gargoyles, their arrows' flight and
   * what they hit (and any bridge whose rope they cut) on camera until the
   * action is over.
   */
  private focusTripwireAction(tw: TripwireDef): void {
    if (!this.scroll) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let ticks = 0;
    for (const trapId of tw.trapIds) {
      const trap = (this.sim.level.arrowTraps ?? []).find(
        (t) => t.id === trapId
      );
      if (!trap) continue;
      const flight = this.predictArrowFlight(trap);
      if (!flight) continue;
      const speed = trap.speed ?? ARROW_SPEED;
      const toTicks = (x: number): number =>
        Math.ceil((Math.abs(x - trap.x) / speed) * TICK_RATE);
      const gargoyleX = trap.x - trap.dir * GARGOYLE_HEIGHT;
      minX = Math.min(minX, gargoyleX, flight.endX);
      maxX = Math.max(maxX, gargoyleX, flight.endX);
      let t = toTicks(flight.endX);
      const db = flight.cutsRopeOf;
      if (db) {
        const farEnd = db.hingeX + db.side * db.length;
        minX = Math.min(minX, db.hingeX, farEnd, db.anchor.x);
        maxX = Math.max(maxX, db.hingeX, farEnd, db.anchor.x);
        t = Math.max(t, toTicks(flight.ropeX) + DRAWBRIDGE_FALL_TICKS);
      }
      ticks = Math.max(ticks, t);
    }
    if (minX === Infinity) return;
    this.actionFocus.push({
      minX,
      maxX,
      untilTick: this.sim.tick + ticks + ACTION_HOLD_TICKS,
    });
  }

  /**
   * Where a gargoyle's arrow will end up, judged from what stands still
   * (panels, walls, bridges, crates, statues), and whether it cuts a
   * drawbridge rope on the way. Null when it just flies off.
   */
  private predictArrowFlight(trap: ArrowTrapDef): {
    endX: number;
    ropeX: number;
    cutsRopeOf: DrawbridgeDef | null;
  } | null {
    const { level } = this.sim;
    const { y, dir } = trap;
    let best = Infinity;
    const box = (left: number, top: number, right: number, bottom: number) => {
      if (y <= top || y >= bottom) return;
      if (trap.x > left && trap.x < right) {
        best = 0;
        return;
      }
      const d = ((dir > 0 ? left : right) - trap.x) * dir;
      if (d >= 0 && d < best) best = d;
    };
    for (const p of level.panels ?? []) {
      box(p.x, p.y, p.x + p.width, p.y + p.height);
    }
    for (const p of level.platforms) {
      if (p.style === 'ledge' || !isPlatformSolid(p, this.sim.activeSwitches)) {
        continue;
      }
      box(p.x, p.y, p.x + p.width, p.y + p.height);
    }
    const half = DRAWBRIDGE_THICKNESS / 2;
    for (const db of level.drawbridges ?? []) {
      const phase = this.sim.drawbridges[db.id]?.phase;
      if (phase === 'up') {
        box(
          db.hingeX - half,
          db.y + half - db.length,
          db.hingeX + half,
          db.y + half
        );
      } else if (phase === 'down') {
        const deck = drawbridgeDeck(db);
        box(deck.x, deck.y, deck.x + deck.width, deck.y + deck.height);
      }
    }
    for (const c of this.sim.crates) box(c.x, c.y, c.x + c.size, c.y + c.size);
    for (const g of this.sim.ghosts) {
      if (g.fate === 'petrified') {
        box(g.x, g.y, g.x + ACTOR_WIDTH, g.y + ACTOR_HEIGHT);
      }
    }

    let cutsRopeOf: DrawbridgeDef | null = null;
    let ropeX = 0;
    for (const db of level.drawbridges ?? []) {
      if (this.sim.drawbridges[db.id]?.phase !== 'up') continue;
      const topY = db.y + half - db.length;
      const lowY = Math.min(topY, db.anchor.y);
      const highY = Math.max(topY, db.anchor.y);
      if (y < lowY || y > highY || highY === lowY) continue;
      const x =
        db.hingeX +
        ((y - topY) * (db.anchor.x - db.hingeX)) / (db.anchor.y - topY);
      const d = (x - trap.x) * dir;
      if (d >= 0 && d <= best) {
        cutsRopeOf = db;
        ropeX = x;
      }
    }
    if (best === Infinity && !cutsRopeOf) return null;
    const endX = best === Infinity ? ropeX : trap.x + dir * best;
    return { endX, ropeX, cutsRopeOf };
  }

  /**
   * After a beacon commit, glide (ease in and out) from where the camera
   * was to where it would rest on the new spawn. True while gliding.
   */
  private updateBeaconPan(dtSec: number): boolean {
    const pan = this.camPan;
    if (!pan) return false;
    pan.age += dtSec;
    const { x: toX, y: toY } = this.runnerRestCenter();
    const u = Math.min(1, pan.age / BEACON_PAN_SEC);
    const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    this.camCenterX = pan.fromX + (toX - pan.fromX) * k;
    this.camCenterY = pan.fromY + (toY - pan.fromY) * k;
    this.placeCamera();
    if (u >= 1) this.camPan = null;
    return true;
  }

  /** Where the camera rests on the runner (clamped to the chamber). */
  private runnerRestCenter(): { x: number; y: number } {
    const s = this.scroll;
    const x = s
      ? Phaser.Math.Clamp(
          this.sim.player.x + ACTOR_WIDTH / 2 + this.lookAhead,
          s.minCenter,
          s.maxCenter
        )
      : (this.frame.left + this.frame.right) / 2;
    return { x, y: this.verticalRestY() };
  }

  /** A camera centre on `p`, kept inside the chamber's scroll range. */
  private clampedCenter(p: { x: number; y: number }): { x: number; y: number } {
    const s = this.scroll;
    const v = this.vScroll;
    return {
      x: s ? Phaser.Math.Clamp(p.x, s.minCenter, s.maxCenter) : this.camCenterX,
      y: v ? Phaser.Math.Clamp(p.y, v.minY, v.maxY) : this.camCenterY,
    };
  }

  /**
   * Opens the stage preview at the very start of a chamber that doesn't fit
   * on one screen: exit first, then each beacon (last first), then the
   * spawn. Once per visit; never in replays or the editor.
   */
  private maybeStartPreview(): void {
    if (
      this.preview ||
      gameController.mode !== 'play' ||
      gameController.isWatchingReplay ||
      gameController.pausedForModal
    ) {
      return;
    }
    const level = this.sim.level;
    if (this.previewedLevelId === level.id) return;
    if (this.sim.segment !== 0 || this.sim.tick !== 0) return;
    this.previewedLevelId = level.id;
    // Phases stacked in bands (stage 150) are a screen each; nothing to sweep.
    const band0 = levelBand(level, 0);
    const stacked = (level.segments ?? []).some(
      (_, i) => levelBand(level, i)?.top !== band0?.top
    );
    if ((!this.scroll && !this.vScroll) || stacked) return;
    // Stops are world points (null: the runner), placed as the camera
    // goes, so a re-fit of the screen mid-sweep still lands on them.
    const stops: Array<{ at: { x: number; y: number } | null; hold: number }> =
      [
        // The door's middle (it stands 118 tall on the exit's floor).
        {
          at: { x: level.exit.x, y: level.exit.y - 57 },
          hold: PREVIEW_EXIT_HOLD,
        },
        ...[...(level.segments ?? [])]
          .reverse()
          .flatMap((seg) =>
            seg.beacon ? [{ at: seg.beacon, hold: PREVIEW_BEACON_HOLD }] : []
          ),
        { at: null, hold: 0 },
      ];
    const points: typeof stops = [];
    for (const p of stops) {
      const last = points[points.length - 1];
      const a = last && this.previewStop(last);
      const b = this.previewStop(p);
      if (!a || Math.hypot(b.x - a.x, b.y - a.y) > 60) points.push(p);
    }
    // The exit is already on screen from the spawn: no preview.
    if (points.length < 2) return;
    this.preview = { points, leg: 0, t: 0, holding: true };
    const first = this.previewStop(points[0]!);
    this.camCenterX = first.x;
    this.camCenterY = first.y;
    this.placeCamera();
    sharedGameUiInstance?.showPreviewChip(() => this.clearPreview());
    this.input.keyboard?.on('keydown', this.skipPreview, this);
    this.input.on('pointerdown', this.skipPreview, this);
  }

  /** Where the camera centres for a preview stop. */
  private previewStop(stop: { at: { x: number; y: number } | null }): {
    x: number;
    y: number;
  } {
    return stop.at ? this.clampedCenter(stop.at) : this.runnerRestCenter();
  }

  /** Any key or tap during the preview jumps straight to the spawn. */
  private skipPreview(): void {
    this.clearPreview();
  }

  /** Ends the preview (if any) and puts the camera on the runner. */
  private clearPreview(): void {
    this.input.keyboard?.off('keydown', this.skipPreview, this);
    this.input.off('pointerdown', this.skipPreview, this);
    if (!this.preview) return;
    this.preview = null;
    sharedGameUiInstance?.hidePreviewChip();
    if (this.sim) this.snapCamera();
  }

  /**
   * Steps the preview: hold on a stop, then an eased sweep to the next one,
   * ending exactly where the camera rests on the runner. True while it runs.
   */
  private updatePreview(dtSec: number): boolean {
    const pv = this.preview;
    if (!pv) return false;
    pv.t += dtSec;
    const curStop = pv.points[pv.leg]!;
    const nextStop = pv.points[pv.leg + 1];
    if (!nextStop) {
      this.clearPreview();
      return true;
    }
    const cur = { ...this.previewStop(curStop), hold: curStop.hold };
    const next = this.previewStop(nextStop);
    if (pv.holding) {
      this.camCenterX = cur.x;
      this.camCenterY = cur.y;
      if (pv.t >= cur.hold) {
        pv.holding = false;
        pv.t = 0;
      }
    } else {
      const dist = Math.hypot(next.x - cur.x, next.y - cur.y);
      const dur = Phaser.Math.Clamp(dist / PREVIEW_SPEED, 0.35, 2.4);
      const u = Math.min(1, pv.t / dur);
      const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camCenterX = cur.x + (next.x - cur.x) * k;
      this.camCenterY = cur.y + (next.y - cur.y) * k;
      if (u >= 1) {
        pv.leg += 1;
        pv.t = 0;
        pv.holding = true;
        if (pv.leg >= pv.points.length - 1) {
          this.placeCamera();
          this.clearPreview();
          return true;
        }
      }
    }
    this.placeCamera();
    return true;
  }

  /** Whether the camera is showing a plate's link (time stands still). */
  private linkTourActive(): boolean {
    return this.linkTour !== null || Boolean(this.switchLinks?.tourTarget());
  }

  /**
   * Follows a toured spark to its plaque, holds there, then glides back to
   * the runner. True while touring.
   */
  private updateLinkTour(dtSec: number): boolean {
    const links = this.switchLinks;
    if (!this.linkTour) {
      if (!links?.tourTarget()) return false;
      this.linkTour = {
        phase: 'follow',
        t: 0,
        fromX: this.camCenterX,
        fromY: this.camCenterY,
      };
    }
    const tour = this.linkTour;
    tour.t += dtSec;
    if (tour.phase !== 'return') {
      const head = links?.tourTarget() ?? null;
      if (head) {
        const to = this.clampedCenter(head.at);
        const ease = 1 - Math.exp(-dtSec * 7);
        this.camCenterX += (to.x - this.camCenterX) * ease;
        this.camCenterY += (to.y - this.camCenterY) * ease;
        if (head.arrived && tour.phase === 'follow') {
          tour.phase = 'hold';
          tour.t = 0;
        } else if (tour.phase === 'hold' && tour.t >= LINK_HOLD_SEC) {
          links?.finishTour();
          tour.phase = links?.tourTarget() ? 'follow' : 'return';
          tour.t = 0;
          tour.fromX = this.camCenterX;
          tour.fromY = this.camCenterY;
        }
      } else {
        tour.phase = 'return';
        tour.t = 0;
        tour.fromX = this.camCenterX;
        tour.fromY = this.camCenterY;
      }
    }
    if (tour.phase === 'return') {
      const to = this.runnerRestCenter();
      const u = Math.min(1, tour.t / LINK_RETURN_SEC);
      const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camCenterX = tour.fromX + (to.x - tour.fromX) * k;
      this.camCenterY = tour.fromY + (to.y - tour.fromY) * k;
      if (u >= 1) this.linkTour = null;
    }
    this.placeCamera();
    return true;
  }

  /** Puts the camera straight on the runner (new attempt or chamber). */
  private snapCamera(): void {
    const s = this.scroll;
    if (!s) return;
    this.lookAhead = this.lookAheadDistance() * this.sim.player.facing;
    const focus = this.sim.player.x + ACTOR_WIDTH / 2 + this.lookAhead;
    this.camCenterX = Phaser.Math.Clamp(focus, s.minCenter, s.maxCenter);
    this.placeCamera();
  }

  /** Backdrop drift: slow parallax as the camera (or runner) moves. */
  private backdropOffset(): number {
    const s = this.scroll;
    if (s) {
      const span = Math.max(1, s.maxCenter - s.minCenter);
      return (0.5 - (this.camCenterX - s.minCenter) / span) * 48;
    }
    return ((this.sim.player.x - WORLD_WIDTH / 2) / WORLD_WIDTH) * -24;
  }

  /** You landed on a clone's head. */
  private celebrateEchoStep(ghostIdx: number): void {
    const ghost = this.sim.ghosts[ghostIdx];
    if (!ghost) return;
    const relaySlot = gameController.lockedSlotIndex();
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
    const relaySlot = gameController.lockedSlotIndex();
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
    } else if (kind === 'paradox-snag') {
      // Stage 61: held off its path, the echo snags into stone.
      const hit = cloneAt(a);
      if (!hit) return;
      const cx = hit.ghost.x + ACTOR_WIDTH / 2;
      burst(cx, hit.ghost.y + ACTOR_HEIGHT / 2, 14, [0xb9b4cc, 0xffffff], 110);
      this.floatWorldLabel('SNAGGED', cx, hit.ghost.y - 8, 0xd9d4e8);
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
    } else if (kind === 'sentinel-stunned' || kind === 'sentinel-wary') {
      const sen = this.sim.sentinels.find((s) => s.id === a);
      if (kind === 'sentinel-stunned') soundManager.playStunHit();
      else soundManager.playArrowSnap();
      if (sen) {
        burst(sen.x, sen.y - 6, 12, [0x9fd8ff, 0xffffff], 110);
        this.floatWorldLabel(
          kind === 'sentinel-stunned' ? 'STUNNED' : 'WARY: SHRUGS IT OFF',
          sen.x,
          sen.y - 44,
          kind === 'sentinel-stunned' ? 0x9fd8ff : 0xffffff
        );
      }
    } else if (
      kind === 'sentinel-fell' ||
      kind === 'sentinel-spun-free' ||
      kind === 'hound-gnawed-free'
    ) {
      // `enemyChain.ts`: reeled off a ledge, or worked free of a tether.
      const sen = this.sim.sentinels.find((s) => s.id === a);
      if (kind === 'sentinel-fell') soundManager.playCrumbleFall();
      else soundManager.playRopeSnap();
      if (sen) {
        this.floatWorldLabel(
          kind === 'sentinel-fell' ? 'OVER THE EDGE' : 'WORKED FREE',
          sen.x,
          sen.y - 44,
          0xffb347
        );
      }
    } else if (kind === 'pickup-taken') {
      soundManager.playKeyPickup();
    } else if (kind === 'hound-growl') {
      const sen = this.sim.sentinels.find((s) => s.id === a);
      soundManager.playHoundGrowl();
      if (sen) this.floatWorldLabel('GRRR', sen.x, sen.y - 48, 0xff8a3d);
    } else if (kind === 'hound-leap') {
      soundManager.playHoundLeap();
    } else if (kind === 'tripwire' && a) {
      this.wireTwangAt.set(a, performance.now());
      soundManager.playTripwire();
      const tw = (this.sim.level.tripwires ?? []).find((t) => t.id === a);
      if (tw) this.focusTripwireAction(tw);
    } else if (kind === 'trap-fired') {
      const trap = (this.sim.level.arrowTraps ?? []).find((t) => t.id === a);
      if (this.arrowSoundTick.fire !== this.sim.tick) {
        this.arrowSoundTick.fire = this.sim.tick;
        soundManager.playArrowFire();
      }
      if (trap) {
        for (let i = 0; i < 6; i += 1) {
          this.particles.push({
            x: trap.x,
            y: trap.y,
            vx: trap.dir * (30 + Math.random() * 50),
            vy: (Math.random() - 0.5) * 40,
            radius: 2 + Math.random() * 2.5,
            alpha: 0.7,
            color: i % 2 === 0 ? 0xb9b4c8 : 0xff9d4d,
          });
        }
      }
    } else if (kind === 'arrow-stuck') {
      const stuck = this.sim.stuckArrows.find((st) => st.id === Number(b));
      if (this.arrowSoundTick.stick !== this.sim.tick) {
        this.arrowSoundTick.stick = this.sim.tick;
        soundManager.playArrowStick();
      }
      if (stuck) {
        const faceX = stuck.dir < 0 ? stuck.x : stuck.x + ARROW_STEP_WIDTH;
        for (let i = 0; i < 5; i += 1) {
          this.particles.push({
            x: faceX,
            y: stuck.y,
            vx: -stuck.dir * (20 + Math.random() * 60),
            vy: -20 - Math.random() * 50,
            radius: 1.4 + Math.random() * 1.4,
            alpha: 1,
            color: i % 2 === 0 ? 0xc79a6b : 0x8a5a32,
          });
        }
      }
    } else if (kind === 'arrow-snap') {
      if (this.arrowSoundTick.snap !== this.sim.tick) {
        this.arrowSoundTick.snap = this.sim.tick;
        soundManager.playArrowSnap();
      }
      this.spawnSnappedArrow(Number(a), Number(b));
    } else if (kind === 'clone-shot') {
      const hit = cloneAt(a);
      if (!hit) return;
      const cx = hit.ghost.x + ACTOR_WIDTH / 2;
      const cy = hit.ghost.y + ACTOR_HEIGHT / 2;
      soundManager.playCloneShot();
      burst(
        cx,
        cy,
        22,
        [cloneColor(hit.i, relaySlot), 0xffffff, 0xffe9b0],
        170
      );
      // A pendulum blade cuts rather than shoots: no snapped arrow.
      const blade = b?.startsWith('pendulum-') ?? false;
      // Caught in a clock-bomb blast (`fire.ts`): no arrow either.
      const blast = b?.startsWith('blast-') ?? false;
      if (!blade && !blast) this.spawnSnappedArrow(cx, cy);
      this.floatWorldLabel(
        blade ? 'CUT!' : blast ? 'BLASTED!' : 'SHOT!',
        cx,
        hit.ghost.y - 8,
        0xffd166
      );
      this.markCloneFate(hit.i, 'shot');
    } else if (kind === 'rope-cut') {
      const db = (this.sim.level.drawbridges ?? []).find((d) => d.id === a);
      soundManager.playRopeSnap();
      if (db) {
        const topY = db.y + DRAWBRIDGE_THICKNESS / 2 - db.length;
        const lowY = Math.min(topY, db.anchor.y);
        const highY = Math.max(topY, db.anchor.y);
        const ropeX = (y: number): number =>
          highY === lowY
            ? db.hingeX
            : db.hingeX +
              ((y - topY) * (db.anchor.x - db.hingeX)) / (db.anchor.y - topY);
        const arrow = this.sim.arrows.find(
          (ar) => ar.y >= lowY && ar.y <= highY
        );
        const cutY = arrow ? arrow.y : (lowY + highY) / 2;
        burst(ropeX(cutY), cutY, 12, [0xc9a063, 0x7a5a2c, 0xffe9b0], 110);
      }
    } else if (kind === 'drawbridge-down') {
      const db = (this.sim.level.drawbridges ?? []).find((d) => d.id === a);
      soundManager.playDrawbridgeSlam();
      this.cameras.main.shake(160, 0.004);
      if (db) {
        const left = db.side < 0 ? db.hingeX - db.length : db.hingeX;
        for (let i = 0; i < 26; i += 1) {
          this.particles.push({
            x: left + Math.random() * db.length,
            y: db.y + DRAWBRIDGE_THICKNESS,
            vx: (Math.random() - 0.5) * 90,
            vy: -10 - Math.random() * 50,
            radius: 2 + Math.random() * 3,
            alpha: 0.9,
            color: i % 3 === 0 ? 0x8a6a4c : 0xb9a58c,
          });
        }
      }
    }
  }

  /** Records a clone's death once (HUD slot + sprite). */
  private markCloneFate(idx: number, fate: CloneFate): void {
    if (this.shownFates[idx] === fate) return;
    this.shownFates[idx] = fate;
    sharedGameUiInstance?.markCloneFate(idx, fate);
  }

  /** A corrupted clone's HUD slot wears its strain's rim until purified. */
  private markCloneStrain(ev: string): void {
    const [kind, idx, strain] = ev.split(':');
    if (kind === 'clone-fractured') {
      sharedGameUiInstance?.markCloneStrain(Number(idx), strain ?? '');
    } else if (kind === 'clone-hijacked') {
      // Stage 80: the Echo Thief's puppet (violet).
      sharedGameUiInstance?.markCloneStrain(Number(idx), 'hijack');
    } else if (kind === 'clone-purified') {
      sharedGameUiInstance?.markCloneStrain(Number(idx), '');
    }
  }

  /** A short tag that pops up in the world and floats away. */
  /** How long each sentinel's current nap started at (for its ring). */
  private sleepTotals = new Map<string, number>();

  /** A draining ring and drifting Zs over a sleeping sentinel or hound. */
  private drawSleepRing(
    fx: Phaser.GameObjects.Graphics,
    sen: SimulationState['sentinels'][number],
    cx: number,
    cy: number
  ): void {
    const prev = this.sleepTotals.get(sen.id) ?? 0;
    if (sen.stunTicks > prev) this.sleepTotals.set(sen.id, sen.stunTicks);
    const total = Math.max(
      1,
      this.sleepTotals.get(sen.id) ?? SENTINEL_STUN_TICKS
    );
    const frac = sen.stunTicks / total;
    if (sen.stunTicks <= 1) this.sleepTotals.delete(sen.id);
    fx.lineStyle(3, 0x9fd8ff, 0.9);
    fx.beginPath();
    fx.arc(
      cx,
      cy,
      sen.radius + 10,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * frac,
      false
    );
    fx.strokePath();
    for (let z = 0; z < 3; z += 1) {
      const t = (((this.sim.tick / 50 + z / 3) % 1) + 1) % 1;
      const zx = cx + 14 + t * 18 + z * 2;
      const zy = cy - 30 - t * 34;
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
    // Clear of crusher faces (daily 69's stone step under the press): a tag
    // that would sit on or rise into a row of faces waits just under it.
    let rise = 30;
    const lw = label.width * k;
    const lh = label.height * k;
    for (const def of this.sim.level.crushers ?? []) {
      const b = crusherHeadBox(def, this.sim);
      if (x + lw / 2 < b.x || x - lw / 2 > b.x + b.w) continue;
      if (label.y <= b.y || label.y - lh - rise >= b.y + b.h) continue;
      label.y = Math.max(label.y, b.y + b.h + lh + 2);
      rise = 0;
    }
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
      y: label.y - rise,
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
    const isRelay = ghostIdx === gameController.lockedSlotIndex();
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

    // One echo landing on two plates side by side (daily 33) gets one tag:
    // a second over a live one would only stack on it.
    const tag = isRelay ? this.lockedSlotTag() : 'CLONE!';
    const shown = this.assistLabels.some(
      (l) =>
        l.text === tag &&
        l.alpha > 0.3 &&
        Math.abs(l.x - x) < l.displayWidth + 8 &&
        Math.abs(l.y - (y - 44)) < 40
    );
    if (!shown) {
      const label = this.add
        .text(x, y - 44, tag, {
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
    }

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
   * Sizes the canvas to the screen and frames the chamber (`framing.ts`):
   * its floor on the bottom edge and everything you play with clear of the
   * HUD and touch buttons, scrolling across anything wider or taller than
   * the screen. The editor frames its whole grid below its toolbars.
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

    const level = this.sim?.level ?? gameController.currentLevel;
    const segment = this.sim?.segment ?? 0;
    const editing = gameController.mode === 'edit';
    const frame: LevelFrame = editing
      ? { left: 0, right: WORLD_WIDTH, bottom: EDITOR_ROWS * EDITOR_CELL }
      : levelFrame(level, segment);
    this.frame = frame;
    const frameWidth = frame.right - frame.left;
    let cssPerWorld: number;
    let minCenterY: number;
    let maxCenterY: number;
    if (editing) {
      cssPerWorld = Math.min(
        layout.stageWidth / frameWidth,
        Math.max(1, layout.stageHeight - layout.safeTop) / frame.bottom
      );
      minCenterY = maxCenterY =
        frame.bottom - layout.stageHeight / cssPerWorld / 2;
    } else {
      const framing = frameChamber(
        {
          width: layout.stageWidth,
          height: layout.stageHeight,
          safeTop: layout.safeTop,
          safeBottom: layout.safeBottom,
          fillWidth: layout.controls === 'touch',
        },
        frame,
        levelContentTop(level, segment),
        levelContentBottom(level, segment)
      );
      cssPerWorld = framing.scale;
      minCenterY = framing.minCenterY;
      maxCenterY = framing.maxCenterY;
    }
    const zoom = cssPerWorld * scale;
    this.baseZoom = zoom;
    this.camZoomOut = 1;
    cam.setZoom(zoom);
    this.hudWorld = layout.safeTop / cssPerWorld;

    const viewWidth = width / zoom;
    const viewHeight = height / zoom;
    // Where the view's bottom rests when the chamber doesn't scroll
    // vertically (it stays put as the camera widens for an action).
    this.restBottomY = maxCenterY + viewHeight / 2;
    this.camCenterY = maxCenterY;
    if (maxCenterY - minCenterY > 1) {
      this.vScroll = { minY: minCenterY, maxY: maxCenterY };
      if (this.sim) {
        this.camGroundY = this.sim.player.y + ACTOR_HEIGHT / 2;
        this.camCenterY = this.verticalRestY();
      }
    } else {
      this.vScroll = null;
    }
    if (!editing && viewWidth < frameWidth - 1) {
      const minCenter = frame.left + viewWidth / 2;
      const maxCenter = frame.right - viewWidth / 2;
      this.scroll = { viewWidth, minCenter, maxCenter };
      this.camCenterX = Phaser.Math.Clamp(
        this.camCenterX,
        minCenter,
        maxCenter
      );
    } else {
      this.scroll = null;
      this.actionFocus = [];
      this.camCenterX = (frame.left + frame.right) / 2;
    }
    this.placeCamera();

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
    // The Last Echo's core shatters before the ending plates.
    if (this.lastEchoStage) return 2000;
    if (
      this.bossStage ||
      this.copycatStage ||
      this.wraithStage ||
      this.orreryStage ||
      this.stoneheartStage ||
      this.shacklejawStage ||
      this.gaolerStage ||
      this.magnetPriorStage ||
      this.leechStage ||
      this.hollowTwinStage ||
      this.bishopStage ||
      this.thiefStage ||
      this.abbotStage ||
      this.collectorStage ||
      this.bellringerStage ||
      this.shepherdStage ||
      this.jestersStage ||
      this.choirStage ||
      this.duchessStage ||
      this.quickhandStage ||
      this.sovereignStage ||
      this.seerStage ||
      this.matronStage ||
      this.repriseStage
    ) {
      return 1700;
    }
    return performance.now() - this.lastAssistAtMs < 1200 ? 1100 : 450;
  }

  /** Boss chambers open with a title card; the run waits until it clears. */
  private maybeShowBossIntro(): void {
    const boss = this.sim.level.boss;
    if (!boss) {
      this.maybeShowSegmentCard();
      return;
    }
    if (gameController.isWatchingReplay || gameController.mode !== 'play') {
      this.bossStage?.cancelEntrance();
      this.copycatStage?.cancelEntrance();
      this.wraithStage?.cancelEntrance();
      this.orreryStage?.cancelEntrance();
      this.stoneheartStage?.cancelEntrance();
      this.shacklejawStage?.cancelEntrance();
      this.gaolerStage?.cancelEntrance();
      this.magnetPriorStage?.cancelEntrance();
      this.leechStage?.cancelEntrance();
      this.hollowTwinStage?.cancelEntrance();
      this.bishopStage?.cancelEntrance();
      this.thiefStage?.cancelEntrance();
      this.abbotStage?.cancelEntrance();
      this.collectorStage?.cancelEntrance();
      this.bellringerStage?.cancelEntrance();
      this.shepherdStage?.cancelEntrance();
      this.jestersStage?.cancelEntrance();
      this.choirStage?.cancelEntrance();
      this.duchessStage?.cancelEntrance();
      this.quickhandStage?.cancelEntrance();
      this.sovereignStage?.cancelEntrance();
      this.repriseStage?.cancelEntrance();
      this.seerStage?.cancelEntrance();
      this.matronStage?.cancelEntrance();
      return;
    }
    if (
      this.bossIntroShownFor === this.introKey() ||
      gameController.pausedForModal
    ) {
      return;
    }
    this.bossIntroShownFor = this.introKey();
    // The boss performs its entrance (emerge → rise → roar → taunt) while
    // the title card is up; the run starts once it has finished.
    this.bossIntroUntil = performance.now() + 2300;
    this.startBossShot();
    this.bossStage?.playEntrance();
    if (this.sim.level.lastEcho) {
      // Each phase opens with its own card.
      const seg = this.sim.segment;
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of 3`,
        title: seg === 0 ? boss.boss.name : (LAST_ECHO_PHASE_NAMES[seg] ?? ''),
        epithet: seg === 0 ? (LAST_ECHO_PHASE_NAMES[0] ?? '') : boss.boss.name,
        power: LAST_ECHO_PHASE_RULES[seg] ?? boss.boss.powerText,
      });
      return;
    }
    if (this.sim.level.copycatDuel) {
      // Daily 43: one fight on the copy thread.
      this.copycatStage?.playEntrance();
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: 'Warden Rehearsal',
        title: boss.boss.name,
        epithet: 'The Copy Thread',
        power: COPY_DUEL_RULE,
      });
      return;
    }
    if (this.sim.level.copycat) {
      // Stage 8: it climbs out of its cog; each phase has its own card.
      this.copycatStage?.playEntrance();
      const seg = this.sim.segment;
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of 3`,
        title: seg === 0 ? boss.boss.name : (COPYCAT_PHASE_NAMES[seg] ?? ''),
        epithet: seg === 0 ? (COPYCAT_PHASE_NAMES[0] ?? '') : boss.boss.name,
        power: COPYCAT_PHASE_RULES[seg] ?? boss.boss.powerText,
      });
      return;
    }
    const wraith = this.sim.level.wraith;
    if (wraith) {
      // Stage 30: its ribbons gather; each phase has its own card.
      this.wraithStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${wraith.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: wraith[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const stoneheart = this.sim.level.stoneheart;
    if (stoneheart) {
      // Stage 36: it breaks out of its stone block; each phase has a card.
      this.stoneheartStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${stoneheart.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: stoneheart[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const shacklejaw = this.sim.level.shacklejaw;
    if (shacklejaw) {
      // Stage 41: it lifts its head and howls; each phase has a card.
      this.shacklejawStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${shacklejaw.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: shacklejaw[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const gaoler = this.sim.level.gaoler;
    if (gaoler) {
      // Stage 44: he rises from the casting pit; each phase has a card.
      this.gaolerStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 47's one-phase rehearsal has no phase count.
        kicker:
          gaoler.length > 1
            ? `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${gaoler.length}`
            : 'Warden Rehearsal',
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: gaoler[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const magnet = this.sim.level.magnetPrior;
    if (magnet) {
      // Stage 51: he rises in his vigil; each phase has a card.
      this.magnetPriorStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${magnet.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: magnet[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const leech = this.sim.level.leech;
    if (leech) {
      // Stage 58: it crawls onto the Hourglass; each phase has a card.
      this.leechStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${leech.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: leech[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const twin = this.sim.level.hollowTwin;
    if (twin) {
      // Stage 62: it climbs out of the static well; each phase has a card.
      this.hollowTwinStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${twin.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: twin[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const bishop = this.sim.level.bishop;
    if (bishop) {
      // Stage 66: he drops from the vault (or rises); each phase has a card.
      this.bishopStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${bishop.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: bishop[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const thief = this.sim.level.echoThief;
    if (thief) {
      // Stage 80: he steps out of the smoke; each phase has a card.
      this.thiefStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 78: the Heist is a rehearsal.
        kicker: `${thief[seg]?.heist ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${thief.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: thief[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const abbot = this.sim.level.abbot;
    if (abbot) {
      // Stage 88: he rises out of his basin; each phase has a card.
      this.abbotStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 79: the staff plants are a rehearsal.
        kicker: `${abbot[seg]?.plants ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${abbot.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: abbot[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const collector = this.sim.level.collector;
    if (collector) {
      // Stage 95: he wades up out of the channel; each phase has a card.
      this.collectorStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${collector.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: collector[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const bellringer = this.sim.level.bellringer;
    if (bellringer) {
      // Stage 102: he climbs out of a violet portal; each phase has a card.
      this.bellringerStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 80: the peal board marks the rehearsal.
        kicker: `${bellringer[seg]?.pealBoard ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${bellringer.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: bellringer[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const shepherd = this.sim.level.shepherd;
    if (shepherd) {
      // Stage 110: he rises behind his lantern; each phase has a card.
      this.shepherdStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 81: the bind rings mark the rehearsal.
        kicker: `${shepherd[seg]?.bindRings ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${shepherd.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: shepherd[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const jesters = this.sim.level.jesters;
    if (jesters) {
      // Stage 114: they cartwheel onto their marks; each phase has a card.
      this.jestersStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 82: the shuffle is a rehearsal.
        kicker: `${jesters[seg]?.act === 'shuffle' ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${jesters.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: jesters[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const choir = this.sim.level.choir;
    if (choir) {
      // Stage 118: the masks wake one by one; each verse has a card.
      this.choirStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Verse ${['I', 'II', 'III'][seg] ?? seg + 1} of ${choir.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: choir[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const duchess = this.sim.level.duchess;
    if (duchess) {
      // Stage 126: she glides in, cyan then solid; each phase has a card.
      this.duchessStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${duchess.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: duchess[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const reprise = this.sim.level.reprise;
    if (reprise) {
      // Stage 146: the memories step out of their frames; each phase a card.
      this.repriseStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III', 'IV'][seg] ?? seg + 1} of ${reprise.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: reprise[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const quickhand = this.sim.level.quickhand;
    if (quickhand) {
      // Stage 134: he unfolds four arms; each phase has a card.
      this.quickhandStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 83: the Regent's Hands are a rehearsal.
        kicker: `${quickhand[seg]?.hands ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${quickhand.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: quickhand[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const sovereign = this.sim.level.sovereign;
    if (sovereign) {
      // Stage 149: he rises from his rune circle; each hour has a card.
      this.sovereignStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      const hours = sovereign.phases.length;
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 89: the remix is a rehearsal, in phases.
        kicker: sovereign.phases[seg]?.remix
          ? `Warden Rehearsal · Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${hours}`
          : `Hour ${['I', 'II', 'III', 'IV'][seg] ?? seg + 1} of ${hours}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: sovereign.phases[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const seer = this.sim.level.seer;
    if (seer) {
      // Stage 142: she rises out of a black pool; each phase has a card.
      this.seerStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 84: the two eyes are a rehearsal.
        kicker: `${seer[seg]?.eyes ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${seer.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: seer[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const matron = this.sim.level.matron;
    if (matron) {
      // Stage 73: she rises out of her dais inlay; each phase has a card.
      this.matronStage?.playEntrance();
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 69: the Ball is a rehearsal.
        kicker: `${matron[seg]?.ball ? 'Warden Rehearsal · ' : ''}Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${matron.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: matron[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const orrery = this.sim.level.orrery;
    if (orrery) {
      // Stage 23: it wakes on its perch; each phase has its own card.
      this.orreryStage?.playEntrance();
      const seg = this.sim.segment;
      const name = orrery[seg]?.name ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        kicker: `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${orrery.length}`,
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name : boss.boss.name,
        power: orrery[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    const lagwarden = this.sim.level.lagwarden;
    if (lagwarden) {
      // Stage 16: each phase has its own card (its name and rule).
      const seg = this.sim.segment;
      const name = this.sim.level.segments?.[seg]?.title ?? '';
      sharedGameUiInstance?.showBossIntro(boss.boss, {
        // Daily 44: a one-phase rehearsal has no phase count.
        kicker:
          lagwarden.length > 1
            ? `Phase ${['I', 'II', 'III'][seg] ?? seg + 1} of ${lagwarden.length}`
            : 'Warden Rehearsal',
        title: seg === 0 ? boss.boss.name : name,
        epithet: seg === 0 ? name || boss.boss.epithet : boss.boss.name,
        power: lagwarden[seg]?.rule ?? boss.boss.powerText,
      });
      return;
    }
    sharedGameUiInstance?.showBossIntro(boss.boss);
  }

  /**
   * The boss's entrance plays on camera: when it stands off screen (or
   * under the HUD or the title card), the camera glides to it, holds while
   * it rises, and is back on the runner by the time the run starts.
   */
  private startBossShot(): void {
    this.bossShot = null;
    const boss = this.sim.level.boss;
    if (!boss) return;
    const band = levelBand(this.sim.level, this.sim.segment);
    if (band && (boss.y <= band.top || boss.y > band.bottom)) return;
    const v = this.viewRect;
    const half = Math.min(boss.height * 0.35, v.width * 0.3);
    const inView =
      boss.x - half >= v.x &&
      boss.x + half <= v.x + v.width &&
      boss.y - boss.height >= v.y + this.hudWorld &&
      boss.y <= v.y + v.height * BOSS_SHOT_CARD_TOP;
    if (inView) return;
    const now = performance.now();
    this.bossShot = {
      at: { x: boss.x, y: boss.y - boss.height / 2 },
      start: now,
      until: this.bossIntroUntil,
    };
  }

  /** Steps the boss shot (see `startBossShot`). True while it runs. */
  private updateBossShot(): boolean {
    const shot = this.bossShot;
    if (!shot) return false;
    const now = performance.now();
    if (now >= shot.until || this.sim.tick > 0) {
      this.bossShot = null;
      return false;
    }
    const cam = this.cameras.main;
    const viewHeight = cam.height / cam.zoom;
    // The boss a little above the middle, clear of the title card below.
    const on = this.clampedCenter({
      x: shot.at.x,
      y: shot.at.y + viewHeight * (0.5 - BOSS_SHOT_EYE_LINE),
    });
    const rest = this.runnerRestCenter();
    const total = (shot.until - shot.start) / 1000;
    const glide = Math.min(BOSS_SHOT_GLIDE_SEC, total / 3);
    const t = (now - shot.start) / 1000;
    const ease = (u: number): number =>
      u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const k =
      t < glide
        ? ease(t / glide)
        : t < total - glide
          ? 1
          : 1 - ease((t - (total - glide)) / glide);
    this.camCenterX = rest.x + (on.x - rest.x) * k;
    this.camCenterY = rest.y + (on.y - rest.y) * k;
    this.placeCamera();
    return true;
  }

  /**
   * Stage 150: keep what the boss is about to do on camera (the Grasp's
   * target, the clone the Undertow is coming for, the open hourglass).
   */
  private focusLastEchoAction(ev: string): void {
    const le = this.sim.lastEcho;
    if (!le) return;
    const [kind, a, b] = ev.split(':');
    const tick = this.sim.tick;
    if (kind === 'grasp-telegraph') {
      const x = Number(b);
      this.actionFocus.push({
        minX: x - 70,
        maxX: x + 70,
        untilTick: tick + 75,
      });
    } else if (kind === 'undertow-telegraph') {
      const ghost = this.sim.ghosts[Number(a)];
      if (ghost) {
        this.actionFocus.push({
          minX: ghost.x - 50,
          maxX: ghost.x + ACTOR_WIDTH + 50,
          untilTick: tick + 70,
        });
      }
    } else if (kind === 'hourglass-open') {
      this.actionFocus.push({
        minX: 900,
        maxX: 1020,
        untilTick: Math.min(le.hourglassOpenUntil, tick + 150),
      });
    }
  }

  /** Stage 150, phase 3: the kneeling core stays on camera with the runner. */
  private keepLastEchoCoreInView(): void {
    if (!this.sim.level.lastEcho || this.sim.segment < 2) return;
    this.actionFocus = this.actionFocus.filter((f) => f.minX !== CORE.x - 130);
    this.actionFocus.push({
      minX: CORE.x - 130,
      maxX: CORE.x + 130,
      untilTick: this.sim.tick + 1,
    });
  }

  /** Beacon stages open each segment with a short title card. */
  private maybeShowSegmentCard(): void {
    const level = this.sim.level;
    const segs = level.segments;
    if (!segs) {
      this.bossIntroShownFor = null;
      return;
    }
    if (
      gameController.isWatchingReplay ||
      gameController.mode !== 'play' ||
      gameController.pausedForModal ||
      this.bossIntroShownFor === this.introKey()
    ) {
      return;
    }
    this.bossIntroShownFor = this.introKey();
    const seg = this.sim.segment;
    this.bossIntroUntil = performance.now() + 1900;
    // Daily 88: a sky that persists across beacons: when does it turn?
    const sky = level.eclipse?.persistAcrossBeacons
      ? eclipseCycle(level, skyTick(this.sim))
      : null;
    const skyLine = sky
      ? ` ${sky.dark ? 'Dawn' : 'Night'} in ${(sky.ticksToChange / 60).toFixed(1)} s.`
      : '';
    sharedGameUiInstance?.showTitleCard(
      {
        kicker:
          seg === segs.length - 1
            ? 'Last stretch'
            : `Segment ${seg + 1} of ${segs.length}`,
        title: segs[seg]?.title ?? level.title,
        epithet: level.title,
        power: (level.hints[seg] ?? level.subtitle) + skyLine,
      },
      undefined,
      'segment'
    );
  }

  /** Takes down the title card (`GameUI.showTitleCard`) if one is up. */
  private dropTitleCard(): void {
    sharedGameUiInstance?.hideTitleCard();
  }

  /** Which title card has been shown: per chamber, and per phase of stage 150. */
  private introKey(): string {
    const level = this.sim.level;
    return level.segments ? `${level.id}#${this.sim.segment}` : level.id;
  }

  /**
   * Stage 150: four seals broken ends a phase. Hold on the moment, then
   * lock the phase in and start the next one (its own band, fresh slots).
   */
  private handlePhaseCleared(): void {
    const sim = this.sim;
    soundManager.playPortalUnlock();
    this.bossStage?.sealBroken('', sim.level);
    this.lastEchoStage?.phaseBroken();
    this.copycatStage?.phaseBroken();
    this.lagwardenStage?.phaseBroken();
    this.orreryStage?.phaseBroken();
    this.stoneheartStage?.phaseBroken();
    this.shacklejawStage?.phaseBroken();
    this.gaolerStage?.phaseBroken();
    this.magnetPriorStage?.phaseBroken();
    this.leechStage?.phaseBroken();
    this.hollowTwinStage?.phaseBroken();
    this.bishopStage?.phaseBroken();
    this.thiefStage?.phaseBroken();
    this.abbotStage?.phaseBroken();
    this.collectorStage?.phaseBroken();
    this.bellringerStage?.phaseBroken();
    this.shepherdStage?.phaseBroken();
    this.jestersStage?.phaseBroken();
    this.choirStage?.phaseBroken();
    this.duchessStage?.phaseBroken();
    this.quickhandStage?.phaseBroken();
    this.sovereignStage?.phaseBroken();
    this.repriseStage?.phaseBroken();
    this.seerStage?.phaseBroken();
    this.matronStage?.phaseBroken();
    this.floatWorldLabel(
      sim.level.lastEcho ||
        sim.level.copycat ||
        sim.level.lagwarden ||
        sim.level.orrery ||
        sim.level.stoneheart ||
        sim.level.shacklejaw ||
        sim.level.gaoler ||
        sim.level.magnetPrior ||
        sim.level.leech ||
        sim.level.hollowTwin ||
        sim.level.bishop ||
        sim.level.echoThief ||
        sim.level.abbot ||
        sim.level.collector ||
        sim.level.bellringer ||
        sim.level.shepherd ||
        sim.level.jesters ||
        sim.level.choir ||
        sim.level.duchess ||
        sim.level.quickhand ||
        sim.level.sovereign ||
        sim.level.seer ||
        sim.level.matron ||
        sim.level.reprise
        ? 'Phase broken'
        : 'Beacon lit',
      sim.player.x + ACTOR_WIDTH / 2,
      sim.player.y - 20,
      0xffd166
    );
    this.time.delayedCall(1600, () => {
      if (this.sim === sim && !gameController.isWatchingReplay) {
        gameController.commitSegment(sim);
      }
    });
  }

  /** The assist tag over the locked slot's clone. */
  private lockedSlotTag(): string {
    return gameController.currentLevel.memoryEcho ? 'MEMORY!' : 'RELAY!';
  }

  private ghostVariant(idx: number, relaySlot: number): CharacterVariant {
    const skinId = gameController.profile.selectedSkin;
    if (idx === relaySlot) return skinId;
    return ghostVariantForSkin(skinId, idx % 2 === 0 ? 'cyan' : 'purple');
  }

  private ghostFallbackKey(
    variant: CharacterVariant,
    frame: CharacterFrame
  ): string {
    if (variant.endsWith('-ghost-cyan')) return `char-ghost-cyan-${frame}`;
    if (variant.endsWith('-ghost-purple')) return `char-ghost-purple-${frame}`;
    return `char-hooded-runner-${frame}`;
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
    if (this.markerLabel.text !== target.label) {
      this.markerLabel.setText(target.label);
    }
    this.markerLabel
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
      kind: EditorObjectKind,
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
    if (spec.key) flagIfInvalid('key', spec.key);
    for (const sw of spec.switches) flagIfInvalid('switch', sw);
    for (const ls of spec.lasers) flagIfInvalid('laser', ls);
    for (const sp of spec.spikes ?? []) flagIfInvalid('spike', sp);
    for (const cr of spec.crates ?? []) flagIfInvalid('crate', cr);
    for (const spr of spec.springs ?? []) flagIfInvalid('spring', spr);

    // Hover cursor, red when the current tool can't go there
    const hover = this.hoverCell;
    if (hover) {
      const tool = gameController.editorTool;
      const objectTool: EditorObjectKind | null =
        tool === 'stone' || tool === 'ledge' || tool === 'erase' ? null : tool;
      const blocked =
        objectTool !== null &&
        describePlacementProblem(spec, objectTool, {
          ...hover,
          color: gameController.editorColor,
        }) !== null;
      const color = blocked
        ? 0xff2a55
        : tool === 'erase'
          ? 0xff85b3
          : objectTool === 'switch' || objectTool === 'laser'
            ? switchColorHex(gameController.editorColor)
            : objectTool === 'key'
              ? 0xffd166
              : objectTool === 'spike'
                ? 0xff5c8a
                : objectTool === 'spring'
                  ? 0x72efdd
                  : objectTool === 'crate'
                    ? 0xf4a261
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
