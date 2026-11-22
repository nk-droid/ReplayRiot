import { requestExpandedMode } from '@devvit/web/client';

const splashCard = document.getElementById('splash-card-clickable');
const startButton = document.getElementById('start-button');
const startButtonLabel = document.getElementById('start-button-label');
const modePill = document.getElementById('splash-mode-pill');
const streakPill = document.getElementById('splash-streak-pill');
const contextPill = document.getElementById('splash-context-pill');

const btnDaily = document.getElementById('btn-daily');
const btnCreate = document.getElementById('btn-create');
const btnRanks = document.getElementById('btn-ranks');
const btnGuide = document.getElementById('btn-guide');
const btnGhosts = document.getElementById('btn-ghosts');

type SplashInitSummary = {
  postKind?: string;
  playersToday?: number;
  todayDailyTitle?: string;
  daily?: {
    levelTitle?: string;
    relayAuthor?: string;
    runners?: number;
  } | null;
  customLevel?: {
    title?: string;
    creator?: string;
    clears?: number;
  } | null;
  customLevels?: unknown[];
  profile?: {
    streak?: number;
  };
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const readSplashInit = async (): Promise<SplashInitSummary | null> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch('/api/init', { signal: controller.signal });
    if (!res.ok) return null;
    const raw: unknown = await res.json();
    if (!isPlainObject(raw)) return null;
    const dailyRaw = isPlainObject(raw.daily) ? raw.daily : null;
    const customRaw = isPlainObject(raw.customLevel) ? raw.customLevel : null;
    const profileRaw = isPlainObject(raw.profile) ? raw.profile : null;
    return {
      ...(typeof raw.postKind === 'string' ? { postKind: raw.postKind } : {}),
      ...(typeof raw.playersToday === 'number'
        ? { playersToday: raw.playersToday }
        : {}),
      ...(typeof raw.todayDailyTitle === 'string'
        ? { todayDailyTitle: raw.todayDailyTitle }
        : {}),
      daily: dailyRaw
        ? {
            ...(typeof dailyRaw.levelTitle === 'string'
              ? { levelTitle: dailyRaw.levelTitle }
              : {}),
            ...(typeof dailyRaw.relayAuthor === 'string'
              ? { relayAuthor: dailyRaw.relayAuthor }
              : {}),
            ...(typeof dailyRaw.runners === 'number'
              ? { runners: dailyRaw.runners }
              : {}),
          }
        : null,
      customLevel: customRaw
        ? {
            ...(typeof customRaw.title === 'string'
              ? { title: customRaw.title }
              : {}),
            ...(typeof customRaw.creator === 'string'
              ? { creator: customRaw.creator }
              : {}),
            ...(typeof customRaw.clears === 'number'
              ? { clears: customRaw.clears }
              : {}),
          }
        : null,
      ...(Array.isArray(raw.customLevels)
        ? { customLevels: raw.customLevels }
        : {}),
      ...(profileRaw
        ? {
            profile: {
              ...(typeof profileRaw.streak === 'number'
                ? { streak: profileRaw.streak }
                : {}),
            },
          }
        : {}),
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

const applyPostContext = (data: SplashInitSummary): void => {
  const players = Math.max(1, data.playersToday ?? data.daily?.runners ?? 1);
  const streak = data.profile?.streak ?? 0;

  if (streakPill) {
    streakPill.textContent =
      streak > 0
        ? `🔥 ${streak} Day Streak · ${players} Today`
        : `👥 ${players} Runners Today`;
  }

  if (data.postKind === 'daily' && data.daily) {
    const title = data.daily.levelTitle || 'Daily Chamber';
    const relay = data.daily.relayAuthor || '[BOT] Relay Keeper';
    if (modePill) {
      modePill.className = 'splash-mode-pill daily';
      modePill.textContent = "🔥 Today's Daily Challenge";
    }
    if (contextPill) {
      contextPill.classList.remove('hidden');
      contextPill.textContent = `${title} · Relay Ghost by ${relay}`;
    }
    if (startButtonLabel) {
      startButtonLabel.textContent = "PLAY TODAY'S DAILY";
    }
    return;
  }

  if (data.postKind === 'custom' && data.customLevel) {
    const title = data.customLevel.title || 'Community Chamber';
    const creator = data.customLevel.creator || 'a Redditor';
    const clears = data.customLevel.clears ?? 0;
    if (modePill) {
      modePill.className = 'splash-mode-pill custom';
      modePill.textContent = '🛠️ Reddit User Challenge';
    }
    if (contextPill) {
      contextPill.classList.remove('hidden');
      contextPill.textContent = `“${title}” by ${creator} · ${clears} Clear${clears === 1 ? '' : 's'}`;
    }
    if (startButtonLabel) {
      startButtonLabel.textContent = 'PLAY CHALLENGE';
    }
    return;
  }

  const dailyName = data.todayDailyTitle || 'Clocktower Relay';
  const communityCount = data.customLevels?.length ?? 6;
  if (modePill) {
    modePill.className = 'splash-mode-pill daily';
    modePill.textContent = `🔥 Daily: ${dailyName}`;
  }
  if (contextPill) {
    contextPill.classList.remove('hidden');
    contextPill.textContent = `150 Campaign · 30 Dailies · ${communityCount} Reddit Challenges`;
  }
};

export const openGameWithModal = (e: MouseEvent, modalName: string): void => {
  e.stopPropagation();
  try {
    if (modalName) {
      localStorage.setItem('rr_initial_modal', modalName);
    } else {
      localStorage.removeItem('rr_initial_modal');
    }
  } catch {
    // Ignore storage errors in restricted iframes
  }
  void requestExpandedMode(e, 'game');
};

if (splashCard) {
  splashCard.addEventListener('click', (e) => openGameWithModal(e, ''));
}
if (startButton) {
  startButton.addEventListener('click', (e) => openGameWithModal(e, ''));
}
if (btnDaily) {
  btnDaily.addEventListener('click', (e) => openGameWithModal(e, 'daily'));
}
if (btnCreate) {
  btnCreate.addEventListener('click', (e) => openGameWithModal(e, 'create'));
}
if (btnRanks) {
  btnRanks.addEventListener('click', (e) => openGameWithModal(e, 'ranks'));
}
if (btnGuide) {
  btnGuide.addEventListener('click', (e) => openGameWithModal(e, 'guide'));
}
if (btnGhosts) {
  btnGhosts.addEventListener('click', (e) => openGameWithModal(e, 'ghosts'));
}

void readSplashInit().then((data) => {
  if (data) applyPostContext(data);
});

