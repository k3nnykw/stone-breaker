# 04 — Enchanted Go Bowls, Go Charms & 3-Act Run Structure

> **Replayability Engine:** Before every run, pick an **Enchanted Go Bowl** (Balatro-style rule twist). During your 12-floor climb across 3 Acts, collect **Go Charms** (passive relics) that reward authentic Go geometry and turn your deck into a finely tuned stone-shattering machine.

---

## 1. Enchanted Go Bowls (Balatro-Style Run Modifiers)

Every run starts with the same lean 6-card deck—but your chosen **Go Bowl (*Goke*)** twists the fundamental rules of the run!

| Go Bowl | Aesthetic | Run Rule Modifier | Playstyle Vibe |
|---|---|---|---|
| **1. Kaya Wood Bowl** *(Starter)* | Warm golden hinoki/kaya wood, smooth clam-shell white stones | **Balanced:** `5 Max ♥` · `3 Energy` · `4 Draw` · Start with `+50 Gold` | Clean, approachable baseline for learning Sente & Liberties. |
| **2. Obsidian Bowl** | Jagged volcanic stone crackling with red arcs | **`+1 Max Energy` (4/turn)**, **`−1 Max ♥` (4 ♥)** | High-tempo glass cannon; explosive multi-card turns from Floor 1! |
| **3. Jade Lotus Bowl** | Translucent emerald jade glowing with teal mist | **Start with 2 random Go Charms**, **`−1 Max ♥` (4 ♥)** & **`−1 Card Draw` on Turn 1** | High-synergy glass-cannon buildcraft right out of the gate. |
| **4. Twin-Stone Bowl** | Carved dual-chamber marble bowl | Deck starts with **+1 extra Double Move & +1 extra Bomb Stone**, **`−1 Max ♥` (4 ♥)** & **`−1 Energy` on Turn 1** (`3 Energy` · `4 Draw`) | High-wire combo glass cannon—extra multi-stone tempo & demolition from Turn 2 onward with tighter Heart margin! |
| **5. Cracked Porcelain Bowl** | Kintsugi gold-repaired white ceramic bowl | Whenever a **Ko** occurs OR a White stone is **sacrificed/captured**, gain **`+1 Energy` & `Draw 1 card`** *(Enemy-Phase capture bonuses arrive at the start of your next turn)* | Rewards fearless Go throw-ins, Snapbacks, and Ko mastery! |
| **6. Golden Dragon Bowl** | Gleaming hammered gold carved with coiled dragons | **Free Shop Rerolls** + **`+15 Gold`** for every multi-stone capture (3+ Black stones at once) | Rich shopaholic runs stacked with Charms and upgraded cards. |
| **7. Fog-Glass Bowl** *(Unlockable)* | Frosted crystalline glass | **First Black group you put in Atari each floor is immediately Stunned** (`5 Max ♥`, `3 Energy`, `4 Draw`) | Tempo-puzzle specialist for surgical Sente setups. |
| **8. Master's Slate Bowl** *(Challenge)* | Matte black traditional slate bowl | **Master Mode forced ON** (no hover previews), **`+2 Max Energy` on Turn 1**, **`+50% Score/Meta-Shards`** | Pure Go reading prestige challenge! |

---

## 2. Go Charms (Passive Relics)

Collected from **Elites**, **Cavern Merchants**, **Boss Chests**, and **Mystery Events**. Every Charm celebrates a real Go concept! *(Any Energy, Card Draw, or Free White Stone triggered during Enemy Phase—such as from a Ladder Maker pursuit or Snapback Trap recapture—arrives at the start of your next turn.)*

### Tempo & Sente Charms
- **🪶 Sente Feather:** Your **first Sente Denial** each turn grants **+1 Energy**.
- **🔔 Atari Bell:** The first time you put a Black group in **Atari** each turn, **Draw 1 card**.
- **⏳ Sandglass Pebble:** Gain **+2 extra turns** on every floor's turn clock.
- **🔄 Time-Stone Charm:** Once per floor, you may **Undo** your entire last action (including card play).

