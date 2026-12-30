/**
 * Stone Breaker — Main Application Controller.
 * Orchestrates WebGPU/Canvas2D rendering, iPad touch/Pencil/mouse input,
 * 4-lesson interactive tutorial, 3-Act dungeon run state machine, audio & persistence.
 */

import { ACT_THEMES, ARCHETYPE_INFO, BOWLS, BOWL_THEMES, CARDS, CHARMS, MYSTERY_EVENTS } from './engine/content.js';
import { BLACK, BOARD_CACHE_STATS, WHITE, findFallbackLiberty, keyOf, neighbors, parseKey } from './engine/goBoard.js';
import { CombatState } from './engine/combat.js';
import {
  createNewRun, createSubRng, findNode, generateRandomSeedCode, getEncounterById, hashSeed,
  loadMeta, loadSavedRun, normalizeSeedCode, pickTsumegoPuzzle, rollCardOffers,
  rollMerchantStock, rollMysteryEvent, rollPeddlerScroll, rollSeededRareCard,
  saveMeta, saveRunState,
} from './engine/runManager.js';
import { TutorialController } from './engine/tutorial.js';
import { BOWL_BACKDROP_URLS, SCREEN_BACKDROP_URLS } from './render/assetLoader.js';
import { GameRenderer } from './render/renderer.js';
import { ParticleSystem } from './render/particles.js';
import { SoundEngine } from './audio/soundEngine.js';
import { hideCombatChrome, renderCombatHUD, renderTopBar, syncBossBanner, syncInspectUI } from './ui/hud.js';
import { renderDungeonMap } from './ui/mapView.js';
import {
  renderBowlPicker, renderCardDraft, renderCardPickerModal, renderMeditationShrine,
  renderMerchant, renderMysteryEvent, renderRunEnd, renderSettingsModal, renderTitleScreen,
} from './ui/overlays.js';
import { renderTutorialGraduation, renderTutorialHUD } from './ui/tutorialUI.js';

const app = {
  screen: 'title', // title | tutorial | tutorial_graduation | bowl_picker | map | combat | draft | merchant | shrine | event | end
  returnScreenAfterTut: null,
  meta: loadMeta(),
  run: null,
  activeNodeId: null, // Transient node id while inside an unresolved combat/merchant/shrine/event
  combat: null,
  tutorial: null,
  merchantStock: null,
  activeEvent: null,
  activeDraft: null,
  activePicker: null, // null | { kind, title, subtitle, filterFn, onPick, onCancel }
  shrineMeditated: false,
  activeModal: null, // null | { type: 'settings' } | { type: 'deck', title, cards }
  selectedBowlId: 'kaya',
  selectedDifficulty: 'standard',
  selectedSeedCode: generateRandomSeedCode(),
  tsumegoTier: 'normal',
  inspectedPos: null, // [r, c] of tapped Black stone
  inspectTimer: null,
  runEndWon: false,

  renderer: null,
  rendererBackend: 'canvas2d',
  particles: new ParticleSystem(),
  sound: new SoundEngine(),

  // Interaction state
  hoverPos: null,
  pendingTouchPos: null, // Two-step tap confirm intersection [r, c]
  selectedCardUid: null,
  pushStep1Pos: null, // First selected stone for Push Stone / Phantom Swap
  dragCard: null,     // { cardInst, fromX, fromY, curX, curY }
  suppressClickUid: null,
  lastFrameMs: performance.now(),
  rafId: null,
  currentBackdropUrl: '',
  currentAmbientScene: 'title',

  // Performance caches & frame telemetry
  validTargetsCache: { key: '', value: null, hits: 0, misses: 0 },
  previewCache: { key: '', value: null, hits: 0, misses: 0 },
  tenukiCache: { key: '', value: new Set() },
  workTimes: new Float32Array(60),
  deltaTimes: new Float32Array(60),
  frameIdx: 0,
  frameCount: 0,
  pendingSwReload: false,
  swReloading: false,
  _renderState: {
    board: null,
    encounter: null,
    biome: 'moss',
    bowlId: null,
    intents: [],
    tenukiReadyIntentKeys: null,
    assistMode: true,
    hoverPos: null,
    preview: null,
    validTargets: null,
    selectedSourcePos: null,
    spotlights: [],
    dragArc: null,
    chainLightningActive: false,
  },
};

const _objIds = new WeakMap();
let _nextObjId = 1;
function getObjId(obj) {
  if (!obj || typeof obj !== 'object') return 0;
  let id = _objIds.get(obj);
  if (!id) {
    id = _nextObjId++;
    _objIds.set(obj, id);
  }
  return id;
}

function getActiveActBiome() {
  if (app.screen === 'tutorial') return 'moss';
  if (app.screen === 'combat' && app.combat) {
    return ACT_THEMES[app.combat.encounter?.act || app.run?.act || 1]?.biome || 'moss';
  }
  if (app.run) {
    const activeNode = getActiveNode();
    return ACT_THEMES[activeNode?.act || app.run.act || 1]?.biome || 'moss';
  }
  return 'moss';
}

function computeIsPortrait() {
  const ins = getSafeInsets();
  return (window.innerHeight - ins.safeT - ins.safeB) > (window.innerWidth - ins.safeL - ins.safeR);
}

function computeMusicIntensity() {
  const combat = getActiveCombat();
  if (app.screen === 'combat' && combat) {
    const tier = combat.encounter?.tier || 'normal';
    let val = tier === 'boss' ? 0.92 : (tier === 'elite' ? 0.72 : 0.46);
    const summary = combat.board?.getBoardVisualSummary?.();
    if (summary && (summary.blackAtariGroups?.length > 0 || summary.livingEyes?.length > 0)) val += 0.10;
    if ((combat.intents || []).some(it => !it.denied && it.kind === 'eye')) val += 0.12;
    if (combat.hearts <= 2) val += 0.10;
    return Math.min(1, val);
  }
  if (app.screen === 'tutorial') return 0.38;
  if (app.screen === 'merchant' || app.screen === 'shrine' || app.screen === 'event') return 0.22;
  if (app.screen === 'draft' || app.screen === 'tutorial_graduation') return 0.58;
  if (app.screen === 'end') return app.runEndWon ? 0.65 : 0.22;
  if (app.screen === 'map') return 0.40;
  return 0.35;
}

function syncScreenPresentation() {
  const isPortrait = computeIsPortrait();
  const floatingTopHud = (app.screen === 'combat') && !isPortrait;
  const appEl = document.getElementById('app');
  if (appEl) {
    appEl.classList.toggle('combat-landscape', floatingTopHud);
    appEl.classList.toggle('screen-merchant', app.screen === 'merchant');
    appEl.classList.toggle('modal-open', Boolean(app.activeModal));
  }
  if (app.renderer && !app.renderer.geom) {
    app.renderer.resize(window.innerWidth, window.innerHeight, {
      ...getSafeInsets(),
      hasBossBanner: false,
      tutorialActive: false,
      floatingTopHud,
    });
  }
  const biome = getActiveActBiome();
  const activeAct = (app.screen === 'combat' && app.combat?.encounter?.act)
    || getActiveNode()?.act
    || app.run?.act
    || 1;
  const activeBowlId = app.screen === 'bowl_picker'
    ? (app.selectedBowlId || 'kaya')
    : (app.screen === 'tutorial' ? 'kaya' : (app.run?.bowlId || null));
  const bowlTheme = activeBowlId ? BOWL_THEMES[activeBowlId] : null;
  let backdropUrl = SCREEN_BACKDROP_URLS.title;
  let backdropFilter = '';
  let atmosphereBg = '';
  let atmosphereOpacity = '0';
  let musicScene = 'title';
  let ambientScene = 'title';

  if (app.screen === 'title') {
    backdropUrl = SCREEN_BACKDROP_URLS.title;
    musicScene = 'title';
    ambientScene = 'title';
  } else if (app.screen === 'bowl_picker') {
    backdropUrl = BOWL_BACKDROP_URLS[activeBowlId] || SCREEN_BACKDROP_URLS.bowl_picker;
    backdropFilter = bowlTheme?.actFilters?.[1] || '';
    atmosphereBg = bowlTheme?.actTint?.[1] || '';
    atmosphereOpacity = atmosphereBg ? '0.85' : '0';
    musicScene = 'title';
    ambientScene = 'bowl_picker';
  } else if (app.screen === 'map') {
    backdropUrl = SCREEN_BACKDROP_URLS.map;
    atmosphereBg = bowlTheme?.actTint?.[activeAct] || '';
    atmosphereOpacity = atmosphereBg ? '0.45' : '0';
    musicScene = biome;
    ambientScene = 'map';
  } else if (app.screen === 'combat' || app.screen === 'draft' || app.screen === 'tutorial') {
    if (app.screen === 'tutorial') {
      backdropUrl = SCREEN_BACKDROP_URLS.moss;
    } else if (activeAct === 1 && activeBowlId && BOWL_BACKDROP_URLS[activeBowlId]) {
      backdropUrl = BOWL_BACKDROP_URLS[activeBowlId];
    } else {
      backdropUrl = SCREEN_BACKDROP_URLS[biome] || SCREEN_BACKDROP_URLS.moss;
    }
    if (app.screen !== 'tutorial' && bowlTheme) {
      backdropFilter = bowlTheme.actFilters?.[activeAct] || '';
      atmosphereBg = bowlTheme.actTint?.[activeAct] || '';
      atmosphereOpacity = atmosphereBg ? '0.92' : '0';
    }
    musicScene = biome;
    ambientScene = biome;
  } else if (app.screen === 'merchant') {
    backdropUrl = SCREEN_BACKDROP_URLS.merchant;
    musicScene = 'shrine';
    ambientScene = 'merchant';
  } else if (app.screen === 'shrine') {
    backdropUrl = SCREEN_BACKDROP_URLS.shrine;
    musicScene = 'shrine';
    ambientScene = 'shrine';
  } else if (app.screen === 'event') {
    backdropUrl = SCREEN_BACKDROP_URLS.event;
    musicScene = 'shrine';
    ambientScene = 'shrine';
  } else if (app.screen === 'tutorial_graduation') {
    backdropUrl = SCREEN_BACKDROP_URLS.victory;
    musicScene = 'victory';
    ambientScene = 'victory';
  } else if (app.screen === 'end') {
    backdropUrl = app.runEndWon ? SCREEN_BACKDROP_URLS.victory : SCREEN_BACKDROP_URLS.defeat;
    musicScene = app.runEndWon ? 'victory' : 'shrine';
    ambientScene = app.runEndWon ? 'victory' : 'defeat';
  }

  app.currentAmbientScene = ambientScene;

  const bgEl = document.getElementById('biome-backdrop');
  if (bgEl) {
    if (backdropUrl && backdropUrl !== app.currentBackdropUrl) {
      app.currentBackdropUrl = backdropUrl;
      bgEl.style.backgroundImage = `url("${backdropUrl}")`;
    }
    bgEl.style.filter = backdropFilter || '';
  }
  const atmoEl = document.getElementById('bowl-atmosphere');
  if (atmoEl) {
    atmoEl.style.background = atmosphereBg || 'none';
    atmoEl.style.opacity = atmosphereOpacity;
  }
  app.sound.setMusicScene(musicScene);
  app.sound.setMusicIntensity(computeMusicIntensity());
}

