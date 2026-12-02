/**
 * Data-driven description of the house (docs/LEVEL_DESIGN.md).
 * Units: metres. X west->east, Z north->south (front facade at max Z), Y up.
 * Everything visual and physical in the architecture is generated from this file.
 */

export type LevelId = 'B' | 'G' | 'F';
export type MaterialId =
    | 'parquet' | 'planks' | 'planks_dark' | 'carpet_red' | 'tiles_floor' | 'tiles_wall_green' | 'tiles_vestibule'
    | 'wallpaper_ochre' | 'wallpaper_green' | 'wallpaper_faded' | 'plaster_nicotine' | 'plaster_white' | 'plaster_raw'
    | 'concrete' | 'bricks_ext' | 'bricks_raw' | 'wood_trim' | 'wood_dark' | 'fabric_padded' | 'roof' | 'ground';

export type Surface = 'wood' | 'wood_creaky' | 'carpet' | 'tile' | 'concrete' | 'water';
export type Acoustic = 'soft' | 'hard' | 'tile' | 'corridor' | 'basement' | 'cistern' | 'dead' | 'closet';

export interface Rect { x0: number; z0: number; x1: number; z1: number; }

export interface Room extends Rect {
    id: string;
    name: string;
    level: LevelId;
    floor: MaterialId;
    wall: MaterialId;
    ceiling: MaterialId;
    surface: Surface;
    acoustic: Acoustic;
    /** Lamp: null = no working light in this room (flashlight only). */
    lamp: { color: [number, number, number]; intensity: number; height?: number; offset?: [number, number]; on?: string } | null;
}

/** 'h' = wall line at constant z (runs along X); 'v' = wall line at constant x (runs along Z). */
export type WallAxis = 'h' | 'v';
export type OpeningKind = 'door' | 'double' | 'arch' | 'front' | 'window' | 'low_door' | 'secret';

export interface Opening {
    id: string;
    level: LevelId;
    axis: WallAxis;
    /** Constant coordinate of the wall line (z for 'h', x for 'v'). */
    at: number;
    /** Centre along the wall (x for 'h', z for 'v'). */
    c: number;
    w: number;
    h: number;
    /** Bottom of the opening above the floor (windows). */
    sill?: number;
    kind: OpeningKind;
    rooms: [string, string | 'outside'];
    /** Initial state for the door system (stage 6). */
    locked?: boolean;
}

export interface Stair {
    id: string;
    /** Footprint of the flight. The flight rises from `fromZ` (low end) towards `toZ` (high end). */
    x0: number; x1: number; fromZ: number; toZ: number;
    yLow: number; yHigh: number;
    steps: number;
    /** Sides that get balusters + handrail. */
    railWest: boolean;
}

export interface LevelInfo { id: LevelId; y: number; wallHeight: number; footprint: Rect; }

export const WALL_EXT = 0.4;
export const WALL_INT = 0.16;
export const SLAB = 0.25;

export const LEVELS: Record<LevelId, LevelInfo> = {
    B: { id: 'B', y: -2.5, wallHeight: 2.25, footprint: { x0: 3, z0: 0, x1: 15, z1: 12 } },
    G: { id: 'G', y: 0, wallHeight: 2.8, footprint: { x0: 0, z0: 0, x1: 18, z1: 13 } },
    F: { id: 'F', y: 3.05, wallHeight: 2.6, footprint: { x0: 0, z0: 0, x1: 18, z1: 13 } }
};

const warm: [number, number, number] = [1.0, 0.71, 0.42];
const bulb: [number, number, number] = [1.0, 0.8, 0.58];
const cold: [number, number, number] = [0.85, 0.95, 0.85];

