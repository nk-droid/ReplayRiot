import type { CustomLevelInfo, GhostRun } from './api';
import { isRecord, sanitizeText } from './guards';
import type {
  CrateDef,
  KeyDef,
  LaserDef,
  LevelDef,
  PlatformDef,
  Point,
  SpikeStripDef,
  SpringDef,
  SwitchDef,
} from './levels';
import { ACTOR_HEIGHT, ACTOR_WIDTH } from './simulation';

/**
 * Player-made chambers are authored on a coarse grid and compiled into a
 * regular LevelDef, so they run on the exact same deterministic engine as the
 * campaign. The grid spec (not the compiled level) is what gets stored and
 * sent around: it is compact and can only express well-formed geometry.
 */
export const EDITOR_CELL = 40;
export const EDITOR_COLS = 24; // 24 * 40 = 960 = WORLD_WIDTH
export const EDITOR_ROWS = 13; // 13 * 40 = 520 (world is 540 tall)
export const EDITOR_MAX_SWITCHES = 3;
export const EDITOR_MAX_LASERS = 4;
export const EDITOR_MAX_SPIKES = 8;
export const EDITOR_MAX_CRATES = 4;
export const EDITOR_MAX_SPRINGS = 4;
export const EDITOR_TITLE_MAX = 40;
/** Level ids of player-made chambers start with this. */
export const CUSTOM_LEVEL_PREFIX = 'custom-';
/** A creator can publish this many chambers per UTC day. */
export const PUBLISH_DAILY_LIMIT = 5;

export type EditorTile = '.' | '#' | '=';
export type EditorColor = 'amber' | 'cyan' | 'magenta';
export const EDITOR_COLORS: readonly EditorColor[] = [
  'amber',
  'cyan',
  'magenta',
];

export type GridPos = { col: number; row: number };
export type EditorSwitch = GridPos & { color: EditorColor };
export type EditorLaser = GridPos & { color: EditorColor };

export type CustomLevelSpec = {
  /** Row-major, EDITOR_COLS * EDITOR_ROWS chars: '.' empty, '#' stone, '=' ledge. */
  tiles: string;
  switches: EditorSwitch[];
  lasers: EditorLaser[];
  spikes?: GridPos[];
  crates?: GridPos[];
  springs?: GridPos[];
  key?: GridPos | null;
  spawn: GridPos | null;
  exit: GridPos | null;
  theme: number;
};

export type EditorObjectKind =
  | 'switch'
  | 'laser'
  | 'spawn'
  | 'exit'
  | 'spike'
  | 'crate'
  | 'spring'
  | 'key';

export type EditorTheme = { key: string; url: string; name: string };

export const EDITOR_THEMES: readonly EditorTheme[] = [
  {
    key: 'bg-moonlit-courtyard',
    url: 'assets/backgrounds/moonlit-courtyard.jpg',
    name: 'Moonlit Courtyard',
  },
  {
    key: 'bg-bell-sanctum',
    url: 'assets/backgrounds/bell-sanctum.jpg',
    name: 'Bell Sanctum',
  },
  {
    key: 'bg-gearwork-foundry',
    url: 'assets/backgrounds/gearwork-foundry.jpg',
    name: 'Gearwork Foundry',
  },
  {
    key: 'bg-crystal-caverns',
    url: 'assets/backgrounds/crystal-caverns.jpg',
    name: 'Crystal Caverns',
  },
  {
    key: 'bg-arcane-archives',
    url: 'assets/backgrounds/arcane-archives.jpg',
    name: 'Arcane Archives',
  },
  {
    key: 'bg-starlight-observatory',
    url: 'assets/backgrounds/starlight-observatory.jpg',
    name: 'Observatory',
  },
  {
    key: 'bg-phantom-catacombs',
    url: 'assets/backgrounds/phantom-catacombs.jpg',
    name: 'Catacombs',
  },
  {
    key: 'bg-neon-aqueduct',
    url: 'assets/backgrounds/neon-aqueduct.jpg',
    name: 'Spirit Cistern',
  },
  {
    key: 'bg-rift-bridge',
    url: 'assets/backgrounds/rift-bridge.jpg',
    name: 'Rift Bridge',
  },
  {
    key: 'bg-sovereign-throne',
    url: 'assets/backgrounds/sovereign-throne.jpg',
    name: 'Sovereign Throne',
  },
];

