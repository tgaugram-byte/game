import { ITEM } from '../data/defs';
/** Slot-limited item store: counts per item, capacity measured in stacks. */
export class Inv {
    m = new Map<string, number>();
    constructor(public slots: number, public filter?: (id: string) => boolean) { }
    count(id: string) { return this.m.get(id) || 0; }
    stacks(): number { let s = 0; for (const [id, n] of this.m) s += Math.ceil(n / ITEM[id].stack); return s; }
    /** How many of id can still be added. */
    space(id: string): number {
        if (this.filter && !this.filter(id)) return 0;
        const st = ITEM[id].stack, have = this.count(id), freeSlots = this.slots - this.stacks();
        return Math.max(0, freeSlots * st + (have % st ? st - (have % st) : 0));
    }
    add(id: string, n = 1): number { const k = Math.min(n, this.space(id)); if (k > 0) this.m.set(id, this.count(id) + k); return k; }
    remove(id: string, n = 1): number { const have = this.count(id), k = Math.min(have, n); if (k <= 0) return 0; if (have - k <= 0) this.m.delete(id); else this.m.set(id, have - k); return k; }
    first(pred?: (id: string) => boolean): string | null { for (const id of this.m.keys()) if (!pred || pred(id)) return id; return null; }
    total(): number { let t = 0; for (const n of this.m.values()) t += n; return t; }
    clear() { this.m.clear(); }
    list(): [string, number][] { return [...this.m.entries()]; }
    load(l: [string, number][] | undefined) { this.m.clear(); for (const [id, n] of l || []) if (ITEM[id] && n > 0) this.m.set(id, n); }
}
