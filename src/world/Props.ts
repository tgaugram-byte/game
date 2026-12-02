import * as pc from 'playcanvas';
import { LEVELS, type LevelId } from '../level/LevelData';
import type { Physics } from '../physics/Physics';
import type { BoxCollider } from '../level/ArchitectureBuilder';

/** CC0 furniture from Poly Haven (see CREDITS.md). Positions follow docs/LEVEL_DESIGN.md rooms. */
export interface Placement { model: string; level: LevelId; x: number; z: number; rot: number; fit?: number; id?: string; noCollide?: boolean; movable?: boolean; }

export const PLACEMENTS: Placement[] = [
    // F10 tenant room (player start)
    { model: 'GothicBed_01', level: 'F', x: 10.05, z: 11.95, rot: -90, fit: 2.1 },
    { model: 'ClassicNightstand_01', level: 'F', x: 10.65, z: 10.85, rot: 180, fit: 0.5, id: 'nightstand_tenant' },
    { model: 'GothicCabinet_01', level: 'F', x: 7.42, z: 11.9, rot: 90, fit: 1.15, id: 'wardrobe_tenant', movable: true },
    // F11 guest room (resident 6)
    { model: 'GothicBed_01', level: 'F', x: 16.9, z: 11.95, rot: -90, fit: 2.1 },
    { model: 'ClassicNightstand_01', level: 'F', x: 15.5, z: 12.6, rot: 180, fit: 0.5 },
    // F3 master bedroom
    { model: 'GothicBed_01', level: 'F', x: 14.4, z: 1.35, rot: 180, fit: 2.1 },
    { model: 'ClassicNightstand_01', level: 'F', x: 13.05, z: 0.55, rot: 180, fit: 0.5 },
    { model: 'ClassicNightstand_01', level: 'F', x: 15.75, z: 0.55, rot: 180, fit: 0.5, id: 'nightstand_master' },
    { model: 'ArmChair_01', level: 'F', x: 17.2, z: 4.9, rot: -135, fit: 0.85 },
    { model: 'GothicCabinet_01', level: 'F', x: 11.0, z: 4.6, rot: 90, fit: 1.15, id: 'wardrobe_master' },
    // F2 nursery
    { model: 'Rockingchair_01', level: 'F', x: 5.6, z: 3.7, rot: -135, fit: 0.75 },
    // G8 living room
    { model: 'Sofa_01', level: 'G', x: 14.2, z: 12.25, rot: 180, fit: 2.0 },
    { model: 'ArmChair_01', level: 'G', x: 17.0, z: 9.6, rot: -90, fit: 0.85 },
    { model: 'CoffeeTable_01', level: 'G', x: 14.2, z: 10.7, rot: 0, fit: 1.0 },
    { model: 'Television_01', level: 'G', x: 14.2, z: 5.45, rot: 0, fit: 0.75 },
    { model: 'Rockingchair_01', level: 'G', x: 11.5, z: 6.3, rot: 135, fit: 0.75 },
    // G7 dining room
    { model: 'WoodenTable_01', level: 'G', x: 14.25, z: 2.5, rot: 0, fit: 1.6 },
    { model: 'WoodenChair_01', level: 'G', x: 13.2, z: 2.5, rot: 90, fit: 0.5 },
    { model: 'WoodenChair_01', level: 'G', x: 15.3, z: 2.5, rot: -90, fit: 0.5 },
    { model: 'WoodenChair_01', level: 'G', x: 14.25, z: 3.55, rot: 180, fit: 0.5 },
    // G3 kitchen
    { model: 'WoodenTable_01', level: 'G', x: 3.6, z: 3.0, rot: 90, fit: 1.3 },
    { model: 'WoodenChair_01', level: 'G', x: 3.6, z: 3.95, rot: 180, fit: 0.5 },
    { model: 'WoodenChair_01', level: 'G', x: 2.7, z: 3.0, rot: 90, fit: 0.5 },
    // G6 study
    { model: 'WoodenTable_01', level: 'G', x: 3.5, z: 12.2, rot: 0, fit: 1.5 },
    { model: 'WoodenChair_01', level: 'G', x: 3.5, z: 11.3, rot: 0, fit: 0.5 },
    { model: 'ArmChair_01', level: 'G', x: 0.9, z: 8.9, rot: 135, fit: 0.85 },
    // B5 boiler room
    { model: 'barrel_stove', level: 'B', x: 13.0, z: 1.6, rot: 0, fit: 1.1 }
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
            holder.setPosition(p.x, LEVELS[p.level].y, p.z);
            this.byLevel[p.level].push(holder);
            holder.setEulerAngles(0, p.rot, 0);
            const w = this.aabbOf(holder);
            for (const r of holder.findComponents('render') as pc.RenderComponent[]) { r.castShadows = true; r.receiveShadows = true; }
            const half = w.halfExtents.clone(), center = w.center.clone();
            if (p.id) this.entities.set(p.id, { entity: holder, half, center });
            if (!p.noCollide && !p.movable) this.colliders.push({ center: [center.x, center.y, center.z], half: [Math.max(half.x - 0.03, 0.05), half.y, Math.max(half.z - 0.03, 0.05)] });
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
