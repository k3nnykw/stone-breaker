/**
 * Stone Breaker — Fullscreen Modal Screens & Overlays:
 * GOTY Bespoke Key-Art Title Screen, Illustrated Enchanted Go Bowl Sanctuary,
 * Card Draft, The Stone Carver's Shrine (Merchant), Meditation Shrine,
 * Mystery Events (with playable Tsumego), Deck Viewer, Settings, and Run End.
 */

import { BOWLS, CARDS, CHARMS, cardCost } from '../engine/content.js';
import { createSubRng, normalizeSeedCode } from '../engine/runManager.js';

function fourColGridStyle() {
  const cols = (typeof window !== 'undefined' && (window.innerHeight > window.innerWidth || window.innerWidth < 920)) ? 2 : 4;
  return `grid-template-columns:repeat(${cols},minmax(0,1fr));`;
}

export function renderTitleScreen(container, { meta, savedRun, onTutorial, onContinue, onNewRun }) {
  const firstTime = !meta.tutorialDone;
  container.innerHTML = `
    <div class="title-stage">
      <div class="title-crest-wrap">
        <div class="title-eyebrow">GO × ROGUELIKE DUNGEON PUZZLE</div>
        <h1 class="sr-only">Stone Breaker</h1>
        <img class="title-logo-img" src="./assets/ui/logo_stone_breaker.webp" alt="Stone Breaker" draggable="false" />
        <div class="title-tagline">PURE GO LIBERTIES · SENTE DENIAL · ENCHANTED GO BOWLS</div>
      </div>

      <div class="title-cta-dock">
        <div class="cta-row title-cta-row">
          ${firstTime ? `
            ${savedRun ? `<button id="btn-continue" class="btn primary hero-btn">CONTINUE RUN (FLOOR ${Math.max(1, savedRun.currentFloor)}/12)</button>` : ''}
            <button id="btn-play-tut" class="btn ${savedRun ? 'cyan' : 'primary'} hero-btn">PLAY TUTORIAL (2 MIN)</button>
            <button id="btn-new-run" class="btn hero-btn">${savedRun ? 'NEW DESCENT' : 'SKIP TO RUN'}</button>
          ` : `
            ${savedRun ? `<button id="btn-continue" class="btn primary hero-btn">CONTINUE RUN (FLOOR ${Math.max(1, savedRun.currentFloor)}/12)</button>` : ''}
            <button id="btn-new-run" class="btn ${savedRun ? 'cyan' : 'primary'} hero-btn">NEW DESCENT</button>
            <button id="btn-play-tut" class="btn hero-btn">REPLAY TUTORIAL ✓</button>
          `}
        </div>
        <div class="pillars-grid title-pillars" style="${fourColGridStyle()}">
          <div class="pillar-box"><strong>Pure Go Liberties</strong>Zero HP bars. Every obsidian stone &amp; Boss Core shatters strictly at 0 liberties — deny Two Eyes!</div>
          <div class="pillar-box"><strong>Sente Denial</strong>Red runes telegraph Black’s next strike. Play directly on a rune to steal Sente &amp; stun that group!</div>
          <div class="pillar-box"><strong>1 Free Stone + Magic</strong>Never brick a hand. Combine your free White stone with 26 rule-bending Go cards &amp; 16 Go Charms.</div>
          <div class="pillar-box"><strong>Enchanted Go Bowls</strong>Pick a Balatro-style rule-twisting Go Bowl and climb 12 floors across 3 ancient realms.</div>
        </div>
        ${meta.runsPlayed > 0 ? `<p class="panel-sub title-stats">Runs: ${meta.runsPlayed} · Victories: ${meta.runsWon} · Best Capture: ×${meta.bestMultiCapture}</p>` : ''}
      </div>
    </div>
  `;
  container.querySelector('#btn-play-tut')?.addEventListener('click', onTutorial);
  container.querySelector('#btn-new-run')?.addEventListener('click', onNewRun);
  container.querySelector('#btn-continue')?.addEventListener('click', onContinue);
}

