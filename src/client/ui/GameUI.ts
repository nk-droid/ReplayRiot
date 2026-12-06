import {
  context,
  exitExpandedMode,
  getWebViewMode,
  navigateTo,
  showToast,
} from '@devvit/web/client';
import type { GhostRun, RelicId, SegmentRun, SkinId } from '../../shared/api';
import { RELIC_IDS, RELIC_META, SKIN_META } from '../../shared/collection';
import { dailyUsesRelay } from '../../shared/daily';
import { formatDailyDate } from '../../shared/dates';
import {
  CUSTOM_LEVEL_PREFIX,
  EDITOR_COLORS,
  EDITOR_THEMES,
  EDITOR_TITLE_MAX,
  type EditorColor,
} from '../../shared/editor';
import { bossPhaseAt, type BossDef } from '../../shared/bosses';
import { EclipseDial } from '../scenes/EclipseRenderer';
import {
  coreBreathing,
  GRASP,
  hourglassOpen,
  LAST_ECHO_PHASE_NAMES,
  LAST_ECHO_PHASE_SEALS,
  nextUndertowStrain,
  ticksToCoreBreath,
  ticksToScarfLash,
  UNDERTOW,
  type LastEchoState,
} from '../../shared/lastEcho';
import {
  COPY_DUEL,
  COPYCAT_PHASE_NAMES,
  COPYCAT_TOTAL_SEALS,
  copycatSealsBefore,
  duelFaceOpen,
  duelTicksLeft,
  ticksToAfterimage,
  type CopycatState,
} from '../../shared/copycat';
import {
  lagwardenSealCount,
  lagwardenSealsIntact,
} from '../../shared/lagwarden';
import {
  wraithBar,
  wraithSealCount,
  wraithSealsIntact,
} from '../../shared/wraith';
import {
  orreryBar,
  orrerySealCount,
  orrerySealsIntact,
} from '../../shared/orrery';
import {
  stoneheartBar,
  stoneheartSealCount,
  stoneheartSealsIntact,
} from '../../shared/stoneheart';
import {
  shacklejawBar,
  shacklejawSealCount,
  shacklejawSealsIntact,
} from '../../shared/shacklejaw';
import {
  gaolerBar,
  gaolerSealCount,
  gaolerSealsIntact,
} from '../../shared/gaoler';
import {
  magnetPriorBar,
  magnetPriorSealCount,
  magnetPriorSealsIntact,
} from '../../shared/magnetPrior';
import {
  leechBar,
  leechSandLeft,
  leechSealCount,
  leechSealsIntact,
} from '../../shared/hourglassLeech';
import {
  twinBar,
  twinSealCount,
  twinSealsIntact,
} from '../../shared/hollowTwin';
import {
  bishopBar,
  bishopSealCount,
  bishopSealsIntact,
} from '../../shared/graveboundBishop';
import {
  thiefBar,
  thiefSealCount,
  thiefSealsIntact,
} from '../../shared/echoThief';
import {
  abbotBar,
  abbotSealCount,
  abbotSealsIntact,
} from '../../shared/slowtideAbbot';
// Daily 79: the lag readout on slowed echoes' slots.
import { echoSlowed, slowLag } from '../../shared/slowField';
import {
  collectorBar,
  collectorSealCount,
  collectorSealsIntact,
} from '../../shared/leadenCollector';
import {
  bellringerBar,
  bellringerSealCount,
  bellringerSealsIntact,
} from '../../shared/bellringer';
import {
  shepherdBar,
  shepherdSealCount,
  shepherdSealsIntact,
} from '../../shared/lanternShepherd';
import {
  jestersBar,
  jestersSealCount,
  jestersSealsIntact,
} from '../../shared/jesters';
import {
  CHOIR_GLYPH_ICON,
  choirBar,
  choirSealCount,
  choirSealsIntact,
  choirStaff,
} from '../../shared/stutterChoir';
import {
  duchessBar,
  duchessChip,
  duchessSealCount,
  duchessSealsIntact,
} from '../../shared/phaseDuchess';
import {
  quickhandBar,
  quickhandSealCount,
  quickhandSealsIntact,
} from '../../shared/quickhandRegent';
import {
  sovereignBar,
  sovereignSealCount,
  sovereignSealsIntact,
} from '../../shared/sovereign';
import {
  repriseBar,
  repriseSealCount,
  repriseSealsIntact,
} from '../../shared/wardensReprise';
import {
  seerBar,
  seerSealCount,
  seerSealsIntact,
} from '../../shared/paradoxSeer';
import {
  matronBar,
  matronSealCount,
  matronSealsIntact,
} from '../../shared/mirrorMatron';
import {
  DAILY_LEVELS,
  LEVELS,
  type LevelDef,
  type MechanicId,
  type QuiverDef,
} from '../../shared/levels';
import { lessonFrame, type WorldBox } from './lessonSpots';
import { regionGoldCount, vaultOpenFor } from '../../shared/campaign';
import {
  lockedSlotCount,
  switchWeight,
  ticksToMs,
  withLockedSlots,
  type CloneFate,
  type SimulationState,
} from '../../shared/simulation';
import {
  CHAIN_REFORGE_TICKS,
  chainOwner,
  heldChain,
  recallProgress,
} from '../../shared/chain';
import { paidOut } from '../../shared/bind';
import { nextArrowKind } from '../../shared/anchorArrow';
import { quiverCap } from '../../shared/quiverCap';
import { keyPartsNeeded, keyPartsTaken } from '../../shared/keyParts';
import {
  playerSwitchId,
  TUTORIAL_COPY,
  TUTORIAL_LEVEL_ID,
} from '../../shared/tutorial';
import { getStageLayout, onStageLayout, requestStageLayout } from '../layout';
import {
  bossPreviewDataUrls,
  ensureBossPreviewUrl,
  ensureRelicPreviewDataUrls,
  ensureSkinPreviewDataUrls,
  relicPreviewDataUrls,
  skinPreviewDataUrls,
} from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';
import {
  gameController,
  type AttemptSummary,
  type EditorTool,
  type VerifiedSolution,
  type VictorySummary,
} from '../state/GameController';

const warmedCarouselBgUrls = new Set<string>();
const inflightCarouselBgImgs = new Set<HTMLImageElement>();

const warmBgUrl = (url: string): void => {
  if (warmedCarouselBgUrls.has(url)) return;
  warmedCarouselBgUrls.add(url);
  const img = new Image();
  img.decoding = 'async';
  inflightCarouselBgImgs.add(img);
  const done = (): void => {
    inflightCarouselBgImgs.delete(img);
  };
  img.onload = done;
  img.onerror = done;
  img.src = url;
};

const SVG_ICONS = {
  play: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9-5.5-9-5.5z"/></svg>`,
  rewind: `<svg class="rr-svg-icon" viewBox="0 0 18 16" fill="currentColor" aria-hidden="true"><path d="M8.5 3L1.5 8l7 5V3zm8 0L9.5 8l7 5V3z"/></svg>`,
  fastForward: `<svg class="rr-svg-icon" viewBox="0 0 18 16" fill="currentColor" aria-hidden="true"><path d="M1.5 3l7 5-7 5V3zm8 0l7 5-7 5V3z"/></svg>`,
  reset: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3.5v4h4"/><path d="M3.05 10a5.5 5.5 0 1 0 .9-5.5L2.5 7.5"/></svg>`,
  atlas: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="1.5 3.5 5.5 1.5 10.5 3.5 14.5 1.5 14.5 12.5 10.5 14.5 5.5 12.5 1.5 14.5 1.5 3.5"/><line x1="5.5" y1="1.5" x2="5.5" y2="12.5"/><line x1="10.5" y1="3.5" x2="10.5" y2="14.5"/></svg>`,
  trophy: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 2h7v4a3.5 3.5 0 0 1-7 0V2z"/><path d="M4.5 3.5H2.5v1.5a2 2 0 0 0 2 2"/><path d="M11.5 3.5h2v1.5a2 2 0 0 1-2 2"/><line x1="8" y1="9.5" x2="8" y2="13"/><line x1="5" y1="13.5" x2="11" y2="13.5"/></svg>`,
  collection: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5l5.5 3.2v6.6L8 14.5 2.5 11.3V4.7L8 1.5z"/><polyline points="2.7 4.8 8 8 13.3 4.8"/><line x1="8" y1="14.5" x2="8" y2="8"/></svg>`,
  help: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 5.8a2 2 0 1 1 2.9 1.8c-.7.4-1.1.9-1.1 1.7"/><circle cx="8" cy="12.2" r="0.6" fill="currentColor"/></svg>`,
  volumeOn: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="8 2.5 4.2 5.5 1.8 5.5 1.8 10.5 4.2 10.5 8 13.5 8 2.5"/><path d="M11 5.5a3.5 3.5 0 0 1 0 5"/><path d="M13 3.5a6.3 6.3 0 0 1 0 9"/></svg>`,
  volumeOff: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="8 2.5 4.2 5.5 1.8 5.5 1.8 10.5 4.2 10.5 8 13.5 8 2.5"/><line x1="14" y1="5.5" x2="10" y2="10.5"/><line x1="10" y1="5.5" x2="14" y2="10.5"/></svg>`,
  settings: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.3"/><path d="M13.4 9.6a1.2 1.2 0 0 0 .2 1.3l.1.1a1.4 1.4 0 1 1-2 2l-.1-.1a1.2 1.2 0 0 0-1.3-.2 1.2 1.2 0 0 0-.7 1.1V14a1.4 1.4 0 1 1-2.8 0v-.1a1.2 1.2 0 0 0-.8-1.1 1.2 1.2 0 0 0-1.3.2l-.1.1a1.4 1.4 0 1 1-2-2l.1-.1a1.2 1.2 0 0 0 .2-1.3 1.2 1.2 0 0 0-1.1-.7H2a1.4 1.4 0 1 1 0-2.8h.1a1.2 1.2 0 0 0 1.1-.8 1.2 1.2 0 0 0-.2-1.3l-.1-.1a1.4 1.4 0 1 1 2-2l.1.1a1.2 1.2 0 0 0 1.3.2h.1a1.2 1.2 0 0 0 .7-1.1V2a1.4 1.4 0 1 1 2.8 0v.1a1.2 1.2 0 0 0 .7 1.1 1.2 1.2 0 0 0 1.3-.2l.1-.1a1.4 1.4 0 1 1 2 2l-.1.1a1.2 1.2 0 0 0-.2 1.3v.1a1.2 1.2 0 0 0 1.1.7H14a1.4 1.4 0 1 1 0 2.8h-.1a1.2 1.2 0 0 0-1.1.7z"/></svg>`,
  close: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3.5" y1="3.5" x2="12.5" y2="12.5"/><line x1="12.5" y1="3.5" x2="3.5" y2="12.5"/></svg>`,
  left: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.5 5.5L8 12l7.5 6.5V5.5z"/></svg>`,
  right: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8.5 5.5L16 12l-7.5 6.5V5.5z"/></svg>`,
  up: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5.5 15.5L12 8l6.5 7.5H5.5z"/></svg>`,
  bow: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3c6 2 9 6 9 9s-3 7-9 9"/><line x1="6" y1="3" x2="6" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><polyline points="18 9 21 12 18 15"/></svg>`,
  chain: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  swap: `<svg class="rr-touch-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 20 7 16 11"/><line x1="4" y1="7" x2="20" y2="7"/><polyline points="8 21 4 17 8 13"/><line x1="20" y1="17" x2="4" y2="17"/></svg>`,
  share: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v4.5h8V9"/><polyline points="5.5 5 8 2.5 10.5 5"/><line x1="8" y1="2.5" x2="8" y2="10.5"/></svg>`,
  create: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.5" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M8 1.5v5M5.5 4h5"/></svg>`,
  link: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5l3-3"/><path d="M7.2 4.6l1.2-1.2a2.8 2.8 0 0 1 4 4l-1.2 1.2"/><path d="M8.8 11.4l-1.2 1.2a2.8 2.8 0 0 1-4-4l1.2-1.2"/></svg>`,
  runner: `<svg class="rr-svg-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 3.5c2 0 3.5 1.3 3.5 3.2 0 1.4-.8 2.5-2 3l1.2 2.3 3.1-1.3.7 1.8-3.8 1.8-1.6-2.2-1 2.7 3 2.5-1.1 1.7-3.4-2.3-2.5 3.3-1.8-1.1 2.8-3.9 1-3.3c-1.8.4-3.7.2-5.4-.5l1.2-2.2c1.6.5 3.1.4 4.3-.3l.8-2.2c-.8-.6-1.2-1.5-1-2.5.3-1.6 1.7-2.8 3.2-2.8z"/></svg>`,
  ghost: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 13.5V7a4.5 4.5 0 0 1 9 0v6.5l-2.2-1.6-2.3 1.6-2.3-1.6-2.2 1.6z"/><circle cx="6.5" cy="6.8" r="0.7" fill="currentColor"/><circle cx="9.5" cy="6.8" r="0.7" fill="currentColor"/></svg>`,
  flag: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14.5v-12"/><path d="M4 2.5h8l-2 3 2 3H4" fill="currentColor"/></svg>`,
  bolt: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.5 1L3.5 9h4l-1 6 6-8h-4l1-6z"/></svg>`,
  wrench: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 1.8a3.4 3.4 0 0 0-3.2 4.5L2.2 11.5a1.5 1.5 0 0 0 2.1 2.1l5.2-5.2a3.4 3.4 0 0 0 4.5-3.2l-2 1.2-1.7-.5-.5-1.7z"/></svg>`,
  bulb: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 12.5h4M6.6 14.5h2.8"/><path d="M8 1.5a4.5 4.5 0 0 0-2.7 8.1c.4.3.7.8.7 1.4h4c0-.6.3-1.1.7-1.4A4.5 4.5 0 0 0 8 1.5z"/></svg>`,
  skull: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5a5.5 5.5 0 0 0-5.5 5.5c0 1.8.9 3.4 2.3 4.4v2.6h6.4v-2.6A5.5 5.5 0 0 0 8 1.5z"/><circle cx="5.9" cy="7.4" r="1.1" fill="currentColor"/><circle cx="10.1" cy="7.4" r="1.1" fill="currentColor"/><path d="M7 14v-1.6M9 14v-1.6"/></svg>`,
  steps: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><ellipse cx="5" cy="5.2" rx="2.1" ry="3.3"/><ellipse cx="11" cy="9.6" rx="2.1" ry="3.3"/><rect x="3.2" y="9.2" width="3.6" height="1.8" rx="0.9"/><rect x="9.2" y="13.4" width="3.6" height="1.8" rx="0.9"/></svg>`,
  clock: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="9" r="5.5"/><path d="M8 6.2V9l2 1.4"/><path d="M6.3 1.5h3.4"/></svg>`,
  gem: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 2.5h7l3 4L8 14 1.5 6.5z"/><path d="M1.5 6.5h13M6 2.5 5 6.5 8 14l3-7.5-1-4"/></svg>`,
  flame: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8 14.5c2.8 0 4.5-1.9 4.5-4.4 0-2.9-2.4-4.3-3.2-7.6-1.7 1.3-2.4 3-2.3 4.6-.8-.5-1.4-1.3-1.6-2.3C4.2 6.1 3.5 7.9 3.5 9.8c0 2.7 1.8 4.7 4.5 4.7z"/></svg>`,
  users: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="5.5" r="2.5"/><path d="M1.5 13.5a4.5 4.5 0 0 1 9 0"/><path d="M10.5 3.2a2.5 2.5 0 0 1 0 4.6M12 9.3a4.5 4.5 0 0 1 2.5 4.2"/></svg>`,
  keyboard: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 7h.5M7 7h.5M10 7h.5M4.5 10h7"/></svg>`,
  outfit: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 2 1.5 4.5 3 7.5l1.5-.8V14h7V6.7l1.5.8 1.5-3-4-2.5a2.5 2.5 0 0 1-5 0z"/></svg>`,
  tag: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M8.6 1.5h5.9v5.9l-7.1 7.1-5.9-5.9z"/><circle cx="11.3" cy="4.7" r="1" fill="currentColor"/></svg>`,
  lock: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3" y="7" width="10" height="7.5" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`,
  home: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 7.5 8 2.5l6 5"/><path d="M3.8 6.2v7.3h3V10h2.4v3.5h3V6.2"/></svg>`,
};

/** Rank badge (1st/2nd/3rd get gold/silver/bronze) instead of medal emoji. */
const rankBadge = (rank: number): string =>
  `<span class="rr-medal m${Math.min(rank, 4)}">${rank}</span>`;

const TOOL_ICONS: Record<EditorTool, string> = {
  stone: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 8h12M8 3v5M5 8v5M11 8v5"/></svg>`,
  ledge: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="1.5" y="6" width="13" height="3.5" rx="1.5"/><path d="M4 12.5v-3M12 12.5v-3" stroke-dasharray="1.5 1.5"/></svg>`,
  switch: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 10.5h10"/><rect x="4.5" y="7.5" width="7" height="3" rx="1.2" fill="currentColor"/><path d="M1.5 13.5h13"/></svg>`,
  laser: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.5 1L3.5 9h4l-1 6 6-8h-4l1-6z"/></svg>`,
  spike: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1 14L4 4l3 10L10 4l3 10h2v1.5H1z"/></svg>`,
  crate: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M2.5 2.5l11 11M13.5 2.5l-11 11"/></svg>`,
  spring: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h10M4.5 7.8l7 1.8-7 1.8 7 1.6M2.5 14h11"/></svg>`,
  key: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="5" cy="8" r="3"/><path d="M8 8h6M12 8v2.5M14 8v2"/></svg>`,
  exit: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 14.5V7a5 5 0 0 1 10 0v7.5z"/><path d="M1.5 14.5h13"/></svg>`,
  spawn: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14.5v-12"/><path d="M4 2.5h8l-2 3 2 3H4"/></svg>`,
  erase: `<svg class="rr-svg-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 14h8"/><path d="M2.5 10.5l6-6.5 5 4.5-5.5 5.5H6z"/></svg>`,
};

const EDITOR_TOOLS: Array<{ id: EditorTool; label: string; hint: string }> = [
  {
    id: 'stone',
    label: 'Stone',
    hint: 'Paint solid stone. Drag to paint, tap stone to erase.',
  },
  {
    id: 'ledge',
    label: 'Ledge',
    hint: 'One-way ledge you can jump up through.',
  },
  {
    id: 'switch',
    label: 'Switch',
    hint: 'Pressure plate. Sits on a platform. The portal needs every switch held.',
  },
  {
    id: 'laser',
    label: 'Laser',
    hint: 'Tap where the emitter goes; it fires down. Its colour’s switches turn it off.',
  },
  {
    id: 'spike',
    label: 'Spike',
    hint: 'Deadly spikes on a floor — petrify clones into stepping statues!',
  },
  {
    id: 'crate',
    label: 'Crate',
    hint: 'Pushable crate that can hold switches down or build steps.',
  },
  {
    id: 'spring',
    label: 'Spring',
    hint: 'Launch pad on a floor that catapults runners and crates high up.',
  },
  {
    id: 'key',
    label: 'Key',
    hint: 'Chrono-Key: placing one locks the exit until a runner or clone collects it.',
  },
  { id: 'exit', label: 'Exit', hint: 'The portal. Sits on a platform.' },
  {
    id: 'spawn',
    label: 'Start',
    hint: 'Where the runner (and every clone) starts.',
  },
  { id: 'erase', label: 'Erase', hint: 'Remove tiles and objects.' },
];

const COLOR_HEX: Record<EditorColor, string> = {
  amber: '#ffbe0b',
  cyan: '#00f5d4',
  magenta: '#ff2a85',
};

/** Use one atlas download for the six new collection relics. */
const relicArt = (id: RelicId, className: string): string => {
  const meta = RELIC_META[id];
  if (meta.atlasIndex !== undefined) {
    const x = (meta.atlasIndex % 3) * 50;
    const y = Math.floor(meta.atlasIndex / 3) * 100;
    return `<span class="${className} rr-relic-atlas" style="--relic-x:${x}%;--relic-y:${y}%" role="img" aria-label="${meta.name}"></span>`;
  }
  return `<img src="${relicPreviewDataUrls[id] ?? 'assets/ui/relic-hourglass.png'}" alt="${meta.name}" class="${className}" />`;
};

/** Update a mounted card after its lazily downloaded portraits are ready. */
const refreshSkinArt = (root: HTMLElement): void => {
  if (!root.isConnected) return;
  for (const slot of root.querySelectorAll<HTMLElement>(
    '[data-skin-preview-id]'
  )) {
    const skin = SKIN_META.find(
      (entry) => entry.id === slot.dataset.skinPreviewId
    );
    const url = skin && skinPreviewDataUrls[skin.id];
    if (!skin || !url) continue;
    if (slot.querySelector('img')?.getAttribute('src') === url) continue;
    const img = document.createElement('img');
    img.src = url;
    img.alt = skin.name;
    img.className = slot.classList.contains('rr-relic-thumb')
      ? 'rr-relic-thumb'
      : 'rr-item-img';
    slot.replaceChildren(img);
  }
};

const cleanDayLabel = (label: string): string =>
  label.replace(/\s*[\u2022\u00b7]\s*/g, ' — ');

const formatTimeMs = (ms: number): string => {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
};

/** Player-made titles and usernames are user content: never inject them raw. */
const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isBot = (name: string): boolean => name.startsWith('[BOT]');

export type ChamberCategory = 'campaign' | 'daily' | 'community';

type ChamberItem = {
  level: LevelDef;
  badge: string | null;
  tone: 'gold' | 'cyan';
  category: ChamberCategory;
};

const mechIcon = (body: string, filled = false): string =>
  `<svg class="rr-svg-icon" viewBox="0 0 16 16" ${filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${body}</svg>`;

const mechanicsHtmlCache = new Map<string, string>();

/** What a chamber is built from, shown as icon chips on its card. */
const CHAMBER_MECHANICS: Array<{
  id: string;
  label: string;
  icon: string;
  count: (level: LevelDef) => number;
}> = [
  {
    id: 'switch',
    label: 'Pressure switches',
    icon: mechIcon(
      '<path d="M1.5 13h13"/><rect x="4" y="8.5" width="8" height="3" rx="1.2" fill="currentColor"/>'
    ),
    count: (l) => l.switches.filter((sw) => switchWeight(sw) === 1).length,
  },
  {
    id: 'heavy',
    label: 'Heavy plates (two bodies)',
    icon: mechIcon(
      '<path d="M1.5 13.5h13"/><rect x="2.5" y="9.5" width="11" height="2.5" rx="1" fill="currentColor"/><circle cx="5.5" cy="5.5" r="1.7" fill="currentColor"/><circle cx="10.5" cy="5.5" r="1.7" fill="currentColor"/>'
    ),
    count: (l) => l.switches.filter((sw) => switchWeight(sw) > 1).length,
  },
  {
    id: 'laser',
    label: 'Lasers',
    icon: mechIcon('<path d="M9.5 1L3.5 9h4l-1 6 6-8h-4l1-6z"/>', true),
    count: (l) => l.lasers.length,
  },
  {
    id: 'bridge',
    label: 'Phasing bridges & gates',
    icon: mechIcon(
      '<path d="M1.5 6.5h13M1.5 10h13"/><path d="M4.5 6.5V10M8 6.5V10M11.5 6.5V10"/>'
    ),
    count: (l) => l.platforms.filter((p) => p.style === 'bridge').length,
  },
  {
    id: 'pulse',
    label: 'Pulsing lasers',
    icon: mechIcon('<path d="M1 8h2.5l1.5-4 3 8 2-6 1.5 2H15"/>'),
    count: (l) => l.lasers.filter((ls) => ls.pulse).length,
  },
  {
    id: 'crumble',
    label: 'Crumbling ledges',
    icon: mechIcon(
      '<path d="M1.5 6.5h5l1 1.5 1-1.5h5.5"/><path d="M3 9.5l1 3M7.5 10l-.5 3.5M12 9.5l1.5 3"/>'
    ),
    count: (l) => l.platforms.filter((p) => p.crumble).length,
  },
  {
    id: 'glass',
    label: 'Cracking glass',
    icon: mechIcon(
      '<rect x="1.5" y="6" width="13" height="4" rx="1"/><path d="M8 6l-1 2 2 .5-1 1.5"/>'
    ),
    count: (l) => l.platforms.filter((p) => p.style === 'glass').length,
  },
  {
    id: 'crate',
    label: 'Crates',
    icon: mechIcon(
      '<rect x="2.5" y="2.5" width="11" height="11" rx="1.2"/><path d="M2.5 2.5l11 11M13.5 2.5l-11 11"/>'
    ),
    count: (l) => l.crates.length,
  },
  {
    id: 'spike',
    label: 'Crystal spikes',
    icon: mechIcon('<path d="M1.5 13.5L4.5 5l3 8.5 3-8.5 3 8.5"/>'),
    count: (l) => l.spikes.length,
  },
  {
    id: 'sentinel',
    label: 'Sentinels',
    icon: mechIcon(
      '<circle cx="8" cy="8" r="3.2"/><path d="M8 1.5v2.3M8 12.2v2.3M1.5 8h2.3M12.2 8h2.3M3.4 3.4l1.6 1.6M11 11l1.6 1.6M3.4 12.6L5 11M11 5l1.6-1.6"/>'
    ),
    count: (l) => l.sentinels.length,
  },
  {
    id: 'tripwire',
    label: 'Tripwires & arrow traps',
    icon: mechIcon(
      '<path d="M1.5 12h13M3 9v5M13 9v5"/><path d="M10 4.5H2.5M10 4.5l-2-2M10 4.5l-2 2"/>'
    ),
    count: (l) => (l.tripwires ?? []).length,
  },
  {
    id: 'drawbridge',
    label: 'Drawbridges',
    icon: mechIcon('<path d="M2 13h12"/><path d="M12 13V4l-6 2"/>'),
    count: (l) => (l.drawbridges ?? []).length,
  },
  {
    id: 'pendulum',
    label: 'Pendulum blades',
    icon: mechIcon(
      '<circle cx="5" cy="2.5" r="1.2"/><path d="M5.6 3.6l4.4 6.4"/><path d="M6.5 11.5a4.5 4.5 0 0 0 7.5-3"/>'
    ),
    count: (l) => (l.pendulums ?? []).length,
  },
  {
    id: 'mover',
    label: 'Gear platforms',
    icon: mechIcon(
      '<rect x="2" y="10" width="12" height="3" rx="1"/><circle cx="8" cy="5.5" r="2.5"/><path d="M1.5 15h13"/>'
    ),
    count: (l) => (l.movers ?? []).length,
  },
  {
    id: 'timer',
    label: 'Hourglass buttons',
    icon: mechIcon(
      '<path d="M4 1.5h8M4 14.5h8M5 1.5c0 4 6 4.5 6 6.5s-6 2.5-6 6.5M11 1.5c0 4-6 4.5-6 6.5s6 2.5 6 6.5"/>'
    ),
    count: (l) => (l.timerSwitches ?? []).length,
  },
  {
    id: 'key',
    label: 'Chrono-Key',
    icon: mechIcon(
      '<circle cx="5" cy="8" r="3"/><path d="M8 8h6.5M12 8v2.5M14.2 8v2"/>'
    ),
    count: (l) => (l.key ? 1 : 0),
  },
  {
    id: 'rift-field',
    label: 'Rift static',
    icon: mechIcon(
      '<rect x="2" y="3" width="12" height="10" rx="2"/><path d="M4.5 6.5h3M8.5 9.5h3M5 10.5h1.5"/>'
    ),
    count: (l) => (l.riftFields ?? []).length,
  },
  {
    id: 'lamp',
    label: 'Clarity lamps',
    icon: mechIcon('<path d="M8 1.5v3M5.5 4.5h5l3 9h-11z"/>'),
    count: (l) => (l.lastEcho ? 0 : (l.lamps ?? []).length),
  },
  {
    id: 'eclipse',
    label: 'Eclipse',
    icon: mechIcon(
      '<circle cx="8" cy="8" r="6"/><circle cx="9.5" cy="7" r="4.2" fill="currentColor"/>'
    ),
    count: (l) => (l.eclipse ? 1 : 0),
  },
  {
    id: 'bell',
    label: 'Bells',
    icon: mechIcon(
      '<path d="M8 1.5v1.5M4.5 11.5c1-1 1-6 3.5-6s2.5 5 3.5 6zM3 11.5h10M8 13.5v1"/>'
    ),
    count: (l) => (l.bells ?? []).filter((b) => b.size).length,
  },
  {
    id: 'prism',
    label: 'Crystal prisms',
    icon: mechIcon('<path d="M8 2l4 4-4 8-4-8z"/><path d="M1 6h3M12 6l3 3"/>'),
    count: (l) => (l.prisms ?? []).length,
  },
  {
    id: 'receiver',
    label: 'Beam receivers',
    icon: mechIcon(
      '<circle cx="9" cy="8" r="4"/><circle cx="9" cy="8" r="1.5" fill="currentColor"/><path d="M1 8h4"/>'
    ),
    count: (l) => (l.receivers ?? []).length,
  },
  {
    id: 'lantern',
    label: 'Lantern crystals',
    icon: mechIcon(
      '<path d="M8 1.5v2M5.5 3.5h5M8 5.5l3 4-3 4-3-4z"/><path d="M2 9.5h1.5M12.5 9.5H14"/>'
    ),
    count: (l) => (l.lanterns ?? []).length,
  },
  {
    id: 'mirror',
    label: 'Mirrors',
    icon: mechIcon(
      '<rect x="2" y="2" width="12" height="12" rx="1.5"/><path d="M4 12L12 4"/>'
    ),
    count: (l) => (l.mirrors ?? []).length,
  },
  {
    id: 'portal',
    label: 'Portal rings',
    icon: mechIcon(
      '<ellipse cx="4.5" cy="8" rx="2.5" ry="5"/><ellipse cx="11.5" cy="8" rx="2.5" ry="5"/>'
    ),
    count: (l) => (l.portals ?? []).length,
  },
  {
    id: 'mote',
    label: 'Rift motes',
    icon: mechIcon(
      '<circle cx="8" cy="8" r="2.6"/><path d="M8 2v2.4M8 11.6V14M2 8h2.4M11.6 8H14M3.8 3.8l1.6 1.6M10.6 10.6l1.6 1.6"/>'
    ),
    count: (l) => (l.motes ?? []).length,
  },
  {
    id: 'anchor',
    label: 'Anchor Arrows',
    icon: mechIcon(
      '<circle cx="8" cy="3.5" r="2"/><path d="M8 5.5v8.5M4.5 8h7M2.5 10.5q1.5 3.5 5.5 3.5t5.5-3.5"/>'
    ),
    count: (l) => l.quiver?.anchor ?? 0,
  },
  {
    id: 'chain-bridge',
    label: 'Chain bridges',
    icon: mechIcon(
      '<circle cx="2.5" cy="7" r="1.5"/><circle cx="13.5" cy="7" r="1.5"/><path d="M4 7.5q4 4.5 8 0M4 10q4 4.5 8 0"/>'
    ),
    count: (l) => (l.chainBridges ?? []).length,
  },
  {
    id: 'water',
    label: 'Water',
    icon: mechIcon(
      '<path d="M1.5 6q2-1.5 4 0t4 0 5 0M1.5 10q2-1.5 4 0t4 0 5 0M1.5 14q2-1.5 4 0t4 0 5 0"/>'
    ),
    count: (l) =>
      (l.water ?? []).filter((w) => w.lethal !== 'timesand' && !w.shallow)
        .length,
  },
  {
    id: 'current',
    label: 'Currents',
    icon: mechIcon('<path d="M1.5 8h11M9.5 4.5L13 8l-3.5 3.5"/>'),
    count: (l) => (l.currents ?? []).length,
  },
  {
    id: 'live-water',
    label: 'Live water',
    icon: mechIcon(
      '<path d="M9 1.5L5 8h4l-2 5"/><path d="M1.5 13.5q2-1.5 4 0t4 0 5 0"/>'
    ),
    count: (l) => (l.water ?? []).filter((w) => w.lethal === 'electric').length,
  },
  {
    id: 'rising-water',
    label: 'Rising water',
    icon: mechIcon(
      '<path d="M8 1.5v7M5 5.5l3-3.5 3 3.5"/><path d="M1.5 13q2-1.5 4 0t4 0 5 0"/>'
    ),
    count: (l) => (l.water ?? []).filter((w) => w.rise).length,
  },
  {
    id: 'updraft',
    label: 'Updrafts',
    icon: mechIcon(
      '<path d="M3 14.5h10M5 12V4.5M5 4.5L3 6.5M5 4.5l2 2M11 12V4.5M11 4.5L9 6.5M11 4.5l2 2"/>'
    ),
    count: (l) => (l.vents ?? []).filter((v) => !v.hidden).length,
  },
  {
    id: 'turret',
    label: 'Bolt turrets',
    icon: mechIcon(
      '<circle cx="7" cy="8" r="3.5"/><path d="M10.5 8h4M3.5 8H1.5M7 11.5v3"/>'
    ),
    count: (l) => (l.turrets ?? []).length,
  },
  {
    id: 'bloom',
    label: 'Blooms',
    icon: mechIcon(
      '<path d="M8 14.5V8.5"/><path d="M8 8.5C5 8.5 2.5 7 2 4.5c2.5 0 4.5 1.2 6 4 1.5-2.8 3.5-4 6-4-0.5 2.5-3 4-6 4z"/>'
    ),
    count: (l) => (l.blooms ?? []).length,
  },
  {
    id: 'ice',
    label: 'Ice',
    icon: mechIcon(
      '<path d="M1.5 12.5h13M3 10l2-2M7 10l2-2M11 10l2-2"/><rect x="5" y="2.5" width="6" height="5" rx="1"/>'
    ),
    count: (l) =>
      l.platforms.filter((p) => p.surface === 'ice').length +
      (l.iceBlocks ?? []).length,
  },
  {
    id: 'heavy',
    label: 'Heavy Arrows',
    icon: mechIcon(
      '<path d="M2 14L11 5M8.5 3.5L12.5 3.5 12.5 7.5M3.5 10.5l2 2"/><path d="M11 2l3 3-2 2-3-3z"/>'
    ),
    count: (l) =>
      Math.max(
        l.quiver?.heavy ?? 0,
        ...(l.arrowShrines ?? []).map((s) => s.grants.heavy ?? 0)
      ),
  },
  {
    id: 'quiver-cap',
    label: 'One arrow each',
    icon: mechIcon(
      '<path d="M2.5 13.5L12 4M9 3.5h3.5V7M2.5 10.5l3 3M4.5 9.5l2 2"/>'
    ),
    count: (l) => (quiverCap(l) === null ? 0 : 1),
  },
];

