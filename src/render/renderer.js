/**
 * Stone Breaker — Unified WebGPU -> High-DPI Canvas2D Facade,
 * Concept-Art Adaptive 22° Pinhole Geometry (D_MULT = 2.4) & Inverse-Homography Hit Tester.
 */

import { BOARD_SIZE } from '../engine/goBoard.js';
import { BoardAssetLoader } from './assetLoader.js';
import { Canvas2DRenderer } from './canvas2dRenderer.js';
import { WebGPURenderer } from './webgpuRenderer.js';

export const PINHOLE_D_MULT = 1.78;
export const MAX_THETA_DEG = 38.0;
export const MAX_BOARD_SIZE = 980;
export const MIN_ROW9_HIT_PT = 44.1;
export const STONE_OBLATE_H = 0.44;
export const COMPACT_CARD_MAX_H = 745;
const MAX_THETA_RAD = (MAX_THETA_DEG * Math.PI) / 180;

// Canonical 320x320 sculpted stone sprite registration metadata (single source of truth across WebGPU, Canvas2D & audit!)
// Unified radFactor (0.455 of TRUE sMax-normalized local grid pitch) ensures White, Black & Boss Demon stones
// render at IDENTICAL 1:1 diameter (0.91 x local cell spacing) with a crisp 9% air gap and ZERO neighbor overlap!
export const STONE_SPRITE_REG = {
  standard: { size: 320, domeW: 277, domeH: 228, cy: 161.2, topY: 48, radFactor: 0.455 },
  bossDemon: { size: 320, domeW: 276, domeH: 220, cy: 165.5, topY: 46, radFactor: 0.455 },
  crownCore: { size: 320, topY: 4, anchorY: 234 / 320, northOccupiedAnchorY: 206 / 320, hoverAmp: 2.0, radFactor: 0.52, rockWFrac: 227 / 320 },
};

/**
 * Canonical shared 3D oblate-spheroid Go stone perspective parameters (H = 0.44),
 * mirrored verbatim in STONE_WGSL and Canvas2DRenderer for pixel-exact parity.
 * When per-row pinhole `scale` is provided, clamps vertical foreshortening to the true
 * local pinhole pitch ratio `cos(theta) * scale` so vertically adjacent stones maintain
 * positive air gap with zero overlap across all rows and tilt angles.
 */
export function getStone3DParams(thetaRad, radius = 1, scale = null) {
  const th = Math.max(0, thetaRad || 0);
  const ct = Math.cos(th);
  const st = Math.sin(th);
  const tiltFrac = Math.min(1, th / MAX_THETA_RAD);
  const baseAspectY = Math.sqrt(ct * ct + STONE_OBLATE_H * STONE_OBLATE_H * st * st);
  const aspectY = (typeof scale === 'number' && scale > 0)
    ? Math.min(baseAspectY, ct * scale)
    : baseAspectY;
  const centerLift = STONE_OBLATE_H * radius * st * (baseAspectY > 0 ? aspectY / baseAspectY : 1);
  return {
    tiltFrac,
    aspectY,
    centerLift,
  };
}

/**
 * Shared single-source-of-truth predicates for Boss encounters and Boss Demon stones
 * so WebGPU and Canvas2D sprite/sizing parity can never drift.
 */
export function isBossEncounter(encounter) {
  return encounter?.tier === 'boss';
}

export function isBossDemonStone(meta, isBossEnc = false) {
  return !meta?.crown && (Boolean(isBossEnc) || meta?.archetype === 'boss_guard' || meta?.archetype === 'hunter');
}

/**
 * Single-source-of-truth iPad aspect-ratio stage pegging:
 * - All native iPads (Portrait, 9.7"/10.2"/10.9"/11"/13" & Mini 1133x744 -> aspect <= 1.53) run 100% full-bleed (stageL = stageR = 0).
 * - Wide desktop monitors (aspect > 1.53) peg the interactive stage to 1.44:1 centered while backdrop & ambient particles stay full-bleed.
 */
