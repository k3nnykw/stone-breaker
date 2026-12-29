/**
 * Stone Breaker — Ornate Fantasy Combat HUD, Top Bar, Single-Row Scrollable Illustrated Go Charms,
 * Landscape Rails / Portrait Status Strip, and 7-Card Worst-Case Hand Fan with Bespoke Card Art.
 */

import { BOWLS, CARDS, CHARMS } from '../engine/content.js';

function syncCharmsFade(el) {
  if (!el) return;
  const overflows = el.scrollWidth > el.clientWidth + 1;
  el.classList.toggle('fade-left', overflows && el.scrollLeft > 1);
  el.classList.toggle('fade-right', overflows && (el.scrollLeft + el.clientWidth < el.scrollWidth - 1));
}

export function renderTopBar(run, combat, { onCharmTap, onSettings, activeNode = null, isPortrait = false }) {
  const topBar = document.getElementById('top-bar');
  topBar.classList.remove('hidden');

  const hearts = combat ? combat.hearts : run.hearts;
  const maxHearts = combat ? combat.maxHearts : run.maxHearts;
  const heartsEl = document.getElementById('hud-hearts');
  const clampedH = Math.max(0, Math.min(maxHearts, hearts));
  let heartsHtml = '<span class="hearts-wrap">';
  for (let i = 0; i < maxHearts; i++) {
    heartsHtml += `<img class="heart-icon" src="./assets/ui/${i < clampedH ? 'heart_full' : 'heart_empty'}.webp" alt="" draggable="false" />`;
  }
  heartsHtml += `</span><span class="hearts-num">${hearts}/${maxHearts}</span>`;
  heartsEl.innerHTML = heartsHtml;

  const gold = run.gold + (combat ? combat.goldEarned : 0);
  document.getElementById('hud-gold').innerHTML = `<img class="hud-icon" src="./assets/ui/coin_gold.webp" alt="" draggable="false" /><span>${gold}g</span>`;
  const danChip = document.getElementById('hud-dan-chip');
  if (danChip) danChip.classList.toggle('hidden', run.difficulty !== 'dan');

  const floorEl = document.getElementById('hud-floor');
  const displayFloor = Math.max(1, activeNode?.floor || run.currentFloor || 1);
  if (combat) {
    const actRoman = combat.encounter.act === 1 ? 'I' : (combat.encounter.act === 2 ? 'II' : 'III');
    const turnsLeft = combat.turnLimit - combat.turn;
    const urgentCls = turnsLeft <= 2 ? ' urgent' : '';
    if (isPortrait) {
      floorEl.textContent = `ACT ${actRoman} · FL ${displayFloor}/12 · T${combat.turn}/${combat.turnLimit}`;
    } else {
      floorEl.innerHTML = `<span class="floor-line">ACT ${actRoman} · FL ${displayFloor}/12</span><span class="turn-line${urgentCls}">TURN ${combat.turn} / ${combat.turnLimit}</span>`;
    }
  } else {
    const displayAct = activeNode?.act || run.act || 1;
    const actRoman = displayAct === 1 ? 'ACT I' : (displayAct === 2 ? 'ACT II' : 'ACT III');
    floorEl.textContent = `${actRoman} · FLOOR ${displayFloor}/12`;
  }

  // Single-row horizontally scrollable illustrated Go Charms (zero emojis, never wraps!)
  const charmsEl = document.getElementById('hud-charms');
  charmsEl.innerHTML = '';
  for (const cid of run.charms) {
    const cdef = CHARMS[cid];
    if (!cdef) continue;
    const btn = document.createElement('button');
    btn.className = 'charm-chip';
    btn.title = `${cdef.name}: ${cdef.desc}`;
    btn.setAttribute('aria-label', cdef.name);
    btn.innerHTML = `<img class="charm-img" src="./assets/charms/${cid}.webp" alt="${cdef.name}" draggable="false" />`;
    btn.onclick = () => onCharmTap(cdef);
    charmsEl.appendChild(btn);
  }
  charmsEl.onscroll = () => syncCharmsFade(charmsEl);
  syncCharmsFade(charmsEl);
  requestAnimationFrame(() => syncCharmsFade(charmsEl));

  document.getElementById('btn-settings').onclick = onSettings;
}

