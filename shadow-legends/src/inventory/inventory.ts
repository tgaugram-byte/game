import type { SaveData } from '../save/save';
import { WEAPONS, GEAR_BY_ID, Slot } from '../config/weapons';
import { BY_ID } from '../config/fighters';
/** Ownership and per-fighter loadout (weapon + visible gear pieces). */
export function loadout(s: SaveData, id: string) {
    const e = s.equip[id]; const d = BY_ID[id];
    return { weapon: (e?.weapon && s.weapons.includes(e.weapon) ? e.weapon : d.weapon) as any, gear: (e?.gear || []).filter(g => s.gear.includes(g)), level: s.levels[id]?.lvl || 1 };
}
export function buy(s: SaveData, kind: 'weapon' | 'gear', id: string): boolean {
    const price = kind === 'weapon' ? WEAPONS[id as keyof typeof WEAPONS].price : GEAR_BY_ID[id].price;
    const owned = kind === 'weapon' ? s.weapons : s.gear; if (owned.includes(id) || s.coins < price) return false;
    s.coins -= price; owned.push(id); return true;
}
export function equip(s: SaveData, fighter: string, kind: 'weapon' | 'gear', id: string) {
    const e = s.equip[fighter] ||= { gear: [] };
    if (kind === 'weapon') e.weapon = id;
    else { const slot: Slot = GEAR_BY_ID[id].slot; e.gear = e.gear.filter(g => GEAR_BY_ID[g]?.slot !== slot); if (!(s.equip[fighter].gear.includes(id))) e.gear.push(id); }
}
export function unequip(s: SaveData, fighter: string, id: string) { const e = s.equip[fighter]; if (e) e.gear = e.gear.filter(g => g !== id); }
