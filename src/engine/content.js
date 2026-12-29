/**
 * Stone Breaker — Canonical Content Catalog.
 * 26 Magic Cards, 8 Enchanted Go Bowls, 16 Go Charms, 20 Encounters (3 Acts, 3 Elites, 3 Bosses),
 * 12 Minimax-Certified 5x5 Tsumego Vault Puzzles & 5 Mystery Shrine Events (1:1 with sim/content.py).
 */

import { BLACK, CRACKED, WHITE, GoBoard } from './goBoard.js';

export const CARDS = {
  // --- Starter / Core ---
  double_move: {
    id: 'double_move', name: 'Double Move', cost: 2, upgradedCost: 1,
    rarity: 'common', archetype: 'tempo', exhaust: false, target: 'instant',
    icon: '⚪⚪',
    desc: 'Gain +1 extra Free White Stone this turn.',
    upDesc: 'Gain +1 extra Free White Stone this turn.',
  },
  bomb_stone: {
    id: 'bomb_stone', name: 'Bomb Stone', cost: 1, upgradedCost: 0,
    rarity: 'common', archetype: 'sacrifice', exhaust: false, target: 'instant',
    icon: '💣',
    desc: 'Infuse (Throw-In): Blasts 4 non-Crown walls at 0 libs or capture (0 ♥ loss).',
    upDesc: 'Infuse (Throw-In): Blasts 4 non-Crown walls at 0 libs/capture (0 ♥). Draw 1.',
  },
  ladder_maker: {
    id: 'ladder_maker', name: 'Ladder Maker', cost: 1, upgradedCost: 0,
    rarity: 'common', archetype: 'tempo', exhaust: false, target: 'atari_empty',
    icon: '🪜',
    desc: 'Place a White stone putting Black in Atari. Auto-pursues if it flees.',
    upDesc: 'Place a White stone putting Black in Atari. Auto-pursues up to 2 escapes.',
  },
  push_stone: {
    id: 'push_stone', name: 'Push Stone', cost: 1, upgradedCost: 0,
    rarity: 'common', archetype: 'tempo', exhaust: false, target: 'push_two_step',
    icon: '💨',
    desc: 'Slide any single non-Crown stone 1 intersection into an empty spot.',
    upDesc: 'Slide any single non-Crown stone 1 intersection into an empty spot.',
  },
  ko_breaker: {
    id: 'ko_breaker', name: 'Ko Breaker', cost: 1, upgradedCost: 0,
    rarity: 'common', archetype: 'shape', exhaust: false, target: 'instant',
    icon: '⛓️',
    desc: 'Ignore Ko this turn. Retaking a Ko grants +1 Energy and Draw 1.',
    upDesc: 'Ignore Ko this turn. Retaking a Ko grants +1 Energy and Draw 1.',
  },
  calm_breath: {
    id: 'calm_breath', name: 'Calm Breath', cost: 0, upgradedCost: 0,
    rarity: 'common', archetype: 'tempo', exhaust: false, target: 'instant',
    icon: '🌬️',
    desc: 'Draw 1 card. If you triggered Sente Denial this turn, +1 Energy (1/turn).',
    upDesc: 'Draw 2 cards. If you triggered Sente Denial this turn, +1 Energy (1/turn).',
  },

  // --- Storm & Chain-Atari ---
  chain_lightning: {
    id: 'chain_lightning', name: 'Chain Lightning', cost: 2, upgradedCost: 1,
    rarity: 'rare', archetype: 'storm', exhaust: false, target: 'instant',
    icon: '⚡',
    desc: 'This turn, capturing Black shatters all other non-Crown groups in Atari.',
    upDesc: 'This turn, capturing Black shatters all other non-Crown groups in Atari.',
  },
  forked_atari: {
    id: 'forked_atari', name: 'Forked Atari', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'storm', exhaust: false, target: 'empty',
    icon: '🔱',
    desc: 'Place a White stone. If it puts ≥2 Black groups in Atari, Draw 2 & +1 Energy.',
    upDesc: 'Place a White stone. If it puts ≥2 Black groups in Atari, Draw 2 & +2 Energy.',
  },
  liberty_drain: {
    id: 'liberty_drain', name: 'Liberty Drain', cost: 2, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'storm', exhaust: false, target: 'empty_any',
    icon: '🌀',
    desc: 'Place a 1-turn Void Spark on an empty spot (blocks Black liberties only).',
    upDesc: 'Place a 1-turn Void Spark on an empty spot (blocks Black liberties only).',
  },
  thunder_clap: {
    id: 'thunder_clap', name: 'Thunder Clap', cost: 2, upgradedCost: 1,
    rarity: 'rare', archetype: 'storm', exhaust: false, target: 'empty',
    icon: '🌩️',
    desc: 'Place White stone. On Sente Denial, drop Void Sparks on all Black groups.',
    upDesc: 'Place White stone. On Sente Denial, drop Void Sparks on all Black groups.',
  },
  surge_stone: {
    id: 'surge_stone', name: 'Surge Stone', cost: 1, upgradedCost: 1,
    rarity: 'common', archetype: 'storm', exhaust: false, target: 'instant',
    icon: '💠',
    desc: 'Infuse: When this stone helps capture Black, gain +1 Energy and Draw 1.',
    upDesc: 'Infuse: When this stone helps capture Black, gain +2 Energy and Draw 1.',
  },

  // --- Sacrifice & Demolition ---
  snapback_trap: {
    id: 'snapback_trap', name: 'Snapback Trap', cost: 1, upgradedCost: 0,
    rarity: 'uncommon', archetype: 'sacrifice', exhaust: false, target: 'snapback_bait',
    icon: '🪤',
    desc: 'Place 1-lib decoy (0 ♥ loss). If captured, auto-drop a free White (ignores Ko).',
    upDesc: 'Place 1-lib decoy (0 ♥ loss). If captured, auto-drop a free White (ignores Ko).',
  },
  warikomi_wedge: {
    id: 'warikomi_wedge', name: 'Warikomi Wedge', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'sacrifice', exhaust: false, target: 'warikomi',
    icon: '🗡️',
    desc: 'Throw-In between ≥2 Black stones (0 ♥ loss); Stun adjacent Black groups (1T).',
    upDesc: 'Throw-In between ≥2 Black stones (0 ♥ loss), Stun adjacent Black & Draw 1.',
  },
  shatter_eye: {
    id: 'shatter_eye', name: 'Shatter Eye', cost: 2, upgradedCost: 1,
    rarity: 'rare', archetype: 'sacrifice', exhaust: true, target: 'black_eye',
    icon: '👁️‍🗨️',
    desc: 'Target a Black True Eye to destroy 1 adjacent non-Crown wall stone. Exhaust.',
    upDesc: 'Target a Black True Eye to destroy 1 adjacent non-Crown wall stone.',
  },
  martyrs_seal: {
    id: 'martyrs_seal', name: "Martyr's Seal", cost: 1, upgradedCost: 1,
    rarity: 'common', archetype: 'sacrifice', exhaust: false, target: 'instant',
    icon: '🛡️',
    desc: 'This turn, captured White stones deal 0 ♥ loss and grant +1 Energy next turn.',
    upDesc: 'Captured White stones deal 0 ♥ loss this turn; +1 Energy & Draw 1 next turn.',
  },
  crumble_core: {
    id: 'crumble_core', name: 'Crumble Core', cost: 3, upgradedCost: 2,
    rarity: 'rare', archetype: 'sacrifice', exhaust: true, target: 'white_stone',
    icon: '🌋',
    desc: 'Sacrifice 1 White stone to shatter ≤2 adjacent non-Crown Black stones. Exhaust.',
    upDesc: 'Sacrifice 1 White stone to shatter ≤2 adjacent non-Crown Black stones. Exhaust.',
  },

  // --- Tempo & Manipulation ---
  net_snare: {
    id: 'net_snare', name: 'Geta Net Snare', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'tempo', exhaust: false, target: 'net_target',
    icon: '🕸️',
    desc: 'Target a 1-stone Black group (2 libs): drop Void Sparks blocking its escape.',
    upDesc: 'Target a 1–2 stone Black group (2 libs): drop Void Sparks blocking its escape.',
  },
  phantom_swap: {
    id: 'phantom_swap', name: 'Phantom Swap', cost: 2, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'tempo', exhaust: false, target: 'swap_two_step',
    icon: '🔁',
    desc: 'Swap 1 White stone with an orthogonally adjacent non-Crown Black stone.',
    upDesc: 'Swap 1 White stone with an orthogonally adjacent non-Crown Black stone.',
  },
  sente_stride: {
    id: 'sente_stride', name: 'Sente Stride', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'tempo', exhaust: false, target: 'instant',
    icon: '🪽',
    desc: 'Draw 2 cards. On Sente Denial this turn, +1 Free White Stone (1/turn).',
    upDesc: 'Draw 3 cards. On Sente Denial this turn, +1 Free White Stone (1/turn).',
  },
  time_freeze: {
    id: 'time_freeze', name: 'Time Freeze', cost: 2, upgradedCost: 1,
    rarity: 'rare', archetype: 'tempo', exhaust: true, target: 'black_group',
    icon: '❄️',
    desc: 'Freeze a Black group for 2 turns (cancels intents). Exhaust.',
    upDesc: 'Freeze a Black group for 2 turns (cancels intents). Exhaust.',
  },

  // --- Shape & Ko ---
  ko_provocation: {
    id: 'ko_provocation', name: 'Ko Provocation', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'shape', exhaust: false, target: 'empty',
    icon: '⚖️',
    desc: 'Place a White stone. If it creates Ko or Atari, Draw 2 cards.',
    upDesc: 'Place a White stone. If it creates Ko or Atari, Draw 2 cards & +1 Energy.',
  },
  anchor_stone: {
    id: 'anchor_stone', name: 'Anchor Stone', cost: 1, upgradedCost: 1,
    rarity: 'uncommon', archetype: 'shape', exhaust: false, target: 'instant',
    icon: '⚓',
    desc: 'Infuse: Next White stone is Indestructible for 2 turns (even at 0 liberties).',
    upDesc: 'Infuse: Next White stone is Indestructible for 3 turns (even at 0 liberties).',
  },
  hoshi_awakening: {
    id: 'hoshi_awakening', name: 'Hoshi Awakening', cost: 1, upgradedCost: 1,
    rarity: 'rare', archetype: 'shape', exhaust: true, target: 'hoshi_empty',
    icon: '⭐',
    desc: 'Place a White stone on any empty Star Point (Hoshi). +2 Energy & Draw 2. Exhaust.',
    upDesc: 'Place a White stone on any empty Star Point (Hoshi). +3 Energy & Draw 2. Exhaust.',
  },
  tigers_bite: {
    id: 'tigers_bite', name: "Tiger's Bite", cost: 1, upgradedCost: 0,
    rarity: 'common', archetype: 'shape', exhaust: false, target: 'tigers_jaw',
    icon: '🐯',
    desc: "On White Tiger's Mouth jaw: place a free stone OR stun adjacent Black & Draw 2.",
    upDesc: "On White Tiger's Mouth jaw: place a free stone OR stun adjacent Black & Draw 2.",
  },
  bamboo_fortress: {
    id: 'bamboo_fortress', name: 'Bamboo Fortress', cost: 1, upgradedCost: 0,
    rarity: 'uncommon', archetype: 'shape', exhaust: false, target: 'instant',
    icon: '🎋',
    desc: 'If you control a Bamboo Joint, gain +1 Energy (1/turn) and heal +1 ♥ (1/floor).',
    upDesc: 'If you control a Bamboo Joint, gain +1 Energy (1/turn) and heal +1 ♥ (1/floor).',
  },
  grand_symmetry: {
    id: 'grand_symmetry', name: 'Grand Symmetry', cost: 2, upgradedCost: 1,
    rarity: 'rare', archetype: 'shape', exhaust: true, target: 'instant',
    icon: '☯️',
    desc: 'Mirror your next White placement across center E5 if empty & legal. Exhaust.',
    upDesc: 'Mirror your next White placement across center E5 if empty & legal. Exhaust.',
  },
};

