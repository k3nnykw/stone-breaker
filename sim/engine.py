"""
Stone Breaker — Pure 9x9 Go Liberties, Two-Eye, Ko & Sente Denial Engine.
Exact deterministic rules engine shared as the mathematical reference for balance
simulations and the WebGPU iPad client.
"""
from __future__ import annotations
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Set, Tuple

BOARD_SIZE = 9
EMPTY = 0
WHITE = 1
BLACK = 2
CRACKED = 3

HOSHI_POINTS: Set[Tuple[int, int]] = {(2, 2), (2, 6), (4, 4), (6, 2), (6, 6)}
CORNER_POINTS: Set[Tuple[int, int]] = {(0, 0), (0, 8), (8, 0), (8, 8)}
ORTHO = ((-1, 0), (1, 0), (0, -1), (0, 1))
DIAGS = ((-1, -1), (-1, 1), (1, -1), (1, 1))
ARCHETYPE_PRECEDENCE: Dict[str, int] = {
    "crawler": 0,
    "golem": 1,
    "hunter": 2,
    "ko_phantom": 3,
    "splitter": 4,
    "eye_weaver": 5,
    "boss_guard": 6,
    "crown_core": 7,
}


def in_bounds(r: int, c: int) -> bool:
    return 0 <= r < BOARD_SIZE and 0 <= c < BOARD_SIZE


def neighbors(r: int, c: int) -> List[Tuple[int, int]]:
    return [(r + dr, c + dc) for dr, dc in ORTHO if in_bounds(r + dr, c + dc)]


@dataclass
class StoneMeta:
    archetype: str = "crawler"   # Black: crawler|eye_weaver|hunter|splitter|ko_phantom|golem|boss_guard|crown_core
    crown: bool = False          # Boss Crown Core (blast-immune; dies strictly at 0 liberties)
    bomb: bool = False           # White Bomb Stone
    anchor_turns: int = 0        # White Indestructible Anchor Stone turns remaining
    decoy: bool = False          # White Snapback/Warikomi decoy (0 heart loss on capture)
    snapback: bool = False       # If captured by Black, immediately auto-recapture
    surge: bool = False          # Grants +1 Energy & +1 Draw when involved in a capture
    ladder_watch: bool = False   # Ladder Maker tracker
    stunned_turns: int = 0       # Stunned / frozen turns remaining
    split_cooldown: int = 0      # For Void Splitter / Boss periodic specials


@dataclass
class Intent:
    group_id: int
    row: int
    col: int
    kind: str  # "escape" | "capture" | "eye" | "spread" | "split" | "guard"
    source_stone: Tuple[int, int]
    denied: bool = False
    source_stones: Tuple[Tuple[int, int], ...] = field(default_factory=tuple)
    archetype: str = "crawler"


@dataclass
class Group:
    group_id: int
    color: int
    stones: Set[Tuple[int, int]]
    liberties: Set[Tuple[int, int]]
    archetype: str = "crawler"
    has_crown: bool = False


