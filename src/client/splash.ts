import { requestExpandedMode } from '@devvit/web/client';

const splashCard = document.getElementById('splash-card-clickable');
const startButton = document.getElementById('start-button');
const btnRanks = document.getElementById('btn-ranks');
const btnGuide = document.getElementById('btn-guide');
const btnGhosts = document.getElementById('btn-ghosts');
const btnSettings = document.getElementById('btn-settings');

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
if (btnRanks) {
  btnRanks.addEventListener('click', (e) => openGameWithModal(e, 'ranks'));
}
if (btnGuide) {
  btnGuide.addEventListener('click', (e) => openGameWithModal(e, 'guide'));
}
if (btnGhosts) {
  btnGhosts.addEventListener('click', (e) => openGameWithModal(e, 'ghosts'));
}
if (btnSettings) {
  btnSettings.addEventListener('click', (e) =>
    openGameWithModal(e, 'settings')
  );
}

