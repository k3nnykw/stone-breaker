/**
 * Stone Breaker — Canonical Content Catalog.
 * 26 Magic Cards, 8 Enchanted Go Bowls, 16 Go Charms, 14 Encounters (3 Acts, 3 Elites, 3 Bosses),
 * and 3 Mystery Shrine Go Lore Events (matching sim/content.py & docs/02–04 verbatim).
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
    desc: 'Warm golden hinoki bowl. Clean baseline for reading Sente & Liberties.',
    accent: '#d8a657', rim: '#8f5d2b',
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 50, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  obsidian: {
    id: 'obsidian', name: 'Obsidian Bowl',
    tag: '+1 Max Energy · −1 Max ♥',
    desc: 'Crackling volcanic bowl for explosive 4-Energy multi-card turns.',
    accent: '#ff5d38', rim: '#2b1822',
    maxHearts: 4, maxEnergy: 4, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  jade: {
    id: 'jade', name: 'Jade Lotus Bowl',
    tag: 'Start with 2 Charms · −1 Max ♥ · −1 Turn-1 Draw',
    desc: 'Translucent emerald jade bowl. Relic-synergy buildcraft from Floor 1.',
    accent: '#4de6b8', rim: '#1a6654',
    maxHearts: 4, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 2,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 1, forceMaster: false,
  },
  twin_stone: {
    id: 'twin_stone', name: 'Twin-Stone Bowl',
    tag: '+Double Move & +Bomb · −1 Max ♥ · −1 Turn-1 Energy',
    desc: 'Dual-chamber marble bowl built for high-wire multi-stone demolition.',
    accent: '#e2e8f0', rim: '#6c7a89',
    maxHearts: 4, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: ['double_move', 'bomb_stone'], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: -1, turn1DrawPenalty: 0, forceMaster: false,
  },
  porcelain: {
    id: 'porcelain', name: 'Cracked Porcelain Bowl',
    tag: 'Ko or Sacrifice → +1 Energy & Draw 1',
    desc: 'Kintsugi gold-repaired ceramic rewarding fearless throw-ins and Ko fights.',
    accent: '#f5d27a', rim: '#c4b8a6',
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: true,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  golden: {
    id: 'golden', name: 'Golden Dragon Bowl',
    tag: 'Free Rerolls · +15g per 3+ Capture',
    desc: 'Hammered gold bowl that prints Gold on big captures for stacked shops.',
    accent: '#ffd04d', rim: '#9e6c14',
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: true, goldPerMultiCap: 15, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  fog_glass: {
    id: 'fog_glass', name: 'Fog-Glass Bowl',
    tag: 'First Atari/Floor Stuns · 5 ♥',
    desc: 'Frosted crystal bowl that freezes the first Black group you put in Atari each floor.',
    accent: '#7cd4ff', rim: '#3a6278',
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: true, turn1BonusEnergy: 0, turn1DrawPenalty: 0, forceMaster: false,
  },
  masters_slate: {
    id: 'masters_slate', name: "Master's Slate Bowl",
    tag: 'Master Mode Locked · +2 Energy Turn 1',
    desc: 'Pure Go reading prestige challenge: hides assist forecasts for massive Turn-1 tempo.',
    accent: '#a78bfa', rim: '#262333',
    maxHearts: 5, maxEnergy: 3, baseDraw: 4, startGold: 0, startCharms: 0,
    extraCards: [], freeRerolls: false, goldPerMultiCap: 0, koSacBonus: false,
    firstAtariStun: false, turn1BonusEnergy: 2, turn1DrawPenalty: 0, forceMaster: true,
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

export const MYSTERY_EVENTS = [
  {
    id: 'tsumego_slab',
    title: 'The Ancient Tsumego Slab',
    icon: '🪨',
    text: 'An overgrown mossy Go slab glows before you. Five Black stones enclose a 3-point Straight Three in the corner — find the 1-move vital point that denies Two Eyes!',
    quizQuestion: 'Tap a glowing intersection on the stone slab (or select below) to kill Black’s corner eye space.',
    tsumegoBoard: {
      cols: ['A', 'B', 'C', 'D', 'E'],
      rows: [9, 8, 7, 6, 5],
      black: [[1, 0], [1, 1], [1, 2], [1, 3], [0, 3]],       // A8, B8, C8, D8, D9 (5 Black stones!)
      white: [[2, 0], [2, 1], [2, 2], [2, 3], [1, 4], [0, 4]], // A7, B7, C7, D7, E8, E9 (6 White stones!)
      candidates: [
        { r: 0, c: 1, coord: 'B9', label: 'Play B9', correct: true },
        { r: 0, c: 0, coord: 'A9', label: 'Play A9', correct: false },
        { r: 2, c: 4, coord: 'E7', label: 'Play E7', correct: false },
      ],
    },
    quizChoices: [
      { label: 'Play B9', coord: 'B9', correct: true },
      { label: 'Play A9', coord: 'A9', correct: false },
      { label: 'Play E7', coord: 'E7', correct: false },
    ],
  },
  {
    id: 'cracked_goke',
    title: 'The Cracked Goke',
    icon: '🏺',
    text: 'A fractured antique Go bowl hums with ancient sharpness. Offering a shard of your vitality will permanently sharpen two techniques in your deck.',
  },
  {
    id: 'traveling_9dan',
    title: 'The Traveling 9-Dan',
    icon: '🧙',
    text: 'A wandering Go master sits beside a crystal lantern. "Show me your favorite scroll, apprentice — I can mirror it, or reforge a card into rare mastery."',
  },
];

// Dan Challenge (10-kyu+ Ascension) curated Black reinforcements (zero coordinate collisions)
export const DAN_CHALLENGE_BLACK = {
  a1_c1: [[3, 3, 'crawler', false]],
  a1_c2: [[4, 5, 'hunter', false]],
  a1_c3: [[2, 1, 'eye_weaver', false]],
  a1_elite: [[1, 3, 'hunter', false]],
  a1_boss: [[6, 3, 'hunter', false]],
  a2_c1: [[2, 3, 'splitter', false]],
  a2_c2: [[2, 3, 'ko_phantom', false]],
  a2_c3: [[6, 4, 'hunter', false]],
  a2_elite: [[3, 3, 'hunter', false]],
  a2_boss: [[7, 5, 'hunter', false]],
  a3_c1: [[6, 4, 'splitter', false]],
  a3_c2: [[6, 6, 'hunter', false]],
  a3_elite: [[2, 4, 'ko_phantom', false]],
  a3_boss: [[6, 3, 'hunter', false]],
};

export function buildBoardFromEncounter(enc, { challenge = false } = {}) {
  const b = new GoBoard();
  for (const [r, c] of enc.cracks) b.setCracked(r, c);
  for (const [r, c, archetype, crown] of enc.black) {
    b.setStone(r, c, BLACK, { archetype, crown });
  }
  if (challenge && DAN_CHALLENGE_BLACK[enc.id]) {
    for (const [r, c, archetype, crown] of DAN_CHALLENGE_BLACK[enc.id]) {
      if (b.grid[r][c] === 0) b.setStone(r, c, BLACK, { archetype, crown });
    }
  }
  const whiteList = (challenge && enc.act <= 2 && enc.white.length >= 5)
    ? enc.white.slice(0, -1)
    : enc.white;
  for (const [r, c] of whiteList) {
    if (b.grid[r][c] === 0) b.setStone(r, c, WHITE, {});
  }
  b.clearKo();
  return b;
}

export function cardCost(cardInst) {
  const def = CARDS[cardInst.cardId];
  return cardInst.upgraded ? def.upgradedCost : def.cost;
}