export const STARTER_DECK = [
  'double_move', 'bomb_stone', 'ladder_maker', 'push_stone', 'ko_breaker', 'calm_breath',
];

export const BOWLS = {
  kaya: {
    id: 'kaya', name: 'Kaya Wood Bowl',
    tag: 'Balanced · 5 ♥ · 3 Energy · +50g',
    desc: 'Warm golden hinoki bowl. Clean baseline deck for reading Sente & Liberties.',
    accent: '#d8a657', rim: '#8f5d2b',
    starterDeck: ['double_move', 'bomb_stone', 'ladder_maker', 'push_stone', 'ko_breaker', 'calm_breath'],
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 50, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  obsidian: {
    id: 'obsidian', name: 'Obsidian Bowl',
    tag: '+1 Max Energy · −1 Max ♥ · Starts w/ Forked Atari & Surge',
    desc: 'Volcanic caldera bowl built for explosive 4-Energy storm & Atari combos.',
    accent: '#ff5d38', rim: '#2b1822',
    starterDeck: ['double_move', 'bomb_stone', 'forked_atari', 'surge_stone', 'push_stone', 'calm_breath'],
    maxHearts: 4, maxEnergy: 4, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  jade: {
    id: 'jade', name: 'Jade Lotus Bowl',
    tag: 'Start w/ 2 Charms · Tiger’s Bite & Bamboo · −1 ♥',
    desc: 'Imperial emerald lotus bowl. Shape-synergy & relic buildcraft from Floor 1.',
    accent: '#4de6b8', rim: '#1a6654',
    starterDeck: ['double_move', 'bomb_stone', 'tigers_bite', 'bamboo_fortress', 'push_stone', 'calm_breath'],
    maxHearts: 4, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 2,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 1, forceMaster: false,
  },
  twin_stone: {
    id: 'twin_stone', name: 'Twin-Stone Bowl',
    tag: '+Double Move & +Bomb · −1 ♥ · −1 Turn-1 Energy',
    desc: 'Astral marble dual-chamber bowl built for high-wire multi-stone demolition.',
    accent: '#e2e8f0', rim: '#6c7a89',
    starterDeck: ['double_move', 'bomb_stone', 'ladder_maker', 'push_stone', 'ko_breaker', 'calm_breath'],
    maxHearts: 4, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: ['double_move', 'bomb_stone'], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: -1, turn1DrawPenalty: 0, forceMaster: false,
  },
  porcelain: {
    id: 'porcelain', name: 'Cracked Porcelain Bowl',
    tag: 'Ko/Sacrifice → +1E & Draw · Snapback & Warikomi',
    desc: 'Kintsugi twilight ceramic rewarding fearless throw-ins, traps, and Ko fights.',
    accent: '#f5d27a', rim: '#c4b8a6',
    starterDeck: ['double_move', 'bomb_stone', 'snapback_trap', 'warikomi_wedge', 'ko_breaker', 'martyrs_seal'],
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: true,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  golden: {
    id: 'golden', name: 'Golden Dragon Bowl',
    tag: 'Free Rerolls · +15g / 3+ Cap · Net Snare & Surge',
    desc: 'Imperial dragon vault bowl that snares big groups for massive Gold payouts.',
    accent: '#ffd04d', rim: '#9e6c14',
    starterDeck: ['double_move', 'bomb_stone', 'net_snare', 'surge_stone', 'ladder_maker', 'calm_breath'],
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: true, goldPerMultiCap: 15, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  fog_glass: {
    id: 'fog_glass', name: 'Fog-Glass Bowl',
    tag: '1st Atari Stuns · Starts w/ Time Freeze & Liberty Drain',
    desc: 'Glacial frosted-crystal bowl built around deep frost freezes & liberty locks.',
    accent: '#7cd4ff', rim: '#3a6278',
    starterDeck: ['double_move', 'bomb_stone', 'time_freeze', 'liberty_drain', 'ladder_maker', 'calm_breath'],
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: true, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  masters_slate: {
    id: 'masters_slate', name: "Master's Slate Bowl",
    tag: 'Master Mode · +2E Turn 1 · Hoshi & Ko Provocation',
    desc: 'Storm-summit slate bowl: hides assist forecasts for massive Turn-1 reading tempo.',
    accent: '#a78bfa', rim: '#262333',
    starterDeck: ['double_move', 'hoshi_awakening', 'ko_provocation', 'ladder_maker', 'push_stone', 'calm_breath'],
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 2, turn1DrawPenalty: 0, forceMaster: true,
  },
};

/**
 * Per-Bowl × Per-Act Visual Atmosphere & Board Material Themes.
 * Every Bowl run transforms the world's lighting, sky/backdrop grading, animated weather
 * (snow, embers, sakura, lotus wisps, gold leaf, stardust, storm mist, fireflies),
 * and the carved Go board's glowing seam, corner gems, Hoshi stars, and subtle slab wash!
 */
export const BOWL_THEMES = {
  kaya: {
    worldName: 'Golden Hinoki Sanctuary',
    weather: 'fireflies',
    actFilters: {
      1: 'saturate(1.12) contrast(1.06) brightness(1.0)',
      2: 'hue-rotate(-14deg) saturate(1.16) contrast(1.08) brightness(0.96)',
      3: 'hue-rotate(-6deg) saturate(1.22) contrast(1.10) brightness(0.96)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 18% 22%, rgba(255, 198, 96, 0.22), transparent 52%), radial-gradient(ellipse at 84% 78%, rgba(212, 140, 48, 0.18), transparent 55%)',
      2: 'radial-gradient(ellipse at 20% 20%, rgba(244, 178, 86, 0.18), transparent 50%), radial-gradient(ellipse at 82% 76%, rgba(164, 114, 240, 0.20), transparent 55%)',
      3: 'radial-gradient(ellipse at 50% 85%, rgba(255, 130, 42, 0.26), transparent 55%), radial-gradient(ellipse at 18% 18%, rgba(240, 180, 74, 0.16), transparent 48%)',
    },
    moteColors: ['#ffe48a', '#ffb85c', '#a8f4c6'],
    rayColor: 'rgba(255, 212, 128, 0.068)',
    boardOverrides: { seam: '#e8b954', crystal: '#ffd670', hoshi: '#ffd978', glow: 'rgba(232, 185, 84, 0.24)', slabWash: 'rgba(218, 162, 64, 0.07)' },
  },
  obsidian: {
    worldName: 'Volcanic Magma Caldera',
    weather: 'embers',
    actFilters: {
      1: 'saturate(1.12) contrast(1.06) brightness(0.95)',
      2: 'hue-rotate(112deg) saturate(1.55) contrast(1.14) brightness(0.88)',
      3: 'saturate(1.32) contrast(1.14) brightness(0.95)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 50% 94%, rgba(255, 78, 24, 0.34), transparent 58%), radial-gradient(ellipse at 15% 22%, rgba(255, 120, 40, 0.20), transparent 50%)',
      2: 'radial-gradient(ellipse at 50% 92%, rgba(255, 58, 36, 0.36), transparent 56%), radial-gradient(ellipse at 85% 20%, rgba(255, 92, 122, 0.22), transparent 52%)',
      3: 'radial-gradient(ellipse at 50% 95%, rgba(255, 66, 20, 0.42), transparent 60%), radial-gradient(ellipse at 50% 10%, rgba(210, 38, 24, 0.18), transparent 48%)',
    },
    moteColors: ['#ff6a2c', '#ffb648', '#ff3d24'],
    rayColor: 'rgba(255, 102, 46, 0.072)',
    boardOverrides: { seam: '#ff642e', crystal: '#ff8a48', hoshi: '#ffa052', glow: 'rgba(255, 96, 40, 0.30)', slabWash: 'rgba(220, 56, 24, 0.11)' },
  },
  jade: {
    worldName: 'Imperial Jade Lotus Pond',
    weather: 'lotus',
    actFilters: {
      1: 'saturate(1.10) contrast(1.06) brightness(0.96)',
      2: 'hue-rotate(-36deg) saturate(1.32) contrast(1.08) brightness(0.96)',
      3: 'hue-rotate(138deg) saturate(1.30) contrast(1.10) brightness(0.92)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 22% 78%, rgba(42, 232, 178, 0.28), transparent 56%), radial-gradient(ellipse at 80% 24%, rgba(255, 152, 204, 0.16), transparent 48%)',
      2: 'radial-gradient(ellipse at 20% 22%, rgba(56, 246, 198, 0.26), transparent 54%), radial-gradient(ellipse at 82% 80%, rgba(16, 186, 148, 0.26), transparent 56%)',
      3: 'radial-gradient(ellipse at 50% 88%, rgba(34, 224, 168, 0.30), transparent 58%), radial-gradient(ellipse at 18% 20%, rgba(255, 138, 196, 0.14), transparent 48%)',
    },
    moteColors: ['#56f4c4', '#a8ffea', '#ffb0d8'],
    rayColor: 'rgba(68, 240, 190, 0.072)',
    boardOverrides: { seam: '#3ef0ba', crystal: '#72ffd6', hoshi: '#7efad4', glow: 'rgba(62, 240, 186, 0.28)', slabWash: 'rgba(32, 196, 148, 0.10)' },
  },
  twin_stone: {
    worldName: 'Astral Marble Observatory',
    weather: 'stardust',
    actFilters: {
      1: 'hue-rotate(76deg) saturate(0.72) contrast(1.16) brightness(0.96)',
      2: 'hue-rotate(24deg) saturate(0.84) contrast(1.16) brightness(0.96)',
      3: 'hue-rotate(205deg) saturate(0.68) contrast(1.20) brightness(0.94)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 24% 18%, rgba(214, 230, 255, 0.24), transparent 52%), radial-gradient(ellipse at 78% 82%, rgba(124, 152, 220, 0.22), transparent 56%)',
      2: 'radial-gradient(ellipse at 78% 18%, rgba(226, 238, 255, 0.24), transparent 52%), radial-gradient(ellipse at 22% 82%, rgba(114, 140, 232, 0.26), transparent 56%)',
      3: 'radial-gradient(ellipse at 50% 14%, rgba(235, 240, 255, 0.22), transparent 48%), radial-gradient(ellipse at 50% 90%, rgba(154, 172, 218, 0.22), transparent 55%)',
    },
    moteColors: ['#f2f6ff', '#b8ceff', '#d4e2ff'],
    rayColor: 'rgba(218, 230, 255, 0.068)',
    boardOverrides: { seam: '#d8e4ff', crystal: '#eef4ff', hoshi: '#e6eeff', glow: 'rgba(212, 226, 255, 0.26)', slabWash: 'rgba(170, 192, 232, 0.08)' },
  },
  porcelain: {
    worldName: 'Kintsugi Twilight Garden',
    weather: 'sakura',
    actFilters: {
      1: 'saturate(1.08) contrast(1.06) brightness(0.94)',
      2: 'hue-rotate(122deg) saturate(1.28) contrast(1.08) brightness(0.95)',
      3: 'hue-rotate(-24deg) saturate(1.22) contrast(1.10) brightness(0.95)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 20% 24%, rgba(255, 166, 188, 0.26), transparent 54%), radial-gradient(ellipse at 82% 76%, rgba(248, 200, 108, 0.24), transparent 54%)',
      2: 'radial-gradient(ellipse at 78% 22%, rgba(255, 152, 184, 0.26), transparent 52%), radial-gradient(ellipse at 20% 80%, rgba(252, 206, 114, 0.24), transparent 54%)',
      3: 'radial-gradient(ellipse at 50% 84%, rgba(244, 182, 92, 0.28), transparent 56%), radial-gradient(ellipse at 20% 20%, rgba(242, 126, 158, 0.22), transparent 52%)',
    },
    moteColors: ['#ffb8cb', '#ffe296', '#ff8fb0'],
    rayColor: 'rgba(255, 196, 168, 0.068)',
    boardOverrides: { seam: '#f5cc72', crystal: '#ffb6c8', hoshi: '#ffd884', glow: 'rgba(245, 204, 114, 0.26)', slabWash: 'rgba(226, 148, 164, 0.09)' },
  },
  golden: {
    worldName: 'Imperial Dragon Treasury',
    weather: 'golddust',
    actFilters: {
      1: 'sepia(0.18) saturate(1.42) contrast(1.08) brightness(0.96)',
      2: 'hue-rotate(-148deg) sepia(0.28) saturate(1.68) contrast(1.10) brightness(0.96)',
      3: 'hue-rotate(16deg) sepia(0.24) saturate(1.55) contrast(1.12) brightness(0.96)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 50% 16%, rgba(255, 214, 82, 0.30), transparent 54%), radial-gradient(ellipse at 18% 82%, rgba(230, 156, 36, 0.22), transparent 52%)',
      2: 'radial-gradient(ellipse at 22% 22%, rgba(255, 218, 92, 0.30), transparent 52%), radial-gradient(ellipse at 82% 78%, rgba(242, 168, 42, 0.24), transparent 54%)',
      3: 'radial-gradient(ellipse at 50% 88%, rgba(255, 196, 56, 0.34), transparent 58%), radial-gradient(ellipse at 50% 14%, rgba(255, 224, 108, 0.22), transparent 48%)',
    },
    moteColors: ['#ffe468', '#ffb830', '#fff2a8'],
    rayColor: 'rgba(255, 214, 88, 0.082)',
    boardOverrides: { seam: '#ffd24c', crystal: '#ffe478', hoshi: '#ffe26a', glow: 'rgba(255, 210, 76, 0.30)', slabWash: 'rgba(240, 186, 48, 0.11)' },
  },
  fog_glass: {
    worldName: 'Glacial Aurora Monastery',
    weather: 'snow',
    actFilters: {
      1: 'saturate(1.08) contrast(1.06) brightness(0.95)',
      2: 'hue-rotate(-8deg) saturate(1.22) contrast(1.08) brightness(1.04)',
      3: 'hue-rotate(174deg) saturate(1.26) contrast(1.12) brightness(0.98)',
    },
    actTint: {
      1: 'linear-gradient(155deg, rgba(112, 232, 255, 0.22) 0%, rgba(140, 178, 255, 0.10) 42%, rgba(26, 62, 108, 0.28) 100%)',
      2: 'linear-gradient(148deg, rgba(92, 248, 236, 0.22) 0%, rgba(148, 132, 255, 0.16) 46%, rgba(18, 44, 92, 0.30) 100%)',
      3: 'linear-gradient(160deg, rgba(108, 226, 255, 0.24) 0%, rgba(92, 128, 230, 0.16) 48%, rgba(10, 26, 64, 0.36) 100%)',
    },
    moteColors: ['#e8fbff', '#8ee8ff', '#c4d8ff'],
    rayColor: 'rgba(136, 236, 255, 0.085)',
    boardOverrides: { seam: '#7ce8ff', crystal: '#bceeff', hoshi: '#a8f2ff', glow: 'rgba(124, 232, 255, 0.30)', slabWash: 'rgba(116, 212, 248, 0.13)' },
  },
  masters_slate: {
    worldName: 'Ink-Wash Storm Summit',
    weather: 'storm',
    actFilters: {
      1: 'hue-rotate(108deg) saturate(1.15) contrast(1.16) brightness(0.88)',
      2: 'hue-rotate(56deg) saturate(1.32) contrast(1.18) brightness(0.90)',
      3: 'hue-rotate(242deg) saturate(1.24) contrast(1.18) brightness(0.88)',
    },
    actTint: {
      1: 'radial-gradient(ellipse at 76% 18%, rgba(168, 124, 255, 0.26), transparent 52%), radial-gradient(ellipse at 20% 82%, rgba(76, 84, 168, 0.28), transparent 56%)',
      2: 'radial-gradient(ellipse at 22% 18%, rgba(186, 134, 255, 0.28), transparent 52%), radial-gradient(ellipse at 80% 80%, rgba(92, 74, 186, 0.28), transparent 56%)',
      3: 'radial-gradient(ellipse at 50% 16%, rgba(192, 132, 255, 0.30), transparent 52%), radial-gradient(ellipse at 50% 90%, rgba(74, 52, 148, 0.34), transparent 58%)',
    },
    moteColors: ['#c8a8ff', '#9278ff', '#e4d8ff'],
    rayColor: 'rgba(168, 136, 255, 0.078)',
    boardOverrides: { seam: '#b492ff', crystal: '#d4beff', hoshi: '#cbb2ff', glow: 'rgba(180, 146, 255, 0.28)', slabWash: 'rgba(116, 88, 206, 0.12)' },
  },
};

export const CHARMS = {
  sente_feather: { id: 'sente_feather', name: 'Sente Feather', icon: '🪶', price: 120, desc: 'Your first Sente Denial each turn grants +1 Energy.' },
  atari_bell: { id: 'atari_bell', name: 'Atari Bell', icon: '🔔', price: 120, desc: 'First newly Ataried Black group each turn draws 1 card.' },
  sandglass_pebble: { id: 'sandglass_pebble', name: 'Sandglass Pebble', icon: '⏳', price: 100, desc: '+2 extra turns on every floor turn clock.' },
  time_stone: { id: 'time_stone', name: 'Time-Stone Charm', icon: '🔄', price: 135, desc: 'Once per floor, Undo your last stone placement or card play.' },
  tigers_mouth_amulet: { id: 'tigers_mouth_amulet', name: "Tiger's Mouth Amulet", icon: '🐯', price: 140, desc: "Newly forming a Tiger's Mouth grants its stones 1-turn Anchor indestructibility (1/turn)." },
  bamboo_joint_seal: { id: 'bamboo_joint_seal', name: 'Bamboo Joint Seal', icon: '🎋', price: 110, desc: 'Newly completing a Bamboo Joint grants +1 Energy (1/turn).' },
  hoshi_crystal: { id: 'hoshi_crystal', name: 'Hoshi Crystal', icon: '⭐', price: 115, desc: 'Placing a Free White Stone on a Star Point draws 1 card (1/point/floor).' },
  corner_enclosure: { id: 'corner_enclosure', name: 'Corner Enclosure Ring', icon: '💍', price: 125, desc: 'Capturing a corner-touching group grants +25g & +1 ♥ (1/floor).' },
  storm_glass_bead: { id: 'storm_glass_bead', name: 'Storm-Glass Bead', icon: '🔮', price: 145, desc: 'Capturing ≥3 Black stones in 1 move grants +1 Free White Stone.' },
  ember_fuse: { id: 'ember_fuse', name: 'Ember Fuse', icon: '🧨', price: 115, desc: 'Bomb Stone detonations draw 1 card and leave a 1-turn Void Spark.' },
  snapback_mirror: { id: 'snapback_mirror', name: 'Snapback Mirror', icon: '🪞', price: 140, desc: 'First White stone captured each floor deals 0 ♥ damage & copies your last card.' },
  chain_link: { id: 'chain_link', name: 'Chain Link Charm', icon: '🔗', price: 130, desc: 'Capturing ≥2 separate Black groups in 1 turn grants +2 Energy (1/turn).' },
  eye_piercer: { id: 'eye_piercer', name: 'Eye-Piercer Lens', icon: '🔍', price: 120, desc: 'Cards targeting an enemy Eye (Shatter Eye / Bomb / Warikomi / Drain) cost −1 Energy.' },
  carvers_chisel: { id: 'carvers_chisel', name: "Stone-Carver's Chisel", icon: '🪨', price: 110, desc: 'Post-combat card drafts show 4 cards instead of 3.' },
  lantern_clarity: { id: 'lantern_clarity', name: 'Lantern of Clarity', icon: '🏮', price: 105, desc: 'Shop Purge Card costs 50% less Gold.' },
  lotus_incense: { id: 'lotus_incense', name: 'Lotus Incense', icon: '🪷', price: 130, desc: 'Meditation Shrines grant BOTH Meditate (+2 ♥) and Refine Technique.' },
};

export const ENCOUNTERS = [
  // ACT I: MOSSY COURTYARD (Monte Carlo–calibrated crisp Go tactical curve!)
  {
    id: 'a1_c1', name: 'Courtyard Crawlers', act: 1, tier: 'combat', turnLimit: 11, bossId: null,
    black: [[2, 2, 'crawler', false], [2, 3, 'crawler', false], [6, 5, 'crawler', false], [6, 6, 'crawler', false]],
    white: [[1, 2], [1, 3], [2, 1], [5, 6], [7, 6]],
    cracks: [],
  },
  {
    id: 'a1_c2', name: 'Moss Ambush', act: 1, tier: 'combat', turnLimit: 11, bossId: null,
    black: [[3, 4, 'hunter', false], [4, 4, 'hunter', false], [6, 2, 'crawler', false], [6, 3, 'crawler', false], [5, 3, 'crawler', false]],
    white: [[2, 4], [3, 3], [4, 3], [5, 2], [6, 1]],
    cracks: [],
  },
  {
    id: 'a1_c3', name: 'First Eye-Weaver', act: 1, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[0, 2, 'eye_weaver', false], [0, 3, 'eye_weaver', false], [1, 1, 'eye_weaver', false], [1, 3, 'eye_weaver', false], [6, 5, 'crawler', false], [6, 6, 'crawler', false]],
    white: [[2, 2], [2, 3], [5, 5], [7, 6]],
    cracks: [],
  },
  {
    id: 'a1_c4', name: 'Cross-Cut Courtyard', act: 1, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[3, 3, 'hunter', false], [4, 4, 'hunter', false], [4, 5, 'crawler', false], [7, 2, 'crawler', false], [7, 3, 'crawler', false]],
    white: [[3, 4], [4, 3], [2, 3], [6, 2], [6, 3]],
    cracks: [],
  },
  {
    id: 'a1_c5', name: 'Corner Bamboo Den', act: 1, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[1, 6, 'eye_weaver', false], [1, 7, 'eye_weaver', false], [2, 7, 'eye_weaver', false], [5, 2, 'hunter', false], [6, 2, 'hunter', false]],
    white: [[0, 6], [2, 6], [3, 7], [5, 1], [6, 3]],
    cracks: [],
  },
  {
    id: 'a1_elite', name: 'The Twin Snakes', act: 1, tier: 'elite', turnLimit: 10, bossId: null,
    black: [[2, 2, 'hunter', false], [2, 3, 'hunter', false], [3, 3, 'hunter', false], [6, 6, 'crawler', false], [6, 5, 'crawler', false], [5, 5, 'crawler', false], [5, 6, 'crawler', false]],
    white: [[4, 3], [4, 5], [3, 2], [2, 4], [6, 4], [1, 2], [7, 6]],
    cracks: [],
  },
  {
    id: 'a1_boss', name: 'The Mossy Serpent', act: 1, tier: 'boss', turnLimit: 10, bossId: 'mossy_serpent',
    black: [[2, 1, 'boss_guard', false], [2, 2, 'boss_guard', false], [2, 3, 'boss_guard', false], [2, 4, 'crown_core', true], [2, 5, 'boss_guard', false], [3, 5, 'boss_guard', false], [3, 6, 'boss_guard', false], [6, 2, 'crawler', false]],
    white: [[1, 3], [1, 4], [1, 5], [2, 0], [3, 1], [3, 3], [3, 4]],
    cracks: [],
  },
  // ACT II: CRYSTAL CAVERNS
  {
    id: 'a2_c1', name: 'Crystal Splitters', act: 2, tier: 'combat', turnLimit: 11, bossId: null,
    black: [[2, 4, 'splitter', false], [2, 5, 'splitter', false], [6, 3, 'hunter', false], [6, 4, 'hunter', false], [6, 5, 'hunter', false]],
    white: [[1, 4], [3, 4], [3, 5], [5, 3], [7, 4]],
    cracks: [[4, 4]],
  },
  {
    id: 'a2_c2', name: 'Ko Echo Chamber', act: 2, tier: 'combat', turnLimit: 11, bossId: null,
    black: [[1, 1, 'ko_phantom', false], [1, 2, 'ko_phantom', false], [2, 1, 'ko_phantom', false], [7, 5, 'eye_weaver', false], [7, 6, 'eye_weaver', false], [7, 7, 'eye_weaver', false], [7, 8, 'eye_weaver', false], [8, 7, 'eye_weaver', false]],
    white: [[0, 1], [0, 2], [2, 0], [2, 2], [6, 6], [6, 7], [7, 4]],
    cracks: [[4, 2], [4, 6]],
  },
  {
    id: 'a2_c3', name: 'Twin Weavers', act: 2, tier: 'combat', turnLimit: 11, bossId: null,
    black: [[0, 7, 'eye_weaver', false], [1, 5, 'eye_weaver', false], [1, 6, 'eye_weaver', false], [1, 7, 'eye_weaver', false], [1, 8, 'eye_weaver', false], [6, 2, 'hunter', false], [6, 3, 'hunter', false]],
    white: [[2, 6], [2, 7], [5, 2], [6, 1], [7, 2]],
    cracks: [[4, 4]],
  },
  {
    id: 'a2_c4', name: 'Crystal Ladder Rift', act: 2, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[2, 2, 'splitter', false], [3, 2, 'splitter', false], [3, 3, 'hunter', false], [6, 6, 'eye_weaver', false], [7, 5, 'eye_weaver', false], [7, 6, 'eye_weaver', false]],
    white: [[1, 2], [2, 3], [4, 2], [5, 6], [6, 5]],
    cracks: [[4, 5], [5, 4]],
  },
  {
    id: 'a2_c5', name: 'Prism Pincer', act: 2, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[1, 3, 'hunter', false], [1, 4, 'hunter', false], [2, 5, 'ko_phantom', false], [3, 5, 'ko_phantom', false], [6, 2, 'splitter', false], [6, 3, 'splitter', false]],
    white: [[2, 3], [2, 4], [4, 5], [5, 2], [7, 3]],
    cracks: [[4, 4], [4, 2]],
  },
  {
    id: 'a2_elite', name: 'Four-Corner Ambush', act: 2, tier: 'elite', turnLimit: 11, bossId: null,
    black: [[2, 2, 'hunter', false], [2, 3, 'hunter', false], [2, 6, 'hunter', false], [3, 6, 'hunter', false], [6, 2, 'hunter', false], [7, 2, 'hunter', false], [6, 6, 'hunter', false], [6, 5, 'hunter', false]],
    white: [[3, 2], [2, 5], [5, 2], [5, 6], [1, 3], [7, 5], [3, 7], [7, 3]],
    cracks: [[4, 4]],
  },
  {
    id: 'a2_boss', name: 'The Crystal Weaver', act: 2, tier: 'boss', turnLimit: 11, bossId: 'crystal_weaver',
    black: [[4, 4, 'crown_core', true], [3, 4, 'boss_guard', false], [5, 4, 'boss_guard', false], [4, 3, 'boss_guard', false], [4, 5, 'boss_guard', false], [2, 4, 'boss_guard', false], [1, 1, 'crawler', false], [1, 2, 'crawler', false], [7, 6, 'hunter', false], [7, 7, 'hunter', false]],
    white: [[0, 1], [1, 0], [2, 1], [3, 1], [5, 7], [6, 7], [7, 8], [8, 7]],
    cracks: [[2, 2], [6, 6], [6, 2]],
  },
  // ACT III: OBSIDIAN SANCTUM
  {
    id: 'a3_c1', name: 'Obsidian Golem Gate', act: 3, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[0, 3, 'golem', false], [0, 5, 'golem', false], [1, 3, 'golem', false], [1, 4, 'golem', false], [1, 5, 'golem', false], [6, 5, 'splitter', false], [6, 6, 'splitter', false], [5, 6, 'splitter', false]],
    white: [[2, 3], [5, 5]],
    cracks: [[4, 2], [4, 6]],
  },
  {
    id: 'a3_c2', name: 'Sanctum Hunters', act: 3, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[0, 1, 'eye_weaver', false], [1, 0, 'eye_weaver', false], [1, 1, 'eye_weaver', false], [1, 2, 'eye_weaver', false], [1, 3, 'eye_weaver', false], [5, 5, 'hunter', false], [5, 6, 'hunter', false], [6, 5, 'hunter', false]],
    white: [[4, 5]],
    cracks: [[4, 4], [7, 2]],
  },
  {
    id: 'a3_c3', name: 'Abyssal Twin Gates', act: 3, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[1, 2, 'golem', false], [1, 3, 'golem', false], [2, 2, 'golem', false], [2, 4, 'golem', false], [6, 5, 'ko_phantom', false], [6, 6, 'ko_phantom', false], [7, 6, 'ko_phantom', false]],
    white: [[3, 2], [3, 3], [5, 6]],
    cracks: [[4, 3], [4, 5]],
  },
  {
    id: 'a3_c4', name: 'Obsidian Crossfire', act: 3, tier: 'combat', turnLimit: 10, bossId: null,
    black: [[1, 6, 'eye_weaver', false], [1, 7, 'eye_weaver', false], [2, 5, 'eye_weaver', false], [2, 7, 'eye_weaver', false], [5, 2, 'splitter', false], [5, 3, 'splitter', false], [6, 2, 'hunter', false]],
    white: [[3, 6], [4, 2], [6, 3]],
    cracks: [[4, 4], [3, 3]],
  },
  {
    id: 'a3_elite', name: 'The Ko Twins', act: 3, tier: 'elite', turnLimit: 10, bossId: null,
    black: [[1, 1, 'ko_phantom', false], [1, 2, 'ko_phantom', false], [1, 3, 'ko_phantom', false], [2, 1, 'ko_phantom', false], [2, 3, 'ko_phantom', false], [7, 5, 'ko_phantom', false], [7, 6, 'ko_phantom', false], [7, 7, 'ko_phantom', false], [6, 5, 'ko_phantom', false], [6, 7, 'ko_phantom', false]],
    white: [[2, 2], [3, 1], [3, 3], [4, 2], [6, 6], [5, 5], [5, 7], [4, 6]],
    cracks: [[4, 3], [4, 4], [4, 5]],
  },
  {
    id: 'a3_boss', name: 'The Twin-Eye Sovereign', act: 3, tier: 'boss', turnLimit: 8, bossId: 'twin_eye_sovereign',
    black: [[0, 1, 'boss_guard', false], [0, 3, 'boss_guard', false], [0, 4, 'boss_guard', false], [1, 1, 'boss_guard', false], [1, 2, 'boss_guard', false], [1, 3, 'crown_core', true], [1, 4, 'boss_guard', false], [1, 5, 'boss_guard', false], [1, 6, 'boss_guard', false], [2, 4, 'boss_guard', false], [5, 3, 'hunter', false], [5, 4, 'hunter', false], [6, 4, 'hunter', false]],
    white: [[4, 3], [4, 4]],
    cracks: [[6, 1], [6, 7]],
  },
];

