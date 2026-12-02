import Phaser from 'phaser';
import './styles.css';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { UI } from './ui/ui';
import { Settings } from './core/save';

/**
 * INDUSTRIAL FRONTIER — entry point. Phaser renders the world (WebGL), the DOM layer renders UI.
 */
Settings.load();
const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    backgroundColor: '#07080b',
    pixelArt: false,
    antialias: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    fps: { target: 60 },
    render: { powerPreference: 'high-performance', batchSize: 4096 },
    scene: [BootScene, MenuScene, GameScene]
});
const ui = new UI(game);
game.registry.set('ui', ui);
(window as any).__if = { game, ui };
