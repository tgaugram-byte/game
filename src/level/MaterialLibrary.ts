import * as pc from 'playcanvas';
import type { MaterialId } from './LevelData';

interface MatDef { tex: string | null; tint: [number, number, number]; tile: number; bump?: number; gloss?: number; emissive?: [number, number, number]; }

/** Texture sets are CC0 (ambientCG), see CREDITS.md. Tints move them into the palette of docs/ART_DIRECTION.md. */
export const MATERIALS: Record<MaterialId | 'glass' | 'wood_rail' | 'outside_dark', MatDef> = {
    parquet: { tex: 'parquet', tint: [0.78, 0.62, 0.5], tile: 1.6 },
    planks: { tex: 'planks', tint: [0.72, 0.62, 0.52], tile: 2.0 },
    planks_dark: { tex: 'planks', tint: [0.42, 0.34, 0.27], tile: 2.0 },
    carpet_red: { tex: 'carpet', tint: [0.55, 0.16, 0.13], tile: 1.0, bump: 0.6 },
    tiles_floor: { tex: 'tiles_b', tint: [0.86, 0.84, 0.78], tile: 1.2 },
    tiles_wall_green: { tex: 'tiles_a', tint: [0.46, 0.62, 0.52], tile: 1.0 },
    tiles_vestibule: { tex: 'tiles_b', tint: [0.6, 0.45, 0.38], tile: 0.9 },
    wallpaper_ochre: { tex: 'wallpaper_a', tint: [0.95, 0.78, 0.5], tile: 1.0 },
    wallpaper_green: { tex: 'wallpaper_b', tint: [0.55, 0.72, 0.6], tile: 1.0 },
    wallpaper_faded: { tex: 'wallpaper_b', tint: [0.92, 0.86, 0.78], tile: 1.0 },
    plaster_nicotine: { tex: 'painted_plaster', tint: [0.86, 0.8, 0.64], tile: 2.0 },
    plaster_white: { tex: 'painted_plaster', tint: [0.9, 0.88, 0.84], tile: 2.0 },
    plaster_raw: { tex: 'plaster', tint: [0.78, 0.74, 0.68], tile: 2.0 },
    concrete: { tex: 'concrete', tint: [0.7, 0.68, 0.65], tile: 2.5 },
    bricks_ext: { tex: 'bricks', tint: [0.62, 0.48, 0.42], tile: 1.5 },
    bricks_raw: { tex: 'bricks', tint: [0.75, 0.65, 0.6], tile: 1.5 },
    wood_trim: { tex: 'painted_wood', tint: [0.36, 0.25, 0.17], tile: 1.0 },
    wood_dark: { tex: 'painted_wood', tint: [0.3, 0.2, 0.14], tile: 1.0 },
    wood_rail: { tex: 'painted_wood', tint: [0.24, 0.15, 0.1], tile: 0.6, gloss: 0.15 },
    fabric_padded: { tex: 'fabric', tint: [0.22, 0.2, 0.19], tile: 0.8, bump: 1.5 },
    roof: { tex: 'planks', tint: [0.2, 0.19, 0.2], tile: 2.0 },
    ground: { tex: 'concrete', tint: [0.12, 0.13, 0.12], tile: 4.0 },
    glass: { tex: null, tint: [0.05, 0.07, 0.09], tile: 1.0, gloss: 0.9 },
    outside_dark: { tex: null, tint: [0.02, 0.025, 0.035], tile: 1.0, emissive: [0.012, 0.016, 0.026] }
};

export class MaterialLibrary {
    private cache = new Map<string, pc.StandardMaterial>();
    private textures = new Map<string, { color: pc.Texture; normal: pc.Texture; orm: pc.Texture }>();

    constructor(private app: pc.AppBase, private baseUrl: string, private anisotropy: number) {}

    async load(onProgress?: (f: number) => void) {
        const sets = [...new Set(Object.values(MATERIALS).map(m => m.tex).filter((t): t is string => !!t))];
        let done = 0;
        const total = sets.length * 3;
        await Promise.all(sets.map(async name => {
            const [color, normal, orm] = await Promise.all(['color', 'normal', 'orm'].map(async kind => {
                const t = await this.loadTexture(`${this.baseUrl}textures/materials/${name}/${kind}.jpg`, kind === 'color');
                done++; onProgress?.(done / total);
                return t;
            }));
            this.textures.set(name, { color, normal, orm });
        }));
    }

    private loadTexture(url: string, srgb: boolean): Promise<pc.Texture> {
        return new Promise((resolve, reject) => {
            const asset = new pc.Asset(url, 'texture', { url }, { srgb, mipmaps: true, anisotropy: this.anisotropy } as any);
            asset.once('load', () => {
                const t = asset.resource as pc.Texture;
                t.addressU = pc.ADDRESS_REPEAT; t.addressV = pc.ADDRESS_REPEAT;
                t.anisotropy = this.anisotropy;
                resolve(t);
            });
            asset.once('error', (e: unknown) => reject(new Error(`Texture failed: ${url}: ${e}`)));
            this.app.assets.add(asset);
            this.app.assets.load(asset);
        });
    }

    uvScale = (key: string) => (MATERIALS as Record<string, MatDef>)[key]?.tile ?? 1;

    get(key: string): pc.StandardMaterial {
        const hit = this.cache.get(key);
        if (hit) return hit;
        const def = (MATERIALS as Record<string, MatDef>)[key];
        if (!def) throw new Error(`Unknown material ${key}`);
        const m = new pc.StandardMaterial();
        m.name = key;
        m.useMetalness = true;
        m.metalness = 0;
        m.diffuse = new pc.Color(def.tint[0], def.tint[1], def.tint[2]);
        if (def.tex) {
            const t = this.textures.get(def.tex);
            if (!t) throw new Error(`Textures not loaded for ${def.tex}`);
            m.diffuseMap = t.color;
            m.normalMap = t.normal;
            m.bumpiness = def.bump ?? 1;
            m.aoMap = t.orm; m.aoMapChannel = 'r';
            m.glossMap = t.orm; m.glossMapChannel = 'g'; m.glossInvert = true;
            m.gloss = def.gloss !== undefined ? 1 - def.gloss * 0 : 1;
        } else {
            m.gloss = def.gloss ?? 0.3;
        }
        if (def.emissive) m.emissive = new pc.Color(...def.emissive);
        if (key === 'glass') { m.opacity = 0.35; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; }
        m.update();
        this.cache.set(key, m);
        return m;
    }
}