class GoBoard:
    def __init__(self) -> None:
        self.grid: List[List[int]] = [[EMPTY] * BOARD_SIZE for _ in range(BOARD_SIZE)]
        self.meta: Dict[Tuple[int, int], StoneMeta] = {}
        self.void_sparks: Set[Tuple[int, int]] = set()  # Temporary Black-only liberty blockers (not stones)
        self.ko_point: Optional[Tuple[int, int]] = None
        self.ko_color: Optional[int] = None  # Color forbidden from immediate Ko recapture

    def clone(self) -> "GoBoard":
        b = GoBoard()
        b.grid = [row[:] for row in self.grid]
        b.meta = {
            k: StoneMeta(
                archetype=v.archetype,
                crown=v.crown,
                bomb=v.bomb,
                anchor_turns=v.anchor_turns,
                decoy=v.decoy,
                snapback=v.snapback,
                surge=v.surge,
                ladder_watch=v.ladder_watch,
                stunned_turns=v.stunned_turns,
                split_cooldown=v.split_cooldown,
            )
            for k, v in self.meta.items()
        }
        b.void_sparks = set(self.void_sparks)
        b.ko_point = self.ko_point
        b.ko_color = self.ko_color
        return b

    def clear_ko(self, color: Optional[int] = None) -> None:
        """Clear Ko state unconditionally (color=None) or only if ko_color matches."""
        if color is None or self.ko_color == color:
            self.ko_point = None
            self.ko_color = None

    def board_hash(self) -> str:
        return "".join(str(cell) for row in self.grid for cell in row)

    def set_stone(self, r: int, c: int, color: int, meta: Optional[StoneMeta] = None) -> None:
        self.grid[r][c] = color
        if color in (WHITE, BLACK):
            self.meta[(r, c)] = meta or StoneMeta()
            self.void_sparks.discard((r, c))
        else:
            self.meta.pop((r, c), None)
            if color == CRACKED:
                self.void_sparks.discard((r, c))
        self.clear_ko()

    def remove_stone(self, r: int, c: int) -> Optional[StoneMeta]:
        self.grid[r][c] = EMPTY
        removed = self.meta.pop((r, c), None)
        self.clear_ko()
        return removed

    def set_cracked(self, r: int, c: int) -> None:
        if not in_bounds(r, c):
            return
        self.grid[r][c] = CRACKED
        self.meta.pop((r, c), None)
        self.void_sparks.discard((r, c))
        self.clear_ko()

    def is_anchored_group(self, group: Group) -> bool:
        return group.color == WHITE and any(
            self.meta.get(pos, StoneMeta()).anchor_turns > 0 for pos in group.stones
        )

    def is_crown_stone(self, r: int, c: int) -> bool:
        return in_bounds(r, c) and self.grid[r][c] == BLACK and self.meta.get((r, c), StoneMeta()).crown

    def can_card_remove_or_move(self, r: int, c: int) -> bool:
        """Universal Boss Crown Core immunity guard for direct deletion, blast, Push, and Swap."""
        if not in_bounds(r, c) or self.grid[r][c] not in (WHITE, BLACK):
            return False
        return not self.is_crown_stone(r, c)

    def chain_lightning_targets(self) -> List[Group]:
        """Return non-Crown Black groups currently in Atari (1 liberty)."""
        return [
            bg for bg in self.get_groups(BLACK)
            if len(bg.liberties) == 1 and not bg.has_crown
        ]

    def apply_chain_lightning(self) -> List[Tuple[int, int, StoneMeta]]:
        """Shatter every non-Crown Black group currently in Atari (respecting Crown Core immunity)."""
        shattered: List[Tuple[int, int, StoneMeta]] = []
        for bg in self.chain_lightning_targets():
            for pos in sorted(bg.stones):
                m = self.remove_stone(*pos)
                shattered.append((pos[0], pos[1], m or StoneMeta()))
        return shattered

    def sweep_zero_liberty_groups(self) -> Dict[str, List]:
        """Remove any non-anchored 0-liberty groups (e.g., expired Anchors or void_spark chokes)."""
        swept_black: List[Tuple[int, int, StoneMeta]] = []
        swept_white: List[Tuple[int, int, StoneMeta]] = []
        bomb_blasted: List[Tuple[int, int]] = []

        while True:
            changed = False
            # Resolve 0-liberty Black groups first, then non-anchored 0-liberty White groups
            for color in (BLACK, WHITE):
                for g in self.get_groups(color):
                    if len(g.liberties) != 0:
                        continue
                    if self.is_anchored_group(g):
                        continue
                    changed = True
                    bombs_to_detonate: List[Tuple[int, int]] = []
                    for pos in sorted(g.stones):
                        m = self.remove_stone(*pos) or StoneMeta()
                        if color == BLACK:
                            swept_black.append((pos[0], pos[1], m))
                        else:
                            swept_white.append((pos[0], pos[1], m))
                            if m.bomb:
                                bombs_to_detonate.append(pos)
                    for br, bc in bombs_to_detonate:
                        bomb_blasted.extend(self.detonate_bomb(br, bc, already_removed=True))
                    # Board mutated (e.g., Bomb blast may free liberties for other groups);
                    # recompute fresh live groups and liberties before sweeping further.
                    break
                if changed:
                    break
            if not changed:
                break

        return {
            "black": swept_black,
            "white": swept_white,
            "bomb_blasted": bomb_blasted,
        }

    def clear_void_sparks(self, sparks: Optional[Set[Tuple[int, int]]] = None) -> bool:
        """Remove specified void_sparks (or all if None) and clear Ko if no longer valid."""
        if not self.void_sparks:
            return False
        before = len(self.void_sparks)
        if sparks is None:
            self.void_sparks.clear()
        else:
            self.void_sparks.difference_update(sparks)
        removed_any = len(self.void_sparks) < before
        if removed_any and self.ko_point is not None and self.ko_color is not None:
            if not self._is_ko_still_valid():
                self.clear_ko()
        return removed_any

    def tick_statuses(self, clear_ko_for: Optional[int] = BLACK) -> Dict[str, List]:
        """Start-of-turn maintenance: clear void_sparks, tick statuses, sweep expired 0-lib stones, update Ko."""
        had_sparks = self.clear_void_sparks()
        anchor_expired = False
        for m in self.meta.values():
            if m.anchor_turns > 0:
                m.anchor_turns -= 1
                if m.anchor_turns == 0:
                    anchor_expired = True
            if m.stunned_turns > 0:
                m.stunned_turns -= 1
        swept = self.sweep_zero_liberty_groups()
        if swept["black"] or swept["white"] or swept["bomb_blasted"]:
            self.clear_ko()
        else:
            self.clear_ko(clear_ko_for)
            if (had_sparks or anchor_expired) and self.ko_point is not None and self.ko_color is not None:
                if not self._is_ko_still_valid():
                    self.clear_ko()
        return swept

    def get_groups(self, color_filter: Optional[int] = None) -> List[Group]:
        visited: Set[Tuple[int, int]] = set()
        groups: List[Group] = []
        gid = 0
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE):
                col = self.grid[r][c]
                if col not in (WHITE, BLACK):
                    continue
                if color_filter is not None and col != color_filter:
                    continue
                if (r, c) in visited:
                    continue
                stones: Set[Tuple[int, int]] = set()
                libs: Set[Tuple[int, int]] = set()
                stack = [(r, c)]
                visited.add((r, c))
                archetype = "crawler"
                arch_rank = ARCHETYPE_PRECEDENCE["crawler"]
                has_crown = False
                while stack:
                    cr, cc = stack.pop()
                    stones.add((cr, cc))
                    m = self.meta.get((cr, cc))
                    if m:
                        if m.crown:
                            has_crown = True
                        rank = ARCHETYPE_PRECEDENCE.get(m.archetype, 1)
                        if (rank, m.archetype) > (arch_rank, archetype):
                            archetype = m.archetype
                            arch_rank = rank
                    for nr, nc in neighbors(cr, cc):
                        ncell = self.grid[nr][nc]
                        if ncell == EMPTY and (col == WHITE or (nr, nc) not in self.void_sparks):
                            libs.add((nr, nc))
                        elif ncell == col and (nr, nc) not in visited:
                            visited.add((nr, nc))
                            stack.append((nr, nc))
                groups.append(Group(gid, col, stones, libs, archetype, has_crown))
                gid += 1
        return groups

    def group_at(self, r: int, c: int) -> Optional[Group]:
        if not in_bounds(r, c) or self.grid[r][c] not in (WHITE, BLACK):
            return None
        for g in self.get_groups(self.grid[r][c]):
            if (r, c) in g.stones:
                return g
        return None

    def is_true_eye(self, r: int, c: int, group_stones: Set[Tuple[int, int]]) -> bool:
        """True Go single-intersection eye check (including diagonal false-eye rule)."""
        if self.grid[r][c] != EMPTY or (r, c) in self.void_sparks:
            return False
        for nr, nc in neighbors(r, c):
            if self.grid[nr][nc] == CRACKED:
                continue
            if (nr, nc) not in group_stones:
                return False
        # Diagonal check
        in_b_diags = 0
        friendly_or_cracked = 0
        for dr, dc in DIAGS:
            nr, nc = r + dr, c + dc
            if not in_bounds(nr, nc):
                continue
            in_b_diags += 1
            if (nr, nc) in group_stones or self.grid[nr][nc] == CRACKED:
                friendly_or_cracked += 1
        if in_b_diags == 4:
            return friendly_or_cracked >= 3
        return friendly_or_cracked == in_b_diags

    def true_eyes_of_group(self, group: Group) -> List[Tuple[int, int]]:
        eyes = []
        for lr, lc in sorted(group.liberties):
            if self.is_true_eye(lr, lc, group.stones):
                eyes.append((lr, lc))
        return eyes

    def is_living_two_eye(self, group: Group) -> bool:
        return len(self.true_eyes_of_group(group)) >= 2

    def _is_simple_ko_recapture(self, cap_pos: Tuple[int, int], placed_pos: Tuple[int, int], enemy: int) -> bool:
        """True iff an immediate enemy play at cap_pos would capture ONLY the single stone at placed_pos."""
        sim = self.clone()
        sim.set_stone(cap_pos[0], cap_pos[1], enemy, StoneMeta())
        placer = BLACK if enemy == WHITE else WHITE
        would_capture: Set[Tuple[int, int]] = set()
        for g in sim.get_groups(placer):
            if len(g.liberties) == 0 and not sim.is_anchored_group(g):
                would_capture.update(g.stones)
        return would_capture == {placed_pos}

    def _is_ko_still_valid(self) -> bool:
        """Verify active ko_point/ko_color still satisfies simple Ko after spark/status expiration."""
        if self.ko_point is None or self.ko_color is None:
            return False
        kr, kc = self.ko_point
        if not in_bounds(kr, kc) or self.grid[kr][kc] != EMPTY or (kr, kc) in self.void_sparks:
            return False
        placer = BLACK if self.ko_color == WHITE else WHITE
        ko_neighbors = neighbors(kr, kc)
        if not all(
            self.grid[nr][nc] in (placer, CRACKED)
            or (self.ko_color == BLACK and (nr, nc) in self.void_sparks)
            for nr, nc in ko_neighbors
        ):
            return False
        for nr, nc in ko_neighbors:
            if self.grid[nr][nc] != placer:
                continue
            grp = self.group_at(nr, nc)
            cur_meta = self.meta.get((nr, nc), StoneMeta())
            if (
                grp is not None
                and len(grp.stones) == 1
                and len(grp.liberties) == 1
                and self.ko_point in grp.liberties
                and not (placer == WHITE and (cur_meta.anchor_turns > 0 or cur_meta.bomb))
                and self._is_simple_ko_recapture(self.ko_point, (nr, nc), self.ko_color)
            ):
                return True
        return False

    def can_place(
        self,
        r: int,
        c: int,
        color: int,
        allow_ko: bool = False,
        allow_suicide: bool = False,
    ) -> Tuple[bool, str]:
        if not in_bounds(r, c):
            return False, "out_of_bounds"
        if self.grid[r][c] != EMPTY or (color == BLACK and (r, c) in self.void_sparks):
            return False, "occupied"
        if not allow_ko and self.ko_point == (r, c) and self.ko_color == color:
            return False, "ko"
        if allow_suicide:
            return True, "ok"
        # Fast liberty check: if any empty neighbor (non-spark for Black) exists, it's never suicide
        for nr, nc in neighbors(r, c):
            if self.grid[nr][nc] == EMPTY and (color == WHITE or (nr, nc) not in self.void_sparks):
                return True, "ok"
        # Otherwise run full simulation: capture enemy 0-liberty groups first, then require own liberties > 0
        test = self.clone()
        test.set_stone(r, c, color)
        enemy = BLACK if color == WHITE else WHITE
        for g in test.get_groups(enemy):
            if len(g.liberties) == 0 and not test.is_anchored_group(g):
                for pos in g.stones:
                    test.remove_stone(*pos)
        own = test.group_at(r, c)
        if own is not None and len(own.liberties) == 0:
            return False, "suicide"
        return True, "ok"

    def place_stone(
        self,
        r: int,
        c: int,
        color: int,
        meta: Optional[StoneMeta] = None,
        allow_ko: bool = False,
        allow_suicide: bool = False,
    ) -> Dict:
        ok, reason = self.can_place(r, c, color, allow_ko=allow_ko, allow_suicide=allow_suicide)
        if not ok:
            return {
                "ok": False,
                "reason": reason,
                "captured": [],
                "captured_groups": 0,
                "bomb_blasted": [],
                "self_removed": [],
                "ko_triggered": False,
                "was_ko_retake": False,
            }

        was_ko_retake = self.ko_point == (r, c) and self.ko_color == color
        self.set_stone(r, c, color, meta or StoneMeta())
        enemy = BLACK if color == WHITE else WHITE

        captured: List[Tuple[int, int, StoneMeta]] = []
        captured_groups_count = 0
        for g in self.get_groups(enemy):
            if len(g.liberties) == 0 and not self.is_anchored_group(g):
                captured_groups_count += 1
                for pos in sorted(g.stones):
                    m = self.remove_stone(*pos)
                    captured.append((pos[0], pos[1], m or StoneMeta()))

        bomb_blasted: List[Tuple[int, int]] = []
        self_removed: List[Tuple[int, int, StoneMeta]] = []
        # Check if newly placed group still has 0 liberties (never leave a non-anchored 0-lib group alive)
        own = self.group_at(r, c)
        placed_meta = self.meta.get((r, c), StoneMeta())
        if own is not None and len(own.liberties) == 0:
            if color == WHITE and placed_meta.bomb:
                bomb_blasted.extend(self.detonate_bomb(r, c))
            elif not self.is_anchored_group(own):
                # Cleanly remove self-sacrificing Throw-In / suicide group at 0 liberties
                bombs_to_detonate: List[Tuple[int, int]] = []
                for pos in sorted(own.stones):
                    m = self.remove_stone(*pos) or StoneMeta()
                    self_removed.append((pos[0], pos[1], m))
                    if color == WHITE and m.bomb:
                        bombs_to_detonate.append(pos)
                for br, bc in bombs_to_detonate:
                    bomb_blasted.extend(self.detonate_bomb(br, bc, already_removed=True))

        # Check if Black captured any White Bomb Stones -> detonate them!
        if color == BLACK:
            for cr, cc, cm in captured:
                if cm.bomb:
                    bomb_blasted.extend(self.detonate_bomb(cr, cc, already_removed=True))

        # Safety sweep so no non-anchored 0-liberty stone can ever linger after bomb/self-removal effects
        if bomb_blasted or self_removed:
            swept = self.sweep_zero_liberty_groups()
            for br, bc, _ in swept["black"]:
                bomb_blasted.append((br, bc))
            for wr, wc, wm in swept["white"]:
                self_removed.append((wr, wc, wm))
            bomb_blasted.extend(swept["bomb_blasted"])

        # Update simple Ko state: single-stone capture leaving non-anchored, non-bomb placing stone alone in Atari
        # where an immediate enemy recapture at cap_pos would capture ONLY (r, c).
        new_ko: Optional[Tuple[int, int]] = None
        new_ko_color: Optional[int] = None
        if (
            len(captured) == 1
            and len(bomb_blasted) == 0
            and len(self_removed) == 0
            and not any(cm.bomb for _, _, cm in captured)
        ):
            own_after = self.group_at(r, c)
            cur_meta = self.meta.get((r, c), StoneMeta())
            if (
                own_after is not None
                and len(own_after.stones) == 1
                and len(own_after.liberties) == 1
                and not (color == WHITE and (cur_meta.anchor_turns > 0 or cur_meta.bomb))
            ):
                cap_pos = (captured[0][0], captured[0][1])
                if cap_pos in own_after.liberties and self._is_simple_ko_recapture(cap_pos, (r, c), enemy):
                    new_ko = cap_pos
                    new_ko_color = enemy

        self.ko_point = new_ko
        self.ko_color = new_ko_color

        return {
            "ok": True,
            "reason": "ok",
            "captured": captured,
            "captured_groups": captured_groups_count,
            "bomb_blasted": bomb_blasted,
            "self_removed": self_removed,
            "ko_triggered": new_ko is not None,
            "was_ko_retake": was_ko_retake,
        }

    def detonate_bomb(self, r: int, c: int, already_removed: bool = False) -> List[Tuple[int, int]]:
        """Orthogonal blast shattering adjacent non-Crown Black stones (cracking Two-Eye walls)."""
        if not already_removed and self.grid[r][c] == WHITE:
            self.remove_stone(r, c)
        else:
            self.clear_ko()
        blasted: List[Tuple[int, int]] = []
        for nr, nc in neighbors(r, c):
            if self.grid[nr][nc] == BLACK:
                if not self.can_card_remove_or_move(nr, nc):
                    continue  # Boss Crown Core is blast-immune: must die strictly at 0 liberties!
                self.remove_stone(nr, nc)
                blasted.append((nr, nc))
        # After blasting walls, any Black group now at 0 liberties also shatters
        for g in self.get_groups(BLACK):
            if len(g.liberties) == 0:
                for pos in sorted(g.stones):
                    self.remove_stone(*pos)
                    blasted.append(pos)
        return blasted

    def has_tigers_mouth(self) -> bool:
        """Detects any 3-stone White Tiger's Mouth around an empty center intersection."""
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE):
                if self.grid[r][c] != EMPTY:
                    continue
                w_neigh = sum(1 for nr, nc in neighbors(r, c) if self.grid[nr][nc] == WHITE)
                if w_neigh == 3:
                    return True
        return False

    def has_bamboo_joint(self) -> bool:
        """Detects any horizontal or vertical 2x3 Bamboo Joint of 4 White stones."""
        # Horizontal: (r,c),(r,c+2),(r+1,c),(r+1,c+2) all WHITE with (r,c+1),(r+1,c+1) empty
        for r in range(BOARD_SIZE - 1):
            for c in range(BOARD_SIZE - 2):
                if (
                    self.grid[r][c] == WHITE
                    and self.grid[r][c + 2] == WHITE
                    and self.grid[r + 1][c] == WHITE
                    and self.grid[r + 1][c + 2] == WHITE
                    and self.grid[r][c + 1] == EMPTY
                    and self.grid[r + 1][c + 1] == EMPTY
                ):
                    return True
        # Vertical
        for r in range(BOARD_SIZE - 2):
            for c in range(BOARD_SIZE - 1):
                if (
                    self.grid[r][c] == WHITE
                    and self.grid[r + 2][c] == WHITE
                    and self.grid[r][c + 1] == WHITE
                    and self.grid[r + 2][c + 1] == WHITE
                    and self.grid[r + 1][c] == EMPTY
                    and self.grid[r + 1][c + 1] == EMPTY
                ):
                    return True
        return False


