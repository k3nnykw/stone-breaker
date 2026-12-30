/**
 * Stone Breaker — High-Craft High-DPI Canvas2D Parity & Shared VFX/Detail Overlay Renderer.
 * Features:
 * - Tight slab-bounds offscreen `slabCache` baking 56 clipped bottom-span strips of hand-painted
 *   carved stone textures + 3D stone apron + chasm drop shadow + etched 9x9 grid + Hoshi stars (1 drawImage/frame!)
 * - ZERO per-frame `ctx.shadowBlur` calls (5-10x faster on iPadOS WebKit; 2-pass glow strokes & radial gradients!)
 * - Unified zero-GC `AmbientField` (38 drifting biome motes + soft animated volumetric light beams) on EVERY screen
 * - Shared WebGPU + Canvas2D artisan stone details: alabaster gold diamond-mandala filigree, volcanic demon eyes,
 *   towering horned Boss Crown Core obsidian spire, crackling multi-branch electric cyan Atari lightning arcs,
 *   board-coord Bomb scorch decals, sparkling Bezier drag ribbon, and zero-GC pooled VFX!
 */

import { BLACK, BOARD_SIZE, CRACKED, HOSHI_KEYS, WHITE, keyOf, parseKey } from '../engine/goBoard.js';
import { BOWL_THEMES } from '../engine/content.js';
import { resolveBoardTextureKey } from './assetLoader.js';
import { STONE_SPRITE_REG, getLocalPitch, getStone3DParams, isBossDemonStone, isBossEncounter } from './renderer.js';

export { STONE_SPRITE_REG };

export function computeBossDemonSpriteBox(px, py, scale, geom) {
  const reg = STONE_SPRITE_REG.bossDemon;
  const rad = getLocalPitch(geom, scale) * reg.radFactor;
  const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
  const drawW = rad * 2 * (reg.size / reg.domeW);
  const drawH = rad * 2 * aspectY * (reg.size / reg.domeH);
  const cyFrac = reg.cy / reg.size;
  const topFrac = reg.topY / reg.size;
  let drawY = (py - centerLift) - drawH * cyFrac;
  const minTopY = (geom.playTop ?? 8) + 2;
  const hornTopY = drawY + drawH * topFrac;
  if (hornTopY < minTopY) {
    drawY += (minTopY - hornTopY);
  }
  return {
    drawX: px - drawW * 0.5,
    drawY,
    drawW,
    drawH,
    hornTopY: drawY + drawH * topFrac,
    domeWidth: rad * 2,
  };
}

export function computeCrownMonolithSpriteBox(px, py, scale, geom, t = 0, opts = null) {
  const reg = STONE_SPRITE_REG.crownCore;
  const localPitch = getLocalPitch(geom, scale);
  const rad = localPitch * reg.radFactor;
  const hoverBob = Math.sin(t * 2.8) * reg.hoverAmp;
  const topFrac = reg.topY / reg.size;

  // Cap height cleanly against perspective row spacing so the monolith never towers 2+ grid rows upward
  const row = opts?.row;
  const col = opts?.col;
  let rowDy = null;
  let northProj = null;
  if (typeof row === 'number' && typeof col === 'number' && geom?.projectIntersection) {
    if (row > 0) {
      northProj = geom.projectIntersection(row - 1, col);
      rowDy = Math.max(12, py - northProj.y);
    } else {
      const southProj = geom.projectIntersection(1, col);
      rowDy = Math.max(12, southProj.y - py);
    }
  }
  const maxRowDrawH = rowDy !== null ? (rowDy * 2.25) : Infinity;

  // North-neighbor (r - 1, c) readability safeguard: shift anchor modestly lower when north is
  // occupied/focused so the monolith keeps commanding 1:1 presence while exposing the north
  // Boss Demon's horns, brow, and eyes cleanly across Landscape & Portrait in Acts I-III
  const northOccupied = Boolean(opts?.northOccupied);
  const northHovered = Boolean(opts?.northHovered);
  const northTargeted = Boolean(opts?.northTargeted);
  const northFocused = Boolean(opts?.northFocused || northHovered || northTargeted);
  const useNorthAnchor = Boolean((northOccupied || northFocused) && northProj);
  const anchorY = useNorthAnchor ? reg.northOccupiedAnchorY : reg.anchorY;
  const tipAboveAnchor = anchorY - topFrac;
  const minSpireTop = (geom.playTop ?? 8) + 4;
  const maxPlayTopDrawH = Math.max(rad * 1.9, (py - minSpireTop - reg.hoverAmp) / tipAboveAnchor);

  // Commanding presence wider than adjacent Row 1 Boss Demons at true 1:1 sprite aspect ratio
  const row1DemonDomeW = localPitch * STONE_SPRITE_REG.bossDemon.radFactor * 2;
  const minCommandingDrawH = (row1DemonDomeW / reg.rockWFrac) * 1.04;
  let drawH = Math.min(rad * 2.60, maxPlayTopDrawH, maxRowDrawH);

  if (useNorthAnchor) {
    const nDemon = computeBossDemonSpriteBox(northProj.x, northProj.y, northProj.scale, geom);
    const northBrowY = nDemon.drawY + nDemon.drawH * (120 / 320);
    const maxNorthClearDrawH = (py - northBrowY - reg.hoverAmp) / tipAboveAnchor;
    drawH = Math.min(drawH, maxNorthClearDrawH);
  }
  if (northHovered) {
    drawH = Math.min(drawH, Math.max(minCommandingDrawH * 0.96, drawH * 0.94));
  }

  // Strictly 1:1 aspect ratio matching the 320x320 crown_core_monolith.webp (zero horizontal stretch!)
  const drawW = drawH;
  const drawY = py - drawH * anchorY + hoverBob;
  const worstCaseSpireTopY = py - drawH * tipAboveAnchor - reg.hoverAmp;
  const alpha = northHovered ? 0.72 : (northTargeted ? 0.86 : 1.0);
  return {
    drawX: px - drawW * 0.5,
    drawY,
    drawW,
    drawH,
    alpha,
    spireTopY: drawY + drawH * topFrac,
    worstCaseSpireTopY,
    rockBodyWidth: drawW * reg.rockWFrac,
  };
}

const BIOMES = {
  moss: {
    slabCenter: '#837d6b',
    slabEdge: '#5b5648',
    rimTop: '#4e5243',
    rimBot: '#2f3228',
    rimSkirt: '#1d1f18',
    trim: '#d2ac5e',
    line: 'rgba(24, 21, 16, 0.84)',
    lineHi: 'rgba(235, 224, 188, 0.24)',
    hoshi: '#ebc56c',
    glow: 'rgba(72, 230, 190, 0.22)',
    crystal: '#6cf2c2',
    moteColors: ['#8cfad0', '#ffe694', '#5ce6b8'],
    rayColor: 'rgba(116, 244, 204, 0.055)',
  },
  crystal: {
    slabCenter: '#687684',
    slabEdge: '#424e5b',
    rimTop: '#354354',
    rimBot: '#1f2836',
    rimSkirt: '#131924',
    trim: '#8dd8f2',
    line: 'rgba(14, 22, 32, 0.86)',
    lineHi: 'rgba(170, 230, 255, 0.24)',
    hoshi: '#80ecff',
    glow: 'rgba(56, 232, 255, 0.24)',
    crystal: '#4ceeff',
    moteColors: ['#70f4ff', '#d4fbff', '#52c8ff'],
    rayColor: 'rgba(84, 232, 255, 0.065)',
  },
  obsidian: {
    slabCenter: '#3a3442',
    slabEdge: '#231e2b',
    rimTop: '#2c222d',
    rimBot: '#1a121b',
    rimSkirt: '#0f0910',
    trim: '#e4a74c',
    line: 'rgba(8, 6, 12, 0.90)',
    lineHi: 'rgba(255, 162, 84, 0.20)',
    hoshi: '#f2b852',
    glow: 'rgba(255, 92, 42, 0.28)',
    crystal: '#ff7033',
    moteColors: ['#ff8838', '#ffd266', '#ff4626'],
    rayColor: 'rgba(255, 126, 56, 0.055)',
  },
  jade: {
    slabCenter: '#5c786e',
    slabEdge: '#3a4f48',
    rimTop: '#2e403a',
    rimBot: '#1b2723',
    rimSkirt: '#0e1613',
    trim: '#c4ab74',
    line: 'rgba(18, 30, 26, 0.86)',
    lineHi: 'rgba(180, 232, 210, 0.22)',
    hoshi: '#7efad4',
    glow: 'rgba(62, 240, 186, 0.28)',
    crystal: '#72ffd6',
    moteColors: ['#56f4c4', '#a8ffea', '#ffb0d8'],
    rayColor: 'rgba(68, 240, 190, 0.072)',
  },
  porcelain: {
    slabCenter: '#968e82',
    slabEdge: '#6e665c',
    rimTop: '#4a3230',
    rimBot: '#2a1a1a',
    rimSkirt: '#160d0e',
    trim: '#e2c388',
    line: 'rgba(36, 26, 22, 0.84)',
    lineHi: 'rgba(252, 230, 178, 0.24)',
    hoshi: '#ffd884',
    glow: 'rgba(245, 204, 114, 0.26)',
    crystal: '#ffb6c8',
    moteColors: ['#ffb8cb', '#ffe296', '#ff8fb0'],
    rayColor: 'rgba(255, 196, 168, 0.068)',
  },
  twin_stone: {
    slabCenter: '#505766',
    slabEdge: '#343a47',
    rimTop: '#424754',
    rimBot: '#262a34',
    rimSkirt: '#13161d',
    trim: '#d2d4dc',
    line: 'rgba(18, 20, 28, 0.88)',
    lineHi: 'rgba(216, 228, 255, 0.22)',
    hoshi: '#e6eeff',
    glow: 'rgba(212, 226, 255, 0.26)',
    crystal: '#eef4ff',
    moteColors: ['#f2f6ff', '#b8ceff', '#d4e2ff'],
    rayColor: 'rgba(218, 230, 255, 0.068)',
  },
  golden: {
    slabCenter: '#685239',
    slabEdge: '#443321',
    rimTop: '#4d3820',
    rimBot: '#2c1e10',
    rimSkirt: '#181007',
    trim: '#e6be6c',
    line: 'rgba(26, 18, 10, 0.88)',
    lineHi: 'rgba(248, 214, 134, 0.22)',
    hoshi: '#ffe26a',
    glow: 'rgba(255, 210, 76, 0.30)',
    crystal: '#ffe478',
    moteColors: ['#ffe468', '#ffb830', '#fff2a8'],
    rayColor: 'rgba(255, 214, 88, 0.082)',
  },
  slate: {
    slabCenter: '#48484f',
    slabEdge: '#2e2e34',
    rimTop: '#38363d',
    rimBot: '#201e24',
    rimSkirt: '#111014',
    trim: '#a8a29c',
    line: 'rgba(16, 15, 22, 0.90)',
    lineHi: 'rgba(202, 188, 236, 0.20)',
    hoshi: '#cbb2ff',
    glow: 'rgba(180, 146, 255, 0.28)',
    crystal: '#d4beff',
    moteColors: ['#c8a8ff', '#9278ff', '#e4d8ff'],
    rayColor: 'rgba(168, 136, 255, 0.078)',
  },
};

const AMBIENT_PRESETS = {
  title: { colors: ['#ffe48c', '#6ef4ff', '#ff9248'], ray: 'rgba(255, 222, 136, 0.06)', speed: 16, driftUp: true },
  bowl_picker: { colors: ['#ffe084', '#72f0d4', '#ffd068'], ray: 'rgba(255, 214, 122, 0.055)', speed: 13, driftUp: true },
  map: { colors: ['#7ef4c8', '#68ecff', '#ff8e42'], ray: 'rgba(160, 236, 255, 0.045)', speed: 12, driftUp: true },
  merchant: { colors: ['#ffd06e', '#ff9944', '#ffe9a8'], ray: 'rgba(255, 192, 92, 0.065)', speed: 15, driftUp: true },
  shrine: { colors: ['#84f8d2', '#ffe6a6', '#72e8ff'], ray: 'rgba(116, 244, 204, 0.06)', speed: 11, driftUp: true },
  victory: { colors: ['#fff0a6', '#ffd258', '#8cf6ff'], ray: 'rgba(255, 226, 122, 0.085)', speed: 20, driftUp: true },
  defeat: { colors: ['#ff6842', '#ff3b30', '#ffb066'], ray: 'rgba(255, 72, 48, 0.05)', speed: 18, driftUp: true },
};

const AMBIENT_COUNT = 38;

export class Canvas2DRenderer {
  constructor(canvas, assetLoader = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.assets = assetLoader;
    this.cssW = 1194;
    this.cssH = 834;
    this.dpr = 1;
    this.backend = 'canvas2d';
    this.lastAmbientPreset = null;

    // Tight slab-bounds offscreen cache (invalidated only on biome/size/tilt/tex-load change)
    this.slabCache = null;
    this.slabCacheKey = null;
    this.slabCacheOriginX = 0;
    this.slabCacheOriginY = 0;
    this.slabCacheCssW = 0;
    this.slabCacheCssH = 0;

    // Shared architectural 3D board frame cache (corner buttresses, bronze edge clasps, recessed tablet shadow,
    // and carved temple-relief front pedestal cliff — 1 drawImage/frame, 100% WebGPU & Canvas2D parity!)
    this.archFrameCache = null;
    this.archFrameCacheKey = null;
    this.archFrameOriginX = 0;
    this.archFrameOriginY = 0;
    this.archFrameCssW = 0;
    this.archFrameCssH = 0;

    // Pre-allocated zero-GC ambient mote descriptors
    this.ambientMotes = Array.from({ length: AMBIENT_COUNT }, (_, i) => ({
      phase: i * 1.6180339887,
      xFrac: ((i * 37.17) % 100) / 100,
      yOffset: ((i * 53.73) % 100) / 100,
      size: 1.4 + (i % 4) * 0.75,
      swayAmp: 12 + (i % 5) * 7,
      swayFreq: 0.45 + (i % 6) * 0.14,
      speedScale: 0.65 + (i % 5) * 0.22,
      colorIdx: i % 3,
    }));
  }