/** Whether the player has on-screen buttons rather than a keyboard. */
const touchControls = (): boolean =>
  document.documentElement.classList.contains('rr-touch');

const kbd = (key: string): string => `<kbd class="rr-kbd">${key}</kbd>`;
const touchKey = (svg: string): string =>
  `<span class="rr-ctl-btn">${svg}</span>`;

/** A lesson picture's size in pixels (shown at half, for sharpness). */
const LESSON_PIC_W = 300;
const LESSON_PIC_H = 180;

/** The least height a modal's tab panels get (px); below it they scroll. */
const TAB_STAGE_MIN = 140;

/** A tab on a modal card (`GameUI.mountTabs`). */
type ModalTab = {
  id: string;
  label: string;
  count?: string;
  panel: HTMLElement;
};

/** One control: its keys, its on-screen buttons, what it does. */
type ControlRow = {
  keys: string;
  buttons: string;
  label: string;
  note?: string;
};

/**
 * The controls a chamber uses, or every control (`level` null): move,
 * jump and record always; fire with a bow, swap once it has two kinds of
 * arrow; the chain with a chain kit.
 */
const controlRows = (level: LevelDef | null): ControlRow[] => {
  const or = '<span class="rr-ctl-or">/</span>';
  const rows: ControlRow[] = [
    {
      keys: `${kbd('A')}${kbd('D')}${or}${kbd('←')}${kbd('→')}`,
      buttons: `${touchKey(SVG_ICONS.left)}${touchKey(SVG_ICONS.right)}`,
      label: 'Move',
    },
    {
      keys: `${kbd('W')}${or}${kbd('Space')}${or}${kbd('↑')}`,
      buttons: touchKey(SVG_ICONS.up),
      label: 'Jump',
    },
    {
      keys: kbd('R'),
      buttons: touchKey(SVG_ICONS.rewind),
      label: 'Record clone',
      note: 'your run becomes an echo',
    },
  ];
  const q: QuiverDef | undefined = level
    ? level.quiver
    : { stun: 1, resonance: 1 };
  if (q) {
    rows.push({
      keys: kbd('F'),
      buttons: touchKey(SVG_ICONS.bow),
      label: 'Fire',
      note: 'tap: level — hold: 45° up',
    });
    const kinds =
      [q.stun, q.resonance, q.anchor ?? 0, q.heavy ?? 0].filter((n) => n > 0)
        .length + ((level?.arrowShrines?.length ?? 0) > 0 ? 1 : 0);
    if (!level || kinds > 1) {
      rows.push({
        keys: kbd('Q'),
        buttons: touchKey(SVG_ICONS.swap),
        label: 'Swap arrows',
      });
    }
  }
  if (!level || level.chain) {
    rows.push({
      keys: kbd('E'),
      buttons: touchKey(SVG_ICONS.chain),
      label: 'Chain',
      note: 'tap: throw, tie — hold: reel',
    });
  }
  return rows;
};

/** A controls list (keys, or buttons on touch screens) as tiles. */
const controlsHtml = (level: LevelDef | null): string => {
  const touch = touchControls();
  const tiles = controlRows(level)
    .map(
      (r) => `
      <div class="rr-ctl">
        <span class="rr-ctl-keys">${touch ? r.buttons : r.keys}</span>
        <span class="rr-ctl-text"><strong>${r.label}</strong>${r.note ? `<small>${r.note}</small>` : ''}</span>
      </div>`
    )
    .join('');
  return `<div class="rr-ctl-grid">${tiles}</div>`;
};

/**
 * Lesson, hint or title-card text as HTML: `{fire}`, `{swap}`, `{chain}`
 * and `{record}` become the key on a keyboard and the button's icon on a
 * touch screen.
 */
const controlTextHtml = (text: string): string => {
  const touch = touchControls();
  const inline = (svg: string): string =>
    `<span class="rr-ctl-btn inline">${svg}</span>`;
  const names: Record<string, string> = touch
    ? {
        '{fire}': inline(SVG_ICONS.bow),
        '{swap}': inline(SVG_ICONS.swap),
        '{chain}': inline(SVG_ICONS.chain),
        '{record}': inline(SVG_ICONS.rewind),
      }
    : {
        '{fire}': kbd('F'),
        '{swap}': kbd('Q'),
        '{chain}': kbd('E'),
        '{record}': kbd('R'),
      };
  return escapeHtml(text).replace(
    /\{(?:fire|swap|chain|record)\}/g,
    (t) => names[t] ?? t
  );
};

/** The clone power or hazard a chamber introduces (briefing card). */
const MECHANIC_LESSONS: Record<MechanicId, { title: string; body: string }> = {
  'echo-step': {
    title: 'Clones are solid',
    body: 'Stand on a clone’s head to reach higher. A clone that walks carries you with it.',
  },
  'clone-stack': {
    title: 'Clone towers',
    body: 'A clone can stand on any clone recorded before it. Stack them to climb higher.',
  },
  'laser-short': {
    title: 'Short circuits',
    body: 'A clone that runs into a laser shatters and shorts it out for 2 seconds.',
  },
  statue: {
    title: 'Stone steps',
    body: 'A clone that falls on spikes turns to stone. Stone is safe to stand on.',
  },
  'sentinel-feed': {
    title: 'Feed the sentinel',
    body: 'A sentinel that catches a clone eats it and sleeps for 3 seconds. Asleep, it can’t hurt you.',
  },
  'heavy-plate': {
    title: 'Heavy plates',
    body: 'Two pips, two bodies: you, clones, statues or crates, standing on it at once.',
  },
  crumble: {
    title: 'Crumbling ledges',
    body: 'They fall half a second after anyone lands, clones too, and grow back 5 seconds later.',
  },
  glass: {
    title: 'Cracking glass',
    body: 'Glass cracks after 1.5 s under anyone, echoes too, and breaks at 2.5 s. Step off and it resets; broken, it regrows 6 s later.',
  },
  'pulse-laser': {
    title: 'Pulsing lasers',
    body: 'These beams switch on and off by themselves. A flicker warns you just before they fire.',
  },
  tripwire: {
    title: 'Tripwires and arrows',
    body: 'Walking through a wire fires its gargoyles; jumping over it doesn’t. Arrows kill you, but stop at clones and crates.',
  },
  'arrow-steps': {
    title: 'Arrow steps',
    body: 'Arrows that hit wood stick out as steps for a few seconds.',
  },
  counterfeit: {
    title: 'Counterfeits',
    body: 'Every echo is followed 2 s later by a counterfeit walking its path. Its touch kills you; the Grasp crushes it.',
  },
  undertow: {
    title: 'The Undertow',
    body: 'It corrupts your newest clean echo with the strain on its wheel. Purify one inside a palm’s grip to burn the hand.',
  },
  'echo-glass': {
    title: 'Echo glass',
    body: 'Cyan glass holds your echoes, not you. A run that falls into the gap comes back standing on it: a step.',
  },
  'now-glass': {
    title: 'Now glass',
    body: 'See-through stone with a solid top holds you, not your echoes: they walk straight through it. Arrows and chains pass through both kinds of glass.',
  },
  'haste-field': {
    title: 'Haste fields',
    body: 'Inside the gold shimmer you and your echoes run on a faster clock: same jumps, half again as fast. A hasted echo outruns its own snag.',
  },
  'rift-wake': {
    title: 'Rift wakes',
    body: 'A carriage of static drifting on a rail corrupts clean echoes it touches. A crate on its rail stops it for good.',
  },
  lift: {
    title: 'Lifts',
    body: 'A lift rises while its plate is held and sinks when it is released. Leave an echo on the plate.',
  },
  'echo-scheduling': {
    title: 'One echo, two jobs',
    body: 'An echo does what you did, when you did it. Hold one plate, then walk to the next just in time.',
  },
  'chrono-key': {
    title: 'The Chrono-Key',
    body: 'Anyone can grab the key, echoes too, and it opens the door for everyone. Send an echo where you can’t go.',
  },
  'spring-pad': {
    title: 'Spring pads',
    body: 'Anything that stands on a spring pad is thrown straight up: you, echoes, crates. Steer in the air.',
  },
  conveyor: {
    title: 'Conveyor belts',
    body: 'A belt carries whoever stands on it, and crates, until it runs out. Some run only while their plate is held, and run back when it lets go.',
  },
  crusher: {
    title: 'Crushers',
    body: 'A crusher glows, then slams: it kills you, shatters echoes and flattens wooden crates. A drop-hammer strikes once each time its lever flips.',
  },
  'crusher-jam': {
    title: 'Jamming a crusher',
    body: 'A statue, or an iron or stone crate, under a crusher’s head stops its slam for as long as it stays there. A slam cuts every chain under the head.',
  },
  'chain-acquired': {
    title: 'The Gaol Chain',
    body: 'It reaches, it pulls, it holds. Tap {chain} to throw the hook; hold it to reel in what you caught.',
  },
  'chain-hook': {
    title: 'Throwing the hook',
    body: 'Tap {chain} to throw. The hook flies level, or 45° up if you hold Jump as you throw. It bites brass rings, lever balls and crates within 200 px, and clanks off stone.',
  },
  'chain-reel': {
    title: 'Reeling in',
    body: 'Hold the chain to reel: a crate slides to you along the chain. Tap to let go and it drops where it is.',
  },
  'chain-lever': {
    title: 'Levers at range',
    body: 'Reeling a lever pulls it toward you, so it flips a lever armed your way. Echoes reel their own chains.',
  },
  'chain-ring': {
    title: 'Chain rings',
    body: 'A brass ring doesn’t move. Any number of chains can hook the same ring.',
  },
  haul: {
    title: 'Hauling',
    body: 'Reel something that can’t move and it pulls you instead, across gaps and up to it.',
  },
  hang: {
    title: 'Hanging',
    body: 'Stop reeling and you hang where you are. Tap to let go. A hanging echo is solid: once it’s still, you can stand and jump on it.',
  },
  'chain-post': {
    title: 'Chain posts',
    body: 'An iron bollard you can tie a chain to. Throw from beside it, then tap again to tie off.',
  },
  'tie-off': {
    title: 'Tie-off and untie',
    body: 'A tied chain holds its length on its own: a belt slides under a tied crate. Anyone tapping at the knot unties it, and the chain goes home.',
  },
  'one-chain-per-actor': {
    title: 'One chain each',
    body: 'Your chain is spent while it’s tied. Every chain job that must hold at once needs its own body: you or an echo.',
  },
  'enemy-tether': {
    title: 'Tethering a beast',
    body: 'Hook its collar ring while it glows, then tap by a ring to tie it. It can’t go farther than the chain: at the end it strains and its latch opens. Two leashes from both sides pin it.',
  },
  'escape-timer': {
    title: 'Escape timer',
    body: 'A tethered beast gnaws its chain: the ring around it fills, and then it’s free. Leave a knot with nobody at it and it bites that chain through in moments: whoever ties it stays by the ring.',
  },
  'chain-enemy-pull': {
    title: 'Enemies are cargo',
    body: 'Hook a mite and reel: it flies to you along the chain. Let go over spikes and it’s gone. Reel it all the way and it lands dazed at your feet.',
  },
  'enemy-weight': {
    title: 'Tethered weight',
    body: 'Reel a mite onto a plate beside a post and tie off: tethered, it holds the plate until it chews free in 6 s (the ring counts down). Stunned enemies weigh plates too.',
  },
  'stun-then-reel': {
    title: 'Stun, then reel',
    body: 'A sentinel is too heavy for one chain. Stunned, it’s light for 2 s: hook its collar and drag it off its ledge.',
  },
  'iron-crate': {
    title: 'Iron crates',
    body: 'Too heavy for one. Reel it alone and it hauls you to it; hold your chain on it and it anchors you. Two bodies pushing it together slide it along.',
  },
  'combined-strength': {
    title: 'Pulling together',
    body: 'Chains reeling the same thing add up. You and an echo reeling iron at once drag it to you both.',
  },
  'brace-plate': {
    title: 'Brace plates',
    body: 'Stand on the riveted plate and your own chain never hauls you. Reel something too heavy from it and the chain just goes taut.',
  },
  'brass-cannon': {
    title: 'Storm cannons',
    body: 'A cannon glows, then fires a bolt that kills you and snaps on stone and crates. A bolt crossing a chain charges it for 2 s: a socket on that chain is powered.',
  },
  magnetism: {
    title: 'Magnetism',
    body: 'Blue halo: he breathes in and iron leans to him. Arrows near him curve in, iron crates slide in, untied chains are torn away. Red: he breathes out and flings it all. Tied chains hold.',
  },
  'grounding-rod': {
    title: 'Grounding rods',
    body: 'Hold both copper plates while he pulses: arcs climb to his halo and his field collapses for 3 s. Then the rods overheat for 5 s.',
  },
  pendulum: {
    title: 'Pendulum blades',
    body: 'The blade cuts down you and your echoes. It swings through stone, but a statue in its arc stops it dead.',
  },
  bow: {
    title: 'The Meridian Bow',
    body: 'Tap {fire} for a level shot; hold it, then let go, for 45° up. Arrows light bullseyes and stun sentinels. Echoes fire their own.',
  },
  'quiver-rack': {
    title: 'Quiver racks',
    body: 'Touch a rack to refill your quiver. Each peg serves one body once: you, echo 1, echo 2.',
  },
  'chime-bat': {
    title: 'Chime bats',
    body: 'Their touch kills, and a bat that flares its wings dives at anyone in the air below it: you can’t jump past one. A Stun Arrow drops it for 3 s (a step on a roof); into the fog, it’s gone 4 s.',
  },
  'gear-platform': {
    title: 'Gear platforms',
    body: 'A slab carries whoever stands on it. Some shuttle on their own; others run out along their track only while their plate or bullseye is held, and slide home when it lets go.',
  },
  'clock-hand': {
    title: 'Clock hands',
    body: 'A hand circles its hub at a steady pace and stays level. Step on as it passes and ride it round; it comes back once a lap.',
  },
  pulley: {
    title: 'Pulleys',
    body: 'Throw at the brass wheel: the hook wraps over and catches the load’s ring. Reel and the load rises while you stay put. Walk toward the wheel and it sinks, so tie it off first.',
  },
  counterweight: {
    title: 'Counterweights',
    body: 'Hook a hanging weight and reel: it slides down its rail and raises its gate. On its plate it holds the plate too. Tie it, or it climbs back.',
  },
  'winch-post': {
    title: 'Winch posts',
    body: 'Tie your chain to the capstan, then stand on its treadle: it winds with the strength of four and drags a cage down as its bell rises. Off the treadle it holds. Untie it and the lift runs home.',
  },
  'clock-bomb': {
    title: 'Clock-bomb barrels',
    body: 'Fire lights the fuse: 3 s, then a blast that breaks cracked walls and kills anyone within 80 px. Push it or reel it into place, then get clear.',
  },
  'breakable-wall': {
    title: 'Cracked walls',
    body: 'Nothing gets through cracked masonry but a bomb’s blast. Once it’s down it stays down.',
  },
  brazier: {
    title: 'Braziers',
    body: 'A brazier burns only while its bellows plate is held. Its flame lights bombs and heats chains, and never hurts you or your echoes.',
  },
  'hot-chain': {
    title: 'Hot chains',
    body: 'A chain in a flame for 1 s glows hot and burns any rope its line touches. Held, it’s too hot: you let go. Tied, it stays and burns.',
  },
  'arc-node': {
    title: 'Arc nodes',
    body: 'A crackling brass node kills you and shatters echoes on touch. Its lug, the brass ring on its insulated cable, is safe: hook that.',
  },
  'chain-socket': {
    title: 'Chain sockets',
    body: 'Hook a live node’s lug, then tap at a socket to tie: the chain carries the current and the socket’s lift or door runs while it stays.',
  },
  conduction: {
    title: 'Live chains',
    body: 'A live chain glows cyan. It never hurts you or your echoes, but any enemy touching it is stunned for as long as it touches, and 2 s after.',
  },
  'electrified-water': {
    title: 'Live water',
    body: 'Water crackling cyan is live: it kills you, shatters echoes and fizzes mites and bats. Hold the plate wired to its node and it goes dark: swim.',
  },
  'chain-swing': {
    title: 'Swinging',
    body: 'Hook a ring from the edge and reel a moment to swing free. Tap ← or → with the swing to pump it higher; tap the chain on the forward rise to fly.',
  },
  'timer-switch': {
    title: 'Hourglass buttons',
    body: 'Shoot or step on one and it holds its door for 5 s while the sand runs. Press again to refill it; stand on it to keep it full. A slit takes only an arrow from its painted mark.',
  },
  'crate-push': {
    title: 'Crates',
    body: 'Walk into a crate to push it. A crate weighs down a plate and makes a step you can stand on.',
  },
  lever: {
    title: 'Levers',
    body: 'Walking through a lever knocks it over; walking back knocks it back. The last body through decides.',
  },
  'purifying-echo': {
    title: 'The purifying echo',
    body: 'One echo, clean, at the core during a breath. A stall is a pause button: purify it to resume late.',
  },
  'echo-vault': {
    title: 'The Echo Vault',
    body: 'Since the Hourglass broke, echoes don’t hold still. Ride one as it jumps and jump again at the top: you fly far higher. Not off an echo standing in static.',
  },
  corruption: {
    title: 'Corruption',
    body: 'Echoes that stay in rift static for one second break. A ring around the echo fills while it’s inside and empties when it leaves. You are immune.',
  },
  'rift-field': {
    title: 'Grey static',
    body: 'Grey static stops an echo dead where the ring fills, even in mid-jump. A frozen echo is solid stone: a step in the air.',
  },
  'strain-stall': {
    title: 'Stall',
    body: 'A stalled echo hangs exactly where it broke, its clock stopped. Anyone can stand on it, and nothing gets past it. Jump when the ring is half full.',
  },
  'clarity-lamp': {
    title: 'Clarity lamps',
    body: 'A lit lamp wakes a broken echo that stays in its cone for half a second. Each lamp burns only while its plate is held.',
  },
  'smother-rift-node': {
    title: 'Rift nodes',
    body: 'Static pours from a crystal at the field’s edge. Cover it with a crate and the field dies for as long as the crate stays.',
  },
  'resume-late': {
    title: 'Resume late',
    body: 'A woken echo carries on its recording from where it stands, as late as it was frozen. Freeze it now, wake it when you need it.',
  },
  'sweeping-lamp': {
    title: 'Sweeping lamp',
    body: 'This lamp turns on a clock, the same every attempt. Its blade wakes a frozen echo it rests on for half a second. Freeze an echo just after the blade passes and it stays a step until the blade comes back.',
  },
  'drifting-rift-field': {
    title: 'Drifting static',
    body: 'This static rides a brass carriage along its rail. Meet it head-on and an echo passes clean; walk with it or stand under it and the ring fills. A carriage waits against an echo in its way, and dies against stone: a crate or a frozen echo.',
  },
  bell: {
    title: 'Sanctum bells',
    body: 'Jump up into a bell, shoot it, yank its crown ring with the chain, or let a chime bat fly through it. One stroke does three things inside its ring: it stuns enemies for 1.5 s, shatters glass (which regrows 6 s later) and wakes frozen echoes. The bat that rings it is never stunned by its own stroke.',
  },
  'paradox-snag': {
    title: 'Paradox snag',
    body: 'Hold an echo off the path it remembers and after a second it snags: it turns to stone right there. Block it with a crate exactly where you want the stone.',
  },
  'drift-ghost': {
    title: 'Drift ghost',
    body: 'A dotted ghost peels away from a blocked echo and keeps walking its old route. It pulses faster as the snag nears. Let the echo catch up and the ghost fades.',
  },
  'strain-loop': {
    title: 'Loop',
    body: 'Amber static traps an echo in its last two seconds: it replays them forever from wherever it stands. Walk in one way, then back: that is the rhythm it keeps.',
  },
  'recording-drain': {
    title: 'Recording drain',
    body: 'The Leech drinks a second from every recording. An echo whose recording has run out is drained to sand: keep it recording through the drink. The bar over each echo is its sand.',
  },
  lurch: {
    title: 'Time lurch',
    body: 'At a drink the world stands still for 1 s (plates, bridges, arrows, the Leech) while you and your echoes move on. It lurches you while you record too, so your echo does just what you did.',
  },
  'sucker-muzzle': {
    title: 'Muzzle the sucker',
    body: 'Its sucker reaches for the nearest body. Hook its brass ring once it’s out and tie it to a ring: the drink is off and it chokes, sac open. Whoever holds that chain can’t shoot it.',
  },
  'hunts-echoes': {
    title: 'It hunts echoes first',
    body: 'The Twin walks to your nearest clean echo, and only to you when none is left. It forgets an echo turned to stone. Where you park an echo decides where it walks.',
  },
  'rift-puddle': {
    title: 'Rift puddles',
    body: 'It drips grey static as it walks, and its stomp leaves a pool. An echo that stays in one for a second stops dead (Stall). You are immune. Lamplight dries them.',
  },
  'lamplight-burn': {
    title: 'Lamplight burns it',
    body: 'Half a second in a lit lamp’s pool burns the Twin to its knees, and it kneels only while that lamp shines. Its stomp can’t reach anything 60 px up: bait it from high plates.',
  },
  'ankle-pin': {
    title: 'Pin the ankle',
    body: 'Kneeling, it offers the brass ring on its ankle. Hook it and tie it to a post: the crack in its chest turns gold for 3 s. Arrows pass through everything else.',
  },
  'blessed-still': {
    title: 'He blesses the still',
    body: 'The Bishop censes whoever has stood still longest, you included (a candle shows who). His censer lands beside them and rests. Keep moving yourself; with nobody still he swipes at the most restless.',
  },
  'censer-pin': {
    title: 'Pin the censer',
    body: 'Hook the resting censer’s brass ring and tie it to a post or ring. His face turns away from the pin and glows gold while his blessed echo stays still: shoot it from the far side.',
  },
  'loop-smoke': {
    title: 'Loop smoke',
    body: 'His censer pours amber smoke. An echo that stays in it for a second is Looped and repeats its last 2 s, chain presses too: a tying echo that lingers unties its own pin. You are immune.',
  },
  reflections: {
    title: 'Reflections',
    body: 'Every body in her hall, you too, has a glass Reflection across the room that copies each step. Touching anyone else’s kills you (an echo shatters); your own never hurts you. An arrow shatters one for 4 s.',
  },
  'shard-volley': {
    title: 'Shard Volley',
    body: 'She watches your oldest echo (one on a balcony first) and throws a fan of mirror shards at it: it turns Mirror; a shard kills you. While she winds up, her screaming back face glows gold: a Stun Arrow from behind staggers her.',
  },
  waltz: {
    title: 'The Waltz',
    body: 'On her beat every body, you included, swaps places with its Reflection. Dotted lines show it a second ahead. Whoever stands on the west balcony lands on the east one.',
  },
  'looking-pool': {
    title: 'Looking Pools',
    body: 'Her liquid mirrors cloud while she reels after a stagger. A beam folded into a clouded pool, or an arrow banked down into one, shatters it. Clear, they swallow what hits them.',
  },
  'rift-mote': {
    title: 'Rift motes',
    body: 'Knots of static drift along their faint paths. One that touches an echo breaks it at once. An arrow scatters a mote for 4 s. It stings you, nothing more.',
  },
  'arrow-on-rift-node': {
    title: 'Shoot the crystal',
    body: 'An arrow in a field’s node crystal puts the field out for 4 s. Rings in it empty; when it relights they start again from zero.',
  },
  'strain-feral': {
    title: 'Feral',
    body: 'Crimson static turns an echo feral. It tears for a moment, then hunts the nearest of you and kills you on touch. It jumps as high as you; your chain goes higher. Stand above where you want it to wait.',
  },
  'feral-spread': {
    title: 'Feral spread',
    body: 'A feral that touches a clean echo turns it feral too. Its red thread shows who it hunts: stay nearer to it than your other echoes.',
  },
  'strain-mirror': {
    title: 'Mirror',
    body: 'Cyan static reflects an echo: from the moment it breaks, its lefts are rights and its rights are lefts, and it keeps playing. A dotted line shows where it’s headed. To send an echo left, walk right.',
  },
  'mirror-reflector': {
    title: 'Mirrors',
    body: 'A silver mirror turns a level or straight arrow by a right angle, and a laser too. Bank shots reach targets you can’t see. A beam folded by mirrors is still one beam.',
  },
  'portal-ring': {
    title: 'Portal rings',
    body: 'Rings come in pairs of one colour. Whatever goes into one comes out of the other, still moving: you, echoes, crates, arrows. Chains snap at a ring.',
  },
  'resonance-arrow': {
    title: 'Resonance Arrow',
    body: 'Press {swap} for the white arrow. It brings a corrupted echo back at once, wherever it stands, and it carries on its recording from there. It unmakes a rift mote for good. Racks refill it.',
  },
  'anchor-arrow': {
    title: 'Anchor Arrow',
    body: 'Press {swap} for the brass arrow. Where it strikes wood or stone it becomes a chain ring: hook it, haul, swing, tie off. Anyone can use it, but it rusts away after six seconds, and metal and glass snap it. You never get it back.',
  },
  'chain-bridge': {
    title: 'Chain bridges',
    body: 'A span of chain between two brass rings: walk it, it sags. A lowered one swings level only while its pan is held. Cut its anchor chain (a press slamming on it) or tap CHAIN at its anchor ring and it drops for good.',
  },
  reversal: {
    title: 'Reversal',
    body: 'Every ring of his bell turns something backwards: Turnabout swaps Left and Right (yours and your echoes’ alike), Upfall makes crates fall up, Counterlever flips every lever, Unring Loops echoes near him. While he winds up, tie his crown loop and his clapper ring with two chains: the bell is hushed, nothing turns, and its crack shows.',
  },
  'item-theft': {
    title: 'Item theft',
    body: 'In his water the Leaden Collector takes anything loose within his reach: an arrow flying in, an arrow lying there, the key from whoever carries it, a chain you hold untied. Stand in his reach and he picks your quiver. Tied chains are safe. Stagger him and his ledger spills it all back.',
  },
  swap: {
    title: 'Swap',
    body: 'The jesters never walk: they trade places. Twin swap: they swap with each other (a cyan-magenta arc warns you). Trade: a jester points at the nearest body, you included, and ¾ s later takes its place. A body traded away is lost: 1 s later an echo stalls there, and you lose the attempt. Stalled echoes are stone: never traded. A lone hit makes them dodge-swap.',
  },
  'coordinated-strike': {
    title: 'Coordinated strike',
    body: 'Two bodies, one act: hit both masks inside half a second (30 ticks) while they glow gold, and two seals break. One mask alone only makes them laugh and dodge. Masks open after a toss, in a fumble (an ankle tied to a post when they try to swap) and in a tangle (Bind their ankles together). Watch the jingle-ball rings: they land where you stood.',
  },
  'feral-beam': {
    title: 'Feral Beam',
    body: 'The Shepherd’s eye-lantern lights a band along the floor. Stand in it for ¾ s and you’re taken: an echo turns Feral and hunts, and you lose the attempt (that echo turns there). A ring fills while you’re in it. Leave it, get 80 px up (a perch, a jump) or behind stone and it empties. Put the lantern out and the beam goes dark.',
  },
  stutter: {
    title: 'Stutter',
    body: 'Every note the masks sing snaps each echo back half a second, and it replays it: 0.5 s of its schedule gone per note (a chord, 1 s). An echo that steps on a plate less than 0.5 s before a note is pulled off it. An echo that fires less than 0.5 s before a note fires again. You are the present: you never stutter.',
  },
  'hymn-order': {
    title: 'Hymn order',
    body: 'The wall shows the verse. A singing mouth takes an arrow only if it is the next glyph: it falls silent. Hit the wrong one and it’s a Discord: the silenced masks wake and shards fly. Once one is silent the hymn won’t wait: miss the next line’s note and the verse starts over. Double stitches take an arrow and its echo.',
  },
  'hymn-staff': {
    title: 'The Hymn Staff',
    body: 'Under the boss bar: this bar’s 8 beats and who sings them. While you can still record, the ▼ marks show the same notes in that recording’s own clock, each one earlier by every snap before it. Stand still on your plate by its ▼, and loose just before it for a double shot.',
  },
  'slow-field': {
    title: 'Slow pools',
    body: 'Violet water runs echoes on a half clock: one step every second tick. A wading echo falls behind its own memory; its drift ghost shows, and a second later it stalls where it is. You are the present: you wade at full speed. Keep echoes on the banks, over beams or in drained basins.',
  },
  hijack: {
    title: 'Hijack',
    body: 'The Echo Thief steals your newest echo he can see (slot 2 first) and walks it on a violet thread: its recording pauses. Stagger him and every thread snaps; his puppets stall where they stand. Out of his sight, an echo is safe.',
  },
  'sluice-gate': {
    title: 'Sluice gates',
    body: 'Hook a sluice’s brass handle and reel it to the end of its slot: the sluice opens and the lock fills (or drains). It stays open only while a chain holds the handle: tie it off at the post. The lower gate is shut while the sluice is open, the upper gate only opens then, so nobody inside a lock can work its sluice.',
  },
  water: {
    title: 'Water',
    body: 'Jump to swim a stroke, as often as you like. Under water you fall slowly and move slower, and you never drown. A stroke at the surface lifts you onto a ledge about a crate’s height up, no higher.',
  },
  tide: {
    title: 'The tide',
    body: 'The water rises and falls on a steady clock, the same in every replay. The gauge shows where it is. Wait for high water to float up to a ledge.',
  },
  buoyancy: {
    title: 'Wood floats, iron sinks',
    body: 'A wooden crate floats on the surface and rides the tide, carrying whoever stands on it. Iron sinks to the bottom and holds a plate there; wood just floats off it.',
  },
  'chain-ii-strength': {
    title: 'Longreach Links',
    body: 'Chain II reaches 280 px and pulls with twice the strength: reel an iron crate and it comes to you, instead of hauling you to it.',
  },
  'water-current': {
    title: 'Currents',
    body: 'Flowing water pushes swimmers and floating crates along. A crate drifts until a wall stops it, carrying its riders. A current faster than you swim needs a haul on your chain.',
  },
  'rising-water-escape': {
    title: 'Rising water',
    body: 'The flood climbs at a steady speed, the same in every replay: the marks on the wall show where it will be each second. Live water shatters any echo it reaches, so a job low down lasts only until the water gets there. A floating crate rides it up, and whoever stands on it stays dry.',
  },
  'crystal-prism': {
    title: 'Crystal prisms',
    body: 'A beam that reaches a prism leaves along its bright spoke. Every arrow turns it one spoke clockwise. A chain reel on its brass collar turns it one spoke toward you: from the left, counter-clockwise. Turned toward whoever shot it, it shoots back.',
  },
  'beam-receiver': {
    title: 'Beam receivers',
    body: 'A brass lens holds its circuit while a live beam shines into its face, like a plate held down. Short the beam and it goes dark.',
  },
  gloom: {
    title: 'Gloom',
    body: 'In the dark you see the rock but not what kills you: spikes, beams and enemies show only near a light. You and every echo carry a small glow. A sentinel shows only its red eye, which shuts while it sleeps. Anything you have lit once stays chalked.',
  },
  'lantern-crystal': {
    title: 'Lantern crystals',
    body: 'Shoot a lantern crystal and it lights everything around it for 6 s. Shoot it again to restart the 6 s. The arrow drops beneath it, and an echo that shoots one lights the way for everyone after it.',
  },
  'gear-hound': {
    title: 'Gear hounds',
    body: 'A hound sees along its red wedge. It growls for half a second, then charges: wood smashes, iron and stone daze it for 1.5 s. It leaps at anyone above and ahead of it, so stay behind its back. Tied to a post, it gnaws free only while it strains. It ignores corrupted echoes.',
  },
  'iron-rook': {
    title: 'Iron rooks',
    body: 'A rook marches and turns at walls. Anyone in front of it, or over it, sees the mace glow for 0.75 s, then it falls. One chain on its back ring parks it until the chain snaps. Two chains pulling from behind topple it: for 5 s it lies as a block you can climb, and it weighs two bodies on a plate.',
  },
  'updraft-vent': {
    title: 'Updraft vents',
    body: 'Walk onto a grate and the warm air lifts you to the top of its column, where you bob. You can’t jump while you float: step sideways to leave it. It lifts wooden crates and loose arrows too, but not iron, stone or anything Medium, like a feral. Your chain can’t hoist a load from the air: what you hook below you holds you at the chain’s length.',
  },
  'rolling-boulder': {
    title: 'Rolling boulders',
    body: 'Walk through its wire and the boulder rolls after you at a little under your speed: any wait is fatal. Jump the wire to leave it be. It stops for good at a wall, a shut gate, a statue, a frozen echo or iron, and then it is a block you can climb. Wood it crushes. Nothing lives under it, unless you are in a pit it rolls over.',
  },
  'bolt-turret': {
    title: 'Bolt turrets',
    body: 'A turret shoots the nearest body it can see inside its red circle: its sight holds 1 s, then the bolt follows its mark. A Stun Arrow on it darkens it 2.5 s. Wood stops bolts but not sight. Hook its tail ring while it watches someone else and tie it to a post: it fires along that line every 2.5 s.',
  },
  'bloom-platform': {
    title: 'Night blooms',
    body: "An open bloom is a floor. Its petals tremble for half a second before it closes, and then it drops you. An arrow snaps an open bloom shut for 2 s, and whatever stands on it falls. A shut bud is a wall to arrows, bolts, hooks and a turret's eye. Nothing stands on its round tip: bodies slide off to either side.",
  },
  'ice-floor': {
    title: 'Black ice',
    body: 'On ice you speed up and slow down slowly: let go at a run and you slide about two tiles. You can not feather an edge. Commit to the jump. A wall stops you dead.',
  },
  'ice-block': {
    title: 'Ice blocks',
    body: 'A block of ice weighs a plate like a body. Push it on ice and it leaves at your speed and keeps going until something stops it. Off the ice it stops dead.',
  },
  curling: {
    title: 'Curling',
    body: 'A sliding block that strikes a resting one stops dead, and the one it hit slides on at the same speed. The block you push is not the one that ends up on the plate.',
  },
  'heavy-arrow': {
    title: 'Heavy Arrow',
    body: 'Press {swap} for the iron-headed arrow. It shatters ice, glass and cracked walls, and knocks small and medium foes back two tiles: on ice they keep sliding. One that breaks something is spent.',
  },
  'chain-bind': {
    title: 'Bind',
    body: 'Hook one thing, then tap again: a second hook flies (Jump aims it 45° up) and binds the two. The link is as long as the chain you paid out, so stand between them for a taut link. It holds on its own, and your chain is spent until anyone taps at either end.',
  },
  'quick-release': {
    title: 'Quick-Release',
    body: 'Hold CHAIN for half a second with nothing in hand and your tied or bound chain lets go wherever it is and zips home. A tap still unties a knot beside you.',
  },
  'drive-gear': {
    title: 'Drive gears',
    body: 'Hook a brass rim ring and tie or bind it: the gear stops where the chain goes taut. Taut chains add up (a tie or bind 2, a winch with its treadle held 4). Short of the number on its dial, every chain on it glows red and snaps in 2 s. At the number it is halted for good. The small governor opens its gate whenever it stands still.',
  },
  'phase-layers': {
    title: 'Phase layers',
    body: 'She lives in two layers. NOW (solid, violet): only you can touch her, and her orbs hunt only you. ECHO (see-through, cyan): only your echoes can touch her, and her wail takes only echoes. The chip under the boss bar and the ring under her say which. A run you record is NOW while you play it and ECHO when it replays.',
  },
  'layer-matched-hits': {
    title: 'Layer-matched hits',
    body: 'Your arrows and hooks touch her only in the NOW layer; your echoes’ only in the ECHO layer. The other layer’s pass straight through her with a shimmer. Recording an echo, a shot that would land on her echo-self flashes cyan: on replay it will.',
  },
  'torn-state': {
    title: 'The torn state',
    body: 'Chains, binds, posts and the bell belong to the world, so to both layers. Tie her train ring to a post and she can’t change layer: at her next phase change she is torn, her solid self and her echo-self side by side, both veil-pins open. You hit the solid pin, an echo the ghost pin, within half a second.',
  },
  'bell-ring-out': {
    title: 'Bell ring-out',
    body: 'Ring the wedding bell (an arrow, a chain yank or a jump into it) while her ECHO self is within 160 px of it and the ring calls her into the NOW layer with her veil torn away: 2 s for your shot. It snaps her dance partner’s thread too. Too far, and the bell’s reach flashes on the floor.',
  },
  'arrow-catch': {
    title: 'Arrow catch',
    body: 'He catches the first arrow that enters the ring around him while a hand is free (white), and throws it back 0.6 s later at where its archer stood: shoot, then move. Then his hands reset (grey, 0.4 s): an arrow from another bow that arrives in time gets through to his open mainspring. A second arrow from the same bow is swatted aside. Tie the hand that holds an arrow (its brass cuff shows) to a post and it can’t catch or throw.',
  },
  'lag-hex': {
    title: 'Lag Hex',
    body: 'He points at the nearest echo within his violet ring (in phase 3 the two nearest) and, 0.75 s later, it runs at half speed for 4 s: it moves every other tick and its recording waits, so it ends up 2 s late with no drift. You are never hexed, but a recording you make can be when it replays: keep echoes out of the ring when he points, or plan for the delay.',
  },
  prophecy: {
    title: 'Prophecy',
    body: 'She can’t read you, only your echoes: each will do exactly what it did. She marks where an echo’s recording puts it 2 s on (3 s in phase 3), a dotted line from the echo to its mark, and her lance falls there. An echo on its mark is struck, and so is anyone standing in the mark. Once a cycle she marks where you stand, too: move.',
  },
  'broken-prophecy': {
    title: 'Broken prophecy',
    body: 'Change the world after you record: close the gate in front of an echo, or let a stalled echo block the next. An echo more than 48 px off its mark when the lance falls breaks her prophecy: she staggers and her dials glow gold, open to arrows. Stalled before her strike, it’s a snag break; two at one strike, a double paradox. She never reads an echo that proved her wrong again, unless a Resonance Arrow wakes it.',
  },
  'eclipse-cycle': {
    title: 'The eclipse',
    body: 'The dial up top is the sky. In the light, static fills an echo’s ring at the usual rate (1 s to fracture). In the indigo dark it fills twice as fast (0.5 s) and every clarity lamp goes out, so a stalled echo stays stone until the light returns; then a lamp over it frees it in 0.5 s. You are immune; your echoes live under the sky you recorded them in.',
  },
  'the-four-hours': {
    title: 'The four hours',
    body: 'His chest clock opens only in the hour’s windows, and each hour’s power can be turned on him. Frozen: an echo frozen in his heartbeat pendulum’s arc jams it. Rewound: an arrow in flight 3 s before a rewind flies again. Hasted: tie his staff ring in the wind-up and he can’t haste. Last: an arrow an echo looses just before the Last Hour is loosed again on every chime. Arrows are few (one each; two in the Rewound Hour), so every echo counts.',
  },
  'multi-boss': {
    title: 'Reprise rules',
    body: 'Each warden is a memory of the fight you won, and each Break wants the tool it never faced. The Lagwarden: tie his lantern cuff in a wind-up and his stop freezes him, not your echoes. The Gaoler: Bind his two flails to each other (he can’t shear that). The Matron: a Heavy Arrow into her heartglass while she reels.',
  },
  encore: {
    title: 'The encore',
    body: 'All three at once. A hit on one warden only staggers it. Strike the Lagwarden’s dial (level, in a wind-up), the Gaoler’s keyhole (flails bound) and the Matron’s back face (in a volley) within one second of each other, and every seal breaks together.',
  },
};

