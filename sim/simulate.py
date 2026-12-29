"""
Stone Breaker — Monte Carlo Gameplay Balance Simulator.
Simulates full 12-floor 3-Act runs across 4 player policies and all 8 Go Bowls,
delegating all Go rules directly to sim/engine.py's canonical APIs, tracking
win rates, floor pacing, Two-Eye eruptions, Sente Denial, Heart loss, and
verifying 0 crashes / 0 soft-locks.
"""
from __future__ import annotations
import json
import random
import statistics
import sys
from dataclasses import dataclass
from typing import Dict, List, Optional, Set, Tuple

from content import BOWLS, CARDS, CHARMS, ENCOUNTERS, STARTER_DECK, BowlDef, EncounterDef, build_board
from engine import (
    BLACK,
    BOARD_SIZE,
    CORNER_POINTS,
    DIAGS,
    EMPTY,
    HOSHI_POINTS,
    WHITE,
    GoBoard,
    Group,
    Intent,
    StoneMeta,
    apply_boss_phase2_enrage,
    apply_sente_denial,
    deny_group_intents,
    evaluate_two_eye_eruptions,
    in_bounds,
    neighbors,
    plan_enemy_intents,
    resolve_enemy_intents,
)


@dataclass
class CardInstance:
    card_id: str
    upgraded: bool = False
    temp_free: bool = False

    @property
    def cost(self) -> int:
        if self.temp_free:
            return 0
        c = CARDS[self.card_id]
        return c.upgraded_cost if self.upgraded else c.cost


@dataclass
class RunStats:
    won: bool
    floors_cleared: int
    total_turns: int
    hearts_left: int
    sente_denials: int
    two_eye_eruptions: int
    white_captured_dmg: int
    overtime_dmg: int
    captures_total: int
    boss_kills: int
    rooms_attempted: int = 0
    shrines_visited: int = 0
    merchants_visited: int = 0
    events_visited: int = 0
    crashes: int = 0
    soft_locks: int = 0


# Canonical 12-Floor Branching DAG pools (matches docs/04 §3 & assets/03-dungeon-map-3acts.jpg)
MAP_FLOOR_POOLS: Dict[int, List[str]] = {
    1:  ["combat", "combat"],
    2:  ["combat", "elite", "event"],
    3:  ["shrine", "combat", "merchant"],
    4:  ["boss"],
    5:  ["combat", "combat", "combat"],
    6:  ["merchant", "combat", "event"],
    7:  ["shrine", "elite", "combat"],
    8:  ["boss"],
    9:  ["combat", "event", "combat"],
    10: ["merchant", "combat", "elite"],
    11: ["shrine", "elite"],
    12: ["boss"],
}


@dataclass
class MapNode:
    floor: int          # 1..12
    lane: int           # 0..len(floor)-1
    act: int            # 1..3
    node_type: str      # combat | elite | shrine | merchant | event | boss
    edges: List[int]    # reachable lane indices on floor + 1
    encounter: Optional[EncounterDef] = None


def generate_dungeon_map(rng: random.Random) -> List[List[MapNode]]:
    """Generate the canonical 12-floor planar branching DAG matching docs/04 §3 & assets/03."""
    enc_by_act: Dict[int, Dict[str, List[EncounterDef]]] = {
        act: {
            "combat": [e for e in ENCOUNTERS if e.act == act and e.tier == "combat"],
            "elite": [e for e in ENCOUNTERS if e.act == act and e.tier == "elite"],
            "boss": [e for e in ENCOUNTERS if e.act == act and e.tier == "boss"],
        }
        for act in (1, 2, 3)
    }

    floors: List[List[MapNode]] = []
    for floor_num in range(1, 13):
        act = (floor_num - 1) // 4 + 1
        pool = list(MAP_FLOOR_POOLS[floor_num])
        if len(set(pool)) > 1:
            rng.shuffle(pool)

        # Pick floor-appropriate encounters without repeating a1_c1 on Floors 2-3
        nodes: List[MapNode] = []
        for lane, ntype in enumerate(pool):
            enc: Optional[EncounterDef] = None
            if ntype == "combat":
                if floor_num == 1:
                    enc = enc_by_act[1]["combat"][0]  # Courtyard Crawlers (a1_c1)
                elif act == 1:
                    # Floor 2/3 in Act I: sample all remaining Act I combats (a1_c2..a1_c5)
                    enc = rng.choice(enc_by_act[1]["combat"][1:])
                else:
                    enc = rng.choice(enc_by_act[act]["combat"])
            elif ntype == "elite":
                enc = rng.choice(enc_by_act[act]["elite"])
            elif ntype == "boss":
                enc = enc_by_act[act]["boss"][0]
            nodes.append(MapNode(floor=floor_num, lane=lane, act=act, node_type=ntype, edges=[], encounter=enc))
        floors.append(nodes)

    # Wire strictly planar, non-crossing forward DAG edges (in-degree >= 1, out-degree >= 1)
    for f_idx in range(11):
        cur = floors[f_idx]
        nxt = floors[f_idx + 1]
        n_cur, n_nxt = len(cur), len(nxt)
        if n_cur == 1:
            cur[0].edges = list(range(n_nxt))
        elif n_nxt == 1:
            for node in cur:
                node.edges = [0]
        elif n_cur == 2 and n_nxt == 3:
            cur[0].edges = [0, 1]
            cur[1].edges = [1, 2]
        elif n_cur == 3 and n_nxt == 2:
            cur[0].edges = [0]
            cur[1].edges = [0, 1]
            cur[2].edges = [1]
        elif n_cur == 3 and n_nxt == 3:
            adj: List[Set[int]] = [{0}, {1}, {2}]
            if rng.random() < 0.5:
                adj[0].add(1)
            else:
                adj[1].add(0)
            if rng.random() < 0.5:
                adj[1].add(2)
            else:
                adj[2].add(1)
            for i in range(3):
                cur[i].edges = sorted(adj[i])
        else:
            raise RuntimeError(f"Unsupported DAG transition width {n_cur} -> {n_nxt}")

    return floors


def find_tigers_mouths(board: GoBoard) -> List[Tuple[Tuple[int, int], List[Tuple[int, int]]]]:
    """Return list of (jaw_center, [3 orthogonal White stone coords]) for every Tiger's Mouth."""
    mouths: List[Tuple[Tuple[int, int], List[Tuple[int, int]]]] = []
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            if board.grid[r][c] != EMPTY:
                continue
            w_adj = [(nr, nc) for nr, nc in neighbors(r, c) if board.grid[nr][nc] == WHITE]
            if len(w_adj) == 3:
                mouths.append(((r, c), w_adj))
    return mouths


def find_bamboo_joints(board: GoBoard) -> Set[frozenset]:
    """Return set of canonical 4-stone frozensets for every active White Bamboo Joint."""
    joints: Set[frozenset] = set()
    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE - 2):
            if (
                board.grid[r][c] == WHITE
                and board.grid[r][c + 2] == WHITE
                and board.grid[r + 1][c] == WHITE
                and board.grid[r + 1][c + 2] == WHITE
                and board.grid[r][c + 1] == EMPTY
                and board.grid[r + 1][c + 1] == EMPTY
            ):
                joints.add(frozenset(((r, c), (r, c + 2), (r + 1, c), (r + 1, c + 2))))
    for r in range(BOARD_SIZE - 2):
        for c in range(BOARD_SIZE - 1):
            if (
                board.grid[r][c] == WHITE
                and board.grid[r + 2][c] == WHITE
                and board.grid[r][c + 1] == WHITE
                and board.grid[r + 2][c + 1] == WHITE
                and board.grid[r + 1][c] == EMPTY
                and board.grid[r + 1][c + 1] == EMPTY
            ):
                joints.add(frozenset(((r, c), (r + 2, c), (r, c + 1), (r + 2, c + 1))))
    return joints


def find_ladder_maker_moves(
    board: GoBoard,
    allow_ko: bool = False,
    allow_suicide: bool = False,
    is_bomb: bool = False,
) -> List[Tuple[int, int]]:
    """Return all legal White intersections that put at least one adjacent Black group into 1-liberty Atari."""
    cands: Set[Tuple[int, int]] = set()
    for bg in board.get_groups(BLACK):
        if len(bg.liberties) == 2:
            cands.update(bg.liberties)
    valid: List[Tuple[int, int]] = []
    for r, c in sorted(cands):
        if not board.can_place(r, c, WHITE, allow_ko=allow_ko, allow_suicide=allow_suicide)[0]:
            continue
        test = board.clone()
        res = test.place_stone(
            r, c, WHITE,
            meta=StoneMeta(bomb=is_bomb),
            allow_ko=allow_ko,
            allow_suicide=allow_suicide,
        )
        if not res["ok"]:
            continue
        puts_atari = False
        for nr, nc in neighbors(r, c):
            if test.grid[nr][nc] == BLACK:
                nbg = test.group_at(nr, nc)
                if nbg is not None and len(nbg.liberties) == 1:
                    puts_atari = True
                    break
        if puts_atari:
            valid.append((r, c))
    return valid


def find_warikomi_moves(
    board: GoBoard,
    allow_ko: bool = False,
) -> List[Tuple[int, Tuple[int, int]]]:
    """Return legal (adj_black_count, (r, c)) targets for Warikomi Wedge (>=2 orthogonal Black stones)."""
    cands: List[Tuple[int, Tuple[int, int]]] = []
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            if not board.can_place(r, c, WHITE, allow_ko=allow_ko, allow_suicide=True)[0]:
                continue
            adj_b = sum(1 for nr, nc in neighbors(r, c) if board.grid[nr][nc] == BLACK)
            if adj_b >= 2:
                cands.append((adj_b, (r, c)))
    return cands


def find_snapback_bait_moves(
    board: GoBoard,
    allow_ko: bool = False,
) -> List[Tuple[int, int]]:
    """Return legal 1-liberty Atari decoy placements adjacent to Black for Snapback Trap."""
    cands: Set[Tuple[int, int]] = set()
    for bg in board.get_groups(BLACK):
        cands.update(bg.liberties)
    valid: List[Tuple[int, int]] = []
    for r, c in sorted(cands):
        if not board.can_place(r, c, WHITE, allow_ko=allow_ko, allow_suicide=False)[0]:
            continue
        sim = board.clone()
        sres = sim.place_stone(r, c, WHITE, meta=StoneMeta(decoy=True, snapback=True), allow_ko=allow_ko)
        if not sres["ok"]:
            continue
        own_g = sim.group_at(r, c)
        if own_g is not None and len(own_g.liberties) == 1:
            valid.append((r, c))
    return valid


def card_effective_cost(
    ci: CardInstance,
    board: GoBoard,
    charms: List[str],
    targeting_eye: bool = False,
) -> int:
    """Compute effective Energy cost including temp_free and Eye-Piercer Lens."""
    base = ci.cost
    if base == 0:
        return 0
    if "eye_piercer" in charms:
        has_any_eye = any(board.true_eyes_of_group(bg) for bg in board.get_groups(BLACK))
        if has_any_eye and (ci.card_id == "shatter_eye" or targeting_eye):
            return max(0, base - 1)
    return base


