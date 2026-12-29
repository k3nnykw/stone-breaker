/**
 * Stone Breaker — Interactive 4-Lesson Onboarding Tutorial ("The Stone Carver's Courtyard").
 * Exact Go-legal coordinates & Step-Gating Contract from docs/06-onboarding-tutorial.md.
 * Zero fail states, forgiving nudges, <=18-word mentor prompts, runs on the real Go engine.
 */

import { BLACK, WHITE, GoBoard, parseCoord } from './goBoard.js';
import { CombatState } from './combat.js';

function buildBoardFromCoords(blackList, whiteList) {
  const b = new GoBoard();
  for (const item of blackList) {
    const [coord, archetype = 'crawler'] = Array.isArray(item) ? item : [item, 'crawler'];
    const [r, c] = parseCoord(coord);
    b.setStone(r, c, BLACK, { archetype });
  }
  for (const coord of whiteList) {
    const [r, c] = parseCoord(coord);
    b.setStone(r, c, WHITE, {});
  }
  b.clearKo();
  return b;
}

const TUTORIAL_STEPS = [
  {
    id: '1A', lesson: 1, title: 'Lesson 1 of 4 · Liberties & Capture',
    kind: 'place',
    spotlights: [parseCoord('F5')],
    prompt: 'Black stones shatter at 0 liberties. Tap the glowing intersection (F5) to capture!',
    nudge: 'Tap the glowing golden ring at F5 to seal Black’s last liberty!',
    buildCombat() {
      const board = buildBoardFromCoords(['E5'], ['E6', 'E4', 'D5']);
      return new CombatState(
        { id: 'tut_1a', name: 'Tutorial · Capture', act: 1, tier: 'combat', turnLimit: 99, bossId: null, black: [], white: [], cracks: [] },
        { bowlId: 'kaya', hearts: 5, maxHearts: 5, deck: [], charms: [] },
        { customBoard: board, scriptedHand: [] },
      );
    },
  },
  {
    id: '1B', lesson: 1, title: 'Lesson 1 of 4 · Connected Groups',
    kind: 'place',
    spotlights: [parseCoord('F5')],
    prompt: 'Connected stones share liberties. Seal F5 to shatter both at once!',
    nudge: 'Tap F5 to take the shared final liberty and capture both stones!',
    buildCombat() {
      const board = buildBoardFromCoords(['D5', 'E5'], ['C5', 'D6', 'E6', 'D4', 'E4']);
      return new CombatState(
        { id: 'tut_1b', name: 'Tutorial · Connected Group', act: 1, tier: 'combat', turnLimit: 99, bossId: null, black: [], white: [], cracks: [] },
        { bowlId: 'kaya', hearts: 5, maxHearts: 5, deck: [], charms: [] },
        { customBoard: board, scriptedHand: [] },
      );
    },
  },
  {
    id: '2A', lesson: 2, title: 'Lesson 2 of 4 · Sente Denial',
    kind: 'place',
    spotlights: [parseCoord('C5')],
    autoEndTurnAfter: true,
    prompt: "Each red rune is where a Black group will play next. Play C5 (Sente Denial) to cancel that group's move this turn!",
    nudge: 'Play directly on the crimson rune at C5 so that Black group skips its turn!',
    buildCombat() {
      const board = buildBoardFromCoords(
        [
          ['D6', 'hunter'], ['E6', 'hunter'], ['E5', 'hunter'], ['E4', 'hunter'],
          ['E3', 'hunter'], ['D3', 'hunter'], ['C3', 'hunter'], ['C4', 'hunter'],
          ['I8', 'crawler'],
        ],
        ['D5', 'D4', 'H9', 'H8', 'H7', 'H6', 'I6'],
      );
      return new CombatState(
        { id: 'tut_2', name: 'Tutorial · Sente Denial', act: 1, tier: 'combat', turnLimit: 99, bossId: null, black: [], white: [], cracks: [] },
        { bowlId: 'kaya', hearts: 5, maxHearts: 5, deck: [], charms: [] },
        { customBoard: board, scriptedHand: [] },
      );
    },
  },
  {
    id: '2B', lesson: 2, title: 'Lesson 2 of 4 · Finish the Capture',
    kind: 'place',
    keepBoard: true,
    spotlights: [parseCoord('I9')],
    prompt: 'Blocked! The left group skipped its turn while the unblocked Crawler moved to I7. Tap I9 to capture it!',
    nudge: 'Tap the glowing top-right corner I9 to capture the trapped Crawler!',
  },
  {
    id: '3A', lesson: 3, title: 'Lesson 3 of 4 · Magic Cards & Chain Lightning',
    kind: 'card',
    requiredCardId: 'chain_lightning',
    spotlights: [],
    prompt: 'Play Chain Lightning first—any capture this turn zaps every other group in Atari!',
    nudge: 'Play Chain Lightning first!',
    buildCombat() {
      const board = buildBoardFromCoords(
        ['C7', 'D7', 'G3', 'G4'],
        ['B7', 'C8', 'D8', 'C6', 'D6', 'G5', 'F4', 'H4', 'F3', 'G2'],
      );
      return new CombatState(
        { id: 'tut_3', name: 'Tutorial · Chain Lightning', act: 1, tier: 'combat', turnLimit: 99, bossId: null, black: [], white: [], cracks: [] },
        { bowlId: 'kaya', hearts: 5, maxHearts: 5, deck: [], charms: [] },
        { customBoard: board, scriptedHand: [{ cardId: 'chain_lightning', upgraded: false }] },
      );
    },
  },
  {
    id: '3B', lesson: 3, title: 'Lesson 3 of 4 · Trigger the Double-Wipe',
    kind: 'place',
    keepBoard: true,
    spotlights: [parseCoord('E7'), parseCoord('H3')],
    prompt: 'Now drop your Free Stone on E7 or H3 to trigger the double-wipe!',
    nudge: 'Tap either glowing ring (E7 or H3) to chain-wipe all 4 Black stones!',
    celebrate: 'BOOM! 4 stones shattered in one turn—without losing a single Heart!',
  },
  {
    id: '4A', lesson: 4, title: 'Lesson 4 of 4 · Two-Eye Nightmare & Bomb Stone',
    kind: 'card',
    requiredCardId: 'bomb_stone',
    spotlights: [],
    prompt: 'Two Eyes make Black immortal! Play Bomb Stone to turn your Free Stone into an eye-breaker.',
    nudge: 'Play Bomb Stone first!',
    buildCombat() {
      const board = buildBoardFromCoords(
        [
          ['C7', 'eye_weaver'], ['D7', 'eye_weaver'], ['E7', 'eye_weaver'], ['F7', 'eye_weaver'], ['G7', 'eye_weaver'],
          ['C6', 'eye_weaver'], ['E6', 'eye_weaver'], ['G6', 'eye_weaver'],
          ['C5', 'eye_weaver'], ['D5', 'eye_weaver'], ['E5', 'eye_weaver'], ['F5', 'eye_weaver'], ['G5', 'eye_weaver'],
        ],
        ['C8', 'D8', 'E8', 'F8', 'G8', 'C4', 'D4', 'E4', 'F4', 'G4', 'B7', 'B6', 'B5', 'H7', 'H5'],
      );
      return new CombatState(
        { id: 'tut_4', name: 'Tutorial · Two-Eye Nightmare', act: 1, tier: 'combat', turnLimit: 99, bossId: null, black: [], white: [], cracks: [] },
        { bowlId: 'kaya', hearts: 5, maxHearts: 5, deck: [], charms: [] },
        { customBoard: board, scriptedHand: [{ cardId: 'bomb_stone', upgraded: false }] },
      );
    },
  },
  {
    id: '4B', lesson: 4, title: 'Lesson 4 of 4 · Throw-In Detonation',
    kind: 'place',
    keepBoard: true,
    spotlights: [parseCoord('F6')],
    prompt: 'Drop your Bomb Stone into F6! It blasts all 4 walls and breaks both Eyes!',
    nudge: 'Drop your glowing Bomb Stone straight into F6 to shatter both Eyes!',
    celebrate: 'BOTH EYES SHATTERED! Fortress broken — you are ready for the descent!',
  },
];

