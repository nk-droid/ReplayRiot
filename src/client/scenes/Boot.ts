import { Scene } from 'phaser';
import { reportDownloadProgress } from '../ui/LoadingScreen';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  /**
   * Downloads only universal core assets needed for the first screen and early
   * chambers. Regional backdrops, boss sheets, creatures, and reward skins load
   * lazily on demand or in background warmup after the first screen opens.
   */
  preload(): void {
    this.load.on('progress', (value: number) => reportDownloadProgress(value));
    this.load.image(
      'bg-moonlit-courtyard',
      'assets/backgrounds/moonlit-courtyard.jpg'
    );
    // The Gaol Chain: links, hook, rings, posts, weights, sockets, cannons
    // (already keyed; cells of 160 px, see ChainRenderer).
    this.load.spritesheet('chain-atlas', 'assets/sprites/chain-atlas.png', {
      frameWidth: 160,
      frameHeight: 160,
    });
    this.load.image('relic-hourglass', 'assets/ui/relic-hourglass.png');
    this.load.image('raw-hero-sheet', 'assets/sprites/hero-sheet.jpg');
    this.load.image(
      'raw-skins-ghosts-sheet',
      'assets/sprites/skins-ghosts-sheet.jpg'
    );
    this.load.image(
      'raw-skins-poses-sheet',
      'assets/sprites/skins-poses-sheet.jpg'
    );
    this.load.image(
      'raw-platforms-doors-sheet',
      'assets/sprites/platforms-doors-sheet.jpg'
    );
    this.load.image(
      'raw-props-hazards-sheet',
      'assets/sprites/props-hazards-sheet.jpg'
    );
    this.load.image(
      'raw-side-props-sheet',
      'assets/sprites/side-props-sheet.jpg'
    );
    this.load.image(
      'raw-master-asset-sheet',
      'assets/sprites/master-asset-sheet.jpg'
    );
    // Gargoyles, arrows and wooden panels (and the rest of the artifacts).
    this.load.image(
      'raw-artifacts-sheet',
      'assets/sprites/artifacts-sheet.jpg'
    );
  }

  create(): void {
    this.scene.start('Preloader');
  }
}
