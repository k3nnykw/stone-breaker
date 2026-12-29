"""
Stone Breaker — Content Definitions (26 Cards, 8 Enchanted Go Bowls, 16 Go Charms,
6 Standard Enemy Archetypes, 3 Elites & 3 Act Bosses).
Matches docs/02, docs/03, and docs/04 exactly.
"""
from __future__ import annotations
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple
from engine import BLACK, CRACKED, WHITE, GoBoard, StoneMeta


@dataclass(frozen=True)
class CardDef:
    id: str
    name: str
    cost: int
    upgraded_cost: int
    rarity: str     # common | uncommon | rare
    archetype: str  # storm | sacrifice | tempo | shape
    exhaust: bool = False


CARDS: Dict[str, CardDef] = {
    # Starter (also appear in draft pools & full 26-card catalog)
    "double_move": CardDef("double_move", "Double Move", 2, 1, "common", "tempo"),
    "bomb_stone": CardDef("bomb_stone", "Bomb Stone", 1, 0, "common", "sacrifice"),
    "ladder_maker": CardDef("ladder_maker", "Ladder Maker", 1, 0, "common", "tempo"),
    "push_stone": CardDef("push_stone", "Push Stone", 1, 0, "common", "tempo"),
    "ko_breaker": CardDef("ko_breaker", "Ko Breaker", 1, 0, "common", "shape"),
    "calm_breath": CardDef("calm_breath", "Calm Breath", 0, 0, "common", "tempo"),
    # Storm & Chain-Atari (5 total)
    "chain_lightning": CardDef("chain_lightning", "Chain Lightning", 2, 1, "rare", "storm"),
    "forked_atari": CardDef("forked_atari", "Forked Atari", 1, 1, "uncommon", "storm"),
    "liberty_drain": CardDef("liberty_drain", "Liberty Drain", 2, 1, "uncommon", "storm"),
    "thunder_clap": CardDef("thunder_clap", "Thunder Clap", 2, 1, "rare", "storm"),
    "surge_stone": CardDef("surge_stone", "Surge Stone", 1, 1, "common", "storm"),
    # Sacrifice & Demolition (6 total including bomb_stone)
    "snapback_trap": CardDef("snapback_trap", "Snapback Trap", 1, 0, "uncommon", "sacrifice"),
    "warikomi_wedge": CardDef("warikomi_wedge", "Warikomi Wedge", 1, 1, "uncommon", "sacrifice"),
    "shatter_eye": CardDef("shatter_eye", "Shatter Eye", 2, 1, "rare", "sacrifice", exhaust=True),
    "martyrs_seal": CardDef("martyrs_seal", "Martyr's Seal", 1, 1, "common", "sacrifice"),
    "crumble_core": CardDef("crumble_core", "Crumble Core", 3, 2, "rare", "sacrifice", exhaust=True),
    # Tempo & Manipulation (8 total including double_move, ladder_maker, push_stone, calm_breath)
    "net_snare": CardDef("net_snare", "Net (Geta) Snare", 1, 1, "uncommon", "tempo"),
    "phantom_swap": CardDef("phantom_swap", "Phantom Swap", 2, 1, "uncommon", "tempo"),
    "sente_stride": CardDef("sente_stride", "Sente Stride", 1, 1, "uncommon", "tempo"),
    "time_freeze": CardDef("time_freeze", "Time Freeze", 2, 1, "rare", "tempo", exhaust=True),
    # Shape & Ko (7 total including ko_breaker)
    "ko_provocation": CardDef("ko_provocation", "Ko Provocation", 1, 1, "uncommon", "shape"),
    "anchor_stone": CardDef("anchor_stone", "Anchor Stone", 1, 1, "uncommon", "shape"),
    "hoshi_awakening": CardDef("hoshi_awakening", "Hoshi Awakening", 1, 1, "rare", "shape", exhaust=True),
    "tigers_bite": CardDef("tigers_bite", "Tiger's Bite", 1, 0, "common", "shape"),
    "bamboo_fortress": CardDef("bamboo_fortress", "Bamboo Fortress", 1, 0, "uncommon", "shape"),
    "grand_symmetry": CardDef("grand_symmetry", "Grand Symmetry", 2, 1, "rare", "shape", exhaust=True),
}