### Go Shape & Geometry Charms
- **🐯 Tiger's Mouth Amulet:** Whenever you form a **Tiger's Mouth** (3 White stones forming a U-jaw around an empty intersection), those 3 stones gain **1-turn Anchor indestructibility** for the upcoming Enemy Phase (once per turn).
- **🎋 Bamboo Joint Seal:** Whenever you complete a **Bamboo Joint** (parallel double-stone link), gain **+1 Energy** (once per turn).
- **⭐ Hoshi Crystal:** Placing your **Free White Stone** on any of the five **Star Points** draws **1 card** (once per star point per floor).
- **📐 Corner Enclosure Ring:** Capturing a Black group touching a **board corner** grants **+25 Gold** and heals **+1 ♥** (once per floor).

### Capture & Combo Charms
- **⚡ Storm-Glass Bead:** Capturing **3 or more Black stones** in a single move grants **+1 Free White Stone** this turn!
- **💣 Ember Fuse:** **Bomb Stones** also **Draw 1 card** when they detonate *(at the start of your next turn if detonated during Enemy Phase)* and leave a 1-turn Void Spark behind.
- **🪞 Snapback Mirror:** The **first White stone** Black captures each floor deals **0 Heart damage** and returns a free copy of your last played card to your hand *(at the start of your next turn)*.
- **🔗 Chain Link Charm:** Whenever you capture **2 or more separate Black groups** in the same turn, gain **+2 Energy** (once per turn).
- **👁️ Eye-Piercer Lens:** Cards played directly inside or targeting an enemy **Eye** space cost **1 less Energy** (minimum 0).

### Economy & Deck Charms
- **🪙 Stone-Carver's Chisel:** Post-combat card rewards show **4 cards** instead of 3.
- **🏮 Lantern of Clarity:** Shop card removals (**Purge**) cost **50% less Gold**.
- **🪷 Lotus Incense:** Visiting a **Meditation Shrine** lets you do **both** Rest (+2 ♥) and Upgrade a card!

---

## 3. 3-Act Branching Dungeon Map (12 Floors, ~15–20 Min)

A crisp, readable *Slay the Spire*-style **12-floor branching DAG** (`assets/03-dungeon-map-3acts.jpg`, shared identically by `sim/simulate.py` and `app/src/engine/runManager.js`) spanning **3 distinct visual realms** (4 floors per Act = **12 floors total**, hitting that sweet spot of a 15–20 minute run!).

| Act | Floors | Visual Biome | Mechanical Escalation | Act Boss |
|---|---:|---|---|---|
| **Act I: Mossy Courtyard** | 1–4 | Sun-dappled mossy temple stone, warm emerald vines | Pure 9×9 board (0 cracks); Crawlers, Hunters, & first Eye-Weavers | **The Mossy Serpent** |
| **Act II: Crystal Caverns** | 5–8 | Glowing cyan crystal abyss, ancient etched runes | 1–3 Cracked intersections; Void Splitters, Ko Phantoms, multi-group Sente puzzles | **The Crystal Weaver** |
| **Act III: Obsidian Sanctum** | 9–12 | Volcanic obsidian temple, glowing amber magma veins | 2–4 Cracked intersections; Stone Anchor Golems, double-intent Elites, Eye races | **The Twin-Eye Sovereign** |

### Canonical 12-Floor Branching DAG Structure (Matches `assets/03-dungeon-map-3acts.jpg`)

Every floor node you enter **consumes that floor**—there are **zero** free off-map pit-stops. Visiting a **Meditation Shrine**, **Cavern Merchant**, or **Mystery Shrine** trades a floor node against competing **Skirmish** / **Elite** rooms, yielding **5–12 battles per full 12-floor clear** (typically **7–9 battles** + **3–5 non-combat nodes** depending on route):

