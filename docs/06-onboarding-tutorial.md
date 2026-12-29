# 06 — Interactive Onboarding Tutorial ("The Stone Carver's Courtyard")

> **Onboarding Principle:** *Teach real Go tactics and roguelike combos through 4 bite-sized, hands-on micro-puzzles (~2.5 minutes total)—zero walls of text, zero fail states, instant tactile joy.*

---

## 1. UX Guarantees & Accessibility

- **First-Launch Flow:** On first launch (`localStorage.stoneBreaker_tutorialDone !== "true"`), the Title Screen highlights **"PLAY TUTORIAL (2 MIN)"** as the primary glowing button, with **"SKIP TO RUN"** cleanly available right beside it.
- **Replay Anytime:** Accessible from the Title Screen (`Tutorial`) and the Pause/Settings drawer (`Replay Tutorial`), even mid-run (returns cleanly without losing saved run state).
- **Zero Walls of Text:** The friendly **Stone Carver** mentor (matching `assets/05-cavern-merchant-shrine.jpg`) speaks in **1–2 short sentences max** (≤ 18 words per bubble) positioned cleanly outside the 9×9 board so the grid is never occluded.
- **Spotlight & Forgiving Input (Step-Gating Contract — Zero Fail States):**
  - Target intersections and required cards glow with a pulsing golden ring and animated pointer ripple.
  - **Card-First Steps (`3A`, `4A`):** All board intersection taps and `End Turn` are soft-blocked until the required Magic Card is played (no stone placed, no suicide error, no Heart loss)—the required card pulses brighter and the Mentor shows a 1-line nudge (*"Play Chain Lightning first!"* in `3A` / *"Play Bomb Stone first!"* in `4A`).
  - **Board-Placement Steps (`1A`, `1B`, `2A`, `2B`, `3B`, `4B`):** `End Turn` is disabled until the spotlighted move resolves (and in `2A`, the single scripted Enemy Phase auto-resolves immediately after `C5` lands so the player cannot stall into damage). Tapping a wrong intersection never loses Hearts—it plays a soft wooden thud, nudges the target highlight brighter, and shows a 1-line hint.
  - Every lesson supports both **iPad Touch (tap-preview → tap-confirm or direct tap on spotlight)** and **Mouse / Apple Pencil**.
- **Progress Indicator & iPad Touch Ergonomics:** Clean 4-pip progress bar at top-center (`Lesson 1 of 4 · Liberties & Capture`, etc.) plus a persistent `Skip` button in the top-right corner. Every interactive tutorial control—including the persistent `Skip` button, card hand targets, tap-confirm controls, and graduation buttons—strictly meets the **`≥ 44×44pt`** minimum iPad touch target size (alongside verified 9×9 board intersections from `docs/07` §2: `50.0–77.1pt` flat pitch and `47.3×45.2pt` to `73.0×69.7pt` tilted `12°` Row 9 hit-boxes across full-screen iPads, strictly `≥ 44×44pt`).

---

## 2. The 4 Playable Lessons (Exact Board States & Scripts)

All 4 lessons take place on the live **9×9 Mossy Courtyard** board using the real rules engine (`sim/engine.py`—no fake hardcoded animations; every capture, Atari ring, Sente stun, Chain Lightning arc, and Bomb Stone detonation runs through the real engine). Coordinates use the standard 9×9 grid (`A9` top-left to `I1` bottom-right, columns `A–I`, rows `9–1`).

### Lesson 1: Liberties & Capture (~30 seconds)
- **Concept Taught:** Every stone has **4 orthogonal liberties** (empty cross neighbors). Reduce a Black group to **0 liberties** to shatter it!
- **Step 1A — Single-Stone Atari:**
  - **Board Setup:** Black stone at `E5`; White stones at `E6`, `E4`, `D5`. Only **`F5`** is open → Black at `E5` pulses with the cyan **ATARI!** ring.
  - **Mentor Prompt:** *"Black stones shatter at 0 liberties. Tap the glowing intersection (`F5`) to capture!"*
  - **Player Action:** Places White stone on `F5` → crisp *Pachi!* clack + 45ms hit-stop + obsidian shatter burst!
