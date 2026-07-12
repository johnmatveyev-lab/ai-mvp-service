import { createStore } from 'zustand/vanilla';

// Permanent meta-progression, persisted to localStorage.
export interface MetaUpgrade {
  id: string;
  name: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costScale: number;
}

export const META_UPGRADES: MetaUpgrade[] = [
  { id: 'hp', name: 'Vitality', desc: '+20 max HP per level', maxLevel: 8, baseCost: 40, costScale: 1.6 },
  { id: 'dmg', name: 'Ferocity', desc: '+10% base damage per level', maxLevel: 8, baseCost: 50, costScale: 1.6 },
  { id: 'dodge', name: 'Fleetfoot', desc: '+1 dodge charge', maxLevel: 2, baseCost: 120, costScale: 2.4 },
  { id: 'boonslot', name: 'Attunement', desc: 'Start each run with a random boon', maxLevel: 1, baseCost: 200, costScale: 1 },
  { id: 'magnet', name: 'Ember Call', desc: '+1.5 ember pickup radius per level', maxLevel: 4, baseCost: 35, costScale: 1.5 },
  { id: 'revive', name: 'Last Ember', desc: 'Revive once per run at 50% HP', maxLevel: 1, baseCost: 350, costScale: 1 },
];

interface MetaState {
  embers: number;
  upgrades: Record<string, number>;
  bestFloor: number;
  totalKills: number;
  totalRuns: number;
  addEmbers: (n: number) => void;
  buyUpgrade: (id: string) => boolean;
  level: (id: string) => number;
  upgradeCost: (id: string) => number;
  recordRun: (floor: number, kills: number) => void;
}

const SAVE_KEY = 'depths-save-v1';

function load(): Partial<MetaState> {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* corrupted or unavailable — start fresh */ }
  return {};
}

export const metaStore = createStore<MetaState>((set, get) => {
  const saved = load();
  const persist = () => {
    const { embers, upgrades, bestFloor, totalKills, totalRuns } = get();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ embers, upgrades, bestFloor, totalKills, totalRuns }));
    } catch { /* storage unavailable */ }
  };
  return {
    embers: saved.embers ?? 0,
    upgrades: saved.upgrades ?? {},
    bestFloor: saved.bestFloor ?? 0,
    totalKills: saved.totalKills ?? 0,
    totalRuns: saved.totalRuns ?? 0,
    addEmbers: (n) => {
      set((s) => ({ embers: Math.max(0, s.embers + n) }));
      persist();
    },
    level: (id) => get().upgrades[id] ?? 0,
    upgradeCost: (id) => {
      const u = META_UPGRADES.find((x) => x.id === id)!;
      const lvl = get().level(id);
      return Math.round(u.baseCost * Math.pow(u.costScale, lvl));
    },
    buyUpgrade: (id) => {
      const u = META_UPGRADES.find((x) => x.id === id)!;
      const lvl = get().level(id);
      const cost = get().upgradeCost(id);
      if (lvl >= u.maxLevel || get().embers < cost) return false;
      set((s) => ({
        embers: s.embers - cost,
        upgrades: { ...s.upgrades, [id]: lvl + 1 },
      }));
      persist();
      return true;
    },
    recordRun: (floor, kills) => {
      set((s) => ({
        bestFloor: Math.max(s.bestFloor, floor),
        totalKills: s.totalKills + kills,
        totalRuns: s.totalRuns + 1,
      }));
      persist();
    },
  };
});
