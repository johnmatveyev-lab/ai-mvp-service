import { RNG } from '../core/rng';
import { CFG } from '../config';

export type RoomType = 'spawn' | 'combat' | 'treasure' | 'elite' | 'shop' | 'boss' | 'stairs';

export interface Room {
  id: number;
  gx: number; gz: number;      // grid cell
  x: number; z: number;        // world center
  w: number; d: number;        // extents
  type: RoomType;
  cleared: boolean;
  discovered: boolean;
  neighbors: number[];         // room ids
}

export interface Corridor {
  a: number; b: number;        // room ids
  x: number; z: number; w: number; d: number; // world rect (center + extents)
}

export interface Floor {
  rooms: Room[];
  corridors: Corridor[];
  isBossFloor: boolean;
}

const CELL = 34; // grid spacing between room centers

// Random-walk placement on a coarse grid: guaranteed connectivity by construction.
export function generateFloor(rng: RNG, floorNum: number): Floor {
  const isBossFloor = floorNum % CFG.BOSS_EVERY === 0;
  const count = isBossFloor ? rng.int(4, 6) : rng.int(CFG.ROOMS_MIN, CFG.ROOMS_MAX);
  const rooms: Room[] = [];
  const corridors: Corridor[] = [];
  const occupied = new Map<string, number>();
  const key = (x: number, z: number) => `${x},${z}`;

  let gx = 0, gz = 0;
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      // walk to a free adjacent cell; backtrack through existing rooms if stuck
      const dirs = rng.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      let placed = false;
      for (const [dx, dz] of dirs) {
        if (!occupied.has(key(gx + dx, gz + dz))) {
          gx += dx; gz += dz;
          placed = true;
          break;
        }
      }
      if (!placed) {
        // jump to a random existing room and try again from there
        const r = rng.pick(rooms);
        gx = r.gx; gz = r.gz;
        i--;
        continue;
      }
    }
    const w = rng.range(CFG.ROOM_SIZE_MIN, CFG.ROOM_SIZE_MAX);
    const d = rng.range(CFG.ROOM_SIZE_MIN, CFG.ROOM_SIZE_MAX);
    const room: Room = {
      id: rooms.length, gx, gz,
      x: gx * CELL, z: gz * CELL,
      w: isBossFloor && i === count - 1 ? CFG.ROOM_SIZE_MAX + 6 : w,
      d: isBossFloor && i === count - 1 ? CFG.ROOM_SIZE_MAX + 6 : d,
      type: 'combat', cleared: false, discovered: false, neighbors: [],
    };
    occupied.set(key(gx, gz), room.id);
    rooms.push(room);
  }

  // Corridors between grid-adjacent rooms that were consecutive in the walk,
  // plus any other adjacencies (extra loops make floors more interesting).
  const linked = new Set<string>();
  for (const r of rooms) {
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const other = occupied.get(key(r.gx + dx, r.gz + dz));
      if (other === undefined) continue;
      const o = rooms[other];
      const lk = `${Math.min(r.id, o.id)}-${Math.max(r.id, o.id)}`;
      if (linked.has(lk)) continue;
      linked.add(lk);
      r.neighbors.push(o.id);
      o.neighbors.push(r.id);
      if (dx === 1) {
        const x0 = r.x + r.w / 2, x1 = o.x - o.w / 2;
        corridors.push({ a: r.id, b: o.id, x: (x0 + x1) / 2, z: r.z, w: x1 - x0 + 1.2, d: CFG.CORRIDOR_W });
      } else {
        const z0 = r.z + r.d / 2, z1 = o.z - o.d / 2;
        corridors.push({ a: r.id, b: o.id, x: r.x, z: (z0 + z1) / 2, w: CFG.CORRIDOR_W, d: z1 - z0 + 1.2 });
      }
    }
  }

  // Assign room types. Room 0 is spawn. Farthest (walk order last) is boss or stairs.
  rooms[0].type = 'spawn';
  rooms[0].cleared = true;
  rooms[0].discovered = true;
  const last = rooms[rooms.length - 1];
  last.type = isBossFloor ? 'boss' : 'stairs';

  const middles = rooms.slice(1, -1);
  const shuffled = rng.shuffle(middles);
  let ei = 0;
  if (!isBossFloor) {
    if (shuffled[ei]) shuffled[ei++].type = 'elite';
    if (shuffled[ei] && rng.chance(0.8)) shuffled[ei++].type = 'treasure';
    if (shuffled[ei] && rng.chance(0.6)) shuffled[ei++].type = 'shop';
  }

  return { rooms, corridors, isBossFloor };
}

export interface Rect { x: number; z: number; w: number; d: number; }

export function floorRects(f: Floor): Rect[] {
  return [
    ...f.rooms.map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d })),
    ...f.corridors.map((c) => ({ x: c.x, z: c.z, w: c.w, d: c.d })),
  ];
}

export function inRect(px: number, pz: number, r: Rect, margin = 0): boolean {
  return (
    px > r.x - r.w / 2 + margin && px < r.x + r.w / 2 - margin &&
    pz > r.z - r.d / 2 + margin && pz < r.z + r.d / 2 - margin
  );
}

export function roomAt(f: Floor, px: number, pz: number): Room | null {
  for (const r of f.rooms) if (inRect(px, pz, r)) return r;
  return null;
}