export function syncBossBanner(combat) {
  const bossBanner = document.getElementById('boss-banner');
  const bossStat = combat?.getBossStatus?.();
  if (bossStat && bossStat.alive) {
    bossBanner.classList.remove('hidden');
    document.getElementById('boss-name').textContent = `ACT ${combat.encounter.act === 1 ? 'I' : combat.encounter.act === 2 ? 'II' : 'III'} BOSS — ${combat.encounter.name.toUpperCase()}`;
    document.getElementById('boss-status').textContent = `CROWN CORE: ${bossStat.liberties} LIBERTIES · EYES: ${bossStat.eyes} / 2`;
    return true;
  }
  bossBanner.classList.add('hidden');
  return false;
}

/**
 * Lightweight targeted sync for active buffs + Landscape/Portrait Black Stone Inspect swap.
 * Updates ONLY #rail-buffs, #p-buffs, #p-inspect-banner, and #portrait-strip group visibility
 * without tearing down #card-tray (so active iPad touch drags from cards are never canceled mid-gesture).
 */
export function syncInspectUI({ combat, isPortrait, pendingTouchPos, inspectedInfo = null, onDismissInspect = null }) {
  const buffsEl = document.getElementById('rail-buffs');
  const pBuffsEl = document.getElementById('p-buffs');
  const portraitStrip = document.getElementById('portrait-strip');
  if (!buffsEl || !pBuffsEl || !portraitStrip || !combat) return;

  buffsEl.innerHTML = '';
  pBuffsEl.innerHTML = '';
  const buffs = [];
  if (combat.infuseBomb) buffs.push({ text: 'Bomb (Throw-In)', short: 'BOMB', cls: 'gold' });
  if (combat.infuseAnchorTurns > 0) buffs.push({ text: `Anchor (${combat.infuseAnchorTurns}T)`, short: `ANCHOR ${combat.infuseAnchorTurns}T`, cls: '' });
  if (combat.infuseSurge > 0) buffs.push({ text: `Surge (+${combat.infuseSurge}E)`, short: `SURGE +${combat.infuseSurge}`, cls: '' });
  if (combat.chainLightningActive) buffs.push({ text: 'Chain Lightning ON', short: 'CHAIN', cls: '' });
  if (combat.koBreakerActive) buffs.push({ text: 'Ko Breaker ON', short: 'KO', cls: 'gold' });
  if (combat.martyrActive) buffs.push({ text: "Martyr's Seal ON", short: 'SEAL', cls: 'gold' });
  if (combat.grandSymmetryActive) buffs.push({ text: 'Symmetry Mirror', short: 'MIRROR', cls: 'gold' });

  if (!isPortrait && inspectedInfo) {
    const card = document.createElement('div');
    card.className = 'inspect-card';
    card.setAttribute('role', 'button');
    card.tabIndex = 0;
    const statusTxt = inspectedInfo.stunnedTurns > 0 ? ` · FROZEN ${inspectedInfo.stunnedTurns}T` : '';
    const eyeTxt = inspectedInfo.eyes > 0 ? ` · ${inspectedInfo.eyes} EYE${inspectedInfo.eyes > 1 ? 'S' : ''}` : '';
    card.innerHTML = `
      <div class="inspect-head">
        <span class="inspect-name">${inspectedInfo.name}</span>
        <span class="inspect-close" aria-label="Dismiss">✕</span>
      </div>
      <div class="inspect-stats">${inspectedInfo.liberties} LIB${inspectedInfo.liberties === 1 ? ' (ATARI)' : 'S'}${eyeTxt}${statusTxt}</div>
      <div class="inspect-rule">${inspectedInfo.rule}</div>
    `;
    card.onclick = () => onDismissInspect?.();
    card.onkeydown = (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        onDismissInspect?.();
      }
    };
    buffsEl.appendChild(card);
  } else {
    for (const b of buffs) {
      const tag = document.createElement('div');
      tag.className = `buff-tag ${b.cls}`;
      tag.textContent = b.text;
      buffsEl.appendChild(tag);
    }
  }
  for (const b of buffs) {
    const pill = document.createElement('span');
    pill.className = `strip-buff-pill ${b.cls}`;
    pill.textContent = b.short;
    pill.title = b.text;
    pill.setAttribute('aria-label', b.text);
    pBuffsEl.appendChild(pill);
  }
  pBuffsEl.classList.toggle('hidden', buffs.length === 0);
  pBuffsEl.onscroll = () => syncCharmsFade(pBuffsEl);
  syncCharmsFade(pBuffsEl);
  requestAnimationFrame(() => syncCharmsFade(pBuffsEl));

  const showConfirm = Boolean(pendingTouchPos);
  const pInspectEl = document.getElementById('p-inspect-banner');
  const showPortraitInspect = Boolean(isPortrait && inspectedInfo && !showConfirm);
  const stripGroups = portraitStrip.querySelectorAll(':scope > .strip-group');
  stripGroups.forEach(sg => {
    if (sg.id === 'p-confirm-group') {
      sg.classList.toggle('hidden', showPortraitInspect || !showConfirm);
    } else if (sg.classList.contains('strip-left')) {
      sg.classList.toggle('hidden', showPortraitInspect);
    } else {
      sg.classList.toggle('hidden', showPortraitInspect || showConfirm);
    }
  });
  if (pInspectEl) {
    pInspectEl.classList.toggle('hidden', !showPortraitInspect);
    if (showPortraitInspect) {
      const stTxt = inspectedInfo.stunnedTurns > 0 ? ` · FROZEN ${inspectedInfo.stunnedTurns}T` : '';
      const eyTxt = inspectedInfo.eyes > 0 ? ` · ${inspectedInfo.eyes}E` : '';
      pInspectEl.innerHTML = `
        <span class="p-inspect-text">
          <strong>${inspectedInfo.name}</strong>
          <span class="p-inspect-stat">${inspectedInfo.liberties}L${eyTxt}${stTxt}</span>
          <span class="p-inspect-rule">${inspectedInfo.rule}</span>
        </span>
        <span class="inspect-close" aria-label="Dismiss">✕</span>
      `;
      pInspectEl.onclick = () => onDismissInspect?.();
      pInspectEl.onkeydown = (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          onDismissInspect?.();
        }
      };
    }
  }
}

