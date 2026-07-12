export type WeaponId = 'sword' | 'hammer' | 'daggers' | 'wand';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;       // base damage per hit
  range: number;        // melee reach / projectile speed factor
  arc: number;          // melee arc in radians
  cooldown: number;     // seconds between swings
  knockback: number;
  ranged: boolean;
  comboMult: [number, number, number]; // damage multiplier per combo step
  abilityDesc: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  sword: {
    id: 'sword', name: 'Emberbrand Sword', damage: 14, range: 2.5, arc: Math.PI * 0.7,
    cooldown: 0.34, knockback: 5, ranged: false, comboMult: [1, 1, 1.7],
    abilityDesc: 'Spin slash — hits all around you',
  },
  hammer: {
    id: 'hammer', name: 'Gravewrought Hammer', damage: 30, range: 2.9, arc: Math.PI * 0.85,
    cooldown: 0.62, knockback: 11, ranged: false, comboMult: [1, 1, 2],
    abilityDesc: 'Ground slam — AoE shockwave',
  },
  daggers: {
    id: 'daggers', name: 'Twin Fangs', damage: 8, range: 1.9, arc: Math.PI * 0.5,
    cooldown: 0.17, knockback: 2, ranged: false, comboMult: [1, 1, 1.5],
    abilityDesc: 'Blink strike — dash through your target',
  },
  wand: {
    id: 'wand', name: 'Voidglass Wand', damage: 11, range: 18, arc: 0,
    cooldown: 0.3, knockback: 3, ranged: true, comboMult: [1, 1, 1.4],
    abilityDesc: 'Nova — radial burst of bolts',
  },
};
