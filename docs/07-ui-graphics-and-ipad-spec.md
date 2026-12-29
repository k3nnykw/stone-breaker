# 07 — UI, Graphics, WebGPU Pipeline & iPad UX Spec

> **Target Platform:** **iPad First** (iPad Pro 11" `1194×834` & 13" `1366×1024`, iPad Air/Mini 4:3, Landscape primary + Portrait adaptive), running as a **zero-install WebGPU Progressive Web App (PWA)** with seamless high-DPI Canvas2D/WebGL2 fallback so it feels indistinguishable from a native 120fps Apple Arcade title.

---

## 1. Platform Decision: Why WebGPU iPad PWA?

| Criterion | Native Swift / Metal | WebGPU iPad PWA (Selected) |
|---|---|---|
| **Visual Fidelity on iPad** | Native Metal 120fps | Native **WebGPU WGSL** shaders running over Metal on iPadOS Safari 26+ at up to **120fps ProMotion** (`devicePixelRatio = 2`), plus high-DPI Canvas2D fallback on older iPadOS |
| **Zero-Friction Sharing with Nephews** | Requires paid Apple Developer cert / TestFlight / Xcode provisioning every 7 days | Open URL on any iPad → *"Add to Home Screen"* → full-screen standalone app (`apple-mobile-web-app-capable`), offline-capable, instant updates |
| **Apple Pencil & Multi-Touch** | Native UIKit/SwiftUI | Native Pointer Events (`pointerType`: `'pen'`, `'touch'`, or `'mouse'`), Pencil hover preview, `touch-action: none`, safe-area insets |
| **Build & `/gl` Verification** | Blocked locally (no `Xcode.app` / `simctl` installed) | Runs live in Chrome 159 (full WebGPU + headless iPad-viewport screenshots + automated E2E verification) and Safari |

---

## 2. iPad Viewport & Ergonomic Layout Architecture

### Primary Layout: iPad Landscape (`1194×834` & `1366×1024`, safe-area aware)

```text
┌──────────────────┬───────────────────────────────────────┬─────────────────┐
│ ♥♥♥♥♥ 5/5  🪙 145│      (Open Top-Center Cavern /        │ [ACT II · F5/12]│  <- Frameless Top-Left +
│ [🪶 🔔 🐯 ⏳]    │       54pt Sculpted Boss Crest)       │ [TURN 6]   [⚙]  │     Forged Bronze Ribbon
│  Kaya Wood Bowl  │                                       │  [ASSIST: ON]   │     (Landscape Combat;
│                  │       9×9 38° 3D STONE GO BOARD       │  [DECK] [DISC.] │      56pt bar Portrait/Tut)
│                  │      (907–979pt on Pro 11"/13")       │                 │
│                  │   Intersection pitch = 94.5–102.0pt   │                 │
│                  │      (Zero HP bars on any stone)      │                 │
│                  │                                       │  [CONFIRM] [✕]  │
│ [⚪ FREE STONE: 1]│                                       │                 │
│ [💎 ENERGY: 3/3] │                                       │   [END TURN]    │
├──────────────────┴───────────────────────────────────────┴─────────────────┤
│               [Card 1]  [Card 2]  [Card 3]  [Card 4]  [Card 5]             │  <- Card Tray (196pt; 182pt compact)
└────────────────────────────────────────────────────────────────────────────┘
```

