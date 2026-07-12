import * as THREE from 'three';
import { CFG } from '../config';
import type { Ctx } from '../core/ctx';
import { moveCollide } from '../core/ctx';
import { sfx } from '../audio/sfx';

export type EnemyType = 'shambler' | 'spitter' | 'skitterer' | 'brute' | 'warden' | 'wisp';

interface EnemyDef {
  hp: number; damage: number; speed: number; radius: number; embers: number;
  color: number; attackRange: number; attackCd: number; alertRange: number;
}

const DEFS: Record<EnemyType, EnemyDef> = {
  shambler: { hp: 40, damage: 12, speed: 2.6, radius: 0.55, embers: 4, color: 0x6a8f5f, attackRange: 1.6, attackCd: 1.3, alertRange: 11 },
  spitter: { hp: 26, damage: 10, speed: 3.2, radius: 0.45, embers: 5, color: 0xa05fa0, attackRange: 10, attackCd: 2.1, alertRange: 14 },
  skitterer: { hp: 12, damage: 7, speed: 6.4, radius: 0.35, embers: 2, color: 0xc8b45a, attackRange: 1.1, attackCd: 0.9, alertRange: 13 },
  brute: { hp: 110, damage: 26, speed: 2.2, radius: 0.85, embers: 12, color: 0xb05540, attackRange: 2.6, attackCd: 2.6, alertRange: 10 },
  warden: { hp: 80, damage: 16, speed: 2.9, radius: 0.65, embers: 10, color: 0x5a7fc8, attackRange: 1.9, attackCd: 1.6, alertRange: 12 },
  wisp: { hp: 16, damage: 22, speed: 4.2, radius: 0.4, embers: 6, color: 0x4adbc8, attackRange: 1.4, attackCd: 1, alertRange: 15 },
};

type AIState = 'idle' | 'alert' | 'windup' | 'attack' | 'recover';

export class Enemy {
  group = new THREE.Group();
  pos = new THREE.Vector3();
  hp: number;
  maxHp: number;
  alive = true;
  radius: number;
  isBoss = false;
  eliteMult = 1;
  def: EnemyDef;

  protected state: AIState = 'idle';
  protected stateT = 0;
  protected attackTimer = 0;
  protected flashT = 0;
  protected knockVel = new THREE.Vector3();
  protected slowMult = 1;
  protected slowT = 0;
  protected bodyMats: THREE.MeshStandardMaterial[] = [];
  protected telegraph: THREE.Mesh | null = null;
  protected facing = 0;
  protected bobT = Math.random() * 6;
  private windupDir = new THREE.Vector3();

  constructor(public type: EnemyType, floorScale: number, elite = false) {
    this.def = DEFS[type];
    this.eliteMult = elite ? 2.2 : 1;
    this.maxHp = Math.round(this.def.hp * floorScale * this.eliteMult);
    this.hp = this.maxHp;
    this.radius = this.def.radius * (elite ? 1.3 : 1);
    this.buildMesh(elite);
  }