STARTER_DECK: List[str] = [
    "double_move",
    "bomb_stone",
    "ladder_maker",
    "push_stone",
    "ko_breaker",
    "calm_breath",
]


@dataclass(frozen=True)
class BowlDef:
    id: str
    name: str
    max_hearts: int = 5
    max_energy: int = 3
    base_draw: int = 4
    start_gold: int = 0
    start_charms: int = 0
    starter_deck: Tuple[str, ...] = ()
    extra_cards: Tuple[str, ...] = ()
    free_rerolls: bool = False
    gold_per_multi_cap: int = 0
    ko_sac_bonus: bool = False
    first_atari_stun: bool = False
    turn1_bonus_energy: int = 0
    turn1_draw_penalty: int = 0


BOWLS: Dict[str, BowlDef] = {
    "kaya": BowlDef(
        "kaya", "Kaya Wood Bowl", max_hearts=5, max_energy=3, base_draw=4, start_gold=50,
        starter_deck=("double_move", "bomb_stone", "ladder_maker", "push_stone", "ko_breaker", "calm_breath"),
    ),
    "obsidian": BowlDef(
        "obsidian", "Obsidian Bowl", max_hearts=4, max_energy=4, base_draw=4,
        starter_deck=("double_move", "bomb_stone", "forked_atari", "surge_stone", "push_stone", "calm_breath"),
    ),
    "jade": BowlDef(
        "jade", "Jade Lotus Bowl", max_hearts=4, max_energy=3, base_draw=4, start_charms=2, turn1_draw_penalty=1,
        starter_deck=("double_move", "bomb_stone", "tigers_bite", "bamboo_fortress", "push_stone", "calm_breath"),
    ),
    "twin_stone": BowlDef(
        "twin_stone", "Twin-Stone Bowl", max_hearts=4, max_energy=3, base_draw=4,
        starter_deck=("double_move", "bomb_stone", "ladder_maker", "push_stone", "ko_breaker", "calm_breath"),
        extra_cards=("double_move", "bomb_stone"), turn1_bonus_energy=-1,
    ),
    "porcelain": BowlDef(
        "porcelain", "Cracked Porcelain Bowl", max_hearts=5, max_energy=3, base_draw=4, ko_sac_bonus=True,
        starter_deck=("double_move", "bomb_stone", "snapback_trap", "warikomi_wedge", "ko_breaker", "martyrs_seal"),
    ),
    "golden": BowlDef(
        "golden", "Golden Dragon Bowl", max_hearts=5, max_energy=3, base_draw=4, free_rerolls=True, gold_per_multi_cap=15,
        starter_deck=("double_move", "bomb_stone", "net_snare", "surge_stone", "ladder_maker", "calm_breath"),
    ),
    "fog_glass": BowlDef(
        "fog_glass", "Fog-Glass Bowl", max_hearts=5, max_energy=3, base_draw=4, first_atari_stun=True,
        starter_deck=("double_move", "bomb_stone", "time_freeze", "liberty_drain", "ladder_maker", "calm_breath"),
    ),
    "masters_slate": BowlDef(
        "masters_slate", "Master's Slate Bowl", max_hearts=5, max_energy=3, base_draw=4, turn1_bonus_energy=2,
        starter_deck=("double_move", "hoshi_awakening", "ko_provocation", "ladder_maker", "push_stone", "calm_breath"),
    ),
}


