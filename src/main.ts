import './styles.css';
import { Game } from './core/Game';

// On-screen error log so problems can be reported from a phone without devtools.
function showError(msg: string) {
    let box = document.getElementById('errlog');
    if (!box) {
        box = document.createElement('div');
        box.id = 'errlog';
        box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;max-height:40vh;overflow:auto;z-index:99;background:rgba(40,8,8,.92);color:#f2d0cc;font:12px/1.4 monospace;padding:8px;white-space:pre-wrap;pointer-events:auto';
        document.body.appendChild(box);
    }
    box.textContent += msg + '\n';
}
window.addEventListener('error', e => showError(`[error] ${e.message} @ ${e.filename?.split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', e => showError(`[promise] ${(e.reason && (e.reason.stack || e.reason.message)) || e.reason}`));

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game(canvas);
game.start().catch(err => showError(`[start] ${err?.stack || err}`));
