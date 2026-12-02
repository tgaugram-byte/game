/**
 * Static game data: items, buildings, recipes and the technology tree.
 * Everything else in the game reads these tables; nothing is hard-coded in systems.
 */

export type ItemCat = 'resource' | 'intermediate' | 'science' | 'logistics' | 'production' | 'power' | 'combat';
export interface ItemDef { id: string; name: string; cat: ItemCat; stack: number; value: number; color: string; desc: string; fuel?: number /* MJ */ }

const I = (id: string, name: string, cat: ItemCat, color: string, value: number, desc: string, stack = 100, fuel?: number): ItemDef => ({ id, name, cat, color, value, desc, stack, fuel });

export const ITEMS: ItemDef[] = [
    // raw resources
    I('wood', 'Дерево', 'resource', '#9a6a3a', 1, 'Добывается из деревьев. Топливо и материал для простых построек.', 100, 2),
    I('stone', 'Камень', 'resource', '#a8a29a', 1, 'Добывается из скал и каменных залежей. Из него делают кирпич и печи.', 50),
    I('coal', 'Уголь', 'resource', '#2b2b2f', 2, 'Основное топливо: печи, буры, электростанции.', 50, 4),
    I('iron-ore', 'Железная руда', 'resource', '#7d8fa3', 2, 'Плавится в печи в железные пластины.', 50),
    I('copper-ore', 'Медная руда', 'resource', '#c9773d', 2, 'Плавится в печи в медные пластины.', 50),
    I('uranium-ore', 'Урановая руда', 'resource', '#58d14a', 10, 'Редкая радиоактивная руда из глубинных месторождений.', 50),
    I('crude-oil', 'Бочка нефти', 'resource', '#3a2f3f', 6, 'Сырая нефть из нефтекачалки. Перерабатывается на НПЗ.', 20),
    I('water', 'Бочка воды', 'resource', '#3fa3e6', 1, 'Вода из прибрежного насоса. Нужна паровым двигателям и химии.', 20),
    // intermediates
    I('iron-plate', 'Железная пластина', 'intermediate', '#c4ccd6', 3, 'Базовый материал большинства рецептов.'),
    I('copper-plate', 'Медная пластина', 'intermediate', '#e0915a', 3, 'Для проводов и электроники.'),
    I('steel', 'Сталь', 'intermediate', '#8fa0b3', 15, 'Прочный сплав для серьёзных построек.'),
    I('brick', 'Кирпич', 'intermediate', '#b5583e', 2, 'Обожжённый камень для стен и электростанций.'),
    I('gear', 'Шестерёнка', 'intermediate', '#b0b8c4', 7, 'Механическая деталь машин.'),
    I('cable', 'Медный провод', 'intermediate', '#e8a060', 2, 'Проводка для схем.', 200),
    I('circuit', 'Электронная схема', 'intermediate', '#3fbf5a', 12, 'Электронный компонент первого уровня.', 200),
    I('adv-circuit', 'Продвинутая схема', 'intermediate', '#d94a3a', 40, 'Схема с пластиковой подложкой.', 200),
    I('plastic', 'Пластик', 'intermediate', '#e8e8ee', 8, 'Из газа и угля на химзаводе.'),
    I('petroleum', 'Баллон газа', 'intermediate', '#9b5cd6', 6, 'Нефтяной газ с НПЗ.', 50),
    I('sulfur', 'Сера', 'intermediate', '#e8d53a', 6, 'Химическое сырьё для аккумуляторов.'),
    I('battery', 'Аккумуляторная ячейка', 'intermediate', '#5a7fd6', 25, 'Хранит энергию. Для накопителей и лазеров.', 200),
    I('engine', 'Двигатель', 'intermediate', '#7a6a58', 40, 'Механизм для продвинутых машин.', 50),
    I('uranium-cell', 'Урановый твэл', 'intermediate', '#7cff5a', 200, 'Топливо атомного реактора.', 50, 4000),
    // science
    I('sci-red', 'Пакет автоматизации', 'science', '#e0413a', 10, 'Красный научный пакет.', 200),
    I('sci-green', 'Логистический пакет', 'science', '#43c94b', 25, 'Зелёный научный пакет.', 200),
    I('sci-mil', 'Военный пакет', 'science', '#5a5f6b', 40, 'Чёрный научный пакет.', 200),
    I('sci-blue', 'Химический пакет', 'science', '#3a8fe0', 80, 'Синий научный пакет.', 200),
    // combat & equipment
    I('ammo', 'Магазин патронов', 'combat', '#d6b03a', 4, '10 выстрелов. Для турелей и личного оружия.', 200),
    I('ammo-ap', 'Бронебойный магазин', 'combat', '#d64a3a', 12, 'Урон выше на 70%.', 200),
    I('armor', 'Тяжёлая броня', 'combat', '#6a7a8a', 120, 'Снижает получаемый урон на 40%. Надевается автоматически.', 1),
    I('rocket', 'Ракета', 'combat', '#d64a2a', 30, 'Самонаводящаяся ракета для ракетной установки. Урон по площади.', 100),
    I('drone', 'Боевой дрон', 'combat', '#4ad0e0', 60, 'Клавиша G: выпустить дрона-защитника на 3 минуты.', 20),
    // buildings (items placed into the world)
    I('belt', 'Конвейер', 'logistics', '#e3b23c', 3, 'Перевозит предметы. Принимает их сзади и с боков.'),
    I('underground', 'Подземный конвейер', 'logistics', '#e3b23c', 15, 'Пара вход/выход, до 5 клеток под землёй.', 50),
    I('splitter', 'Разветвитель', 'logistics', '#e3b23c', 30, 'Делит поток на две линии поровну и объединяет две линии.', 50),
    I('inserter', 'Манипулятор', 'logistics', '#e3c43c', 15, 'Переносит предметы из клетки сзади в клетку спереди.', 50),
    I('pole', 'Электрический столб', 'power', '#8a6a4a', 4, 'Передаёт энергию (провод до 7 клеток) и питает здания рядом.', 50),
    I('chest', 'Склад', 'logistics', '#9a7a4a', 8, 'Хранит до 32 стопок предметов.', 50),
    I('tank', 'Резервуар', 'logistics', '#6a8aa0', 40, 'Хранит только бочки воды, нефти и баллоны газа (до 50 стопок).', 20),
    I('burner-miner', 'Твёрдотопливный бур', 'production', '#8a7a6a', 15, 'Добывает руду под собой, топится углём. Без электричества.', 50),
    I('miner', 'Электрический бур', 'production', '#6a8a6a', 40, 'Быстро добывает руду под собой (2×2).', 50),
    I('furnace', 'Каменная печь', 'production', '#a07050', 5, 'Плавит руду в пластины, топится углём.', 50),
    I('e-furnace', 'Электропечь', 'production', '#5a6a8a', 120, 'Плавит быстрее и без топлива.', 50),
    I('assembler', 'Сборочный автомат', 'production', '#7a8a9a', 50, 'Собирает предметы по выбранному рецепту.', 50),
    I('chem-plant', 'Химический завод', 'production', '#5aa07a', 90, 'Пластик, сера, аккумуляторы.', 20),
    I('refinery', 'Нефтеперерабатывающий завод', 'production', '#8a6a9a', 150, 'Перерабатывает нефть в газ.', 20),
    I('pumpjack', 'Нефтекачалка', 'production', '#6a5a7a', 60, 'Ставится на нефтяное месторождение.', 20),
    I('offshore-pump', 'Прибрежный насос', 'production', '#4a8ac0', 20, 'Ставится рядом с водой и наполняет бочки.', 20),
    I('lab', 'Лаборатория', 'production', '#5ab0d0', 60, 'Изучает технологии, потребляя научные пакеты.', 20),
    I('generator', 'Угольная электростанция', 'power', '#7a5a4a', 60, 'Сжигает уголь или дерево: 900 кВт.', 20),
    I('steam-engine', 'Паровой двигатель', 'power', '#8a8a6a', 100, 'Уголь + вода: 1,8 МВт.', 20),
    I('solar', 'Солнечная панель', 'power', '#3a5aa0', 80, 'До 60 кВт днём, ночью не работает.', 50),
    I('wind-turbine', 'Ветрогенератор', 'power', '#d8dce2', 90, 'До 150 кВт, мощность зависит от ветра. Работает и ночью.', 20),
    I('accumulator', 'Аккумулятор', 'power', '#5a6aa0', 60, 'Запасает 5 МДж излишков и отдаёт ночью.', 50),
    I('reactor', 'Атомный реактор', 'power', '#3ac04a', 2000, '10 МВт на урановых твэлах.', 5),
    I('turret', 'Пулемётная турель', 'combat', '#7a7a5a', 40, 'Стреляет магазинами патронов. Дальность 18.', 50),
    I('laser-turret', 'Лазерная турель', 'combat', '#a04a5a', 150, 'Стреляет электричеством. Дальность 24.', 50),
    I('rocket-turret', 'Ракетная установка', 'combat', '#8a5a3a', 200, 'Дальность 28, самонаводящиеся ракеты с уроном по площади.', 20),
    I('flamethrower', 'Огнемётная турель', 'combat', '#c0602a', 120, 'Дальность 11, жжёт всех в конусе. Топливо: баллоны газа.', 20),
    I('shield-gen', 'Генератор щита', 'combat', '#4ad0e0', 300, 'Энергетический купол радиусом 10: поглощает урон по зданиям.', 10),
    I('wall', 'Каменная стена', 'combat', '#9a9a9a', 5, 'Задерживает врагов.', 100),
    I('repair-station', 'Ремонтная станция', 'combat', '#5aa05a', 100, 'Её дроны чинят здания в радиусе 12.', 20),
    I('radar', 'Радар', 'logistics', '#6a9aa0', 60, 'Постепенно разведывает территорию вокруг.', 20),
    I('lamp', 'Фонарь', 'power', '#f0e0a0', 6, 'Освещает территорию ночью.', 50)
];
export const ITEM: Record<string, ItemDef> = Object.fromEntries(ITEMS.map(i => [i.id, i]));

