import * as THREE from 'three';
import './styles.css';
import { GameView } from './render/view';
import { UI, App } from './ui/ui';
import { Settings } from './core/save';

/**
 * INDUSTRIAL FRONTIER — entry point. One WebGL renderer for the whole session; the main menu is a
 * live 3D showcase factory (GameView in demo mode), a new game or a loaded save gets its own GameView.
 */
Settings.load();
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('game')!.appendChild(renderer.domElement);

const app: App = {
    view: null,
    startGame(seed: number, save?: any) { app.view?.dispose(); app.view = new GameView(renderer, { seed, save }, ui); },
    toMenu() { app.view?.dispose(); app.view = new GameView(renderer, { seed: 20261202, demo: true }, null); }
};
const ui = new UI(app);
app.toMenu();
document.getElementById('boot')?.remove();
let last = performance.now();
renderer.setAnimationLoop(() => { const now = performance.now(); app.view?.frame(now - last); last = now; });
(window as any).__if = { app, ui, renderer };