const TILE_COUNT = EDITOR_COLS * EDITOR_ROWS;

export const inGrid = (col: number, row: number): boolean =>
  Number.isInteger(col) &&
  Number.isInteger(row) &&
  col >= 0 &&
  col < EDITOR_COLS &&
  row >= 0 &&
  row < EDITOR_ROWS;

export const tileAt = (
  spec: CustomLevelSpec,
  col: number,
  row: number
): EditorTile => {
  if (!inGrid(col, row)) return '.';
  const ch = spec.tiles.charAt(row * EDITOR_COLS + col);
  return ch === '#' ? '#' : ch === '=' ? '=' : '.';
};

export const isSolidAt = (
  spec: CustomLevelSpec,
  col: number,
  row: number
): boolean => tileAt(spec, col, row) !== '.';

export const withTile = (
  spec: CustomLevelSpec,
  col: number,
  row: number,
  tile: EditorTile
): CustomLevelSpec => {
  if (!inGrid(col, row) || tileAt(spec, col, row) === tile) return spec;
  const idx = row * EDITOR_COLS + col;
  return {
    ...spec,
    tiles: spec.tiles.slice(0, idx) + tile + spec.tiles.slice(idx + 1),
  };
};

const samePos = (a: GridPos, col: number, row: number): boolean =>
  a.col === col && a.row === row;

export const objectAt = (
  spec: CustomLevelSpec,
  col: number,
  row: number
): EditorObjectKind | null => {
  if (spec.spawn && samePos(spec.spawn, col, row)) return 'spawn';
  if (spec.exit && samePos(spec.exit, col, row)) return 'exit';
  if (spec.key && samePos(spec.key, col, row)) return 'key';
  if (spec.switches.some((s) => samePos(s, col, row))) return 'switch';
  if (spec.lasers.some((l) => samePos(l, col, row))) return 'laser';
  if ((spec.spikes ?? []).some((s) => samePos(s, col, row))) return 'spike';
  if ((spec.crates ?? []).some((c) => samePos(c, col, row))) return 'crate';
  if ((spec.springs ?? []).some((s) => samePos(s, col, row))) return 'spring';
  return null;
};

export const withoutObjectAt = (
  spec: CustomLevelSpec,
  col: number,
  row: number
): CustomLevelSpec => ({
  ...spec,
  spawn: spec.spawn && samePos(spec.spawn, col, row) ? null : spec.spawn,
  exit: spec.exit && samePos(spec.exit, col, row) ? null : spec.exit,
  key: spec.key && samePos(spec.key, col, row) ? null : (spec.key ?? null),
  switches: spec.switches.filter((s) => !samePos(s, col, row)),
  lasers: spec.lasers.filter((l) => !samePos(l, col, row)),
  spikes: (spec.spikes ?? []).filter((s) => !samePos(s, col, row)),
  crates: (spec.crates ?? []).filter((c) => !samePos(c, col, row)),
  springs: (spec.springs ?? []).filter((s) => !samePos(s, col, row)),
});

/** First solid row under the emitter; EDITOR_ROWS means the beam runs off the bottom. */
export const laserFloorRow = (
  spec: CustomLevelSpec,
  laser: GridPos
): number => {
  for (let r = laser.row + 1; r < EDITOR_ROWS; r += 1) {
    if (isSolidAt(spec, laser.col, r)) return r;
  }
  return EDITOR_ROWS;
};

const inLaserBeam = (spec: CustomLevelSpec, pos: GridPos): boolean =>
  spec.lasers.some(
    (l) =>
      l.col === pos.col && pos.row >= l.row && pos.row < laserFloorRow(spec, l)
  );

const colorName = (c: EditorColor): string =>
  c === 'amber' ? 'Amber' : c === 'cyan' ? 'Cyan' : 'Magenta';