  resize(cssW, cssH, dpr = Math.min(2, window.devicePixelRatio || 1)) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
  }

  // Non-combat live animated atmosphere behind Title, Bowl Picker, 3-Act Map, Merchant, Shrine, Victory/Defeat
  renderAmbientOnly(scene, biomeKey, timeMs, bowlId = null) {
    const ctx = this.ctx;
    const t = timeMs / 1000;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const bowlTheme = bowlId ? BOWL_THEMES[bowlId] : null;
    const hasPreset = Object.prototype.hasOwnProperty.call(AMBIENT_PRESETS, scene);
    const fallbackBiome = BIOMES[biomeKey] ? biomeKey : 'moss';
    let colors, ray, speed, weather;
    if (bowlTheme && (scene === 'bowl_picker' || !hasPreset)) {
      colors = bowlTheme.moteColors;
      ray = bowlTheme.rayColor;
      speed = bowlTheme.weather === 'embers' ? 24 : (bowlTheme.weather === 'storm' ? 22 : 15);
      weather = bowlTheme.weather;
      this.lastAmbientPreset = `${scene}:${bowlId}`;
    } else if (hasPreset) {
      const preset = AMBIENT_PRESETS[scene];
      colors = preset.colors;
      ray = preset.ray;
      speed = preset.speed;
      weather = 'fireflies';
      this.lastAmbientPreset = scene;
    } else {
      colors = BIOMES[fallbackBiome].moteColors;
      ray = BIOMES[fallbackBiome].rayColor;
      speed = 14;
      weather = 'fireflies';
      this.lastAmbientPreset = fallbackBiome;
    }
    this._drawAmbientField(ctx, colors, ray, speed, t, weather);
    ctx.restore();
  }

  _resolveBiomeWithBowl(biomeKey, bowlId, boardTexKey = biomeKey) {
    const base = BIOMES[boardTexKey] || BIOMES[biomeKey] || BIOMES.moss;
    // Kaya Wood Bowl follows Act progression in Acts 2/3 (Crystal/Obsidian) so it keeps Act Hoshi & crystal shimmer!
    const useBowlOv = Boolean(bowlId && (bowlId !== 'kaya' || boardTexKey === 'moss'));
    const ov = useBowlOv ? BOWL_THEMES[bowlId]?.boardOverrides : null;
    if (!ov) return base;
    return { ...base, ...ov };
  }

  render(state, geom, particles, timeMs) {
    const ctx = this.ctx;
    const biomeKey = state.biome === 'crystal' ? 'crystal' : (state.biome === 'obsidian' ? 'obsidian' : 'moss');
    const bowlId = state.bowlId || null;
    const boardTexKey = resolveBoardTextureKey(biomeKey, bowlId);
    const bowlTheme = bowlId ? BOWL_THEMES[bowlId] : null;
    const biome = this._resolveBiomeWithBowl(biomeKey, bowlId, boardTexKey);
    const cacheTag = bowlId ? `${boardTexKey}:${biomeKey}:${bowlId}` : boardTexKey;
    const t = timeMs / 1000;
    const [sx, sy] = particles.getShakeOffset();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Live ambient volumetric light shafts & per-Bowl bespoke weather (snow, embers, sakura, lotus, gold, storm)
    this.lastAmbientPreset = cacheTag;
    const weather = bowlTheme?.weather || (biomeKey === 'obsidian' ? 'embers' : 'fireflies');
    const moteCols = bowlTheme?.moteColors || biome.moteColors;
    const rayCol = bowlTheme?.rayColor || biome.rayColor;
    const moteSpd = weather === 'embers' ? 24 : (weather === 'storm' ? 22 : (biomeKey === 'obsidian' ? 20 : 14));
    this._drawAmbientField(ctx, moteCols, rayCol, moteSpd, t, weather);

    ctx.translate(sx, sy);

    // 2. Cached Carved 3D Stone Slab + Chasm Drop Shadow + Etched 9x9 Grid + Hoshi Stars (1 drawImage!)
    this._ensureSlabCache(boardTexKey, biome, geom, cacheTag);
    if (this.slabCache) {
      ctx.drawImage(
        this.slabCache,
        geom.centerX - this.slabCacheOriginX,
        geom.centerY - this.slabCacheOriginY,
        this.slabCacheCssW,
        this.slabCacheCssH
      );
    }

    // 2b. Cached Sculpted 3D Architectural Board Frame (Corner Bastions, Edge Clasps, Temple Pedestal — shared 1:1 with WebGPU!)
    this._drawArchitecturalBoardFrame(ctx, boardTexKey, biome, geom, t, cacheTag);

    // 3. Bomb Scorch Decals (stored in board coords)
    this._drawScorchDecals(ctx, geom, particles);

    // 4. Cracked Chasms & Void Sparks
    const board = state.board;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board.grid[r][c];
        if (cell === CRACKED) {
          this._drawCrackedChasm(ctx, geom.projectIntersection(r, c), geom, boardTexKey, t, r, c);
        } else if (board.voidSparks.has(keyOf(r, c))) {
          this._drawVoidSpark(ctx, geom.projectIntersection(r, c), t);
        }
      }
    }

    // 5. Tutorial Spotlights
    this._drawSpotlights(ctx, geom, state.spotlights, t);

    // 6. Cached board visual analysis (0 BFS/DFS per steady frame!)
    const summary = board.getBoardVisualSummary();
    const { blackAtariKeys, blackAtariGroups, whiteAtariKeys, trueEyes, livingEyes, bossCrownGroups } = summary;
    for (let i = 0; i < trueEyes.length; i++) {
      const [er, ec] = trueEyes[i];
      this._drawEyeSigil(ctx, geom.projectIntersection(er, ec), geom.pitch, false, state.assistMode, t);
    }
    for (let i = 0; i < livingEyes.length; i++) {
      const [er, ec] = livingEyes[i];
      this._drawEyeSigil(ctx, geom.projectIntersection(er, ec), geom.pitch, true, state.assistMode, t);
    }

    // 7. Boss Magma Bonds connecting Crown Core fortress stones
    this._drawBossMagmaBonds(ctx, geom, board, bossCrownGroups, t);

    // 8. Telegraphed Red Enemy Intents
    const activeIntents = (state.intents || []).filter(it => !it.denied);
    activeIntents.forEach((it, idx) => {
      const p = geom.projectIntersection(it.row, it.col);
      const isTenuki = Boolean(state.tenukiReadyIntentKeys && state.tenukiReadyIntentKeys.has(keyOf(it.row, it.col)));
      this._drawRedIntent(ctx, p, geom, it, idx + 1, activeIntents.length > 1, state.assistMode, t, isTenuki);
    });

    // 9. Sculpted A++ 3D White & Volcanic Obsidian Black / Boss Demon Stones + Towering Crown Core Monolith!
    const isBossEnc = isBossEncounter(state.encounter);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board.grid[r][c];
        if (cell !== WHITE && cell !== BLACK) continue;
        const p = geom.projectIntersection(r, c);
        const k = keyOf(r, c);
        const meta = board.getMeta(r, c);
        const drop = particles.getStoneDropTransform(r, c);
        const py = p.y + drop.dy;
        if (cell === WHITE) {
          this._drawWhiteStone(ctx, p.x, py, p.scale * drop.scale, geom, meta, whiteAtariKeys.has(k), state.assistMode, t);
        } else {
          const crownOpts = meta.crown ? this._getCrownNorthOpts(state, r, c) : null;
          this._drawBlackStone(ctx, p.x, py, p.scale * drop.scale, geom, meta, blackAtariKeys.has(k), state.assistMode, t, isBossEnc, crownOpts);
        }
      }
    }

    // 10. Crackling Electric Cyan Atari Lightning Arcs around Atari Black groups
    this._drawAtariLightning(ctx, geom, blackAtariGroups, particles, state.assistMode, t);

    // 11. Valid Card Target Highlights
    this._drawValidTargets(ctx, geom, board, state.validTargets, state.selectedSourcePos, t);

    // 12. Hover / Tap-1 Preview Stone & Assist Forecast
    let previewRect = null;
    if (state.preview && state.hoverPos) {
      const hoverIsEyeThreat = Boolean(
        state.assistMode &&
        activeIntents.some(it => it.kind === 'eye' && it.row === state.hoverPos[0] && it.col === state.hoverPos[1])
      );
      previewRect = this._drawPreview(ctx, geom, state.preview, state.assistMode, t, hoverIsEyeThreat);
    }

    // 13. Top label pass for "2ND EYE!" badges
    if (state.assistMode) {
      this._drawEyeThreatBadges(ctx, geom, activeIntents, state);
    }

    // 14. Sparkling Golden Card Drag Aiming Ribbon
    if (state.dragArc) {
      this._drawDragRibbon(ctx, state.dragArc.fromX, state.dragArc.fromY, state.dragArc.toX, state.dragArc.toY, t);
    }

    // 15. Pooled VFX Particles, Forked Chain Lightning, Shockwaves & Toasts
    this._drawVfx(ctx, geom, particles, t, previewRect);

    // 16. Chain Lightning Active Board Aura
    if (state.chainLightningActive) {
      this._drawChainLightningAura(ctx, geom, t);
    }

    ctx.restore();

    // 17. Brief screen flash overlay (unshaken)
    this._drawScreenFlash(ctx, particles);
  }

  /**
   * Shared Overlay Pass when WebGPU renders the carved 3D stone slab and PBR stone spheres.
   * Composites live ambient motes, scorch decals, Cracked Chasms, Void Sparks, True Eye sigils,
   * intents, Boss magma bonds, artisan stone filigree & demon eyes, crackling Atari lightning,
   * targets, preview, drag ribbon & VFX!
   */
  renderWebGPUOverlay(state, geom, particles, timeMs) {
    const ctx = this.ctx;
    const biomeKey = state.biome === 'crystal' ? 'crystal' : (state.biome === 'obsidian' ? 'obsidian' : 'moss');
    const bowlId = state.bowlId || null;
    const boardTexKey = resolveBoardTextureKey(biomeKey, bowlId);
    const bowlTheme = bowlId ? BOWL_THEMES[bowlId] : null;
    const biome = this._resolveBiomeWithBowl(biomeKey, bowlId, boardTexKey);
    const cacheTag = bowlId ? `${boardTexKey}:${biomeKey}:${bowlId}` : boardTexKey;
    const t = timeMs / 1000;
    const [sx, sy] = particles.getShakeOffset();
    const board = state.board;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Live ambient per-Bowl weather & volumetric shafts around the floating WebGPU slab
    this.lastAmbientPreset = cacheTag;
    const weather = bowlTheme?.weather || (biomeKey === 'obsidian' ? 'embers' : 'fireflies');
    const moteCols = bowlTheme?.moteColors || biome.moteColors;
    const rayCol = bowlTheme?.rayColor || biome.rayColor;
    const moteSpd = weather === 'embers' ? 24 : (weather === 'storm' ? 22 : (biomeKey === 'obsidian' ? 20 : 14));
    this._drawAmbientField(ctx, moteCols, rayCol, moteSpd, t, weather);

    ctx.translate(sx, sy);

    // Sculpted 3D Architectural Board Frame (Corner Bastions, Mid-Edge Bronze Clasps, Recessed Tablet Rim,
    // and Carved Temple-Relief Front Pedestal Cliff — cached 1 drawImage/frame, 100% WebGPU/Canvas2D parity!)
    this._drawArchitecturalBoardFrame(ctx, boardTexKey, biome, geom, t, cacheTag);

    // Bomb scorch decals
    this._drawScorchDecals(ctx, geom, particles);

    // Cracked Chasms & Void Sparks (100% WebGPU/Canvas2D parity!)
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board.grid[r][c];
        if (cell === CRACKED) {
          this._drawCrackedChasm(ctx, geom.projectIntersection(r, c), geom, boardTexKey, t, r, c);
        } else if (board.voidSparks.has(keyOf(r, c))) {
          this._drawVoidSpark(ctx, geom.projectIntersection(r, c), t);
        }
      }
    }

    // Tutorial Spotlights
    this._drawSpotlights(ctx, geom, state.spotlights, t);

    // Cached visual summary (0 BFS/DFS per steady frame!)
    const summary = board.getBoardVisualSummary();
    const { blackAtariGroups, whiteAtariKeys, trueEyes, livingEyes, bossCrownGroups } = summary;
    for (let i = 0; i < trueEyes.length; i++) {
      const [er, ec] = trueEyes[i];
      this._drawEyeSigil(ctx, geom.projectIntersection(er, ec), geom.pitch, false, state.assistMode, t);
    }
    for (let i = 0; i < livingEyes.length; i++) {
      const [er, ec] = livingEyes[i];
      this._drawEyeSigil(ctx, geom.projectIntersection(er, ec), geom.pitch, true, state.assistMode, t);
    }

    // Boss Magma Bonds
    this._drawBossMagmaBonds(ctx, geom, board, bossCrownGroups, t);

    // Telegraphed Red Enemy Intents
    const activeIntents = (state.intents || []).filter(it => !it.denied);
    activeIntents.forEach((it, idx) => {
      const p = geom.projectIntersection(it.row, it.col);
      const isTenuki = Boolean(state.tenukiReadyIntentKeys && state.tenukiReadyIntentKeys.has(keyOf(it.row, it.col)));
      this._drawRedIntent(ctx, p, geom, it, idx + 1, activeIntents.length > 1, state.assistMode, t, isTenuki);
    });

    // Composite R10-certified 3D sculpted stone sprites + artisan infusion overlays synchronized with drop transform!
    const isBossEnc = isBossEncounter(state.encounter);
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = board.grid[r][c];
        if (cell !== WHITE && cell !== BLACK) continue;
        const p = geom.projectIntersection(r, c);
        const k = keyOf(r, c);
        const meta = board.getMeta(r, c);
        const drop = particles.getStoneDropTransform(r, c);
        const py = p.y + drop.dy;
        const sc = p.scale * drop.scale;
        if (cell === WHITE) {
          this._drawWhiteStoneOverlay(ctx, p.x, py, sc, geom, meta, whiteAtariKeys.has(k), state.assistMode, t);
        } else {
          const crownOpts = meta.crown ? this._getCrownNorthOpts(state, r, c) : null;
          this._drawBlackStoneOverlay(ctx, p.x, py, sc, geom, meta, t, isBossEnc, crownOpts);
        }
      }
    }

    // Crackling Electric Cyan Atari Lightning Arcs (100% WebGPU/Canvas2D parity!)
    this._drawAtariLightning(ctx, geom, blackAtariGroups, particles, state.assistMode, t);

    // Valid Card Target Highlights
    this._drawValidTargets(ctx, geom, board, state.validTargets, state.selectedSourcePos, t);

    // Single-source Hover / Tap-1 Preview Stone & Assist Forecast
    let previewRect = null;
    if (state.preview && state.hoverPos) {
      const hoverIsEyeThreat = Boolean(
        state.assistMode &&
        activeIntents.some(it => it.kind === 'eye' && it.row === state.hoverPos[0] && it.col === state.hoverPos[1])
      );
      previewRect = this._drawPreview(ctx, geom, state.preview, state.assistMode, t, hoverIsEyeThreat);
    }

    if (state.assistMode) {
      this._drawEyeThreatBadges(ctx, geom, activeIntents, state);
    }

    if (state.dragArc) {
      this._drawDragRibbon(ctx, state.dragArc.fromX, state.dragArc.fromY, state.dragArc.toX, state.dragArc.toY, t);
    }

    this._drawVfx(ctx, geom, particles, t, previewRect);

    if (state.chainLightningActive) {
      this._drawChainLightningAura(ctx, geom, t);
    }

    ctx.restore();
    this._drawScreenFlash(ctx, particles);
  }

  _drawScreenFlash(ctx, particles) {
    const fl = particles.screenFlash;
    if (!fl || fl.alpha <= 0.004) return;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.globalAlpha = Math.min(0.36, fl.alpha);
    ctx.fillStyle = fl.color;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    ctx.restore();
  }

  _drawAmbientField(ctx, colors, rayColor, speed, t, weather = 'fireflies') {
    // 1. Subtle breathing angled volumetric light shafts (aurora ribbon for Fog-Glass snow!)
    const rayPulse = 0.72 + 0.28 * Math.sin(t * 0.75);
    ctx.save();
    ctx.globalAlpha = rayPulse;
    const beamX = this.cssW * 0.5 + Math.sin(t * 0.22) * 32;
    const rayGrad = ctx.createLinearGradient(beamX, 0, beamX + 60, this.cssH * 0.85);
    rayGrad.addColorStop(0, rayColor);
    rayGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(beamX - this.cssW * 0.16, 0);
    ctx.lineTo(beamX + this.cssW * 0.12, 0);
    ctx.lineTo(beamX + this.cssW * 0.28, this.cssH * 0.88);
    ctx.lineTo(beamX - this.cssW * 0.08, this.cssH * 0.88);
    ctx.closePath();
    ctx.fill();

    // Extra shimmering aurora curtain for Fog-Glass snow & subtle storm-flash glint for Master's Slate
    if (weather === 'snow') {
      const aX = this.cssW * 0.35 + Math.sin(t * 0.34) * 70;
      const aGrad = ctx.createLinearGradient(aX, 0, aX + 180, this.cssH * 0.45);
      aGrad.addColorStop(0, 'rgba(116, 246, 232, 0.10)');
      aGrad.addColorStop(0.55, 'rgba(164, 134, 255, 0.07)');
      aGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aGrad;
      ctx.fillRect(0, 0, this.cssW, this.cssH * 0.52);
    } else if (weather === 'storm') {
      const flashWave = Math.sin(t * 0.7) * Math.sin(t * 3.9);
      if (flashWave > 0.94) {
        ctx.globalAlpha = (flashWave - 0.94) * 2.2;
        ctx.fillStyle = 'rgba(186, 152, 255, 0.16)';
        ctx.fillRect(0, 0, this.cssW, this.cssH);
      }
    }

    // 2. Zero-GC bespoke per-Bowl weather particles (snowflakes, embers, sakura petals, gold diamonds, stars, wisps)
    const hSpan = this.cssH + 40;
    const wSpan = this.cssW + 40;
    const fallsDown = weather === 'snow' || weather === 'sakura';
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const m = this.ambientMotes[i];
      const yTravel = ((m.yOffset * hSpan + t * speed * m.speedScale) % hSpan + hSpan) % hSpan;
      const yPos = fallsDown ? (yTravel - 20) : (hSpan - yTravel - 20);
      const windShift = weather === 'storm'
        ? (((m.xFrac * wSpan + t * 38 * m.speedScale) % wSpan + wSpan) % wSpan) - 20
        : (weather === 'sakura' ? (((m.xFrac * wSpan + t * 14 * m.speedScale) % wSpan + wSpan) % wSpan) - 20 : m.xFrac * this.cssW);
      const xPos = windShift + Math.sin(t * m.swayFreq + m.phase) * m.swayAmp;
      const twinkle = 0.24 + 0.48 * (0.5 + 0.5 * Math.sin(t * 2.1 + m.phase * 2.3));
      const col = colors[m.colorIdx % colors.length];

      if (weather === 'sakura') {
        ctx.save();
        ctx.translate(xPos, yPos);
        ctx.rotate(t * 0.9 * m.speedScale + m.phase);
        ctx.globalAlpha = twinkle * 0.92;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 2.2, m.size * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (weather === 'golddust' || weather === 'stardust') {
        const s = m.size * 1.55;
        ctx.globalAlpha = twinkle * 0.32;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(xPos, yPos, s * 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = twinkle;
        ctx.beginPath();
        ctx.moveTo(xPos, yPos - s);
        ctx.lineTo(xPos + s * 0.42, yPos);
        ctx.lineTo(xPos, yPos + s);
        ctx.lineTo(xPos - s * 0.42, yPos);
        ctx.closePath();
        ctx.fill();
      } else if (weather === 'snow') {
        ctx.globalAlpha = twinkle * 0.36;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(xPos, yPos, m.size * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = twinkle * 0.95;
        ctx.beginPath();
        ctx.arc(xPos, yPos, m.size * 1.15, 0, Math.PI * 2);
        ctx.fill();
      } else if (weather === 'storm') {
        ctx.globalAlpha = twinkle * 0.72;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(xPos - 7, yPos + 3);
        ctx.lineTo(xPos + 7, yPos - 3);
        ctx.stroke();
      } else {
        ctx.globalAlpha = twinkle * 0.38;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(xPos, yPos, m.size * 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = twinkle;
        ctx.beginPath();
        ctx.arc(xPos, yPos, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _ensureSlabCache(biomeKey, biome, geom, cacheTag = biomeKey) {
    if (geom.boardSize <= 0) {
      this.slabCache = null;
      this.slabCacheKey = null;
      return;
    }
    const imgVer = this.assets ? this.assets.getVersion(biomeKey) : 0;
    const key = `${cacheTag}|${geom.boardSize.toFixed(2)}|${geom.thetaRad.toFixed(5)}|${(geom.slabSkirtPx || 0).toFixed(2)}|${this.dpr}|${imgVer}`;
    if (this.slabCacheKey === key && this.slabCache) return;

    const tl = geom.projectBoard(-0.5, -0.5);
    const tr = geom.projectBoard(0.5, -0.5);
    const br = geom.projectBoard(0.5, 0.5);
    const bl = geom.projectBoard(-0.5, 0.5);
    const skirtH = geom.slabSkirtPx || 0;

    const pad = 44;
    const minX = Math.min(tl.x, bl.x) - pad;
    const maxX = Math.max(tr.x, br.x) + pad;
    const minY = Math.min(tl.y, tr.y) - pad;
    const maxY = Math.max(bl.y, br.y) + skirtH + pad + 12;

    const cssW = Math.ceil(maxX - minX);
    const cssH = Math.ceil(maxY - minY);
    const originX = geom.centerX - minX;
    const originY = geom.centerY - minY;

    if (!this.slabCache) {
      this.slabCache = document.createElement('canvas');
    }
    this.slabCache.width = Math.max(1, Math.round(cssW * this.dpr));
    this.slabCache.height = Math.max(1, Math.round(cssH * this.dpr));
    this.slabCacheCssW = cssW;
    this.slabCacheCssH = cssH;
    this.slabCacheOriginX = originX;
    this.slabCacheOriginY = originY;
    this.slabCacheKey = key;

    const sctx = this.slabCache.getContext('2d');
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, this.slabCache.width, this.slabCache.height);
    sctx.save();
    sctx.scale(this.dpr, this.dpr);
    sctx.translate(originX - geom.centerX, originY - geom.centerY);

    const boardImg = this.assets ? this.assets.getBoardTexture(biomeKey) : null;
    this._bakeStoneSlab(sctx, biome, geom, boardImg);
    this._bakeGoGrid(sctx, biome, geom);

    sctx.restore();
  }

  _traceBoardOutline(ctx, geom, half) {
    const tl = geom.projectBoard(-half, -half);
    const tr = geom.projectBoard(half, -half);
    const br = geom.projectBoard(half, half);
    const bl = geom.projectBoard(-half, half);
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    return { tl, tr, br, bl };
  }

  _bakeStoneSlab(ctx, biome, geom, boardImg) {
    const tl = geom.projectBoard(-0.5, -0.5);
    const tr = geom.projectBoard(0.5, -0.5);
    const br = geom.projectBoard(0.5, 0.5);
    const bl = geom.projectBoard(-0.5, 0.5);
    const skirtH = geom.slabSkirtPx || 0;

    // 1. Deep chasm drop shadow (shadowBlur used ONLY here inside one-time slabCache bake!)
    //    Flared subtly outward to ground the 3D battered stone side flanks & front pedestal cliff.
    const edgeSlope = Math.abs(bl.x - tl.x) / Math.max(1, bl.y - tl.y);
    const shOutTop = 8 + edgeSlope * 10;
    const shOutBot = 14 + edgeSlope * skirtH;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.84)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = biome.rimSkirt;
    ctx.beginPath();
    ctx.moveTo(tl.x - shOutTop * 0.5, tl.y + 8);
    ctx.lineTo(tr.x + shOutTop * 0.5, tr.y + 8);
    ctx.lineTo(br.x + shOutBot * 0.65, br.y + skirtH + 2);
    ctx.lineTo(bl.x - shOutBot * 0.65, bl.y + skirtH + 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 2. Top carved stone altar surface: 1-strip-per-pixel clipped perspective texture warp (silky WebGPU parity!)
    //    (The 3D side flanks & carved temple-relief front pedestal cliff are unified in _bakeArchitecturalFrame
    //     for 100% WebGPU/Canvas2D parity with zero redundant occluded apron draws.)
    if (boardImg && (boardImg.width || boardImg.naturalWidth)) {
      const iw = boardImg.width || boardImg.naturalWidth;
      const ih = boardImg.height || boardImg.naturalHeight;
      ctx.save();
      this._traceBoardOutline(ctx, geom, 0.5);
      ctx.clip();
      const STRIPS = Math.min(560, Math.max(256, Math.ceil(bl.y - tl.y)));
      for (let i = 0; i < STRIPS; i++) {
        const f0 = i / STRIPS;
        const f1 = (i + 1) / STRIPS;
        const by0 = -0.5 + f0;
        const by1 = -0.5 + f1;
        const byM = 0.5 * (by0 + by1);
        const pL0 = geom.projectBoard(-0.5, by0);
        const pL1 = geom.projectBoard(-0.5, by1);
        const pLM = geom.projectBoard(-0.5, byM);
        const pRM = geom.projectBoard(0.5, byM);
        const dx = pLM.x - 1;
        const dw = (pRM.x - pLM.x) + 2;
        const dy = pL0.y;
        const dh = (pL1.y - pL0.y) + 0.75;
        ctx.drawImage(boardImg, 0, f0 * ih, iw, Math.max(1, (f1 - f0) * ih + 0.5), dx, dy, dw, dh);
      }
      // Subtle soft edge vignette for crisp White/Black stone contrast (bespoke board texture renders pure!)
      const vig = ctx.createRadialGradient(geom.centerX, geom.centerY - 10, geom.boardSize * 0.14, geom.centerX, geom.centerY, geom.boardSize * 0.62);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.22)');
      ctx.fillStyle = vig;
      ctx.fillRect(bl.x - 10, tl.y - 10, (br.x - bl.x) + 20, (bl.y - tl.y) + 20);
      ctx.restore();
    } else {
      // Procedural fallback while WebP decodes (~20ms)
      const rimGrad = ctx.createLinearGradient(tl.x, tl.y, br.x, br.y);
      rimGrad.addColorStop(0, biome.rimTop);
      rimGrad.addColorStop(1, biome.rimBot);
      this._traceBoardOutline(ctx, geom, 0.5);
      ctx.fillStyle = rimGrad;
      ctx.fill();
      ctx.strokeStyle = biome.trim;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      const slabGrad = ctx.createRadialGradient(geom.centerX, geom.centerY - 12, 20, geom.centerX, geom.centerY, geom.boardSize * 0.58);
      slabGrad.addColorStop(0, biome.slabCenter);
      slabGrad.addColorStop(1, biome.slabEdge);
      this._traceBoardOutline(ctx, geom, 0.456);
      ctx.fillStyle = slabGrad;
      ctx.fill();
    }
  }

  _bakeGoGrid(ctx, biome, geom) {
    // Exact bounded 9×9 carved Go grid grooves (i=0..8, zero bleeding outside!)
    ctx.save();
    ctx.lineCap = 'square';
    for (let i = 0; i < BOARD_SIZE; i++) {
      const isOuter = i === 0 || i === BOARD_SIZE - 1;
      const vTop = geom.projectIntersection(0, i);
      const vBot = geom.projectIntersection(BOARD_SIZE - 1, i);
      const hLeft = geom.projectIntersection(i, 0);
      const hRight = geom.projectIntersection(i, BOARD_SIZE - 1);

      ctx.strokeStyle = biome.lineHi;
      ctx.lineWidth = isOuter ? 3.4 : 2.1;
      ctx.beginPath();
      ctx.moveTo(vTop.x + 1, vTop.y + 1); ctx.lineTo(vBot.x + 1, vBot.y + 1);
      ctx.moveTo(hLeft.x + 1, hLeft.y + 1); ctx.lineTo(hRight.x + 1, hRight.y + 1);
      ctx.stroke();

      ctx.strokeStyle = biome.line;
      ctx.lineWidth = isOuter ? 2.6 : 1.65;
      ctx.beginPath();
      ctx.moveTo(vTop.x, vTop.y); ctx.lineTo(vBot.x, vBot.y);
      ctx.moveTo(hLeft.x, hLeft.y); ctx.lineTo(hRight.x, hRight.y);
      ctx.stroke();
    }

    // 5 luminous inlaid Hoshi star points
    for (const hk of HOSHI_KEYS) {
      const [r, c] = hk.split(',').map(Number);
      const p = geom.projectIntersection(r, c);
      const hr = Math.max(3.4, geom.pitch * 0.075 * p.scale);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath(); ctx.arc(p.x + 0.8, p.y + 1.0, hr + 1.0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = biome.hoshi;
      ctx.beginPath(); ctx.arc(p.x, p.y, hr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _drawArchitecturalBoardFrame(ctx, biomeKey, biome, geom, t, cacheTag = biomeKey) {
    if (geom.boardSize <= 0) return;
    this._ensureArchFrameCache(biomeKey, biome, geom, cacheTag);
    if (this.archFrameCache) {
      ctx.drawImage(
        this.archFrameCache,
        geom.centerX - this.archFrameOriginX,
        geom.centerY - this.archFrameOriginY,
        this.archFrameCssW,
        this.archFrameCssH
      );
    }
    // Live restrained breathing shimmer centered strictly on the painted board's 4 carved corner relics (zero shadowBlur!)
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    const cornerGems = [
      [-0.466, -0.466],
      [0.466, -0.466],
      [0.466, 0.466],
      [-0.466, 0.466],
    ];
    ctx.save();
    for (let i = 0; i < cornerGems.length; i++) {
      const [cx, cy] = cornerGems[i];
      const p = geom.projectBoard(cx, cy);
      const r = Math.max(6, geom.boardSize * 0.017 * (p.scale / (geom.sMax || 1)));
      const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 1.45);
      glow.addColorStop(0, biome.crystal);
      glow.addColorStop(0.45, biome.glow);
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = 0.16 + 0.16 * pulse;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _ensureArchFrameCache(biomeKey, biome, geom, cacheTag = biomeKey) {
    const imgVer = this.assets ? this.assets.getVersion(biomeKey) : 0;
    const key = `arch7a|${cacheTag}|${geom.boardSize.toFixed(2)}|${geom.thetaRad.toFixed(5)}|${(geom.slabSkirtPx || 0).toFixed(2)}|${this.dpr}|${imgVer}`;
    if (this.archFrameCacheKey === key && this.archFrameCache) return;

    const tl = geom.projectBoard(-0.54, -0.53);
    const tr = geom.projectBoard(0.54, -0.53);
    const br = geom.projectBoard(0.54, 0.53);
    const bl = geom.projectBoard(-0.54, 0.53);
    const skirtH = geom.slabSkirtPx || 0;

    const pad = 56;
    const minX = Math.min(tl.x, bl.x) - pad;
    const maxX = Math.max(tr.x, br.x) + pad;
    const minY = Math.min(tl.y, tr.y) - pad;
    const maxY = Math.max(bl.y, br.y) + skirtH + pad + 14;

    const cssW = Math.ceil(maxX - minX);
    const cssH = Math.ceil(maxY - minY);
    const originX = geom.centerX - minX;
    const originY = geom.centerY - minY;

    if (!this.archFrameCache) {
      this.archFrameCache = document.createElement('canvas');
    }
    this.archFrameCache.width = Math.max(1, Math.round(cssW * this.dpr));
    this.archFrameCache.height = Math.max(1, Math.round(cssH * this.dpr));
    this.archFrameCssW = cssW;
    this.archFrameCssH = cssH;
    this.archFrameOriginX = originX;
    this.archFrameOriginY = originY;
    this.archFrameCacheKey = key;

    const sctx = this.archFrameCache.getContext('2d');
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, this.archFrameCache.width, this.archFrameCache.height);
    sctx.save();
    sctx.scale(this.dpr, this.dpr);
    sctx.translate(originX - geom.centerX, originY - geom.centerY);

    const boardImg = this.assets ? this.assets.getBoardTexture(biomeKey) : null;
    this._bakeArchitecturalFrame(sctx, biomeKey, biome, geom, boardImg);
    sctx.restore();
  }

  _bakeArchitecturalFrame(ctx, biomeKey, biome, geom, boardImg = null) {
    const tl = geom.projectBoard(-0.5, -0.5);
    const tr = geom.projectBoard(0.5, -0.5);
    const br = geom.projectBoard(0.5, 0.5);
    const bl = geom.projectBoard(-0.5, 0.5);
    const skirtH = geom.slabSkirtPx || 0;
    const sMax = geom.sMax || 1;
    const scaleUnit = geom.boardSize / 820;
    const hasImg = Boolean(boardImg && (boardImg.width || boardImg.naturalWidth));
    const iw = hasImg ? (boardImg.width || boardImg.naturalWidth) : 0;
    const ih = hasImg ? (boardImg.height || boardImg.naturalHeight) : 0;

    // Deterministic seeded hash for weathered stone grain, hammered bronze patina & organic crevices
    const hash = (n) => {
      const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return v - Math.floor(v);
    };

    // Board-authentic weathered antique bronze / pewter / dark lacquer / imperial jade / furnace-bronze palettes
    // matched 1:1 to every bespoke 1024x1024 carved board texture (ZERO mismatched moss or flat fills!)
    const FRAME_PALS = {
      crystal: {
        hi: '#bcc8ce', mid: '#6e767c', dark: '#2a333d', edge: '#131920',
        warmEdge: '#a89674', patina: 'rgba(104, 186, 212, 0.18)',
        stoneHi: '#4e5d6b', stoneMid: '#303d49', stoneDark: '#19222c', stoneDeep: '#0d131a',
        seam: '#56d8f8', gem: '#86efff',
      },
      obsidian: {
        hi: '#d4a15d', mid: '#7d5225', dark: '#2e1d11', edge: '#140b06',
        warmEdge: '#b87d3c', patina: 'rgba(16, 8, 12, 0.34)',
        stoneHi: '#453e47', stoneMid: '#2a242d', stoneDark: '#161219', stoneDeep: '#0c090e',
        seam: '#ff6e2e', gem: '#ff8a3a',
      },
      jade: {
        hi: '#c4ab74', mid: '#6d5e3a', dark: '#29291d', edge: '#121510',
        warmEdge: '#9e8b58', patina: 'rgba(42, 92, 74, 0.28)',
        stoneHi: '#486058', stoneMid: '#2d3f39', stoneDark: '#17231f', stoneDeep: '#0c1311',
        seam: '#58c4a0', gem: '#4ee0ad',
      },
      porcelain: {
        hi: '#e2c388', mid: '#926f3c', dark: '#361f1e', edge: '#190d0e',
        warmEdge: '#c89b62', patina: 'rgba(54, 24, 30, 0.30)',
        stoneHi: '#563e3c', stoneMid: '#382524', stoneDark: '#201314', stoneDeep: '#120a0b',
        seam: '#e8c474', gem: '#f2b898',
      },
      twin_stone: {
        hi: '#d2d4dc', mid: '#7c808c', dark: '#303440', edge: '#151820',
        warmEdge: '#b8b09c', patina: 'rgba(116, 134, 178, 0.20)',
        stoneHi: '#525968', stoneMid: '#333946', stoneDark: '#1b2029', stoneDeep: '#0e1117',
        seam: '#b8ccf2', gem: '#a4b8e8',
      },
      golden: {
        hi: '#e6be6c', mid: '#986d2a', dark: '#3c260d', edge: '#1c1005',
        warmEdge: '#d4a148', patina: 'rgba(64, 36, 12, 0.26)',
        stoneHi: '#624b33', stoneMid: '#41301f', stoneDark: '#241910', stoneDeep: '#140d07',
        seam: '#f0c458', gem: '#e68842',
      },
      slate: {
        hi: '#a8a29c', mid: '#5f5a58', dark: '#27242a', edge: '#111014',
        warmEdge: '#8a827a', patina: 'rgba(72, 62, 92, 0.22)',
        stoneHi: '#48474c', stoneMid: '#2e2d33', stoneDark: '#19181d', stoneDeep: '#0e0d11',
        seam: '#9e8cd8', gem: '#9a7ecc',
      },
      moss: {
        hi: '#d7be84', mid: '#8e6c3a', dark: '#3d2c15', edge: '#1f150a',
        warmEdge: '#b79758', patina: 'rgba(66, 98, 62, 0.20)',
        stoneHi: '#6c5f48', stoneMid: '#483f2f', stoneDark: '#262118', stoneDeep: '#15120d',
        seam: '#d8b468', gem: '#e8b658',
      },
    };
    const pal = FRAME_PALS[biomeKey] || FRAME_PALS.moss;

    // Helper: draw 3D-shaded hammered-bronze domed rivet
    const drawRivet = (rx, ry, rr) => {
      ctx.save();
      ctx.fillStyle = 'rgba(6, 4, 2, 0.84)';
      ctx.beginPath(); ctx.arc(rx + 0.5, ry + 0.7, rr + 0.8, 0, Math.PI * 2); ctx.fill();
      const rg = ctx.createRadialGradient(rx - rr * 0.32, ry - rr * 0.34, rr * 0.12, rx, ry, rr);
      rg.addColorStop(0, pal.hi);
      rg.addColorStop(0.58, pal.mid);
      rg.addColorStop(1, pal.dark);
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(10, 7, 4, 0.75)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 228, 0.65)';
      ctx.beginPath(); ctx.arc(rx - rr * 0.30, ry - rr * 0.30, Math.max(0.6, rr * 0.26), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    // Helper: scatter subtle weathered stone grain & chisel pitting inside currently clipped polygon
    const drawStoneWeathering = (x0, y0, w, h, count, seedOff) => {
      ctx.save();
      for (let i = 0; i < count; i++) {
        const px = x0 + hash(seedOff + i * 3.1) * w;
        const py = y0 + hash(seedOff + i * 7.3 + 11) * h;
        const r = 0.6 + hash(seedOff + i * 5.7 + 23) * 1.6;
        const bright = hash(seedOff + i * 9.1 + 37) > 0.56;
        ctx.fillStyle = bright ? 'rgba(255, 245, 224, 0.085)' : 'rgba(6, 7, 10, 0.24)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    // 0. Unified 3D Stepped Temple Plinth Vertices — explicitly flared past the 38-deg perspective slope
    //    so both extruded stone side flanks stay visibly thick (9 -> 17.5px) and cleanly miter into the front pedestal,
    //    while clamping gently on ultra-narrow Portrait edges so both mitered corner pilasters stay 100% inside the viewport!
    const edgeSlope = Math.abs(bl.x - tl.x) / Math.max(1, bl.y - tl.y);
    const flankDropTop = Math.max(9.5, 13.5 * scaleUnit * (tl.scale / sMax));
    const flankDropBot = skirtH > 1.5 ? skirtH : Math.max(13, 19 * scaleUnit);
    const visWallTop = Math.max(9.0, 11.5 * scaleUnit * (tl.scale / sMax));
    const visWallBot = Math.max(13.5, 17.5 * scaleUnit);
    const rawOutBot = edgeSlope * flankDropBot + visWallBot;
    const availSideMargin = Math.min(bl.x, (geom.cssW || 1194) - br.x);
    const outBot = availSideMargin < rawOutBot + 2 ? Math.max(3.5, availSideMargin - 2) : rawOutBot;

    const flTL = { x: tl.x - (edgeSlope * flankDropTop + visWallTop), y: tl.y + flankDropTop };
    const flBL = { x: bl.x - outBot, y: bl.y + flankDropBot };
    const flTR = { x: tr.x + (edgeSlope * flankDropTop + visWallTop), y: tr.y + flankDropTop };
    const flBR = { x: br.x + outBot, y: br.y + flankDropBot };

    // 1. Extruded 3D Battered Stone Side Flanks (Left & Right Temple Monolith Walls)
    const drawSideFlank = (isRight) => {
      const topIn = isRight ? tr : tl;
      const botIn = isRight ? br : bl;
      const topOut = isRight ? flTR : flTL;
      const botOut = isRight ? flBR : flBL;
      const sign = isRight ? 1 : -1;

      ctx.save();
      // Subtle cast chasm shadow outside the battered wall foot
      ctx.beginPath();
      ctx.moveTo(topOut.x, topOut.y);
      ctx.lineTo(botOut.x, botOut.y);
      ctx.lineTo(botOut.x + sign * 8, botOut.y + 6);
      ctx.lineTo(topOut.x + sign * 6, topOut.y + 4);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 4, 7, 0.52)';
      ctx.fill();

      // Main 3D stone flank polygon
      ctx.beginPath();
      ctx.moveTo(topIn.x, topIn.y);
      ctx.lineTo(botIn.x, botIn.y);
      ctx.lineTo(botOut.x, botOut.y);
      ctx.lineTo(topOut.x, topOut.y);
      ctx.closePath();

      const midInX = 0.5 * (topIn.x + botIn.x);
      const midInY = 0.5 * (topIn.y + botIn.y);
      const midOutX = 0.5 * (topOut.x + botOut.x);
      const midOutY = 0.5 * (topOut.y + botOut.y);
      const wGrad = ctx.createLinearGradient(midInX, midInY, midOutX, midOutY);
      if (isRight) {
        wGrad.addColorStop(0, pal.stoneHi);
        wGrad.addColorStop(0.45, pal.stoneMid);
        wGrad.addColorStop(0.85, pal.stoneDark);
        wGrad.addColorStop(1, pal.stoneDeep);
      } else {
        wGrad.addColorStop(0, pal.stoneMid);
        wGrad.addColorStop(0.50, pal.stoneDark);
        wGrad.addColorStop(1, pal.stoneDeep);
      }
      ctx.fillStyle = wGrad;
      ctx.fill();

      // Clip to flank wall to layer hand-painted board stone grain, stepped masonry ledge & 7 chiseled ashlar joints
      ctx.save();
      ctx.clip();

      if (hasImg) {
        // Composite real painted carved border stonework (excluding corner gems) onto the 3D stone cheek!
        const minX = Math.min(topIn.x, botIn.x, topOut.x, botOut.x) - 2;
        const maxX = Math.max(topIn.x, botIn.x, topOut.x, botOut.x) + 2;
        const minY = Math.min(topIn.y, topOut.y) - 2;
        const maxY = Math.max(botIn.y, botOut.y) + 2;
        const srcX = isRight ? Math.round(iw * 0.935) : 0;
        const srcW = Math.max(8, Math.round(iw * 0.065));
        const srcY = Math.round(ih * 0.085);
        const srcH = Math.round(ih * 0.83);
        ctx.globalAlpha = 0.42;
        ctx.drawImage(boardImg, srcX, srcY, srcW, srcH, minX, minY, maxX - minX, maxY - minY);
        ctx.globalAlpha = 1;
        // Re-apply subtle vertical cliff ambient occlusion so side walls stay cleanly darker than top slab
        ctx.fillStyle = isRight ? 'rgba(8, 10, 14, 0.28)' : 'rgba(6, 8, 12, 0.42)';
        ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
      }

      // Recessed dark under-lip shadow directly beneath the overhanging top slab edge
      ctx.strokeStyle = 'rgba(4, 5, 8, 0.72)';
      ctx.lineWidth = 4.2 * scaleUnit;
      ctx.beginPath();
      ctx.moveTo(topIn.x, topIn.y);
      ctx.lineTo(botIn.x, botIn.y);
      ctx.stroke();

      // Stepped mid-course temple molding ridge running the length of the 3D stone flank
      const ledgeT = 0.44;
      const lTopX = topIn.x + (topOut.x - topIn.x) * ledgeT;
      const lTopY = topIn.y + (topOut.y - topIn.y) * ledgeT;
      const lBotX = botIn.x + (botOut.x - botIn.x) * ledgeT;
      const lBotY = botIn.y + (botOut.y - botIn.y) * ledgeT;
      ctx.strokeStyle = 'rgba(4, 5, 8, 0.60)';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(lTopX, lTopY); ctx.lineTo(lBotX, lBotY); ctx.stroke();
      ctx.strokeStyle = isRight ? 'rgba(255, 244, 218, 0.22)' : 'rgba(255, 244, 218, 0.14)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(lTopX + sign * 1.3, lTopY + 0.8); ctx.lineTo(lBotX + sign * 1.3, lBotY + 0.8); ctx.stroke();

      // 7 chiseled ashlar masonry block joints with dark groove + grazing bevel catch-light
      for (let i = 1; i <= 7; i++) {
        const f = i / 8;
        const ix = topIn.x + (botIn.x - topIn.x) * f;
        const iy = topIn.y + (botIn.y - topIn.y) * f;
        const ox = topOut.x + (botOut.x - topOut.x) * f;
        const oy = topOut.y + (botOut.y - topOut.y) * f;

        ctx.strokeStyle = 'rgba(4, 5, 8, 0.76)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ox, oy); ctx.stroke();

        ctx.strokeStyle = isRight ? 'rgba(255, 244, 216, 0.22)' : 'rgba(255, 244, 216, 0.14)';
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.moveTo(ix, iy + 1.5); ctx.lineTo(ox, oy + 1.5); ctx.stroke();

        // Subtle biome vein / moss speck tucked in alternating stone joints
        if (i % 2 === 1) {
          const mx = ix + (ox - ix) * 0.55;
          const my = iy + (oy - iy) * 0.55;
          if (biomeKey === 'obsidian') {
            ctx.strokeStyle = 'rgba(255, 114, 40, 0.42)';
            ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.moveTo(ix + (ox - ix) * 0.2, iy + (oy - iy) * 0.2); ctx.lineTo(mx, my); ctx.stroke();
          } else if (biomeKey === 'crystal') {
            ctx.strokeStyle = 'rgba(110, 228, 255, 0.34)';
            ctx.lineWidth = 0.95;
            ctx.beginPath(); ctx.moveTo(ix + (ox - ix) * 0.18, iy + (oy - iy) * 0.18); ctx.lineTo(mx, my); ctx.stroke();
          } else if (biomeKey === 'porcelain' || biomeKey === 'golden') {
            ctx.strokeStyle = 'rgba(232, 192, 102, 0.38)';
            ctx.lineWidth = 0.95;
            ctx.beginPath(); ctx.moveTo(ix + (ox - ix) * 0.18, iy + (oy - iy) * 0.18); ctx.lineTo(mx, my); ctx.stroke();
          } else if (biomeKey === 'moss') {
            ctx.fillStyle = 'rgba(62, 102, 48, 0.56)';
            ctx.beginPath(); ctx.arc(mx, my, 2.0 * scaleUnit, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(98, 136, 62, 0.42)';
            ctx.beginPath(); ctx.arc(mx - sign * 1.4, my - 1.2, 1.3 * scaleUnit, 0, Math.PI * 2); ctx.fill();
          }
        }
      }

      // Weathered stone micro-grain speckles
      drawStoneWeathering(
        Math.min(topOut.x, botOut.x), topIn.y,
        Math.abs(botOut.x - topIn.x) + 12, botOut.y - topIn.y,
        55, isRight ? 401 : 101
      );
      ctx.restore();

      // Crisp outer bevel contour on the 3D stone cheek
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.moveTo(topIn.x, topIn.y);
      ctx.lineTo(topOut.x, topOut.y);
      ctx.lineTo(botOut.x, botOut.y);
      ctx.lineTo(botIn.x, botIn.y);
      ctx.stroke();

      // Subtle grazing catch-light along the outer chamfered base plinth edge
      ctx.strokeStyle = isRight ? 'rgba(220, 212, 196, 0.24)' : 'rgba(190, 186, 174, 0.14)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(topOut.x - sign * 1.2, topOut.y - 0.5);
      ctx.lineTo(botOut.x - sign * 1.2, botOut.y - 1.0);
      ctx.stroke();
      ctx.restore();
    };

    drawSideFlank(false);
    drawSideFlank(true);

    // 2. Monumental Carved Temple-Relief Front Pedestal Cliff (when skirtH > 1.5)
    //    Shares exact mitered bottom corners (flBL, flBR) with both 3D side flanks!
    const keystoneCx = 0.5 * (bl.x + br.x);
    const keystoneW = Math.max(44, (br.x - bl.x) * 0.118);

    if (skirtH > 1.5) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(flBR.x, flBR.y);
      ctx.lineTo(flBL.x, flBL.y);
      ctx.closePath();

      const pedGrad = ctx.createLinearGradient(0, bl.y, 0, bl.y + skirtH);
      pedGrad.addColorStop(0, pal.stoneHi);
      pedGrad.addColorStop(0.24, pal.stoneMid);
      pedGrad.addColorStop(0.76, pal.stoneDark);
      pedGrad.addColorStop(1, pal.stoneDeep);
      ctx.fillStyle = pedGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();

      // Composite real hand-painted bottom border stonework (strictly excluding corner gems!) across pedestal cliff
      if (hasImg) {
        const srcX = Math.round(iw * 0.085);
        const srcW = Math.round(iw * 0.83);
        const srcY = Math.round(ih * 0.935);
        const srcH = Math.max(8, ih - srcY);
        ctx.globalAlpha = 0.46;
        ctx.drawImage(boardImg, srcX, srcY, srcW, srcH, flBL.x, bl.y, flBR.x - flBL.x, skirtH);
        ctx.globalAlpha = 1;
        // Vertical cliff directional shadow gradient so front cliff reads as recessed beneath top slab
        const shade = ctx.createLinearGradient(0, bl.y, 0, bl.y + skirtH);
        shade.addColorStop(0, 'rgba(6, 7, 10, 0.44)');
        shade.addColorStop(0.26, 'rgba(8, 10, 14, 0.16)');
        shade.addColorStop(1, 'rgba(4, 5, 8, 0.50)');
        ctx.fillStyle = shade;
        ctx.fillRect(flBL.x, bl.y, flBR.x - flBL.x, skirtH);
      }

      const corniceH = Math.max(4.5, skirtH * 0.21);
      const baseCourseH = Math.max(4.5, skirtH * 0.16);
      const friezeTop = bl.y + corniceH;
      const friezeBot = bl.y + skirtH - baseCourseH;
      const friezeH = Math.max(6, friezeBot - friezeTop);

      // Overhanging stepped upper cornice stone ledge + deep undercut shadow
      const cornGrad = ctx.createLinearGradient(0, bl.y, 0, bl.y + corniceH * 0.52);
      cornGrad.addColorStop(0, pal.stoneHi);
      cornGrad.addColorStop(1, pal.stoneDark);
      ctx.fillStyle = cornGrad;
      ctx.fillRect(flBL.x, bl.y, flBR.x - flBL.x, corniceH * 0.52);
      ctx.fillStyle = 'rgba(255, 244, 218, 0.16)';
      ctx.fillRect(flBL.x, bl.y + 1.2, flBR.x - flBL.x, 1.2);
      // Deep shadow undercut directly beneath cornice
      const cutGrad = ctx.createLinearGradient(0, bl.y + corniceH * 0.50, 0, bl.y + corniceH * 1.15);
      cutGrad.addColorStop(0, 'rgba(3, 4, 7, 0.82)');
      cutGrad.addColorStop(1, 'rgba(3, 4, 7, 0.0)');
      ctx.fillStyle = cutGrad;
      ctx.fillRect(flBL.x, bl.y + corniceH * 0.50, flBR.x - flBL.x, corniceH * 0.65);

      // 8 Chiseled Recessed Temple Relief Bays (4 Left + Central Carved Keystone + 4 Right)
      const buttressPad = Math.max(15, Math.abs(bl.x - flBL.x) * 0.58);
      const leftSpanStart = bl.x + buttressPad * 0.85;
      const leftSpanEnd = keystoneCx - keystoneW * 0.5;
      const rightSpanStart = keystoneCx + keystoneW * 0.5;
      const rightSpanEnd = br.x - buttressPad * 0.85;

      const drawPilaster = (px, pw) => {
        const py0 = bl.y + corniceH * 0.44;
        const ph = (friezeBot - py0) + 1.5;
        const pg = ctx.createLinearGradient(px - pw * 0.5, py0, px + pw * 0.5, py0);
        pg.addColorStop(0, pal.stoneHi);
        pg.addColorStop(0.55, pal.stoneMid);
        pg.addColorStop(1, pal.stoneDeep);
        ctx.fillStyle = pg;
        ctx.fillRect(px - pw * 0.5, py0, pw, ph);
        // Sunlit left chamfer & shadowed right chamfer
        ctx.fillStyle = 'rgba(255, 245, 220, 0.22)';
        ctx.fillRect(px - pw * 0.5, py0, Math.max(1.2, pw * 0.20), ph);
        ctx.fillStyle = 'rgba(4, 5, 8, 0.58)';
        ctx.fillRect(px + pw * 0.28, py0, Math.max(1.3, pw * 0.22), ph);
        // Stepped stone capital & base block
        ctx.fillStyle = pal.stoneHi;
        ctx.fillRect(px - pw * 0.66, py0, pw * 1.32, Math.max(2.2, corniceH * 0.26));
        ctx.fillStyle = 'rgba(6, 7, 10, 0.48)';
        ctx.fillRect(px - pw * 0.66, py0 + Math.max(2.2, corniceH * 0.26), pw * 1.32, 1.3);
        ctx.fillStyle = pal.stoneMid;
        ctx.fillRect(px - pw * 0.64, friezeBot - 2.2, pw * 1.28, 3.0);
      };

      const drawReliefBay = (x0, x1, bayIdx) => {
        const bw = x1 - x0;
        const padX = Math.max(3, bw * 0.13);
        const nx0 = x0 + padX;
        const nx1 = x1 - padX;
        const nw = Math.max(6, nx1 - nx0);
        const ny0 = friezeTop + Math.max(1.5, friezeH * 0.08);
        const ny1 = friezeBot - Math.max(1.5, friezeH * 0.08);
        const nh = Math.max(5, ny1 - ny0);
        const nMid = 0.5 * (nx0 + nx1);
        const nCy = 0.5 * (ny0 + ny1);

        // Deep carved stepped temple frieze niche (NOT a flat cartoon arch!)
        const ch = Math.min(4.5, nh * 0.24, nw * 0.14);
        ctx.beginPath();
        ctx.moveTo(nx0 + ch, ny0);
        ctx.lineTo(nx1 - ch, ny0);
        ctx.lineTo(nx1, ny0 + ch);
        ctx.lineTo(nx1, ny1);
        ctx.lineTo(nx0, ny1);
        ctx.lineTo(nx0, ny0 + ch);
        ctx.closePath();
        const nicheGrad = ctx.createLinearGradient(nx0, ny0, nx0, ny1);
        nicheGrad.addColorStop(0, 'rgba(5, 7, 10, 0.72)');
        nicheGrad.addColorStop(0.55, 'rgba(10, 13, 18, 0.46)');
        nicheGrad.addColorStop(1, 'rgba(18, 20, 24, 0.34)');
        ctx.fillStyle = nicheGrad;
        ctx.fill();

        // Recessed stone inner shadow (top/left) & grazing catch-light (bottom/right)
        ctx.strokeStyle = 'rgba(4, 5, 8, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 242, 214, 0.16)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(nx0 + 1, ny1 - 0.5);
        ctx.lineTo(nx1 - 0.5, ny1 - 0.5);
        ctx.lineTo(nx1 - 0.5, ny0 + ch);
        ctx.stroke();

        // Chiseled stone temple intaglio lozenge / meander relief carved into the recessed stone
        const dw = Math.min(nw * 0.30, nh * 0.78);
        const dh = Math.min(nh * 0.34, nw * 0.18);
        if (dw > 3.5 && dh > 2.2) {
          // Horizontal carved stone bar flanking central intaglio diamond
          ctx.strokeStyle = 'rgba(4, 5, 8, 0.62)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(nx0 + nw * 0.12, nCy);
          ctx.lineTo(nMid - dw, nCy);
          ctx.moveTo(nMid + dw, nCy);
          ctx.lineTo(nx1 - nw * 0.12, nCy);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 244, 216, 0.13)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(nx0 + nw * 0.12, nCy + 1.2);
          ctx.lineTo(nMid - dw, nCy + 1.2);
          ctx.moveTo(nMid + dw, nCy + 1.2);
          ctx.lineTo(nx1 - nw * 0.12, nCy + 1.2);
          ctx.stroke();

          // Carved stone diamond boss (dark shadow on lower-right, sunlit bevel on upper-left)
          ctx.beginPath();
          ctx.moveTo(nMid, nCy - dh);
          ctx.lineTo(nMid + dw, nCy);
          ctx.lineTo(nMid, nCy + dh);
          ctx.lineTo(nMid - dw, nCy);
          ctx.closePath();
          ctx.fillStyle = pal.stoneMid;
          ctx.fill();
          ctx.strokeStyle = 'rgba(4, 5, 8, 0.74)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 244, 218, 0.22)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(nMid - dw + 1, nCy);
          ctx.lineTo(nMid, nCy - dh + 1);
          ctx.lineTo(nMid + dw - 1, nCy);
          ctx.stroke();

          // Restrained biome glow tucked deep in the center chisel eye
          ctx.fillStyle = pal.seam;
          ctx.globalAlpha = biomeKey === 'obsidian' ? 0.42 : 0.28;
          ctx.beginPath();
          ctx.arc(nMid, nCy, Math.max(1.2, dh * 0.28), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        // Biome-authentic painterly weathered details (ZERO flat cartoon W-moss, ZERO repetitive straight bars!)
        const seed = 700 + bayIdx * 53;
        if (biomeKey === 'moss') {
          // Soft painted multi-layer lichen & creeping moss wash clinging organically to cornice shadow
          if (bayIdx === 0 || bayIdx === 1 || bayIdx === 4 || bayIdx === 6 || bayIdx === 7) {
            const anchorX = bayIdx % 2 === 0 ? nx0 + nw * 0.24 : nx1 - nw * 0.26;
            const mossWash = ctx.createRadialGradient(anchorX, bl.y + corniceH * 0.82, 1, anchorX, bl.y + corniceH * 0.95, nw * 0.28);
            mossWash.addColorStop(0, 'rgba(38, 66, 34, 0.58)');
            mossWash.addColorStop(0.65, 'rgba(54, 86, 40, 0.28)');
            mossWash.addColorStop(1, 'rgba(38, 66, 34, 0)');
            ctx.fillStyle = mossWash;
            ctx.fillRect(nx0, bl.y + corniceH * 0.4, nw, nh * 0.8);

            const tufts = 18;
            for (let k = 0; k < tufts; k++) {
              const ox = (hash(seed + k * 3.7) - 0.5) * nw * 0.36;
              const oy = Math.pow(hash(seed + k * 5.3 + 9), 1.4) * nh * 0.52;
              const r = 0.75 + hash(seed + k * 7.1 + 17) * 1.35;
              const tone = hash(seed + k * 2.9 + 29);
              ctx.fillStyle = tone < 0.40
                ? 'rgba(30, 52, 28, 0.68)'
                : (tone < 0.80 ? 'rgba(58, 90, 42, 0.62)' : 'rgba(98, 128, 58, 0.52)');
              ctx.beginPath();
              ctx.arc(anchorX + ox, bl.y + corniceH * 0.66 + oy, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else if (biomeKey === 'crystal') {
          // Sculpted multi-faceted 3-plane crystalline quartz clusters rooted in icy ambient bounce glow
          if (bayIdx === 0 || bayIdx === 2 || bayIdx === 5 || bayIdx === 7) {
            const cxBase = bayIdx < 4 ? nx0 + nw * (0.20 + 0.08 * (bayIdx % 2)) : nx1 - nw * (0.20 + 0.08 * (bayIdx % 2));
            const hMult = (bayIdx === 0 || bayIdx === 7) ? 0.68 : 0.56;
            const iceBounce = ctx.createRadialGradient(cxBase, ny1 - 2, 1, cxBase, ny1 - 4, nh * 0.75);
            iceBounce.addColorStop(0, 'rgba(96, 224, 255, 0.32)');
            iceBounce.addColorStop(1, 'rgba(96, 224, 255, 0)');
            ctx.fillStyle = iceBounce;
            ctx.fillRect(nx0, ny0, nw, nh);

            const shardSpecs = [
              { dx: 0, w: 3.2, h: nh * hMult, tilt: bayIdx < 4 ? -0.14 : 0.14 },
              { dx: 3.0, w: 2.4, h: nh * hMult * 0.72, tilt: 0.24 },
              { dx: -2.8, w: 2.1, h: nh * hMult * 0.58, tilt: -0.30 },
            ];
            for (const sh of shardSpecs) {
              const bx = cxBase + sh.dx;
              const tipX = bx + sh.tilt * sh.h;
              const tipY = ny1 - sh.h;
              ctx.fillStyle = 'rgba(24, 80, 108, 0.86)';
              ctx.beginPath();
              ctx.moveTo(bx, ny1); ctx.lineTo(tipX, tipY); ctx.lineTo(bx + sh.w, ny1);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = 'rgba(116, 224, 248, 0.78)';
              ctx.beginPath();
              ctx.moveTo(bx - sh.w * 0.85, ny1); ctx.lineTo(tipX, tipY); ctx.lineTo(bx, ny1);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = 'rgba(220, 252, 255, 0.75)';
              ctx.lineWidth = 0.72;
              ctx.beginPath(); ctx.moveTo(bx, ny1); ctx.lineTo(tipX, tipY); ctx.stroke();
            }
          }
        } else if (biomeKey === 'obsidian') {
          // Varied organic branching volcanic magma hairline cracks nestled in recessed stone crevices
          // (distinct geometry per bay — zero identical diagonal stripes!)
          if (bayIdx !== 2 && bayIdx !== 5) {
            const fromLeft = bayIdx % 2 === 0;
            const startX = fromLeft ? nx0 + nw * (0.08 + 0.14 * hash(seed + 1)) : nx1 - nw * (0.08 + 0.14 * hash(seed + 1));
            const startY = (bayIdx % 3 === 0) ? ny1 - 1 : ny0 + 1;
            const dirX = fromLeft ? 1 : -1;
            const dirY = (bayIdx % 3 === 0) ? -1 : 1;
            const p1x = startX + dirX * nw * (0.14 + 0.10 * hash(seed + 2));
            const p1y = startY + dirY * nh * (0.28 + 0.16 * hash(seed + 3));
            const p2x = p1x + dirX * nw * (0.12 + 0.12 * hash(seed + 4));
            const p2y = p1y + dirY * nh * (0.14 + 0.18 * hash(seed + 5));
            const p3x = p2x + dirX * nw * (0.09 + 0.08 * hash(seed + 6));
            const p3y = p2y - dirY * nh * (0.12 * hash(seed + 7));
            const b1x = p1x + dirX * nw * 0.07;
            const b1y = p1y + dirY * nh * 0.24;

            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(255, 68, 20, 0.30)';
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            ctx.moveTo(startX, startY); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y);
            ctx.moveTo(p1x, p1y); ctx.lineTo(b1x, b1y);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 162, 58, 0.78)';
            ctx.lineWidth = 0.95;
            ctx.beginPath();
            ctx.moveTo(startX, startY); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y);
            ctx.moveTo(p1x, p1y); ctx.lineTo(b1x, b1y);
            ctx.stroke();
          }
        }
      };

      const leftBayW = (leftSpanEnd - leftSpanStart) / 4;
      const rightBayW = (rightSpanEnd - rightSpanStart) / 4;
      const pilW = Math.max(4.5, leftBayW * 0.155);

      for (let i = 0; i < 4; i++) {
        drawReliefBay(leftSpanStart + i * leftBayW, leftSpanStart + (i + 1) * leftBayW, i);
        if (i > 0) drawPilaster(leftSpanStart + i * leftBayW, pilW);
      }
      for (let i = 0; i < 4; i++) {
        drawReliefBay(rightSpanStart + i * rightBayW, rightSpanStart + (i + 1) * rightBayW, i + 4);
        if (i > 0) drawPilaster(rightSpanStart + i * rightBayW, pilW);
      }

      // Central Carved Temple Keystone Block (richly chiseled stone seat for bottom bronze diamond clasp!)
      {
        const kx0 = keystoneCx - keystoneW * 0.5;
        const kx1 = keystoneCx + keystoneW * 0.5;
        const ky0 = bl.y + 1;
        const ky1 = bl.y + skirtH - 1;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(kx0 - 2, ky0);
        ctx.lineTo(kx1 + 2, ky0);
        ctx.lineTo(kx1 - 3, ky1);
        ctx.lineTo(kx0 + 3, ky1);
        ctx.closePath();
        const kGrad = ctx.createLinearGradient(kx0, ky0, kx1, ky1);
        kGrad.addColorStop(0, pal.stoneHi);
        kGrad.addColorStop(0.55, pal.stoneMid);
        kGrad.addColorStop(1, pal.stoneDark);
        ctx.fillStyle = kGrad;
        ctx.fill();

        // Layer painted stone texture & chiseled stepped recessed border inside the keystone
        ctx.save();
        ctx.clip();
        if (hasImg) {
          ctx.globalAlpha = 0.54;
          ctx.drawImage(boardImg, Math.round(iw * 0.42), Math.round(ih * 0.935), Math.round(iw * 0.16), Math.max(8, ih - Math.round(ih * 0.935)), kx0 - 2, ky0, keystoneW + 4, ky1 - ky0);
          ctx.globalAlpha = 1;
          ctx.fillStyle = 'rgba(8, 10, 14, 0.24)';
          ctx.fillRect(kx0 - 2, ky0, keystoneW + 4, ky1 - ky0);
        }
        // Chiseled recessed inner keystone tablet border
        const kPadX = 6;
        const kPadY = Math.max(4, skirtH * 0.14);
        ctx.strokeStyle = 'rgba(4, 5, 8, 0.65)';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(kx0 + kPadX, ky0 + kPadY, keystoneW - kPadX * 2, (ky1 - ky0) - kPadY * 2);
        ctx.strokeStyle = 'rgba(255, 244, 218, 0.18)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(kx0 + kPadX + 1, ky0 + kPadY + 1, keystoneW - kPadX * 2 - 2, (ky1 - ky0) - kPadY * 2 - 2);
        // Subtle vertical weathered chisel crack on keystone edge
        ctx.strokeStyle = 'rgba(4, 5, 8, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(kx0 + 10, ky0 + 2); ctx.lineTo(kx0 + 12, ky0 + (ky1 - ky0) * 0.32); ctx.lineTo(kx0 + 9, ky0 + (ky1 - ky0) * 0.54);
        ctx.stroke();
        drawStoneWeathering(kx0, ky0, keystoneW, ky1 - ky0, 18, 1231);
        ctx.restore();

        ctx.strokeStyle = 'rgba(4, 5, 8, 0.80)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Inner chiseled keystone bevel highlights
        ctx.strokeStyle = 'rgba(255, 244, 218, 0.24)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(kx0 + 4, ky1 - 2);
        ctx.lineTo(kx0, ky0 + 2);
        ctx.lineTo(kx1, ky0 + 2);
        ctx.stroke();
        ctx.restore();
      }

      // Heavy Stepped Lower Plinth Base Course
      const baseY = bl.y + skirtH - baseCourseH;
      const bGrad = ctx.createLinearGradient(0, baseY, 0, bl.y + skirtH);
      bGrad.addColorStop(0, pal.stoneMid);
      bGrad.addColorStop(0.45, pal.stoneDark);
      bGrad.addColorStop(1, pal.stoneDeep);
      ctx.fillStyle = bGrad;
      ctx.fillRect(flBL.x, baseY, flBR.x - flBL.x, baseCourseH);
      ctx.fillStyle = 'rgba(255, 244, 218, 0.20)';
      ctx.fillRect(flBL.x, baseY, flBR.x - flBL.x, 1.3);
      ctx.fillStyle = 'rgba(3, 4, 6, 0.85)';
      ctx.fillRect(flBL.x, bl.y + skirtH - 1.6, flBR.x - flBL.x, 1.8);

      // Subtle weathered stone micro-grain across entire front cliff
      drawStoneWeathering(flBL.x, bl.y, flBR.x - flBL.x, skirtH, 110, 911);
      ctx.restore();

      // Clean outer weathered bronze-dark contour around front pedestal cliff
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(flBR.x, flBR.y);
      ctx.lineTo(flBL.x, flBL.y);
      ctx.closePath();
      ctx.stroke();

      // Mitered 3D corner crease catch-lights where side flanks meet front pedestal
      ctx.strokeStyle = 'rgba(255, 244, 218, 0.16)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bl.x + 1.2, bl.y + 1); ctx.lineTo(flBL.x + 1.5, flBL.y - 1);
      ctx.moveTo(br.x - 1.2, br.y + 1); ctx.lineTo(flBR.x - 1.5, flBR.y - 1);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Sculpted Forged-Bronze Top-Slab Lip Molding (kept strictly on 0.500 so 3D side flanks are NEVER buried!)
    ctx.save();
    this._traceBoardOutline(ctx, geom, 0.497);
    ctx.strokeStyle = 'rgba(8, 6, 4, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    this._traceBoardOutline(ctx, geom, 0.500);
    ctx.strokeStyle = pal.mid;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Sunlit upper-left bevel catch-light
    ctx.strokeStyle = pal.hi;
    ctx.globalAlpha = 0.66;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(bl.x, bl.y);
    ctx.lineTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.stroke();
    // Shadowed lower-right lip bevel
    ctx.strokeStyle = pal.dark;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.stroke();
    ctx.restore();

    // 4. 4 Sculpted Weathered Hammered-Bronze Architectural Corner Guards
    //    Tightly hug the outer slab bezel (0.493 -> 0.510) so painted corner gems stay 100% uncovered,
    //    and wrap down the mitered bottom corner creases (bl->flBL, br->flBR) with ZERO floating ears
    //    and ZERO black shadow stamping over pedestal bays 0 & 8!
    const armLen = 0.070;
    const outW = 0.010;
    const inW = 0.007;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      // Bottom corner vertical forged-bronze pilaster strap wrapping cleanly down the mitered 3D corner crease!
      // Anchored firmly on the outer pedestal corner face so it stays 100% visible even on narrow 834px Portrait!
      if (sy === 1 && skirtH > 1.5) {
        const cTop = sx === -1 ? bl : br;
        const cBot = sx === -1 ? flBL : flBR;
        const strapW = Math.max(9.5, 11.5 * scaleUnit);
        const strapInX = -sx * strapW;
        const strapOutX = sx * Math.min(strapW * 0.34, Math.max(1.5, availSideMargin - 2.5));

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cTop.x + strapOutX, cTop.y);
        ctx.lineTo(cTop.x + strapInX, cTop.y);
        ctx.lineTo(cBot.x + strapInX * 0.92, cBot.y);
        ctx.lineTo(cBot.x + strapOutX * 0.50, cBot.y);
        ctx.closePath();

        const sg = ctx.createLinearGradient(cTop.x + strapOutX, cTop.y, cTop.x + strapInX, cTop.y);
        sg.addColorStop(0, pal.dark);
        sg.addColorStop(0.38, pal.mid);
        sg.addColorStop(0.62, pal.hi);
        sg.addColorStop(1, pal.dark);
        ctx.fillStyle = sg;
        ctx.fill();

        // Subtle hammered patina overlay
        ctx.fillStyle = pal.patina;
        ctx.fill();

        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Crisp vertical crease highlight right down the mitered corner spine
        ctx.strokeStyle = pal.hi;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(cTop.x, cTop.y + 1);
        ctx.lineTo(cBot.x, cBot.y - 1.5);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // 2 domed bronze rivets along the vertical corner pilaster strap
        for (const frac of [0.34, 0.74]) {
          const rx = cTop.x + (cBot.x - cTop.x) * frac + strapInX * 0.48;
          const ry = cTop.y + (cBot.y - cTop.y) * frac;
          drawRivet(rx, ry, Math.max(1.5, 2.0 * scaleUnit));
        }
        ctx.restore();
      }

      const pOuterCorner = geom.projectBoard(sx * (0.5 + outW), sy * (0.5 + outW));
      const pOuterX = geom.projectBoard(sx * (0.5 - armLen), sy * (0.5 + outW));
      const pTipX = geom.projectBoard(sx * (0.5 - armLen - 0.010), sy * 0.500);
      const pInnerX = geom.projectBoard(sx * (0.5 - armLen), sy * (0.5 - inW));
      const pInnerCorner = geom.projectBoard(sx * (0.5 - inW), sy * (0.5 - inW));
      const pInnerY = geom.projectBoard(sx * (0.5 - inW), sy * (0.5 - armLen));
      const pTipY = geom.projectBoard(sx * 0.500, sy * (0.5 - armLen - 0.010));
      const pOuterY = geom.projectBoard(sx * (0.5 + outW), sy * (0.5 - armLen));
      const pNoseA = geom.projectBoard(sx * (0.5 + outW * 0.52), sy * (0.5 + outW * 1.05));
      const pNoseB = geom.projectBoard(sx * (0.5 + outW * 1.05), sy * (0.5 + outW * 0.52));

      const traceL = (dyOff = 0) => {
        ctx.beginPath();
        ctx.moveTo(pNoseA.x, pNoseA.y + dyOff);
        ctx.lineTo(pOuterX.x, pOuterX.y + dyOff);
        ctx.lineTo(pTipX.x, pTipX.y + dyOff);
        ctx.lineTo(pInnerX.x, pInnerX.y + dyOff);
        ctx.lineTo(pInnerCorner.x, pInnerCorner.y + dyOff);
        ctx.lineTo(pInnerY.x, pInnerY.y + dyOff);
        ctx.lineTo(pTipY.x, pTipY.y + dyOff);
        ctx.lineTo(pOuterY.x, pOuterY.y + dyOff);
        ctx.lineTo(pNoseB.x, pNoseB.y + dyOff);
        ctx.closePath();
      };

      ctx.save();
      // Tight metallic rim-thickness lip (only 2.4-3.2px, NEVER a giant black smudge across pedestal bays!)
      const rimThick = Math.max(2.0, (sy === 1 ? 2.6 : 3.2) * scaleUnit * (pOuterCorner.scale / sMax));
      traceL(rimThick);
      ctx.fillStyle = pal.edge;
      ctx.fill();

      // Main weathered hammered-bronze L-bracket body
      const lg = ctx.createLinearGradient(
        pOuterCorner.x - 28 * sx, pOuterCorner.y - 28 * sy,
        pOuterCorner.x + 22 * sx, pOuterCorner.y + 22 * sy
      );
      lg.addColorStop(0, pal.hi);
      lg.addColorStop(0.38, pal.mid);
      lg.addColorStop(0.78, pal.dark);
      lg.addColorStop(1, pal.edge);
      traceL(0);
      ctx.fillStyle = lg;
      ctx.fill();

      // Hammered antique patina + subtle weathered texture mottling clipped inside the bracket
      ctx.save();
      ctx.clip();
      ctx.fillStyle = pal.patina;
      ctx.fillRect(pOuterCorner.x - 80, pOuterCorner.y - 80, 160, 160);
      const bSeed = (sx + 2) * 100 + (sy + 2) * 37;
      for (let k = 0; k < 18; k++) {
        const mx = pOuterCorner.x + (hash(bSeed + k * 3.3) - 0.5) * 90 * scaleUnit;
        const my = pOuterCorner.y + (hash(bSeed + k * 6.1 + 7) - 0.5) * 90 * scaleUnit;
        const mr = 1.0 + hash(bSeed + k * 4.7 + 15) * 2.2;
        ctx.fillStyle = hash(bSeed + k * 8.9) > 0.5 ? 'rgba(255, 244, 214, 0.11)' : 'rgba(8, 6, 4, 0.24)';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();

      traceL(0);
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Chiseled recessed inner bevel ridge along the L-spine
      const pRidgeC = geom.projectBoard(sx * (0.5 + outW * 0.24), sy * (0.5 + outW * 0.24));
      const pRidgeX = geom.projectBoard(sx * (0.5 - armLen * 0.80), sy * (0.5 + outW * 0.24));
      const pRidgeY = geom.projectBoard(sx * (0.5 + outW * 0.24), sy * (0.5 - armLen * 0.80));
      ctx.strokeStyle = pal.hi;
      ctx.globalAlpha = 0.58;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(pRidgeX.x, pRidgeX.y);
      ctx.lineTo(pRidgeC.x, pRidgeC.y);
      ctx.lineTo(pRidgeY.x, pRidgeY.y);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // 3 Forged Domed Rivets seated cleanly on the bracket arms
      const rivets = [
        [sx * (0.5 + outW * 0.22), sy * (0.5 + outW * 0.22)],
        [sx * (0.5 - armLen * 0.66), sy * (0.5 + outW * 0.22)],
        [sx * (0.5 + outW * 0.22), sy * (0.5 - armLen * 0.66)],
      ];
      for (const [rx, ry] of rivets) {
        const rp = geom.projectBoard(rx, ry);
        drawRivet(rp.x, rp.y, Math.max(1.6, 2.3 * scaleUnit * (rp.scale / sMax)));
      }
      ctx.restore();
    }

    // 5. 4 Mid-Edge Sculpted Weathered-Bronze Diamond Clasps
    //    Bottom clasp seats intentionally onto the carved Central Keystone of the front pedestal cliff!
    const clasps = [
      { bx: -0.502, by: 0.0, horiz: false, isBot: false },
      { bx: 0.502, by: 0.0, horiz: false, isBot: false },
      { bx: 0.0, by: -0.502, horiz: true, isBot: false },
      { bx: 0.0, by: 0.500, horiz: true, isBot: true },
    ];
    for (let i = 0; i < clasps.length; i++) {
      const cl = clasps[i];
      const p = geom.projectBoard(cl.bx, cl.by);
      const sc = (p.scale / sMax) * scaleUnit;
      const rw = (cl.horiz ? (cl.isBot ? 20 : 21) : 9.5) * sc;
      const rh = (cl.horiz ? (cl.isBot ? 9.0 : 7.5) : 19.5) * sc;
      const cy = (cl.isBot && skirtH > 10) ? (bl.y + Math.min(skirtH * 0.44, 15 * scaleUnit)) : p.y;

      ctx.save();
      ctx.translate(p.x, cy);
      // Tight ground shadow
      ctx.fillStyle = 'rgba(4, 3, 2, 0.66)';
      ctx.beginPath();
      ctx.moveTo(0, -rh + 1.5);
      ctx.lineTo(rw + 1.2, 2.0);
      ctx.lineTo(0, rh + 2.6);
      ctx.lineTo(-rw - 1.2, 2.0);
      ctx.closePath();
      ctx.fill();

      // 4-facet beveled forged-bronze diamond (lit upper-left, shadowed lower-right!)
      const facets = [
        { pts: [[0, -rh], [0, 0], [-rw, 0]], col: pal.hi },
        { pts: [[0, -rh], [rw, 0], [0, 0]], col: pal.mid },
        { pts: [[0, 0], [0, rh], [-rw, 0]], col: pal.mid },
        { pts: [[0, 0], [rw, 0], [0, rh]], col: pal.dark },
      ];
      for (const f of facets) {
        ctx.fillStyle = f.col;
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0], f.pts[0][1]);
        ctx.lineTo(f.pts[1][0], f.pts[1][1]);
        ctx.lineTo(f.pts[2][0], f.pts[2][1]);
        ctx.closePath();
        ctx.fill();
      }
      // Antique patina wash
      ctx.fillStyle = pal.patina;
      ctx.beginPath();
      ctx.moveTo(0, -rh); ctx.lineTo(rw, 0); ctx.lineTo(0, rh); ctx.lineTo(-rw, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.edge;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Recessed dark jewel socket + faceted biome crystal cabochon
      const gr = Math.max(2.2, Math.min(rw, rh) * 0.36);
      ctx.fillStyle = pal.edge;
      ctx.beginPath(); ctx.arc(0, 0, gr + 1.1, 0, Math.PI * 2); ctx.fill();
      const gg = ctx.createRadialGradient(-gr * 0.28, -gr * 0.30, gr * 0.1, 0, 0, gr);
      gg.addColorStop(0, '#ffffff');
      gg.addColorStop(0.35, pal.gem);
      gg.addColorStop(1, pal.dark);
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(0, 0, gr, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  _drawScorchDecals(ctx, geom, particles) {
    if (!particles.scorchCount) return;
    ctx.save();
    for (let i = 0; i < particles.scorchCount; i++) {
      const sc = particles.scorchPool[i];
      const u = sc.life / sc.dur;
      const a = Math.max(0, 1 - u);
      const p = geom.projectIntersection(sc.r, sc.c);
      const rad = p.scale * geom.pitch * 0.54;
      const grad = ctx.createRadialGradient(p.x, p.y, rad * 0.1, p.x, p.y, rad);
      grad.addColorStop(0, `rgba(255, 118, 36, ${0.42 * a * a})`);
      grad.addColorStop(0.55, `rgba(18, 10, 10, ${0.65 * a})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _boardRingParams(geom, p, radius, occupied = false) {
    const theta = geom?.thetaRad || 0;
    const { aspectY, centerLift } = getStone3DParams(theta, radius, p.scale);
    if (occupied) {
      return { rx: radius, ry: radius * aspectY, cy: p.y - centerLift };
    }
    const planeAspectY = Math.min(aspectY, Math.cos(theta) * (p.scale / (geom?.sMax || 1)));
    return { rx: radius, ry: radius * Math.max(0.45, planeAspectY), cy: p.y };
  }

  _drawValidTargets(ctx, geom, board, validTargets, selectedSourcePos, t) {
    if ((!validTargets || !validTargets.length) && !selectedSourcePos) return;
    const pulse = 0.55 + 0.45 * Math.sin(t * 5.2);
    ctx.save();
    if (validTargets && validTargets.length) {
      for (let i = 0; i < validTargets.length; i++) {
        const [tr, tc] = validTargets[i];
        const p = geom.projectIntersection(tr, tc);
        const cell = board.grid[tr][tc];
        const occupied = cell === WHITE || cell === BLACK;
        const isCrown = occupied && Boolean(board.getMeta(tr, tc)?.crown);
        const radius = getLocalPitch(geom, p.scale) * (occupied ? (isCrown ? 0.54 : 0.475) : 0.38);
        const { rx, ry, cy } = this._boardRingParams(geom, p, radius, occupied);

        // Perspective-foreshortened 2-pass soft glow ellipse (zero shadowBlur, zero vertical bleed!)
        ctx.strokeStyle = `rgba(82, 236, 255, ${0.22 + 0.16 * pulse})`;
        ctx.lineWidth = occupied ? 6.4 : 5.0;
        ctx.beginPath(); ctx.ellipse(p.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = `rgba(140, 246, 255, ${0.58 + 0.36 * pulse})`;
        ctx.lineWidth = occupied ? 2.8 : 2.3;
        ctx.beginPath(); ctx.ellipse(p.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();

        if (!occupied) {
          ctx.fillStyle = `rgba(110, 238, 255, ${0.10 + 0.08 * pulse})`;
          ctx.fill();
        }
      }
    }
    if (selectedSourcePos) {
      const [sr, sc] = selectedSourcePos;
      const sp = geom.projectIntersection(sr, sc);
      const cell = board.grid[sr][sc];
      const occupied = cell === WHITE || cell === BLACK;
      const isCrown = occupied && Boolean(board.getMeta(sr, sc)?.crown);
      const sRad = getLocalPitch(geom, sp.scale) * (isCrown ? 0.56 : 0.495);
      const { rx, ry, cy } = this._boardRingParams(geom, sp, sRad, occupied);
      ctx.strokeStyle = 'rgba(255, 224, 96, 0.28)';
      ctx.lineWidth = 7.0;
      ctx.beginPath(); ctx.ellipse(sp.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe278';
      ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.ellipse(sp.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  _drawSpotlights(ctx, geom, spotlights, t) {
    if (!spotlights || !spotlights.length) return;
    const pulse = (Math.sin(t * 5) + 1) * 0.5;
    ctx.save();
    for (let i = 0; i < spotlights.length; i++) {
      const [sr, sc] = spotlights[i];
      const p = geom.projectIntersection(sr, sc);
      const rad = getLocalPitch(geom, p.scale) * (0.45 + 0.08 * pulse);
      const { rx, ry, cy } = this._boardRingParams(geom, p, rad, false);
      ctx.strokeStyle = `rgba(255, 216, 77, ${0.26 + 0.18 * pulse})`;
      ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.ellipse(p.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 232, 118, ${0.72 + 0.28 * pulse})`;
      ctx.lineWidth = 3.0;
      ctx.beginPath(); ctx.ellipse(p.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255, 224, 96, ${0.16 + 0.12 * pulse})`;
      ctx.fill();
    }
    ctx.restore();
  }

  // Concept-art dark glossy cylindrical shadow-tendril bridges + shared rounded base sockets (assets/02 1:1!)
  _drawBossMagmaBonds(ctx, geom, board, bossCrownGroups, t) {
    if (!bossCrownGroups || !bossCrownGroups.length) return;
    const pulse = 0.65 + 0.35 * Math.sin(t * 4.2);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let gi = 0; gi < bossCrownGroups.length; gi++) {
      const bg = bossCrownGroups[gi];
      const edges = [];
      const connectedNodes = new Map();
      for (const sk of bg.stones) {
        const [r, c] = parseKey(sk);
        const p1 = geom.projectIntersection(r, c);
        const rad1 = getLocalPitch(geom, p1.scale) * 0.455;
        const meta1 = board.getMeta(r, c);
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nr = r + dr, nc = c + dc;
          const nsk = keyOf(nr, nc);
          if (!bg.stones.has(nsk)) continue;
          const p2 = geom.projectIntersection(nr, nc);
          const rad2 = getLocalPitch(geom, p2.scale) * 0.455;
          const meta2 = board.getMeta(nr, nc);
          edges.push({ p1, p2, rad1, rad2 });
          if (!connectedNodes.has(sk)) connectedNodes.set(sk, { p: p1, rad: rad1, isCrown: Boolean(meta1?.crown) });
          if (!connectedNodes.has(nsk)) connectedNodes.set(nsk, { p: p2, rad: rad2, isCrown: Boolean(meta2?.crown) });
        }
      }

      // Pass 1: Soft grounded cast shadow beneath all shadow tendrils & shared hubs
      for (const { p1, p2, rad1, rad2 } of edges) {
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) continue;
        const w = Math.max(10, (rad1 + rad2) * 0.34);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.46)';
        ctx.lineWidth = w * 1.45;
        ctx.beginPath();
        ctx.moveTo(p1.x + 1.5, p1.y + 3.0);
        ctx.lineTo(p2.x + 1.5, p2.y + 3.0);
        ctx.stroke();
      }

      // Pass 2: Smooth glossy cylindrical obsidian shadow-tendril bridges (rounded caps, zero polygonal outline seams!)
      for (const { p1, p2, rad1, rad2 } of edges) {
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 4) continue;
        const nx = -dy / dist, ny = dx / dist;
        const wEnd = Math.max(7, (rad1 + rad2) * 0.22);
        const wMid = Math.max(5.5, (rad1 + rad2) * 0.16);
        const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5;
        // Slightly inset endpoints into the circular base sockets so zero flat quad corners ever protrude!
        const trim1 = Math.min(dist * 0.25, rad1 * 0.14);
        const trim2 = Math.min(dist * 0.25, rad2 * 0.14);
        const ux = dx / dist, uy = dy / dist;
        const ax = p1.x + ux * trim1, ay = p1.y + uy * trim1;
        const bx = p2.x - ux * trim2, by = p2.y - uy * trim2;

        ctx.beginPath();
        ctx.moveTo(ax + nx * wEnd, ay + ny * wEnd);
        ctx.quadraticCurveTo(mx + nx * wMid, my + ny * wMid, bx + nx * wEnd, by + ny * wEnd);
        ctx.lineTo(bx - nx * wEnd, by - ny * wEnd);
        ctx.quadraticCurveTo(mx - nx * wMid, my - ny * wMid, ax - nx * wEnd, ay - ny * wEnd);
        ctx.closePath();

        // Cylindrical glossy obsidian gradient (deep dark edges -> satin purple-charcoal sheen along upper ridge)
        const sg = ctx.createLinearGradient(mx - nx * wEnd, my - ny * wEnd, mx + nx * wEnd, my + ny * wEnd);
        sg.addColorStop(0.00, 'rgba(6, 4, 10, 0.94)');
        sg.addColorStop(0.26, 'rgba(26, 20, 34, 0.96)');
        sg.addColorStop(0.46, 'rgba(54, 45, 68, 0.95)');
        sg.addColorStop(0.70, 'rgba(20, 15, 28, 0.96)');
        sg.addColorStop(1.00, 'rgba(6, 4, 10, 0.94)');
        ctx.fillStyle = sg;
        ctx.fill();

        // Soft glossy cylindrical top-ridge highlight filament (no polygonal border stroke!)
        ctx.strokeStyle = 'rgba(138, 126, 168, 0.22)';
        ctx.lineWidth = Math.max(1.2, wMid * 0.24);
        ctx.beginPath();
        ctx.moveTo(ax - nx * wMid * 0.22, ay - ny * wMid * 0.22);
        ctx.lineTo(bx - nx * wMid * 0.22, by - ny * wMid * 0.22);
        ctx.stroke();
      }

      // Pass 3: Shared rounded obsidian hub sockets at every connected intersection (blends horizontal/vertical tendrils seamlessly!)
      for (const { p, rad, isCrown } of connectedNodes.values()) {
        const sockR = rad * (isCrown ? 0.56 : 0.48);
        const { aspectY } = getStone3DParams(geom.thetaRad, rad, p.scale);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, aspectY);
        const hg = ctx.createRadialGradient(-sockR * 0.18, -sockR * 0.22, sockR * 0.08, 0, 0, sockR);
        hg.addColorStop(0.00, isCrown ? 'rgba(130, 52, 16, 0.72)' : 'rgba(42, 34, 54, 0.96)');
        hg.addColorStop(0.58, isCrown ? 'rgba(34, 16, 18, 0.82)' : 'rgba(18, 13, 25, 0.96)');
        hg.addColorStop(1.00, 'rgba(6, 4, 10, 0.84)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, sockR, 0, Math.PI * 2);
        ctx.fill();
        if (isCrown) {
          // Soft molten furnace underglow over the rounded Crown socket so WebGPU & Canvas2D match 1:1!
          const fg = ctx.createRadialGradient(0, 0, rad * 0.22, 0, 0, rad * 1.55);
          fg.addColorStop(0.00, `rgba(255, 132, 36, ${0.46 + 0.10 * pulse})`);
          fg.addColorStop(0.55, `rgba(255, 74, 18, ${0.22 + 0.06 * pulse})`);
          fg.addColorStop(1.00, 'rgba(255, 48, 12, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(0, 0, rad * 1.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Pass 4: Subtle pulsing molten magma vein threading cleanly through the cylindrical tendrils
      for (const { p1, p2 } of edges) {
        ctx.strokeStyle = `rgba(255, 86, 24, ${0.34 * pulse})`;
        ctx.lineWidth = Math.max(2.8, geom.pitch * 0.062);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        ctx.strokeStyle = `rgba(255, 206, 92, ${0.56 * pulse})`;
        ctx.lineWidth = Math.max(1.1, geom.pitch * 0.024);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawChainLightningAura(ctx, geom, t) {
    const pulse = 0.50 + 0.35 * Math.sin(t * 7);
    ctx.save();
    this._traceBoardOutline(ctx, geom, 0.5);
    ctx.strokeStyle = `rgba(74, 232, 255, ${pulse * 0.35})`;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = `rgba(148, 246, 255, ${pulse})`;
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }

  // Jagged blazing volcanic magma / crystal rock fracture foreshortened on the 38° board plane (assets/02 parity!)
  _drawCrackedChasm(ctx, p, geom, boardTexKey, t, rIdx = 0, cIdx = 0) {
    const r = p.scale * Math.max(22, (geom?.pitch || 76) * 0.40);
    const { aspectY } = getStone3DParams(geom?.thetaRad || 0, 1, p.scale);
    // High-visibility molten pulse floor (always >= 0.82 so Act III obsidian cracks never fade into dark stars!)
    const pulse = 0.90 + 0.10 * Math.sin(t * 3.4 + (rIdx * 1.3 + cIdx * 0.7));
    const seedRot = (((rIdx * 7 + cIdx * 13) % 5) - 2) * 0.16;
    const isCrystal = boardTexKey === 'crystal' || boardTexKey === 'twin_stone';
    const isMoss = boardTexKey === 'moss' || boardTexKey === 'jade';
    const veinCol = isCrystal ? '#4ceeff' : (isMoss ? '#6cf2c2' : '#ff7033');
    const outerBloom0 = isCrystal
      ? `rgba(56, 236, 255, ${0.62 * pulse})`
      : (isMoss ? `rgba(82, 245, 190, ${0.58 * pulse})` : `rgba(255, 108, 22, ${0.70 * pulse})`);
    const outerBloom1 = isCrystal
      ? `rgba(20, 150, 210, ${0.26 * pulse})`
      : (isMoss ? `rgba(34, 160, 120, ${0.24 * pulse})` : `rgba(220, 48, 10, ${0.30 * pulse})`);
    const midCoreCol = isCrystal ? '#9ef8ff' : (isMoss ? '#b2ffdc' : '#ffbc38');
    const hotCoreCol = isCrystal ? '#f2feff' : (isMoss ? '#f4fff9' : '#fff8d6');

    // Organic irregular multi-segment jagged primary & secondary branching crack polylines
    const primaryArms = [
      [[-0.04, -0.02], [-0.26, -0.20], [-0.48, -0.13], [-0.78, -0.40], [-1.04, -0.34]],
      [[ 0.03, -0.04], [ 0.25, -0.30], [ 0.54, -0.22], [ 0.78, -0.54], [ 1.02, -0.48]],
      [[ 0.06,  0.02], [ 0.34,  0.14], [ 0.58,  0.05], [ 0.86,  0.32], [ 1.08,  0.26]],
      [[-0.02,  0.06], [-0.10,  0.34], [ 0.07,  0.58], [-0.12,  0.94]],
      [[-0.06,  0.04], [-0.34,  0.18], [-0.58,  0.46], [-0.90,  0.56]],
    ];
    const branchArms = [
      [[-0.48, -0.13], [-0.62, -0.52], [-0.56, -0.82]],
      [[ 0.25, -0.30], [ 0.14, -0.64], [ 0.26, -0.90]],
      [[ 0.58,  0.05], [ 0.78, -0.14], [ 0.94, -0.08]],
      [[ 0.07,  0.58], [ 0.36,  0.74], [ 0.56,  0.90]],
      [[-0.34,  0.18], [-0.68,  0.16], [-0.94,  0.02]],
    ];

    const fillTaperedPolylines = (arms, baseHalfW) => {
      ctx.beginPath();
      for (let a = 0; a < arms.length; a++) {
        const pts = arms[a];
        const n = pts.length;
        const leftX = [], leftY = [], rightX = [], rightY = [];
        for (let i = 0; i < n; i++) {
          const px = pts[i][0] * r, py = pts[i][1] * r;
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(n - 1, i + 1)];
          const dx = (next[0] - prev[0]) * r;
          const dy = (next[1] - prev[1]) * r;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const frac = 1 - i / (n - 1);
          const hw = baseHalfW * Math.pow(frac, 1.15);
          leftX.push(px + nx * hw);
          leftY.push(py + ny * hw);
          rightX.push(px - nx * hw);
          rightY.push(py - ny * hw);
        }
        ctx.moveTo(leftX[0], leftY[0]);
        for (let i = 1; i < n; i++) ctx.lineTo(leftX[i], leftY[i]);
        for (let i = n - 2; i >= 0; i--) ctx.lineTo(rightX[i], rightY[i]);
        ctx.closePath();
      }
      ctx.fill();
    };

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, aspectY);
    ctx.rotate(seedRot);

    // 1. Blazing radial volcanic heat / crystal bloom bleeding across the stone slab
    const aura = ctx.createRadialGradient(0, 0, r * 0.06, 0, 0, r * 1.48);
    aura.addColorStop(0.00, outerBloom0);
    aura.addColorStop(0.44, outerBloom1);
    aura.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // 2. Deep dark torn obsidian/basalt crater cleft & tapered fissure trenches
    ctx.fillStyle = 'rgba(7, 4, 10, 0.94)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.40, -r * 0.16);
    ctx.lineTo(-r * 0.22, -r * 0.40);
    ctx.lineTo( r * 0.06, -r * 0.30);
    ctx.lineTo( r * 0.36, -r * 0.44);
    ctx.lineTo( r * 0.44, -r * 0.04);
    ctx.lineTo( r * 0.28,  r * 0.32);
    ctx.lineTo( r * 0.00,  r * 0.42);
    ctx.lineTo(-r * 0.32,  r * 0.34);
    ctx.lineTo(-r * 0.44,  r * 0.06);
    ctx.closePath();
    ctx.fill();
    fillTaperedPolylines(primaryArms, Math.max(3.6, r * 0.16));
    fillTaperedPolylines(branchArms, Math.max(2.2, r * 0.095));

    // 3. Blazing biome magma/crystal fissure veins tapering sharply to hairline tips (alpha ALWAYS >= 0.80!)
    ctx.fillStyle = veinCol;
    ctx.globalAlpha = Math.min(1, 0.96 * pulse);
    fillTaperedPolylines(primaryArms, Math.max(2.7, r * 0.115));
    ctx.globalAlpha = Math.min(1, 0.86 * pulse);
    fillTaperedPolylines(branchArms, Math.max(1.6, r * 0.068));

    // 4. Vivid amber-gold / bright cyan molten inner channel
    ctx.fillStyle = midCoreCol;
    ctx.globalAlpha = Math.min(1, 0.95 * pulse);
    fillTaperedPolylines(primaryArms, Math.max(1.5, r * 0.062));
    ctx.globalAlpha = Math.min(1, 0.82 * pulse);
    fillTaperedPolylines(branchArms, Math.max(0.95, r * 0.036));

    // 5. Hot radial magma / crystal ember crater core at the fracture nexus
    ctx.globalAlpha = 1;
    const core = ctx.createRadialGradient(-r * 0.02, -r * 0.02, r * 0.04, 0, 0, r * 0.42);
    core.addColorStop(0.00, hotCoreCol);
    core.addColorStop(0.36, midCoreCol);
    core.addColorStop(0.72, veinCol);
    core.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // 6. Incandescent white-hot tapered heart filaments radiating from the molten core
    ctx.fillStyle = hotCoreCol;
    ctx.globalAlpha = Math.min(1, 0.96 * pulse);
    fillTaperedPolylines(primaryArms.map(a => a.slice(0, 3)), Math.max(0.95, r * 0.036));

    // 7. Tiny charred basalt shards perched along the crater mouth for crisp 3D depth contrast
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = '#120a14';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.04); ctx.lineTo(-r * 0.16, -r * 0.11); ctx.lineTo(-r * 0.22,  r * 0.06); ctx.closePath();
    ctx.moveTo( r * 0.24, -r * 0.08); ctx.lineTo( r * 0.34, -r * 0.01); ctx.lineTo( r * 0.20,  r * 0.05); ctx.closePath();
    ctx.moveTo( r * 0.04,  r * 0.23); ctx.lineTo( r * 0.15,  r * 0.27); ctx.lineTo( r * 0.02,  r * 0.33); ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawVoidSpark(ctx, p, t) {
    const r = p.scale * 16;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(t * 1.8);
    ctx.strokeStyle = 'rgba(176, 102, 255, 0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#e0b2ff';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(176, 102, 255, 0.28)';
    ctx.fill();
    ctx.restore();
  }

  _drawEyeSigil(ctx, p, pitch, isLiving, assistMode, t) {
    const r = p.scale * pitch * (assistMode ? 0.33 : 0.25);
    const pulse = 0.65 + 0.35 * Math.sin(t * (isLiving ? 7 : 3.5));
    ctx.save();
    ctx.translate(p.x, p.y);
    if (assistMode) {
      // Radiant crimson eye glow without shadowBlur
      const g = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r * 1.35);
      g.addColorStop(0, `rgba(255, 36, 62, ${isLiving ? 0.48 * pulse : 0.28})`);
      g.addColorStop(1, 'rgba(255, 24, 48, 0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = isLiving ? `rgba(255, 72, 92, ${pulse})` : 'rgba(255, 102, 102, 0.88)';
      ctx.lineWidth = isLiving ? 2.8 : 2.1;
    } else {
      ctx.strokeStyle = 'rgba(220, 68, 82, 0.52)';
      ctx.lineWidth = 1.5;
    }
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.quadraticCurveTo(0, -r * 0.82, r, 0);
    ctx.quadraticCurveTo(0, r * 0.82, -r, 0);
    ctx.stroke();
    ctx.fillStyle = assistMode ? '#ff2442' : 'rgba(210, 48, 66, 0.58)';
    ctx.beginPath();
    ctx.arc(0, 0, r * (assistMode ? 0.34 : 0.24), 0, Math.PI * 2);
    ctx.fill();
    if (assistMode) {
      ctx.fillStyle = '#ffe5e8';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.08, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRedIntent(ctx, p, geomOrPitch, intent, orderNum, showOrder, assistMode, t, tenukiReady = false) {
    const geom = (geomOrPitch && typeof geomOrPitch === 'object') ? geomOrPitch : null;
    const isEyeThreat = intent.kind === 'eye' && Boolean(assistMode);
    const urgent = isEyeThreat || (intent.kind === 'capture' && Boolean(assistMode));
    const localPitch = geom ? getLocalPitch(geom, p.scale) : p.scale * geomOrPitch;
    const rad = localPitch * (urgent ? 0.39 : 0.34);
    const planeAspectY = geom ? this._boardRingParams(geom, p, rad, false).ry / Math.max(0.01, rad) : 1;
    const pulse = 0.55 + 0.45 * Math.sin(t * (urgent ? 6.5 : 3.8));

    ctx.save();
    ctx.translate(p.x, p.y);
    // Perspective-foreshortened board-plane crimson aura & rotating arcane reticles!
    ctx.save();
    ctx.scale(1, planeAspectY);
    const aura = ctx.createRadialGradient(0, 0, rad * 0.28, 0, 0, rad * 1.24);
    aura.addColorStop(0, urgent ? `rgba(220, 26, 38, ${0.22 + 0.10 * pulse})` : 'rgba(220, 46, 42, 0.18)');
    aura.addColorStop(1, 'rgba(220, 24, 24, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath(); ctx.arc(0, 0, rad * 1.24, 0, Math.PI * 2); ctx.fill();

    // Rotating arcane dashed outer reticle
    ctx.save();
    ctx.rotate(t * (urgent ? 1.6 : 0.9));
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = urgent ? '#ff4a4a' : 'rgba(255, 92, 86, 0.88)';
    ctx.lineWidth = urgent ? 2.6 : 2.0;
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // Counter-rotating inner arcane ring
    ctx.save();
    ctx.rotate(-t * 1.1);
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = 'rgba(255, 178, 128, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, rad * 0.68, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.restore();

    if (isEyeThreat) {
      ctx.fillStyle = '#ff3242';
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.58);
      ctx.lineTo(rad * 0.56, rad * 0.44);
      ctx.lineTo(-rad * 0.56, rad * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffe5c2';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(rad * 0.65)}px "Cinzel", "Lora", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, rad * 0.12);
    } else {
      ctx.strokeStyle = 'rgba(255, 152, 128, 0.92)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.36, 0); ctx.lineTo(rad * 0.36, 0);
      ctx.moveTo(0, -rad * 0.36 * planeAspectY); ctx.lineTo(0, rad * 0.36 * planeAspectY);
      ctx.stroke();
    }

    if (showOrder) {
      const bx = rad * 0.78;
      const by = -rad * 0.76 * planeAspectY;
      ctx.fillStyle = 'rgba(18, 10, 14, 0.94)';
      ctx.beginPath(); ctx.arc(bx, by, 10.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffbe78';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#ffebc2';
      ctx.font = '800 13px "Cinzel", "Lora", Georgia, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(orderNum), bx, by + 0.5);
    }

    // Crisp Amber Tenuki Shield Badge (cached exact Tenuki-Ready signal — 0 false positives!)
    if (tenukiReady && assistMode) {
      const sx = -rad * 0.78;
      const sy = -rad * 0.76 * planeAspectY;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.fillStyle = 'rgba(26, 15, 5, 0.95)';
      ctx.beginPath();
      ctx.moveTo(0, -10.5);
      ctx.lineTo(8.8, -6.4);
      ctx.lineTo(7.4, 2.8);
      ctx.lineTo(0, 10.2);
      ctx.lineTo(-7.4, 2.8);
      ctx.lineTo(-8.8, -6.4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffc857';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.strokeStyle = '#fff2c2';
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4.4);
      ctx.lineTo(0, -1.6);
      ctx.lineTo(-3.4, -4.6);
      ctx.moveTo(0, -1.6);
      ctx.lineTo(3.4, -4.6);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  _drawEyeThreatBadges(ctx, geom, activeIntents, state) {
    const board = state.board;
    for (let i = 0; i < activeIntents.length; i++) {
      const it = activeIntents[i];
      if (it.kind !== 'eye') continue;
      const hoveredWithLegalPreview = Boolean(
        state.preview?.legal && state.hoverPos &&
        state.hoverPos[0] === it.row && state.hoverPos[1] === it.col
      );
      if (hoveredWithLegalPreview) continue;

      const p = geom.projectIntersection(it.row, it.col);
      const stoneRad = getLocalPitch(geom, p.scale) * STONE_SPRITE_REG.standard.radFactor;
      const tag = '2ND EYE!';
      ctx.save();
      ctx.font = '800 13.5px "Cinzel", "Lora", Georgia, serif';
      const tw = ctx.measureText(tag).width + 18;
      const th = 24;
      const minX = geom.safePlayLeft ?? 8;
      const maxX = Math.max(minX, (geom.safePlayRight ?? (this.cssW - 8)) - tw);
      const minY = geom.safePlayTop ?? 8;
      const maxY = Math.max(minY, (geom.safePlayBot ?? (this.cssH - 8)) - th);

      const aboveY = p.y - stoneRad - th - 6;
      const belowY = p.y + stoneRad + 6;
      const centerY = Math.max(minY, Math.min(maxY, p.y - th * 0.5));
      const rightX = p.x + stoneRad + 8;
      const leftX = p.x - stoneRad - 8 - tw;
      const aboveOccupied = it.row > 0 && board.grid[it.row - 1][it.col] !== 0;
      const belowOccupied = it.row < BOARD_SIZE - 1 && board.grid[it.row + 1][it.col] !== 0;
      const rightOccupied = it.col < BOARD_SIZE - 1 && board.grid[it.row][it.col + 1] !== 0;
      const leftOccupied = it.col > 0 && board.grid[it.row][it.col - 1] !== 0;

      let bx, by;
      if (aboveY >= minY && !aboveOccupied) {
        bx = p.x - tw / 2;
        by = aboveY;
      } else if (belowY <= maxY && !belowOccupied) {
        bx = p.x - tw / 2;
        by = belowY;
      } else if (it.col < BOARD_SIZE - 1 && !rightOccupied && rightX >= minX && rightX <= maxX) {
        bx = rightX;
        by = centerY;
      } else if (it.col > 0 && !leftOccupied && leftX >= minX && leftX <= maxX) {
        bx = leftX;
        by = centerY;
      } else if (aboveY >= minY) {
        bx = p.x - tw / 2;
        by = aboveY;
      } else {
        bx = p.x - tw / 2;
        by = belowY;
      }

      bx = Math.max(minX, Math.min(maxX, bx));
      by = Math.max(minY, Math.min(maxY, by));

      // Sculpted diamond-pointed crimson metallic ribbon callout (matching assets/02!)
      const pt = 8;
      ctx.fillStyle = 'rgba(104, 12, 22, 0.95)';
      ctx.strokeStyle = '#ff7b82';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + pt, by);
      ctx.lineTo(bx + tw - pt, by);
      ctx.lineTo(bx + tw, by + th * 0.5);
      ctx.lineTo(bx + tw - pt, by + th);
      ctx.lineTo(bx + pt, by + th);
      ctx.lineTo(bx, by + th * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff2f4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, by + th / 2 + 0.5);
      ctx.restore();
    }
  }

  // Helper: draw our 320x320 sculpted Go stone sprite aligned PIXEL-FOR-PIXEL to oblate-spheroid dome!
  // Uses separate registration for standard stones (x=[22..297], y=[48..275]) vs Boss Demon stones (compact horns y=46, dome y=[56..275]).
  _drawCertifiedStoneSprite(ctx, sprite, px, py, rad, aspectY, centerLift, isDemon = false, geom = null, scale = 1) {
    if (isDemon && geom) {
      const box = computeBossDemonSpriteBox(px, py, scale, geom);
      ctx.drawImage(sprite, box.drawX, box.drawY, box.drawW, box.drawH);
      return;
    }
    const reg = STONE_SPRITE_REG.standard;
    const drawW = rad * 2 * (reg.size / reg.domeW);
    const drawH = rad * 2 * aspectY * (reg.size / reg.domeH);
    const cyFrac = reg.cy / reg.size;
    ctx.drawImage(sprite, px - drawW * 0.5, (py - centerLift) - drawH * cyFrac, drawW, drawH);
  }

  // Shared zero-shadowBlur feathered grounded contact shadow matching STONE_WGSL kind == 4 1:1
  // ((1.0 - smoothstep(0.68, 1.28, shR)) * 0.54 at offset (rad * 0.12, rad * 0.20) under scale(1, aspectY))
  _drawStoneContactShadow(ctx, rad, aspectY) {
    ctx.save();
    ctx.translate(rad * 0.12, rad * 0.20);
    ctx.scale(1, aspectY);
    const sh = ctx.createRadialGradient(0, 0, rad * 0.68, 0, 0, rad * 1.28);
    sh.addColorStop(0, 'rgba(0, 0, 0, 0.54)');
    sh.addColorStop(0.25, 'rgba(0, 0, 0, 0.456)');
    sh.addColorStop(0.5, 'rgba(0, 0, 0, 0.27)');
    sh.addColorStop(0.75, 'rgba(0, 0, 0, 0.084)');
    sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, rad * 1.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawWhiteStone(ctx, px, py, scale, geom, meta, inAtari, assistMode, t) {
    const rad = getLocalPitch(geom, scale) * STONE_SPRITE_REG.standard.radFactor;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
    ctx.save();
    ctx.translate(px, py);

    // 1. Soft perspective-correct grounded cast contact shadow on z = 0 (matches STONE_WGSL kind == 4 1:1)
    this._drawStoneContactShadow(ctx, rad, aspectY);
    ctx.restore();

    const sp = this.assets?.getSprite('stone_white_3d');
    if (sp) {
      this._drawCertifiedStoneSprite(ctx, sp, px, py, rad, aspectY, centerLift);
      this._drawWhiteStoneDetails(ctx, px, py, scale, geom, meta, inAtari, assistMode, t, true);
    } else {
      // Smooth single continuous oblate-spheroid fallback (zero poker-chip cylinder wall!)
      ctx.save();
      ctx.translate(px, py - centerLift);
      ctx.scale(1, aspectY);
      const grad = ctx.createRadialGradient(-rad * 0.30, -rad * 0.34, rad * 0.08, 0, 0, rad);
      grad.addColorStop(0, '#fffdf8');
      grad.addColorStop(0.55, '#ede7da');
      grad.addColorStop(0.86, '#bab4a6');
      grad.addColorStop(1, '#7a7568');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      this._drawWhiteStoneDetails(ctx, px, py, scale, geom, meta, inAtari, assistMode, t, false);
    }
  }

  _drawWhiteStoneOverlay(ctx, px, py, scale, geom, meta, inAtari, assistMode, t) {
    const rad = getLocalPitch(geom, scale) * STONE_SPRITE_REG.standard.radFactor;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
    const sp = this.assets?.getSprite('stone_white_3d');
    if (sp) {
      this._drawCertifiedStoneSprite(ctx, sp, px, py, rad, aspectY, centerLift);
    }
    // Disable duplicate flat 2D filigree on plain White stones (already inlaid in 3D shader & certified sprite!)
    this._drawWhiteStoneDetails(ctx, px, py, scale, geom, meta, inAtari, assistMode, t, true);
  }

  _drawWhiteStoneDetails(ctx, px, py, scale, geom, meta, inAtari, assistMode, t, skipPlainFiligree = false) {
    const rad = getLocalPitch(geom, scale) * STONE_SPRITE_REG.standard.radFactor;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
    ctx.save();
    ctx.translate(px, py - centerLift);
    ctx.scale(1, aspectY);

    // Endangered White Atari ring
    if (inAtari && assistMode) {
      const p = 0.5 + 0.5 * Math.sin(t * 8);
      ctx.strokeStyle = `rgba(255, 82, 82, ${0.25 + 0.25 * p})`;
      ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.arc(0, 0, rad + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = `rgba(255, 108, 108, ${0.65 + 0.35 * p})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, rad + 4, 0, Math.PI * 2); ctx.stroke();
    }

    if (meta.bomb) {
      ctx.strokeStyle = '#ff9d2e';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.94, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.55, 0); ctx.lineTo(rad * 0.55, 0);
      ctx.moveTo(0, -rad * 0.55); ctx.lineTo(0, rad * 0.55);
      ctx.stroke();
      const spR = rad * (0.24 + 0.08 * Math.sin(t * 18));
      const fg = ctx.createRadialGradient(rad * 0.36, -rad * 0.48, 0, rad * 0.36, -rad * 0.48, spR * 2.2);
      fg.addColorStop(0, '#fff7b0');
      fg.addColorStop(0.5, '#ff881a');
      fg.addColorStop(1, 'rgba(255, 72, 16, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.arc(rad * 0.36, -rad * 0.48, spR * 2.2, 0, Math.PI * 2); ctx.fill();
    } else if (meta.anchorTurns > 0) {
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.94, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 1.9;
      ctx.strokeRect(-rad * 0.34, -rad * 0.34, rad * 0.68, rad * 0.68);
    } else if (meta.surge) {
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.94, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.46); ctx.lineTo(rad * 0.38, 0); ctx.lineTo(0, rad * 0.46); ctx.lineTo(-rad * 0.38, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#bdf8ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else if (meta.snapback || meta.decoy) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.92, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.38, 0, Math.PI * 2); ctx.stroke();
    } else if (!skipPlainFiligree) {
      ctx.strokeStyle = 'rgba(202, 154, 58, 0.92)';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(0, -rad * 0.46); ctx.lineTo(rad * 0.46, 0);
      ctx.lineTo(0, rad * 0.46); ctx.lineTo(-rad * 0.46, 0);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#e8b954';
      ctx.beginPath(); ctx.arc(0, 0, rad * 0.11, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  _getCrownNorthOpts(state, r, c) {
    if (r <= 0) {
      return { row: r, col: c, northOccupied: false, northHovered: false, northTargeted: false, northFocused: false };
    }
    const nr = r - 1;
    const cell = state.board.grid[nr][c];
    const northOccupied = cell === WHITE || cell === BLACK;
    const hp = state.hoverPos;
    const sp = state.selectedSourcePos;
    const northHovered = Boolean(
      (hp && hp[0] === nr && hp[1] === c) ||
      (sp && sp[0] === nr && sp[1] === c)
    );
    let northTargeted = false;
    if (state.validTargets && state.validTargets.length) {
      for (let i = 0; i < state.validTargets.length; i++) {
        if (state.validTargets[i][0] === nr && state.validTargets[i][1] === c) {
          northTargeted = true;
          break;
        }
      }
    }
    return { row: r, col: c, northOccupied, northHovered, northTargeted, northFocused: northHovered || northTargeted };
  }

  _drawBlackStone(ctx, px, py, scale, geom, meta, inAtari, assistMode, t, isBossEnc = false, crownOpts = null) {
    const isCrown = Boolean(meta.crown);
    const isDemon = isBossDemonStone(meta, isBossEnc);
    const radFactor = isCrown
      ? STONE_SPRITE_REG.crownCore.radFactor
      : (isDemon ? STONE_SPRITE_REG.bossDemon.radFactor : STONE_SPRITE_REG.standard.radFactor);
    const rad = getLocalPitch(geom, scale) * radFactor;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
    ctx.save();
    ctx.translate(px, py);

    // 1. Grounded cast shadow / Crown furnace underglow
    if (isCrown) {
      ctx.save();
      ctx.scale(1, aspectY);
      const aura = ctx.createRadialGradient(0, 0, rad * 0.3, 0, 0, rad * 1.65);
      aura.addColorStop(0, 'rgba(255, 118, 32, 0.62)');
      aura.addColorStop(1, 'rgba(255, 68, 18, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath(); ctx.arc(0, 0, rad * 1.65, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      this._drawStoneContactShadow(ctx, rad, aspectY);
    }

    if (inAtari) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 7.5);
      ctx.save();
      ctx.scale(1, aspectY);
      const ag = ctx.createRadialGradient(0, 0, rad * 0.78, 0, 0, rad * 1.44);
      ag.addColorStop(0, assistMode ? `rgba(76, 236, 255, ${0.42 + 0.28 * pulse})` : 'rgba(76, 236, 255, 0.22)');
      ag.addColorStop(1, 'rgba(76, 236, 255, 0)');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.arc(0, 0, rad * 1.44, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    const sp = isCrown
      ? this.assets?.getSprite('crown_core_monolith')
      : this.assets?.getSprite(isDemon ? 'stone_boss_demon_3d' : 'stone_black_3d');

    if (sp) {
      if (isCrown) {
        this._drawCrownMonolithSprite(ctx, sp, px, py, scale, geom, t, crownOpts);
      } else {
        this._drawCertifiedStoneSprite(ctx, sp, px, py, rad, aspectY, centerLift, isDemon, geom, scale);
      }
      this._drawBlackStoneDetails(ctx, px, py, scale, geom, meta, t, true);
    } else {
      // Smooth continuous oblate-spheroid fallback (zero poker-chip cylinder wall!)
      ctx.save();
      ctx.translate(px, py - centerLift);
      ctx.scale(1, aspectY);
      const grad = ctx.createRadialGradient(-rad * 0.30, -rad * 0.34, rad * 0.08, 0, 0, rad);
      grad.addColorStop(0, isCrown ? '#5e3232' : '#3a3444');
      grad.addColorStop(0.50, '#18141f');
      grad.addColorStop(1, '#07050b');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      this._drawBlackStoneDetails(ctx, px, py, scale, geom, meta, t, false);
    }
  }

  _drawCrownMonolithSprite(ctx, sp, px, py, scale, geom, t, crownOpts = null) {
    const box = computeCrownMonolithSpriteBox(px, py, scale, geom, t, crownOpts);
    if (box.alpha < 0.999) {
      ctx.save();
      ctx.globalAlpha *= box.alpha;
      ctx.drawImage(sp, box.drawX, box.drawY, box.drawW, box.drawH);
      ctx.restore();
    } else {
      ctx.drawImage(sp, box.drawX, box.drawY, box.drawW, box.drawH);
    }
  }

  _drawBlackStoneOverlay(ctx, px, py, scale, geom, meta, t, isBossEnc = false, crownOpts = null) {
    const isCrown = Boolean(meta.crown);
    const isDemon = isBossDemonStone(meta, isBossEnc);
    const radFactor = isCrown
      ? STONE_SPRITE_REG.crownCore.radFactor
      : (isDemon ? STONE_SPRITE_REG.bossDemon.radFactor : STONE_SPRITE_REG.standard.radFactor);
    const rad = getLocalPitch(geom, scale) * radFactor;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);
    const sp = isCrown
      ? this.assets?.getSprite('crown_core_monolith')
      : this.assets?.getSprite(isDemon ? 'stone_boss_demon_3d' : 'stone_black_3d');
    if (sp) {
      if (isCrown) this._drawCrownMonolithSprite(ctx, sp, px, py, scale, geom, t, crownOpts);
      else this._drawCertifiedStoneSprite(ctx, sp, px, py, rad, aspectY, centerLift, isDemon, geom, scale);
      this._drawBlackStoneDetails(ctx, px, py, scale, geom, meta, t, true);
    } else {
      this._drawBlackStoneDetails(ctx, px, py, scale, geom, meta, t, false);
    }
  }

  _drawBlackStoneDetails(ctx, px, py, scale, geom, meta, t, hasCertifiedSprite = false) {
    const isCrown = Boolean(meta.crown);
    const rad = getLocalPitch(geom, scale) * (isCrown ? STONE_SPRITE_REG.crownCore.radFactor : STONE_SPRITE_REG.standard.radFactor);
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, scale);

    // Special archetype runes (eye_weaver / splitter / ko_phantom / golem) & frost stun ONLY — ZERO flat orange sticker ring!
    ctx.save();
    ctx.translate(px, py - centerLift);
    ctx.scale(1, aspectY);

    if (!isCrown) {
      if (meta.archetype === 'eye_weaver') {
        ctx.strokeStyle = '#ff4462';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(-rad * 0.46, -rad * 0.44);
        ctx.quadraticCurveTo(0, -rad * 0.72, rad * 0.46, -rad * 0.44);
        ctx.quadraticCurveTo(0, -rad * 0.16, -rad * 0.46, -rad * 0.44);
        ctx.stroke();
        ctx.fillStyle = '#ff3850';
        ctx.beginPath(); ctx.arc(0, -rad * 0.44, rad * 0.13, 0, Math.PI * 2); ctx.fill();
      } else if (meta.archetype === 'splitter') {
        ctx.strokeStyle = '#d48cff';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-rad * 0.34, -rad * 0.62); ctx.lineTo(0, -rad * 0.34); ctx.lineTo(rad * 0.34, -rad * 0.62);
        ctx.moveTo(0, -rad * 0.34); ctx.lineTo(0, -rad * 0.06);
        ctx.stroke();
      } else if (meta.archetype === 'ko_phantom') {
        ctx.strokeStyle = '#58eeff';
        ctx.lineWidth = 1.9;
        ctx.beginPath(); ctx.arc(0, -rad * 0.42, rad * 0.24, 0, Math.PI * 1.65); ctx.stroke();
      } else if (meta.archetype === 'golem') {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.2;
        ctx.strokeRect(-rad * 0.26, -rad * 0.64, rad * 0.52, rad * 0.42);
      } else if (!hasCertifiedSprite) {
        ctx.fillStyle = meta.archetype === 'hunter' ? '#ff3428' : '#ff7b32';
        ctx.beginPath();
        ctx.moveTo(-rad * 0.42, -rad * 0.14); ctx.lineTo(-rad * 0.08, 0.02 * rad); ctx.lineTo(-rad * 0.36, rad * 0.12); ctx.closePath();
        ctx.moveTo(rad * 0.42, -rad * 0.14); ctx.lineTo(rad * 0.08, 0.02 * rad); ctx.lineTo(rad * 0.36, rad * 0.12); ctx.closePath();
        ctx.fill();
      }
    }

    if (meta.stunnedTurns > 0) {
      ctx.strokeStyle = 'rgba(148, 224, 255, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.52, 0); ctx.lineTo(rad * 0.52, 0);
      ctx.moveTo(0, -rad * 0.52); ctx.lineTo(0, rad * 0.52);
      ctx.moveTo(-rad * 0.34, -rad * 0.34); ctx.lineTo(rad * 0.34, rad * 0.34);
      ctx.moveTo(rad * 0.34, -rad * 0.34); ctx.lineTo(-rad * 0.34, rad * 0.34);
      ctx.stroke();
    }
    ctx.restore();

    // Fallback procedural spire ONLY while crown_core_monolith.webp is still decoding!
    if (isCrown && !hasCertifiedSprite) {
      const pulse = 0.78 + 0.22 * Math.sin(t * 4.5);
      const minTopY = (geom.playTop ?? 8) + 4;
      const spireH = Math.max(rad * 0.95, Math.min(rad * 1.45, py - minTopY));
      ctx.save();
      ctx.translate(px, py - centerLift);
      ctx.fillStyle = '#19101c';
      ctx.strokeStyle = '#ff9836';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.72, rad * 0.10);
      ctx.lineTo(-rad * 0.78, -spireH * 0.52);
      ctx.lineTo(0, -spireH);
      ctx.lineTo(rad * 0.78, -spireH * 0.52);
      ctx.lineTo(rad * 0.72, rad * 0.10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = `rgba(255, 202, 70, ${pulse})`;
      ctx.beginPath();
      ctx.moveTo(-rad * 0.42, rad * 0.08); ctx.lineTo(-rad * 0.48, -rad * 0.42);
      ctx.lineTo(0, -rad * 0.62); ctx.lineTo(rad * 0.48, -rad * 0.42); ctx.lineTo(rad * 0.42, rad * 0.08);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Concept-art crackling electric cyan Atari lightning arcs dancing around & between
   * connected Black stones at 1 liberty (matches 01-combat-9x9-board.jpg on BOTH WebGPU & Canvas2D!).
   */
  _drawAtariLightning(ctx, geom, blackAtariGroups, particles, assistMode, t) {
    if (!blackAtariGroups || !blackAtariGroups.length) return;
    const flick = Math.floor(t * 16);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let gi = 0; gi < blackAtariGroups.length; gi++) {
      const bg = blackAtariGroups[gi];
      for (const sk of bg.stones) {
        const [r, c] = parseKey(sk);
        const p = geom.projectIntersection(r, c);
        const drop = particles.getStoneDropTransform(r, c);
        const py = p.y + drop.dy;
        const rad = getLocalPitch(geom, p.scale) * 0.465 * drop.scale;
        const seed = r * 31 + c * 17 + flick * 13;

        const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, p.scale);
        const cy = py - centerLift;
        if (!assistMode) {
          // Master Mode: subtle thin foreshortened rim indicator only
          ctx.strokeStyle = 'rgba(76, 236, 255, 0.32)';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.ellipse(p.x, cy, rad + 1.5, (rad + 1.5) * aspectY, 0, 0, Math.PI * 2); ctx.stroke();
          continue;
        }

        // Crackling electric ring (centered & foreshortened to match 3D perspective stone!)
        const segs = 12;
        ctx.beginPath();
        for (let i = 0; i <= segs; i++) {
          const ang = (Math.PI * 2 * i) / segs + t * 2.2;
          const jitter = Math.sin(seed + i * 7.3) * (rad * 0.08);
          const rr = rad + 1.5 + jitter;
          const ax = p.x + Math.cos(ang) * rr;
          const ay = cy + Math.sin(ang) * rr * aspectY;
          if (i === 0) ctx.moveTo(ax, ay);
          else ctx.lineTo(ax, ay);
        }
        ctx.strokeStyle = 'rgba(64, 232, 255, 0.38)';
        ctx.lineWidth = 5.2;
        ctx.stroke();
        ctx.strokeStyle = '#c8fbff';
        ctx.lineWidth = 1.9;
        ctx.stroke();

        // Electric arc bridge to orthogonally adjacent Atari group stones!
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const nr = r + dr, nc = c + dc;
          if (!bg.stones.has(keyOf(nr, nc))) continue;
          const p2 = geom.projectIntersection(nr, nc);
          const drop2 = particles.getStoneDropTransform(nr, nc);
          const py2 = p2.y + drop2.dy;
          const mx = (p.x + p2.x) * 0.5 + Math.sin(seed + dr * 9) * 7;
          const my = (py + py2) * 0.5 + Math.cos(seed + dc * 11) * 7;
          ctx.beginPath();
          ctx.moveTo(p.x, py); ctx.lineTo(mx, my); ctx.lineTo(p2.x, py2);
          ctx.strokeStyle = 'rgba(72, 238, 255, 0.45)';
          ctx.lineWidth = 4.6;
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  _drawPreview(ctx, geom, preview, assistMode, t, isEyeThreat = false) {
    const p = geom.projectIntersection(preview.r, preview.c);
    const rad = getLocalPitch(geom, p.scale) * STONE_SPRITE_REG.standard.radFactor;

    if (!preview.legal) {
      if (!assistMode) return null;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 72, 72, 0.88)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - rad * 0.45, p.y - rad * 0.45); ctx.lineTo(p.x + rad * 0.45, p.y + rad * 0.45);
      ctx.moveTo(p.x + rad * 0.45, p.y - rad * 0.45); ctx.lineTo(p.x - rad * 0.45, p.y + rad * 0.45);
      ctx.stroke();
      ctx.restore();
      return null;
    }

    const isStonePlacement = preview.isStonePlacement !== false;
    const { aspectY, centerLift } = getStone3DParams(geom.thetaRad, rad, p.scale);
    if (isStonePlacement) {
      ctx.save();
      ctx.translate(p.x, p.y - centerLift);
      ctx.scale(1, aspectY);
      // Soft glow aura behind ghost stone (zero shadowBlur!)
      if (assistMode) {
        const hg = ctx.createRadialGradient(0, 0, rad * 0.3, 0, 0, rad * 1.55);
        hg.addColorStop(0, preview.isBomb ? 'rgba(255, 176, 46, 0.55)' : 'rgba(255, 232, 133, 0.48)');
        hg.addColorStop(1, 'rgba(255, 232, 133, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(0, 0, rad * 1.55, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 0.78;
      const g = ctx.createRadialGradient(-rad * 0.25, -rad * 0.25, 2, 0, 0, rad);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, preview.isBomb ? '#ffd070' : '#c6d8ea');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const { rx, ry, cy } = this._boardRingParams(geom, p, rad * 1.05, true);
      ctx.save();
      ctx.strokeStyle = 'rgba(88, 232, 255, 0.34)';
      ctx.lineWidth = 7.0;
      ctx.beginPath(); ctx.ellipse(p.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffe278';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.fillStyle = 'rgba(92, 238, 255, 0.16)';
      ctx.fill();

      if (preview.sourcePos) {
        const sp = geom.projectIntersection(preview.sourcePos[0], preview.sourcePos[1]);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = '#ffe278';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!assistMode) return null;

    if (preview.isBomb && preview.bombBlasted.length) {
      for (const [br, bc] of preview.bombBlasted) {
        const bp = geom.projectIntersection(br, bc);
        const { rx, ry, cy } = this._boardRingParams(geom, bp, getLocalPitch(geom, bp.scale) * 0.48, true);
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 196, 62, 0.38)';
        ctx.lineWidth = 6.2;
        ctx.beginPath(); ctx.ellipse(bp.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffd659';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const [cr, cc] of preview.captureCoords) {
      const cp = geom.projectIntersection(cr, cc);
      const { rx, ry, cy } = this._boardRingParams(geom, cp, getLocalPitch(geom, cp.scale) * 0.485, true);
      ctx.save();
      ctx.strokeStyle = 'rgba(94, 238, 255, 0.35)';
      ctx.lineWidth = 6.2;
      ctx.beginPath(); ctx.ellipse(cp.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#5eeeff';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.restore();
    }
    if (preview.chainCoords && preview.chainCoords.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(92, 238, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      for (const [tr, tc] of preview.chainCoords) {
        const tp = geom.projectIntersection(tr, tc);
        const { rx, ry, cy } = this._boardRingParams(geom, tp, getLocalPitch(geom, tp.scale) * 0.48, true);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tp.x, cy); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(tp.x, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }

    // Edge-flipping, safe-area-clamped ornate tooltip callout
    const parts = [];
    const totalCap = preview.captureCoords.length + (preview.chainCoords?.length || 0);
    if (!isStonePlacement && preview.actionLabel) {
      parts.push(preview.actionLabel);
      if (totalCap > 0) parts.push(`CAPTURE ×${totalCap}`);
    } else {
      if (totalCap > 0) parts.push(`CAPTURE ×${totalCap}`);
      if (preview.senteHit) parts.push('SENTE!');
      if (isEyeThreat) parts.push('2ND EYE!');
      if (preview.isBomb && preview.bombBlasted.length) parts.push(`BLAST ×${preview.bombBlasted.length}`);
      if (preview.selfAtari && totalCap === 0) parts.push('SELF-ATARI!');
      if (!parts.length) parts.push(`${preview.ownLibs} LIB${preview.ownLibs === 1 ? '' : 'S'}`);
    }

    const label = parts.join(' · ');
    ctx.save();
    ctx.font = '700 13px "Cinzel", Georgia, serif';
    const tw = ctx.measureText(label).width + 24;
    const th = 28;
    const minX = geom.safePlayLeft ?? 8;
    const maxX = Math.max(minX, (geom.safePlayRight ?? (this.cssW - 8)) - tw);
    const minY = geom.safePlayTop ?? 8;
    const maxY = Math.max(minY, (geom.safePlayBot ?? (this.cssH - 8)) - th);
    let tx = p.x - tw / 2;
    let ty = p.y - rad - th - 12;
    if (ty < minY) ty = p.y + rad + 12;
    if (ty > maxY) ty = p.y - rad - th - 12;
    tx = Math.max(minX, Math.min(maxX, tx));
    ty = Math.max(minY, Math.min(maxY, ty));

    // Sculpted diamond-pointed metallic tactical callout ribbon (matching assets/01 & 02!)
    const pt = 10;
    ctx.fillStyle = 'rgba(13, 18, 26, 0.95)';
    ctx.strokeStyle = totalCap > 0 ? '#58e8ff' : (isEyeThreat ? '#ff6b78' : (preview.senteHit || !isStonePlacement ? '#ffd85e' : '#c8a45c'));
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(tx + pt, ty);
    ctx.lineTo(tx + tw - pt, ty);
    ctx.lineTo(tx + tw, ty + th * 0.5);
    ctx.lineTo(tx + tw - pt, ty + th);
    ctx.lineTo(tx + pt, ty + th);
    ctx.lineTo(tx, ty + th * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = preview.selfAtari && totalCap === 0 ? '#ff8b8b' : (isEyeThreat && totalCap === 0 ? '#ffd8dd' : '#f7f2e4');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, tx + tw / 2, ty + th / 2 + 0.5);
    ctx.restore();
    return { left: tx, top: ty, right: tx + tw, bottom: ty + th };
  }

  // Sparkling concept-art golden Bezier aiming ribbon (matches 02-boss-twin-eye-sovereign.jpg!)
  _drawDragRibbon(ctx, x1, y1, x2, y2, t) {
    const cx = (x1 + x2) * 0.5 - (y1 - y2) * 0.16;
    const cy = Math.min(y1, y2) - 58;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 176, 44, 0.24)';
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 212, 92, 0.56)';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.strokeStyle = '#fff5c8';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Animated golden starlight beads flowing along the Bezier spline!
    for (let i = 0; i < 6; i++) {
      const u = ((t * 1.15 + i / 6) % 1);
      const inv = 1 - u;
      const sx = inv * inv * x1 + 2 * inv * u * cx + u * u * x2;
      const sy = inv * inv * y1 + 2 * inv * u * cy + u * u * y2;
      ctx.fillStyle = '#fff7d4';
      ctx.globalAlpha = Math.sin(u * Math.PI);
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6 + Math.sin(u * Math.PI) * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Radiant targeting reticle tip
    const tg = ctx.createRadialGradient(x2, y2, 1, x2, y2, 16);
    tg.addColorStop(0, '#ffffff');
    tg.addColorStop(0.45, 'rgba(255, 224, 112, 0.85)');
    tg.addColorStop(1, 'rgba(255, 176, 44, 0)');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.arc(x2, y2, 16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  _drawVfx(ctx, geom, particles, t, avoidRect = null) {
    // 1. Pooled shockwave rings (zero shadowBlur!)
    for (let i = 0; i < particles.ringCount; i++) {
      const r = particles.ringPool[i];
      if (r.life < 0) continue;
      const u = r.life / r.dur;
      const curR = r.r + (r.maxR - r.r) * (1 - Math.pow(1 - u, 3));
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u);
      if (r.dashed) ctx.setLineDash([7, 5]);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (1 - u * 0.55);
      ctx.beginPath(); ctx.arc(r.x, r.y, curR, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // 2. Pooled multi-branch jagged Chain Lightning bolts (2-pass glow, zero shadowBlur!)
    for (let i = 0; i < particles.arcCount; i++) {
      const a = particles.arcPool[i];
      if (a.life < 0) continue;
      const u = a.life / a.dur;
      const alpha = Math.max(0, 1 - u);
      const segs = 8;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let branch = 0; branch < 2; branch++) {
        ctx.beginPath();
        ctx.moveTo(a.x1, a.y1);
        for (let s = 1; s < segs; s++) {
          const f = s / segs;
          const amp = branch === 0 ? 15 : 22;
          const jx = Math.sin(a.seed + branch * 41 + s * 19 + t * 44) * amp;
          const jy = Math.cos(a.seed + branch * 37 + s * 23 + t * 44) * amp;
          ctx.lineTo(a.x1 + (a.x2 - a.x1) * f + jx, a.y1 + (a.y2 - a.y1) * f + jy);
        }
        ctx.lineTo(a.x2, a.y2);
        if (branch === 0) {
          ctx.globalAlpha = alpha * 0.45;
          ctx.strokeStyle = '#38e8ff';
          ctx.lineWidth = 9;
          ctx.stroke();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = '#e8fdff';
          ctx.lineWidth = 2.8;
          ctx.stroke();
        } else {
          ctx.globalAlpha = alpha * 0.55;
          ctx.strokeStyle = '#7bf2ff';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 3. Pooled shatter shards & ember sparks
    for (let i = 0; i < particles.particleCount; i++) {
      const p = particles.particlePool[i];
      const u = p.life / p.dur;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - u);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 1) {
        ctx.beginPath(); ctx.arc(0, 0, p.size * 0.55, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.72);
      }
      ctx.restore();
    }

    // 4. Floating combat toasts (dark pill backdrop, playfield-clamped, zero-overlap stacked)
    if (particles.toasts.length) {
      const minX = (geom?.safePlayLeft ?? 8) + 8;
      const maxX = (geom?.safePlayRight ?? (this.cssW - 8)) - 8;
      const minY = (geom?.safePlayTop ?? 8) + 16;
      const maxY = (geom?.safePlayBot ?? (this.cssH - 8)) - 16;
      const pillH = 26;
      const padX = 12;
      const placedRects = avoidRect ? [avoidRect] : [];

      const overlapsAny = (l, top, r, bot) => placedRects.some(
        (o) => !(r <= o.left - 4 || l >= o.right + 4 || bot <= o.top - 4 || top >= o.bottom + 4)
      );

      const regularToasts = particles.toasts.filter(t => !t.banner).sort((a, b) => a.y - b.y);
      const bannerToasts = particles.toasts.filter(t => t.banner);
      for (const toast of regularToasts) {
        const u = toast.life / toast.dur;
        const alpha = u < 0.15 ? u / 0.15 : Math.max(0, 1 - (u - 0.6) / 0.4);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.font = '800 14px "Cinzel", Georgia, serif';
        const textW = ctx.measureText(toast.text).width;
        const pillW = Math.min(Math.max(40, maxX - minX), textW + padX * 2);
        const cx = Math.max(minX + pillW / 2, Math.min(maxX - pillW / 2, toast.x));
        let cy = Math.max(minY, Math.min(maxY, toast.y));

        let left = cx - pillW / 2;
        let top = cy - pillH / 2;
        if (overlapsAny(left, top, left + pillW, top + pillH)) {
          let found = false;
          for (const dir of [1, -1]) {
            let candY = cy;
            for (let step = 0; step < 8; step++) {
              candY += dir * (pillH + 6);
              if (candY < minY || candY > maxY) break;
              const cTop = candY - pillH / 2;
              if (!overlapsAny(left, cTop, left + pillW, cTop + pillH)) {
                cy = candY;
                top = cTop;
                found = true;
                break;
              }
            }
            if (found) break;
          }
        }
        placedRects.push({ left, top, right: left + pillW, bottom: top + pillH });

        ctx.globalAlpha = alpha;
        // Sculpted diamond-pointed metallic toast ribbon (replacing plain roundRect pills!)
        const tPt = 9;
        ctx.fillStyle = 'rgba(11, 15, 22, 0.93)';
        ctx.strokeStyle = toast.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(left + tPt, top);
        ctx.lineTo(left + pillW - tPt, top);
        ctx.lineTo(left + pillW, top + pillH * 0.5);
        ctx.lineTo(left + pillW - tPt, top + pillH);
        ctx.lineTo(left + tPt, top + pillH);
        ctx.lineTo(left, top + pillH * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = toast.color;
        ctx.fillText(toast.text, cx, cy + 0.5, pillW - padX);
        ctx.restore();
      }

      // Prominent center-screen sculpted royal announcement banner (pop-in -> hold -> smooth fade!)
      for (const toast of bannerToasts) {
        const u = toast.life / toast.dur;
        const alpha = u < 0.10 ? u / 0.10 : (u > 0.72 ? Math.max(0, 1 - (u - 0.72) / 0.28) : 1);
        if (alpha <= 0.01) continue;
        const popScale = u < 0.12 ? (0.88 + 0.12 * (u / 0.12)) : 1.0;

        ctx.save();
        const cx = geom?.centerX ?? (this.cssW * 0.5);
        const cy = geom?.centerY ?? (this.cssH * 0.45);
        ctx.translate(cx, cy);
        ctx.scale(popScale, popScale);
        ctx.globalAlpha = alpha;

        const fontSize = this.cssW < 640 ? 16 : 20;
        ctx.font = `900 ${fontSize}px "Cinzel", Georgia, serif`;
        const textW = ctx.measureText(toast.text).width;
        const bPadX = 34;
        const bH = this.cssW < 640 ? 44 : 52;
        const maxBW = Math.max(220, (maxX - minX) - 16);
        const bW = Math.min(maxBW, Math.max(280, textW + bPadX * 2));
        const halfW = bW * 0.5;
        const halfH = bH * 0.5;
        const pt = 18;

        const traceBanner = (hw, hh, tip, dy = 0) => {
          ctx.beginPath();
          ctx.moveTo(-hw + tip, -hh + dy);
          ctx.lineTo(hw - tip, -hh + dy);
          ctx.lineTo(hw, dy);
          ctx.lineTo(hw - tip, hh + dy);
          ctx.lineTo(-hw + tip, hh + dy);
          ctx.lineTo(-hw, dy);
          ctx.closePath();
        };

        // Grounded dark drop shadow (zero shadowBlur!)
        traceBanner(halfW + 4, halfH + 4, pt + 2, 5);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fill();

        // Rich obsidian vertical gradient plate
        const bgGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
        bgGrad.addColorStop(0, 'rgba(22, 28, 38, 0.96)');
        bgGrad.addColorStop(0.5, 'rgba(10, 14, 22, 0.98)');
        bgGrad.addColorStop(1, 'rgba(16, 20, 28, 0.96)');
        traceBanner(halfW, halfH, pt);
        ctx.fillStyle = bgGrad;
        ctx.fill();

        // Outer metallic accent border + crisp inner bronze fillet
        ctx.strokeStyle = toast.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        traceBanner(halfW - 4, halfH - 4, Math.max(10, pt - 3));
        ctx.strokeStyle = 'rgba(255, 240, 198, 0.35)';
        ctx.lineWidth = 1.0;
        ctx.stroke();

        // Left & right glowing diamond end-studs
        ctx.fillStyle = toast.color;
        for (const sx of [-1, 1]) {
          const dx = sx * (halfW - pt * 0.62);
          ctx.beginPath();
          ctx.moveTo(dx, -4.5);
          ctx.lineTo(dx + 4.5, 0);
          ctx.lineTo(dx, 4.5);
          ctx.lineTo(dx - 4.5, 0);
          ctx.closePath();
          ctx.fill();
        }

        // High-contrast shadowed display title
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.fillText(toast.text, 0, 2.0, bW - bPadX * 1.4);
        ctx.fillStyle = toast.color;
        ctx.fillText(toast.text, 0, 0.5, bW - bPadX * 1.4);
        ctx.restore();
      }
    }
  }
}
