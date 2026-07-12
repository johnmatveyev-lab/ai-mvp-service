import * as THREE from 'three';
import type { Floor, Room, Rect, Corridor } from './dungeon';
import { floorRects } from './dungeon';
import type { Theme } from './themes';
import { RNG } from '../core/rng';

const WALL_H = 4.2;
const WALL_T = 0.7;

export interface BuiltFloor {
  group: THREE.Group;
  rects: Rect[];
  doorsByRoom: Map<number, THREE.Mesh[]>;
  stairsPos: THREE.Vector3 | null;
  roomLights: THREE.PointLight[];
}

interface Interval { a: number; b: number; }

function subtractIntervals(full: Interval, holes: Interval[]): Interval[] {
  let segs: Interval[] = [full];
  for (const h of holes) {
    const next: Interval[] = [];
    for (const s of segs) {
      if (h.b <= s.a || h.a >= s.b) { next.push(s); continue; }
      if (h.a > s.a) next.push({ a: s.a, b: h.a });
      if (h.b < s.b) next.push({ a: h.b, b: s.b });
    }
    segs = next;
  }
  return segs.filter((s) => s.b - s.a > 0.15);
}

export function buildFloor(floor: Floor, theme: Theme, rng: RNG): BuiltFloor {
  const group = new THREE.Group();
  const rects = floorRects(floor);
  const doorsByRoom = new Map<number, THREE.Mesh[]>();
  const roomLights: THREE.PointLight[] = [];
  let stairsPos: THREE.Vector3 | null = null;

  const floorMat = new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 0.95 });
  const wallMat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 0.9 });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x111114, emissive: theme.accent, emissiveIntensity: 0.5, roughness: 0.4,
  });

  // Floor slabs + grid lines for depth cueing
  for (const r of rects) {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.5, r.d), floorMat);
    slab.position.set(r.x, -0.25, r.z);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // Walls: for each rect edge, cut openings where another rect crosses it.
  const wallGeoms: { w: number; d: number; x: number; z: number }[] = [];
  for (const r of rects) {
    const edges = [
      { axis: 'x' as const, at: r.x + r.w / 2, from: r.z - r.d / 2, to: r.z + r.d / 2, sign: 1 },
      { axis: 'x' as const, at: r.x - r.w / 2, from: r.z - r.d / 2, to: r.z + r.d / 2, sign: -1 },
      { axis: 'z' as const, at: r.z + r.d / 2, from: r.x - r.w / 2, to: r.x + r.w / 2, sign: 1 },
      { axis: 'z' as const, at: r.z - r.d / 2, from: r.x - r.w / 2, to: r.x + r.w / 2, sign: -1 },
    ];
    for (const e of edges) {
      const holes: Interval[] = [];
      for (const o of rects) {
        if (o === r) continue;
        if (e.axis === 'x') {
          if (o.x - o.w / 2 < e.at && o.x + o.w / 2 > e.at) {
            const a = Math.max(e.from, o.z - o.d / 2);
            const b = Math.min(e.to, o.z + o.d / 2);
            if (b > a) holes.push({ a, b });
          }
        } else {
          if (o.z - o.d / 2 < e.at && o.z + o.d / 2 > e.at) {
            const a = Math.max(e.from, o.x - o.w / 2);
            const b = Math.min(e.to, o.x + o.w / 2);
            if (b > a) holes.push({ a, b });
          }
        }
      }
      for (const seg of subtractIntervals({ a: e.from, b: e.to }, holes)) {
        const len = seg.b - seg.a + WALL_T;
        const mid = (seg.a + seg.b) / 2;
        if (e.axis === 'x') {
          wallGeoms.push({ w: WALL_T, d: len, x: e.at + (e.sign * WALL_T) / 2, z: mid });
        } else {
          wallGeoms.push({ w: len, d: WALL_T, x: mid, z: e.at + (e.sign * WALL_T) / 2 });
        }
      }
    }
  }
  for (const wg of wallGeoms) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wg.w, WALL_H, wg.d), wallMat);
    m.position.set(wg.x, WALL_H / 2, wg.z);
    group.add(m);
  }

  // Per-room: light, props, doors, special markers.
  const propGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const pillarGeo = new THREE.CylinderGeometry(0.5, 0.7, WALL_H * 0.9, 6);
  const propMat = new THREE.MeshStandardMaterial({ color: theme.wall, roughness: 1 });
  const propCount = floor.rooms.length * 5;
  const props = new THREE.InstancedMesh(propGeo, propMat, propCount);
  const pillars = new THREE.InstancedMesh(pillarGeo, propMat, floor.rooms.length * 2);
  let pi = 0, li = 0;
  const dummy = new THREE.Object3D();

  for (const room of floor.rooms) {
    const light = new THREE.PointLight(theme.accent, 160, Math.max(room.w, room.d) * 1.8, 1.4);
    light.position.set(room.x + rng.range(-2, 2), 3.4, room.z + rng.range(-2, 2));
    group.add(light);
    roomLights.push(light);

    // small emissive marker under the light
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28),
      new THREE.MeshBasicMaterial({ color: theme.accent }),
    );
    gem.position.copy(light.position);
    group.add(gem);

    if (room.type !== 'spawn' && room.type !== 'boss') {
      for (let i = 0; i < 5 && pi < propCount; i++) {
        const px = room.x + rng.range(-room.w / 2 + 1.4, room.w / 2 - 1.4);
        const pz = room.z + rng.range(-room.d / 2 + 1.4, room.d / 2 - 1.4);
        if (Math.hypot(px - room.x, pz - room.z) < 3) continue; // keep center open
        dummy.position.set(px, rng.range(0.1, 0.35), pz);
        dummy.rotation.set(rng.next() * 3, rng.next() * 3, rng.next() * 3);
        dummy.scale.setScalar(rng.range(0.5, 1.5));
        dummy.updateMatrix();
        props.setMatrixAt(pi++, dummy.matrix);
      }
      if (rng.chance(0.5) && li < floor.rooms.length * 2) {
        dummy.rotation.set(0, rng.next() * 3, 0);
        dummy.scale.setScalar(1);
        dummy.position.set(
          room.x + rng.pick([-1, 1]) * (room.w / 2 - 2),
          WALL_H * 0.45,
          room.z + rng.pick([-1, 1]) * (room.d / 2 - 2),
        );
        dummy.updateMatrix();
        pillars.setMatrixAt(li++, dummy.matrix);
      }
    }

    // Door blockers at corridor mouths (shown while the room is in combat).
    const doors: THREE.Mesh[] = [];
    for (const c of floor.corridors) {
      if (c.a !== room.id && c.b !== room.id) continue;
      const horizontal = c.w > c.d; // corridor runs along X
      let dx = c.x, dz = c.z, dw = c.w, dd = c.d;
      if (horizontal) {
        dx = c.x < room.x ? room.x - room.w / 2 - 0.2 : room.x + room.w / 2 + 0.2;
        dw = 0.5;
      } else {
        dz = c.z < room.z ? room.z - room.d / 2 - 0.2 : room.z + room.d / 2 + 0.2;
        dd = 0.5;
      }
      const door = new THREE.Mesh(new THREE.BoxGeometry(dw, WALL_H * 0.8, dd), doorMat);
      door.position.set(dx, WALL_H * 0.4, dz);
      door.visible = false;
      group.add(door);
      doors.push(door);
    }
    doorsByRoom.set(room.id, doors);

    if (room.type === 'stairs') {
      stairsPos = new THREE.Vector3(room.x, 0, room.z);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.12, 8, 32),
        new THREE.MeshBasicMaterial({ color: theme.accent }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(room.x, 0.1, room.z);
      ring.name = 'stairs-ring';
      group.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(1.3, 1.3, WALL_H * 2, 24, 1, true),
        new THREE.MeshBasicMaterial({ color: theme.accent, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
      );
      beam.position.set(room.x, WALL_H, room.z);
      group.add(beam);
    }
  }
  props.count = pi;
  pillars.count = li;
  props.instanceMatrix.needsUpdate = true;
  pillars.instanceMatrix.needsUpdate = true;
  group.add(props, pillars);

  return { group, rects, doorsByRoom, stairsPos, roomLights };
}