/** Why a specific object placement is invalid, or null if it is fine. */
export const describePlacementProblem = (
  spec: CustomLevelSpec,
  kind: EditorObjectKind,
  pos: GridPos & { color?: EditorColor }
): string | null => {
  if (!inGrid(pos.col, pos.row)) return 'That spot is outside the chamber.';
  if (isSolidAt(spec, pos.col, pos.row)) return 'That cell is solid stone.';
  if (
    kind === 'switch' ||
    kind === 'exit' ||
    kind === 'spike' ||
    kind === 'spring' ||
    kind === 'crate'
  ) {
    if (!isSolidAt(spec, pos.col, pos.row + 1)) {
      if (kind === 'switch') return 'Switches must sit directly on a platform.';
      if (kind === 'exit')
        return 'The exit portal must sit directly on a platform.';
      if (kind === 'spike') return 'Spikes must sit directly on a platform.';
      if (kind === 'spring') return 'Springs must sit directly on a platform.';
      return 'Crates must start directly on a platform.';
    }
  }
  if (kind === 'switch' && inLaserBeam(spec, pos)) {
    return 'A switch cannot sit inside a laser beam.';
  }
  if (kind === 'spawn' && inLaserBeam(spec, pos)) {
    return 'The spawn point cannot sit inside a laser beam.';
  }
  if (
    (kind === 'spike' ||
      kind === 'spring' ||
      kind === 'crate' ||
      kind === 'key') &&
    inLaserBeam(spec, pos)
  ) {
    return 'That object cannot sit inside a laser beam.';
  }
  if (kind === 'laser') {
    if (
      !inGrid(pos.col, pos.row + 1) ||
      isSolidAt(spec, pos.col, pos.row + 1)
    ) {
      return 'Lasers need open space below the emitter.';
    }
  }
  return null;
};

export const validateCustomLevelSpec = (spec: CustomLevelSpec): string[] => {
  const errors: string[] = [];
  if (!spec.spawn) errors.push('Place a spawn point for your runner.');
  if (!spec.exit) errors.push('Place the exit portal.');
  if (spec.switches.length === 0) {
    errors.push('Add at least one switch so clones have a job.');
  }
  if (spec.switches.length > EDITOR_MAX_SWITCHES) {
    errors.push(`Use at most ${EDITOR_MAX_SWITCHES} switches.`);
  }
  if (spec.lasers.length > EDITOR_MAX_LASERS) {
    errors.push(`Use at most ${EDITOR_MAX_LASERS} lasers.`);
  }
  const spikes = spec.spikes ?? [];
  const crates = spec.crates ?? [];
  const springs = spec.springs ?? [];
  if (spikes.length > EDITOR_MAX_SPIKES) {
    errors.push(`Use at most ${EDITOR_MAX_SPIKES} spike strips.`);
  }
  if (crates.length > EDITOR_MAX_CRATES) {
    errors.push(`Use at most ${EDITOR_MAX_CRATES} crates.`);
  }
  if (springs.length > EDITOR_MAX_SPRINGS) {
    errors.push(`Use at most ${EDITOR_MAX_SPRINGS} springs.`);
  }

  const occupied = new Set<string>();
  const claim = (pos: GridPos, label: string): void => {
    const key = `${pos.col},${pos.row}`;
    if (occupied.has(key)) errors.push(`${label} overlaps another object.`);
    occupied.add(key);
  };

  if (spec.spawn) {
    claim(spec.spawn, 'Spawn');
    const problem = describePlacementProblem(spec, 'spawn', spec.spawn);
    if (problem) errors.push(problem);
  }
  if (spec.exit) {
    claim(spec.exit, 'Exit');
    const problem = describePlacementProblem(spec, 'exit', spec.exit);
    if (problem) errors.push(problem);
  }
  if (spec.key) {
    claim(spec.key, 'Chrono-Key');
    const problem = describePlacementProblem(spec, 'key', spec.key);
    if (problem) errors.push(problem);
  }
  for (const sw of spec.switches) {
    claim(sw, `${colorName(sw.color)} switch`);
    const problem = describePlacementProblem(spec, 'switch', sw);
    if (problem) errors.push(problem);
  }
  for (const ls of spec.lasers) {
    claim(ls, `${colorName(ls.color)} laser`);
    const problem = describePlacementProblem(spec, 'laser', ls);
    if (problem) errors.push(problem);
    if (!spec.switches.some((s) => s.color === ls.color)) {
      errors.push(
        `The ${colorName(ls.color).toLowerCase()} laser needs a ${colorName(ls.color).toLowerCase()} switch to turn it off.`
      );
    }
  }
  for (const sp of spikes) {
    claim(sp, 'Spikes');
    const problem = describePlacementProblem(spec, 'spike', sp);
    if (problem) errors.push(problem);
  }
  for (const cr of crates) {
    claim(cr, 'Crate');
    const problem = describePlacementProblem(spec, 'crate', cr);
    if (problem) errors.push(problem);
  }
  for (const spr of springs) {
    claim(spr, 'Spring');
    const problem = describePlacementProblem(spec, 'spring', spr);
    if (problem) errors.push(problem);
  }
  if (
    !Number.isInteger(spec.theme) ||
    spec.theme < 0 ||
    spec.theme >= EDITOR_THEMES.length
  ) {
    errors.push('Pick a valid backdrop.');
  }
  return [...new Set(errors)];
};

