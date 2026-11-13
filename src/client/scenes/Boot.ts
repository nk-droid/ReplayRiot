import { Scene } from 'phaser';
import { reportDownloadProgress } from '../ui/LoadingScreen';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.on('progress', (value: number) => reportDownloadProgress(value));
    this.load.image('clocktower-bg', 'assets/clocktower-bg.png');
    this.load.image('bg-bell-sanctum', 'assets/bg-bell-sanctum.jpg');
    this.load.image('bg-arcane-archives', 'assets/bg-arcane-archives.jpg');
    this.load.image('bg-gearwork-foundry', 'assets/bg-gearwork-foundry.jpg');
    this.load.image('bg-crystal-caverns', 'assets/bg-crystal-caverns.jpg');
    this.load.image(
      'bg-starlight-observatory',
      'assets/bg-starlight-observatory.jpg'
    );
    this.load.image('bg-phantom-catacombs', 'assets/bg-phantom-catacombs.jpg');
    this.load.image('bg-neon-aqueduct', 'assets/bg-neon-aqueduct.jpg');
    this.load.image('bg-rift-bridge', 'assets/bg-rift-bridge.jpg');
    this.load.image('bg-sovereign-throne', 'assets/bg-sovereign-throne.jpg');
    this.load.image('relic-hourglass', 'assets/relic-hourglass.png');
    this.load.image('raw-hero-sheet', 'assets/hero-sheet.jpg');
    this.load.image('raw-skins-ghosts-sheet', 'assets/skins-ghosts-sheet.jpg');
    this.load.image('raw-skins-poses-sheet', 'assets/skins-poses-sheet.jpg');
    this.load.image(
      'raw-platforms-doors-sheet',
      'assets/platforms-doors-sheet.jpg'
    );
    this.load.image(
      'raw-props-hazards-sheet',
      'assets/props-hazards-sheet.jpg'
    );
    this.load.image('raw-side-props-sheet', 'assets/side-props-sheet.jpg');
    this.load.image('raw-master-asset-sheet', 'assets/master-asset-sheet.jpg');
  }

  create(): void {
    this.scene.start('Preloader');
  }
}
