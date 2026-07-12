import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CFG } from './config';
import { Input } from './core/input';
import { RNG, randomSeed } from './core/rng';
import { FX } from './core/fx';
import type { Ctx, ProjectileOpts } from './core/ctx';
import { generateFloor, roomAt, Floor, Room, Rect } from './world/dungeon';
import { buildFloor, buildHub, BuiltFloor } from './world/builder';
import { themeFor } from './world/themes';
import { Player } from './entities/player';
import { Enemy, EnemyType } from './entities/enemies';
import { Boss, Mawkeeper, HollowKing } from './entities/bosses';
import { ProjectilePool, EmberPool } from './entities/projectiles';
import { HUD, Minimap } from './ui/hud';
import { Menus } from './ui/menus';
import { runStore } from './state/run';
import { metaStore } from './state/meta';
import { WEAPONS, WeaponId } from './combat/weapons';
import { sfx } from './audio/sfx';

type Mode = 'menu' | 'hub' | 'run';

interface FireZone {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  radius: number;
  dps: number;
  dur: number;
  fromPlayer: boolean;
  tick: number;
}

interface WeaponPickup {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  id: WeaponId;
}

class Game {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  usePost = true;

  input: Input;
  fx: FX;
  hud = new HUD();
  minimap = new Minimap();
  menus = new Menus();
  player = new Player();
  projectiles: ProjectilePool;
  embers: EmberPool;

  mode: Mode = 'menu';
  paused = false;
  uiLock = false; // an overlay (boon pick / shop / shrine) is up

  rng = new RNG(randomSeed());
  floor: Floor | null = null;
  built: BuiltFloor | null = null;
  hubGroup: THREE.Group | null = null;
  hubRects: Rect[] = [];
  shrinePos = new THREE.Vector3();
  portalPos = new THREE.Vector3();
  walkRects: Rect[] = [];
  combatRect: Rect | null = null;
  combatRoom: Room | null = null;
  enemies: Enemy[] = [];
  boss: Boss | null = null;
  fireZones: FireZone[] = [];
  weaponPickups: WeaponPickup[] = [];
  stairsPos: THREE.Vector3 | null = null;
  stairsUnlocked = false;
  pendingBoonPicks = 0;
  shopUsed = new Set<number>();
  time = 0;
  firstRun = true;

  private acc = 0;
  private last = performance.now();
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private aimVec = new THREE.Vector3(1, 0, 0);
  private camPos = new THREE.Vector3();

