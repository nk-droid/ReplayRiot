import type { StutterPower } from './bosses';
import type { ChainOwnerState } from './chain';
import type { LevelDef, PlatformDef, Point, QuiverDef } from './levels';
import type {
  ActorState,
  BowState,
  CloneFate,
  FailCause,
  ShotState,
  SimulationState,
  Strain,
} from './simulation';

/**
 * Stage 118 · The Stutter Choir (the Frozen Spire's finale, Region 6).
 * Spec: plans/campaign/bosses/stutter-choir.md and stages/stage_118.md.
 * Three stitched porcelain masks on an organ (Crescent, Star, Bell) sing a
 * hymn on a fixed bar of 8 beats (60 ticks each). It introduces:
 *
 * - **Stutter:** at the tick a mask starts a note, every echo whose
 *   recording clock runs (clean, Mirror and Loop echoes; spent ones too) is
 *   put back exactly as it was 30 ticks earlier (position, speed, facing,
 *   footing, recording clock, bow and quiver, an untied hook it threw in
 *   that half-second) and replays them. A chord (two masks) snaps it 60;
 *   the Amen snaps it every 30 ticks for 2 s. The world is not put back:
 *   arrows in flight fly on, plates and tied chains stay. **You are the
 *   present and never stutter** (the doc's core rule, see CHOIR_API.md's
 *   open call): an echo you record replays later than you played it, by
 *   30 ticks per note it hears, and an arrow it loosed in the 30 ticks
 *   before a note is loosed again.
 * - **Hymn order:** a singing mouth (visor up) takes an arrow only for the
 *   verse's next line: that silences it (its beats turn to rests). A hit
 *   on any other singing mask is a **Discord**: every mask silenced this
 *   verse wakes and a Shard Chorus follows. And the hymn waits for no one:
 *   once a line is silenced, the next line's very next note must be
 *   silenced too, or the verse falls apart the same way.
 * - **Stitches:** P1 and the P3 chord take one arrow; P2's double stitches
 *   and the Amen's four are cut only by an arrow **and its repeats** (the
 *   same shot loosed again by a stutter): an arrow nobody repeats tears a
 *   stitch that mends. The chord needs both masks hit within 30 ticks.
 * - **Visors:** in phases with `visors`, a mask's frost visor lifts only
 *   while its glyph plate is held. The Amen needs the Star plate held from
 *   its first glow (60 ticks before) to its last note.
 * - **Shard Chorus** (beat 7, and on a Discord): an aim line to the body
 *   nearest the organ console (ties: you, then the older echo; the same
 *   rule for every body, so a recording sees what its replay sees); 36
 *   ticks later every waking mask throws an ice shard along it. It kills
 *   you, shoots an echo it meets, and shatters on stone, ice ledges,
 *   crates and stalled echoes.
 * - **Refrain** (a `refrain` beat while Star still sings): the clean echo
 *   nearest the organ console is ringed 45 ticks, then fractures to Loop.
 * Every rule reads the phase clock, positions and recordings, so the
 * server replays a clear exactly.
 */

export type ChoirGlyph = 'crescent' | 'star' | 'bell';
export const CHOIR_GLYPHS: ChoirGlyph[] = ['crescent', 'star', 'bell'];

/** One beat of the bar: a mask, a chord, the Refrain, the Chorus or a rest. */
export type ChoirBeat = ChoirGlyph | ChoirGlyph[] | 'refrain' | 'chorus' | null;

/** One line of the verse: a mask, or a chord of masks silenced together. */
export type ChoirLine = ChoirGlyph | ChoirGlyph[];

/** One phase of the fight (one verse, one segment of the chamber). */
export type ChoirPhaseDef = {
  /** What the phase asks of you (its title card). */
  rule: string;
  /** Phase tick of the first bar's beat 0. */
  barStart: number;
  /** The bar's 8 beats. */
  bar: ChoirBeat[];
  /** How long a note keeps its mouth open (the Amen: the power's). */
  noteTicks: number;
  /** Arrows a mouth needs in one note (> 1: an arrow and its repeats). */
  stitches: number;
  /** The verse, in order. */
  verse: ChoirLine[];
  /** Seals each line breaks; the last line is the Phase Break. */
  lineSeals: number[];
  /** Frost visors: a mask's visor lifts only while this plate is held. */
  visors?: Partial<Record<ChoirGlyph, string>>;
  /** The last line (Star) is sung as the Amen. */
  amen?: boolean;
  /** Platforms and plates only in this phase. */
  layer?: string[];
  quiver?: QuiverDef;
};

/** A mask singing now. */
export type ChoirNote = {
  mask: ChoirGlyph;
  from: number;
  until: number;
  kind: 'note' | 'chord' | 'amen';
  /** It was the verse's next line when it began (the hymn waits for it). */
  line: boolean;
};

export type ChoirShard = {
  id: number;
  mask: ChoirGlyph;
  x: number;
  y: number;
  /** px per tick. */
  vx: number;
  vy: number;
};

export type ChoirChorus = {
  /** Telegraph start (the aim is fixed here) and release. */
  aimAt: number;
  fireAt: number;
  aim: Point;
  masks: ChoirGlyph[];
};