function showCharmPopover(cdef) {
  showPopover(
    `<span class="popover-charm-head"><img class="popover-charm-img" src="./assets/charms/${cdef.id}.webp" alt="" /><span>${cdef.name}</span></span>`,
    cdef.desc
  );
}

function getSafeInsets() {
  const cs = getComputedStyle(document.documentElement);
  const px = (v) => parseFloat(cs.getPropertyValue(v)) || 0;
  return {
    safeT: px('--safe-t'),
    safeB: px('--safe-b'),
    safeL: px('--safe-l'),
    safeR: px('--safe-r'),
  };
}

function getEffectiveAssistMode() {
  if (app.screen === 'tutorial') return true;
  if (app.run && BOWLS[app.run.bowlId]?.forceMaster) return false;
  return Boolean(app.meta.assistMode);
}

function shouldConfirmTap(pointerType) {
  if (app.meta.confirmTap === 'always') return true;
  if (app.meta.confirmTap === 'off') return false;
  return pointerType === 'touch';
}

function isInspectDomVisible() {
  const card = document.querySelector('#rail-buffs .inspect-card');
  const pBanner = document.getElementById('p-inspect-banner');
  return Boolean(card || (pBanner && !pBanner.classList.contains('hidden')));
}

function syncInspectSlotOnly() {
  if (app.screen === 'combat' && app.combat && app.renderer?.geom) {
    syncInspectUI({
      combat: app.combat,
      isPortrait: app.renderer.geom.isPortrait,
      pendingTouchPos: app.pendingTouchPos,
      inspectedInfo: getInspectedInfo(app.combat),
      onDismissInspect: () => dismissInspect(true),
    });
  } else {
    refreshUI();
  }
}

function dismissInspect(refresh = false) {
  if (app.inspectTimer) {
    clearTimeout(app.inspectTimer);
    app.inspectTimer = null;
  }
  const hadInspect = Boolean(app.inspectedPos) || isInspectDomVisible();
  app.inspectedPos = null;
  if (hadInspect && refresh) {
    // Targeted slot sync avoids tearing down #card-tray mid-gesture on iPadOS WebKit!
    syncInspectSlotOnly();
  }
  return hadInspect;
}

function inspectBlackStone(r, c) {
  if (app.inspectedPos && app.inspectedPos[0] === r && app.inspectedPos[1] === c) {
    dismissInspect(true);
    return;
  }
  if (app.inspectTimer) {
    clearTimeout(app.inspectTimer);
    app.inspectTimer = null;
  }
  // Clear stale board hover preview so inspect never washes out Tenuki shields or stamps a red X!
  app.hoverPos = null;
  app.inspectedPos = [r, c];
  app.inspectTimer = setTimeout(() => {
    app.inspectTimer = null;
    if (app.screen === 'combat' && app.inspectedPos && app.inspectedPos[0] === r && app.inspectedPos[1] === c) {
      app.inspectedPos = null;
      syncInspectSlotOnly();
    }
  }, 4000);
  syncInspectSlotOnly();
}

function getInspectedInfo(combat) {
  if (!combat || app.screen !== 'combat' || !app.inspectedPos) return null;
  const [r, c] = app.inspectedPos;
  if (combat.board.grid[r]?.[c] !== BLACK) {
    dismissInspect(false);
    return null;
  }
  const grp = combat.board.groupAt(r, c);
  if (!grp) {
    dismissInspect(false);
    return null;
  }
  const meta = combat.board.getMeta(r, c);
  const arch = meta.crown ? 'crown_core' : (meta.archetype || grp.archetype || 'crawler');
  const info = ARCHETYPE_INFO[arch] || ARCHETYPE_INFO.crawler;
  const stunnedTurns = Math.max(0, ...[...grp.stones].map(sk => combat.board.meta.get(sk)?.stunnedTurns || 0));
  return {
    r,
    c,
    archetype: arch,
    name: info.name,
    rule: info.rule,
    liberties: grp.liberties.size,
    eyes: combat.board.trueEyesOfGroup(grp).length,
    stunnedTurns,
  };
}

function getActiveCombat() {
  if (app.screen === 'tutorial' && app.tutorial) return app.tutorial.combat;
  if (app.screen === 'combat') return app.combat;
  return null;
}

function getOverlay() {
  return document.getElementById('overlay-layer');
}

function showOverlay(fullscreenCover = false) {
  const ov = getOverlay();
  ov.classList.remove('empty');
  ov.classList.toggle('fullscreen-cover', fullscreenCover);
  return ov;
}

function hideOverlay() {
  const ov = getOverlay();
  ov.classList.add('empty');
  ov.innerHTML = '';
}

function showPopover(title, body, buttons = [{ label: 'OK', cls: 'primary', onClick: hidePopover }]) {
  const pop = document.getElementById('popover-layer');
  pop.classList.remove('hidden');
  pop.innerHTML = `
    <div class="popover-box">
      <h3>${title}</h3>
      <p>${body}</p>
      <div class="cta-row" id="pop-btns"></div>
    </div>
  `;
  const row = pop.querySelector('#pop-btns');
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.className = `btn ${b.cls || ''}`;
    btn.textContent = b.label;
    btn.onclick = () => { hidePopover(); if (b.onClick) b.onClick(); };
    row.appendChild(btn);
  }
}

function hidePopover() {
  const pop = document.getElementById('popover-layer');
  pop.classList.add('hidden');
  pop.innerHTML = '';
}

function drainCombatEventsToVfx(combat) {
  if (!combat || !app.renderer?.geom) return;
  const geom = app.renderer.geom;
  for (const ev of combat.drainEvents()) {
    if (ev.type === 'place_white') {
      const p = geom.projectIntersection(ev.r, ev.c);
      app.particles.emitStonePlace(p.x, p.y, true, ev.r, ev.c);
      app.sound.playStoneClack(false);
    } else if (ev.type === 'enemy_move') {
      const p = geom.projectIntersection(ev.r, ev.c);
      app.particles.emitStonePlace(p.x, p.y, false, ev.r, ev.c);
      app.sound.playStoneClack(true);
    } else if (ev.type === 'capture') {
      const pts = ev.coords.map(([r, c]) => {
        const p = geom.projectIntersection(r, c);
        return [p.x, p.y];
      });
      app.particles.emitCapture(pts, ev.count);
      app.sound.playCapture(ev.count);
    } else if (ev.type === 'sente') {
      const p = geom.projectIntersection(ev.r, ev.c);
      app.particles.emitSente(p.x, p.y);
      app.sound.playSente();
    } else if (ev.type === 'bomb') {
      const p = geom.projectIntersection(ev.r, ev.c);
      const bpts = (ev.blasted || []).map(([r, c]) => {
        const bp = geom.projectIntersection(r, c);
        return [bp.x, bp.y];
      });
      const boardCoords = [[ev.r, ev.c], ...(ev.blasted || [])];
      app.particles.emitBomb(p.x, p.y, bpts, boardCoords);
      app.sound.playBomb();
    } else if (ev.type === 'chain_lightning') {
      const op = geom.projectIntersection(ev.origin[0], ev.origin[1]);
      const tpts = ev.targets.map(([r, c]) => {
        const tp = geom.projectIntersection(r, c);
        return [tp.x, tp.y];
      });
      app.particles.emitChainLightning([op.x, op.y], tpts);
      app.sound.playChainLightning(tpts.length);
    } else if (ev.type === 'two_eye_eruption') {
      app.particles.emitTwoEyeEruption(geom.centerX, geom.centerY, ev.damage);
      app.sound.playGong();
    } else if (ev.type === 'boss_phase2') {
      const p = geom.projectIntersection(ev.r, ev.c);
      app.particles.emitStonePlace(p.x, p.y, false, ev.r, ev.c);
      app.particles.emitBossPhase2(p.x, p.y);
      app.sound.playGong();
    } else if (ev.type === 'damage') {
      // Spawn toasts in clear upper-board toast lane (never covering center stones!)
      app.particles.addToast(geom.centerX, (geom.safePlayTop ?? 64) + 26, `−${ev.amount} ♥ · ${ev.reason}`, '#ff6b78');
      app.sound.playGong();
    } else if (ev.type === 'toast') {
      const ty = ev.banner ? geom.centerY : ((geom.safePlayTop ?? 64) + 24);
      app.particles.addToast(geom.centerX, ty, ev.text, ev.color || '#ffe285', ev.dur || 1150, Boolean(ev.banner));
    }
  }
}

