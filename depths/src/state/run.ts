import { createStore } from 'zustand/vanilla';
import type { WeaponId } from '../combat/weapons';

// Per-run state — reset each descent.
interface RunState {
  active: boolean;
  floor: number;
  kills: number;
  embersRun: number;
  seed: number;
  startTime: number;
  boons: string[];
  weapon: WeaponId;
  reviveUsed: boolean;
  reset: (seed: number, weapon: WeaponId) => void;
  addKill: () => void;
  addEmbers: (n: number) => void;
  addBoon: (id: string) => void;
  nextFloor: () => void;
}

export const runStore = createStore<RunState>((set) => ({
  active: false,
  floor: 0,
  kills: 0,
  embersRun: 0,
  seed: 0,
  startTime: 0,
  boons: [],
  weapon: 'sword',
  reviveUsed: false,
  reset: (seed, weapon) =>
    set({ active: true, floor: 0, kills: 0, embersRun: 0, seed, startTime: performance.now(), boons: [], weapon, reviveUsed: false }),
  addKill: () => set((s) => ({ kills: s.kills + 1 })),
  addEmbers: (n) => set((s) => ({ embersRun: Math.max(0, s.embersRun + n) })),
  addBoon: (id) => set((s) => ({ boons: [...s.boons, id] })),
  nextFloor: () => set((s) => ({ floor: s.floor + 1 })),
}));