export function computeStageBounds(cssW, cssH, layout) {
  const usableW = Math.max(0, cssW - (layout.safeL || 0) - (layout.safeR || 0));
  const usableH = Math.max(0, cssH - (layout.safeT || 0) - (layout.safeB || 0));
  const isPortrait = usableH > usableW;
  const aspect = cssH > 0 ? cssW / cssH : 1.333;
  const pegged = !isPortrait && aspect > 1.53;
  const targetW = pegged ? Math.round(cssH * 1.44) : cssW;
  const stageInset = pegged ? Math.max(0, Math.floor((cssW - targetW) / 2)) : 0;
  const stageLeft = Math.max(layout.safeL || 0, stageInset);
  const stageRight = Math.max(layout.safeR || 0, stageInset);
  const stageW = Math.max(0, cssW - stageLeft - stageRight);
  return {
    pegged,
    isPortrait,
    usableW,
    usableH,
    stageInset,
    stageL: Math.max(0, stageInset - (layout.safeL || 0)),
    stageR: Math.max(0, stageInset - (layout.safeR || 0)),
    stageLeft,
    stageRight,
    stageW,
  };
}

function projectedSlabHeight(boardSize, thetaDeg, dMult = PINHOLE_D_MULT) {
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const d = dMult * Math.max(1, boardSize);
  const st = Math.sin(thetaRad);
  const ct = Math.cos(thetaRad);
  const sMax = d / (d - 0.5 * boardSize * st);
  const sMin = d / (d + 0.5 * boardSize * st);
  const k = boardSize / sMax;
  return 0.5 * k * ct * (sMin + sMax);
}

function row9MinDim(boardSize, thetaDeg, dMult = PINHOLE_D_MULT) {
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const d = dMult * Math.max(1, boardSize);
  const st = Math.sin(thetaRad);
  const ct = Math.cos(thetaRad);
  const sMax = d / (d - 0.5 * boardSize * st);
  const k = boardSize / sMax;
  const sRow9 = d / (d + (4.0 / 9.6) * boardSize * st);
  const sTop = d / (d + (4.5 / 9.6) * boardSize * st);
  const sBot = d / (d + (3.5 / 9.6) * boardSize * st);
  const w9 = k * (1 / 9.6) * sRow9;
  const h9 = k * ct * ((-3.5 / 9.6) * sBot - (-4.5 / 9.6) * sTop);
  return Math.min(w9, h9);
}

/**
 * Deterministic 24-iteration bisection solving the largest tilt theta in [0°, 22°]
 * such that exact pinhole Row 9 hit-box satisfies min(W_9, H_9) >= 44.1pt.
 * Delivers dramatic concept-art 22° trapezoidal perspective (T/B_slab = 0.855, T/B_grid = 0.878)
 * on iPad Pro 11"/13" & Desktop while gracefully preserving >=44pt targets on iPad Mini.
 */
export function solveAdaptiveThetaDeg(boardSize) {
  if (boardSize <= 423) return 0;
  if (row9MinDim(boardSize, MAX_THETA_DEG) >= MIN_ROW9_HIT_PT) return MAX_THETA_DEG;
  let lo = 0;
  let hi = MAX_THETA_DEG;
  for (let i = 0; i < 28; i++) {
    const mid = 0.5 * (lo + hi);
    if (row9MinDim(boardSize, mid) >= MIN_ROW9_HIT_PT) lo = mid;
    else hi = mid;
  }
  return lo;
}

function boardPointExtents(boardSize, thetaDeg, dMult = PINHOLE_D_MULT) {
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const d = dMult * Math.max(1, boardSize);
  const st = Math.sin(thetaRad);
  const ct = Math.cos(thetaRad);
  const sMax = d / (d - 0.5 * boardSize * st);
  const sMin = d / (d + 0.5 * boardSize * st);
  const k = boardSize / sMax;
  const sRow9Top = d / (d + (4.455 / 9.6) * boardSize * st);
  const sRow1Bot = d / (d - (4.455 / 9.6) * boardSize * st);
  return {
    slabTop: 0.5 * k * ct * sMin,
    slabBot: 0.5 * k * ct * sMax,
    slabHalfTop: 0.5 * k * sMin,
    row9Top: k * ct * (4.455 / 9.6) * sRow9Top,
    row1Bot: k * ct * (4.455 / 9.6) * sRow1Bot,
    slabH: 0.5 * k * ct * (sMin + sMax),
  };
}

