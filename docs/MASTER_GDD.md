# Karma World Pranks 2.0 — Master GDD & Architecture

## 1. Core Concept & Inspirations
A modern 2D slapstick stealth-prank game built in HTML5 Canvas + TypeScript (mobile & desktop).
- **Neighbours from Hell (S1 & S2):** 2D dollhouse cross-section (all rooms visible), predictable target routines, hiding spots, multi-trap Chain Combos, secondary NPCs who react to chaos.
- **Worms:** Absurd comedy gadgets with personality, domino chain payoffs, 0.5s "uh-oh" reaction beats before impact.
- **The Office:** Punching up at entitled targets (Karen, Office Tyrant, Super-Mom), slow-burn psychological pranks, subtle Prankster "look at camera" beat after a combo.
- **Untitled Goose Game:** Per-level humorous To-Do checklist + active `"Psst!"` distraction button to lure targets into traps.

## 2. Core Gameplay Loop (2–4 min rounds)
1. **Scout:** View 2-floor, 4-room cross-section, Target's next-room thought bubble, and 3–4 level To-Do objectives.
2. **Move & Hide:** 1-tap/click navigation across rooms and stairs. Sneak quietly or run (emits noise rings). Hide in closets/behind furniture before entering Target's vision cone.
3. **Collect & Setup:** Pick up everyday items into a 4-slot inventory. Apply systemic traps (`slippery`, `sticky`, `spicy`, `loud`, `messy`) to household objects; armed traps show a subtle comic glint.
4. **Torn Mega-Prank Plan & Tension Mini-Games:**
   - Basic pranks work immediately. Each level also has a **Mega-Prank** whose blueprint was shredded into 3–4 scraps scattered in rooms.
   - Collecting scraps unlocks a fast 4–6 piece snap puzzle; sabotage actions can use compact, translucent 3–5s mini-games (e.g., unscrewing bolt, spicy pour meter, wire swap).
   - **Critical rule:** Mini-games never block background visibility — if Target approaches, player can bail straight to a hiding spot and **partial progress is saved**.
5. **Domino Payoff:** Triggering a trap alters Target AI (e.g., spicy coffee sends Karen sprinting to Bathroom -> slips on soap -> crashes into rigged prop), stacking Chain Combo multipliers, Karma Live Stream chat reactions, and Viewer Rating.

## 3. Target Arenas (Progressive Rollout)
- **Arena 1 — Karen's House (MVP):** 2 floors, 4 rooms (Hallway, Kitchen, Living Room, Bathroom). Secondary NPC (later): Tired Courier/Manager.
- **Arena 2 — Office Tyrant:** Breakroom, Cubicles, Meeting Room, Boss Office. Secondary NPC: Strict Boss.
- **Arena 3 — Super-Mom's Sterile Home:** Yard, Patio, Living Room, Playroom. Secondary NPC: HOA Inspector.

## 4. Comedy Feel & UX Standards
- **120ms Hit-Stop** + brief camera zoom on trap payoff + comic starburst callouts (`SPLAT!`, `HONK!`, `KARMA!`).
- **Clear Telegraphing:** Target thought bubble shows next room; vision cone & noise rings visible; armed traps highlighted.
- **Mobile-First:** Responsive Canvas, ≥48px touch targets, 1-finger tap-to-move/interact/hide.

## 5. Strict Engineering Rules (AI Factory Guardrails)
- **Modular Files (<300 lines each):** Split logic cleanly into dedicated modules under `game/src/`:
  `houseMap.ts`, `pathfinding.ts`, `player.ts`, `targetAI.ts`, `stealth.ts`, `inventory.ts`, `traps.ts`, `minigames.ts`, `comedyFX.ts`, `streamChat.ts`, `objectives.ts`, `levels/`.
- **Small PR Scope:** Every task modifies at most 2–3 files to avoid LLM JSON truncation and token overflows.
- **Code Safety:** `npm run build` (`tsc --noEmit && vite build`) must pass with 0 errors; always use `ctx.textAlign` (never `ctx.textAlignment`); 0 browser console errors; never touch files outside `game/` during game tasks.
