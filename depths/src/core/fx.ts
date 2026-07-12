import * as THREE from 'three';
import { CFG } from '../config';

// Particles (pooled points), damage numbers (DOM), screen shake, hitstop.
export class FX {
  hitstop = 0;
  shake = 0;
  shakeEnabled = true;

  private geo: THREE.BufferGeometry;
  private pos: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private col: Float32Array;
  private points: THREE.Points;
  private cursor = 0;
  private dmgLayer: HTMLDivElement;

  constructor(scene: THREE.Scene, private camera: THREE.Camera) {
    const n = CFG.MAX_PARTICLES;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.22, vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.dmgLayer = document.createElement('div');
    this.dmgLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:5';
    document.getElementById('app')!.appendChild(this.dmgLayer);
  }

  burst(p: THREE.Vector3, color: number, count: number, speed = 6, up = 3) {
    const c = new THREE.Color(color);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % CFG.MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.pos[idx * 3] = p.x;
      this.pos[idx * 3 + 1] = p.y + 0.6;
      this.pos[idx * 3 + 2] = p.z;
      this.vel[idx * 3] = Math.cos(a) * s;
      this.vel[idx * 3 + 1] = Math.random() * up;
      this.vel[idx * 3 + 2] = Math.sin(a) * s;
      this.life[idx] = 0.4 + Math.random() * 0.4;
      this.col[idx * 3] = c.r;
      this.col[idx * 3 + 1] = c.g;
      this.col[idx * 3 + 2] = c.b;
    }
  }

  damageNumber(worldPos: THREE.Vector3, amount: number, crit = false, heal = false) {
    const v = worldPos.clone();
    v.y += 1.6;
    v.project(this.camera);
    if (v.z > 1) return;
    const x = (v.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-v.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.textContent = heal ? `+${Math.round(amount)}` : `${Math.round(amount)}`;
    const color = heal ? '#5ce87c' : crit ? '#ffd23c' : '#f0ece2';
    const size = crit ? 26 : 17;
    el.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);color:${color};font-weight:700;font-size:${size}px;text-shadow:0 2px 6px #000;transition:all .7s ease-out;font-variant-numeric:tabular-nums;`;
    this.dmgLayer.appendChild(el);
    requestAnimationFrame(() => {
      el.style.top = `${y - 55 - Math.random() * 20}px`;
      el.style.left = `${x + (Math.random() - 0.5) * 40}px`;
      el.style.opacity = '0';
    });
    setTimeout(() => el.remove(), 750);
  }

  doHitstop(t: number) { this.hitstop = Math.max(this.hitstop, t); }
  doShake(s: number) { if (this.shakeEnabled) this.shake = Math.min(1.4, this.shake + s); }

  update(dt: number) {
    for (let i = 0; i < CFG.MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -100;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    this.shake = Math.max(0, this.shake - dt * 2.4);
  }

  shakeOffset(): { x: number; y: number } {
    if (this.shake <= 0) return { x: 0, y: 0 };
    const s = this.shake * this.shake * 0.5;
    return { x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s };
  }

  clearDamageNumbers() { this.dmgLayer.innerHTML = ''; }
}