export function renderBowlPicker(container, {
  selectedBowlId = 'kaya',
  difficulty = 'standard',
  meta = null,
  seedCode = '',
  onSelect,
  onDifficultyChange,
  onSeedChange,
  onSeedReroll,
  onStart,
  onBack,
}) {
  let active = selectedBowlId;
  let diff = difficulty === 'dan' ? 'dan' : 'standard';
  let curSeed = String(seedCode || '').toUpperCase().slice(0, 4);
  const medals = meta?.bowlMedals || {};

  const draw = () => {
    const isDan = diff === 'dan';
    const cardsHtml = Object.values(BOWLS).map(b => {
      const m = medals[b.id] || {};
      const stdBadge = m.standard
        ? `<span class="medal-badge std" title="Standard Cleared${m.bestTurns ? ` · Best ${m.bestTurns}T` : ''}">★ STD${m.bestTurns ? ` ${m.bestTurns}T` : ''}</span>`
        : `<span class="medal-badge unearned">☆ STD</span>`;
      const danBadge = m.dan
        ? `<span class="medal-badge dan" title="Dan Challenge Cleared">◆ DAN</span>`
        : `<span class="medal-badge unearned">◇ DAN</span>`;
      return `
        <div class="bowl-card ${b.id === active ? 'selected' : ''}" data-bowl="${b.id}">
          <div class="bowl-art-frame" style="--bowl-accent:${b.accent};">
            <img class="bowl-art-img" src="./assets/bowls/${b.id}.webp" alt="${b.name}" draggable="false" />
          </div>
          <div class="bowl-name">${b.name}</div>
          <div class="bowl-medals">${stdBadge}${danBadge}</div>
          <div class="bowl-tag">${b.tag}</div>
          <div class="bowl-desc">${b.desc}</div>
        </div>
      `;
    }).join('');

    const subText = isDan
      ? 'Dan Challenge (10 kyu+): −1 Max ♥, extra enemy reinforcements, fewer starting White stones, and Black always plays Tenuki!'
      : 'Every Go Bowl brings its own realm, weather, and signature starter deck! Share a 4-letter Seed to race the exact same dungeon.';

    container.innerHTML = `
      <div class="panel bowl-picker">
        <h2 class="panel-title">CHOOSE YOUR ENCHANTED GO BOWL</h2>
        <p class="panel-sub">${subText}</p>
        <div class="bowls-grid">${cardsHtml}</div>
        <div class="cta-row">
          <button id="btn-bowl-back" class="btn">BACK</button>
          <button id="btn-bowl-diff" class="btn ${isDan ? 'danger' : 'cyan'}" title="Toggle Standard vs Dan Challenge (10 kyu+)">${isDan ? 'DAN CHALLENGE' : 'MODE: STANDARD'}</button>
          <div class="seed-box" title="Shared Cruise Seed (1–4 characters)">
            <span class="seed-label">SEED</span>
            <input id="bowl-seed-input" class="seed-input" type="text" maxlength="4" value="${curSeed}" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" aria-label="Run Seed Code" />
            <button id="btn-seed-reroll" class="seed-reroll-btn" type="button" title="Randomize Seed" aria-label="Randomize Seed">↻</button>
          </div>
          <button id="btn-bowl-start" class="btn primary">BEGIN RUN</button>
        </div>
      </div>
    `;
    container.querySelectorAll('.bowl-card').forEach(el => {
      el.addEventListener('click', () => {
        active = el.dataset.bowl;
        if (onSelect) onSelect(active);
        draw();
      });
    });
    container.querySelector('#btn-bowl-back').onclick = onBack;
    container.querySelector('#btn-bowl-diff').onclick = () => {
      diff = diff === 'dan' ? 'standard' : 'dan';
      if (onDifficultyChange) onDifficultyChange(diff);
      draw();
    };
    const seedInput = container.querySelector('#bowl-seed-input');
    seedInput?.addEventListener('input', () => {
      const cleaned = normalizeSeedCode(seedInput.value);
      if (seedInput.value !== cleaned) seedInput.value = cleaned;
      curSeed = cleaned;
      if (onSeedChange) onSeedChange(curSeed);
    });
    container.querySelector('#btn-seed-reroll')?.addEventListener('click', () => {
      const next = onSeedReroll ? onSeedReroll() : '';
      if (next) {
        curSeed = next;
        if (seedInput) seedInput.value = curSeed;
      }
    });
    container.querySelector('#btn-bowl-start').onclick = () => onStart(active, diff, curSeed);
  };
  draw();
}

function renderSculptedCardHtml(cardInst, { extraClass = '' } = {}) {
  const def = CARDS[cardInst.cardId];
  const upgraded = Boolean(cardInst.upgraded);
  const fullTitle = `${def.name}${upgraded ? '+' : ''}`;
  const isLongTitle = fullTitle.length >= 14;
  const cls = ['sculpted-card', extraClass, `card-${def.archetype || 'tempo'}`, def.rarity, upgraded ? 'upgraded' : '']
    .filter(Boolean)
    .join(' ');
  return `
    <div class="${cls}">
      <div class="card-cost">${cardCost(cardInst)}</div>
      <div class="card-art-window">
        <img class="card-art-img" src="./assets/cards/${def.id}.webp" alt="${def.name}" draggable="false" />
      </div>
      <div class="card-frame-overlay" aria-hidden="true"></div>
      <div class="card-title${isLongTitle ? ' long-title' : ''}">${fullTitle}</div>
      <div class="card-parchment">
        <div class="card-desc">${upgraded ? def.upDesc : def.desc}</div>
      </div>
    </div>
  `;
}

export function renderCardDraft(container, { title, subtitle, offers, bonusCharm, goldReward, onPick, onSkip }) {
  const cardsHtml = offers.map((ci, idx) => {
    const def = CARDS[ci.cardId];
    return `
      <div class="draft-card-slot${ci.upgraded ? ' upgraded' : ''}" data-idx="${idx}" role="button" tabindex="0">
        ${renderSculptedCardHtml(ci)}
        <div class="draft-meta-pill">${def.rarity} · ${def.archetype}</div>
      </div>
    `;
  }).join('');

  const bonusHtml = bonusCharm && CHARMS[bonusCharm]
    ? `<span class="inline-charm-badge"><img class="inline-charm-img" src="./assets/charms/${bonusCharm}.webp" alt="${CHARMS[bonusCharm].name}" /> New Go Charm: ${CHARMS[bonusCharm].name}!</span>`
    : '';

  container.innerHTML = `
    <div class="panel draft-panel">
      <h2 class="panel-title">${title || 'REWARD: DRAFT A MAGIC CARD'}</h2>
      <p class="panel-sub">${subtitle || `Earned +${goldReward}g!`} ${bonusHtml}</p>
      <div class="draft-row${offers.length >= 4 ? ' offers-4' : ''}">${cardsHtml}</div>
      <div class="cta-row">
        <button id="btn-skip-draft" class="btn">SKIP (+25 GOLD)</button>
      </div>
    </div>
  `;
  container.querySelectorAll('.draft-card-slot').forEach(el => {
    const pick = () => onPick(offers[Number(el.dataset.idx)]);
    el.addEventListener('click', pick);
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        pick();
      }
    });
  });
  container.querySelector('#btn-skip-draft').onclick = onSkip;
}

