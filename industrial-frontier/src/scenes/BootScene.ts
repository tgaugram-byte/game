import Phaser from 'phaser';
import { registerTextures } from '../art/sprites';
/** Paints every sprite procedurally, then opens the main menu. */
export class BootScene extends Phaser.Scene {
    constructor() { super('boot'); }
    create() {
        registerTextures(this);
        document.getElementById('boot')?.remove();
        this.scene.start('menu');
    }
}
