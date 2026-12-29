# Karma World Pranks

> Stress-free slapstick comedy where annoying archetypes get wholesome cartoon karma!

## 1. Market Fit (Web-First → Steam Micro-Incremental)
Combines nostalgic Tom & Jerry cartoon physics with satisfying incremental progression, zero frustration, and instant loop pacing ideal for quick web and mobile sessions.

## 2. Core Loop (30–60s Active Rounds)
- **Round Duration:** 40 seconds
- **Core Action:** Tap the screen or let auto-pranksters trigger harmless pranks to fill the target's Cartoon Rage Meter within 40 seconds, unlocking a hilarious animated slapstick finale.
- **Controls (16:9 Desktop & 9:16 Mobile):** Single-tap/click anywhere to deploy current pranks and interact with menu buttons. Fully optimized for 16:9 desktop and 9:16 portrait mobile screens.
- **End-of-Round Hook:** Triggering the cartoon finale rewards generous Karma Coins, unlocking witty new speech-bubble jokes and hilarious collectible badges instantly.

## 3. Procedural Visuals & Audio (Zero External Assets)
- **Canvas 2D Style:** Chunky procedural cartoon characters with squash-and-stretch animation, floating comic text clouds, and vibrant retro pastel stages rendered purely on HTML5 Canvas 2D.
- **Color Palette:** [object Object]
- **Web Audio API SFX:** Procedural Web Audio API sound effects including slide whistles, spring boings, clown honks, chat pings, and celebratory confetti pops.

## 4. Economy & Upgrade Tree
- **Currency:** Karma Coins
- **Base Action Reward:** 25
- **Target Session Pacing:** Designed so players can afford 1-2 meaningful upgrades after every single round, scaling smoothly from 25 Karma Coins in Round 1 up to 1200+ in Round 15.

| ID | Upgrade | Base Cost | Multiplier | Max Lvl | Effect | Description |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `power` | Squeaky Hammer | 15 | x1.48 | 15 | click_power (+2) | Increases manual prank rage damage per tap. |
| `spawn` | Auto-Prankster | 35 | x1.52 | 12 | spawn_rate (+0.8) | Deploys automatic floating pranks every second. |
| `mult` | Megaphone Boost | 60 | x1.6 | 10 | reward_mult (+0.25) | Multiplies all Karma Coins earned at round end. |
| `crit` | Surprise Confetti | 50 | x1.55 | 10 | crit_chance (+0.05) | Chance for pranks to trigger a 3x rage crit explosion. |
| `pulse` | Siren Horn Wave | 120 | x1.65 | 8 | auto_pulse (+1.5) | Emits automatic shockwaves of annoyance periodically. |
| `time` | Coffee Break | 90 | x1.5 | 5 | round_time (+5) | Adds extra seconds to the relaxed round timer. |
| `range` | Wide Net Pranks | 75 | x1.53 | 8 | radius_or_range (+15) | Increases the splash area of all deployed pranks. |
| `combo` | Slapstick Chain | 100 | x1.58 | 8 | combo_mult (+0.2) | Extends combo duration for bonus rage multipliers. |

## 5. Milestones & Win Goal
- **First Laugh** (Target: 100 Karma Coins): Unlocks Rush-Hour Road stage and Road-Rage Driver archetype.
- **Prank Master** (Target: 1000 Karma Coins): Unlocks Corporate Office stage and Arrogant Boss archetype.
- **Karma Legend** (Target: 5000 Karma Coins): Unlocks New City Tour Prestige mode with permanent coin multiplier.

## 6. Cross-Check Review Summary
- **Verdict:** APPROVED (9/10)
- **Skeptic Notes:** Consider adding a brief tutorial overlay for first‑time players to explain the combo mechanic.; Ensure the auto‑prank spawn rate does not exceed the screen capacity to avoid visual clutter.; Add a small visual cue when the timer is extended by the Coffee Break upgrade to reinforce the time bonus.
