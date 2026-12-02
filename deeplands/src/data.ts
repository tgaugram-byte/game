/** Tiles, items, recipes and creatures of DEEPLANDS (an original 2D sandbox survival game). */
export const T = { AIR: 0, DIRT: 1, GRASS: 2, STONE: 3, SAND: 4, SNOW: 5, ICE: 6, LOG: 7, LEAVES: 8, PLANKS: 9, COPPER: 10, IRON: 11, SILVER: 12, GOLD: 13, CRYSTAL: 14, ASH: 15, MAGMITE: 16, TORCH: 17, BENCH: 18, FURNACE: 19, ANVIL: 20, CHEST: 21, PLATFORM: 22, BRICK: 23, CACTUS: 24, WATER: 25, LAVA: 26, MUD: 27, GLASS: 28, CLAY: 29, HEART: 30, MUSHROOM: 31, PINE: 32, ALTAR: 33 } as const;
export interface TileDef { name: string; solid: boolean; hard: number; time: number; drop: string | null; light?: number; color: string; tool?: 'axe' | 'pick' | 'any' }
const td = (name: string, solid: boolean, hard: number, time: number, drop: string | null, color: string, extra: Partial<TileDef> = {}): TileDef => ({ name, solid, hard, time, drop, color, tool: 'pick', ...extra });
export const TILES: TileDef[] = [];
TILES[T.AIR] = td('Воздух', false, 0, 0, null, '#000');
TILES[T.DIRT] = td('Земля', true, 0, 0.35, 'dirt', '#8a5a34'); TILES[T.GRASS] = td('Трава', true, 0, 0.4, 'dirt', '#4aa83a');
TILES[T.STONE] = td('Камень', true, 1, 0.7, 'stone', '#7a7a80'); TILES[T.SAND] = td('Песок', true, 0, 0.3, 'sand', '#e0c878');
TILES[T.SNOW] = td('Снег', true, 0, 0.3, 'snow', '#eef4fa'); TILES[T.ICE] = td('Лёд', true, 1, 0.5, 'ice', '#9ad4f0');
TILES[T.LOG] = td('Ствол', false, 0, 0.6, 'wood', '#6a4424', { tool: 'axe' }); TILES[T.LEAVES] = td('Листва', false, 0, 0.1, null, '#3a8a2a', { tool: 'any' });
TILES[T.PINE] = td('Хвоя', false, 0, 0.1, null, '#2a5a3a', { tool: 'any' });
TILES[T.PLANKS] = td('Доски', true, 0, 0.45, 'wood', '#b07a44', { tool: 'any' });
TILES[T.COPPER] = td('Медная руда', true, 1, 0.9, 'copper_ore', '#d07a3a'); TILES[T.IRON] = td('Железная руда', true, 2, 1.1, 'iron_ore', '#c8a890');
TILES[T.SILVER] = td('Серебряная руда', true, 3, 1.3, 'silver_ore', '#d8dce8'); TILES[T.GOLD] = td('Золотая руда', true, 3, 1.4, 'gold_ore', '#f0c840');
TILES[T.CRYSTAL] = td('Кристаллическая руда', true, 4, 1.6, 'crystal_ore', '#6ae0f0', { light: 0.35 }); TILES[T.ASH] = td('Пепельный камень', true, 1, 0.6, 'ash', '#4a3a3a');
TILES[T.MAGMITE] = td('Магмит', true, 5, 2.0, 'magmite_ore', '#ff5a2a', { light: 0.5 });
TILES[T.TORCH] = td('Факел', false, 0, 0.05, 'torch', '#ffb040', { light: 1, tool: 'any' }); TILES[T.BENCH] = td('Верстак', false, 0, 0.3, 'bench', '#a06a3a', { tool: 'any' });
TILES[T.FURNACE] = td('Печь', false, 0, 0.5, 'furnace', '#6a6a70', { light: 0.6, tool: 'any' }); TILES[T.ANVIL] = td('Наковальня', false, 0, 0.5, 'anvil', '#4a4a52', { tool: 'any' });
TILES[T.CHEST] = td('Сундук', false, 0, 0.4, null, '#8a5a2a', { tool: 'any' }); TILES[T.PLATFORM] = td('Платформа', false, 0, 0.15, 'platform', '#b07a44', { tool: 'any' });
TILES[T.BRICK] = td('Каменный кирпич', true, 1, 0.8, 'brick', '#8a8a90'); TILES[T.CACTUS] = td('Кактус', false, 0, 0.3, 'cactus', '#4a9a4a', { tool: 'axe' });
TILES[T.WATER] = td('Вода', false, 99, 0, null, '#2a6ad0'); TILES[T.LAVA] = td('Лава', false, 99, 0, null, '#ff6a1a', { light: 0.9 });
TILES[T.MUD] = td('Грязь', true, 0, 0.35, 'mud', '#5a4030'); TILES[T.GLASS] = td('Стекло', true, 0, 0.2, 'glass', '#c8f0ff', { tool: 'any' });
TILES[T.CLAY] = td('Глина', true, 0, 0.4, 'clay', '#b06a4a'); TILES[T.HEART] = td('Сердце-камень', false, 2, 1.0, 'heart_stone', '#ff3a5a', { light: 0.5 });
TILES[T.MUSHROOM] = td('Гриб', false, 0, 0.05, 'mushroom', '#e0d0b0', { tool: 'any' }); TILES[T.ALTAR] = td('Алтарь', false, 99, 0, null, '#6a2a8a', { light: 0.4 });
export const W_ = { NONE: 0, DIRT: 1, STONE: 2, PLANK: 3, ASH: 4, BRICK: 5 } as const;
export const WALL_COLORS = ['', '#4a3420', '#3a3a40', '#5a3e24', '#2a2020', '#44444a'];