function refreshUI() {
  if (app.screen === 'title' && app.pendingSwReload && !app.swReloading) {
    app.swReloading = true;
    location.reload();
    return;
  }
  syncScreenPresentation();
  const activeCombat = getActiveCombat();
  const hasBossBanner = Boolean(app.screen === 'combat' && activeCombat?.getBossStatus()?.alive);
  const tutorialActive = app.screen === 'tutorial';
  const safeInsets = getSafeInsets();
  document.getElementById('app').classList.toggle('tutorial-active', tutorialActive);

  const topBar = document.getElementById('top-bar');
  const tutHud = document.getElementById('tutorial-hud');

  if (tutorialActive) {
    topBar.classList.add('hidden');
    hideOverlay();
    renderTutorialHUD(app.tutorial, { onSkip: finishTutorialAndExit });
    let tutMentorExtraH = 0;
    const mentorCard = document.getElementById('tut-mentor-card');
    if (mentorCard) {
      const mRect = mentorCard.getBoundingClientRect();
      if (mRect.height > 0) {
        tutMentorExtraH = Math.max(136, Math.ceil(mRect.bottom - safeInsets.safeT - 56 + 14));
      }
    }
    const geom = app.renderer.resize(window.innerWidth, window.innerHeight, {
      ...safeInsets,
      hasBossBanner: false,
      tutorialActive: true,
      tutMentorExtraH,
    });
    const fakeRun = { bowlId: 'kaya', hearts: 5, maxHearts: 5, gold: 0, charms: [], currentFloor: 1, act: 1 };
    renderCombatHUD({
      run: fakeRun,
      combat: app.tutorial.combat,
      geom,
      assistMode: true,
      selectedCardUid: app.selectedCardUid,
      pendingTouchPos: app.pendingTouchPos,
      tutorialStep: app.tutorial.step,
      rendererBackend: app.rendererBackend,
      handlers: buildCombatHandlers(),
    });
    return;
  }

  const isPortrait = computeIsPortrait();
  const floatingTopHud = (app.screen === 'combat') && !isPortrait;
  let bossBannerH = 0;
  if (hasBossBanner) {
    syncBossBanner(activeCombat);
    const bb = document.getElementById('boss-banner');
    if (bb) {
      const bRect = bb.getBoundingClientRect();
      if (bRect.height > 0) {
        bossBannerH = floatingTopHud
          ? Math.max(54, Math.ceil(bRect.bottom - safeInsets.safeT))
          : Math.max(52, Math.ceil(bRect.bottom - safeInsets.safeT - 56));
      }
    }
  } else {
    document.getElementById('boss-banner')?.classList.add('hidden');
  }

  const geom = app.renderer.resize(window.innerWidth, window.innerHeight, {
    ...safeInsets,
    hasBossBanner,
    bossBannerH,
    tutorialActive: false,
    floatingTopHud,
  });

  if (app.screen === 'tutorial_graduation') {
    topBar.classList.add('hidden');
    tutHud.classList.add('hidden');
    hideCombatChrome();
    renderTutorialGraduation(showOverlay(true), {
      inRun: Boolean(app.returnScreenAfterTut && app.run),
      onBeginRun: finishTutorialAndExit,
      onReplay: () => startTutorial(app.returnScreenAfterTut),
    });
    return;
  }

  if (app.screen === 'title') {
    topBar.classList.add('hidden');
    tutHud.classList.add('hidden');
    hideCombatChrome();
    renderTitleScreen(showOverlay(true), {
      meta: app.meta,
      savedRun: loadSavedRun(),
      onTutorial: () => startTutorial(null),
      onContinue: () => {
        const saved = loadSavedRun();
        if (!saved) return;
        app.run = saved;
        app.activeNodeId = null;
        app.activePicker = null;
        app.shrineMeditated = false;
        if (saved.pendingDraft) {
          app.activeDraft = saved.pendingDraft;
          openDraftScreen();
        } else {
          app.activeDraft = null;
          openMap();
        }
      },
      onNewRun: () => openBowlPicker('kaya'),
    });
    return;
  }

  if (app.screen === 'bowl_picker') {
    topBar.classList.add('hidden');
    tutHud.classList.add('hidden');
    hideCombatChrome();
    renderBowlPicker(showOverlay(true), {
      selectedBowlId: app.selectedBowlId || 'kaya',
      difficulty: app.selectedDifficulty || 'standard',
      meta: app.meta,
      seedCode: app.selectedSeedCode,
      onSelect: (id) => { app.selectedBowlId = id; syncScreenPresentation(); },
      onDifficultyChange: (d) => { app.selectedDifficulty = d; },
      onSeedChange: (code) => { app.selectedSeedCode = code; },
      onSeedReroll: () => {
        app.selectedSeedCode = generateRandomSeedCode();
        return app.selectedSeedCode;
      },
      onStart: (bowlId, difficulty = 'standard', seedCode = '') => {
        app.selectedBowlId = bowlId;
        app.selectedDifficulty = difficulty;
        const normSeed = normalizeSeedCode(seedCode) || generateRandomSeedCode();
        app.selectedSeedCode = normSeed;
        app.run = createNewRun(bowlId, normSeed, difficulty);
        app.activeNodeId = null;
        app.activeDraft = null;
        app.tsumegoTier = 'normal';
        app.meta.runsPlayed++;
        saveMeta(app.meta);
        saveRunState(app.run);
        openMap();
      },
      onBack: () => { app.screen = 'title'; refreshUI(); },
    });
    return;
  }

  // All run screens display Top Bar
  tutHud.classList.add('hidden');
  if (app.run) {
    renderTopBar(app.run, app.screen === 'combat' ? app.combat : null, {
      onCharmTap: showCharmPopover,
      onSettings: openSettings,
      activeNode: getActiveNode(),
      isPortrait,
    });
  }

  if (app.screen === 'map') {
    hideCombatChrome();
    renderDungeonMap(showOverlay(false), app.run, {
      onSelectNode: enterMapNode,
      onViewDeck: () => openDeckViewer('Full Run Deck', app.run.deck),
    });
  } else if (app.screen === 'combat') {
    hideOverlay();
    renderCombatHUD({
      run: app.run,
      combat: app.combat,
      geom,
      assistMode: getEffectiveAssistMode(),
      selectedCardUid: app.selectedCardUid,
      pendingTouchPos: app.pendingTouchPos,
      tutorialStep: null,
      rendererBackend: app.rendererBackend,
      inspectedInfo: getInspectedInfo(app.combat),
      handlers: buildCombatHandlers(),
    });
  } else if (app.activePicker) {
    hideCombatChrome();
    renderActivePicker();
  } else if (app.screen === 'merchant') {
    openMerchantScreen();
  } else if (app.screen === 'shrine') {
    openMeditationShrine();
  } else if (app.screen === 'event') {
    openMysteryEventScreen();
  } else if (app.screen === 'draft' && app.activeDraft) {
    openDraftScreen();
  } else if (app.screen === 'end' && app.run) {
    hideCombatChrome();
    renderRunEnd(showOverlay(false), {
      won: app.runEndWon,
      run: app.run,
      onNewRun: () => openBowlPicker('kaya'),
      onTitle: () => { app.screen = 'title'; refreshUI(); },
    });
  }

  if (app.activeModal) {
    renderActiveModal();
  }
}

function startTutorial(returnToScreen = null) {
  dismissInspect(false);
  app.activeModal = null;
  app.returnScreenAfterTut = returnToScreen;
  app.tutorial = new TutorialController();
  app.selectedCardUid = null;
  app.pendingTouchPos = null;
  app.hoverPos = null;
  app.screen = 'tutorial';
  refreshUI();
}

function finishTutorialAndExit() {
  app.activeModal = null;
  app.meta.tutorialDone = true;
  saveMeta(app.meta);
  app.tutorial = null;
  app.selectedCardUid = null;
  app.pendingTouchPos = null;
  app.hoverPos = null;
  if (app.returnScreenAfterTut && app.run) {
    app.screen = app.returnScreenAfterTut;
    app.returnScreenAfterTut = null;
    if (app.screen === 'combat' && app.combat && app.combat.status !== 'playing') {
      handleCombatFinished();
      return;
    }
    refreshUI();
  } else {
    openBowlPicker('kaya');
  }
}

function getActiveNode() {
  return (app.run && app.activeNodeId) ? findNode(app.run, app.activeNodeId) : null;
}

function commitActiveNode() {
  if (!app.run || !app.activeNodeId) return;
  const node = findNode(app.run, app.activeNodeId);
  if (node) {
    if (!node.visited) {
      node.visited = true;
      app.run.stats.floorsCleared = Math.max(app.run.stats.floorsCleared || 0, node.floor);
    }
    app.run.currentNodeId = node.id;
    app.run.currentFloor = node.floor;
    app.run.act = node.act;
  }
  app.activeNodeId = null;
  app.activePicker = null;
  app.shrineMeditated = false;
}

function openBowlPicker(defaultBowl = 'kaya') {
  dismissInspect(false);
  app.activeModal = null;
  app.activePicker = null;
  app.shrineMeditated = false;
  app.activeNodeId = null;
  app.activeDraft = null;
  app.selectedBowlId = BOWLS[defaultBowl] ? defaultBowl : 'kaya';
  app.selectedSeedCode = generateRandomSeedCode();
  app.screen = 'bowl_picker';
  refreshUI();
}

function openMap() {
  dismissInspect(false);
  app.activeModal = null;
  app.activePicker = null;
  app.activeEvent = null;
  app.tsumegoTier = 'normal';
  app.shrineMeditated = false;
  app.activeNodeId = null;
  app.screen = 'map';
  app.combat = null;
  app.selectedCardUid = null;
  app.pendingTouchPos = null;
  app.pushStep1Pos = null;
  app.hoverPos = null;
  saveRunState(app.run);
  if (app.pendingSwReload && !app.swReloading) {
    app.swReloading = true;
    location.reload();
    return;
  }
  refreshUI();
}

function enterMapNode(nodeId) {
  dismissInspect(false);
  app.activeModal = null;
  app.activePicker = null;
  app.tsumegoTier = 'normal';
  app.shrineMeditated = false;
  const node = findNode(app.run, nodeId);
  if (!node) return;
  app.activeNodeId = node.id;

  if (node.type === 'combat' || node.type === 'elite' || node.type === 'boss') {
    const enc = getEncounterById(node.encounterId);
    app.combat = new CombatState(enc, app.run, {
      symmetry: node.symmetry || 0,
      rngSeed: hashSeed(app.run.seed, node.id, 'combat'),
    });
    app.screen = 'combat';
    app.selectedCardUid = null;
    app.pendingTouchPos = null;
    app.pushStep1Pos = null;
    app.hoverPos = null;
    refreshUI();
    if (node.type === 'boss') app.sound.playStinger('boss_intro');
  } else if (node.type === 'merchant') {
    if (!app.run.merchantRerollCounts) app.run.merchantRerollCounts = {};
    const rerollCount = app.run.merchantRerollCounts[node.id] || 0;
    app.merchantStock = rollMerchantStock(app.run, node.id, rerollCount);
    openMerchantScreen();
  } else if (node.type === 'shrine') {
    openMeditationShrine();
  } else if (node.type === 'event') {
    app.activeEvent = rollMysteryEvent(app.run, node.id);
    openMysteryEventScreen();
  }
}

function handleCombatFinished() {
  const c = app.combat;
  if (!c || app.screen !== 'combat' || c.status === 'playing') return;
  dismissInspect(false);
  app.combat = null;
  app.activeModal = null;
  app.activePicker = null;
  app.shrineMeditated = false;
  app.selectedCardUid = null;
  app.pendingTouchPos = null;
  app.pushStep1Pos = null;
  app.hoverPos = null;
  app.run.hearts = c.hearts;
  app.run.gold += c.goldEarned;
  app.run.stats.totalTurns += c.turn;
  app.run.stats.totalCaptures += c.capturesTotal;
  app.run.stats.totalSente += c.senteDenialsTotal;
  app.run.stats.bestSingleCapture = Math.max(app.run.stats.bestSingleCapture, c.bestSingleCapture);
  app.meta.bestMultiCapture = Math.max(app.meta.bestMultiCapture, c.bestSingleCapture);

  if (c.status === 'defeat') {
    const activeNode = getActiveNode();
    if (activeNode) {
      app.run.currentFloor = activeNode.floor;
      app.run.act = activeNode.act;
    }
    app.activeNodeId = null;
    app.activeDraft = null;
    saveMeta(app.meta);
    saveRunState(null);
    app.runEndWon = false;
    app.screen = 'end';
    refreshUI();
    return;
  }

  // Victory! Capture nodeId BEFORE commitActiveNode clears app.activeNodeId!
  const completedNodeId = app.activeNodeId || `f${Math.max(1, app.run.currentFloor)}`;
  commitActiveNode();
  const tier = c.encounter.tier;
  const goldReward = tier === 'boss' ? 90 : (tier === 'elite' ? 72 : 38);
  app.run.gold += goldReward;

  let bonusCharm = null;
  if ((tier === 'elite' || tier === 'boss') && app.run.availableCharms.length) {
    bonusCharm = app.run.availableCharms.pop();
    app.run.charms.push(bonusCharm);
  }
  if (tier === 'boss') {
    app.run.hearts = Math.min(app.run.maxHearts, app.run.hearts + 2);
  }

  // Floor 12 Final Boss victory -> Full Run Win + 16-Medal Bowl Progression!
  if (app.run.currentFloor >= 12) {
    app.activeDraft = null;
    app.run.pendingDraft = null;
    app.meta.runsWon++;
    if (!app.meta.bowlMedals || typeof app.meta.bowlMedals !== 'object') app.meta.bowlMedals = {};
    const prevM = app.meta.bowlMedals[app.run.bowlId] || { standard: false, dan: false, bestTurns: null };
    const isDan = app.run.difficulty === 'dan';
    app.meta.bowlMedals[app.run.bowlId] = {
      standard: Boolean(prevM.standard || !isDan),
      dan: Boolean(prevM.dan || isDan),
      bestTurns: prevM.bestTurns == null
        ? app.run.stats.totalTurns
        : Math.min(prevM.bestTurns, app.run.stats.totalTurns),
    };
    saveMeta(app.meta);
    saveRunState(null);
    app.runEndWon = true;
    app.screen = 'end';
    refreshUI();
    app.sound.playStinger('victory');
    return;
  }

  const draft = {
    title: tier === 'boss' ? `${c.encounter.name.toUpperCase()} SHATTERED!` : 'VICTORY · DRAFT A MAGIC CARD',
    subtitle: `Earned +${goldReward}g${tier === 'boss' ? ' · Healed +2 ♥!' : ''}`,
    offers: rollCardOffers(app.run, { tier, contextKey: completedNodeId }),
    bonusCharm,
    goldReward,
  };
  app.run.pendingDraft = draft;
  app.activeDraft = draft;
  saveMeta(app.meta);
  saveRunState(app.run);
  openDraftScreen();
}