/** An echo as it was at the start of a tick (what a stutter restores). */
export type ChoirEchoSnap = {
  tick: number;
  clock: number;
  strain: Strain;
  body: Record<string, unknown>;
  bow: BowState | null;
  chain: ChainOwnerState | null;
};

export type ChoirState = {
  phase: number;
  /** The phase tick being played (`state.tick`). */
  clock: number;
  silenced: ChoirGlyph[];
  /** Index of the verse's next line. */
  line: number;
  sealsBroken: number;
  notes: ChoirNote[];
  /** This note's arrows per mask: shot key → arrows. */
  hits: Partial<Record<ChoirGlyph, Record<string, number>>>;
  /** The chord's hits this note (clock of the hit). */
  chordHits: Partial<Record<ChoirGlyph, number>>;
  /** The Amen: its glow (telegraph) start, note start and end. */
  amen: { at: number; from: number; until: number } | null;
  choruses: ChoirChorus[];
  shards: ChoirShard[];
  nextShard: number;
  refrain: { at: number; fireAt: number; target: number } | null;
  discordAt: number;
  discordMask: ChoirGlyph | null;
  /** Last stutter (tick, ticks) and all stutter ticks so far this phase. */
  stutterAt: number;
  stutterTicks: number;
  stutterTotal: number;
  /** Each shot's key: its owner and owner's clock when it was loosed. */
  shotKeys: Record<number, string>;
  lastShotId: number;
  /** Per echo: a ring of its last `bufferTicks` start-of-tick states. */
  snaps: Array<Array<ChoirEchoSnap | null>>;
  silencedAt: Partial<Record<ChoirGlyph, number>>;
  hitAt: number;
  broken: boolean;
  defeated: boolean;
  defeatedAt: number;
};

/** The run's hooks for the Choir's turn. */
export type ChoirContext = {
  endClone: (ghost: ActorState, fate: Exclude<CloneFate, 'active'>) => void;
  failRun: (cause: Exclude<FailCause, ''>, reason: string) => void;
  fracture: (idx: number, strain: Strain) => void;
  solidPlatforms: PlatformDef[];
};

const ACTOR_W = 28;
const ACTOR_H = 38;

// ── Definitions ───────────────────────────────────────────────────────────

/** The chamber's stutter power, if the Stutter Choir runs it. */
export const choirPower = (level: LevelDef): StutterPower | null => {
  const p = level.boss?.boss.power;
  return p && p.kind === 'stutter' && level.choir?.length ? p : null;
};

export const choirPhase = (
  level: LevelDef,
  phase: number
): ChoirPhaseDef | null => level.choir?.[phase] ?? null;

export const isFinalChoirPhase = (level: LevelDef, phase: number): boolean =>
  phase >= (level.choir?.length ?? 1) - 1;

const phaseLevels = new WeakMap<LevelDef, Map<number, LevelDef>>();

/**
 * The chamber as one phase sees it: only that phase's layer of platforms
 * and plates (plus what belongs to no layer), and the phase's quiver.
 */
export const choirPhaseLevel = (level: LevelDef, segment: number): LevelDef => {
  const phases = level.choir;
  if (!phases || phases.length === 0) return level;
  let cache = phaseLevels.get(level);
  if (!cache) {
    cache = new Map();
    phaseLevels.set(level, cache);
  }
  const hit = cache.get(segment);
  if (hit) return hit;
  const layered = new Set(phases.flatMap((p) => p.layer ?? []));
  const mine = new Set(phases[segment]?.layer ?? []);
  const keep = (item: { id: string }): boolean =>
    !layered.has(item.id) || mine.has(item.id);
  const quiver = phases[segment]?.quiver;
  const out: LevelDef = {
    ...level,
    platforms: level.platforms.filter(keep),
    switches: level.switches.filter(keep),
    ...(quiver ? { quiver } : {}),
  };
  cache.set(segment, out);
  return out;
};

/** The longest snap-back a phase can ask for (a chord of every mask). */
const bufferTicks = (power: StutterPower): number =>
  power.stutterTicks * CHOIR_GLYPHS.length;

export const createChoirState = (
  level: LevelDef,
  segment: number,
  echoes: number
): ChoirState | null => {
  const def = choirPhase(level, segment);
  const power = choirPower(level);
  if (!def || !power) return null;
  const size = bufferTicks(power);
  return {
    phase: segment,
    clock: 0,
    silenced: [],
    line: 0,
    sealsBroken: 0,
    notes: [],
    hits: {},
    chordHits: {},
    amen: null,
    choruses: [],
    shards: [],
    nextShard: 1,
    refrain: null,
    discordAt: -1000,
    discordMask: null,
    stutterAt: -1000,
    stutterTicks: 0,
    stutterTotal: 0,
    shotKeys: {},
    lastShotId: 0,
    snaps: Array.from({ length: echoes }, () =>
      Array.from({ length: size + 1 }, () => null)
    ),
    silencedAt: {},
    hitAt: -1000,
    broken: false,
    defeated: false,
    defeatedAt: -1,
  };
};

// ── Geometry ──────────────────────────────────────────────────────────────

export type ChoirMaskBox = {
  mask: ChoirGlyph;
  face: { x: number; y: number; w: number; h: number };
  mouth: { y0: number; y1: number };
  /** The mouth's centre (shards leave from here). */
  centre: Point;
};

