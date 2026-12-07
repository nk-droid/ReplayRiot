import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_START_DATE,
  dailyDayIndex,
  dailyNumberForDate,
  dailyPostTitle,
  formatDailyDayLabel,
  getDailyLevelIdForDate,
  getReleasedDailyLevels,
  isDailyLevelAvailable,
  getDailyChallengeForDate,
  getReleasedDailyChallenges,
  canRankDailyChallenge,
} from '../shared/daily';
import { utcDateString } from '../shared/dates';
import { DAILY_LEVELS } from '../shared/levels';

void describe('Daily release calendar', () => {
  void it('starts on December 3 and releases exactly one chamber per UTC day', () => {
    assert.equal(DAILY_START_DATE, '2026-12-03');
    assert.equal(getDailyLevelIdForDate('2026-12-02'), null);
    assert.deepEqual(getReleasedDailyLevels('2026-12-02'), []);
    for (let day = 0; day < DAILY_LEVELS.length; day += 1) {
      const date = utcDateString(
        Date.parse(`${DAILY_START_DATE}T00:00:00Z`) + day * 86400000
      );
      assert.equal(getDailyLevelIdForDate(date), DAILY_LEVELS[day]?.id);
      assert.deepEqual(
        getReleasedDailyLevels(date),
        DAILY_LEVELS.slice(0, day + 1)
      );
    }
    assert.equal(getReleasedDailyLevels('2026-12-06').length, 4);
    assert.equal(getDailyLevelIdForDate('2026-12-06'), DAILY_LEVELS[3]?.id);
  });

  void it('keeps past days playable and blocks every future daily', () => {
    for (const [index, level] of DAILY_LEVELS.entries()) {
      assert.equal(isDailyLevelAvailable(level.id, '2026-12-06'), index < 4);
    }
    assert.equal(
      isDailyLevelAvailable('clocktower-tutorial', '2026-12-02'),
      true
    );
    assert.equal(
      isDailyLevelAvailable('custom-player-chamber', '2026-12-02'),
      true
    );
  });

  void it('publishes Daily 1, 2, 3, 4 and 5 in date order using the fixed chamber order', () => {
    const expected = [
      ['2026-12-03', 'Glass Footing'],
      ['2026-12-04', 'Backlight'],
      ['2026-12-05', 'The Relay Baton'],
      ['2026-12-06', 'Stone Under the Hammer'],
      ['2026-12-07', 'Short Fuse'],
    ];
    for (const [index, [date, title]] of expected.entries()) {
      assert.ok(date && title);
      const level = DAILY_LEVELS.find(
        (candidate) => candidate.id === getDailyLevelIdForDate(date)
      );
      assert.equal(level?.title, title);
      assert.equal(dailyNumberForDate(date), index + 1);
      assert.equal(
        dailyPostTitle(date, title),
        `Replay Riot Daily ${index + 1} — Dec ${index + 3}: ${title}`
      );
      assert.match(level?.dayLabel ?? '', new RegExp(`^Daily ${index + 1} • `));
    }
    assert.equal(
      dailyPostTitle('2026-12-05', 'The Relay Baton', 'u/helper'),
      'Replay Riot Daily 3 — Dec 5: The Relay Baton (u/helper)'
    );
  });

  void it('derives saved card numbers from the post date instead of an old chamber label', () => {
    assert.equal(
      formatDailyDayLabel('2026-12-03', 'Daily 13 • Echo Drills'),
      'Daily 1 • Echo Drills'
    );
    assert.equal(
      formatDailyDayLabel('2026-12-04', 'Daily 77 • Lightworks'),
      'Daily 2 • Lightworks'
    );
    assert.equal(formatDailyDayLabel('2026-12-07'), 'Daily 5');
    assert.equal(dailyNumberForDate('2026-12-02'), null);
  });

  void it('wraps the daily selection after 90 days without relocking past chambers', () => {
    const nextCycle = utcDateString(
      Date.parse(`${DAILY_START_DATE}T00:00:00Z`) + 90 * 86400000
    );
    assert.equal(getDailyLevelIdForDate(nextCycle), DAILY_LEVELS[0]?.id);
    assert.equal(getReleasedDailyLevels(nextCycle).length, 90);
    assert.equal(dailyNumberForDate(nextCycle), 91);
    assert.match(
      dailyPostTitle(nextCycle, 'Glass Footing'),
      /^Replay Riot Daily 91 — /
    );
  });

  void it('does not release content for malformed or nonexistent dates', () => {
    for (const date of ['invalid', '2026-13-01', '2027-02-30', '2026-12-3']) {
      assert.equal(dailyDayIndex(date), null);
      assert.equal(getDailyLevelIdForDate(date), null);
      assert.deepEqual(getReleasedDailyLevels(date), []);
    }
  });

  void it('keeps dates and numbers attached to each card, including repeated chambers', () => {
    const days = getReleasedDailyChallenges('2026-12-07');
    assert.equal(days.length, 5);
    assert.deepEqual(days[0], {
      date: '2026-12-03',
      dayNumber: 1,
      levelId: DAILY_LEVELS[0]?.id,
    });
    assert.deepEqual(days[4], getDailyChallengeForDate('2026-12-07'));
    const day91 = utcDateString(
      Date.parse(`${DAILY_START_DATE}T00:00:00Z`) + 90 * 86400000
    );
    const repeated = getReleasedDailyChallenges(day91);
    assert.equal(repeated.length, 91);
    assert.equal(repeated[90]?.levelId, repeated[0]?.levelId);
    assert.notEqual(repeated[90]?.date, repeated[0]?.date);
    assert.equal(repeated[90]?.dayNumber, 91);
  });

  void it('ranks only today’s exact chamber on an open matching board', () => {
    const today = getDailyChallengeForDate('2026-12-07');
    const past = getDailyChallengeForDate('2026-12-03');
    assert.ok(today && past);
    const record = { ...today, finalized: false };
    assert.equal(canRankDailyChallenge(today, today.date, record), true);
    assert.equal(
      canRankDailyChallenge(past, today.date, { ...past, finalized: false }),
      false
    );
    assert.equal(
      canRankDailyChallenge(today, today.date, { ...record, finalized: true }),
      false
    );
    assert.equal(
      canRankDailyChallenge(today, today.date, {
        ...record,
        levelId: past.levelId,
      }),
      false
    );
    assert.equal(
      canRankDailyChallenge(today, today.date, { ...record, date: past.date }),
      false
    );
    assert.equal(canRankDailyChallenge(today, today.date, null), false);
  });
});
