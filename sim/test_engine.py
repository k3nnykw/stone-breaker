"""
Unit & Boundary Tests for Stone Breaker Pure Go Rules Engine.
Covers liberties, Cracked terrain, multi-group captures, suicide & 0-liberty invariants,
simple Ko & Ko-Breaker, true/false eyes & Two-Eye eruptions, Bomb & universal Crown Core
immunity, Anchor expiration sweep, Sente Denial & deterministic intent resolution,
and exact verification of the Section 6 worked turn example.
"""
import unittest
from engine import (
    BLACK,
    CRACKED,
    EMPTY,
    WHITE,
    GoBoard,
    Intent,
    StoneMeta,
    apply_boss_phase2_enrage,
    apply_sente_denial,
    deny_group_intents,
    evaluate_two_eye_eruptions,
    plan_enemy_intents,
    resolve_enemy_intents,
)


def go_coord(label: str):
    """Convert Go coordinate like 'A9'..'I1' to (row, col) on the 9x9 board."""
    col = ord(label[0].upper()) - ord("A")
    row = 9 - int(label[1:])
    return (row, col)


class TestGoRulesEngine(unittest.TestCase):
    # --- 1. Liberties, Terrain & Multi-Group Captures ---

    def test_single_stone_atari_and_capture(self):
        b = GoBoard()
        b.set_stone(4, 4, BLACK)
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        b.set_stone(4, 3, WHITE)
        g = b.group_at(4, 4)
        self.assertEqual(len(g.liberties), 1)
        self.assertIn((4, 5), g.liberties)
        res = b.place_stone(4, 5, WHITE)
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["captured"]), 1)
        self.assertEqual(b.grid[4][4], EMPTY)

    def test_corner_edge_center_liberties_and_bounds(self):
        b = GoBoard()
        b.set_stone(0, 0, BLACK)  # Corner -> 2 liberties
        b.set_stone(0, 4, BLACK)  # Edge -> 3 liberties
        b.set_stone(4, 4, BLACK)  # Center -> 4 liberties
        self.assertEqual(len(b.group_at(0, 0).liberties), 2)
        self.assertEqual(len(b.group_at(0, 4).liberties), 3)
        self.assertEqual(len(b.group_at(4, 4).liberties), 4)
        self.assertEqual(b.can_place(-1, 0, WHITE), (False, "out_of_bounds"))
        self.assertEqual(b.can_place(9, 4, WHITE), (False, "out_of_bounds"))

    def test_cracked_intersection_not_a_liberty(self):
        b = GoBoard()
        b.set_stone(4, 5, CRACKED)
        b.set_stone(4, 4, BLACK)
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        g = b.group_at(4, 4)
        self.assertEqual(g.liberties, {(4, 3)})
        self.assertEqual(b.can_place(4, 5, WHITE), (False, "occupied"))

    def test_zero_empty_neighbor_legal_single_and_four_group_capture(self):
        # 4 separate 1-stone Black groups each in Atari sharing (4,4) as sole liberty
        b = GoBoard()
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(r, c, BLACK)
        # Surround outer liberties of all 4 Black stones with White
        for r, c in (
            (2, 4), (3, 3), (3, 5),
            (6, 4), (5, 3), (5, 5),
            (4, 2), (4, 6),
        ):
            b.set_stone(r, c, WHITE)
        # (4,4) has 0 empty neighbors, yet captures all 4 Black groups simultaneously
        self.assertEqual(b.can_place(4, 4, WHITE), (True, "ok"))
        res = b.place_stone(4, 4, WHITE)
        self.assertTrue(res["ok"])
        self.assertEqual(res["captured_groups"], 4)
        self.assertEqual(len(res["captured"]), 4)
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)
        self.assertEqual(len(b.group_at(4, 4).liberties), 4)

    def test_two_multi_stone_groups_simultaneous_capture(self):
        b = GoBoard()
        # Group 1: (0,0)-(0,1) on top-left corner, sole liberty (0,2)
        b.set_stone(0, 0, BLACK)
        b.set_stone(0, 1, BLACK)
        b.set_stone(1, 0, WHITE)
        b.set_stone(1, 1, WHITE)
        # Group 2: (0,3)-(0,4) on top edge, sole liberty (0,2)
        b.set_stone(0, 3, BLACK)
        b.set_stone(0, 4, BLACK)
        b.set_stone(1, 3, WHITE)
        b.set_stone(1, 4, WHITE)
        b.set_stone(0, 5, WHITE)
        # Also block (1,2) with White so (0,2) has 0 empty neighbors
        b.set_stone(1, 2, WHITE)
        res = b.place_stone(0, 2, WHITE)
        self.assertTrue(res["ok"])
        self.assertEqual(res["captured_groups"], 2)
        self.assertEqual(len(res["captured"]), 4)
        self.assertEqual(b.get_groups(BLACK), [])

    # --- 2. Suicide Prevention, 0-Liberty Invariant & Anchor Sweep ---

    def test_suicide_rejected_unless_capture_or_throw_in(self):
        b = GoBoard()
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(r, c, BLACK)
        ok, reason = b.can_place(4, 4, WHITE)
        self.assertFalse(ok)
        self.assertEqual(reason, "suicide")
        ok2, _ = b.can_place(4, 4, WHITE, allow_suicide=True)
        self.assertTrue(ok2)

    def test_unrelated_zero_liberty_enemy_does_not_enable_suicide(self):
        # Place an unrelated 0-liberty enemy stone on the board (e.g. from external mutation)
        b = GoBoard()
        # Unrelated 0-liberty Black stone at (0,0) surrounded by White
        b.set_stone(0, 0, BLACK)
        b.set_stone(0, 1, WHITE)
        b.set_stone(1, 0, WHITE)
        # Suicide pocket for White at (4,4) surrounded by Black
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(r, c, BLACK)
        # Even though (0,0) is at 0 liberties, (4,4) leaves White at 0 liberties -> MUST reject!
        self.assertEqual(b.can_place(4, 4, WHITE), (False, "suicide"))
        res = b.place_stone(4, 4, WHITE)
        self.assertFalse(res["ok"])
        self.assertEqual(res["reason"], "suicide")
        self.assertEqual(b.grid[4][4], EMPTY)

    def test_allow_suicide_never_leaves_zero_liberty_stone_alive(self):
        # Plain StoneMeta() with allow_suicide=True for WHITE must self-remove cleanly
        b = GoBoard()
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(r, c, BLACK)
        res_w = b.place_stone(4, 4, WHITE, allow_suicide=True)
        self.assertTrue(res_w["ok"])
        self.assertEqual(b.grid[4][4], EMPTY)
        self.assertEqual(len(res_w["self_removed"]), 1)
        for g in b.get_groups():
            self.assertGreater(len(g.liberties), 0)

        # Plain StoneMeta() with allow_suicide=True for BLACK must also self-remove cleanly
        b2 = GoBoard()
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b2.set_stone(r, c, WHITE)
        res_b = b2.place_stone(4, 4, BLACK, allow_suicide=True)
        self.assertTrue(res_b["ok"])
        self.assertEqual(b2.grid[4][4], EMPTY)
        self.assertEqual(len(res_b["self_removed"]), 1)
        for g in b2.get_groups():
            self.assertGreater(len(g.liberties), 0)

    def test_anchor_stone_indestructible_and_expiration_sweep(self):
        b = GoBoard()
        b.set_stone(4, 4, WHITE, StoneMeta(anchor_turns=2))
        b.set_stone(3, 4, BLACK)
        b.set_stone(5, 4, BLACK)
        b.set_stone(4, 3, BLACK)
        res = b.place_stone(4, 5, BLACK)
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["captured"]), 0)
        self.assertEqual(b.grid[4][4], WHITE)

        # Turn tick 1: anchor_turns drops 2 -> 1, still survives
        swept1 = b.tick_statuses()
        self.assertEqual(swept1["white"], [])
        self.assertEqual(b.grid[4][4], WHITE)
        self.assertEqual(b.meta[(4, 4)].anchor_turns, 1)

        # Turn tick 2: anchor_turns drops 1 -> 0, immediately swept at 0 liberties!
        swept2 = b.tick_statuses()
        self.assertEqual(len(swept2["white"]), 1)
        self.assertEqual(swept2["white"][0][:2], (4, 4))
        self.assertEqual(b.grid[4][4], EMPTY)

    def test_void_spark_blocks_only_black_never_chokes_white(self):
        b = GoBoard()
        # Black stone in Atari at (4,4) with last liberty (4,5)
        b.set_stone(4, 4, BLACK)
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        b.set_stone(4, 3, WHITE)
        # White stone at (4,6) in Atari sharing sole empty neighbor (4,5)
        b.set_stone(4, 6, WHITE)
        b.set_stone(3, 6, BLACK)
        b.set_stone(5, 6, BLACK)
        b.set_stone(4, 7, BLACK)

        b.void_sparks.add((4, 5))
        # Black (4,4) loses liberty (4,5) -> 0 liberties; Black cannot play on Void Spark
        self.assertEqual(len(b.group_at(4, 4).liberties), 0)
        self.assertEqual(b.can_place(4, 5, BLACK), (False, "occupied"))
        # White (4,6) keeps (4,5) as a liberty -> NOT choked, and White can legally play on (4,5)
        self.assertEqual(b.group_at(4, 6).liberties, {(4, 5)})
        self.assertEqual(b.can_place(4, 5, WHITE), (True, "ok"))

        # Sweep captures ONLY Black (4,4), sparing White (4,6) with 0 White self-capture!
        swept = b.sweep_zero_liberty_groups()
        self.assertEqual([(r, c) for r, c, _ in swept["black"]], [(4, 4)])
        self.assertEqual(swept["white"], [])
        self.assertEqual(b.grid[4][4], EMPTY)
        self.assertEqual(b.grid[4][6], WHITE)

        # Placing a White stone on (4,5) consumes/clears the Void Spark cleanly
        res_w = b.place_stone(4, 5, WHITE)
        self.assertTrue(res_w["ok"])
        self.assertNotIn((4, 5), b.void_sparks)

    def test_void_spark_choke_sweep(self):
        b = GoBoard()
        b.set_stone(4, 4, BLACK)
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        b.set_stone(4, 3, WHITE)
        b.void_sparks.add((4, 5))
        self.assertEqual(len(b.group_at(4, 4).liberties), 0)
        swept = b.sweep_zero_liberty_groups()
        self.assertEqual(len(swept["black"]), 1)
        self.assertEqual(b.grid[4][4], EMPTY)

    def test_all_anchored_neighbors_rejects_suicide_and_mixed_captures_only_non_anchor(self):
        # All-anchored White neighbors -> Black placing in pocket is suicide
        b = GoBoard()
        for r, c in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(r, c, WHITE, StoneMeta(anchor_turns=2))
        for r, c in ((2, 4), (3, 3), (3, 5), (6, 4), (5, 3), (5, 5), (4, 2), (4, 6)):
            b.set_stone(r, c, BLACK)
        self.assertEqual(b.can_place(4, 4, BLACK), (False, "suicide"))

        # Make (5,4) non-anchored -> Black captures only (5,4), anchored 3 survive
        b.meta[(5, 4)].anchor_turns = 0
        res = b.place_stone(4, 4, BLACK)
        self.assertTrue(res["ok"])
        self.assertEqual([(r, c) for r, c, _ in res["captured"]], [(5, 4)])
        self.assertEqual(b.grid[3][4], WHITE)
        self.assertEqual(b.grid[4][3], WHITE)
        self.assertEqual(b.grid[4][5], WHITE)

    # --- 3. Ko Rule & Ko-Breaker Edge Cases ---

    def _make_standard_ko_board(self) -> GoBoard:
        b = GoBoard()
        b.set_stone(4, 3, WHITE)
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        b.set_stone(4, 4, BLACK)
        b.set_stone(3, 5, BLACK)
        b.set_stone(5, 5, BLACK)
        b.set_stone(4, 6, BLACK)
        return b

    def test_ko_rule_and_ko_breaker(self):
        b = self._make_standard_ko_board()
        res = b.place_stone(4, 5, WHITE)
        self.assertTrue(res["ok"])
        self.assertTrue(res["ko_triggered"])
        self.assertEqual(b.ko_point, (4, 4))
        self.assertEqual(b.ko_color, BLACK)

        # Black is blocked from immediate recapture
        self.assertEqual(b.can_place(4, 4, BLACK), (False, "ko"))

        # Ko Breaker allows Black retake and flips ko_point/ko_color to (4,5)/WHITE
        self.assertEqual(b.can_place(4, 4, BLACK, allow_ko=True), (True, "ok"))
        res_kb = b.place_stone(4, 4, BLACK, allow_ko=True)
        self.assertTrue(res_kb["ok"])
        self.assertTrue(res_kb["was_ko_retake"])
        self.assertEqual(b.ko_point, (4, 5))
        self.assertEqual(b.ko_color, WHITE)

    def test_ko_capturer_can_connect_own_ko_without_false_retake(self):
        b = self._make_standard_ko_board()
        res = b.place_stone(4, 5, WHITE)
        self.assertEqual(b.ko_point, (4, 4))
        self.assertEqual(b.ko_color, BLACK)

        # White (capturing side) MUST be allowed to connect at (4,4) via Double Move!
        self.assertEqual(b.can_place(4, 4, WHITE), (True, "ok"))
        # Even with allow_ko=True (Ko-Breaker active), connecting own Ko must NOT set was_ko_retake!
        res_conn = b.place_stone(4, 4, WHITE, allow_ko=True)
        self.assertTrue(res_conn["ok"])
        self.assertFalse(res_conn["was_ko_retake"])
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)

    def test_ko_threat_and_turn_boundaries_and_mutations_clear_ko(self):
        # 1) Ko threat clears Ko
        b = self._make_standard_ko_board()
        b.place_stone(4, 5, WHITE)
        self.assertEqual(b.ko_point, (4, 4))
        b.place_stone(0, 0, BLACK)  # Ko threat elsewhere
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)
        self.assertEqual(b.can_place(4, 4, BLACK), (True, "ok"))

        # 2) Non-placement board mutation clears Ko
        b2 = self._make_standard_ko_board()
        b2.place_stone(4, 5, WHITE)
        b2.set_stone(8, 8, WHITE)
        self.assertIsNone(b2.ko_point)
        self.assertIsNone(b2.ko_color)

        # 3) Enemy phase ending with 0 Black moves clears BLACK Ko; fresh WHITE Ko survives into next turn
        b3 = self._make_standard_ko_board()
        b3.place_stone(4, 5, WHITE)
        self.assertEqual(b3.ko_color, BLACK)
        resolve_enemy_intents(b3, [])  # Black had no moves
        self.assertIsNone(b3.ko_point)
        self.assertIsNone(b3.ko_color)

        # Black captures Ko during Enemy Resolution -> WHITE Ko must persist across tick_statuses()
        b4 = self._make_standard_ko_board()
        b4.place_stone(4, 5, WHITE)
        b4.place_stone(0, 0, WHITE)  # clear Black ko so Black can capture
        b4.place_stone(4, 4, BLACK)  # Black creates Ko at (4,5) for WHITE
        self.assertEqual(b4.ko_point, (4, 5))
        self.assertEqual(b4.ko_color, WHITE)
        b4.tick_statuses()  # Start of White's turn: clears BLACK ko only, keeps WHITE ko!
        self.assertEqual(b4.ko_point, (4, 5))
        self.assertEqual(b4.ko_color, WHITE)
        self.assertEqual(b4.can_place(4, 5, WHITE), (False, "ko"))

    def test_corner_ko(self):
        b = GoBoard()
        b.set_stone(0, 0, BLACK)
        b.set_stone(1, 0, WHITE)
        b.set_stone(1, 1, BLACK)
        b.set_stone(0, 2, BLACK)
        res = b.place_stone(0, 1, WHITE)
        self.assertTrue(res["ok"])
        self.assertEqual(b.ko_point, (0, 0))
        self.assertEqual(b.ko_color, BLACK)
        self.assertEqual(b.can_place(0, 0, BLACK), (False, "ko"))
        self.assertEqual(b.can_place(0, 0, WHITE), (True, "ok"))

    def test_snapback_is_not_ko(self):
        b = GoBoard()
        # 4-stone Black snapback shape capturing single White stone at (4,4)
        b.set_stone(4, 4, WHITE)
        b.set_stone(3, 4, BLACK)
        b.set_stone(5, 4, BLACK)
        b.set_stone(4, 3, BLACK)
        # Surround Black stones so White recaptures all 4 on (4,4)
        for r, c in ((2, 4), (3, 3), (3, 5), (6, 4), (5, 3), (5, 5), (4, 2), (4, 6)):
            b.set_stone(r, c, WHITE)
        res = b.place_stone(4, 5, BLACK)
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["captured"]), 1)
        self.assertIsNone(b.ko_point)  # Multi-stone capturing group -> NOT Ko
        recap = b.place_stone(4, 4, WHITE)
        self.assertTrue(recap["ok"])
        self.assertEqual(len(recap["captured"]), 4)

    def test_anchor_capture_and_multi_group_recapture_not_ko(self):
        # 1) Indestructible Anchor stone capturing single stone must NOT trigger Ko
        b = self._make_standard_ko_board()
        res = b.place_stone(4, 5, WHITE, meta=StoneMeta(anchor_turns=2))
        self.assertTrue(res["ok"])
        self.assertFalse(res["ko_triggered"])
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)

        # 2) Single stone capture where enemy recapture at cap_pos would capture >1 stone is NOT Ko
        b2 = self._make_standard_ko_board()
        # Surround White at (3,4) so its ONLY remaining liberty is (4,4)
        b2.set_stone(2, 4, BLACK)
        b2.set_stone(3, 3, BLACK)
        res2 = b2.place_stone(4, 5, WHITE)
        self.assertTrue(res2["ok"])
        self.assertEqual(len(res2["captured"]), 1)
        # Immediate Black play at (4,4) would capture BOTH (4,5) and (3,4) -> NOT Ko!
        self.assertFalse(res2["ko_triggered"])
        self.assertIsNone(b2.ko_point)
        self.assertEqual(b2.can_place(4, 4, BLACK), (True, "ok"))

    # --- 4. True Eye vs False Eye, Cracked Walls, 2-Space Rooms & Two-Eye Eruption ---

    def test_true_eye_vs_false_eye_and_two_eyes(self):
        b = GoBoard()
        ring = [
            (1, 1), (1, 2), (1, 3), (1, 4), (1, 5),
            (2, 1), (2, 3), (2, 5),
            (3, 1), (3, 2), (3, 3), (3, 4), (3, 5),
        ]
        for r, c in ring:
            b.set_stone(r, c, BLACK)
        g = b.group_at(1, 1)
        self.assertEqual(set(b.true_eyes_of_group(g)), {(2, 2), (2, 4)})
        self.assertTrue(b.is_living_two_eye(g))

        # Two-Eye eruption damage: 2 for Standard/Elite, 3 for Boss
        ev_std = evaluate_two_eye_eruptions(b, is_boss=False)
        ev_boss = evaluate_two_eye_eruptions(b, is_boss=True)
        self.assertEqual(ev_std["eruption_count"], 1)
        self.assertEqual(ev_std["damage"], 2)
        self.assertEqual(ev_boss["damage"], 3)

        # Center diagonal threshold: 3/4 friendly -> still True Eye; 2/4 -> False Eye
        b.set_stone(1, 1, WHITE)
        g3 = b.group_at(1, 2)
        self.assertTrue(b.is_true_eye(2, 2, g3.stones))
        b.set_stone(3, 1, WHITE)
        g2 = b.group_at(1, 2)
        self.assertFalse(b.is_true_eye(2, 2, g2.stones))
        self.assertFalse(b.is_living_two_eye(g2))
        self.assertEqual(evaluate_two_eye_eruptions(b, is_boss=False)["damage"], 0)

    def test_corner_edge_cracked_and_two_space_eye_boundaries(self):
        # All 4 corners: 2 ortho + 1 diag -> True Eye; missing/enemy diag -> False Eye
        corners = [
            ((0, 0), [(0, 1), (1, 0)], (1, 1)),
            ((0, 8), [(0, 7), (1, 8)], (1, 7)),
            ((8, 0), [(7, 0), (8, 1)], (7, 1)),
            ((8, 8), [(7, 8), (8, 7)], (7, 7)),
        ]
        for eye, orthos, diag in corners:
            b = GoBoard()
            for r, c in orthos:
                b.set_stone(r, c, BLACK)
            b.set_stone(*diag, BLACK)
            g = b.group_at(*diag)
            self.assertTrue(b.is_true_eye(eye[0], eye[1], g.stones))
            # Enemy diagonal -> False Eye
            b.set_stone(*diag, WHITE)
            g_o = b.group_at(*orthos[0])
            self.assertFalse(b.is_true_eye(eye[0], eye[1], g_o.stones))
            # Cracked diagonal counts as wall (when orthos connected externally)
            b_cr = GoBoard()
            b_cr.set_stone(0, 1, BLACK)
            b_cr.set_stone(1, 0, BLACK)
            b_cr.set_stone(0, 2, BLACK)
            b_cr.set_stone(1, 2, BLACK)
            b_cr.set_stone(2, 2, BLACK)
            b_cr.set_stone(2, 1, BLACK)
            b_cr.set_stone(2, 0, BLACK)
            b_cr.set_stone(1, 1, CRACKED)
            self.assertTrue(b_cr.is_true_eye(0, 0, b_cr.group_at(0, 1).stones))

        # Edge eye requires 2/2 diagonals
        be = GoBoard()
        for p in ((0, 3), (0, 5), (1, 4), (1, 3), (1, 5)):
            be.set_stone(*p, BLACK)
        self.assertTrue(be.is_true_eye(0, 4, be.group_at(1, 4).stones))
        be.set_stone(1, 3, WHITE)
        self.assertFalse(be.is_true_eye(0, 4, be.group_at(1, 4).stones))

        # 1x2 empty room has 0 single-intersection True Eyes until subdivided
        b2 = GoBoard()
        for p in ((1, 1), (1, 2), (1, 3), (1, 4), (2, 1), (2, 4), (3, 1), (3, 2), (3, 3), (3, 4)):
            b2.set_stone(*p, BLACK)
        g_room = b2.group_at(1, 1)
        self.assertEqual(b2.true_eyes_of_group(g_room), [])
        self.assertFalse(b2.is_living_two_eye(g_room))

        # Void spark on eye intersection disqualifies it as a True Eye
        b3 = GoBoard()
        for p in ((0, 1), (1, 0), (1, 1)):
            b3.set_stone(*p, BLACK)
        b3.void_sparks.add((0, 0))
        self.assertFalse(b3.is_true_eye(0, 0, b3.group_at(1, 1).stones))

    # --- 5. Bomb Stone & Universal Crown Core Immunity ---

    def test_bomb_stone_throw_in_cracks_eye_and_respects_crown_immunity(self):
        b = GoBoard()
        ring = [
            (1, 1), (1, 2), (1, 3), (1, 4), (1, 5),
            (2, 1), (2, 3), (2, 5),
            (3, 1), (3, 2), (3, 3), (3, 4), (3, 5),
        ]
        for r, c in ring:
            b.set_stone(r, c, BLACK, StoneMeta(crown=(r == 2 and c == 3)))
        res = b.place_stone(2, 4, WHITE, meta=StoneMeta(bomb=True), allow_suicide=True)
        self.assertTrue(res["ok"])
        self.assertEqual(b.grid[2][3], BLACK)
        self.assertTrue(b.meta[(2, 3)].crown)
        self.assertEqual(b.grid[1][4], EMPTY)
        self.assertEqual(b.grid[2][5], EMPTY)
        self.assertEqual(b.grid[3][4], EMPTY)
        self.assertFalse(b.is_living_two_eye(b.group_at(2, 3)))

    def test_black_captures_armed_bomb_near_crown_and_crown_dies_only_at_zero_liberties(self):
        b = GoBoard()
        # Armed White Bomb placed with 1 liberty at (4,5) -> waits without detonating
        b.set_stone(3, 4, BLACK, StoneMeta(crown=True))
        b.set_stone(5, 4, BLACK)
        b.set_stone(4, 3, BLACK)
        res_arm = b.place_stone(4, 4, WHITE, meta=StoneMeta(bomb=True))
        self.assertTrue(res_arm["ok"])
        self.assertEqual(b.grid[4][4], WHITE)
        self.assertEqual(res_arm["bomb_blasted"], [])

        # Black captures the armed Bomb at (4,5) -> detonates, blasts non-Crown Black stones, spares Crown Core!
        res_cap = b.place_stone(4, 5, BLACK)
        self.assertTrue(res_cap["ok"])
        self.assertEqual(b.grid[3][4], BLACK)
        self.assertTrue(b.meta[(3, 4)].crown)
        self.assertEqual(b.grid[5][4], EMPTY)
        self.assertEqual(b.grid[4][3], EMPTY)
        self.assertEqual(b.grid[4][5], EMPTY)
        self.assertIsNone(b.ko_point)

        # Crown Core dies strictly when reduced to 0 Go liberties (including with Cracked wall)
        b2 = GoBoard()
        b2.set_stone(4, 4, BLACK, StoneMeta(crown=True))
        b2.set_stone(4, 5, CRACKED)
        b2.set_stone(3, 4, WHITE)
        b2.set_stone(5, 4, WHITE)
        res_kill = b2.place_stone(4, 3, WHITE)
        self.assertTrue(res_kill["ok"])
        self.assertEqual(b2.grid[4][4], EMPTY)
        self.assertTrue(any(cm.crown for _, _, cm in res_kill["captured"]))

    def test_universal_crown_core_immunity_helpers_and_chain_lightning(self):
        b = GoBoard()
        # Boss Crown Core group in Atari (1 liberty at (0,2))
        b.set_stone(0, 0, BLACK, StoneMeta(crown=True))
        b.set_stone(0, 1, BLACK, StoneMeta(archetype="boss_guard"))
        b.set_stone(1, 0, WHITE)
        b.set_stone(1, 1, WHITE)
        # Separate non-Crown Black minion group in Atari (1 liberty at (7,7))
        b.set_stone(8, 8, BLACK, StoneMeta(archetype="crawler"))
        b.set_stone(7, 8, WHITE)
        b.set_stone(8, 7, BLACK, StoneMeta(archetype="crawler"))
        b.set_stone(8, 6, WHITE)

        # Universal card immunity check (blocks Push, Swap, Shatter Eye, Crumble Core, Bomb on Crown)
        self.assertFalse(b.can_card_remove_or_move(0, 0))
        self.assertTrue(b.can_card_remove_or_move(0, 1))
        self.assertTrue(b.can_card_remove_or_move(8, 8))

        # Chain Lightning targets ONLY non-Crown Atari groups, sparing 1-liberty Crown Core group!
        targets = b.chain_lightning_targets()
        self.assertEqual(len(targets), 1)
        self.assertEqual(targets[0].stones, {(8, 8), (8, 7)})
        shattered = b.apply_chain_lightning()
        self.assertEqual({(r, c) for r, c, _ in shattered}, {(8, 8), (8, 7)})
        self.assertEqual(b.grid[0][0], BLACK)
        self.assertEqual(b.grid[0][1], BLACK)

    # --- 6. Sente Denial, Deterministic Order, Group Liveness & Multi-Intent ---

    def test_sente_denial_and_intent_planning(self):
        b = GoBoard()
        b.set_stone(4, 4, BLACK, StoneMeta(archetype="crawler"))
        b.set_stone(3, 4, WHITE)
        b.set_stone(5, 4, WHITE)
        b.set_stone(4, 3, WHITE)
        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(len(intents), 1)
        self.assertEqual((intents[0].row, intents[0].col), (4, 5))
        self.assertEqual(intents[0].kind, "escape")

        # Placing White on (4,5) triggers Sente Denial (and captures (4,4))
        res = b.place_stone(4, 5, WHITE)
        self.assertTrue(res["ok"])
        sd = apply_sente_denial(intents, 4, 5)
        self.assertTrue(sd["denied"])
        self.assertTrue(intents[0].denied)

    def test_sente_denial_by_self_removing_decoy_and_bomb_throw_in(self):
        b = GoBoard()
        # Black eye pocket at (2,2) surrounded by Black except one intent elsewhere, plus a 0-lib pocket at (4,4)
        for p in ((3, 4), (5, 4), (4, 3), (4, 5)):
            b.set_stone(*p, BLACK)
        # Manually target (4,4) as an intent to verify self-removing throw-in triggers Sente Denial
        intents = [Intent(0, 4, 4, "eye", (3, 4), False, ((3, 4), (5, 4), (4, 3), (4, 5)), "eye_weaver")]
        res = b.place_stone(4, 4, WHITE, meta=StoneMeta(decoy=True), allow_suicide=True)
        self.assertTrue(res["ok"])
        self.assertEqual(b.grid[4][4], EMPTY)  # Self-removed cleanly
        sd = apply_sente_denial(intents, 4, 4)
        self.assertTrue(sd["denied"])
        out = resolve_enemy_intents(b, intents)
        self.assertEqual(out["executed"], [])

    def test_deterministic_top_to_bottom_left_to_right_intent_order(self):
        b = GoBoard()
        # Group 1 has top-left stone at row 1, col 1, forced to escape DOWN to (2, 1)
        b.set_stone(1, 1, BLACK)
        b.set_stone(0, 1, WHITE)
        b.set_stone(1, 0, WHITE)
        b.set_stone(1, 2, WHITE)
        # Group 2 has top-left stone at row 2, col 6, forced to escape UP to (1, 6)
        b.set_stone(2, 6, BLACK)
        b.set_stone(3, 6, WHITE)
        b.set_stone(2, 5, WHITE)
        b.set_stone(2, 7, WHITE)

        intents = plan_enemy_intents(b, turn_num=1)
        # Visual rune order MUST sort by target (row, col): (1, 6) BEFORE (2, 1),
        # even though Group 1's stone (1,1) is above Group 2's stone (2,6)!
        self.assertEqual([(it.row, it.col) for it in intents], [(1, 6), (2, 1)])
        res = resolve_enemy_intents(b, intents)
        self.assertEqual([(it.row, it.col) for it, _ in res["executed"]], [(1, 6), (2, 1)])

    def test_group_liveness_survives_single_stone_removal_and_cancels_on_full_capture(self):
        b = GoBoard()
        b.set_stone(4, 4, BLACK)
        b.set_stone(4, 5, BLACK)
        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(len(intents), 1)
        it = intents[0]

        # Remove ONLY it.source_stone -> the other stone in the group is still alive, so intent MUST still fire!
        b.remove_stone(*it.source_stone)
        out = resolve_enemy_intents(b, intents)
        self.assertEqual(len(out["executed"]), 1)
        self.assertEqual(b.grid[it.row][it.col], BLACK)

        # Now test full capture: removing ALL source_stones cancels the intent
        b2 = GoBoard()
        b2.set_stone(4, 4, BLACK)
        b2.set_stone(4, 5, BLACK)
        intents2 = plan_enemy_intents(b2, turn_num=1)
        b2.remove_stone(4, 4)
        b2.remove_stone(4, 5)
        out2 = resolve_enemy_intents(b2, intents2)
        self.assertEqual(out2["executed"], [])
        self.assertEqual(out2["skipped"][0][1], "group_captured")

    def test_multi_intent_splitter_and_boss_guard_sente_denial(self):
        # 1) Void Splitter on even turn emits primary + 'split'; blocking EITHER denies BOTH
        b_sp = GoBoard()
        b_sp.set_stone(4, 4, BLACK, StoneMeta(archetype="splitter"))
        b_sp.set_stone(4, 5, BLACK, StoneMeta(archetype="splitter"))
        intents_sp = plan_enemy_intents(b_sp, turn_num=2)
        kinds_sp = {it.kind for it in intents_sp}
        self.assertIn("split", kinds_sp)
        self.assertEqual(len(intents_sp), 2)
        primary = next(it for it in intents_sp if it.kind != "split")
        sd = apply_sente_denial(intents_sp, primary.row, primary.col)
        self.assertTrue(sd["denied"])
        self.assertTrue(all(it.denied for it in intents_sp))

        # Blocking 'split' directly also denies both
        intents_sp2 = plan_enemy_intents(b_sp, turn_num=2)
        split_it = next(it for it in intents_sp2 if it.kind == "split")
        apply_sente_denial(intents_sp2, split_it.row, split_it.col)
        self.assertTrue(all(it.denied for it in intents_sp2))

        # 2) Mossy Serpent Boss emits primary + independent 'guard'
        b_boss = GoBoard()
        b_boss.set_stone(4, 4, BLACK, StoneMeta(archetype="crown_core", crown=True))
        b_boss.set_stone(4, 5, BLACK, StoneMeta(archetype="boss_guard"))
        intents_b = plan_enemy_intents(b_boss, turn_num=1, boss_id="mossy_serpent")
        self.assertEqual(len(intents_b), 2)
        b_primary = next(it for it in intents_b if it.kind != "guard")
        b_guard = next(it for it in intents_b if it.kind == "guard")
        # Blocking primary leaves 'guard' active
        apply_sente_denial(intents_b, b_primary.row, b_primary.col)
        self.assertTrue(b_primary.denied)
        self.assertFalse(b_guard.denied)

        # Blocking 'guard' cancels only 'guard', leaving primary active
        intents_b2 = plan_enemy_intents(b_boss, turn_num=1, boss_id="mossy_serpent")
        b_primary2 = next(it for it in intents_b2 if it.kind != "guard")
        b_guard2 = next(it for it in intents_b2 if it.kind == "guard")
        apply_sente_denial(intents_b2, b_guard2.row, b_guard2.col)
        self.assertTrue(b_guard2.denied)
        self.assertFalse(b_primary2.denied)

    # --- 7. Exact Section 6 Worked Turn Example (docs/01-core-mechanics.md) ---

    def test_docs_section_6_worked_turn_example(self):
        """
        Constructs the exact 9x9 ASCII board from docs/01-core-mechanics.md Section 6
        and verifies every claim: liberties, true eyes, 2nd-eye threat, Sente Denial,
        Atari, capture, and Chain Lightning board wipe.
        """
        b = GoBoard()
        # Cracked spire at B9
        b.set_stone(*go_coord("B9"), CRACKED)
        # Group A: 6-stone Eye-Weaver fortress at C9, E9, B8, C8, D8, E8
        group_a_coords = ["C9", "E9", "B8", "C8", "D8", "E8"]
        for lbl in group_a_coords:
            b.set_stone(*go_coord(lbl), BLACK, StoneMeta(archetype="eye_weaver"))
        # White surrounding wall for Group A
        for lbl in ["F9", "F8", "A7", "B7", "C7", "D7", "E7"]:
            b.set_stone(*go_coord(lbl), WHITE)

        # Group B: 2-stone Black group at F4, F3 in Atari (sole liberty G3)
        for lbl in ["F4", "F3"]:
            b.set_stone(*go_coord(lbl), BLACK, StoneMeta(archetype="crawler"))
        for lbl in ["F5", "E4", "G4", "E3", "F2"]:
            b.set_stone(*go_coord(lbl), WHITE)

        # Verify Group A: 6 stones, 1 True Eye at D9, exactly 2 liberties {D9, A8}
        ga = b.group_at(*go_coord("C8"))
        self.assertEqual(len(ga.stones), 6)
        self.assertEqual(ga.liberties, {go_coord("D9"), go_coord("A8")})
        self.assertEqual(b.true_eyes_of_group(ga), [go_coord("D9")])
        self.assertFalse(b.is_living_two_eye(ga))

        # Verify Group B: 2 stones, 1 liberty {G3} (Atari)
        gb = b.group_at(*go_coord("F4"))
        self.assertEqual(len(gb.stones), 2)
        self.assertEqual(gb.liberties, {go_coord("G3")})

        # Verify telegraphed intents: Group A -> A8 ('eye'), Group B -> G3 ('escape'), ordered Top-to-Bottom
        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(len(intents), 2)
        self.assertEqual((intents[0].row, intents[0].col), go_coord("A8"))
        self.assertEqual(intents[0].kind, "eye")
        self.assertEqual((intents[1].row, intents[1].col), go_coord("G3"))
        self.assertEqual(intents[1].kind, "escape")

        # Verify A8 is a genuine 2nd-eye threat on a clone
        threat_clone = b.clone()
        res_threat = threat_clone.place_stone(*go_coord("A8"), BLACK)
        self.assertTrue(res_threat["ok"])
        ga_live = threat_clone.group_at(*go_coord("A8"))
        self.assertEqual(set(threat_clone.true_eyes_of_group(ga_live)), {go_coord("A9"), go_coord("D9")})
        self.assertTrue(threat_clone.is_living_two_eye(ga_live))

        # Step 2 of brilliant line: Ladder Maker (1 Energy) at A8 -> Sente Denial + Group A drops to Atari (D9)
        res_a8 = b.place_stone(*go_coord("A8"), WHITE)
        self.assertTrue(res_a8["ok"])
        sd_a = apply_sente_denial(intents, *go_coord("A8"))
        self.assertTrue(sd_a["denied"])
        ga_after = b.group_at(*go_coord("C8"))
        self.assertEqual(ga_after.liberties, {go_coord("D9")})  # ATARI!

        # Step 3 of brilliant line: Free White Stone at G3 -> Sente Denial + captures Group B (2 stones)
        res_g3 = b.place_stone(*go_coord("G3"), WHITE)
        self.assertTrue(res_g3["ok"])
        sd_b = apply_sente_denial(intents, *go_coord("G3"))
        self.assertTrue(sd_b["denied"])
        self.assertEqual(len(res_g3["captured"]), 2)

        # Chain Lightning triggers on capture -> shatters Group A (6 stones in Atari)!
        shattered = b.apply_chain_lightning()
        self.assertEqual(len(shattered), 6)
        self.assertEqual(b.get_groups(BLACK), [])

    # --- 8. Mid-Turn group_id Aliasing & Canonical Boss/Archetype AI in engine.py ---

    def test_deny_group_intents_resists_mid_turn_group_id_aliasing(self):
        # 3 disconnected Black groups: G0 (0,0), G1 (4,4), G2 (8,8)
        b = GoBoard()
        b.set_stone(0, 0, BLACK)
        b.set_stone(0, 1, WHITE)  # G0 in Atari at (1,0)
        b.set_stone(4, 4, BLACK)
        b.set_stone(8, 8, BLACK)

        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(len(intents), 3)
        by_stone = {it.source_stone: it for it in intents}
        self.assertEqual(by_stone[(0, 0)].group_id, 0)
        self.assertEqual(by_stone[(4, 4)].group_id, 1)
        self.assertEqual(by_stone[(8, 8)].group_id, 2)

        # Mid-turn capture of G0 shifts G1 gid 1->0 and G2 gid 2->1
        res = b.place_stone(1, 0, WHITE)
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["captured"]), 1)
        g1 = b.group_at(4, 4)
        g2 = b.group_at(8, 8)
        self.assertEqual(g1.group_id, 0)
        self.assertEqual(g2.group_id, 1)  # Aliases G1's start-of-turn group_id=1!

        # Denying G2 by stone membership must deny ONLY G2's intent, NOT G1's!
        denied = deny_group_intents(intents, g2.stones)
        self.assertEqual(len(denied), 1)
        self.assertEqual(denied[0].source_stone, (8, 8))
        self.assertTrue(by_stone[(8, 8)].denied)
        self.assertFalse(by_stone[(4, 4)].denied)

        # Enemy resolution executes G1 and skips G2
        out = resolve_enemy_intents(b, intents)
        exec_sources = [it.source_stone for it, _ in out["executed"]]
        self.assertEqual(exec_sources, [(4, 4)])

    def test_crystal_weaver_shard_capture_denies_crown_without_aliasing(self):
        # Shard 1 (1,1)-(1,2) in Atari at (0,2), Crown Core around (4,4), Shard 2 (7,6)-(7,7)
        b = GoBoard()
        # Shard 1
        b.set_stone(1, 1, BLACK, StoneMeta(archetype="crawler"))
        b.set_stone(1, 2, BLACK, StoneMeta(archetype="crawler"))
        for p in ((0, 1), (1, 0), (2, 1), (2, 2), (1, 3)):
            b.set_stone(*p, WHITE)
        # Crown Core
        for r, c, crown in ((4, 4, True), (3, 4, False), (5, 4, False), (4, 3, False), (4, 5, False)):
            b.set_stone(r, c, BLACK, StoneMeta(archetype="crown_core" if crown else "boss_guard", crown=crown))
        # Shard 2
        b.set_stone(7, 6, BLACK, StoneMeta(archetype="hunter"))
        b.set_stone(7, 7, BLACK, StoneMeta(archetype="hunter"))

        intents = plan_enemy_intents(b, turn_num=2, boss_id="crystal_weaver")
        crown_intents = [it for it in intents if (4, 4) in it.source_stones]
        shard2_intents = [it for it in intents if (7, 6) in it.source_stones]
        self.assertEqual(len(crown_intents), 3)  # 1 primary + 2 split Keimas on even turn
        self.assertEqual(len(shard2_intents), 1)

        # Capture Shard 1 -> Crown Core gid shifts 1 -> 0
        cap = b.place_stone(0, 2, WHITE)
        self.assertTrue(cap["ok"])
        self.assertEqual(len(cap["captured"]), 2)
        crown_grp = b.group_at(4, 4)
        self.assertEqual(crown_grp.group_id, 0)

        # Stunning Crown Core via deny_group_intents denies all 3 Crown intents and leaves Shard 2 active
        denied = deny_group_intents(intents, crown_grp.stones)
        self.assertEqual(len(denied), 3)
        self.assertTrue(all(it.denied for it in crown_intents))
        self.assertFalse(shard2_intents[0].denied)

    def test_mossy_serpent_detached_tail_becomes_passive(self):
        b = GoBoard()
        # Connected Mossy Serpent with Crown Head at (2,4) and Tail extending to (2,1)
        for c in (1, 2, 3, 4, 5):
            b.set_stone(2, c, BLACK, StoneMeta(archetype="crown_core" if c == 4 else "boss_guard", crown=(c == 4)))
        intents_whole = plan_enemy_intents(b, turn_num=1, boss_id="mossy_serpent")
        self.assertEqual(len(intents_whole), 2)
        self.assertEqual({it.kind for it in intents_whole}, {"spread", "guard"})

        # Cut the Serpent at (2,3) so tail {(2,1), (2,2)} detaches without Crown
        b.set_stone(2, 3, WHITE)
        intents_cut = plan_enemy_intents(b, turn_num=1, boss_id="mossy_serpent")
        # Detached non-Crown boss_guard tail must emit ZERO intents; only Crown group acts
        self.assertTrue(all((2, 4) in it.source_stones for it in intents_cut))
        self.assertFalse(any((2, 1) in it.source_stones or (2, 2) in it.source_stones for it in intents_cut))

    def test_crystal_weaver_even_turn_two_keimas_and_linked_sente_denial(self):
        b = GoBoard()
        for r, c, crown in (
            (4, 4, True), (3, 4, False), (5, 4, False), (4, 3, False), (4, 5, False), (2, 4, False)
        ):
            b.set_stone(r, c, BLACK, StoneMeta(archetype="crown_core" if crown else "boss_guard", crown=crown))
        # Odd turn: 1 primary rune only (0 splits)
        odd_intents = plan_enemy_intents(b, turn_num=1, boss_id="crystal_weaver")
        self.assertEqual(len(odd_intents), 1)
        self.assertEqual(sum(1 for it in odd_intents if it.kind == "split"), 0)

        # Even turn: 1 primary + 2 linked split Keima runes (3 total)
        even_intents = plan_enemy_intents(b, turn_num=2, boss_id="crystal_weaver")
        self.assertEqual(len(even_intents), 3)
        splits = [it for it in even_intents if it.kind == "split"]
        self.assertEqual(len(splits), 2)
        # Verify each split target is a valid knight's-move (Keima) offset from its source stone
        for sp in splits:
            dr = abs(sp.row - sp.source_stone[0])
            dc = abs(sp.col - sp.source_stone[1])
            self.assertEqual(sorted((dr, dc)), [1, 2])

        # Blocking ANY 1 of the 3 linked runes (here, the 2nd Keima) cancels ALL 3 via Sente Denial
        sd = apply_sente_denial(even_intents, splits[1].row, splits[1].col)
        self.assertTrue(sd["denied"])
        self.assertEqual(sd["denied_count"], 3)
        self.assertTrue(all(it.denied for it in even_intents))

    def test_ko_phantom_seeks_diagonal_ko_capture(self):
        b = GoBoard()
        # Ko Phantom pocket around White (2,2) whose sole liberty is (3,2) — diagonal to Black (2,1),(2,3)
        for p in ((1, 1), (1, 2), (1, 3), (2, 1), (2, 3)):
            b.set_stone(*p, BLACK, StoneMeta(archetype="ko_phantom"))
        b.set_stone(2, 2, WHITE)
        b.set_stone(3, 1, WHITE)
        b.set_stone(3, 3, WHITE)
        b.set_stone(4, 2, WHITE)

        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(len(intents), 1)
        self.assertEqual((intents[0].row, intents[0].col), (3, 2))
        self.assertEqual(intents[0].kind, "capture")

    def test_twin_eye_sovereign_guard_never_self_fills_near_eye(self):
        b = GoBoard()
        # Fortress with 1 completed True Eye at (0,2), near-eye at (0,5) sealed by (0,6),
        # and extra liberties at (0,0) and (2,2) where (0,5) is closer to center (4,4) than (0,0)
        fortress = [
            (0, 1), (0, 3), (0, 4),
            (1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6),
        ]
        for r, c in fortress:
            b.set_stone(r, c, BLACK, StoneMeta(archetype="crown_core" if (r, c) == (1, 3) else "boss_guard", crown=(r, c) == (1, 3)))
        # Block all bottom liberties except (0,0) so (0,5) would normally beat (0,0) on center-distance!
        for c in range(1, 7):
            b.set_stone(2, c, WHITE)
        b.set_stone(1, 0, WHITE)
        b.set_stone(1, 7, WHITE)

        intents = plan_enemy_intents(b, turn_num=1, boss_id="twin_eye_sovereign")
        eye_its = [it for it in intents if it.kind == "eye"]
        guard_its = [it for it in intents if it.kind == "guard"]
        self.assertEqual(len(eye_its), 1)
        self.assertEqual((eye_its[0].row, eye_its[0].col), (0, 6))
        self.assertEqual(len(guard_its), 1)
        # Guard must NOT self-fill the near-eye (0,5) or existing eye (0,2)
        self.assertNotIn((guard_its[0].row, guard_its[0].col), {(0, 5), (0, 2)})
        self.assertEqual((guard_its[0].row, guard_its[0].col), (0, 0))

    # --- 9. R3 Boundary Fixes: Two-Eye Self-Fill, Boss Archetype Propagation, Sweep & Bomb Throw-In ---

    def test_surrounded_living_two_eye_groups_never_self_fill_eyes(self):
        # 1) Standard eye_weaver surrounded on all exterior liberties (only 2 True Eyes left: (0,0) and (0,2))
        b = GoBoard()
        fortress = [(0, 1), (0, 3), (1, 0), (1, 1), (1, 2), (1, 3)]
        for r, c in fortress:
            b.set_stone(r, c, BLACK, StoneMeta(archetype="eye_weaver"))
        for r, c in ((0, 4), (1, 4), (2, 0), (2, 1), (2, 2), (2, 3)):
            b.set_stone(r, c, WHITE)
        g = b.group_at(0, 1)
        self.assertEqual(g.liberties, {(0, 0), (0, 2)})
        self.assertTrue(b.is_living_two_eye(g))

        intents = plan_enemy_intents(b, turn_num=1)
        self.assertEqual(intents, [])
        res = resolve_enemy_intents(b, intents)
        self.assertEqual(res["executed"], [])
        self.assertTrue(b.is_living_two_eye(b.group_at(0, 1)))
        self.assertEqual(evaluate_two_eye_eruptions(b, is_boss=False)["damage"], 2)

        # 2) Twin-Eye Sovereign Boss surrounded on all exterior liberties (only 2 True Eyes left)
        b_boss = GoBoard()
        for r, c in fortress:
            is_crown = (r, c) == (1, 1)
            b_boss.set_stone(
                r, c, BLACK,
                StoneMeta(archetype="crown_core" if is_crown else "boss_guard", crown=is_crown),
            )
        for r, c in ((0, 4), (1, 4), (2, 0), (2, 1), (2, 2), (2, 3)):
            b_boss.set_stone(r, c, WHITE)
        gb = b_boss.group_at(1, 1)
        self.assertEqual(gb.liberties, {(0, 0), (0, 2)})
        self.assertTrue(b_boss.is_living_two_eye(gb))

        boss_intents = plan_enemy_intents(b_boss, turn_num=1, boss_id="twin_eye_sovereign")
        self.assertEqual(boss_intents, [])
        resolve_enemy_intents(b_boss, boss_intents)
        self.assertTrue(b_boss.is_living_two_eye(b_boss.group_at(1, 1)))
        self.assertEqual(evaluate_two_eye_eruptions(b_boss, is_boss=True)["damage"], 3)

    def test_boss_guard_never_self_fills_true_eye_or_capture_sealed_near_eye(self):
        # 1) Mossy Serpent with 1 True Eye at (0,0) and 1 exterior liberty at (0,2):
        #    primary takes (0,2), guard MUST NOT self-fill True Eye (0,0).
        b_ms = GoBoard()
        for r, c, crown in ((0, 1, True), (1, 0, False), (1, 1, False)):
            b_ms.set_stone(
                r, c, BLACK,
                StoneMeta(archetype="crown_core" if crown else "boss_guard", crown=crown),
            )
        for r, c in ((2, 0), (2, 1), (1, 2)):
            b_ms.set_stone(r, c, WHITE)
        self.assertEqual(b_ms.group_at(0, 1).liberties, {(0, 0), (0, 2)})
        self.assertEqual(b_ms.true_eyes_of_group(b_ms.group_at(0, 1)), [(0, 0)])

        intents_ms = plan_enemy_intents(b_ms, turn_num=1, boss_id="mossy_serpent")
        self.assertEqual([(it.row, it.col) for it in intents_ms], [(0, 2)])
        self.assertEqual([it.kind for it in intents_ms], ["spread"])

        # 2) Twin-Eye Sovereign whose primary intent is 'capture' (Priority 1, NOT 'eye'),
        #    which simultaneously seals a new True Eye at (0,5): guard must NOT self-fill (0,5)!
        b_ts = GoBoard()
        fortress = [
            (0, 1), (0, 3), (0, 4),
            (1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6),
        ]
        for r, c in fortress:
            is_crown = (r, c) == (1, 3)
            b_ts.set_stone(
                r, c, BLACK,
                StoneMeta(archetype="crown_core" if is_crown else "boss_guard", crown=is_crown),
            )
        # Put a White stone at (0,7) in Atari with sole liberty (0,6) -> Priority 1 'capture' at (0,6)
        b_ts.set_stone(0, 7, WHITE)
        b_ts.set_stone(0, 8, BLACK, StoneMeta(archetype="crawler"))
        b_ts.set_stone(1, 7, BLACK, StoneMeta(archetype="boss_guard"))
        # Surround bottom of fortress so only liberties of Sovereign are (0,0), (0,2), (0,5), (0,6)
        for c in range(1, 8):
            b_ts.set_stone(2, c, WHITE)
        b_ts.set_stone(1, 0, WHITE)
        b_ts.set_stone(1, 8, WHITE)

        intents_ts = plan_enemy_intents(b_ts, turn_num=1, boss_id="twin_eye_sovereign")
        sov_intents = [it for it in intents_ts if (1, 3) in it.source_stones]
        cap_its = [it for it in sov_intents if it.kind == "capture"]
        guard_its = [it for it in sov_intents if it.kind == "guard"]
        self.assertEqual(len(cap_its), 1)
        self.assertEqual((cap_its[0].row, cap_its[0].col), (0, 6))
        self.assertEqual(len(guard_its), 1)
        self.assertNotIn((guard_its[0].row, guard_its[0].col), {(0, 5), (0, 2)})
        self.assertEqual((guard_its[0].row, guard_its[0].col), (0, 0))

    def test_mossy_serpent_top_left_crown_spawned_tail_cut_becomes_passive_and_group_precedence(self):
        # Crown Core placed at top-left (2,1) with boss_guard at (2,2); block other sides so it grows right to (2,3)
        b = GoBoard()
        b.set_stone(2, 1, BLACK, StoneMeta(archetype="crown_core", crown=True))
        b.set_stone(2, 2, BLACK, StoneMeta(archetype="boss_guard", crown=False))
        for p in ((1, 1), (1, 2), (2, 0), (3, 1), (3, 2)):
            b.set_stone(*p, WHITE)
        # Only liberty is (2,3)
        intents = plan_enemy_intents(b, turn_num=1, boss_id="mossy_serpent")
        self.assertEqual(len(intents), 1)
        self.assertEqual((intents[0].row, intents[0].col), (2, 3))

        res = resolve_enemy_intents(b, intents)
        self.assertEqual(len(res["executed"]), 1)
        # Newly spawned non-Crown stone must be 'boss_guard', NEVER 'crown_core'
        self.assertEqual(b.meta[(2, 3)].archetype, "boss_guard")
        self.assertFalse(b.meta[(2, 3)].crown)

        # Also spawn one more step from the head/tail, then cut at (2,2) so (2,3) detaches without Crown
        b.remove_stone(2, 2)
        b.set_stone(2, 2, WHITE)
        intents_after_cut = plan_enemy_intents(b, turn_num=2, boss_id="mossy_serpent")
        # Detached spawned tail {(2,3)} must emit ZERO intents!
        self.assertFalse(any((2, 3) in it.source_stones for it in intents_after_cut))

        # Verify deterministic mixed-group archetype precedence independent of DFS traversal order
        for (c_pos, e_pos) in (((4, 4), (4, 5)), ((4, 5), (4, 4))):
            bm = GoBoard()
            bm.set_stone(*c_pos, BLACK, StoneMeta(archetype="crawler"))
            bm.set_stone(*e_pos, BLACK, StoneMeta(archetype="eye_weaver"))
            self.assertEqual(bm.group_at(4, 4).archetype, "eye_weaver")

        # Verify resolve_enemy_intents stamps 'eye_weaver' even when top-left stone is 'crawler'
        bm2 = GoBoard()
        bm2.set_stone(4, 4, BLACK, StoneMeta(archetype="crawler"))
        bm2.set_stone(4, 5, BLACK, StoneMeta(archetype="eye_weaver"))
        for p in ((3, 4), (3, 5), (4, 3), (5, 4), (5, 5)):
            bm2.set_stone(*p, WHITE)
        m_intents = plan_enemy_intents(bm2, turn_num=1)
        self.assertEqual(len(m_intents), 1)
        resolve_enemy_intents(bm2, m_intents)
        self.assertEqual(bm2.meta[(m_intents[0].row, m_intents[0].col)].archetype, "eye_weaver")

    def test_sweep_zero_liberty_bomb_blast_spares_newly_freed_white_group(self):
        # Two separate 0-liberty White groups W1 (armed Bomb at (1,1)) and W2 (plain White at (1,3))
        # separated by non-Crown Black stone B at (1,2) which has a liberty at (0,2).
        b = GoBoard()
        b.set_stone(1, 1, WHITE, StoneMeta(bomb=True))
        b.set_stone(1, 3, WHITE)
        b.set_stone(1, 2, BLACK)
        # Surround remaining liberties of W1 and W2 with Black (each Black stone keeps outer liberties)
        for p in ((0, 1), (1, 0), (2, 1), (0, 3), (1, 4), (2, 3)):
            b.set_stone(*p, BLACK)
        self.assertEqual(len(b.group_at(1, 1).liberties), 0)
        self.assertEqual(len(b.group_at(1, 3).liberties), 0)
        self.assertGreater(len(b.group_at(1, 2).liberties), 0)

        swept = b.sweep_zero_liberty_groups()
        # W1 swept and detonated, blasting (1,2) and freeing a liberty for W2!
        self.assertEqual([(r, c) for r, c, _ in swept["white"]], [(1, 1)])
        self.assertIn((1, 2), swept["bomb_blasted"])
        self.assertEqual(b.grid[1][1], EMPTY)
        self.assertEqual(b.grid[1][2], EMPTY)
        # W2 at (1,3) now has liberty (1,2) and MUST survive!
        self.assertEqual(b.grid[1][3], WHITE)
        self.assertIn((1, 2), b.group_at(1, 3).liberties)

    def test_throw_in_connecting_to_armed_white_bomb_at_zero_liberties_detonates_bomb(self):
        b = GoBoard()
        # Existing armed White Bomb at (4,3) in Atari (sole liberty (4,4))
        b.set_stone(4, 3, WHITE, StoneMeta(bomb=True))
        b.set_stone(3, 3, BLACK, StoneMeta(archetype="crown_core", crown=True))
        b.set_stone(5, 3, BLACK)
        b.set_stone(4, 2, BLACK)
        # Surround (4,4) with Black so a non-Bomb throw-in at (4,4) leaves {(4,3),(4,4)} at 0 liberties
        b.set_stone(3, 4, BLACK)
        b.set_stone(5, 4, BLACK)
        b.set_stone(4, 5, BLACK)

        res = b.place_stone(4, 4, WHITE, meta=StoneMeta(decoy=True), allow_suicide=True)
        self.assertTrue(res["ok"])
        self.assertEqual({(r, c) for r, c, _ in res["self_removed"]}, {(4, 3), (4, 4)})
        # Armed Bomb at (4,3) MUST detonate, blasting non-Crown neighbors (5,3) & (4,2) while sparing Crown (3,3)
        self.assertIn((5, 3), res["bomb_blasted"])
        self.assertIn((4, 2), res["bomb_blasted"])
        self.assertEqual(b.grid[5][3], EMPTY)
        self.assertEqual(b.grid[4][2], EMPTY)
        self.assertEqual(b.grid[3][3], BLACK)
        self.assertTrue(b.meta[(3, 3)].crown)
        self.assertEqual(b.grid[4][3], EMPTY)
        self.assertEqual(b.grid[4][4], EMPTY)

    # --- 10. R4 Regression Fixes: Void-Spark Ko Expiration & Snapback/Damage Resolution ---

    def test_void_spark_expiration_clears_stale_ko_and_preserves_valid_ko(self):
        # 1) Black Ko capture assisted by a temporary 1-turn void_spark at (4,6) (on capturing Black stone's liberty)
        b = GoBoard()
        b.set_stone(3, 4, BLACK)
        b.set_stone(5, 4, BLACK)
        b.set_stone(4, 3, BLACK)
        b.set_stone(4, 4, WHITE)
        b.set_stone(3, 5, WHITE)
        b.set_stone(5, 5, WHITE)
        b.void_sparks.add((4, 6))

        res = b.place_stone(4, 5, BLACK)
        self.assertTrue(res["ok"])
        self.assertEqual(len(res["captured"]), 1)
        self.assertTrue(res["ko_triggered"])
        self.assertEqual(b.ko_point, (4, 4))
        self.assertEqual(b.ko_color, WHITE)
        self.assertEqual(b.can_place(4, 4, WHITE), (False, "ko"))

        # Start of White's turn: tick_statuses clears void_sparks -> (4,5) gains liberty (4,6)
        swept = b.tick_statuses()
        self.assertEqual(swept["black"], [])
        self.assertEqual(swept["white"], [])
        self.assertEqual(b.group_at(4, 5).liberties, {(4, 4), (4, 6)})
        # Stale WHITE Ko MUST be cleared: (4,4) is now suicide (not 'ko'), throw-in is legal, and Ko-Breaker
        # does not falsely report was_ko_retake=True.
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)
        self.assertEqual(b.can_place(4, 4, WHITE), (False, "suicide"))
        self.assertEqual(b.can_place(4, 4, WHITE, allow_suicide=True), (True, "ok"))
        wres = b.place_stone(4, 4, WHITE, meta=StoneMeta(decoy=True), allow_ko=True, allow_suicide=True)
        self.assertTrue(wres["ok"])
        self.assertFalse(wres["was_ko_retake"])

        # 2) White Ko capture assisted by a temporary Void Spark at (4,3) (on captured Black stone's liberty)
        #    -> clearing that spark via clear_void_sparks() (e.g. Thunder Clap before Enemy Phase) MUST clear stale BLACK Ko!
        b_cap_spark = GoBoard()
        b_cap_spark.set_stone(3, 4, WHITE)
        b_cap_spark.set_stone(5, 4, WHITE)
        b_cap_spark.set_stone(4, 4, BLACK)
        b_cap_spark.set_stone(3, 5, BLACK)
        b_cap_spark.set_stone(5, 5, BLACK)
        b_cap_spark.set_stone(4, 6, BLACK)
        b_cap_spark.void_sparks.add((4, 3))
        b_cap_spark.void_sparks.add((0, 0))  # unrelated spark

        res_cs = b_cap_spark.place_stone(4, 5, WHITE)
        self.assertTrue(res_cs["ok"])
        self.assertEqual(len(res_cs["captured"]), 1)
        self.assertTrue(res_cs["ko_triggered"])
        self.assertEqual(b_cap_spark.ko_point, (4, 4))
        self.assertEqual(b_cap_spark.ko_color, BLACK)
        self.assertEqual(b_cap_spark.can_place(4, 4, BLACK), (False, "ko"))

        # Clearing an unrelated spark preserves the still-valid BLACK Ko
        self.assertTrue(b_cap_spark.clear_void_sparks({(0, 0)}))
        self.assertEqual(b_cap_spark.ko_point, (4, 4))
        self.assertEqual(b_cap_spark.ko_color, BLACK)

        # Clearing the Ko-supporting Thunder Clap spark (4,3) invalidates and clears the stale BLACK Ko!
        self.assertTrue(b_cap_spark.clear_void_sparks({(4, 3)}))
        self.assertIsNone(b_cap_spark.ko_point)
        self.assertIsNone(b_cap_spark.ko_color)
        self.assertEqual(b_cap_spark.can_place(4, 4, BLACK), (True, "ok"))
        bres_cs = b_cap_spark.place_stone(4, 4, BLACK, allow_ko=True)
        self.assertTrue(bres_cs["ok"])
        self.assertFalse(bres_cs["was_ko_retake"])
        self.assertEqual(len(bres_cs["captured"]), 1)
        self.assertEqual(b_cap_spark.group_at(4, 4).liberties, {(4, 3), (4, 5)})

        # 3) Unrelated void_spark expiring elsewhere (via tick_statuses or clear_void_sparks) must NOT clear a valid Ko
        b2 = self._make_standard_ko_board()
        b2.place_stone(4, 5, WHITE)
        b2.void_sparks.add((0, 0))
        self.assertTrue(b2.clear_void_sparks({(0, 0)}))
        self.assertEqual(b2.ko_point, (4, 4))
        self.assertEqual(b2.ko_color, BLACK)

        b2.place_stone(0, 8, WHITE)  # clear BLACK ko
        b2.void_sparks.add((0, 0))   # unrelated spark far from Ko
        bres = b2.place_stone(4, 4, BLACK)
        self.assertTrue(bres["ko_triggered"])
        self.assertEqual(b2.ko_point, (4, 5))
        self.assertEqual(b2.ko_color, WHITE)
        b2.tick_statuses()
        self.assertEqual(b2.void_sparks, set())
        self.assertEqual(b2.ko_point, (4, 5))
        self.assertEqual(b2.ko_color, WHITE)
        self.assertEqual(b2.can_place(4, 5, WHITE), (False, "ko"))

    def _make_corner_snapback_board(self, bait_meta: StoneMeta) -> GoBoard:
        """
        Authentic 9x9 corner snapback:
        - White bait at (0,0) with sole liberty (0,1).
        - Connected Black group {(1,0),(1,1),(1,2),(0,2)} with sole liberty (0,1).
        - White outer wall {(2,0),(2,1),(2,2),(1,3),(0,3)} surrounds Black.
        When Black plays (0,1), it captures (0,0) and leaves a 5-stone Black group in Atari at (0,0).
        White recapturing (0,0) captures all 5 Black stones.
        """
        b = GoBoard()
        b.set_stone(0, 0, WHITE, bait_meta)
        for p in ((1, 0), (1, 1), (1, 2), (0, 2)):
            b.set_stone(*p, BLACK)
        for p in ((2, 0), (2, 1), (2, 2), (1, 3), (0, 3)):
            b.set_stone(*p, WHITE)
        return b

    def _make_two_white_capture_board(self) -> GoBoard:
        """2-stone White group {(0,0),(0,1)} in Atari with sole liberty (0,2) for Black."""
        b = GoBoard()
        b.set_stone(0, 0, WHITE)
        b.set_stone(0, 1, WHITE)
        b.set_stone(1, 0, BLACK)
        b.set_stone(1, 1, BLACK)
        b.set_stone(1, 2, BLACK)
        return b

    def test_resolve_enemy_intents_snapback_and_heart_damage_mitigation(self):
        # 1) StoneMeta(snapback=True) alone: auto-recaptures AND still applies 1 heart damage
        b1 = self._make_corner_snapback_board(StoneMeta(snapback=True))
        intents1 = plan_enemy_intents(b1, turn_num=1)
        self.assertEqual([(it.row, it.col) for it in intents1], [(0, 1)])
        out1 = resolve_enemy_intents(b1, intents1)
        self.assertEqual(len(out1["snapback_recaptures"]), 1)
        sr, sc, sres = out1["snapback_recaptures"][0]
        self.assertEqual((sr, sc), (0, 0))
        self.assertEqual(len(sres["captured"]), 5)
        self.assertEqual(b1.get_groups(BLACK), [])
        self.assertEqual(b1.grid[0][0], WHITE)
        self.assertEqual(out1["white_captured_damage"], 1)
        self.assertFalse(out1["snapback_mirror_consumed"])

        # 2) StoneMeta(decoy=True, snapback=True): auto-recaptures with 0 heart damage and preserves mirror
        b2 = self._make_corner_snapback_board(StoneMeta(decoy=True, snapback=True))
        intents2 = plan_enemy_intents(b2, turn_num=1)
        out2 = resolve_enemy_intents(b2, intents2, snapback_mirror_available=True)
        self.assertEqual(len(out2["snapback_recaptures"]), 1)
        self.assertEqual(len(out2["snapback_recaptures"][0][2]["captured"]), 5)
        self.assertEqual(b2.get_groups(BLACK), [])
        self.assertEqual(out2["white_captured_damage"], 0)
        self.assertFalse(out2["snapback_mirror_consumed"])

        # 3) martyr_active=True negates heart damage for all captured White stones without consuming mirror
        b3 = self._make_two_white_capture_board()
        intents3 = plan_enemy_intents(b3, turn_num=1)
        self.assertEqual([(it.row, it.col) for it in intents3], [(0, 2)])
        out3 = resolve_enemy_intents(b3, intents3, martyr_active=True, snapback_mirror_available=True)
        self.assertEqual(out3["white_captured_damage"], 0)
        self.assertEqual(out3["snapback_recaptures"], [])
        self.assertFalse(out3["snapback_mirror_consumed"])

        # 4) snapback_mirror_available=True negates exactly the FIRST captured White stone, leaving 2nd stone = 1 dmg
        b4 = self._make_two_white_capture_board()
        intents4 = plan_enemy_intents(b4, turn_num=1)
        out4 = resolve_enemy_intents(b4, intents4, snapback_mirror_available=True)
        self.assertTrue(out4["snapback_mirror_consumed"])
        self.assertEqual(out4["white_captured_damage"], 1)
        self.assertEqual(out4["snapback_recaptures"], [])

        # 5) Unmitigated capture deals 1 heart damage per captured White stone (2 stones -> 2 damage)
        b5 = self._make_two_white_capture_board()
        intents5 = plan_enemy_intents(b5, turn_num=1)
        out5 = resolve_enemy_intents(b5, intents5)
        self.assertEqual(out5["white_captured_damage"], 2)
        self.assertEqual(out5["snapback_recaptures"], [])
        self.assertFalse(out5["snapback_mirror_consumed"])

    # --- 11. Pass 7: set_cracked Ko Clear & Boss Phase 2 Delta-Safe Fairness Guard ---

    def test_set_cracked_clears_ko_and_respects_bounds(self):
        b = self._make_standard_ko_board()
        res = b.place_stone(4, 5, WHITE)
        self.assertTrue(res["ko_triggered"])
        self.assertEqual(b.ko_point, (4, 4))
        b.set_cracked(-1, 0)  # out of bounds no-op
        self.assertEqual(b.ko_point, (4, 4))
        b.set_cracked(0, 0)
        self.assertEqual(b.grid[0][0], CRACKED)
        self.assertIsNone(b.ko_point)
        self.assertIsNone(b.ko_color)

    def test_boss_phase2_fairness_guard_anchor_stun_and_true_eye_delta(self):
        from content import ENCOUNTERS, build_board

        # 1) Stunned Crown Core suppresses Phase 2
        enc1 = next(e for e in ENCOUNTERS if e.id == "a1_boss")
        b_stun = build_board(enc1)
        b_stun.meta[(2, 4)].stunned_turns = 1
        self.assertFalse(apply_boss_phase2_enrage(b_stun, "mossy_serpent")["triggered"])

        # 2) Pre-existing 0-liberty Anchored White stone does NOT block Crystal Weaver Phase 2,
        #    while 2-liberty White groups are never newly put into Atari and no new True Eye is created
        enc2 = next(e for e in ENCOUNTERS if e.id == "a2_boss")
        b_anc = build_board(enc2)
        b_anc.set_cracked(8, 1)
        b_anc.set_cracked(7, 0)
        b_anc.set_stone(8, 0, WHITE, StoneMeta(anchor_turns=2))
        self.assertEqual(len(b_anc.group_at(8, 0).liberties), 0)
        pre_atari = {s for wg in b_anc.get_groups(WHITE) if len(wg.liberties) <= 1 for s in wg.stones}
        pre_eyes = {ep for bg in b_anc.get_groups(BLACK) for ep in b_anc.true_eyes_of_group(bg)}
        r2 = apply_boss_phase2_enrage(b_anc, "crystal_weaver")
        self.assertTrue(r2["triggered"])
        for wg in b_anc.get_groups(WHITE):
            if len(wg.liberties) <= 1:
                self.assertTrue(wg.stones.issubset(pre_atari))
        for bg in b_anc.get_groups(BLACK):
            self.assertGreater(len(bg.liberties), 0)
            for ep in b_anc.true_eyes_of_group(bg):
                self.assertIn(ep, pre_eyes)

        # 3) Crystal Weaver cracking a false-eye diagonal must NOT create a new True Eye
        #    (constructed so (1,1) is the unique max adj_w=2 candidate AND leaves White with 4 liberties,
        #     so it passes the White-Atari guard and is rejected EXCLUSIVELY by postEyeKeys <= preEyeKeys).
        b_eye = GoBoard()
        b_eye.set_stone(7, 7, BLACK, StoneMeta(archetype="crown_core", crown=True))
        for pos in (
            (0, 1), (0, 2), (0, 3), (0, 4),
            (1, 4), (2, 4), (3, 4), (4, 4),
            (4, 3), (4, 2), (4, 1), (4, 0),
            (3, 0), (2, 0), (1, 0),
        ):
            b_eye.set_stone(*pos, BLACK, StoneMeta(archetype="crawler"))
        for pos in ((1, 2), (2, 1), (2, 2)):
            b_eye.set_stone(*pos, WHITE)  # 5 liberties: (1,1),(1,3),(2,3),(3,1),(3,2)
        pre_eyes_e = {ep for bg in b_eye.get_groups(BLACK) for ep in b_eye.true_eyes_of_group(bg)}
        self.assertNotIn((0, 0), pre_eyes_e)
        # Confirm (1,1) passes the White-Atari guard (4 libs left) AND creates a new True Eye at (0,0)
        sim_check = b_eye.clone()
        sim_check.set_cracked(1, 1)
        w_grp = next(wg for wg in sim_check.get_groups(WHITE) if (1, 2) in wg.stones)
        self.assertEqual(len(w_grp.liberties), 4)
        self.assertIn((0, 0), {ep for bg in sim_check.get_groups(BLACK) for ep in sim_check.true_eyes_of_group(bg)})
        r_eye = apply_boss_phase2_enrage(b_eye, "crystal_weaver")
        self.assertTrue(r_eye["triggered"])
        self.assertNotEqual((r_eye["r"], r_eye["c"]), (1, 1))
        post_eyes_e = {ep for bg in b_eye.get_groups(BLACK) for ep in b_eye.true_eyes_of_group(bg)}
        self.assertTrue(post_eyes_e.issubset(pre_eyes_e))

        # 4) Twin-Eye Sovereign spawning a bridge stone must NOT merge two 1-eye groups into a newly living 2-eye group
        b_merge = GoBoard()
        b_merge.set_stone(0, 1, BLACK, StoneMeta(archetype="crown_core", crown=True))
        b_merge.set_stone(1, 0, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(1, 1, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(0, 3, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(1, 3, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(1, 4, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(1, 5, BLACK, StoneMeta(archetype="boss_guard"))
        b_merge.set_stone(0, 5, BLACK, StoneMeta(archetype="boss_guard"))
        sim_m = b_merge.clone()
        sim_m.set_stone(0, 2, BLACK, StoneMeta(archetype="boss_guard"))
        m_grp = next(bg for bg in sim_m.get_groups(BLACK) if (0, 1) in bg.stones)
        self.assertTrue(sim_m.is_living_two_eye(m_grp))
        r_merge = apply_boss_phase2_enrage(b_merge, "twin_eye_sovereign")
        if r_merge["triggered"]:
            self.assertNotEqual((r_merge["r"], r_merge["c"]), (0, 2))
            for bg in b_merge.get_groups(BLACK):
                self.assertFalse(b_merge.is_living_two_eye(bg))


if __name__ == "__main__":
    unittest.main()
