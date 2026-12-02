import * as pc from 'playcanvas';
import { LEVELS, type LevelId } from '../level/LevelData';
import type { Physics } from '../physics/Physics';
import type { BoxCollider } from '../level/ArchitectureBuilder';

/** CC0 furniture from Poly Haven (see CREDITS.md). Positions follow docs/LEVEL_DESIGN.md rooms. */
export interface Placement { model: string; level: LevelId; x: number; z: number; rot: number; fit?: number; id?: string; noCollide?: boolean; movable?: boolean; y?: number; on?: string; }

export const PLACEMENTS: Placement[] = [
    // F10 tenant room (player start)
    { model: 'GothicBed_01', level: 'F', x: 9.85, z: 12.05, rot: -90, fit: 2.05 },
    { model: 'ClassicNightstand_01', level: 'F', x: 10.65, z: 10.85, rot: 180, fit: 0.5, id: 'nightstand_tenant' },
    { model: 'GothicCabinet_01', level: 'F', x: 7.38, z: 12.2, rot: 90, fit: 1.1, id: 'wardrobe_tenant', movable: true },
    { model: 'vintage_suitcase', level: 'F', x: 8.3, z: 12.55, rot: 15, fit: 0.65, noCollide: true },
    { model: 'fancy_picture_frame_01', level: 'F', x: 10.88, z: 12.0, rot: -90, fit: 0.5, y: 1.35, noCollide: true },
    // F11 guest room (resident 6) - his things are still here
    { model: 'GothicBed_01', level: 'F', x: 16.9, z: 11.95, rot: -90, fit: 2.05 },
    { model: 'ClassicNightstand_01', level: 'F', x: 15.5, z: 12.6, rot: 180, fit: 0.5 },
    { model: 'GothicCabinet_01', level: 'F', x: 11.45, z: 11.75, rot: 90, fit: 1.1, id: 'wardrobe_guest' },
    { model: 'vintage_suitcase', level: 'F', x: 13.4, z: 12.5, rot: -20, fit: 0.65 },
    { model: 'WoodenChair_01', level: 'F', x: 14.2, z: 11.1, rot: 200, fit: 0.5 },
    // F3 master bedroom
    { model: 'GothicBed_01', level: 'F', x: 14.4, z: 1.35, rot: 180, fit: 2.05 },
    { model: 'ClassicNightstand_01', level: 'F', x: 13.05, z: 0.55, rot: 180, fit: 0.5 },
    { model: 'ClassicNightstand_01', level: 'F', x: 15.75, z: 0.55, rot: 180, fit: 0.5, id: 'nightstand_master' },
    { model: 'ArmChair_01', level: 'F', x: 17.2, z: 5.0, rot: -135, fit: 0.85 },
    { model: 'GothicCabinet_01', level: 'F', x: 11.0, z: 4.6, rot: 90, fit: 1.1, id: 'wardrobe_master' },
    { model: 'vintage_cabinet_01', level: 'F', x: 17.55, z: 1.6, rot: -90, fit: 0.9, id: 'dresser_master' },
    { model: 'mantel_clock_01', level: 'F', x: 17.55, z: 1.6, rot: -90, fit: 0.3, on: 'dresser_master', noCollide: true },
    { model: 'ornate_mirror_01', level: 'F', x: 12.4, z: 5.86, rot: 180, fit: 0.7, y: 1.1, noCollide: true },
    // F2 nursery (Ida) - kept as if she still lives here
    { model: 'old_bed_frame', level: 'F', x: 1.3, z: 1.4, rot: 0, fit: 1.7 },
    { model: 'Rockingchair_01', level: 'F', x: 5.6, z: 3.7, rot: -135, fit: 0.75 },
    { model: 'wooden_bookshelf_worn', level: 'F', x: 0.35, z: 3.9, rot: 90, fit: 0.9 },
    { model: 'rubber_duck_toy', level: 'F', x: 3.6, z: 3.2, rot: 40, fit: 0.12, noCollide: true },
    { model: 'cardboard_box_01', level: 'F', x: 6.4, z: 0.6, rot: 10, fit: 0.5 },
    // F7 archive
    { model: 'drawer_cabinet', level: 'F', x: 0.4, z: 5.9, rot: 90, fit: 0.6 },
    { model: 'drawer_cabinet', level: 'F', x: 0.4, z: 8.1, rot: 90, fit: 0.6 },
    { model: 'wooden_bookshelf_worn', level: 'F', x: 2.6, z: 5.3, rot: 0, fit: 1.0 },
    { model: 'cardboard_box_01', level: 'F', x: 4.4, z: 8.4, rot: 30, fit: 0.5 },
    // F9 box room - six suitcases of six residents
    { model: 'vintage_suitcase', level: 'F', x: 0.6, z: 11.0, rot: 80, fit: 0.65 },
    { model: 'vintage_suitcase', level: 'F', x: 0.6, z: 12.3, rot: 95, fit: 0.65 },
    { model: 'vintage_suitcase', level: 'F', x: 1.5, z: 12.6, rot: 5, fit: 0.65 },
    { model: 'wooden_crate_01', level: 'F', x: 5.5, z: 10.95, rot: 0, fit: 0.6 },
    { model: 'cardboard_box_01', level: 'F', x: 4.6, z: 12.6, rot: 20, fit: 0.5 },
    { model: 'cardboard_box_01', level: 'F', x: 5.3, z: 12.55, rot: -15, fit: 0.45 },
    // F5 linen closet / F6 corridor
    { model: 'steel_frame_shelves_01', level: 'F', x: 5.35, z: 7.0, rot: 90, fit: 0.9 },
    { model: 'side_table_01', level: 'F', x: 13.6, z: 10.25, rot: 0, fit: 0.5 },
    { model: 'fancy_picture_frame_01', level: 'F', x: 6.0, z: 9.1, rot: 0, fit: 0.45, y: 1.45, noCollide: true },
    // G2 hall
    { model: 'vintage_grandfather_clock_01', level: 'G', x: 7.32, z: 0.55, rot: 90, fit: 0.55 },
    { model: 'painted_wooden_cabinet', level: 'G', x: 7.3, z: 4.3, rot: 90, fit: 0.9 },
    { model: 'side_table_01', level: 'G', x: 7.3, z: 8.5, rot: 90, fit: 0.5, id: 'table_hall' },
    { model: 'vintage_oil_lamp', level: 'G', x: 7.3, z: 8.5, rot: 0, fit: 0.18, on: 'table_hall', noCollide: true },
    // G8 living room (Orrin's territory)
    { model: 'side_table_01', level: 'G', x: 10.95, z: 7.0, rot: 90, fit: 0.6, id: 'tv_table' },
    { model: 'Television_01', level: 'G', x: 10.95, z: 7.0, rot: 90, fit: 0.6, on: 'tv_table', noCollide: true },
    { model: 'Sofa_01', level: 'G', x: 15.6, z: 7.3, rot: -90, fit: 2.0 },
    { model: 'CoffeeTable_01', level: 'G', x: 13.5, z: 7.3, rot: 90, fit: 1.0 },
    { model: 'ArmChair_01', level: 'G', x: 13.4, z: 11.5, rot: 160, fit: 0.85 },
    { model: 'side_table_01', level: 'G', x: 14.5, z: 12.4, rot: 0, fit: 0.5, id: 'radio_table' },
    { model: 'vintage_radio_transceiver', level: 'G', x: 14.5, z: 12.4, rot: 180, fit: 0.45, on: 'radio_table', noCollide: true },
    { model: 'Rockingchair_01', level: 'G', x: 11.5, z: 12.2, rot: 135, fit: 0.75 },
    { model: 'fancy_picture_frame_01', level: 'G', x: 17.86, z: 11.5, rot: -90, fit: 0.6, y: 1.5, noCollide: true },
    // G7 dining room - a table laid for three, one chair is a child's
    { model: 'dining_table', level: 'G', x: 14.25, z: 2.5, rot: 0, fit: 1.8 },
    { model: 'dining_chair_02', level: 'G', x: 13.0, z: 2.5, rot: 90, fit: 0.5 },
    { model: 'dining_chair_02', level: 'G', x: 15.5, z: 2.5, rot: -90, fit: 0.5 },
    { model: 'WoodenChair_01', level: 'G', x: 14.25, z: 3.55, rot: 180, fit: 0.42 },
    { model: 'vintage_cabinet_01', level: 'G', x: 17.55, z: 2.5, rot: -90, fit: 1.1, id: 'sideboard' },
    { model: 'mantel_clock_01', level: 'G', x: 17.55, z: 2.5, rot: -90, fit: 0.3, on: 'sideboard', noCollide: true },
    // G3 kitchen
    { model: 'WoodenTable_01', level: 'G', x: 3.6, z: 3.0, rot: 90, fit: 1.3 },
    { model: 'WoodenChair_01', level: 'G', x: 3.6, z: 3.95, rot: 180, fit: 0.5 },
    { model: 'WoodenChair_01', level: 'G', x: 2.7, z: 3.0, rot: 90, fit: 0.5 },
    { model: 'electric_stove', level: 'G', x: 0.42, z: 1.2, rot: 90, fit: 0.75 },
    { model: 'painted_wooden_cabinet', level: 'G', x: 5.6, z: 0.38, rot: 0, fit: 1.0 },
    { model: 'wine_bottles_01', level: 'G', x: 1.2, z: 4.6, rot: 0, fit: 0.35 },
    // G4 pantry
    { model: 'steel_frame_shelves_01', level: 'G', x: 0.4, z: 6.6, rot: 90, fit: 1.0 },
    { model: 'wooden_crate_01', level: 'G', x: 1.9, z: 7.5, rot: 10, fit: 0.5 },
    // G6 study (listening room)
    { model: 'WoodenTable_01', level: 'G', x: 3.5, z: 12.2, rot: 0, fit: 1.5, id: 'desk_study' },
    { model: 'WoodenChair_01', level: 'G', x: 3.5, z: 11.3, rot: 0, fit: 0.5 },
    { model: 'cassette_player', level: 'G', x: 3.1, z: 12.3, rot: 180, fit: 0.4, on: 'desk_study', noCollide: true },
    { model: 'desk_lamp_arm_01', level: 'G', x: 4.0, z: 12.45, rot: 200, fit: 0.35, on: 'desk_study', noCollide: true },
    { model: 'ArmChair_01', level: 'G', x: 0.9, z: 8.9, rot: 135, fit: 0.85 },
    { model: 'wooden_bookshelf_worn', level: 'G', x: 0.35, z: 11.4, rot: 90, fit: 1.0 },
    { model: 'GothicCabinet_01', level: 'G', x: 6.6, z: 11.9, rot: -90, fit: 1.1, id: 'wardrobe_study' },
    // Basement
    { model: 'steel_frame_shelves_01', level: 'B', x: 3.4, z: 1.6, rot: 90, fit: 1.0, id: 'shelf_cellar' },
    { model: 'steel_frame_shelves_01', level: 'B', x: 3.4, z: 4.2, rot: 90, fit: 1.0 },
    { model: 'wine_bottles_01', level: 'B', x: 5.8, z: 0.5, rot: 0, fit: 0.35 },
    { model: 'wooden_crate_01', level: 'B', x: 6.3, z: 5.4, rot: 25, fit: 0.6 },
    { model: 'power_box_01', level: 'B', x: 9.75, z: 0.12, rot: 0, fit: 0.45, y: 1.1, id: 'fusebox', noCollide: true },
    { model: 'metal_tool_chest', level: 'B', x: 10.55, z: 2.4, rot: -90, fit: 0.65 },
    { model: 'barrel_stove', level: 'B', x: 13.0, z: 1.6, rot: 0, fit: 1.1 },
    { model: 'wooden_crate_01', level: 'B', x: 14.3, z: 11.3, rot: 0, fit: 0.6 },
    { model: 'WoodenChair_01', level: 'B', x: 5.0, z: 9.0, rot: 0, fit: 0.5 },
    { model: 'caged_hanging_light', level: 'B', x: 5.0, z: 9.0, rot: 0, fit: 0.25, y: 1.85, noCollide: true }
];

