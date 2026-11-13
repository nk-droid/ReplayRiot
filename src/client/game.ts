import * as Phaser from 'phaser';
import { AUTO, Game as PhaserGame } from 'phaser';
import {
  applyStageLayout,
  GAME_HEIGHT,
  GAME_WIDTH,
  startStageLayout,
} from './layout';
import { Boot } from './scenes/Boot';
import { Game as MainGame, setSharedGameUI } from './scenes/Game';
import { Preloader } from './scenes/Preloader';
import { gameController } from './state/GameController';
import { GameUI } from './ui/GameUI';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#0b0719',
  // Sizing is owned by layout.ts (fit + optional landscape rotation).
  scale: {
    mode: Phaser.Scale.NONE,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  scene: [Boot, Preloader, MainGame],
};

export const startGame = (parent: string): PhaserGame => {
  const game = new PhaserGame({ ...config, parent });
  // Phaser sizes the canvas on boot; re-apply ours once it exists.
  game.events.once(Phaser.Core.Events.READY, () => applyStageLayout());
  return game;
};

/** Never wait on a slow or unreachable server before the first screen. */
const INIT_TIMEOUT_MS = 6000;

const readInitialModal = (): string => {
  try {
    const value = localStorage.getItem('rr_initial_modal') ?? '';
    localStorage.removeItem('rr_initial_modal');
    return value;
  } catch {
    return '';
  }
};

document.addEventListener('DOMContentLoaded', () => {
  const appEl = document.getElementById('app');
  const ui = appEl ? new GameUI(appEl) : null;
  if (ui) {
    setSharedGameUI(ui);
    startStageLayout();
    // Nothing runs until the first screen decides what's next.
    gameController.pausedForModal = true;
  }
  const initialModal = readInitialModal();

  const initReady = Promise.race([
    gameController.fetchInitData(),
    new Promise<void>((resolve) => window.setTimeout(resolve, INIT_TIMEOUT_MS)),
  ]);

  // Open the first screen once the player's data is in, so every page
  // shows real data.
  void initReady.then(() => {
    if (ui) {
      const hash = window.location.hash;
      if (initialModal === 'ranks' || hash === '#leaderboard') {
        ui.openLeaderboardModal('leaderboard');
      } else if (initialModal === 'ghosts') {
        ui.openLeaderboardModal('ghosts');
      } else if (initialModal === 'guide' || hash === '#briefing') {
        ui.openBriefingModal();
      } else if (initialModal === 'settings') {
        ui.openSettingsModal();
      } else {
        ui.openChambersPage({ withSound: false });
      }
      // Splash shortcuts close to the main screen, not straight into a run.
      if (!ui.isChambersPageOpen()) ui.markReturnToMain();
    }
  });
  startGame('game-container');
});
