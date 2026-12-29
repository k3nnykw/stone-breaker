# 05 — Brainstorms, Game Feel & Prototype Roadmap

A sandbox of wild ideas, sensory polish ("juice"), bonus game modes, and a lean MVP build plan to turn **Stone Breaker** into a playable prototype fast.

---

## 1. Tactile Feel & Audio-Visual "Juice"

What makes a Go × Roguelike *addictive* isn't just smart puzzles—it's the tactile sensation of slamming stones onto ancient slate:

- **The Sacred Stone Clack (*Pachi!*):** Synthesize crisp slate-and-shell Go stone snap acoustics via Web Audio (filtered transient + kaya wood resonance, see `docs/07` §6)! Pitch the clack slightly deeper for heavy stones, sharper for **Atari**, and add a resonant temple-bell harmonic whenever you trigger **Sente Denial!**.
- **Atari Heartbeat:** Any group at 1 liberty gets a subtle rhythmic electric pulse and faint low hum—building visceral tension until you snap the final stone down.
- **Shatter Physics & Hit-Stop:** When a Black group hits 0 liberties, freeze-frame for **45 ms** (hit-stop!), crack the obsidian along glowing seams, and shatter the stones into tumbling crystal shards that fly into your Gold/Combo counter.
- **Chain Lightning Slow-Mo:** When *Chain Lightning* arcs from a captured group to 2–3 other Atari groups across the 9×9 board, stagger each zap by **120 ms** with climbing pentatonic pitch (`C5 → D5 → E5 → G5 → A5 → C6`)—pure *Balatro* dopamine!
- **Card Dragging with Live Go Preview:** Hovering any Magic Card over an intersection dynamically previews the *exact* Go aftermath (stone placement, liberties lost, Sente icons shattering, Chain Lightning arcs glowing) before you release the mouse.

---

## 2. Wild Brainstorm Parking Lot (Post-MVP Ideas)

### 🗓️ Daily Tsumego Gauntlet
- Every day, everyone gets the **exact same seed** (same Go Bowl, same 12-floor map, same card offers) and competes on a **lowest-turns / highest-combo** leaderboard!

### 🧩 "One-Move Shrine" Mini-Puzzles
- Classic Go *tsumego* (real life-and-death problems adapted onto our 9×9 board) hidden inside Mystery Shrine nodes—solve in 1 move for a rare Go Charm! Kids accidentally absorb real Go fundamentals (*nakade*, *snapback*, *ladder*, *net*, *under-the-stones*) while hunting loot.

### 🎭 Unlockable Cosmetic Board Themes & Stone Sets
Earned via Meta-Shards from runs:
- **Mossy Temple Slate** (default)
- **Classic Kaya Wood & Shell** (warm golden wood grain + crisp traditional stones for purists)
- **Neon Cyber-Go** (synthwave grid + glowing plasma discs)
- **Ice Cavern Frost** (frozen crystal grid + aurora stones)
- **Volcanic Magma** (obsidian slab + glowing lava lines)

### 🏆 Nephew / Custom Personal Touches
- **Custom Bowl Unlocks:** Name a secret unlockable Go Bowl or Go Charm after each nephew (e.g., *"Secret Master's Bowl"*, or funny custom flavor quotes from the Stone-Carver merchant!).
- **Victory Replay GIF / "Best Turn" Snapshot:** At the end of a run, automatically highlight your single biggest **Multi-Capture Turn** (e.g., *"9-STONE CHAIN WIPE ON FLOOR 11!"*) so they can show it off to each other.

### ⚔️ Bonus Mode Idea: 2-Player "Dungeon Draft" Co-op or Versus?
- **Co-op Tag Team:** Two players share the 9×9 board against an extra-dense Boss—Player 1 drops the **Free White Stone**, Player 2 plays the **Magic Cards** (or alternate turns!).
- **Versus Speedrun Race:** Same seed side-by-side—who beats *The Twin-Eye Sovereign* in fewer turns?

---

## 3. Lean MVP Prototype Plan (Zero-Build ES-Module WebGPU iPad PWA)

Because the board is a fixed **9×9 intersection grid** with **pure Go liberty rules**, the core rules engine is clean, deterministic, and ships as zero-build ES Modules (matching `docs/07` & `docs/08`):

### Milestone 1: Pure Go Engine + Sente Denial Sandbox
- 9×9 intersection board data structure (`Empty | White | Black | Cracked`) + Black-only `void_sparks`.
- Connected-component flood fill for **Groups**, **Liberties**, **Atari detection**, **Capture resolution**, **Suicide check**, and **Simple Ko** (`ko_point` + `ko_color`).
- Strict single-intersection **Two-Eye detector** (with real Go diagonal false-eye rules) + universal **Crown Core** immunity.
- Deterministic **Enemy Intent Planner** (all 6 archetypes + 3 Bosses) + **Sente Denial**.

### Milestone 2: Deckbuilder Loop + Full Card Pool & Tutorial
- Turn state machine: `StartTurn → PlayerActions (1 Free Stone + Energy/Cards) → EnemyResolution → Win/LossCheck`.
- All 26 Go-First Rule-Bender cards + live hover preview simulator.
- Interactive 4-lesson **Stone Carver's Courtyard** onboarding tutorial (`docs/06`).

### Milestone 3: 3-Act Map, 8 Go Bowls & 16 Go Charms
- 12-floor branching map generator (3 Acts × 4 Floors).
- All 8 Balatro-style **Enchanted Go Bowls** & 16 passive **Go Charms** + Merchant Shrine + Meditation Shrine + Mystery Events.
- All 3 Act Bosses (*Mossy Serpent*, *Crystal Weaver*, *Twin-Eye Sovereign*).

### Milestone 4: WebGPU Shaders, Audio & iPad Polish
- 3-pass inline WGSL WebGPU renderer (`board`, `stones`, `vfx`) with seamless high-DPI Canvas2D fallback and `device.lost` recovery.
- Procedural Web Audio synth (iPadOS `interrupted` resume + compressor limiter), hit-stop, shatter particles, two-step iPad tap confirm, and **Master Mode** toggle.