/**
 * Exact Pass 5 layout & concept-art adaptive 38° pinhole camera math:
 * - d = 1.78 * boardSize, theta = solveAdaptiveThetaDeg(boardSize) <= 38° (T/B_slab=0.705, H/W=0.672)
 * - Native iPads (aspect <= 1.53) run 100% full-bleed; wider desktops peg interactive stage to 1.44:1
 * - Landscape Combat allows cards to overlap ONLY the non-playable bottom carved border/apron (Row 1 >= 10pt above trayTop)
 *   and Boss Crest (54px) to overlap ONLY the non-playable top bezel (Row 9 >= 10pt below Boss Crest)
 * - Portrait & Tutorial preserve full slab+skirt clearance with zero overlap!
 */
export function getLocalPitch(geom, scale) {
  return geom.pitch * (scale / (geom?.sMax || 1));
}

export function computeBoardGeometry(cssW, cssH, layout) {
  const stage = computeStageBounds(cssW, cssH, layout);
  const { usableW, usableH, isPortrait, stageW, stageLeft, stageRight } = stage;
  const floatingTopHud = layout.floatingTopHud ?? (!isPortrait && !layout.tutorialActive);
  const topBar = floatingTopHud ? 0 : 56;
  const bossBannerH = layout.hasBossBanner
    ? Math.max(floatingTopHud ? 54 : 52, layout.bossBannerH || (floatingTopHud ? 54 : 52))
    : 0;
  const tutPortraitTopExtra = (layout.tutorialActive && isPortrait) ? Math.max(136, layout.tutMentorExtraH || 0) : 0;
  const topReserve = topBar + bossBannerH + tutPortraitTopExtra;
  const compactCards = usableH <= COMPACT_CARD_MAX_H;
  const cardTray = compactCards ? 200 : 220;
  // 60px #portrait-strip height + 16px orb-clearance lift in styles.css (.portrait-strip bottom: calc(var(--safe-b) + var(--tray-h) + 16px))
  const statusStrip = isPortrait ? 76 : 0;
  const sideGutters = isPortrait
    ? 0
    : (layout.tutorialActive ? Math.min(230, Math.floor(stageW * 0.21)) : Math.min(132, Math.floor(stageW * 0.12)));
  const boardGapH = 16;
  const boardGapV = isPortrait ? 20 : 16;

  const availW = Math.max(0, stageW - 2 * sideGutters - boardGapH);
  const trayTop = cssH - layout.safeB - cardTray - statusStrip;
  const playTop = layout.safeT + topReserve;
  const playBot = trayTop;
  const availH = Math.max(0, playBot - playTop - boardGapV);

  // Monotonic 28-iteration bisection solving largest boardSize satisfying vertical & top-ribbon corner clearance invariants
  const rightRibbonW = (stageW <= 1040 ? 194 : 214) + 44 + 5 + 8; // floor-pill + settings gear + gap + padding
  const maxW = Math.min(MAX_BOARD_SIZE, availW);
  let lo = 0;
  let hi = maxW;
  for (let i = 0; i < 28; i++) {
    const mid = 0.5 * (lo + hi);
    const th = solveAdaptiveThetaDeg(mid);
    const ex = boardPointExtents(mid, th);
    let fits;
    if (floatingTopHud) {
      // Landscape Combat: Row 9 stone/horn top >= 10pt (+6pt horn clearance in Boss rooms) below Boss Crest,
      // slab top >= 4pt below safeT, deeper bottom-bezel tuck (Row 1 stone bottom >= 4pt above trayTop),
      // and top-right architectural corner buttress clear of Floor/Turn ribbon!
      const bossHornPad = layout.hasBossBanner ? 16 : 10;
      const needRibbonY = (ex.slabHalfTop + mid * 0.022) > (stageW * 0.5 - rightRibbonW - 6);
      const minCy = Math.max(
        playTop + bossHornPad + ex.row9Top,
        layout.safeT + (needRibbonY ? 54 : 4) + ex.slabTop,
      );
      const maxCy = trayTop - 4 - ex.row1Bot;
      fits = maxCy >= minCy;
    } else {
      // Portrait & Tutorial: full carved slab + 3D cliff apron strictly inside availH!
      const sk = mid * 0.056 * (th / MAX_THETA_DEG);
      fits = ex.slabH + sk <= availH;
    }
    if (fits) lo = mid;
    else hi = mid;
  }
  const boardSize = Math.floor(lo);
  const pitch = boardSize / 9.6;

  const thetaDeg = solveAdaptiveThetaDeg(boardSize);
  const thetaRad = (thetaDeg * Math.PI) / 180;
  const d = PINHOLE_D_MULT * Math.max(1, boardSize);
  const st = Math.sin(thetaRad);
  const ct = Math.cos(thetaRad);
  const sMax = d / (d - 0.5 * boardSize * st);
  const sMin = d / (d + 0.5 * boardSize * st);
  const k = boardSize / sMax;

  const ex = boardPointExtents(boardSize, thetaDeg);
  const idealSkirt = boardSize * 0.056 * (thetaDeg / MAX_THETA_DEG);
  const centerX = stageLeft + stageW * 0.5;
  let centerY;
  let slabSkirtPx;

  if (floatingTopHud) {
    const bossHornPad = layout.hasBossBanner ? 16 : 10;
    const needRibbonY = (ex.slabHalfTop + boardSize * 0.022) > (stageW * 0.5 - rightRibbonW - 6);
    const minCy = Math.max(
      playTop + bossHornPad + ex.row9Top,
      layout.safeT + (needRibbonY ? 54 : 4) + ex.slabTop,
    );
    const maxCy = trayTop - 4 - ex.row1Bot;
    centerY = 0.5 * (minCy + maxCy);
    // Allow full sculpted 3D cliff apron beneath the bottom border (cards overlap only the non-playable bottom border/apron!)
    slabSkirtPx = Math.max(0, Math.min(idealSkirt, Math.max(0, cssH - layout.safeB - (centerY + ex.slabBot))));
  } else {
    slabSkirtPx = Math.max(0, Math.min(idealSkirt, Math.max(0, availH - ex.slabH)));
    const topExtent = ex.slabTop;
    const botExtent = ex.slabBot + slabSkirtPx;
    centerY = (playTop + playBot) * 0.5 + (topExtent - botExtent) * 0.5;
  }

  function projectBoard(bx, by) {
    const s = d / (d - by * boardSize * st);
    return {
      x: centerX + k * bx * s,
      y: centerY + k * by * ct * s,
      scale: s,
    };
  }

  function projectIntersection(r, c) {
    const bx = (c - 4) / 9.6;
    const by = (r - 4) / 9.6;
    return projectBoard(bx, by);
  }

  function screenToBoard(sx, sy) {
    if (boardSize <= 0) return null;
    const dx = sx - centerX;
    const dy = sy - centerY;
    const denom = k * ct + dy * (boardSize / d) * st;
    if (Math.abs(denom) < 1e-4) return null;
    const by = dy / denom;
    const s = d / (d - by * boardSize * st);
    const bx = dx / (k * s);
    return { bx, by };
  }

  function isPointOnBoard(sx, sy) {
    const b = screenToBoard(sx, sy);
    return Boolean(b && Math.abs(b.bx) <= 0.5 && Math.abs(b.by) <= 0.5);
  }

  function screenToIntersection(sx, sy) {
    const b = screenToBoard(sx, sy);
    if (!b || Math.abs(b.bx) > 0.5 || Math.abs(b.by) > 0.5) return null;
    const c = Math.round(b.bx * 9.6 + 4);
    const r = Math.round(b.by * 9.6 + 4);
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return null;
    return [r, c];
  }

  const safePlayLeft = stageLeft + sideGutters + 8;
  const safePlayRight = cssW - stageRight - sideGutters - 8;

  return {
    cssW, cssH, usableW, usableH, isPortrait, compactCards,
    stage,
    topBar, cardTray, statusStrip, sideGutters,
    boardSize, pitch, sMax, thetaDeg, thetaRad, dMult: PINHOLE_D_MULT, slabSkirtPx,
    centerX, centerY,
    playTop, playBot,
    safePlayLeft, safePlayRight,
    safePlayTop: playTop + 8,
    safePlayBot: playBot - 8,
    projectBoard,
    projectIntersection,
    screenToBoard,
    isPointOnBoard,
    screenToIntersection,
  };
}

