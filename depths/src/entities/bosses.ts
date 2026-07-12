import * as THREE from 'three';
import { Enemy } from './enemies';
import type { Ctx } from '../core/ctx';
import { moveCollide } from '../core/ctx';
import { sfx } from '../audio/sfx';
import { CFG } from '../config';

// Ground AoE that detonates after a delay (used by both bosses).
export interface GroundAoe {
  ring: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  timer: number;
  damage: number;
}

export abstract class Boss extends Enemy {
  abstract bossName: string;
  aoes: GroundAoe[] = [];
  protected phase = 1;
  protected actTimer = 2;

  spawnAoe(ctx: Ctx, pos: THREE.Vector3, radius: number, delay: number, damage: number) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.1, radius, 28),
      new THREE.MeshBasicMaterial({ color: 0xff3c3c, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.07, pos.z);
    ctx.scene.add(ring);
    this.aoes.push({ ring, pos: pos.clone(), radius, timer: delay, damage });
  }

  updateAoes(dt: number, ctx: Ctx) {
    for (let i = this.aoes.length - 1; i >= 0; i--) {
      const a = this.aoes[i];
      a.timer -= dt;
      (a.ring.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.4 * Math.max(0, 1 - a.timer);
      if (a.timer <= 0) {
        ctx.fx.burst(a.pos, 0xff5a3c, 20, 8, 6);
        ctx.fx.doShake(0.3);
        sfx.play('slam');
        if (ctx.player.pos.distanceTo(a.pos) < a.radius + 0.3 ) {
          ctx.damagePlayer(a.damage, a.pos);
        }
        ctx.scene.remove(a.ring);
        a.ring.geometry.dispose();
        this.aoes.splice(i, 1);
      }
    }
  }

  protected clearAoes(ctx: Ctx) {
    for (const a of this.aoes) {
      ctx.scene.remove(a.ring);
      a.ring.geometry.dispose();
    }
    this.aoes = [];
  }

  dispose(ctx: Ctx) {
    this.clearAoes(ctx);
    super.dispose(ctx);
  }
}

// Boss 1 — The Mawkeeper: slow stalker, ground eruptions, summons adds.
export class Mawkeeper extends Boss {
  bossName = 'THE MAWKEEPER';
  onSummon: ((ctx: Ctx, pos: THREE.Vector3) => void) | null = null;
  private jaw: THREE.Mesh | null = null;

  constructor(floorScale: number) {
    super('brute', floorScale * 5.2);
    this.isBoss = true;
    this.radius = 1.5;
    this.group.clear();
    this.bodyMats = [];
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), this.mat(0x5a3a30));
    body.position.y = 1.5;
    body.scale.y = 1.15;
    this.jaw = new THREE.Mesh(new THREE.ConeGeometry(1, 1.2, 8), this.mat(0x3a2018, 0xff4422, 0.6));
    this.jaw.position.set(0, 1, 0.9);
    this.jaw.rotation.x = 1.9;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.18), this.mat(0xffffff, 0xff2200, 2));
    eyeL.position.set(-0.5, 2.2, 0.95);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.5;
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.9, 5), this.mat(0x2a1a12));
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 1.1, 2.4, Math.sin(a) * 1.1);
      spike.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
      this.group.add(spike);
    }
    this.group.add(body, this.jaw, eyeL, eyeR);
  }

  update(dt: number, ctx: Ctx) {
    if (!this.alive) return;
    this.updateAoes(dt, ctx);
    this.flashT = Math.max(0, this.flashT - dt);
    for (const m of this.bodyMats) {
      if (this.flashT > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 3; }
    }

    if (this.hp < this.maxHp * 0.5 && this.phase === 1) {
      this.phase = 2;
      sfx.play('boss');
      ctx.fx.doShake(CFG.SHAKE_BOSS);
      ctx.fx.burst(this.pos, 0xff4422, 40, 12, 8);
    }

    const toP = ctx.player.pos.clone().sub(this.pos).setY(0);
    const dist = toP.length();
    const dirP = dist > 0.01 ? toP.normalize() : new THREE.Vector3(1, 0, 0);
    this.facing = Math.atan2(dirP.z, dirP.x);

    // stalk the player
    const sp = (this.phase === 2 ? 3.1 : 2.3) * this.slowMult;
    moveCollide(this.pos, dirP.x * sp * dt, dirP.z * sp * dt, this.radius, ctx.walkRects, ctx.combatRect);

    this.actTimer -= dt;
    if (this.actTimer <= 0) {
      const roll = ctx.rng.next();
      const aoeDmg = this.def.damage * 0.9;
      if (roll < 0.45) {
        // eruption line toward player
        for (let i = 1; i <= 4; i++) {
          this.spawnAoe(ctx, this.pos.clone().addScaledVector(dirP, i * 2.4), 1.7, 0.7 + i * 0.16, aoeDmg);
        }
      } else if (roll < 0.75) {
        // ring around player
        for (let i = 0; i < (this.phase === 2 ? 6 : 4); i++) {
          const a = ctx.rng.next() * Math.PI * 2;
          const r = ctx.rng.range(0, 3.4);
          this.spawnAoe(ctx, ctx.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)), 1.6, 1, aoeDmg);
        }
      } else if (this.onSummon && ctx.enemies.length < 6) {
        sfx.play('boss');
        for (let i = 0; i < (this.phase === 2 ? 3 : 2); i++) {
          const a = ctx.rng.next() * Math.PI * 2;
          this.onSummon(ctx, this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3, 0, Math.sin(a) * 3)));
        }
      }
      // melee chomp when close
      if (dist < 2.8) {
        ctx.damagePlayer(this.def.damage, this.pos);
        ctx.fx.doShake(0.35);
      }
      this.actTimer = this.phase === 2 ? 1.6 : 2.3;
    }

    this.bobT += dt * 3;
    this.group.position.copy(this.pos);
    this.group.position.y = Math.sin(this.bobT) * 0.12;
    this.group.rotation.y = -this.facing + Math.PI / 2;
    if (this.jaw) this.jaw.rotation.x = 1.9 + Math.sin(this.bobT * 2) * 0.25;
  }
}

