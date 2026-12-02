import { SKINS, DECKS } from '../entities/Player.js';
import { Save } from '../utils/Storage.js';
import { powerIcon } from '../utils/Textures.js';

/**
 * DOM user interface: main menu, HUD, pause, shop (heroes / hoverboards), settings,
 * leaderboard and the game-over screen. All screens live in index.html; this class
 * wires buttons to the game and updates counters.
 */
const $ = id => document.getElementById(id);
const fmt = n => Math.floor(n).toLocaleString('ru-RU');

export class UI {
    constructor(game) {
        this.g = game; this.lastHud = '';
        this.icons = {}; for (const k of ['jet', 'shoes', 'magnet', 'board']) this.icons[k] = powerIcon(k).toDataURL();
        const click = (id, fn) => $(id).addEventListener('click', () => { game.audio.init(); game.audio.click(); fn(); });
        click('btnPlay', () => game.start());
        click('btnShop', () => this.openShop('skin'));
        click('btnRecords', () => this.openRecords());
        click('btnSettings', () => this.openSettings());
        click('btnPause', () => game.togglePause());
        click('btnResume', () => game.togglePause());
        click('btnRestart', () => game.start());
        click('btnQuit', () => { game.S.coins += game.runCoins; Save.submit(Math.floor(game.score), game.runCoins); game.toMenu(); });
        click('btnAgain', () => game.start());
        click('btnMenu', () => game.toMenu());
        click('btnRevive', () => game.revive());
        $('btnBoard').addEventListener('pointerdown', e => { e.stopPropagation(); game.audio.init(); game.useBoard(); });
        document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => { game.audio.click(); this.show(game.state === 'MENU' ? 'menu' : 'over'); }));
        document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { game.audio.click(); this.openShop(b.dataset.tab); }));
        $('nameInput').addEventListener('change', e => { game.S.name = e.target.value.trim().slice(0, 14) || 'Игрок'; Save.save(); });
        $('setSound').addEventListener('change', e => game.setSound(e.target.checked));
        $('setMusic').addEventListener('change', e => game.setMusic(e.target.checked));
        $('setQuality').addEventListener('change', e => game.setQuality(e.target.value));
        $('setName').addEventListener('change', e => { game.S.name = e.target.value.trim().slice(0, 14) || 'Игрок'; Save.save(); });
    }
    ready() { $('loading').classList.add('gone'); setTimeout(() => $('loading').remove(), 600); }

    /** Show one screen: menu | hud | pause | over | shop | settings | records */
    show(name) {
        for (const id of ['menu', 'hud', 'pause', 'over', 'shop', 'settings', 'records']) $(id).classList.toggle('hidden', id !== name && !(name === 'pause' && id === 'hud'));
        if (name === 'menu') this.menuInfo();
        if (name === 'hud') { this.lastHud = ''; this.boardBtn(); }
    }
    menuInfo() { const S = this.g.S; $('mCoins').textContent = fmt(S.coins); $('mBest').textContent = fmt(S.best); $('mBoards').textContent = S.boards; }
    boardBtn() { $('boardN').textContent = this.g.S.boards; $('btnBoard').classList.toggle('empty', this.g.S.boards <= 0); }
    hint() { const h = $('hint'); h.classList.remove('hidden'); clearTimeout(this.hintT); this.hintT = setTimeout(() => h.classList.add('hidden'), 4500); }

    hud(g) {
        const sc = Math.floor(g.score), key = sc + '|' + g.runCoins + '|' + g.mult + '|' + g.S.boards;
        if (key !== this.lastHud) {
            this.lastHud = key;
            $('hScore').textContent = fmt(sc); $('hCoins').textContent = fmt(g.runCoins);
            const m = $('hMult'); if (m.textContent !== 'x' + g.mult) { m.textContent = 'x' + g.mult; m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump'); }
            this.boardBtn();
        }
        // active power-ups with draining bars
        const P = g.player, DUR = { jet: 8, shoes: 12, magnet: 12, board: 15 };
        let html = '';
        for (const k of ['jet', 'shoes', 'magnet', 'board']) if (P.power[k] > 0) html += `<div class="pu"><img src="${this.icons[k]}"><div class="pu-bar"><i style="transform:scaleX(${(P.power[k] / DUR[k]).toFixed(3)})"></i></div></div>`;
        const box = $('pups'); if (box.innerHTML !== html) box.innerHTML = html;
    }
    combo(n) {
        const c = $('combo');
        if (!n) { c.classList.add('hidden'); return; }
        c.classList.remove('hidden'); c.textContent = `КОМБО ×${n}`;
        c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    }
    toast(text, kind = '') {
        const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = text;
        $('toasts').appendChild(d); setTimeout(() => d.remove(), 1200);
    }
    flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }

    gameOver(r) {
        this.show('over');
        $('oScore').textContent = fmt(r.score); $('oCoins').textContent = '+' + fmt(r.coins); $('oBest').textContent = fmt(r.best);
        $('oNew').classList.toggle('hidden', !r.newBest);
        $('oRank').textContent = r.rank >= 0 ? `Место в таблице: ${r.rank + 1}` : 'Не попал в топ-10';
        $('nameInput').value = this.g.S.name;
        $('reviveCost').textContent = fmt(r.cost); $('btnRevive').disabled = this.g.S.coins < r.cost;
        this.table($('oTable'), r.rank);
        // count-up animation for the score
        const el = $('oScore'), t0 = performance.now();
        const tick = () => { const k = Math.min(1, (performance.now() - t0) / 700); el.textContent = fmt(r.score * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
        tick();
    }
    table(el, hi = -1) {
        const b = this.g.S.board;
        el.innerHTML = b.length ? `<tr><th>#</th><th>Имя</th><th>Очки</th><th>Монеты</th></tr>` + b.map((r, i) => `<tr class="${i === hi ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td>${fmt(r.score)}</td><td>${fmt(r.coins)}</td></tr>`).join('') : '<tr><td class="empty">Пока пусто. Сыграй первый забег!</td></tr>';
    }
    openRecords() { this.table($('rTable')); this.show('records'); }
    openSettings() {
        const S = this.g.S; $('setSound').checked = S.sound; $('setMusic').checked = S.music; $('setQuality').value = S.quality; $('setName').value = S.name;
        this.show('settings');
    }
    openShop(tab) {
        const g = this.g, S = g.S;
        document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
        $('sCoins').textContent = fmt(S.coins);
        const list = $('shopList'); list.innerHTML = '';
        const items = tab === 'skin' ? SKINS : tab === 'deck' ? DECKS : null;
        if (!items) { // extras: hoverboards
            list.innerHTML = `<div class="item"><canvas width="140" height="110"></canvas><b>Ховерборд</b><small>Спасает от одного удара. У тебя: ${S.boards}</small><button class="btn gold sm" id="buyBoard" ${S.coins < 300 ? 'disabled' : ''}>300</button></div>`;
            drawDeck(list.querySelector('canvas'), DECKS[S.deck]);
            $('buyBoard').onclick = () => { if (g.buyBoard()) this.openShop('extra'); };
            this.show('shop'); return;
        }
        items.forEach((it, i) => {
            const owned = (tab === 'skin' ? S.skins : S.decks).includes(i), sel = (tab === 'skin' ? S.skin : S.deck) === i;
            const d = document.createElement('div'); d.className = 'item' + (sel ? ' sel' : '');
            const cv = document.createElement('canvas'); cv.width = 140; cv.height = 110; d.appendChild(cv);
            tab === 'skin' ? drawHero(cv, it) : drawDeck(cv, it);
            d.insertAdjacentHTML('beforeend', `<b>${it.name}</b>` + (sel ? '<button class="btn sm" disabled>Выбрано</button>' : owned ? '<button class="btn blue sm">Выбрать</button>' : `<button class="btn gold sm" ${S.coins < it.price ? 'disabled' : ''}>${fmt(it.price)}</button>`));
            d.querySelector('button').onclick = () => {
                if (sel) return;
                if (owned) tab === 'skin' ? g.setSkin(i) : g.setDeck(i); else g.buy(tab, i);
                this.openShop(tab);
            };
            list.appendChild(d);
        });
        this.show('shop');
    }
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** 2D shop previews drawn on canvas. */
function drawHero(cv, sk) {
    const g = cv.getContext('2d'), x = 70;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, 104, 30, 5, 0, 0, 7); g.fill();
    g.fillStyle = sk.pants; g.fillRect(x - 14, 64, 11, 34); g.fillRect(x + 3, 64, 11, 34);
    g.fillStyle = sk.shoe; g.fillRect(x - 18, 96, 17, 8); g.fillRect(x + 1, 96, 17, 8); g.fillStyle = sk.sole; g.fillRect(x - 18, 102, 17, 3); g.fillRect(x + 1, 102, 17, 3);
    g.fillStyle = sk.pack; g.fillRect(x - 16, 34, 32, 26);
    g.fillStyle = sk.hood; g.beginPath(); g.roundRect(x - 19, 32, 38, 38, 8); g.fill(); g.fillRect(x - 27, 36, 9, 28); g.fillRect(x + 18, 36, 9, 28);
    g.fillStyle = sk.skin; g.beginPath(); g.arc(x, 20, 14, 0, 7); g.fill();
    g.fillStyle = sk.cap; g.beginPath(); g.arc(x, 17, 14, Math.PI, 0); g.fill(); g.fillRect(x - 2, 13, 22, 5);
    if (sk.hair) { g.fillStyle = sk.hair; g.fillRect(x - 16, 15, 6, 26); }
    g.fillStyle = '#16122b'; g.fillRect(x - 6, 20, 3, 4); g.fillRect(x + 4, 20, 3, 4);
}
function drawDeck(cv, dk) {
    const g = cv.getContext('2d');
    const glow = `rgb(${dk.glow.map(v => Math.round(v * 255)).join(',')})`;
    g.shadowColor = glow; g.shadowBlur = 22; g.fillStyle = glow; g.beginPath(); g.ellipse(70, 74, 52, 10, 0, 0, 7); g.fill();
    g.shadowBlur = 0; g.fillStyle = dk.top; g.beginPath(); g.roundRect(14, 50, 112, 22, 11); g.fill();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(36, 50, 8, 22); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(14, 66, 112, 6);
}
