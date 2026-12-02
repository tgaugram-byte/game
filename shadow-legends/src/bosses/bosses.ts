import type { Fighter } from '../combat/fighter';
import type { Battle } from '../combat/battle';
/** Boss phases: crossing each health threshold makes the boss faster, stronger and unlocks its second ability. */
export function checkPhase(B: Battle, f: Fighter) {
    const b = f.d.boss; if (!b || f.hp <= 0) return;
    const want = 1 + Math.floor((1 - f.hp / f.maxHp) * b.phases);
    if (want > f.phase && f.phase < b.phases) {
        f.phase++; f.power *= 1.15; f.spd *= 1.08; f.invul = 50; f.energy = Math.min(100, f.energy + 50);
        B.ev({ t: 'phase', side: f.side, v: f.phase, x: f.x, y: 1.2, c: f.d.look.accent });
        B.text(f.phase === b.phases ? 'ПОСЛЕДНЯЯ ФАЗА!' : `ФАЗА ${f.phase}`, 'boss');
        const o = B.f[1 - f.side]; if (Math.abs(o.x - f.x) < 3) { o.vx = Math.sign(o.x - f.x || 1) * 7; if (o.state !== 'dead') { o.state = 'stagger'; o.stun = 20; o.move = null; } }
    }
}
