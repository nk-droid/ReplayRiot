import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostKeyframe,
  type GhostRun,
  type SegmentRun,
} from './api';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Strips control characters and markup brackets, collapses whitespace, clamps length. */
export const sanitizeText = (raw: unknown, maxLength: number): string => {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 32 || code === 127 || ch === '<' || ch === '>') {
      out += ' ';
    } else {
      out += ch;
    }
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLength);
};

/**
 * Every bit an input bitmask can hold: left | right | jump, and the tools
 * (fire, swap, chain). daily-058 (no echoes: the bow and chain do every job)
 * found the old 3-bit rule refused any run that loosed an arrow or threw
 * the chain.
 */
const INPUT_BITS =
  INPUT_LEFT | INPUT_RIGHT | INPUT_JUMP | INPUT_FIRE | INPUT_SWAP | INPUT_CHAIN;

/** Input bitmasks: movement and tool bits only (`INPUT_BITS`). */
export const parseInputs = (
  raw: unknown,
  maxLength: number
): number[] | null => {
  if (!Array.isArray(raw) || raw.length > maxLength) return null;
  const out: number[] = [];
  for (const value of raw) {
    if (
      !isFiniteNumber(value) ||
      !Number.isInteger(value) ||
      value < 0 ||
      (value & ~INPUT_BITS) !== 0
    ) {
      return null;
    }
    out.push(value);
  }
  return out;
};

const parseKeyframes = (raw: unknown, maxLength: number): GhostKeyframe[] => {
  if (!Array.isArray(raw)) return [];
  const out: GhostKeyframe[] = [];
  for (const kf of raw.slice(0, maxLength)) {
    if (
      isRecord(kf) &&
      isFiniteNumber(kf.tick) &&
      isFiniteNumber(kf.x) &&
      isFiniteNumber(kf.y)
    ) {
      out.push({
        tick: Math.round(kf.tick),
        x: Math.round(kf.x),
        y: Math.round(kf.y),
      });
    }
  }
  return out;
};

/** daily-086: line-ups kept per recording, and how deep they nest. */
const MAX_LINEUP = 6;
const LINEUP_DEPTH = 2;

/**
 * daily-086: an untrusted recorded line-up (`GhostRun.recordedWith`), or
 * undefined when absent, too long, too deep or malformed (the snag then
 * falls back to slot order).
 */
const parseLineup = (
  raw: unknown,
  maxTicks: number,
  depth: number
): GhostRun[] | undefined => {
  if (depth <= 0 || !Array.isArray(raw) || raw.length > MAX_LINEUP) {
    return undefined;
  }
  const out: GhostRun[] = [];
  for (const item of raw) {
    const run = parseGhostRun(item, maxTicks, depth - 1);
    if (!run) return undefined;
    out.push(run);
  }
  return out;
};

/** Validates an untrusted ghost run. Returns null when the shape is wrong. */
export const parseGhostRun = (
  raw: unknown,
  maxTicks: number,
  lineupDepth = LINEUP_DEPTH
): GhostRun | null => {
  if (!isRecord(raw)) return null;
  const inputs = parseInputs(raw.inputs, maxTicks);
  if (!inputs) return null;
  const attemptNumber = isFiniteNumber(raw.attemptNumber)
    ? Math.max(1, Math.min(99, Math.round(raw.attemptNumber)))
    : 1;
  const moves = isFiniteNumber(raw.moves)
    ? Math.max(1, Math.min(9999, Math.round(raw.moves)))
    : 1;
  const recordedWith = parseLineup(raw.recordedWith, maxTicks, lineupDepth);
  return {
    id: sanitizeText(raw.id, 80) || `ghost-${Date.now()}`,
    author: sanitizeText(raw.author, 40),
    levelId: sanitizeText(raw.levelId, 60),
    attemptNumber,
    inputs,
    keyframes: parseKeyframes(raw.keyframes, Math.ceil(maxTicks / 6) + 2),
    durationTicks: inputs.length,
    moves,
    roleLabel:
      sanitizeText(raw.roleLabel, 48) || `Attempt ${attemptNumber} Clone`,
    skinId: sanitizeText(raw.skinId, 24) || 'hooded-runner',
    ...(recordedWith ? { recordedWith } : {}),
  };
};

/**
 * Validates untrusted ghost runs. Recorded line-ups (daily-086) are kept
 * only when `lineups` is set (a chamber with `LevelDef.recordedLineups`);
 * everywhere else they're dropped, so they're never stored or replayed.
 */
export const parseGhostRuns = (
  raw: unknown,
  maxRuns: number,
  maxTicks: number,
  lineups = false
): GhostRun[] | null => {
  if (!Array.isArray(raw) || raw.length > maxRuns) return null;
  const out: GhostRun[] = [];
  for (const item of raw) {
    const run = parseGhostRun(item, maxTicks, lineups ? LINEUP_DEPTH : 0);
    if (!run) return null;
    out.push(run);
  }
  return out;
};

/** Multi-phase runs (stage 150): every phase's clones, inputs and shade. */
export const parseSegmentRuns = (
  raw: unknown,
  maxClonesFor: (segment: number) => number,
  maxPhases: number,
  maxTicks: number,
  lineups = false
): SegmentRun[] | null => {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maxPhases) {
    return null;
  }
  const out: SegmentRun[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const item: unknown = raw[i];
    if (!isRecord(item)) return null;
    const ghostRuns = parseGhostRuns(
      item.ghostRuns,
      maxClonesFor(i),
      maxTicks,
      lineups
    );
    const winningInputs = parseInputs(item.winningInputs, maxTicks);
    if (!ghostRuns || !winningInputs) return null;
    const part: SegmentRun = { ghostRuns, winningInputs };
    if (item.shadeInputs !== undefined) {
      const shade = parseInputs(item.shadeInputs, maxTicks);
      if (!shade) return null;
      part.shadeInputs = shade;
    }
    out.push(part);
  }
  return out;
};

export const sameInputs = (
  a: readonly number[],
  b: readonly number[]
): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};