export const ROOMS: Room[] = [
    // ---------- Ground floor ----------
    { id: 'G1', name: 'Тамбур', level: 'G', x0: 7, z0: 11, x1: 10.5, z1: 13, floor: 'tiles_vestibule', wall: 'plaster_nicotine', ceiling: 'plaster_nicotine', surface: 'tile', acoustic: 'hard', lamp: null },
    { id: 'G2', name: 'Главный холл', level: 'G', x0: 7, z0: 0, x1: 10.5, z1: 11, floor: 'parquet', wall: 'wallpaper_ochre', ceiling: 'plaster_nicotine', surface: 'wood', acoustic: 'hard', lamp: { color: warm, intensity: 0.6, offset: [7.95, 7.2] } },
    { id: 'G3', name: 'Кухня', level: 'G', x0: 0, z0: 0, x1: 7, z1: 5, floor: 'tiles_floor', wall: 'plaster_white', ceiling: 'plaster_nicotine', surface: 'tile', acoustic: 'hard', lamp: { color: bulb, intensity: 0.8 } },
    { id: 'G4', name: 'Кладовая', level: 'G', x0: 0, z0: 5, x1: 2.5, z1: 8, floor: 'planks_dark', wall: 'plaster_raw', ceiling: 'plaster_raw', surface: 'wood_creaky', acoustic: 'closet', lamp: null },
    { id: 'G5', name: 'Ванная', level: 'G', x0: 2.5, z0: 5, x1: 7, z1: 8, floor: 'tiles_floor', wall: 'tiles_wall_green', ceiling: 'plaster_white', surface: 'tile', acoustic: 'tile', lamp: null },
    { id: 'G6', name: 'Кабинет', level: 'G', x0: 0, z0: 8, x1: 7, z1: 13, floor: 'parquet', wall: 'wood_dark', ceiling: 'plaster_nicotine', surface: 'wood', acoustic: 'soft', lamp: null },
    { id: 'G7', name: 'Столовая', level: 'G', x0: 10.5, z0: 0, x1: 18, z1: 5, floor: 'parquet', wall: 'wallpaper_ochre', ceiling: 'plaster_nicotine', surface: 'wood', acoustic: 'hard', lamp: null },
    { id: 'G8', name: 'Гостиная', level: 'G', x0: 10.5, z0: 5, x1: 18, z1: 13, floor: 'parquet', wall: 'wallpaper_ochre', ceiling: 'plaster_nicotine', surface: 'wood', acoustic: 'soft', lamp: { color: warm, intensity: 1.1, offset: [17.35, 12.35], height: 0 } },
    // ---------- First floor ----------
    { id: 'F1', name: 'Верхний холл', level: 'F', x0: 7, z0: 0, x1: 10.5, z1: 9, floor: 'carpet_red', wall: 'wallpaper_faded', ceiling: 'plaster_nicotine', surface: 'carpet', acoustic: 'hard', lamp: null },
    { id: 'F2', name: 'Детская', level: 'F', x0: 0, z0: 0, x1: 7, z1: 5, floor: 'planks', wall: 'wallpaper_faded', ceiling: 'plaster_white', surface: 'wood', acoustic: 'soft', lamp: null },
    { id: 'F3', name: 'Спальня хозяина', level: 'F', x0: 10.5, z0: 0, x1: 18, z1: 6, floor: 'carpet_red', wall: 'wallpaper_green', ceiling: 'plaster_nicotine', surface: 'carpet', acoustic: 'soft', lamp: { color: warm, intensity: 0.55, on: 'nightstand_master' } },
    { id: 'F4', name: 'Санузел хозяина', level: 'F', x0: 14, z0: 6, x1: 18, z1: 9, floor: 'tiles_floor', wall: 'tiles_wall_green', ceiling: 'plaster_white', surface: 'tile', acoustic: 'tile', lamp: null },
    { id: 'F5', name: 'Бельевой шкаф', level: 'F', x0: 5, z0: 5, x1: 7, z1: 9, floor: 'planks_dark', wall: 'plaster_raw', ceiling: 'plaster_raw', surface: 'wood_creaky', acoustic: 'closet', lamp: null },
    { id: 'F6', name: 'Второй коридор', level: 'F', x0: 0, z0: 9, x1: 18, z1: 10.5, floor: 'planks', wall: 'wallpaper_green', ceiling: 'plaster_nicotine', surface: 'wood_creaky', acoustic: 'corridor', lamp: { color: bulb, intensity: 0.7, offset: [5.0, 9.75] } },
    { id: 'F7', name: 'Архив', level: 'F', x0: 0, z0: 5, x1: 5, z1: 9, floor: 'planks_dark', wall: 'plaster_white', ceiling: 'plaster_white', surface: 'wood', acoustic: 'hard', lamp: null },
    { id: 'F8', name: 'Верхняя ванная', level: 'F', x0: 10.5, z0: 6, x1: 14, z1: 9, floor: 'tiles_floor', wall: 'tiles_wall_green', ceiling: 'plaster_white', surface: 'tile', acoustic: 'tile', lamp: null },
    { id: 'F9', name: 'Чулан', level: 'F', x0: 0, z0: 10.5, x1: 7, z1: 13, floor: 'planks_dark', wall: 'plaster_raw', ceiling: 'plaster_raw', surface: 'wood_creaky', acoustic: 'closet', lamp: null },
    { id: 'F10', name: 'Комната жильца', level: 'F', x0: 7, z0: 10.5, x1: 11, z1: 13, floor: 'planks', wall: 'wallpaper_faded', ceiling: 'plaster_white', surface: 'wood', acoustic: 'soft', lamp: { color: warm, intensity: 0.5, on: 'nightstand_tenant' } },
    { id: 'F11', name: 'Гостевая', level: 'F', x0: 11, z0: 10.5, x1: 18, z1: 13, floor: 'planks', wall: 'wallpaper_faded', ceiling: 'plaster_white', surface: 'wood', acoustic: 'soft', lamp: null },
    // ---------- Basement (revised layout, see DEVELOPMENT_LOG stage 3) ----------
    { id: 'B1', name: 'Лестничная площадка', level: 'B', x0: 8.5, z0: 4, x1: 11, z1: 12, floor: 'concrete', wall: 'plaster_raw', ceiling: 'plaster_raw', surface: 'concrete', acoustic: 'basement', lamp: { color: bulb, intensity: 0.7, offset: [9.0, 10.8] } },
    { id: 'B2', name: 'Коридор с трубами', level: 'B', x0: 7, z0: 0, x1: 8.5, z1: 12, floor: 'concrete', wall: 'bricks_raw', ceiling: 'plaster_raw', surface: 'concrete', acoustic: 'corridor', lamp: null },
    { id: 'B3', name: 'Погреб', level: 'B', x0: 3, z0: 0, x1: 7, z1: 6, floor: 'concrete', wall: 'bricks_raw', ceiling: 'plaster_raw', surface: 'concrete', acoustic: 'basement', lamp: null },
    { id: 'B4', name: 'Щитовая', level: 'B', x0: 8.5, z0: 0, x1: 11, z1: 4, floor: 'concrete', wall: 'plaster_raw', ceiling: 'plaster_raw', surface: 'concrete', acoustic: 'basement', lamp: { color: cold, intensity: 0.35 } },
    { id: 'B5', name: 'Котельная', level: 'B', x0: 11, z0: 0, x1: 15, z1: 5, floor: 'concrete', wall: 'bricks_raw', ceiling: 'plaster_raw', surface: 'concrete', acoustic: 'basement', lamp: null },
    { id: 'B6', name: 'Цистерна', level: 'B', x0: 11, z0: 5, x1: 15, z1: 12, floor: 'concrete', wall: 'bricks_raw', ceiling: 'plaster_raw', surface: 'water', acoustic: 'cistern', lamp: null },
    { id: 'B7', name: 'Записывающая комната', level: 'B', x0: 3, z0: 6, x1: 7, z1: 12, floor: 'concrete', wall: 'fabric_padded', ceiling: 'fabric_padded', surface: 'concrete', acoustic: 'dead', lamp: { color: [1.0, 0.12, 0.08], intensity: 0.7, offset: [5.0, 10.6] } }
];