export function renderMerchant(container, { run, stock, onBuyCard, onBuyCharm, onPurge, onReroll, onLeave }) {
  const cardsHtml = stock.cards.map((item, idx) => {
    const canBuy = !item.sold && run.gold >= item.price;
    return `
      <div class="merchant-card-slot ${item.sold ? 'sold' : (canBuy ? 'affordable' : 'unaffordable')}" data-buy-card="${idx}">
        ${renderSculptedCardHtml(item, { extraClass: 'merchant-card' })}
        <div class="price-tag">${item.sold ? 'SOLD' : `<img class="inline-coin-img" src="./assets/ui/coin_gold.webp" alt="" />${item.price}g`}</div>
      </div>
    `;
  }).join('');

  const charmsHtml = stock.charms.map((item, idx) => {
    const cdef = CHARMS[item.charmId];
    const canBuy = !item.sold && run.gold >= item.price;
    return `
      <div class="charm-shop-card ${item.sold ? 'sold' : (canBuy ? 'affordable' : 'unaffordable')}" data-buy-charm="${idx}">
        <div class="charm-art-frame">
          <img class="charm-card-img" src="./assets/charms/${item.charmId}.webp" alt="${cdef.name}" draggable="false" />
        </div>
        <div class="charm-shop-name">${cdef.name}</div>
        <div class="charm-shop-desc">${cdef.desc}</div>
        <div class="price-tag">${item.sold ? 'SOLD' : `<img class="inline-coin-img" src="./assets/ui/coin_gold.webp" alt="" />${item.price}g`}</div>
      </div>
    `;
  }).join('');

  // Full-scene Cavern Merchant counter presentation (assets/05 1:1 — Stone Carver & carved stone counter shine!)
  container.innerHTML = `
    <div class="merchant-scene">
      <div class="merchant-crest-bar">
        <h2 class="panel-title merchant-title">THE STONE CARVER'S SHRINE</h2>
      </div>
      <div class="merchant-counter-stage">
        <div class="merchant-cards-row">${cardsHtml}</div>
        <div class="merchant-bottom-bar">
          <div class="merchant-jade-tray">
            <div class="merchant-charms-row">${charmsHtml}</div>
          </div>
          <div class="cta-row merchant-cta-row">
            <button id="btn-shop-purge" class="btn" ${stock.purgedThisVisit || run.gold < stock.purgeCost || run.deck.length <= 3 ? 'disabled' : ''}>PURGE CARD (${stock.purgeCost}g)</button>
            <button id="btn-shop-reroll" class="btn cyan" ${run.gold < stock.rerollCost ? 'disabled' : ''}>REROLL (${stock.rerollCost === 0 ? 'FREE' : `${stock.rerollCost}g`})</button>
            <button id="btn-shop-leave" class="btn primary">LEAVE SHRINE</button>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-buy-card]').forEach(el => {
    el.addEventListener('click', () => onBuyCard(Number(el.dataset.buyCard)));
  });
  container.querySelectorAll('[data-buy-charm]').forEach(el => {
    el.addEventListener('click', () => onBuyCharm(Number(el.dataset.buyCharm)));
  });
  container.querySelector('#btn-shop-purge').onclick = onPurge;
  container.querySelector('#btn-shop-reroll').onclick = onReroll;
  container.querySelector('#btn-shop-leave').onclick = onLeave;
}

export function renderMeditationShrine(container, { run, activeAct = run.act, onMeditate, onRefine, onClearMind, onLeave }) {
  const hasLotus = run.charms.includes('lotus_incense');
  const canClear = !run.shrinePurgeUsedAct[activeAct] && run.deck.length > 3;
  const hasUpgradable = run.deck.some(c => !c.upgraded);

  container.innerHTML = `
    <div class="panel">
      <h2 class="panel-title">MEDITATION SHRINE</h2>
      <p class="panel-sub">${hasLotus ? 'Lotus Incense active: Meditate heals AND upgrades a card!' : 'Take a quiet breath by the emerald stone lantern. Choose one discipline:'}</p>
      <div class="bowls-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
        <div class="bowl-card" id="shrine-meditate">
          <div class="charm-art-frame"><img class="charm-card-img" src="./assets/charms/lotus_incense.webp" alt="Meditate" draggable="false" /></div>
          <div class="bowl-name">Meditate</div>
          <div class="bowl-tag">Heal +2 <img class="inline-heart-img" src="./assets/ui/heart_full.webp" alt="Hearts" draggable="false" /> (up to ${run.maxHearts})</div>
          <div class="bowl-desc">${hasLotus ? 'Plus Refine Technique (+1 card upgrade) via Lotus Incense!' : 'Restore your strength for the floors ahead.'}</div>
        </div>
        <div class="bowl-card" id="shrine-refine" style="opacity:${hasUpgradable ? 1 : 0.45};">
          <div class="charm-art-frame"><img class="charm-card-img" src="./assets/charms/carvers_chisel.webp" alt="Refine Technique" draggable="false" /></div>
          <div class="bowl-name">Refine Technique</div>
          <div class="bowl-tag">Upgrade 1 Magic Card</div>
          <div class="bowl-desc">Sharpen a card in your deck to its upgraded (+) version.</div>
        </div>
        <div class="bowl-card" id="shrine-clear" style="opacity:${canClear ? 1 : 0.45};">
          <div class="charm-art-frame"><img class="charm-card-img" src="./assets/charms/lantern_clarity.webp" alt="Clear Mind" draggable="false" /></div>
          <div class="bowl-name">Clear Mind</div>
          <div class="bowl-tag">Remove 1 Card (1/Act)</div>
          <div class="bowl-desc">${canClear ? 'Permanently thin 1 card from your deck.' : 'Already used in this Act.'}</div>
        </div>
      </div>
      <div class="cta-row"><button id="btn-shrine-skip" class="btn">LEAVE</button></div>
    </div>
  `;
  container.querySelector('#shrine-meditate').onclick = onMeditate;
  if (hasUpgradable) container.querySelector('#shrine-refine').onclick = onRefine;
  if (canClear) container.querySelector('#shrine-clear').onclick = onClearMind;
  container.querySelector('#btn-shrine-skip').onclick = onLeave;
}

export function renderCardPickerModal(container, { title, subtitle, deck, filterFn, showUpgradePreview = false, onPick, onCancel }) {
  const items = deck.map((ci, idx) => ({ ci, idx })).filter(x => !filterFn || filterFn(x.ci));
  const cardsHtml = items.map(({ ci, idx }) => {
    const def = CARDS[ci.cardId];
    let diffHtml = '';
    if (showUpgradePreview && !ci.upgraded) {
      const chips = [];
      if (def.upgradedCost !== def.cost) {
        chips.push(`<span class="diff-chip gold">COST ${def.cost} → ${def.upgradedCost}</span>`);
      }
      if (def.exhaust && def.id === 'shatter_eye') {
        chips.push(`<span class="diff-chip">REMOVES EXHAUST</span>`);
      }
      const descChanged = def.upDesc !== def.desc;
      diffHtml = `
        <div class="upgrade-diff-strip">
          ${chips.length ? `<div class="upgrade-diff-badges">${chips.join('')}</div>` : ''}
          ${descChanged ? `<div class="upgrade-diff-text">(+) ${def.upDesc}</div>` : (!chips.length ? `<div class="upgrade-diff-text">Upgrades to ${def.name}+</div>` : '')}
        </div>
      `;
    }
    return `
      <div class="draft-card-slot picker-card-slot${ci.upgraded ? ' upgraded' : ''}" data-deck-idx="${idx}" role="button" tabindex="0">
        ${renderSculptedCardHtml(ci)}
        ${diffHtml || `<div class="draft-meta-pill">${def.rarity} · ${def.archetype}</div>`}
      </div>
    `;
  }).join('');
  container.innerHTML = `
    <div class="panel picker-panel">
      <h2 class="panel-title">${title}</h2>
      <p class="panel-sub">${subtitle}</p>
      <div class="draft-row picker-row">${cardsHtml || '<p class="panel-sub">No eligible cards.</p>'}</div>
      <div class="cta-row"><button id="btn-picker-cancel" class="btn">CANCEL</button></div>
    </div>
  `;
  container.querySelectorAll('[data-deck-idx]').forEach(el => {
    const pick = () => onPick(Number(el.dataset.deckIdx));
    el.addEventListener('click', pick);
    el.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        pick();
      }
    });
  });
  container.querySelector('#btn-picker-cancel').onclick = onCancel;
}

const EVENT_EMBLEMS = {
  tsumego_slab: './assets/boards/act1_moss.webp',
  cracked_goke: './assets/bowls/porcelain.webp',
  traveling_9dan: './assets/ui/mentor_carver.webp',
  obsidian_forge: './assets/bowls/obsidian.webp',
  relic_peddler: './assets/charms/lantern_clarity.webp',
};

/**
 * Builds a lush, tactile interactive carved-stone 5x5 corner Go board SVG diagram
 * using our painted stone slab texture + R10-certified 3D Go stones + pulsing candidate spots!
 */
function buildTsumegoDiagramSvg(tb) {
  const S = 350;
  const padL = 66, padT = 60, step = 56;
  const gx = (c) => padL + c * step;
  const gy = (r) => padT + r * step;
  const slabTex = tb.act === 3
    ? './assets/boards/act3_obsidian.webp'
    : (tb.act === 2 ? './assets/boards/act2_crystal.webp' : './assets/boards/act1_moss.webp');

  let gridSvg = '';
  // Etched 5x5 corner Go grid lines with generous outer carved margin so coords NEVER touch stones!
  for (let i = 0; i < 5; i++) {
    const x = gx(i), y = gy(i);
    gridSvg += `<line x1="${gx(0)}" y1="${y}" x2="${gx(4) + 22}" y2="${y}" stroke="rgba(16,13,9,0.88)" stroke-width="${i === 0 ? 3.2 : 1.9}"/>`;
    gridSvg += `<line x1="${gx(0)}" y1="${y + 1.4}" x2="${gx(4) + 22}" y2="${y + 1.4}" stroke="rgba(246,232,190,0.28)" stroke-width="1.0"/>`;
    gridSvg += `<line x1="${x}" y1="${gy(0)}" x2="${x}" y2="${gy(4) + 22}" stroke="rgba(16,13,9,0.88)" stroke-width="${i === 0 ? 3.2 : 1.9}"/>`;
    gridSvg += `<line x1="${x + 1.4}" y1="${gy(0)}" x2="${x + 1.4}" y2="${gy(4) + 22}" stroke="rgba(246,232,190,0.28)" stroke-width="1.0"/>`;
    // Carved antique-gold coordinates A–E along top & 9–5 along left on dark bronze pills (zero border clash, >= 13.8pt!)
    gridSvg += `<rect x="${x - 12}" y="${padT - 45}" width="24" height="21" rx="5" fill="rgba(12, 16, 20, 0.88)" stroke="rgba(226, 184, 96, 0.58)" stroke-width="1"/>`;
    gridSvg += `<text x="${x}" y="${padT - 29}" text-anchor="middle" fill="#ffefc0" font-family='"Cinzel", Georgia, serif' font-size="15.5" font-weight="800">${tb.cols[i]}</text>`;
    gridSvg += `<rect x="${padL - 48}" y="${y - 11}" width="24" height="22" rx="5" fill="rgba(12, 16, 20, 0.88)" stroke="rgba(226, 184, 96, 0.58)" stroke-width="1"/>`;
    gridSvg += `<text x="${padL - 36}" y="${y + 5.5}" text-anchor="middle" fill="#ffefc0" font-family='"Cinzel", Georgia, serif' font-size="15.5" font-weight="800">${tb.rows[i]}</text>`;
  }
  // Hoshi star point at C7 (r=2, c=2) and E5 (r=4, c=4)
  for (const [hr, hc] of [[2, 2], [4, 4]]) {
    gridSvg += `<circle cx="${gx(hc)}" cy="${gy(hr)}" r="4.5" fill="#ebc56c" stroke="rgba(16,12,8,0.75)" stroke-width="1.2"/>`;
  }

  // R10-certified 3D sculpted Go stones with soft grounded shadows!
  const stoneSz = 48;
  let stonesSvg = '';
  for (const [r, c] of tb.black) {
    const x = gx(c), y = gy(r);
    stonesSvg += `<ellipse cx="${x + 3}" cy="${y + 6}" rx="22" ry="18" fill="rgba(0,0,0,0.52)"/>`;
    stonesSvg += `<image href="./assets/ui/stone_black_3d.webp" x="${x - stoneSz/2}" y="${y - stoneSz/2}" width="${stoneSz}" height="${stoneSz}"/>`;
  }
  for (const [r, c] of tb.white) {
    const x = gx(c), y = gy(r);
    stonesSvg += `<ellipse cx="${x + 3}" cy="${y + 6}" rx="22" ry="18" fill="rgba(0,0,0,0.46)"/>`;
    stonesSvg += `<image href="./assets/ui/stone_white_3d.webp" x="${x - stoneSz/2}" y="${y - stoneSz/2}" width="${stoneSz}" height="${stoneSz}"/>`;
  }

  // Interactive glowing pulsing candidate target intersections (tappable directly on the board!)
  let candSvg = '';
  tb.candidates.forEach((cand, idx) => {
    const x = gx(cand.c), y = gy(cand.r);
    candSvg += `
      <g class="tsumego-spot" data-quiz="${idx}" role="button" tabindex="0" aria-label="Play ${cand.coord}">
        <circle cx="${x}" cy="${y}" r="25" fill="transparent"/>
        <circle class="map-pulse-ring" cx="${x}" cy="${y}" r="21.5" fill="rgba(255, 224, 118, 0.24)" stroke="#ffe072" stroke-width="2.6" stroke-dasharray="5 3"/>
        <circle cx="${x}" cy="${y}" r="16.5" fill="rgba(14, 22, 32, 0.92)" stroke="#fff0b8" stroke-width="1.7"/>
        <text x="${x}" y="${y + 5.5}" text-anchor="middle" fill="#fff5cc" font-family='"Cinzel", Georgia, serif' font-size="15" font-weight="900">${cand.coord}</text>
      </g>
    `;
  });

  return `
    <div class="tsumego-board-frame">
      <svg class="tsumego-svg" viewBox="0 0 ${S} ${S}" role="img" aria-label="Interactive Corner Tsumego Go Board Diagram">
        <defs>
          <clipPath id="tsSlabClip"><rect x="10" y="10" width="${S - 20}" height="${S - 20}" rx="12"/></clipPath>
        </defs>
        <rect x="6" y="6" width="${S - 12}" height="${S - 12}" rx="14" fill="#3a2c1c" stroke="#e2b45a" stroke-width="3"/>
        <image href="${slabTex}" x="10" y="10" width="${S - 20}" height="${S - 20}" preserveAspectRatio="xMidYMid slice" clip-path="url(#tsSlabClip)"/>
        <rect x="10" y="10" width="${S - 20}" height="${S - 20}" rx="12" fill="rgba(14, 18, 14, 0.24)" stroke="rgba(116, 240, 198, 0.42)" stroke-width="1.8"/>
        ${gridSvg}
        ${stonesSvg}
        ${candSvg}
      </svg>
    </div>
  `;
}

export function renderMysteryEvent(container, {
  event,
  run,
  tsumegoPuzzle = null,
  tsumegoTier = 'normal',
  canStepUp = false,
  peddlerScroll = null,
  onStepUp = null,
  onResolve,
}) {
  const emblemSrc = EVENT_EMBLEMS[event.id] || './assets/charms/carvers_chisel.webp';
  const emblemHtml = `
    <div class="grad-emblem-wrap">
      <img class="grad-emblem" src="${emblemSrc}" alt="${event.title}" draggable="false" />
    </div>
  `;

  if (event.id === 'tsumego_slab' && (tsumegoPuzzle || event.tsumegoBoard)) {
    const puzzle = tsumegoPuzzle || event.tsumegoBoard;
    const isHardOrAct3 = tsumegoTier === 'hard' || puzzle.act >= 3;
    const tierLabel = tsumegoTier === 'hard'
      ? 'ACT III · HARD (+CHARM)'
      : (puzzle.act === 3 ? 'ACT III · 10 KYU (+CHARM)' : (puzzle.act === 2 ? 'ACT II · 12 KYU' : 'ACT I · 15 KYU'));
    const rewardText = isHardOrAct3
      ? 'Solve correctly for <strong>+1 Rare Card</strong> &amp; <strong>+1 Go Charm</strong>. A wrong move costs <strong>−1 Heart</strong> (non-lethal).'
      : 'Solve correctly for <strong>+1 Rare Card</strong> (or Step Up to a Hard Act III puzzle for <strong>+1 Go Charm</strong> too!). Wrong move: <strong>−1 Heart</strong> (non-lethal).';
    // Deterministically permute button order per (seed, floor, puzzleId) so the answer is never spoiled by slot index!
    const btnOrder = puzzle.candidates.map((ch, origIdx) => ({ ch, origIdx }));
    const optRng = createSubRng(run?.seed ?? 1, 'tsumego_opts', puzzle.id, run?.currentFloor ?? 0);
    for (let i = btnOrder.length - 1; i > 0; i--) {
      const j = Math.floor(optRng() * (i + 1));
      [btnOrder[i], btnOrder[j]] = [btnOrder[j], btnOrder[i]];
    }
    const btns = btnOrder.map(({ ch, origIdx }) => `
      <button class="btn cyan" data-quiz="${origIdx}">${ch.label}</button>
    `).join('');
    container.innerHTML = `
      <div class="panel tsumego-panel">
        <h2 class="panel-title">${event.title} · ${puzzle.name.toUpperCase()}</h2>
        <p class="panel-sub tsumego-lead">${puzzle.prompt || event.text}</p>
        <div class="tsumego-layout">
          ${buildTsumegoDiagramSvg(puzzle)}
          <div class="tsumego-side">
            <div class="pillar-box tsumego-prompt-box">
              <div class="tsumego-tier-row">
                <strong>1-Move Life &amp; Death · White to Play</strong>
                <span class="tsumego-tier-pill${isHardOrAct3 ? ' hard' : ''}">${tierLabel}</span>
              </div>
              Tap a glowing intersection on the slab (or choose below) to kill Black’s corner group!
              <div class="tsumego-legend">
                <span><img src="./assets/ui/stone_white_3d.webp" alt="" /> You (White)</span>
                <span><img src="./assets/ui/stone_black_3d.webp" alt="" /> Corner Group (Black)</span>
              </div>
              <p class="tsumego-reward-hint">${rewardText}</p>
            </div>
            <div class="cta-row tsumego-cta-row">${btns}</div>
            <div class="cta-row tsumego-skip-row">
              ${canStepUp ? `<button class="btn primary" id="btn-tsumego-stepup">STEP UP: HARD (+CHARM)</button>` : ''}
              <button class="btn" id="btn-ev-skip">Walk Away Safely</button>
            </div>
          </div>
        </div>
      </div>
    `;
    const fireChoice = (idx) => {
      const ch = puzzle.candidates[idx];
      if (ch) onResolve({ action: 'tsumego', correct: ch.correct, puzzle, tier: tsumegoTier });
    };
    container.querySelectorAll('[data-quiz]').forEach(el => {
      el.addEventListener('click', () => fireChoice(Number(el.dataset.quiz)));
      if (el.tagName && el.tagName.toLowerCase() === 'g') {
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            fireChoice(Number(el.dataset.quiz));
          }
        });
      }
    });
    container.querySelector('#btn-tsumego-stepup')?.addEventListener('click', () => {
      if (onStepUp) onStepUp();
    });
    container.querySelector('#btn-ev-skip').onclick = () => onResolve({ action: 'leave' });
  } else if (event.id === 'cracked_goke') {
    const hasUpgradable = run.deck.some(c => !c.upgraded);
    const canTrade = run.maxHearts > 2 && hasUpgradable;
    const canMend = run.gold >= 40 && run.maxHearts < 7;
    container.innerHTML = `
      <div class="panel event-rich-panel">
        ${emblemHtml}
        <h2 class="panel-title">${event.title}</h2>
        <p class="panel-sub">${event.text}</p>
        <div class="pillar-box" style="max-width:580px;margin:0 auto 14px;text-align:center;">
          <strong>Kintsugi Forge Offering</strong>
          Vitality: <b>${run.hearts}/${run.maxHearts}</b> <img class="inline-heart-img" src="./assets/ui/heart_full.webp" alt="Hearts" /> · Gold: <b>${run.gold}g</b>. Sacrifice vitality to sharpen two scrolls, mend the bowl in gold, or salvage its shards:
        </div>
        <div class="cta-row">
          <button class="btn primary" id="btn-ev-trade" ${canTrade ? '' : 'disabled'}>−1 Max ♥ → Upgrade 2 Cards (+)</button>
          <button class="btn cyan" id="btn-ev-mend" ${canMend ? '' : 'disabled'}>40g → Mend Bowl (+1 Max ♥)</button>
          <button class="btn" id="btn-ev-leave">Salvage Shards (+20g)</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-ev-trade').onclick = () => onResolve({ action: 'cracked_goke_trade' });
    container.querySelector('#btn-ev-mend').onclick = () => onResolve({ action: 'cracked_goke_mend' });
    container.querySelector('#btn-ev-leave').onclick = () => onResolve({ action: 'cracked_goke_salvage' });
  } else if (event.id === 'obsidian_forge') {
    const canBlood = run.hearts > 1;
    const hasUpgradable = run.deck.some(c => !c.upgraded);
    const canGoldUpgrade = run.gold >= 60 && hasUpgradable;
    container.innerHTML = `
      <div class="panel event-rich-panel">
        ${emblemHtml}
        <h2 class="panel-title">${event.title}</h2>
        <p class="panel-sub">${event.text}</p>
        <div class="pillar-box" style="max-width:580px;margin:0 auto 14px;text-align:center;">
          <strong>Molten Basalt Crucible</strong>
          Vitality: <b>${run.hearts}/${run.maxHearts}</b> <img class="inline-heart-img" src="./assets/ui/heart_full.webp" alt="Hearts" /> · Gold: <b>${run.gold}g</b>. Choose one crucible bargain:
        </div>
        <div class="cta-row">
          <button class="btn danger" id="btn-forge-blood" ${canBlood ? '' : 'disabled'}>−1 ♥ → Forged Rare+ Card</button>
          <button class="btn primary" id="btn-forge-gold" ${canGoldUpgrade ? '' : 'disabled'}>60g → Upgrade a Card (+)</button>
          <button class="btn" id="btn-forge-leave">Salvage +20g &amp; Leave</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-forge-blood').onclick = () => onResolve({ action: 'forge_blood' });
    container.querySelector('#btn-forge-gold').onclick = () => onResolve({ action: 'forge_upgrade' });
    container.querySelector('#btn-forge-leave').onclick = () => onResolve({ action: 'forge_salvage' });
  } else if (event.id === 'relic_peddler') {
    const canBuyCharm = run.gold >= 45;
    const hasCharmsLeft = run.availableCharms.length > 0;
    const scrollDef = CARDS[peddlerScroll] || CARDS.forked_atari;
    const needsHeal = run.hearts < run.maxHearts;
    container.innerHTML = `
      <div class="panel event-rich-panel">
        ${emblemHtml}
        <h2 class="panel-title">${event.title}</h2>
        <p class="panel-sub">${event.text}</p>
        <div class="pillar-box" style="max-width:600px;margin:0 auto 14px;text-align:center;">
          <strong>Lantern Peddler's Pack</strong>
          Gold: <b>${run.gold}g</b> · Highlighted Scroll: <b>${scrollDef.name}+</b> — ${scrollDef.upDesc}
        </div>
        <div class="cta-row">
          <button class="btn primary" id="btn-peddler-charm" ${canBuyCharm ? '' : 'disabled'}>45g → ${hasCharmsLeft ? 'Go Charm' : 'Forged Rare+ Card'}</button>
          <button class="btn cyan" id="btn-peddler-scroll">Claim ${scrollDef.name}+</button>
          <button class="btn" id="btn-peddler-rest">${needsHeal ? 'Rest &amp; Heal +2 ♥' : 'Rest (+20g)'}</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-peddler-charm').onclick = () => onResolve({ action: 'peddler_charm' });
    container.querySelector('#btn-peddler-scroll').onclick = () => onResolve({ action: 'peddler_scroll', cardId: scrollDef.id });
    container.querySelector('#btn-peddler-rest').onclick = () => onResolve({ action: 'peddler_rest' });
  } else {
    container.innerHTML = `
      <div class="panel event-rich-panel">
        ${emblemHtml}
        <h2 class="panel-title">${event.title}</h2>
        <p class="panel-sub">${event.text}</p>
        <div class="pillar-box" style="max-width:560px;margin:0 auto 14px;text-align:center;">
          <strong>9-Dan Master's Lesson</strong>
          Choose one blessing for your ${run.deck.length}-card technique deck, or bow respectfully and continue your descent.
        </div>
        <div class="cta-row">
          <button class="btn primary" id="btn-ev-dup">Duplicate a Card in Your Deck</button>
          <button class="btn cyan" id="btn-ev-trans">Transform a Card into a Rare</button>
          <button class="btn" id="btn-ev-leave">Bow and Depart</button>
        </div>
      </div>
    `;
    container.querySelector('#btn-ev-dup').onclick = () => onResolve({ action: 'duplicate' });
    container.querySelector('#btn-ev-trans').onclick = () => onResolve({ action: 'transform' });
    container.querySelector('#btn-ev-leave').onclick = () => onResolve({ action: 'leave' });
  }
}

