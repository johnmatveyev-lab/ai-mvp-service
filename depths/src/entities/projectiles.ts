import * as THREE from 'three';
import { CFG } from '../config';
import type { Ctx, ProjectileOpts } from '../core/ctx';
import { inRect } from '../world/dungeon';
import { sfx } from '../audio/sfx';

interface Proj {
  active: boolean;
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  damage: number;
  fromPlayer: boolean;
  life: number;
  radius: number;
}

// Fixed-size pool of projectile spheres.
export class ProjectilePool {
  private pool: Proj[] = [];

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(0.18, 8, 8);
    for (let i = 0; i < CFG.MAX_PROJECTILES; i++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({ active: false, mesh, vel: new THREE.Vector3(), damage: 0, fromPlayer: false, life: 0, radius: 0.3 });
    }
  }

  spawn(o: ProjectileOpts) {
    const p = this.pool.find((x) => !x.active);
    if (!p) return;
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.copy(o.pos);
    p.mesh.position.y = o.pos.y || 1;
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(o.color ?? (o.fromPlayer ? 0x9d7cff : 0xff5a3c));
    const scale = (o.radius ?? 0.3) / 0.18;
    p.mesh.scale.setScalar(scale);
    p.vel.copy(o.dir).normalize().multiplyScalar(o.speed);
    p.damage = o.damage;
    p.fromPlayer = o.fromPlayer;
    p.life = o.life ?? 3;
    p.radius = o.radius ?? 0.3;
  }

  update(dt: number, ctx: Ctx) {
    for (const p of this.pool) {
      if (!p.active) continue;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const pos = p.mesh.position;
      let dead = p.life <= 0 || !ctx.walkRects.some((r) => inRect(pos.x, pos.z, r));
      if (!dead) {
        if (p.fromPlayer) {
          for (const e of ctx.enemies) {
            if (!e.alive) continue;
            if (pos.distanceTo(e.pos) < p.radius + e.radius) {
              e.takeDamage(p.damage, ctx, p.vel.clone().normalize());
              dead = true;
              break;
            }
          }
        } else {
          const pl = ctx.player;
          if (!pl.dead && pos.distanceTo(pl.pos) < p.radius + CFG.PLAYER_RADIUS + 0.15) {
            ctx.damagePlayer(p.damage, pos);
            dead = true;
          }
        }
      }
      if (dead) {
        ctx.fx.burst(pos, (p.mesh.material as THREE.MeshBasicMaterial).color.getHex(), 5, 3, 2);
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }

  clear() {
    for (const p of this.pool) { p.active = false; p.mesh.visible = false; }
  }
}

// Ember pickups with magnet attraction.
interface Ember { active: boolean; mesh: THREE.Mesh; value: number; vel: THREE.Vector3; }

export class EmberPool {
  private pool: Ember[] = [];
  magnetRadius = CFG.EMBER_MAGNET_BASE;
  onCollect: (v: number) => void = () => {};

  constructor(scene: THREE.Scene) {
    const geo = new THREE.TetrahedronGeometry(0.22);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff9a3c });
    for (let i = 0; i < 80; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({ active: false, mesh, value: 1, vel: new THREE.Vector3() });
    }
  }

  spawn(pos: THREE.Vector3, total: number) {
    const chunks = Math.min(5, Math.max(1, Math.round(total / 4)));
    const per = Math.max(1, Math.round(total / chunks));
    for (let i = 0; i < chunks; i++) {
      const e = this.pool.find((x) => !x.active);
      if (!e) { this.onCollect(per); continue; } // pool full — auto-collect
      e.active = true;
      e.mesh.visible = true;
      e.mesh.position.copy(pos);
      e.mesh.position.y = 0.5;
      e.value = per;
      const a = Math.random() * Math.PI * 2;
      e.vel.set(Math.cos(a) * 3, 5, Math.sin(a) * 3);
    }
  }

  update(dt: number, playerPos: THREE.Vector3) {
    for (const e of this.pool) {
      if (!e.active) continue;
      // toss physics then settle
      e.vel.y -= 18 * dt;
      e.mesh.position.addScaledVector(e.vel, dt);
      if (e.mesh.position.y < 0.3) {
        e.mesh.position.y = 0.3;
        e.vel.set(0, 0, 0);
      }
      e.mesh.rotation.y += dt * 4;
      const d = e.mesh.position.distanceTo(playerPos);
      if (d < this.magnetRadius) {
        const pull = e.mesh.position.clone().sub(playerPos).normalize().multiplyScalar(-14 * dt * (1.2 - d / this.magnetRadius + 0.3));
        e.mesh.position.add(pull);
      }
      if (d < 0.8) {
        e.active = false;
        e.mesh.visible = false;
        sfx.play('pickup');
        this.onCollect(e.value);
      }
    }
  }

  clear() {
    for (const e of this.pool) { e.active = false; e.mesh.visible = false; }
  }
}