def find_best_white_move(
    board: GoBoard,
    intents: List[Intent],
    policy: str,
    rng: random.Random,
    allow_ko: bool = False,
    allow_suicide: bool = False,
    is_bomb: bool = False,
    prefer_forked_atari: bool = False,
    prefer_chain_setup: bool = False,
    boss_id: Optional[str] = None,
    allowed_moves: Optional[Set[Tuple[int, int]]] = None,
) -> Optional[Tuple[int, int]]:
    intent_map = {(it.row, it.col): it for it in intents if not it.denied}
    black_groups = board.get_groups(BLACK)
    white_groups = board.get_groups(WHITE)

    if allowed_moves is not None:
        cands: Set[Tuple[int, int]] = set(allowed_moves)
    else:
        cands = set(intent_map.keys())
        for g in black_groups:
            cands.update(g.liberties)
            if is_bomb:
                for sr, sc in g.stones:
                    for nr, nc in neighbors(sr, sc):
                        if board.grid[nr][nc] == EMPTY:
                            cands.add((nr, nc))
        if policy != "random":
            for g in white_groups:
                cands.update(g.liberties)
        if not cands:
            for r in range(BOARD_SIZE):
                for c in range(BOARD_SIZE):
                    if board.grid[r][c] == EMPTY:
                        cands.add((r, c))

    legal = [
        p for p in sorted(cands)
        if board.can_place(p[0], p[1], WHITE, allow_ko=allow_ko, allow_suicide=allow_suicide)[0]
    ]
    if not legal:
        return None
    if policy == "random":
        return rng.choice(legal)

    # Precompute current Atari groups and living eyes
    pre_atari_sets = [frozenset(bg.stones) for bg in black_groups if len(bg.liberties) == 1]
    living_eye_pts: Set[Tuple[int, int]] = set()
    for bg in black_groups:
        if board.is_living_two_eye(bg):
            living_eye_pts.update(board.true_eyes_of_group(bg))

    scored: List[Tuple[float, Tuple[int, int]]] = []
    for r, c in legal:
        score = 0.0
        test = board.clone()
        m = StoneMeta(bomb=is_bomb)
        res = test.place_stone(r, c, WHITE, meta=m, allow_ko=allow_ko, allow_suicide=allow_suicide)
        if not res["ok"]:
            continue

        cap_count = len(res["captured"])
        blasted_count = len(res["bomb_blasted"])
        crown_killed = any(cm.crown for _, _, cm in res["captured"])

        if crown_killed:
            score += 6000.0

        # Capturing Black stones
        cap_w = 135.0 if policy == "master" else 122.0
        score += cap_count * cap_w + blasted_count * 105.0

        # Crystal Weaver: capturing a detached Shard stuns the Boss!
        if boss_id == "crystal_weaver" and cap_count > 0 and not crown_killed and policy in ("tactical", "master"):
            score += 120.0 if policy == "master" else 50.0

        # Bomb Stone breaking a living Two-Eye group
        if is_bomb and (blasted_count >= 2 or (r, c) in living_eye_pts):
            if living_eye_pts:
                score += 550.0 if policy == "master" else 420.0

        # Sente Denial
        it = intent_map.get((r, c))
        if it is not None:
            if policy == "novice":
                score += 88.0 if it.kind == "capture" else (78.0 if it.kind == "eye" else 44.0)
            elif policy == "tactical":
                if it.kind == "eye":
                    score += 82.0
                elif it.kind == "capture":
                    score += 90.0
                elif it.kind == "split":
                    score += 55.0
                else:
                    score += 40.0
            else:  # master
                if it.kind == "eye":
                    score += 170.0
                elif it.kind == "capture":
                    score += 130.0
                elif it.kind == "split":
                    score += 80.0
                else:
                    score += 55.0

        # Putting Black groups in Atari (1 liberty) or reducing liberties
        new_bgs = test.get_groups(BLACK)
        atari_now = [bg for bg in new_bgs if len(bg.liberties) == 1]
        non_crown_atari_now = [bg for bg in atari_now if not bg.has_crown]

        for bg in new_bgs:
            if len(bg.liberties) == 1:
                if policy == "master":
                    score += 62.0
                    if bg.has_crown:
                        score += 90.0
                elif policy == "tactical":
                    score += 47.0
                    if bg.has_crown:
                        score += 52.0
                else:
                    score += 46.0
                    if bg.has_crown:
                        score += 45.0
            elif len(bg.liberties) == 2:
                score += 18.0 if policy == "master" else (14.0 if policy == "tactical" else 13.0)

        # Forked Atari / Chain Lightning setup bonuses
        if prefer_forked_atari:
            adj_new_atari: Set[int] = set()
            for nr, nc in neighbors(r, c):
                if test.grid[nr][nc] == BLACK:
                    nbg = test.group_at(nr, nc)
                    if nbg is not None and len(nbg.liberties) == 1 and frozenset(nbg.stones) not in pre_atari_sets:
                        adj_new_atari.add(nbg.group_id)
            if len(adj_new_atari) >= 2:
                score += 180.0 if policy == "master" else 100.0
        if prefer_chain_setup and len(non_crown_atari_now) >= 2 and cap_count == 0:
            score += 160.0

        # Saving own White group from Atari
        for wg in white_groups:
            if len(wg.liberties) == 1 and (r, c) in wg.liberties:
                new_wg = test.group_at(r, c)
                if new_wg and len(new_wg.liberties) >= 2:
                    mult = 75.0 if policy == "master" else (55.0 if policy == "tactical" else 52.0)
                    score += mult * len(wg.stones)

        # Avoid self-Atari (getting captured next turn hurts Hearts!)
        own_after = test.group_at(r, c)
        if own_after is not None and len(own_after.liberties) == 1 and not is_bomb:
            pen = (68.0 if policy == "master" else (40.0 if policy == "tactical" else 32.64)) * len(own_after.stones)
            score -= pen

        # Master 1-ply lookahead: focus lowest-liberty/Crown group, cut Mossy Serpent, deny future Eyes!
        if policy == "master":
            if (r, c) in HOSHI_POINTS:
                score += 6.0
            # Focus fire on lowest-liberty Black group (or Crown Core)
            for bg in black_groups:
                if (r, c) in bg.liberties:
                    crown_mult = 1.4 if bg.has_crown else 1.0
                    score += max(0.0, 26.0 - len(bg.liberties) * 4.0) * crown_mult
            # Cut Mossy Serpent if playing splits its group
            if boss_id == "mossy_serpent" and len(new_bgs) > len(black_groups):
                score += 80.0
            # Deny 2-move eye spaces (if Black playing here would create a True Eye!)
            for bg in black_groups:
                if (r, c) in bg.liberties and (bg.archetype == "eye_weaver" or boss_id == "twin_eye_sovereign"):
                    cur_e = len(board.true_eyes_of_group(bg))
                    b_test = board.clone()
                    if b_test.place_stone(r, c, BLACK)["ok"]:
                        ng = b_test.group_at(r, c)
                        if ng is not None and len(b_test.true_eyes_of_group(ng)) > cur_e:
                            score += 95.0
            # Avoid creating a second living eye for Black or leaving newly-split Atari uncaptured
            newly_atari = sum(1 for bg in atari_now if frozenset(bg.stones) not in pre_atari_sets)
            score += newly_atari * 15.0

        # Policy noise (strictly monotonic: Novice ±44 > Tactical ±43 > Master ±38)
        if policy == "novice":
            score += rng.uniform(-44.0, 44.0)
        elif policy == "tactical":
            score += rng.uniform(-43.0, 43.0)
        elif policy == "master":
            score += rng.uniform(-38.0, 38.0)

        scored.append((score, (r, c)))

    if not scored:
        return None
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1]


