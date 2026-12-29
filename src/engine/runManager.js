/**
 * Stone Breaker — 3-Act Canonical 12-Floor Planar Branching DAG & Run Manager.
 * Matches docs/04-bowls-charms-and-runs.md §3 verbatim (0 crossed edges, exact node pools).
 */

import { BOWLS, CARDS, CHARMS, ENCOUNTERS, MYSTERY_EVENTS, STARTER_DECK, TSUMEGO_VAULT } from './content.js';

const SAVE_KEY = 'stoneBreaker_savedRun_v1';
const META_KEY = 'stoneBreaker_meta_v1';

// Unambiguous 31-char Cruise Seed alphabet (omits 0/O/1/I/L)
export const SEED_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function normalizeSeedCode(raw) {
  if (typeof raw !== 'string') return '';
  let out = '';
  const up = raw.toUpperCase();
  for (let i = 0; i < up.length && out.length < 4; i++) {
    if (SEED_ALPHABET.includes(up[i])) out += up[i];
  }
  return out;
}

export function generateRandomSeedCode() {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)];
  }
  return out;
}

export function seedNumberToCode(num) {
  let v = (num >>> 0) || 1;
  let out = '';
  for (let i = 0; i < 4; i++) {
    out = SEED_ALPHABET[v % SEED_ALPHABET.length] + out;
    v = Math.floor(v / SEED_ALPHABET.length);
  }
  return out;
}

// Deterministic FNV-1a 32-bit stateless sub-seed mixer
export function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const p of parts) {
    const str = String(p ?? '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0x9e;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createSubRng(baseSeed, ...parts) {
  return createRng(hashSeed(baseSeed >>> 0, ...parts));
}

// Deterministic Mulberry32 PRNG for reproducible runs
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWith(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Generates the canonical 12-floor planar branching DAG (docs/04 §3):
 * Floors 1–4 (Act I), 5–8 (Act II), 9–12 (Act III).
 * Strictly planar (zero crossing edges), in-degree >= 1, out-degree >= 1.
 */
export function generateDungeonMap(seed = Date.now(), showcaseOrder = false) {
  const rng = createRng(seed);
  const pools = [
    { floor: 1, act: 1, types: ['combat', 'combat'], permute: false },
    { floor: 2, act: 1, types: ['combat', 'elite', 'event'], permute: true },
    { floor: 3, act: 1, types: ['shrine', 'combat', 'merchant'], permute: true },
    { floor: 4, act: 1, types: ['boss'], permute: false },
    { floor: 5, act: 2, types: ['combat', 'combat', 'combat'], permute: false },
    { floor: 6, act: 2, types: ['merchant', 'combat', 'event'], permute: true },
    { floor: 7, act: 2, types: ['shrine', 'elite', 'combat'], permute: true },
    { floor: 8, act: 2, types: ['boss'], permute: false },
    { floor: 9, act: 3, types: ['combat', 'event', 'combat'], permute: true },
    { floor: 10, act: 3, types: ['merchant', 'combat', 'elite'], permute: true },
    { floor: 11, act: 3, types: ['shrine', 'elite'], permute: true },
    { floor: 12, act: 3, types: ['boss'], permute: false },
  ];

  const actCombats = {
    1: shuffleWith(ENCOUNTERS.filter(e => e.act === 1 && e.tier === 'combat').map(e => e.id), rng),
    2: shuffleWith(ENCOUNTERS.filter(e => e.act === 2 && e.tier === 'combat').map(e => e.id), rng),
    3: shuffleWith(ENCOUNTERS.filter(e => e.act === 3 && e.tier === 'combat').map(e => e.id), rng),
  };
  const actCursor = { 1: 0, 2: 0, 3: 0 };
  const pickActCombat = (act) => {
    const pool = actCombats[act];
    const id = pool[actCursor[act] % pool.length];
    actCursor[act]++;
    return id;
  };
  const actElite = { 1: 'a1_elite', 2: 'a2_elite', 3: 'a3_elite' };
  const actBoss = { 1: 'a1_boss', 2: 'a2_boss', 3: 'a3_boss' };

  const floors = pools.map(spec => {
    const types = (spec.permute && !showcaseOrder) ? shuffleWith(spec.types, rng) : spec.types.slice();
    return types.map((type, lane) => {
      let encounterId = null;
      let symmetry = 0;
      if (type === 'combat') {
        encounterId = showcaseOrder && spec.floor === 1 ? 'a1_c1' : pickActCombat(spec.act);
        symmetry = showcaseOrder ? 0 : Math.floor(rng() * 8);
      } else if (type === 'elite') {
        encounterId = actElite[spec.act];
        symmetry = showcaseOrder ? 0 : Math.floor(rng() * 8);
      } else if (type === 'boss') {
        encounterId = actBoss[spec.act];
        symmetry = 0;
      }
      return {
        id: `f${spec.floor}_l${lane}`,
        floor: spec.floor,
        act: spec.act,
        lane,
        lanesOnFloor: types.length,
        type,
        encounterId,
        symmetry,
        next: [],
        visited: false,
      };
    });
  });

  // Wire strictly planar non-crossing outgoing edges
  for (let fIdx = 0; fIdx < floors.length - 1; fIdx++) {
    const cur = floors[fIdx];
    const nxt = floors[fIdx + 1];
    if (cur.length === 2 && nxt.length === 3) {
      cur[0].next.push(nxt[0].id, nxt[1].id);
      cur[1].next.push(nxt[1].id, nxt[2].id);
    } else if (cur.length === 3 && nxt.length === 3) {
      for (let i = 0; i < 3; i++) cur[i].next.push(nxt[i].id);
      // Adjacent pair (0,1): pick 0->1 OR 1->0 (never both -> 0 crossings)
      if (rng() < 0.5) cur[0].next.push(nxt[1].id); else cur[1].next.push(nxt[0].id);
      // Adjacent pair (1,2): pick 1->2 OR 2->1 (never both -> 0 crossings)
      if (rng() < 0.5) cur[1].next.push(nxt[2].id); else cur[2].next.push(nxt[1].id);
    } else if (cur.length === 3 && nxt.length === 2) {
      cur[0].next.push(nxt[0].id);
      cur[1].next.push(nxt[0].id, nxt[1].id);
      cur[2].next.push(nxt[1].id);
    } else if (nxt.length === 1) {
      for (const n of cur) n.next.push(nxt[0].id);
    } else if (cur.length === 1) {
      for (const target of nxt) cur[0].next.push(target.id);
    }
  }

  return floors;
}

export function loadMeta() {
  const defaults = {
    tutorialDone: localStorage.getItem('stoneBreaker_tutorialDone') === 'true',
    runsPlayed: 0,
    runsWon: 0,
    bestMultiCapture: 0,
    assistMode: true,
    confirmTap: 'auto', // 'auto' | 'always' | 'off'
    muted: false,
    musicEnabled: true,
    shownHints: {},
    bowlMedals: {},
  };
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        shownHints: { ...defaults.shownHints, ...(parsed?.shownHints || {}) },
        bowlMedals: { ...(parsed?.bowlMedals || {}) },
      };
    }
  } catch {}
  return defaults;
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(meta));
    localStorage.setItem('stoneBreaker_tutorialDone', meta.tutorialDone ? 'true' : 'false');
  } catch {}
}

