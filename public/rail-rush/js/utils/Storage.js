/**
 * Persistent progress in localStorage: balance, best score, local leaderboard,
 * owned/selected skins and boards, hoverboard count, settings.
 */
const KEY = 'railrush.v2';
const DEF = {
    coins: 0, best: 0, boards: 3, name: 'Игрок',
    skins: [0], skin: 0, decks: [0], deck: 0,
    board: [], // leaderboard: [{ name, score, coins, date }]
    sound: true, music: true, quality: 'high'
};

export const Save = {
    data: { ...DEF },
    load() {
        try { this.data = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { this.data = { ...DEF }; }
        if (!Array.isArray(this.data.board)) this.data.board = [];
        return this.data;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode: progress lives for the session only */ } },
    /** Insert a result into the top-10 table. Returns its index (or -1 if it did not make the table). */
    submit(score, coins) {
        const d = this.data, row = { name: d.name || 'Игрок', score, coins, date: new Date().toLocaleDateString('ru-RU') };
        d.board.push(row); d.board.sort((a, b) => b.score - a.score); d.board = d.board.slice(0, 10);
        if (score > d.best) d.best = score;
        this.save();
        return d.board.indexOf(row);
    }
};
