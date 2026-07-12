import type { Player } from '../entities/player';
import { runStore } from '../state/run';
import { metaStore } from '../state/meta';
import { boonById } from '../combat/boons';
import type { Floor } from '../world/dungeon';
import { themeFor } from '../world/themes';

const $ = (id: string) => document.getElementById(id)!;

export class HUD {
  private toastTimer: number | null = null;

  show(on: boolean) {
    $('hud').classList.toggle('hidden', !on);
  }

  update(player: Player, inHub: boolean) {
    const run = runStore.getState();
    const hpFrac = Math.max(0, player.hp / player.maxHp);
    ($('hp-bar') as HTMLElement).style.width = `${hpFrac * 100}%`;
    $('hp-text').textContent = `${Math.ceil(Math.max(0, player.hp))} / ${player.maxHp}${player.boonCount('shield') && player.shieldTimer <= 0 ? '  ⛨' : ''}`;

    const pips = $('dodge-pips');
    if (pips.childElementCount !== player.maxDodges) {
      pips.innerHTML = '';
      for (let i = 0; i < player.maxDodges; i++) {
        const d = document.createElement('div');
        d.className = 'pip';
        pips.appendChild(d);
      }
    }
    Array.from(pips.children).forEach((el, i) => el.classList.toggle('ready', i < player.dodgeCharges));

    $('ember-wrap').innerHTML = inHub
      ? `◆ ${metaStore.getState().embers}`
      : `◆ ${run.embersRun}`;
    $('floor-wrap').textContent = inHub
      ? 'The Hub'
      : `Floor ${run.floor} — ${themeFor(run.floor).name}`;
    $('weapon-wrap').textContent = inHub ? '' : `${player.weapon.name}${player.abilityCd > 0 ? ` · ability ${player.abilityCd.toFixed(1)}s` : ' · ability ready'}`;

    const counts = new Map<string, number>();
    for (const b of run.boons) counts.set(b, (counts.get(b) ?? 0) + 1);
    $('boons-wrap').innerHTML = Array.from(counts.entries())
      .map(([id, n]) => `${boonById(id).name}${n > 1 ? ` ×${n}` : ''}`)
      .join('<br>');
  }

  bossBar(name: string | null, frac = 1) {
    $('boss-wrap').classList.toggle('hidden', !name);
    if (name) {
      $('boss-name').textContent = name;
      ($('boss-bar') as HTMLElement).style.width = `${Math.max(0, frac) * 100}%`;
    }
  }

  toast(msg: string, ms = 2200) {
    const el = $('toast');
    el.innerHTML = msg;
    el.style.opacity = '1';
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (el.style.opacity = '0'), ms);
  }

  hint(msg: string) {
    $('hint').innerHTML = msg;
  }

  damageFlash() {
    const el = $('damage-flash') as HTMLElement;
    el.style.transition = 'none';
    el.style.opacity = '1';
    requestAnimationFrame(() => {
      el.style.transition = 'opacity .4s';
      el.style.opacity = '0';
    });
  }
}

export class Minimap {
  private canvas = $('minimap') as HTMLCanvasElement;
  private ctx2 = this.canvas.getContext('2d')!;

  draw(floor: Floor | null, px: number, pz: number) {
    const c = this.ctx2;
    c.clearRect(0, 0, 150, 150);
    if (!floor) return;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.fillRect(0, 0, 150, 150);
    const S = 150 / 190; // world units → px (grid is ~5 cells * 34)
    const cx = 75 - px * S;
    const cz = 75 - pz * S;
    for (const cor of floor.corridors) {
      const ra = floor.rooms[cor.a], rb = floor.rooms[cor.b];
      if (!ra.discovered && !rb.discovered) continue;
      c.strokeStyle = 'rgba(200,195,180,0.35)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx + ra.x * S, cz + ra.z * S);
      c.lineTo(cx + rb.x * S, cz + rb.z * S);
      c.stroke();
    }
    for (const r of floor.rooms) {
      if (!r.discovered) continue;
      const w = Math.max(6, r.w * S * 0.55), d = Math.max(6, r.d * S * 0.55);
      c.fillStyle =
        r.type === 'boss' ? 'rgba(231,76,60,0.8)' :
        r.type === 'stairs' ? 'rgba(255,154,60,0.9)' :
        r.type === 'elite' ? 'rgba(157,92,255,0.7)' :
        r.type === 'shop' ? 'rgba(92,232,124,0.7)' :
        r.type === 'treasure' ? 'rgba(255,210,60,0.7)' :
        r.cleared ? 'rgba(160,155,145,0.5)' : 'rgba(90,88,82,0.6)';
      c.fillRect(cx + r.x * S - w / 2, cz + r.z * S - d / 2, w, d);
    }
    // player
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(75, 75, 3, 0, Math.PI * 2);
    c.fill();
  }
}