export const ACT_THEMES = {
  1: { name: 'Act I: Mossy Courtyard', short: 'ACT I', biome: 'moss' },
  2: { name: 'Act II: Crystal Caverns', short: 'ACT II', biome: 'crystal' },
  3: { name: 'Act III: Obsidian Sanctum', short: 'ACT III', biome: 'obsidian' },
};

export const ARCHETYPE_INFO = {
  crawler: { name: 'Stone Crawler', rule: 'Expands steadily along open liberties toward the center.' },
  hunter: { name: 'Stone Hunter', rule: 'Prioritizes putting your White stones in Atari or capturing them.' },
  eye_weaver: { name: 'Eye-Weaver', rule: 'Focuses on closing True Eyes — 2 Eyes erupt for heavy damage!' },
  splitter: { name: 'Void Splitter', rule: 'Jumps 2 spaces on even turns; blocking its primary cancels the split.' },
  ko_phantom: { name: 'Ko Phantom', rule: 'Provokes tight Ko fights and recaptures unless blocked.' },
  golem: { name: 'Obsidian Golem', rule: 'Heavy stone: acts on odd turns only (unless put in Atari).' },
  boss_guard: { name: 'Boss Guard', rule: 'Shields the Boss Crown Core; shares its liberties when connected.' },
  crown_core: { name: 'Boss Crown Core', rule: 'Blast & push immune — capture its entire group at 0 Go liberties!' },
};

