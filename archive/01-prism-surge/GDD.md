# Prism Surge

> Refract high-speed light beams, trigger cascading crystal detonations, and harvest infinite Shards in rapid 40-second bursts.

## 1. Market Fit (Web-First → Steam Micro-Incremental)
Combines hyper-satisfying chain-reaction physics (like Peggle and Nodebuster) with dense active incremental progression. Minimalist procedural canvas geometry ensures silky 60fps performance across desktop and mobile while delivering high visual flair.

## 2. Core Loop (30–60s Active Rounds)
- **Round Duration:** 40 seconds
- **Core Action:** In a 40-second active round, geometric crystal prisms float across the arena. Tap or click anywhere to launch high-energy laser pulses that refract between nearby prisms. Each hit shatters prisms into currency Shards and triggers secondary shockwaves, generating exponential chain reactions and multiplier combos.
- **Controls (16:9 Desktop & 9:16 Mobile):** Mouse click / hold to aim laser origin on Desktop; single-finger tap or touch-drag to pulse on Mobile (16:9 and 9:16 responsive canvas layout).
- **End-of-Round Hook:** The round concludes with a brief 1.5-second slow-motion shockwave shattering remaining active prisms. A vibrant victory tally instantly flashes 2-3 affordable green upgrade buttons, nudging the player straight into the next 40-second run with immediate power jumps.

## 3. Procedural Visuals & Audio (Zero External Assets)
- **Canvas 2D Style:** Dark cyberpunk canvas with glowing vector geometry, chromatic aberration impact flashes, expanding pulse rings, crisp floating damage numbers, and lush procedural particle trails.
- **Color Palette:** [object Object]
- **Web Audio API SFX:** Procedural Web Audio synth: melodic pentatonic arpeggios per chain hit, sweeping frequency resonance on combo streaks, sub-bass pulse on round finish, and crisp dual-frequency chirps on purchases.

## 4. Economy & Upgrade Tree
- **Currency:** Shards
- **Base Action Reward:** 2
- **Target Session Pacing:** Round 1: ~55 Shards (Buy 2x Beam Power, 1x Density). Round 3: ~180 Shards (Buy Refraction Radius & Auto Emitter). Round 6: ~750 Shards (Unlock Combo Multiplier & Crit Pulse). Round 9: ~2,200 Shards (Level up Shard Flux Matrix). Round 12: ~6,500 Shards (Max active emitters). Round 15: ~18,000 Shards (Reach Stellar Singularity & Ascend).

| ID | Upgrade | Base Cost | Multiplier | Max Lvl | Effect | Description |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- |
| `power` | Beam Core Power | 10 | x1.45 | 12 | click_power (+1) | Increases base Shards dropped per laser prism hit. |
| `density` | Prism Density | 15 | x1.5 | 10 | spawn_rate (+0.25) | Increases the spawn frequency of target crystal prisms. |
| `radius` | Refraction Radius | 30 | x1.55 | 8 | radius_or_range (+12) | Expands beam contact size and secondary detonation area. |
| `auto_emitter` | Orbital Emitter | 60 | x1.6 | 10 | auto_pulse (+1) | Deploys passive floating turrets that continuously fire auto-pulses. |
| `combo_mult` | Harmonic Resonance | 120 | x1.65 | 10 | combo_mult (+0.2) | Boosts the payout multiplier gained from continuous hit combos. |
| `crit_pulse` | Overcharge Core | 250 | x1.7 | 10 | crit_chance (+0.08) | Grants a chance for pulses to critically explode for 4x Shards. |
| `shard_flux` | Shard Flux Matrix | 500 | x1.8 | 8 | reward_mult (+0.4) | Multiplies all Shard payouts directly across every source. |

## 5. Milestones & Win Goal
- **First Overcharge** (Target: 100 Shards): Unlocks persistent laser beam trail graphics and +10% Shard output.
- **Harmonic Cascade** (Target: 750 Shards): Unlocks double-split prism detonations upon critical hits.
- **Prism Convergence** (Target: 3000 Shards): Auto-Emitters attack 50% faster.
- **Stellar Singularity** (Target: 15000 Shards): Victory achieved! Unlocks Prestige Ascension Mode and infinite multipliers.

## 6. Cross-Check Review Summary
- **Verdict:** APPROVED (9/10)
- **Skeptic Notes:** Align the pacing note for Round 1 (55 Shards) with the calculated base income (≈80 Shards) or clarify that chain‑reaction variance reduces the total.; Add explicit UI scaling rules for the 9:16 portrait layout to avoid canvas clipping on narrow phones.; Consider a tiny auto‑save checkpoint after each round to protect player progress.; Round the upgrade cost after each multiplication to whole numbers for cleaner UI display.
