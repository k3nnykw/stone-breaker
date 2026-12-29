# 08 — Architecture & Simulation-Validated Balance Spec

> **Engineering Goal:** A clean, deterministic, zero-dependency pure-ES-Module codebase where the **Go rules engine**, **enemy AI**, **deck/charm systems**, and **simulation harness** share identical logic—verified mathematically across **2,600 simulated runs** before and after implementation.

---

## 1. Project Folder Architecture

```text
/Users/boos/projects/stone-breaker/
├── README.md                     # Concept hub & visual gallery
├── assets/                       # Concept art & visual mockups (00–05)
├── docs/                         # Complete /gl-verified design specs (01–08)
├── sim/                          # Python Monte Carlo balance simulator & engine tests
│   ├── engine.py                 # Pure 9×9 Go liberties, Two-Eye, Ko, Sente Denial engine
│   ├── content.py                # All 26 cards, 8 bowls, 16 charms, 6 enemies, 3 bosses
│   ├── simulate.py               # Multi-policy Monte Carlo runner & balance report generator
│   └── test_engine.py            # 42 deterministic unit & boundary tests
└── app/                          # Playable High-Fidelity WebGPU iPad PWA (zero-build ES Modules)
    ├── index.html                # iPad PWA entry (standalone, safe-area, manifest)
    ├── manifest.json             # iPad Home Screen web app manifest
    ├── sw.js                     # Offline-first PWA Service Worker cache
    ├── icons/                    # Local SVG/PNG iPad Home Screen icons (zero external fetches)
    ├── styles.css                # Responsive iPad landscape/portrait fantasy-Go UI
    └── src/
        ├── main.js               # App controller, screen state machine, persistence
        ├── engine/
        │   ├── goBoard.js        # Pure 9×9 Go board, liberties, Atari, Simple Ko, Two-Eye, Void Sparks
        │   ├── content.js        # Complete 26-card, 8-bowl, 16-charm, enemy, boss & event data
        │   ├── ai.js             # Deterministic telegraphed enemy intent planner
        │   ├── combat.js         # Turn loop, card execution, Sente Denial, hover simulator
        │   ├── runManager.js     # 3-Act 12-floor map generator, shops, shrines, progression
        │   └── tutorial.js       # 4-stage interactive onboarding tutorial controller
        ├── render/
        │   ├── renderer.js       # Auto-selecting WebGPU -> Canvas2D facade + hit testing
        │   ├── webgpuRenderer.js # 3-pass inline WGSL shader renderer (board, stones, VFX) + device.lost fallback
        │   ├── canvas2dRenderer.js # High-DPI Canvas2D parity fallback + particle system
        │   └── particles.js      # Shared shatter, lightning arc, bomb & sente VFX emitters
        ├── audio/
        │   └── soundEngine.js    # Procedural Web Audio synth + iPadOS resume + compressor limiter
        └── ui/
            ├── hud.js            # Top bar, Free Stone/Energy badges, Card Hand, drag-offset
            ├── mapView.js        # 3-Act branching SVG/HTML interactive dungeon map
            ├── overlays.js       # Bowl picker, Card Draft, Merchant, Shrine, Events, Victory
            └── tutorialUI.js     # Mentor dialogue bubble, spotlight rings, step guidance
```

---

## 2. Deterministic Go Rules Engine Contract

Both `sim/engine.py` and `app/src/engine/goBoard.js` enforce these exact invariants (100% parity with `docs/01-core-mechanics.md`):

1. **Board Representation:** 81 intersections (`row 0..8, col 0..8`), cell values: `EMPTY (0)`, `WHITE (1)`, `BLACK (2)`, `CRACKED (3)`, plus `void_sparks: Set<(row, col)>` — temporary non-stone **Black-only** liberty blockers (block Black liberties, Black placements, and Black True Eyes without choking White liberties; placing a White stone onto a Void Spark consumes it cleanly).
2. **Group & Liberty Calculation:** Standard 4-neighbor BFS flood fill. `CRACKED` cells are treated identically to off-board edges (not traversable, never counted as liberties). `void_sparks` exclude cells from Black liberties only. Groups merge with deterministic `ARCHETYPE_PRECEDENCE`.
3. **Placement & Simple Ko Resolution Order:**
   - Check bounds, `EMPTY` (and not a `void_spark` for Black), and **Simple Ko** (`ko_point == (r, c)` AND `color == ko_color`, where `ko_color` is the *captured opponent*—so the capturing side may freely connect its own Ko, and `allow_ko=True` bypasses Ko for `Ko Breaker` / `Snapback` recapture).
   - Tentatively place stone of color `C`.
   - Resolve all orthogonally adjacent enemy groups (`!C`) with `0` liberties (excluding White groups containing an active `Anchor` stone with `anchor_turns > 0`).
   - Check own group liberties **after** enemy captures. If `0` liberties and `allow_suicide === false` → **Illegal Suicide**, reject! If `allow_suicide === true` (`Bomb Stone` or `Warikomi Wedge`), a Bomb Stone immediately detonates orthogonally (`detonate_bomb`), while a non-bomb throw-in cleanly self-removes into `self_removed` (never leaving a non-anchored 0-liberty group alive on the board).
   - **Simple Ko Assignment (`_is_simple_ko_recapture`):** Triggered strictly when a non-Bomb, non-Anchored single stone captures exactly 1 enemy stone (no blast/multi-recapture), leaving itself as a 1-stone group with 1 liberty at the captured point, and an opponent move there would recapture solely that stone. Non-placement board mutations (`Push`, `Swap`, `Bomb`, `Shatter Eye`, `Crumble Core`) and turn/phase transitions clear Ko (`clear_ko()`), and `clear_void_sparks()` / `tick_statuses()` re-validate active Ko via `_is_ko_still_valid()`.