- **Step 1B — Connected Group Capture:**
  - **Board Setup:** Two connected Black stones at `D5`, `E5` surrounded by White at `C5`, `D6`, `E6`, `D4`, `E4`, leaving only **`F5`** open (both Black stones share that 1 final liberty!).
  - **Mentor Prompt:** *"Connected stones share liberties. Seal `F5` to shatter both at once!"*
  - **Player Action:** Places White stone on `F5` → **CAPTURE ×2!** celebration toast.

### Lesson 2: Telegraphed Intents & Sente Denial (~45 seconds)
- **Concept Taught:** Black telegraphs its next move with a **crimson intent rune**. Play on that exact intersection to steal **SENTE!** and cancel that group's move!
- **Step 2A — Steal Sente to Save Your Stones:**
  - **Board Setup (2 Black groups, 2 telegraphed intents):**
    - **White (in Atari):** `D5, D4` (1 remaining liberty at **`C5`**, threatened for `−2 ♥` if unblocked).
    - **Black Stone Hunter (1 connected 8-stone group):** `D6, E6, E5, E4, E3, D3, C3, C4` (`hunter` archetype) — deterministically telegraphs its crimson capture intent rune directly on **`C5`**.
    - **Black Crawler (1 stone):** `I8` (`crawler` archetype, 2 liberties `I9` and `I7`), flanked by a connected **White corner wall** at `H9, H8, H7, H6, I6` (5 stones, 8 liberties) — deterministically telegraphs spreading to **`I7`**.
  - **Mentor Prompt:** *"Red runes show Black's next strike! Play `C5` to steal SENTE and cancel its attack."*
  - **Player Action:** Places **Free White Stone** on **`C5`** → red rune shatters with golden **"SENTE DENIAL!"** chime! White `{C5, D5, D4}` escapes Atari with **2 liberties (`B5, C6`)**. Enemy Phase auto-resolves: the entire 8-stone Stone Hunter group is denied and skips its move (`0 ♥` lost), while only the Crawler advances to **`I7`**, becoming `{I8, I7}` trapped in **Atari** with **1 remaining liberty (`I9`)** (Black cannot legally play `I9` due to suicide).
