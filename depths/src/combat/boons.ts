export interface BoonDef {
  id: string;
  name: string;
  desc: string;
  stackable: boolean;
}

export const BOONS: BoonDef[] = [
  { id: 'lifesteal', name: 'Crimson Pact', desc: 'Heal 6% of damage you deal', stackable: true },
  { id: 'chain', name: 'Stormcaller', desc: 'Hits arc lightning to a nearby enemy for 40% damage', stackable: true },
  { id: 'firetrail', name: 'Cinder Step', desc: 'Dodging leaves a burning trail', stackable: true },
  { id: 'crit', name: 'Killer Instinct', desc: '+15% chance to crit for double damage', stackable: true },
  { id: 'speed', name: 'Wind Sole', desc: '+12% move speed', stackable: true },
  { id: 'thorns', name: 'Barbed Skin', desc: 'Attackers take 8 damage', stackable: true },
  { id: 'rage', name: 'Blood Frenzy', desc: '+25% damage while below half HP', stackable: false },
  { id: 'shield', name: 'Ember Ward', desc: 'Block one hit; recharges after 12s', stackable: false },
  { id: 'exec', name: 'Reaper’s Due', desc: 'Instantly kill non-boss enemies below 15% HP', stackable: false },
  { id: 'greed', name: 'Gilded Hunger', desc: '+40% embers from kills', stackable: true },
  { id: 'aoe', name: 'Shockwave Fist', desc: '3rd combo hit sends a shockwave', stackable: false },
  { id: 'frost', name: 'Hollow Chill', desc: 'Hits slow enemies by 25% for 2s', stackable: false },
  { id: 'dodgedmg', name: 'Phantom Edge', desc: '+50% damage for 2s after dodging', stackable: false },
  { id: 'regen', name: 'Deepmoss', desc: 'Regenerate 1 HP per second', stackable: true },
];

export function boonById(id: string): BoonDef {
  return BOONS.find((b) => b.id === id)!;
}
