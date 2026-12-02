import Phaser from 'phaser';
import './ui/styles.css';
import { MenuScene } from './scenes/MenuScene';
import { FightScene } from './scenes/FightScene';
import { GradePipeline } from './shaders/grade';
import { load } from './save/save';
import { App } from './core/game';

async function boot() {
    const bar = document.querySelector<HTMLElement>('#boot .bl i');
    if (bar) bar.style.width = '40%';
    const { data, existed } = await load();
    const game = new Phaser.Game({
        type: Phaser.AUTO, parent: 'game', width: 1280, height: 720, backgroundColor: '#05060a',
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, fps: { target: 60 },
        render: { antialias: true, powerPreference: 'high-performance' }, pipeline: [GradePipeline] as any,
        scene: [MenuScene, FightScene], banner: false
    });
    if (bar) bar.style.width = '80%';
    const app = new App(game, data, existed);
    (window as any).__sl = { app, game };
    game.events.once('ready', () => { setTimeout(() => { document.getElementById('boot')?.classList.add('gone'); app.menu(); }, 300); });
}
boot();