type TileRun = { c0: number; c1: number; r0: number; rows: number };

const rowRuns = (
  spec: CustomLevelSpec,
  row: number,
  tile: EditorTile
): Array<{ c0: number; c1: number }> => {
  const runs: Array<{ c0: number; c1: number }> = [];
  let start = -1;
  for (let c = 0; c <= EDITOR_COLS; c += 1) {
    const match = c < EDITOR_COLS && tileAt(spec, c, row) === tile;
    if (match && start === -1) start = c;
    if (!match && start !== -1) {
      runs.push({ c0: start, c1: c - 1 });
      start = -1;
    }
  }
  return runs;
};

/** Merges stone cells into as few rectangles as possible (rows, then stacked identical spans). */
const buildPlatforms = (spec: CustomLevelSpec): PlatformDef[] => {
  const platforms: PlatformDef[] = [];
  const closeRun = (run: TileRun): void => {
    platforms.push({
      id: `p-c${platforms.length}`,
      x: run.c0 * EDITOR_CELL,
      y: run.r0 * EDITOR_CELL,
      width: (run.c1 - run.c0 + 1) * EDITOR_CELL,
      height: run.rows * EDITOR_CELL,
      style: 'stone',
    });
  };

  let open: TileRun[] = [];
  for (let r = 0; r < EDITOR_ROWS; r += 1) {
    const next: TileRun[] = [];
    for (const run of rowRuns(spec, r, '#')) {
      const continuing = open.find((o) => o.c0 === run.c0 && o.c1 === run.c1);
      if (continuing) {
        continuing.rows += 1;
        next.push(continuing);
      } else {
        next.push({ ...run, r0: r, rows: 1 });
      }
    }
    for (const o of open) {
      if (!next.includes(o)) closeRun(o);
    }
    open = next;
  }
  for (const o of open) closeRun(o);

  for (let r = 0; r < EDITOR_ROWS; r += 1) {
    for (const run of rowRuns(spec, r, '=')) {
      platforms.push({
        id: `l-c${platforms.length}`,
        x: run.c0 * EDITOR_CELL,
        y: r * EDITOR_CELL,
        width: (run.c1 - run.c0 + 1) * EDITOR_CELL,
        height: 24,
        style: 'ledge',
      });
    }
  }
  return platforms;
};

const cellCenterX = (col: number): number =>
  col * EDITOR_CELL + EDITOR_CELL / 2;

export type CustomLevelMeta = {
  id: string;
  title: string;
  creator: string;
  parClones: number;
  parTimeMs: number;
  /** Published before clones became solid and mortal: keep the old rules. */
  classicClones?: boolean;
};

/**
 * Rules a stored chamber was published under. Chambers without it predate
 * echo rules (solid, mortal clones) and replay with classic clones.
 */
export type ChamberRules = 'echo';

/**
 * Compiles a grid spec into a playable LevelDef. Tolerates incomplete specs
 * (the editor renders drafts live); a missing spawn/exit is parked off-screen.
 */
