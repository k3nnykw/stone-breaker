# 01 — Core Gameplay Mechanics & Rules Engine

> **Design North Star:** *Every rule comes from real Go. Every roguelike twist amplifies Go reading, shapes, and tempo—never HP math.*

---

## 1. The Board: Fixed 9×9 Classic Go Intersections

- **Grid:** Always a clean **9×9 Go board** (81 intersections, 5 *hoshi* star points at `C3`, `G3`, `E5`, `C7`, `G7`).
- **Authentic Placement:** Stones sit strictly **on the line intersections**, never inside tiles. Adjacency is strictly orthogonal (up, down, left, right):
  - Center intersections have **4 liberties**
  - Edge intersections have **3 liberties**
  - Corner intersections have **2 liberties**
- **Minimal Dungeon Terrain (Act II–III):** To keep tactical reading crisp and uncluttered, boards stay clean in Act I and introduce only one lightweight terrain element in later floors:
  - **Cracked / Blocked Intersections (1–4 per board):** Impassable chasms or jagged rock spires. Neither side can place on them, and they **do not count as liberties**—turning mid-board spots into miniature corners and walls for creative capture nets.

---

## 2. Pure Go Liberties & Capture Rules

There are **zero HP bars, armor pips, or damage numbers** on any stone in Stone Breaker.

1. **Connected Groups:** Orthogonally adjacent stones of the same color form a single connected **group** sharing all adjacent empty intersections (**liberties**).
2. **Atari (1 Liberty):** Any group reduced to exactly **1 liberty** pulses with an electric **ATARI!** warning ring.
3. **Capture (0 Liberties):** The instant a group reaches **0 liberties**, every stone in that group **shatters** and is removed from the board.
4. **Suicide Prevention & Zero-Liberty Invariant:** Standard Go rule—you cannot place a stone that leaves your own group with 0 liberties **after** resolving any enemy captures (only self-detonating/self-removing throw-in cards—specifically *Bomb Stone* and *Warikomi Wedge*—explicitly permit 0-liberty placement, and they immediately detonate or self-remove so no non-Anchored 0-liberty stone ever remains alive on the board; by contrast, *Snapback Trap* is a legal **1-liberty Atari** decoy that remains on the board so Black can capture it and spring the Snapback). When an *Anchor Stone*'s indestructibility expires at turn start, any 0-liberty group is immediately swept.
5. **The Ko Rule (Simple Ko):** When a single stone captures a single opposing stone and is left alone in Atari (1 liberty, non-Anchored, non-Bomb, and an immediate recapture at the emptied point would capture **only** that single stone), the captured side cannot immediately recapture at that Ko point on the very next move.
   - The **capturing side** is always free to connect its own Ko (e.g., via *Double Move*), which clears the Ko without counting as a Ko retake.
   - Playing a **Ko Threat** (any other placement or non-placement board mutation such as *Push*, *Swap*, or *Bomb*), letting the restricted side's phase end, or playing the **Ko-Breaker** card resolves or overrides the Ko battle for massive roguelike rewards!
6. **True Eyes vs. False Eyes:** An empty, non-spark intersection is a **True Eye** of a connected group *G* if and only if:
   - Every in-bounds orthogonal neighbor belongs to the **same connected group *G*** or is a **Cracked** intersection (`×`, acting as an impassable wall).
   - Its in-bounds diagonal neighbors belonging to ***G* or Cracked** meet the Go diagonal threshold: **≥ 3 of 4** in the center, **2 of 2** on an edge, or **1 of 1** in a corner. (Anything less is a **False Eye**.)
   - Multi-space empty rooms (e.g., 1×2 chambers) count as **0 True Eyes** until subdivided into distinct single-intersection True Eyes. A Black group with **≥ 2 distinct True Eyes** is unconditionally alive and triggers a **Two-Eye Eruption**.
7. **Void Sparks (Temporary Black Liberty Blockers):** Cards and charms (*Liberty Drain*, *Thunder Clap*, *Net Snare*, *Ember Fuse*) can place temporary **Void Sparks** on empty intersections. Void Sparks are non-stone energy markers that restrict **Black only**: they do **not** count as Black liberties, block Black placements, and disqualify an intersection from being a Black True Eye—without ever choking White liberties or causing White self-capture Heart loss. White may still legally place a stone on a Void Spark intersection (consuming the spark). Unless cleared earlier (*Thunder Clap* sparks clear before Enemy Resolution), Void Sparks expire at the start of your next turn; whenever Void Sparks are cleared, active Ko legality is re-validated so no stale Ko persists.

---

## 3. Win Conditions & Heart Damage

Your player character carries **Ruby Hearts** across the entire 3-Act run (default **5 Max Hearts**).