/** How a clone died, for its HUD slot. */
const FATE_SLOTS: Record<
  Exclude<CloneFate, 'active'>,
  { title: string; icon: string }
> = {
  shattered: {
    title: 'Shattered on a laser (shorted it out)',
    icon: mechIcon('<path d="M9.5 1L3.5 9h4l-1 6 6-8h-4l1-6z"/>', true),
  },
  petrified: {
    title: 'Turned to stone (a step you can stand on)',
    icon: mechIcon(
      '<path d="M3 13.5L4.5 5 8 2.5 11.5 5l1.5 8.5z" fill="currentColor"/>'
    ),
  },
  devoured: {
    title: 'Eaten by a sentinel (it fell asleep)',
    icon: mechIcon('<path d="M4 4h5L4 9.5h5M9.5 8h3.5l-3.5 4.5h3.5"/>'),
  },
  lost: {
    title: 'Fell into the abyss',
    icon: mechIcon('<path d="M4 4l8 8M12 4l-8 8"/>'),
  },
  absorbed: {
    title: 'Taken by the Last Echo',
    icon: mechIcon(
      '<path d="M8 2v5M5 4.5L8 7.5 11 4.5M3 9.5c1.5 3 8.5 3 10 0" />'
    ),
  },
  shot: {
    title: 'Shot by an arrow (it took the hit for you)',
    icon: mechIcon(
      '<path d="M2 14L13 3M13 3H8.5M13 3v4.5M2 14l2.5-.5L2.5 12z"/>'
    ),
  },
  drained: {
    title: 'Drained to sand by the Hourglass Leech',
    icon: mechIcon('<path d="M4 2h8M4 14h8M5 2c0 4 6 4 6 6s-6 2-6 6M11 2c0 4-6 4-6 6s6 2 6 6"/>'),
  },
};

const DIFFICULTY_TIERS = ['Novice', 'Adept', 'Expert', 'Master'];

/**
 * The campaign and the dailies both run gentlest to hardest, so their
 * quarters are the tiers. Player-made chambers are ranked by how many
 * clones they need.
 */
const difficultyTier = (level: LevelDef): number => {
  for (const list of [LEVELS, DAILY_LEVELS]) {
    const idx = list.findIndex((l) => l.id === level.id);
    if (idx !== -1) return Math.min(3, Math.floor((idx * 4) / list.length));
  }
  return Math.min(3, Math.max(0, level.maxClones));
};

/** The three gentlest dailies (the first in the order) are the starter drills. */
const isStarterDaily = (levelId: string): boolean =>
  DAILY_LEVELS.slice(0, 3).some((l) => l.id === levelId);

const STAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;

/** The Devvit context is only injected inside Reddit; stay safe in local previews. */
const subredditName = (): string => context?.subredditName ?? 'ReplayRiot';

export class GameUI {
  private root: HTMLElement;
  private modalContainer: HTMLElement;

  // Live HUD elements
  private clonePillsEl: HTMLElement;
  private timerEl: HTMLElement;
  /** Stage 85: key parts held / needed (`keyParts.ts`). */
  private keyPartsEl: HTMLElement;
  /** Daily 39: the sand left in this segment's budget (timed beacons). */
  private sundialEl!: HTMLElement;
  /** Stage 145: each actor's one arrow under a quiver cap (`quiverCap.ts`). */
  private quiverSlateEl: HTMLElement;
  /** Stage 135: the eclipse dial (hidden without an eclipse). */
  private eclipseDial: EclipseDial;
  private bossBarEl: HTMLElement;
  private recordToastTimer: number | null = null;
  /** Beacon stages: segment progress in the bar's centre slot. */
  private segmentBarEl!: HTMLElement;
  private bossBarFor: string | null = null;
  private bossBarState = '';
  private muteBtnEl: HTMLButtonElement;
  private recordCloneBtnEl: HTMLButtonElement;
  private switchHintBannerEl: HTMLElement;
  private replayBannerEl: HTMLElement;
  private replayTextEl: HTMLElement;
  private topBarEl: HTMLElement;
  private bottomBarEl: HTMLElement;
  /** The Meridian Bow (chambers with a quiver): fire and swap arrows. */
  private fireBtnEl!: HTMLButtonElement;
  private swapBtnEl!: HTMLButtonElement;
  /** The Gaol Chain (chambers with a chain kit): throw, tap, hold to reel. */
  private chainBtnEl!: HTMLButtonElement;
  private verifyBannerEl: HTMLElement;
  private hintEl: HTMLElement;
  private hintTimer: number | null = null;
  private relayCalloutEl: HTMLElement;
  private relayCalloutTimer: number | null = null;
  private relayCalloutRaf: number | null = null;
  private seenRelayCallouts = new Set<string>();
  private coachEl: HTMLElement;
  /** Keyboard: your arrows and the chain's state, beside the timer. */
  private toolPillEl: HTMLElement;
  /** Draws the running chamber small, for lesson pictures (Game scene). */
  private worldCapture:
    | ((
        levelId: string,
        box: WorldBox,
        width: number,
        height: number
      ) => Promise<string | null>)
    | null = null;
  /** Lesson pictures drawn so far, by `levelId:lessonId`. */
  private lessonPics = new Map<string, string>();
  private editorTopEl: HTMLElement;
  private editorBottomEl: HTMLElement;
  private editorStatusEl: HTMLElement;
  private editorToolButtons = new Map<EditorTool, HTMLButtonElement>();
  private editorColorButtons = new Map<EditorColor, HTMLButtonElement>();
  private editorThemeBtn: HTMLButtonElement;
  /** Clone slot index → time its "assist" glow ends (survives HUD rebuilds). */
  private slotAssistUntil = new Map<number, number>();
  /** What dismissing the open modal means (✕, backdrop tap and Esc all agree). */
  private modalDismiss: ((e?: MouseEvent) => void) | null = null;
  /** Listeners a page registered outside itself (removed on close). */
  private modalCleanup: (() => void) | null = null;
  /** Dismissing the open page returns to the main screen (not the run). */
  private returnToMain = false;
  /** Which main screen (mode hub or category picker) a dock modal returns to. */
  private lastChamberCategory: ChamberCategory | null = null;
  /** Where the replay banner's Back goes after the run is restored. */
  private replayBack: (() => void) | null = null;
  private modalOpenedAt = 0;
  /** Collection tab to reopen on (equipping a skin re-renders the page). */
  private collectionTab: 'skins' | 'relics' = 'skins';
  private collectionFilter: 'all' | 'characters' | 'halloween' = 'all';
  /** The briefing's open tab, kept while you stay in that chamber. */
  private briefingTab: { levelId: string; id: string } | null = null;
  /** The settings' open tab. */
  private settingsTab = 'general';

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'rr-ui-layer';
    parent.appendChild(this.root);

    // 1. Top Neon HUD Bar
    const topBar = document.createElement('header');
    topBar.className = 'rr-topbar';
    this.topBarEl = topBar;

    const leftBrand = document.createElement('div');
    leftBrand.className = 'rr-brand-group';

    const logoEl = document.createElement('div');
    logoEl.className = 'rr-logo';
    logoEl.innerHTML = `<span class="rr-logo-main">REPLAY</span><span class="rr-logo-sub"><svg class="rr-logo-streaks" viewBox="0 0 18 14" fill="currentColor" aria-hidden="true"><polygon points="0,2 18,1 16,3.5 3,3.5"/><polygon points="2,6.5 17,6 15.5,8.5 5,8.5"/><polygon points="5,11 16,10.5 14.5,13 7,13"/></svg><span class="rr-logo-riot-text">RI</span><span class="rr-logo-o" aria-hidden="true"><svg class="rr-logo-runner" viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 3.5c2 0 3.5 1.3 3.5 3.2 0 1.4-.8 2.5-2 3l1.2 2.3 3.1-1.3.7 1.8-3.8 1.8-1.6-2.2-1 2.7 3 2.5-1.1 1.7-3.4-2.3-2.5 3.3-1.8-1.1 2.8-3.9 1-3.3c-1.8.4-3.7.2-5.4-.5l1.2-2.2c1.6.5 3.1.4 4.3-.3l.8-2.2c-.8-.6-1.2-1.5-1-2.5.3-1.6 1.7-2.8 3.2-2.8z"/></svg></span><span class="rr-logo-riot-text">T</span></span>`;
    leftBrand.appendChild(logoEl);

    // Clone slots, then the two run actions they relate to (Record fills a
    // slot, Reset empties them). Chamber selection lives on its own page.
    this.clonePillsEl = document.createElement('div');
    this.clonePillsEl.className = 'rr-clone-pills';
    leftBrand.appendChild(this.clonePillsEl);

    const runActions = document.createElement('div');
    runActions.className = 'rr-run-actions';

    this.recordCloneBtnEl = document.createElement('button');
    this.recordCloneBtnEl.type = 'button';
    this.recordCloneBtnEl.className = 'rr-record-btn';
    this.recordCloneBtnEl.innerHTML = `${SVG_ICONS.rewind}<span class="rr-label-long">Record Clone</span><span class="rr-label-short">Record</span><kbd class="rr-kbd">R</kbd>`;
    this.recordCloneBtnEl.setAttribute('aria-label', 'Record Clone (R)');
    this.recordCloneBtnEl.addEventListener('click', () => {
      gameController.triggerRecordClone();
    });
    runActions.appendChild(this.recordCloneBtnEl);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rr-reset-btn';
    resetBtn.innerHTML = `${SVG_ICONS.reset}<span>Full Reset</span>`;
    resetBtn.title = 'Clear all clones and restart from Attempt 1';
    resetBtn.setAttribute('aria-label', 'Full Reset');
    resetBtn.addEventListener('click', () => {
      gameController.fullResetLevel();
    });
    runActions.appendChild(resetBtn);
    leftBrand.appendChild(runActions);
    topBar.appendChild(leftBrand);

    // Right Actions & Timer
    const rightGroup = document.createElement('div');
    rightGroup.className = 'rr-top-actions';

    this.timerEl = document.createElement('div');
    this.timerEl.className = 'rr-timer-pill';
    this.timerEl.textContent = '00:00.0';
    rightGroup.appendChild(this.timerEl);

    this.toolPillEl = document.createElement('div');
    this.toolPillEl.className = 'rr-timer-pill rr-tool-pill hidden';
    this.toolPillEl.setAttribute('role', 'img');
    rightGroup.appendChild(this.toolPillEl);

    this.keyPartsEl = document.createElement('div');
    this.keyPartsEl.className = 'rr-timer-pill hidden';
    this.keyPartsEl.title = 'Key parts';
    this.keyPartsEl.style.color = '#ffd166';
    rightGroup.appendChild(this.keyPartsEl);

    this.sundialEl = document.createElement('div');
    this.sundialEl.className = 'rr-timer-pill hidden';
    this.sundialEl.title = "Sand left on this segment's sundial";
    this.sundialEl.style.color = '#ffbe0b';
    rightGroup.appendChild(this.sundialEl);

    this.eclipseDial = new EclipseDial();
    rightGroup.appendChild(this.eclipseDial.el);

    this.quiverSlateEl = document.createElement('div');
    this.quiverSlateEl.className = 'rr-timer-pill hidden';
    this.quiverSlateEl.style.gap = '3px';
    this.quiverSlateEl.style.padding = '0 8px';
    this.quiverSlateEl.setAttribute('role', 'img');
    rightGroup.appendChild(this.quiverSlateEl);

    // Navigation (chambers, ranks, create, collection, settings) lives on the
    // main screen; during a run the bar keeps only hints, sound and Home.
    const helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'rr-icon-btn icon-only';
    helpBtn.innerHTML = SVG_ICONS.help;
    helpBtn.title = 'Hints for this chamber';
    helpBtn.setAttribute('aria-label', 'Hints for this chamber');
    helpBtn.addEventListener('click', () => this.openBriefingModal());
    rightGroup.appendChild(helpBtn);

    this.muteBtnEl = document.createElement('button');
    this.muteBtnEl.type = 'button';
    this.muteBtnEl.className = 'rr-icon-btn icon-only rr-hud-action';
    this.muteBtnEl.innerHTML = soundManager.isMuted()
      ? SVG_ICONS.volumeOff
      : SVG_ICONS.volumeOn;
    this.muteBtnEl.title = 'Toggle Sound';
    this.muteBtnEl.addEventListener('click', () => {
      const muted = soundManager.toggleMute();
      this.muteBtnEl.innerHTML = muted
        ? SVG_ICONS.volumeOff
        : SVG_ICONS.volumeOn;
    });
    rightGroup.appendChild(this.muteBtnEl);

    const homeBtn = document.createElement('button');
    homeBtn.type = 'button';
    homeBtn.className = 'rr-icon-btn rr-home-btn';
    homeBtn.innerHTML = `${SVG_ICONS.home}<span>Home</span>`;
    homeBtn.title = 'Main screen: chambers, ranks, create, collection';
    homeBtn.setAttribute('aria-label', 'Home');
    homeBtn.addEventListener('click', () => this.openChambersPage());
    rightGroup.appendChild(homeBtn);

    // Boss chambers: the boss bar sits between the run controls and the
    // timer — its seals break as clones hold the exit switches.
    this.bossBarEl = document.createElement('div');
    this.bossBarEl.className = 'rr-boss-bar hidden';
    topBar.appendChild(this.bossBarEl);
    this.segmentBarEl = document.createElement('div');
    this.segmentBarEl.className = 'rr-segment-bar hidden';
    topBar.appendChild(this.segmentBarEl);

    topBar.appendChild(rightGroup);
    this.root.appendChild(topBar);

    // 2. Floating Switch Prompt / Replay Mode Banner
    this.switchHintBannerEl = document.createElement('div');
    this.switchHintBannerEl.className = 'rr-switch-prompt hidden';
    this.switchHintBannerEl.innerHTML = `${SVG_ICONS.bolt}<span>Switch held! Press <strong>Record Clone</strong> so a clone holds it next attempt.</span>`;
    this.root.appendChild(this.switchHintBannerEl);

    this.replayBannerEl = document.createElement('div');
    this.replayBannerEl.className = 'rr-replay-banner hidden';
    const replayText = document.createElement('span');
    replayText.className = 'rr-banner-text';
    replayText.innerHTML = `${SVG_ICONS.play}<span>Watching replay</span>`;
    this.replayTextEl = replayText;
    const stopReplayBtn = document.createElement('button');
    stopReplayBtn.type = 'button';
    stopReplayBtn.className = 'rr-btn-small-gold';
    stopReplayBtn.innerHTML = `<span>Back</span>`;
    stopReplayBtn.addEventListener('click', () => {
      const back = this.replayBack;
      this.replayBack = null;
      gameController.stopWatchingReplay();
      back?.();
    });
    this.replayBannerEl.appendChild(replayText);
    this.replayBannerEl.appendChild(stopReplayBtn);
    this.root.appendChild(this.replayBannerEl);

    // Creator test-run banner
    this.verifyBannerEl = document.createElement('div');
    this.verifyBannerEl.className = 'rr-replay-banner verify hidden';
    const verifyText = document.createElement('span');
    verifyText.className = 'rr-banner-text';
    verifyText.innerHTML = `${SVG_ICONS.wrench}<span>Test run — escape to unlock Publish</span>`;
    const backToEditorBtn = document.createElement('button');
    backToEditorBtn.type = 'button';
    backToEditorBtn.className = 'rr-btn-small-gold';
    backToEditorBtn.innerHTML = `<span>Back to Editor</span>`;
    backToEditorBtn.addEventListener('click', () =>
      gameController.backToEditor()
    );
    this.verifyBannerEl.appendChild(verifyText);
    this.verifyBannerEl.appendChild(backToEditorBtn);
    this.root.appendChild(this.verifyBannerEl);

    // Short-lived hint pill (e.g. "relay fills the only slot")
    this.hintEl = document.createElement('div');
    this.hintEl.className = 'rr-switch-prompt hint hidden';
    this.root.appendChild(this.hintEl);

    // Golden Relay Ghost & Starter Daily HUD callout (first daily launch)
    this.relayCalloutEl = document.createElement('div');
    this.relayCalloutEl.className = 'rr-relay-callout hidden';
    this.root.appendChild(this.relayCalloutEl);

    // Tutorial coach card
    this.coachEl = document.createElement('div');
    this.coachEl.className = 'rr-coach hidden';
    this.root.appendChild(this.coachEl);

    // Chamber editor chrome (replaces the play HUD while editing)
    this.editorTopEl = document.createElement('div');
    this.editorTopEl.className = 'rr-editor-bar top hidden';
    this.editorBottomEl = document.createElement('div');
    this.editorBottomEl.className = 'rr-editor-bar bottom hidden';
    this.editorStatusEl = document.createElement('div');
    this.editorStatusEl.className = 'rr-editor-status';
    this.editorThemeBtn = document.createElement('button');
    this.buildEditorChrome();

    // 3. Bottom Controls & Mini Progress Timeline
    const bottomBar = document.createElement('footer');
    bottomBar.className = 'rr-bottombar';
    this.bottomBarEl = bottomBar;

