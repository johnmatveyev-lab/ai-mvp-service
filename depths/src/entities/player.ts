import * as THREE from 'three';
import { CFG } from '../config';
import type { Ctx } from '../core/ctx';
import { moveCollide } from '../core/ctx';
import { WEAPONS, WeaponId } from '../combat/weapons';
import { runStore } from '../state/run';
import { metaStore } from '../state/meta';
import { sfx } from '../audio/sfx';

export class Player {
  group = new THREE.Group();
  pos = new THREE.Vector3();
  facing = 0; // radians, world XZ
  hp = CFG.PLAYER_HP;
  maxHp = CFG.PLAYER_HP;
  dead = false;

  dodgeCharges = 1;
  maxDodges = 1;
  private dodgeTimer = 0;
  private dodgeRecharge = 0;
  private dodgeDir = new THREE.Vector3();
  iframes = 0;
  private attackCd = 0;
  comboStep = 0;
  private comboTimer = 0;
  abilityCd = 0;
  shieldTimer = 0; // Ember Ward: 0 = shield up
  private dodgeDmgTimer = 0;
  private regenAcc = 0;
  private swingAnim = 0;
  private bodyMat: THREE.MeshStandardMaterial;
  private weaponMesh: THREE.Mesh;
  private armPivot = new THREE.Group();
  private moving = false;
  private bobT = 0;