### How You Clear a Floor (Victory)
- **Standard & Elite Rooms:** Capture **every Black stone** on the board.
- **Boss Rooms:** Capture the Boss's **Crown Core** formation (shattering the Crown Core collapses any remaining boss minions). **Crown Core Universal Immunity:** Boss Crown Core stones are immune to **all** direct deletion, blast, displacement, swap, and 1-liberty shatter card effects—including *Bomb Stone*, *Crumble Core*, *Shatter Eye*, *Push Stone*, *Phantom Swap*, and *Chain Lightning*. Those cards still affect surrounding non-Crown stones and non-Crown Atari groups cleanly, while any group containing a Crown Core must **always** die strictly at **0 Go liberties**.

### How You Take Damage (Stakes)
| Trigger | Damage | Tactical Meaning |
|---|---|---|
| **Black captures your White stones** | **−1 ♥ per White stone captured** | Reckless sacrifice hurts! Real Go sacrifices (*tesuji* / *throw-ins*) become tense risk-reward decisions unless mitigated by cards/charms. |
| **Black completes Two Eyes** | **−2 ♥** (Standard/Elite) or **−3 ♥** (Boss) **every turn it stays alive** | A living Two-Eye group cannot be captured by normal Go moves! If you let it finish its 2nd Eye, it erupts with volcanic energy until you crack one eye open with an Eye-Breaking card (*Bomb Stone*, *Push*, *Swap*) or clear the boss. |
| **Turn Clock Expires** | **−1 ♥ per overtime turn** | Prevents infinite stalling; generous per-room par (typically 10–14 turns) keeps rooms snappy and urgent. |

> **Why Two Eyes Is the Ultimate Villain:** Every Go player learns early that *two separate eyes = unconditional life*. Making Two Eyes the dungeon's most terrifying win-condition threat teaches real Go life-and-death (*tsumego*) naturally—without a single tutorial wall of text!

---

## 4. The Player's Turn: 1 Free White Stone + Magic Cards

Each turn follows a razor-sharp 3-phase loop:

### Phase 1: Start of Turn
1. Gain **1 Free Standard White Stone** (always available—you can never "brick" a hand).
2. Refill **Energy** to Max (default **3 Energy**).
3. Draw **4 Magic Cards** from your Draw Pile (reshuffling Discard when empty).
4. **Enemy Intents Update:** Every living Black group projects its glowing **crimson telegraphed intent rune** onto the intersection it plans to play on this turn.

### Phase 2: Player Actions (Any Order!)
You may spend your **1 Free White Stone** and play **Magic Cards** (paying Energy) in **any order**:
- Play a Magic Card *before* your free stone (e.g., **Push** a Black stone into a wall, then drop your free stone to capture!).
- Play a Magic Card *modifying* your next stone (e.g., infuse your stone into a **Bomb Stone** or **Anchor Stone**).
- Drop your free stone first to set up **Atari**, then fire **Chain Lightning** or **Double Move** to sweep the board!

### Phase 3: Enemy Resolution
1. Any Black intent whose telegraphed red rune was **blocked by your White stone** suffers **SENTE DENIAL** and is cancelled for the turn!
2. All remaining un-denied intents whose source Black group still has at least one surviving un-stunned stone execute in strict deterministic order by **intent target `(row, col)` — Top-to-Bottom, Left-to-Right** (numbered `1`, `2`, `3` on the board so visual rune order always matches exact collision order).
3. Resolve captures (if Black captures White stones → lose Hearts) and check for **Two-Eye Eruptions**.
4. Discard remaining hand and begin the next turn.

---

## 5. Signature Mechanic: Telegraphed Intents & Sente Denial

Inspired by *Into the Breach* fused with Go's sacred concept of **Sente** (seizing initiative):

- Each disconnected Black enemy group on the 9×9 board displays **1 glowing red primary rune** on the exact intersection it intends to play next turn. Certain elite/boss enemies also telegraph **additional runes**:
  - **Void Splitter** (even turns): projects **1** linked **`split`** one-space jump rune alongside its primary rune (2 linked runes total).
  - **Crystal Weaver Boss** (even turns): projects **2** linked **`split`** Knight's-Move (*keima*) jump runes alongside its primary rune (3 linked runes total).
  - **Mossy Serpent** & **Twin-Eye Sovereign Bosses**: project **1** independent **`guard`** rune alongside their primary rune (2 runes total).
- **Sente Denial:** Placing any legal White stone directly onto a red intent intersection—**including self-detonating *Bomb Stone* and self-removing *Warikomi Wedge* decoy throw-ins**—**steals Sente** on impact with a crisp *"SENTE!"* chime:
  - **Standard groups (1 rune):** that entire Black group loses its move this turn.
  - **Linked `split` enemies (Void Splitter / Crystal Weaver):** blocking **any** of the group's linked runes cancels its primary rune and **all** of its `split` runes for that turn.
  - **Independent Boss `guard` runes (Mossy Serpent / Twin-Eye Sovereign):** blocking the primary rune cancels the primary rune (and any `split`), while the Boss's secondary `guard` rune remains active unless separately blocked; blocking the `guard` rune cancels only the `guard` rune.
