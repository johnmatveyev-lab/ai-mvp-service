# DEVLOG — DEPTHS

Decisions and tuning notes, in build order.

## Architecture

- **Fixed timestep** (1/60) with an accumulator, capped at 5 steps/frame; hitstop pauses
  the accumulator entirely (world freezes, render continues) — cheapest correct hitstop.
- One-shot key presses are only consumed after a simulation step actually ran — otherwise
  a fast render frame could eat a keypress before the fixed update saw it (found via
  headless browser testing, where rAF cadence differs from 60Hz).
- Entities receive a `Ctx` object each tick instead of importing the game singleton —
  breaks circular imports, keeps entities testable.
- ECS was skipped deliberately: plain classes + a shared context is the right size for
  this scope ("prefer deleting complexity").

## Procedural generation

- Random-walk placement on a coarse grid (34u cells) — connectivity guaranteed by
  construction, no flood-fill check needed. Extra adjacencies become loops for free.
- Walls are generated per rect edge with interval subtraction where another walkable
  rect crosses the edge — rooms and corridors share one code path.
- Mulberry32 seeded RNG; seed shown on the death screen (hex).

## Combat feel (the important part)

- Hitstop: 60ms on hit, 90ms on kill, 100ms when the player is hit.
- Knockback + white material flash (emissive override, 120ms) + additive particle burst
  + DOM damage numbers (cheaper and crisper than in-canvas text sprites).
- Attack applies a small forward lunge and a 65% move-slow during the swing — makes
  melee feel committed without root-locking the player.
- 3-hit combo window of 0.65s; finisher gets 1.7–2× damage, wider arc, more knockback.
- Dodge: 0.32s roll, 0.34s i-frames, full 360° roll animation on the body.

## Tuning values (current)

- Player: 100 HP base, speed 7.2, dodge cooldown 1.1s.
- Scaling per floor: enemy HP +22%, damage +15%, count +0.7 (cap 9), embers +18%.
- Elite = 2.2× HP, 1.3× size, gold crown, guaranteed boon choice.
- Bosses: Mawkeeper = brute def × 5.2 HP scale; Hollow King × 4.6 (teleports compensate).
- Shop: heal 30 ◆ (50% max HP), boon 55 ◆, weapon 45 ◆.
- Meta costs scale ×1.5–2.4 per level; Last Ember (revive) intentionally expensive (350 ◆).

## Audio

- All SFX synthesized with WebAudio oscillators/noise buffers at play time — zero asset
  files. Howler is only used for its autoplay-unlock convenience; the AudioContext is
  created lazily and resumed on first user gesture, so no autoplay-policy errors.
- Ambient: 3-oscillator drone (root, fifth, detuned octave) with slow LFO amplitude
  wobble; root frequency drops with theme depth (55 → 36 Hz).

## Performance

- InstancedMesh for props/pillars, fixed pools for projectiles (120), particles (400,
  single Points geometry), embers (80; overflow auto-collects).
- Pixel ratio capped at 2; bloom can be toggled off in settings (quality preset).
- Verified stable across a scripted 24-floor session in headless Chromium with zero
  console errors.

## Testing notes

- Playwright drives real runs: menu → hub → portal → combat → death → save persistence,
  plus a teleport-assisted deep run through 24 floors / both bosses / all 4 themes.
- Room lights initially too dim under ACES tone mapping — raised point light intensity
  to 160 (decay 1.4) and ambient to 2.2 after screenshot review.