CHARMS: List[str] = [
    "sente_feather",        # First Sente Denial/turn -> +1 Energy
    "atari_bell",           # First Atari/turn -> Draw 1
    "sandglass_pebble",     # +2 turn clock
    "time_stone",           # Undo 1/floor (sim proxy: prevents 1 capture/eruption Heart loss up to once/Act)
    "tigers_mouth_amulet",  # Newly formed Tiger's Mouth -> 1-turn Anchor for upcoming Enemy Phase (once/turn)
    "bamboo_joint_seal",    # Newly completed Bamboo Joint -> +1 Energy (once/turn)
    "hoshi_crystal",        # Free Stone on Hoshi -> Draw 1 (1/star point/floor)
    "corner_enclosure",     # Corner capture -> +25g & +1 Heart (1/floor)
    "storm_glass_bead",     # Capture 3+ Black in 1 move -> +1 Free White Stone
    "ember_fuse",           # Bomb Stone detonate -> Draw 1 + 1-turn Void Spark
    "snapback_mirror",      # First White capture/floor -> 0 Heart dmg + free copy of last played card
    "chain_link",           # Capture >=2 separate groups in 1 turn -> +2 Energy (1/turn)
    "eye_piercer",          # Cards inside/targeting Eye cost -1 Energy
    "carvers_chisel",       # Draft shows 4 cards instead of 3
    "lantern_clarity",      # Shop Purge 50% cheaper
    "lotus_incense",        # Shrine grants BOTH heal + upgrade
]


@dataclass
class EncounterDef:
    id: str
    name: str
    act: int
    tier: str  # combat | elite | boss
    turn_limit: int
    boss_id: Optional[str]
    black_stones: List[Tuple[int, int, str, bool]]  # (r, c, archetype, crown)
    white_stones: List[Tuple[int, int]]
    cracks: List[Tuple[int, int]]


