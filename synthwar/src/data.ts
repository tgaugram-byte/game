/** SYNTHWAR: heroes, weapons, enemy robots, allied minions and game modes (original content). */
export interface WeaponDef { id: string; name: string; dmg: number; rate: number; mag: number; reload: number; speed: number; spread: number; pellets?: number; splash?: number; kind: 'bolt' | 'rail' | 'rocket' | 'beam' | 'grenade' | 'flame'; color: string; price: number; desc: string; spin?: boolean; range: number }
export const WEAPONS: WeaponDef[] = [
    { id: 'blaster', name: 'Бластер Н-1', dmg: 16, rate: 6, mag: 30, reload: 1.2, speed: 60, spread: 0.02, kind: 'bolt', color: '#3ad0ff', price: 0, desc: 'Надёжный энергетический бластер.', range: 45 },
    { id: 'smg', name: 'Пульсар SMG', dmg: 10, rate: 14, mag: 45, reload: 1.4, speed: 70, spread: 0.06, kind: 'bolt', color: '#7affc0', price: 600, desc: 'Высокий темп, малый урон.', range: 38 },
    { id: 'shotgun', name: 'Дробитель', dmg: 11, rate: 1.4, mag: 8, reload: 1.8, speed: 55, spread: 0.16, pellets: 9, kind: 'bolt', color: '#ffb03a', price: 900, desc: '9 зарядов веером, смерть вблизи.', range: 20 },
    { id: 'plasma', name: 'Плазмомёт', dmg: 30, rate: 4, mag: 24, reload: 1.6, speed: 40, spread: 0.03, splash: 2, kind: 'bolt', color: '#c060ff', price: 1400, desc: 'Плазменные сгустки с малым радиусом взрыва.', range: 40 },
    { id: 'minigun', name: 'Вихрь-6', dmg: 8, rate: 22, mag: 160, reload: 2.6, speed: 80, spread: 0.07, kind: 'bolt', color: '#ffe060', price: 2000, desc: 'Раскручивается и превращает всё в металлолом.', spin: true, range: 42 },
    { id: 'rail', name: 'Рельсотрон', dmg: 140, rate: 0.8, mag: 5, reload: 2.2, speed: 0, spread: 0, kind: 'rail', color: '#5af0ff', price: 2400, desc: 'Мгновенный луч, пробивает насквозь.', range: 90 },
    { id: 'rocket', name: 'Гроза РПУ', dmg: 110, rate: 1, mag: 4, reload: 2.4, speed: 28, spread: 0, splash: 4.5, kind: 'rocket', color: '#ff6a3a', price: 2800, desc: 'Ракеты с большим радиусом взрыва.', range: 60 },
    { id: 'grenade', name: 'Гранатомёт ГЛ', dmg: 80, rate: 1.5, mag: 6, reload: 2, speed: 22, spread: 0.02, splash: 4, kind: 'grenade', color: '#9aff3a', price: 1800, desc: 'Отскакивающие гранаты.', range: 35 },
    { id: 'laser', name: 'Лазер «Игла»', dmg: 70, rate: 30, mag: 100, reload: 3, speed: 0, spread: 0, kind: 'beam', color: '#ff3a6a', price: 3200, desc: 'Непрерывный луч, урон в секунду.', range: 32 },
    { id: 'flamer', name: 'Термоплазменный огнемёт', dmg: 9, rate: 20, mag: 120, reload: 2.4, speed: 18, spread: 0.25, kind: 'flame', color: '#ff8a2a', price: 2200, desc: 'Сжигает толпы вблизи.', range: 12 }
];
export const W_BY = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
export interface HeroDef { id: string; name: string; role: string; hp: number; shield: number; speed: number; price: number; skins: string[]; desc: string; ability: string }
export const HEROES: HeroDef[] = [
    { id: 'vanguard', name: 'Авангард', role: 'Штурмовик', hp: 220, shield: 120, speed: 7, price: 0, skins: ['#3a8aff', '#3affc0', '#ffd040'], desc: 'Сбалансированный боец передовой.', ability: 'Энергощит: поглощает урон 5 с.' },
    { id: 'striker', name: 'Страйкер', role: 'Разведчик', hp: 160, shield: 100, speed: 9, price: 1500, skins: ['#ff3a8a', '#c060ff', '#ffffff'], desc: 'Самый быстрый, двойной рывок.', ability: 'Ускорение: +60% скорости и рывки без перезарядки 5 с.' },
    { id: 'bulwark', name: 'Бастион', role: 'Танк', hp: 360, shield: 180, speed: 5.6, price: 2500, skins: ['#ff8a2a', '#8a8a9a', '#3aff6a'], desc: 'Тяжёлая броня, медленный.', ability: 'Ударная волна: отбрасывает и оглушает врагов рядом.' },
    { id: 'specter', name: 'Призрак', role: 'Снайпер', hp: 180, shield: 90, speed: 7.5, price: 3500, skins: ['#5af0ff', '#ff3a3a', '#a0a0ff'], desc: 'Урон оружия +25%.', ability: 'Маскировка: враги теряют цель 4 с, следующий выстрел ×2.' }
];
export interface BotDef { id: string; name: string; hp: number; speed: number; dmg: number; range: number; rate: number; radius: number; score: number; kind: 'melee' | 'shoot' | 'fly' | 'kamikaze' | 'sniper' | 'boss'; color: string; proj?: string }
export const BOTS: Record<string, BotDef> = {
    spider: { id: 'spider', name: 'Паук', hp: 50, speed: 7, dmg: 12, range: 1.6, rate: 1.4, radius: 0.8, score: 10, kind: 'melee', color: '#ff4a3a' },
    trooper: { id: 'trooper', name: 'Пехотинец', hp: 90, speed: 4, dmg: 10, range: 22, rate: 1.6, radius: 0.7, score: 15, kind: 'shoot', color: '#ff6a2a' },
    drone: { id: 'drone', name: 'Дрон', hp: 45, speed: 8, dmg: 7, range: 18, rate: 2.5, radius: 0.7, score: 12, kind: 'fly', color: '#ff3a8a' },
    bomber: { id: 'bomber', name: 'Камикадзе', hp: 40, speed: 9, dmg: 70, range: 1.8, rate: 1, radius: 0.7, score: 12, kind: 'kamikaze', color: '#ffd030' },
    sniper: { id: 'sniper', name: 'Снайпер', hp: 80, speed: 3, dmg: 45, range: 45, rate: 0.35, radius: 0.7, score: 20, kind: 'sniper', color: '#ff2a5a' },
    tank: { id: 'tank', name: 'Танк', hp: 600, speed: 2.4, dmg: 50, range: 28, rate: 0.5, radius: 1.8, score: 60, kind: 'shoot', color: '#c03a2a', proj: 'shell' },
    overlord: { id: 'overlord', name: 'ОВЕРЛОРД', hp: 9000, speed: 2.2, dmg: 30, range: 40, rate: 3, radius: 4, score: 1000, kind: 'boss', color: '#ff2a2a' }
};
export interface MinionDef { id: string; name: string; cost: number; desc: string; key: string }
export const MINIONS: MinionDef[] = [
    { id: 'assault', name: 'Штурм-бот', cost: 40, desc: 'Бросается в атаку на ближайших врагов.', key: 'Z' },
    { id: 'guard', name: 'Страж', cost: 60, desc: 'Встаёт рядом и прикрывает огнём (турель).', key: 'X' },
    { id: 'medic', name: 'Медик-дрон', cost: 50, desc: 'Летает за тобой и восстанавливает здоровье.', key: 'C' }
];
export interface ModeDef { id: string; name: string; desc: string }
export const MODES: ModeDef[] = [
    { id: 'survive', name: 'ВЫЖИВАНИЕ', desc: 'Бесконечные волны роботов. Продержись как можно дольше.' },
    { id: 'defence', name: 'ОБОРОНА', desc: 'Защити реактор базы от 10 волн.' },
    { id: 'assault', name: 'ШТУРМ', desc: 'Уничтожь материнский корабль врага, не дав разрушить свой. Миньоны идут по линии.' },
    { id: 'dm', name: 'БОЙ НАСМЕРТЬ', desc: 'Каждый сам за себя против 5 бойцов. До 15 убийств.' },
    { id: 'tdm', name: 'КОМАНДНЫЙ БОЙ', desc: 'Команда 4 на 4. До 25 убийств.' }
];