const TSUMEGO_COLS = ['A', 'B', 'C', 'D', 'E'];
const TSUMEGO_ROWS = [9, 8, 7, 6, 5];

/**
 * 12 Mathematically Sound Minimax-Certified 5x5 Corner Go Tsumego Puzzles (4 per Act).
 * Certified under pure Go capture rules (passes >= 2 => Black lives, depth 26):
 * every Black stone lies in 0..3 x 0..3, every White shell group has >=1 natural exterior liberty,
 * Black lives if Black plays first, and every puzzle has 1 unique kill + 2 interior decoys.
 */
export const TSUMEGO_VAULT = [
  // === ACT I (15 kyu — 3-Point Eye Spaces) ===
  {
    id: 'a1_straight_three', act: 1, name: 'Straight Three',
    prompt: 'Five Black stones enclose a 3-point Straight Three along the top edge — find the sole vital point that denies Two Eyes!',
    black: [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3]],
    white: [[2, 0], [2, 1], [2, 2], [2, 3], [1, 4], [0, 4]],
    pocket: [[0, 0], [0, 1], [0, 2]],
    candidates: [
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: true },
      { r: 0, c: 0, coord: 'A9', label: 'Play A9', correct: false },
      { r: 0, c: 2, coord: 'C9', label: 'Play C9', correct: false },
    ],
  },
  {
    id: 'a1_side_three', act: 1, name: 'Corner Wall Three',
    prompt: 'Black stretches a vertical 3-point eye space along the A-file — strike the center vital point to kill!',
    black: [[0, 1], [1, 1], [2, 1], [3, 1], [3, 0]],
    white: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 1], [4, 0]],
    pocket: [[0, 0], [1, 0], [2, 0]],
    candidates: [
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: true },
      { r: 0, c: 0, coord: 'A9', label: 'Play A9', correct: false },
      { r: 2, c: 0, coord: 'A7', label: 'Play A7', correct: false },
    ],
  },
  {
    id: 'a1_bent_three', act: 1, name: 'Corner Bent Three',
    prompt: 'A classic 3-point Bent Three hugs the corner — occupy the bent corner vital point before Black splits two eyes!',
    black: [[0, 2], [1, 1], [1, 2], [2, 0], [2, 1]],
    white: [[0, 3], [1, 3], [2, 2], [3, 0], [3, 1]],
    pocket: [[0, 0], [0, 1], [1, 0]],
    candidates: [
      { r: 0, c: 0, coord: 'A9', label: 'Play A9', correct: true },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: false },
    ],
  },
  {
    id: 'a1_corner_bend_inv', act: 1, name: 'Shifted Bent Three',
    prompt: 'Black tucked a shifted Bent Three behind A9 — find the single bend intersection that kills the group!',
    black: [[0, 0], [0, 3], [1, 0], [1, 2], [1, 3], [2, 0], [2, 1], [2, 2]],
    white: [[0, 4], [1, 4], [2, 3], [3, 0], [3, 1], [3, 2]],
    pocket: [[0, 1], [0, 2], [1, 1]],
    candidates: [
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: true },
      { r: 0, c: 2, coord: 'C9', label: 'Play C9', correct: false },
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: false },
    ],
  },
  // === ACT II (12 kyu — 4- & 5-Point Nakade Shapes) ===
  {
    id: 'a2_pyramid_four', act: 2, name: 'Pyramid Four Nakade',
    prompt: 'A classic 4-point Pyramid (T-shape) nakade sits in the corner — play the dead-center vital point before Black splits it!',
    black: [[0, 0], [0, 2], [0, 3], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3]],
    white: [[0, 4], [1, 4], [2, 4], [3, 0], [3, 1], [3, 2], [3, 3]],
    pocket: [[0, 1], [1, 0], [1, 1], [1, 2]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: false },
    ],
  },
  {
    id: 'a2_side_pyramid', act: 2, name: 'Wall Pyramid Four',
    prompt: 'A vertical Pyramid Four forms along the side wall — strike the unique central nexus to collapse Black’s eye space!',
    black: [[0, 0], [0, 2], [1, 2], [2, 0], [2, 2], [3, 0], [3, 1], [3, 2]],
    white: [[0, 3], [1, 3], [2, 3], [3, 3], [4, 0], [4, 1], [4, 2]],
    pocket: [[0, 1], [1, 0], [1, 1], [2, 1]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
      { r: 2, c: 1, coord: 'B7', label: 'Play B7', correct: false },
    ],
  },
  {
    id: 'a2_bulky_five', act: 2, name: 'Bulky Five Nakade',
    prompt: 'The famous Bulky Five eye space! One precise nakade point kills the whole group — any edge slip lets Black live.',
    black: [[0, 2], [0, 3], [1, 3], [2, 0], [2, 1], [2, 2], [2, 3]],
    white: [[0, 4], [1, 4], [2, 4], [3, 0], [3, 1], [3, 2], [3, 3]],
    pocket: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 1, c: 2, coord: 'C8', label: 'Play C8', correct: false },
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: false },
    ],
  },
  {
    id: 'a2_corner_l_group', act: 2, name: 'Corner L-Five Nakade',
    prompt: 'Black encloses a 5-point vertical corner Bulky L-shape — read carefully to find the sole vital point that kills!',
    black: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 0], [3, 1], [3, 2]],
    white: [[0, 3], [1, 3], [2, 3], [3, 3], [4, 0], [4, 1], [4, 2]],
    pocket: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]],
    candidates: [
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: true },
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: false },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
    ],
  },
  // === ACT III (10 kyu — Advanced 5- & 6-Point Nakade Shapes) ===
  {
    id: 'a3_cross_five', act: 3, name: 'Cross Five Nakade',
    prompt: 'The legendary Cross Five (Flower Five) shape! Only the heart of the cross kills — any arm lets Black live with two eyes.',
    black: [[0, 0], [0, 2], [0, 3], [1, 3], [2, 0], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3]],
    white: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 0], [4, 1], [4, 2], [4, 3]],
    pocket: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
      { r: 2, c: 1, coord: 'B7', label: 'Play B7', correct: false },
    ],
  },
  {
    id: 'a3_bulky_vert', act: 3, name: 'Vertical Bulky Five',
    prompt: 'Black conceals an upright Bulky Five along the corner edge — strike the single interior vital point to deny two eyes!',
    black: [[0, 2], [1, 2], [2, 2], [3, 0], [3, 1], [3, 2], [2, 0]],
    white: [[0, 3], [1, 3], [2, 3], [3, 3], [4, 0], [4, 1], [4, 2]],
    pocket: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 1]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: false },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
    ],
  },
  {
    id: 'a3_flower_six', act: 3, name: 'Rabbity Six Nakade',
    prompt: 'The famed 6-point Rabbity Six! Five interior points fail — only one exact nakade point destroys Black’s eye space!',
    black: [[0, 0], [0, 3], [1, 3], [2, 0], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3]],
    white: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 0], [4, 1], [4, 2], [4, 3]],
    pocket: [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 1]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 1, c: 2, coord: 'C8', label: 'Play C8', correct: false },
      { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: false },
    ],
  },
  {
    id: 'a3_flower_six_vert', act: 3, name: 'Corner Rabbity Six',
    prompt: 'A rotated 6-point Rabbity Six guards the corner — pinpoint the sole central nexus to capture the entire group!',
    black: [[0, 0], [0, 2], [0, 3], [1, 3], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3]],
    white: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 0], [4, 1], [4, 2], [4, 3]],
    pocket: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1]],
    candidates: [
      { r: 1, c: 1, coord: 'B8', label: 'Play B8', correct: true },
      { r: 1, c: 0, coord: 'A8', label: 'Play A8', correct: false },
      { r: 2, c: 1, coord: 'B7', label: 'Play B7', correct: false },
    ],
  },
].map(p => ({
  ...p,
  candidates: [...p.candidates].sort((a, b) => (a.r - b.r) || (a.c - b.c)),
  cols: TSUMEGO_COLS,
  rows: TSUMEGO_ROWS,
}));