ENCOUNTERS: List[EncounterDef] = [
    # --- ACT I: MOSSY COURTYARD (Clean 9x9, 0 cracks — Monte Carlo calibrated Go curve!) ---
    EncounterDef(
        "a1_c1", "Courtyard Crawlers", 1, "combat", 11, None,
        [(2, 2, "crawler", False), (2, 3, "crawler", False), (6, 5, "crawler", False), (6, 6, "crawler", False)],
        [(1, 2), (1, 3), (2, 1), (5, 6), (7, 6)],
        [],
    ),
    EncounterDef(
        "a1_c2", "Moss Ambush", 1, "combat", 11, None,
        [(3, 4, "hunter", False), (4, 4, "hunter", False), (6, 2, "crawler", False), (6, 3, "crawler", False), (5, 3, "crawler", False)],
        [(2, 4), (3, 3), (4, 3), (5, 2), (6, 1)],
        [],
    ),
    EncounterDef(
        "a1_c3", "First Eye-Weaver", 1, "combat", 10, None,
        [
            # Introductory Eye-Weaver (builds 1st eye -> threatens 2nd eye if ignored)
            (0, 2, "eye_weaver", False), (0, 3, "eye_weaver", False),
            (1, 1, "eye_weaver", False), (1, 3, "eye_weaver", False),
            (6, 5, "crawler", False), (6, 6, "crawler", False),
        ],
        [(2, 2), (2, 3), (5, 5), (7, 6)],
        [],
    ),
    EncounterDef(
        "a1_c4", "Cross-Cut Courtyard", 1, "combat", 10, None,
        [
            (3, 3, "hunter", False), (4, 4, "hunter", False), (4, 5, "crawler", False),
            (7, 2, "crawler", False), (7, 3, "crawler", False),
        ],
        [(3, 4), (4, 3), (2, 3), (6, 2), (6, 3)],
        [],
    ),
    EncounterDef(
        "a1_c5", "Corner Bamboo Den", 1, "combat", 10, None,
        [
            (1, 6, "eye_weaver", False), (1, 7, "eye_weaver", False), (2, 7, "eye_weaver", False),
            (5, 2, "hunter", False), (6, 2, "hunter", False),
        ],
        [(0, 6), (2, 6), (3, 7), (5, 1), (6, 3)],
        [],
    ),
    EncounterDef(
        "a1_elite", "The Twin Snakes", 1, "elite", 10, None,
        [
            (2, 2, "hunter", False), (2, 3, "hunter", False), (3, 3, "hunter", False),
            (6, 6, "crawler", False), (6, 5, "crawler", False), (5, 5, "crawler", False), (5, 6, "crawler", False),
        ],
        [(4, 3), (4, 5), (3, 2), (2, 4), (6, 4), (1, 2), (7, 6)],
        [],
    ),
    EncounterDef(
        "a1_boss", "The Mossy Serpent", 1, "boss", 10, "mossy_serpent",
        [
            # 7-stone winding dragon across top half, Crown Head at E7 (2, 4) + south scout
            (2, 1, "boss_guard", False), (2, 2, "boss_guard", False), (2, 3, "boss_guard", False),
            (2, 4, "crown_core", True), (2, 5, "boss_guard", False),
            (3, 5, "boss_guard", False), (3, 6, "boss_guard", False),
            (6, 2, "crawler", False),
        ],
        [(1, 3), (1, 4), (1, 5), (2, 0), (3, 1), (3, 3), (3, 4)],
        [],
    ),
    # --- ACT II: CRYSTAL CAVERNS (1–3 cracks) ---
    EncounterDef(
        "a2_c1", "Crystal Splitters", 2, "combat", 11, None,
        [
            (2, 4, "splitter", False), (2, 5, "splitter", False),
            (6, 3, "hunter", False), (6, 4, "hunter", False), (6, 5, "hunter", False),
        ],
        [(1, 4), (3, 4), (3, 5), (5, 3), (7, 4)],
        [(4, 4)],
    ),
    EncounterDef(
        "a2_c2", "Ko Echo Chamber", 2, "combat", 11, None,
        [
            (1, 1, "ko_phantom", False), (1, 2, "ko_phantom", False), (2, 1, "ko_phantom", False),
            # Eye-Weaver with 1 live corner Eye at (8, 8) and 1 move at (8, 5) to seal 2nd Eye at (8, 6)!
            (7, 5, "eye_weaver", False), (7, 6, "eye_weaver", False), (7, 7, "eye_weaver", False), (7, 8, "eye_weaver", False),
            (8, 7, "eye_weaver", False),
        ],
        [(0, 1), (0, 2), (2, 0), (2, 2), (6, 6), (6, 7), (7, 4)],
        [(4, 2), (4, 6)],
    ),
    EncounterDef(
        "a2_c3", "Twin Weavers", 2, "combat", 11, None,
        [
            # Eye-Weaver with 1 live corner Eye at (0, 8) and 1 move at (0, 5) to seal 2nd Eye at (0, 6)!
            (0, 7, "eye_weaver", False),
            (1, 5, "eye_weaver", False), (1, 6, "eye_weaver", False), (1, 7, "eye_weaver", False), (1, 8, "eye_weaver", False),
            (6, 2, "hunter", False), (6, 3, "hunter", False),
        ],
        [(2, 6), (2, 7), (5, 2), (6, 1), (7, 2)],
        [(4, 4)],
    ),
    EncounterDef(
        "a2_c4", "Crystal Ladder Rift", 2, "combat", 10, None,
        [
            (2, 2, "splitter", False), (3, 2, "splitter", False), (3, 3, "hunter", False),
            (6, 6, "eye_weaver", False), (7, 5, "eye_weaver", False), (7, 6, "eye_weaver", False),
        ],
        [(1, 2), (2, 3), (4, 2), (5, 6), (6, 5)],
        [(4, 5), (5, 4)],
    ),
    EncounterDef(
        "a2_c5", "Prism Pincer", 2, "combat", 10, None,
        [
            (1, 3, "hunter", False), (1, 4, "hunter", False),
            (2, 5, "ko_phantom", False), (3, 5, "ko_phantom", False),
            (6, 2, "splitter", False), (6, 3, "splitter", False),
        ],
        [(2, 3), (2, 4), (4, 5), (5, 2), (7, 3)],
        [(4, 4), (4, 2)],
    ),
    EncounterDef(
        "a2_elite", "Four-Corner Ambush", 2, "elite", 11, None,
        [
            # Four 2-stone Stone Hunter squads on C7, G7, C3, G3 star points
            (2, 2, "hunter", False), (2, 3, "hunter", False),
            (2, 6, "hunter", False), (3, 6, "hunter", False),
            (6, 2, "hunter", False), (7, 2, "hunter", False),
            (6, 6, "hunter", False), (6, 5, "hunter", False),
        ],
        [(3, 2), (2, 5), (5, 2), (5, 6), (1, 3), (7, 5), (3, 7), (7, 3)],
        [(4, 4)],
    ),
    EncounterDef(
        "a2_boss", "The Crystal Weaver", 2, "boss", 11, "crystal_weaver",
        [
            # 6-stone symmetrical crystal star around E5 (4, 4) with 10 starting liberties
            (4, 4, "crown_core", True), (3, 4, "boss_guard", False), (5, 4, "boss_guard", False),
            (4, 3, "boss_guard", False), (4, 5, "boss_guard", False), (2, 4, "boss_guard", False),
            # 2 detached 2-stone Crystal Shards (capturing a Shard stuns the Boss for 1 turn!)
            (1, 1, "crawler", False), (1, 2, "crawler", False),
            (7, 6, "hunter", False), (7, 7, "hunter", False),
        ],
        [(0, 1), (1, 0), (2, 1), (3, 1), (5, 7), (6, 7), (7, 8), (8, 7)],
        [(2, 2), (6, 6), (6, 2)],
    ),
    # --- ACT III: OBSIDIAN SANCTUM (2–3 cracks) ---
    EncounterDef(
        "a3_c1", "Obsidian Golem Gate", 3, "combat", 10, None,
        [
            # Thick 5-stone connected Golem cluster near top edge already holding 1 Eye at (0, 4)
            (0, 3, "golem", False), (0, 5, "golem", False),
            (1, 3, "golem", False), (1, 4, "golem", False), (1, 5, "golem", False),
            (6, 5, "splitter", False), (6, 6, "splitter", False), (5, 6, "splitter", False),
        ],
        [(2, 3), (5, 5)],
        [(4, 2), (4, 6)],
    ),
    EncounterDef(
        "a3_c2", "Sanctum Hunters", 3, "combat", 10, None,
        [
            # 5-stone Eye-Weaver with 1 live corner Eye at (0, 0) + 1 move at (0, 3) to seal 2nd Eye at (0, 2)!
            (0, 1, "eye_weaver", False),
            (1, 0, "eye_weaver", False), (1, 1, "eye_weaver", False), (1, 2, "eye_weaver", False), (1, 3, "eye_weaver", False),
            (5, 5, "hunter", False), (5, 6, "hunter", False), (6, 5, "hunter", False),
        ],
        [(4, 5)],
        [(4, 4), (7, 2)],
    ),
    EncounterDef(
        "a3_c3", "Abyssal Twin Gates", 3, "combat", 10, None,
        [
            (1, 2, "golem", False), (1, 3, "golem", False), (2, 2, "golem", False), (2, 4, "golem", False),
            (6, 5, "ko_phantom", False), (6, 6, "ko_phantom", False), (7, 6, "ko_phantom", False),
        ],
        [(3, 2), (3, 3), (5, 6)],
        [(4, 3), (4, 5)],
    ),
    EncounterDef(
        "a3_c4", "Obsidian Crossfire", 3, "combat", 10, None,
        [
            (1, 6, "eye_weaver", False), (1, 7, "eye_weaver", False), (2, 5, "eye_weaver", False), (2, 7, "eye_weaver", False),
            (5, 2, "splitter", False), (5, 3, "splitter", False), (6, 2, "hunter", False),
        ],
        [(3, 6), (4, 2), (6, 3)],
        [(4, 4), (3, 3)],
    ),
    EncounterDef(
        "a3_elite", "The Ko Twins", 3, "elite", 10, None,
        [
            # Two mirrored 5-stone connected Ko Phantom groups flanking central chasm D5-F5
            (1, 1, "ko_phantom", False), (1, 2, "ko_phantom", False), (1, 3, "ko_phantom", False),
            (2, 1, "ko_phantom", False), (2, 3, "ko_phantom", False),
            (7, 5, "ko_phantom", False), (7, 6, "ko_phantom", False), (7, 7, "ko_phantom", False),
            (6, 5, "ko_phantom", False), (6, 7, "ko_phantom", False),
        ],
        [(2, 2), (3, 1), (3, 3), (4, 2), (6, 6), (5, 5), (5, 7), (4, 6)],
        [(4, 3), (4, 4), (4, 5)],
    ),
    EncounterDef(
        "a3_boss", "The Twin-Eye Sovereign", 3, "boss", 8, "twin_eye_sovereign",
        [
            # Connected 10-stone fortress across rows 7–9 (Crown Core at D8=(1,3)):
            # Left completed True Eye at C9=(0,2); Right near-Eye at F9=(0,5) sealed in 1 move at G9=(0,6)!
            (0, 1, "boss_guard", False), (0, 3, "boss_guard", False), (0, 4, "boss_guard", False),
            (1, 1, "boss_guard", False), (1, 2, "boss_guard", False), (1, 3, "crown_core", True),
            (1, 4, "boss_guard", False), (1, 5, "boss_guard", False), (1, 6, "boss_guard", False),
            (2, 4, "boss_guard", False),
            # 3-stone Obsidian Guard hunter squad in mid-board
            (5, 3, "hunter", False), (5, 4, "hunter", False), (6, 4, "hunter", False),
        ],
        [(4, 3), (4, 4)],
        [(6, 1), (6, 7)],
    ),
]