// Boss 2 — The Hollow King: teleports, radial + spiral bullet patterns.
export class HollowKing extends Boss {
  bossName = 'THE HOLLOW KING';
  private tpCooldown = 3;
  private spiralA = 0;

  constructor(floorScale: number) {
    super('warden', floorScale * 4.6);
    this.isBoss = true;
    this.radius = 0.9;
    this.group.clear();
    this.bodyMats = [];
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.9, 2.6, 7), this.mat(0x1a1428, 0x7c5cff, 0.25));
    robe.position.y = 1.3;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), this.mat(0x0c0a14, 0x9d7cff, 0.7));
    head.position.y = 2.9;
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 6, 5), this.mat(0xffd23c, 0xaa8822, 1));
    crown.position.y = 3.25;
    crown.rotation.x = Math.PI / 2;
    this.group.add(robe, head, crown);
    const light = new THREE.PointLight(0x9d7cff, 25, 10, 1.8);
    light.position.y = 2.5;
    this.group.add(light);
  }

  update(dt: number, ctx: Ctx) {
    if (!this.alive) return;
    this.updateAoes(dt, ctx);
    this.flashT = Math.max(0, this.flashT - dt);
    for (const m of this.bodyMats) {
      if (this.flashT > 0) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 3; }
    }

    if (this.hp < this.maxHp * 0.5 && this.phase === 1) {
      this.phase = 2;
      sfx.play('boss');
      ctx.fx.doShake(CFG.SHAKE_BOSS);
    }

    const toP = ctx.player.pos.clone().sub(this.pos).setY(0);
    const dist = toP.length();
    const dirP = dist > 0.01 ? toP.clone().normalize() : new THREE.Vector3(1, 0, 0);
    this.facing = Math.atan2(dirP.z, dirP.x);

    // drift slowly, teleport away when approached or on cooldown
    moveCollide(this.pos, dirP.x * 1.1 * dt, dirP.z * 1.1 * dt, this.radius, ctx.walkRects, ctx.combatRect);
    this.tpCooldown -= dt;
    if (this.tpCooldown <= 0 || (dist < 3 && this.tpCooldown < 1.5)) {
      this.teleport(ctx);
      this.tpCooldown = this.phase === 2 ? 3.2 : 4.5;
    }

    this.actTimer -= dt;
    if (this.actTimer <= 0) {
      const roll = ctx.rng.next();
      const pdmg = this.def.damage * 0.75;
      const origin = this.pos.clone().setY(1.4);
      if (roll < 0.4) {
        // radial burst
        const n = this.phase === 2 ? 14 : 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + this.spiralA;
          ctx.spawnProjectile({ pos: origin, dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), speed: 7.5, damage: pdmg, fromPlayer: false, color: 0x9d7cff, life: 4 });
        }
        sfx.play('shoot');
      } else if (roll < 0.75) {
        // aimed triple volley
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2(dirP.z, dirP.x) + i * 0.22;
          ctx.spawnProjectile({ pos: origin, dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), speed: 11, damage: pdmg, fromPlayer: false, color: 0xc09aff, life: 4 });
        }
        sfx.play('shoot');
      } else {
        // AoEs under and around the player
        this.spawnAoe(ctx, ctx.player.pos.clone(), 2, 0.9, this.def.damage);
        if (this.phase === 2) {
          for (let i = 0; i < 3; i++) {
            const a = ctx.rng.next() * Math.PI * 2;
            this.spawnAoe(ctx, ctx.player.pos.clone().add(new THREE.Vector3(Math.cos(a) * 2.5, 0, Math.sin(a) * 2.5)), 1.6, 1.2, this.def.damage * 0.7);
          }
        }
      }
      this.spiralA += 0.35;
      this.actTimer = this.phase === 2 ? 1.1 : 1.7;
    }

    this.bobT += dt * 2;
    this.group.position.copy(this.pos);
    this.group.position.y = 0.15 + Math.sin(this.bobT) * 0.15;
    this.group.rotation.y = -this.facing + Math.PI / 2;
  }

  private teleport(ctx: Ctx) {
    ctx.fx.burst(this.pos, 0x9d7cff, 24, 8, 5);
    const rect = ctx.combatRect ?? ctx.walkRects[0];
    for (let tries = 0; tries < 12; tries++) {
      const x = rect.x + ctx.rng.range(-rect.w / 2 + 2, rect.w / 2 - 2);
      const z = rect.z + ctx.rng.range(-rect.d / 2 + 2, rect.d / 2 - 2);
      if (Math.hypot(x - ctx.player.pos.x, z - ctx.player.pos.z) > 6) {
        this.pos.set(x, 0, z);
        break;
      }
    }
    ctx.fx.burst(this.pos, 0x9d7cff, 24, 8, 5);
    sfx.play('dodge');
  }
}