export function renderCombatHUD({
  run, combat, geom, assistMode, selectedCardUid, pendingTouchPos,
  tutorialStep, inspectedInfo = null, handlers,
}) {
  const isPortrait = geom.isPortrait;
  const compact = geom.compactCards ?? (geom.usableH <= 745);
  const appEl = document.getElementById('app');
  appEl.classList.toggle('compact-cards', compact);

  // Boss pure-Go status sub-banner (zero HP bars!)
  syncBossBanner(combat);

  const leftRail = document.getElementById('left-rail');
  const rightRail = document.getElementById('right-rail');
  const portraitStrip = document.getElementById('portrait-strip');

  leftRail.classList.toggle('hidden', isPortrait);
  rightRail.classList.toggle('hidden', isPortrait);
  portraitStrip.classList.toggle('hidden', !isPortrait);

  const bowl = BOWLS[run.bowlId] || BOWLS.kaya;
  const shortBowlName = bowl.name.replace(/\s+Bowl$/, '');
  const railBowlEl = document.getElementById('rail-bowl');
  railBowlEl.innerHTML = `<img class="rail-bowl-img" src="./assets/bowls/${bowl.id}.webp" alt="${bowl.name}" draggable="false" /><span>${shortBowlName}</span>`;
  document.getElementById('free-stone-val').textContent = String(combat.freeStones);
  const freePillEl = document.getElementById('rail-free-stone');
  if (freePillEl) {
    const infusedEmpty = combat.freeStones === 0 && (combat.infuseBomb || combat.infuseAnchorTurns > 0 || combat.infuseSurge > 0);
    freePillEl.classList.toggle('infused-empty', infusedEmpty);
  }
  document.getElementById('energy-val').textContent = `${combat.energy}/${combat.maxEnergy}`;

  const gemsEl = document.getElementById('energy-gems');
  gemsEl.innerHTML = '';
  const totalSockets = Math.min(5, Math.max(combat.maxEnergy, combat.energy));
  for (let i = 0; i < totalSockets; i++) {
    const img = document.createElement('img');
    img.className = `gem-img${i < combat.energy ? ' lit' : ''}`;
    img.src = './assets/ui/energy_gem.webp';
    img.alt = '';
    img.draggable = false;
    gemsEl.appendChild(img);
  }
  if (combat.energy > 5) {
    const over = document.createElement('span');
    over.className = 'energy-overflow-badge';
    over.textContent = `+${combat.energy - 5}`;
    gemsEl.appendChild(over);
  }

  // Active turn buffs OR zero-overlap Black Stone Inspect swap (single source of truth in syncInspectUI!)
  // Right rail controls (crisp readable labels on BOTH Landscape & Portrait!)
  const assistBtn = document.getElementById('btn-assist');
  const pAssistBtn = document.getElementById('p-btn-assist');
  if (tutorialStep) {
    assistBtn.textContent = 'ASSIST: ON';
    assistBtn.disabled = true;
    assistBtn.title = 'Visual assists stay ON during the onboarding tutorial';
    pAssistBtn.textContent = 'ASSIST';
    pAssistBtn.disabled = true;
  } else if (bowl.forceMaster) {
    assistBtn.textContent = 'MASTER LOCKED';
    assistBtn.disabled = true;
    assistBtn.title = "Master Mode locked ON by Master's Slate Bowl";
    pAssistBtn.textContent = 'MASTER';
    pAssistBtn.disabled = true;
  } else {
    assistBtn.disabled = false;
    assistBtn.textContent = assistMode ? 'ASSIST: ON' : 'MASTER MODE';
    assistBtn.title = 'Toggle visual Go assists vs. Master Mode';
    pAssistBtn.disabled = false;
    pAssistBtn.textContent = assistMode ? 'ASSIST' : 'MASTER';
  }
  assistBtn.onclick = handlers.onToggleAssist;
  pAssistBtn.onclick = handlers.onToggleAssist;

  document.getElementById('deck-count').textContent = String(combat.drawPile.length);
  document.getElementById('discard-count').textContent = String(combat.discardPile.length);
  document.getElementById('p-deck-count').textContent = String(combat.drawPile.length);
  document.getElementById('p-discard-count').textContent = String(combat.discardPile.length);
  document.getElementById('btn-deck').onclick = () => handlers.onShowPile('Draw Pile', combat.drawPile);
  document.getElementById('btn-discard').onclick = () => handlers.onShowPile('Discard Pile', combat.discardPile);
  document.getElementById('p-btn-deck').onclick = () => handlers.onShowPile('Draw Pile', combat.drawPile);
  document.getElementById('p-btn-discard').onclick = () => handlers.onShowPile('Discard Pile', combat.discardPile);

  const undoBtn = document.getElementById('btn-undo');
  const pUndoBtn = document.getElementById('p-btn-undo');
  const canUndo = combat.status === 'playing' && combat.canUndo();
  undoBtn.classList.toggle('hidden', !canUndo);
  undoBtn.onclick = handlers.onUndo;
  pUndoBtn.classList.toggle('hidden', !canUndo);
  pUndoBtn.onclick = handlers.onUndo;

  // Touch Confirm / Cancel controls
  const confirmBox = document.getElementById('touch-confirm-box');
  const pConfirmGroup = document.getElementById('p-confirm-group');
  const pConfirm = document.getElementById('p-btn-confirm');
  const pCancel = document.getElementById('p-btn-cancel');
  const showConfirm = Boolean(pendingTouchPos);
  confirmBox.classList.toggle('hidden', !showConfirm);
  pConfirmGroup.classList.toggle('hidden', !showConfirm);
  pConfirm.classList.toggle('hidden', !showConfirm);
  pCancel.classList.toggle('hidden', !showConfirm);
  document.getElementById('btn-confirm-move').onclick = handlers.onConfirmMove;
  document.getElementById('btn-cancel-move').onclick = handlers.onCancelMove;
  pConfirm.onclick = handlers.onConfirmMove;
  pCancel.onclick = handlers.onCancelMove;

  // End Turn button (+ warm ready-to-end shimmer when Free Stone == 0 and no cards playable!)
  const endBtn = document.getElementById('btn-end-turn');
  const pEndBtn = document.getElementById('p-btn-end-turn');
  const lockEnd = Boolean(tutorialStep) || combat.status !== 'playing';
  const anyPlayableCard = combat.hand.some(ci => {
    const ec = combat.getCardEffectiveCost(ci);
    if (ec > combat.energy) return false;
    const vt = combat.getValidCardTargets(ci);
    return vt === null || vt.length > 0;
  });
  const readyEnd = !lockEnd && combat.freeStones === 0 && !anyPlayableCard;
  endBtn.disabled = lockEnd;
  pEndBtn.disabled = lockEnd;
  endBtn.classList.toggle('ready-end', readyEnd);
  pEndBtn.classList.toggle('ready-end', readyEnd);
  endBtn.onclick = handlers.onEndTurn;
  pEndBtn.onclick = handlers.onEndTurn;

  // Portrait badges (single-source #hud-dan-chip lives in #top-bar so #p-bowl displays full bowl name cleanly!)
  const pBowlEl = document.getElementById('p-bowl');
  pBowlEl.innerHTML = `<span class="p-bowl-name">${shortBowlName}</span>`;
  pBowlEl.title = `${bowl.name} — ${bowl.tag}`;
  document.getElementById('p-free-stone').innerHTML = `<img class="strip-icon" src="./assets/ui/stone_white_3d.webp" alt="" draggable="false" /><span>${combat.freeStones}</span>`;
  document.getElementById('p-energy').innerHTML = `<img class="strip-icon" src="./assets/ui/energy_gem.webp" alt="" draggable="false" /><span>${combat.energy}/${combat.maxEnergy}</span>`;

  // Sync Landscape/Portrait buffs & Black Stone Inspect slot cleanly without duplicating logic
  syncInspectUI({
    combat,
    isPortrait,
    pendingTouchPos,
    inspectedInfo,
    onDismissInspect: handlers.onDismissInspect,
  });

  // Bottom Magic Card Hand Tray (Pass 6 10-Inch iPad Ornate Collectible Cards: 174x214 Std / 158x192 Cmp!)
  // Deeper bottom-bezel overlap with dynamic horizontal fan overlap (0 .tray-scroll clipping for 7 cards on 1024x768!)
  const tray = document.getElementById('card-tray');
  tray.classList.remove('hidden');
  tray.innerHTML = '';

  const n = combat.hand.length;
  const stageW = geom.stage?.stageW ?? geom.usableW;
  const fan = computeCardFanLayout({
    n,
    compact,
    isPortrait,
    stageW,
    usableW: geom.usableW,
  });
  tray.style.setProperty('--card-overlap', `${fan.overlap}px`);
  tray.classList.toggle('tray-scroll', fan.needsScroll);

  combat.hand.forEach((ci, idx) => {
    const def = CARDS[ci.cardId];
    const effCost = combat.getCardEffectiveCost(ci);
    const validTargets = combat.getValidCardTargets(ci);
    const hasTargets = validTargets === null || validTargets.length > 0;
    const playable = effCost <= combat.energy && hasTargets;
    const isSpot = Boolean(tutorialStep && tutorialStep.kind === 'card' && tutorialStep.requiredCardId === ci.cardId);
    const fullTitle = `${def.name}${ci.upgraded ? '+' : ''}`;
    const isLongTitle = fullTitle.length >= 14;
    const archClass = `card-${def.archetype || 'tempo'}`;

    const el = document.createElement('div');
    el.className = `magic-card ${archClass} ${def.rarity}${ci.upgraded ? ' upgraded' : ''}${selectedCardUid === ci.uid ? ' selected' : ''}${!playable ? ' unplayable' : ''}${isSpot ? ' spotlight-card' : ''}`;
    el.dataset.uid = ci.uid;

    if (fan.useFan) {
      const mid = (n - 1) * 0.5;
      const norm = mid > 0 ? (idx - mid) / mid : 0; // -1..+1
      el.style.setProperty('--fan-rot', `${(norm * fan.maxRotDeg).toFixed(2)}deg`);
      el.style.setProperty('--fan-y', isPortrait ? '0px' : `${(fan.baseFanY + fan.fanDropY * norm * norm).toFixed(2)}px`);
    } else {
      el.style.setProperty('--fan-rot', '0deg');
      el.style.setProperty('--fan-y', isPortrait ? '0px' : `${fan.baseFanY.toFixed(2)}px`);
    }

    el.innerHTML = `
      <div class="card-cost">${effCost}</div>
      <div class="card-art-window">
        <img class="card-art-img" src="./assets/cards/${def.id}.webp" alt="" loading="eager" draggable="false" />
      </div>
      <div class="card-frame-overlay" aria-hidden="true"></div>
      <div class="card-title${isLongTitle ? ' long-title' : ''}">${fullTitle}</div>
      <div class="card-parchment">
        <div class="card-desc">${ci.upgraded ? def.upDesc : def.desc}</div>
      </div>
    `;

    el.addEventListener('pointerenter', () => handlers.onCardHover?.());
    el.addEventListener('pointerdown', (ev) => handlers.onCardPointerDown(ev, ci, el));
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      handlers.onCardClick(ci);
    });
    tray.appendChild(el);
  });
}