// ---------------------------------------------------------------- buildings
export type BKind = 'belt' | 'underground' | 'splitter' | 'inserter' | 'pole' | 'chest' | 'tank' | 'miner' | 'furnace' | 'assembler'
    | 'pumpjack' | 'offshore' | 'lab' | 'generator' | 'solar' | 'accumulator' | 'reactor' | 'turret' | 'wall' | 'wind' | 'shield' | 'repair' | 'radar' | 'lamp';
export interface BuildingDef {
    id: string; kind: BKind; w: number; h: number; hp: number;
    power: number;          // kW drawn when working (0 = no electricity)
    speed: number;          // crafting / mining speed multiplier (or belt tiles per second)
    category?: string;      // recipe category for crafters
    burner?: boolean;       // uses solid fuel instead of electricity
    rotatable: boolean; light?: number;
}
const B = (id: string, kind: BKind, w: number, h: number, hp: number, power: number, speed: number, extra: Partial<BuildingDef> = {}): BuildingDef =>
    ({ id, kind, w, h, hp, power, speed, rotatable: false, ...extra });
export const BUILDINGS: BuildingDef[] = [
    B('belt', 'belt', 1, 1, 60, 0, 1.875, { rotatable: true }),
    B('underground', 'underground', 1, 1, 80, 0, 1.875, { rotatable: true }),
    B('splitter', 'splitter', 2, 1, 120, 0, 1.875, { rotatable: true }),
    B('inserter', 'inserter', 1, 1, 60, 13, 1.2, { rotatable: true }),
    B('pole', 'pole', 1, 1, 60, 0, 0),
    B('chest', 'chest', 1, 1, 150, 0, 0),
    B('tank', 'tank', 3, 3, 400, 0, 0),
    B('burner-miner', 'miner', 2, 2, 150, 0, 0.25, { burner: true, rotatable: true }),
    B('miner', 'miner', 2, 2, 250, 90, 0.5, { rotatable: true }),
    B('furnace', 'furnace', 2, 2, 200, 0, 1, { category: 'smelt', burner: true, light: 2 }),
    B('e-furnace', 'furnace', 2, 2, 350, 180, 2, { category: 'smelt', light: 2 }),
    B('assembler', 'assembler', 3, 3, 300, 75, 0.75, { category: 'craft' }),
    B('chem-plant', 'assembler', 3, 3, 300, 210, 1, { category: 'chem', light: 2 }),
    B('refinery', 'assembler', 3, 3, 350, 420, 1, { category: 'oil', light: 2 }),
    B('pumpjack', 'pumpjack', 3, 3, 200, 90, 1, { rotatable: true }),
    B('offshore-pump', 'offshore', 1, 2, 150, 30, 1, { rotatable: true }),
    B('lab', 'lab', 3, 3, 150, 60, 1, { light: 2 }),
    B('generator', 'generator', 3, 3, 300, 0, 900, { burner: true, light: 2 }),
    B('steam-engine', 'generator', 3, 3, 400, 0, 1800, { burner: true }),
    B('solar', 'solar', 3, 3, 200, 0, 60),
    B('wind-turbine', 'wind', 2, 2, 250, 0, 150),
    B('accumulator', 'accumulator', 2, 2, 150, 0, 300),
    B('reactor', 'reactor', 4, 4, 800, 0, 10000, { light: 5 }),
    B('turret', 'turret', 2, 2, 400, 0, 0),
    B('laser-turret', 'turret', 2, 2, 600, 800, 0),
    B('rocket-turret', 'turret', 2, 2, 550, 0, 0),
    B('flamethrower', 'turret', 2, 2, 500, 0, 0),
    B('shield-gen', 'shield', 2, 2, 350, 400, 0, { light: 4 }),
    B('wall', 'wall', 1, 1, 350, 0, 0),
    B('repair-station', 'repair', 2, 2, 250, 100, 0, { light: 2 }),
    B('radar', 'radar', 3, 3, 250, 300, 0),
    B('lamp', 'lamp', 1, 1, 60, 5, 0, { light: 6 })
];
export const BUILDING: Record<string, BuildingDef> = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));