/** Each mask's face and mouth band in world px. */
export const choirMasks = (
  level: LevelDef,
  power: StutterPower
): ChoirMaskBox[] => {
  const feet = { x: level.boss?.x ?? 0, y: level.boss?.y ?? 0 };
  return CHOIR_GLYPHS.map((mask) => {
    const m = power.masks[mask];
    const face = { x: feet.x + m.dx, y: feet.y + m.dy, w: m.w, h: m.h };
    const mouth = { y0: face.y + m.mouth[0], y1: face.y + m.mouth[1] };
    return {
      mask,
      face,
      mouth,
      centre: { x: face.x + face.w / 2, y: (mouth.y0 + mouth.y1) / 2 },
    };
  });
};

const lineMasks = (line: ChoirLine | undefined): ChoirGlyph[] =>
  line === undefined ? [] : Array.isArray(line) ? line : [line];

/** The masks the verse wants next (empty once it's sung). */
export const choirNextMasks = (
  g: ChoirState,
  def: ChoirPhaseDef
): ChoirGlyph[] => lineMasks(def.verse[g.line]);

/** Whether this line is the Amen (the last, Star's, in an `amen` phase). */
const isAmenLine = (def: ChoirPhaseDef, line: number): boolean =>
  Boolean(def.amen) && line === def.verse.length - 1;

/** The visor of a mask is up (no visor this phase, or its plate held). */
export const choirVisorUp = (
  state: SimulationState,
  def: ChoirPhaseDef,
  mask: ChoirGlyph
): boolean => {
  const plate = def.visors?.[mask];
  return !plate || Boolean(state.activeSwitches[plate]);
};

// ── The bar ───────────────────────────────────────────────────────────────

/** The beat that starts at this phase tick (null between beats). */
export const choirBeatAt = (
  def: ChoirPhaseDef,
  power: StutterPower,
  tick: number
): { index: number; beat: ChoirBeat } | null => {
  const rel = tick - def.barStart;
  if (rel < 0 || rel % power.beatTicks !== 0) return null;
  const index = rel / power.beatTicks;
  const beat = def.bar[index % def.bar.length] ?? null;
  return { index, beat };
};

/** The masks a beat would sing with this silenced set. */
const beatSingers = (beat: ChoirBeat, silenced: ChoirGlyph[]): ChoirGlyph[] => {
  if (beat === null || beat === 'refrain' || beat === 'chorus') return [];
  return lineMasks(beat).filter((m) => !silenced.includes(m));
};

export type ChoirPlannedNote = {
  at: number;
  masks: ChoirGlyph[];
  kind: 'note' | 'chord' | 'amen';
  /** Ticks it snaps echoes back at `at` (the Amen: again every 30). */
  stutter: number;
};

/**
 * The notes from `from` to `to` (phase ticks) if nothing more is silenced:
 * the Hymn Staff's preview. The Amen is assumed sung whenever it's due.
 */
export const choirUpcoming = (
  state: SimulationState,
  from: number,
  to: number
): ChoirPlannedNote[] => {
  const g = state.choir;
  const power = choirPower(state.level);
  const def = g ? choirPhase(state.level, g.phase) : null;
  if (!g || !power || !def || g.broken || g.defeated) return [];
  const out: ChoirPlannedNote[] = [];
  const first = Math.max(
    def.barStart,
    def.barStart +
      Math.ceil((from - def.barStart) / power.beatTicks) * power.beatTicks
  );
  for (let t = first; t < to; t += power.beatTicks) {
    const b = choirBeatAt(def, power, t);
    if (!b) continue;
    const singers = beatSingers(b.beat, g.silenced);
    if (singers.length === 0) continue;
    const amen =
      singers.length === 1 && singers[0] === 'star' && isAmenLine(def, g.line);
    out.push({
      at: t,
      masks: singers,
      kind: amen ? 'amen' : singers.length > 1 ? 'chord' : 'note',
      stutter: power.stutterTicks * singers.length,
    });
  }
  // The Amen running now keeps snapping echoes every 30 ticks.
  if (g.amen) {
    for (let k = 1; k * power.amen.every < power.amen.ticks; k += 1) {
      const at = g.amen.from + k * power.amen.every;
      if (at >= from && at < to) {
        out.push({
          at,
          masks: ['star'],
          kind: 'amen',
          stutter: power.stutterTicks,
        });
      }
    }
    out.sort((a, b) => a.at - b.at);
  }
  return out;
};

// ── Seals ─────────────────────────────────────────────────────────────────

const silenceLine = (
  state: SimulationState,
  g: ChoirState,
  def: ChoirPhaseDef,
  owner: number | string
): void => {
  const masks = choirNextMasks(g, def);
  for (const m of masks) {
    if (!g.silenced.includes(m)) g.silenced.push(m);
    g.silencedAt[m] = g.clock;
    delete g.hits[m];
    state.events.push(`choir-silenced:${m}:${owner}`);
  }
  // Its notes end now: the mouths fall shut.
  g.notes = g.notes.filter((n) => !masks.includes(n.mask));
  g.chordHits = {};
  if (masks.includes('star')) g.amen = null;
  g.sealsBroken += def.lineSeals[g.line] ?? 1;
  g.line += 1;
  g.hitAt = g.clock;
  state.events.push(`choir-seal:${owner}:${g.sealsBroken}`);
  if (g.line < def.verse.length) return;
  state.shackles = [];
  g.shards = [];
  g.choruses = [];
  g.refrain = null;
  if (!isFinalChoirPhase(state.level, g.phase)) {
    g.broken = true;
    state.status = 'escaped';
    state.events.push(`phase-cleared:${g.phase}`);
    state.events.push('level-escaped');
    return;
  }
  g.defeated = true;
  g.defeatedAt = g.clock;
  g.notes = [];
  state.events.push('choir-defeated');
};

