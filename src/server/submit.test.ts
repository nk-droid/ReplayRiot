import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOM_LEVEL_PREFIX } from '../shared/editor';
import { postJson } from '../shared/http';
import { DAILY_LEVELS, LEVELS } from '../shared/levels';
import { resolveLevel } from './core/customLevels';
import { leaderboardKeyFor } from './core/store';

void describe('daily chambers on the server', () => {
  void it('resolves every campaign and daily chamber the server meets', async () => {
    assert.ok(DAILY_LEVELS.length > 0);
    for (const level of [...LEVELS, ...DAILY_LEVELS]) {
      assert.equal(await resolveLevel(level.id), level, level.id);
    }
    assert.equal(await resolveLevel('no-such-chamber'), null);
  });

  void it('ranks daily runs only on their day’s board, never the campaign board', () => {
    for (const level of DAILY_LEVELS) {
      assert.equal(leaderboardKeyFor(level.id), null, level.id);
    }
    for (const level of LEVELS) {
      assert.equal(leaderboardKeyFor(level.id), 'leaderboard:global');
    }
    assert.equal(
      leaderboardKeyFor(`${CUSTOM_LEVEL_PREFIX}abc`),
      `leaderboard:custom:${CUSTOM_LEVEL_PREFIX}abc`
    );
  });
});

void describe('client requests (postJson)', () => {
  const withFetch = async <T>(
    stub: typeof fetch,
    run: () => Promise<T>
  ): Promise<T> => {
    const realFetch = globalThis.fetch;
    globalThis.fetch = stub;
    try {
      return await run();
    } finally {
      globalThis.fetch = realFetch;
    }
  };
  const reply =
    (status: number, body: string): typeof fetch =>
    () =>
      Promise.resolve(
        new Response(body, {
          status,
          headers: { 'Content-Type': 'application/json' },
        })
      );

  void it('reports a server refusal as answered, with its message', async () => {
    const message = 'Vault locked: collect 3 Gold Fragments in Region 1 first.';
    const refused = await withFetch(
      reply(403, JSON.stringify({ status: 'error', message })),
      () => postJson('/api/submit-run', {})
    );
    assert.deepEqual(refused, { ok: false, message, offline: false });
    const broken = await withFetch(reply(500, '<html>'), () =>
      postJson('/api/submit-run', {})
    );
    assert.deepEqual(broken, {
      ok: false,
      message: 'Request failed',
      offline: false,
    });
  });

  void it('only a request that never got an answer is offline', async () => {
    const offline = await withFetch(
      () => Promise.reject(new TypeError('Failed to fetch')),
      () => postJson('/api/submit-run', {})
    );
    assert.equal(offline.ok, false);
    assert.equal(!offline.ok && offline.offline, true);
    const fine = await withFetch(reply(200, '{"type":"ok"}'), () =>
      postJson<{ type: string }>('/api/submit-run', {})
    );
    assert.deepEqual(fine, { ok: true, data: { type: 'ok' } });
  });
});