export class PropSystem {
    readonly colliders: BoxCollider[] = [];
    readonly entities = new Map<string, { entity: pc.Entity; half: pc.Vec3; center: pc.Vec3 }>();
    /** Prop holders per level, for per-floor culling. */
    readonly byLevel: Record<LevelId, pc.Entity[]> = { B: [], G: [], F: [] };
    constructor(private app: pc.AppBase, private physics: Physics) {}

    async load(base: string, onProgress?: (f: number) => void) {
        const models = [...new Set(PLACEMENTS.map(p => p.model))];
        const assets = new Map<string, pc.Asset>();
        let done = 0;
        await Promise.all(models.map(m => new Promise<void>(res => {
            const url = `${base}models/props/${m}.glb`;
            const a = new pc.Asset(m, 'container', { url });
            a.once('load', () => { assets.set(m, a); done++; onProgress?.(done / models.length); res(); });
            a.once('error', (e: unknown) => { console.warn('prop failed', m, e); done++; res(); });
            this.app.assets.add(a); this.app.assets.load(a);
        })));
        for (const p of PLACEMENTS) {
            const a = assets.get(p.model);
            if (!a) continue;
            const e = (a.resource as any).instantiateRenderEntity() as pc.Entity;
            const holder = new pc.Entity(p.id ?? p.model);
            holder.addChild(e);
            this.app.root.addChild(holder);
            // measure local AABB and fit/ground it
            const aabb = this.aabbOf(e);
            const size = Math.max(aabb.halfExtents.x, aabb.halfExtents.z) * 2;
            const s = p.fit ? p.fit / size : 1;
            e.setLocalScale(s, s, s);
            e.setLocalPosition(-aabb.center.x * s, -(aabb.center.y - aabb.halfExtents.y) * s, -aabb.center.z * s);
            const onTop = p.on ? this.entities.get(p.on) : undefined;
            holder.setPosition(p.x, onTop ? onTop.center.y + onTop.half.y : LEVELS[p.level].y + (p.y ?? 0), p.z);
            this.byLevel[p.level].push(holder);
            holder.setEulerAngles(0, p.rot, 0);
            const w = this.aabbOf(holder);
            for (const r of holder.findComponents('render') as pc.RenderComponent[]) { r.castShadows = true; r.receiveShadows = true; }
            const half = w.halfExtents.clone(), center = w.center.clone();
            if (p.id) this.entities.set(p.id, { entity: holder, half, center });
            if (!p.noCollide && !p.movable && !p.on && !p.y) this.colliders.push({ center: [center.x, center.y, center.z], half: [Math.max(half.x - 0.03, 0.05), half.y, Math.max(half.z - 0.03, 0.05)] });
        }
        this.physics.addStaticBoxes(this.colliders);
    }

    private aabbOf(e: pc.Entity) {
        const box = new pc.BoundingBox();
        let first = true;
        for (const r of e.findComponents('render') as pc.RenderComponent[]) {
            for (const mi of r.meshInstances) {
                if (first) { box.copy(mi.aabb); first = false; } else box.add(mi.aabb);
            }
        }
        return box;
    }
}