// ---------------------------------------------------------------- recipes
export type RecipeCat = 'craft' | 'smelt' | 'chem' | 'oil';
export interface Recipe { id: string; cat: RecipeCat; time: number; in: [string, number][]; out: [string, number][]; hand: boolean; locked?: boolean }
const R = (out: string, n: number, time: number, inp: [string, number][], cat: RecipeCat = 'craft', locked = false, extraOut: [string, number][] = []): Recipe =>
    ({ id: out, cat, time, in: inp, out: [[out, n], ...extraOut], hand: cat === 'craft', locked });
export const RECIPES: Recipe[] = [
    // smelting (furnaces pick the recipe from what is put in)
    R('iron-plate', 1, 3.2, [['iron-ore', 1]], 'smelt'),
    R('copper-plate', 1, 3.2, [['copper-ore', 1]], 'smelt'),
    R('brick', 1, 3.2, [['stone', 2]], 'smelt'),
    R('steel', 1, 16, [['iron-plate', 5]], 'smelt', true),
    // intermediates
    R('gear', 1, 0.5, [['iron-plate', 2]]),
    R('cable', 2, 0.5, [['copper-plate', 1]]),
    R('circuit', 1, 0.5, [['iron-plate', 1], ['cable', 3]]),
    R('adv-circuit', 1, 6, [['circuit', 2], ['plastic', 2], ['cable', 4]], 'craft', true),
    R('engine', 1, 10, [['steel', 1], ['gear', 1], ['iron-plate', 2]], 'craft', true),
    R('uranium-cell', 1, 10, [['uranium-ore', 10], ['iron-plate', 10]], 'craft', true),
    // oil & chemistry
    R('petroleum', 3, 5, [['crude-oil', 5]], 'oil', true, [['sulfur', 1]]),
    R('plastic', 2, 1, [['petroleum', 2], ['coal', 1]], 'chem', true),
    R('sulfur', 2, 1, [['petroleum', 3], ['water', 3]], 'chem', true),
    R('battery', 1, 4, [['iron-plate', 1], ['copper-plate', 1], ['sulfur', 1]], 'chem', true),
    // science
    R('sci-red', 1, 5, [['copper-plate', 1], ['gear', 1]]),
    R('sci-green', 1, 6, [['inserter', 1], ['belt', 1]], 'craft', true),
    R('sci-mil', 2, 10, [['ammo-ap', 1], ['wall', 2]], 'craft', true),
    R('sci-blue', 2, 24, [['adv-circuit', 3], ['engine', 2], ['sulfur', 1]], 'craft', true),
    // combat
    R('ammo', 1, 1, [['iron-plate', 4]]),
    R('ammo-ap', 1, 3, [['ammo', 1], ['steel', 1], ['copper-plate', 5]], 'craft', true),
    R('armor', 1, 15, [['steel', 30], ['iron-plate', 20]], 'craft', true),
    R('drone', 1, 8, [['circuit', 5], ['steel', 2], ['battery', 2]], 'craft', true),
    R('turret', 1, 8, [['gear', 10], ['copper-plate', 10], ['iron-plate', 20]], 'craft', true),
    R('laser-turret', 1, 20, [['steel', 20], ['circuit', 20], ['battery', 12]], 'craft', true),
    R('rocket', 1, 4, [['steel', 1], ['sulfur', 2], ['circuit', 1]], 'craft', true),
    R('rocket-turret', 1, 12, [['steel', 15], ['circuit', 10], ['gear', 10]], 'craft', true),
    R('flamethrower', 1, 10, [['steel', 10], ['gear', 10], ['iron-plate', 20]], 'craft', true),
    R('shield-gen', 1, 15, [['steel', 20], ['adv-circuit', 10], ['battery', 10]], 'craft', true),
    R('wall', 1, 0.5, [['brick', 5]], 'craft', true),
    R('repair-station', 1, 10, [['steel', 10], ['circuit', 10], ['gear', 10]], 'craft', true),
    // logistics
    R('belt', 2, 0.5, [['gear', 1], ['iron-plate', 1]]),
    R('underground', 2, 1, [['iron-plate', 10], ['belt', 5]], 'craft', true),
    R('splitter', 1, 1, [['circuit', 5], ['iron-plate', 5], ['belt', 4]], 'craft', true),
    R('inserter', 1, 0.5, [['circuit', 1], ['gear', 1], ['iron-plate', 1]]),
    R('chest', 1, 0.5, [['iron-plate', 8]]),
    R('tank', 1, 3, [['iron-plate', 20], ['steel', 5]], 'craft', true),
    R('radar', 1, 0.5, [['circuit', 5], ['gear', 5], ['iron-plate', 10]], 'craft', true),
    // production
    R('burner-miner', 1, 2, [['gear', 3], ['furnace', 1], ['iron-plate', 3]]),
    R('miner', 1, 2, [['circuit', 3], ['gear', 5], ['iron-plate', 10]]),
    R('furnace', 1, 0.5, [['stone', 5]]),
    R('e-furnace', 1, 5, [['steel', 10], ['adv-circuit', 5], ['brick', 10]], 'craft', true),
    R('assembler', 1, 0.5, [['circuit', 3], ['gear', 5], ['iron-plate', 9]], 'craft', true),
    R('chem-plant', 1, 5, [['steel', 5], ['gear', 5], ['circuit', 5]], 'craft', true),
    R('refinery', 1, 8, [['steel', 15], ['gear', 10], ['circuit', 10], ['brick', 10]], 'craft', true),
    R('pumpjack', 1, 5, [['steel', 5], ['gear', 10], ['circuit', 5]], 'craft', true),
    R('offshore-pump', 1, 0.5, [['circuit', 2], ['gear', 1], ['iron-plate', 3]], 'craft', true),
    R('lab', 1, 2, [['circuit', 10], ['gear', 10], ['belt', 4]]),
    // power
    R('pole', 2, 0.5, [['wood', 1], ['cable', 2]]),
    R('generator', 1, 2, [['iron-plate', 10], ['gear', 5], ['stone', 10]]),
    R('steam-engine', 1, 3, [['gear', 8], ['iron-plate', 10], ['steel', 5]], 'craft', true),
    R('solar', 1, 10, [['steel', 5], ['circuit', 15], ['copper-plate', 5]], 'craft', true),
    R('wind-turbine', 1, 8, [['steel', 8], ['gear', 10], ['circuit', 5]], 'craft', true),
    R('accumulator', 1, 10, [['iron-plate', 2], ['battery', 5]], 'craft', true),
    R('reactor', 1, 8, [['steel', 200], ['adv-circuit', 100], ['brick', 200]], 'craft', true),
    R('lamp', 1, 0.5, [['circuit', 1], ['cable', 3], ['iron-plate', 1]], 'craft', true)
];
export const RECIPE: Record<string, Recipe> = Object.fromEntries(RECIPES.map(r => [r.id, r]));
/** Furnace recipe chosen by its input item. */
export const SMELT_BY_INPUT: Record<string, Recipe> = Object.fromEntries(RECIPES.filter(r => r.cat === 'smelt').map(r => [r.in[0][0], r]));

