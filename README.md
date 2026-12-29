# Stone Breaker — Go × Roguelike Dungeon Puzzle

**[Play Live Now (100% Offline iPad PWA)](https://k3nnykw.github.io/stone-breaker/)**

### Play Completely Offline on iPad (Zero Wi-Fi / Cruise Mode)
1. Open **[https://k3nnykw.github.io/stone-breaker/](https://k3nnykw.github.io/stone-breaker/)** in **iPad Safari** while on Wi-Fi and wait ~10 seconds on the Title Screen so the Service Worker (`stone-breaker-v6`) precaches all 103 art/font assets and source modules (~3.5 MB total).
2. Tap **Share → Add to Home Screen**, then open the new **Stone Breaker** Home Screen icon **once while still on Wi-Fi** (iPadOS isolates Home Screen PWA storage from regular Safari).
3. Test in **Airplane Mode** before boarding — runs, cards, procedural soundtrack, and WebGPU/Canvas2D visuals work 100% offline with zero internet.

---

> **Real Go liberties. Sente Denial. Rule-bending Magic Cards. Enchanted Go Bowls.**  
> A 9×9 tactical roguelike deckbuilder where every enemy lives and dies strictly by authentic Go liberties—and letting a boss finish **Two Eyes** is your worst nightmare.

![Stone Breaker 9×9 Combat Board Mockup](assets/01-combat-9x9-board.jpg)

---

## Play the Live WebGPU iPad PWA (`app/`)

Stone Breaker includes a zero-build, offline-capable **WebGPU iPad PWA** (with automatic high-DPI Canvas2D parity fallback and procedural Web Audio stone-clack synth) in [`app/`](app/index.html):

```bash
cd /Users/boos/projects/stone-breaker/app
python3 -m http.server 8080
```

- **Play in browser / iPad Safari:** Open `http://localhost:8080` (on iPad on your LAN, open `http://<mac-ip>:8080` in Safari and tap **Share → Add to Home Screen** for full-screen standalone PWA mode).
- **Run in-browser engine & geometry self-tests:** Open `http://localhost:8080/tests.html`.
- **Run the Python Go engine unit tests & balance simulator:**
  ```bash
  cd /Users/boos/projects/stone-breaker/sim
  python3 -m unittest test_engine.py -v
  python3 simulate.py --selftest
  ```

---

## Locked-In Gameplay Pillars

| Pillar | Design Decision |
|---|---|
| **Pure Go Liberties Only** | Zero HP bars or armor pips on any stone. Every Black stone and Boss Core shatters strictly at **0 liberties**. |
| **Exterminate & Deny Two Eyes** | Win each room by capturing all Black stones (or the Boss's Crown Core). Losing White stones to Black costs **−1 ♥ each**; letting Black complete a living **Two-Eye** fortress erupts for heavy Heart damage until cracked with Eye-Breaking cards. |
| **1 Free White Stone + Magic Hand** | Every turn gives you **1 Free Basic White Stone** (you never brick!) plus **Energy** (base 3) to play Go-First Rule-Bender cards (*Bomb Stone*, *Chain Lightning*, *Ladder Maker*, *Ko Breaker*, *Push*, *Double Move*). |
| **Telegraphed Intents + Sente Denial** | Every active Black group projects a glowing red intent rune showing its next move. Playing a White stone directly on that red intersection steals **SENTE!** and **stuns/cancels** that group for the turn. |
| **Fixed 9×9 Go Intersections** | Always an authentic 9×9 intersection grid (with occasional blocked/cracked intersections in Acts II–III) so your Go reading stays clean and sharp. |
| **Smart Visual Assists (Toggleable)** | Pulsing cyan **ATARI!** rings at 1 liberty, crimson Eye-danger tags, and hover previews showing exact captures & `SENTE!`—plus a **Master Mode** toggle for purists. |
| **3-Act Branching Dungeon (12 Floors)** | *Slay the Spire*-style branching climb (~15–20 min runs) across **Mossy Courtyard → Crystal Caverns → Obsidian Sanctum** with **Go Charms** (relics) and **Enchanted Go Bowls** (Balatro-style run modifiers). |

---

## Visual Concept Mockups

### 1. Core Combat — 9×9 Intersections, Atari & Sente Denial
![9x9 Combat Board Mockup](assets/01-combat-9x9-board.jpg)
- Stones rest strictly on the **9×9 intersections** with zero HP bars.
- Glowing red runes telegraph Black enemy moves; hovering the vital final liberty previews **ATARI! CAPTURE ×3 · SENTE!** before you click.
- Bottom-left shows your **Free White Stone** + **Energy** pool alongside your 4-card hand.

---

### 2. Act III Boss Showdown — *The Twin-Eye Sovereign*
![Act III Boss Fight Mockup](assets/02-boss-twin-eye-sovereign.jpg)
- Massive 3D-perspective carved volcanic 9×9 Go board (`CROWN CORE: 6 LIBERTIES · EYES: 1 / 2`, zero HP bars) depicting the connected Twin-Eye Sovereign fortress holding 1 crimson Eye (`O`) while telegraphing its **2nd Eye** next turn (`-3 ♥` eruption!).
- Dragging a **Bomb Stone (1)** straight into the crimson Eye pocket (*warikomi* throw-in sacrifice) previews blazing orthogonal wall blast crosshairs while the Crown Core remains Blast-Immune.

---

### 3. 3-Act Branching Dungeon Map
![3-Act Branching Dungeon Map](assets/03-dungeon-map-3acts.jpg)
- Chart your path across **Act I: Mossy Courtyard**, **Act II: Crystal Caverns**, and **Act III: Obsidian Sanctum**—choosing between Skirmishes, Horned Elites, Meditation Shrines, Cavern Merchants, and Tsumego Mystery Events.

---

### 4. Enchanted Go Bowls & Magic Card Drafting
![Enchanted Go Bowls and Card Draft UI](assets/04-bowls-and-cards-showcase.jpg)
- **Left:** Pick a Balatro-style **Enchanted Go Bowl** at run start (*Kaya Wood*, *Obsidian*, *Jade Lotus*, and more unlockable bowls) to twist the run's rules.
- **Right:** Draft **Go-First Rule-Bender** cards after every battle (*Chain Lightning*, *Snapback Trap*, *Ladder Maker*).

---

### 5. The Stone Carver's Shrine *(Cavern Merchant)*
![Cavern Merchant Shrine](assets/05-cavern-merchant-shrine.jpg)
- Spend Gold from captures on rare Magic Cards, passive **Go Charm** relics (*Atari Bell*, *Tiger's Mouth*, *Bamboo Seal*), deck thinning (**Purge Card**), and shop rerolls.

---

### Archive: Original Pitch Concept Art
<details>
<summary>View original pitch mockup from <code>nephews-game-ideas</code> (pre-grill-me)</summary>

![Original Concept Art](assets/00-original-concept.jpg)
</details>

---

## Design Documentation Index

| Doc | What's Inside |
|---|---|
| [01 — Core Gameplay Mechanics](docs/01-core-mechanics.md) | 9×9 intersection rules, Pure Liberties, Two-Eye danger, Turn loop, **Sente Denial**, worked ASCII tactical example, Visual Assists & Master Mode |
| [02 — Magic Cards & Archetypes](docs/02-cards-and-archetypes.md) | 6-card Starter Deck, keywords, 26 Go-First Rule-Bender cards across 4 archetypes (*Storm/Atari*, *Sacrifice/Bomb*, *Tempo/Ladder*, *Shape/Ko*), upgrades & combos |
| [03 — Enemies & Act Bosses](docs/03-enemies-and-bosses.md) | 6 Black obsidian enemy AI personalities, 3 Elite encounters, and full designs for *The Mossy Serpent*, *The Crystal Weaver*, and *The Twin-Eye Sovereign* |
| [04 — Go Bowls, Charms & Runs](docs/04-bowls-charms-and-runs.md) | 8 Balatro-style **Enchanted Go Bowls**, 16 passive **Go Charms**, and the 12-floor 3-Act map economy & events |
| [05 — Brainstorms & Prototype Plan](docs/05-brainstorm-and-open-ideas.md) | Tactile stone-clack juice, Daily Tsumego Gauntlet, cosmetic boards, nephew personal touches, and 4-milestone ES-Module WebGPU PWA roadmap |
| [06 — Interactive Onboarding Tutorial](docs/06-onboarding-tutorial.md) | 4-lesson hands-on Stone Carver Courtyard tutorial (Liberties → Sente Denial → Chain Lightning → Two-Eye Bomb Throw-In) |
| [07 — UI, Graphics, WebGPU & iPad UX Spec](docs/07-ui-graphics-and-ipad-spec.md) | WebGPU iPad PWA rationale, 11"/13" touch ergonomics, two-step tap confirm, 3-pass WGSL shader pipeline + Canvas2D fallback, Web Audio synth |
| [08 — Architecture & Balance Simulations](docs/08-architecture-and-balance.md) | Folder architecture, deterministic Go engine contract, and 2,600-run Monte Carlo balance telemetry across all 4 policies & 8 Go Bowls |