export const compileCustomLevel = (
  spec: CustomLevelSpec,
  meta: CustomLevelMeta
): LevelDef => {
  const theme = EDITOR_THEMES[spec.theme] ?? EDITOR_THEMES[0]!;
  const switchIds = spec.switches.map((_, i) => `sw-c${i}`);

  const exitPoint: Point = spec.exit
    ? { x: cellCenterX(spec.exit.col), y: (spec.exit.row + 1) * EDITOR_CELL }
    : { x: -400, y: -400 };

  const lasers: LaserDef[] = spec.lasers.map((ls, i) => {
    const floorRow = laserFloorRow(spec, ls);
    return {
      id: `laser-c${i}`,
      x1: cellCenterX(ls.col),
      y1: ls.row * EDITOR_CELL,
      x2: cellCenterX(ls.col),
      y2: floorRow * EDITOR_CELL,
      controlledBySwitchIds: switchIds.filter(
        (_, si) => spec.switches[si]?.color === ls.color
      ),
    };
  });

  const switches: SwitchDef[] = spec.switches.map((sw, i) => {
    const cx = cellCenterX(sw.col);
    const top = (sw.row + 1) * EDITOR_CELL;
    const depth = top + 14;
    const target = lasers.find((_, li) => spec.lasers[li]?.color === sw.color);
    const wirePoints: Point[] = target
      ? [
          { x: cx, y: top + 4 },
          { x: cx, y: depth },
          { x: target.x2, y: depth },
          { x: target.x2, y: target.y2 + 6 },
        ]
      : [
          { x: cx, y: top + 4 },
          { x: cx, y: depth },
          { x: exitPoint.x, y: depth },
          { x: exitPoint.x, y: exitPoint.y + 6 },
        ];
    return {
      id: switchIds[i]!,
      x: sw.col * EDITOR_CELL,
      y: top,
      width: EDITOR_CELL,
      color: sw.color,
      label: `Holds ${colorName(sw.color)} Switch`,
      wirePoints,
    };
  });

  const clones = Math.max(
    1,
    Math.min(EDITOR_MAX_SWITCHES, spec.switches.length)
  );
  const parSec = (meta.parTimeMs / 1000).toFixed(1);

  const spikes: SpikeStripDef[] = (spec.spikes ?? []).map((sp, i) => ({
    id: `sp-c${i}`,
    x: sp.col * EDITOR_CELL,
    y: (sp.row + 1) * EDITOR_CELL,
    width: EDITOR_CELL,
    orientation: 'up',
  }));
  const crates: CrateDef[] = (spec.crates ?? []).map((c, i) => ({
    id: `cr-c${i}`,
    x: c.col * EDITOR_CELL + 2,
    y: (c.row + 1) * EDITOR_CELL - 36,
    size: 36,
  }));
  const springs: SpringDef[] = (spec.springs ?? []).map((s, i) => ({
    id: `spr-c${i}`,
    x: s.col * EDITOR_CELL,
    y: (s.row + 1) * EDITOR_CELL,
    width: EDITOR_CELL,
    power: 1,
  }));
  const key: KeyDef | null = spec.key
    ? {
        id: 'key-c0',
        x: cellCenterX(spec.key.col),
        y: (spec.key.row + 1) * EDITOR_CELL - 14,
      }
    : null;

  return {
    id: meta.id,
    dayLabel: `Community — ${meta.creator}`,
    title: meta.title,
    subtitle: `Built by ${meta.creator}. ${key ? 'Grab the Chrono-Key and hold every switch to open the portal.' : 'Hold every switch to open the portal.'}`,
    bgKey: theme.key,
    bgAssetUrl: theme.url,
    maxClones: clones,
    parAttempts: meta.parClones + 1,
    parTimeMs: meta.parTimeMs,
    parMoves: 0,
    rewardRelicId: 'echo-hourglass',
    spawn: spec.spawn
      ? {
          x: cellCenterX(spec.spawn.col) - ACTOR_WIDTH / 2,
          y: (spec.spawn.row + 1) * EDITOR_CELL - ACTOR_HEIGHT,
        }
      : { x: -400, y: -400 },
    platforms: buildPlatforms(spec),
    switches,
    lasers,
    spikes,
    crates,
    ...(springs.length > 0 ? { springs } : {}),
    sentinels: [],
    key,
    exit: {
      x: exitPoint.x,
      y: exitPoint.y,
      width: 68,
      height: 86,
      requiredSwitchIds: switchIds,
      requiresKey: Boolean(key),
    },
    ...(meta.classicClones ? { classicClones: true } : {}),
    hints: [
      key
        ? 'Grab the Chrono-Key and hold every switch to open the portal. A laser switches off while all switches of its colour are held.'
        : 'The portal opens only while every switch is held. A laser switches off while all switches of its colour are held.',
      `3 stars: escape with ${meta.parClones} clone${meta.parClones === 1 ? '' : 's'} in ${parSec}s or less, like the creator.`,
    ],
  };
};