export function renderSettingsModal(container, { meta, inRun, forceMaster, rendererBackend = 'webgpu', onUpdateMeta, onReplayTutorial, onAbandonRun, onClose }) {
  const musicOn = meta.musicEnabled !== false;
  const gpuLabel = rendererBackend === 'webgpu' ? 'WebGPU Hardware' : 'Canvas2D High-DPI';
  container.innerHTML = `
    <div class="panel" style="max-width:580px;">
      <h2 class="panel-title">SETTINGS &amp; RULES</h2>
      <div class="pillars-grid" style="grid-template-columns:1fr;">
        <div class="pillar-box">
          <strong>Touch Confirmation Mode (iPad Precision)</strong>
          Current: <b>${meta.confirmTap.toUpperCase()}</b> — Auto uses two-step tap preview on touchscreens and instant click on mouse/Apple Pencil.
          <div class="cta-row" style="margin-top:8px;">
            <button class="btn ${meta.confirmTap === 'auto' ? 'primary' : ''}" data-ct="auto">AUTO</button>
            <button class="btn ${meta.confirmTap === 'always' ? 'primary' : ''}" data-ct="always">ALWAYS</button>
            <button class="btn ${meta.confirmTap === 'off' ? 'primary' : ''}" data-ct="off">OFF</button>
          </div>
        </div>
        <div class="pillar-box">
          <strong>Visual Assists, Sound &amp; Soundtrack</strong>
          <div class="cta-row" style="margin-top:8px;">
            <button class="btn ${meta.assistMode && !forceMaster ? 'cyan' : ''}" id="set-assist" ${forceMaster ? 'disabled' : ''}>${forceMaster ? 'MASTER LOCKED' : (meta.assistMode ? 'ASSISTS: ON' : 'MASTER MODE')}</button>
            <button class="btn" id="set-mute">${meta.muted ? 'SOUND OFF' : 'SOUND ON'}</button>
            <button class="btn ${musicOn && !meta.muted ? 'cyan' : ''}" id="set-music" ${meta.muted ? 'disabled' : ''}>${musicOn ? 'MUSIC: ON' : 'MUSIC: OFF'}</button>
          </div>
        </div>
        <div class="pillar-box" style="text-align:center;">
          <strong>Renderer Engine</strong>
          Active Graphics Pipeline: <b>${gpuLabel}</b> · 100% Offline iPad PWA
        </div>
      </div>
      <div class="cta-row">
        <button class="btn cyan" id="set-replay-tut">REPLAY TUTORIAL</button>
        ${inRun ? `<button class="btn danger" id="set-abandon">ABANDON RUN</button>` : ''}
        <button class="btn primary" id="set-close">RESUME</button>
      </div>
    </div>
  `;
  container.querySelectorAll('[data-ct]').forEach(b => {
    b.onclick = () => { meta.confirmTap = b.dataset.ct; onUpdateMeta(); };
  });
  container.querySelector('#set-assist')?.addEventListener('click', () => {
    if (!forceMaster) { meta.assistMode = !meta.assistMode; onUpdateMeta(); }
  });
  container.querySelector('#set-mute').onclick = () => { meta.muted = !meta.muted; onUpdateMeta(); };
  container.querySelector('#set-music').onclick = () => { meta.musicEnabled = !(meta.musicEnabled !== false); onUpdateMeta(); };
  container.querySelector('#set-replay-tut').onclick = onReplayTutorial;
  container.querySelector('#set-abandon')?.addEventListener('click', onAbandonRun);
  container.querySelector('#set-close').onclick = onClose;
}

