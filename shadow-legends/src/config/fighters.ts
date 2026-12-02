/**
 * Roster: 10 playable fighters + 5 bosses. Original characters (no third-party IP).
 * stats: hp, power (damage multiplier), speed (move/attack speed multiplier), defense (damage taken divisor).
 */
export type WeaponId = 'katana' | 'daggers' | 'spear' | 'nunchaku' | 'axe' | 'staff' | 'scythe' | 'hammer' | 'fists' | 'greatsword';
export type AbilityId = 'blue_shadow' | 'dark_blast' | 'phantom_dash' | 'fire_storm' | 'lightning_strike' | 'soul_breaker' | 'shadow_clone';
export type Look = {
    build: number;          // body width multiplier
    height: number;         // body height multiplier
    head: 'hood' | 'topknot' | 'strawhat' | 'mask' | 'spiky' | 'bald' | 'helmet' | 'horns' | 'crown' | 'cowl';
    cape?: boolean; scarf?: boolean; sash?: boolean; robe?: boolean; armor?: number; // armor 0..3 plate detail
    eye: string;            // glowing eye colour
    accent: string;         // energy/rim accent colour
};
export interface FighterDef {
    id: string; name: string; title: string; style: string; bio: string;
    weapon: WeaponId; ability: AbilityId; ability2?: AbilityId;
    hp: number; power: number; speed: number; defense: number; doubleJump?: boolean;
    look: Look; color: string; theme: number;   // music seed
    combos: string[];       // signature combos shown in move list
    unlock: 'start' | 'story' | 'coins'; price?: number;
    boss?: { phases: number; scale: number; arena: string; intro: string; quote: string; music: number };
    ai: { aggression: number; range: number; jumpy: number };
}
export const FIGHTERS: FighterDef[] = [
    { id: 'shadow', name: 'SHADOW', title: 'Пробуждённый', style: 'Сбалансированный мечник', weapon: 'katana', ability: 'blue_shadow', ability2: 'shadow_clone',
      bio: 'Воин без имени, вышедший из Врат Теней с синим огнём в глазах. Он помнит лишь одно: Король Теней не должен вернуться.',
      hp: 1000, power: 1, speed: 1, defense: 1, doubleJump: true, color: '#3ab4ff', theme: 1,
      look: { build: 1, height: 1, head: 'hood', scarf: true, sash: true, armor: 1, eye: '#5ad8ff', accent: '#3ab4ff' },
      combos: ['J J K', 'S+K → J → K', 'SHIFT → J → L', 'U (точно) → J → L', 'W → J/K → S+L'], unlock: 'start', ai: { aggression: 0.55, range: 1.6, jumpy: 0.2 } },
    { id: 'ronin', name: 'RONIN', title: 'Последний самурай', style: 'Мастер катаны, мощные выпады', weapon: 'katana', ability: 'soul_breaker',
      bio: 'Его клан пал за одну ночь. С тех пор он странствует, вызывая на поединок каждого, кто носит знак Теней.',
      hp: 1050, power: 1.1, speed: 0.95, defense: 1, color: '#e0a63a', theme: 2,
      look: { build: 1.05, height: 1.02, head: 'strawhat', sash: true, robe: true, armor: 1, eye: '#ffb03a', accent: '#ffcf6a' },
      combos: ['J J J', 'SHIFT → J → L', 'L (заряд) → I'], unlock: 'start', ai: { aggression: 0.5, range: 1.7, jumpy: 0.1 } },
    { id: 'phantom', name: 'PHANTOM', title: 'Убийца ордена', style: 'Быстрые парные кинжалы', weapon: 'daggers', ability: 'phantom_dash',
      bio: 'Тень среди теней. Наёмная убийца, которая так и не встретила цель, способную её увидеть.',
      hp: 880, power: 0.9, speed: 1.2, defense: 0.9, doubleJump: true, color: '#b46aff', theme: 3,
      look: { build: 0.85, height: 0.97, head: 'cowl', scarf: true, armor: 0, eye: '#d08aff', accent: '#b46aff' },
      combos: ['J J J K', 'W → J → J', 'SHIFT → J → J'], unlock: 'start', ai: { aggression: 0.75, range: 1.1, jumpy: 0.35 } },
    { id: 'blaze', name: 'BLAZE', title: 'Сын вулкана', style: 'Огненные удары, давление', weapon: 'nunchaku', ability: 'fire_storm',
      bio: 'Огонь в его крови пробудился вместе с Вратами. Он сжигает сомнения так же легко, как врагов.',
      hp: 950, power: 1.05, speed: 1.05, defense: 0.95, color: '#ff6a2a', theme: 4,
      look: { build: 1, height: 1, head: 'spiky', sash: true, armor: 0, eye: '#ff8a3a', accent: '#ff6a2a' },
      combos: ['J J K', 'K K', 'S+K → J → K'], unlock: 'story', ai: { aggression: 0.7, range: 1.3, jumpy: 0.25 } },
    { id: 'storm', name: 'STORM', title: 'Голос грома', style: 'Копьё и молнии, дальняя дистанция', weapon: 'spear', ability: 'lightning_strike',
      bio: 'Жрица горного святилища. Её копьё притягивает молнии, а приговор всегда звучит громом.',
      hp: 920, power: 1, speed: 1.05, defense: 0.95, doubleJump: true, color: '#7ad8ff', theme: 5,
      look: { build: 0.92, height: 1.03, head: 'topknot', cape: true, armor: 1, eye: '#aaf0ff', accent: '#7ad8ff' },
      combos: ['J J', 'SHIFT → J → L', 'W → K → S+L'], unlock: 'story', ai: { aggression: 0.45, range: 2.1, jumpy: 0.3 } },
    { id: 'reaper', name: 'REAPER', title: 'Жнец душ', style: 'Огромная коса, медленный и смертельный', weapon: 'scythe', ability: 'dark_blast',
      bio: 'Говорят, он собирает души павших у Врат. Говорят также, что одна душа у него — своя — ещё не собрана.',
      hp: 1100, power: 1.2, speed: 0.85, defense: 1.05, color: '#8aff6a', theme: 6,
      look: { build: 1.05, height: 1.08, head: 'hood', cape: true, robe: true, armor: 0, eye: '#9aff7a', accent: '#6aff4a' },
      combos: ['J J', 'L', 'S+K → L'], unlock: 'story', ai: { aggression: 0.4, range: 2.2, jumpy: 0.05 } },
    { id: 'void', name: 'VOID', title: 'Пустота', style: 'Посох и тёмная энергия', weapon: 'staff', ability: 'dark_blast', ability2: 'phantom_dash',
      bio: 'Учёный, заглянувший во Врата слишком глубоко. Теперь Врата смотрят его глазами.',
      hp: 900, power: 1.05, speed: 1, defense: 0.95, color: '#a03aff', theme: 7,
      look: { build: 0.9, height: 1.04, head: 'mask', robe: true, cape: true, armor: 0, eye: '#e05aff', accent: '#a03aff' },
      combos: ['J J J', 'S+K → J', 'SHIFT → L'], unlock: 'story', ai: { aggression: 0.45, range: 1.9, jumpy: 0.2 } },
    { id: 'monk', name: 'MONK', title: 'Железная ладонь', style: 'Рукопашный бой, длинные комбо', weapon: 'fists', ability: 'blue_shadow',
      bio: 'Тридцать лет медитации у водопада. Его кулаки быстрее мысли, а терпение — длиннее жизни.',
      hp: 980, power: 0.95, speed: 1.15, defense: 1, doubleJump: true, color: '#ffd84a', theme: 8,
      look: { build: 1, height: 0.98, head: 'bald', sash: true, robe: false, armor: 0, eye: '#fff07a', accent: '#ffd84a' },
      combos: ['J J J K', 'K K K', 'S+K → J → K', 'W → K → S+L'], unlock: 'coins', price: 1500, ai: { aggression: 0.65, range: 0.95, jumpy: 0.3 } },
    { id: 'titan', name: 'TITAN', title: 'Живая крепость', style: 'Молот, броня, сила', weapon: 'hammer', ability: 'dark_blast',
      bio: 'Кузнец, сковавший сам себя в броню. Он не отступает — отступают стены за его спиной.',
      hp: 1300, power: 1.25, speed: 0.8, defense: 1.2, color: '#c0c6d0', theme: 9,
      look: { build: 1.3, height: 1.08, head: 'helmet', armor: 3, eye: '#ffb03a', accent: '#ffcf8a' },
      combos: ['J J', 'L', 'SHIFT → L'], unlock: 'coins', price: 2500, ai: { aggression: 0.5, range: 1.6, jumpy: 0.02 } },
    { id: 'bloodknight', name: 'BLOOD KNIGHT', title: 'Алый обет', style: 'Топор и красная энергия, вампиризм', weapon: 'axe', ability: 'soul_breaker', ability2: 'fire_storm',
      bio: 'Рыцарь, давший клятву на крови. Каждая рана врага возвращает ему силы.',
      hp: 1050, power: 1.15, speed: 0.95, defense: 1.05, color: '#ff2a3a', theme: 10,
      look: { build: 1.1, height: 1.04, head: 'horns', cape: true, armor: 2, eye: '#ff3a3a', accent: '#ff2a3a' },
      combos: ['J J K', 'L', 'SHIFT → J → L'], unlock: 'coins', price: 3500, ai: { aggression: 0.65, range: 1.5, jumpy: 0.1 } },
    { id: 'eternal', name: 'ETERNAL KING', title: 'Король Теней', style: 'Двуручный меч, все стихии', weapon: 'greatsword', ability: 'soul_breaker', ability2: 'lightning_strike',
      bio: 'Тот, кто запечатал Врата тысячу лет назад — и тот, кто запечатан вместе с ними.',
      hp: 1200, power: 1.2, speed: 1, defense: 1.1, doubleJump: true, color: '#ffd04a', theme: 11,
      look: { build: 1.1, height: 1.06, head: 'crown', cape: true, armor: 3, eye: '#fff0a0', accent: '#ffd04a' },
      combos: ['J J J', 'SHIFT → J → L', 'L → I'], unlock: 'story', ai: { aggression: 0.6, range: 1.8, jumpy: 0.15 } }
];
export const BOSSES: FighterDef[] = [
    { id: 'b_iron', name: 'IRON SAMURAI', title: 'Страж Северного клана', style: 'Тяжёлая броня, сокрушительный меч', weapon: 'greatsword', ability: 'soul_breaker',
      bio: 'Доспех, в котором не осталось человека. Только клятва.', hp: 2400, power: 1.25, speed: 0.85, defense: 1.3, color: '#9aa4b0', theme: 21,
      look: { build: 1.3, height: 1.12, head: 'helmet', armor: 3, eye: '#ff6a2a', accent: '#ffb03a' }, combos: [], unlock: 'story',
      boss: { phases: 2, scale: 1.15, arena: 'frozen_peak', intro: 'Сталь не знает страха. Сталь не знает жалости.', quote: 'Ты сломаешь клинок о мою клятву.', music: 21 }, ai: { aggression: 0.5, range: 1.9, jumpy: 0.02 } },
    { id: 'b_demon', name: 'BLOOD DEMON', title: 'Пламя Алого клана', style: 'Огненные атаки, ярость', weapon: 'axe', ability: 'fire_storm', ability2: 'dark_blast',
      bio: 'Демон, вырвавшийся из трещины у Врат. Пьёт пламя и дышит пеплом.', hp: 2600, power: 1.3, speed: 1.05, defense: 1.1, color: '#ff3a1a', theme: 22,
      look: { build: 1.35, height: 1.15, head: 'horns', cape: false, armor: 2, eye: '#ffea3a', accent: '#ff3a1a' }, combos: [], unlock: 'story',
      boss: { phases: 2, scale: 1.2, arena: 'volcanic_arena', intro: 'Твоя кровь закипит раньше, чем ты поднимешь меч.', quote: 'Гори!', music: 22 }, ai: { aggression: 0.8, range: 1.5, jumpy: 0.15 } },
    { id: 'b_void', name: 'VOID MASTER', title: 'Глава клана Пустоты', style: 'Телепорт, тёмные взрывы, двойники', weapon: 'staff', ability: 'dark_blast', ability2: 'shadow_clone',
      bio: 'Он открыл Врата первым. Теперь он хочет, чтобы они не закрылись никогда.', hp: 2300, power: 1.2, speed: 1.1, defense: 1, color: '#a03aff', theme: 23,
      look: { build: 1, height: 1.1, head: 'mask', robe: true, cape: true, eye: '#ff3aff', accent: '#a03aff' }, combos: [], unlock: 'story',
      boss: { phases: 3, scale: 1.1, arena: 'demon_throne', intro: 'Пустота видит тебя насквозь.', quote: 'Растворись.', music: 23 }, ai: { aggression: 0.55, range: 2.0, jumpy: 0.25 } },
    { id: 'b_reaper', name: 'THE REAPER', title: 'Жнец у Врат', style: 'Гигантская коса, захват душ', weapon: 'scythe', ability: 'dark_blast', ability2: 'phantom_dash',
      bio: 'Великан в саване, чья коса длиннее моста, на котором ты стоишь.', hp: 2900, power: 1.35, speed: 0.85, defense: 1.15, color: '#6aff4a', theme: 24,
      look: { build: 1.25, height: 1.3, head: 'hood', cape: true, robe: true, eye: '#9aff7a', accent: '#6aff4a' }, combos: [], unlock: 'story',
      boss: { phases: 2, scale: 1.35, arena: 'ancient_bridge', intro: 'Каждый шаг по этому мосту — шаг ко мне.', quote: 'Твоя душа уже моя.', music: 24 }, ai: { aggression: 0.5, range: 2.5, jumpy: 0.02 } },
    { id: 'b_king', name: 'ETERNAL KING', title: 'Король Теней', style: 'Три фазы, все стихии', weapon: 'greatsword', ability: 'soul_breaker', ability2: 'lightning_strike',
      bio: 'Тысячу лет он ждал за Вратами. Он не злодей — он неизбежность.', hp: 3400, power: 1.35, speed: 1.05, defense: 1.2, doubleJump: true, color: '#ffd04a', theme: 25,
      look: { build: 1.2, height: 1.18, head: 'crown', cape: true, armor: 3, eye: '#fff0a0', accent: '#ffd04a' }, combos: [], unlock: 'story',
      boss: { phases: 3, scale: 1.2, arena: 'sky_palace', intro: 'Я — начало и конец этой войны. На колени.', quote: 'Тьма вечна.', music: 25 }, ai: { aggression: 0.65, range: 1.9, jumpy: 0.2 } }
];
export const ALL = [...FIGHTERS, ...BOSSES];
export const BY_ID: Record<string, FighterDef> = Object.fromEntries(ALL.map(f => [f.id, f]));
