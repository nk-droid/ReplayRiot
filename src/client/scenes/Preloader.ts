import { Scene } from 'phaser';
import { generateGameTextures } from '../assets/AssetGenerator';

export class Preloader extends Scene {
  constructor() {
    super('Preloader');
  }

  create() {
    generateGameTextures(this);
    this.scene.start('Game');
  }
}