export const MYSTERY_EVENTS = [
  {
    id: 'tsumego_slab',
    title: 'The Ancient Tsumego Slab',
    text: 'An overgrown mossy Go slab glows before you. Solve the 1-move Go life-and-death puzzle to claim an ancient reward!',
    tsumegoBoard: TSUMEGO_VAULT[0],
  },
  {
    id: 'cracked_goke',
    title: 'The Cracked Goke',
    text: 'A fractured antique Go bowl hums with ancient sharpness. Offering a shard of your vitality will permanently sharpen two techniques in your deck.',
  },
  {
    id: 'traveling_9dan',
    title: 'The Traveling 9-Dan',
    text: 'A wandering Go master sits beside a crystal lantern. "Show me your favorite scroll, apprentice — I can mirror it, or reforge a card into rare mastery."',
  },
  {
    id: 'obsidian_forge',
    title: 'The Obsidian Forge',
    text: 'Molten gold simmers inside a dark basalt crucible. Sacrifice blood for a forged Rare+ scroll, pay Gold to temper a technique, or salvage spare coin.',
  },
  {
    id: 'relic_peddler',
    title: 'The Wandering Relic Peddler',
    text: 'A lantern-lit merchant unpacks rare temple charms and sharpened scrolls along the cavern path. Pick one bargain for the climb ahead.',
  },
];