export type Kind = 'block' | 'wall' | 'pick' | 'axe' | 'sword' | 'bow' | 'ammo' | 'potion' | 'mat' | 'heart' | 'summon';
export interface ItemDef { name: string; kind: Kind; tile?: number; wall?: number; power?: number; dmg?: number; speed?: number; heal?: number; stack: number; color: string; desc?: string }
const I = (name: string, kind: Kind, color: string, o: Partial<ItemDef> = {}): ItemDef => ({ name, kind, color, stack: kind === 'block' || kind === 'mat' || kind === 'ammo' || kind === 'wall' ? 999 : kind === 'potion' || kind === 'heart' || kind === 'summon' ? 30 : 1, ...o });
export const ITEMS: Record<string, ItemDef> = {
    dirt: I('Земля', 'block', '#8a5a34', { tile: T.DIRT }), stone: I('Камень', 'block', '#7a7a80', { tile: T.STONE }), sand: I('Песок', 'block', '#e0c878', { tile: T.SAND }), snow: I('Снег', 'block', '#eef4fa', { tile: T.SNOW }),
    ice: I('Лёд', 'block', '#9ad4f0', { tile: T.ICE }), wood: I('Дерево', 'block', '#b07a44', { tile: T.PLANKS }), ash: I('Пепельный камень', 'block', '#4a3a3a', { tile: T.ASH }), mud: I('Грязь', 'block', '#5a4030', { tile: T.MUD }),
    clay: I('Глина', 'block', '#b06a4a', { tile: T.CLAY }), brick: I('Каменный кирпич', 'block', '#8a8a90', { tile: T.BRICK }), glass: I('Стекло', 'block', '#c8f0ff', { tile: T.GLASS }), cactus: I('Кактус', 'block', '#4a9a4a', { tile: T.CACTUS }),
    torch: I('Факел', 'block', '#ffb040', { tile: T.TORCH }), platform: I('Платформа', 'block', '#b07a44', { tile: T.PLATFORM }), bench: I('Верстак', 'block', '#a06a3a', { tile: T.BENCH, stack: 99 }),
    furnace: I('Печь', 'block', '#6a6a70', { tile: T.FURNACE, stack: 99 }), anvil: I('Наковальня', 'block', '#4a4a52', { tile: T.ANVIL, stack: 99 }), chest: I('Сундук', 'block', '#8a5a2a', { tile: T.CHEST, stack: 99 }),
    mushroom: I('Гриб', 'mat', '#e0d0b0'), gel: I('Слизь', 'mat', '#5ab0ff'), copper_ore: I('Медная руда', 'mat', '#d07a3a'), iron_ore: I('Железная руда', 'mat', '#c8a890'), silver_ore: I('Серебряная руда', 'mat', '#d8dce8'),
    gold_ore: I('Золотая руда', 'mat', '#f0c840'), crystal_ore: I('Кристаллическая руда', 'mat', '#6ae0f0'), magmite_ore: I('Магмитовая руда', 'mat', '#ff5a2a'),
    copper_bar: I('Медный слиток', 'mat', '#e08a4a'), iron_bar: I('Железный слиток', 'mat', '#c8c0b8'), silver_bar: I('Серебряный слиток', 'mat', '#e8ecf4'), gold_bar: I('Золотой слиток', 'mat', '#ffd84a'),
    crystal_bar: I('Кристальный слиток', 'mat', '#7af0ff'), magmite_bar: I('Магмитовый слиток', 'mat', '#ff6a3a'), bottle: I('Бутылка', 'mat', '#c8f0ff'), core: I('Ядро Колосса', 'mat', '#c060ff'),
    wall_dirt: I('Земляная стена', 'wall', '#4a3420', { wall: W_.DIRT }), wall_stone: I('Каменная стена', 'wall', '#3a3a40', { wall: W_.STONE }), wall_wood: I('Деревянная стена', 'wall', '#5a3e24', { wall: W_.PLANK }),
    pick_wood: I('Деревянная кирка', 'pick', '#b07a44', { power: 1, speed: 1, dmg: 3 }), pick_copper: I('Медная кирка', 'pick', '#e08a4a', { power: 2, speed: 1.3, dmg: 5 }), pick_iron: I('Железная кирка', 'pick', '#c8c0b8', { power: 3, speed: 1.6, dmg: 7 }),
    pick_gold: I('Золотая кирка', 'pick', '#ffd84a', { power: 4, speed: 2.0, dmg: 9 }), pick_crystal: I('Кристальная кирка', 'pick', '#7af0ff', { power: 5, speed: 2.6, dmg: 12 }),
    axe_wood: I('Деревянный топор', 'axe', '#b07a44', { speed: 1, dmg: 4 }), axe_copper: I('Медный топор', 'axe', '#e08a4a', { speed: 1.5, dmg: 6 }), axe_iron: I('Железный топор', 'axe', '#c8c0b8', { speed: 2, dmg: 9 }),
    sword_wood: I('Деревянный меч', 'sword', '#b07a44', { dmg: 7, speed: 1 }), sword_copper: I('Медный меч', 'sword', '#e08a4a', { dmg: 11, speed: 1.05 }), sword_iron: I('Железный меч', 'sword', '#c8c0b8', { dmg: 15, speed: 1.1 }),
    sword_silver: I('Серебряный меч', 'sword', '#e8ecf4', { dmg: 19, speed: 1.15 }), sword_gold: I('Золотой меч', 'sword', '#ffd84a', { dmg: 24, speed: 1.2 }), sword_crystal: I('Кристальный клинок', 'sword', '#7af0ff', { dmg: 32, speed: 1.3 }),
    sword_magmite: I('Магмитовый клинок', 'sword', '#ff6a3a', { dmg: 44, speed: 1.3 }), sword_colossus: I('Молот Колосса', 'sword', '#c060ff', { dmg: 70, speed: 1.1, desc: 'Трофей победителя Колосса.' }),
    bow_wood: I('Деревянный лук', 'bow', '#b07a44', { dmg: 8, speed: 1 }), bow_gold: I('Золотой лук', 'bow', '#ffd84a', { dmg: 16, speed: 1.4 }), arrow: I('Стрела', 'ammo', '#c8c0b8', { dmg: 4 }),
    potion: I('Лечебное зелье', 'potion', '#ff3a5a', { heal: 80 }), heart_stone: I('Сердце-камень', 'heart', '#ff3a5a', { desc: '+20 к максимальному здоровью (до 400).' }),
    idol: I('Идол Колосса', 'summon', '#c060ff', { desc: 'Используй ночью, чтобы призвать Колосса Глубин.' })
};
export type Station = 'hand' | 'bench' | 'furnace' | 'anvil';
export interface Recipe { out: string; n: number; need: [string, number][]; at: Station }
const R = (out: string, n: number, at: Station, ...need: [string, number][]): Recipe => ({ out, n, need, at });
export const RECIPES: Recipe[] = [
    R('bench', 1, 'hand', ['wood', 10]), R('torch', 3, 'hand', ['wood', 1], ['gel', 1]), R('platform', 2, 'hand', ['wood', 1]), R('wall_wood', 4, 'hand', ['wood', 1]),
    R('pick_wood', 1, 'bench', ['wood', 12]), R('axe_wood', 1, 'bench', ['wood', 9]), R('sword_wood', 1, 'bench', ['wood', 8]), R('bow_wood', 1, 'bench', ['wood', 10]), R('arrow', 15, 'bench', ['wood', 1], ['stone', 1]),
    R('furnace', 1, 'bench', ['stone', 20], ['wood', 4], ['torch', 3]), R('wall_stone', 4, 'bench', ['stone', 1]), R('wall_dirt', 4, 'bench', ['dirt', 1]), R('brick', 1, 'bench', ['stone', 2]), R('chest', 1, 'bench', ['wood', 8], ['iron_bar', 1]),
    R('copper_bar', 1, 'furnace', ['copper_ore', 3]), R('iron_bar', 1, 'furnace', ['iron_ore', 3]), R('silver_bar', 1, 'furnace', ['silver_ore', 4]), R('gold_bar', 1, 'furnace', ['gold_ore', 4]),
    R('crystal_bar', 1, 'furnace', ['crystal_ore', 4]), R('magmite_bar', 1, 'furnace', ['magmite_ore', 4]), R('glass', 1, 'furnace', ['sand', 2]), R('bottle', 2, 'furnace', ['glass', 1]),
    R('potion', 1, 'bench', ['bottle', 1], ['gel', 2], ['mushroom', 1]),
    R('pick_copper', 1, 'bench', ['copper_bar', 10], ['wood', 3]), R('axe_copper', 1, 'bench', ['copper_bar', 8], ['wood', 3]), R('sword_copper', 1, 'bench', ['copper_bar', 8]),
    R('anvil', 1, 'bench', ['iron_bar', 5]),
    R('pick_iron', 1, 'anvil', ['iron_bar', 12], ['wood', 3]), R('axe_iron', 1, 'anvil', ['iron_bar', 9], ['wood', 3]), R('sword_iron', 1, 'anvil', ['iron_bar', 10]), R('sword_silver', 1, 'anvil', ['silver_bar', 10]),
    R('sword_gold', 1, 'anvil', ['gold_bar', 10]), R('pick_gold', 1, 'anvil', ['gold_bar', 12], ['wood', 3]), R('bow_gold', 1, 'anvil', ['gold_bar', 8]),
    R('pick_crystal', 1, 'anvil', ['crystal_bar', 14]), R('sword_crystal', 1, 'anvil', ['crystal_bar', 12]), R('sword_magmite', 1, 'anvil', ['magmite_bar', 14], ['crystal_bar', 4]),
    R('idol', 1, 'anvil', ['crystal_bar', 8], ['gold_bar', 5], ['gel', 10])
];
export interface MobDef { name: string; hp: number; dmg: number; w: number; h: number; speed: number; ai: 'hop' | 'walk' | 'fly' | 'imp' | 'boss'; color: string; def: number }
export const MOBS: Record<string, MobDef> = {
    slime: { name: 'Слизень', hp: 25, dmg: 8, w: 1.6, h: 1.1, speed: 1, ai: 'hop', color: '#4aa0ff', def: 0 },
    zombie: { name: 'Зомби', hp: 50, dmg: 14, w: 1.2, h: 2.7, speed: 2.4, ai: 'walk', color: '#5a8a5a', def: 2 },
    bat: { name: 'Летучая мышь', hp: 22, dmg: 11, w: 1.2, h: 0.8, speed: 5, ai: 'fly', color: '#5a4a6a', def: 0 },
    skeleton: { name: 'Скелет', hp: 80, dmg: 20, w: 1.2, h: 2.7, speed: 3, ai: 'walk', color: '#d8d4c4', def: 6 },
    imp: { name: 'Огненный бес', hp: 70, dmg: 24, w: 1.4, h: 1.8, speed: 3, ai: 'imp', color: '#c03a2a', def: 8 },
    colossus: { name: 'Колосс Глубин', hp: 4200, dmg: 35, w: 5, h: 5, speed: 7, ai: 'boss', color: '#8a7aa0', def: 10 }
};
