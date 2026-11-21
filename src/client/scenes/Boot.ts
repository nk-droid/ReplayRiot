import { Scene } from 'phaser';
import { LAST_ECHO_SHEETS } from '../../shared/bosses';
import { campaignBosses } from '../../shared/levels';
import { reportDownloadProgress } from '../ui/LoadingScreen';

export class Boot extends Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    this.load.on('progress', (value: number) => reportDownloadProgress(value));
    // Only bosses that actually appear in a chamber are downloaded.
    for (const boss of campaignBosses()) {
      this.load.image(`raw-boss-${boss.id}`, boss.sheetUrl);
      // The Last Echo also brings its hands, its core and its effects.
      if (boss.power.kind === 'last-echo') {
        for (const sheet of LAST_ECHO_SHEETS) {
          this.load.image(`raw-boss-${sheet.id}`, sheet.url);
        }
      }
    }
    this.load.image(
      'raw-skin-crowned-sovereign',
      'assets/sprites/skin-crowned-sovereign-sheet.jpg'
    );
    this.load.image(
      'raw-skin-clockwork-automaton',
      'assets/sprites/skin-clockwork-automaton-sheet.jpg'
    );
    this.load.image(
      'clocktower-bg',
      'assets/backgrounds/moonlit-courtyard.png'
    );
    this.load.image('bg-bell-sanctum', 'assets/backgrounds/bell-sanctum.jpg');
    this.load.image(
      'bg-arcane-archives',
      'assets/backgrounds/arcane-archives.jpg'
    );
    this.load.image(
      'bg-gearwork-foundry',
      'assets/backgrounds/gearwork-foundry.jpg'
    );
    this.load.image(
      'bg-crystal-caverns',
      'assets/backgrounds/crystal-caverns.jpg'
    );
    this.load.image(
      'bg-starlight-observatory',
      'assets/backgrounds/starlight-observatory.jpg'
    );
    this.load.image(
      'bg-phantom-catacombs',
      'assets/backgrounds/phantom-catacombs.jpg'
    );
    this.load.image('bg-neon-aqueduct', 'assets/backgrounds/neon-aqueduct.jpg');
    this.load.image('bg-rift-bridge', 'assets/backgrounds/rift-bridge.jpg');
    this.load.image(
      'bg-sovereign-throne',
      'assets/backgrounds/sovereign-throne.jpg'
    );
    // Stage 131: the lower deck of the Rift Bridge, and its gear hound.
    this.load.image(
      'bg-long-way-round',
      'assets/backgrounds/the-long-way-round.jpg'
    );
    this.load.image('raw-gear-hound', 'assets/sprites/gear-hound-sheet.jpg');
    // Chime bats: flap (row 0), stunned / waking (row 1), hooked (row 2).
    this.load.image('raw-chime-bat', 'assets/sprites/chime-bat-sheet.jpg');
    // Tick mites: walk (rows 0–1), spring, dazed, wind-up (row 2).
    this.load.image('raw-tick-mite', 'assets/sprites/tick-mite-sheet.jpg');
    // Sundial Beacons: dormant, ready a/b, commit a (row 0); commit b,
    // lit a/b, spent (row 1).
    this.load.image(
      'raw-sundial-beacon',
      'assets/sprites/sundial-beacon-sheet.jpg'
    );
    // The Gaol Chain: links, hook, rings, posts, weights, sockets, cannons
    // (already keyed; cells of 160 px, see ChainRenderer).
    this.load.spritesheet('chain-atlas', 'assets/sprites/chain-atlas.png', {
      frameWidth: 160,
      frameHeight: 160,
    });
    // Stage 150: the Hall of the Overwritten and the Undertime Sea.
    this.load.image(
      'bg-last-echo-hall',
      'assets/backgrounds/the-last-echo-hall.jpg'
    );
    this.load.image(
      'bg-last-echo-sea',
      'assets/backgrounds/the-last-echo-sea.jpg'
    );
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