export function computeCardFanLayout({ n, compact, isPortrait, stageW, usableW }) {
  const cardW = compact ? 158 : 174;
  const cardH = compact ? 192 : 214;
  const orbSize = compact ? 34 : 38;
  const costProtrude = compact ? 5 : 6;
  const maxNegOverlap = compact ? -78 : -94;
  const blW = stageW <= 1040 ? 174 : 192;
  const brW = stageW <= 1040 ? 140 : 156;
  const corridorW = isPortrait
    ? Math.max(240, usableW - 24)
    : Math.max(260, stageW - blW - brW - 16);
  const maxRotDeg = isPortrait ? 1.0 : (n >= 6 ? 1.5 : 2.2);
  const maxRotRad = (maxRotDeg * Math.PI) / 180;
  const rotSwing = n > 1 ? Math.ceil(cardH * Math.sin(maxRotRad)) : 0;
  const sideOverhang = rotSwing + costProtrude;
  const effectiveCorridorW = Math.max(cardW, corridorW - 2 * sideOverhang);
  const overlap = n <= 1
    ? 0
    : Math.max(maxNegOverlap, Math.min(8, Math.floor((effectiveCorridorW - n * cardW) / (n - 1))));
  const minRequiredW = n * cardW + Math.max(0, n - 1) * maxNegOverlap;
  const needsScroll = minRequiredW > effectiveCorridorW;
  const useFan = n > 1 && !needsScroll;
  const baseFanY = isPortrait ? 0 : 1.5;
  const fanDropY = isPortrait ? 0 : 3.0;
  return {
    cardW, cardH, orbSize, costProtrude, maxNegOverlap,
    blW, brW, corridorW, effectiveCorridorW,
    maxRotDeg, rotSwing, sideOverhang,
    overlap, needsScroll, useFan, baseFanY, fanDropY,
  };
}

export function hideCombatChrome() {
  for (const id of ['boss-banner', 'left-rail', 'right-rail', 'portrait-strip', 'card-tray']) {
    document.getElementById(id).classList.add('hidden');
  }
}