DAN_CHALLENGE_BLACK = {
    "a1_c1": [(3, 3, "crawler", False)],
    "a1_c2": [(4, 5, "hunter", False)],
    "a1_c3": [(2, 1, "eye_weaver", False)],
    "a1_c4": [(5, 5, "crawler", False)],
    "a1_c5": [(2, 8, "eye_weaver", False)],
    "a1_elite": [(1, 3, "hunter", False)],
    "a1_boss": [(6, 3, "hunter", False)],
    "a2_c1": [(2, 3, "splitter", False)],
    "a2_c2": [(2, 3, "ko_phantom", False)],
    "a2_c3": [(6, 4, "hunter", False)],
    "a2_c4": [(3, 4, "hunter", False)],
    "a2_c5": [(2, 6, "ko_phantom", False)],
    "a2_elite": [(3, 3, "hunter", False)],
    "a2_boss": [(7, 5, "hunter", False)],
    "a3_c1": [(6, 4, "splitter", False)],
    "a3_c2": [(6, 6, "hunter", False)],
    "a3_c3": [(1, 4, "golem", False)],
    "a3_c4": [(6, 1, "hunter", False)],
    "a3_elite": [(2, 4, "ko_phantom", False)],
    "a3_boss": [(6, 3, "hunter", False)],
}


def build_board(enc: EncounterDef, challenge: bool = False) -> GoBoard:
    b = GoBoard()
    for r, c in enc.cracks:
        b.grid[r][c] = CRACKED
    for r, c, arch, crown in enc.black_stones:
        b.set_stone(r, c, BLACK, StoneMeta(archetype=arch, crown=crown))
    if challenge and enc.id in DAN_CHALLENGE_BLACK:
        for r, c, arch, crown in DAN_CHALLENGE_BLACK[enc.id]:
            if b.grid[r][c] == 0:
                b.set_stone(r, c, BLACK, StoneMeta(archetype=arch, crown=crown))
    white_list = enc.white_stones[:-1] if (challenge and enc.act <= 2 and len(enc.white_stones) >= 5) else enc.white_stones
    for r, c in white_list:
        if b.grid[r][c] == 0:
            b.set_stone(r, c, WHITE, StoneMeta())
    return b