// Dan Challenge (10-kyu+ Ascension) curated Black reinforcements (zero coordinate collisions)
export const DAN_CHALLENGE_BLACK = {
  a1_c1: [[3, 3, 'crawler', false]],
  a1_c2: [[4, 5, 'hunter', false]],
  a1_c3: [[2, 1, 'eye_weaver', false]],
  a1_c4: [[5, 5, 'crawler', false]],
  a1_c5: [[2, 8, 'eye_weaver', false]],
  a1_elite: [[1, 3, 'hunter', false]],
  a1_boss: [[6, 3, 'hunter', false]],
  a2_c1: [[2, 3, 'splitter', false]],
  a2_c2: [[2, 3, 'ko_phantom', false]],
  a2_c3: [[6, 4, 'hunter', false]],
  a2_c4: [[3, 4, 'hunter', false]],
  a2_c5: [[2, 6, 'ko_phantom', false]],
  a2_elite: [[3, 3, 'hunter', false]],
  a2_boss: [[7, 5, 'hunter', false]],
  a3_c1: [[6, 4, 'splitter', false]],
  a3_c2: [[6, 6, 'hunter', false]],
  a3_c3: [[1, 4, 'golem', false]],
  a3_c4: [[6, 1, 'hunter', false]],
  a3_elite: [[2, 4, 'ko_phantom', false]],
  a3_boss: [[6, 3, 'hunter', false]],
};