- **Group Liveness:** Removing or pushing a single stone from a multi-stone Black group does **not** cancel its intent while other stones in that group survive; capturing the entire source group (or stunning it) cancels all of its intents.
- **Why This Creates Incredible Decisions:**
  - Early floors have **1–2 Black groups** → easy to grasp: block the scary move or finish a capture.
  - Mid/late floors have **2–4 Black groups** telegraphing simultaneously:
    - Group A wants to **close its 2nd Eye**!
    - Group B wants to **put your 3-stone wall in Atari**!
    - Group C wants to **connect to Group A** (combining their liberties)!
  - With only **1 Free White Stone**, you can only steal Sente from *one* group for free—unless you:
    1. Find a **shared vital intersection** (a *miai* / double-purpose move) that threatens both!
    2. **Capture Group B** outright before it can act!
    3. Spend Energy on Magic Cards (*Double Move*, *Chain Lightning*, *Push*, *Freeze*) to solve multiple threats in a single brilliant turn!
- **Group Splitting & Merging Twist:**
  - If two Black groups **merge** into one connected group, they combine into **1 single intent** next turn (fewer actions, but harder to surround!).
  - If you **cut** a large Black group into two pieces, each half now acts independently—easier to kill individually, but double the intents if you don't capture one fast!

---

## 6. Worked Turn Example (ASCII 9×9 Board)

Legend: `.` empty intersection · `○` White stone · `●` Black stone · `×` Cracked spire · `!` Black red intent

```text
    A B C D E F G H I
  9 . × ● . ● ○ . . .    <- Group A (6-stone Eye-Weaver: C9,E9,B8-E8) has
  8 ! ● ● ● ● ○ . . .       1 True Eye at D9 and ONLY 2 liberties (D9, A8),
  7 ○ ○ ○ ○ ○ . . . .       telegraphing A8 (!) to seal a 2nd True Eye at A9!
  6 . . . . . . . . .
  5 . . . . . ○ . . .
  4 . . . . ○ ● ○ . .    <- Group B (2 Black stones at F4-F3) is in
  3 . . . . ○ ● ! . .       ATARI (1 liberty at G3!) and telegraphs
  2 . . . . . ○ . . .       escaping at G3 (!).
  1 . . . . . . . . .
```

**Your Hand (3 Energy + 1 Free Stone):** `Chain Lightning (2)` · `Push (1)` · `Ladder Maker (1)` · `Ko Breaker (1)`

**The Brilliant Line:**
1. Play **Chain Lightning (2 Energy)**: *"For the rest of this turn, whenever you capture a Black group, shatter every other non-Crown Black group currently in Atari."*
2. Notice Group A has **1 True Eye (`D9`)** and **2 liberties (`D9` and `A8`)**—if Black plays `A8`, the Cracked spire at `B9` plus Black's stones at `A8` and `B8` seal a **2nd True Eye at `A9`**. Play **Ladder Maker (1 Energy)** at **`A8` (`!`)**:
   - You steal **SENTE!** from Group A (blocking its 2nd Eye at `A9` AND cancelling its turn!).
   - Group A drops from 2 liberties to **1 liberty (`D9`)** → **ATARI!**
3. Play your **1 Free White Stone** at **`G3` (`!`)**:
   - **`G3`** steals Sente from Group B and **captures Group B** (0 liberties — 2 stones shattered!).
   - **Chain Lightning** instantly arcs across the board from `G3` to **Group A** (now a non-Crown group in Atari at 1 liberty!)—**shattering the entire 6-stone Eye-Weaver fortress in one electric chain reaction!**
   - **Board cleared! 0 Hearts lost!**

---

## 7. Smart Visual Assists & Master Mode

Designed so a 9-year-old learning Go *and* a 5-dan Go veteran both love every turn:

| Assist Feature | Default Mode (Assist ON) | Master Mode (Assist OFF) |
|---|---|---|
| **Telegraphed Red Intent Runes** | Always shown (core mechanic) | Always shown (core mechanic) |
| **Atari Pulse Ring (1 Liberty)** | Bright cyan electric pulse around endangered groups | Subtle crackle glow |
| **Eye-Threat Warning** | Crimson eye icon + *"2ND EYE NEXT TURN!"* tag | Subtle red eye sigil only |
| **Hover Preview (Before Clicking)** | Shows exact liberty count, highlights all stones that will capture, shows `SENTE DENIAL!` badge & Chain Lightning arcs | Simple ghost white stone only |
| **Illegal Suicide Indicator** | Dimmed red `×` on suicide intersections | Standard Go click rejection chime |
| **Undo / Reset Turn?** | No full-turn undo (roguelike stakes!), unless holding the *Time-Stone Charm* (1 undo per floor) | Same |