def simulate_room(
    enc: EncounterDef,
    bowl: BowlDef,
    deck: List[CardInstance],
    charms: List[str],
    hearts: int,
    max_hearts: int,
    policy: str,
    rng: random.Random,
    time_stone_available: bool = True,
    difficulty: str = "standard",
) -> Dict:
    pure_tenuki = difficulty == "dan"
    board = build_board(enc, challenge=pure_tenuki)
    turn_limit = enc.turn_limit + (2 if "sandglass_pebble" in charms else 0)
    draw_pile = [CardInstance(c.card_id, c.upgraded, False) for c in deck]
    rng.shuffle(draw_pile)
    discard_pile: List[CardInstance] = []

    sente_denials = 0
    two_eye_eruptions = 0
    white_captured_dmg = 0
    overtime_dmg = 0
    captures_total = 0
    gold_earned = 0

    first_atari_stun_used = False
    snapback_mirror_used = False
    time_stone_used = not time_stone_available
    time_stone_consumed = False
    corner_heal_used = False
    bamboo_heal_used = False
    phase2_triggered = False
    hoshi_used: Set[Tuple[int, int]] = set()
    prev_sente_stunned_stones: Set[Tuple[int, int]] = set()

    # Persistent room trackers for cards, shape formations & Enemy-Phase delayed triggers
    surge_power_map: Dict[Tuple[int, int], int] = {}
    ladder_watches: List[Dict] = []  # [{"stones": set, "pursuits_left": int}]
    observed_tigers_mouths: Set[Tuple[int, int]] = {jaw for jaw, _ in find_tigers_mouths(board)}
    observed_bamboo_joints: Set[frozenset] = find_bamboo_joints(board)
    next_turn_bonus_free_stones = 0
    next_turn_bonus_energy = 0
    next_turn_bonus_draw = 0
    next_turn_void_sparks: Set[Tuple[int, int]] = set()
    next_turn_mirror_cards: List[CardInstance] = []

    def draw_cards(n: int, hand: List[CardInstance]) -> None:
        for _ in range(n):
            if len(hand) >= 7:
                return
            if not draw_pile:
                if not discard_pile:
                    return
                draw_pile.extend(discard_pile)
                discard_pile.clear()
                rng.shuffle(draw_pile)
            hand.append(draw_pile.pop())

    def check_victory() -> bool:
        b_groups = board.get_groups(BLACK)
        if not b_groups:
            return True
        if enc.tier == "boss":
            return not any(g.has_crown for g in b_groups)
        return False

    def stun_crystal_weaver_boss(active_intents: List[Intent], in_enemy_phase: bool = False) -> None:
        """Crystal Weaver feedback: capturing a detached Shard stuns the Boss for 1 turn!"""
        if enc.boss_id != "crystal_weaver":
            return
        stun_val = 2 if in_enemy_phase else 1
        for bg in board.get_groups(BLACK):
            if bg.has_crown:
                for p in bg.stones:
                    board.meta[p].stunned_turns = max(board.meta[p].stunned_turns, stun_val)
                if not in_enemy_phase:
                    deny_group_intents(active_intents, bg.stones)

    def apply_heart_damage(dmg: int, can_undo: bool = True) -> int:
        nonlocal hearts, time_stone_used, time_stone_consumed
        if dmg <= 0:
            return 0
        actual = dmg
        if can_undo and "time_stone" in charms and not time_stone_used:
            time_stone_used = True
            time_stone_consumed = True
            actual = max(0, actual - 1)
        hearts -= actual
        return actual

    def room_result(won: bool, soft_lock: bool = False) -> Dict:
        return {
            "won": won,
            "turns": turn,
            "hearts": 0 if (not won and hearts <= 0) else max(0, hearts),
            "sente_denials": sente_denials,
            "two_eye_eruptions": two_eye_eruptions,
            "white_captured_dmg": white_captured_dmg,
            "overtime_dmg": overtime_dmg,
            "captures": captures_total,
            "gold": gold_earned,
            "soft_lock": soft_lock,
            "time_stone_consumed": time_stone_consumed,
        }

    turn = 0
    while turn < 35:  # Hard safety ceiling to detect soft-locks
        turn += 1

        # Canonical Start-of-Turn maintenance via engine.GoBoard.tick_statuses()
        swept_start = board.tick_statuses()
        if swept_start["black"] or swept_start["bomb_blasted"]:
            captures_total += len(swept_start["black"]) + len(swept_start["bomb_blasted"])
        if swept_start["white"]:
            for wr, wc, wm in swept_start["white"]:
                surge_power_map.pop((wr, wc), None)
                if not (wm.decoy or wm.bomb):
                    dmg_done = apply_heart_damage(1)
                    white_captured_dmg += dmg_done
        if hearts <= 0:
            return room_result(won=False)

        # Apply any Enemy-Phase Ember Fuse 1-turn Void Sparks after tick_statuses cleared last turn's
        if next_turn_void_sparks:
            for sp in list(next_turn_void_sparks):
                if board.grid[sp[0]][sp[1]] == EMPTY:
                    board.void_sparks.add(sp)
            next_turn_void_sparks.clear()
            sp_swept = board.sweep_zero_liberty_groups()
            captures_total += len(sp_swept["black"]) + len(sp_swept["bomb_blasted"])

        if check_victory():
            return room_result(won=True)

        # Go-Legal Post-Status-Tick Boss Phase 2 Enrage (strictly before plan_enemy_intents()!)
        if turn >= 2 and not phase2_triggered and enc.boss_id and hearts > 0:
            crown_grp = next((bg for bg in board.get_groups(BLACK) if bg.has_crown), None)
            if crown_grp is not None and (len(crown_grp.liberties) <= 3 or turn >= 3):
                p2_res = apply_boss_phase2_enrage(board, enc.boss_id)
                if p2_res.get("triggered"):
                    phase2_triggered = True

        # Sync previously observed Go shapes at start of turn so charms trigger only on new formations
        observed_tigers_mouths.update(jaw for jaw, _ in find_tigers_mouths(board))
        observed_bamboo_joints.update(find_bamboo_joints(board))

        intents = plan_enemy_intents(board, turn, enc.boss_id)
        free_stones = 1 + next_turn_bonus_free_stones
        energy = bowl.max_energy + (bowl.turn1_bonus_energy if turn == 1 else 0) + next_turn_bonus_energy
        draw_n = bowl.base_draw - (bowl.turn1_draw_penalty if turn == 1 else 0) + next_turn_bonus_draw
        next_turn_bonus_free_stones = 0
        next_turn_bonus_energy = 0
        next_turn_bonus_draw = 0
        thunder_clap_sparks: Set[Tuple[int, int]] = set()

        hand: List[CardInstance] = []
        # Return free copy of last played card from Snapback Mirror
        if next_turn_mirror_cards:
            for mc in next_turn_mirror_cards:
                if len(hand) < 7:
                    hand.append(mc)
            next_turn_mirror_cards.clear()
        draw_cards(max(1, draw_n), hand)

        chain_lightning_active = False
        ko_breaker_active = False
        martyr_active = False
        martyr_upgraded = False
        next_stone_bomb = False
        pending_eye_bomb_targets: Optional[Set[Tuple[int, int]]] = None
        next_stone_anchor_turns = 0
        next_stone_surge_power = 0
        next_stone_mirror = False

        sente_this_turn = False
        sente_stunned_group_id: Optional[int] = None
        sente_feather_used = False
        atari_bell_used = False
        bamboo_seal_used = False
        chain_link_used_turn = False
        calm_breath_energy_used = False
        sente_stride_stone_used = False
        bamboo_fortress_energy_used = False
        groups_captured_this_turn = 0
        last_played_card: Optional[CardInstance] = None

        def deny_intents_at(r: int, c: int) -> bool:
            nonlocal sente_denials, sente_this_turn, sente_stunned_group_id, sente_feather_used, energy
            sres = apply_sente_denial(intents, r, c)
            if sres["denied"]:
                sente_denials += 1
                sente_this_turn = True
                if sente_stunned_group_id is None and sres["denied_intents"]:
                    for dit in sres["denied_intents"]:
                        srcs = dit.source_stones if dit.source_stones else (dit.source_stone,)
                        if not any(s in prev_sente_stunned_stones for s in srcs):
                            sente_stunned_group_id = dit.group_id
                            break
                if "sente_feather" in charms and not sente_feather_used:
                    sente_feather_used = True
                    energy += 1
                return True
            return False

        def trigger_surge_for_captures(
            captured_positions: List[Tuple[int, int]],
            placed_pos: Optional[Tuple[int, int]],
            in_enemy_phase: bool = False,
        ) -> None:
            nonlocal energy, next_turn_bonus_energy, next_turn_bonus_draw
            triggered_white: Set[Tuple[int, int]] = set()
            if placed_pos is not None:
                pm = board.meta.get(placed_pos)
                if pm is not None and pm.surge:
                    triggered_white.add(placed_pos)
            for cr, cc in captured_positions:
                for nr, nc in neighbors(cr, cc):
                    if board.grid[nr][nc] == WHITE:
                        wm = board.meta.get((nr, nc))
                        if wm is not None and wm.surge:
                            triggered_white.add((nr, nc))
            for wpos in sorted(triggered_white):
                wm = board.meta.get(wpos)
                if wm is not None and wm.surge:
                    wm.surge = False
                    pwr = surge_power_map.pop(wpos, 1)
                    if in_enemy_phase:
                        next_turn_bonus_energy += pwr
                        next_turn_bonus_draw += 1
                    else:
                        energy += pwr
                        draw_cards(1, hand)

        def snapshot_atari_groups() -> Set[frozenset]:
            return {frozenset(bg.stones) for bg in board.get_groups(BLACK) if len(bg.liberties) == 1}

        def check_new_atari_triggers(
            pre_atari_sets: Set[frozenset],
            in_enemy_phase: bool = False,
        ) -> None:
            nonlocal atari_bell_used, first_atari_stun_used, next_turn_bonus_draw
            new_atari_bgs = [
                bg for bg in board.get_groups(BLACK)
                if len(bg.liberties) == 1 and frozenset(bg.stones) not in pre_atari_sets
            ]
            if not new_atari_bgs:
                return
            if "atari_bell" in charms and not atari_bell_used:
                atari_bell_used = True
                if in_enemy_phase:
                    next_turn_bonus_draw += 1
                else:
                    draw_cards(1, hand)
            if bowl.first_atari_stun and not first_atari_stun_used:
                first_atari_stun_used = True
                stun_val = 2 if in_enemy_phase else 1
                target_bg = new_atari_bgs[0]
                for pos in target_bg.stones:
                    board.meta[pos].stunned_turns = max(board.meta[pos].stunned_turns, stun_val)
                if not in_enemy_phase:
                    deny_group_intents(intents, target_bg.stones)

        def check_bamboo_joint_completion(in_enemy_phase: bool = False) -> None:
            nonlocal bamboo_seal_used, energy, next_turn_bonus_energy
            current_bjs = find_bamboo_joints(board)
            new_bjs = current_bjs - observed_bamboo_joints
            if new_bjs:
                observed_bamboo_joints.update(new_bjs)
                if "bamboo_joint_seal" in charms and not bamboo_seal_used:
                    bamboo_seal_used = True
                    if in_enemy_phase:
                        next_turn_bonus_energy += 1
                    else:
                        energy += 1

        def apply_capture_triggers(
            captured_black: List[Tuple[int, int, StoneMeta]],
            bomb_blasted: List[Tuple[int, int]],
            captured_groups_count: int,
            placed_pos: Optional[Tuple[int, int]],
            pre_non_crown_groups: int,
            pre_atari_sets: Optional[Set[frozenset]] = None,
            in_enemy_phase: bool = False,
        ) -> None:
            nonlocal captures_total, free_stones, energy, gold_earned, hearts
            nonlocal corner_heal_used, groups_captured_this_turn
            nonlocal chain_link_used_turn
            nonlocal next_turn_bonus_free_stones, next_turn_bonus_energy, next_turn_bonus_draw

            all_cap_coords = [(cr, cc) for cr, cc, _ in captured_black] + list(bomb_blasted)
            n_cap = len(all_cap_coords)
            if n_cap > 0:
                captures_total += n_cap
                groups_captured_this_turn += max(1, captured_groups_count)
                trigger_surge_for_captures(all_cap_coords, placed_pos, in_enemy_phase=in_enemy_phase)

                if bowl.gold_per_multi_cap > 0 and n_cap >= 3:
                    gold_earned += bowl.gold_per_multi_cap
                if "storm_glass_bead" in charms and n_cap >= 3:
                    if in_enemy_phase:
                        next_turn_bonus_free_stones += 1
                    else:
                        free_stones += 1
                if "corner_enclosure" in charms and not corner_heal_used:
                    if any(pos in CORNER_POINTS for pos in all_cap_coords):
                        corner_heal_used = True
                        gold_earned += 25
                        if hearts > 0:
                            hearts = min(max_hearts, hearts + 1)

                # Crystal Weaver: check if a detached non-Crown Shard group was completely captured
                post_non_crown_groups = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                shard_captured = (
                    post_non_crown_groups < pre_non_crown_groups
                    or any(not cm.crown for _, _, cm in captured_black)
                )
                if enc.boss_id == "crystal_weaver" and shard_captured:
                    stun_crystal_weaver_boss(intents, in_enemy_phase=in_enemy_phase)

                # Chain Lightning sweep using canonical engine.GoBoard.apply_chain_lightning()!
                if chain_lightning_active:
                    cl_targets = board.chain_lightning_targets()
                    if cl_targets:
                        pre_nc_cl = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                        shattered = board.apply_chain_lightning()
                        if shattered:
                            captures_total += len(shattered)
                            groups_captured_this_turn += len(cl_targets)
                            trigger_surge_for_captures(
                                [(sr, sc) for sr, sc, _ in shattered],
                                placed_pos,
                                in_enemy_phase=in_enemy_phase,
                            )
                            if "corner_enclosure" in charms and not corner_heal_used:
                                if any((sr, sc) in CORNER_POINTS for sr, sc, _ in shattered):
                                    corner_heal_used = True
                                    gold_earned += 25
                                    if hearts > 0:
                                        hearts = min(max_hearts, hearts + 1)
                            post_nc_cl = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                            if enc.boss_id == "crystal_weaver" and (
                                post_nc_cl < pre_nc_cl or any(not sm.crown for _, _, sm in shattered)
                            ):
                                stun_crystal_weaver_boss(intents, in_enemy_phase=in_enemy_phase)

                # Chain Link Charm: >= 2 separate groups in same turn (once per turn)
                if "chain_link" in charms and not chain_link_used_turn and groups_captured_this_turn >= 2:
                    chain_link_used_turn = True
                    if in_enemy_phase:
                        next_turn_bonus_energy += 2
                    else:
                        energy += 2

            # Check Atari triggers only on Black groups newly reduced to 1 liberty
            check_new_atari_triggers(
                pre_atari_sets if pre_atari_sets is not None else set(),
                in_enemy_phase=in_enemy_phase,
            )

            # Check newly completed Bamboo Joint Charm
            check_bamboo_joint_completion(in_enemy_phase=in_enemy_phase)

        def handle_post_mutation_sweep(
            pre_nc: int,
            trigger_pos: Optional[Tuple[int, int]] = None,
            pre_atari_sets: Optional[Set[frozenset]] = None,
        ) -> None:
            nonlocal white_captured_dmg, energy
            swept = board.sweep_zero_liberty_groups()
            if swept["black"] or swept["bomb_blasted"]:
                apply_capture_triggers(
                    swept["black"],
                    swept["bomb_blasted"],
                    1,
                    trigger_pos,
                    pre_nc,
                    pre_atari_sets=pre_atari_sets,
                )
            else:
                check_new_atari_triggers(
                    pre_atari_sets if pre_atari_sets is not None else set(),
                    in_enemy_phase=False,
                )
                check_bamboo_joint_completion(in_enemy_phase=False)
            if swept["white"]:
                for wr, wc, wm in swept["white"]:
                    surge_power_map.pop((wr, wc), None)
                    if wm.bomb and "ember_fuse" in charms:
                        draw_cards(1, hand)
                        if board.grid[wr][wc] == EMPTY:
                            board.void_sparks.add((wr, wc))
                    if bowl.ko_sac_bonus:
                        energy += 1
                        draw_cards(1, hand)
                    if not (wm.decoy or wm.bomb or martyr_active):
                        dmg_done = apply_heart_damage(1)
                        white_captured_dmg += dmg_done

        def on_white_stone_placed(
            r: int,
            c: int,
            res: Dict,
            pre_nc: int,
            was_free_stone: bool = False,
            was_bomb: bool = False,
            allow_mirror: bool = True,
            pre_atari_sets: Optional[Set[frozenset]] = None,
        ) -> bool:
            """Shared hook for EVERY White stone placement (Free Stone or Card)."""
            nonlocal energy, next_stone_mirror
            was_sente = deny_intents_at(r, c)

            # Ember Fuse on Player-Phase bomb detonation (0-liberty throw-in)
            if was_bomb and (res["bomb_blasted"] or board.grid[r][c] == EMPTY) and "ember_fuse" in charms:
                draw_cards(1, hand)
                if board.grid[r][c] == EMPTY:
                    board.void_sparks.add((r, c))

            # Hoshi Crystal (triggers on Free Stone placed on any of the 5 Star Points)
            if was_free_stone and "hoshi_crystal" in charms and (r, c) in HOSHI_POINTS and (r, c) not in hoshi_used:
                hoshi_used.add((r, c))
                draw_cards(1, hand)

            # Ko Breaker retake bonus (works on BOTH Free Stone and card placements!)
            if res["was_ko_retake"] and ko_breaker_active:
                energy += 1
                draw_cards(1, hand)

            # Cracked Porcelain Bowl: Ko or self-sacrifice throw-in bonus
            if bowl.ko_sac_bonus:
                if res["ko_triggered"]:
                    energy += 1
                    draw_cards(1, hand)
                if res["self_removed"] or (was_bomb and board.grid[r][c] == EMPTY):
                    energy += 1
                    draw_cards(1, hand)

            apply_capture_triggers(
                res["captured"],
                res["bomb_blasted"],
                res["captured_groups"],
                (r, c),
                pre_nc,
                pre_atari_sets=pre_atari_sets,
            )

            # Grand Symmetry: mirror next White stone placement across E5 (4, 4)!
            if allow_mirror and next_stone_mirror:
                next_stone_mirror = False
                mr, mc = 8 - r, 8 - c
                if (mr, mc) != (r, c) and board.can_place(mr, mc, WHITE, allow_ko=ko_breaker_active)[0]:
                    pre_atari_m = snapshot_atari_groups()
                    pre_nc_m = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    mres = board.place_stone(mr, mc, WHITE, meta=StoneMeta(), allow_ko=ko_breaker_active)
                    if mres["ok"]:
                        on_white_stone_placed(
                            mr, mc, mres, pre_nc_m,
                            was_free_stone=False,
                            was_bomb=False,
                            allow_mirror=False,
                            pre_atari_sets=pre_atari_m,
                        )

            return was_sente

        def place_infused_white_stone(
            r: int,
            c: int,
            *,
            was_free_stone: bool = False,
            decoy: bool = False,
            snapback: bool = False,
            allow_suicide: bool = False,
            pre_atari_sets: Optional[Set[frozenset]] = None,
            pre_nc: Optional[int] = None,
            on_placed_before_triggers=None,
        ) -> Tuple[Dict, bool]:
            """Canonical Player-Phase White stone placement applying active Bomb/Anchor/Surge infusions uniformly."""
            nonlocal next_stone_bomb, next_stone_anchor_turns, next_stone_surge_power
            use_bomb = next_stone_bomb
            use_anchor = next_stone_anchor_turns
            use_surge_power = next_stone_surge_power
            eff_allow_suicide = allow_suicide or (use_bomb and not snapback)
            if pre_atari_sets is None:
                pre_atari_sets = snapshot_atari_groups()
            if pre_nc is None:
                pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
            meta = StoneMeta(
                bomb=use_bomb,
                anchor_turns=use_anchor,
                decoy=decoy,
                snapback=snapback,
                surge=use_surge_power > 0,
            )
            res = board.place_stone(
                r, c, WHITE,
                meta=meta,
                allow_ko=ko_breaker_active,
                allow_suicide=eff_allow_suicide,
            )
            if not res["ok"]:
                return res, False
            # Consume active infusions before mirror/capture triggers run
            next_stone_bomb = False
            next_stone_anchor_turns = 0
            next_stone_surge_power = 0
            if use_surge_power > 0 and board.grid[r][c] == WHITE:
                surge_power_map[(r, c)] = use_surge_power
            if on_placed_before_triggers is not None:
                on_placed_before_triggers(res)
            was_sente = on_white_stone_placed(
                r, c, res, pre_nc,
                was_free_stone=was_free_stone,
                was_bomb=use_bomb,
                pre_atari_sets=pre_atari_sets,
            )
            return res, was_sente

        # --- PLAYER PHASE ---
        actions_taken = 0
        while actions_taken < 16:
            actions_taken += 1
            if hearts <= 0:
                break
            if check_victory():
                break

            # 1. Activate Chain Lightning BEFORE capturing when >=2 non-Crown Atari groups glow
            if policy != "random" and not chain_lightning_active:
                cl_idx = next(
                    (i for i, ci in enumerate(hand) if ci.card_id == "chain_lightning" and card_effective_cost(ci, board, charms) <= energy),
                    None,
                )
                nc_atari = len(board.chain_lightning_targets())
                if cl_idx is not None and nc_atari >= 2:
                    ci = hand.pop(cl_idx)
                    energy -= card_effective_cost(ci, board, charms)
                    ci.temp_free = False
                    chain_lightning_active = True
                    last_played_card = ci
                    discard_pile.append(ci)
                    continue

            # 2. Living Two-Eye group response (Shatter Eye / Bomb Stone)
            living_eyes = [bg for bg in board.get_groups(BLACK) if board.is_living_two_eye(bg)]
            if living_eyes and policy != "random":
                living_eye_pts = [
                    p
                    for bg in living_eyes
                    for p in board.true_eyes_of_group(bg)
                ]
                se_idx = next(
                    (i for i, ci in enumerate(hand) if ci.card_id == "shatter_eye" and card_effective_cost(ci, board, charms, targeting_eye=True) <= energy),
                    None,
                )
                if se_idx is not None:
                    ci = hand.pop(se_idx)
                    energy -= card_effective_cost(ci, board, charms, targeting_eye=True)
                    ci.temp_free = False
                    last_played_card = ci
                    eye_pos = board.true_eyes_of_group(living_eyes[0])[0]
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    for nr, nc in neighbors(*eye_pos):
                        if board.grid[nr][nc] == BLACK and board.can_card_remove_or_move(nr, nc):
                            board.remove_stone(nr, nc)
                            captures_total += 1
                            handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
                            break
                    if not (CARDS[ci.card_id].exhaust and not ci.upgraded):
                        discard_pile.append(ci)
                    if hearts <= 0:
                        break
                    continue

                legal_living_eye_bombs = [
                    p for p in living_eye_pts
                    if board.can_place(p[0], p[1], WHITE, allow_ko=ko_breaker_active, allow_suicide=True)[0]
                ]
                bomb_targets_eye = bool(legal_living_eye_bombs)
                bs_idx = next(
                    (i for i, ci in enumerate(hand) if ci.card_id == "bomb_stone" and card_effective_cost(ci, board, charms, targeting_eye=bomb_targets_eye) <= energy),
                    None,
                )
                if bs_idx is not None and free_stones > 0 and not next_stone_bomb:
                    ci = hand.pop(bs_idx)
                    energy -= card_effective_cost(ci, board, charms, targeting_eye=bomb_targets_eye)
                    ci.temp_free = False
                    next_stone_bomb = True
                    pending_eye_bomb_targets = set(legal_living_eye_bombs) if bomb_targets_eye else None
                    last_played_card = ci
                    if ci.upgraded:
                        draw_cards(1, hand)
                    discard_pile.append(ci)
                    continue

            # 3. Master pre-placement buffs: infuse Surge/Anchor or cast Grand Symmetry before Free Stone
            if policy == "master" and free_stones > 0:
                if not next_stone_mirror:
                    gs_idx = next(
                        (i for i, ci in enumerate(hand) if ci.card_id == "grand_symmetry" and card_effective_cost(ci, board, charms) <= energy),
                        None,
                    )
                    if gs_idx is not None:
                        ci = hand.pop(gs_idx)
                        energy -= card_effective_cost(ci, board, charms)
                        ci.temp_free = False
                        next_stone_mirror = True
                        last_played_card = ci
                        continue  # Exhausts!
                if next_stone_surge_power == 0 and any(len(bg.liberties) == 1 for bg in board.get_groups(BLACK)):
                    ss_idx = next(
                        (i for i, ci in enumerate(hand) if ci.card_id == "surge_stone" and card_effective_cost(ci, board, charms) <= energy),
                        None,
                    )
                    if ss_idx is not None:
                        ci = hand.pop(ss_idx)
                        energy -= card_effective_cost(ci, board, charms)
                        ci.temp_free = False
                        next_stone_surge_power = 2 if ci.upgraded else 1
                        last_played_card = ci
                        discard_pile.append(ci)
                        continue

            # 4. Place Free Stone if available
            if free_stones > 0:
                has_cl_ready = (
                    policy == "master"
                    and not chain_lightning_active
                    and any(ci.card_id == "chain_lightning" and card_effective_cost(ci, board, charms) <= energy for ci in hand)
                )
                forced_eye_targets = pending_eye_bomb_targets if (next_stone_bomb and pending_eye_bomb_targets) else None
                move = find_best_white_move(
                    board, intents, policy, rng,
                    allow_ko=ko_breaker_active,
                    allow_suicide=next_stone_bomb,
                    is_bomb=next_stone_bomb,
                    prefer_chain_setup=has_cl_ready,
                    boss_id=enc.boss_id,
                    allowed_moves=forced_eye_targets,
                )
                pending_eye_bomb_targets = None
                if move is None and forced_eye_targets is not None:
                    move = find_best_white_move(
                        board, intents, policy, rng,
                        allow_ko=ko_breaker_active,
                        allow_suicide=next_stone_bomb,
                        is_bomb=next_stone_bomb,
                        prefer_chain_setup=has_cl_ready,
                        boss_id=enc.boss_id,
                    )
                if move is not None:
                    r, c = move
                    free_stones -= 1
                    place_infused_white_stone(r, c, was_free_stone=True)
                    continue

            # 5. Play remaining affordable Magic Cards
            eye_points: Set[Tuple[int, int]] = set()
            for bg in board.get_groups(BLACK):
                eye_points.update(board.true_eyes_of_group(bg))
            has_eye_on_board = bool(eye_points)
            has_ladder_in_hand = any(ci.card_id == "ladder_maker" for ci in hand)
            ladder_moves = (
                find_ladder_maker_moves(
                    board,
                    allow_ko=ko_breaker_active,
                    allow_suicide=next_stone_bomb,
                    is_bomb=next_stone_bomb,
                )
                if has_ladder_in_hand
                else []
            )
            has_warikomi_in_hand = any(ci.card_id == "warikomi_wedge" for ci in hand)
            warikomi_moves = (
                find_warikomi_moves(board, allow_ko=ko_breaker_active)
                if has_warikomi_in_hand
                else []
            )
            warikomi_target: Optional[Tuple[int, int]] = None
            if warikomi_moves:
                eye_wk = [c for c in warikomi_moves if c[1] in eye_points]
                if eye_wk and (
                    policy in ("tactical", "master")
                    or (
                        "eye_piercer" in charms
                        and any(ci.card_id == "warikomi_wedge" and ci.cost > energy for ci in hand)
                    )
                ):
                    warikomi_target = max(eye_wk)[1]
                else:
                    warikomi_target = max(warikomi_moves)[1]
            liberty_drain_target: Optional[Tuple[int, int]] = None
            if any(ci.card_id == "liberty_drain" for ci in hand):
                bgs_ld = sorted(board.get_groups(BLACK), key=lambda g: len(g.liberties))
                if bgs_ld and bgs_ld[0].liberties:
                    liberty_drain_target = sorted(bgs_ld[0].liberties)[0]
            has_snapback_in_hand = any(ci.card_id == "snapback_trap" for ci in hand)
            snapback_moves = (
                find_snapback_bait_moves(board, allow_ko=ko_breaker_active)
                if has_snapback_in_hand
                else []
            )

            def card_targets_eye(card_id: str) -> bool:
                if not eye_points:
                    return False
                if card_id == "shatter_eye":
                    return True
                if card_id == "warikomi_wedge":
                    return warikomi_target in eye_points
                if card_id == "liberty_drain":
                    return liberty_drain_target in eye_points
                return False

            playable = [
                i for i, ci in enumerate(hand)
                if card_effective_cost(
                    ci, board, charms,
                    targeting_eye=card_targets_eye(ci.card_id),
                ) <= energy
                and (ci.card_id != "ladder_maker" or bool(ladder_moves))
                and (ci.card_id != "warikomi_wedge" or bool(warikomi_moves))
                and (ci.card_id != "snapback_trap" or bool(snapback_moves))
            ]
            if not playable:
                break

            chosen_idx = None
            if policy == "random":
                chosen_idx = rng.choice(playable)
            elif policy == "novice":
                # Novice prioritizes obvious stone-placing / draw cards guided by visual assists
                novice_pref = [
                    "calm_breath", "hoshi_awakening", "double_move", "ladder_maker",
                    "sente_stride", "forked_atari", "ko_provocation", "thunder_clap",
                    "bomb_stone", "warikomi_wedge",
                ]
                for pid in novice_pref:
                    idx = next((i for i in playable if hand[i].card_id == pid), None)
                    if idx is not None:
                        if pid == "bomb_stone" and free_stones == 0:
                            continue
                        if pid == "hoshi_awakening" and not any(
                            board.can_place(p[0], p[1], WHITE, allow_ko=ko_breaker_active, allow_suicide=next_stone_bomb)[0]
                            for p in HOSHI_POINTS
                        ):
                            continue
                        chosen_idx = idx
                        break
                if chosen_idx is None:
                    for idx in playable:
                        pid = hand[idx].card_id
                        if pid in ("bomb_stone", "anchor_stone", "surge_stone", "grand_symmetry") and free_stones == 0:
                            continue
                        if pid == "shatter_eye" and not has_eye_on_board:
                            continue
                        if pid == "bamboo_fortress" and (
                            not board.has_bamboo_joint() or (bamboo_fortress_energy_used and bamboo_heal_used)
                        ):
                            continue
                        if pid == "tigers_bite" and not find_tigers_mouths(board):
                            continue
                        if pid == "ko_breaker" and board.ko_point is None:
                            continue
                        if pid == "net_snare":
                            continue
                        chosen_idx = idx
                        break
            else:
                priority = [
                    "hoshi_awakening", "calm_breath", "sente_stride", "double_move",
                    "forked_atari", "ladder_maker", "bomb_stone", "warikomi_wedge",
                    "thunder_clap", "ko_provocation", "time_freeze", "tigers_bite",
                    "bamboo_fortress", "push_stone", "phantom_swap", "snapback_trap",
                    "net_snare", "liberty_drain", "grand_symmetry", "ko_breaker",
                    "anchor_stone", "surge_stone", "martyrs_seal", "shatter_eye",
                    "crumble_core", "chain_lightning",
                ]
                for pid in priority:
                    idx = next((i for i in playable if hand[i].card_id == pid), None)
                    if idx is None:
                        continue
                    ci_cand = hand[idx]
                    if pid == "calm_breath" and calm_breath_energy_used:
                        if len(hand) >= 7 or not any(c.card_id != "calm_breath" for c in draw_pile + discard_pile):
                            continue
                    if pid == "chain_lightning":
                        if chain_lightning_active or len(board.chain_lightning_targets()) < 2:
                            continue
                    if pid in ("bomb_stone", "anchor_stone", "surge_stone") and free_stones == 0:
                        # Only play if we can still place a stone this turn via another affordable card in hand
                        if not any(
                            c.card_id in (
                                "double_move", "hoshi_awakening", "forked_atari", "ko_provocation",
                                "thunder_clap", "tigers_bite", "warikomi_wedge", "snapback_trap", "ladder_maker",
                            )
                            and c.cost + ci_cand.cost <= energy
                            for c in hand
                        ):
                            continue
                    if pid == "grand_symmetry" and free_stones == 0:
                        if not any(
                            c.card_id in ("double_move", "forked_atari", "ko_provocation", "thunder_clap")
                            or (c.card_id == "ladder_maker" and bool(ladder_moves))
                            for c in hand
                        ):
                            continue
                    if pid == "martyrs_seal" and not any(len(wg.liberties) == 1 for wg in board.get_groups(WHITE)):
                        continue
                    if pid == "crumble_core":
                        has_target = any(
                            any(board.grid[nr][nc] == BLACK and board.can_card_remove_or_move(nr, nc) for nr, nc in neighbors(wr, wc))
                            for wg in board.get_groups(WHITE) for wr, wc in wg.stones
                        )
                        if not has_target:
                            continue
                    if pid == "shatter_eye" and not has_eye_on_board:
                        continue
                    if pid == "bamboo_fortress" and (
                        not board.has_bamboo_joint() or (bamboo_fortress_energy_used and bamboo_heal_used)
                    ):
                        continue
                    if pid == "tigers_bite" and not find_tigers_mouths(board):
                        continue
                    if pid == "net_snare":
                        max_sz = 2 if ci_cand.upgraded else 1
                        valid_net = any(len(bg.stones) <= max_sz and len(bg.liberties) == 2 for bg in board.get_groups(BLACK))
                        if not valid_net:
                            continue
                    if pid == "hoshi_awakening":
                        if not any(
                            board.can_place(p[0], p[1], WHITE, allow_ko=ko_breaker_active, allow_suicide=next_stone_bomb)[0]
                            for p in HOSHI_POINTS
                        ):
                            continue
                    if pid == "ko_breaker" and board.ko_point is None:
                        continue
                    chosen_idx = idx
                    break

            if chosen_idx is None:
                break

            ci = hand.pop(chosen_idx)
            cid = ci.card_id
            eff_cost = card_effective_cost(
                ci, board, charms,
                targeting_eye=card_targets_eye(cid),
            )
            energy -= eff_cost
            ci.temp_free = False
            last_played_card = ci
            exhaust_this = CARDS[cid].exhaust and not (cid == "shatter_eye" and ci.upgraded)

            if cid == "double_move":
                free_stones += 1
            elif cid == "calm_breath":
                draw_cards(2 if ci.upgraded else 1, hand)
                if sente_this_turn and not calm_breath_energy_used:
                    calm_breath_energy_used = True
                    energy += 1
            elif cid == "sente_stride":
                draw_cards(3 if ci.upgraded else 2, hand)
                if sente_this_turn and not sente_stride_stone_used:
                    sente_stride_stone_used = True
                    free_stones += 1
            elif cid == "bomb_stone":
                next_stone_bomb = True
                if ci.upgraded:
                    draw_cards(1, hand)
            elif cid == "anchor_stone":
                next_stone_anchor_turns = 3 if ci.upgraded else 2
            elif cid == "surge_stone":
                next_stone_surge_power = 2 if ci.upgraded else 1
            elif cid == "grand_symmetry":
                next_stone_mirror = True
            elif cid == "chain_lightning":
                chain_lightning_active = True
            elif cid == "ko_breaker":
                ko_breaker_active = True
            elif cid == "martyrs_seal":
                martyr_active = True
                martyr_upgraded = martyr_upgraded or ci.upgraded
            elif cid in ("ladder_maker", "forked_atari", "ko_provocation", "thunder_clap"):
                pre_atari_sets = {frozenset(bg.stones) for bg in board.get_groups(BLACK) if len(bg.liberties) == 1}
                pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                mv = find_best_white_move(
                    board, intents, policy, rng,
                    allow_ko=ko_breaker_active,
                    allow_suicide=next_stone_bomb,
                    is_bomb=next_stone_bomb,
                    prefer_forked_atari=(cid == "forked_atari"),
                    boss_id=enc.boss_id,
                    allowed_moves=set(ladder_moves) if cid == "ladder_maker" else None,
                )
                if mv is not None:
                    adj_new_atari_gids: Set[int] = set()

                    def _measure_adj_new_atari(_res: Dict) -> None:
                        for nr, nc in neighbors(mv[0], mv[1]):
                            if board.grid[nr][nc] == BLACK:
                                bg = board.group_at(nr, nc)
                                if bg is not None and len(bg.liberties) == 1 and frozenset(bg.stones) not in pre_atari_sets:
                                    adj_new_atari_gids.add(bg.group_id)

                    res, was_sente = place_infused_white_stone(
                        mv[0], mv[1],
                        pre_atari_sets=pre_atari_sets,
                        pre_nc=pre_nc,
                        on_placed_before_triggers=_measure_adj_new_atari,
                    )
                    if res["ok"]:
                        if cid == "ladder_maker":
                            # Watch any adjacent Black group now in Atari!
                            seen_gids: Set[int] = set()
                            for nr, nc in neighbors(mv[0], mv[1]):
                                if board.grid[nr][nc] == BLACK:
                                    bg = board.group_at(nr, nc)
                                    if bg is not None and bg.group_id not in seen_gids and len(bg.liberties) == 1:
                                        seen_gids.add(bg.group_id)
                                        ladder_watches.append({
                                            "stones": set(bg.stones),
                                            "pursuits_left": 2 if ci.upgraded else 1,
                                        })
                        elif cid == "forked_atari":
                            if len(adj_new_atari_gids) >= 2:
                                draw_cards(2, hand)
                                energy += 2 if ci.upgraded else 1
                        elif cid == "ko_provocation":
                            newly_atari = bool(adj_new_atari_gids) or any(
                                len(bg.liberties) == 1 and frozenset(bg.stones) not in pre_atari_sets
                                for bg in board.get_groups(BLACK)
                            )
                            if res["ko_triggered"] or newly_atari:
                                draw_cards(2, hand)
                                if ci.upgraded:
                                    energy += 1
                        elif cid == "thunder_clap" and was_sente:
                            pre_atari_tc = snapshot_atari_groups()
                            pre_nc_tc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                            active_intent_coords = {(it.row, it.col) for it in intents if not it.denied}
                            tc_added: Set[Tuple[int, int]] = set()
                            for bg in board.get_groups(BLACK):
                                if bg.liberties & tc_added:
                                    continue
                                non_intent_libs = sorted(p for p in bg.liberties if p not in active_intent_coords)
                                if non_intent_libs:
                                    sp = non_intent_libs[0]
                                elif bg.liberties:
                                    sp = sorted(bg.liberties)[0]
                                else:
                                    continue
                                board.void_sparks.add(sp)
                                tc_added.add(sp)
                                thunder_clap_sparks.add(sp)
                            handle_post_mutation_sweep(pre_nc_tc, mv, pre_atari_sets=pre_atari_tc)
            elif cid == "time_freeze":
                bgs = board.get_groups(BLACK)
                if bgs:
                    target = max(bgs, key=lambda g: (1 if g.has_crown else 0, len(g.stones)))
                    for p in target.stones:
                        board.meta[p].stunned_turns = max(board.meta[p].stunned_turns, 2)
                    deny_group_intents(intents, target.stones)
            elif cid == "warikomi_wedge":
                if warikomi_target is not None:
                    pos = warikomi_target
                    res, _ = place_infused_white_stone(
                        pos[0], pos[1],
                        decoy=True,
                        allow_suicide=True,
                    )
                    if res["ok"]:
                        for nr, nc in neighbors(*pos):
                            if board.grid[nr][nc] == BLACK:
                                bg = board.group_at(nr, nc)
                                if bg:
                                    for bp in bg.stones:
                                        board.meta[bp].stunned_turns = max(board.meta[bp].stunned_turns, 1)
                                    deny_group_intents(intents, bg.stones)
                        if ci.upgraded:
                            draw_cards(1, hand)
            elif cid == "snapback_trap":
                # 1-liberty Atari decoy bait (stays alive so Black can capture and spring Snapback!)
                bait_cands: List[Tuple[float, Tuple[int, int]]] = []
                bgs = board.get_groups(BLACK)
                for r, c in snapback_moves:
                    sc_b = 50.0 + (40.0 if any(it.row == r and it.col == c and not it.denied for it in intents) else 0.0)
                    if any((r, c) in bg.liberties and len(bg.liberties) <= 2 for bg in bgs):
                        sc_b += 30.0
                    bait_cands.append((sc_b, (r, c)))
                if bait_cands:
                    mv = rng.choice(snapback_moves) if policy == "random" else max(bait_cands, key=lambda x: x[0])[1]
                    place_infused_white_stone(
                        mv[0], mv[1],
                        decoy=True,
                        snapback=True,
                    )
            elif cid == "push_stone":
                # Slide any non-Crown stone (Black or White) 1 intersection into an adjacent empty spot
                best_push: Optional[Tuple[float, Tuple[int, int], Tuple[int, int], int]] = None
                for r in range(BOARD_SIZE):
                    for c in range(BOARD_SIZE):
                        col = board.grid[r][c]
                        if col not in (BLACK, WHITE) or not board.can_card_remove_or_move(r, c):
                            continue
                        for nr, nc in neighbors(r, c):
                            if board.grid[nr][nc] != EMPTY or (col == BLACK and (nr, nc) in board.void_sparks):
                                continue
                            if policy in ("random", "novice"):
                                best_push = (0.0, (r, c), (nr, nc), col)
                                break
                            sim = board.clone()
                            m = sim.remove_stone(r, c)
                            sim.set_stone(nr, nc, col, m)
                            sw = sim.sweep_zero_liberty_groups()
                            sc_p = len(sw["black"]) * 140.0 - len(sw["white"]) * 120.0
                            if col == BLACK:
                                if policy == "master":
                                    pre_eyes = sum(len(board.true_eyes_of_group(bg)) for bg in board.get_groups(BLACK))
                                    post_eyes = sum(len(sim.true_eyes_of_group(bg)) for bg in sim.get_groups(BLACK))
                                    if post_eyes < pre_eyes:
                                        sc_p += 250.0
                                ng = sim.group_at(nr, nc)
                                if ng is not None:
                                    sc_p += max(0.0, 25.0 - len(ng.liberties) * 5.0)
                            else:
                                wg_pre = board.group_at(r, c)
                                wg_post = sim.group_at(nr, nc)
                                if wg_pre and len(wg_pre.liberties) == 1 and wg_post and len(wg_post.liberties) >= 2:
                                    sc_p += 80.0
                            if best_push is None or sc_p > best_push[0]:
                                best_push = (sc_p, (r, c), (nr, nc), col)
                        if best_push is not None and policy in ("random", "novice"):
                            break
                    if best_push is not None and policy in ("random", "novice"):
                        break
                if best_push is not None:
                    _, (sr, sc), (nr, nc), col = best_push
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    m = board.remove_stone(sr, sc)
                    if col == WHITE and (sr, sc) in surge_power_map:
                        surge_power_map[(nr, nc)] = surge_power_map.pop((sr, sc))
                    board.set_stone(nr, nc, col, m)
                    handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
            elif cid == "phantom_swap":
                # Swap any 1 White stone with an orthogonally adjacent non-Crown Black stone
                best_swap: Optional[Tuple[float, Tuple[int, int], Tuple[int, int]]] = None
                for r in range(BOARD_SIZE):
                    for c in range(BOARD_SIZE):
                        if board.grid[r][c] != WHITE:
                            continue
                        for nr, nc in neighbors(r, c):
                            if board.grid[nr][nc] != BLACK or not board.can_card_remove_or_move(nr, nc):
                                continue
                            sim = board.clone()
                            mw = sim.meta.pop((r, c), StoneMeta())
                            mb = sim.meta.pop((nr, nc), StoneMeta())
                            sim.set_stone(r, c, BLACK, mb)
                            sim.set_stone(nr, nc, WHITE, mw)
                            sw = sim.sweep_zero_liberty_groups()
                            sc_s = len(sw["black"]) * 150.0 - len(sw["white"]) * 130.0
                            pre_eyes = sum(len(board.true_eyes_of_group(bg)) for bg in board.get_groups(BLACK))
                            post_eyes = sum(len(sim.true_eyes_of_group(bg)) for bg in sim.get_groups(BLACK))
                            if post_eyes < pre_eyes:
                                sc_s += 260.0
                            if best_swap is None or sc_s > best_swap[0]:
                                best_swap = (sc_s, (r, c), (nr, nc))
                if best_swap is not None:
                    _, (r, c), (nr, nc) = best_swap
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    mw = board.meta.pop((r, c), StoneMeta())
                    mb = board.meta.pop((nr, nc), StoneMeta())
                    if (r, c) in surge_power_map:
                        surge_power_map[(nr, nc)] = surge_power_map.pop((r, c))
                    board.set_stone(r, c, BLACK, mb)
                    board.set_stone(nr, nc, WHITE, mw)
                    handle_post_mutation_sweep(pre_nc, (nr, nc), pre_atari_sets=pre_atari)
            elif cid == "hoshi_awakening":
                open_h = [
                    p for p in sorted(HOSHI_POINTS)
                    if board.can_place(p[0], p[1], WHITE, allow_ko=ko_breaker_active, allow_suicide=next_stone_bomb)[0]
                ]
                if open_h:
                    def _grant_hoshi_reward(_res: Dict) -> None:
                        nonlocal energy
                        energy += 3 if ci.upgraded else 2
                        draw_cards(2, hand)

                    place_infused_white_stone(
                        open_h[0][0], open_h[0][1],
                        on_placed_before_triggers=_grant_hoshi_reward,
                    )
            elif cid == "liberty_drain":
                if liberty_drain_target is not None:
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    board.void_sparks.add(liberty_drain_target)
                    handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
            elif cid == "tigers_bite":
                mouths = find_tigers_mouths(board)
                if mouths:
                    jaw_pos, jaw_stones = mouths[0]
                    adj_bgs: List[Group] = []
                    seen_ids: Set[int] = set()
                    for sr, sc in [jaw_pos] + jaw_stones:
                        for nr, nc in neighbors(sr, sc):
                            if board.grid[nr][nc] == BLACK:
                                bg = board.group_at(nr, nc)
                                if bg is not None and bg.group_id not in seen_ids:
                                    seen_ids.add(bg.group_id)
                                    adj_bgs.append(bg)
                    if adj_bgs:
                        # Option B: Draw 2 cards & Stun adjacent Black group!
                        draw_cards(2, hand)
                        tgt = max(adj_bgs, key=lambda g: len(g.stones))
                        for bp in tgt.stones:
                            board.meta[bp].stunned_turns = max(board.meta[bp].stunned_turns, 1)
                        deny_group_intents(intents, tgt.stones)
                    elif board.can_place(
                        jaw_pos[0], jaw_pos[1], WHITE,
                        allow_ko=ko_breaker_active,
                        allow_suicide=next_stone_bomb,
                    )[0]:
                        # Option A: Place a free White stone inside the Tiger's Mouth jaw!
                        place_infused_white_stone(jaw_pos[0], jaw_pos[1])
                    else:
                        draw_cards(2, hand)
            elif cid == "bamboo_fortress":
                if board.has_bamboo_joint():
                    if not bamboo_fortress_energy_used:
                        bamboo_fortress_energy_used = True
                        energy += 1
                    if not bamboo_heal_used and hearts > 0:
                        bamboo_heal_used = True
                        hearts = min(max_hearts, hearts + 1)
            elif cid == "net_snare":
                # Enforce exact 1-stone (2-stone upgraded) 2-liberty target + 2 diagonal Ghost Pins!
                max_sz = 2 if ci.upgraded else 1
                targets = [g for g in board.get_groups(BLACK) if len(g.stones) <= max_sz and len(g.liberties) == 2]
                if targets:
                    tgt = targets[0]
                    diag_pins: List[Tuple[int, int]] = []
                    for sr, sc in sorted(tgt.stones):
                        for dr, dc in DIAGS:
                            pr, pc = sr + dr, sc + dc
                            if in_bounds(pr, pc) and board.grid[pr][pc] == EMPTY and (pr, pc) not in board.void_sparks:
                                if (pr, pc) not in diag_pins:
                                    diag_pins.append((pr, pc))
                    # Prioritize diagonal pins orthogonally adjacent to the target's 2 liberties
                    diag_pins.sort(
                        key=lambda p: sum(1 for lr, lc in tgt.liberties if abs(p[0] - lr) + abs(p[1] - lc) == 1),
                        reverse=True,
                    )
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    for pin in diag_pins[:2]:
                        board.void_sparks.add(pin)
                    handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
            elif cid == "crumble_core":
                # Search ALL White groups for best sacrifice adjacent to up to 2 non-Crown Black stones
                best_sac: Optional[Tuple[int, Tuple[int, int], List[Tuple[int, int]]]] = None
                for wg in board.get_groups(WHITE):
                    for wr, wc in sorted(wg.stones):
                        adj_b = [
                            p for p in neighbors(wr, wc)
                            if board.grid[p[0]][p[1]] == BLACK and board.can_card_remove_or_move(p[0], p[1])
                        ]
                        if adj_b and (best_sac is None or len(adj_b) > best_sac[0]):
                            best_sac = (len(adj_b), (wr, wc), adj_b)
                if best_sac is not None:
                    _, (wr, wc), adj_b = best_sac
                    pre_atari = snapshot_atari_groups()
                    pre_nc = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                    board.remove_stone(wr, wc)
                    surge_power_map.pop((wr, wc), None)
                    if bowl.ko_sac_bonus:
                        energy += 1
                        draw_cards(1, hand)
                    for bp in adj_b[:2]:
                        board.remove_stone(*bp)
                        captures_total += 1
                    handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
            elif cid == "shatter_eye":
                for bg in board.get_groups(BLACK):
                    eyes = board.true_eyes_of_group(bg)
                    if eyes:
                        pre_atari = snapshot_atari_groups()
                        pre_nc = sum(1 for g in board.get_groups(BLACK) if not g.has_crown)
                        for nr, nc in neighbors(*eyes[0]):
                            if board.grid[nr][nc] == BLACK and board.can_card_remove_or_move(nr, nc):
                                board.remove_stone(nr, nc)
                                captures_total += 1
                                handle_post_mutation_sweep(pre_nc, pre_atari_sets=pre_atari)
                                break
                        break

            if not exhaust_this:
                discard_pile.append(ci)
            if hearts <= 0:
                break

        for rem in hand:
            rem.temp_free = False
        discard_pile.extend(hand)
        hand.clear()

        if hearts <= 0:
            return room_result(won=False)

        if check_victory():
            return room_result(won=True)

        # Clear Thunder Clap's temporary Player-Phase Void Sparks before Enemy Resolution (re-validating Ko)
        if thunder_clap_sparks:
            board.clear_void_sparks(thunder_clap_sparks)
            thunder_clap_sparks.clear()

        # Tiger's Mouth Amulet: grant 1-turn Anchor indestructibility only for a newly formed Tiger's Mouth this turn
        current_tms = find_tigers_mouths(board)
        new_tms = [(jaw, jstones) for jaw, jstones in current_tms if jaw not in observed_tigers_mouths]
        if new_tms:
            if "tigers_mouth_amulet" in charms:
                _, jaw_stones = new_tms[0]
                for ws in jaw_stones:
                    if ws in board.meta:
                        board.meta[ws].anchor_turns = max(board.meta[ws].anchor_turns, 1)
            for jaw, _ in new_tms:
                observed_tigers_mouths.add(jaw)

        # --- ENEMY RESOLUTION PHASE (Canonical engine.resolve_enemy_intents) ---
        pre_atari_enemy = snapshot_atari_groups()
        pre_nc_enemy = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
        eres = resolve_enemy_intents(
            board,
            intents,
            martyr_active=martyr_active,
            snapback_mirror_available=("snapback_mirror" in charms and not snapback_mirror_used),
            sente_stunned_group_id=(-999 if pure_tenuki else sente_stunned_group_id),
            prev_sente_stunned_stones=(None if pure_tenuki else prev_sente_stunned_stones),
        )
        prev_sente_stunned_stones = set() if pure_tenuki else set(eres.get("next_sente_stunned_stones", set()))

        # Snapback Mirror consumed -> return free copy of last played card at start of next turn!
        if eres["snapback_mirror_consumed"]:
            snapback_mirror_used = True
            if last_played_card is not None:
                next_turn_mirror_cards.append(
                    CardInstance(last_played_card.card_id, last_played_card.upgraded, temp_free=True)
                )

        # Apply Heart damage from Enemy-Phase White captures (Time-Stone Charm may undo 1/floor)
        if eres["white_captured_damage"] > 0:
            actual_cap_dmg = apply_heart_damage(eres["white_captured_damage"])
            white_captured_dmg += actual_cap_dmg
        if hearts <= 0:
            return room_result(won=False)

        # Process Bomb blasts, Ko bonuses, Martyr's Seal, Cracked Porcelain Bowl & Ember Fuse
        for it, res in eres["executed"]:
            if res["bomb_blasted"]:
                apply_capture_triggers(
                    [], res["bomb_blasted"], 1, None, pre_nc_enemy,
                    pre_atari_sets=pre_atari_enemy, in_enemy_phase=True,
                )
                pre_atari_enemy = snapshot_atari_groups()
                pre_nc_enemy = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
            if res["ko_triggered"] and bowl.ko_sac_bonus:
                next_turn_bonus_energy += 1
                next_turn_bonus_draw += 1
            for cr, cc, cm in res["captured"]:
                surge_power_map.pop((cr, cc), None)
                if martyr_active:
                    next_turn_bonus_energy += 1
                    if martyr_upgraded:
                        next_turn_bonus_draw += 1
                if bowl.ko_sac_bonus:
                    next_turn_bonus_energy += 1
                    next_turn_bonus_draw += 1
                if cm.bomb and "ember_fuse" in charms:
                    next_turn_bonus_draw += 1
                    next_turn_void_sparks.add((cr, cc))

        # Count Snapback auto-recaptures cleanly through apply_capture_triggers!
        for sr, sc, sres in eres["snapback_recaptures"]:
            apply_capture_triggers(
                sres["captured"], sres["bomb_blasted"], sres["captured_groups"],
                (sr, sc), pre_nc_enemy, pre_atari_sets=pre_atari_enemy, in_enemy_phase=True,
            )
            pre_atari_enemy = snapshot_atari_groups()
            pre_nc_enemy = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)

        # Ladder Maker automatic pursuit whenever a watched Black group extends!
        if ladder_watches:
            for it, _ in eres["executed"]:
                ng = board.group_at(it.row, it.col)
                if ng is not None:
                    for lw in ladder_watches:
                        if ng is None:
                            break
                        if lw["pursuits_left"] > 0 and (lw["stones"] & ng.stones):
                            legal_libs = [
                                p for p in sorted(ng.liberties)
                                if board.can_place(p[0], p[1], WHITE)[0]
                            ]
                            if legal_libs:
                                def _pursue_key(p: Tuple[int, int]) -> Tuple[int, int, int, int]:
                                    sim = board.clone()
                                    sim.place_stone(p[0], p[1], WHITE)
                                    post_ng = sim.group_at(it.row, it.col)
                                    post_libs = len(post_ng.liberties) if post_ng is not None else 0
                                    own_g = sim.group_at(p[0], p[1])
                                    self_atari = 1 if (own_g is not None and len(own_g.liberties) == 1) else 0
                                    return (post_libs, self_atari, p[0], p[1])

                                pursue = min(legal_libs, key=_pursue_key)
                                pre_atari_l = snapshot_atari_groups()
                                pre_nc_l = sum(1 for bg in board.get_groups(BLACK) if not bg.has_crown)
                                lres = board.place_stone(pursue[0], pursue[1], WHITE)
                                if lres["ok"]:
                                    lw["pursuits_left"] -= 1
                                    ng = board.group_at(it.row, it.col)
                                    lw["stones"] = set(ng.stones) if ng else set()
                                    apply_capture_triggers(
                                        lres["captured"], lres["bomb_blasted"], lres["captured_groups"],
                                        pursue, pre_nc_l, pre_atari_sets=pre_atari_l, in_enemy_phase=True,
                                    )
                    ladder_watches = [lw for lw in ladder_watches if lw["pursuits_left"] > 0 and lw["stones"]]

        if hearts <= 0:
            return room_result(won=False)

        if check_victory():
            return room_result(won=True)

        # Canonical Two-Eye Eruption Check via engine.evaluate_two_eye_eruptions()!
        two_eye_res = evaluate_two_eye_eruptions(board, is_boss=(enc.tier == "boss"))
        if two_eye_res["eruption_count"] > 0:
            two_eye_eruptions += two_eye_res["eruption_count"]
            apply_heart_damage(two_eye_res["damage"])

        # Overtime Turn Clock Check
        if turn > turn_limit:
            hearts -= 1
            overtime_dmg += 1

        if hearts <= 0:
            return room_result(won=False)

    return room_result(won=False, soft_lock=True)