export class GameRenderer {
  constructor(gpuCanvas, overlayCanvas) {
    this.gpuCanvas = gpuCanvas;
    this.overlayCanvas = overlayCanvas;
    this.assets = new BoardAssetLoader();
    this.canvas2d = new Canvas2DRenderer(overlayCanvas, this.assets);
    this.webgpu = null;
    this.usingWebGPU = false;
    this.geom = null;
    this._gpuDisplay = null;
    if (this.gpuCanvas) {
      this._setGpuDisplay('none');
    }
  }

  _setGpuDisplay(val) {
    if (this._gpuDisplay !== val) {
      this._gpuDisplay = val;
      this.gpuCanvas.style.display = val;
    }
  }

  async init() {
    this.assets.preloadAll();

    if (typeof navigator !== 'undefined' && navigator.gpu) {
      const wg = new WebGPURenderer(this.gpuCanvas, () => {
        this.usingWebGPU = false;
        this._setGpuDisplay('none');
      });
      const ok = await wg.init();
      if (ok) {
        this.webgpu = wg;
        this.webgpu.assets = this.assets;
        this.usingWebGPU = true;
        this._setGpuDisplay('block');
        this.assets.onLoad((biome, source) => {
          if (this.webgpu && this.usingWebGPU) {
            this.webgpu.setBoardTexture(biome, source);
          }
        });
        return 'webgpu';
      }
    }
    this.usingWebGPU = false;
    this._setGpuDisplay('none');
    return 'canvas2d';
  }