    // Left D-Pad (Move Left / Right)
    const dpadGroup = document.createElement('div');
    dpadGroup.className = 'rr-dpad-group';

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'rr-touch-btn';
    leftBtn.innerHTML = SVG_ICONS.left;
    leftBtn.setAttribute('aria-label', 'Move Left');
    this.bindHoldButton(leftBtn, (held) => {
      gameController.virtualLeft = held;
    });

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'rr-touch-btn';
    rightBtn.innerHTML = SVG_ICONS.right;
    rightBtn.setAttribute('aria-label', 'Move Right');
    this.bindHoldButton(rightBtn, (held) => {
      gameController.virtualRight = held;
    });

    dpadGroup.appendChild(leftBtn);
    dpadGroup.appendChild(rightBtn);
    bottomBar.appendChild(dpadGroup);

    // Right Jump Button
    const jumpGroup = document.createElement('div');
    jumpGroup.className = 'rr-jump-group';
    const jumpBtn = document.createElement('button');
    jumpBtn.type = 'button';
    jumpBtn.className = 'rr-touch-btn jump';
    jumpBtn.innerHTML = SVG_ICONS.up;
    jumpBtn.setAttribute('aria-label', 'Jump');
    this.bindHoldButton(jumpBtn, (held) => {
      gameController.virtualJump = held;
    });
    // The Meridian Bow: tap to shoot level, hold to shoot at 45°; swap
    // switches between Stun and Resonance arrows.
    const swapBtn = document.createElement('button');
    swapBtn.type = 'button';
    swapBtn.className = 'rr-touch-btn bow swap hidden';
    swapBtn.setAttribute('aria-label', 'Swap arrows (Q)');
    this.bindHoldButton(swapBtn, (held) => {
      gameController.virtualSwap = held;
    });
    const fireBtn = document.createElement('button');
    fireBtn.type = 'button';
    fireBtn.className = 'rr-touch-btn bow fire hidden';
    fireBtn.setAttribute('aria-label', 'Fire (F): tap level, hold for 45°');
    this.bindHoldButton(fireBtn, (held) => {
      gameController.virtualFire = held;
    });
    this.swapBtnEl = swapBtn;
    this.fireBtnEl = fireBtn;
    // The Gaol Chain: press to throw (with Jump held: 45° up), tap to tie
    // off or let go, hold to reel in.
    const chainBtn = document.createElement('button');
    chainBtn.type = 'button';
    chainBtn.className = 'rr-touch-btn bow chain hidden';
    chainBtn.setAttribute(
      'aria-label',
      'Chain (E): throw, tap to tie off or let go, hold to reel'
    );
    chainBtn.innerHTML = SVG_ICONS.chain;
    this.bindHoldButton(chainBtn, (held) => {
      gameController.virtualChain = held;
    });
    this.chainBtnEl = chainBtn;
    jumpGroup.appendChild(swapBtn);
    jumpGroup.appendChild(fireBtn);
    jumpGroup.appendChild(chainBtn);
    jumpGroup.appendChild(jumpBtn);
    bottomBar.appendChild(jumpGroup);

    this.root.appendChild(bottomBar);
    this.root.appendChild(this.editorTopEl);
    this.root.appendChild(this.editorBottomEl);

    // 4. Modal Overlay Container (supports backdrop click and Escape key to close)
    this.modalContainer = document.createElement('div');
    this.modalContainer.className = 'rr-modal-backdrop hidden';
    this.modalContainer.addEventListener('click', (e) => {
      // Ignore a tap that was already in flight when the modal appeared
      // (common on phones right as a run ends).
      const justOpened = performance.now() - this.modalOpenedAt < 400;
      if (e.target === this.modalContainer && !justOpened) {
        soundManager.playUiClick();
        this.dismissModal(e);
      }
    });
    this.root.appendChild(this.modalContainer);

    window.addEventListener('keydown', (e) => {
      if (
        e.key === 'Escape' &&
        !this.modalContainer.classList.contains('hidden')
      ) {
        soundManager.playUiClick();
        this.dismissModal();
      }
    });