const D = 0.9, DH = 2.1;
export const OPENINGS: Opening[] = [
    // Ground
    { id: 'door_front', level: 'G', axis: 'h', at: 13, c: 8.75, w: 1.0, h: 2.25, kind: 'front', rooms: ['G1', 'outside'], locked: true },
    { id: 'door_vestibule', level: 'G', axis: 'h', at: 11, c: 8.75, w: 1.2, h: 2.3, kind: 'arch', rooms: ['G1', 'G2'] },
    { id: 'door_kitchen', level: 'G', axis: 'v', at: 7, c: 2, w: D, h: DH, kind: 'door', rooms: ['G2', 'G3'] },
    { id: 'door_pantry', level: 'G', axis: 'h', at: 5, c: 1.2, w: 0.8, h: 2.0, kind: 'door', rooms: ['G3', 'G4'] },
    { id: 'door_bath_g', level: 'G', axis: 'v', at: 7, c: 6.5, w: 0.8, h: DH, kind: 'door', rooms: ['G2', 'G5'] },
    { id: 'door_study', level: 'G', axis: 'v', at: 7, c: 9.8, w: D, h: DH, kind: 'door', rooms: ['G2', 'G6'], locked: true },
    { id: 'door_dining', level: 'G', axis: 'v', at: 10.5, c: 2, w: D, h: DH, kind: 'door', rooms: ['G2', 'G7'] },
    { id: 'door_living', level: 'G', axis: 'v', at: 10.5, c: 10.0, w: 1.5, h: 2.2, kind: 'double', rooms: ['G2', 'G8'] },
    { id: 'door_dining_living', level: 'G', axis: 'h', at: 5, c: 14.25, w: 1.5, h: 2.2, kind: 'double', rooms: ['G7', 'G8'] },
    { id: 'door_basement', level: 'G', axis: 'v', at: 9.5, c: 4.45, w: 0.8, h: 2.0, kind: 'low_door', rooms: ['G2', 'B1'], locked: true },
    { id: 'win_kitchen', level: 'G', axis: 'h', at: 0, c: 3.5, w: 1.4, h: 1.5, sill: 0.95, kind: 'window', rooms: ['G3', 'outside'] },
    { id: 'win_dining', level: 'G', axis: 'h', at: 0, c: 14.25, w: 1.6, h: 1.6, sill: 0.85, kind: 'window', rooms: ['G7', 'outside'] },
    { id: 'win_living_e', level: 'G', axis: 'v', at: 18, c: 8.5, w: 1.6, h: 1.7, sill: 0.75, kind: 'window', rooms: ['G8', 'outside'] },
    { id: 'win_living_s', level: 'G', axis: 'h', at: 13, c: 14.25, w: 1.8, h: 1.7, sill: 0.75, kind: 'window', rooms: ['G8', 'outside'] },
    { id: 'win_study_s', level: 'G', axis: 'h', at: 13, c: 3.5, w: 1.4, h: 1.6, sill: 0.85, kind: 'window', rooms: ['G6', 'outside'] },
    { id: 'win_study_w', level: 'G', axis: 'v', at: 0, c: 10.5, w: 1.2, h: 1.6, sill: 0.85, kind: 'window', rooms: ['G6', 'outside'] },
    { id: 'win_pantry', level: 'G', axis: 'v', at: 0, c: 6.5, w: 0.5, h: 0.5, sill: 1.6, kind: 'window', rooms: ['G4', 'outside'] },
    // First floor
    { id: 'door_nursery', level: 'F', axis: 'v', at: 7, c: 2.5, w: D, h: DH, kind: 'door', rooms: ['F1', 'F2'], locked: true },
    { id: 'door_master', level: 'F', axis: 'v', at: 10.5, c: 2, w: D, h: DH, kind: 'door', rooms: ['F1', 'F3'] },
    { id: 'door_master_wc', level: 'F', axis: 'h', at: 6, c: 16, w: 0.8, h: DH, kind: 'door', rooms: ['F3', 'F4'] },
    { id: 'door_linen', level: 'F', axis: 'v', at: 7, c: 6, w: 0.7, h: 2.0, kind: 'door', rooms: ['F1', 'F5'] },
    { id: 'arch_hall_corridor', level: 'F', axis: 'h', at: 9, c: 8.25, w: 2.5, h: 2.3, kind: 'arch', rooms: ['F1', 'F6'] },
    { id: 'door_archive', level: 'F', axis: 'h', at: 9, c: 1.5, w: D, h: DH, kind: 'door', rooms: ['F6', 'F7'], locked: true },
    { id: 'door_bath_f', level: 'F', axis: 'h', at: 9, c: 12, w: 0.8, h: DH, kind: 'door', rooms: ['F6', 'F8'] },
    { id: 'door_boxroom', level: 'F', axis: 'h', at: 10.5, c: 3, w: 0.8, h: DH, kind: 'door', rooms: ['F6', 'F9'] },
    { id: 'door_tenant', level: 'F', axis: 'h', at: 10.5, c: 9, w: D, h: DH, kind: 'door', rooms: ['F6', 'F10'], locked: true },
    { id: 'door_guest', level: 'F', axis: 'h', at: 10.5, c: 15, w: D, h: DH, kind: 'door', rooms: ['F6', 'F11'] },
    // Loose back panel of the tenant's wardrobe (tutorial escape route, docs/LEVEL_DESIGN.md section 7).
    { id: 'passage_wardrobe', level: 'F', axis: 'v', at: 7, c: 12.25, w: 0.7, h: 1.8, kind: 'secret', rooms: ['F9', 'F10'], locked: true },
    { id: 'win_nursery_n', level: 'F', axis: 'h', at: 0, c: 3.5, w: 1.3, h: 1.4, sill: 0.8, kind: 'window', rooms: ['F2', 'outside'] },
    { id: 'win_nursery_w', level: 'F', axis: 'v', at: 0, c: 2.5, w: 1.1, h: 1.4, sill: 0.8, kind: 'window', rooms: ['F2', 'outside'] },
    { id: 'win_hall_f', level: 'F', axis: 'h', at: 0, c: 8.75, w: 1.2, h: 1.5, sill: 0.8, kind: 'window', rooms: ['F1', 'outside'] },
    { id: 'win_master_n', level: 'F', axis: 'h', at: 0, c: 14.25, w: 1.6, h: 1.5, sill: 0.8, kind: 'window', rooms: ['F3', 'outside'] },
    { id: 'win_master_e', level: 'F', axis: 'v', at: 18, c: 3, w: 1.2, h: 1.5, sill: 0.8, kind: 'window', rooms: ['F3', 'outside'] },
    { id: 'win_corridor_e', level: 'F', axis: 'v', at: 18, c: 9.75, w: 0.8, h: 1.5, sill: 0.8, kind: 'window', rooms: ['F6', 'outside'] },
    { id: 'win_tenant', level: 'F', axis: 'h', at: 13, c: 9, w: 1.2, h: 1.4, sill: 0.85, kind: 'window', rooms: ['F10', 'outside'] },
    { id: 'win_guest', level: 'F', axis: 'h', at: 13, c: 14.5, w: 1.3, h: 1.4, sill: 0.85, kind: 'window', rooms: ['F11', 'outside'] },
    { id: 'win_boxroom', level: 'F', axis: 'v', at: 0, c: 11.75, w: 0.6, h: 0.8, sill: 1.2, kind: 'window', rooms: ['F9', 'outside'] },
    { id: 'win_archive', level: 'F', axis: 'v', at: 0, c: 7, w: 0.6, h: 0.9, sill: 1.3, kind: 'window', rooms: ['F7', 'outside'] },
    // Basement
    { id: 'door_cellar', level: 'B', axis: 'v', at: 7, c: 3, w: 0.8, h: 1.95, kind: 'door', rooms: ['B2', 'B3'] },
    { id: 'door_fuse', level: 'B', axis: 'v', at: 8.5, c: 2, w: 0.8, h: 1.95, kind: 'door', rooms: ['B2', 'B4'] },
    { id: 'arch_landing', level: 'B', axis: 'v', at: 8.5, c: 10.5, w: 2.0, h: 2.05, kind: 'arch', rooms: ['B1', 'B2'] },
    { id: 'door_boiler', level: 'B', axis: 'v', at: 11, c: 2.5, w: 0.8, h: 1.95, kind: 'door', rooms: ['B4', 'B5'] },
    { id: 'door_cistern', level: 'B', axis: 'v', at: 11, c: 10.5, w: 0.8, h: 1.95, kind: 'door', rooms: ['B1', 'B6'] },
    // B2 <-> B7: hidden behind a shelf that slides away when the pipe melody is played.
    { id: 'secret_b7', level: 'B', axis: 'v', at: 7, c: 9, w: 0.9, h: 1.95, kind: 'secret', rooms: ['B7', 'B2'], locked: true }
];