  resize(cssW, cssH, layout) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.geom = computeBoardGeometry(cssW, cssH, layout);
    const appEl = typeof document !== 'undefined' ? document.getElementById('app') : null;
    if (appEl && this.geom.stage) {
      appEl.style.setProperty('--stage-l', `${this.geom.stage.stageL}px`);
      appEl.style.setProperty('--stage-r', `${this.geom.stage.stageR}px`);
      appEl.style.setProperty('--stage-w', `${this.geom.stage.stageW}px`);
      appEl.classList.toggle('compact-cards', Boolean(this.geom.compactCards));
      appEl.classList.toggle('narrow-ipad', !this.geom.stage.isPortrait && this.geom.stage.stageW <= 1040);
    }
    this.canvas2d.resize(cssW, cssH, dpr);
    if (this.webgpu && this.usingWebGPU) {
      this.webgpu.resize(cssW, cssH, dpr);
    }
    return this.geom;
  }

  renderAmbientScreen(scene, biome, timeMs, bowlId = null) {
    this._setGpuDisplay('none');
    this.canvas2d.renderAmbientOnly(scene, biome, timeMs, bowlId);
  }

  render(state, particles, timeMs) {
    if (!this.geom) return;
    if (this.usingWebGPU && this.webgpu?.ready) {
      this._setGpuDisplay('block');
      const rendered = this.webgpu.render(state, this.geom, particles, timeMs);
      if (rendered) {
        this.canvas2d.renderWebGPUOverlay(state, this.geom, particles, timeMs);
        return;
      }
    }
    this._setGpuDisplay('none');
    this.canvas2d.render(state, this.geom, particles, timeMs);
  }
}
