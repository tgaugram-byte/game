import type { AbilityId } from './fighters';
/** Energy abilities. cost = energy (0..100), cd = cooldown seconds. */
export interface AbilityDef { id: AbilityId; name: string; desc: string; cost: number; cd: number; dmg: number; color: string; kind: 'projectile' | 'aoe' | 'teleport' | 'groundwave' | 'strike' | 'melee' | 'clone' }
export const ABILITIES: Record<AbilityId, AbilityDef> = {
    blue_shadow: { id: 'blue_shadow', name: 'BLUE SHADOW', desc: 'Голубой энергетический разрез летит через арену.', cost: 30, cd: 4, dmg: 90, color: '#5ad8ff', kind: 'projectile' },
    dark_blast: { id: 'dark_blast', name: 'DARK BLAST', desc: 'Взрыв тёмной энергии вокруг бойца, отбрасывает.', cost: 40, cd: 7, dmg: 120, color: '#b04aff', kind: 'aoe' },
    phantom_dash: { id: 'phantom_dash', name: 'PHANTOM DASH', desc: 'Мгновенный рывок сквозь врага с ударом.', cost: 25, cd: 4, dmg: 70, color: '#d08aff', kind: 'teleport' },
    fire_storm: { id: 'fire_storm', name: 'FIRE STORM', desc: 'Огненная волна катится по земле.', cost: 35, cd: 5, dmg: 110, color: '#ff7a2a', kind: 'groundwave' },
    lightning_strike: { id: 'lightning_strike', name: 'LIGHTNING STRIKE', desc: 'Молния бьёт с неба туда, где стоит враг.', cost: 35, cd: 6, dmg: 120, color: '#aaf0ff', kind: 'strike' },
    soul_breaker: { id: 'soul_breaker', name: 'SOUL BREAKER', desc: 'Энергетический удар мечом огромной дальности, пробивает блок.', cost: 45, cd: 7, dmg: 160, color: '#ffd04a', kind: 'melee' },
    shadow_clone: { id: 'shadow_clone', name: 'SHADOW CLONE', desc: 'Теневой двойник атакует вместе с тобой.', cost: 50, cd: 10, dmg: 40, color: '#5a8aff', kind: 'clone' }
};
