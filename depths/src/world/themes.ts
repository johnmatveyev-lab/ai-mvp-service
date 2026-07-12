export interface Theme {
  name: string;
  fog: number;
  floor: number;
  wall: number;
  accent: number;    // room point-light / emissive color
  ambient: number;
  droneHz: number;
}

// Cycles every 3 floors: cavern → crypt → inferno → void → repeat.
export const THEMES: Theme[] = [
  { name: 'Cavern', fog: 0x0a0e12, floor: 0x1b2229, wall: 0x232d36, accent: 0x4fa8ff, ambient: 0x1a2530, droneHz: 55 },
  { name: 'Crypt', fog: 0x0c0a10, floor: 0x201c26, wall: 0x2a2433, accent: 0x9d5cff, ambient: 0x221c2e, droneHz: 49 },
  { name: 'Inferno', fog: 0x120806, floor: 0x2a1a12, wall: 0x332015, accent: 0xff6a2a, ambient: 0x301810, droneHz: 41 },
  { name: 'Void', fog: 0x05050a, floor: 0x12121e, wall: 0x181828, accent: 0x2affd5, ambient: 0x101020, droneHz: 36 },
];

export function themeFor(floor: number): Theme {
  return THEMES[Math.floor((floor - 1) / 3) % THEMES.length];
}