function openDraftScreen() {
  if (!app.activeDraft) { openMap(); return; }
  app.screen = 'draft';
  syncScreenPresentation();
  hideCombatChrome();
  renderTopBar(app.run, null, {
    onCharmTap: showCharmPopover,
    onSettings: openSettings,
    activeNode: getActiveNode(),
  });
  renderCardDraft(showOverlay(false), {
    title: app.activeDraft.title,
    subtitle: app.activeDraft.subtitle,
    offers: app.activeDraft.offers,
    bonusCharm: app.activeDraft.bonusCharm,
    goldReward: app.activeDraft.goldReward,
    onPick: (cardInst) => {
      app.run.deck.push({ cardId: cardInst.cardId, upgraded: cardInst.upgraded });
      app.activeDraft = null;
      app.run.pendingDraft = null;
      openMap();
    },
    onSkip: () => {
      app.run.gold += 25;
      app.activeDraft = null;
      app.run.pendingDraft = null;
      openMap();
    },
  });
}

function openMerchantScreen() {
  app.screen = 'merchant';
  syncScreenPresentation();
  hideCombatChrome();
  renderTopBar(app.run, null, {
    onCharmTap: showCharmPopover,
    onSettings: openSettings,
    activeNode: getActiveNode(),
  });
  renderMerchant(showOverlay(false), {
    run: app.run,
    stock: app.merchantStock,
    onBuyCard: (idx) => {
      const item = app.merchantStock.cards[idx];
      if (!item || item.sold || app.run.gold < item.price) return;
      app.run.gold -= item.price;
      item.sold = true;
      app.run.deck.push({ cardId: item.cardId, upgraded: false });
      app.sound.playStoneClack(false);
      openMerchantScreen();
    },
    onBuyCharm: (idx) => {
      const item = app.merchantStock.charms[idx];
      if (!item || item.sold || app.run.gold < item.price) return;
      app.run.gold -= item.price;
      item.sold = true;
      app.run.charms.push(item.charmId);
      app.run.availableCharms = app.run.availableCharms.filter(id => id !== item.charmId);
      app.sound.playSente();
      openMerchantScreen();
    },
    onPurge: () => {
      if (app.merchantStock.purgedThisVisit || app.run.gold < app.merchantStock.purgeCost || app.run.deck.length <= 3) return;
      app.activePicker = {
        kind: 'merchant_purge',
        title: 'PURGE A CARD',
        subtitle: `Choose 1 card to remove permanently (${app.merchantStock.purgeCost}g)`,
        onPick: (deckIdx) => {
          if (app.merchantStock.purgedThisVisit || app.run.gold < app.merchantStock.purgeCost || app.run.deck.length <= 3) {
            app.activePicker = null;
            refreshUI();
            return;
          }
          app.run.gold -= app.merchantStock.purgeCost;
          app.run.deck.splice(deckIdx, 1);
          app.run.purgeCount++;
          app.merchantStock.purgedThisVisit = true;
          app.activePicker = null;
          refreshUI();
        },
        onCancel: () => {
          app.activePicker = null;
          refreshUI();
        },
      };
      refreshUI();
    },
    onReroll: () => {
      if (app.run.gold < app.merchantStock.rerollCost) return;
      app.run.gold -= app.merchantStock.rerollCost;
      const purgedThisVisit = app.merchantStock.purgedThisVisit;
      const mNodeId = app.activeNodeId || `merchant_f${app.run.currentFloor}`;
      if (!app.run.merchantRerollCounts) app.run.merchantRerollCounts = {};
      app.run.merchantRerollCounts[mNodeId] = (app.run.merchantRerollCounts[mNodeId] || 0) + 1;
      app.merchantStock = rollMerchantStock(app.run, mNodeId, app.run.merchantRerollCounts[mNodeId]);
      app.merchantStock.purgedThisVisit = purgedThisVisit;
      openMerchantScreen();
    },
    onLeave: () => {
      commitActiveNode();
      openMap();
    },
  });
}

function openMeditationShrine() {
  app.screen = 'shrine';
  syncScreenPresentation();
  hideCombatChrome();
  const activeNode = getActiveNode();
  const shrineAct = activeNode?.act || app.run.act;
  renderTopBar(app.run, null, {
    onCharmTap: showCharmPopover,
    onSettings: openSettings,
    activeNode,
  });
  const hasLotus = app.run.charms.includes('lotus_incense');
  const openRefinePicker = (afterMeditate = false) => {
    app.activePicker = {
      kind: afterMeditate ? 'shrine_lotus_refine' : 'shrine_refine',
      title: 'REFINE TECHNIQUE',
      subtitle: 'Choose a Magic Card to upgrade to its (+) version:',
      filterFn: (c) => !c.upgraded,
      showUpgradePreview: true,
      onPick: (idx) => {
        if (app.run.deck[idx]) app.run.deck[idx].upgraded = true;
        app.sound.playSente();
        app.activePicker = null;
        commitActiveNode();
        openMap();
      },
      onCancel: () => {
        app.activePicker = null;
        if (afterMeditate) {
          commitActiveNode();
          openMap();
        } else {
          refreshUI();
        }
      },
    };
    refreshUI();
  };
  renderMeditationShrine(showOverlay(false), {
    run: app.run,
    activeAct: shrineAct,
    onMeditate: () => {
      if (app.shrineMeditated) return;
      app.shrineMeditated = true;
      app.run.hearts = Math.min(app.run.maxHearts, app.run.hearts + 2);
      app.sound.playSente();
      if (hasLotus && app.run.deck.some(c => !c.upgraded)) openRefinePicker(true);
      else { commitActiveNode(); openMap(); }
    },
    onRefine: () => openRefinePicker(false),
    onClearMind: () => {
      app.activePicker = {
        kind: 'shrine_clear',
        title: 'CLEAR MIND',
        subtitle: 'Choose 1 card to remove permanently from your deck:',
        onPick: (idx) => {
          app.run.deck.splice(idx, 1);
          app.run.shrinePurgeUsedAct[shrineAct] = true;
          app.activePicker = null;
          commitActiveNode();
          openMap();
        },
        onCancel: () => {
          app.activePicker = null;
          refreshUI();
        },
      };
      refreshUI();
    },
    onLeave: () => {
      commitActiveNode();
      openMap();
    },
  });
}