  protected mat(color: number, emissive = 0x000000, ei = 0): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, emissive, emissiveIntensity: ei });
    this.bodyMats.push(m);
    return m;
  }

  protected buildMesh(elite: boolean) {
    const c = this.def.color;
    const s = elite ? 1.3 : 1;
    let body: THREE.Mesh;
    switch (this.type) {
      case 'shambler':
        body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42 * s, 0.6 * s, 4, 8), this.mat(c));
        body.position.y = 0.9 * s;
        this.group.add(body);
        break;
      case 'spitter': {
        body = new THREE.Mesh(new THREE.ConeGeometry(0.45 * s, 1.3 * s, 6), this.mat(c));
        body.position.y = 0.75 * s;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15 * s), this.mat(0xffffff, 0xff44aa, 1));
        eye.position.set(0, 1.1 * s, 0.3 * s);
        this.group.add(body, eye);
        break;
      }
      case 'skitterer': {
        body = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 8, 6), this.mat(c));
        body.position.y = 0.4 * s;
        body.scale.y = 0.6;
        for (let i = 0; i < 4; i++) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.02, 0.5 * s), this.mat(c));
          const a = (i / 4) * Math.PI * 2 + 0.4;
          leg.position.set(Math.cos(a) * 0.3 * s, 0.2 * s, Math.sin(a) * 0.3 * s);
          leg.rotation.z = Math.cos(a) * 0.7;
          leg.rotation.x = Math.sin(a) * 0.7;
          this.group.add(leg);
        }
        this.group.add(body);
        break;
      }
      case 'brute': {
        body = new THREE.Mesh(new THREE.BoxGeometry(1.2 * s, 1.5 * s, 0.9 * s), this.mat(c));
        body.position.y = 0.95 * s;
        const fistL = new THREE.Mesh(new THREE.SphereGeometry(0.32 * s, 8, 6), this.mat(c));
        fistL.position.set(-0.8 * s, 0.6 * s, 0.2 * s);
        const fistR = fistL.clone();
        fistR.position.x = 0.8 * s;
        this.group.add(body, fistL, fistR);
        break;
      }
      case 'warden': {
        body = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * s, 0.55 * s, 1.6 * s, 6), this.mat(c));
        body.position.y = 0.9 * s;
        const shield = new THREE.Mesh(
          new THREE.BoxGeometry(1.5 * s, 1.7 * s, 0.12),
          this.mat(0x8aa4d4, 0x3355aa, 0.5),
        );
        shield.position.set(0, 0.95 * s, 0.55 * s);
        this.group.add(body, shield);
        break;
      }
      case 'wisp': {
        body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 * s, 0), this.mat(c, c, 0.9));
        body.position.y = 1.2;
        this.group.add(body);
        const light = new THREE.PointLight(c, 8, 5, 2);
        light.position.y = 1.2;
        this.group.add(light);
        break;
      }
    }
    if (elite) {
      const crown = new THREE.Mesh(
        new THREE.TorusGeometry(0.4 * s, 0.06, 6, 12),
        this.mat(0xffd23c, 0xffd23c, 0.8),
      );
      crown.rotation.x = Math.PI / 2;
      crown.position.y = 2 * s;
      this.group.add(crown);
    }
  }

  applySlow(frac: number, dur: number) {
    this.slowMult = 1 - frac;
    this.slowT = dur;
  }

  takeDamage(amount: number, ctx: Ctx, dir?: THREE.Vector3, knockback = 4, crit = false) {
    if (!this.alive) return;
    if (dir) amount *= this.frontalReduction(dir);
    this.hp -= amount;
    this.flashT = 0.12;
    ctx.fx.damageNumber(this.pos, amount, crit);
    ctx.fx.burst(this.pos, this.def.color, 6, 5, 3);
    if (dir && !this.isBoss) this.knockVel.addScaledVector(dir, knockback);
    sfx.play('hit');
    if (this.hp <= 0) {
      this.die(ctx);
    } else {
      ctx.fx.doHitstop(CFG.HITSTOP_HIT);
      ctx.fx.doShake(CFG.SHAKE_HIT);
    }
  }

  protected die(ctx: Ctx) {
    this.alive = false;
    ctx.fx.doHitstop(CFG.HITSTOP_KILL);
    ctx.fx.doShake(CFG.SHAKE_HIT * 1.6);
    ctx.fx.burst(this.pos, this.def.color, 22, 8, 5);
    ctx.fx.burst(this.pos, 0xff9a3c, 8, 5, 6);
    sfx.play('kill');
    if (this.type === 'wisp') {
      // death explosion — hurts the player if close
      sfx.play('explode');
      ctx.fx.burst(this.pos, 0x4adbc8, 30, 10, 6);
      ctx.fx.doShake(0.4);
      if (ctx.player.pos.distanceTo(this.pos) < 2.6) {
        ctx.damagePlayer(this.def.damage, this.pos);
      }
    }
    this.clearTelegraph(ctx);
    ctx.onEnemyKilled(this);
  }

  protected showTelegraph(ctx: Ctx, radius: number, color = 0xff3c3c) {
    this.clearTelegraph(ctx);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.82, radius, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.pos.x, 0.06, this.pos.z);
    ctx.scene.add(ring);
    this.telegraph = ring;
  }

  protected clearTelegraph(ctx: Ctx) {
    if (this.telegraph) {
      ctx.scene.remove(this.telegraph);
      this.telegraph.geometry.dispose();
      this.telegraph = null;
    }
  }

  update(dt: number, ctx: Ctx) {
    if (!this.alive) return;
    this.stateT += dt;
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.flashT = Math.max(0, this.flashT - dt);
    if (this.slowT > 0) {
      this.slowT -= dt;
      if (this.slowT <= 0) this.slowMult = 1;
    }
    for (const m of this.bodyMats) {
      m.emissiveIntensity = this.flashT > 0 ? 3 : (this.type === 'wisp' ? 0.9 : m.emissiveIntensity > 1 ? 1 : m.emissiveIntensity);
      if (this.flashT > 0) m.emissive.setHex(0xffffff);
      else if (this.type === 'wisp') m.emissive.setHex(this.def.color);
      else m.emissive.setHex(m.userData?.baseEmissive ?? 0x000000);
    }

    // knockback decay
    if (this.knockVel.lengthSq() > 0.01) {
      moveCollide(this.pos, this.knockVel.x * dt, this.knockVel.z * dt, this.radius, ctx.walkRects, ctx.combatRect);
      this.knockVel.multiplyScalar(Math.max(0, 1 - dt * 8));
    }

    const toPlayer = ctx.player.pos.clone().sub(this.pos);
    toPlayer.y = 0;
    const dist = toPlayer.length();
    const dirP = dist > 0.01 ? toPlayer.clone().divideScalar(dist) : new THREE.Vector3(1, 0, 0);

    switch (this.state) {
      case 'idle':
        if (dist < this.def.alertRange) this.setState('alert');
        break;
      case 'alert': {
        this.facing = Math.atan2(dirP.z, dirP.x);
        this.chase(dt, ctx, dirP, dist);
        if (this.attackTimer === 0 && this.inAttackRange(dist)) {
          this.startWindup(ctx, dirP);
        }
        break;
      }
      case 'windup':
        if (this.stateT >= this.windupTime()) {
          this.executeAttack(ctx, dist);
          this.setState('recover');
        }
        break;
      case 'recover':
        if (this.stateT > this.recoverTime()) {
          this.attackTimer = this.def.attackCd;
          this.setState('alert');
        }
        break;
    }

    // separation from other enemies (cheap swarm behavior)
    for (const o of ctx.enemies) {
      if (o === this || !o.alive) continue;
      const d = this.pos.distanceTo(o.pos);
      const min = this.radius + o.radius;
      if (d < min && d > 0.001) {
        const push = this.pos.clone().sub(o.pos).normalize().multiplyScalar((min - d) * 0.5);
        moveCollide(this.pos, push.x, push.z, this.radius, ctx.walkRects, ctx.combatRect);
      }
    }

    this.bobT += dt * 5;
    this.group.position.copy(this.pos);
    if (this.type === 'wisp') this.group.position.y = Math.sin(this.bobT) * 0.25;
    else this.group.position.y = 0;
    this.group.rotation.y = -this.facing + Math.PI / 2;
    if (this.telegraph) this.telegraph.position.set(this.pos.x, 0.06, this.pos.z);
  }

  protected inAttackRange(dist: number): boolean {
    if (this.type === 'spitter') return dist < this.def.attackRange && dist > 3;
    return dist < this.def.attackRange + this.radius;
  }

  protected chase(dt: number, ctx: Ctx, dirP: THREE.Vector3, dist: number) {
    const sp = this.def.speed * this.slowMult;
    if (this.type === 'spitter') {
      // keep distance: retreat if close, approach if far
      let move = new THREE.Vector3();
      if (dist < 6) move.copy(dirP).negate();
      else if (dist > 9) move.copy(dirP);
      else move.set(-dirP.z, 0, dirP.x).multiplyScalar(Math.sin(this.bobT * 0.3)); // strafe
      moveCollide(this.pos, move.x * sp * dt, move.z * sp * dt, this.radius, ctx.walkRects, ctx.combatRect);
    } else if (this.type === 'skitterer') {
      // weave toward player
      const weave = new THREE.Vector3(-dirP.z, 0, dirP.x).multiplyScalar(Math.sin(this.bobT * 1.7) * 0.6);
      const m = dirP.clone().add(weave).normalize();
      moveCollide(this.pos, m.x * sp * dt, m.z * sp * dt, this.radius, ctx.walkRects, ctx.combatRect);
    } else {
      moveCollide(this.pos, dirP.x * sp * dt, dirP.z * sp * dt, this.radius, ctx.walkRects, ctx.combatRect);
    }
  }

  protected windupTime(): number {
    switch (this.type) {
      case 'brute': return 0.85;
      case 'warden': return 0.5;
      case 'spitter': return 0.55;
      case 'wisp': return 0.7;
      default: return 0.4;
    }
  }
  protected recoverTime(): number {
    return this.type === 'brute' ? 0.8 : 0.35;
  }

  protected startWindup(ctx: Ctx, dirP: THREE.Vector3) {
    this.setState('windup');
    this.windupDir.copy(dirP);
    if (this.type === 'brute') {
      this.showTelegraph(ctx, this.def.attackRange + 1);
      sfx.play('deny');
    } else if (this.type === 'wisp') {
      this.showTelegraph(ctx, 2.6, 0x4adbc8);
    }
  }

  protected executeAttack(ctx: Ctx, dist: number) {
    const dmg = this.def.damage * this.eliteMult;
    switch (this.type) {
      case 'spitter': {
        const aim = ctx.player.pos.clone().sub(this.pos).setY(0).normalize();
        ctx.spawnProjectile({
          pos: this.pos.clone().setY(1.1), dir: aim, speed: 9.5, damage: dmg, fromPlayer: false, color: 0xd45fd4,
        });
        sfx.play('shoot');
        break;
      }
      case 'brute': {
        this.clearTelegraph(ctx);
        sfx.play('slam');
        ctx.fx.doShake(CFG.SHAKE_HURT);
        ctx.fx.burst(this.pos, 0xb05540, 24, 9, 4);
        if (ctx.player.pos.distanceTo(this.pos) < this.def.attackRange + 1) {
          ctx.damagePlayer(dmg, this.pos);
        }
        break;
      }
      case 'wisp': {
        // suicide detonation
        this.clearTelegraph(ctx);
        this.hp = 0;
        this.die(ctx);
        break;
      }
      default: {
        if (dist < this.def.attackRange + this.radius + 0.6) {
          ctx.damagePlayer(dmg, this.pos);
        }
      }
    }
  }

  // Warden takes 80% reduced damage from the front.
  frontalReduction(fromDir: THREE.Vector3): number {
    if (this.type !== 'warden') return 1;
    const face = new THREE.Vector3(Math.cos(this.facing), 0, Math.sin(this.facing));
    // fromDir points from attacker toward the warden
    return face.dot(fromDir) < -0.25 ? 0.2 : 1;
  }

  protected setState(s: AIState) {
    this.state = s;
    this.stateT = 0;
  }

  dispose(ctx: Ctx) {
    this.clearTelegraph(ctx);
    ctx.scene.remove(this.group);
  }
}