def simulate_run(bowl_id: str, policy: str, seed: int, difficulty: str = "standard") -> RunStats:
    rng = random.Random(seed)
    bowl = BOWLS[bowl_id]
    is_dan = difficulty == "dan"
    max_hearts = max(3, bowl.max_hearts - 1) if is_dan else bowl.max_hearts
    hearts = max_hearts
    gold = bowl.start_gold
    base_deck = bowl.starter_deck if bowl.starter_deck else tuple(STARTER_DECK)
    deck = [CardInstance(cid) for cid in base_deck]
    for ec in bowl.extra_cards:
        deck.append(CardInstance(ec))

    available_charms = list(CHARMS)
    rng.shuffle(available_charms)
    charms: List[str] = []
    for _ in range(bowl.start_charms):
        if available_charms:
            charms.append(available_charms.pop())

    all_card_ids = list(CARDS.keys())
    rare_card_ids = [cid for cid, c in CARDS.items() if c.rarity == "rare"]
    elite_card_ids = [cid for cid, c in CARDS.items() if c.rarity in ("uncommon", "rare")]
    non_rare_ids = [cid for cid, c in CARDS.items() if c.rarity != "rare"]

    master_card_tier = [
        "chain_lightning", "double_move", "bomb_stone", "sente_stride", "shatter_eye",
        "forked_atari", "hoshi_awakening", "warikomi_wedge", "time_freeze", "ladder_maker",
        "thunder_clap", "calm_breath", "push_stone",
    ]
    master_upgrade_tier = [
        "double_move", "chain_lightning", "bomb_stone", "shatter_eye", "sente_stride",
        "ladder_maker", "push_stone", "ko_breaker", "calm_breath", "forked_atari",
        "warikomi_wedge", "time_freeze", "thunder_clap",
    ]
    weak_purge_tier = [
        "ko_breaker", "bamboo_fortress", "tigers_bite", "martyrs_seal", "net_snare",
        "snapback_trap", "liberty_drain", "surge_stone", "anchor_stone", "crumble_core",
    ]

    total_turns = 0
    sente_denials = 0
    two_eye_eruptions = 0
    white_captured_dmg = 0
    overtime_dmg = 0
    captures_total = 0
    boss_kills = 0
    floors_cleared = 0
    rooms_attempted = 0
    shrines_visited = 0
    merchants_visited = 0
    events_visited = 0
    soft_locks = 0
    purges_used = 0

    def purge_weakest_card() -> bool:
        if len(deck) <= 6:
            return False
        for wid in weak_purge_tier:
            idx = next((i for i, c in enumerate(deck) if c.card_id == wid and not c.upgraded), None)
            if idx is not None:
                deck.pop(idx)
                return True
        return False

    # Generate canonical 12-floor planar branching DAG (matches docs/04 §3 & assets/03)
    dungeon_map = generate_dungeon_map(rng)

    def node_value(node: MapNode) -> float:
        """Policy-appropriate heuristic value of visiting a single DAG node."""
        nt = node.node_type
        unup_top = any(c.card_id in master_upgrade_tier[:6] and not c.upgraded for c in deck)
        unup_any = any(not c.upgraded for c in deck)
        if policy == "novice":
            if nt == "shrine":
                if hearts <= max_hearts - 2:
                    return 6.0
                return 2.5 if unup_any else 1.0
            if nt == "merchant":
                return 4.5 if gold >= 120 else (2.2 if gold >= 75 else 0.5)
            if nt == "elite":
                return 2.2 if hearts >= max_hearts - 1 else 0.4
            if nt == "event":
                return 2.4
            return 2.6  # combat

        if policy == "tactical":
            low_hp = (hearts <= max_hearts - 2) or (max_hearts <= 4 and hearts <= 2)
            glass_hurt = (max_hearts <= 4 and hearts <= 3)
            if nt == "shrine":
                if low_hp:
                    return 9.5
                if "lotus_incense" in charms and hearts < max_hearts and unup_any:
                    return 8.0
                if glass_hurt and node.floor in (3, 7, 11):
                    return 6.8
                if hearts == max_hearts - 1 and node.floor in (7, 11):
                    return 5.4
                if bowl.turn1_bonus_energy < 0 and unup_top:
                    return 5.6
                return 4.0 if unup_top else (2.4 if unup_any else 0.8)
            if nt == "merchant":
                if gold >= 120:
                    return 6.4 + (1.4 if bowl.free_rerolls else 0.0)
                if gold >= 75:
                    return 3.8 + (1.0 if bowl.free_rerolls or "lantern_clarity" in charms else 0.0)
                return 0.4
            if nt == "elite":
                if hearts <= 2 or (max_hearts <= 4 and hearts <= 3 and node.floor >= 7):
                    return 0.4
                if hearts >= max_hearts - 1 and not (max_hearts <= 4 and hearts <= 3):
                    return 6.5
                return 4.0
            if nt == "event":
                return 4.2 if hearts >= 3 else 1.5
            return 4.0  # combat (gold + draft)

        # master policy: optimal Act-level value weighting
        if nt == "shrine":
            if hearts <= max_hearts - 2:
                return 10.5
            if "lotus_incense" in charms and hearts < max_hearts and unup_any:
                return 8.5
            if hearts == max_hearts - 1 and node.floor == 11:
                return 6.8
            if unup_top:
                return 5.2
            return 2.5 if (len(deck) > 9 and not clear_mind_used_act) else 1.0
        if nt == "merchant":
            if gold >= 120:
                return 7.4 + (1.5 if bowl.free_rerolls else 0.0)
            if gold >= 75 and (len(deck) > 9 or len(deck) < 10):
                return 4.2 + (1.0 if bowl.free_rerolls or "lantern_clarity" in charms else 0.0)
            return 0.3
        if nt == "elite":
            if hearts <= 2:
                return 0.2
            if hearts >= max_hearts - 1:
                return 8.2
            return 5.5
        if nt == "event":
            # Master solves Ancient Tsumego Slab 82% of the time (Rare + Charm!)
            return 5.8 if hearts >= 2 else 1.2
        return 4.4  # combat

    def act_lookahead_value(floor_idx: int, lane: int, depth: int) -> float:
        node = dungeon_map[floor_idx][lane]
        val = node_value(node)
        if depth <= 0 or node.node_type == "boss" or floor_idx + 1 >= 12:
            return val
        next_nodes = dungeon_map[floor_idx + 1]
        if next_nodes[0].node_type == "boss":
            return val
        best_next = max(act_lookahead_value(floor_idx + 1, nl, depth - 1) for nl in node.edges)
        return val + 0.65 * best_next

    def choose_lane(floor_idx: int, candidate_lanes: List[int]) -> int:
        if len(candidate_lanes) == 1:
            return candidate_lanes[0]
        if policy == "random":
            return rng.choice(candidate_lanes)
        if policy == "novice":
            # Novice looks only at immediate floor node with slight noise
            scored = [(node_value(dungeon_map[floor_idx][l]) + rng.uniform(-0.8, 0.8), l) for l in candidate_lanes]
            scored.sort(key=lambda x: x[0], reverse=True)
            return scored[0][1]
        if policy == "tactical":
            # Tactical uses 1-floor Act lookahead with small tie-break variance
            scored = [(act_lookahead_value(floor_idx, l, 1) + rng.uniform(-0.4, 0.4), l) for l in candidate_lanes]
            scored.sort(key=lambda x: x[0], reverse=True)
            return scored[0][1]
        # Master evaluates full remaining Act path to the Boss
        scored = [(act_lookahead_value(floor_idx, l, 3), l) for l in candidate_lanes]
        scored.sort(key=lambda x: x[0], reverse=True)
        return scored[0][1]

    clear_mind_used_act = False
    time_stone_available_act = True
    current_act = 0
    candidate_lanes = list(range(len(dungeon_map[0])))

    for floor_idx in range(12):
        lane = choose_lane(floor_idx, candidate_lanes)
        node = dungeon_map[floor_idx][lane]
        if node.act != current_act:
            current_act = node.act
            clear_mind_used_act = False
            time_stone_available_act = True

        # --- NON-COMBAT FLOOR NODES (consume this floor; 0 free pit-stops!) ---
        if node.node_type == "event":
            events_visited += 1
            if policy != "random":
                ev_roll = rng.random()
                if ev_roll < 0.45:
                    # The Ancient Tsumego Slab: 1-move puzzle -> Rare Card & Go Charm; fail -> -1 Heart (non-lethal)
                    solved = rng.random() < (0.82 if policy == "master" else (0.58 if policy == "tactical" else 0.42))
                    if solved:
                        deck.append(CardInstance(rng.choice(rare_card_ids)))
                        if available_charms:
                            charms.append(available_charms.pop())
                    else:
                        hearts = max(1, hearts - 1)
                elif ev_roll < 0.72:
                    # The Cracked Goke: Trade 1 Max Heart to upgrade 2 random cards immediately
                    unup = [c for c in deck if not c.upgraded]
                    if policy in ("tactical", "master") and max_hearts >= 5 and hearts >= 4 and len(unup) >= 2:
                        max_hearts -= 1
                        hearts = min(hearts, max_hearts)
                        for c in rng.sample(unup, k=2):
                            c.upgraded = True
                else:
                    # The Traveling 9-Dan: Duplicate best card OR transform weak card into random Rare
                    if policy == "master" and len(deck) < 11:
                        best_c = next((c for cid in master_card_tier for c in deck if c.card_id == cid), None)
                        if best_c is not None:
                            deck.append(CardInstance(best_c.card_id, best_c.upgraded))
                    else:
                        weak_c = next((c for wid in weak_purge_tier for c in deck if c.card_id == wid and not c.upgraded), None)
                        if weak_c is not None:
                            weak_c.card_id = rng.choice(rare_card_ids)
                        elif len(deck) < 12:
                            best_c = next((c for cid in master_card_tier for c in deck if c.card_id == cid), deck[0])
                            deck.append(CardInstance(best_c.card_id, best_c.upgraded))
            else:
                # Random policy clicks randomly at Mystery Shrine
                if rng.random() < 0.45:
                    if rng.random() < 0.20:
                        deck.append(CardInstance(rng.choice(rare_card_ids)))
                    else:
                        hearts = max(1, hearts - 1)
            floors_cleared += 1
            candidate_lanes = node.edges
            continue

        if node.node_type == "shrine":
            shrines_visited += 1
            unup = [c for c in deck if not c.upgraded]
            if policy == "random":
                choice = rng.choice(["heal", "upgrade", "purge"])
                if choice == "heal":
                    hearts = min(max_hearts, hearts + 2)
                elif choice == "upgrade" and unup:
                    rng.choice(unup).upgraded = True
                elif choice == "purge" and not clear_mind_used_act and len(deck) > 6:
                    deck.pop(rng.randrange(len(deck)))
                    clear_mind_used_act = True
            else:
                need_heal = (hearts <= max_hearts - 2) or (hearts < max_hearts and "lotus_incense" in charms) or (hearts <= max_hearts - 1 and node.floor == 11)
                if need_heal:
                    hearts = min(max_hearts, hearts + 2)
                    if "lotus_incense" in charms and unup:
                        if policy == "master":
                            pick_u = next((c for cid in master_upgrade_tier for c in unup if c.card_id == cid), unup[0])
                        elif policy == "tactical":
                            pick_u = next((c for cid in master_upgrade_tier[:6] for c in unup if c.card_id == cid), rng.choice(unup))
                        else:
                            pick_u = rng.choice(unup)
                        pick_u.upgraded = True
                elif policy == "master" and not clear_mind_used_act and len(deck) >= 10 and not unup:
                    if purge_weakest_card():
                        clear_mind_used_act = True
                elif unup:
                    if policy == "master":
                        pick_u = next((c for cid in master_upgrade_tier for c in unup if c.card_id == cid), unup[0])
                    elif policy == "tactical":
                        pick_u = next((c for cid in master_upgrade_tier[:6] for c in unup if c.card_id == cid), rng.choice(unup))
                    else:
                        pick_u = rng.choice(unup)
                    pick_u.upgraded = True
                elif not clear_mind_used_act and policy in ("tactical", "master") and len(deck) > 8:
                    if purge_weakest_card():
                        clear_mind_used_act = True
                elif hearts < max_hearts:
                    hearts = min(max_hearts, hearts + 2)
            floors_cleared += 1
            candidate_lanes = node.edges
            continue

        if node.node_type == "merchant":
            merchants_visited += 1
            if policy != "random":
                def roll_shop_stock() -> Tuple[List[str], List[str]]:
                    shop_cards = [rng.choice(rare_card_ids)] + rng.sample(non_rare_ids, k=3)
                    shop_charms = available_charms[-3:] if len(available_charms) >= 3 else list(available_charms)
                    return shop_cards, shop_charms

                shop_cards, shop_charms = roll_shop_stock()

                # Golden Dragon Bowl Free Reroll (or paid 25g reroll for Master if stock is weak)
                wants_reroll = not any(c in master_card_tier[:5] for c in shop_cards)
                if wants_reroll:
                    if bowl.free_rerolls:
                        shop_cards, shop_charms = roll_shop_stock()
                    elif policy == "master" and gold >= 145:
                        gold -= 25
                        shop_cards, shop_charms = roll_shop_stock()

                # Buy Go Charm (120g)
                if gold >= 120 and shop_charms:
                    gold -= 120
                    bought_charm = shop_charms[-1]
                    if bought_charm in available_charms:
                        available_charms.remove(bought_charm)
                    charms.append(bought_charm)

                # Merchant Purge (75g + 25g/use; 50% off with Lantern of Clarity!)
                purge_cost = 75 + 25 * purges_used
                if "lantern_clarity" in charms:
                    purge_cost //= 2
                if policy == "master" and len(deck) > 8 and gold >= purge_cost:
                    if purge_weakest_card():
                        gold -= purge_cost
                        purges_used += 1
                elif policy == "tactical" and "lantern_clarity" in charms and len(deck) > 10 and gold >= purge_cost:
                    if purge_weakest_card():
                        gold -= purge_cost
                        purges_used += 1

                # Buy high-value Magic Card (75g)
                if gold >= 75 and policy == "master" and len(deck) < 11:
                    best_shop = next((cid for cid in master_card_tier if cid in shop_cards), None)
                    if best_shop is not None:
                        gold -= 75
                        deck.append(CardInstance(best_shop))
                elif gold >= 75 and policy == "tactical" and len(deck) < 12:
                    best_shop = next((cid for cid in master_card_tier[:6] if cid in shop_cards), None)
                    if best_shop is not None:
                        gold -= 75
                        deck.append(CardInstance(best_shop))
                elif gold >= 75 and policy == "novice" and len(deck) < 12:
                    gold -= 75
                    deck.append(CardInstance(rng.choice(shop_cards)))
            floors_cleared += 1
            candidate_lanes = node.edges
            continue

        # --- COMBAT / ELITE / BOSS FLOOR NODE ---
        enc = node.encounter
        assert enc is not None
        rooms_attempted += 1
        res = simulate_room(
            enc, bowl, deck, charms, hearts, max_hearts, policy, rng,
            time_stone_available=time_stone_available_act,
            difficulty=difficulty,
        )
        if res.get("time_stone_consumed"):
            time_stone_available_act = False
        total_turns += res["turns"]
        sente_denials += res["sente_denials"]
        two_eye_eruptions += res["two_eye_eruptions"]
        white_captured_dmg += res["white_captured_dmg"]
        overtime_dmg += res["overtime_dmg"]
        captures_total += res["captures"]
        gold += res["gold"]
        hearts = res["hearts"]
        if res["soft_lock"]:
            soft_locks += 1

        if not res["won"]:
            return RunStats(
                won=False,
                floors_cleared=floors_cleared,
                total_turns=total_turns,
                hearts_left=0,
                sente_denials=sente_denials,
                two_eye_eruptions=two_eye_eruptions,
                white_captured_dmg=white_captured_dmg,
                overtime_dmg=overtime_dmg,
                captures_total=captures_total,
                boss_kills=boss_kills,
                rooms_attempted=rooms_attempted,
                shrines_visited=shrines_visited,
                merchants_visited=merchants_visited,
                events_visited=events_visited,
                soft_locks=soft_locks,
            )

        floors_cleared += 1
        gold += 70 if enc.tier == "elite" else (90 if enc.tier == "boss" else 38)

        # Post-combat Card Draft (Elites award Rare/Uncommon Draft per docs/04 §3)
        n_offers = 4 if "carvers_chisel" in charms else 3
        draft_pool = elite_card_ids if enc.tier == "elite" else all_card_ids
        offers = rng.sample(draft_pool, k=min(n_offers, len(draft_pool)))
        if policy == "random":
            deck.append(CardInstance(rng.choice(offers)))
        elif policy == "novice":
            if len(deck) < 11:
                pick = next((p for p in master_card_tier[:5] if p in offers), rng.choice(offers))
                deck.append(CardInstance(pick))
            else:
                gold += 25
        elif policy == "tactical":
            if len(deck) < 13:
                pick = next((p for p in master_card_tier[:8] if p in offers), offers[0])
                deck.append(CardInstance(pick))
            else:
                gold += 25
        else:  # master: tight synergistic deck, skips weak offers for +25g!
            top_pick = next((p for p in master_card_tier[:8] if p in offers), None)
            if top_pick is not None and len(deck) < 10:
                deck.append(CardInstance(top_pick))
            else:
                gold += 25

        if enc.tier in ("elite", "boss") and available_charms:
            charms.append(available_charms.pop())
        if enc.tier == "boss":
            boss_kills += 1
            hearts = min(max_hearts, hearts + 2)

        candidate_lanes = node.edges

    return RunStats(
        won=True,
        floors_cleared=floors_cleared,
        total_turns=total_turns,
        hearts_left=hearts,
        sente_denials=sente_denials,
        two_eye_eruptions=two_eye_eruptions,
        white_captured_dmg=white_captured_dmg,
        overtime_dmg=overtime_dmg,
        captures_total=captures_total,
        boss_kills=boss_kills,
        rooms_attempted=rooms_attempted,
        shrines_visited=shrines_visited,
        merchants_visited=merchants_visited,
        events_visited=events_visited,
        soft_locks=soft_locks,
    )