function openMysteryEventScreen() {
  if (!app.activeEvent) { openMap(); return; }
  app.screen = 'event';
  syncScreenPresentation();
  hideCombatChrome();
  const activeNode = getActiveNode();
  const nodeId = app.activeNodeId || `ev_f${app.run.currentFloor}`;
  const eventAct = activeNode?.act || app.run.act || 1;
  renderTopBar(app.run, null, {
    onCharmTap: showCharmPopover,
    onSettings: openSettings,
    activeNode,
  });

  const tsumegoPuzzle = app.activeEvent.id === 'tsumego_slab'
    ? pickTsumegoPuzzle(app.run, nodeId, app.tsumegoTier, eventAct)
    : null;
  const canStepUp = Boolean(app.activeEvent.id === 'tsumego_slab' && eventAct < 3 && app.tsumegoTier === 'normal');
  const peddlerScroll = app.activeEvent.id === 'relic_peddler'
    ? rollPeddlerScroll(app.run, nodeId).cardId
    : null;

  let resolved = false;
  renderMysteryEvent(showOverlay(false), {
    event: app.activeEvent,
    run: app.run,
    tsumegoPuzzle,
    tsumegoTier: app.tsumegoTier,
    canStepUp,
    peddlerScroll,
    onStepUp: () => {
      if (resolved || app.tsumegoTier === 'hard') return;
      app.tsumegoTier = 'hard';
      app.sound.playSente();
      openMysteryEventScreen();
    },
    onResolve: (res) => {
      if (resolved || !app.activeEvent) return;
      if (res.action === 'tsumego') {
        resolved = true;
        if (!Array.isArray(app.run.seenTsumegoIds)) app.run.seenTsumegoIds = [];
        if (res.puzzle?.id && !app.run.seenTsumegoIds.includes(res.puzzle.id)) {
          app.run.seenTsumegoIds.push(res.puzzle.id);
        }
        const awardsCharm = res.tier === 'hard' || (res.puzzle?.act ?? eventAct) >= 3;
        if (res.correct) {
          const rCard = rollSeededRareCard(app.run, nodeId, 'tsumego_reward', false);
          app.run.deck.push(rCard);
          let cMsg = '';
          if (awardsCharm && app.run.availableCharms.length) {
            const cid = app.run.availableCharms.pop();
            app.run.charms.push(cid);
            cMsg = ` + <span class="inline-charm-badge"><img class="inline-charm-img" src="./assets/charms/${cid}.webp" alt="${CHARMS[cid].name}" draggable="false" /> ${CHARMS[cid].name}</span>!`;
          }
          app.activeEvent = null;
          app.tsumegoTier = 'normal';
          commitActiveNode();
          app.sound.playCapture(3);
          openMap();
          showPopover('TSUMEGO SOLVED!', `You claimed ${CARDS[rCard.cardId].name}${cMsg}`, [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
        } else {
          app.run.hearts = Math.max(1, app.run.hearts - 1);
          app.activeEvent = null;
          app.tsumegoTier = 'normal';
          commitActiveNode();
          app.sound.playGong();
          openMap();
          showPopover('ALMOST!', 'Black escaped with Two Eyes (−1 Heart, non-lethal).', [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
        }
      } else if (res.action === 'cracked_goke_trade') {
        const unup = app.run.deck.filter(c => !c.upgraded);
        if (app.run.maxHearts <= 2 || !unup.length) return;
        resolved = true;
        app.run.maxHearts = Math.max(1, app.run.maxHearts - 1);
        app.run.hearts = Math.min(app.run.hearts, app.run.maxHearts);
        const gokeRng = createSubRng(app.run.seed, 'cracked_goke', nodeId);
        for (let i = 0; i < 2 && unup.length; i++) {
          const j = Math.floor(gokeRng() * unup.length);
          unup.splice(j, 1)[0].upgraded = true;
        }
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playSente();
        openMap();
      } else if (res.action === 'cracked_goke_mend') {
        if (app.run.gold < 40 || app.run.maxHearts >= 7) return;
        resolved = true;
        app.run.gold -= 40;
        app.run.maxHearts += 1;
        app.run.hearts = Math.min(app.run.maxHearts, app.run.hearts + 1);
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playSente();
        openMap();
        showPopover('KINTSUGI MEND', 'Gold lacquer restored the bowl — <strong>+1 Max Heart</strong>!', [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
      } else if (res.action === 'cracked_goke_salvage') {
        resolved = true;
        app.run.gold += 20;
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playCardHover();
        openMap();
      } else if (res.action === 'forge_blood') {
        if (app.run.hearts <= 1) return;
        resolved = true;
        app.run.hearts = Math.max(1, app.run.hearts - 1);
        const rCard = rollSeededRareCard(app.run, nodeId, 'forge_blood', true);
        app.run.deck.push(rCard);
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playCapture(2);
        openMap();
        showPopover('OBSIDIAN FORGE', `Blood tempered into <strong>${CARDS[rCard.cardId].name}+</strong>!`, [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
      } else if (res.action === 'forge_upgrade') {
        if (app.run.gold < 60 || !app.run.deck.some(c => !c.upgraded)) return;
        app.activePicker = {
          kind: 'event_forge_upgrade',
          title: 'OBSIDIAN FORGE · TEMPER',
          subtitle: 'Pay 60g to upgrade 1 Magic Card to its (+) version:',
          filterFn: (c) => !c.upgraded,
          showUpgradePreview: true,
          onPick: (idx) => {
            if (resolved || app.run.gold < 60 || !app.run.deck[idx] || app.run.deck[idx].upgraded) return;
            resolved = true;
            app.run.gold -= 60;
            app.run.deck[idx].upgraded = true;
            app.activePicker = null;
            app.activeEvent = null;
            commitActiveNode();
            app.sound.playSente();
            openMap();
          },
          onCancel: () => {
            app.activePicker = null;
            refreshUI();
          },
        };
        refreshUI();
      } else if (res.action === 'forge_salvage') {
        resolved = true;
        app.run.gold += 20;
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playStoneClack(false);
        openMap();
      } else if (res.action === 'peddler_charm') {
        if (app.run.gold < 45) return;
        resolved = true;
        app.run.gold -= 45;
        let msg = '';
        if (app.run.availableCharms.length) {
          const cid = app.run.availableCharms.pop();
          app.run.charms.push(cid);
          msg = `You bought <span class="inline-charm-badge"><img class="inline-charm-img" src="./assets/charms/${cid}.webp" alt="${CHARMS[cid].name}" draggable="false" /> ${CHARMS[cid].name}</span>!`;
        } else {
          const rCard = rollSeededRareCard(app.run, nodeId, 'peddler_fallback', true);
          app.run.deck.push(rCard);
          msg = `All 16 Charms owned — received <strong>${CARDS[rCard.cardId].name}+</strong>!`;
        }
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playSente();
        openMap();
        showPopover('RELIC PEDDLER', msg, [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
      } else if (res.action === 'peddler_scroll') {
        resolved = true;
        const cid = res.cardId || peddlerScroll || 'forked_atari';
        app.run.deck.push({ cardId: cid, upgraded: true });
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playSente();
        openMap();
        showPopover('RELIC PEDDLER', `Claimed <strong>${CARDS[cid].name}+</strong>!`, [{ label: 'CONTINUE', cls: 'primary', onClick: hidePopover }]);
      } else if (res.action === 'peddler_rest') {
        resolved = true;
        if (app.run.hearts < app.run.maxHearts) {
          app.run.hearts = Math.min(app.run.maxHearts, app.run.hearts + 2);
        } else {
          app.run.gold += 20;
        }
        app.activeEvent = null;
        commitActiveNode();
        app.sound.playStoneClack(false);
        openMap();
      } else if (res.action === 'duplicate') {
        app.activePicker = {
          kind: 'event_duplicate',
          title: 'DUPLICATE A CARD',
          subtitle: 'Choose any card to clone into your deck:',
          onPick: (idx) => {
            if (resolved) return;
            resolved = true;
            app.run.deck.push({ ...app.run.deck[idx] });
            app.activePicker = null;
            app.activeEvent = null;
            commitActiveNode();
            openMap();
          },
          onCancel: () => {
            app.activePicker = null;
            refreshUI();
          },
        };
        refreshUI();
      } else if (res.action === 'transform') {
        app.activePicker = {
          kind: 'event_transform',
          title: 'TRANSFORM INTO RARE',
          subtitle: 'Choose a card to transform into a Rare technique:',
          onPick: (idx) => {
            if (resolved) return;
            resolved = true;
            const rCard = rollSeededRareCard(app.run, nodeId, `transform_${idx}`, false);
            app.run.deck[idx] = rCard;
            app.activePicker = null;
            app.activeEvent = null;
            commitActiveNode();
            openMap();
          },
          onCancel: () => {
            app.activePicker = null;
            refreshUI();
          },
        };
        refreshUI();
      } else {
        resolved = true;
        app.activeEvent = null;
        app.tsumegoTier = 'normal';
        commitActiveNode();
        openMap();
      }
    },
  });
}

function renderActivePicker() {
  const picker = app.activePicker;
  if (!picker || !app.run) return;
  renderCardPickerModal(showOverlay(false), {
    title: picker.title,
    subtitle: picker.subtitle,
    deck: app.run.deck,
    filterFn: picker.filterFn,
    showUpgradePreview: Boolean(picker.showUpgradePreview),
    onPick: picker.onPick,
    onCancel: picker.onCancel,
  });
}

function renderActiveModal() {
  const modal = app.activeModal;
  document.getElementById('app')?.classList.toggle('modal-open', Boolean(modal));
  if (!modal) return;
  if (modal.type === 'deck') {
    renderCardPickerModal(showOverlay(false), {
      title: `${modal.title} (${modal.cards.length})`,
      subtitle: 'Tap Cancel or any card to return.',
      deck: modal.cards,
      onPick: () => { app.activeModal = null; refreshUI(); },
      onCancel: () => { app.activeModal = null; refreshUI(); },
    });
  } else if (modal.type === 'settings') {
    const forceMaster = Boolean(app.run && BOWLS[app.run.bowlId]?.forceMaster);
    renderSettingsModal(showOverlay(false), {
      meta: app.meta,
      inRun: Boolean(app.run),
      forceMaster,
      rendererBackend: app.rendererBackend,
      onUpdateMeta: () => {
        saveMeta(app.meta);
        app.sound.setMuted(app.meta.muted, true);
        app.sound.setMusicEnabled(app.meta.musicEnabled !== false, true);
        refreshUI();
      },
      onReplayTutorial: () => {
        const returnScreen = app.screen;
        app.activeModal = null;
        startTutorial(returnScreen);
      },
      onAbandonRun: () => {
        dismissInspect(false);
        app.activeModal = null;
        app.activePicker = null;
        app.shrineMeditated = false;
        app.activeNodeId = null;
        app.activeDraft = null;
        app.run = null;
        app.combat = null;
        saveRunState(null);
        app.screen = 'title';
        refreshUI();
      },
      onClose: () => { app.activeModal = null; refreshUI(); },
    });
  }
}

function openDeckViewer(title, cards) {
  dismissInspect(true);
  app.activeModal = { type: 'deck', title, cards };
  renderActiveModal();
}

function openSettings() {
  dismissInspect(true);
  app.activeModal = { type: 'settings' };
  renderActiveModal();
}

function buildCombatHandlers() {
  return {
    onDismissInspect: () => dismissInspect(true),
    onToggleAssist: () => {
      if (app.screen === 'tutorial') return;
      if (app.run && BOWLS[app.run.bowlId]?.forceMaster) return;
      app.meta.assistMode = !app.meta.assistMode;
      saveMeta(app.meta);
      refreshUI();
    },
    onShowPile: (title, pile) => openDeckViewer(title, pile),
    onUndo: () => {
      dismissInspect(false);
      const c = getActiveCombat();
      if (c && c.status === 'playing' && c.performUndo()) {
        drainCombatEventsToVfx(c);
        app.pendingTouchPos = null;
        app.selectedCardUid = null;
        app.pushStep1Pos = null;
        app.hoverPos = null;
        refreshUI();
      }
    },
    onConfirmMove: () => {
      if (app.pendingTouchPos) {
        const [r, c] = app.pendingTouchPos;
        app.pendingTouchPos = null;
        commitBoardIntersection(r, c);
      }
    },
    onCancelMove: () => {
      app.pendingTouchPos = null;
      app.selectedCardUid = null;
      app.pushStep1Pos = null;
      app.hoverPos = null;
      refreshUI();
    },
    onEndTurn: () => {
      const c = getActiveCombat();
      if (!c || c.status !== 'playing' || app.screen === 'tutorial') return;
      // docs/07 §3 Guardrail: confirm if Free Stone unused & legal move exists
      if (c.freeStones > 0 && c.hasAnyLegalFreeStoneMove()) {
        showPopover(
          'Free Stone Unused',
          'You still have your 1 Free White Stone available this turn. End turn anyway?',
          [
            { label: 'CANCEL', cls: '', onClick: () => {} },
            { label: 'END TURN', cls: 'primary', onClick: executeEndTurn },
          ]
        );
      } else {
        executeEndTurn();
      }
    },
    onCardHover: () => {
      if (!app.pendingTouchPos && !app.dragCard) app.hoverPos = null;
      app.sound.playCardHover();
    },
    onCardClick: (ci) => handleCardTap(ci),
    onCardPointerDown: (ev, ci, el) => startCardDrag(ev, ci, el),
  };
}

function executeEndTurn() {
  const c = app.combat;
  if (!c || c.status !== 'playing') return;
  dismissInspect(false);
  app.selectedCardUid = null;
  app.pendingTouchPos = null;
  app.pushStep1Pos = null;
  app.hoverPos = null;
  c.endTurn();
  drainCombatEventsToVfx(c);
  if (c.status !== 'playing') {
    setTimeout(handleCombatFinished, 520);
  }
  refreshUI();
}

function handleCardTap(ci) {
  if (app.suppressClickUid && app.suppressClickUid === ci.uid) {
    app.suppressClickUid = null;
    return;
  }
  const hadInspect = dismissInspect(false);
  const combat = getActiveCombat();
  if (!combat || combat.status !== 'playing') {
    if (hadInspect) refreshUI();
    return;
  }
  const def = CARDS[ci.cardId];

  // Tutorial step-gating!
  if (app.screen === 'tutorial') {
    const res = app.tutorial.tryPlayCard(ci.uid);
    if (res.nudged) {
      app.sound.playNudge();
      refreshUI();
      return;
    }
    if (res.ok) {
      drainCombatEventsToVfx(combat);
      app.sound.playSente();
      if (res.advance) app.tutorial.advanceStep();
      refreshUI();
    }
    return;
  }

  if (combat.getCardEffectiveCost(ci) > combat.energy) {
    app.sound.playNudge();
    if (hadInspect) refreshUI();
    return;
  }

  if (def.target === 'instant') {
    const res = combat.playCard(ci.uid);
    if (res.ok) {
      drainCombatEventsToVfx(combat);
      app.sound.playCardPlay();
      app.sound.playSente();
      app.selectedCardUid = null;
      app.pendingTouchPos = null;
      app.pushStep1Pos = null;
      app.hoverPos = null;
      if (combat.status !== 'playing') setTimeout(handleCombatFinished, 520);
      refreshUI();
    } else if (hadInspect) {
      refreshUI();
    }
  } else {
    // Select targeted card (tap again to deselect)
    app.selectedCardUid = app.selectedCardUid === ci.uid ? null : ci.uid;
    app.sound.playCardHover();
    app.pushStep1Pos = null;
    app.pendingTouchPos = null;
    app.hoverPos = null;
    refreshUI();
  }
}

function startCardDrag(ev, ci, el) {
  app.suppressClickUid = null;
  const combat = getActiveCombat();
  if (!combat || combat.status !== 'playing' || ev.button > 0 || combat.getCardEffectiveCost(ci) > combat.energy) {
    return;
  }
  const rect = el.getBoundingClientRect();
  app.dragCard = {
    cardInst: ci,
    pointerId: ev.pointerId,
    inScrollTray: Boolean(el.closest('.card-tray.tray-scroll')),
    startX: ev.clientX,
    startY: ev.clientY,
    fromX: rect.left + rect.width / 2,
    fromY: rect.top + 14,
    curX: ev.clientX,
    curY: ev.clientY - 48, // +48pt vertical lift so finger never covers intersection (docs/07 §3)!
    moved: false,
  };
}

function commitBoardIntersection(r, c) {
  const combat = getActiveCombat();
  if (!combat || combat.status !== 'playing') return;
  const hadInspect = dismissInspect(false);
  app.hoverPos = null;

  // Tutorial mode
  if (app.screen === 'tutorial') {
    const res = app.tutorial.tryPlace(r, c);
    drainCombatEventsToVfx(combat);
    if (res.nudged) {
      app.sound.playNudge();
      refreshUI();
      return;
    }
    if (res.ok) {
      refreshUI();
      const tutRef = app.tutorial;
      const delay = res.celebrate ? 1350 : 750;
      setTimeout(() => {
        if (app.screen !== 'tutorial' || app.tutorial !== tutRef || !app.tutorial) return;
        const finished = app.tutorial.advanceStep();
        if (finished) {
          app.meta.tutorialDone = true;
          saveMeta(app.meta);
          app.screen = 'tutorial_graduation';
        }
        refreshUI();
      }, delay);
    }
    return;
  }

  // Targeted Magic Card execution
  if (app.selectedCardUid) {
    const ci = combat.hand.find(x => x.uid === app.selectedCardUid);
    if (ci) {
      const def = CARDS[ci.cardId];
      if (def.target === 'push_two_step' || def.target === 'swap_two_step') {
        if (!app.pushStep1Pos) {
          const valid = combat.getValidCardTargets(ci) || [];
          if (valid.some(([vr, vc]) => vr === r && vc === c)) {
            app.pushStep1Pos = [r, c];
            app.particles.addToast(app.renderer.geom.centerX, app.renderer.geom.safePlayTop + 26, 'Now tap adjacent destination!', '#ffe278');
            refreshUI();
          } else {
            app.sound.playNudge();
          }
          return;
        } else {
          const res = combat.playCard(ci.uid, app.pushStep1Pos, [r, c]);
          app.pushStep1Pos = null;
          app.selectedCardUid = null;
          if (res.ok) {
            drainCombatEventsToVfx(combat);
            app.sound.playCardPlay();
            app.sound.playStoneClack(false);
            if (combat.status !== 'playing') setTimeout(handleCombatFinished, 520);
          } else {
            app.sound.playNudge();
          }
          refreshUI();
          return;
        }
      } else {
        const res = combat.playCard(ci.uid, [r, c]);
        if (res.ok) {
          app.selectedCardUid = null;
          app.sound.playCardPlay();
          drainCombatEventsToVfx(combat);
          if (combat.status !== 'playing') setTimeout(handleCombatFinished, 520);
        } else {
          app.sound.playNudge();
        }
        refreshUI();
        return;
      }
    }
  }

  // Standard Free White Stone placement
  const res = combat.playFreeStone(r, c);
  if (res.ok) {
    drainCombatEventsToVfx(combat);
    if (combat.status !== 'playing') setTimeout(handleCombatFinished, 520);
    refreshUI();
  } else {
    app.sound.playNudge();
    if (res.reason === 'no_free_stone' && app.renderer?.geom) {
      const hasInfuse = combat.infuseBomb || combat.infuseAnchorTurns > 0 || combat.infuseSurge > 0;
      const msg = hasInfuse
        ? 'NO FREE STONE LEFT · PLAY A STONE CARD OR DOUBLE MOVE!'
        : 'NO FREE STONE LEFT THIS TURN!';
      app.particles.addToast(app.renderer.geom.centerX, (app.renderer.geom.safePlayTop ?? 64) + 26, msg, '#ffbe70', 1900);
    } else if (res.reason === 'suicide' && app.renderer?.geom) {
      app.particles.addToast(app.renderer.geom.centerX, (app.renderer.geom.safePlayTop ?? 64) + 26, 'ILLEGAL SUICIDE · USE BOMB STONE FOR THROW-INS!', '#ff8490', 1700);
    } else if (res.reason === 'ko' && app.renderer?.geom) {
      app.particles.addToast(app.renderer.geom.centerX, (app.renderer.geom.safePlayTop ?? 64) + 26, 'KO RULE · PLAY ELSEWHERE OR USE KO BREAKER!', '#ff8490', 1700);
    }
    if (hadInspect) refreshUI();
  }
}

// Pointer event wiring on canvas + global drag handling
function bindEvents() {
  const stage = document.getElementById('stage');

  stage.addEventListener('pointermove', (ev) => {
    const combat = getActiveCombat();
    if (!combat || !app.renderer?.geom) return;
    if (ev.pointerType === 'touch' && !app.dragCard) return;
    const hit = app.renderer.geom.screenToIntersection(ev.clientX, ev.clientY);
    app.hoverPos = hit;
  });

  stage.addEventListener('pointerleave', () => {
    if (!app.pendingTouchPos && !app.dragCard) {
      app.hoverPos = null;
    }
  });

  stage.addEventListener('pointerdown', (ev) => {
    const combat = getActiveCombat();
    if (!combat || combat.status !== 'playing' || !app.renderer?.geom || app.dragCard) return;
    const hit = app.renderer.geom.screenToIntersection(ev.clientX, ev.clientY);
    if (!hit) {
      if (app.inspectedPos || app.pendingTouchPos || app.selectedCardUid) {
        dismissInspect(false);
        app.pendingTouchPos = null;
        app.selectedCardUid = null;
        app.pushStep1Pos = null;
        app.hoverPos = null;
        refreshUI();
      }
      return;
    }
    const [r, c] = hit;
    // Single-Tap Black Stone Inspect (only when no card is selected and no pending touch confirm!)
    if (
      app.screen === 'combat' &&
      !app.selectedCardUid &&
      !app.pendingTouchPos &&
      combat.board.grid[r][c] === BLACK
    ) {
      inspectBlackStone(r, c);
      return;
    }
    if (app.inspectedPos) dismissInspect(false);
    // Tutorial always resolves immediately (spotlight placement or forgiving soft-block nudge).
    // When 0 Free Stones remain and no card is selected, resolve immediately so the warning toast fires on tap 1.
    if (shouldConfirmTap(ev.pointerType) && app.screen !== 'tutorial' && (app.selectedCardUid || combat.freeStones > 0)) {
      if (app.pendingTouchPos && app.pendingTouchPos[0] === r && app.pendingTouchPos[1] === c) {
        app.pendingTouchPos = null;
        commitBoardIntersection(r, c);
      } else {
        app.pendingTouchPos = [r, c];
        app.hoverPos = [r, c];
        refreshUI();
      }
    } else {
      app.pendingTouchPos = null;
      commitBoardIntersection(r, c);
    }
  });

  window.addEventListener('pointermove', (ev) => {
    if (!app.dragCard || ev.pointerId !== app.dragCard.pointerId) return;
    const d = app.dragCard;
    const dx = ev.clientX - d.startX;
    const dy = ev.clientY - d.startY;
    if (!d.moved) {
      if (d.inScrollTray) {
        if (Math.abs(dx) > 10 && Math.abs(dx) >= Math.abs(dy)) {
          // Horizontal tray swipe pans the scrollable hand instead of starting a board drag.
          app.suppressClickUid = d.cardInst.uid;
          app.dragCard = null;
          app.hoverPos = null;
          return;
        }
        if (-dy > 10 && -dy > Math.abs(dx)) {
          d.moved = true;
          dismissInspect(true);
        } else {
          return;
        }
      } else if (Math.hypot(dx, dy) > 10) {
        d.moved = true;
        dismissInspect(true);
      } else {
        return;
      }
    }
    d.curX = ev.clientX;
    d.curY = ev.clientY - 48; // +48pt lift!
    if (app.renderer?.geom) {
      app.hoverPos = app.renderer.geom.screenToIntersection(d.curX, d.curY);
    }
  });

  window.addEventListener('pointerup', (ev) => {
    if (!app.dragCard || ev.pointerId !== app.dragCard.pointerId) return;
    const d = app.dragCard;
    app.dragCard = null;
    if (!d.moved) return; // Handled by click!

    app.suppressClickUid = d.cardInst.uid;
    setTimeout(() => {
      if (app.suppressClickUid === d.cardInst.uid) app.suppressClickUid = null;
    }, 0);

    const geom = app.renderer.geom;
    const trayTop = window.innerHeight - getSafeInsets().safeB - geom.cardTray;
    // Cancel-on-Drop-in-Tray evaluated on the +48pt lifted aiming point (docs/07 §3!)
    if (d.curY >= trayTop) {
      app.hoverPos = null;
      refreshUI();
      return;
    }

    const def = CARDS[d.cardInst.cardId];
    app.hoverPos = null;
    if (def.target === 'instant') {
      // Non-targeted instant cards require the +48pt lifted aiming point to land on the projected board!
      if (geom.isPointOnBoard(d.curX, d.curY)) {
        app.suppressClickUid = null;
        handleCardTap(d.cardInst);
      } else {
        refreshUI();
      }
    } else {
      const hit = geom.screenToIntersection(d.curX, d.curY);
      if (hit) {
        app.selectedCardUid = d.cardInst.uid;
        commitBoardIntersection(hit[0], hit[1]);
      } else {
        refreshUI();
      }
    }
  });

  window.addEventListener('pointercancel', (ev) => {
    if (!app.dragCard || ev.pointerId !== app.dragCard.pointerId) return;
    app.dragCard = null;
    app.hoverPos = null;
    refreshUI();
  });

  window.addEventListener('blur', () => {
    if (!app.dragCard) return;
    app.dragCard = null;
    app.hoverPos = null;
    refreshUI();
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      dismissInspect(false);
      app.activeModal = null;
      app.pendingTouchPos = null;
      app.selectedCardUid = null;
      app.pushStep1Pos = null;
      app.dragCard = null;
      app.hoverPos = null;
      hidePopover();
      refreshUI();
    }
  });

  window.addEventListener('resize', () => refreshUI());
}

const NON_STONE_ACTION_LABELS = {
  push_two_step: 'SELECT STONE',
  swap_two_step: 'SELECT WHITE',
  black_group: 'FREEZE 2T',
  net_target: 'SNARE',
  empty_any: 'VOID SPARK',
  black_eye: 'SHATTER EYE',
  white_stone: 'CRUMBLE',
};

function buildCardPreview(combat, hr, hc, activeCard, step1Pos) {
  const def = activeCard ? CARDS[activeCard.cardId] : null;
  // Hovering an occupied Black stone with no targeting card selected is a valid Inspect target, not an illegal move!
  if (!activeCard && combat.board.grid[hr]?.[hc] === BLACK) return null;

  // Two-step Step-2 destination preview (Push Stone / Phantom Swap)
  if (def && step1Pos && (def.target === 'push_two_step' || def.target === 'swap_two_step')) {
    if (!combat.isValidCardSecondTarget(activeCard, step1Pos, [hr, hc])) {
      return { legal: false, reason: 'invalid_target', r: hr, c: hc, isStonePlacement: false };
    }
    const sim = combat.board.clone();
    const [r1, c1] = step1Pos;
    if (def.target === 'push_two_step') {
      const col = sim.grid[r1][c1];
      const m = sim.removeStone(r1, c1);
      sim.setStone(hr, hc, col, m);
    } else {
      const mw = sim.removeStone(r1, c1);
      const mb = sim.removeStone(hr, hc);
      sim.setStone(r1, c1, BLACK, mb);
      sim.setStone(hr, hc, WHITE, mw);
    }
    const sw = sim.sweepZeroLibertyGroups();
    const captureCoords = [...sw.black.map(x => [x.r, x.c]), ...sw.bombBlasted];
    const chainCoords = (combat.chainLightningActive && captureCoords.length > 0)
      ? sim.chainLightningTargets().flatMap(bg => [...bg.stones].map(parseKey))
      : [];
    return {
      legal: true,
      reason: 'ok',
      r: hr,
      c: hc,
      isStonePlacement: false,
      actionLabel: def.target === 'push_two_step' ? 'PUSH HERE' : 'SWAP',
      sourcePos: step1Pos,
      isBomb: false,
      senteHit: false,
      captureCoords,
      bombBlasted: [],
      chainCoords,
      ownLibs: 0,
      selfAtari: false,
      newAtariGroups: 0,
    };
  }

  const base = combat.previewPlacement(hr, hc, activeCard);
  if (!base || !base.legal || !def || def.target === 'instant') {
    return base;
  }

  if (Object.prototype.hasOwnProperty.call(NON_STONE_ACTION_LABELS, def.target)) {
    return {
      ...base,
      isStonePlacement: false,
      actionLabel: NON_STONE_ACTION_LABELS[def.target],
    };
  }

  // Tiger's Bite has two modes: stun adjacent Black group (non-stone) vs place a White stone
  if (def.target === 'tigers_jaw' && combat._findTigersJawBlackGroup?.(hr, hc)) {
    return {
      ...base,
      isStonePlacement: false,
      actionLabel: 'STUN + DRAW 2',
    };
  }

  return { ...base, isStonePlacement: true };
}

function buildRenderState() {
  const combat = getActiveCombat();
  if (!combat) {
    return null;
  }
  const act = combat.encounter.act || 1;
  const biome = ACT_THEMES[act]?.biome || 'moss';
  const assistMode = getEffectiveAssistMode();
  const activeCard = app.selectedCardUid
    ? combat.hand.find(c => c.uid === app.selectedCardUid)
    : (app.dragCard?.moved ? app.dragCard.cardInst : null);

  const activeDef = activeCard ? CARDS[activeCard.cardId] : null;
  const isStep2 = Boolean(
    app.pushStep1Pos && activeDef &&
    (activeDef.target === 'push_two_step' || activeDef.target === 'swap_two_step')
  );
  const step1Pos = isStep2 ? app.pushStep1Pos : null;

  const board = combat.board;
  const koKey = board.koPoint ? `${board.koPoint[0]},${board.koPoint[1]},${board.koColor}` : '';
  const step1Key = step1Pos ? `${step1Pos[0]},${step1Pos[1]}` : '';
  const activeBuffSig = `${combat.freeStones}:${combat.infuseBomb ? 1 : 0}:${combat.infuseAnchorTurns || 0}:${combat.chainLightningActive ? 1 : 0}:${combat.koBreakerActive ? 1 : 0}`;
  const cardKey = activeCard ? `${activeCard.uid}:${activeCard.upgraded ? 1 : 0}` : '';
  const baseKey = `${getObjId(combat)}|${getObjId(board)}|${board.version}|${koKey}|${cardKey}|${step1Key}|${activeBuffSig}`;

  // Split-key cache #1: validTargets (no hoverKey or intentsDeniedMask -> 100% hit across hover sweeps!)
  let validTargets = null;
  if (activeCard && activeDef.target !== 'instant') {
    if (app.validTargetsCache.key === baseKey) {
      app.validTargetsCache.hits++;
      validTargets = app.validTargetsCache.value;
    } else {
      app.validTargetsCache.misses++;
      if (step1Pos) {
        validTargets = neighbors(step1Pos[0], step1Pos[1]).filter(([nr, nc]) =>
          combat.isValidCardSecondTarget(activeCard, step1Pos, [nr, nc])
        );
      } else {
        validTargets = combat.getValidCardTargets(activeCard);
      }
      app.validTargetsCache.key = baseKey;
      app.validTargetsCache.value = validTargets;
    }
  }

  let deniedMask = '';
  for (let i = 0; i < combat.intents.length; i++) {
    deniedMask += combat.intents[i].denied ? '1' : '0';
  }

  // Split-key cache #2: hoverPreview (includes turn, intents identity + denied mask, and hoverPos)
  // Never show a fake legal ghost-stone preview when FREE STONE: 0 and no targeting card is selected!
  let preview = null;
  const canPreviewStone = Boolean(activeCard) || combat.freeStones > 0 || app.screen === 'tutorial';
  if (app.hoverPos && canPreviewStone) {
    const hoverKey = `${app.hoverPos[0]},${app.hoverPos[1]}`;
    const prevKey = `${baseKey}|${combat.turn}|${getObjId(combat.intents)}|${deniedMask}|${hoverKey}`;
    if (app.previewCache.key === prevKey) {
      app.previewCache.hits++;
      preview = app.previewCache.value;
    } else {
      app.previewCache.misses++;
      preview = buildCardPreview(combat, app.hoverPos[0], app.hoverPos[1], activeCard, step1Pos);
      app.previewCache.key = prevKey;
      app.previewCache.value = preview;
    }
  }

  // Split-key cache #3: Zero-GC Exact Tenuki-Ready Intent Keys (0 false positives!)
  const tenukiKey = `${getObjId(combat)}|${combat.status}|${getObjId(board)}|${board.version}|${koKey}|${combat.turn}|${getObjId(combat.intents)}|${deniedMask}|${getObjId(combat.prevSenteStunnedStones)}|${combat.prevSenteStunnedStones?.size || 0}|${combat.senteStunnedGroupId ?? 'n'}|${combat.koBreakerActive ? 1 : 0}|${combat.thunderClapSparks.size}|${combat.pureTenuki ? 1 : 0}|${combat.firstAtariStunUsed ? 1 : 0}|${assistMode ? 1 : 0}`;
  let tenukiReadyIntentKeys = app.tenukiCache.value;
  if (app.tenukiCache.key !== tenukiKey) {
    const nextSet = new Set();
    if (assistMode && combat.status === 'playing') {
      const fogGlassReady = Boolean(combat.bowl?.firstAtariStun && !combat.firstAtariStunUsed);
      const preAtariSigs = fogGlassReady ? combat.snapshotAtariGroups() : null;
      for (const it of combat.intents) {
        if (it.denied || it.kind === 'split' || it.kind === 'guard') continue;
        const srcs = it.sourceStones?.length ? it.sourceStones : [it.sourceStone];
        const liveStones = srcs.filter(([sr, sc]) => board.grid[sr]?.[sc] === BLACK);
        if (!liveStones.length) continue;
        let grpNow = null;
        for (const [sr, sc] of liveStones) {
          const g = board.groupAt(sr, sc);
          if (g && ![...g.stones].some(sk => (board.meta.get(sk)?.stunnedTurns || 0) > 0)) {
            grpNow = g;
            break;
          }
        }
        if (!grpNow) continue;
        const wasStunnedPrev = Boolean(
          !combat.pureTenuki &&
          combat.prevSenteStunnedStones?.size > 0 &&
          [...grpNow.stones].some(sk => combat.prevSenteStunnedStones.has(sk))
        );
        const wouldAdapt = combat.pureTenuki || wasStunnedPrev || (combat.senteStunnedGroupId !== null && it.groupId !== combat.senteStunnedGroupId);
        if (!wouldAdapt) continue;

        const sim = board.clone();
        // 1. Place White FIRST while thunderClapSparks are still active (matches real combat player phase!)
        const simRes = sim.placeStone(it.row, it.col, WHITE, null, { allowKo: combat.koBreakerActive });
        if (!simRes.ok) continue;
        // Check Fog-Glass Bowl 1st-Atari stun if blocking this intent puts a Black group newly into Atari!
        let stunnedByFogGlass = false;
        if (fogGlassReady) {
          const newlyAtari = sim.getGroups(BLACK).filter(g => g.liberties.size === 1 && !preAtariSigs.has([...g.stones].sort().join('|')));
          if (newlyAtari.length > 0 && liveStones.some(([sr, sc]) => newlyAtari[0].stones.has(keyOf(sr, sc)))) {
            stunnedByFogGlass = true;
          }
        }
        if (stunnedByFogGlass) continue;
        // 2. THEN clear Thunder Clap sparks & White's Ko (matches exact endTurn() -> resolveEnemyIntents() order!)
        if (combat.thunderClapSparks.size > 0) sim.clearVoidSparks(combat.thunderClapSparks);
        sim.clearKo(WHITE);
        let grpAfter = null;
        for (const [sr, sc] of liveStones) {
          if (sim.grid[sr][sc] !== BLACK) continue;
          const ga = sim.groupAt(sr, sc);
          if (ga && ![...ga.stones].some(sk => (sim.meta.get(sk)?.stunnedTurns || 0) > 0)) {
            grpAfter = ga;
            break;
          }
        }
        if (grpAfter && findFallbackLiberty(sim, grpAfter) !== null) {
          nextSet.add(keyOf(it.row, it.col));
        }
      }
    }
    app.tenukiCache.key = tenukiKey;
    app.tenukiCache.value = nextSet;
    tenukiReadyIntentKeys = nextSet;
  }

  const spotlights = app.screen === 'tutorial' && app.tutorial?.step ? app.tutorial.step.spotlights : [];
  const dragArc = app.dragCard?.moved
    ? { fromX: app.dragCard.fromX, fromY: app.dragCard.fromY, toX: app.dragCard.curX, toY: app.dragCard.curY }
    : null;

  const rs = app._renderState;
  rs.board = board;
  rs.encounter = combat.encounter || null;
  rs.biome = biome;
  rs.bowlId = app.screen === 'tutorial' ? 'kaya' : (app.run?.bowlId || null);
  rs.intents = combat.intents;
  rs.tenukiReadyIntentKeys = tenukiReadyIntentKeys;
  rs.assistMode = assistMode;
  rs.hoverPos = app.hoverPos;
  rs.preview = preview;
  rs.validTargets = validTargets;
  rs.selectedSourcePos = step1Pos;
  rs.spotlights = spotlights;
  rs.dragArc = dragArc;
  rs.chainLightningActive = combat.chainLightningActive;
  return rs;
}

function getPerfSnapshot() {
  const n = Math.min(app.frameCount, app.workTimes.length);
  if (n === 0) {
    return {
      fps: 0,
      avgFrameMs: 0,
      p95FrameMs: 0,
      boardCacheHits: BOARD_CACHE_STATS.hits,
      boardCacheMisses: BOARD_CACHE_STATS.misses,
      previewCacheHits: app.previewCache.hits,
      previewCacheMisses: app.previewCache.misses,
      validTargetsCacheHits: app.validTargetsCache.hits,
      validTargetsCacheMisses: app.validTargetsCache.misses,
      backend: app.rendererBackend,
    };
  }
  let workSum = 0;
  let deltaSum = 0;
  const sorted = [];
  for (let i = 0; i < n; i++) {
    workSum += app.workTimes[i];
    deltaSum += app.deltaTimes[i];
    sorted.push(app.workTimes[i]);
  }
  sorted.sort((a, b) => a - b);
  const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))];
  const avgDelta = deltaSum / n;
  return {
    fps: avgDelta > 0 ? +(1000 / avgDelta).toFixed(1) : 60,
    avgFrameMs: +(workSum / n).toFixed(3),
    p95FrameMs: +p95.toFixed(3),
    boardCacheHits: BOARD_CACHE_STATS.hits,
    boardCacheMisses: BOARD_CACHE_STATS.misses,
    previewCacheHits: app.previewCache.hits,
    previewCacheMisses: app.previewCache.misses,
    validTargetsCacheHits: app.validTargetsCache.hits,
    validTargetsCacheMisses: app.validTargetsCache.misses,
    backend: app.rendererBackend,
  };
}

function scheduleNextFrame() {
  if (document.hidden || app.rafId !== null) return;
  app.rafId = requestAnimationFrame(frameLoop);
}

function frameLoop(now) {
  app.rafId = null;
  const rawDt = now - app.lastFrameMs;
  const dt = Math.min(50, Math.max(0, rawDt));
  app.lastFrameMs = now;

  const workStart = performance.now();
  app.particles.update(dt);

  const rs = buildRenderState();
  if (rs && app.renderer) {
    app.renderer.render(rs, app.particles, now);
  } else if (app.renderer) {
    const ambientBowlId = app.screen === 'bowl_picker' ? (app.selectedBowlId || 'kaya') : (app.run?.bowlId || null);
    app.renderer.renderAmbientScreen(app.currentAmbientScene, getActiveActBiome(), now, ambientBowlId);
  }

  const workMs = performance.now() - workStart;
  app.workTimes[app.frameIdx] = workMs;
  app.deltaTimes[app.frameIdx] = rawDt > 0 && rawDt < 200 ? rawDt : 16.67;
  app.frameIdx = (app.frameIdx + 1) % app.workTimes.length;
  app.frameCount++;

  scheduleNextFrame();
}

async function boot() {
  // Register SW & controllerchange listener BEFORE any await so an update finishing during font/WebGPU init is never missed!
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (app.swReloading) return;
      if (app.screen === 'title') {
        app.swReloading = true;
        location.reload();
      } else {
        // Defer reload until the player returns to Map or Title so an active battle is never interrupted
        app.pendingSwReload = true;
      }
    });
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => { reg.update().catch(() => {}); })
      .catch(() => {});
  }

  app.sound.setMuted(app.meta.muted);
  app.sound.setMusicEnabled(app.meta.musicEnabled !== false);
  if (typeof document !== 'undefined' && document.fonts?.load) {
    await Promise.allSettled([
      document.fonts.load('700 16px "Cinzel"'),
      document.fonts.load('800 32px "Cinzel"'),
      document.fonts.load('600 15px "Lora"'),
      document.fonts.load('700 14px "Lora"'),
    ]);
  }
  const gpuCanvas = document.getElementById('gpu-canvas');
  const overlayCanvas = document.getElementById('overlay-canvas');
  app.renderer = new GameRenderer(gpuCanvas, overlayCanvas);
  app.rendererBackend = await app.renderer.init();

  bindEvents();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (app.rafId !== null) {
        cancelAnimationFrame(app.rafId);
        app.rafId = null;
      }
    } else {
      app.lastFrameMs = performance.now();
      scheduleNextFrame();
    }
  });

  // Bind test bridge before optional ?scene= query routing
  window.__STONE_BREAKER__ = {
    get state() {
      return {
        screen: app.screen,
        ambientScene: app.currentAmbientScene,
        activeAmbientPreset: app.renderer?.canvas2d?.lastAmbientPreset || null,
        backend: app.rendererBackend,
        geom: app.renderer?.geom,
        run: app.run,
        activeNodeId: app.activeNodeId,
        combat: getActiveCombat(),
        particles: app.particles,
        sound: app.sound,
        tutorialStep: app.tutorial?.step?.id || null,
        assistMode: getEffectiveAssistMode(),
        hoverPos: app.hoverPos,
        inspectedPos: app.inspectedPos,
        tsumegoTier: app.tsumegoTier,
        pendingTouchPos: app.pendingTouchPos,
        selectedCardUid: app.selectedCardUid,
        pushStep1Pos: app.pushStep1Pos,
        activePicker: app.activePicker?.kind || null,
        activeModal: app.activeModal,
      };
    },
    get perf() {
      return getPerfSnapshot();
    },
    getRenderState: buildRenderState,
    inspectBlackStone,
    dismissInspect,
    startTutorial,
    openBowlPicker,
    startRunWithBowl(bowlId, seed = 42, difficulty = 'standard') {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.tsumegoTier = 'normal';
      app.shrineMeditated = false;
      app.selectedDifficulty = difficulty;
      app.run = createNewRun(bowlId, seed, difficulty);
      app.activeNodeId = null;
      app.activeDraft = null;
      openMap();
    },
    enterNode: enterMapNode,
    openMerchantDemo() {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.shrineMeditated = false;
      if (!app.run) app.run = createNewRun('kaya', 42);
      app.run.act = 2;
      app.run.currentFloor = 6;
      app.run.gold = 240;
      app.merchantStock = rollMerchantStock(app.run, 'demo_merchant', 0);
      openMerchantScreen();
    },
    openTsumegoDemo(act = 1) {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.tsumegoTier = 'normal';
      app.shrineMeditated = false;
      if (!app.run) app.run = createNewRun('kaya', 42);
      app.run.act = act;
      app.run.currentFloor = act === 3 ? 9 : (act === 2 ? 6 : 3);
      app.run.gold = 145;
      app.activeEvent = MYSTERY_EVENTS[0];
      openMysteryEventScreen();
    },
    openEventDemo(eventId) {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.tsumegoTier = 'normal';
      app.shrineMeditated = false;
      if (!app.run) app.run = createNewRun('kaya', 42);
      app.run.act = 2;
      app.run.currentFloor = 6;
      app.run.gold = 145;
      app.activeEvent = MYSTERY_EVENTS.find(e => e.id === eventId) || MYSTERY_EVENTS[0];
      openMysteryEventScreen();
    },
    openShrineDemo() {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.shrineMeditated = false;
      if (!app.run) app.run = createNewRun('kaya', 42);
      app.run.hearts = 3;
      openMeditationShrine();
    },
    openBossDemo() {
      dismissInspect(false);
      app.activeModal = null;
      app.activePicker = null;
      app.shrineMeditated = false;
      app.activeNodeId = null;
      app.activeDraft = null;
      app.run = createNewRun('obsidian', 42);
      app.run.currentFloor = 12;
      app.run.act = 3;
      app.run.gold = 145;
      app.run.hearts = 3;
      app.run.deck.push(
        { cardId: 'chain_lightning', upgraded: false },
        { cardId: 'snapback_trap', upgraded: false },
        { cardId: 'anchor_stone', upgraded: false },
        { cardId: 'sente_stride', upgraded: false },
        { cardId: 'surge_stone', upgraded: false },
      );
      app.run.charms = ['sente_feather', 'atari_bell', 'tigers_mouth_amulet', 'bamboo_joint_seal', 'ember_fuse', 'chain_link', 'storm_glass_bead', 'hoshi_crystal'];
      const enc = getEncounterById('a3_boss');
      app.combat = new CombatState(enc, app.run);
      // True worst-case 7-card hand with realistic remaining draw pile!
      app.combat.drawCards(3);
      app.screen = 'combat';
      app.hoverPos = [0, 6];
      refreshUI();
    },
    commitMove: commitBoardIntersection,
    playCardById(cardId, targetPos = null, secondPos = null) {
      const c = getActiveCombat();
      const ci = c?.hand.find(x => x.cardId === cardId);
      if (!ci) return { ok: false, reason: 'not_found' };
      if (app.screen === 'tutorial') {
        const res = app.tutorial.tryPlayCard(ci.uid);
        if (res.ok && res.advance) app.tutorial.advanceStep();
        refreshUI();
        return res;
      }
      const res = c.playCard(ci.uid, targetPos, secondPos);
      drainCombatEventsToVfx(c);
      refreshUI();
      return res;
    },
    endTurn: executeEndTurn,
    refreshUI,
  };

  const params = new URLSearchParams(location.search);
  const scene = params.get('scene');
  if (scene === 'tutorial') startTutorial(null);
  else if (scene === 'tutorial4') { startTutorial(null); app.tutorial.loadStep(6); refreshUI(); }
  else if (scene === 'bowls') openBowlPicker('obsidian');
  else if (scene === 'map') { app.run = createNewRun('jade', 42); openMap(); }
  else if (scene === 'combat') {
    app.run = createNewRun('kaya', 42);
    enterMapNode('f1_l0');
    app.hoverPos = [2, 4];
    refreshUI();
  } else if (scene === 'boss') {
    window.__STONE_BREAKER__.openBossDemo();
  } else if (scene === 'merchant') {
    app.run = createNewRun('kaya', 42);
    app.run.act = 2;
    app.run.currentFloor = 6;
    app.run.gold = 240;
    app.merchantStock = rollMerchantStock(app.run);
    openMerchantScreen();
  } else if (scene === 'tsumego') {
    app.run = createNewRun('kaya', 42);
    app.run.act = 1;
    app.run.currentFloor = 3;
    app.run.gold = 145;
    app.activeEvent = MYSTERY_EVENTS[0];
    openMysteryEventScreen();
  } else if (scene === 'shrine') {
    app.run = createNewRun('kaya', 42);
    app.run.hearts = 3;
    openMeditationShrine();
  } else if (scene === 'draft') {
    app.run = createNewRun('kaya', 42);
    if (params.get('chisel') === '1') app.run.charms.push('carvers_chisel');
    app.activeDraft = {
      title: 'VICTORY · DRAFT A MAGIC CARD',
      subtitle: 'Earned +38g',
      offers: rollCardOffers(app.run, { tier: 'normal' }),
      bonusCharm: 'sente_feather',
      goldReward: 38,
    };
    openDraftScreen();
  } else {
    refreshUI();
  }
  scheduleNextFrame();
}

boot();
