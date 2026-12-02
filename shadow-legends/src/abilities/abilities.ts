import type { AbilityId } from '../config/fighters';
import { ABILITIES } from '../config/abilities';
import type { Fighter } from '../combat/fighter';
import type { Battle } from '../combat/battle';
/** Separate hit logic per ability (projectiles, area blasts, teleports, sky strikes, clones). */
export function castAbility(B: Battle, A: Fighter, D: Fighter, id: AbilityId) {
    const def = ABILITIES[id], f = A.face, s = A.scale, dmg = def.dmg * A.power;
    B.ev({ t: 'ability', side: A.side, s: id, x: A.x + f * 0.6, y: A.y + 1.1, c: def.color });
    switch (def.kind) {
        case 'projectile': B.projs.push({ id: B.seq++, kind: id, owner: A.side, x: A.x + f * 0.8 * s, y: A.y + 0.4, vx: f * 10.5, w: 0.55, h: 1.25, dmg, life: 100, lvl: 'mid', color: def.color, delay: 0, hit: false }); break;
        case 'groundwave': B.projs.push({ id: B.seq++, kind: id, owner: A.side, x: A.x + f * 0.7 * s, y: 0, vx: f * 7.5, w: 0.9, h: 0.95, dmg, life: 110, lvl: 'low', color: def.color, delay: 0, hit: false }); break;
        case 'strike': B.projs.push({ id: B.seq++, kind: id, owner: A.side, x: D.x, y: 0, vx: 0, w: 1.0, h: 7, dmg, life: 14, lvl: 'mid', color: def.color, delay: 38, hit: false }); B.ev({ t: 'mark', x: D.x, y: 0, c: def.color }); break;
        case 'aoe': {
            B.ev({ t: 'blast', x: A.x, y: A.y + 1, c: def.color, side: A.side });
            if (Math.abs(D.x - A.x) < 2.5 * s && D.y < 2.5) B.hitFighter(A, D, dmg, { kb: [Math.sign(D.x - A.x) * 6 || f * 6, 6], kd: true, lvl: 'mid', color: def.color, magic: true });
            break;
        }
        case 'teleport': {
            const dx = D.x - A.x;
            if (Math.abs(dx) < 5.5) { A.x = D.x + Math.sign(dx || f) * 0.95; A.face = (A.x < D.x ? 1 : -1); B.ev({ t: 'teleport', x: A.x, y: 1, c: def.color, side: A.side }); B.hitFighter(A, D, dmg, { kb: [A.face * 3, 3], kd: true, lvl: 'mid', unblockable: true, color: def.color, magic: true }); }
            else { A.x += f * 3.5; B.ev({ t: 'teleport', x: A.x, y: 1, c: def.color, side: A.side }); }
            break;
        }
        case 'melee': {
            B.ev({ t: 'soul', x: A.x + f * 1.6 * s, y: A.y + 1.1, side: A.side, c: def.color, v: f });
            const dx = (D.x - A.x) * f; if (dx > -0.2 && dx < 3.4 * s && D.y < 2.2) B.hitFighter(A, D, dmg, { kb: [f * 5, 4], kd: true, lvl: 'mid', guardBreak: true, color: def.color, magic: true });
            break;
        }
        case 'clone': B.clones.push({ owner: A.side, x: A.x - f * 0.7, face: f, t: 0, life: 170, cd: 18 }); B.ev({ t: 'clone', x: A.x, y: 1, c: def.color, side: A.side }); break;
    }
}