### Adaptive Layout Rules (Zero Overlap & `≥ 44pt` Guarantee)
1. **Safe-Area-First Board Sizing Formula:** On any viewport `(W, H)` with safe-area insets `(safeT, safeB, safeL, safeR)` from `env(safe-area-inset-*)` (typically `safeT = 24pt`, `safeB = 20pt`, `safeL = safeR = 0pt` in standalone iPadOS PWA mode):
   - `usableW = W - safeL - safeR`
   - `usableH = H - safeT - safeB`
   - `isPortrait = (usableH > usableW)`
   - **Unified Chrome Constants (Pass 5 — Sculpted 3D AAA+ HUD & 10-Inch iPad Typography):**
     - **iPad Aspect-Ratio Stage Pegging (`computeStageBounds`):** Native iPads (`cssW / cssH <= 1.53`, covering 9.7"/10.2"/10.9"/11"/13" & Mini `1133×744`) run 100% full-bleed (`--stage-l = --stage-r = 0px`). Wider desktop displays (`> 1.53`) center the interactive HUD/board/cards inside `1.44:1` while `#biome-backdrop` & ambient particles remain full-bleed.
     - `topReserve = floatingTopHud ? bossBannerH : (56 + bossBannerH + tutPortraitTopExtra)` — in Landscape Combat (`!isPortrait && !tutorialActive`), frameless sculpted ruby Hearts, 3D Gold Coins, Bowl crest, and bare hanging Go Charm medallions float cleanly at top-left, while a diagonal-pointed forged-bronze Floor/Turn ribbon anchors flush top-right. Boss Crest (`54pt`) overlaps ONLY the non-playable top bezel above Row 9 (`Row 9 stone top >= 10pt` below Boss Crest).
     - `cardTray = (usableH <= 745) ? 182pt : 196pt` (10-inch iPad ornate collectible cards with 4 archetype `.webp` frames, warm cream arched dark-ink title ribbons, and protruding crystal cost orbs: `152×186pt` Standard with `13.0pt` body / `13.0pt` title / `18.0pt` orb; `142×172pt` Compact with `12.2pt` body / `12.0pt` title / `16.0pt` orb; dynamic horizontal fan overlap down to `-62px` fitting 7 cards with zero `.tray-scroll` orb clipping).
     - **Landscape (`!isPortrait`):** `statusStrip = 0pt`, `sideGutters = tutorialActive ? min(230pt, floor(stageW * 0.21)) : min(132pt, floor(stageW * 0.12))`, `boardGapH = 16pt`, `boardGapV = 16pt`. Bottom-Left Resource Anchor (`FREE STONE` + `ENERGY`, `<= 186pt` / `<= 172pt` narrow) and Bottom-Right forged-gold `END TURN` crest (`<= 148pt` / `<= 138pt` narrow) sit strictly below the board flanks, framing the hand corridor. Cards overlap ONLY the non-playable bottom carved border/apron (`Row 1 stone bottom >= 10pt` above `trayTop`).
     - **Portrait (`isPortrait`):** `sideGutters = 0pt`, `statusStrip = 60pt`, `boardGapH = 16pt`, `boardGapV = 20pt`, keeping full carved slab + 3D cliff apron clear of `#portrait-strip`.
   - **Tilt-Aware Board Size Solver:**
     - `availW = max(0, stageW - 2 * sideGutters - boardGapH)`
     - Binary search largest `boardSize <= min(980, availW)` satisfying the playable-grid clearance invariant (`floatingTopHud`: Row 9 top `>= 10pt` below Boss Crest, slab top `>= 4pt` below `safeT`, Row 1 bottom `>= 10pt` above `trayTop`; Portrait/Tutorial: full `slab + skirt` strictly inside `availH`).
2. **Bounded Carved Slab Bezel, Concept-Art Adaptive 38° 3D Pinhole Perspective & True 3D Oblate-Spheroid Go Stones:**
   - **Live Ergonomic Pinhole Camera (`d = 1.78 × boardSize`, `MAX_THETA_DEG = 38.0°`):**
     - `solveAdaptiveThetaDeg(boardSize)` solves the largest `θ ∈ [0°, 38°]` satisfying exact pinhole Row 9 **`min(W_9, H_9) >= 44.1pt`** (`0°` for `boardSize <= 423pt`).
     - Delivers **`35.6°–38.0°`** dramatic concept-art perspective (**`T/B_slab = 0.705–0.719`**, **`H/W = 0.672–0.699`**) across iPad 10.2"/10.9"/11"/13" & pegged Desktop (`1440×900`) while guaranteeing **`>= 44.1pt`** Row 9 hit-boxes and **`>= 10pt`** playable-grid clearance across all **25 tested viewport configs** (`tests.html` Test 10)!
   - **A++ Analytic 3D Oblate-Spheroid Go Stones (`getStone3DParams(thetaRad, radius)`, `H = 0.44`) & Art-Director-Certified 3D Sculpted Sprites:**
     - `STONE_WGSL` performs exact analytic 3D ray-ellipsoid intersection (`O = (u, v cos θ, -v sin θ)`, `D = (0, -sin θ, -cos θ)`, `1.75 × r` quad, uniform-control-flow `fwidth(disc)`, premultiplied alpha `srcFactor: 'one'` Porter-Duff shadow composite — ZERO poker-chip cylinder walls!) paired with our R10-certified 4×-SSAA 3D sprites (`stone_white_3d.webp`, `stone_black_3d.webp`, `stone_boss_demon_3d.webp`, `crown_core_monolith.webp`) pixel-locked to `aspectY = sqrt(cos² θ + 0.44² sin² θ)` and `centerLift = 0.44 * r * sin θ` across both WebGPU and Canvas2D!

### Verified iPad & Desktop Viewport Matrix (Floating Corner HUD Landscape / `topBar = 56pt` Portrait, `pitch = boardSize / 9.6`, `d = 1.78 × boardSize`, Adaptive `θ <= 38.0°`, `sideGutters = min(132pt, floor(stageW * 0.12))`)

| Target Viewport (`tests.html` Test 10 — 25 Configs) | Safe Insets (`T/B`) | Usable / Stage (`W×H`) | `cardTray` / `statusStrip` | `sideGutters` | `boardSize` | Adaptive `θ` | Row 9 Hit-Box | Playable-Grid Overlap |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **iPad Pro 13" Landscape** (`1366×1024`) | `0/0` · `24/20` · `Boss` | `1366×1024` · `1366×980` | `196` / `0` | `132pt` | **`979pt`** | **`38.0°`** | **`73.7×50.8pt`** | `0pt` (bezel-only) |
| **iPad Pro 11" Landscape** (`1194×834`) | `0/0` · `24/20` · `Boss` | `1194×834` · `1194×790` | `196` / `0` | `132pt` | **`907pt`** · **`907pt`** · **`774pt`** | **`38.0°`** · **`38.0°`** · **`34.0°`** | **`68.3×47.1pt`** · **`60.1×44.1pt`** | `0pt` (bezel-only) |
| **iPad Air 10.9" Landscape** (`1180×820`) | `0/0` · `24/20` · `Boss` | `1180×820` · `1180×776` | `196` / `0` | `132pt` | **`887pt`** · **`886pt`** · **`712pt`** | **`38.0°`** · **`38.0°`** · **`30.2°`** | **`66.8×46.0pt`** · **`66.7×46.0pt`** · **`57.0×44.1pt`** | `0pt` (bezel-only) |
| **iPad 10.2" Landscape** (`1080×810`) | `0/0` · `24/20` · `Boss` | `1080×810` · `1080×766` | `196` / `0` | `129pt` | **`805pt`** · **`689pt`** · **`673pt`** | **`35.7°`** · **`28.6°`** · **`27.5°`** | **`61.7×44.1pt`** · **`55.9×44.1pt`** · **`55.1×44.1pt`** | `0pt` (bezel-only) |
| **iPad 9.7" / 4:3 Landscape** (`1024×768`) | `0/0` · `24/20` | `1024×768` · `1024×724` | `196` · `182` / `0` | `122pt` | **`686pt`** · **`653pt`** | **`28.4°`** · **`26.0°`** | **`55.7×44.1pt`** · **`54.1×44.1pt`** | `0pt` (bezel-only) |
| **iPad Mini Landscape** (`1133×744`) | `0/0` · `24/20` · `Boss` | `1133×744` · `1133×700` | `182` / `0` | `132pt` | **`806pt`** · **`671pt`** · **`515pt`** | **`35.7°`** · **`27.3°`** · **`13.1°`** | **`61.7×44.1pt`** · **`55.0×44.1pt`** · **`47.7×44.1pt`** | `0pt` (bezel-only) |
| **Desktop Pegged 1.44:1** (`1440×900`) | `0/0` | `1440×900` (`1296` stage) | `196` / `0` | `132pt` | **`979pt`** | **`38.0°`** | **`73.7×50.8pt`** | `0pt` (bezel-only) |
| **iPad Pro 13" Portrait** (`1024×1366`) | `24/20` | `1024×1322` | `196` / `60` | `0pt` | **`979pt`** | **`38.0°`** | **`73.7×50.8pt`** | `0pt` (full slab) |
| **iPad Pro 11" Portrait** (`834×1194`, Std/Boss/Tut) | `24/20` | `834×1150` | `196` / `60` | `0pt` | **`817pt`** | **`36.3°`** | **`62.3×44.1pt`** | `0pt` (full slab) |
| **iPad 10.2" Portrait** (`810×1080`) | `24/20` | `810×1036` | `196` / `60` | `0pt` | **`793pt`** | **`35.0°`** | **`61.1×44.1pt`** | `0pt` (full slab) |
| **iPad 9.7" / 4:3 Portrait** (`768×1024`) | `24/20` | `768×980` | `196` / `60` | `0pt` | **`751pt`** | **`32.6°`** | **`58.9×44.1pt`** | `0pt` (full slab) |
| **iPad Mini Portrait** (`744×1133`) | `24/20` | `744×1089` | `196` / `60` | `0pt` | **`727pt`** | **`31.1°`** | **`57.7×44.1pt`** | `0pt` (full slab) |

3. **Minimum Touch Targets:** Every interactive button, card, charm icon, map node, shop item, and 9×9 board intersection across all supported full-screen iPad viewports is strictly **`≥ 44.1×44.1pt`**—even on the most foreshortened top row (exact adaptive pinhole Row 9 hit-boxes range **`54.1×44.1pt`** to **`73.7×50.8pt`** across all standard non-Boss iPads & pegged Desktop, and **`47.7×44.1pt`** to **`73.7×50.8pt`** across all **25 tested viewport configs** including Boss & Portrait Tutorial).
4. **Safe Areas & Full-Screen PWA:** Respects `env(safe-area-inset-top/bottom/left/right)` and `100dvh` so the iPad status bar and home indicator never overlap the top HUD or card tray.

---

## 3. Solving Touch Precision & Interaction Contracts on a 9×9 Go Board

Fat-finger misclicks ruin Go games on tablets. Stone Breaker enforces **4 ergonomic interaction contracts**:

1. **Two-Step Tap Confirm (Default on `pointerType === 'touch'`):**
   - **Tap 1 on intersection `X`:** Snaps a **Preview Stone** onto `X`:
     - When **`assistMode === true`** (default Assist ON): renders the glowing golden preview stone plus the live tactical forecast (`CAPTURE ×3`, `SENTE DENIAL!`, Chain Lightning arcs, liberty count, Eye-threat callout, or dimmed red `×` if illegal suicide/Ko).
     - When **`assistMode === false`** (Master Mode, matching `docs/01` §7): renders **a simple ghost White stone only**—zero capture counts, zero Sente/liberty badges, and zero Chain Lightning preview arcs.
   - **Tap 2 on the same intersection `X` (or tap `CONFIRM`):** Commits the stone! Tapping any other intersection smoothly moves the preview there instead.
   - **Non-Occluding `CONFIRM` / `CANCEL` Anchor:** Dedicated `≥ 44×44pt` `CONFIRM` and `CANCEL` buttons appear inside the right action rail (Landscape) or Status Strip (Portrait)—never covering the target intersection or adjacent stones—and may optionally mirror as an edge-clamped `≥ 44×44pt` floating pill outside the active stone's bounding box. Tapping `CANCEL`, tapping any non-board dead space, or pressing `Esc` cancels the pending preview with zero side effects.
2. **Apple Pencil & Mouse Instant Hover:**
   - Moving a mouse or hovering Apple Pencil shows the live preview immediately (respecting the same `assistMode` gating); single tap/click commits directly.
   - Players can toggle `Confirm Tap: Auto / Always / Off` in Settings.
3. **Card Drag Offset (`+48pt` Vertical Lift) & Cancel-on-Drop-in-Tray:**
   - Dragging a targeted card (like `Bomb Stone`, `Push Stone`, `Ladder Maker`, `Phantom Swap`) from the bottom tray projects the golden Bezier aiming ribbon to the offset aiming point **`aim = (fingerX, fingerY - 48pt)`** so the player's finger **never hides** the intersection they're targeting!
   - **Aim-Point Hit-Testing & Cancel-on-Drop-in-Tray:** Both board intersection hit-testing and **Cancel-on-Drop-in-Tray** evaluate the offset aiming point **`(fingerX, fingerY - 48pt)`** rather than raw finger coordinates. Releasing commits whenever the aiming point snaps to a legal board intersection, and cancels (smoothly returning the card to hand without spending Energy or triggering any placement) only when the **aiming point itself** is released inside `cardTray` bounds, off-board, or on `Esc`. Because the offset aiming point remains strictly above `cardTray` across the entire bottom row, `Row 1` preserves its full **`≥ 44pt`** touch target height across all full-screen iPads with zero tray-cancel clipping.
   - Non-targeted buff cards (like `Chain Lightning`, `Double Move`, `Ko Breaker`, `Calm Breath`) activate cleanly by dragging anywhere onto the board (evaluated at the same offset aiming point `(fingerX, fingerY - 48pt)`) OR double-tapping the card.
4. **Assist Lock & End-Turn Guardrails:**
   - **Master's Slate Bowl Lock:** Whenever **Master's Slate Bowl** is active (`docs/04` §1), `assistMode` is forced `false` and the `[ASSIST]` toggle is rendered **locked/disabled** (lock glyph + tooltip: *"Master Mode locked ON by Master's Slate Bowl"*).
   - **End Turn Confirmation:** When `freeStone > 0` and at least **1 legal board placement** exists, tapping `[END TURN]` shows a crisp inline confirmation prompt (*"Free Stone unused — End Turn?"* with `≥ 44×44pt` Confirm/Cancel buttons) so players never skip their Free Stone by mistake. If **`0` legal placements** exist on the board (or `freeStone === 0`), `[END TURN]` commits immediately with zero soft-lock.

---

## 4. Visual Craft & WebGPU Rendering Pipeline

Matches the cohesive hand-painted subterranean fantasy aesthetic established across `assets/01`–`05`:

### Biome Palettes (Synced to 3 Acts)
| Act | Cavern Backdrop | Carved Stone Slab | Accent Crystals / Glow |
|---|---|---|---|
| **Act I: Mossy Courtyard** | Deep forest-slate cavern (`#0c181a → #132824`) | Warm weathered temple limestone (`#7a7866`) with emerald moss edges (`#4e8f54`) | Soft jade-cyan glow (`#58e6d9`) & warm sunlit dust motes |
| **Act II: Crystal Caverns** | Abyssal sapphire-teal cavern (`#07141f → #0c2633`) | Cool slate-blue rune slab (`#66707a`) with cracked fissures | Vibrant cyan crystal clusters (`#38e8ff`) |
| **Act III: Obsidian Sanctum** | Volcanic charcoal-violet abyss (`#120912 → #240f14`) | Dark carved obsidian-basalt (`#35323b`) with gilded trim (`#d69b42`) | Molten crimson-amber magma veins (`#ff5a2a`) |

### Multi-Pass WebGPU Architecture (`app/src/render/webgpuRenderer.js` + `app/src/render/canvas2dRenderer.js`)
When `navigator.gpu` acquires an adapter + device, `#gpu-canvas` renders via a **2-pass WGSL pipeline (`BOARD_WGSL` + `STONE_WGSL`)** at native Retina DPI (capped at `dpr <= 2` for smooth 120Hz thermal headroom), composited seamlessly underneath `Canvas2DRenderer.renderWebGPUOverlay()` on `#overlay-canvas`:
1. **Pass 1 — Hand-Painted Cavern Backdrops & Carved 3D-Perspective Stone Altar Shader (`BOARD_WGSL`):**
   - Renders full-bleed hand-painted biome cavern backdrops (`app/assets/bg/*.webp`) behind a transparent premultiplied-alpha WebGPU canvas (`alphaMode: 'premultiplied'`), paired with a **commanding carved stone Go slab rendered with dramatic concept-art top-down 3D perspective tilt (`θ <= 38.0°`, `d = 1.78 × boardSize`, `T/B_slab = 0.705`, `T/B_grid = 0.748`) + chunky sculpted 3D stone front apron (`idealSkirt = boardSize × 0.056 × (θ / 38°)`)** sampling local UV-aligned `1024×1024` carved temple stone textures (`app/assets/boards/act{1,2,3}_*.webp`) via uniform-control-flow `textureSampleLevel` and cached per-biome `GPUBindGroup`s. Includes deeply etched bounded 9×9 grid lines strictly inside the stone playfield and 5 glowing *hoshi* star points.
2. **Pass 2 — Instanced Analytic 3D Oblate-Spheroid Go Stones, Contact Shadows & Atari Base Halos (`STONE_WGSL`):**
   - Single instanced draw call (zero per-frame `GPUBindGroup`/TypedArray allocations via the `GPUQueue.writeBuffer` offset/length overload) for up to 81 **true analytic `H = 0.44` oblate-spheroid 3D Go stones** (`ScreenU { res, time, thetaRad }`, `1.75 × r` quad extent for zero cast-shadow/dome-lift/Atari-halo clipping, exact ray-ellipsoid intersection matching `getStone3DParams(thetaRad, radius)` with `aspectY = sqrt(cos² θ + 0.44² sin² θ)` and `centerLift = 0.44 * r * sin θ`) plus foreshortened electric-cyan Atari base glows, grounded Porter-Duff contact shadows, and Boss Crown Core molten underglows synchronized with shared stone-drop spring transforms and camera shake (paired seamlessly with the 4×-SSAA 3D sculpted stone sprites in Pass 3):
     - **White Stones:** Foreshortened biconvex alabaster dome with radial convex normal shading, visible shaded lower stone belly rim, warm pearlescent subsurface tint, and specular top-left rim highlight.
     - **Black Stones & Boss Crown Core:** Foreshortened glossy volcanic obsidian biconvex stone with visible lower belly rim, molten glowing archetype-tinted ember fissures, and pulsing golden Boss Crown Core energy (paired with the towering un-squashed faceted 3D monolith spire in Pass 3).
3. **Composited Overlay Pass — Artisan Stone Details, Chasms, Telegraphs & VFX (`Canvas2DRenderer.renderWebGPUOverlay()`):**
   - Guarantees 100% WebGPU/Canvas2D visual parity with zero per-frame `ctx.shadowBlur`: renders biome-matched jagged **Cracked Chasms** (crystal/magma fissures in Acts II–III), rotating electric-violet **Void Sparks** (Black-only liberty blockers), **True Eye** sigils, **Boss Magma Bonds**, rotating **Telegraphed Red Intent** reticles (with Assist-gated `2ND EYE!` badges and crimson `!` warning triangles), etched **White** gold/cyan rune filigree (**Standard**, **Bomb**, **Anchor**, **Surge**, **Decoy/Snapback**), **Black** archetype demon eyes and towering horned **Boss Crown Core** spire, crackling multi-branch electric-cyan **Atari** lightning arcs, hover/Tap-1 previews, sparkling Bezier drag ribbons, 45ms hit-stop shatter shards, jagged **Chain Lightning** arcs, fiery **Bomb Stone** shockwaves, and golden **Sente Denial** starburst rings.
   - **Shader Packaging & Device Recovery:** Both WGSL shaders (`BOARD_WGSL` and `STONE_WGSL`) are exported as inline ES-Module string literals inside `app/src/render/webgpuRenderer.js` (zero async fetch waterfall, 100% offline PWA compatible). On `device.lost` (e.g., iPadOS backgrounding/tab sleep) or synchronous WebGPU error, `GameRenderer` hides `#gpu-canvas` (`display: none`) and transparently falls back to `canvas2dRenderer.js` without dropping game state or crashing.
- **Automatic High-DPI Canvas 2D Fallback (`canvas2dRenderer.js`):** Shares the exact same `RenderState` snapshot & biome palettes—draws layered offscreen-cached stone textures, radial gradients, crisp 9×9 grid lines, Void Sparks, glowing runes, lightning arcs, and shatter particles at 60fps whenever WebGPU is unavailable (so visual parity is guaranteed across all iPads and headless Chrome!).

---

## 5. Typography, Readability & HUD Polish

- **Font Pairing (100% Local Offline Bundled `.woff2` — Zero External Network Dependencies):** Bundled SIL-OFL **`Cinzel`** (`400–900`, `app/assets/fonts/cinzel-latin*.woff2`) for Act banners, embossed buttons, card titles, canvas callouts, and Boss names; bundled **`Plus Jakarta Sans`** (`400–900`, `app/assets/fonts/plus-jakarta-sans-latin.woff2`) for energy/gold counters, warm aged-parchment card rules, and tooltips — eagerly loaded via `document.fonts.load(...)` and precached in `app/sw.js`.
- **Sculpted Emblem Logo & Double-Plate Forged Bronze Chrome:** Title screen displays the bespoke transparent-matted 3D emblem logo (`app/assets/ui/logo_stone_breaker.webp`); buttons and plaques use double-plate chamfered bronze-and-obsidian chrome (`isolation: isolate`, `border: none`, `::before` inset recessed plate) paired with 6 sculpted RGBA WebP HUD icons (`heart_full`, `heart_empty`, `coin_gold`, `energy_gem`, `stone_white`, `icon_settings`).
- **Worst-Case HUD Guarantees:**
  - **10-Inch iPad Collectible Cards (`152×186pt` Standard / `142×172pt` Compact, Playable-Grid Safe & Zero Clipping):**
    - `bottomPad = 4pt`, resting inside `cardTray = 196pt` Standard (`152×186pt`, `13.0pt` body / `13.0pt` title / `11.8pt .long-title` / `18.0pt` orb) or `cardTray = 182pt` Compact (`usableH <= 745`: `142×172pt`, `12.2pt` body / `12.0pt` title / `10.9pt .long-title` / `16.0pt` orb) with `10pt` hover/select lift. In Landscape Combat, cards overlap **only** the non-playable bottom carved border/apron (`Row 1 stone bottom >= 10pt` above `trayTop`); Portrait & Tutorial keep the full slab+skirt clear. Warm aged-parchment rules box (`#1d140c` ink, >10:1 contrast, zero `-webkit-line-clamp`) renders all 52 card faces with 0 clipped titles or descriptions, and dynamic fan overlap fits 7-card `1024×768` hands with zero `.tray-scroll`.
  - **8+ Go Charms (Floating Top-Left in Landscape Combat / Single-Row Scroll in Portrait & Tutorial, Never Wrap):**
    - In Landscape Combat, collected Go Charms hang as bare circular gold-rimmed medallions (`44×44pt`, single-row horizontal scroll up to `min(210px, 18vw)`) floating cleanly below the Top-Left Vitality/Gold readout.
    - In Portrait & Tutorial, they occupy the flexible middle slot of `topBar = 56pt` inside a **strictly single-row horizontal scroll container** (`flex-wrap: nowrap; overflow-x: auto`)—**never wrapping onto a 2nd row** that would overflow into the board. Each Charm retains a strict **`≥ 44×44pt`** tap target with soft edge-fade masks when overflowing, and tapping any Charm opens a safe-area-clamped inspection popover.
  - **Edge-Flipping, Safe-Area-Clamped Overlay Tooltips:**
    - Board callouts (`ATARI! CAPTURE ×4 · SENTE!`) anchor centered **above** the target intersection (`y = intersectionY - stoneRadius - 12pt`) by default so the target stone, preview glow, and player's finger remain unobstructed.
    - On top rows (`row 9`–`8`, or whenever `tooltipTop < safeT + topBar + 8pt`), tooltips automatically **flip below** the target intersection (`intersectionY + stoneRadius + 12pt`).
    - All tooltips and popovers clamp strictly within viewport safe-area playfield bounds: `x ∈ [safeL + 8pt, W - safeR - tooltipW - 8pt]` and `y ∈ [safeT + topBar + 8pt, H - safeB - cardTray - statusStrip - tooltipH - 8pt]`—zero canvas clipping and zero target-stone occlusion.

---

## 6. AAA Procedural Web Audio Soundscape & Multi-Layer Adaptive Soundtrack (`app/src/audio/musicComposer.js` & `soundEngine.js`)

Zero large audio downloads—100% synthesized Web Audio API acoustics unlocked on first user gesture (with crisp Mute & Music/Ambience controls in Settings):
- **Shared Bus Topology, Reverb & iPadOS Lifecycle Safety:** `createMusicAudioGraph()` routes dual-gated `{ musicDryGain, musicWetGain }` (both ramped to `0` simultaneously via `_syncMusicGains()` when muted/disabled — zero wet tail leak!) alongside `sfxGain`, through a synthesized **1.05s stereo cavern `ConvolverNode` reverb** and `DynamicsCompressorNode` limiter (`threshold: -10dB`, `ratio: 6`) + **12-voice SFX polyphony cap**. Shared persistent per-layer filters (`stringLpf`, `kotoBody`, `fluteLpf`, `percShelf`) keep audio-thread CPU safely inside iPadOS's 2.67ms quantum.
- **5-Layer Composed 16-Bar A-B-A-C Interactive Suites (`musicComposer.js`):** Warm detuned Bowed String Choir (finite bar-length chords), Plucked Koto/Guzheng (with *oshide* micro-bend & wood-pick transient), Breathy Shakuhachi Bamboo Flute (delayed 5.1Hz vibrato), Inharmonic Temple Bell / Crystal Celesta, and Velocity-Layered Pitched Taiko & Hyoshigi Percussion across 6 key-locked themes (`title`, `moss`, `crystal`, `obsidian`, `shrine`, `victory`), driven by live `setMusicIntensity(0..1)` combat crossfading and scale-harmonized SFX (`playSente`, `playCapture`, `playCardPlay`) + transition stingers (`boss_intro`, `victory`).
- **Tactile Card Foley:** Subtle crisp parchment-stone hover whisper (`playCardHover`, debounced 90ms) and resonant draw/play snap (`playCardPlay`).
- **Stone Clack (*Pachi!*):** Short filtered noise transient (2–8ms) + wooden kaya-board body resonance (`280Hz` + `620Hz` damped sine) with ±6% pitch jitter so every placement sounds organically handcrafted.
- **Capture Shatter:** Layered crystalline chime + low stone crackle (`110Hz` drop) + ascending shimmer scaled to capture count (`×1` → `×5+`!).
- **Sente Denial:** Crisp temple bell harmonic (`A5 + E6`) snapping cleanly as the red intent shatters.
- **Chain Lightning:** Electric crackle burst + ascending pentatonic arpeggio (`C5 → D5 → E5 → G5 → A5 → C6`) staggered 120ms per chained Atari group.
- **Bomb Stone Blast:** Deep subterranean boom + sparkling ember tail.
- **Two-Eye Eruption Warning:** Low ominous obsidian gong when a Boss nears its 2nd Eye.