4. **True Two-Eye Detector (`is_true_eye` / `true_eyes_of_group`):**
   - Strictly **single-intersection** `EMPTY` non-`void_spark` intersections whose orthogonal neighbors belong exclusively to this Black group (or board edges/`CRACKED` cells). Multi-space empty rooms (`1×2`, `2×2`, etc.) count as **0 True Eyes** until subdivided into single-intersection pockets.
   - Real Go **False Eye Diagonal Rule:** Center intersections require `≥ 3` of `4` diagonal neighbors belonging to the group or `CRACKED`; Edge/Corner intersections require **all** in-bounds diagonal neighbors belonging to the group or `CRACKED`.
   - A Black group with `≥ 2` independent True Eyes triggers **Two-Eye Eruption** (`−2 ♥` Standard/Elite, `−3 ♥` Boss) at the end of Enemy Phase.
5. **Telegraphed Intents, Group Liveness & Sente Denial:**
   - Every active Black group plans deterministic intents (`[{group_id, row, col, kind, source_stone, source_stones, archetype}]`) sorted deterministically **Top-to-Bottom, Left-to-Right** by target `(row, col)`.
   - **Sente Denial (`apply_sente_denial`):** Placing a White stone directly on an intent's `(row, col)` marks it denied and cancels all linked intents of that group (including Void Splitter's 2 linked intents and Crystal Weaver's 3 linked Core+Keima intents), while Boss `guard` intents remain independent.
   - **Group Liveness (`resolve_enemy_intents`):** Un-denied intents execute in Top-to-Bottom, Left-to-Right `(row, col)` order if and only if at least one stone in `source_stones` is still alive on the board and the target cell is still legal.
6. **Universal Boss Crown Core Immunity (`can_card_remove_or_move`, `chain_lightning_targets`):**
   - Boss `Crown Core` stones (and any Black group containing a Crown Core for `Chain Lightning`) are universally immune to direct deletion, blast (`Bomb Stone`, `Shatter Eye`, `Crumble Core`), displacement (`Push Stone`, `Phantom Swap`), and 1-liberty `Chain Lightning` sweeps—they must always be captured strictly at **0 Go liberties**.

---

## 3. Balance Targets & Simulation Verification Criteria

Our Monte Carlo simulation suite (`sim/simulate.py`) tests **2,600 complete 12-floor runs** (`250` runs/policy + `200` runs/bowl) across 4 AI player policies to guarantee the game is **genuinely fun, learnable for beginners, and deeply rewarding for tactical Go players**:

| Player Policy | Target Full-Run Win Rate (Kaya Bowl) | Target Avg Floors Reached | Purpose |
|---|---:|---:|---|
| **Random Legal Baseline** | `< 5%` | `1.5 – 3.5` | Proves you can't blindly mash clicks and win—decisions matter! |
| **Novice Player** *(captures Atari + blocks obvious intents, basic card use)* | `20% – 40%` | `6.0 – 9.5` | Accessible for nephews learning Go; beats Act I regularly and sees Act II/III! |
| **Tactical Player** *(reads Sente Denial, prioritizes Eye denial, combos Chain Lightning & Bombs)* | `55% – 75%` | `9.5 – 11.5` | Challenging yet rewarding core roguelike sweet spot (like *Slay the Spire* A0)! |
| **Master Combo Player** *(optimal multi-Atari setup, smart shop/deck thinning, Boss eye-breaking)* | `78% – 92%` | `11.0 – 12.0` | High skill ceiling rewards Go mastery and deckbuilding! |