export function renderRunEnd(container, { won, run, onNewRun, onTitle }) {
  const modeLabel = run.difficulty === 'dan' ? 'Dan Challenge' : 'Standard';
  const seedBadge = run.seedCode ? ` · Seed: ${run.seedCode}` : '';
  container.innerHTML = `
    <div class="panel title-hero">
      <div class="grad-emblem-wrap">
        <img class="grad-emblem" src="./assets/bowls/${run.bowlId}.webp" alt="${BOWLS[run.bowlId].name}" draggable="false" />
      </div>
      <h1 class="panel-title" style="color:${won ? '#ffe27a' : '#ff6c78'};">${won ? 'SOVEREIGN SHATTERED!' : 'DESCENT ENDED'}</h1>
      <p class="panel-sub">${won ? 'You conquered all 12 floors and broke the Obsidian Sanctum using Pure Go Liberties!' : `Fell on Floor ${Math.max(1, run.currentFloor)} / 12 — sharpen your Sente and descend again!`}</p>
      <div class="pillars-grid" style="${fourColGridStyle()}">
        <div class="pillar-box"><strong>Bowl &amp; Mode</strong>${BOWLS[run.bowlId].name} (${modeLabel}${seedBadge})</div>
        <div class="pillar-box"><strong>Floors &amp; Turns</strong>${run.stats.floorsCleared} / 12 · ${run.stats.totalTurns} Turns · ${run.hearts}/${run.maxHearts} ♥</div>
        <div class="pillar-box"><strong>Stones Captured</strong>${run.stats.totalCaptures} (Best: ×${run.stats.bestSingleCapture})</div>
        <div class="pillar-box"><strong>Sente Denials</strong>${run.stats.totalSente}</div>
      </div>
      <div class="cta-row">
        <button id="btn-end-again" class="btn primary">NEW DESCENT</button>
        <button id="btn-end-title" class="btn">TITLE SCREEN</button>
      </div>
    </div>
  `;
  container.querySelector('#btn-end-again').onclick = onNewRun;
  container.querySelector('#btn-end-title').onclick = onTitle;
}