def plan_enemy_intents(board: GoBoard, turn_num: int, boss_id: Optional[str] = None) -> List[Intent]:
    """Deterministic telegraphed intent planner for every active Black group."""
    intents: List[Intent] = []
    reserved: Set[Tuple[int, int]] = set()
    white_groups = board.get_groups(WHITE)
    white_atari_libs: Dict[Tuple[int, int], int] = {}
    for wg in white_groups:
        if len(wg.liberties) == 1:
            lib = next(iter(wg.liberties))
            white_atari_libs[lib] = max(white_atari_libs.get(lib, 0), len(wg.stones))

    black_groups = board.get_groups(BLACK)
    # Deterministic Top-to-Bottom, Left-to-Right order
    black_groups.sort(key=lambda g: min(g.stones))

    for g in black_groups:
        # Skip stunned/frozen groups
        if any(board.meta.get(pos, StoneMeta()).stunned_turns > 0 for pos in g.stones):
            continue
        # Mossy Serpent: detached non-Crown tail groups become passive
        if boss_id == "mossy_serpent" and g.archetype == "boss_guard" and not g.has_crown:
            continue
        # Stone Anchor Golems only move on odd turns unless in Atari
        if g.archetype == "golem" and turn_num % 2 == 0 and len(g.liberties) > 1:
            continue

        legal_libs = [
            pos for pos in sorted(g.liberties)
            if pos not in reserved and board.can_place(pos[0], pos[1], BLACK)[0]
        ]

        # Priority 1 candidates: ANY White group in Atari bordering Black group g
        # (including captures on the outer edge of White not directly orthogonal to Black!)
        cap_cands_set = {p for p in legal_libs if p in white_atari_libs}
        for wg in white_groups:
            if len(wg.liberties) != 1:
                continue
            lib_pos = next(iter(wg.liberties))
            if lib_pos in cap_cands_set or lib_pos in reserved:
                continue
            touches_g = any(nb in g.stones for ws in wg.stones for nb in neighbors(ws[0], ws[1]))
            if touches_g and board.can_place(lib_pos[0], lib_pos[1], BLACK)[0]:
                cap_cands_set.add(lib_pos)
        cap_cands = sorted(cap_cands_set)

        if not legal_libs and not cap_cands and g.archetype != "ko_phantom":
            continue

        chosen: Optional[Tuple[int, int]] = None
        kind = "spread"

        # Priority 1: Capture any bordering White group in Atari
        if cap_cands:
            chosen = max(cap_cands, key=lambda p: (white_atari_libs.get(p, 0), -p[0], -p[1]))
            kind = "capture"

        # Priority 2: Escape own Atari (if escaping actually increases liberties to >= 2)
        if chosen is None and len(g.liberties) == 1 and legal_libs:
            p = legal_libs[0]
            test = board.clone()
            res = test.place_stone(p[0], p[1], BLACK)
            new_g = test.group_at(p[0], p[1])
            if res["ok"] and (res["captured"] or (new_g and len(new_g.liberties) >= 2)):
                chosen = p
                kind = "escape"

        # Priority 3: Eye-Weaver or Twin-Eye Sovereign rushes to form a True Eye!
        if chosen is None and (g.archetype == "eye_weaver" or boss_id == "twin_eye_sovereign"):
            best_eye_move = None
            best_eye_score = -1
            cur_eyes = len(board.true_eyes_of_group(g))
            for p in legal_libs:
                test = board.clone()
                if not test.place_stone(p[0], p[1], BLACK)["ok"]:
                    continue
                ng = test.group_at(p[0], p[1])
                if ng is None:
                    continue
                new_eyes = len(test.true_eyes_of_group(ng))
                if new_eyes > cur_eyes:
                    score = new_eyes * 100 + len(ng.liberties)
                    if score > best_eye_score:
                        best_eye_score = score
                        best_eye_move = p
            if best_eye_move is not None:
                chosen = best_eye_move
                kind = "eye"

        # Priority 4: Hunter puts largest White group into Atari
        if chosen is None and g.archetype == "hunter":
            best_h = None
            best_score = -1
            for p in legal_libs:
                score = 0
                for wg in white_groups:
                    if p in wg.liberties:
                        score += 50 * len(wg.stones) if len(wg.liberties) == 2 else 10 * len(wg.stones)
                if score > best_score:
                    best_score = score
                    best_h = p
            if best_h is not None and best_score > 0:
                chosen = best_h
                kind = "capture"

        # Priority 4b: Ko Phantom actively seeks legal Ko retakes & Ko-creating captures/threats
        if chosen is None and g.archetype == "ko_phantom":
            ko_cands: Set[Tuple[int, int]] = set(g.liberties)
            for sr, sc in g.stones:
                for dr in (-2, -1, 0, 1, 2):
                    for dc in (-2, -1, 0, 1, 2):
                        if 1 <= abs(dr) + abs(dc) <= 2:
                            nr, nc = sr + dr, sc + dc
                            if in_bounds(nr, nc) and board.grid[nr][nc] == EMPTY:
                                ko_cands.add((nr, nc))
            best_ko_pos: Optional[Tuple[int, int]] = None
            best_ko_score = 0
            best_ko_kind = "capture"
            for p in sorted(ko_cands):
                if p in reserved or not board.can_place(p[0], p[1], BLACK)[0]:
                    continue
                test = board.clone()
                res = test.place_stone(p[0], p[1], BLACK, meta=StoneMeta(archetype="ko_phantom"))
                if not res["ok"]:
                    continue
                sc_val = 0
                k_kind = "capture"
                if res["ko_triggered"]:
                    sc_val += 200
                elif res["captured"]:
                    sc_val += 120 * len(res["captured"])
                else:
                    for nr, nc in neighbors(p[0], p[1]):
                        if test.grid[nr][nc] == WHITE:
                            wg = test.group_at(nr, nc)
                            if wg is not None and len(wg.liberties) == 1 and len(wg.stones) == 1:
                                sc_val += 40
                                k_kind = "spread"
                if sc_val > best_ko_score:
                    best_ko_score = sc_val
                    best_ko_pos = p
                    best_ko_kind = k_kind
            if best_ko_pos is not None:
                chosen = best_ko_pos
                kind = best_ko_kind

        # Priority 5: Default archetype growth (maximize liberties / approach center; never self-fill own True Eye)
        if chosen is None and legal_libs:
            non_eye_libs = [p for p in legal_libs if not board.is_true_eye(p[0], p[1], g.stones)]
            if non_eye_libs:
                def score_move(p: Tuple[int, int]) -> Tuple[int, int, int]:
                    test = board.clone()
                    test.place_stone(p[0], p[1], BLACK)
                    ng = test.group_at(p[0], p[1])
                    nlibs = len(ng.liberties) if ng else 0
                    dist_center = -(abs(p[0] - 4) + abs(p[1] - 4))
                    return (nlibs * 4, dist_center, -p[0] * 10 - p[1])

                chosen = max(non_eye_libs, key=score_move)
                kind = "spread"

        if chosen is not None:
            reserved.add(chosen)
            group_stones_sorted = tuple(sorted(g.stones))
            src = min(g.stones, key=lambda s: abs(s[0] - chosen[0]) + abs(s[1] - chosen[1]))
            intents.append(
                Intent(g.group_id, chosen[0], chosen[1], kind, src, False, group_stones_sorted, g.archetype)
            )

            # Secondary special intents:
            # 1) Void Splitter on even turns telegraphs 1 linked one-space jump seed
            if g.archetype == "splitter" and turn_num % 2 == 0:
                jump_cands = []
                for sr, sc in sorted(g.stones):
                    for dr, dc in ((-2, 0), (2, 0), (0, -2), (0, 2)):
                        jr, jc = sr + dr, sc + dc
                        if (
                            in_bounds(jr, jc)
                            and (jr, jc) not in reserved
                            and not board.is_true_eye(jr, jc, g.stones)
                            and board.can_place(jr, jc, BLACK)[0]
                        ):
                            jump_cands.append(((jr, jc), (sr, sc)))
                if jump_cands:
                    jp, jsrc = min(jump_cands, key=lambda x: abs(x[0][0] - 4) + abs(x[0][1] - 4))
                    reserved.add(jp)
                    intents.append(
                        Intent(g.group_id, jp[0], jp[1], "split", jsrc, False, group_stones_sorted, g.archetype)
                    )

            # 2) Boss secondary intents (Mossy Serpent Tail, Crystal Weaver 2x Keima, Sovereign Guard)
            if g.has_crown and boss_id == "mossy_serpent" and len(legal_libs) >= 2:
                near_eyes: Set[Tuple[int, int]] = set()
                sim = board.clone()
                if sim.place_stone(chosen[0], chosen[1], BLACK)["ok"]:
                    ng = sim.group_at(chosen[0], chosen[1])
                    if ng is not None:
                        near_eyes.update(sim.true_eyes_of_group(ng))
                alt = [
                    p for p in legal_libs
                    if p != chosen
                    and p not in reserved
                    and not board.is_true_eye(p[0], p[1], g.stones)
                    and p not in near_eyes
                ]
                if alt:
                    # Pick furthest liberty (tail)
                    tail = max(alt, key=lambda p: abs(p[0] - chosen[0]) + abs(p[1] - chosen[1]))
                    reserved.add(tail)
                    intents.append(
                        Intent(g.group_id, tail[0], tail[1], "guard", max(g.stones), False, group_stones_sorted, g.archetype)
                    )
            elif g.has_crown and boss_id == "crystal_weaver" and turn_num % 2 == 0:
                # Crystal Weaver projects 2 linked diagonal Knight's-Move (Keima) jumps on even turns
                for _ in range(2):
                    keima = []
                    for sr, sc in sorted(g.stones):
                        for dr, dc in ((-2, -1), (-2, 1), (2, -1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)):
                            kr, kc = sr + dr, sc + dc
                            if (
                                in_bounds(kr, kc)
                                and (kr, kc) not in reserved
                                and not board.is_true_eye(kr, kc, g.stones)
                                and board.can_place(kr, kc, BLACK)[0]
                            ):
                                keima.append(((kr, kc), (sr, sc)))
                    if not keima:
                        break
                    kp, ksrc = min(
                        keima,
                        key=lambda x: (abs(x[0][0] - 4) + abs(x[0][1] - 4), x[0][0], x[0][1], x[1][0], x[1][1]),
                    )
                    reserved.add(kp)
                    intents.append(
                        Intent(g.group_id, kp[0], kp[1], "split", ksrc, False, group_stones_sorted, g.archetype)
                    )
            elif g.has_crown and boss_id == "twin_eye_sovereign" and len(legal_libs) >= 2:
                # Guard safety: never self-fill an existing True Eye or a near-eye sealed by the primary intent
                near_eyes = set()
                sim = board.clone()
                if sim.place_stone(chosen[0], chosen[1], BLACK)["ok"]:
                    ng = sim.group_at(chosen[0], chosen[1])
                    if ng is not None:
                        near_eyes.update(sim.true_eyes_of_group(ng))
                alt = [
                    p for p in legal_libs
                    if p != chosen
                    and p not in reserved
                    and not board.is_true_eye(p[0], p[1], g.stones)
                    and p not in near_eyes
                ]
                if alt:
                    guard_pt = min(alt, key=lambda p: (abs(p[0] - 4) + abs(p[1] - 4), p[0], p[1]))
                    reserved.add(guard_pt)
                    intents.append(
                        Intent(g.group_id, guard_pt[0], guard_pt[1], "guard", min(g.stones), False, group_stones_sorted, g.archetype)
                    )

    # Sort telegraphed intents in exact visual rune execution order: Top-to-Bottom, Left-to-Right by target (row, col)
    intents.sort(key=lambda it: (it.row, it.col, it.group_id))
    return intents


