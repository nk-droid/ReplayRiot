import { Scene } from 'phaser';
import { createTextureSteps } from '../assets/AssetGenerator';
import {
  markTexturesReady,
  reportProcessingProgress,
} from '../ui/LoadingScreen';

export class Preloader extends Scene {
  constructor() {
    super('Preloader');
  }

  /**
   * Builds sprites one step per frame so the loading bar repaints between
   * steps instead of the page freezing until everything is done.
   */
  create() {
    const steps = createTextureSteps(this);
    let done = 0;
    reportProcessingProgress(
      0,
      steps.length,
      `Preparing ${steps[0]?.label ?? 'sprites'}`
    );

    const runNext = (): void => {
      const step = steps[done];
      if (!step) {
        this.scene.start('Game');
        // The loader hides once the first screen (chosen in game.ts) is up.
        markTexturesReady();
        return;
      }
      step.run();
      done += 1;
      const next = steps[done];
      reportProcessingProgress(
        done,
        steps.length,
        next ? `Preparing ${next.label}` : 'Starting'
      );
      window.requestAnimationFrame(runNext);
    };
    window.requestAnimationFrame(runNext);
  }
}