export class TutorialController {
  constructor() {
    this.stepIndex = 0;
    this.completed = false;
    this.stepResolved = false;
    this.nudgeText = null;
    this.celebrateText = null;
    this.combat = null;
    this.loadStep(0);
  }

  get step() {
    if (this.completed) return null;
    return TUTORIAL_STEPS[this.stepIndex] || null;
  }

  loadStep(index) {
    this.stepIndex = index;
    this.stepResolved = false;
    this.nudgeText = null;
    const s = this.step;
    if (!s) {
      this.completed = true;
      return;
    }
    if (!s.keepBoard && s.buildCombat) {
      this.combat = s.buildCombat();
    }
  }

  isTargetAllowed(r, c) {
    if (this.completed || this.stepResolved) return false;
    const s = this.step;
    if (!s || s.kind !== 'place') return false;
    return s.spotlights.some(([sr, sc]) => sr === r && sc === c);
  }

  tryPlace(r, c) {
    if (this.completed || this.stepResolved) return { ok: false };
    const s = this.step;
    if (!s) return { ok: false };
    if (s.kind === 'card') {
      this.nudgeText = s.nudge;
      return { ok: false, nudged: true, nudge: s.nudge };
    }
    if (!this.isTargetAllowed(r, c)) {
      this.nudgeText = s.nudge;
      return { ok: false, nudged: true, nudge: s.nudge };
    }

    const res = this.combat.playFreeStone(r, c);
    if (!res.ok) return res;

    this.stepResolved = true;
    this.nudgeText = null;
    this.celebrateText = s.celebrate || null;
    if (s.autoEndTurnAfter) {
      // Auto-resolve scripted Enemy Phase so Hunter is visibly stunned and Crawler steps into I7!
      this.combat.endTurn();
    }
    const isFinal = this.stepIndex >= TUTORIAL_STEPS.length - 1;
    return { ok: true, advance: true, isFinal, celebrate: this.celebrateText };
  }

  tryPlayCard(cardUid) {
    if (this.completed || this.stepResolved) return { ok: false };
    const s = this.step;
    if (!s) return { ok: false };
    if (s.kind !== 'card') {
      this.nudgeText = s.nudge;
      return { ok: false, nudged: true, nudge: s.nudge };
    }
    const ci = this.combat.hand.find(c => c.uid === cardUid);
    if (!ci || ci.cardId !== s.requiredCardId) {
      this.nudgeText = s.nudge;
      return { ok: false, nudged: true, nudge: s.nudge };
    }
    const res = this.combat.playCard(cardUid);
    if (!res.ok) return res;
    this.stepResolved = true;
    this.nudgeText = null;
    return { ok: true, advance: true, isFinal: false };
  }

  advanceStep() {
    this.celebrateText = null;
    this.nudgeText = null;
    if (this.stepIndex + 1 >= TUTORIAL_STEPS.length) {
      this.stepIndex = TUTORIAL_STEPS.length;
      this.completed = true;
      this.stepResolved = true;
      return true;
    }
    this.loadStep(this.stepIndex + 1);
    return false;
  }
}