def deny_group_intents(intents: List[Intent], group_stones: Set[Tuple[int, int]]) -> List[Intent]:
    """
    Mark every un-denied intent associated with any stone in `group_stones` as denied.
    Matches by stone membership rather than ephemeral `group_id`, which `GoBoard.get_groups()`
    renumbers sequentially after mid-turn captures, splits, or merges.
    """
    denied: List[Intent] = []
    if not group_stones:
        return denied
    for it in intents:
        if it.denied:
            continue
        it_stones = set(it.source_stones) | {it.source_stone}
        if it_stones & group_stones:
            it.denied = True
            denied.append(it)
    return denied


def apply_sente_denial(intents: List[Intent], r: int, c: int) -> Dict:
    """
    Canonical Sente Denial when a legal White stone (including self-removing Bomb/Decoy throw-ins)
    is placed directly on a telegraphed red intent rune at (r, c):
    - Standard 1-intent groups: cancels the group's intent for the turn.
    - Void Splitter (primary + 1 'split') / Crystal Weaver (primary + 2 'split' on even turns):
      blocking any non-guard rune cancels the primary and all 'split' intents for that group.
    - Boss 'guard' dual-intent (Mossy Serpent / Twin-Eye Sovereign): 'guard' is an independent
      secondary action—blocking primary cancels primary (and any 'split') while leaving 'guard'
      active; blocking 'guard' cancels only 'guard'.
    """
    denied_intents: List[Intent] = []
    matched = [it for it in intents if not it.denied and it.row == r and it.col == c]
    for it in matched:
        it.denied = True
        denied_intents.append(it)
        if it.kind != "guard":
            for other in intents:
                if not other.denied and other.group_id == it.group_id and other.kind != "guard":
                    other.denied = True
                    denied_intents.append(other)
    return {
        "denied": bool(denied_intents),
        "denied_intents": denied_intents,
        "denied_count": len(denied_intents),
    }