  constructor() {
    const app = document.getElementById('app')!;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    app.insertBefore(this.renderer.domElement, app.firstChild);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.5, 120);
    this.camera.position.set(0, CFG.CAM_HEIGHT, CFG.CAM_BACK);
    this.camera.lookAt(0, 0, 0);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.6, 0.82);
    this.composer.addPass(this.bloomPass);

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setSize(window.innerWidth, window.innerHeight);
    });

    this.input = new Input(this.renderer.domElement);
    this.fx = new FX(this.scene, this.camera);
    this.projectiles = new ProjectilePool(this.scene);
    this.embers = new EmberPool(this.scene);
    this.embers.onCollect = (v) => {
      const bonus = 1 + this.player.boonCount('greed') * 0.4;
      runStore.getState().addEmbers(Math.round(v * bonus));
    };

    this.scene.add(new THREE.AmbientLight(0x50505f, 2.2));
    const hemi = new THREE.HemisphereLight(0x4a5068, 0x14141c, 1.4);
    this.scene.add(hemi);
    this.scene.add(this.player.group);
    this.player.group.visible = false;

    this.wireMenus();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- menus / settings ----------

  private wireMenus() {
    this.menus.onPlay = () => this.enterHub();
    this.menus.onResume = () => { this.paused = false; this.menus.show(null); };
    this.menus.onAbandon = () => {
      this.paused = false;
      this.endRun(false);
    };
    this.menus.onDeathContinue = () => this.enterHub();
    this.menus.onSettingsChanged = (s) => {
      sfx.setVolume(s.volume);
      sfx.setMusicVolume(s.music);
      this.fx.shakeEnabled = s.shake;
      this.usePost = s.post;
    };
    this.menus.onSettingsChanged(this.menus.readSettings());
  }

  // ---------- ctx ----------

  private ctx(): Ctx {
    return {
      scene: this.scene,
      fx: this.fx,
      input: this.input,
      rng: this.rng,
      player: this.player,
      enemies: this.enemies,
      walkRects: this.walkRects,
      combatRect: this.combatRect,
      time: this.time,
      spawnProjectile: (o: ProjectileOpts) => this.projectiles.spawn(o),
      spawnEmbers: (pos, amount) => this.embers.spawn(pos, amount),
      spawnFireZone: (pos, radius, dps, dur, fromPlayer) => this.spawnFireZone(pos, radius, dps, dur, fromPlayer),
      damagePlayer: (amount, from) => this.damagePlayer(amount, from),
      onEnemyKilled: (e) => this.onEnemyKilled(e),
      aimPoint: () => this.aimVec.clone(),
    };
  }

  // ---------- scene transitions ----------

  private clearWorld() {
    if (this.built) { this.scene.remove(this.built.group); this.built = null; }
    if (this.hubGroup) { this.scene.remove(this.hubGroup); this.hubGroup = null; }
    for (const e of this.enemies) e.dispose(this.ctx());
    this.enemies = [];
    this.boss = null;
    for (const z of this.fireZones) { this.scene.remove(z.mesh); z.mesh.geometry.dispose(); }
    this.fireZones = [];
    for (const w of this.weaponPickups) this.scene.remove(w.mesh);
    this.weaponPickups = [];
    this.projectiles.clear();
    this.embers.clear();
    this.fx.clearDamageNumbers();
    this.combatRect = null;
    this.combatRoom = null;
    this.stairsPos = null;
    this.stairsUnlocked = false;
    this.floor = null;
    this.hud.bossBar(null);
  }

  enterHub() {
    this.clearWorld();
    this.mode = 'hub';
    this.menus.show(null);
    this.hud.show(true);
    const hub = buildHub();
    this.hubGroup = hub.group;
    this.hubRects = hub.rects;
    this.shrinePos = hub.shrinePos;
    this.portalPos = hub.portalPos;
    this.walkRects = hub.rects;
    this.scene.add(hub.group);
    this.scene.fog = new THREE.FogExp2(0x0c0a10, 0.028);
    this.renderer.setClearColor(0x0c0a10);
    this.player.pos.set(0, 0, 6);
    this.player.applyMeta();
    this.player.group.visible = true;
    runStore.setState({ weapon: 'sword' });
    this.player.setWeapon('sword');
    sfx.startDrone(44);
    if (this.firstRun) {
      this.hud.hint('<kbd>WASD</kbd> move · <kbd>mouse</kbd> aim · <kbd>click</kbd> attack · <kbd>space</kbd> dodge<br>Visit the shrine (left) — enter the portal (right) to descend');
    } else {
      this.hud.hint('');
    }
  }

  startRun() {
    const seed = randomSeed();
    this.rng = new RNG(seed);
    runStore.getState().reset(seed, 'sword');
    this.player.applyMeta();
    this.player.setWeapon('sword');
    // Attunement: start with a random boon
    if (metaStore.getState().level('boonslot') > 0) {
      const pool = ['lifesteal', 'crit', 'speed', 'regen', 'chain'];
      const id = pool[Math.floor(this.rng.next() * pool.length)];
      runStore.getState().addBoon(id);
      this.hud.toast(`Attunement grants: ${id}`);
    }
    this.shopUsed.clear();
    this.descend();
  }

  descend() {
    this.clearWorld();
    this.mode = 'run';
    runStore.getState().nextFloor();
    const run = runStore.getState();
    const theme = themeFor(run.floor);
    this.floor = generateFloor(this.rng, run.floor);
    this.built = buildFloor(this.floor, theme, this.rng);
    this.scene.add(this.built.group);
    this.walkRects = this.built.rects;
    this.stairsPos = this.built.stairsPos;
    this.stairsUnlocked = !this.floor.isBossFloor;
    this.scene.fog = new THREE.FogExp2(theme.fog, 0.03);
    this.renderer.setClearColor(theme.fog);
    const spawn = this.floor.rooms[0];
    this.player.pos.set(spawn.x, 0, spawn.z);
    sfx.startDrone(theme.droneHz);
    sfx.play('stairs');
    this.hud.toast(`FLOOR ${run.floor}<br><small style="font-size:12px;letter-spacing:3px;color:var(--dim)">${theme.name}</small>`);
    if (this.firstRun && run.floor === 1) {
      this.hud.hint('Clear rooms to unlock doors · find the glowing ring to descend');
      setTimeout(() => { if (this.mode === 'run') this.hud.hint(''); }, 9000);
    } else {
      this.hud.hint('');
    }
    // Weapon pedestal on floor 1 in a treasure room, else chance in treasure rooms
    for (const room of this.floor.rooms) {
      if (room.type === 'treasure') this.placeTreasure(room);
    }
  }

  endRun(died: boolean) {
    const run = runStore.getState();
    const banked = run.embersRun;
    metaStore.getState().addEmbers(banked);
    metaStore.getState().recordRun(run.floor, run.kills);
    runStore.setState({ active: false });
    this.firstRun = false;
    if (died) {
      this.menus.showDeath({
        floor: run.floor,
        kills: run.kills,
        time: (performance.now() - run.startTime) / 1000,
        seed: run.seed,
        embers: banked,
      });
      this.mode = 'menu';
      this.hud.show(false);
      this.player.group.visible = false;
    } else {
      this.enterHub();
    }
  }

  // ---------- room / combat flow ----------

  private enemyTypesForFloor(floor: number): EnemyType[] {
    const pool: EnemyType[] = ['shambler', 'shambler', 'skitterer'];
    if (floor >= 2) pool.push('spitter', 'skitterer');
    if (floor >= 3) pool.push('wisp');
    if (floor >= 4) pool.push('brute', 'spitter');
    if (floor >= 5) pool.push('warden', 'wisp');
    if (floor >= 7) pool.push('brute', 'warden');
    return pool;
  }

  private floorScale(): number {
    return 1 + (runStore.getState().floor - 1) * CFG.ENEMY_HP_SCALE;
  }

  private spawnEnemiesInRoom(room: Room, elite: boolean) {
    const floorNum = runStore.getState().floor;
    const count = Math.min(
      CFG.ENEMY_COUNT_CAP,
      Math.round(CFG.ENEMY_COUNT_BASE + floorNum * CFG.ENEMY_COUNT_PER_FLOOR + (elite ? 1 : 0)),
    );
    const pool = this.enemyTypesForFloor(floorNum);
    for (let i = 0; i < count; i++) {
      const type = this.rng.pick(pool);
      const isElite = elite && i === 0;
      const e = new Enemy(type, this.floorScale(), isElite);
      let x = room.x, z = room.z;
      for (let t = 0; t < 10; t++) {
        x = room.x + this.rng.range(-room.w / 2 + 1.5, room.w / 2 - 1.5);
        z = room.z + this.rng.range(-room.d / 2 + 1.5, room.d / 2 - 1.5);
        if (Math.hypot(x - this.player.pos.x, z - this.player.pos.z) > 4) break;
      }
      e.pos.set(x, 0, z);
      this.scene.add(e.group);
      this.enemies.push(e);
    }
  }

  private spawnBoss(room: Room) {
    const floorNum = runStore.getState().floor;
    const boss: Boss = (Math.floor((floorNum - 1) / CFG.BOSS_EVERY) % 2 === 0)
      ? new Mawkeeper(this.floorScale())
      : new HollowKing(this.floorScale());
    if (boss instanceof Mawkeeper) {
      boss.onSummon = (ctx, pos) => {
        const add = new Enemy(this.rng.pick(['skitterer', 'shambler'] as EnemyType[]), this.floorScale());
        add.pos.copy(pos);
        this.scene.add(add.group);
        this.enemies.push(add);
        ctx.fx.burst(pos, 0xb05540, 12, 6, 4);
      };
    }
    boss.pos.set(room.x, 0, room.z - room.d / 4);
    this.scene.add(boss.group);
    this.enemies.push(boss);
    this.boss = boss;
    sfx.play('boss');
    this.fx.doShake(CFG.SHAKE_BOSS);
    this.hud.toast(boss.bossName, 3000);
  }

  private lockRoom(room: Room) {
    this.combatRoom = room;
    this.combatRect = { x: room.x, z: room.z, w: room.w, d: room.d };
    const doors = this.built?.doorsByRoom.get(room.id) ?? [];
    for (const d of doors) d.visible = true;
  }

  private unlockRoom() {
    if (this.combatRoom && this.built) {
      for (const d of this.built.doorsByRoom.get(this.combatRoom.id) ?? []) d.visible = false;
    }
    this.combatRoom = null;
    this.combatRect = null;
  }

  private onRoomEntered(room: Room) {
    room.discovered = true;
    for (const nid of room.neighbors) {
      // reveal neighbors on the map as unexplored stubs
      const n = this.floor!.rooms[nid];
      if (!n.discovered && (n.type === 'stairs' || n.type === 'boss')) continue;
    }
    if (room.cleared) return;
    switch (room.type) {
      case 'combat':
      case 'elite':
        this.lockRoom(room);
        this.spawnEnemiesInRoom(room, room.type === 'elite');
        if (room.type === 'elite') this.hud.toast('ELITE', 1500);
        break;
      case 'boss':
        this.lockRoom(room);
        this.spawnBoss(room);
        break;
      case 'treasure':
        room.cleared = true;
        break;
      case 'shop':
        room.cleared = true;
        if (!this.shopUsed.has(room.id)) this.hud.toast('A merchant lurks here — press <kbd>E</kbd> near the green flame', 2600);
        break;
      case 'stairs':
        room.cleared = true;
        break;
    }
  }

  private onRoomCleared(room: Room) {
    room.cleared = true;
    this.unlockRoom();
    sfx.play('boon');
    if (room.type === 'elite') {
      this.pendingBoonPicks++;
      this.hud.toast('The elite falls — choose your boon');
    } else if (room.type === 'boss') {
      this.hud.bossBar(null);
      this.pendingBoonPicks++;
      // stairs appear in the boss room
      this.stairsPos = new THREE.Vector3(room.x, 0, room.z);
      this.stairsUnlocked = true;
      const theme = themeFor(runStore.getState().floor);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.6, 0.12, 8, 32),
        new THREE.MeshBasicMaterial({ color: theme.accent }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(room.x, 0.1, room.z);
      this.built?.group.add(ring);
      this.hud.toast('THE WAY OPENS', 2400);
    }
  }

  private placeTreasure(room: Room) {
    // ember cache
    this.embers.spawn(new THREE.Vector3(room.x, 0, room.z), Math.round(this.rng.range(10, 18) * (1 + runStore.getState().floor * CFG.EMBER_SCALE)));
    // weapon pedestal (always on floor 1's treasure room, 55% later)
    const floorNum = runStore.getState().floor;
    if (floorNum === 1 || this.rng.chance(0.55)) {
      const current = runStore.getState().weapon;
      const options = (Object.keys(WEAPONS) as WeaponId[]).filter((w) => w !== current);
      const id = this.rng.pick(options);
      const g = new THREE.Group();
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.8, 1, 6),
        new THREE.MeshStandardMaterial({ color: 0x2a2a33, roughness: 0.8 }),
      );
      pedestal.position.y = 0.5;
      const wMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.3, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xccc4b0, emissive: 0xffd23c, emissiveIntensity: 0.6 }),
      );
      wMesh.position.y = 1.8;
      wMesh.rotation.z = 0.4;
      g.add(pedestal, wMesh);
      const pos = new THREE.Vector3(room.x + 2.5, 0, room.z + 2.5);
      g.position.copy(pos);
      this.scene.add(g);
      this.weaponPickups.push({ mesh: g, pos, id });
    }
  }

  private onEnemyKilled(e: Enemy) {
    runStore.getState().addKill();
    const emberAmt = Math.round(e.def.embers * e.eliteMult * (1 + runStore.getState().floor * CFG.EMBER_SCALE));
    this.embers.spawn(e.pos.clone(), emberAmt);
    if (e === this.boss) this.boss = null;
  }

  // ---------- damage / zones ----------

  private spawnFireZone(pos: THREE.Vector3, radius: number, dps: number, dur: number, fromPlayer: boolean) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 16),
      new THREE.MeshBasicMaterial({ color: fromPlayer ? 0xff7a2a : 0xff3c1a, transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.05, pos.z);
    this.scene.add(mesh);
    this.fireZones.push({ mesh, pos: pos.clone(), radius, dps, dur, fromPlayer, tick: 0 });
  }

  private updateFireZones(dt: number) {
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const z = this.fireZones[i];
      z.dur -= dt;
      z.tick -= dt;
      (z.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.4, z.dur * 0.5);
      if (z.tick <= 0) {
        z.tick = 0.25;
        if (z.fromPlayer) {
          for (const e of this.enemies) {
            if (e.alive && e.pos.distanceTo(z.pos) < z.radius + e.radius) {
              e.takeDamage(z.dps * 0.25, this.ctx());
            }
          }
        } else if (this.player.pos.distanceTo(z.pos) < z.radius + CFG.PLAYER_RADIUS) {
          this.damagePlayer(z.dps * 0.25, z.pos);
        }
        if (Math.random() < 0.5) this.fx.burst(z.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * z.radius, 0, (Math.random() - 0.5) * z.radius)), 0xff6a2a, 2, 1.5, 3);
      }
      if (z.dur <= 0) {
        this.scene.remove(z.mesh);
        z.mesh.geometry.dispose();
        this.fireZones.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number, from?: THREE.Vector3) {
    const p = this.player;
    if (p.dead || p.iframes > 0) return;
    // Ember Ward
    if (p.boonCount('shield') > 0 && p.shieldTimer <= 0) {
      p.shieldTimer = 12;
      p.iframes = 0.5;
      this.fx.burst(p.pos, 0x7cd4ff, 16, 7, 4);
      this.hud.toast('Warded!', 900);
      return;
    }
    p.hp -= amount;
    p.iframes = 0.6;
    this.fx.doHitstop(CFG.HITSTOP_PLAYER_HURT);
    this.fx.doShake(CFG.SHAKE_HURT);
    this.fx.burst(p.pos, 0xe74c3c, 14, 6, 4);
    this.fx.damageNumber(p.pos, amount);
    this.hud.damageFlash();
    sfx.play('hurt');
    // thorns
    if (from && p.boonCount('thorns') > 0) {
      for (const e of this.enemies) {
        if (e.alive && e.pos.distanceTo(p.pos) < 2.5) {
          e.takeDamage(8 * p.boonCount('thorns'), this.ctx());
        }
      }
    }
    if (p.hp <= 0) {
      // Last Ember revive
      if (metaStore.getState().level('revive') > 0 && !runStore.getState().reviveUsed) {
        runStore.setState({ reviveUsed: true });
        p.hp = p.maxHp * 0.5;
        p.iframes = 2;
        this.fx.burst(p.pos, 0xff9a3c, 40, 10, 8);
        this.hud.toast('THE LAST EMBER BURNS', 2600);
        sfx.play('boss');
        return;
      }
      p.hp = 0;
      p.dead = true;
      this.fx.burst(p.pos, 0xe74c3c, 40, 10, 6);
      sfx.play('explode');
      setTimeout(() => this.endRun(true), 900);
    }
  }

  // ---------- per-frame ----------

  private updateAim() {
    const ndc = new THREE.Vector2(
      (this.input.mouseX / window.innerWidth) * 2 - 1,
      -(this.input.mouseY / window.innerHeight) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.aimVec.copy(hit);
    }
  }

  private updateCamera(dt: number) {
    const target = this.player.pos;
    this.camPos.lerp(new THREE.Vector3(target.x, target.y + CFG.CAM_HEIGHT, target.z + CFG.CAM_BACK), Math.min(1, dt * CFG.CAM_LERP));
    const sh = this.fx.shakeOffset();
    this.camera.position.set(this.camPos.x + sh.x, this.camPos.y, this.camPos.z + sh.y);
    this.camera.lookAt(target.x + sh.x * 0.5, 0, target.z + sh.y * 0.5);
  }

  private hubUpdate(dt: number) {
    const ctx = this.ctx();
    this.player.update(dt, ctx);
    // interactions
    const nearShrine = this.player.pos.distanceTo(this.shrinePos) < 2.4;
    const nearPortal = this.player.pos.distanceTo(this.portalPos) < 2.4;
    if (!this.uiLock) {
      if (nearShrine) this.hud.hint('<kbd>E</kbd> — Shrine of Embers');
      else if (nearPortal) this.hud.hint('<kbd>E</kbd> — Descend');
      else if (!this.firstRun) this.hud.hint('');
      if (this.input.pressed('KeyE')) {
        if (nearShrine) {
          this.uiLock = true;
          this.menus.showShrine(() => { this.uiLock = false; });
        } else if (nearPortal) {
          this.startRun();
        }
      }
    }
  }

  private runUpdate(dt: number) {
    const ctx = this.ctx();
    this.player.update(dt, ctx);

    if (!this.floor) return;
    const room = roomAt(this.floor, this.player.pos.x, this.player.pos.z);
    if (room) {
      if (!room.discovered || (!room.cleared && !this.combatRoom)) this.onRoomEntered(room);
    }

    for (const e of this.enemies) e.update(dt, ctx);
    const before = this.enemies.length;
    this.enemies = this.enemies.filter((e) => {
      if (!e.alive) { e.dispose(ctx); return false; }
      return true;
    });

    // combat room cleared?
    if (this.combatRoom && this.enemies.every((e) => !e.alive || false) && this.enemies.length === 0) {
      this.onRoomCleared(this.combatRoom);
    }

    // boss bar
    if (this.boss && this.boss.alive) {
      this.hud.bossBar(this.boss.bossName, this.boss.hp / this.boss.maxHp);
    }

    this.projectiles.update(dt, ctx);
    this.embers.magnetRadius = CFG.EMBER_MAGNET_BASE + metaStore.getState().level('magnet') * 1.5;
    this.embers.update(dt, this.player.pos);
    this.updateFireZones(dt);

    // weapon pickups
    for (let i = this.weaponPickups.length - 1; i >= 0; i--) {
      const w = this.weaponPickups[i];
      w.mesh.rotation.y += dt;
      if (this.player.pos.distanceTo(w.pos) < 2) {
        this.hud.hint(`<kbd>E</kbd> — take the ${WEAPONS[w.id].name}<br><small>${WEAPONS[w.id].abilityDesc}</small>`);
        if (this.input.pressed('KeyE')) {
          runStore.setState({ weapon: w.id });
          this.player.setWeapon(w.id);
          this.scene.remove(w.mesh);
          this.weaponPickups.splice(i, 1);
          this.hud.toast(WEAPONS[w.id].name, 1600);
          this.hud.hint('');
          sfx.play('boon');
        }
      } else if (!this.firstRun || runStore.getState().floor > 1) {
        // don't stomp the onboarding hint on floor 1
      }
    }

    // shop interaction
    if (room && room.type === 'shop' && !this.shopUsed.has(room.id) && !this.uiLock) {
      const shopSpot = new THREE.Vector3(room.x, 0, room.z);
      if (this.player.pos.distanceTo(shopSpot) < 3 && this.input.pressed('KeyE')) {
        this.openShop(room);
      }
    }

    // stairs
    if (this.stairsPos && this.stairsUnlocked && !this.combatRoom) {
      if (this.player.pos.distanceTo(this.stairsPos) < 1.8) {
        this.descend();
        return;
      }
    }

    // pending boon picks (after combat fully resolves)
    if (this.pendingBoonPicks > 0 && !this.combatRoom && !this.uiLock) {
      this.pendingBoonPicks--;
      this.uiLock = true;
      this.menus.showBoonPick(() => this.rng.next(), (id) => {
        runStore.getState().addBoon(id);
        this.hud.toast(`${id === 'shield' ? 'Ember Ward' : ''}`, 1);
        this.uiLock = false;
      });
    }
  }

  private openShop(room: Room) {
    this.uiLock = true;
    const run = runStore.getState();
    const weaponOffer = this.rng.chance(0.7)
      ? this.rng.pick((Object.keys(WEAPONS) as WeaponId[]).filter((w) => w !== run.weapon))
      : null;
    const pay = (cost: number): boolean => {
      if (runStore.getState().embersRun < cost) return false;
      runStore.getState().addEmbers(-cost);
      return true;
    };
    this.menus.showShop(
      () => {
        if (this.player.hp >= this.player.maxHp) return false;
        if (!pay(CFG.SHOP_HEAL_COST)) return false;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.maxHp * 0.5);
        return true;
      },
      () => {
        if (!pay(CFG.SHOP_BOON_COST)) return false;
        this.pendingBoonPicks++;
        return true;
      },
      (id) => {
        if (!pay(CFG.SHOP_WEAPON_COST)) return false;
        runStore.setState({ weapon: id });
        this.player.setWeapon(id);
        return true;
      },
      weaponOffer,
      () => {
        this.uiLock = false;
        this.shopUsed.add(room.id);
      },
    );
  }

  private fixedUpdate(dt: number) {
    this.time += dt;
    this.updateAim();
    if (this.mode === 'hub') this.hubUpdate(dt);
    else if (this.mode === 'run') this.runUpdate(dt);
    this.fx.update(dt);
  }

  private frame(now: number) {
    requestAnimationFrame((t) => this.frame(t));
    const real = Math.min(CFG.MAX_FRAME, (now - this.last) / 1000);
    this.last = now;

    // pause toggle
    if (this.input.pressed('Escape')) {
      if (this.mode !== 'menu' && !this.uiLock) {
        this.paused = !this.paused;
        this.menus.show(this.paused ? 'pause' : null);
      }
    }

    const worldActive = this.mode !== 'menu' && !this.paused && !this.uiLock;
    let steps = 0;
    if (worldActive) {
      if (this.fx.hitstop > 0) {
        this.fx.hitstop -= real;
      } else {
        this.acc += real;
        while (this.acc >= CFG.FIXED_DT && steps < 5) {
          this.fixedUpdate(CFG.FIXED_DT);
          this.acc -= CFG.FIXED_DT;
          steps++;
        }
      }
      this.updateCamera(real);
      this.hud.update(this.player, this.mode === 'hub');
      this.minimap.draw(this.mode === 'run' ? this.floor : null, this.player.pos.x, this.player.pos.z);
    }
    // only consume one-shot presses once a simulation step has actually seen them
    if (!worldActive || steps > 0 || this.fx.hitstop > 0) this.input.endFrame();

    // idle animations that should run even during UI locks
    const t = now / 1000;
    if (this.hubGroup) {
      const portal = this.hubGroup.getObjectByName('portal');
      if (portal) portal.rotation.x = t * 0.6;
      const shrine = this.hubGroup.getObjectByName('shrine');
      if (shrine) shrine.rotation.y = t * 0.8;
    }
    if (this.built) {
      const ring = this.built.group.getObjectByName('stairs-ring');
      if (ring) ring.rotation.z = t;
    }

    if (this.usePost) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }
}

const game = new Game();
// debug/testing handle
(window as unknown as { __depths: Game }).__depths = game;