def _worker(args: Tuple[str, str, int, str]) -> RunStats:
    bowl_id, policy, seed, difficulty = args
    return simulate_run(bowl_id, policy, seed, difficulty=difficulty)


def run_suite(runs_per_policy: int = 250, runs_per_bowl: int = 200, difficulty: str = "standard") -> Dict:
    from concurrent.futures import ProcessPoolExecutor
    import os

    report: Dict = {"difficulty": difficulty, "policies": {}, "bowls": {}, "integrity": {"crashes": 0, "soft_locks": 0}}
    workers = min(8, os.cpu_count() or 4)

    with ProcessPoolExecutor(max_workers=workers) as ex:
        # 1. Policy benchmark on Kaya Wood Bowl
        for pol in ("random", "novice", "tactical", "master"):
            tasks = [("kaya", pol, 1000 + i * 17, difficulty) for i in range(runs_per_policy)]
            stats = list(ex.map(_worker, tasks))
            win_rate = sum(1 for s in stats if s.won) / len(stats)
            avg_floors = statistics.mean(s.floors_cleared for s in stats)
            avg_turns_per_floor = statistics.mean(
                s.total_turns / max(1, s.rooms_attempted) for s in stats
            )
            avg_battles = statistics.mean(s.rooms_attempted for s in stats)
            avg_non_combat = statistics.mean(
                s.shrines_visited + s.merchants_visited + s.events_visited for s in stats
            )
            avg_sente = statistics.mean(s.sente_denials for s in stats)
            eruption_runs = sum(1 for s in stats if s.two_eye_eruptions > 0) / len(stats)
            avg_cap_dmg = statistics.mean(s.white_captured_dmg for s in stats)
            avg_ot_dmg = statistics.mean(s.overtime_dmg for s in stats)
            soft_locks = sum(s.soft_locks for s in stats)
            report["integrity"]["soft_locks"] += soft_locks
            report["policies"][pol] = {
                "runs": len(stats),
                "win_rate_pct": round(win_rate * 100, 1),
                "avg_floors": round(avg_floors, 2),
                "avg_battles": round(avg_battles, 2),
                "avg_non_combat": round(avg_non_combat, 2),
                "avg_turns_per_floor": round(avg_turns_per_floor, 2),
                "avg_sente_denials": round(avg_sente, 2),
                "runs_with_two_eye_eruption_pct": round(eruption_runs * 100, 1),
                "avg_white_capture_dmg": round(avg_cap_dmg, 2),
                "avg_overtime_dmg": round(avg_ot_dmg, 2),
                "soft_locks": soft_locks,
            }

        # 2. All 8 Go Bowls under Tactical policy
        for bid in BOWLS:
            tasks = [(bid, "tactical", 5000 + i * 29, difficulty) for i in range(runs_per_bowl)]
            stats = list(ex.map(_worker, tasks))
            win_rate = sum(1 for s in stats if s.won) / len(stats)
            avg_floors = statistics.mean(s.floors_cleared for s in stats)
            avg_battles = statistics.mean(s.rooms_attempted for s in stats)
            avg_turns = statistics.mean(
                s.total_turns / max(1, s.rooms_attempted) for s in stats
            )
            soft_locks = sum(s.soft_locks for s in stats)
            report["integrity"]["soft_locks"] += soft_locks
            report["bowls"][bid] = {
                "name": BOWLS[bid].name,
                "runs": len(stats),
                "win_rate_pct": round(win_rate * 100, 1),
                "avg_floors": round(avg_floors, 2),
                "avg_battles": round(avg_battles, 2),
                "avg_turns_per_floor": round(avg_turns, 2),
                "soft_locks": soft_locks,
            }

    return report