/** Every mask silenced this verse wakes; the verse starts over. */
const wakeVerse = (
  state: SimulationState,
  g: ChoirState,
  why: string
): void => {
  if (g.line === 0 && g.silenced.length === 0) return;
  g.silenced = [];
  g.silencedAt = {};
  g.line = 0;
  g.sealsBroken = 0;
  g.amen = null;
  g.chordHits = {};
  state.events.push(`choir-woke:${why}`);
};

/**
 * Where the Chorus aims: the centre of the live body nearest the organ
 * console (you first on a tie, then the older echo; stone is no target).
 */
const chorusAim = (state: SimulationState, power: StutterPower): Point => {
  const consoleX = (state.level.boss?.x ?? 0) + power.refrain.consoleDx;
  let best: ActorState = state.player;
  let bestD = Infinity;
  for (const a of [state.player, ...state.ghosts]) {
    if (!a.alive || a.strain === 'stall') continue;
    const d = Math.abs(a.x + ACTOR_W / 2 - consoleX);
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return { x: best.x + ACTOR_W / 2, y: best.y + ACTOR_H / 2 };
};

/** A Shard Chorus aimed at the body nearest the organ, now. */
const startChorus = (
  state: SimulationState,
  g: ChoirState,
  power: StutterPower
): void => {
  const masks = CHOIR_GLYPHS.filter((m) => !g.silenced.includes(m));
  if (masks.length === 0) return;
  const aim = chorusAim(state, power);
  g.choruses.push({
    aimAt: g.clock,
    fireAt: g.clock + power.chorus.telegraph,
    aim,
    masks,
  });
  state.events.push(
    `choir-chorus-aim:${Math.round(aim.x)}:${Math.round(aim.y)}`
  );
};

/** An arrow in a singing mouth out of the hymn's order. */
const discord = (
  state: SimulationState,
  g: ChoirState,
  power: StutterPower,
  mask: ChoirGlyph,
  owner: number
): void => {
  g.discordAt = g.clock;
  g.discordMask = mask;
  state.events.push(`choir-discord:${mask}:${owner}`);
  wakeVerse(state, g, 'discord');
  startChorus(state, g, power);
};

// ── The stutter ───────────────────────────────────────────────────────────

/** Every ActorState field a stutter puts back (not fate, strain or ids). */
const BODY_FIELDS = [
  'x',
  'y',
  'vx',
  'vy',
  'facing',
  'onGround',
  'coyoteTicks',
  'jumpBufferTicks',
  'prevJumpPressed',
  'lastMoveDir',
  'rideIdx',
  'mountLocked',
  'springLaunch',
  'groundId',
  'strainTicks',
  'savedVy',
  'stunTicks',
  'lampTicks',
  'knockTicks',
  'knockVx',
  'swingLaunched',
] as const;

const copyOwner = (o: ChainOwnerState): ChainOwnerState => ({
  ...o,
  swing: o.swing ? { ...o.swing } : null,
});

const snapEcho = (state: SimulationState, i: number): ChoirEchoSnap => {
  const gh = state.ghosts[i]!;
  const body: Record<string, unknown> = {};
  const src = gh as unknown as Record<string, unknown>;
  for (const k of BODY_FIELDS) body[k] = src[k];
  const owner = state.chain?.owners[i + 1];
  return {
    tick: state.tick,
    clock: state.ghostClocks[i] ?? state.ghostClock,
    strain: gh.strain,
    body,
    bow: gh.bow ? { ...gh.bow } : null,
    chain: owner ? copyOwner(owner) : null,
  };
};

/** Whether this echo's recording clock runs (it can stutter). */
export const choirStutters = (gh: ActorState): boolean =>
  gh.alive &&
  !gh.hijack &&
  (gh.strain === 'none' || gh.strain === 'mirror' || gh.strain === 'loop');

const restoreEcho = (
  state: SimulationState,
  i: number,
  snap: ChoirEchoSnap
): void => {
  const gh = state.ghosts[i]!;
  const dst = gh as unknown as Record<string, unknown>;
  for (const k of BODY_FIELDS) {
    if (snap.body[k] === undefined) delete dst[k];
    else dst[k] = snap.body[k];
  }
  gh.bow = snap.bow ? { ...snap.bow } : null;
  // Whoever rides it isn't dragged along: the snap is no move.
  gh.prevX = gh.x;
  state.ghostClocks[i] = snap.clock;
  // An untied hook it threw in the window retracts (it throws it again);
  // a tied chain is the world's and stays.
  const ch = state.chain;
  const o = ch?.owners[i + 1];
  if (!ch || !o || !snap.chain) return;
  const was = snap.chain;
  if (o.status === 'tied') return;
  const cur =
    o.status === 'out'
      ? ch.chains.find((c) => c.id === o.chainId && c.owner === i)
      : undefined;
  const fresh =
    cur !== undefined &&
    !cur.tie &&
    (was.status !== 'out' || was.chainId !== o.chainId);
  if (fresh) {
    ch.chains = ch.chains.filter((c) => c !== cur);
    Object.assign(o, copyOwner(was));
    return;
  }
  if (o.status === was.status && o.chainId === was.chainId) {
    Object.assign(o, copyOwner(was));
  }
};

/** Snap-back ticks this tick asks of every echo. */
const stutterNow = (g: ChoirState, power: StutterPower): number => {
  let s = 0;
  for (const n of g.notes) {
    if (n.from === g.clock) s += power.stutterTicks;
  }
  if (g.amen && g.clock > g.amen.from && g.clock < g.amen.until) {
    if ((g.clock - g.amen.from) % power.amen.every === 0) {
      s += power.stutterTicks;
    }
  }
  return s;
};

/** The notes that begin on this tick (a beat, a chord, the Amen). */
const beginNotes = (
  state: SimulationState,
  g: ChoirState,
  def: ChoirPhaseDef,
  power: StutterPower
): void => {
  const b = choirBeatAt(def, power, g.clock);
  if (!b) return;
  const singers = beatSingers(b.beat, g.silenced);
  if (singers.length === 0) return;
  const next = choirNextMasks(g, def);
  const isLine = next.length > 0 && singers.every((m) => next.includes(m));
  if (
    g.amen &&
    g.amen.from === g.clock &&
    singers.length === 1 &&
    singers[0] === 'star'
  ) {
    g.notes.push({
      mask: 'star',
      from: g.clock,
      until: g.amen.until,
      kind: 'amen',
      line: true,
    });
    g.hits.star = {};
    state.events.push('choir-amen');
    return;
  }
  const kind = singers.length > 1 ? 'chord' : 'note';
  for (const m of singers) {
    g.notes.push({
      mask: m,
      from: g.clock,
      until: g.clock + def.noteTicks,
      kind,
      line: isLine,
    });
    g.hits[m] = {};
  }
  if (kind === 'chord') g.chordHits = {};
  state.events.push(`choir-${kind}:${singers.join('+')}`);
};

/**
 * The Choir's start of tick, before any echo reads its input: notes that
 * begin now open their mouths, every echo with a running clock snaps back
 * by the stutter (30 per singing mask; the Amen's every 30), and each
 * echo's state is kept for later snaps.
 */
export const choirTickStart = (state: SimulationState): void => {
  const g = state.choir;
  const power = choirPower(state.level);
  if (!g || !power) return;
  const def = choirPhase(state.level, g.phase);
  if (!def) return;
  g.clock = state.tick;
  const live = !g.broken && !g.defeated;
  if (live) beginNotes(state, g, def, power);
  const s = live ? stutterNow(g, power) : 0;
  const size = bufferTicks(power) + 1;
  state.ghosts.forEach((gh, i) => {
    const ring = g.snaps[i];
    if (!ring) return;
    if (s > 0 && choirStutters(gh)) {
      const want = Math.max(0, g.clock - s);
      const snap = ring[want % size];
      if (snap && snap.tick === want && snap.strain === gh.strain) {
        restoreEcho(state, i, snap);
        state.events.push(`choir-stutter:${i}:${s}`);
      }
    }
    ring[g.clock % size] = snapEcho(state, i);
  });
  if (s > 0) {
    g.stutterAt = g.clock;
    g.stutterTicks = s;
    g.stutterTotal += s;
  }
};

/**
 * After every body's bow this tick: key each new arrow by its owner's
 * recording clock, so an arrow a stutter looses again shares its key.
 * (Echo clocks have already ticked on; repeats tick on the same way.)
 */
export const choirKeyShots = (state: SimulationState): void => {
  const g = state.choir;
  if (!g) return;
  for (const shot of state.shots) {
    if (shot.id <= g.lastShotId) continue;
    const gh = shot.owner >= 0 ? state.ghosts[shot.owner] : undefined;
    g.shotKeys[shot.id] = gh
      ? `${shot.owner}:${state.ghostClocks[shot.owner] ?? 0}:${gh.strainTicks}`
      : `${shot.owner}:t${state.tick}`;
  }
  for (const shot of state.shots) {
    if (shot.id > g.lastShotId) g.lastShotId = shot.id;
  }
};

// ── Arrows ────────────────────────────────────────────────────────────────

/** Stitches cut this note: arrows whose shot was loosed at least twice. */
const repeatedArrows = (hits: Record<string, number> | undefined): number =>
  Object.values(hits ?? {}).reduce((n, k) => (k >= 2 ? n + k : n), 0);

/** Arrows a mask's mouth needs this note. */
export const choirStitchesNeeded = (
  def: ChoirPhaseDef,
  power: StutterPower,
  note: ChoirNote
): number => (note.kind === 'amen' ? power.amen.stitches : def.stitches);

/**
 * An arrow (any owner) in one of the shot's sub-steps: a mask's face
 * stops it. In a singing mouth with its visor up it cuts a stitch for the
 * verse's next line or makes a Discord; anywhere else on the porcelain,
 * and in a shut or visored mouth, it snaps. Arrows elsewhere fly on.
 */
export const choirShotHit = (
  state: SimulationState,
  shot: ShotState,
  x: number,
  y: number
): boolean => {
  const g = state.choir;
  const power = state.level ? choirPower(state.level) : null;
  if (!g || !power || g.broken || g.defeated) return false;
  const def = choirPhase(state.level, g.phase);
  if (!def) return false;
  const box = choirMasks(state.level, power).find(
    (b) =>
      x >= b.face.x &&
      x <= b.face.x + b.face.w &&
      y >= b.face.y &&
      y <= b.face.y + b.face.h
  );
  if (!box) return false;
  const owner = shot.owner;
  const snap = (why: string): boolean => {
    state.events.push(`choir-snap:${why}:${box.mask}:${owner}`);
    state.events.push(`arrow-snap:${Math.round(x)}:${Math.round(y)}`);
    return true;
  };
  const m = box.mask;
  if (y < box.mouth.y0 || y > box.mouth.y1) return snap('porcelain');
  if (g.silenced.includes(m)) return snap('silent');
  const note = g.notes.find((n) => n.mask === m);
  if (!note) return snap('stitched');
  if (!choirVisorUp(state, def, m)) return snap('visor');
  if (shot.kind === 'anchor') return snap('kind');
  const next = choirNextMasks(g, def);
  if (!next.includes(m)) {
    discord(state, g, power, m, owner);
    return true;
  }
  const key = g.shotKeys[shot.id] ?? `${owner}:s${shot.id}`;
  const hits = (g.hits[m] ??= {});
  hits[key] = (hits[key] ?? 0) + 1;
  if (note.kind === 'chord') {
    g.chordHits[m] = g.clock;
    state.events.push(`choir-stitch:${m}:${owner}:1/1`);
    const times = next.map((k) => g.chordHits[k]);
    if (times.every((t) => t !== undefined)) {
      const ts = times as number[];
      if (Math.max(...ts) - Math.min(...ts) <= power.chordWindow) {
        silenceLine(state, g, def, owner);
      }
    }
    return true;
  }
  const need = choirStitchesNeeded(def, power, note);
  const cut = need > 1 ? repeatedArrows(hits) : (hits[key] ?? 0);
  state.events.push(
    `choir-stitch:${m}:${owner}:${Math.min(cut, need)}/${need}`
  );
  if (cut >= need) silenceLine(state, g, def, owner);
  return true;
};

// ── The Choir's turn ──────────────────────────────────────────────────────

const boxOf = (a: ActorState) => ({
  x: a.x,
  y: a.y,
  w: ACTOR_W,
  h: ACTOR_H,
});

const inside = (
  x: number,
  y: number,
  b: { x: number; y: number; w: number; h: number }
): boolean => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

/** Shards fly 2 px at a time; they end at the first thing they meet. */
const stepShards = (
  state: SimulationState,
  g: ChoirState,
  ctx: ChoirContext
): void => {
  const worldW = state.level.width ?? 960;
  const worldH = state.level.height ?? 540;
  const kept: ChoirShard[] = [];
  for (const s of g.shards) {
    const steps = Math.max(1, Math.ceil(Math.hypot(s.vx, s.vy) / 2));
    let done = false;
    for (let k = 0; k < steps && !done; k += 1) {
      s.x += s.vx / steps;
      s.y += s.vy / steps;
      if (s.x < 0 || s.x > worldW || s.y < 0 || s.y > worldH) {
        done = true;
        break;
      }
      const p = state.player;
      if (p.alive && inside(s.x, s.y, boxOf(p))) {
        state.events.push(`choir-shard-hit:-1`);
        ctx.failRun('choir', 'An ice shard from the Shard Chorus.');
        done = true;
        break;
      }
      for (let i = 0; i < state.ghosts.length && !done; i += 1) {
        const gh = state.ghosts[i]!;
        const stone =
          gh.fate === 'petrified' || (gh.alive && gh.strain === 'stall');
        if ((!gh.alive && !stone) || !inside(s.x, s.y, boxOf(gh))) continue;
        done = true;
        if (stone) {
          state.events.push(
            `choir-shard-shatter:${Math.round(s.x)}:${Math.round(s.y)}`
          );
          break;
        }
        ctx.endClone(gh, 'shot');
        state.events.push(`clone-shot:${i}:choir`);
      }
      if (done) break;
      const solid =
        ctx.solidPlatforms.some((pl) =>
          inside(s.x, s.y, { x: pl.x, y: pl.y, w: pl.width, h: pl.height })
        ) ||
        state.crates.some((c) =>
          inside(s.x, s.y, { x: c.x, y: c.y, w: c.size, h: c.size })
        );
      if (solid) {
        state.events.push(
          `choir-shard-shatter:${Math.round(s.x)}:${Math.round(s.y)}`
        );
        done = true;
      }
    }
    if (!done) kept.push(s);
    if (state.status !== 'running') return;
  }
  g.shards = kept;
};

/** The clean echo nearest the organ console (ties: the older). */
const refrainTarget = (state: SimulationState, power: StutterPower): number => {
  const consoleX = (state.level.boss?.x ?? 0) + power.refrain.consoleDx;
  let best = -1;
  let bestD = Infinity;
  state.ghosts.forEach((gh, i) => {
    if (!gh.alive || gh.strain !== 'none' || gh.hijack) return;
    const d = Math.abs(gh.x + ACTOR_W / 2 - consoleX);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
};

/**
 * The Choir's turn, after every body, chain and arrow moved: the Amen's
 * glow and visor, notes ending (and the hymn waiting for no one), the
 * Shard Chorus and its shards, the Refrain.
 */
export const stepChoir = (state: SimulationState, ctx: ChoirContext): void => {
  const g = state.choir;
  const power = choirPower(state.level);
  if (!g || !power || state.status !== 'running') return;
  const def = choirPhase(state.level, g.phase);
  if (!def || g.broken || g.defeated) return;
  const t = g.clock;

  // The Amen glows 60 ticks ahead of the Star beat once it's the last line.
  if (!g.amen && isAmenLine(def, g.line)) {
    const b = choirBeatAt(def, power, t + power.amen.telegraph);
    if (b && beatSingers(b.beat, g.silenced).join() === 'star') {
      const from = t + power.amen.telegraph;
      g.amen = { at: t, from, until: from + power.amen.ticks };
      state.events.push('choir-amen-glow');
    }
  }
  // It needs the Star visor up from its first glow to its last note.
  if (g.amen && !choirVisorUp(state, def, 'star')) {
    state.events.push('choir-amen-falter');
    g.notes = g.notes.filter((n) => n.kind !== 'amen');
    wakeVerse(state, g, 'amen');
  }

  // Notes end; a line's note that ends unsilenced loses the verse.
  const ending = g.notes.filter((n) => t + 1 >= n.until);
  if (ending.length > 0) {
    g.notes = g.notes.filter((n) => t + 1 < n.until);
    let lost = false;
    for (const n of ending) {
      delete g.hits[n.mask];
      if (n.line && choirNextMasks(g, def).includes(n.mask)) lost = true;
    }
    if (ending.some((n) => n.kind === 'chord')) g.chordHits = {};
    if (ending.some((n) => n.kind === 'amen')) g.amen = null;
    if (lost && g.line > 0) wakeVerse(state, g, 'missed');
  }

  // Beat 7: the Shard Chorus, aimed 36 ticks ahead.
  const ahead = choirBeatAt(def, power, t + power.chorus.telegraph);
  if (ahead?.beat === 'chorus') startChorus(state, g, power);
  for (const c of g.choruses) {
    if (c.fireAt !== t) continue;
    for (const box of choirMasks(state.level, power)) {
      if (!c.masks.includes(box.mask) || g.silenced.includes(box.mask))
        continue;
      const dx = c.aim.x - box.centre.x;
      const dy = c.aim.y - box.centre.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      g.shards.push({
        id: g.nextShard,
        mask: box.mask,
        x: box.centre.x,
        y: box.centre.y,
        vx: (dx / d) * power.chorus.shardSpeed,
        vy: (dy / d) * power.chorus.shardSpeed,
      });
      g.nextShard += 1;
    }
    state.events.push('choir-chorus');
  }
  g.choruses = g.choruses.filter((c) => c.fireAt > t);
  stepShards(state, g, ctx);
  if (state.status !== 'running') return;

  // The Refrain: Star rings the echo nearest the console, then Loops it.
  const refrainBeat = choirBeatAt(def, power, t + power.refrain.telegraph);
  if (
    refrainBeat?.beat === 'refrain' &&
    !g.silenced.includes('star') &&
    !g.refrain
  ) {
    const target = refrainTarget(state, power);
    if (target >= 0) {
      g.refrain = { at: t, fireAt: t + power.refrain.telegraph, target };
      state.events.push(`choir-refrain-ring:${target}`);
    }
  }
  if (g.refrain && g.refrain.fireAt === t) {
    const r = g.refrain;
    g.refrain = null;
    const gh = state.ghosts[r.target];
    if (gh?.alive && gh.strain === 'none' && !g.silenced.includes('star')) {
      state.events.push(`choir-refrain:${r.target}`);
      ctx.fracture(r.target, 'loop');
    }
  }

  // Forget keys of arrows that are gone.
  const live = new Set(state.shots.map((s) => s.id));
  for (const id of Object.keys(g.shotKeys)) {
    if (!live.has(Number(id))) delete g.shotKeys[Number(id)];
  }
};

/** The exit opens once the Choir is defeated (the last phase). */
export const choirExitOpen = (g: ChoirState): boolean => g.defeated;

// ── Scripted solutions (`presets.ts`) ─────────────────────────────────────

export type ChoirWait = {
  until: 'note' | 'amen' | 'silenced' | 'chorus';
  mask?: ChoirGlyph;
};

/** Whether a `waitForChoir` waypoint is done. */
export const choirWaitDone = (sim: SimulationState, w: ChoirWait): boolean => {
  const g = sim.choir;
  if (!g || g.broken || g.defeated) return true;
  switch (w.until) {
    case 'note':
      return g.notes.some((n) => !w.mask || n.mask === w.mask);
    case 'amen':
      return g.amen !== null;
    case 'silenced':
      return w.mask ? g.silenced.includes(w.mask) : g.silenced.length > 0;
    case 'chorus':
      return g.choruses.length > 0;
  }
};

// ── The boss bar and the Hymn Staff ───────────────────────────────────────

/** Seals across the whole fight. */
export const choirSealCount = (level: LevelDef): number =>
  (level.choir ?? []).reduce(
    (n, p) => n + p.lineSeals.reduce((a, b) => a + b, 0),
    0
  );

/** The boss bar's pips (true = still standing). */
export const choirSealsIntact = (state: SimulationState): boolean[] => {
  const g = state.choir;
  if (!g) return [];
  return (state.level.choir ?? []).flatMap((p, i) => {
    const total = p.lineSeals.reduce((a, b) => a + b, 0);
    return Array.from({ length: total }, (_, k) => {
      if (i < g.phase) return false;
      if (i > g.phase) return true;
      if (g.broken || g.defeated) return false;
      return k >= g.sealsBroken;
    });
  });
};

export const CHOIR_GLYPH_ICON: Record<ChoirGlyph, string> = {
  crescent: '☾',
  star: '✶',
  bell: '🔔',
};

const lineText = (line: ChoirLine): string =>
  lineMasks(line)
    .map((m) => CHOIR_GLYPH_ICON[m])
    .join('+');

/** What the boss bar says: its state class and status line. */
export const choirBar = (
  state: SimulationState
): { state: string; status: string } => {
  const g = state.choir;
  const def = g ? choirPhase(state.level, g.phase) : null;
  const power = choirPower(state.level);
  const name = state.level.segments?.[state.segment]?.title ?? '';
  const say = (kind: string, text: string) => ({
    state: kind,
    status: name ? `${name} · ${text}` : text,
  });
  if (!g || !def || !power) return say('calm', '');
  if (g.defeated) {
    return state.status === 'escaped'
      ? say('defeated', 'The hymn is finished')
      : say('vulnerable', 'The last chord rings clean · to the stair!');
  }
  if (state.status === 'escaped') return say('defeated', 'Verse silenced');
  const next = def.verse[g.line];
  const verse = def.verse.map(lineText).join(' · ');
  if (g.clock - g.discordAt < power.discord.screamTicks) {
    return say('windup', 'Discord! The verse starts over');
  }
  if (g.choruses.length > 0)
    return say('windup', 'Shard Chorus · move off the line');
  if (g.amen) {
    return say(
      'vulnerable',
      `Amen · hold the ✶ plate · ${power.amen.stitches} repeated arrows`
    );
  }
  const singing = g.notes.map((n) => CHOIR_GLYPH_ICON[n.mask]).join('+');
  const want = next ? lineText(next) : '';
  if (singing)
    return say('vulnerable', `${singing} sings · next: ${want} · ${verse}`);
  return say('calm', `Next: ${want} · hymn ${verse}`);
};

export type ChoirStaffBeat = {
  /** Phase tick of the beat. */
  at: number;
  glyphs: ChoirGlyph[];
  kind: 'note' | 'chord' | 'amen' | 'refrain' | 'chorus' | 'rest' | 'silent';
};

/**
 * The Hymn Staff: the current bar's 8 beats, where the playhead is, and
 * (for an echo you'd record now) the beats in that recording's own clock:
 * every note it will hear shifted earlier by the snaps before it.
 */
export const choirStaff = (
  state: SimulationState
): {
  barAt: number;
  barTicks: number;
  playhead: number;
  beats: ChoirStaffBeat[];
  echoMarks: Array<{ at: number; glyphs: ChoirGlyph[] }>;
} | null => {
  const g = state.choir;
  const power = choirPower(state.level);
  const def = g ? choirPhase(state.level, g.phase) : null;
  if (!g || !power || !def) return null;
  const barTicks = power.beatTicks * def.bar.length;
  const t = state.tick;
  const bars = Math.max(0, Math.floor((t - def.barStart) / barTicks));
  const barAt = def.barStart + bars * barTicks;
  const beats: ChoirStaffBeat[] = def.bar.map((beat, k) => {
    const at = barAt + k * power.beatTicks;
    if (beat === null) return { at, glyphs: [], kind: 'rest' };
    if (beat === 'refrain') return { at, glyphs: ['star'], kind: 'refrain' };
    if (beat === 'chorus') return { at, glyphs: [], kind: 'chorus' };
    const all = lineMasks(beat);
    const singers = all.filter((m) => !g.silenced.includes(m));
    if (singers.length === 0) return { at, glyphs: all, kind: 'silent' };
    const amen =
      singers.join() === 'star' && isAmenLine(def, g.line) && Boolean(def.amen);
    return {
      at,
      glyphs: singers,
      kind: amen ? 'amen' : singers.length > 1 ? 'chord' : 'note',
    };
  });
  // In your recording's clock: past snaps plus the ones still to come.
  const upcoming = choirUpcoming(state, t + 1, barAt + barTicks * 2);
  let shift = g.stutterTotal;
  const echoMarks: Array<{ at: number; glyphs: ChoirGlyph[] }> = [];
  for (const n of upcoming) {
    echoMarks.push({ at: n.at - shift, glyphs: n.masks });
    shift += n.stutter;
  }
  return { barAt, barTicks, playhead: t, beats, echoMarks };
};
