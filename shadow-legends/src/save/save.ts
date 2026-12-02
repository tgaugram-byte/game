/**
 * Saves in IndexedDB (store "save", keys "main" and "backup"). Every write goes to main; every 3rd write also
 * refreshes the backup. On load a corrupted or missing main falls back to the backup, then to localStorage.
 */
export interface SaveData {
    v: number; coins: number; unlocked: string[]; story: { chapter: number; mission: number; done: string[] }; achievements: string[];
    levels: Record<string, { lvl: number; xp: number }>; weapons: string[]; gear: string[]; equip: Record<string, { weapon?: string; gear: string[] }>;
    settings: { music: number; sfx: number; diff: number; keys: Record<string, string>; touch: 'auto' | 'on' | 'off'; fx: 'high' | 'low'; shake: boolean };
    stats: { wins: number; losses: number; bestCombo: number; survivalBest: number; tournaments: number }; lastFighter: string;
}
export const DEFAULT_KEYS: Record<string, string> = { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', punch: 'KeyJ', kick: 'KeyK', heavy: 'KeyL', block: 'KeyU', dash: 'ShiftLeft', special: 'KeyI' };
export const fresh = (): SaveData => ({
    v: 1, coins: 300, unlocked: ['shadow', 'ronin', 'phantom'], story: { chapter: 0, mission: 0, done: [] }, achievements: [], levels: {}, weapons: ['katana', 'fists'], gear: [], equip: {},
    settings: { music: 0.6, sfx: 0.8, diff: 1, keys: { ...DEFAULT_KEYS }, touch: 'auto', fx: 'high', shake: true }, stats: { wins: 0, losses: 0, bestCombo: 0, survivalBest: 0, tournaments: 0 }, lastFighter: 'shadow'
});
let db: IDBDatabase | null = null, writes = 0;
function open(): Promise<IDBDatabase | null> {
    if (db) return Promise.resolve(db);
    return new Promise(res => { try { const r = indexedDB.open('shadow-legends', 1); r.onupgradeneeded = () => r.result.createObjectStore('save'); r.onsuccess = () => { db = r.result; res(db); }; r.onerror = () => res(null); } catch { res(null); } });
}
const get = (d: IDBDatabase, k: string) => new Promise<any>(res => { try { const q = d.transaction('save').objectStore('save').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); } catch { res(null); } });
const put = (d: IDBDatabase, k: string, v: any) => new Promise<void>(res => { try { const tx = d.transaction('save', 'readwrite'); tx.objectStore('save').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => res(); } catch { res(); } });
const valid = (s: any): s is SaveData => s && typeof s === 'object' && s.v === 1 && Array.isArray(s.unlocked) && typeof s.coins === 'number';
export function merge(s: any): SaveData { const f = fresh(); const o = { ...f, ...s }; o.settings = { ...f.settings, ...(s.settings || {}) }; o.settings.keys = { ...DEFAULT_KEYS, ...(s.settings?.keys || {}) }; o.stats = { ...f.stats, ...(s.stats || {}) }; o.story = { ...f.story, ...(s.story || {}) }; return o; }
export async function load(): Promise<{ data: SaveData; existed: boolean }> {
    const d = await open();
    if (d) { const m = await get(d, 'main'); if (valid(m)) return { data: merge(m), existed: true }; const b = await get(d, 'backup'); if (valid(b)) return { data: merge(b), existed: true }; }
    try { const ls = JSON.parse(localStorage.getItem('sl.save') || 'null'); if (valid(ls)) return { data: merge(ls), existed: true }; } catch { /* ignore */ }
    return { data: fresh(), existed: false };
}
export async function save(s: SaveData) {
    const copy = JSON.parse(JSON.stringify(s)); writes++;
    try { localStorage.setItem('sl.save', JSON.stringify(copy)); } catch { /* quota */ }
    const d = await open(); if (!d) return; await put(d, 'main', copy); if (writes % 3 === 1) await put(d, 'backup', copy);
}
export async function wipe() { const d = await open(); localStorage.removeItem('sl.save'); if (d) { await put(d, 'main', null); await put(d, 'backup', null); } }