// ---------------------------------------------------------------- technology tree
export type TechCat = 'Автоматизация' | 'Электричество' | 'Логистика' | 'Металлургия' | 'Химия' | 'Робототехника' | 'Военные технологии' | 'Ядерная энергетика';
export interface Tech { id: string; name: string; cat: TechCat; cost: Partial<Record<'sci-red' | 'sci-green' | 'sci-mil' | 'sci-blue', number>>; time: number; req: string[]; unlocks: string[]; effect?: { mining?: number; speed?: number; damage?: number; craft?: number }; desc: string }
const T = (id: string, name: string, cat: TechCat, cost: Tech['cost'], req: string[], unlocks: string[], desc: string, effect?: Tech['effect'], time = 10): Tech => ({ id, name, cat, cost, req, unlocks, desc, effect, time });
export const TECHS: Tech[] = [
    T('automation', 'Автоматизация', 'Автоматизация', { 'sci-red': 10 }, [], ['assembler'], 'Сборочные автоматы.'),
    T('tools', 'Улучшенные инструменты', 'Автоматизация', { 'sci-red': 30 }, [], [], 'Ручная добыча на 60% быстрее.', { mining: 0.6 }),
    T('logistics', 'Логистика', 'Логистика', { 'sci-red': 20 }, ['automation'], ['underground', 'splitter'], 'Подземные конвейеры и разветвители.'),
    T('logsci', 'Логистические пакеты', 'Логистика', { 'sci-red': 50 }, ['automation'], ['sci-green'], 'Рецепт зелёного научного пакета.'),
    T('defense', 'Оборона', 'Военные технологии', { 'sci-red': 10 }, [], ['turret'], 'Пулемётные турели.'),
    T('walls', 'Каменные стены', 'Военные технологии', { 'sci-red': 10 }, [], ['wall'], 'Стены из кирпича.'),
    T('lamps', 'Освещение', 'Электричество', { 'sci-red': 10 }, [], ['lamp'], 'Фонари для ночи.'),
    T('steam', 'Паровая энергетика', 'Электричество', { 'sci-red': 30 }, ['automation'], ['offshore-pump', 'steam-engine', 'tank'], 'Насосы, резервуары и паровые двигатели.'),
    T('steel', 'Сталелитейное производство', 'Металлургия', { 'sci-red': 50 }, [], ['steel'], 'Выплавка стали.'),
    T('scouting', 'Разведка', 'Логистика', { 'sci-red': 40, 'sci-green': 20 }, ['logsci'], ['radar'], 'Радары для разведки территории.'),
    T('military2', 'Военное дело 2', 'Военные технологии', { 'sci-red': 50, 'sci-green': 50 }, ['defense', 'logsci', 'steel'], ['ammo-ap', 'sci-mil', 'armor'], 'Бронебойные патроны, броня, военный пакет.', { damage: 0.2 }),
    T('solar', 'Солнечная энергия', 'Электричество', { 'sci-red': 100, 'sci-green': 100 }, ['steel', 'logsci'], ['solar', 'wind-turbine'], 'Солнечные панели и ветрогенераторы.'),
    T('oil', 'Нефтедобыча', 'Химия', { 'sci-red': 100, 'sci-green': 100 }, ['steam', 'steel', 'logsci'], ['pumpjack', 'refinery', 'petroleum'], 'Нефтекачалки и НПЗ.'),
    T('plastics', 'Пластмассы', 'Химия', { 'sci-red': 100, 'sci-green': 100 }, ['oil'], ['chem-plant', 'plastic', 'sulfur'], 'Химзаводы, пластик и сера.'),
    T('electronics', 'Продвинутая электроника', 'Автоматизация', { 'sci-red': 120, 'sci-green': 120 }, ['plastics'], ['adv-circuit', 'engine'], 'Продвинутые схемы и двигатели.'),
    T('batteries', 'Аккумуляторы', 'Электричество', { 'sci-red': 120, 'sci-green': 120 }, ['plastics'], ['battery', 'accumulator'], 'Ячейки и накопители энергии.'),
    T('chemsci', 'Химические пакеты', 'Химия', { 'sci-red': 150, 'sci-green': 150 }, ['electronics', 'batteries'], ['sci-blue'], 'Синий научный пакет.'),
    T('laser', 'Лазерные турели', 'Военные технологии', { 'sci-red': 150, 'sci-green': 150, 'sci-mil': 100 }, ['military2', 'batteries'], ['laser-turret'], 'Турели на электричестве.', { damage: 0.2 }),
    T('efurnace', 'Электрометаллургия', 'Металлургия', { 'sci-red': 100, 'sci-green': 100, 'sci-blue': 100 }, ['chemsci'], ['e-furnace'], 'Электропечи.'),
    T('flamers', 'Огнемёты', 'Военные технологии', { 'sci-red': 80, 'sci-green': 80 }, ['military2', 'oil'], ['flamethrower'], 'Огнемётные турели на нефтяном газе.'),
    T('rockets', 'Ракетное оружие', 'Военные технологии', { 'sci-red': 120, 'sci-green': 120, 'sci-mil': 120 }, ['military2', 'plastics'], ['rocket', 'rocket-turret'], 'Ракетные установки и самонаводящиеся ракеты.', { damage: 0.1 }),
    T('shields', 'Энергетические щиты', 'Военные технологии', { 'sci-red': 150, 'sci-green': 150, 'sci-blue': 150 }, ['batteries', 'chemsci'], ['shield-gen'], 'Купола, которые поглощают урон по зданиям.'),
    T('robotics', 'Робототехника', 'Робототехника', { 'sci-red': 150, 'sci-green': 150, 'sci-blue': 150 }, ['chemsci'], ['repair-station', 'drone'], 'Ремонтные станции и боевые дроны.'),
    T('exo', 'Экзоскелет', 'Робототехника', { 'sci-red': 100, 'sci-green': 100, 'sci-blue': 100 }, ['robotics'], [], 'Скорость персонажа +40%, ручной крафт +50%.', { speed: 0.4, craft: 0.5 }),
    T('nuclear', 'Ядерная энергетика', 'Ядерная энергетика', { 'sci-red': 300, 'sci-green': 300, 'sci-blue': 300 }, ['chemsci', 'steam'], ['uranium-cell', 'reactor'], 'Урановые твэлы и реактор на 10 МВт.')
];
export const TECH: Record<string, Tech> = Object.fromEntries(TECHS.map(t => [t.id, t]));
export const SCIENCE = ['sci-red', 'sci-green', 'sci-mil', 'sci-blue'] as const;

// ---------------------------------------------------------------- terrain
export const TILE = 32, CHUNK = 16;
export const enum Ground { Grass, Desert, Forest, Rock, Swamp, Volcanic, Snow, Water, DeepWater, Lava }
export const GROUND_NAMES = ['Зелёные равнины', 'Пустыня', 'Лес', 'Каменистая местность', 'Болото', 'Вулканическая зона', 'Снега', 'Вода', 'Глубокая вода', 'Лава'];
/** ore codes stored per tile: 0 none, then these items */
export const ORES = ['', 'iron-ore', 'copper-ore', 'coal', 'stone', 'uranium-ore', 'crude-oil'];
export const DECOR = { none: 0, tree: 1, rock: 2, deadTree: 3, snowTree: 4, cactus: 5 } as const;