| Floor | Act | Lanes | Per-Floor Node Pool *(Canonical Showcase Order in `assets/03`)* | Outgoing Planar Edges |
|---:|---|---:|---|---|
| **1** | I | 2 | `Skirmish`, `Skirmish` *(opening Courtyard Crawlers `a1_c1`)* | `0→{0,1}`, `1→{1,2}` |
| **2** | I | 3 | `Skirmish`, `Elite`, `Mystery Shrine` | Straight `i→i` + 1 non-crossing diagonal per adjacent pair |
| **3** | I | 3 | `Meditation Shrine`, `Skirmish`, `Cavern Merchant` | All lanes → Floor 4 Boss |
| **4** | I | 1 | `Act Boss` (**The Mossy Serpent**) | Boss → all 3 lanes of Floor 5 |
| **5** | II | 3 | `Skirmish`, `Skirmish`, `Skirmish` | Straight `i→i` + 1 non-crossing diagonal per adjacent pair |
| **6** | II | 3 | `Cavern Merchant`, `Skirmish`, `Mystery Shrine` | Straight `i→i` + 1 non-crossing diagonal per adjacent pair |
| **7** | II | 3 | `Meditation Shrine`, `Elite`, `Skirmish` | All lanes → Floor 8 Boss |
| **8** | II | 1 | `Act Boss` (**The Crystal Weaver**) | Boss → all 3 lanes of Floor 9 |
| **9** | III | 3 | `Skirmish`, `Mystery Shrine`, `Skirmish` | Straight `i→i` + 1 non-crossing diagonal per adjacent pair |
| **10** | III | 3 | `Cavern Merchant`, `Skirmish`, `Elite` | `0→{0}`, `1→{0,1}`, `2→{1}` |
| **11** | III | 2 | `Meditation Shrine`, `Elite` | All lanes → Floor 12 Boss |
| **12** | III | 1 | `Final Boss` (**The Twin-Eye Sovereign**) | *(Run Victory!)* |

- **Seeded Per-Run Variation & Planarity:** Every run generates this exact 12-floor node multiset; on multi-type floors (`2, 3, 6, 7, 9, 10, 11`), the run seed permutes the pool across lanes (with `assets/03-dungeon-map-3acts.jpg` showing the canonical unpermuted showcase roll). For each `3 → 3` transition (`2→3`, `5→6`, `6→7`, `9→10`), every lane keeps its straight edge (`i → i`) and each adjacent pair `(0, 1)` and `(1, 2)` adds exactly one seeded non-crossing diagonal (`i → i+1` OR `i+1 → i`, never both), guaranteeing **0 edge crossings**, `in-degree ≥ 1`, `out-degree ≥ 1`, and genuine multi-floor route planning.
- **Starting Choice:** Each run starts by choosing either Floor 1 lane (`0` or `1`), and clearing Floor 4 / Floor 8 opens all 3 entry lanes of the next Act.

### Map Node Types
1. **⚔️ Skirmish (Combat):** Standard 9×9 puzzle battle. Rewards: Gold (`30–45g`) + Draft 1 of 3 Magic Cards (or Skip for `+25g`).
2. **👹 Elite Encounter:** High-stakes shaped formation. Rewards: Gold (`65–80g`) + Rare/Uncommon Card Draft + **1 Go Charm Relic**!
3. **🪷 Meditation Shrine (Rest Site):** Consumes the floor node. Choose 1 of 3 actions:
   - **Meditate:** Heal **+2 ♥** (up to Max Hearts).
   - **Refine Technique:** Upgrade any Magic Card to its `+` version.
   - **Clear Mind:** Remove 1 card from your deck (once per Act).
4. **🏮 Cavern Merchant (The Stone Carver's Shrine):** Consumes the floor node. Spend Gold on:
   - **4 Magic Cards** (1 guaranteed Rare!)
   - **3 Go Charm Relics**
   - **Purge Card** (`75g`, scales `+25g` per use)
   - **Reroll Stock** (`25g` — free with *Golden Dragon Bowl*!)
5. **❓ Mystery Shrine (Go Lore Events):** Consumes the floor node. Short 2–3 choice storybook events with real Go flavor:
   - *The Ancient Tsumego Slab:* Solve a 1-move classic Go life-and-death puzzle on the spot → win a free **Rare Card** & **Go Charm**! Fail → lose 1 ♥ (non-lethal, down to min `1 ♥`).
   - *The Cracked Goke:* Trade `1 Max ♥` to upgrade **2 random cards** immediately.
   - *The Traveling 9-Dan:* Duplicate any card in your deck OR transform a card into a random Rare.
6. **👑 Act Boss Gate:** Floor 4, Floor 8, and Floor 12. Clearing an Act Boss heals **+2 ♥**, awards a **Boss Go Charm**, and opens the portal to the next realm!
