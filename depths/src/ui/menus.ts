import { BOONS, BoonDef, boonById } from '../combat/boons';
import { META_UPGRADES, metaStore } from '../state/meta';
import { runStore } from '../state/run';
import { WEAPONS, WeaponId } from '../combat/weapons';
import { CFG } from '../config';
import { sfx } from '../audio/sfx';

const $ = (id: string) => document.getElementById(id)!;

export type MenuName = 'main' | 'howto' | 'settings' | 'pause' | 'death' | 'boon' | 'shrine' | 'shop' | null;

export class Menus {
  current: MenuName = 'main';
  onPlay: () => void = () => {};
  onResume: () => void = () => {};
  onAbandon: () => void = () => {};
  onDeathContinue: () => void = () => {};
  onSettingsChanged: (s: { volume: number; music: number; shake: boolean; post: boolean }) => void = () => {};
  private settingsReturn: MenuName = 'main';

  constructor() {
    $('btn-play').onclick = () => { sfx.unlock(); sfx.play('ui'); this.onPlay(); };
    $('btn-howto').onclick = () => { sfx.play('ui'); this.show('howto'); };
    $('btn-howto-back').onclick = () => { sfx.play('ui'); this.show('main'); };
    $('btn-settings').onclick = () => { sfx.play('ui'); this.settingsReturn = 'main'; this.show('settings'); };
    $('btn-settings-back').onclick = () => { sfx.play('ui'); this.show(this.settingsReturn); };
    $('btn-resume').onclick = () => { sfx.play('ui'); this.onResume(); };
    $('btn-pause-settings').onclick = () => { sfx.play('ui'); this.settingsReturn = 'pause'; this.show('settings'); };
    $('btn-abandon').onclick = () => { sfx.play('ui'); this.onAbandon(); };
    $('btn-death-hub').onclick = () => { sfx.play('ui'); this.onDeathContinue(); };

    const emit = () => this.onSettingsChanged(this.readSettings());
    for (const id of ['set-volume', 'set-music', 'set-shake', 'set-post']) {
      ($(id) as HTMLInputElement).addEventListener('input', emit);
    }
  }

  readSettings() {
    return {
      volume: Number(($('set-volume') as HTMLInputElement).value) / 100,
      music: Number(($('set-music') as HTMLInputElement).value) / 100,
      shake: ($('set-shake') as HTMLInputElement).checked,
      post: ($('set-post') as HTMLInputElement).checked,
    };
  }

  show(name: MenuName) {
    for (const n of ['main', 'howto', 'settings', 'pause', 'death', 'boon', 'shrine', 'shop']) {
      $(`menu-${n}`).classList.toggle('hidden', n !== name);
    }
    this.current = name;
  }

  showDeath(stats: { floor: number; kills: number; time: number; seed: number; embers: number }) {
    const mins = Math.floor(stats.time / 60);
    const secs = Math.floor(stats.time % 60);
    $('death-stats').innerHTML = `
      <div class="k">Floor reached</div><div class="v">${stats.floor}</div>
      <div class="k">Kills</div><div class="v">${stats.kills}</div>
      <div class="k">Time</div><div class="v">${mins}:${String(secs).padStart(2, '0')}</div>
      <div class="k">Embers banked</div><div class="v">◆ ${stats.embers}</div>
      <div class="k">Seed</div><div class="v">${stats.seed.toString(16)}</div>
      <div class="k">Best floor</div><div class="v">${metaStore.getState().bestFloor}</div>`;
    this.show('death');
  }

  // Pick 1 of 3 boons (weighted toward ones you don't have, honoring stackable).
  showBoonPick(rngNext: () => number, done: (id: string) => void) {
    const owned = runStore.getState().boons;
    const eligible = BOONS.filter((b) => b.stackable || !owned.includes(b.id));
    const picks: BoonDef[] = [];
    const pool = eligible.slice();
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice(Math.floor(rngNext() * pool.length), 1)[0]);
    }
    const wrap = $('boon-cards');
    wrap.innerHTML = '';
    for (const b of picks) {
      const card = document.createElement('div');
      card.className = 'boon-card';
      const n = owned.filter((x) => x === b.id).length;
      card.innerHTML = `<h3>${b.name}${n > 0 ? ` ×${n + 1}` : ''}</h3><p>${b.desc}</p>`;
      card.onclick = () => {
        sfx.play('boon');
        this.show(null);
        done(b.id);
      };
      wrap.appendChild(card);
    }
    this.show('boon');
  }

  showShrine(onClose: () => void) {
    const render = () => {
      const meta = metaStore.getState();
      $('shrine-embers').textContent = `You carry ◆ ${meta.embers} embers.`;
      const list = $('shrine-list');
      list.innerHTML = '';
      for (const u of META_UPGRADES) {
        const lvl = meta.level(u.id);
        const cost = meta.upgradeCost(u.id);
        const maxed = lvl >= u.maxLevel;
        const row = document.createElement('div');
        row.className = 'shrine-item';
        row.innerHTML = `<div class="info">${u.name} <span style="color:var(--accent2)">${'•'.repeat(lvl)}</span><small>${u.desc}</small></div>`;
        const btn = document.createElement('button');
        btn.textContent = maxed ? 'MAX' : `◆ ${cost}`;
        btn.disabled = maxed || meta.embers < cost;
        btn.onclick = () => {
          if (metaStore.getState().buyUpgrade(u.id)) { sfx.play('boon'); render(); }
          else sfx.play('deny');
        };
        row.appendChild(btn);
        list.appendChild(row);
      }
    };
    render();
    $('btn-shrine-close').onclick = () => { sfx.play('ui'); this.show(null); onClose(); };
    this.show('shrine');
  }

  showShop(
    heal: () => boolean, boon: () => boolean, weapon: (id: WeaponId) => boolean,
    weaponOffer: WeaponId | null, onClose: () => void,
  ) {
    const render = () => {
      const run = runStore.getState();
      $('shop-embers').textContent = `You carry ◆ ${run.embersRun} embers.`;
      const list = $('shop-list');
      list.innerHTML = '';
      const items: { name: string; desc: string; cost: number; buy: () => boolean }[] = [
        { name: 'Blood Draught', desc: 'Restore 50% of max HP', cost: CFG.SHOP_HEAL_COST, buy: heal },
        { name: 'Sealed Boon', desc: 'Choose 1 of 3 boons', cost: CFG.SHOP_BOON_COST, buy: boon },
      ];
      if (weaponOffer) {
        items.push({
          name: WEAPONS[weaponOffer].name,
          desc: `Weapon — ${WEAPONS[weaponOffer].abilityDesc}`,
          cost: CFG.SHOP_WEAPON_COST,
          buy: () => weapon(weaponOffer),
        });
      }
      for (const it of items) {
        const row = document.createElement('div');
        row.className = 'shrine-item';
        row.innerHTML = `<div class="info">${it.name}<small>${it.desc}</small></div>`;
        const btn = document.createElement('button');
        btn.textContent = `◆ ${it.cost}`;
        btn.disabled = run.embersRun < it.cost;
        btn.onclick = () => {
          if (it.buy()) { sfx.play('boon'); render(); }
          else sfx.play('deny');
        };
        row.appendChild(btn);
        list.appendChild(row);
      }
    };
    render();
    $('btn-shop-close').onclick = () => { sfx.play('ui'); this.show(null); onClose(); };
    this.show('shop');
  }
}