// The hub: a single room with shrine + descent portal.
export function buildHub(): { group: THREE.Group; rects: Rect[]; shrinePos: THREE.Vector3; portalPos: THREE.Vector3 } {
  const group = new THREE.Group();
  const rects: Rect[] = [{ x: 0, z: 0, w: 22, d: 22 }];
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x1c1a20, roughness: 0.95 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x26232c, roughness: 0.9 });

  const slab = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 22), floorMat);
  slab.position.y = -0.25;
  group.add(slab);
  for (const [x, z, w, d] of [[0, -11.35, 23.4, 0.7], [0, 11.35, 23.4, 0.7], [-11.35, 0, 0.7, 22], [11.35, 0, 0.7, 22]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, WALL_H, d), wallMat);
    m.position.set(x, WALL_H / 2, z);
    group.add(m);
  }

  const amber = new THREE.PointLight(0xffb060, 80, 30, 1.6);
  amber.position.set(0, 4.5, 0);
  group.add(amber);

  // Shrine (left)
  const shrinePos = new THREE.Vector3(-6.5, 0, 0);
  const shrine = new THREE.Mesh(
    new THREE.ConeGeometry(1, 2.6, 5),
    new THREE.MeshStandardMaterial({ color: 0x222018, emissive: 0xff9a3c, emissiveIntensity: 0.7, roughness: 0.3 }),
  );
  shrine.position.set(shrinePos.x, 1.3, shrinePos.z);
  shrine.name = 'shrine';
  group.add(shrine);
  const shrineLight = new THREE.PointLight(0xff9a3c, 40, 12, 1.8);
  shrineLight.position.set(shrinePos.x, 2.5, shrinePos.z);
  group.add(shrineLight);

  // Portal (right)
  const portalPos = new THREE.Vector3(6.5, 0, 0);
  const portal = new THREE.Mesh(
    new THREE.TorusGeometry(1.8, 0.18, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0x7c5cff }),
  );
  portal.position.set(portalPos.x, 2, portalPos.z);
  portal.rotation.y = Math.PI / 2;
  portal.name = 'portal';
  group.add(portal);
  const portalCore = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 32),
    new THREE.MeshBasicMaterial({ color: 0x2a1a66, transparent: true, opacity: 0.75, side: THREE.DoubleSide }),
  );
  portalCore.position.copy(portal.position);
  portalCore.rotation.y = Math.PI / 2;
  group.add(portalCore);
  const portalLight = new THREE.PointLight(0x7c5cff, 50, 14, 1.8);
  portalLight.position.set(portalPos.x, 2.5, portalPos.z);
  group.add(portalLight);

  return { group, rects, shrinePos, portalPos };
}
