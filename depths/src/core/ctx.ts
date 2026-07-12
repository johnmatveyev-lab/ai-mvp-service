import * as THREE from 'three';
import type { Rect } from '../world/dungeon';
import type { FX } from './fx';
import type { Input } from './input';
import type { Player } from '../entities/player';
import type { Enemy } from '../entities/enemies';
import type { RNG } from './rng';

// Shared context passed to entities each update — breaks circular imports.
export interface Ctx {
  scene: THREE.Scene;
  fx: FX;
  input: Input;
  rng: RNG;
  player: Player;
  enemies: Enemy[];
  walkRects: Rect[];
  combatRect: Rect | null; // when doors are locked, entities are confined here
  time: number;
  spawnProjectile(opts: ProjectileOpts): void;
  spawnEmbers(pos: THREE.Vector3, amount: number): void;
  spawnFireZone(pos: THREE.Vector3, radius: number, dps: number, dur: number, fromPlayer: boolean): void;
  damagePlayer(amount: number, from?: THREE.Vector3): void;
  onEnemyKilled(e: Enemy): void;
  aimPoint(): THREE.Vector3;
}

export interface ProjectileOpts {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  damage: number;
  fromPlayer: boolean;
  color?: number;
  radius?: number;
  life?: number;
}

// Move a circle through walkable rects; slides along walls (axis-separated).
export function moveCollide(
  pos: THREE.Vector3, dx: number, dz: number, radius: number,
  rects: Rect[], confine: Rect | null,
): void {
  const ok = (x: number, z: number): boolean => {
    if (confine) {
      return (
        x > confine.x - confine.w / 2 + radius && x < confine.x + confine.w / 2 - radius &&
        z > confine.z - confine.d / 2 + radius && z < confine.z + confine.d / 2 - radius
      );
    }
    // valid if the point (with margin) sits inside the union of rects:
    // center must be in some rect, and each cardinal offset must be in some rect
    for (const r of rects) {
      if (
        x > r.x - r.w / 2 + radius && x < r.x + r.w / 2 - radius &&
        z > r.z - r.d / 2 + radius && z < r.z + r.d / 2 - radius
      ) return true;
    }
    // allow straddling two rects (room ↔ corridor): all 4 edge points covered
    const pts = [[x + radius, z], [x - radius, z], [x, z + radius], [x, z - radius], [x, z]];
    return pts.every(([px, pz]) =>
      rects.some((r) =>
        px > r.x - r.w / 2 && px < r.x + r.w / 2 && pz > r.z - r.d / 2 && pz < r.z + r.d / 2,
      ),
    );
  };
  if (ok(pos.x + dx, pos.z)) pos.x += dx;
  if (ok(pos.x, pos.z + dz)) pos.z += dz;
}