export function loadSavedRun() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const run = JSON.parse(raw);
    if (run && typeof run === 'object') {
      if (!run.seedCode) run.seedCode = seedNumberToCode(run.seed || 1);
      if (!Array.isArray(run.seenTsumegoIds)) run.seenTsumegoIds = [];
      if (!run.merchantRerollCounts || typeof run.merchantRerollCounts !== 'object') {
        run.merchantRerollCounts = {};
      }
    }
    return run;
  } catch {
    return null;
  }
}

export function saveRunState(run) {
  try {
    if (!run) localStorage.removeItem(SAVE_KEY);
    else localStorage.setItem(SAVE_KEY, JSON.stringify(run));
  } catch {}
}

export function createNewRun(bowlId = 'kaya', seedOrCode = null, difficulty = 'standard') {
  let seed;
  let seedCode;
  if (typeof seedOrCode === 'number' && Number.isFinite(seedOrCode)) {
    seed = seedOrCode >>> 0;
    seedCode = seedNumberToCode(seed);
  } else if (typeof seedOrCode === 'string') {
    const norm = normalizeSeedCode(seedOrCode);
    seedCode = norm || generateRandomSeedCode();
    seed = hashSeed('SB_SEED', seedCode);
  } else {
    seedCode = generateRandomSeedCode();
    seed = hashSeed('SB_SEED', seedCode);
  }
  const rng = createRng(seed);
  const bowl = BOWLS[bowlId] || BOWLS.kaya;
  const isDan = difficulty === 'dan';
  const maxHearts = isDan ? Math.max(3, bowl.maxHearts - 1) : bowl.maxHearts;
  const baseDeck = bowl.starterDeck || STARTER_DECK;
  const deck = baseDeck.map(cid => ({ cardId: cid, upgraded: false }));
  for (const ec of bowl.extraCards) deck.push({ cardId: ec, upgraded: false });

  const charmPool = shuffleWith(Object.keys(CHARMS), rng);
  const charms = [];
  for (let i = 0; i < bowl.startCharms; i++) {
    if (charmPool.length) charms.push(charmPool.pop());
  }

  return {
    seed,
    seedCode,
    difficulty: isDan ? 'dan' : 'standard',
    bowlId: bowl.id,
    hearts: maxHearts,
    maxHearts,
    gold: bowl.startGold,
    deck,
    charms,
    availableCharms: charmPool,
    floors: generateDungeonMap(seed),
    currentNodeId: null, // null -> choose Floor 1 lane 0 or 1
    currentFloor: 0,
    act: 1,
    purgeCount: 0,
    shrinePurgeUsedAct: {},
    seenTsumegoIds: [],
    merchantRerollCounts: {},
    stats: {
      floorsCleared: 0,
      totalTurns: 0,
      totalCaptures: 0,
      totalSente: 0,
      bestSingleCapture: 0,
    },
  };
}