def _find_fallback_liberty(board: GoBoard, grp: Group) -> Optional[Tuple[int, int]]:
    legal_libs = [
        p for p in sorted(grp.liberties)
        if board.can_place(p[0], p[1], BLACK)[0] and not board.is_true_eye(p[0], p[1], grp.stones)
    ]
    if not legal_libs:
        return None
    cur_eyes = len(board.true_eyes_of_group(grp))
    best_p: Optional[Tuple[int, int]] = None
    best_score: Optional[Tuple[int, int, int]] = None
    for p in legal_libs:
        test = board.clone()
        res = test.place_stone(p[0], p[1], BLACK)
        if not res["ok"]:
            continue
        if res["captured"]:
            continue
        ng = test.group_at(p[0], p[1])
        if ng is not None and len(test.true_eyes_of_group(ng)) > cur_eyes:
            continue
        nlibs = len(ng.liberties) if ng is not None else 0
        dist_c = -(abs(p[0] - 4) + abs(p[1] - 4))
        tup = (nlibs * 4, dist_c, -p[0] * 10 - p[1])
        if best_score is None or tup > best_score:
            best_score = tup
            best_p = p
    return best_p


def resolve_enemy_intents(
    board: GoBoard,
    intents: List[Intent],
    martyr_active: bool = False,
    snapback_mirror_available: bool = False,
    sente_stunned_group_id: Optional[int] = None,
    prev_sente_stunned_stones: Optional[Set[Tuple[int, int]]] = None,
) -> Dict:
    """
    Canonical Phase 3 enemy intent resolution in strict Top-to-Bottom, Left-to-Right
    target order (row, col). Enforces 1-Sente-Stun/turn and 1-turn No-Back-to-Back
    Stunlock (Tenuki Adaptation) matching goBoard.js 1:1.
    """
    # White's player phase has ended; expire any un-used White Ko restriction.
    board.clear_ko(WHITE)

    executed: List[Tuple[Intent, Dict]] = []
    skipped: List[Tuple[Intent, str]] = []
    snapback_recaptures: List[Tuple[int, int, Dict]] = []
    white_captured_damage = 0
    mirror_available = snapback_mirror_available
    mirror_consumed = False
    adapted_count = 0
    stunlock_adapted_count = 0
    adapted_groups: Set[int] = set()
    next_sente_stunned_stones: Set[Tuple[int, int]] = set()

    ordered_intents = sorted(intents, key=lambda it: (it.row, it.col, it.group_id))
    for it in ordered_intents:
        sources = it.source_stones if it.source_stones else (it.source_stone,)
        live_stones = [pos for pos in sources if in_bounds(pos[0], pos[1]) and board.grid[pos[0]][pos[1]] == BLACK]

        target_row, target_col = it.row, it.col
        is_adapted = False
        unstunned_group = None

        if it.denied:
            if not live_stones:
                skipped.append((it, "group_captured"))
                continue
            for pos in live_stones:
                grp = board.group_at(pos[0], pos[1])
                if grp is not None and not any(board.meta.get(s, StoneMeta()).stunned_turns > 0 for s in grp.stones):
                    unstunned_group = grp
                    break
            if unstunned_group is None:
                skipped.append((it, "stunned"))
                continue

            was_stunned_prev = bool(
                prev_sente_stunned_stones and any(s in prev_sente_stunned_stones for s in unstunned_group.stones)
            )
            can_adapt = (
                (was_stunned_prev or (sente_stunned_group_id is not None and it.group_id != sente_stunned_group_id))
                and it.kind not in ("split", "guard")
                and it.group_id not in adapted_groups
            )
            if can_adapt:
                fb = _find_fallback_liberty(board, unstunned_group)
                if fb is not None:
                    target_row, target_col = fb
                    is_adapted = True
                    adapted_groups.add(it.group_id)
                    if was_stunned_prev:
                        stunlock_adapted_count += 1
            if not is_adapted:
                if not was_stunned_prev and it.kind not in ("split", "guard"):
                    next_sente_stunned_stones.update(unstunned_group.stones)
                skipped.append((it, "denied"))
                continue
        else:
            if not live_stones:
                skipped.append((it, "group_captured"))
                continue
            for pos in live_stones:
                grp = board.group_at(pos[0], pos[1])
                if grp is not None and not any(board.meta.get(s, StoneMeta()).stunned_turns > 0 for s in grp.stones):
                    unstunned_group = grp
                    break
            if unstunned_group is None:
                skipped.append((it, "stunned"))
                continue

        ok, reason = board.can_place(target_row, target_col, BLACK)
        if not ok:
            skipped.append((it, reason))
            continue

        arch = it.archetype if it.archetype != "crawler" else unstunned_group.archetype
        if arch == "crown_core":
            arch = "boss_guard"
        res = board.place_stone(target_row, target_col, BLACK, meta=StoneMeta(archetype=arch))
        if not res["ok"]:
            skipped.append((it, res["reason"]))
            continue

        resolved_it = Intent(it.group_id, target_row, target_col, "spread", it.source_stone, False, it.source_stones, it.archetype) if is_adapted else it
        if is_adapted:
            adapted_count += 1
        executed.append((resolved_it, res))
        for cr, cc, cm in res["captured"]:
            if cm.snapback and board.can_place(cr, cc, WHITE, allow_ko=True)[0]:
                sres = board.place_stone(cr, cc, WHITE, allow_ko=True)
                snapback_recaptures.append((cr, cc, sres))
            if cm.decoy or cm.bomb or martyr_active:
                continue
            if mirror_available:
                mirror_available = False
                mirror_consumed = True
                continue
            white_captured_damage += 1

    # Enemy phase has ended; expire any leftover Black Ko restriction while preserving any fresh White Ko.
    board.clear_ko(BLACK)

    return {
        "executed": executed,
        "skipped": skipped,
        "white_captured_damage": white_captured_damage,
        "snapback_recaptures": snapback_recaptures,
        "snapback_mirror_consumed": mirror_consumed,
        "adapted_count": adapted_count,
        "stunlock_adapted_count": stunlock_adapted_count,
        "next_sente_stunned_stones": next_sente_stunned_stones,
    }