    gameController.onUiUpdate(() => {
      this.refreshStaticHud();
    });
    this.refreshStaticHud();
  }

  private attachModalCloseButton(
    card: HTMLElement,
    onClose?: (e?: MouseEvent) => void
  ): void {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rr-modal-close-btn';
    closeBtn.title = 'Close (Esc)';
    closeBtn.setAttribute('aria-label', 'Close modal');
    closeBtn.innerHTML = SVG_ICONS.close;
    this.modalDismiss = onClose ?? null;
    this.modalOpenedAt = performance.now();
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      soundManager.playUiClick();
      this.dismissModal(e);
    });
    card.appendChild(closeBtn);
  }

  private bindHoldButton(
    btn: HTMLButtonElement,
    onChange: (held: boolean) => void
  ): void {
    const start = (e: Event) => {
      e.preventDefault();
      btn.classList.add('active');
      onChange(true);
    };
    const end = (e: Event) => {
      e.preventDefault();
      btn.classList.remove('active');
      onChange(false);
    };
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointerleave', end);
    btn.addEventListener('pointercancel', end);
  }

  /** The chain button's state: ready, out, tied off, or reforging (a fill). */
  private updateChainButton(sim: SimulationState): void {
    const owner = chainOwner(sim, sim.player);
    const show =
      Boolean(sim.level.chain) &&
      // Stage 37: the chain is the key; no button until it's picked up.
      (!sim.level.chain?.fromKey || sim.keyCollected) &&
      owner !== null &&
      gameController.mode !== 'edit';
    this.chainBtnEl.classList.toggle('hidden', !show);
    if (!show || !owner) return;
    const held = heldChain(sim, sim.player);
    const state =
      owner.status === 'broken'
        ? 'broken'
        : owner.status === 'tied'
          ? 'tied'
          : held?.tension === 'over'
            ? 'over'
            : held
              ? 'out'
              : 'ready';
    if (this.chainBtnEl.dataset.state !== state) {
      this.chainBtnEl.dataset.state = state;
    }
    // Quick-Release: tied, the fill climbs while you hold to recall.
    const recall = recallProgress(sim, sim.player);
    const forge =
      owner.status === 'broken'
        ? `${Math.round((1 - owner.reforge / CHAIN_REFORGE_TICKS) * 100)}%`
        : recall !== null
          ? `${Math.round(recall * 100)}%`
          : '0%';
    if (this.chainBtnEl.style.getPropertyValue('--forge') !== forge) {
      this.chainBtnEl.style.setProperty('--forge', forge);
    }
    // Binding Clasp: the chain paid out, live while you hold it (`bind.ts`).
    const paid = sim.chain?.kit.bind ? paidOut(sim, sim.player) : null;
    const chainHtml =
      paid === null
        ? SVG_ICONS.chain
        : `${SVG_ICONS.chain}<span class="rr-bow-count">${Math.round(paid)}</span>`;
    if (this.chainBtnEl.dataset.html !== chainHtml) {
      this.chainBtnEl.innerHTML = chainHtml;
      this.chainBtnEl.dataset.html = chainHtml;
    }
  }

  /**
   * The keyboard player's readout beside the timer: the loaded arrow and
   * its count, the other arrows you carry, and the chain's state (it
   * fills while the chain reforges). Touch screens show these on their
   * buttons, so CSS hides it there. Runs after `updateChainButton`.
   */
  private updateToolPill(sim: SimulationState): void {
    const editing = gameController.mode === 'edit';
    const bow = sim.level.quiver && !editing ? sim.player.bow : null;
    const chainShown =
      Boolean(sim.level.chain) &&
      (!sim.level.chain?.fromKey || sim.keyCollected) &&
      chainOwner(sim, sim.player) !== null &&
      !editing;
    this.toolPillEl.classList.toggle('hidden', !bow && !chainShown);
    if (!bow && !chainShown) return;
    const parts: string[] = [];
    const said: string[] = [];
    if (bow) {
      const colour = {
        stun: '#cfe8ff',
        resonance: '#c9a7ff',
        anchor: '#e3b85a',
        heavy: '#8fb3d6',
      };
      const name = {
        stun: 'Stun',
        resonance: 'Resonance',
        anchor: 'Anchor',
        heavy: 'Heavy',
      };
      const letter = { stun: 'S', resonance: 'R', anchor: 'A', heavy: 'H' };
      const kinds = ['stun', 'resonance', 'anchor', 'heavy'] as const;
      const others = kinds
        .filter((k) => k !== bow.nocked && bow[k] > 0)
        .map(
          (k) =>
            `<span class="rr-tool-other" style="color:${colour[k]}">${letter[k]}${bow[k]}</span>`
        )
        .join('');
      parts.push(
        `<span class="rr-tool-arrow" style="color:${colour[bow.nocked]}">${SVG_ICONS.bow}${bow[bow.nocked]}</span>${others}`
      );
      said.push(
        `${bow[bow.nocked]} ${name[bow.nocked]} Arrows (F fires, Q swaps)`
      );
    }
    if (chainShown) {
      const state = this.chainBtnEl.dataset['state'] ?? 'ready';
      const forge = this.chainBtnEl.style.getPropertyValue('--forge') || '0%';
      if (parts.length > 0) parts.push('<span class="rr-tool-sep"></span>');
      parts.push(
        `<span class="rr-tool-chain" data-state="${state}" style="--forge:${forge}">${SVG_ICONS.chain}</span>`
      );
      said.push(`Chain ${state} (E)`);
    }
    const html = parts.join('');
    if (this.toolPillEl.dataset['html'] !== html) {
      this.toolPillEl.innerHTML = html;
      this.toolPillEl.dataset['html'] = html;
      const label = said.join(' | ');
      this.toolPillEl.title = label;
      this.toolPillEl.setAttribute('aria-label', label);
    }
  }

  /**
   * Stage 145's quiver chip: under a quiver cap, an arrow glyph per arrow
   * you may hold (tinted by the nocked kind while held, dim once spent),
   * then a dot per echo (tinted while it still holds an arrow).
   */
  private updateQuiverSlate(sim: SimulationState): void {
    const cap = quiverCap(sim.level);
    this.quiverSlateEl.classList.toggle('hidden', cap === null);
    if (cap === null) return;
    const colour = {
      stun: '#cfe8ff',
      resonance: '#c9a7ff',
      anchor: '#e3b85a',
      heavy: '#8fb3d6',
    };
    const name = {
      stun: 'Stun',
      resonance: 'Resonance',
      anchor: 'Anchor',
      heavy: 'Heavy',
    };
    const spent = 'rgba(200, 190, 230, 0.28)';
    const bow = sim.player.bow;
    const left = bow?.capLeft ?? 0;
    const kind = bow?.nocked ?? 'stun';
    const arrows = Array.from({ length: cap }, (_, i) => {
      const c = i < left ? colour[kind] : spent;
      return `<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2 10L9.5 2.5M5.5 2.5h4v4M2 7.5l2.5 2.5" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }).join('');
    const dots = sim.ghosts
      .map((g) => {
        const held = (g.bow?.capLeft ?? 0) > 0;
        const c = held ? colour[g.bow?.nocked ?? 'stun'] : spent;
        return `<i style="width:5px;height:5px;border-radius:50%;background:${c}"></i>`;
      })
      .join('');
    const html = dots ? `${arrows}<i style="width:2px"></i>${dots}` : arrows;
    if (this.quiverSlateEl.dataset.html !== html) {
      this.quiverSlateEl.innerHTML = html;
      this.quiverSlateEl.dataset.html = html;
      const each = cap === 1 ? 'One arrow each' : `${cap} arrows each`;
      const yours = left > 0 ? `${left} ${name[kind]}` : 'spent';
      const label = `${each} (SWAP picks the kind, FIRE spends it). Yours: ${yours}`;
      this.quiverSlateEl.title = label;
      this.quiverSlateEl.setAttribute('aria-label', label);
    }
  }

  /** Quiver readout on the bow buttons: nocked arrow and what's left. */
  private updateBowButtons(sim: SimulationState): void {
    const bow = sim.player.bow;
    const show =
      Boolean(sim.level.quiver) &&
      bow !== null &&
      gameController.mode !== 'edit';
    this.fireBtnEl.classList.toggle('hidden', !show);
    this.swapBtnEl.classList.toggle('hidden', !show);
    if (!show || !bow) return;
    // SWAP shows what it nocks next (Stun → Resonance → Anchor → Heavy).
    const next = nextArrowKind(bow);
    const other =
      next !== bow.nocked ? next : bow.nocked === 'stun' ? 'resonance' : 'stun';
    const letter = { stun: 'S', resonance: 'R', anchor: 'A', heavy: 'H' }[
      other
    ];
    // Anchors: a brass count chip; Heavy Arrows: blue-black iron.
    const brass = (kind: string): string =>
      kind === 'anchor'
        ? ' style="background:#e3b85a"'
        : kind === 'heavy'
          ? ' style="background:#5b7894;color:#eef6ff"'
          : '';
    const fireHtml = `${SVG_ICONS.bow}<span class="rr-bow-count"${brass(bow.nocked)}>${bow[bow.nocked]}</span>`;
    const swapHtml = `${SVG_ICONS.swap}<span class="rr-bow-count"${brass(other)}>${letter}${bow[other]}</span>`;
    if (this.fireBtnEl.dataset.html !== fireHtml) {
      this.fireBtnEl.innerHTML = fireHtml;
      this.fireBtnEl.dataset.html = fireHtml;
    }
    if (this.swapBtnEl.dataset.html !== swapHtml) {
      this.swapBtnEl.innerHTML = swapHtml;
      this.swapBtnEl.dataset.html = swapHtml;
    }
    this.fireBtnEl.classList.toggle('resonance', bow.nocked === 'resonance');
    this.fireBtnEl.classList.toggle('anchor', bow.nocked === 'anchor');
    this.fireBtnEl.classList.toggle('heavy', bow.nocked === 'heavy');
    this.fireBtnEl.classList.toggle('drawn', bow.heldTicks >= 15);
  }

  public refreshStaticHud(): void {
    const lvl = gameController.currentLevel;
    const mode = gameController.mode;
    // Stage 100: slot 1 shows the Memory Echo, as the simulation plays it.
    const ghosts = withLockedSlots(
      lvl,
      gameController.isWatchingReplay
        ? gameController.replayGhostRuns
        : gameController.ghostRuns
    );
    const memorySlots = lockedSlotCount(lvl);
    const relayRun = gameController.isRelayRun();

    const editing = mode === 'edit';
    this.root.classList.toggle('editing', editing);
    // Run controls do nothing useful during a replay (Reset would silently
    // abandon it), so hide them; Back on the replay bar is the way out.
    this.root.classList.toggle('watching', gameController.isWatchingReplay);
    this.topBarEl.classList.toggle('hidden', editing);
    this.bottomBarEl.classList.toggle('hidden', editing);
    this.editorTopEl.classList.toggle('hidden', !editing);
    this.editorBottomEl.classList.toggle('hidden', !editing);
    this.verifyBannerEl.classList.toggle('hidden', mode !== 'verify');
    if (editing) {
      this.refreshEditorChrome();
    }
    this.refreshCoach();
    this.scheduleRelayCallout();
    const boss = lvl.boss?.boss;
    this.bossBarEl.classList.toggle('hidden', !boss || editing);
    // Beacon stages: which segment you're on, beacons behind you lit.
    const segs = !boss && lvl.segments ? lvl.segments : null;
    this.segmentBarEl.classList.toggle('hidden', !segs || editing);
    if (segs) {
      const at = gameController.isWatchingReplay
        ? segs.length - 1
        : gameController.currentSegment;
      const html = `
        <span class="rr-segment-dots">${segs
          .map(
            (_, i) =>
              `<i class="${i < at ? 'done' : i === at ? 'now' : ''}"></i>`
          )
          .join('')}</span>
        <strong>${escapeHtml(segs[at]?.title ?? `Segment ${at + 1}`)}</strong>
        <span class="rr-segment-count">${at + 1}/${segs.length}</span>`;
      if (this.segmentBarEl.dataset.html !== html) {
        this.segmentBarEl.innerHTML = html;
        this.segmentBarEl.dataset.html = html;
      }
    }
    const bossPortraitKey = boss
      ? `${lvl.id}:${Boolean(bossPreviewDataUrls[boss.artFrom ?? boss.id])}`
      : '';
    if (boss && this.bossBarFor !== bossPortraitKey) {
      this.bossBarFor = bossPortraitKey;
      this.bossBarState = '';
      const seals = lvl.lastEcho
        ? LAST_ECHO_PHASE_SEALS * (lvl.segments?.length ?? 3)
        : lvl.copycat
          ? lvl.copycatDuel
            ? COPY_DUEL.seals
            : COPYCAT_TOTAL_SEALS
          : lvl.lagwarden
            ? lagwardenSealCount(lvl)
            : lvl.wraith
              ? wraithSealCount(lvl)
              : lvl.orrery
                ? orrerySealCount(lvl)
                : lvl.stoneheart
                  ? stoneheartSealCount(lvl)
                  : lvl.shacklejaw
                    ? shacklejawSealCount(lvl)
                    : lvl.gaoler || lvl.magnetPrior
                      ? gaolerSealCount(lvl) + magnetPriorSealCount(lvl)
                      : lvl.leech || lvl.hollowTwin
                        ? leechSealCount(lvl) + twinSealCount(lvl)
                        : lvl.bishop || lvl.echoThief || lvl.matron
                          ? bishopSealCount(lvl) +
                            thiefSealCount(lvl) +
                            matronSealCount(lvl)
                          : lvl.abbot || lvl.bellringer
                            ? abbotSealCount(lvl) + bellringerSealCount(lvl)
                            : lvl.collector ||
                                lvl.shepherd ||
                                lvl.jesters ||
                                lvl.choir ||
                                lvl.duchess ||
                                lvl.quickhand ||
                                lvl.sovereign ||
                                lvl.seer ||
                                lvl.reprise
                              ? collectorSealCount(lvl) +
                                shepherdSealCount(lvl) +
                                jestersSealCount(lvl) +
                                choirSealCount(lvl) +
                                duchessSealCount(lvl) +
                                quickhandSealCount(lvl) +
                                sovereignSealCount(lvl) +
                                seerSealCount(lvl) +
                                repriseSealCount(lvl)
                              : lvl.exit.requiredSwitchIds.length +
                                (lvl.exit.requiresKey ? 1 : 0);
      const portrait = bossPreviewDataUrls[boss.artFrom ?? boss.id];
      this.bossBarEl.title = `${boss.name}: ${boss.powerText}`;
      this.bossBarEl.innerHTML = `
        ${portrait ? `<img class="rr-boss-bar-portrait" src="${portrait}" alt="" />` : ''}
        <div class="rr-boss-bar-info">
          <div class="rr-boss-bar-top">
            <strong>${escapeHtml(boss.name)}</strong>
            ${lvl.duchess ? '<span class="rr-duchess-chip" style="font-size:10px;font-weight:900;letter-spacing:.08em;padding:1px 6px;border-radius:8px;margin-left:4px;color:#0b0719"></span>' : ''}
            <span class="rr-boss-bar-status"></span>
          </div>
          <div class="rr-boss-bar-seals">${'<i class="on"></i>'.repeat(seals)}</div>
          ${lvl.choir ? '<canvas class="rr-choir-staff" width="480" height="56" style="width:240px;height:28px;display:block;margin-top:3px"></canvas>' : ''}
        </div>`;
    } else if (!boss) {
      this.bossBarFor = null;
    }
    // Bars may have changed size (editor ↔ play): refit the canvas.
    requestStageLayout();

    // Sleek icon-only Runner & Ghost Capsule
    this.clonePillsEl.innerHTML = '';

    const youIcon = document.createElement('div');
    youIcon.className = 'rr-runner-slot live';
    youIcon.title = 'Active Runner';
    youIcon.innerHTML = SVG_ICONS.runner;
    this.clonePillsEl.appendChild(youIcon);

    for (let i = 0; i < lvl.maxClones; i += 1) {
      const ghost = ghosts[i];
      const slot = document.createElement('div');
      const isMemory = i < memorySlots;
      const isRelay = (relayRun && i === 0) || isMemory;
      slot.className = `rr-runner-slot ghost-${i + 1} ${ghost ? 'filled' : 'empty'}${isRelay ? ' relay' : ''}`;
      slot.title = isMemory
        ? `${ghost?.roleLabel ?? 'First Echo'} (locked): your first echo, from stage 1`
        : isRelay && gameController.relayGhost
          ? `Relay ghost by ${gameController.relayGhost.username} (${ghost?.roleLabel ?? ''})`
          : ghost
            ? ghost.roleLabel
            : 'Time-Clone Slot';
      slot.dataset.slot = String(i);
      if ((this.slotAssistUntil.get(i) ?? 0) > performance.now()) {
        slot.classList.add('assist');
      }
      slot.innerHTML = isMemory
        ? SVG_ICONS.lock
        : isRelay
          ? SVG_ICONS.link
          : ghost
          ? SVG_ICONS.ghost
          : SVG_ICONS.runner;
      // Daily 60: a runner-only chain. Each echo slot wears a greyed-out,
      // crossed chain chip: echoes carry none (`ChainKitDef.runnerOnly`).
      if (lvl.chain?.runnerOnly) {
        slot.classList.add('nochain');
        slot.insertAdjacentHTML(
          'beforeend',
          `<span class="rr-slot-nochain" aria-hidden="true">${SVG_ICONS.chain}</span>`
        );
        slot.title += ' (no chain: only you carry one)';
      }
      this.clonePillsEl.appendChild(slot);
    }
    // Daily 57: Week 9's sealed sockets, brass with a lock (no echo turns).
    for (let i = 0; i < (lvl.sealedSlots ?? 0); i += 1) {
      const sealed = document.createElement('div');
      sealed.className = 'rr-runner-slot sealed';
      sealed.title = 'Sealed: no echo turns in this slot today';
      sealed.innerHTML = SVG_ICONS.lock;
      this.clonePillsEl.appendChild(sealed);
    }
    // Daily 58: no echo slots at all, so Record has nothing to record into.
    this.recordCloneBtnEl.classList.toggle(
      'sealed',
      gameController.echoesSealed()
    );

    if (gameController.isWatchingReplay) {
      this.replayBannerEl.classList.remove('hidden');
    } else {
      this.replayBannerEl.classList.add('hidden');
    }
  }

  public updateLiveFrame(sim: SimulationState, elapsedMs: number): void {
    this.timerEl.textContent = formatTimeMs(elapsedMs);
    const partsNeeded = keyPartsNeeded(sim.level);
    this.keyPartsEl.classList.toggle('hidden', partsNeeded === 0);
    if (partsNeeded > 0) {
      const text = `◆ ${keyPartsTaken(sim)}/${partsNeeded}`;
      if (this.keyPartsEl.textContent !== text) {
        this.keyPartsEl.textContent = text;
      }
    }
    this.updateSundial(sim);
    this.updateBossBar(sim);
    this.updateSlotLag(sim);
    if (sim.leech) this.updateSandBars(sim);
    this.updateBowButtons(sim);
    this.updateQuiverSlate(sim);
    this.eclipseDial.update(sim);
    this.updateChainButton(sim);
    this.updateToolPill(sim);

    // Highlight Record Clone button when player is holding a switch (or took Stage 3's key)
    const playerOnSwitch = playerSwitchId(sim) !== null;
    const stage3KeyHint =
      sim.level.id === 'two-hands-one-door' &&
      sim.keyCollected &&
      sim.ghosts.length === 0;
    const canRecord =
      (playerOnSwitch || stage3KeyHint) &&
      !gameController.isWatchingReplay &&
      gameController.mode !== 'edit' &&
      (gameController.mode === 'tutorial'
        ? gameController.tutorialStep === 'record'
        : gameController.ownCloneSlots() > 0);

    this.recordCloneBtnEl.classList.toggle('pulse-highlight', canRecord);
    // The tutorial coach explains this moment itself.
    this.switchHintBannerEl.classList.toggle(
      'hidden',
      !canRecord || gameController.mode === 'tutorial'
    );
  }

  /**
   * Daily 79: the Abbot's rehearsal shows each echo's lag on its slot: how
   * far it has fallen behind its recording (+4.6s), with an hourglass while
   * the slowtide holds it.
   */
  private updateSlotLag(sim: SimulationState): void {
    if (!sim.level.abbot?.some((p) => p.plants)) return;
    sim.ghosts.forEach((_, i) => {
      const slot = this.clonePillsEl.querySelector<HTMLElement>(
        `.rr-runner-slot[data-slot="${i}"]`
      );
      if (!slot) return;
      const lag = slowLag(sim, i);
      const slowed = echoSlowed(sim, i);
      let chip = slot.querySelector<HTMLElement>('.rr-slot-lag');
      if (lag <= 0 && !slowed) {
        chip?.remove();
        slot.classList.remove('lagging');
        return;
      }
      if (!chip) {
        chip = document.createElement('span');
        chip.className = 'rr-slot-lag';
        slot.appendChild(chip);
        slot.classList.add('lagging');
      }
      const text = `${slowed ? '⧗' : ''}+${(lag / 60).toFixed(1)}s`;
      if (chip.textContent !== text) chip.textContent = text;
      chip.classList.toggle('slowed', slowed);
    });
  }

  /** Timed beacons: the seconds of sand this segment has left. */
  private updateSundial(sim: SimulationState): void {
    const budget = sim.level.segments?.[sim.segment]?.budgetTicks;
    this.sundialEl.classList.toggle('hidden', !budget);
    if (!budget) return;
    const left = Math.max(0, budget - sim.tick);
    const text = `⏳ ${(ticksToMs(left) / 1000).toFixed(1)}s`;
    if (this.sundialEl.textContent !== text) this.sundialEl.textContent = text;
    this.sundialEl.style.color = left < budget / 4 ? '#ff3d5a' : '#ffbe0b';
  }

  /** Boss bar: what the boss is doing right now and which seals still stand. */
  private updateBossBar(sim: SimulationState): void {
    const placement = sim.level.boss;
    if (!placement) return;
    if (sim.lastEcho) {
      this.updateLastEchoBar(sim, sim.lastEcho);
      return;
    }
    if (sim.copycat) {
      this.updateCopycatBar(sim, sim.copycat);
      return;
    }
    if (sim.wraith) {
      this.updateWraithBar(sim);
      return;
    }
    if (sim.orrery) {
      this.updateOrreryBar(sim);
      return;
    }
    if (sim.stoneheart) {
      this.updateStoneheartBar(sim);
      return;
    }
    if (sim.shacklejaw) {
      this.updateShacklejawBar(sim);
      return;
    }
    if (sim.gaoler) {
      this.updateGaolerBar(sim);
      return;
    }
    if (sim.magnetPrior) {
      this.updateMagnetPriorBar(sim);
      return;
    }
    if (sim.leech) {
      this.updateLeechBar(sim);
      return;
    }
    if (sim.hollowTwin) {
      this.updateTwinBar(sim);
      return;
    }
    if (sim.bishop) {
      this.updateBishopBar(sim);
      return;
    }
    if (sim.thief) {
      this.updateThiefBar(sim);
      return;
    }
    if (sim.abbot) {
      this.updateAbbotBar(sim);
      return;
    }
    if (sim.bellringer) {
      this.updateBellringerBar(sim);
      return;
    }
    if (sim.collector) {
      this.updateCollectorBar(sim);
      return;
    }
    if (sim.shepherd) {
      this.updateShepherdBar(sim);
      return;
    }
    if (sim.jesters) {
      this.updateJestersBar(sim);
      return;
    }
    if (sim.choir) {
      this.updateChoirBar(sim);
      return;
    }
    if (sim.duchess) {
      this.updateDuchessBar(sim);
      return;
    }
    if (sim.quickhand) {
      this.updateQuickhandBar(sim);
      return;
    }
    if (sim.sovereign) {
      this.updateSovereignBar(sim);
      return;
    }
    if (sim.reprise) {
      this.updateRepriseBar(sim);
      return;
    }
    if (sim.seer) {
      this.updateSeerBar(sim);
      return;
    }
    if (sim.matron) {
      this.updateMatronBar(sim);
      return;
    }
    const p = placement.boss.power;
    if (p.kind !== 'clone-freeze') return;
    const phase = bossPhaseAt(placement, sim.tick);
    const secs = (ticks: number): string => (ticks / 60).toFixed(1);
    let state = 'calm';
    let status: string;
    if (sim.status === 'escaped') {
      state = 'defeated';
      status =
        sim.lagwarden && !sim.lagwarden.defeated ? 'Phase broken' : 'Defeated!';
    } else if (sim.exitUnlocked) {
      state = 'vulnerable';
      status = 'Seals broken — escape!';
    } else if (phase.kind === 'opening' && sim.ghosts.length > 0) {
      state = 'opening';
      status = `Holding clones — ${secs(phase.ticksLeft)}s`;
    } else if (phase.kind === 'stop') {
      state = 'stop';
      status = `TIME STOP — ${secs(phase.ticksLeft)}s`;
    } else if (phase.kind === 'windup') {
      state = 'windup';
      status = `Time stop in ${secs(phase.ticksLeft)}s`;
    } else {
      const toStop =
        phase.kind === 'calm'
          ? phase.ticksToWindup + p.windupTicks
          : phase.ticksLeft + p.pulseEveryTicks - p.pulseHoldTicks;
      status = `Time stop in ${secs(toStop)}s`;
    }

    // Stage 16: the phase's name, and six seals over three phases.
    const phaseName = sim.lagwarden
      ? sim.level.segments?.[sim.segment]?.title
      : undefined;
    if (phaseName) status = `${phaseName} — ${status}`;
    const intact = sim.lagwarden
      ? lagwardenSealsIntact(sim)
      : [
          ...sim.level.exit.requiredSwitchIds.map(
            (id) => !sim.activeSwitches[id]
          ),
          ...(sim.level.exit.requiresKey ? [!sim.keyCollected] : []),
        ];
    const key = `${state}|${status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 36: 7 seals over three phases, and what the Knight is doing. */
  private updateStoneheartBar(sim: SimulationState): void {
    const bar = stoneheartBar(sim);
    const intact = stoneheartSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 80: 9 seals over three phases, and what the Echo Thief is doing. */
  private updateThiefBar(sim: SimulationState): void {
    const bar = thiefBar(sim);
    const intact = thiefSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 88: 9 seals over three phases, and what the Abbot is doing. */
  private updateAbbotBar(sim: SimulationState): void {
    const bar = abbotBar(sim);
    const intact = abbotSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 102: 9 seals over three phases, the ring clock and reversals. */
  private updateBellringerBar(sim: SimulationState): void {
    const bar = bellringerBar(sim);
    const intact = bellringerSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 95: 8 seals over three phases, and what the Collector is doing. */
  private updateCollectorBar(sim: SimulationState): void {
    const bar = collectorBar(sim);
    const intact = collectorSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 110: 9 seals over three phases, and what the Shepherd is doing. */
  private updateShepherdBar(sim: SimulationState): void {
    const bar = shepherdBar(sim);
    const intact = shepherdSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 114: 12 seals over three phases, and what the Jesters are doing. */
  /** Stage 118: 12 seals over three verses, and the Hymn Staff. */
  private updateChoirBar(sim: SimulationState): void {
    this.drawHymnStaff(sim);
    const bar = choirBar(sim);
    const intact = choirSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 118: the last ▼ the playhead passed (a soft tick on each). */
  private choirMarkTick = -1;

  /**
   * Stage 118's Hymn Staff: the bar's 8 beats with their glyphs and a
   * playhead; while you can still record, ▼ marks put each note where an
   * echo recorded now will hear it (its own clock), with a soft tick.
   */
  private drawHymnStaff(sim: SimulationState): void {
    const canvas = this.bossBarEl.querySelector<HTMLCanvasElement>(
      '.rr-choir-staff'
    );
    const ctx = canvas?.getContext('2d');
    const staff = choirStaff(sim);
    if (!canvas || !ctx || !staff) return;
    const w = canvas.width;
    const h = canvas.height;
    const cell = w / staff.beats.length;
    ctx.clearRect(0, 0, w, h);
    staff.beats.forEach((b, k) => {
      const x = k * cell;
      ctx.fillStyle =
        b.kind === 'amen'
          ? 'rgba(255,209,102,0.45)'
          : b.kind === 'chorus'
            ? 'rgba(255,48,72,0.35)'
            : b.kind === 'refrain'
              ? 'rgba(255,176,46,0.35)'
              : b.kind === 'rest' || b.kind === 'silent'
                ? 'rgba(255,255,255,0.06)'
                : 'rgba(56,224,255,0.22)';
      ctx.fillRect(x + 2, 2, cell - 4, 30);
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = b.kind === 'silent' ? 'rgba(255,255,255,0.3)' : '#fff';
      const text =
        b.kind === 'chorus'
          ? '✕'
          : b.glyphs.map((g) => CHOIR_GLYPH_ICON[g]).join('');
      ctx.fillText(text, x + cell / 2, 18);
    });
    const span = cell * staff.beats.length;
    const toX = (tick: number): number =>
      ((tick - staff.barAt) / staff.barTicks) * span;
    const recording =
      !gameController.isWatchingReplay && gameController.ownCloneSlots() > 0;
    // A new attempt starts its clock over.
    if (staff.playhead < this.choirMarkTick) this.choirMarkTick = -1;
    if (recording) {
      ctx.fillStyle = '#ff6fcf';
      for (const m of staff.echoMarks) {
        if (m.at < staff.barAt || m.at >= staff.barAt + staff.barTicks) continue;
        const x = toX(m.at);
        ctx.beginPath();
        ctx.moveTo(x - 7, 36);
        ctx.lineTo(x + 7, 36);
        ctx.lineTo(x, 50);
        ctx.closePath();
        ctx.fill();
      }
      const passed = staff.echoMarks.filter((m) => m.at <= staff.playhead);
      const last = passed.length ? passed[passed.length - 1]!.at : -1;
      if (last > this.choirMarkTick && staff.playhead - last < 3) {
        soundManager.playClockTick();
      }
      this.choirMarkTick = Math.max(this.choirMarkTick, last);
    }
    if (staff.playhead >= staff.barAt) {
      const x = toX(staff.playhead);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 1.5, 0, 3, h);
    }
  }

  /** Stage 126: 12 seals over three phases, and the NOW / ECHO chip. */
  /** Stage 142: 12 seals over three phases, and what the Seer foresees. */
  private updateSeerBar(sim: SimulationState): void {
    const bar = seerBar(sim);
    const intact = seerSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 146: 12 seals over four phases, and what the wardens are doing. */
  private updateRepriseBar(sim: SimulationState): void {
    const bar = repriseBar(sim);
    const intact = repriseSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 149: 12 seals over four hours, and what the hour is doing. */
  private updateSovereignBar(sim: SimulationState): void {
    const bar = sovereignBar(sim);
    const intact = sovereignSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 134: 12 seals over three phases, and what the Regent is doing. */
  private updateQuickhandBar(sim: SimulationState): void {
    const bar = quickhandBar(sim);
    const intact = quickhandSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  private updateDuchessBar(sim: SimulationState): void {
    const bar = duchessBar(sim);
    const intact = duchessSealsIntact(sim);
    const chip = duchessChip(sim);
    const key = `${bar.state}|${bar.status}|${chip}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    const chipEl =
      this.bossBarEl.querySelector<HTMLElement>('.rr-duchess-chip');
    if (chipEl) {
      const look: Record<string, [string, string]> = {
        now: ['NOW', '#b38cff'],
        echo: ['ECHO', '#38e0ff'],
        sweep: ['PHASING', '#9aa3b5'],
        torn: ['TORN', 'linear-gradient(90deg,#b38cff,#38e0ff)'],
        both: ['NOW / ECHO', 'linear-gradient(90deg,#b38cff 50%,#38e0ff 50%)'],
      };
      const [text, bg] = chip ? (look[chip] ?? ['', 'none']) : ['', 'none'];
      chipEl.textContent = text;
      chipEl.style.background = bg;
      chipEl.style.display = text ? 'inline-block' : 'none';
    }
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  private updateJestersBar(sim: SimulationState): void {
    const bar = jestersBar(sim);
    const intact = jestersSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 73: 9 seals over three phases, and what the Matron is doing. */
  private updateMatronBar(sim: SimulationState): void {
    const bar = matronBar(sim);
    const intact = matronSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 66: 6 seals over three phases, and what the Bishop is doing. */
  private updateBishopBar(sim: SimulationState): void {
    const bar = bishopBar(sim);
    const intact = bishopSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 58: 7 seals over three phases, and what the Leech is doing. */
  private updateLeechBar(sim: SimulationState): void {
    const bar = leechBar(sim);
    const intact = leechSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 62: 4 seals over two phases, and what the Hollow Twin is doing. */
  private updateTwinBar(sim: SimulationState): void {
    const bar = twinBar(sim);
    const intact = twinSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 58: each echo's HUD slot drains like sand as its recording plays. */
  private updateSandBars(sim: SimulationState): void {
    sim.ghosts.forEach((ghost, i) => {
      const slot = this.clonePillsEl.querySelector<HTMLElement>(
        `.rr-runner-slot[data-slot="${i}"]`
      );
      if (!slot) return;
      const pct = ghost.alive ? Math.round(leechSandLeft(sim, i) * 100) : 0;
      const fill = `linear-gradient(to top, rgba(227, 184, 90, 0.55) ${pct}%, transparent ${pct}%)`;
      if (slot.dataset.sand === String(pct)) return;
      slot.dataset.sand = String(pct);
      slot.style.backgroundImage = fill;
    });
  }

  /** Stage 51: 7 seals over three phases, and what the Prior's breath is doing. */
  private updateMagnetPriorBar(sim: SimulationState): void {
    const bar = magnetPriorBar(sim);
    const intact = magnetPriorSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 44: 6 seals over three phases, and what the Gaoler is doing. */
  private updateGaolerBar(sim: SimulationState): void {
    const bar = gaolerBar(sim);
    const intact = gaolerSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 41: 6 seals over three phases, and what Shacklejaw is doing. */
  private updateShacklejawBar(sim: SimulationState): void {
    const bar = shacklejawBar(sim);
    const intact = shacklejawSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 23: 6 seals over three phases, and what the Archer is doing. */
  private updateOrreryBar(sim: SimulationState): void {
    const bar = orreryBar(sim);
    const intact = orrerySealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 30: 7 seals over three phases, and the rewind clock. */
  private updateWraithBar(sim: SimulationState): void {
    const bar = wraithBar(sim);
    const intact = wraithSealsIntact(sim);
    const key = `${bar.state}|${bar.status}|${intact.map(Number).join('')}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${bar.state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = bar.status;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 8: 8 seals over three phases, and what the Automaton is doing. */
  private updateCopycatBar(sim: SimulationState, cc: CopycatState): void {
    if (cc.duel) {
      this.updateCopyDuelBar(sim, cc);
      return;
    }
    const secs = (ticks: number): string => (ticks / 60).toFixed(1);
    const phaseName = COPYCAT_PHASE_NAMES[cc.phase] ?? '';
    const ai = cc.afterimage;
    let state = 'calm';
    let status: string;
    if (cc.mode === 'defeated') {
      state = 'defeated';
      status = sim.status === 'escaped' ? 'Out of step' : 'Down for good — walk out';
    } else if (sim.status === 'escaped') {
      state = 'defeated';
      status = 'Phase broken';
    } else if (cc.mode === 'falling' || cc.mode === 'down') {
      state = 'vulnerable';
      status = 'Down the hatch';
    } else if (cc.mode === 'emerging') {
      status = 'Climbing out of its cog';
    } else if (ai && sim.tick < ai.strikeAt) {
      state = 'windup';
      status = 'AFTERIMAGE!';
    } else if (cc.phase >= 2) {
      status = 'One second behind — its touch kills';
    } else {
      status = `Afterimage in ${secs(ticksToAfterimage(cc.phase, sim.tick))}s`;
    }
    const broken = copycatSealsBefore(cc.phase) + cc.sealsBroken;
    const intact = Array.from(
      { length: COPYCAT_TOTAL_SEALS },
      (_, i) => i >= broken
    );
    const key = `${state}|${phaseName}|${status}|${broken}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = `${phaseName} — ${status}`;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /**
   * Daily 43: who holds the copy thread and how long their recording has
   * left (the face opens when it runs out), or the open face's countdown.
   */
  private updateCopyDuelBar(sim: SimulationState, cc: CopycatState): void {
    const secs = (ticks: number): string => (ticks / 60).toFixed(1);
    const who = (idx: number): string => (idx < 0 ? 'you' : `echo ${idx + 1}`);
    let state = 'calm';
    let status: string;
    if (cc.mode === 'defeated') {
      state = 'defeated';
      status = 'Collapsed — walk out';
    } else if (cc.mode === 'falling') {
      state = 'vulnerable';
      status = cc.duel?.lit ? 'Into the lit furnace!' : 'Into the furnace';
    } else if (cc.mode === 'emerging') {
      status = 'Reassembling — face shut';
    } else if (duelFaceOpen(sim, cc)) {
      state = 'vulnerable';
      const left = (cc.duel?.rethreadUntil ?? sim.tick) - sim.tick;
      status = `FACE OPEN ${secs(left)}s — thread to ${who(cc.leader)}`;
    } else {
      const left = duelTicksLeft(sim, cc.leader);
      status =
        cc.leader < 0
          ? 'Copying you'
          : `Copying ${who(cc.leader)} — ${secs(left)}s left`;
    }
    const broken = cc.sealsBroken;
    const intact = Array.from(
      { length: COPY_DUEL.seals },
      (_, i) => i >= broken
    );
    const key = `${state}|${status}|${broken}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = `Copy Thread — ${status}`;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Stage 150: 12 seals over three phases, and what's coming next. */
  private updateLastEchoBar(sim: SimulationState, le: LastEchoState): void {
    const secs = (ticks: number): string => (ticks / 60).toFixed(1);
    const nextBeat = (first: number, every: number): number =>
      sim.tick <= first
        ? first - sim.tick
        : (every - ((sim.tick - first) % every)) % every;
    const phaseName = LAST_ECHO_PHASE_NAMES[le.phase] ?? '';
    let state = 'calm';
    let status: string;
    if (sim.status === 'escaped') {
      state = 'defeated';
      status = le.phase >= 2 ? 'Purified' : `${phaseName} — broken`;
    } else if (hourglassOpen(le, sim.tick)) {
      state = 'vulnerable';
      status = `Hourglass open — ${secs(le.hourglassOpenUntil - sim.tick)}s`;
    } else if (le.phase === 0) {
      if (le.grasp) {
        state = 'windup';
        status = 'GRASP!';
      } else {
        const lash = ticksToScarfLash(0, sim.tick);
        status =
          lash <= 60
            ? `Scarf lash in ${secs(lash)}s`
            : `Grasp in ${secs(nextBeat(GRASP.firstTelegraph, GRASP.every))}s`;
      }
    } else if (le.phase === 1) {
      const strain = nextUndertowStrain(le) ?? 'loop';
      const lash = ticksToScarfLash(1, sim.tick);
      const cfg = UNDERTOW[1];
      status =
        lash <= 60
          ? `Scarf lash in ${secs(lash)}s`
          : `Undertow (${strain}) in ${secs(cfg ? nextBeat(cfg.firstAt, cfg.every) : 0)}s`;
      if (le.undertow) state = 'windup';
    } else {
      const breathing = coreBreathing(sim.tick);
      state = breathing ? 'vulnerable' : 'calm';
      status = breathing
        ? 'The core breathes'
        : `Breath in ${secs(ticksToCoreBreath(sim.tick))}s`;
    }
    const broken = sim.segment * LAST_ECHO_PHASE_SEALS + le.sealsBroken;
    const total = LAST_ECHO_PHASE_SEALS * (sim.level.segments?.length ?? 3);
    const intact = Array.from({ length: total }, (_, i) => i >= broken);
    const key = `${state}|${phaseName}|${status}|${broken}`;
    if (key === this.bossBarState) return;
    this.bossBarState = key;
    this.bossBarEl.className = `rr-boss-bar state-${state}`;
    const statusEl = this.bossBarEl.querySelector('.rr-boss-bar-status');
    if (statusEl) statusEl.textContent = `${phaseName} — ${status}`;
    this.bossBarEl
      .querySelectorAll('.rr-boss-bar-seals i')
      .forEach((pip, i) => pip.classList.toggle('on', intact[i] ?? false));
  }

  /** Boss title card when you enter a boss chamber. */
  /**
   * Stage 150's ending, before the victory card: the sea clears, the dawn
   * gate (walk through) and the end. Each plate waits for a tap.
   */
  public playEnding(): Promise<void> {
    return new Promise((resolve) => {
      this.root.querySelector('.rr-ending')?.remove();
      const el = document.createElement('div');
      el.className = 'rr-ending';
      const plates = ['sea-clears', 'dawn-gate', 'the-end'].map((name) => {
        const img = document.createElement('img');
        img.src = `assets/endings/ending-${name}.jpg`;
        img.alt = '';
        el.appendChild(img);
        return img;
      });
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rr-btn-gold rr-ending-btn';
      el.appendChild(btn);
      this.root.appendChild(el);
      const labels = ['Continue', 'Walk through', 'Claim your crown'];
      let step = -1;
      let readyAt = 0;
      const next = (): void => {
        if (performance.now() < readyAt) return;
        step += 1;
        if (step >= plates.length) {
          el.remove();
          resolve();
          return;
        }
        plates.forEach((p, i) => p.classList.toggle('shown', i === step));
        btn.textContent = labels[step] ?? 'Continue';
        btn.classList.remove('shown');
        readyAt = performance.now() + 1200;
        window.setTimeout(() => btn.classList.add('shown'), 1200);
      };
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        soundManager.playUiClick();
        next();
      });
      next();
    });
  }

  public showBossIntro(
    boss: BossDef,
    card?: { kicker: string; title: string; epithet: string; power: string }
  ): void {
    // The boss performs its own entrance on stage, so the card sits in the
    // lower third and slams in on its roar. Multi-phase bosses reuse the
    // card to announce each phase.
    this.showTitleCard(
      {
        kicker: card?.kicker ?? 'Boss',
        title: card?.title ?? boss.name,
        epithet: card?.epithet ?? boss.epithet,
        power: card?.power ?? boss.powerText,
      },
      SVG_ICONS.skull
    );
  }

  /** A lower-third title card (boss entrances, phases and segments). */
  public showTitleCard(
    card: { kicker: string; title: string; epithet: string; power: string },
    icon: string = SVG_ICONS.bolt,
    tone: 'boss' | 'segment' = 'boss'
  ): void {
    this.root.querySelector('.rr-boss-intro')?.remove();
    const intro = document.createElement('div');
    intro.className = `rr-boss-intro ${tone === 'segment' ? 'segment' : ''}`;
    intro.innerHTML = `
      <div class="rr-boss-intro-band">
        <div class="rr-boss-intro-text">
          <span class="rr-boss-intro-kicker">${icon}${escapeHtml(card.kicker)}</span>
          <h2>${escapeHtml(card.title)}</h2>
          <p class="rr-boss-intro-epithet">${escapeHtml(card.epithet)}</p>
          <p class="rr-boss-intro-power">${controlTextHtml(card.power)}</p>
        </div>
      </div>`;
    this.root.appendChild(intro);
    window.setTimeout(() => intro.remove(), 2400);
  }

  private dismissModal(e?: MouseEvent): void {
    const backToMain = this.returnToMain;
    const category = this.lastChamberCategory;
    const onDismiss = this.modalDismiss;
    if (onDismiss) {
      onDismiss(e);
    } else {
      this.closeModal();
    }
    if (backToMain) {
      this.openChambersPage(
        category ? { withSound: false, category } : { withSound: false }
      );
    }
  }

  /** Pages opened from the main screen go back to it when dismissed. */
  public markReturnToMain(): void {
    this.returnToMain = true;
  }

  private openFromMain(open: () => void): void {
    this.closeModal();
    this.returnToMain = true;
    open();
    this.returnToMain = true;
  }

  /**
   * Fresh shell for the next page or modal: drops the previous one's
   * listeners, full-page styling and close behaviour, and pauses the run.
   */
  private beginModal(): void {
    this.hideRelayCallout();
    this.modalCleanup?.();
    this.modalCleanup = null;
    this.modalDismiss = null;
    this.modalContainer.classList.remove('as-page');
    // Opened from the main screen: keep that screen's backdrop.
    this.modalContainer.classList.toggle('from-main', this.returnToMain);
    this.modalContainer.innerHTML = '';
    this.modalContainer.classList.remove('hidden');
    gameController.pausedForModal = true;
  }

  /** Replay bar state: watching, escaped (with the result), or broken. */
  public setReplayResult(
    result:
      | { escaped: true; timeMs: number; attempts: number; stars: number }
      | { escaped: false }
      | null
  ): void {
    this.replayBannerEl.classList.remove('result', 'broken');
    if (!result) {
      this.replayTextEl.innerHTML = `${SVG_ICONS.play}<span>Watching replay</span>`;
      return;
    }
    if (result.escaped) {
      const clones = result.attempts - 1;
      const stars = '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
      this.replayBannerEl.classList.add('result');
      this.replayTextEl.innerHTML = `<span>✓ Escaped — ${(result.timeMs / 1000).toFixed(2)}s, ${clones} clone${clones === 1 ? '' : 's'} — <span class="rr-banner-stars">${stars}</span></span>`;
    } else {
      this.replayBannerEl.classList.add('broken');
      this.replayTextEl.innerHTML = `<span>This replay doesn’t reach the exit (recorded on an older version)</span>`;
    }
  }

  /**
   * Closes Reddit's expanded game view, returning to the post's inline view
   * (the splash with PLAY). Reddit only allows this from a real click, so
   * Esc does nothing here. Outside Reddit's expanded view (local preview)
   * it falls back to resuming the game.
   */
  private leaveToSplash(e?: MouseEvent): void {
    if (!e) return;
    try {
      if (getWebViewMode() === 'expanded') {
        exitExpandedMode(e);
        return;
      }
    } catch (err) {
      console.warn('Could not leave expanded mode:', err);
    }
    this.closeModal();
  }

  public isChambersPageOpen(): boolean {
    return this.modalContainer.querySelector('.rr-chambers') !== null;
  }

  /** Watch a replay; "Back" on the replay banner then runs `back`. */
  private watchReplay(
    levelId: string,
    ghostRuns: GhostRun[],
    inputs: number[],
    back: (() => void) | null,
    shadeInputs?: number[],
    segments?: SegmentRun[]
  ): void {
    this.closeModal();
    this.replayBack = back;
    gameController.startWatchingReplay(
      levelId,
      ghostRuns,
      inputs,
      shadeInputs,
      segments
    );
  }

  /**
   * One-shot Reddit actions (share / post): lock while sending, show a done
   * state, and only re-enable on failure, so a double tap can't post twice.
   */
  private bindOneShot(
    btn: HTMLButtonElement,
    labels: { busy: string; done: string; idle: string },
    action: () => Promise<boolean>,
    messages: { ok: string; fail: string }
  ): void {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.disabled = true;
      btn.innerHTML = `<span>${labels.busy}</span>`;
      void action().then((ok) => {
        if (ok) {
          btn.innerHTML = `<span>✓ ${labels.done}</span>`;
          btn.classList.add('done');
          showToast(messages.ok);
        } else {
          btn.disabled = false;
          btn.innerHTML = `${SVG_ICONS.share}<span>${labels.idle}</span>`;
          showToast(messages.fail);
        }
      });
    });
  }

  public closeModal(): void {
    this.modalDismiss = null;
    this.returnToMain = false;
    this.modalCleanup?.();
    this.modalCleanup = null;
    this.modalContainer.classList.remove('as-page', 'from-main');
    this.modalContainer.classList.add('hidden');
    this.modalContainer.innerHTML = '';
    gameController.pausedForModal = false;
    this.scheduleRelayCallout();
  }

  // Modal 1: Challenge Briefing & How It Works
  public openBriefingModal(): void {
    soundManager.playUiClick();
    gameController.pausedForModal = true;
    const lvl = gameController.currentLevel;

    this.beginModal();

    const card = document.createElement('div');
    card.className = 'rr-modal-card';

    card.innerHTML = `
      <div class="rr-modal-badge">${escapeHtml(cleanDayLabel(lvl.dayLabel))}</div>
      <h2 class="rr-modal-title">${escapeHtml(lvl.title)}</h2>
      <p class="rr-modal-subtitle">${escapeHtml(lvl.subtitle)}</p>
      ${this.renderPostContextHtml(lvl.id)}
    `;
    this.attachModalCloseButton(card);

    // One tab each: the boss, what's new, hints, and the basics with the
    // controls. The boss leads, then what's new.
    const panel = (html: string): HTMLElement => {
      const el = document.createElement('div');
      el.className = 'rr-tab-panel';
      el.innerHTML = html;
      return el;
    };
    const tabs: ModalTab[] = [];
    const bossHtml = this.renderBossHtml(lvl);
    if (bossHtml) {
      tabs.push({
        id: 'boss',
        label: 'Boss',
        panel: panel(bossHtml),
      });
    }
    const lessons = lvl.teaches ?? [];
    if (lessons.length > 0) {
      tabs.push({
        id: 'new',
        label: 'New',
        count: String(lessons.length),
        panel: this.lessonsPanel(lvl),
      });
    }
    if (lvl.hints.length > 0) {
      tabs.push({
        id: 'hints',
        label: 'Hints',
        count: String(lvl.hints.length),
        panel: panel(`
          <div class="rr-hints-box">
            <ul>
              ${lvl.hints.map((h) => `<li>${controlTextHtml(h)}</li>`).join('')}
            </ul>
          </div>`),
      });
    }
    tabs.push({
      id: 'how',
      label: 'How to play',
      panel: panel(`
        <div class="rr-basics">
          <div class="rr-basic">
            <div class="rr-step-num">1</div>
            <strong>Run</strong>
            <p>Hold a plate, find a step, or test a hazard.</p>
          </div>
          <div class="rr-basic">
            <div class="rr-step-num cyan">2</div>
            <strong>Record</strong>
            <p>${controlTextHtml('{record} saves your run as an echo.')}</p>
          </div>
          <div class="rr-basic">
            <div class="rr-step-num purple">3</div>
            <strong>Team up</strong>
            <p>Echoes replay their runs; open the exit together.</p>
          </div>
        </div>
        <div class="rr-hints-box rr-controls-box">
          <div class="rr-hints-header">${touchControls() ? SVG_ICONS.up : SVG_ICONS.keyboard}<span>Controls</span></div>
          ${controlsHtml(lvl)}
        </div>`),
    });
    const remembered =
      this.briefingTab?.levelId === lvl.id ? this.briefingTab.id : '';
    const anchorTabs = this.mountTabs(card, tabs, remembered, (id) => {
      this.briefingTab = { levelId: lvl.id, id };
    });
    this.fillLessonPics(card, lvl);

    const btnRow = document.createElement('div');
    btnRow.className = 'rr-modal-actions';

    const custom = gameController.customLevelFor(lvl.id);
    if (custom && custom.solution.winningInputs.length > 0) {
      const watchSolutionBtn = document.createElement('button');
      watchSolutionBtn.type = 'button';
      watchSolutionBtn.className = 'rr-btn-ghost';
      watchSolutionBtn.innerHTML = `${SVG_ICONS.play}<span>Watch Creator’s Run (spoiler)</span>`;
      watchSolutionBtn.addEventListener('click', () => {
        const toMain = this.returnToMain;
        this.watchReplay(
          custom.id,
          custom.solution.ghostRuns,
          custom.solution.winningInputs,
          () => {
            this.openBriefingModal();
            if (toMain) this.markReturnToMain();
          }
        );
      });
      btnRow.appendChild(watchSolutionBtn);
    }

    if (gameController.mode !== 'tutorial' && gameController.hasTutorial()) {
      const tutorialBtn = document.createElement('button');
      tutorialBtn.type = 'button';
      tutorialBtn.className = 'rr-btn-ghost';
      tutorialBtn.innerHTML = `${SVG_ICONS.reset}<span>Replay Tutorial</span>`;
      tutorialBtn.addEventListener('click', () => {
        this.closeModal();
        gameController.startTutorial();
      });
      btnRow.appendChild(tutorialBtn);
    }

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'rr-btn-gold';
    startBtn.innerHTML = `${SVG_ICONS.play}<span>Start Run</span>`;
    startBtn.addEventListener('click', () => {
      soundManager.playUiClick();
      this.closeModal();
    });
    btnRow.appendChild(startBtn);

    card.appendChild(btnRow);
    this.modalContainer.appendChild(card);
    anchorTabs();
  }

  // Modal 2: Run Failed / Clone Recorded Modal
  public openAttemptRecordedModal(summary: AttemptSummary): void {
    gameController.pausedForModal = true;
    this.beginModal();

    // Daily 58: no echo slots, so a failed run saves nothing: just retry.
    if (gameController.echoesSealed()) {
      this.fillSealedRunFailedCard(summary);
      return;
    }

    const nextAttemptNum = Math.min(
      summary.level.maxClones + 1,
      gameController.ghostRuns.length + 2
    );

    const card = document.createElement('div');
    card.className = 'rr-modal-card fail-card';

    const iconHtml = summary.wasManualRecord
      ? `<div class="rr-skull-badge cyan">${SVG_ICONS.ghost}</div>`
      : `<div class="rr-skull-badge pink">${SVG_ICONS.skull}</div>`;

    const titleText = summary.wasManualRecord
      ? `Attempt ${summary.attemptNumber} Recorded!`
      : `Run Failed`;

    card.innerHTML = `
      ${iconHtml}
      <h2 class="rr-fail-title ${summary.wasManualRecord ? 'cyan' : ''}">${titleText}</h2>
      <p class="rr-fail-reason">${escapeHtml(summary.reason)}</p>
      <div class="rr-saved-pill">
        ✓ Replay saved as Clone (${escapeHtml(summary.recordedGhost.roleLabel)})
      </div>
      <div class="rr-stats-row">
        <span>${SVG_ICONS.steps}${summary.moves} moves</span>
        <span class="rr-sep">|</span>
        <span>${SVG_ICONS.clock}${(summary.timeMs / 1000).toFixed(1)}s</span>
      </div>
    `;

    this.attachModalCloseButton(card, () => {
      this.closeModal();
      gameController.noteDiscardedRun(summary.recordedGhost);
      gameController.restartCurrentAttemptOnly();
    });

    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions vertical';

    const retryWithCloneBtn = document.createElement('button');
    retryWithCloneBtn.type = 'button';
    retryWithCloneBtn.className = 'rr-btn-gold large';
    retryWithCloneBtn.innerHTML = `${SVG_ICONS.fastForward}<span>Spawn Clone & Start Attempt ${nextAttemptNum}</span>`;
    retryWithCloneBtn.addEventListener('click', () => {
      soundManager.playRecordClone();
      this.closeModal();
      gameController.addRecordedGhostAndContinue(summary.recordedGhost);
    });
    actions.appendChild(retryWithCloneBtn);

    const secondaryRow = document.createElement('div');
    secondaryRow.className = 'rr-secondary-row';

    const redoSameBtn = document.createElement('button');
    redoSameBtn.type = 'button';
    redoSameBtn.className = 'rr-btn-ghost';
    redoSameBtn.innerHTML = `${SVG_ICONS.reset}<span>Retry Without Saving</span>`;
    redoSameBtn.addEventListener('click', () => {
      this.closeModal();
      gameController.noteDiscardedRun(summary.recordedGhost);
      gameController.restartCurrentAttemptOnly();
    });
    secondaryRow.appendChild(redoSameBtn);

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'rr-btn-ghost';
    shareBtn.innerHTML = `${SVG_ICONS.share}<span>Share Clone to Reddit</span>`;
    this.bindOneShot(
      shareBtn,
      { busy: 'Sharing…', done: 'Shared', idle: 'Share Clone to Reddit' },
      () =>
        gameController.shareGhostToCommunity(
          summary.recordedGhost,
          `${summary.level.title} — ${summary.recordedGhost.roleLabel}`
        ),
      {
        ok: `Clone shared with r/${subredditName()}!`,
        fail: 'Could not share right now. Try again in a moment.',
      }
    );
    // Draft chambers aren't published yet, so their clones can't be shared.
    if (gameController.mode !== 'verify') {
      secondaryRow.appendChild(shareBtn);
    }

    actions.appendChild(secondaryRow);
    card.appendChild(actions);
    this.modalContainer.appendChild(card);
  }

  /** Daily 58: the failed-run card of a chamber with no echoes (no clone to keep). */
  private fillSealedRunFailedCard(summary: AttemptSummary): void {
    const card = document.createElement('div');
    card.className = 'rr-modal-card fail-card';
    card.innerHTML = `
      <div class="rr-skull-badge pink">${SVG_ICONS.skull}</div>
      <h2 class="rr-fail-title">Run Failed</h2>
      <p class="rr-fail-reason">${escapeHtml(summary.reason)}</p>
      <div class="rr-stats-row">
        <span>${SVG_ICONS.steps}${summary.moves} moves</span>
        <span class="rr-sep">|</span>
        <span>${SVG_ICONS.clock}${(summary.timeMs / 1000).toFixed(1)}s</span>
      </div>
    `;
    const retry = (): void => {
      this.closeModal();
      gameController.restartCurrentAttemptOnly();
    };
    this.attachModalCloseButton(card, retry);
    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions vertical';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'rr-btn-gold large';
    retryBtn.innerHTML = `${SVG_ICONS.reset}<span>No echoes here: Try Again</span>`;
    retryBtn.addEventListener('click', retry);
    actions.appendChild(retryBtn);
    card.appendChild(actions);
    this.modalContainer.appendChild(card);
  }

  // Modal 3: Escaped! Victory & Rewards Modal
  public openVictoryModal(victory: VictorySummary): void {
    ensureRelicPreviewDataUrls();
    ensureSkinPreviewDataUrls(undefined, []);
    gameController.pausedForModal = true;
    this.beginModal();

    const card = document.createElement('div');
    card.className = 'rr-modal-card victory-card';

    const starsHtml = [1, 2, 3]
      .map(
        (n) =>
          `<span class="rr-star ${n <= victory.stars ? 'earned' : 'empty'}">★</span>`
      )
      .join('');

    const relicId = victory.level.rewardRelicId;
    // A refused run (sealed vault, failed replay) earned nothing.
    const relicInfo = relicId && !victory.rejected ? RELIC_META[relicId] : null;
    // Reward skins (stage 150's Crowned Sovereign) are announced here too.
    const newSkin = victory.newlyUnlockedSkin
      ? SKIN_META.find((sk) => sk.id === victory.newlyUnlockedSkin)
      : undefined;

    const dailyLine = (() => {
      if (!victory.daily) return '';
      if (victory.daily.qualified) {
        const rank = victory.daily.rank;
        const board = gameController.daily?.relay
          ? 'Today’s Relay Board'
          : 'Today’s Daily Board';
        return `<div class="rr-result-chip relay">${SVG_ICONS.link}${rank ? `#${rank} of ${victory.daily.runners}` : 'On the board'} — ${board}</div>`;
      }
      return `<div class="rr-result-chip muted">Today’s board only counts runs that keep the relay ghost</div>`;
    })();
    const bossLine = victory.level.boss
      ? `<div class="rr-result-chip boss">${SVG_ICONS.skull}Boss defeated: <strong>${escapeHtml(victory.level.boss.boss.name)}</strong></div>`
      : '';
    const flairLine = victory.flair
      ? `<div class="rr-result-chip flair">${SVG_ICONS.tag}New flair on r/${escapeHtml(subredditName())}: <strong>${escapeHtml(victory.flair)}</strong></div>`
      : '';
    const rejectedLine = victory.rejected
      ? `<div class="rr-result-chip muted">Not saved: ${escapeHtml(victory.rejected)}</div>`
      : '';

    card.innerHTML = `
      <div class="rr-modal-badge">Run Complete — ${escapeHtml(victory.level.title)}</div>
      <h2 class="rr-victory-title">ESCAPED!</h2>
      <div class="rr-stars-row">${starsHtml}</div>
      ${rejectedLine}${bossLine}${dailyLine}${flairLine}

      <div class="rr-victory-metrics">
        <div class="rr-metric-box">
          <small>Attempts</small>
          <strong>${victory.attempts}</strong>
        </div>
        <div class="rr-metric-box">
          <small>Time</small>
          <strong>${(victory.timeMs / 1000).toFixed(2)}s</strong>
        </div>
        <div class="rr-metric-box">
          <small>Moves</small>
          <strong>${victory.moves}</strong>
        </div>
      </div>

      <div class="rr-rewards-grid">
        <div class="rr-reward-item">
          <div class="rr-reward-icon">${SVG_ICONS.gem}</div>
          <strong>+${victory.inkEarned}</strong>
          <small>Spirit Ink</small>
        </div>
        <div class="rr-reward-item">
          <div class="rr-reward-icon">${SVG_ICONS.atlas}</div>
          <strong>+${victory.fragmentEarned}</strong>
          <small>Map Piece</small>
        </div>
        ${
          relicId && relicInfo
            ? `<div class="rr-reward-item highlight">
          ${relicArt(relicId, 'rr-relic-thumb')}
          <strong>${relicInfo.name}</strong>
          <small>${victory.newlyUnlockedRelic ? 'New Relic!' : 'Relic Synced'}</small>
        </div>`
            : ''
        }
        ${newSkin ? `<div class="rr-reward-item highlight"><span class="rr-relic-thumb" data-skin-preview-id="${newSkin.id}"></span><strong>${newSkin.name}</strong><small>New ${newSkin.kind === 'character' ? 'Hero' : 'Skin'}!</small></div>` : ''}
      </div>
    `;

    const victoryDailyIdx = DAILY_LEVELS.findIndex(
      (l) => l.id === victory.level.id
    );
    const victoryCustom = gameController.customLevelFor(victory.level.id);
    const victoryCategory: ChamberCategory =
      victoryDailyIdx !== -1
        ? 'daily'
        : victoryCustom
          ? 'community'
          : 'campaign';

    // Done with this chamber: ✕ / Esc go back to its category picker.
    this.attachModalCloseButton(card, () =>
      this.openChambersPage({ category: victoryCategory })
    );

    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions';

    const watchBtn = document.createElement('button');
    watchBtn.type = 'button';
    watchBtn.className = 'rr-btn-ghost';
    watchBtn.innerHTML = `${SVG_ICONS.play}<span>Watch Replay</span>`;
    watchBtn.addEventListener('click', () => {
      this.watchReplay(
        victory.level.id,
        victory.ghostRuns,
        victory.winningInputs,
        () => this.openVictoryModal(victory),
        victory.shadeInputs,
        victory.segments
      );
    });
    actions.appendChild(watchBtn);

    const postCommentBtn = document.createElement('button');
    postCommentBtn.type = 'button';
    postCommentBtn.className = 'rr-btn-ghost';
    postCommentBtn.innerHTML = `${SVG_ICONS.share}<span>Post Run to Comments</span>`;
    this.bindOneShot(
      postCommentBtn,
      { busy: 'Posting…', done: 'Posted', idle: 'Post Run to Comments' },
      () => gameController.postVictoryComment(victory),
      {
        ok: 'Posted your scorecard to the comments!',
        fail: 'Could not post right now. Try again in a moment.',
      }
    );
    actions.appendChild(postCommentBtn);

    // Share one of *your* clones (never re-share the community relay as yours).
    const relayInputs = gameController.relayGhost?.ghostRun.inputs;
    const ownGhosts = victory.ghostRuns.filter(
      (run) => !relayInputs || run.inputs !== relayInputs
    );
    if (ownGhosts.length > 0) {
      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'rr-btn-ghost';
      shareBtn.innerHTML = `${SVG_ICONS.share}<span>Share Ghost</span>`;
      const firstGhost = ownGhosts[0]!;
      this.bindOneShot(
        shareBtn,
        { busy: 'Sharing…', done: 'Shared', idle: 'Share Ghost' },
        () =>
          gameController.shareGhostToCommunity(
            firstGhost,
            `${victory.level.title} Helper (${firstGhost.roleLabel})`
          ),
        {
          ok: 'Your ghost is live for other Redditors!',
          fail: 'Could not share right now. Try again in a moment.',
        }
      );
      actions.appendChild(shareBtn);
    }

    const campaignIdx = LEVELS.findIndex((l) => l.id === victory.level.id);
    if (victoryDailyIdx !== -1) {
      const nextDaily = DAILY_LEVELS[victoryDailyIdx + 1];
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'rr-btn-gold';
      if (nextDaily) {
        nextBtn.innerHTML = `<span>Next Daily: ${escapeHtml(nextDaily.title)}</span>${SVG_ICONS.play}`;
        nextBtn.addEventListener('click', () => {
          this.closeModal();
          gameController.selectLevel(nextDaily.id);
        });
      } else {
        nextBtn.innerHTML = `${SVG_ICONS.flame}<span>All Daily Challenges</span>`;
        nextBtn.addEventListener('click', () =>
          this.openChambersPage({ category: 'daily' })
        );
      }
      actions.appendChild(nextBtn);
    } else if (campaignIdx === -1) {
      // Player-made chamber: browse more Reddit challenges or build your own.
      const browseBtn = document.createElement('button');
      browseBtn.type = 'button';
      browseBtn.className = 'rr-btn-ghost';
      browseBtn.innerHTML = `${SVG_ICONS.users}<span>Reddit Challenges</span>`;
      browseBtn.addEventListener('click', () =>
        this.openChambersPage({ category: 'community' })
      );
      actions.appendChild(browseBtn);

      const buildBtn = document.createElement('button');
      buildBtn.type = 'button';
      buildBtn.className = 'rr-btn-gold';
      buildBtn.innerHTML = `${SVG_ICONS.create}<span>Build Your Own</span>`;
      buildBtn.addEventListener('click', () => {
        this.closeModal();
        gameController.openEditor();
      });
      actions.appendChild(buildBtn);
    } else {
      // Skips Vaults that are still sealed.
      const nextLevel = LEVELS.slice(campaignIdx + 1).find((lvl) =>
        vaultOpenFor(lvl, gameController.profile)
      );
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'rr-btn-gold';
      if (nextLevel) {
        nextBtn.innerHTML = `<span>Next: ${escapeHtml(nextLevel.title)}</span>${SVG_ICONS.play}`;
        nextBtn.addEventListener('click', () => {
          this.closeModal();
          gameController.selectLevel(nextLevel.id);
        });
      } else {
        // Last campaign chamber: no wrap-around to the tutorial.
        nextBtn.innerHTML = `${SVG_ICONS.atlas}<span>All Chambers</span>`;
        nextBtn.addEventListener('click', () =>
          this.openChambersPage({ category: 'campaign' })
        );
      }
      actions.appendChild(nextBtn);
    }

    card.appendChild(actions);
    this.modalContainer.appendChild(card);
    if (newSkin) {
      refreshSkinArt(card);
      ensureSkinPreviewDataUrls(() => refreshSkinArt(card), [newSkin.id]);
    }
  }

  // Modal 4: Mode Hub & Category Chambers (Campaign, Daily Challenge, Reddit Users)
  /** Chambers to offer for the selected category. */
  private chamberItems(category: ChamberCategory): ChamberItem[] {
    if (category === 'daily') {
      const todayId = gameController.todayDailyLevelId();
      return DAILY_LEVELS.map((level) => {
        if (level.id === todayId) {
          return { level, badge: 'Today’s Daily', tone: 'gold', category };
        }
        const cleared = (gameController.profile.starsByLevel[level.id] ?? 0) > 0;
        if (isStarterDaily(level.id) && !cleared) {
          return { level, badge: 'Starter Drill', tone: 'gold', category };
        }
        return {
          level,
          badge: dailyUsesRelay(level) ? 'Relay Chain' : null,
          tone: 'cyan',
          category,
        };
      });
    }
    if (category === 'community') {
      return gameController.customLevels.map((info) => ({
        level: gameController.resolveLevel(info.id),
        badge:
          info.id === gameController.customLevel?.id
            ? 'This Post'
            : 'Verified',
        tone: 'cyan',
        category,
      }));
    }
    const items: ChamberItem[] = [];
    const newPlayer = gameController.needsTutorial();
    for (const level of LEVELS) {
      if (newPlayer && level.id === TUTORIAL_LEVEL_ID) {
        items.push({ level, badge: 'Start here', tone: 'cyan', category });
      } else {
        items.push({ level, badge: null, tone: 'gold', category });
      }
    }
    return items;
  }

  private buildChamberCard(item: ChamberItem): HTMLElement {
    const { level } = item;
    const profile = gameController.profile;
    const stars = profile.starsByLevel[level.id] ?? 0;
    const cleared = stars > 0;
    const levelNumber = /^Lv (\d+)/.exec(level.dayLabel)?.[1] ?? null;
    const dailyNumber = /^Daily (\d+)/.exec(level.dayLabel)?.[1] ?? null;
    const isCommunity =
      item.category === 'community' || level.id.startsWith(CUSTOM_LEVEL_PREFIX);
    const customInfo = isCommunity
      ? gameController.customLevelFor(level.id)
      : null;
    const region = level.dayLabel.split(/[\u2022\u00b7—]/).pop()?.trim() ?? '';
    const tier = difficultyTier(level);

    const boss = level.boss?.boss ?? null;
    const vaultReq = level.vaultUnlock;
    const goldCount = vaultReq
      ? regionGoldCount(profile.goldFragments, vaultReq.region)
      : 0;
    const vaultLocked = !vaultOpenFor(level, profile);
    const status = item.badge
      ? `<span class="rr-car-badge ${item.tone}">${escapeHtml(item.badge)}</span>`
      : vaultLocked && vaultReq
        ? `<span class="rr-car-badge new" title="Collect ${vaultReq.goldFragments} Gold Fragments in Region ${vaultReq.region} to unseal">Vault (${goldCount}/${vaultReq.goldFragments} Gold)</span>`
        : boss
          ? cleared
            ? '<span class="rr-car-badge cleared">✓ Defeated</span>'
            : `<span class="rr-car-badge boss">${SVG_ICONS.skull}Boss</span>`
          : cleared
            ? '<span class="rr-car-badge cleared">✓ Cleared</span>'
            : '<span class="rr-car-badge new">New</span>';
    const bossPortrait = boss
      ? bossPreviewDataUrls[boss.artFrom ?? boss.id]
      : undefined;
    const bossArt = bossPortrait
      ? `<img class="rr-car-boss" src="${bossPortrait}" alt="" />`
      : '';
    const bossChip = boss
      ? `<span class="rr-car-mech m-boss" title="${escapeHtml(`${boss.name}: ${boss.powerText}`)}">${SVG_ICONS.skull}</span>`
      : '';

    const clones = level.maxClones;
    let mechanics = mechanicsHtmlCache.get(level.id);
    if (mechanics === undefined) {
      mechanics = CHAMBER_MECHANICS.map((m) => ({
        ...m,
        n: m.count(level),
      }))
        .filter((m) => m.n > 0)
        .map(
          (m) =>
            `<span class="rr-car-mech m-${m.id}" title="${m.label}${m.n > 1 ? ` ×${m.n}` : ''}">${m.icon}${m.n > 1 ? `<b>${m.n}</b>` : ''}</span>`
        )
        .join('');
      mechanicsHtmlCache.set(level.id, mechanics);
    }
    const tierBars = [0, 1, 2, 3]
      .map((i) => `<i class="${i <= tier ? 'on' : ''}"></i>`)
      .join('');
    const starSockets = [1, 2, 3]
      .map(
        (n) =>
          `<span class="rr-car-star ${n <= stars ? 'on' : ''}">${STAR_SVG}</span>`
      )
      .join('');

    const bestMs = profile.bestTimeMsByLevel[level.id];
    const scoreLine =
      bestMs !== undefined
        ? `Best <strong>${(bestMs / 1000).toFixed(2)}s</strong>`
        : customInfo
          ? `${customInfo.clears} clears | 3★ ${Math.round(level.parTimeMs / 1000)}s`
          : `3★ in ${level.parAttempts} runs | ${Math.round(level.parTimeMs / 1000)}s`;

    const medalClass = cleared
      ? 'gold'
      : dailyNumber
        ? 'daily'
        : isCommunity
          ? 'community'
          : '';
    const medalContent = levelNumber
      ? `<small>LV</small><b>${levelNumber}</b>`
      : dailyNumber
        ? `<small>DAY</small><b>${dailyNumber}</b>`
        : `<small>USER</small>${SVG_ICONS.users}`;

    const card = document.createElement('div');
    card.className = `rr-car-card${cleared ? ' cleared' : ''}${boss ? ' boss' : ''}${dailyNumber ? ' is-daily' : ''}${isCommunity ? ' is-community' : ''}`;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `${cleanDayLabel(level.dayLabel)}: ${level.title}`);
    card.innerHTML = `
      <div class="rr-car-thumb" style="background-image:url('${level.bgAssetUrl}')">
        <span class="rr-car-medal ${medalClass}"><span class="rr-car-level">${medalContent}</span></span>
        ${bossArt}
        ${status}
        <span class="rr-car-region">${escapeHtml(region)}</span>
        <span class="rr-car-clones" title="${clones} clone slot${clones === 1 ? '' : 's'}">${SVG_ICONS.ghost.repeat(clones)}</span>
      </div>
      <div class="rr-car-body">
        <h3>${escapeHtml(level.title)}</h3>
        <p class="rr-car-sub">${escapeHtml(level.subtitle)}</p>
        <div class="rr-car-mechs">
          <span class="rr-car-tier t${tier}" title="Difficulty"><span class="rr-car-bars">${tierBars}</span>${DIFFICULTY_TIERS[tier] ?? ''}</span>
          ${bossChip}${mechanics}
        </div>
        <div class="rr-car-foot">
          <div class="rr-car-score">
            <span class="rr-car-stars" aria-label="${stars} of 3 stars">${starSockets}</span>
            <small class="rr-car-best">${scoreLine}</small>
          </div>
          <button type="button" class="rr-car-play">${SVG_ICONS.play}<span>Play</span></button>
        </div>
      </div>
    `;
    return card;
  }

  private buildMainDock(): HTMLElement {
    const dock = document.createElement('nav');
    dock.className = 'rr-car-dock';
    dock.setAttribute('aria-label', 'Main menu');
    const dockItems: Array<{
      icon: string;
      label: string;
      accent?: string;
      action: () => void;
    }> = [
      {
        icon: SVG_ICONS.trophy,
        label: 'Ghosts & Ranks',
        action: () =>
          this.openFromMain(() => this.openLeaderboardModal('leaderboard')),
      },
      {
        icon: SVG_ICONS.create,
        label: 'Create',
        accent: 'create',
        action: () => {
          this.closeModal();
          gameController.openEditor();
        },
      },
      {
        icon: SVG_ICONS.collection,
        label: 'Collection',
        action: () => this.openFromMain(() => this.openCollectionModal()),
      },
      ...(gameController.hasTutorial()
        ? [
            {
              icon: SVG_ICONS.help,
              label: 'How it works',
              action: () => {
                this.closeModal();
                gameController.startTutorial();
              },
            },
          ]
        : []),
      {
        icon: SVG_ICONS.settings,
        label: 'Settings',
        action: () => this.openFromMain(() => this.openSettingsModal()),
      },
    ];
    for (const item of dockItems) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `rr-dock-tile ${item.accent ?? ''}`;
      tile.innerHTML = `${item.icon}<span>${item.label}</span>`;
      tile.setAttribute('aria-label', item.label);
      tile.addEventListener('click', () => item.action());
      dock.appendChild(tile);
    }
    return dock;
  }

  private openModeSelectPage(): void {
    this.lastChamberCategory = null;
    const profile = gameController.profile;
    const campaignCleared = LEVELS.filter(
      (lvl) => (profile.starsByLevel[lvl.id] ?? 0) > 0
    ).length;
    const campaignStars = LEVELS.reduce(
      (sum, lvl) => sum + (profile.starsByLevel[lvl.id] ?? 0),
      0
    );

    const todayDailyId = gameController.todayDailyLevelId();
    const todayDaily =
      DAILY_LEVELS.find((lvl) => lvl.id === todayDailyId) ??
      DAILY_LEVELS[0] ??
      LEVELS[0]!;
    const dailyCleared = DAILY_LEVELS.filter(
      (lvl) => (profile.starsByLevel[lvl.id] ?? 0) > 0
    ).length;

    const customList = gameController.customLevels;

    const campaignBg = 'assets/backgrounds/sovereign-throne.jpg';
    const dailyBg = todayDaily.bgAssetUrl;
    const communityBg = 'assets/backgrounds/rift-bridge.jpg';
    warmBgUrl(campaignBg);
    warmBgUrl(dailyBg);
    warmBgUrl(communityBg);

    const page = document.createElement('div');
    page.className = 'rr-modal-card rr-page rr-chambers rr-mode-hub';
    this.attachModalCloseButton(page, (e) => this.leaveToSplash(e));
    const closeEl = page.querySelector<HTMLElement>('.rr-modal-close-btn');
    if (closeEl) {
      closeEl.title = 'Back to the post';
      closeEl.setAttribute('aria-label', 'Back to the post');
    }

    const head = document.createElement('div');
    head.className = 'rr-car-head';
    head.innerHTML = `
      <div>
        <h2 class="rr-modal-title">Choose a mode</h2>
      </div>
      <div class="rr-streak-badges">
        <span class="rr-badge-Pill">★ ${campaignStars} / ${LEVELS.length * 3}</span>
        <span class="rr-badge-Pill fire">${SVG_ICONS.flame}${profile.streak} Day Streak</span>
      </div>
    `;
    page.appendChild(head);

    const modes: Array<{
      category: ChamberCategory;
      themeClass: string;
      bgUrl: string;
      emblemHtml: string;
      badge: string;
      title: string;
      desc: string;
      stat: string;
      ctaIcon: string;
      ctaLabel: string;
    }> = [
      {
        category: 'campaign',
        themeClass: 'theme-campaign',
        bgUrl: campaignBg,
        emblemHtml:
          '<img class="rr-mode-art" src="assets/ui/relic-hourglass.png" alt="" />',
        badge: '7 Regions',
        title: 'Campaign',
        desc: 'Story chambers, bosses & vaults',
        stat: `${campaignCleared} / ${LEVELS.length} Cleared`,
        ctaIcon: SVG_ICONS.atlas,
        ctaLabel: 'Enter',
      },
      {
        category: 'daily',
        themeClass: 'theme-daily',
        bgUrl: dailyBg,
        emblemHtml: `<span class="rr-mode-emblem daily">${SVG_ICONS.flame}</span>`,
        badge: `Today: ${escapeHtml(todayDaily.dayLabel.split(/[\u2022\u00b7—]/)[0]?.trim() || 'Daily')}`,
        title: 'Daily Challenge',
        desc: `Today: ${escapeHtml(todayDaily.title)}`,
        stat: `${dailyCleared} / ${DAILY_LEVELS.length} Cleared`,
        ctaIcon: SVG_ICONS.flame,
        ctaLabel: 'Play',
      },
      {
        category: 'community',
        themeClass: 'theme-community',
        bgUrl: communityBg,
        emblemHtml: `<span class="rr-mode-emblem community">${SVG_ICONS.users}</span>`,
        badge: gameController.customLevel ? 'Featured Post' : 'Community',
        title: 'Reddit Challenges',
        desc: 'Player-built puzzles & editor',
        stat: `${customList.length} Chambers`,
        ctaIcon: SVG_ICONS.create,
        ctaLabel: 'Explore',
      },
    ];

    const grid = document.createElement('div');
    grid.className = 'rr-mode-grid';
    for (const m of modes) {
      const card = document.createElement('div');
      card.className = `rr-mode-card ${m.themeClass}`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.setAttribute('aria-label', `${m.title}: ${m.badge}`);
      card.innerHTML = `
        <div class="rr-mode-banner" style="background-image:url('${m.bgUrl}')">
          <span class="rr-mode-badge">${m.badge}</span>
          ${m.emblemHtml}
        </div>
        <div class="rr-mode-body">
          <h3>${m.title}</h3>
          <p class="rr-mode-desc">${m.desc}</p>
          <div class="rr-mode-foot">
            <span class="rr-mode-stat">${escapeHtml(m.stat)}</span>
            <button type="button" class="rr-mode-cta">${m.ctaIcon}<span>${m.ctaLabel}</span></button>
          </div>
        </div>
      `;
      const enterMode = (): void => {
        this.openChambersPage({ category: m.category });
      };
      card.addEventListener('click', enterMode);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          enterMode();
        }
      });
      grid.appendChild(card);
    }
    page.appendChild(grid);
    page.appendChild(this.buildMainDock());
    this.modalContainer.appendChild(page);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  /**
   * Mode hub (when `category` is omitted) or Chamber carousel for the chosen
   * category (`campaign`, `daily`, or `community`).
   */
  public openChambersPage(
    options: { withSound?: boolean; category?: ChamberCategory } = {}
  ): void {
    if (options.withSound !== false) soundManager.playUiClick();
    this.beginModal();
    this.modalContainer.classList.add('as-page');

    const category = options.category;
    if (!category) {
      this.openModeSelectPage();
      return;
    }
    this.lastChamberCategory = category;

    const items = this.chamberItems(category);
    const activeId = gameController.currentLevel.id;
    const preferredId =
      category === 'daily'
        ? DAILY_LEVELS.some((d) => d.id === activeId)
          ? activeId
          : (gameController.todayDailyLevelId() ?? items[0]?.level.id ?? '')
        : category === 'community'
          ? (gameController.customLevel?.id ??
            (gameController.customLevelFor(activeId) ? activeId : '') ??
            items[0]?.level.id ??
            '')
          : gameController.needsTutorial()
            ? TUTORIAL_LEVEL_ID
            : LEVELS.some((l) => l.id === activeId)
              ? activeId
              : (gameController.nextCampaignLevelId() ?? activeId);

    let index = Math.max(
      0,
      items.findIndex((item) => item.level.id === preferredId)
    );

    const titleByCat: Record<ChamberCategory, string> = {
      campaign: 'Campaign chambers',
      daily: 'Daily challenges',
      community: 'Reddit challenges',
    };

    const page = document.createElement('div');
    page.className = `rr-modal-card rr-page rr-chambers cat-${category}`;
    // ✕ returns cleanly to the Mode Selection Screen.
    this.attachModalCloseButton(page, () => this.openChambersPage());
    const closeEl = page.querySelector<HTMLElement>('.rr-modal-close-btn');
    if (closeEl) {
      closeEl.title = 'Back to modes';
      closeEl.setAttribute('aria-label', 'Back to modes');
    }

    const head = document.createElement('div');
    head.className = 'rr-car-head';
    head.innerHTML = `
      <div class="rr-car-head-left">
        <button type="button" class="rr-mode-back-btn">${SVG_ICONS.left}<span>Modes</span></button>
        <div class="rr-car-title-group">
          <h2 class="rr-modal-title">${titleByCat[category]}</h2>
          <div class="rr-cat-tabs" role="tablist" aria-label="Chamber category">
            <button type="button" class="rr-cat-tab${category === 'campaign' ? ' active' : ''}" data-cat="campaign">Campaign</button>
            <button type="button" class="rr-cat-tab${category === 'daily' ? ' active' : ''}" data-cat="daily">Daily (${DAILY_LEVELS.length})</button>
            <button type="button" class="rr-cat-tab${category === 'community' ? ' active' : ''}" data-cat="community">Reddit (${gameController.customLevels.length})</button>
          </div>
        </div>
      </div>
      <div class="rr-streak-badges">
        ${category === 'community' ? `<button type="button" class="rr-cat-create-btn">${SVG_ICONS.create}<span>Create</span></button>` : ''}
        <span class="rr-badge-Pill rr-car-count" aria-live="polite"></span>
        <span class="rr-badge-Pill fire">${SVG_ICONS.flame}${gameController.profile.streak} Day Streak</span>
      </div>
    `;
    head
      .querySelector('.rr-mode-back-btn')
      ?.addEventListener('click', () => this.openChambersPage());
    head.querySelectorAll<HTMLButtonElement>('.rr-cat-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextCat = btn.dataset.cat;
        if (
          (nextCat === 'campaign' ||
            nextCat === 'daily' ||
            nextCat === 'community') &&
          nextCat !== category
        ) {
          this.openChambersPage({ category: nextCat });
        }
      });
    });
    head.querySelector('.rr-cat-create-btn')?.addEventListener('click', () => {
      this.closeModal();
      gameController.openEditor();
    });
    page.appendChild(head);

    const stage = document.createElement('div');
    stage.className = 'rr-car-stage';
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'rr-car-nav prev';
    prevBtn.setAttribute('aria-label', 'Previous chamber');
    prevBtn.innerHTML = SVG_ICONS.left;
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'rr-car-nav next';
    nextBtn.setAttribute('aria-label', 'Next chamber');
    nextBtn.innerHTML = SVG_ICONS.right;
    const track = document.createElement('div');
    track.className = 'rr-car-track';
    stage.appendChild(track);
    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'rr-car-empty';
      empty.innerHTML = `
        <strong>No chambers yet</strong>
        <p>${category === 'community' ? 'Be the first Redditor to build and publish a custom chamber!' : 'New chambers are on the way. Until then, build your own with Create.'}</p>`;
      track.appendChild(empty);
    } else {
      stage.appendChild(prevBtn);
      stage.appendChild(nextBtn);
    }
    page.appendChild(stage);

    page.appendChild(this.buildMainDock());

    this.modalContainer.appendChild(page);

    const play = (item: ChamberItem): void => {
      const id = item.level.id;
      // A sealed Vault can't be cleared (the server refuses the run).
      if (!vaultOpenFor(item.level, gameController.profile)) {
        soundManager.playUiClick();
        showToast('Vault sealed: find more Gold Fragments in this region');
        return;
      }
      const alreadyLoaded =
        gameController.currentLevel.id === id &&
        !gameController.isWatchingReplay &&
        gameController.mode !== 'edit' &&
        gameController.mode !== 'verify';
      soundManager.playUiClick();
      this.closeModal();
      if (alreadyLoaded) return; // resume as-is (keeps recorded clones)
      if (id === TUTORIAL_LEVEL_ID && gameController.needsTutorial()) {
        gameController.startTutorial(false);
      } else {
        gameController.selectLevel(id);
      }
    };

    let cardWidth = 300;
    const CAROUSEL_WINDOW = 3;
    const mountedCards = new Map<number, HTMLElement>();
    const countEl = head.querySelector<HTMLElement>('.rr-car-count');
    let dragged = false;

    const positionCardEl = (card: HTMLElement, d: number): void => {
      const ad = Math.abs(d);
      const offset = ad === 0 ? 0 : ad === 1 ? 0.6 : ad === 2 ? 0.92 : 1.15;
      const scaleBy = [1, 0.84, 0.7][ad] ?? 0.6;
      card.style.transform = `translate(-50%, -50%) translateX(${Math.sign(d) * offset * cardWidth}px) scale(${scaleBy})`;
      card.style.zIndex = String(20 - ad);
      card.style.opacity = ad > 2 ? '0' : '1';
      card.style.pointerEvents = ad > 2 ? 'none' : 'auto';
      card.classList.toggle('is-center', d === 0);
      card.classList.toggle('is-side', d !== 0);
      card.tabIndex = d === 0 ? 0 : -1;
      card.setAttribute('aria-hidden', ad > 2 ? 'true' : 'false');
    };

    const attachBossImg = (i: number, card: HTMLElement, url: string): void => {
      if (!page.isConnected || !mountedCards.has(i)) return;
      const thumb = card.querySelector('.rr-car-thumb');
      if (!thumb || thumb.querySelector('.rr-car-boss')) return;
      const img = document.createElement('img');
      img.className = 'rr-car-boss';
      img.alt = '';
      img.src = url;
      thumb.appendChild(img);
    };

    const mountCard = (i: number): HTMLElement => {
      const existing = mountedCards.get(i);
      if (existing) return existing;
      const item = items[i]!;
      const card = this.buildChamberCard(item);
      // Position before inserting into track so freshly mounted cards animate
      // smoothly from their entering edge instead of snapping from x=0.
      positionCardEl(card, i - index);
      card.addEventListener('click', () => {
        if (dragged) return;
        if (i === index) {
          play(item);
        } else {
          go(i);
        }
      });
      mountedCards.set(i, card);
      track.appendChild(card);
      return card;
    };

    const warmNearby = (): void => {
      const bgStart = Math.max(0, index - 6);
      const bgEnd = Math.min(items.length - 1, index + 14);
      for (let j = bgStart; j <= bgEnd; j += 1) {
        const bgUrl = items[j]?.level.bgAssetUrl;
        if (bgUrl) warmBgUrl(bgUrl);
      }
      for (const [i, card] of mountedCards) {
        const b = items[i]?.level.boss?.boss;
        if (b && !card.querySelector('.rr-car-boss')) {
          ensureBossPreviewUrl(b.artFrom ?? b.id, (url) =>
            attachBossImg(i, card, url)
          );
        }
      }
    };

    let warmTimer: number | null = null;
    let firstPlace = true;
    const scheduleWarm = (): void => {
      if (warmTimer !== null) {
        window.clearTimeout(warmTimer);
        warmTimer = null;
      }
      if (firstPlace) {
        firstPlace = false;
        warmNearby();
        return;
      }
      warmTimer = window.setTimeout(() => {
        warmTimer = null;
        if (page.isConnected) warmNearby();
      }, 160);
    };

    // Virtualized stacked coverflow: keeps at most 7 cards (`|i - index| <= 3`)
    // mounted in the DOM so scrolling across 150 stages never exhausts GPU layers.
    const placeCards = (): void => {
      const minI = Math.max(0, index - CAROUSEL_WINDOW);
      const maxI = Math.min(items.length - 1, index + CAROUSEL_WINDOW);
      for (const [i, card] of mountedCards) {
        if (i < minI || i > maxI) {
          card.remove();
          mountedCards.delete(i);
        }
      }
      for (let i = minI; i <= maxI; i += 1) {
        const card = mountCard(i);
        positionCardEl(card, i - index);
      }
      scheduleWarm();
      prevBtn.disabled = index === 0;
      nextBtn.disabled = index === items.length - 1;
      if (countEl) {
        // The pill's display rule beats the hidden attribute, so hide inline.
        countEl.style.display = items.length === 0 ? 'none' : '';
        countEl.textContent = `${index + 1} / ${items.length}`;
      }
    };

    // Size cards from the stage (CSS vw/vh are wrong when the stage is
    // rotated on upright phones) and the height the track actually has.
    const sizeCards = (): void => {
      const layout = getStageLayout();
      const compact = document.documentElement.classList.contains('rr-compact');
      const body = mountedCards.get(index)?.querySelector<HTMLElement>('.rr-car-body');
      const bodyHeight = body?.offsetHeight || (compact ? 112 : 168);
      const trackHeight = track.clientHeight || layout.stageHeight * 0.5;
      cardWidth = Math.round(
        Math.max(
          180,
          Math.min(
            372,
            layout.stageWidth * 0.36,
            (trackHeight - bodyHeight - 16) * 2.1
          )
        )
      );
      page.style.setProperty('--card-w', `${cardWidth}px`);
      placeCards();
    };

    let lastClickSoundAt = 0;
    const go = (next: number): void => {
      const clamped = Math.max(0, Math.min(items.length - 1, next));
      if (clamped === index) return;
      index = clamped;
      const now = performance.now();
      if (now - lastClickSoundAt >= 65) {
        lastClickSoundAt = now;
        soundManager.playUiClick();
      }
      placeCards();
    };

    let holdDelayTimer: number | null = null;
    let holdRepeatTimer: number | null = null;
    const clearHoldTimers = (): void => {
      if (holdDelayTimer !== null) {
        window.clearTimeout(holdDelayTimer);
        holdDelayTimer = null;
      }
      if (holdRepeatTimer !== null) {
        window.clearInterval(holdRepeatTimer);
        holdRepeatTimer = null;
      }
    };

    const bindNavButton = (btn: HTMLButtonElement, delta: -1 | 1): void => {
      let suppressClick = false;
      btn.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        suppressClick = true;
        clearHoldTimers();
        go(index + delta);
        holdDelayTimer = window.setTimeout(() => {
          holdRepeatTimer = window.setInterval(() => go(index + delta), 65);
        }, 240);
      });
      btn.addEventListener('pointerup', clearHoldTimers);
      btn.addEventListener('pointercancel', clearHoldTimers);
      btn.addEventListener('pointerleave', clearHoldTimers);
      btn.addEventListener('click', () => {
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        go(index + delta);
      });
    };

    bindNavButton(prevBtn, -1);
    bindNavButton(nextBtn, 1);

    // Swipe in the stage's frame (on rotated phones that is screen-vertical).
    const stageX = (e: PointerEvent): number =>
      getStageLayout().rotated ? e.clientY : e.clientX;
    let dragStart: number | null = null;
    track.addEventListener('pointerdown', (e) => {
      dragStart = stageX(e);
      dragged = false;
    });
    track.addEventListener('pointermove', (e) => {
      if (dragStart === null) return;
      const dx = stageX(e) - dragStart;
      if (Math.abs(dx) > 42) {
        const step = dx < 0 ? 1 : -1;
        dragStart += step * 42;
        go(index + step);
        dragged = true;
      }
    });
    const endDrag = (): void => {
      dragStart = null;
    };
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('pointerleave', endDrag);

    let wheel = 0;
    track.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (Math.abs(wheel) > 60) {
          go(index + Math.sign(wheel));
          wheel = 0;
        }
      },
      { passive: false }
    );

    const onKey = (e: KeyboardEvent): void => {
      if (!page.isConnected) return;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === 'Enter') {
        // A focused button handles Enter itself.
        if (document.activeElement instanceof HTMLButtonElement) return;
        e.preventDefault();
        const item = items[index];
        if (item) play(item);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerup', clearHoldTimers);
    const unsubscribe = onStageLayout(() => sizeCards());
    this.modalCleanup = () => {
      clearHoldTimers();
      if (warmTimer !== null) {
        window.clearTimeout(warmTimer);
        warmTimer = null;
      }
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerup', clearHoldTimers);
      unsubscribe();
    };

    placeCards();
    window.requestAnimationFrame(sizeCards);
    // Drop focus left on a HUD button (e.g. Home) so Enter plays the
    // centred chamber instead of re-clicking that button.
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  public isModalOpen(): boolean {
    return !this.modalContainer.classList.contains('hidden');
  }

  // Modal 5: Leaderboard & Community Relay Ghosts (Tab Switcher)
  public openLeaderboardModal(activeTab: 'leaderboard' | 'ghosts'): void {
    soundManager.playUiClick();
    gameController.pausedForModal = true;
    this.beginModal();

    const card = document.createElement('div');
    card.className = 'rr-modal-card wide';
    this.attachModalCloseButton(card);

    const tabsRow = document.createElement('div');
    tabsRow.className = 'rr-tabs-row';

    const lbTabBtn = document.createElement('button');
    lbTabBtn.type = 'button';
    lbTabBtn.className = `rr-tab-btn ${activeTab === 'leaderboard' ? 'active' : ''}`;
    lbTabBtn.innerHTML = `${SVG_ICONS.trophy}<span>Daily Leaderboard</span>`;
    lbTabBtn.addEventListener('click', () =>
      this.openLeaderboardModal('leaderboard')
    );

    const ghTabBtn = document.createElement('button');
    ghTabBtn.type = 'button';
    ghTabBtn.className = `rr-tab-btn ${activeTab === 'ghosts' ? 'active' : ''}`;
    ghTabBtn.innerHTML = `${SVG_ICONS.ghost}<span>Community Ghosts</span>`;
    ghTabBtn.addEventListener('click', () =>
      this.openLeaderboardModal('ghosts')
    );

    tabsRow.appendChild(lbTabBtn);
    tabsRow.appendChild(ghTabBtn);
    card.appendChild(tabsRow);

    const listContainer = document.createElement('div');
    listContainer.className = 'rr-list-container';

    if (activeTab === 'leaderboard') {
      const daily = gameController.daily;
      if (daily) {
        const head = document.createElement('div');
        head.className = 'rr-board-heading';
        const relayDay = Boolean(daily.relay);
        head.innerHTML = `${SVG_ICONS.link}<span>${relayDay ? 'Today’s Relay Board' : 'Today’s Daily Board'} — ${escapeHtml(formatDailyDate(daily.date))}</span><small>${daily.runners} runner${daily.runners === 1 ? '' : 's'}</small>`;
        listContainer.appendChild(head);
        if (daily.board.length === 0) {
          const empty = document.createElement('div');
          empty.className = 'rr-lb-row empty';
          empty.textContent = relayDay
            ? 'No escapes yet. Finish with the relay ghost to take #1.'
            : 'No escapes yet. Be the first to clear it.';
          listContainer.appendChild(empty);
        }
        daily.board.forEach((entry, idx) => {
          const row = document.createElement('div');
          row.className = 'rr-lb-row current-chamber';
          row.innerHTML = `
            <div class="rr-lb-rank">${rankBadge(idx + 1)}</div>
            <div class="rr-lb-user">
              <strong>${escapeHtml(entry.username)}</strong>
              <small>${entry.clones} clone${entry.clones === 1 ? '' : 's'}${relayDay ? ' incl. relay' : ''}</small>
            </div>
            <div class="rr-lb-time">${(entry.timeMs / 1000).toFixed(2)}s</div>
          `;
          listContainer.appendChild(row);
        });
        const divider = document.createElement('div');
        divider.className = 'rr-board-heading';
        divider.innerHTML = `${SVG_ICONS.trophy}<span>Best runs per chamber</span>`;
        listContainer.appendChild(divider);
      }

      const currentId = gameController.currentLevel.id;
      const sortedLb = [...gameController.leaderboard].sort((a, b) => {
        const aMatch = a.levelId === currentId ? 0 : 1;
        const bMatch = b.levelId === currentId ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        if (a.attempts !== b.attempts) return a.attempts - b.attempts;
        return a.timeMs - b.timeMs;
      });

      for (const entry of sortedLb) {
        const row = document.createElement('div');
        row.className = `rr-lb-row ${entry.levelId === currentId ? 'current-chamber' : ''}`;
        const stars = '★'.repeat(entry.stars) + '☆'.repeat(3 - entry.stars);
        const lvlName = gameController.levelTitle(entry.levelId);
        row.innerHTML = `
          <div class="rr-lb-rank">${rankBadge(entry.rank)}</div>
          <div class="rr-lb-user">
            <strong>${escapeHtml(entry.username)}</strong>
            <small>${escapeHtml(lvlName)} | ${entry.attempts} attempts | ${entry.moves} moves</small>
          </div>
          <div class="rr-lb-time">${(entry.timeMs / 1000).toFixed(2)}s <span class="rr-lb-stars">${stars}</span></div>
        `;
        const watchBtn = document.createElement('button');
        watchBtn.type = 'button';
        watchBtn.className = 'rr-btn-small-gold';
        watchBtn.innerHTML = `${SVG_ICONS.play}<span>Watch</span>`;
        watchBtn.addEventListener('click', () => {
          this.watchReplay(
            entry.levelId,
            entry.ghostRuns,
            entry.winningInputs,
            () =>
              this.openFromMain(() => this.openLeaderboardModal('leaderboard')),
            entry.segments?.at(-1)?.shadeInputs,
            entry.segments
          );
        });
        row.appendChild(watchBtn);
        listContainer.appendChild(row);
      }
    } else {
      const daily = gameController.daily;
      const relayId = gameController.relayGhost?.id;
      if (daily) {
        const note = document.createElement('div');
        note.className = 'rr-board-heading';
        note.innerHTML = `${SVG_ICONS.link}<span>Upvote helpful ghosts: the top one becomes the relay next time its chamber is the daily.</span>`;
        listContainer.appendChild(note);
      }
      // Ghosts for today's chamber first, so picking a relay is one tap.
      const ghostsSorted = gameController.communityGhosts
        .filter((cg) => gameController.isKnownLevel(cg.levelId))
        .sort((a, b) => {
          const aDaily = daily && a.levelId === daily.levelId ? 0 : 1;
          const bDaily = daily && b.levelId === daily.levelId ? 0 : 1;
          return aDaily - bDaily;
        });
      for (const cg of ghostsSorted) {
        const row = document.createElement('div');
        const isRelay = cg.id === relayId;
        const onDailyChamber = daily !== null && cg.levelId === daily.levelId;
        row.className = `rr-lb-row${onDailyChamber ? ' current-chamber' : ''}`;
        const lvlName = gameController.levelTitle(cg.levelId);
        row.innerHTML = `
          <div class="rr-lb-rank">${isRelay ? SVG_ICONS.link : SVG_ICONS.ghost}</div>
          <div class="rr-lb-user">
            <strong>${escapeHtml(cg.title)}${isRelay ? ' <span class="rr-relay-tag">RELAY</span>' : ''}</strong>
            <small>by ${escapeHtml(cg.username)} | ${escapeHtml(lvlName)} | <em>${escapeHtml(cg.roleLabel)}</em></small>
          </div>
        `;
        const upvoteBtn = document.createElement('button');
        upvoteBtn.type = 'button';
        upvoteBtn.className = 'rr-upvote-btn';
        upvoteBtn.title = 'Upvote this helpful clone';
        upvoteBtn.textContent = `▲ ${cg.upvotes}`;
        if (!isBot(cg.username)) {
          upvoteBtn.addEventListener('click', () => {
            void gameController.upvoteCommunityGhost(cg.id).then(() => {
              this.openLeaderboardModal('ghosts');
            });
          });
          row.appendChild(upvoteBtn);
        }

        const useBtn = document.createElement('button');
        useBtn.type = 'button';
        useBtn.className = 'rr-btn-small-gold';
        useBtn.innerHTML = `<span>${onDailyChamber ? (isRelay ? 'Relay ✓' : 'Use as Relay') : 'Team Up'}</span>`;
        useBtn.addEventListener('click', () => {
          this.closeModal();
          gameController.equipCommunityGhost(cg);
          showToast(
            onDailyChamber
              ? `${cg.username}'s ghost is now your relay (${cg.roleLabel})`
              : `Recruited ${cg.username}'s ghost (${cg.roleLabel}) into your squad!`
          );
        });
        row.appendChild(useBtn);
        listContainer.appendChild(row);
      }
    }

    card.appendChild(listContainer);

    const closeRow = document.createElement('div');
    closeRow.className = 'rr-modal-actions';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rr-btn-ghost';
    closeBtn.innerHTML = `<span>Back</span>`;
    closeBtn.addEventListener('click', () => this.dismissModal());
    closeRow.appendChild(closeBtn);
    card.appendChild(closeRow);

    this.modalContainer.appendChild(card);
  }

  // Modal 6: Collection (Relics & Character Skins)
  public openCollectionModal(
    tab: 'skins' | 'relics' = this.collectionTab
  ): void {
    ensureRelicPreviewDataUrls();
    ensureSkinPreviewDataUrls(undefined, []);
    soundManager.playUiClick();
    gameController.pausedForModal = true;
    this.beginModal();
    this.collectionTab = tab;

    const profile = gameController.profile;
    const card = document.createElement('div');
    card.className = 'rr-modal-card wide rr-collection';

    card.innerHTML = `
      <div class="rr-modal-header-bar">
        <div>
          <h2 class="rr-modal-title">Heroes, Skins & Time Relics</h2>
          <p class="rr-modal-subtitle">Choose a hero, try Halloween outfits, and collect time relics from campaign clears.</p>
        </div>
        <div class="rr-streak-badges">
          <span class="rr-badge-Pill">${SVG_ICONS.gem}${profile.spiritInk} Spirit Ink</span>
          <span class="rr-badge-Pill">${SVG_ICONS.atlas}${profile.mapFragments} Map Pieces</span>
        </div>
      </div>
    `;

    this.attachModalCloseButton(card);

    // Skins and relics share one card design and size; every item idles
    // (bobs) on a glowing pedestal, offset per card so they don't move in sync.
    const itemCard = (opts: {
      index: number;
      skinId?: SkinId;
      glow: string;
      state: string;
      art: string;
      name: string;
      desc: string;
      foot: string;
    }): HTMLElement => {
      const box = document.createElement('div');
      box.className = `rr-skin-card rr-item-card ${opts.state}`;
      box.style.setProperty('--glow', opts.glow);
      box.style.setProperty('--i', String(opts.index));
      box.innerHTML = `
        <div class="rr-item-art" ${opts.skinId ? `data-skin-preview-id="${opts.skinId}"` : ''}>${opts.art}</div>
        <strong title="${opts.name}">${opts.name}</strong>
        <p title="${opts.desc}">${opts.desc}</p>
        ${opts.foot}
      `;
      return box;
    };

    // Skins
    const skinGrid = document.createElement('div');
    skinGrid.className = 'rr-skins-grid';

    SKIN_META.forEach((sk, index) => {
      const isSelected = profile.selectedSkin === sk.id;
      const locked =
        Boolean(sk.unlockHint) && !profile.unlockedSkins.includes(sk.id);
      const previewUrl = skinPreviewDataUrls[sk.id];
      const box = itemCard({
        index,
        skinId: sk.id,
        glow: locked ? '#8a7bb0' : sk.accent,
        state: locked ? 'locked' : isSelected ? 'selected' : '',
        art: previewUrl
          ? `<img src="${previewUrl}" alt="${sk.name}" class="rr-item-img" />`
          : `<div class="rr-skin-dot" style="background:${sk.accent}"></div>`,
        name: sk.name,
        desc: `${sk.kind === 'character' ? 'Hero character · ' : sk.theme === 'halloween' ? 'Halloween · ' : ''}${sk.desc}`,
        foot: locked
          ? `<span class="rr-relic-status">${SVG_ICONS.lock}${sk.unlockHint ?? ''}</span>`
          : `<button type="button" class="rr-btn-small-gold">${isSelected ? '<span>✓ Equipped</span>' : '<span>Equip</span>'}</button>`,
      });
      box.dataset.skinKind = sk.kind ?? 'skin';
      box.dataset.skinTheme = sk.theme ?? '';
      if (locked) {
        skinGrid.appendChild(box);
        return;
      }
      box.addEventListener('click', () => {
        void gameController.selectSkin(sk.id);
        this.openCollectionModal('skins');
      });
      skinGrid.appendChild(box);
    });

    // Relics
    const relicGrid = document.createElement('div');
    relicGrid.className = 'rr-skins-grid';

    const relicKeys = RELIC_IDS;
    relicKeys.forEach((rId, index) => {
      const unlocked = profile.unlockedRelics.includes(rId);
      const meta = RELIC_META[rId];
      relicGrid.appendChild(
        itemCard({
          index,
          glow: unlocked ? '#ffbe0b' : '#8a7bb0',
          state: unlocked ? 'selected' : 'locked',
          art: relicArt(rId, 'rr-item-img'),
          name: meta.name,
          desc: meta.desc,
          foot: `<span class="rr-relic-status">${unlocked ? '✓ Unlocked' : `${SVG_ICONS.lock}${meta.unlockHint ?? LEVELS.find((level) => level.rewardRelicId === rId)?.dayLabel.replace(/\s*[\u2022\u00b7]\s*/g, ' — ') ?? 'Beat level to unlock'}`}</span>`,
        })
      );
    });

    const skinPanel = document.createElement('div');
    const filters = document.createElement('div');
    filters.className = 'rr-collection-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Hero and skin filters');
    const filterButtons: Array<{
      id: 'all' | 'characters' | 'halloween';
      button: HTMLButtonElement;
    }> = [];
    const applyFilter = (): void => {
      for (const box of skinGrid.querySelectorAll<HTMLElement>(
        '[data-skin-kind]'
      )) {
        box.hidden =
          this.collectionFilter === 'characters'
            ? box.dataset.skinKind !== 'character'
            : this.collectionFilter === 'halloween' &&
              box.dataset.skinTheme !== 'halloween';
      }
      for (const entry of filterButtons) {
        const active = entry.id === this.collectionFilter;
        entry.button.classList.toggle('active', active);
        entry.button.setAttribute('aria-pressed', String(active));
      }
    };
    const filterOptions: Array<{
      id: 'all' | 'characters' | 'halloween';
      label: string;
    }> = [
      { id: 'all', label: `All (${SKIN_META.length})` },
      {
        id: 'characters',
        label: `Characters (${SKIN_META.filter((skin) => skin.kind === 'character').length})`,
      },
      {
        id: 'halloween',
        label: `Halloween (${SKIN_META.filter((skin) => skin.theme === 'halloween').length})`,
      },
    ];
    for (const filter of filterOptions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rr-tab-btn';
      button.textContent = filter.label;
      button.addEventListener('click', () => {
        this.collectionFilter = filter.id;
        applyFilter();
        anchorDialog();
      });
      filterButtons.push({ id: filter.id, button });
      filters.appendChild(button);
    }
    applyFilter();
    skinPanel.append(filters, skinGrid);

    // Tabs: one category at a time, switched in place.
    const relicsFound = relicKeys.filter((id) =>
      profile.unlockedRelics.includes(id)
    ).length;
    const tabs: Array<{
      id: 'skins' | 'relics';
      label: string;
      icon: string;
      count: string;
      panel: HTMLElement;
    }> = [
      {
        id: 'skins',
        label: 'Heroes & Skins',
        icon: SVG_ICONS.outfit,
        count: String(SKIN_META.length),
        panel: skinPanel,
      },
      {
        id: 'relics',
        label: 'Time Relics',
        icon: SVG_ICONS.collection,
        count: `${relicsFound}/${relicKeys.length}`,
        panel: relicGrid,
      },
    ];

    const tabsRow = document.createElement('div');
    tabsRow.className = 'rr-tabs-row';
    tabsRow.setAttribute('role', 'tablist');
    const tabButtons: HTMLButtonElement[] = [];
    const showPanel = (id: 'skins' | 'relics'): void => {
      tabs.forEach((t, i) => {
        const active = t.id === id;
        tabButtons[i]?.classList.toggle('active', active);
        tabButtons[i]?.setAttribute('aria-selected', String(active));
        t.panel.classList.toggle('hidden', !active);
      });
    };
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rr-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.innerHTML = `${t.icon}<span>${t.label}</span><span class="rr-tab-count">${t.count}</span>`;
      btn.addEventListener('click', () => {
        if (this.collectionTab === t.id) return;
        soundManager.playUiClick();
        this.collectionTab = t.id;
        showPanel(t.id);
      });
      tabButtons.push(btn);
      tabsRow.appendChild(btn);
      t.panel.setAttribute('role', 'tabpanel');
    }
    card.appendChild(tabsRow);
    card.appendChild(skinPanel);
    card.appendChild(relicGrid);

    this.modalContainer.appendChild(card);
    ensureSkinPreviewDataUrls(() => refreshSkinArt(card));

    // The tabs differ in height. Pin the dialog's top where the taller tab
    // (relics) sits when centred, so the header and tabs never move; a
    // shorter tab just ends sooner.
    const anchorDialog = (): void => {
      showPanel('relics');
      card.style.marginTop = '0px';
      const style = window.getComputedStyle(this.modalContainer);
      const room =
        this.modalContainer.clientHeight -
        parseFloat(style.paddingTop) -
        parseFloat(style.paddingBottom);
      card.style.marginTop = `${Math.max(0, (room - card.offsetHeight) / 2)}px`;
      showPanel(this.collectionTab);
    };
    card.classList.add('anchored');
    anchorDialog();
    const unsubscribe = onStageLayout(() => anchorDialog());
    this.modalCleanup = unsubscribe;
  }

  // Modal 7: Settings Modal
  public openSettingsModal(): void {
    soundManager.playUiClick();
    gameController.pausedForModal = true;
    this.beginModal();

    const card = document.createElement('div');
    card.className = 'rr-modal-card';

    const isMuted = soundManager.isMuted();

    card.innerHTML = `
      <div class="rr-modal-badge">Preferences</div>
      <h2 class="rr-modal-title">Game Settings</h2>
      <p class="rr-modal-subtitle">Configure audio, controls, and active runner appearance.</p>
    `;

    this.attachModalCloseButton(card);

    const settingsList = document.createElement('div');
    settingsList.className = 'rr-how-steps rr-tab-panel';

    // Audio row
    const audioRow = document.createElement('div');
    audioRow.className = 'rr-lb-row';
    audioRow.innerHTML = `
      <div class="rr-lb-rank">${isMuted ? SVG_ICONS.volumeOff : SVG_ICONS.volumeOn}</div>
      <div class="rr-lb-user">
        <strong>Sound Effects & Synth</strong>
        <small>Procedural clocktower audio feedback</small>
      </div>
    `;
    const toggleAudioBtn = document.createElement('button');
    toggleAudioBtn.type = 'button';
    toggleAudioBtn.className = 'rr-btn-small-gold';
    toggleAudioBtn.innerHTML = `<span>${isMuted ? 'Muted (Enable)' : 'Enabled ✓'}</span>`;
    toggleAudioBtn.addEventListener('click', () => {
      const nowMuted = soundManager.toggleMute();
      this.muteBtnEl.innerHTML = nowMuted
        ? SVG_ICONS.volumeOff
        : SVG_ICONS.volumeOn;
      this.openSettingsModal();
    });
    audioRow.appendChild(toggleAudioBtn);
    settingsList.appendChild(audioRow);

    // Controls: every key (or button) in the game.
    const controlsPanel = document.createElement('div');
    controlsPanel.className = 'rr-tab-panel';
    controlsPanel.innerHTML = `
      <div class="rr-hints-box rr-controls-box">
        <p class="rr-ctl-note">The bow and chain unlock as you play.</p>
        ${controlsHtml(null)}
      </div>
    `;

    // Skin row
    const skinRow = document.createElement('div');
    skinRow.className = 'rr-lb-row';
    skinRow.innerHTML = `
      <div class="rr-lb-rank">${SVG_ICONS.outfit}</div>
      <div class="rr-lb-user">
        <strong>Runner Outfits & Relics</strong>
        <small>Current: ${escapeHtml(gameController.profile.selectedSkin)}</small>
      </div>
    `;
    const openSkinsBtn = document.createElement('button');
    openSkinsBtn.type = 'button';
    openSkinsBtn.className = 'rr-btn-small-gold';
    openSkinsBtn.innerHTML = `<span>Change Skin</span>`;
    openSkinsBtn.addEventListener('click', () => {
      this.openCollectionModal('skins');
    });
    skinRow.appendChild(openSkinsBtn);
    settingsList.appendChild(skinRow);

    // Reddit flair row
    const optedOut = gameController.profile.flairOptOut;
    const flairRow = document.createElement('div');
    flairRow.className = 'rr-lb-row';
    flairRow.innerHTML = `
      <div class="rr-lb-rank">${SVG_ICONS.tag}</div>
      <div class="rr-lb-user">
        <strong>Streak flair on r/${escapeHtml(subredditName())}</strong>
        <small>${gameController.profile.flairText ? `Showing “${escapeHtml(gameController.profile.flairText)}”` : 'e.g. “⏳ 7-Day Riot | 🏁 12 Clears”. Never replaces flair you picked.'}</small>
      </div>
    `;
    const flairBtn = document.createElement('button');
    flairBtn.type = 'button';
    flairBtn.className = 'rr-btn-small-gold';
    flairBtn.innerHTML = `<span>${optedOut ? 'Off (Enable)' : 'Enabled ✓'}</span>`;
    flairBtn.addEventListener('click', () => {
      soundManager.playUiClick();
      flairBtn.disabled = true;
      void gameController.setFlairOptOut(!optedOut).then((ok) => {
        if (!ok) showToast('Could not update flair right now');
        this.openSettingsModal();
      });
    });
    flairRow.appendChild(flairBtn);
    settingsList.appendChild(flairRow);

    const anchorTabs = this.mountTabs(
      card,
      [
        {
          id: 'general',
          label: 'General',
          panel: settingsList,
        },
        {
          id: 'controls',
          label: 'Controls',
          panel: controlsPanel,
        },
      ],
      this.settingsTab,
      (id) => {
        this.settingsTab = id;
      }
    );

    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'rr-btn-ghost';
    resetBtn.innerHTML = `${SVG_ICONS.reset}<span>Reset Current Level</span>`;
    resetBtn.addEventListener('click', () => {
      this.closeModal();
      gameController.fullResetLevel();
    });
    actions.appendChild(resetBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'rr-btn-gold';
    closeBtn.innerHTML = `<span>Back</span>`;
    closeBtn.addEventListener('click', () => this.dismissModal());
    actions.appendChild(closeBtn);

    card.appendChild(actions);
    this.modalContainer.appendChild(card);
    anchorTabs();
  }

  /**
   * Tabs on a modal card: a row of tab buttons, then each tab's panel with
   * only the chosen one showing (`initial`, else the first). One tab shows
   * its panel alone. Returns a call to make once the card is on screen: it
   * gives the panels one height, the tallest tab's (capped to what fits on
   * screen; a taller tab scrolls inside it), so switching tabs never
   * changes the card's size.
   */
  private mountTabs(
    card: HTMLElement,
    tabs: ModalTab[],
    initial: string,
    onPick: (id: string) => void
  ): () => void {
    if (tabs.length === 1) {
      card.appendChild(tabs[0]!.panel);
      return () => {};
    }
    let current = tabs.some((t) => t.id === initial) ? initial : tabs[0]!.id;
    const row = document.createElement('div');
    row.className = 'rr-tabs-row rr-modal-tabs';
    row.setAttribute('role', 'tablist');
    const buttons: HTMLButtonElement[] = [];
    const show = (id: string): void => {
      tabs.forEach((t, i) => {
        const on = t.id === id;
        buttons[i]?.classList.toggle('active', on);
        buttons[i]?.setAttribute('aria-selected', String(on));
        t.panel.classList.toggle('hidden', !on);
      });
    };
    for (const t of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rr-tab-btn';
      btn.setAttribute('role', 'tab');
      btn.innerHTML = `<span>${t.label}</span>${t.count ? `<span class="rr-tab-count">${t.count}</span>` : ''}`;
      btn.addEventListener('click', () => {
        if (current === t.id) return;
        soundManager.playUiClick();
        current = t.id;
        onPick(t.id);
        show(t.id);
      });
      buttons.push(btn);
      row.appendChild(btn);
      t.panel.setAttribute('role', 'tabpanel');
    }
    const stage = document.createElement('div');
    stage.className = 'rr-tab-stage';
    for (const t of tabs) stage.appendChild(t.panel);
    card.classList.add('tabbed');
    card.appendChild(row);
    card.appendChild(stage);
    show(current);
    return () => {
      const size = (): void => {
        stage.style.height = 'auto';
        let tallest = 0;
        for (const t of tabs) {
          show(t.id);
          tallest = Math.max(tallest, t.panel.offsetHeight);
        }
        show(current);
        // What's left for the panels once the header, tabs and buttons fit.
        stage.style.height = '0px';
        const style = window.getComputedStyle(this.modalContainer);
        const room =
          this.modalContainer.clientHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom);
        const fit = Math.max(TAB_STAGE_MIN, room - card.offsetHeight);
        stage.style.height = `${Math.ceil(Math.min(tallest, fit))}px`;
      };
      size();
      this.modalCleanup = onStageLayout(() => size());
    };
  }

  /**
   * The briefing's New tab: a chip per lesson, and the chosen lesson's
   * card. The cards share one grid cell, so the tab keeps the height of
   * the tallest whichever is showing.
   */
  private lessonsPanel(level: LevelDef): HTMLElement {
    const el = document.createElement('div');
    el.className = 'rr-tab-panel';
    const ids = level.teaches ?? [];
    const chips =
      ids.length > 1
        ? `<div class="rr-lesson-chips">${ids
            .map(
              (id, i) =>
                `<button type="button" class="rr-lesson-chip${i === 0 ? ' active' : ''}" data-i="${i}">${escapeHtml(MECHANIC_LESSONS[id].title)}</button>`
            )
            .join('')}</div>`
        : '';
    el.innerHTML = `${chips}<div class="rr-lesson-stage">${this.renderTeachHtml(level)}</div>`;
    const cards = [
      ...el.querySelectorAll<HTMLElement>('.rr-lesson-stage > .rr-context-box'),
    ];
    const chipEls = [
      ...el.querySelectorAll<HTMLButtonElement>('.rr-lesson-chip'),
    ];
    const pick = (n: number): void => {
      cards.forEach((c, i) => c.classList.toggle('off', i !== n));
      chipEls.forEach((c, i) => c.classList.toggle('active', i === n));
    };
    chipEls.forEach((chip, i) => {
      chip.addEventListener('click', () => {
        soundManager.playUiClick();
        pick(i);
      });
    });
    pick(0);
    return el;
  }

  /** The clone powers or hazards this chamber introduces. */
  private renderTeachHtml(level: LevelDef): string {
    return (level.teaches ?? [])
      .map((id) => {
        const lesson = MECHANIC_LESSONS[id];
        // A picture of the thing, drawn from this chamber (`fillLessonPics`);
        // a boss's power that has no one spot shows the boss.
        const framed = this.worldCapture !== null && lessonFrame(level, id);
        const cached = this.lessonPics.get(`${level.id}:${id}`);
        const boss = level.boss?.boss;
        const portrait =
          !framed && boss ? bossPreviewDataUrls[boss.artFrom ?? boss.id] : '';
        const pic = framed
          ? `<div class="rr-teach-pic" data-lesson="${id}">${cached ? `<img src="${cached}" alt="" />` : ''}</div>`
          : portrait
            ? `<div class="rr-teach-pic boss"><img src="${portrait}" alt="" /></div>`
            : '';
        return `
      <div class="rr-context-box teach${pic ? ' has-pic' : ''}">
        ${pic}
        <div class="rr-teach-text">
          <div class="rr-context-head">${SVG_ICONS.bulb}<strong>New: ${escapeHtml(lesson.title)}</strong></div>
          <p>${controlTextHtml(lesson.body)}</p>
        </div>
      </div>`;
      })
      .join('');
  }

  /** The running chamber draws a world box small (set by the Game scene). */
  public setWorldCapture(
    capture:
      | ((
          levelId: string,
          box: WorldBox,
          width: number,
          height: number
        ) => Promise<string | null>)
      | null
  ): void {
    this.worldCapture = capture;
  }

  /**
   * Fills each new lesson's picture with its thing as this chamber shows
   * it; a lesson whose picture can't be drawn loses its frame.
   */
  private fillLessonPics(card: HTMLElement, level: LevelDef): void {
    const capture = this.worldCapture;
    const slots = card.querySelectorAll<HTMLElement>(
      '.rr-teach-pic[data-lesson]'
    );
    for (const el of slots) {
      const id = el.dataset['lesson'] as MechanicId;
      const key = `${level.id}:${id}`;
      if (this.lessonPics.has(key)) continue;
      const frame = lessonFrame(level, id);
      const drop = (): void => {
        el.closest('.rr-context-box')?.classList.remove('has-pic');
        el.remove();
      };
      if (!capture || !frame) {
        drop();
        continue;
      }
      void capture(level.id, frame, LESSON_PIC_W, LESSON_PIC_H).then((url) => {
        if (!url) {
          drop();
          return;
        }
        this.lessonPics.set(key, url);
        el.innerHTML = `<img src="${url}" alt="" />`;
      });
    }
  }

  /** Boss chambers: who you face and how they bend your clones. */
  private renderBossHtml(level: LevelDef): string {
    const boss = level.boss?.boss;
    if (!boss) return '';
    const portrait = bossPreviewDataUrls[boss.artFrom ?? boss.id];
    return `
      <div class="rr-context-box boss">
        ${portrait ? `<img class="rr-boss-portrait" src="${portrait}" alt="" />` : ''}
        <div>
          <div class="rr-context-head">${SVG_ICONS.skull}<strong>Boss: ${escapeHtml(boss.name)}</strong></div>
          <p class="rr-boss-epithet">${escapeHtml(boss.epithet)}</p>
          <p>${escapeHtml(boss.powerText)} Escape to beat the boss.</p>
        </div>
      </div>`;
  }

  private renderPostContextHtml(levelId: string): string {
    const daily = gameController.daily;
    if (daily && daily.levelId === levelId) {
      const relay = gameController.relayGhost;
      const top = daily.board
        .slice(0, 3)
        .map(
          (e, i) =>
            `<li>${rankBadge(i + 1)}${escapeHtml(e.username)} — ${e.clones} clone${e.clones === 1 ? '' : 's'} (${(e.timeMs / 1000).toFixed(2)}s)</li>`
        )
        .join('');
      return `
        <div class="rr-context-box relay">
          <div class="rr-context-head">${SVG_ICONS.link}<strong>${daily.relay ? 'Relay Chain' : 'Daily Challenge'} — ${escapeHtml(formatDailyDate(daily.date))}</strong></div>
          <p>${
            relay
              ? `Clone slot 1 is <strong>${escapeHtml(relay.username)}</strong>’s ghost <em>(${escapeHtml(relay.roleLabel)})</em>, the community’s top pick for this chamber. Finish with it to get on today’s board.`
              : 'Today’s challenge. Every clear counts for today’s board: fewer clones first, then faster.'
          }</p>
          ${top ? `<ol class="rr-mini-board">${top}</ol>` : '<p class="rr-muted">No escapes yet. Be the first on the board.</p>'}
        </div>`;
    }
    const custom = gameController.customLevelFor(levelId);
    if (custom) {
      return `
        <div class="rr-context-box creator">
          <div class="rr-context-head">${SVG_ICONS.create}<strong>Reddit user chamber by ${escapeHtml(custom.creator)}</strong></div>
          <div class="rr-chip-row">
            <span class="rr-chip ok">✓ Verified solvable</span>
            <span class="rr-chip">Creator: ${custom.parClones} clone${custom.parClones === 1 ? '' : 's'} (${(custom.parTimeMs / 1000).toFixed(2)}s)</span>
            <span class="rr-chip">${custom.clears} clear${custom.clears === 1 ? '' : 's'}</span>
          </div>
        </div>`;
    }
    const isDaily = DAILY_LEVELS.some((d) => d.id === levelId);
    if (isDaily) {
      const lvl = gameController.resolveLevel(levelId);
      const usesRelay = dailyUsesRelay(lvl);
      const relay = gameController.relayGhost;
      return `
        <div class="rr-context-box relay">
          <div class="rr-context-head">${SVG_ICONS.flame}<strong>Daily Challenge${usesRelay ? ' — Relay Chain' : ''}</strong></div>
          <p>${
            usesRelay && relay
              ? `Clone slot 1 holds <strong>${escapeHtml(relay.username)}</strong>’s ghost <em>(${escapeHtml(relay.roleLabel)})</em>. Work around it to escape.`
              : 'Bespoke daily echo drill. Match par attempts and speed for 3 stars.'
          }</p>
        </div>`;
    }
    return '';
  }

  /**
   * "Clone 2 recorded" after an instant record, with a short Undo. It
   * says so when the oldest clone was pushed out of a full set of slots.
   */
  public showRecordToast(info: { slot: number; replaced: boolean }): void {
    this.root.querySelector('.rr-record-toast')?.remove();
    if (this.recordToastTimer !== null) {
      window.clearTimeout(this.recordToastTimer);
    }
    const toast = document.createElement('div');
    toast.className = 'rr-record-toast';
    toast.innerHTML = `
      ${SVG_ICONS.rewind}
      <span><strong>Clone ${info.slot} recorded</strong>${
        info.replaced ? ' (replaced the oldest)' : ''
      }</span>`;
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'rr-record-undo';
    undo.innerHTML = `<span>Undo</span><kbd class="rr-kbd">U</kbd>`;
    const doUndo = (): void => {
      if (!gameController.canUndoRecord()) return;
      this.closeModal();
      toast.remove();
      window.removeEventListener('keydown', onKey);
      gameController.undoRecord();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'u' || e.key === 'U') doUndo();
    };
    undo.addEventListener('click', doUndo);
    window.addEventListener('keydown', onKey);
    toast.appendChild(undo);
    this.root.appendChild(toast);
    this.recordToastTimer = window.setTimeout(() => {
      toast.remove();
      window.removeEventListener('keydown', onKey);
      gameController.clearRecordUndo();
      this.recordToastTimer = null;
    }, 3500);
  }

  /** "Stage preview: tap to skip" while the camera sweeps the chamber. */
  public showPreviewChip(onSkip: () => void): void {
    this.hidePreviewChip();
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'rr-preview-chip';
    chip.innerHTML = `<strong>Stage preview</strong><span>tap to skip</span>`;
    chip.addEventListener('click', () => onSkip());
    this.root.appendChild(chip);
  }

  public hidePreviewChip(): void {
    this.root.querySelector('.rr-preview-chip')?.remove();
  }

  public flashHint(text: string): void {
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('hidden');
    if (this.hintTimer !== null) window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => {
      this.hintEl.classList.add('hidden');
      this.hintTimer = null;
    }, 2600);
  }

  public hideRelayCallout(): void {
    this.relayCalloutEl.classList.add('hidden');
    if (this.relayCalloutRaf !== null) {
      window.cancelAnimationFrame(this.relayCalloutRaf);
      this.relayCalloutRaf = null;
    }
    if (this.relayCalloutTimer !== null) {
      window.clearTimeout(this.relayCalloutTimer);
      this.relayCalloutTimer = null;
    }
  }

  private scheduleRelayCallout(): void {
    if (this.relayCalloutRaf !== null) {
      window.cancelAnimationFrame(this.relayCalloutRaf);
    }
    this.relayCalloutRaf = window.requestAnimationFrame(() => {
      this.relayCalloutRaf = null;
      this.maybeShowRelayCallout();
    });
  }

  private maybeShowRelayCallout(): void {
    if (gameController.mode !== 'play' || gameController.isWatchingReplay) {
      this.hideRelayCallout();
      return;
    }
    if (
      gameController.pausedForModal ||
      !this.modalContainer.classList.contains('hidden')
    ) {
      return;
    }
    const lvl = gameController.currentLevel;
    const isDaily = DAILY_LEVELS.some((d) => d.id === lvl.id);
    if (!isDaily) {
      this.hideRelayCallout();
      return;
    }
    if (this.seenRelayCallouts.has(lvl.id)) return;
    const relay = gameController.isRelayRun()
      ? gameController.relayGhost
      : null;
    const isStarter = isStarterDaily(lvl.id);
    if (!relay && !isStarter) return;

    this.hideRelayCallout();
    this.seenRelayCallouts.add(lvl.id);
    this.relayCalloutEl.classList.toggle('starter', !relay);

    const kicker = relay
      ? 'Golden Relay Ghost — Slot 1'
      : 'Starter Daily Drill';
    const roleNote =
      relay && relay.roleLabel ? ` (${escapeHtml(relay.roleLabel)})` : '';
    const bodyHtml = relay
      ? `<strong>${escapeHtml(relay.username)}</strong> replays automatically in <strong>Slot 1</strong>${roleNote}. Watch their path and record your own echo alongside them!`
      : `<strong>${escapeHtml(lvl.title)}</strong> is a warm-up Daily Drill — clear solo drills to sharpen timing or tackle <strong>Today’s Daily</strong> for community Relay Ghosts.`;

    this.relayCalloutEl.innerHTML = `
      <div class="rr-relay-callout-top">
        <span class="rr-relay-callout-kicker"><i class="rr-relay-callout-dot" aria-hidden="true"></i><span>${kicker}</span></span>
        <button type="button" class="rr-relay-callout-close" aria-label="Dismiss callout">×</button>
      </div>
      <div class="rr-relay-callout-body">${bodyHtml}</div>`;
    this.relayCalloutEl
      .querySelector('.rr-relay-callout-close')
      ?.addEventListener('click', () => this.hideRelayCallout());
    this.relayCalloutEl.classList.remove('hidden');
    this.relayCalloutTimer = window.setTimeout(
      () => this.hideRelayCallout(),
      6500
    );
  }

  // ── Chamber editor chrome ────────────────────────────────────────────────

  private buildEditorChrome(): void {
    const tools = document.createElement('div');
    tools.className = 'rr-editor-tools';
    for (const tool of EDITOR_TOOLS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rr-tool-btn';
      btn.title = tool.hint;
      btn.innerHTML = `${TOOL_ICONS[tool.id]}<span>${tool.label}</span>`;
      btn.addEventListener('click', () =>
        gameController.setEditorTool(tool.id)
      );
      this.editorToolButtons.set(tool.id, btn);
      tools.appendChild(btn);
    }

    const colors = document.createElement('div');
    colors.className = 'rr-editor-colors';
    colors.title =
      'Switch & laser colour: a laser turns off while every switch of its colour is held';
    for (const color of EDITOR_COLORS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rr-color-dot';
      btn.style.setProperty('--dot', COLOR_HEX[color]);
      btn.setAttribute('aria-label', `${color} switches and lasers`);
      btn.addEventListener('click', () => gameController.setEditorColor(color));
      this.editorColorButtons.set(color, btn);
      colors.appendChild(btn);
    }

    this.editorThemeBtn.type = 'button';
    this.editorThemeBtn.className = 'rr-tool-btn theme';
    this.editorThemeBtn.title = 'Change the backdrop';
    this.editorThemeBtn.addEventListener('click', () =>
      gameController.cycleEditorTheme()
    );

    this.editorTopEl.appendChild(tools);
    this.editorTopEl.appendChild(colors);
    this.editorTopEl.appendChild(this.editorThemeBtn);

    const actions = document.createElement('div');
    actions.className = 'rr-editor-actions';

    const starterBtn = document.createElement('button');
    starterBtn.type = 'button';
    starterBtn.className = 'rr-btn-ghost compact';
    starterBtn.innerHTML = `${SVG_ICONS.reset}<span>Starter</span>`;
    starterBtn.title = 'Replace your draft with the starter chamber';
    let armedUntil = 0;
    starterBtn.addEventListener('click', () => {
      soundManager.playUiClick();
      if (Date.now() < armedUntil) {
        armedUntil = 0;
        starterBtn.innerHTML = `${SVG_ICONS.reset}<span>Starter</span>`;
        gameController.resetEditorToStarter();
        return;
      }
      armedUntil = Date.now() + 2500;
      starterBtn.innerHTML = `${SVG_ICONS.reset}<span>Tap again to reset</span>`;
      window.setTimeout(() => {
        starterBtn.innerHTML = `${SVG_ICONS.reset}<span>Starter</span>`;
      }, 2500);
    });

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'rr-btn-ghost compact';
    exitBtn.innerHTML = `${SVG_ICONS.close}<span>Exit</span>`;
    exitBtn.title = 'Leave the editor (your draft is kept)';
    exitBtn.addEventListener('click', () => {
      soundManager.playUiClick();
      gameController.exitEditor();
      this.openChambersPage({ withSound: false, category: 'community' });
    });

    const testBtn = document.createElement('button');
    testBtn.type = 'button';
    testBtn.className = 'rr-btn-gold compact';
    testBtn.dataset.role = 'test';
    testBtn.addEventListener('click', () => {
      const solved = gameController.verifiedSolution;
      if (solved) {
        soundManager.playUiClick();
        this.openPublishModal(solved);
        return;
      }
      const problem = gameController.startVerification();
      if (problem) {
        this.editorStatusEl.className = 'rr-editor-status error shake';
        this.editorStatusEl.textContent = problem;
      }
    });

    actions.appendChild(starterBtn);
    actions.appendChild(exitBtn);
    actions.appendChild(testBtn);
    this.editorBottomEl.appendChild(this.editorStatusEl);
    this.editorBottomEl.appendChild(actions);
  }

  private refreshEditorChrome(): void {
    const tool = gameController.editorTool;
    for (const [id, btn] of this.editorToolButtons) {
      btn.classList.toggle('active', id === tool);
    }
    const colorRelevant = tool === 'switch' || tool === 'laser';
    for (const [color, btn] of this.editorColorButtons) {
      btn.classList.toggle('active', color === gameController.editorColor);
      btn.classList.toggle('dim', !colorRelevant);
    }
    const spec = gameController.editorSpec;
    const theme = EDITOR_THEMES[spec.theme] ?? EDITOR_THEMES[0]!;
    this.editorThemeBtn.innerHTML = `<span class="rr-theme-swatch" style="background-image:url('${theme.url}')"></span><span>${escapeHtml(theme.name)}</span>`;

    const problems = gameController.editorProblems();
    const notice = gameController.editorNotice;
    const extras: string[] = [];
    if ((spec.spikes?.length ?? 0) > 0) {
      extras.push(`Spikes ${spec.spikes?.length}`);
    }
    if ((spec.crates?.length ?? 0) > 0) {
      extras.push(`Crates ${spec.crates?.length}`);
    }
    if ((spec.springs?.length ?? 0) > 0) {
      extras.push(`Springs ${spec.springs?.length}`);
    }
    if (spec.key) extras.push('Key ✓');
    const counts = [
      `Sw ${spec.switches.length}/3`,
      `Ls ${spec.lasers.length}/4`,
      ...extras,
    ].join(' | ');
    if (notice) {
      this.editorStatusEl.className = 'rr-editor-status error';
      this.editorStatusEl.textContent = notice;
    } else if (problems[0]) {
      this.editorStatusEl.className = 'rr-editor-status warn';
      this.editorStatusEl.textContent = `${problems[0]} — ${counts}`;
    } else {
      this.editorStatusEl.className = 'rr-editor-status ok';
      this.editorStatusEl.textContent = gameController.verifiedSolution
        ? '✓ Beaten! Ready to publish.'
        : `✓ Ready. Beat it once to publish — ${counts}`;
    }

    const testBtn =
      this.editorBottomEl.querySelector<HTMLButtonElement>(
        '[data-role="test"]'
      );
    if (testBtn) {
      testBtn.innerHTML = gameController.verifiedSolution
        ? `${SVG_ICONS.share}<span>Publish</span>`
        : `${SVG_ICONS.play}<span>Test &amp; Publish</span>`;
      testBtn.classList.toggle('disabled', problems.length > 0);
    }
  }

  // ── Guided tutorial ──────────────────────────────────────────────────────

  private refreshCoach(): void {
    const show =
      gameController.mode === 'tutorial' && !gameController.isWatchingReplay;
    this.coachEl.classList.toggle('hidden', !show);
    if (!show) return;

    const step = gameController.tutorialStep;
    const copy = TUTORIAL_COPY[step];
    const stepIdx = step === 'reach-switch' ? 0 : step === 'record' ? 1 : 2;
    const dots = [0, 1, 2]
      .map(
        (i) =>
          `<span class="rr-coach-dot ${i < stepIdx ? 'done' : i === stepIdx ? 'now' : ''}"></span>`
      )
      .join('');
    const notice = gameController.tutorialNotice;
    // Phones have no R key: point at the on-screen Record button instead.
    const touch = getStageLayout().controls === 'touch';
    const recordTitle =
      step !== 'record'
        ? copy.title
        : touch
          ? `Now tap Record <span class="rr-coach-chip">${SVG_ICONS.rewind}</span>`
          : `${copy.title} <kbd class="rr-kbd big">R</kbd>`;
    this.coachEl.className = `rr-coach step-${step}`;
    this.coachEl.innerHTML = `
      <div class="rr-coach-top"><span class="rr-coach-kicker">${copy.kicker}</span><span class="rr-coach-dots">${dots}</span></div>
      <div class="rr-coach-title">${recordTitle}</div>
      <div class="rr-coach-body ${notice ? 'notice' : ''}">${escapeHtml(notice ?? copy.body)}</div>
      ${step === 'reach-switch' ? this.coachKeysHtml(touch) : ''}
    `;
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'rr-coach-skip';
    skip.textContent = 'Skip tutorial';
    skip.addEventListener('click', () => {
      soundManager.playUiClick();
      gameController.finishTutorial(true);
      this.openChambersPage({ withSound: false });
    });
    this.coachEl.appendChild(skip);
  }

  /** Move and jump, for the tutorial's first step. */
  private coachKeysHtml(touch: boolean): string {
    const chip = (svg: string): string =>
      `<span class="rr-coach-chip">${svg}</span>`;
    const or = '<span class="rr-ctl-or">/</span>';
    // Each pair wraps as a whole.
    const group = (keys: string, what: string): string =>
      `<span class="rr-coach-key-group">${keys}<span>${what}</span></span>`;
    const move = touch
      ? `${chip(SVG_ICONS.left)}${chip(SVG_ICONS.right)}`
      : `${kbd('A')}${kbd('D')}${or}${kbd('←')}${kbd('→')}`;
    const jump = touch ? chip(SVG_ICONS.up) : `${kbd('W')}${or}${kbd('Space')}`;
    return `<div class="rr-coach-keys">${group(move, 'move')}${group(jump, 'jump')}</div>`;
  }

  public openTutorialCompleteModal(): void {
    gameController.pausedForModal = true;
    this.beginModal();

    const card = document.createElement('div');
    card.className = 'rr-modal-card victory-card';
    card.innerHTML = `
      <div class="rr-modal-badge">${TUTORIAL_COPY.done.kicker}</div>
      <h2 class="rr-victory-title small">${TUTORIAL_COPY.done.title}!</h2>
      <p class="rr-modal-subtitle">${TUTORIAL_COPY.done.body} Record a run, and your past self holds the door.</p>
      <div class="rr-chip-row center">
        <span class="rr-chip">1. Stand on a switch</span>
        <span class="rr-chip">2. Press R</span>
        <span class="rr-chip">3. Escape together</span>
      </div>
    `;
    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions vertical';

    const custom = gameController.customLevel;
    const customName = gameController.customLevelFor(
      gameController.currentLevel.id
    );
    const label =
      gameController.postKind === 'daily'
        ? 'Play Today’s Relay Chain'
        : custom
          ? `Play “${escapeHtml(custom.title)}”`
          : customName
            ? `Play “${escapeHtml(customName.title)}”`
            : 'Start the Campaign';
    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'rr-btn-gold large';
    goBtn.innerHTML = `${SVG_ICONS.play}<span>${label}</span>`;
    goBtn.addEventListener('click', () => {
      soundManager.playUiClick();
      this.closeModal();
      gameController.finishTutorial(false);
    });
    actions.appendChild(goBtn);

    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'rr-btn-ghost';
    againBtn.innerHTML = `${SVG_ICONS.reset}<span>Replay Tutorial</span>`;
    againBtn.addEventListener('click', () => {
      this.closeModal();
      gameController.startTutorial();
    });
    actions.appendChild(againBtn);

    this.attachModalCloseButton(card, () => {
      this.closeModal();
      gameController.finishTutorial(false);
      this.openChambersPage({ withSound: false });
    });
    card.appendChild(actions);
    this.modalContainer.appendChild(card);
  }

  // ── Publish a verified chamber ───────────────────────────────────────────

  public openPublishModal(solution: VerifiedSolution): void {
    gameController.pausedForModal = true;
    this.beginModal();

    const clones = solution.ghostRuns.length;
    const seconds = (ticksToMs(solution.ticks) / 1000).toFixed(2);
    const subreddit = subredditName();

    const card = document.createElement('div');
    card.className = 'rr-modal-card victory-card';
    card.innerHTML = `
      <div class="rr-modal-badge ok">✓ Chamber verified</div>
      <h2 class="rr-victory-title small">You beat your own chamber!</h2>
      <p class="rr-modal-subtitle">This run becomes the official solution, so everyone knows it can be done.</p>
      <div class="rr-victory-metrics">
        <div class="rr-metric-box"><small>Clones</small><strong>${clones}</strong></div>
        <div class="rr-metric-box"><small>Time</small><strong>${seconds}s</strong></div>
      </div>
    `;

    const field = document.createElement('label');
    field.className = 'rr-field';
    field.innerHTML = `<span>Chamber name</span>`;
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = EDITOR_TITLE_MAX;
    input.placeholder = 'e.g. The Long Way Round';
    input.autocomplete = 'off';
    field.appendChild(input);
    card.appendChild(field);

    const errorEl = document.createElement('div');
    errorEl.className = 'rr-field-error hidden';
    card.appendChild(errorEl);

    const actions = document.createElement('div');
    actions.className = 'rr-modal-actions vertical';

    const publishBtn = document.createElement('button');
    publishBtn.type = 'button';
    publishBtn.className = 'rr-btn-gold large';
    publishBtn.innerHTML = `${SVG_ICONS.share}<span>Publish to r/${escapeHtml(subreddit)}</span>`;
    publishBtn.addEventListener('click', () => {
      const title = input.value.trim();
      if (!title) {
        errorEl.textContent = 'Give your chamber a name first.';
        errorEl.classList.remove('hidden');
        input.focus();
        return;
      }
      soundManager.playUiClick();
      publishBtn.disabled = true;
      publishBtn.innerHTML = `<span>Publishing…</span>`;
      errorEl.classList.add('hidden');
      void gameController.publishDraft(title).then((result) => {
        if (result.ok) {
          soundManager.playVictory();
          showToast('Chamber published! Opening your post…');
          navigateTo(result.postUrl);
          return;
        }
        publishBtn.disabled = false;
        publishBtn.innerHTML = `${SVG_ICONS.share}<span>Publish to r/${escapeHtml(subreddit)}</span>`;
        errorEl.textContent = result.message;
        errorEl.classList.remove('hidden');
      });
    });
    actions.appendChild(publishBtn);

    const secondary = document.createElement('div');
    secondary.className = 'rr-secondary-row';
    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'rr-btn-ghost';
    againBtn.innerHTML = `${SVG_ICONS.reset}<span>Beat It Faster</span>`;
    againBtn.addEventListener('click', () => {
      this.closeModal();
      gameController.startVerification();
    });
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'rr-btn-ghost';
    editBtn.innerHTML = `${SVG_ICONS.create}<span>Keep Editing</span>`;
    editBtn.addEventListener('click', () => {
      this.closeModal();
      gameController.backToEditor();
    });
    secondary.appendChild(againBtn);
    secondary.appendChild(editBtn);
    actions.appendChild(secondary);

    this.attachModalCloseButton(card, () => {
      this.closeModal();
      gameController.backToEditor();
    });
    card.appendChild(actions);
    this.modalContainer.appendChild(card);
    window.setTimeout(() => input.focus(), 60);
  }

  /** Marks a clone's HUD slot with how it died (until the run resets). */
  public markCloneFate(ghostIdx: number, fate: CloneFate): void {
    if (fate === 'active') return;
    const slot = this.clonePillsEl.querySelector<HTMLElement>(
      `.rr-runner-slot[data-slot="${ghostIdx}"]`
    );
    if (!slot) return;
    const info = FATE_SLOTS[fate];
    slot.classList.add('fate', `fate-${fate}`);
    slot.title = info.title;
    slot.innerHTML = info.icon;
  }

  /**
   * A corrupted clone's HUD slot wears its strain's colour as a rim (Stall
   * grey, Loop amber, Mirror cyan, Feral crimson); '' clears it.
   */
  public markCloneStrain(ghostIdx: number, strain: string): void {
    const slot = this.clonePillsEl.querySelector<HTMLElement>(
      `.rr-runner-slot[data-slot="${ghostIdx}"]`
    );
    if (!slot) return;
    const rims: Record<string, string> = {
      stall: '#b9b4cc',
      loop: '#ffbe0b',
      mirror: '#7fe7ff',
      feral: '#ff3d5a',
      // Stage 80: the Echo Thief's puppet.
      hijack: '#8a4dff',
    };
    const rim = rims[strain];
    slot.style.boxShadow = rim ? `0 0 0 2px ${rim}` : '';
    if (rim) slot.dataset.strain = strain;
    else delete slot.dataset.strain;
  }

  /** Brief glow on a clone's HUD slot when it presses a switch for you. */
  public pulseCloneSlot(ghostIdx: number): void {
    const durationMs = 900;
    this.slotAssistUntil.set(ghostIdx, performance.now() + durationMs);
    const slot = this.clonePillsEl.querySelector<HTMLElement>(
      `.rr-runner-slot[data-slot="${ghostIdx}"]`
    );
    if (slot) {
      slot.classList.remove('assist');
      void slot.offsetWidth; // restart the animation
      slot.classList.add('assist');
    }
    window.setTimeout(() => {
      this.slotAssistUntil.delete(ghostIdx);
      this.clonePillsEl
        .querySelector(`.rr-runner-slot[data-slot="${ghostIdx}"]`)
        ?.classList.remove('assist');
    }, durationMs);
  }
}