const STARTER_ROWS: readonly string[] = [
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '........................',
  '.................#######',
  '#######..........#######',
  '#######.........########',
  '########################',
];

/** A small, already-solvable one-clone chamber the creator can remix. */
export const createStarterSpec = (): CustomLevelSpec => ({
  tiles: STARTER_ROWS.join(''),
  switches: [{ col: 11, row: 11, color: 'amber' }],
  lasers: [{ col: 14, row: 7, color: 'amber' }],
  spikes: [],
  crates: [],
  springs: [],
  key: null,
  spawn: { col: 2, row: 9 },
  exit: { col: 20, row: 8 },
  theme: 0,
});

export const createBlankSpec = (theme = 0): CustomLevelSpec => ({
  tiles: '.'.repeat(TILE_COUNT - EDITOR_COLS) + '#'.repeat(EDITOR_COLS),
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  springs: [],
  key: null,
  spawn: null,
  exit: null,
  theme,
});

const isEditorColor = (value: unknown): value is EditorColor =>
  value === 'amber' || value === 'cyan' || value === 'magenta';

const parseGridPos = (raw: unknown): GridPos | null => {
  if (!isRecord(raw)) return null;
  const { col, row } = raw;
  if (typeof col !== 'number' || typeof row !== 'number' || !inGrid(col, row)) {
    return null;
  }
  return { col, row };
};

const parseColoredList = (
  raw: unknown,
  max: number
): Array<GridPos & { color: EditorColor }> | null => {
  if (!Array.isArray(raw) || raw.length > max) return null;
  const out: Array<GridPos & { color: EditorColor }> = [];
  for (const item of raw) {
    const pos = parseGridPos(item);
    if (!pos || !isRecord(item) || !isEditorColor(item.color)) return null;
    out.push({ ...pos, color: item.color });
  }
  return out;
};

const parsePosList = (raw: unknown, max: number): GridPos[] | null => {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > max) return null;
  const out: GridPos[] = [];
  for (const item of raw) {
    const pos = parseGridPos(item);
    if (!pos) return null;
    out.push(pos);
  }
  return out;
};

