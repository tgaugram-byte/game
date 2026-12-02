import type { WeaponId } from './fighters';
/** Weapons: reach (m added to hand attacks), damage multiplier, speed multiplier (frame scaling), trail colour, price. */
export interface WeaponDef { id: WeaponId; name: string; reach: number; dmg: number; speed: number; length: number; twoHanded: boolean; price: number; desc: string; trail: string; heavy?: boolean }
export const WEAPONS: Record<WeaponId, WeaponDef> = {
    fists: { id: 'fists', name: 'Обмотки мастера', reach: 0, dmg: 0.85, speed: 1.2, length: 0, twoHanded: false, price: 0, desc: 'Самые быстрые удары и длинные комбо.', trail: '#fff0a0' },
    katana: { id: 'katana', name: 'Катана', reach: 0.75, dmg: 1.1, speed: 1, length: 1.0, twoHanded: false, price: 0, desc: 'Баланс скорости и урона.', trail: '#9ad8ff' },
    daggers: { id: 'daggers', name: 'Парные клинки', reach: 0.35, dmg: 0.9, speed: 1.3, length: 0.42, twoHanded: false, price: 600, desc: 'Очень быстрые удары двумя руками.', trail: '#d08aff' },
    spear: { id: 'spear', name: 'Копьё', reach: 1.25, dmg: 1.0, speed: 0.9, length: 1.9, twoHanded: true, price: 900, desc: 'Самая большая дальность.', trail: '#aaf0ff' },
    nunchaku: { id: 'nunchaku', name: 'Нунчаки', reach: 0.45, dmg: 0.95, speed: 1.2, length: 0.5, twoHanded: false, price: 700, desc: 'Быстрые вращающиеся удары.', trail: '#ffb06a' },
    axe: { id: 'axe', name: 'Боевой топор', reach: 0.7, dmg: 1.3, speed: 0.85, length: 0.95, twoHanded: true, price: 1200, desc: 'Тяжёлые удары, пробивает блок.', trail: '#ff6a5a', heavy: true },
    staff: { id: 'staff', name: 'Посох', reach: 1.05, dmg: 0.95, speed: 1.05, length: 1.7, twoHanded: true, price: 800, desc: 'Длинный и быстрый.', trail: '#e0a0ff' },
    scythe: { id: 'scythe', name: 'Коса', reach: 1.3, dmg: 1.25, speed: 0.8, length: 1.9, twoHanded: true, price: 1600, desc: 'Огромная дальность, медленная.', trail: '#9aff7a', heavy: true },
    hammer: { id: 'hammer', name: 'Боевой молот', reach: 0.8, dmg: 1.45, speed: 0.75, length: 1.2, twoHanded: true, price: 1800, desc: 'Сокрушает защиту, медленный.', trail: '#ffcf8a', heavy: true },
    greatsword: { id: 'greatsword', name: 'Двуручный меч', reach: 1.0, dmg: 1.3, speed: 0.85, length: 1.45, twoHanded: true, price: 2200, desc: 'Королевский клинок.', trail: '#ffe08a', heavy: true }
};
export const SHOP_WEAPONS: WeaponId[] = ['katana', 'daggers', 'spear', 'nunchaku', 'axe', 'staff', 'scythe', 'hammer', 'greatsword', 'fists'];

/** Visible equipment pieces. hp/def bonuses; each changes the silhouette. */
export type Slot = 'armor' | 'helmet' | 'mask' | 'gloves' | 'cape';
export interface GearDef { id: string; slot: Slot; name: string; price: number; hp: number; def: number; tier: number; desc: string }
export const GEAR: GearDef[] = [
    { id: 'armor_leather', slot: 'armor', name: 'Кожаный доспех', price: 400, hp: 60, def: 0.03, tier: 1, desc: 'Наплечники и нагрудник из кожи.' },
    { id: 'armor_lamellar', slot: 'armor', name: 'Ламеллярная броня', price: 1100, hp: 120, def: 0.07, tier: 2, desc: 'Стальные пластины на шнурах.' },
    { id: 'armor_shadow', slot: 'armor', name: 'Доспех Теней', price: 2600, hp: 200, def: 0.12, tier: 3, desc: 'Чёрная сталь с синими рунами.' },
    { id: 'helmet_kabuto', slot: 'helmet', name: 'Кабуто', price: 700, hp: 50, def: 0.03, tier: 2, desc: 'Шлем с рогами-кувагата.' },
    { id: 'helmet_hood', slot: 'helmet', name: 'Капюшон ассасина', price: 300, hp: 20, def: 0.01, tier: 1, desc: 'Скрывает лицо в тени.' },
    { id: 'mask_oni', slot: 'mask', name: 'Маска Они', price: 500, hp: 20, def: 0.02, tier: 1, desc: 'Демонический оскал.' },
    { id: 'mask_void', slot: 'mask', name: 'Маска Пустоты', price: 1200, hp: 40, def: 0.03, tier: 2, desc: 'Гладкая маска без лица.' },
    { id: 'gloves_iron', slot: 'gloves', name: 'Железные перчатки', price: 450, hp: 20, def: 0.02, tier: 1, desc: 'Урон рукой +8%.' },
    { id: 'cape_crimson', slot: 'cape', name: 'Алый плащ', price: 600, hp: 30, def: 0.01, tier: 1, desc: 'Плащ развевается в бою.' },
    { id: 'cape_royal', slot: 'cape', name: 'Королевский плащ', price: 1500, hp: 60, def: 0.03, tier: 2, desc: 'Золотая кайма.' }
];
export const GEAR_BY_ID = Object.fromEntries(GEAR.map(g => [g.id, g]));