/**
 * Deterministic 8-way Go dihedral symmetry transform (4 rotations x 2 reflections on 9x9 board).
 * Go liberties, eyes, Ko, and all 9 Hoshi Star Points are 100% invariant under all 8 symmetries!
 */
export function transformCoordSymmetry(r, c, sym = 0) {
  const s = ((sym % 8) + 8) % 8;
  let nr = r;
  let nc = c;
  if (s & 4) nc = 8 - nc;
  const rot = s & 3;
  for (let i = 0; i < rot; i++) {
    const t = nr;
    nr = nc;
    nc = 8 - t;
  }
  return [nr, nc];
}

export function buildBoardFromEncounter(enc, { challenge = false, symmetry = 0 } = {}) {
  const b = new GoBoard();
  const sym = enc.tier === 'boss' ? 0 : (symmetry || 0);
  const tr = (r, c) => (sym === 0 ? [r, c] : transformCoordSymmetry(r, c, sym));
  for (const [r, c] of enc.cracks) {
    const [nr, nc] = tr(r, c);
    b.setCracked(nr, nc);
  }
  for (const [r, c, archetype, crown] of enc.black) {
    const [nr, nc] = tr(r, c);
    b.setStone(nr, nc, BLACK, { archetype, crown });
  }
  if (challenge && DAN_CHALLENGE_BLACK[enc.id]) {
    for (const [r, c, archetype, crown] of DAN_CHALLENGE_BLACK[enc.id]) {
      const [nr, nc] = tr(r, c);
      if (b.grid[nr][nc] === 0) b.setStone(nr, nc, BLACK, { archetype, crown });
    }
  }
  const whiteList = (challenge && enc.act <= 2 && enc.white.length >= 5)
    ? enc.white.slice(0, -1)
    : enc.white;
  for (const [r, c] of whiteList) {
    const [nr, nc] = tr(r, c);
    if (b.grid[nr][nc] === 0) b.setStone(nr, nc, WHITE, {});
  }
  b.clearKo();
  return b;
}

export function cardCost(cardInst) {
  const def = CARDS[cardInst.cardId];
  return cardInst.upgraded ? def.upgradedCost : def.cost;
}