export function getReachableNodeIds(run) {
  if (!run.currentNodeId) {
    return new Set(run.floors[0].map(n => n.id));
  }
  const cur = findNode(run, run.currentNodeId);
  if (!cur) return new Set();
  return new Set(cur.next);
}

export function findNode(run, nodeId) {
  for (const row of run.floors) {
    for (const n of row) {
      if (n.id === nodeId) return n;
    }
  }
  return null;
}

export function rollCardOffers(run, { tier = 'combat', contextKey = 'default' } = {}) {
  const rng = createSubRng(run?.seed ?? 1, 'draft', contextKey, tier);
  const count = run.charms.includes('carvers_chisel') ? 4 : 3;
  let pool = Object.keys(CARDS);
  if (tier === 'elite') {
    pool = pool.filter(id => CARDS[id].rarity === 'uncommon' || CARDS[id].rarity === 'rare');
  }
  const shuffled = shuffleWith(pool, rng);
  return shuffled.slice(0, count).map(cardId => ({ cardId, upgraded: false }));
}

export function rollMerchantStock(run, contextKey = 'default', rerollIdx = 0) {
  const rng = createSubRng(run?.seed ?? 1, 'merchant', contextKey, rerollIdx);
  const rares = Object.keys(CARDS).filter(id => CARDS[id].rarity === 'rare');
  const others = Object.keys(CARDS).filter(id => CARDS[id].rarity !== 'rare');
  const rarePick = rares[Math.floor(rng() * rares.length)];
  const otherPicks = shuffleWith(others, rng).slice(0, 3);
  const cards = shuffleWith([rarePick, ...otherPicks], rng).map(cardId => {
    const def = CARDS[cardId];
    const price = def.rarity === 'rare' ? 135 : (def.rarity === 'uncommon' ? 85 : 55);
    return { cardId, upgraded: false, price, sold: false };
  });

  const avail = run.availableCharms.filter(id => !run.charms.includes(id));
  const charmIds = shuffleWith(avail, rng).slice(0, 3);
  const charms = charmIds.map(id => ({ charmId: id, price: CHARMS[id].price, sold: false }));

  const basePurge = 75 + run.purgeCount * 25;
  const purgeCost = run.charms.includes('lantern_clarity') ? Math.floor(basePurge * 0.5) : basePurge;
  const rerollCost = BOWLS[run.bowlId].freeRerolls ? 0 : 25;

  return { cards, charms, purgeCost, rerollCost, purgedThisVisit: false };
}

export function rollMysteryEvent(run, contextKey = 'default') {
  const rng = createSubRng(run?.seed ?? 1, 'event', contextKey);
  const idx = Math.floor(rng() * MYSTERY_EVENTS.length);
  return MYSTERY_EVENTS[idx];
}

export function pickTsumegoPuzzle(run, nodeId = 'demo', tier = 'normal', activeAct = null) {
  const baseAct = Math.max(1, Math.min(3, activeAct || run?.act || 1));
  const targetAct = tier === 'hard' ? 3 : baseAct;
  const seen = new Set(run?.seenTsumegoIds || []);
  const actPool = TSUMEGO_VAULT.filter(p => p.act === targetAct);
  const unseen = actPool.filter(p => !seen.has(p.id));
  const pool = unseen.length ? unseen : actPool;
  const rng = createSubRng(run?.seed ?? 1, nodeId || 'demo', tier === 'hard' ? 'tsumego_hard' : 'tsumego_normal');
  return pool[Math.floor(rng() * pool.length)] || TSUMEGO_VAULT[0];
}

export function rollPeddlerScroll(run, nodeId = 'default') {
  const rng = createSubRng(run?.seed ?? 1, nodeId || 'default', 'peddler_scroll');
  const uncommons = Object.keys(CARDS).filter(id => CARDS[id].rarity === 'uncommon');
  const pick = uncommons[Math.floor(rng() * uncommons.length)] || 'forked_atari';
  return { cardId: pick, upgraded: true };
}

export function rollSeededRareCard(run, nodeId = 'default', salt = 'event_reward', upgraded = false) {
  const rng = createSubRng(run?.seed ?? 1, nodeId || 'default', salt);
  const rares = Object.keys(CARDS).filter(id => CARDS[id].rarity === 'rare');
  const pick = rares[Math.floor(rng() * rares.length)] || 'chain_lightning';
  return { cardId: pick, upgraded: Boolean(upgraded) };
}

export function getEncounterById(id) {
  return ENCOUNTERS.find(e => e.id === id) || ENCOUNTERS[0];
}