/** Strict runtime parser for specs coming from clients or storage. */
export const parseCustomLevelSpec = (raw: unknown): CustomLevelSpec | null => {
  if (!isRecord(raw)) return null;
  const { tiles, theme } = raw;
  if (
    typeof tiles !== 'string' ||
    tiles.length !== TILE_COUNT ||
    !/^[.#=]+$/.test(tiles)
  ) {
    return null;
  }
  const switches = parseColoredList(raw.switches, EDITOR_MAX_SWITCHES);
  const lasers = parseColoredList(raw.lasers, EDITOR_MAX_LASERS);
  const spikes = parsePosList(raw.spikes, EDITOR_MAX_SPIKES);
  const crates = parsePosList(raw.crates, EDITOR_MAX_CRATES);
  const springs = parsePosList(raw.springs, EDITOR_MAX_SPRINGS);
  if (!switches || !lasers || !spikes || !crates || !springs) return null;
  const spawn = raw.spawn === null ? null : parseGridPos(raw.spawn);
  const exit = raw.exit === null ? null : parseGridPos(raw.exit);
  const key =
    raw.key === undefined || raw.key === null ? null : parseGridPos(raw.key);
  if (
    (raw.spawn !== null && !spawn) ||
    (raw.exit !== null && !exit) ||
    (raw.key !== undefined && raw.key !== null && !key)
  )
    return null;
  const themeIdx =
    typeof theme === 'number' &&
    Number.isInteger(theme) &&
    theme >= 0 &&
    theme < EDITOR_THEMES.length
      ? theme
      : 0;
  return {
    tiles,
    switches,
    lasers,
    spikes,
    crates,
    springs,
    key,
    spawn,
    exit,
    theme: themeIdx,
  };
};

export const sanitizeLevelTitle = (raw: unknown): string =>
  sanitizeText(raw, EDITOR_TITLE_MAX);

const BLANK_SEED_ROW = '........................';

const seedGrid = (rows: Record<number, string>): string =>
  Array.from({ length: EDITOR_ROWS }, (_, r) => rows[r] ?? BLANK_SEED_ROW).join(
    ''
  );

const unpackRle = (
  runs: ReadonlyArray<readonly [number, number]>
): number[] => runs.flatMap(([v, n]) => Array<number>(n).fill(v));

const seedGhost = (
  levelId: string,
  author: string,
  attemptNumber: number,
  roleLabel: string,
  runs: ReadonlyArray<readonly [number, number]>
): GhostRun => {
  const inputs = unpackRle(runs);
  return {
    id: `seed-ghost-${levelId}-${attemptNumber}`,
    author,
    levelId,
    attemptNumber,
    inputs,
    keyframes: [],
    durationTicks: inputs.length,
    moves: inputs.filter((b) => b !== 0).length,
    roleLabel,
    skinId: 'hooded-runner',
  };
};

/**
 * Curated community challenges built with the grid editor and verified through
 * `verifyRun`, so the Reddit Challenges carousel always launches populated.
 */
export const SEED_CUSTOM_LEVELS: readonly CustomLevelInfo[] = [
  {
    id: 'custom-seed-bell-relay',
    title: 'Belfry Twin Switch',
    creator: 'u/ClockworkArchitect',
    parClones: 1,
    parTimeMs: 4700,
    clears: 412,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        10: '.....====...............',
        12: '########################',
      }),
      switches: [{ col: 6, row: 9, color: 'amber' }],
      lasers: [{ col: 14, row: 7, color: 'amber' }],
      spawn: { col: 1, row: 11 },
      exit: { col: 21, row: 11 },
      theme: 1,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-bell-relay',
          'u/ClockworkArchitect',
          1,
          'Holds Amber Switch',
          [
            [2, 23],
            [6, 12],
            [2, 16],
            [0, 449],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 85],
        [2, 197],
      ]),
    },
  },
  {
    id: 'custom-seed-foundry-gate',
    title: 'Foundry Crossfire',
    creator: 'u/Gearsmith_42',
    parClones: 2,
    parTimeMs: 6117,
    clears: 318,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        8: '............=====.......',
        10: '.....=====..............',
        12: '########################',
      }),
      switches: [
        { col: 7, row: 9, color: 'amber' },
        { col: 15, row: 7, color: 'cyan' },
      ],
      lasers: [
        { col: 12, row: 4, color: 'amber' },
        { col: 20, row: 6, color: 'cyan' },
      ],
      spawn: { col: 1, row: 11 },
      exit: { col: 22, row: 11 },
      theme: 2,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-foundry-gate',
          'u/Gearsmith_42',
          1,
          'Holds Amber Switch',
          [
            [2, 23],
            [6, 12],
            [2, 27],
            [0, 498],
          ]
        ),
        seedGhost(
          'custom-seed-foundry-gate',
          'u/Gearsmith_42',
          2,
          'Holds Cyan Switch',
          [
            [2, 23],
            [6, 12],
            [2, 42],
            [6, 12],
            [2, 54],
            [0, 417],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 160],
        [2, 207],
      ]),
    },
  },
  {
    id: 'custom-seed-crystal-vault',
    title: 'Crystal Leapfrog',
    creator: 'u/NeonChronomancer',
    parClones: 1,
    parTimeMs: 5117,
    clears: 274,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        10: '.......====.............',
        12: '########################',
      }),
      switches: [{ col: 9, row: 9, color: 'magenta' }],
      lasers: [
        { col: 13, row: 4, color: 'magenta' },
        { col: 17, row: 5, color: 'magenta' },
      ],
      spawn: { col: 1, row: 11 },
      exit: { col: 22, row: 11 },
      theme: 3,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-crystal-vault',
          'u/NeonChronomancer',
          1,
          'Holds Magenta Switch',
          [
            [2, 44],
            [6, 12],
            [2, 26],
            [0, 418],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 100],
        [2, 207],
      ]),
    },
  },
  {
    id: 'custom-seed-arcane-bridge',
    title: 'Archive Laser Grid',
    creator: 'u/EchoScribe',
    parClones: 2,
    parTimeMs: 6617,
    clears: 196,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        10: '....====......====......',
        12: '########################',
      }),
      switches: [
        { col: 5, row: 9, color: 'cyan' },
        { col: 15, row: 9, color: 'amber' },
      ],
      lasers: [
        { col: 9, row: 6, color: 'cyan' },
        { col: 19, row: 6, color: 'amber' },
      ],
      spawn: { col: 1, row: 11 },
      exit: { col: 22, row: 11 },
      theme: 4,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-arcane-bridge',
          'u/EchoScribe',
          1,
          'Holds Cyan Switch',
          [
            [2, 13],
            [6, 12],
            [2, 16],
            [0, 519],
          ]
        ),
        seedGhost(
          'custom-seed-arcane-bridge',
          'u/EchoScribe',
          2,
          'Holds Amber Switch',
          [
            [0, 70],
            [2, 114],
            [6, 12],
            [2, 17],
            [0, 347],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 190],
        [2, 207],
      ]),
    },
  },
  {
    id: 'custom-seed-starlight-step',
    title: 'Starlight Staircase',
    creator: 'u/VoidRunner_99',
    parClones: 1,
    parTimeMs: 4517,
    clears: 154,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        8: '...........===========..',
        10: '.....=====..............',
        12: '########################',
      }),
      switches: [{ col: 7, row: 9, color: 'amber' }],
      lasers: [{ col: 15, row: 4, color: 'amber' }],
      spawn: { col: 1, row: 11 },
      exit: { col: 20, row: 7 },
      theme: 5,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-starlight-step',
          'u/VoidRunner_99',
          1,
          'Holds Amber Switch',
          [
            [2, 23],
            [6, 12],
            [2, 27],
            [0, 458],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 85],
        [2, 23],
        [6, 12],
        [2, 42],
        [6, 12],
        [2, 97],
      ]),
    },
  },
  {
    id: 'custom-seed-sovereign-trial',
    title: 'Throne Ward Gauntlet',
    creator: 'u/ParadoxKing',
    parClones: 2,
    parTimeMs: 5950,
    clears: 89,
    rules: 'echo',
    spec: {
      tiles: seedGrid({
        8: '.............======.....',
        10: '.....======.............',
        12: '########################',
      }),
      switches: [
        { col: 7, row: 9, color: 'amber' },
        { col: 15, row: 7, color: 'magenta' },
      ],
      lasers: [
        { col: 12, row: 5, color: 'amber' },
        { col: 20, row: 5, color: 'magenta' },
      ],
      spawn: { col: 1, row: 11 },
      exit: { col: 22, row: 11 },
      theme: 9,
    },
    solution: {
      ghostRuns: [
        seedGhost(
          'custom-seed-sovereign-trial',
          'u/ParadoxKing',
          1,
          'Holds Amber Switch',
          [
            [2, 23],
            [6, 12],
            [2, 27],
            [0, 498],
          ]
        ),
        seedGhost(
          'custom-seed-sovereign-trial',
          'u/ParadoxKing',
          2,
          'Holds Magenta Switch',
          [
            [2, 23],
            [6, 12],
            [2, 58],
            [6, 12],
            [2, 38],
            [0, 417],
          ]
        ),
      ],
      winningInputs: unpackRle([
        [0, 150],
        [2, 207],
      ]),
    },
  },
];

export const buildSeedCustomLevels = (): CustomLevelInfo[] =>
  SEED_CUSTOM_LEVELS.map((lvl) => ({
    ...lvl,
    spec: {
      ...lvl.spec,
      switches: [...lvl.spec.switches],
      lasers: [...lvl.spec.lasers],
    },
    solution: {
      ghostRuns: lvl.solution.ghostRuns.map((g) => ({
        ...g,
        inputs: [...g.inputs],
        keyframes: [...g.keyframes],
      })),
      winningInputs: [...lvl.solution.winningInputs],
    },
  }));