  constructor() {
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.55 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.7, 6, 12), this.bodyMat);
    body.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), this.bodyMat);
    head.position.y = 1.75;
    const cloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a2f4a, roughness: 0.9 }),
    );
    cloak.position.set(0, 0.85, 0.12);
    this.weaponMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.2, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xb8c4d4, emissive: 0x4466aa, emissiveIntensity: 0.35, roughness: 0.3 }),
    );
    this.weaponMesh.position.set(0.55, 0, 0.25);
    this.weaponMesh.rotation.z = -0.5;
    this.armPivot.position.y = 1.2;
    this.armPivot.add(this.weaponMesh);
    this.group.add(body, head, cloak, this.armPivot);
  }

  applyMeta() {
    const meta = metaStore.getState();
    this.maxHp = CFG.PLAYER_HP + meta.level('hp') * 20;
    this.hp = this.maxHp;
    this.maxDodges = 1 + meta.level('dodge');
    this.dodgeCharges = this.maxDodges;
    this.dead = false;
  }

  boonCount(id: string): number {
    return runStore.getState().boons.filter((b) => b === id).length;
  }

  get weapon() {
    return WEAPONS[runStore.getState().weapon];
  }

  setWeapon(_id: WeaponId) {
    const w = this.weapon;
    const mat = this.weaponMesh.material as THREE.MeshStandardMaterial;
    if (w.id === 'hammer') { this.weaponMesh.scale.set(2.2, 0.85, 2.2); mat.emissive.setHex(0xaa4422); }
    else if (w.id === 'daggers') { this.weaponMesh.scale.set(0.8, 0.6, 0.8); mat.emissive.setHex(0x44aa66); }
    else if (w.id === 'wand') { this.weaponMesh.scale.set(0.7, 0.9, 0.7); mat.emissive.setHex(0x9d5cff); }
    else { this.weaponMesh.scale.set(1, 1, 1); mat.emissive.setHex(0x4466aa); }
  }

  damageMultiplier(): number {
    let m = 1 + metaStore.getState().level('dmg') * 0.1;
    if (this.boonCount('rage') && this.hp < this.maxHp * 0.5) m *= 1.25;
    if (this.dodgeDmgTimer > 0) m *= 1.5;
    return m;
  }

  moveSpeed(): number {
    return CFG.PLAYER_SPEED * (1 + this.boonCount('speed') * 0.12);
  }

  get dodging(): boolean {
    return this.dodgeTimer > 0;
  }

  update(dt: number, ctx: Ctx) {
    if (this.dead) return;

    this.iframes = Math.max(0, this.iframes - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.abilityCd = Math.max(0, this.abilityCd - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    this.dodgeDmgTimer = Math.max(0, this.dodgeDmgTimer - dt);
    this.swingAnim = Math.max(0, this.swingAnim - dt * 4);
    if (this.comboTimer === 0) this.comboStep = 0;
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);

    // Regen boon
    const regen = this.boonCount('regen');
    if (regen > 0 && this.hp < this.maxHp) {
      this.regenAcc += regen * dt;
      if (this.regenAcc >= 1) {
        this.hp = Math.min(this.maxHp, this.hp + Math.floor(this.regenAcc));
        this.regenAcc %= 1;
      }
    }

    // Dodge recharge
    if (this.dodgeCharges < this.maxDodges) {
      this.dodgeRecharge += dt;
      if (this.dodgeRecharge >= CFG.DODGE_COOLDOWN) {
        this.dodgeRecharge = 0;
        this.dodgeCharges++;
      }
    }

    const axis = ctx.input.moveAxis();
    this.moving = axis.x !== 0 || axis.z !== 0;

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      moveCollide(this.pos, this.dodgeDir.x * CFG.DODGE_SPEED * dt, this.dodgeDir.z * CFG.DODGE_SPEED * dt, CFG.PLAYER_RADIUS, ctx.walkRects, ctx.combatRect);
      if (this.boonCount('firetrail') > 0 && Math.random() < 0.5) {
        ctx.spawnFireZone(this.pos.clone(), 1.1, 12 * this.boonCount('firetrail'), 2.2, true);
      }
    } else {
      const slow = this.swingAnim > 0 && !this.weapon.ranged ? CFG.ATTACK_MOVE_SLOW : 1;
      const sp = this.moveSpeed() * slow;
      moveCollide(this.pos, axis.x * sp * dt, axis.z * sp * dt, CFG.PLAYER_RADIUS, ctx.walkRects, ctx.combatRect);

      if (ctx.input.pressed('Space') && this.dodgeCharges > 0) {
        this.dodgeCharges--;
        this.dodgeTimer = CFG.DODGE_TIME;
        this.iframes = Math.max(this.iframes, CFG.DODGE_IFRAMES);
        this.dodgeDir.set(axis.x, 0, axis.z);
        if (this.dodgeDir.lengthSq() < 0.01) this.dodgeDir.set(Math.cos(this.facing), 0, Math.sin(this.facing));
        this.dodgeDir.normalize();
        this.dodgeDmgTimer = this.boonCount('dodgedmg') ? 2 : 0;
        sfx.play('dodge');
        ctx.fx.burst(this.pos, 0x7c5cff, 8, 4, 2);
      }
    }

    // Face the aim point
    const aim = ctx.aimPoint();
    this.facing = Math.atan2(aim.z - this.pos.z, aim.x - this.pos.x);

    // Attacks
    if (ctx.input.mouseDown && this.attackCd === 0 && this.dodgeTimer <= 0) {
      this.doAttack(ctx);
    }
    if (ctx.input.pressed('ShiftLeft') && this.abilityCd === 0 && this.dodgeTimer <= 0) {
      this.doAbility(ctx);
    }

    // Visuals
    this.group.position.copy(this.pos);
    this.group.rotation.y = -this.facing + Math.PI / 2;
    this.bobT += dt * (this.moving ? 11 : 2.5);
    this.group.position.y = Math.abs(Math.sin(this.bobT)) * (this.moving ? 0.09 : 0.02);
    this.group.rotation.x = this.moving ? 0.08 : 0;
    if (this.dodgeTimer > 0) {
      this.group.rotation.x = (1 - this.dodgeTimer / CFG.DODGE_TIME) * Math.PI * 2;
    }
    this.armPivot.rotation.y = -this.swingAnim * (this.comboStep % 2 === 0 ? 2.4 : -2.4);
    this.armPivot.rotation.x = this.swingAnim * 0.8;
    this.bodyMat.emissive.setHex(this.iframes > 0 && this.dodgeTimer <= 0 ? 0x552222 : 0x000000);
  }

  private meleeHit(ctx: Ctx, damage: number, arc: number, range: number, knockback: number) {
    let hitAny = false;
    for (const e of ctx.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.radius) continue;
      let da = Math.atan2(dz, dx) - this.facing;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      if (Math.abs(da) > arc / 2) continue;
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      this.dealDamage(ctx, e, damage, dir, knockback);
      hitAny = true;
    }
    return hitAny;
  }

  // Central player-damage pipeline: crit, boons, lifesteal, chain lightning.
  dealDamage(ctx: Ctx, e: import('./enemies').Enemy, base: number, dir: THREE.Vector3, knockback: number, allowChain = true) {
    const critChance = this.boonCount('crit') * 0.15;
    const crit = Math.random() < critChance;
    let dmg = base * this.damageMultiplier() * (crit ? 2 : 1);
    e.takeDamage(dmg, ctx, dir, knockback, crit);

    if (this.boonCount('frost') > 0) e.applySlow(0.25, 2);
    if (this.boonCount('exec') > 0 && !e.isBoss && e.alive && e.hp < e.maxHp * 0.15) {
      e.takeDamage(e.hp + 1, ctx, dir, knockback, false);
    }
    const ls = this.boonCount('lifesteal');
    if (ls > 0 && this.hp < this.maxHp) {
      const heal = dmg * 0.06 * ls;
      this.hp = Math.min(this.maxHp, this.hp + heal);
      if (heal >= 1) ctx.fx.damageNumber(this.pos, heal, false, true);
    }
    const chains = this.boonCount('chain');
    if (chains > 0 && allowChain) {
      let nearest: import('./enemies').Enemy | null = null;
      let nd = 7;
      for (const o of ctx.enemies) {
        if (!o.alive || o === e) continue;
        const d = o.pos.distanceTo(e.pos);
        if (d < nd) { nd = d; nearest = o; }
      }
      if (nearest) {
        ctx.fx.burst(nearest.pos, 0x7cd4ff, 10, 5, 4);
        this.dealDamage(ctx, nearest, base * 0.4 * chains, dir, 2, false);
      }
    }
  }

  private doAttack(ctx: Ctx) {
    const w = this.weapon;
    this.comboStep = this.comboTimer > 0 ? (this.comboStep + 1) % 3 : 0;
    this.comboTimer = CFG.COMBO_WINDOW;
    const mult = w.comboMult[this.comboStep];
    const finisher = this.comboStep === 2;
    this.attackCd = w.cooldown * (finisher ? 1.35 : 1);
    this.swingAnim = 1;
    sfx.play(w.ranged ? 'shoot' : 'swing');

    if (w.ranged) {
      const dir = new THREE.Vector3(Math.cos(this.facing), 0, Math.sin(this.facing));
      const spread = finisher ? 3 : 1;
      for (let i = 0; i < spread; i++) {
        const a = this.facing + (i - (spread - 1) / 2) * 0.16;
        ctx.spawnProjectile({
          pos: this.pos.clone().setY(1.1).addScaledVector(dir, 0.6),
          dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
          speed: 20, damage: w.damage * mult * this.damageMultiplier() / (finisher ? 2 : 1),
          fromPlayer: true, color: 0x9d5cff,
        });
      }
    } else {
      const hit = this.meleeHit(ctx, w.damage * mult, w.arc * (finisher ? 1.3 : 1), w.range * (finisher ? 1.15 : 1), w.knockback * (finisher ? 1.6 : 1));
      if (hit && finisher && this.boonCount('aoe') > 0) {
        ctx.fx.burst(this.pos, 0xffd23c, 20, 8, 3);
        this.meleeHit(ctx, w.damage * 0.7, Math.PI * 2, w.range * 1.8, w.knockback);
      }
      // small lunge forward
      moveCollide(this.pos, Math.cos(this.facing) * 0.35, Math.sin(this.facing) * 0.35, CFG.PLAYER_RADIUS, ctx.walkRects, ctx.combatRect);
    }
  }

  private doAbility(ctx: Ctx) {
    const w = this.weapon;
    this.abilityCd = CFG.ABILITY_COOLDOWN;
    this.swingAnim = 1;
    sfx.play('slam');
    ctx.fx.doShake(0.3);
    const dmg = w.damage * 2 * this.damageMultiplier();
    if (w.id === 'sword') {
      ctx.fx.burst(this.pos, 0x8ab4ff, 26, 9, 4);
      this.meleeHit(ctx, dmg, Math.PI * 2, w.range * 1.5, w.knockback * 1.5);
    } else if (w.id === 'hammer') {
      ctx.fx.burst(this.pos, 0xff8a3c, 32, 10, 5);
      ctx.fx.doHitstop(0.08);
      this.meleeHit(ctx, dmg * 1.2, Math.PI * 2, w.range * 2, w.knockback * 2);
    } else if (w.id === 'daggers') {
      const dir = new THREE.Vector3(Math.cos(this.facing), 0, Math.sin(this.facing));
      this.meleeHit(ctx, dmg, w.arc * 1.5, 4.5, 2);
      moveCollide(this.pos, dir.x * 4.5, dir.z * 4.5, CFG.PLAYER_RADIUS, ctx.walkRects, ctx.combatRect);
      this.iframes = Math.max(this.iframes, 0.25);
      ctx.fx.burst(this.pos, 0x5ce87c, 16, 7, 3);
    } else {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.spawnProjectile({
          pos: this.pos.clone().setY(1.1), dir: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
          speed: 16, damage: w.damage * this.damageMultiplier(), fromPlayer: true, color: 0xc09aff,
        });
      }
    }
  }
}