def verify_lethal_sweep_boundaries() -> Dict[str, Dict]:
    """Boundary tests for 1-HP Start-of-Turn Anchor expiry and Player-Phase Push/Swap lethal self-sweeps."""
    from engine import CRACKED

    results: Dict[str, Dict] = {}
    orig_build = build_board

    def _seed_card_first(first_id: str, card_ids: List[str]) -> int:
        for sd in range(100):
            r = random.Random(sd)
            dp = list(card_ids)
            r.shuffle(dp)
            if dp[-1] == first_id:
                return sd
        raise RuntimeError(f"Could not find seed placing {first_id} first")

    # 1. 1-HP Start-of-Turn expired Anchor Stone with 0 Black stones (zombie check_victory trap)
    try:
        def _build_anchor_zombie(enc: EncounterDef, challenge: bool = False) -> GoBoard:
            b = orig_build(enc, challenge=challenge)
            b.grid[0][1] = CRACKED
            b.grid[1][0] = CRACKED
            b.set_stone(0, 0, WHITE, StoneMeta(anchor_turns=1))
            return b

        globals()["build_board"] = _build_anchor_zombie
        enc_empty = EncounterDef("test_anchor_zombie", "Test Anchor Zombie", 1, "combat", 10, None, [], [], [])
        res_az = simulate_room(
            enc_empty, BOWLS["kaya"], [CardInstance("bamboo_fortress")], [],
            1, 5, "tactical", random.Random(42),
        )
        assert res_az["won"] is False and res_az["hearts"] == 0 and res_az["turns"] == 1 and res_az["white_captured_dmg"] == 1, res_az
        results["start_of_turn_anchor_zombie"] = res_az

        # 2. 1-HP Start-of-Turn expired Anchor Stone with live Bamboo Joint + Bamboo Fortress (resurrection trap)
        def _build_anchor_resurrect(enc: EncounterDef, challenge: bool = False) -> GoBoard:
            b = orig_build(enc, challenge=challenge)
            b.grid[0][1] = CRACKED
            b.grid[1][0] = CRACKED
            b.set_stone(0, 0, WHITE, StoneMeta(anchor_turns=1))
            for p in ((5, 5), (5, 7), (6, 5), (6, 7)):
                b.set_stone(p[0], p[1], WHITE, StoneMeta())
            b.set_stone(8, 8, BLACK, StoneMeta(archetype="crawler"))
            return b

        globals()["build_board"] = _build_anchor_resurrect
        res_ar = simulate_room(
            enc_empty, BOWLS["kaya"], [CardInstance("bamboo_fortress")] * 4, [],
            1, 5, "tactical", random.Random(42),
        )
        assert res_ar["won"] is False and res_ar["hearts"] == 0 and res_ar["turns"] == 1 and res_ar["white_captured_dmg"] == 1, res_ar
        results["start_of_turn_anchor_resurrect"] = res_ar
    finally:
        globals()["build_board"] = orig_build

    # 3. 1-HP Player-Phase lethal Push Stone self-sweep + Bamboo Fortress resurrection trap
    enc_push = EncounterDef(
        "test_push_lethal", "Test Push Lethal", 1, "combat", 10, None,
        [
            (0, 1, "crawler", False), (0, 2, "crawler", False),
            (1, 2, "crawler", False), (2, 1, "crawler", False),
            (2, 2, "crawler", False),
        ],
        [(1, 0), (6, 6), (6, 8), (7, 6), (7, 8)],
        [(0, 0), (2, 0), (0, 3), (3, 1)],
    )
    push_seed = _seed_card_first("push_stone", ["push_stone", "bamboo_fortress"])
    res_push = simulate_room(
        enc_push, BOWLS["kaya"],
        [CardInstance("push_stone"), CardInstance("bamboo_fortress")],
        [], 1, 5, "novice", random.Random(push_seed),
    )
    assert res_push["won"] is False and res_push["hearts"] == 0 and res_push["turns"] == 1 and res_push["white_captured_dmg"] == 1, res_push
    results["player_phase_push_self_sweep"] = res_push

    # 4. 1-HP Player-Phase lethal Phantom Swap self-sweep + Bamboo Fortress resurrection trap
    enc_swap = EncounterDef(
        "test_swap_lethal", "Test Swap Lethal", 1, "combat", 10, None,
        [
            (0, 1, "crawler", False), (1, 0, "crawler", False),
            (1, 1, "crawler", False), (1, 2, "crawler", False),
            (0, 2, "crawler", False), (8, 0, "crawler", False),
        ],
        [(2, 1), (6, 6), (6, 8), (7, 6), (7, 8)],
        [(2, 0), (2, 2), (7, 0)],
    )
    swap_seed = _seed_card_first("phantom_swap", ["phantom_swap", "bamboo_fortress"])
    res_swap = simulate_room(
        enc_swap, BOWLS["kaya"],
        [CardInstance("phantom_swap", upgraded=True), CardInstance("bamboo_fortress")],
        [], 1, 5, "novice", random.Random(swap_seed),
    )
    assert res_swap["won"] is False and res_swap["hearts"] == 0 and res_swap["turns"] == 1 and res_swap["white_captured_dmg"] == 1, res_swap
    results["player_phase_swap_self_sweep"] = res_swap

    return results


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selftest":
        print(json.dumps({"selftest": "PASS", "cases": verify_lethal_sweep_boundaries()}, indent=2))
    else:
        r_pol = int(sys.argv[1]) if len(sys.argv) > 1 else 250
        r_bowl = int(sys.argv[2]) if len(sys.argv) > 2 else 200
        diff = sys.argv[3] if len(sys.argv) > 3 else "standard"
        rep = run_suite(r_pol, r_bowl, difficulty=diff)
        print(json.dumps(rep, indent=2))
