# DEPTHS — a roguelike descent

A complete 3D roguelike dungeon crawler that runs in the browser. Descend an endless
procedurally generated dungeon, fight, loot, die — and come back stronger through
permanent meta-progression.

Built by **John Matveyev**.

![Main menu](screenshots/shot-menu.png)
![The hub](screenshots/shot-hub.png)
![A run in progress](screenshots/shot-run.png)
![Deep floor with stacked boons](screenshots/shot-boss.png)

## Play

```bash
npm install
npm run dev       # local dev server
npm run build     # static production build (dist/)
npm run preview   # serve the production build
```

Deploys to Vercel as a static site — `vercel.json` is included (framework: Vite).

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrows | Move |
| Mouse | Aim |
| Left click | Attack (3-hit combo — the 3rd hit is a finisher) |
| `Space` | Dodge roll (invulnerability frames) |
| `Shift` | Weapon ability (5s cooldown) |
| `E` | Interact — shrine, portal, weapons, merchant |
| `Esc` | Pause |

## The loop

1. Start in the **hub** — spend Embers at the shrine on permanent upgrades, then enter the portal.
2. Each floor is procedurally generated (seeded — your death screen shows the seed): 6–10 rooms
   with combat, elite, treasure, shop, and stairway rooms. Doors lock during combat.
3. Every 3rd floor is a **boss floor** — The Mawkeeper and The Hollow King alternate, scaling forever.
4. Elite rooms and bosses grant a **boon** choice (1 of 3, from 14 stacking boons).
5. Death banks your Embers back at the hub. Difficulty scales infinitely; your best floor is the score.

## Features

- **4 weapons** — Sword, Hammer, Daggers, Wand, each with a unique Shift ability
- **6 enemy types + 2 multi-phase bosses**, all state-machine AI with telegraphed attacks
- **14 stacking boons** (lifesteal, chain lightning, fire trails, crits, thorns…)
- **6 permanent meta-upgrades** persisted to localStorage
- **4 visual themes** cycling every 3 floors (Cavern → Crypt → Inferno → Void)
- Juice: hitstop, screen shake, damage numbers, knockback, flash-on-hit, particles, bloom
- Procedurally synthesized audio (WebAudio) — no asset files, autoplay-policy safe
- Minimap room-graph reveal, pause/settings/death screens, quality + shake toggles

## Tech

Vite + TypeScript, vanilla Three.js (fixed-timestep loop, instanced props, pooled
projectiles/particles/pickups), Zustand for run + meta state, localStorage saves.

See `DEVLOG.md` for design decisions and tuning notes.
