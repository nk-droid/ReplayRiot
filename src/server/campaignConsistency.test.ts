import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, type LevelDef } from '../shared/levels';
import { solveCampaignLevel } from '../shared/presets';

/** Campaign position (1-based) of a chamber: the N in its `Lv N` label. */
const at = (level: LevelDef): number => LEVELS.indexOf(level) + 1;

/** Every line a player reads off a chamber's card, briefing and HUD. */
const playerText = (level: LevelDef): string[] => [
  level.dayLabel,
  level.title,
  level.subtitle,
  ...level.hints,
  ...(level.segments ?? []).map((seg) => seg.title ?? ''),
];

/**
 * Chambers whose second echo slot is for the secret, not the main path
 * (the secret's step is an echo's head).
 */
const SECRET_SLOT = new Set(['anchors-aweigh', 'barnacle-bay', 'choir-stalls']);

void describe('campaign consistency (audit 2026-12-06)', () => {
  void it('labels every chamber Lv N • area, and every vault Lv N • Vault • area', () => {
    for (const level of LEVELS) {
      const n = at(level);
      assert.match(level.dayLabel, new RegExp(`^Lv ${n} • \\S`), level.id);
      const vault = /^Lv \d+ • Vault • \S/.test(level.dayLabel);
      assert.equal(vault, Boolean(level.vaultUnlock), level.id);
      assert.doesNotMatch(level.dayLabel, /vault\b|\(vault\)/, level.id);
    }
  });

  void it('writes curly apostrophes and keys as placeholders in what players read', () => {
    for (const level of LEVELS) {
      for (const line of playerText(level)) {
        assert.ok(!line.includes("'"), `${level.id}: ${line}`);
        assert.doesNotMatch(line, /\b(CHAIN|SWAP|FIRE|RECORD)\b/, level.id);
        assert.doesNotMatch(line, /\d\s*px\b/, `${level.id}: ${line}`);
      }
    }
  });

  void it('gives every chamber three to five hints of at most 160 characters', () => {
    for (const level of LEVELS) {
      assert.ok(
        level.hints.length >= 3 && level.hints.length <= 5,
        `${level.id} has ${level.hints.length} hints`
      );
      for (const hint of level.hints) {
        assert.ok(hint.length <= 160, `${level.id}: ${hint}`);
      }
    }
  });

  void it('sets the Echo Vault on every chamber: off through 58, on from 59', () => {
    for (const level of LEVELS) {
      assert.equal(level.echoVault, at(level) >= 59, level.id);
    }
  });

  void it('teaches each mechanic once and titles every phase', () => {
    const taught = new Map<string, string>();
    for (const level of LEVELS) {
      for (const id of level.teaches ?? []) {
        assert.ok(!taught.has(id), `${id}: ${taught.get(id)} and ${level.id}`);
        taught.set(id, level.id);
      }
      for (const seg of level.segments ?? []) {
        assert.ok(seg.title, `${level.id} ${seg.id}`);
      }
    }
  });

  void it('stands every door and beacon on the ground, and every ink cache is 25', () => {
    for (const level of LEVELS) {
      assert.equal(level.exit.width, 68, level.id);
      assert.equal(level.exit.height, 86, level.id);
      for (const seg of level.segments ?? []) {
        const b = seg.beacon;
        if (!b) continue;
        const ground = level.platforms.some(
          (p) =>
            p.style !== 'bridge' &&
            p.y === b.y &&
            p.x <= b.x &&
            p.x + p.width >= b.x
        );
        assert.ok(ground, `${level.id} ${seg.id} beacon floats`);
      }
      for (const cache of level.inkCaches ?? []) {
        assert.equal(cache.amount, 25, `${level.id} ${cache.id}`);
      }
    }
  });

  void it('keeps 3★ within the built-in solution and spends every echo slot', () => {
    for (const level of LEVELS) {
      const sol = solveCampaignLevel(level);
      assert.ok(sol.escaped, `${level.id} solves`);
      const parts = sol.segments ?? [{ ghostRuns: sol.ghostRuns }];
      const attempts = parts.reduce((n, p) => n + p.ghostRuns.length + 1, 0);
      assert.ok(
        level.parAttempts >= attempts,
        `${level.id}: par ${level.parAttempts} runs, the solution takes ${attempts}`
      );
      const ms = Math.round((sol.ticks * 1000) / 60);
      assert.ok(
        level.parTimeMs >= ms,
        `${level.id}: par ${level.parTimeMs} ms, the solution takes ${ms}`
      );
      // A one-phase card shows maxClones ghosts: each should have a job
      // (stage 100's Memory Echo holds one of them).
      if (level.segments || SECRET_SLOT.has(level.id)) continue;
      const used = sol.ghostRuns.length + (level.memoryEcho ? 1 : 0);
      assert.equal(level.maxClones, used, `${level.id}: spare echo slots`);
    }
  });
});