def evaluate_two_eye_eruptions(board: GoBoard, is_boss: bool = False) -> Dict:
    """Evaluate end-of-turn Two-Eye eruptions (-2 Hearts Standard/Elite, -3 Hearts Boss per living group)."""
    erupting_groups = [bg for bg in board.get_groups(BLACK) if board.is_living_two_eye(bg)]
    dmg_per_group = 3 if is_boss else 2
    return {
        "erupting_groups": erupting_groups,
        "eruption_count": len(erupting_groups),
        "damage": len(erupting_groups) * dmg_per_group,
    }


def apply_boss_phase2_enrage(board: GoBoard, boss_id: Optional[str]) -> Dict:
    """
    Go-Legal, Delta-Safe Boss Phase 2 Enrage (runs inside start-of-turn after tick_statuses()
    and before plan_enemy_intents(), 1:1 mirrored with app/src/engine/goBoard.js).
    """
    if not boss_id:
        return {"triggered": False}
    crown = next((g for g in board.get_groups(BLACK) if g.has_crown), None)
    if crown is None:
        return {"triggered": False}
    if any(board.meta.get(pos, StoneMeta()).stunned_turns > 0 for pos in crown.stones):
        return {"triggered": False}

    pre_white_zero_stones: Set[Tuple[int, int]] = set()
    pre_white_atari_stones: Set[Tuple[int, int]] = set()
    for wg in board.get_groups(WHITE):
        if len(wg.liberties) == 0:
            pre_white_zero_stones.update(wg.stones)
        elif len(wg.liberties) == 1:
            pre_white_atari_stones.update(wg.stones)

    pre_eye_keys: Set[Tuple[int, int]] = set()
    pre_living_stones: Set[Tuple[int, int]] = set()
    for bg in board.get_groups(BLACK):
        eyes = board.true_eyes_of_group(bg)
        for ep in eyes:
            pre_eye_keys.add(ep)
        if len(eyes) >= 2:
            pre_living_stones.update(bg.stones)

    def passes_fairness_guard(sim: GoBoard) -> bool:
        for wg in sim.get_groups(WHITE):
            if len(wg.liberties) == 0:
                if not wg.stones.issubset(pre_white_zero_stones):
                    return False
            elif len(wg.liberties) == 1:
                if not wg.stones.issubset(pre_white_atari_stones):
                    return False
        for bg in sim.get_groups(BLACK):
            if len(bg.liberties) == 0:
                return False
            eyes = sim.true_eyes_of_group(bg)
            for ep in eyes:
                if ep not in pre_eye_keys:
                    return False
            if len(eyes) >= 2 and not (bg.stones & pre_living_stones):
                return False
        return True

    if boss_id == "mossy_serpent":
        jump_dirs = (
            (-2, 0), (2, 0), (0, -2), (0, 2),
            (-2, -1), (-2, 1), (2, -1), (2, 1),
            (-1, -2), (1, -2), (-1, 2), (1, 2),
        )
        seen: Set[Tuple[int, int]] = set()
        candidates: List[Tuple[Tuple[int, int, int, int, int], int, int]] = []
        for sr, sc in sorted(crown.stones):
            for dr, dc in jump_dirs:
                nr, nc = sr + dr, sc + dc
                if not in_bounds(nr, nc) or (nr, nc) in seen:
                    continue
                seen.add((nr, nc))
                if board.grid[nr][nc] != EMPTY or (nr, nc) in board.void_sparks:
                    continue
                if any(board.grid[ar][ac] == BLACK for ar, ac in neighbors(nr, nc)):
                    continue
                shared_libs = sum(1 for ar, ac in neighbors(nr, nc) if (ar, ac) in crown.liberties)
                if shared_libs < 1:
                    continue
                if not board.can_place(nr, nc, BLACK)[0]:
                    continue
                sim = board.clone()
                res = sim.place_stone(nr, nc, BLACK, meta=StoneMeta(archetype="hunter"))
                if not res["ok"] or res["captured"]:
                    continue
                ng = sim.group_at(nr, nc)
                if ng is None or len(ng.liberties) < 2:
                    continue
                if not passes_fairness_guard(sim):
                    continue
                dist_c = abs(nr - 4) + abs(nc - 4)
                candidates.append(((-shared_libs, -len(ng.liberties), dist_c, nr, nc), nr, nc))
        if not candidates:
            return {"triggered": False}
        candidates.sort(key=lambda x: x[0])
        _, pr, pc = candidates[0]
        board.place_stone(pr, pc, BLACK, meta=StoneMeta(archetype="hunter"))
        return {"triggered": True, "kind": "spawn", "r": pr, "c": pc, "title": "PHASE 2 · SERPENT'S COILING AMBUSH!"}

    if boss_id == "crystal_weaver":
        candidates_c: List[Tuple[Tuple[int, int, int, int], int, int]] = []
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE):
                if board.grid[r][c] != EMPTY or (r, c) in board.void_sparks or (r, c) in crown.liberties:
                    continue
                adj_w = sum(1 for ar, ac in neighbors(r, c) if board.grid[ar][ac] == WHITE)
                if adj_w < 1:
                    continue
                sim = board.clone()
                sim.set_cracked(r, c)
                if not passes_fairness_guard(sim):
                    continue
                dist_c = abs(r - 4) + abs(c - 4)
                candidates_c.append(((-adj_w, dist_c, r, c), r, c))
        if not candidates_c:
            return {"triggered": False}
        candidates_c.sort(key=lambda x: x[0])
        _, pr, pc = candidates_c[0]
        board.set_cracked(pr, pc)
        return {"triggered": True, "kind": "crack", "r": pr, "c": pc, "title": "PHASE 2 · PRISM SHATTER!"}

    if boss_id == "twin_eye_sovereign":
        candidates_s: List[Tuple[Tuple[int, int, int, int], int, int]] = []
        for r, c in sorted(crown.liberties):
            if board.is_true_eye(r, c, crown.stones):
                continue
            if not board.can_place(r, c, BLACK)[0]:
                continue
            sim = board.clone()
            res = sim.place_stone(r, c, BLACK, meta=StoneMeta(archetype="eye_weaver"))
            if not res["ok"] or res["captured"]:
                continue
            ng = sim.group_at(r, c)
            if ng is None or len(ng.liberties) < 2:
                continue
            if not passes_fairness_guard(sim):
                continue
            dist_c = abs(r - 4) + abs(c - 4)
            candidates_s.append(((-len(ng.liberties), dist_c, r, c), r, c))
        if not candidates_s:
            return {"triggered": False}
        candidates_s.sort(key=lambda x: x[0])
        _, pr, pc = candidates_s[0]
        board.place_stone(pr, pc, BLACK, meta=StoneMeta(archetype="eye_weaver"))
        return {"triggered": True, "kind": "spawn", "r": pr, "c": pc, "title": "PHASE 2 · SOVEREIGN'S DECREE!"}

    return {"triggered": False}
