/**
 * Save slots in IndexedDB (large structured saves), settings in localStorage.
 * Slots: 'auto' (autosave) and '1'..'3' (manual).
 */
const DB = 'industrial-frontier', STORE = 'saves';
function open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(STORE);
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
}
export interface SaveMeta { slot: string; date: number; seed: number; playTime: number; buildings: number; research: number }
export const Saves = {
    async put(slot: string, data: unknown, meta: Omit<SaveMeta, 'slot' | 'date'>) {
        const db = await open();
        await new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put({ meta: { ...meta, slot, date: Date.now() }, data }, slot); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
        localStorage.setItem('if.last', slot);
    },
    async get(slot: string): Promise<{ meta: SaveMeta; data: any } | null> {
        const db = await open();
        return new Promise((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).get(slot); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
    },
    async list(): Promise<SaveMeta[]> {
        const db = await open(), out: SaveMeta[] = [];
        return new Promise((res, rej) => {
            const r = db.transaction(STORE).objectStore(STORE).openCursor();
            r.onsuccess = () => { const c = r.result; if (c) { out.push((c.value as any).meta); c.continue(); } else res(out.sort((a, b) => b.date - a.date)); };
            r.onerror = () => rej(r.error);
        });
    },
    async del(slot: string) { const db = await open(); await new Promise<void>(res => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(slot); tx.oncomplete = () => res(); }); },
    last(): string | null { return localStorage.getItem('if.last'); }
};
export const Settings = {
    data: { autosave: 3, showGrid: false, hints: true, quality: 'high' as 'ultra' | 'high' | 'medium' | 'low' },
    load() { try { Object.assign(this.data, JSON.parse(localStorage.getItem('if.settings') || '{}')); } catch { /* defaults */ } return this.data; },
    save() { localStorage.setItem('if.settings', JSON.stringify(this.data)); }
};