- **Step 2B — Finish the Capture:**
  - **Mentor Prompt:** *"Nice! Now capture the cornered Crawler (`I8–I7`) at `I9` to finish!"*
  - **Player Action:** Places **Free White Stone** on **`I9`** (spotlighted) → **CAPTURE ×2!** shatters the cornered Crawler (`I8–I7`) and immediately completes Lesson 2 (this step specifically captures the cornered Crawler rather than clearing the remaining 8-stone Hunter, transitioning smoothly into Lesson 3 before Turn 2's Enemy Phase).

### Lesson 3: 1 Free Stone + Magic Cards (`Chain Lightning`) (~45 seconds)
- **Concept Taught:** Every turn you get **1 Free White Stone** PLUS **Energy** for **Magic Cards** that bend Go rules into big combos.
- **Board Setup:** Two separate Black Crawler groups on the 9×9 board, **both starting in Atari (1 liberty each)**:
  - **Group A (`C7, D7`):** 2 connected Black stones surrounded by White at `B7, C8, D8, C6, D6` → **1 liberty (`E7`)**, pulsing **ATARI!**
  - **Group B (`G3, G4`):** 2 connected Black stones surrounded by White at `G5, F4, H4, F3, G2` → **1 liberty (`H3`)**, pulsing **ATARI!**
  - **Hand:** `Chain Lightning (2 Energy)` · **Resources:** `FREE STONE: 1`, `ENERGY: 3/3`.
- **Step 3A — Cast Chain Lightning:**
  - **Mentor Prompt:** *"Play Chain Lightning first—any capture this turn zaps every other group in Atari!"*
  - **Player Action:** Plays **`Chain Lightning` (2 Energy; `1/3` Energy remaining)** → board edges crackle with cyan electric aura, activating the turn-long Chain Lightning buff. *(Board taps and `End Turn` remain soft-blocked until played.)*
- **Step 3B — Trigger the Double-Wipe:**
  - **Mentor Prompt:** *"Now drop your Free Stone on `E7` or `H3` to trigger the double-wipe!"*
  - **Player Action:** Places **1 Free White Stone** on **`E7`** *or* **`H3`** (both spotlighted and legally verified) → captures that 2-stone group (`C7–D7` if `E7`, or `G3–G4` if `H3`), and **Chain Lightning** automatically arcs across the 9×9 board to vaporize the other 2-stone Atari group in a 120ms staggered thunderclap (4 Black stones shattered, 0 Black stones remaining)!
  - **Mentor Prompt on Victory:** *"BOOM! 4 stones shattered in one turn—without losing a single Heart!"*

### Lesson 4: The Two-Eye Nightmare & `Bomb Stone` Throw-In (~45 seconds)
- **Concept Taught:** In Go, a group with **Two Eyes** is immortal to normal captures—and in Stone Breaker, a living Two-Eye fortress erupts for heavy Heart damage every turn! Crack it open with a **Bomb Stone** throw-in!
- **Board Setup:** An already-living **13-stone Eye-Weaver ring** (`C7, D7, E7, F7, G7, C6, E6, G6, C5, D5, E5, F5, G5`) encircled outside by **15 White stones** (`C8, D8, E8, F8, G8, C4, D4, E4, F4, G4, B7, B6, B5, H7, H5`), leaving **`H6`** open as its single exterior liberty:
  - Both interior intersections **`D6`** and **`F6`** are completed crimson **True Eyes** (`is_living_two_eye = True`), pulsing **`LIVING TWO-EYE! −2 ♥`** (threatening `−2 ♥` eruption damage at end of turn).
  - With `H6` left open, Black's telegraphed intent cleanly targets **`H6`** (`spread`) rather than self-filling an Eye.
  - Normal White placement inside **`D6`** or **`F6`** is illegal suicide—**except** you hold **`Bomb Stone (1 Energy)`**!
  - **Hand:** `Bomb Stone (1 Energy)` · **Resources:** `FREE STONE: 1`, `ENERGY: 3/3`.
- **Step 4A — Infuse Bomb Stone:**
  - **Mentor Prompt:** *"Two Eyes make Black immortal! Play Bomb Stone to turn your Free Stone into an eye-breaker."*
  - **Player Action:** Plays **`Bomb Stone` (1 Energy; `2/3` Energy remaining)** → your Free Stone ignites with golden rune sparks, unlocking **`F6`** as a legal **Throw-In** target (`allow_suicide = True`) with 4 orthogonal blast rings previewed on `F7, E6, G6, F5`. *(Board taps and `End Turn` remain soft-blocked until played.)*
- **Step 4B — Throw-In Detonation:**
  - **Mentor Prompt:** *"Drop your Bomb Stone into `F6`! It blasts all 4 walls and breaks both Eyes!"*
  - **Player Action:** Drops the infused Bomb Stone into **`F6`** *(spotlight locked to `F6` to match the Mentor callout; symmetric `D6` is also illegal normal suicide and likewise breaks both Eyes, so tapping `D6` gently nudges to `F6`)* → dramatic golden blast shatters **`F7, E6, G6, F5`** (4 Black wall stones) plus the Bomb Stone itself (`0 ♥` loss), splitting the ring into 3 mortal Black groups (9 remaining stones; liberties `[4, 2, 2]`), stripping the fortress from **2 True Eyes down to 0 True Eyes** (`D6` loses its shared `E6` wall), cancelling the `−2 ♥` eruption and breaking its immortality → immediate **TUTORIAL COMPLETE!** fanfare!

---

## 3. Graduation Flow

- Celebratory Stone Carver badge: **"APPRENTICE OF THE BOARD — READY FOR THE DESCENT!"**
- Grants a permanent visual checkmark (`Tutorial Complete`), smoothly transitions straight to the **Enchanted Go Bowl** selection screen with **Kaya Wood Bowl** highlighted and ready to click **"BEGIN RUN"**.
- Contextual one-time **Micro-Tooltips** remain gently available during Act I (e.g., first time you visit a **Mystery Shrine** on Floor 2 or a **Meditation Shrine** / **Merchant** on Floor 3, a single dismissible 1-line tooltip explains the choices).