### Additional Quantitative Balance Guardrails
- **Bowl Balance:** No non-challenge Enchanted Go Bowl should deviate by more than `±18%` win rate from *Kaya Wood Bowl* under the Tactical policy.
- **Floor Pacing:** Average combat room length **4.0 – 8.0 turns per attempted combat room** (`total_turns / rooms_attempted`).
- **Zero Soft-Locks / Zero Crashes:** `0` uncaught exceptions, `0` infinite loops, `0` unplayable deadlocked boards across **100% of simulated turns**.
- **Two-Eye Threat Reality:** Two-Eye eruptions trigger in at least **`≥ 25%` of Novice runs** (per-run metric: `runs_with_two_eye_eruption_pct`), proving the signature Go life-and-death threat actively drives decisions rather than being dead text!

---

## 4. Simulation Tuning Results

Executed via `python3 sim/simulate.py 250 200` (**2,600 complete 12-floor runs** traversing the canonical planar branching DAG from `docs/04` §3 & `assets/03-dungeon-map-3acts.jpg` with zero free off-map pit-stops), `sim/test_engine.py` (**42/42 unit tests PASS**), and `sim/simulate.py --selftest` (**4/4 lethal-sweep boundary tests PASS**); **13/13 balance guardrails PASS, 0 crashes, 0 soft-locks**:

### Skill Progression Curve (`Kaya Wood Bowl`, 250 runs/policy)
| Player Policy | Full-Run Win Rate | Avg Floors Cleared | Avg Battles | Avg Non-Combat | Avg Turns/Combat | Avg Sente Denials | Runs w/ Two-Eye Eruption | Avg Capture Dmg | Avg Overtime Dmg |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Random Baseline** | `0.0%` | `3.16` | `3.15` | `1.01` | `7.69` | `12.27` | `41.6%` | `2.36 ♥` | `1.87 ♥` |
| **Novice** *(learning Go)* | `28.8%` | `8.78` | `6.75` | `2.74` | `7.64` | `59.04` | `29.6%` | `0.96 ♥` | `3.43 ♥` |
| **Tactical** *(core player)* | `61.2%` | `10.48` | `7.77` | `3.10` | `7.09` | `77.44` | `13.2%` | `0.50 ♥` | `2.56 ♥` |
| **Master** *(combo + eye denial)* | `84.4%` | `11.50` | `8.38` | `3.27` | `6.37` | `84.72` | `1.2%` | `0.45 ♥` | `1.09 ♥` |

### All 8 Enchanted Go Bowls (`Tactical` Policy, 200 runs/bowl)
| Go Bowl | Win Rate | Avg Floors | Avg Battles | Avg Turns/Combat | Soft-Locks |
|---|---:|---:|---:|---:|---:|
| **Kaya Wood Bowl** | `62.0%` | `10.70` | `7.89` | `7.17` | `0` |
| **Obsidian Bowl** | `70.0%` | `10.78` | `8.07` | `6.54` | `0` |
| **Jade Lotus Bowl** | `61.5%` | `10.31` | `7.82` | `6.80` | `0` |
| **Twin-Stone Bowl** | `58.5%` | `10.41` | `7.59` | `7.00` | `0` |
| **Cracked Porcelain Bowl** | `69.0%` | `11.01` | `8.20` | `6.99` | `0` |
| **Golden Dragon Bowl** | `64.5%` | `10.68` | `7.68` | `7.07` | `0` |
| **Fog-Glass Bowl** | `62.0%` | `10.72` | `8.07` | `6.99` | `0` |
| **Master's Slate Bowl** | `68.0%` | `10.77` | `8.11` | `6.83` | `0` |

### Key Insights Validated by Simulation
1. **Monotonic Skill Curve on the Real 12-Node Branching DAG (13/13 Guardrails Pass):** `Random 0.0% → Novice 28.8% → Tactical 61.2% → Master 84.4%`, averaging **`6.75–8.38` battles** plus **`2.74–3.27` Shrine/Merchant/Event nodes** per run and crisp **`6.37–7.69`** turns per attempted combat room across all policies and bowls.
2. **Universal Crown Core Immunity:** Verified across all 42 unit tests and 2,600 runs—Bomb Stone cracks the Twin-Eye Sovereign's eye walls while the Crown Core itself dies strictly at 0 Go liberties.
3. **Ultra-Tight Bowl Parity:** All 8 Enchanted Go Bowls sit cleanly inside **`58.5%–70.0%`** (max non-challenge deviation **`8.0%`** vs `≤ 18.0%` guardrail; Kaya Tactical policy vs. bowl benchmarks agree at `61.2%` vs. `62.0%`, `|z| = 0.17`).
4. **Active Two-Eye & Sente Stakes:** Two-Eye eruptions hit `29.6%` of Novice runs and `13.2%` of Tactical runs, dropping to `1.2%` under Master Eye-Denial play.