export const STAIRS: Stair[] = [
    { id: 'stair_main', x0: 9.5, x1: 10.5, fromZ: 9.0, toZ: 4.0, yLow: 0, yHigh: 3.05, steps: 17, railWest: true },
    { id: 'stair_basement', x0: 9.5, x1: 10.5, fromZ: 9.0, toZ: 4.9, yLow: -2.5, yHigh: 0, steps: 14, railWest: false }
];

/** Holes cut out of floor slabs (stairwells). */
export const FLOOR_HOLES: { level: LevelId; rect: Rect }[] = [
    { level: 'F', rect: { x0: 9.5, z0: 4.0, x1: 10.5, z1: 9.0 } },
    { level: 'G', rect: { x0: 9.5, z0: 4.9, x1: 10.5, z1: 9.0 } }
];

/** Holes in ceilings that are not stairwells (attic hatch in the linen closet). */
export const CEILING_HOLES: { level: LevelId; rect: Rect }[] = [{ level: 'F', rect: { x0: 5.55, z0: 5.6, x1: 6.65, z1: 6.7 } }];
export const HATCH = { x: 6.1, z: 6.15, below: { x: 6.0, z: 7.9 }, above: { x: 6.1, z: 7.6 } };

/** Extra partition walls that do not follow room boundaries. `top` = optional sloped top following a stair. */
export interface Partition { id: string; level: LevelId; axis: WallAxis; at: number; from: number; to: number; thickness: number; underStair?: string; }
export const PARTITIONS: Partition[] = [
    // Closed space under the main staircase (contains the basement stair).
    { id: 'understair_w', level: 'G', axis: 'v', at: 9.5, from: 4.0, to: 9.0, thickness: 0.1, underStair: 'stair_main' },
    { id: 'understair_n', level: 'G', axis: 'h', at: 4.0, from: 9.5, to: 10.5, thickness: 0.1 }
];

/** Player start (tenant room, night 1). */
export const PLAYER_START = { x: 8.3, z: 11.1, level: 'F' as LevelId, yaw: 90 };

export function roomAt(level: LevelId, x: number, z: number): Room | undefined {
    return ROOMS.find(r => r.level === level && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}

export function levelOfY(y: number): LevelId {
    if (y < -0.3) return 'B';
    if (y < 2.9) return 'G';
    return 'F';
}
