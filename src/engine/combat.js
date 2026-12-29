/**
 * Stone Breaker — Combat Engine, Turn Loop, All 26 Cards, All 16 Charms,
 * All 8 Bowls, Time-Stone Undo & Exact Cloned-Board Hover Preview Simulator.
 */

import {
  BLACK, EMPTY, WHITE, HOSHI_KEYS, CORNER_KEYS, DIAGS,
  keyOf, parseKey, inBounds, neighbors, createStoneMeta,
  planEnemyIntents, applySenteDenial, denyGroupIntents,
  resolveEnemyIntents, evaluateTwoEyeEruptions, applyBossPhase2Enrage,
} from './goBoard.js';
import { BOWLS, CARDS, buildBoardFromEncounter, cardCost } from './content.js';
import { createSubRng } from './runManager.js';

function shuffle(arr, rng = Math.random) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export class CombatState {
  constructor(encounter, runState, { customBoard = null, scriptedHand = null, rng = null, rngSeed = null, symmetry = 0 } = {}) {
    this.encounter = encounter;
    this.bowl = BOWLS[runState.bowlId];
    this.charms = new Set(runState.charms);
    this.rngSeed = (typeof rngSeed === 'number' && Number.isFinite(rngSeed))
      ? (rngSeed >>> 0)
      : ((runState?.seed ?? 1) >>> 0);
    this.customRng = typeof rng === 'function' ? rng : null;
    this.reshuffleCount = 0;
    this.pureTenuki = runState?.difficulty === 'dan';

    this.board = customBoard
      ? customBoard.clone()
      : buildBoardFromEncounter(encounter, { challenge: runState?.difficulty === 'dan', symmetry });
    this.hearts = runState.hearts;
    this.maxHearts = runState.maxHearts;
    this.goldEarned = 0;
    this.turnLimit = encounter.turnLimit + (this.charms.has('sandglass_pebble') ? 2 : 0);
    this.turn = 0;

    const initRng = this.customRng || createSubRng(this.rngSeed, 'init');
    this.drawPile = scriptedHand
      ? []
      : shuffle(runState.deck.map((c, idx) => ({ ...c, uid: `c_${idx}_${c.cardId}` })), initRng);
    this.hand = scriptedHand
      ? scriptedHand.map((c, idx) => ({ ...c, uid: `s_${idx}_${c.cardId}` }))
      : [];
    this.discardPile = [];
    this.exhaustPile = [];
    this.scriptedMode = Boolean(scriptedHand);

    this.freeStones = 1;
    this.energy = this.bowl.maxEnergy;
    this.maxEnergy = this.bowl.maxEnergy;
    this.intents = [];

    // Turn-scoped flags
    this.chainLightningActive = false;
    this.koBreakerActive = false;
    this.martyrActive = false;
    this.martyrUpgraded = false;
    this.infuseBomb = false;
    this.infuseAnchorTurns = 0;
    this.infuseSurge = 0; // 0 = none, 1 = +1E, 2 = +2E
    this.grandSymmetryActive = false;
    this.senteThisTurn = false;
    this.senteStunnedGroupId = null;
    this.senteFeatherUsed = false;
    this.atariBellUsed = false;
    this.chainLinkUsed = false;
    this.calmBreathEnergyUsed = false;
    this.senteStrideStoneUsed = false;
    this.bambooFortressEnergyUsed = false;
    this.bambooSealUsed = false;
    this.tigersAmuletUsed = false;
    this.groupsCapturedThisTurn = 0;
    this.thunderClapSparks = new Set();
    this.ladderWatches = []; // { stones: Set<key>, remaining: number }
    this.lastPlayedCard = null;

    // Next-turn banked bonuses (from Enemy-Phase triggers)
    this.nextTurnBonusEnergy = 0;
    this.nextTurnBonusDraw = 0;
    this.nextTurnBonusFreeStones = 0;
    this.nextTurnBonusCards = [];
    this.nextTurnVoidSparks = new Set();

    // Floor-scoped trackers
    this.phase2Triggered = false;
    this.firstAtariStunUsed = false;
    this.snapbackMirrorUsed = false;
    this.cornerHealUsed = false;
    this.bambooHealUsed = false;
    this.hoshiUsed = new Set();
    this.prevSenteStunnedStones = new Set();
    this.observedTigersJaws = new Set(this.board.getTigersMouthJaws().map(j => keyOf(j.r, j.c)));
    this.observedBambooJoints = new Set(this.board.getBambooJoints());
    this.undoUsed = false;
    this.undoSnapshot = null;

    // Metrics & events for VFX/Audio/UI
    this.status = 'playing'; // 'playing' | 'victory' | 'defeat'
    this.senteDenialsTotal = 0;
    this.capturesTotal = 0;
    this.bestSingleCapture = 0;
    this.events = []; // drained by UI/renderer each action

    this.startTurn();
  }

  emit(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  drainEvents() {
    const out = this.events.slice();
    this.events.length = 0;
    return out;
  }

  getBossStatus() {
    if (this.encounter.tier !== 'boss') return null;
    const crownGroup = this.board.getGroups(BLACK).find(g => g.hasCrown);
    if (!crownGroup) return { alive: false, liberties: 0, eyes: 0 };
    return {
      alive: true,
      liberties: crownGroup.liberties.size,
      eyes: this.board.trueEyesOfGroup(crownGroup).length,
    };
  }

  checkVictory() {
    if (this.hearts <= 0) return false;
    const bGroups = this.board.getGroups(BLACK);
    if (bGroups.length === 0) return true;
    if (this.encounter.tier === 'boss') {
      return !bGroups.some(g => g.hasCrown);
    }
    return false;
  }

  checkTerminal() {
    if (this.hearts <= 0) {
      this.hearts = 0;
      this.status = 'defeat';
      this.emit('defeat');
      return true;
    }
    if (this.checkVictory()) {
      this.status = 'victory';
      this.emit('victory');
      return true;
    }
    return false;
  }

  captureUndoSnapshot() {
    if (!this.charms.has('time_stone') || this.undoUsed) return null;
    return {
      board: this.board.clone(),
      hearts: this.hearts,
      goldEarned: this.goldEarned,
      freeStones: this.freeStones,
      energy: this.energy,
      hand: this.hand.map(c => ({ ...c })),
      drawPile: this.drawPile.map(c => ({ ...c })),
      discardPile: this.discardPile.map(c => ({ ...c })),
      exhaustPile: this.exhaustPile.map(c => ({ ...c })),
      intents: this.intents.map(i => ({ ...i, sourceStones: i.sourceStones.map(p => [...p]) })),
      flags: {
        chainLightningActive: this.chainLightningActive,
        koBreakerActive: this.koBreakerActive,
        martyrActive: this.martyrActive,
        martyrUpgraded: this.martyrUpgraded,
        infuseBomb: this.infuseBomb,
        infuseAnchorTurns: this.infuseAnchorTurns,
        infuseSurge: this.infuseSurge,
        grandSymmetryActive: this.grandSymmetryActive,
        senteThisTurn: this.senteThisTurn,
        senteStunnedGroupId: this.senteStunnedGroupId,
        senteFeatherUsed: this.senteFeatherUsed,
        atariBellUsed: this.atariBellUsed,
        chainLinkUsed: this.chainLinkUsed,
        calmBreathEnergyUsed: this.calmBreathEnergyUsed,
        senteStrideStoneUsed: this.senteStrideStoneUsed,
        bambooFortressEnergyUsed: this.bambooFortressEnergyUsed,
        bambooSealUsed: this.bambooSealUsed,
        tigersAmuletUsed: this.tigersAmuletUsed,
        groupsCapturedThisTurn: this.groupsCapturedThisTurn,
        reshuffleCount: this.reshuffleCount,
        phase2Triggered: this.phase2Triggered,
        firstAtariStunUsed: this.firstAtariStunUsed,
        snapbackMirrorUsed: this.snapbackMirrorUsed,
        cornerHealUsed: this.cornerHealUsed,
        bambooHealUsed: this.bambooHealUsed,
        capturesTotal: this.capturesTotal,
        senteDenialsTotal: this.senteDenialsTotal,
        bestSingleCapture: this.bestSingleCapture,
        nextTurnBonusEnergy: this.nextTurnBonusEnergy,
        nextTurnBonusDraw: this.nextTurnBonusDraw,
        nextTurnBonusFreeStones: this.nextTurnBonusFreeStones,
      },
      thunderClapSparks: new Set(this.thunderClapSparks),
      hoshiUsed: new Set(this.hoshiUsed),
      prevSenteStunnedStones: new Set(this.prevSenteStunnedStones),
      observedTigersJaws: new Set(this.observedTigersJaws),
      observedBambooJoints: new Set(this.observedBambooJoints),
      ladderWatches: this.ladderWatches.map(w => ({ stones: new Set(w.stones), remaining: w.remaining })),
      lastPlayedCard: this.lastPlayedCard ? { ...this.lastPlayedCard } : null,
      nextTurnBonusCards: this.nextTurnBonusCards.map(c => ({ ...c })),
      nextTurnVoidSparks: new Set(this.nextTurnVoidSparks),
    };
  }

  canUndo() {
    return this.status === 'playing' && this.charms.has('time_stone') && !this.undoUsed && Boolean(this.undoSnapshot);
  }

  performUndo() {
    if (!this.canUndo()) return false;
    const s = this.undoSnapshot;
    this.board = s.board.clone();
    this.hearts = s.hearts;
    this.goldEarned = s.goldEarned;
    this.freeStones = s.freeStones;
    this.energy = s.energy;
    this.hand = s.hand.map(c => ({ ...c }));
    this.drawPile = s.drawPile.map(c => ({ ...c }));
    this.discardPile = s.discardPile.map(c => ({ ...c }));
    this.exhaustPile = s.exhaustPile.map(c => ({ ...c }));
    this.intents = s.intents.map(i => ({ ...i, sourceStones: i.sourceStones.map(p => [...p]) }));
    Object.assign(this, s.flags);
    this.thunderClapSparks = new Set(s.thunderClapSparks);
    this.hoshiUsed = new Set(s.hoshiUsed);
    this.prevSenteStunnedStones = new Set(s.prevSenteStunnedStones || []);
    this.observedTigersJaws = new Set(s.observedTigersJaws);
    this.observedBambooJoints = new Set(s.observedBambooJoints);
    this.ladderWatches = s.ladderWatches.map(w => ({ stones: new Set(w.stones), remaining: w.remaining }));
    this.lastPlayedCard = s.lastPlayedCard ? { ...s.lastPlayedCard } : null;
    this.nextTurnBonusCards = s.nextTurnBonusCards.map(c => ({ ...c }));
    this.nextTurnVoidSparks = new Set(s.nextTurnVoidSparks);
    this.undoUsed = true;
    this.undoSnapshot = null;
    this.emit('toast', { text: 'TIME-STONE UNDO!' });
    return true;
  }

  drawCards(n) {
    for (let i = 0; i < n; i++) {
      if (this.hand.length >= 7) return;
      if (this.drawPile.length === 0) {
        if (this.discardPile.length === 0) return;
        this.drawPile.push(...this.discardPile);
        this.discardPile.length = 0;
        const shufRng = this.customRng || createSubRng(this.rngSeed, 'reshuffle', this.reshuffleCount++);
        shuffle(this.drawPile, shufRng);
      }
      this.hand.push(this.drawPile.pop());
    }
  }

  startTurn() {
    this.turn++;
    this.thunderClapSparks.clear();
    const swept = this.board.tickStatuses(BLACK);
    if (swept.black.length || swept.bombBlasted.length) {
      const nSwept = swept.black.length + swept.bombBlasted.length;
      this.capturesTotal += nSwept;
      this.bestSingleCapture = Math.max(this.bestSingleCapture, nSwept);
    }
    for (const w of swept.white) {
      if (w.meta.bomb) {
        this.emit('bomb', { r: w.r, c: w.c, blasted: swept.bombBlasted });
        if (this.charms.has('ember_fuse')) {
          this.nextTurnBonusDraw++;
          this.nextTurnVoidSparks.add(keyOf(w.r, w.c));
        }
      }
      if (!w.meta.decoy && !w.meta.bomb) {
        this.hearts--;
        this.emit('damage', { amount: 1, reason: 'Anchor expired at 0 liberties' });
      }
    }
    if (this.checkTerminal()) return;

    // Apply any Enemy-Phase Ember Fuse 1-turn Void Sparks immediately after tickStatuses()
    if (this.nextTurnVoidSparks.size > 0) {
      for (const sk of this.nextTurnVoidSparks) {
        const [sr, sc] = parseKey(sk);
        if (this.board.grid[sr][sc] === EMPTY) {
          this.board.voidSparks.add(sk);
        }
      }
      this.nextTurnVoidSparks.clear();
      const spSwept = this.board.sweepZeroLibertyGroups();
      if (spSwept.black.length || spSwept.bombBlasted.length) {
        const nSp = spSwept.black.length + spSwept.bombBlasted.length;
        this.capturesTotal += nSp;
        this.bestSingleCapture = Math.max(this.bestSingleCapture, nSp);
        this.emit('capture', {
          coords: [...spSwept.black.map(c => [c.r, c.c]), ...spSwept.bombBlasted],
          count: nSp,
        });
      }
      if (this.checkTerminal()) return;
    }

    this.freeStones = 1 + this.nextTurnBonusFreeStones;
    this.energy = Math.max(0, this.bowl.maxEnergy + (this.turn === 1 ? this.bowl.turn1BonusEnergy : 0) + this.nextTurnBonusEnergy);
    this.nextTurnBonusFreeStones = 0;
    this.nextTurnBonusEnergy = 0;

    if (!this.scriptedMode) {
      for (const extra of this.nextTurnBonusCards) {
        if (this.hand.length < 7) this.hand.push(extra);
        else {
          extra.tempFree = false;
          this.discardPile.push(extra);
        }
      }
      this.nextTurnBonusCards = [];
      const drawN = Math.max(1, this.bowl.baseDraw - (this.turn === 1 ? this.bowl.turn1DrawPenalty : 0)) + this.nextTurnBonusDraw;
      this.nextTurnBonusDraw = 0;
      this.drawCards(drawN);
    }

    // Reset turn flags
    this.chainLightningActive = false;
    this.koBreakerActive = false;
    this.martyrActive = false;
    this.martyrUpgraded = false;
    this.infuseBomb = false;
    this.infuseAnchorTurns = 0;
    this.infuseSurge = 0;
    this.grandSymmetryActive = false;
    this.senteThisTurn = false;
    this.senteStunnedGroupId = null;
    this.senteFeatherUsed = false;
    this.atariBellUsed = false;
    this.chainLinkUsed = false;
    this.calmBreathEnergyUsed = false;
    this.senteStrideStoneUsed = false;
    this.bambooFortressEnergyUsed = false;
    this.bambooSealUsed = false;
    this.tigersAmuletUsed = false;
    this.groupsCapturedThisTurn = 0;
    this.undoSnapshot = null;

    // Go-Legal Post-Status-Tick Boss Phase 2 Enrage (strictly before planEnemyIntents()!)
    if (this.turn >= 2 && !this.phase2Triggered && this.encounter.bossId && this.hearts > 0) {
      const crown = this.board.getGroups(BLACK).find(g => g.hasCrown);
      if (crown && (crown.liberties.size <= 3 || this.turn >= 3)) {
        const p2 = applyBossPhase2Enrage(this.board, this.encounter.bossId);
        if (p2.triggered) {
          this.phase2Triggered = true;
          this.emit('boss_phase2', p2);
          this.emit('toast', { text: p2.title, color: '#ff8a5c', dur: 2400, banner: true });
        }
      }
    }

    this.intents = planEnemyIntents(this.board, this.turn, this.encounter.bossId);
    this.emit('turn_start', { turn: this.turn });
  }

  snapshotAtariGroups() {
    return new Set(
      this.board.getGroups(BLACK)
        .filter(g => g.liberties.size === 1)
        .map(g => [...g.stones].sort().join('|'))
    );
  }

  snapshotNonCrownBlackGroups() {
    return this.board.getGroups(BLACK)
      .filter(g => !g.hasCrown)
      .map(g => new Set(g.stones));
  }

  checkNewAtariTriggers(preAtariSet, inEnemyPhase = false) {
    const newlyAtaried = this.board.getGroups(BLACK).filter(g => {
      if (g.liberties.size !== 1) return false;
      const sig = [...g.stones].sort().join('|');
      return !preAtariSet.has(sig);
    });
    if (!newlyAtaried.length) return;

    if (this.charms.has('atari_bell') && !this.atariBellUsed) {
      this.atariBellUsed = true;
      if (inEnemyPhase) this.nextTurnBonusDraw++;
      else this.drawCards(1);
      this.emit('toast', { text: 'ATARI BELL · +1 DRAW' });
    }
    if (this.bowl.firstAtariStun && !this.firstAtariStunUsed) {
      this.firstAtariStunUsed = true;
      const target = newlyAtaried[0];
      const dur = inEnemyPhase ? 2 : 1;
      for (const sk of target.stones) {
        const m = this.board.meta.get(sk);
        if (m) m.stunnedTurns = Math.max(m.stunnedTurns, dur);
      }
      this.board.bumpVersion();
      if (!inEnemyPhase) denyGroupIntents(this.intents, target.stones);
      this.emit('toast', { text: 'FOG-GLASS BOWL · STUNNED!' });
    }
  }

  checkShapeCharms(inEnemyPhase = false) {
    const curJaws = this.board.getTigersMouthJaws();
    for (const jaw of curJaws) {
      const jk = keyOf(jaw.r, jaw.c);
      if (!this.observedTigersJaws.has(jk)) {
        this.observedTigersJaws.add(jk);
        if (this.charms.has('tigers_mouth_amulet') && !this.tigersAmuletUsed) {
          this.tigersAmuletUsed = true;
          for (const [sr, sc] of jaw.stones) {
            const m = this.board.meta.get(keyOf(sr, sc));
            if (m) m.anchorTurns = Math.max(m.anchorTurns, inEnemyPhase ? 2 : 1);
          }
          this.board.bumpVersion();
          this.emit('toast', { text: "TIGER'S MOUTH · ANCHORED!" });
        }
      }
    }
    const curJoints = this.board.getBambooJoints();
    for (const bj of curJoints) {
      if (!this.observedBambooJoints.has(bj)) {
        this.observedBambooJoints.add(bj);
        if (this.charms.has('bamboo_joint_seal') && !this.bambooSealUsed) {
          this.bambooSealUsed = true;
          if (inEnemyPhase) this.nextTurnBonusEnergy++;
          else this.energy++;
          this.emit('toast', { text: 'BAMBOO SEAL · +1 ENERGY' });
        }
      }
    }
  }

  _triggerSurgeForCaptures(removedCoords, placedPos, inEnemyPhase = false) {
    const surgeTriggered = new Set();
    if (placedPos) {
      const [pr, pc] = placedPos;
      const pk = keyOf(pr, pc);
      if (inBounds(pr, pc) && this.board.grid[pr][pc] === WHITE) {
        const pm = this.board.meta.get(pk);
        if (pm && pm.surge) surgeTriggered.add(pk);
      }
    }
    for (const [cr, cc] of removedCoords) {
      for (const [nr, nc] of neighbors(cr, cc)) {
        const k = keyOf(nr, nc);
        if (this.board.grid[nr][nc] === WHITE && !surgeTriggered.has(k)) {
          const m = this.board.meta.get(k);
          if (m && m.surge) surgeTriggered.add(k);
        }
      }
    }
    let surgeMutated = false;
    for (const k of [...surgeTriggered].sort()) {
      const m = this.board.meta.get(k);
      if (m && m.surge) {
        const eGain = m.surge === 2 ? 2 : 1;
        m.surge = 0;
        surgeMutated = true;
        if (inEnemyPhase) {
          this.nextTurnBonusEnergy += eGain;
          this.nextTurnBonusDraw += 1;
        } else {
          this.energy += eGain;
          this.drawCards(1);
        }
        this.emit('toast', { text: `SURGE STONE · +${eGain}E +1 DRAW` });
      }
    }
    if (surgeMutated) this.board.bumpVersion();
  }

  _checkCornerEnclosure(coords) {
    if (this.charms.has('corner_enclosure') && !this.cornerHealUsed && this.hearts > 0) {
      if (coords.some(([cr, cc]) => CORNER_KEYS.has(keyOf(cr, cc)))) {
        this.cornerHealUsed = true;
        this.goldEarned += 25;
        this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        this.emit('toast', { text: 'CORNER ENCLOSURE · +25g +1 ♥' });
      }
    }
  }

  _checkCrystalWeaverShardStun(preNonCrownGroups, inEnemyPhase = false) {
    if (this.encounter.bossId !== 'crystal_weaver' || !preNonCrownGroups) return;
    const wipedShard = preNonCrownGroups.some(gSet =>
      [...gSet].every(sk => {
        const [sr, sc] = parseKey(sk);
        return this.board.grid[sr][sc] !== BLACK;
      })
    );
    if (wipedShard) {
      const bossGrp = this.board.getGroups(BLACK).find(g => g.hasCrown);
      if (bossGrp) {
        const dur = inEnemyPhase ? 2 : 1;
        for (const sk of bossGrp.stones) {
          const m = this.board.meta.get(sk);
          if (m) m.stunnedTurns = Math.max(m.stunnedTurns, dur);
        }
        this.board.bumpVersion();
        if (!inEnemyPhase) denyGroupIntents(this.intents, bossGrp.stones);
        this.emit('toast', { text: 'SHARD SHATTERED · CRYSTAL WEAVER STUNNED!' });
      }
    }
  }

  applyCaptureEffects(captured, bombBlasted, capturedGroups, placedPos, preNonCrownGroups, preAtariSet, inEnemyPhase = false) {
    const totalRemoved = captured.length + bombBlasted.length;
    if (totalRemoved > 0) {
      this.capturesTotal += totalRemoved;
      this.bestSingleCapture = Math.max(this.bestSingleCapture, totalRemoved);
      const removedCoords = [
        ...captured.map(c => [c.r, c.c]),
        ...bombBlasted,
      ];
      this.emit('capture', { coords: removedCoords, count: totalRemoved });

      this._triggerSurgeForCaptures(removedCoords, placedPos, inEnemyPhase);

      this.groupsCapturedThisTurn += Math.max(1, capturedGroups);
      if (this.bowl.goldPerMultiCap > 0 && totalRemoved >= 3) {
        this.goldEarned += this.bowl.goldPerMultiCap;
      }
      if (this.charms.has('storm_glass_bead') && totalRemoved >= 3) {
        if (inEnemyPhase) this.nextTurnBonusFreeStones++;
        else this.freeStones++;
        this.emit('toast', { text: 'STORM-GLASS · +1 FREE STONE!' });
      }
      this._checkCornerEnclosure(removedCoords);
      this._checkCrystalWeaverShardStun(preNonCrownGroups, inEnemyPhase);

      // Chain Lightning sweep BEFORE evaluating chain_link!
      if (this.chainLightningActive) {
        const clTargets = this.board.chainLightningTargets();
        if (clTargets.length > 0) {
          const preNcCl = this.snapshotNonCrownBlackGroups();
          const origin = placedPos || removedCoords[0];
          const shattered = this.board.applyChainLightning();
          if (shattered.length > 0) {
            const clCoords = shattered.map(s => [s.r, s.c]);
            this.capturesTotal += shattered.length;
            this.bestSingleCapture = Math.max(this.bestSingleCapture, totalRemoved + shattered.length);
            this.groupsCapturedThisTurn += clTargets.length;
            this.emit('chain_lightning', { origin, targets: clCoords });
            this._triggerSurgeForCaptures(clCoords, placedPos, inEnemyPhase);
            this._checkCornerEnclosure(clCoords);
            this._checkCrystalWeaverShardStun(preNcCl, inEnemyPhase);
          }
        }
      }

      if (this.charms.has('chain_link') && !this.chainLinkUsed && this.groupsCapturedThisTurn >= 2) {
        this.chainLinkUsed = true;
        if (inEnemyPhase) this.nextTurnBonusEnergy += 2;
        else this.energy += 2;
        this.emit('toast', { text: 'CHAIN LINK · +2 ENERGY!' });
      }
    }

    this.checkNewAtariTriggers(preAtariSet, inEnemyPhase);
    this.checkShapeCharms(inEnemyPhase);
  }

  getCardEffectiveCost(cardInst, targetPos = null) {
    if (cardInst.tempFree) return 0;
    let cost = cardCost(cardInst);
    if (this.charms.has('eye_piercer')) {
      const cid = cardInst.cardId;
      const blackGroups = this.board.getGroups(BLACK);
      const eyeKeys = new Set();
      for (const bg of blackGroups) {
        for (const [er, ec] of this.board.trueEyesOfGroup(bg)) eyeKeys.add(keyOf(er, ec));
      }
      if (cid === 'shatter_eye' && eyeKeys.size > 0) {
        cost = Math.max(0, cost - 1);
      } else if (targetPos && eyeKeys.has(keyOf(targetPos[0], targetPos[1])) &&
        (cid === 'bomb_stone' || cid === 'warikomi_wedge' || cid === 'liberty_drain')) {
        cost = Math.max(0, cost - 1);
      } else if (!targetPos && cid === 'bomb_stone' && eyeKeys.size > 0) {
        cost = Math.max(0, cost - 1);
      } else if (!targetPos && eyeKeys.size > 0 && (cid === 'warikomi_wedge' || cid === 'liberty_drain')) {
        for (const ek of eyeKeys) {
          if (this.isValidCardTarget(cardInst, parseKey(ek))) {
            cost = Math.max(0, cost - 1);
            break;
          }
        }
      }
    }
    return cost;
  }

  placeWhiteStoneInternal(r, c, {
    extraMeta = {}, allowSuicide = false, isFreeStone = false, mirrorAllowed = true,
    onPlacedBeforeTriggers = null,
  } = {}) {
    const preAtari = this.snapshotAtariGroups();
    const preNonCrown = this.snapshotNonCrownBlackGroups();
    const isBomb = Boolean(this.infuseBomb || extraMeta.bomb);
    const anchorTurns = Math.max(this.infuseAnchorTurns, extraMeta.anchorTurns || 0);
    const surge = Math.max(this.infuseSurge, extraMeta.surge || 0);
    const doMirror = mirrorAllowed && this.grandSymmetryActive;

    const meta = createStoneMeta({
      ...extraMeta,
      bomb: isBomb,
      anchorTurns,
      surge,
    });
    const res = this.board.placeStone(r, c, WHITE, meta, {
      allowKo: this.koBreakerActive,
      allowSuicide: allowSuicide || isBomb,
    });
    if (!res.ok) return res;

    // Consume infusions
    this.infuseBomb = false;
    this.infuseAnchorTurns = 0;
    this.infuseSurge = 0;
    if (doMirror) this.grandSymmetryActive = false;

    if (onPlacedBeforeTriggers) onPlacedBeforeTriggers(res);

    this.emit('place_white', { r, c, isBomb, anchorTurns, surge });

    // Sente Denial check! (1st eligible denied group per turn is stunned; immune/2nd+ groups adapt!)
    const sente = applySenteDenial(this.intents, r, c);
    if (sente.denied) {
      this.senteThisTurn = true;
      this.senteDenialsTotal += sente.deniedCount;
      if (this.senteStunnedGroupId === null && sente.deniedIntents?.length) {
        const eligible = sente.deniedIntents.find(it => {
          const srcs = it.sourceStones?.length ? it.sourceStones : [it.sourceStone];
          return !srcs.some(([sr, sc]) => this.prevSenteStunnedStones.has(keyOf(sr, sc)));
        });
        if (eligible) this.senteStunnedGroupId = eligible.groupId;
      }
      this.emit('sente', { r, c, count: sente.deniedCount });
      if (this.charms.has('sente_feather') && !this.senteFeatherUsed) {
        this.senteFeatherUsed = true;
        this.energy++;
        this.emit('toast', { text: 'SENTE FEATHER · +1 ENERGY' });
      }
    }

    // Bomb detonation effects (trigger on ANY 0-liberty detonation, even with 0 blasted walls)
    const bombDetonated = isBomb && (res.bombBlasted.length > 0 || this.board.grid[r][c] === EMPTY);
    if (bombDetonated) {
      this.emit('bomb', { r, c, blasted: res.bombBlasted });
      if (this.charms.has('ember_fuse')) {
        this.drawCards(1);
        if (this.board.grid[r][c] === EMPTY) this.board.voidSparks.add(keyOf(r, c));
        this.emit('toast', { text: 'EMBER FUSE · +1 DRAW & SPARK' });
      }
    }

    // Hoshi Crystal
    if (isFreeStone && this.charms.has('hoshi_crystal') && HOSHI_KEYS.has(keyOf(r, c)) && !this.hoshiUsed.has(keyOf(r, c))) {
      this.hoshiUsed.add(keyOf(r, c));
      this.drawCards(1);
      this.emit('toast', { text: 'HOSHI CRYSTAL · +1 DRAW' });
    }

    // Ko triggers
    if (res.wasKoRetake && this.koBreakerActive) {
      this.energy++;
      this.drawCards(1);
      this.emit('toast', { text: 'KO BREAKER · +1E +1 DRAW' });
    }
    if (this.bowl.koSacBonus) {
      if (res.koTriggered) {
        this.energy++;
        this.drawCards(1);
        this.emit('toast', { text: 'PORCELAIN BOWL · +1E +1 DRAW' });
      }
      if (res.selfRemoved.length > 0 || (isBomb && this.board.grid[r][c] === EMPTY)) {
        this.energy++;
        this.drawCards(1);
        this.emit('toast', { text: 'PORCELAIN BOWL · +1E +1 DRAW' });
      }
    }

    this.applyCaptureEffects(res.captured, res.bombBlasted, res.capturedGroups, [r, c], preNonCrown, preAtari, false);

    // Grand Symmetry mirror across E5 (4, 4)
    if (doMirror && !(r === 4 && c === 4)) {
      const mr = 8 - r, mc = 8 - c;
      if (this.board.canPlace(mr, mc, WHITE, { allowKo: this.koBreakerActive }).ok) {
        this.placeWhiteStoneInternal(mr, mc, { mirrorAllowed: false });
        this.emit('toast', { text: 'GRAND SYMMETRY · MIRRORED!' });
      }
    }

    this.checkTerminal();
    return { ...res, senteDenied: sente.denied };
  }

  playFreeStone(r, c) {
    if (this.status !== 'playing') return { ok: false, reason: 'ended' };
    if (this.freeStones <= 0) return { ok: false, reason: 'no_free_stone' };
    const snap = this.captureUndoSnapshot();
    const res = this.placeWhiteStoneInternal(r, c, { isFreeStone: true });
    if (res.ok) {
      this.freeStones--;
      if (snap) this.undoSnapshot = snap;
    }
    return res;
  }

  hasAnyLegalFreeStoneMove() {
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: this.infuseBomb }).ok) {
          return true;
        }
      }
    }
    return false;
  }

  isValidCardTarget(cardInst, pos) {
    if (!cardInst || !pos || pos.length < 2) return false;
    const [r, c] = pos;
    if (!inBounds(r, c)) return false;
    const def = CARDS[cardInst.cardId];
    if (!def || def.target === 'instant') return false;

    if (def.target === 'empty') {
      return this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: this.infuseBomb }).ok;
    }
    if (def.target === 'atari_empty') {
      const isBomb = this.infuseBomb;
      if (!this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: isBomb }).ok) return false;
      const sim = this.board.clone();
      const res = sim.placeStone(r, c, WHITE, isBomb ? { bomb: true } : null, { allowKo: this.koBreakerActive, allowSuicide: isBomb });
      return Boolean(res.ok && neighbors(r, c).some(([nr, nc]) => sim.grid[nr][nc] === BLACK && sim.groupAt(nr, nc)?.liberties.size === 1));
    }
    if (def.target === 'empty_any') {
      return this.board.grid[r][c] === EMPTY && !this.board.voidSparks.has(keyOf(r, c));
    }
    if (def.target === 'hoshi_empty') {
      return HOSHI_KEYS.has(keyOf(r, c)) && this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: this.infuseBomb }).ok;
    }
    if (def.target === 'snapback_bait') {
      if (!this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive }).ok) return false;
      const adjB = neighbors(r, c).some(([nr, nc]) => this.board.grid[nr][nc] === BLACK);
      if (!adjB) return false;
      const sim = this.board.clone();
      const res = sim.placeStone(r, c, WHITE, null, { allowKo: this.koBreakerActive });
      const own = sim.groupAt(r, c);
      return Boolean(res.ok && own && own.liberties.size === 1);
    }
    if (def.target === 'warikomi') {
      if (!this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: true }).ok) return false;
      const adjB = neighbors(r, c).filter(([nr, nc]) => this.board.grid[nr][nc] === BLACK).length;
      return adjB >= 2;
    }
    if (def.target === 'black_eye') {
      for (const bg of this.board.getGroups(BLACK)) {
        if (this.board.isTrueEye(r, c, bg.stones)) {
          if (neighbors(r, c).some(([nr, nc]) => this.board.grid[nr][nc] === BLACK && this.board.canCardRemoveOrMove(nr, nc))) {
            return true;
          }
        }
      }
      return false;
    }
    if (def.target === 'white_stone') {
      return this.board.grid[r][c] === WHITE && neighbors(r, c).some(([nr, nc]) => this.board.grid[nr][nc] === BLACK && this.board.canCardRemoveOrMove(nr, nc));
    }
    if (def.target === 'black_group') {
      return this.board.grid[r][c] === BLACK;
    }
    if (def.target === 'net_target') {
      if (this.board.grid[r][c] !== BLACK) return false;
      const bg = this.board.groupAt(r, c);
      const maxSize = cardInst.upgraded ? 2 : 1;
      return Boolean(bg && bg.stones.size <= maxSize && bg.liberties.size === 2);
    }
    if (def.target === 'tigers_jaw') {
      const jaw = this.board.getTigersMouthJaws().find(j => j.r === r && j.c === c);
      if (!jaw) return false;
      if (this._findTigersJawBlackGroup(r, c)) return true;
      return this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: this.infuseBomb }).ok;
    }
    if (def.target === 'push_two_step') {
      if (!this.board.canCardRemoveOrMove(r, c)) return false;
      const col = this.board.grid[r][c];
      return neighbors(r, c).some(([nr, nc]) =>
        this.board.grid[nr][nc] === EMPTY && !(col === BLACK && this.board.voidSparks.has(keyOf(nr, nc)))
      );
    }
    if (def.target === 'swap_two_step') {
      if (this.board.grid[r][c] !== WHITE) return false;
      return neighbors(r, c).some(([nr, nc]) => this.board.grid[nr][nc] === BLACK && this.board.canCardRemoveOrMove(nr, nc));
    }
    return false;
  }

  _findTigersJawBlackGroup(r, c) {
    const jaw = this.board.getTigersMouthJaws().find(j => j.r === r && j.c === c);
    if (!jaw) return null;
    const scanCoords = [[jaw.r, jaw.c], ...(jaw.stones || [])];
    const seen = new Set();
    let best = null;
    for (const [sr, sc] of scanCoords) {
      for (const [nr, nc] of neighbors(sr, sc)) {
        if (this.board.grid[nr][nc] === BLACK) {
          const bg = this.board.groupAt(nr, nc);
          if (bg && !seen.has(bg.groupId)) {
            seen.add(bg.groupId);
            if (!best || bg.stones.size > best.stones.size) best = bg;
          }
        }
      }
    }
    return best;
  }

  isValidCardSecondTarget(cardInst, firstPos, secondPos) {
    if (!cardInst || !firstPos || !secondPos || firstPos.length < 2 || secondPos.length < 2) return false;
    const [r1, c1] = firstPos;
    const [r2, c2] = secondPos;
    if (!inBounds(r1, c1) || !inBounds(r2, c2)) return false;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return false;
    const def = CARDS[cardInst.cardId];
    if (!def) return false;

    if (def.target === 'push_two_step') {
      if (!this.board.canCardRemoveOrMove(r1, c1)) return false;
      const col = this.board.grid[r1][c1];
      return this.board.grid[r2][c2] === EMPTY && !(col === BLACK && this.board.voidSparks.has(keyOf(r2, c2)));
    }
    if (def.target === 'swap_two_step') {
      return this.board.grid[r1][c1] === WHITE && this.board.grid[r2][c2] === BLACK && this.board.canCardRemoveOrMove(r2, c2);
    }
    return false;
  }

  // Exact cloned-board hover / tap-1 preview (runs identical rules engine!)
  previewPlacement(r, c, activeCard = null) {
    if (!inBounds(r, c)) return { legal: false, reason: 'out_of_bounds', r, c };

    const def = activeCard ? CARDS[activeCard.cardId] : null;
    if (def && def.target !== 'instant') {
      const nonStoneTargets = new Set([
        'push_two_step', 'swap_two_step', 'black_group', 'white_stone',
        'black_eye', 'net_target', 'empty_any',
      ]);
      if (nonStoneTargets.has(def.target)) {
        if (!this.isValidCardTarget(activeCard, [r, c])) {
          return { legal: false, reason: 'invalid_target', r, c };
        }
        let captureCoords = [];
        let chainCoords = [];
        let hasGroupCapture = false;
        let newAtariGroups = 0;
        const sim = this.board.clone();
        if (def.target === 'empty_any') {
          sim.voidSparks.add(keyOf(r, c));
          const sw = sim.sweepZeroLibertyGroups();
          captureCoords = [...sw.black.map(x => [x.r, x.c]), ...sw.bombBlasted];
          hasGroupCapture = sw.black.length > 0 || sw.bombBlasted.length > 0;
        } else if (def.target === 'black_eye') {
          const wall = neighbors(r, c).find(([nr, nc]) => sim.grid[nr][nc] === BLACK && sim.canCardRemoveOrMove(nr, nc));
          if (wall) {
            sim.removeStone(wall[0], wall[1]);
            const sw = sim.sweepZeroLibertyGroups();
            captureCoords = [wall, ...sw.black.map(x => [x.r, x.c]), ...sw.bombBlasted];
            hasGroupCapture = sw.black.length > 0 || sw.bombBlasted.length > 0;
          }
        } else if (def.target === 'white_stone') {
          const adjB = neighbors(r, c).filter(([nr, nc]) => sim.grid[nr][nc] === BLACK && sim.canCardRemoveOrMove(nr, nc)).slice(0, 2);
          sim.removeStone(r, c);
          for (const [br, bc] of adjB) sim.removeStone(br, bc);
          const sw = sim.sweepZeroLibertyGroups();
          captureCoords = [...adjB, ...sw.black.map(x => [x.r, x.c]), ...sw.bombBlasted];
          hasGroupCapture = sw.black.length > 0 || sw.bombBlasted.length > 0;
        }
        if (this.chainLightningActive && hasGroupCapture) {
          chainCoords = sim.chainLightningTargets().flatMap(bg => [...bg.stones].map(parseKey));
        }
        newAtariGroups = sim.getGroups(BLACK).filter(g => g.liberties.size === 1).length;
        return {
          legal: true,
          reason: 'ok',
          r, c,
          isBomb: false,
          senteHit: false,
          captureCoords,
          bombBlasted: [],
          chainCoords,
          ownLibs: 0,
          selfAtari: false,
          newAtariGroups,
        };
      }
      if (!this.isValidCardTarget(activeCard, [r, c])) {
        const allowSuicideChk = this.infuseBomb || def.target === 'warikomi';
        const baseChk = this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide: allowSuicideChk });
        return { legal: false, reason: baseChk.ok ? 'invalid_target' : baseChk.reason, r, c };
      }
      if (def.target === 'tigers_jaw' && this._findTigersJawBlackGroup(r, c)) {
        return {
          legal: true,
          reason: 'ok',
          r, c,
          isBomb: false,
          senteHit: false,
          captureCoords: [],
          bombBlasted: [],
          chainCoords: [],
          ownLibs: 0,
          selfAtari: false,
          newAtariGroups: 0,
        };
      }
    }

    const allowSuicide = this.infuseBomb || (activeCard && (activeCard.cardId === 'warikomi_wedge'));
    const check = this.board.canPlace(r, c, WHITE, { allowKo: this.koBreakerActive, allowSuicide });
    if (!check.ok) return { legal: false, reason: check.reason, r, c };

    const sim = this.board.clone();
    const isBomb = this.infuseBomb;
    const res = sim.placeStone(r, c, WHITE, { bomb: isBomb, anchorTurns: this.infuseAnchorTurns }, {
      allowKo: this.koBreakerActive,
      allowSuicide,
    });
    if (!res.ok) return { legal: false, reason: res.reason, r, c };

    const senteHit = this.intents.some(it => !it.denied && it.row === r && it.col === c);
    const captureCoords = [...res.captured.map(x => [x.r, x.c]), ...res.bombBlasted];
    let chainCoords = [];
    if (this.chainLightningActive && captureCoords.length > 0) {
      chainCoords = sim.chainLightningTargets().flatMap(bg => [...bg.stones].map(parseKey));
    }

    const own = sim.groupAt(r, c);
    const ownLibs = own ? own.liberties.size : 0;
    const newAtariGroups = sim.getGroups(BLACK).filter(g => g.liberties.size === 1).length;

    return {
      legal: true,
      reason: 'ok',
      r, c,
      isBomb,
      senteHit,
      captureCoords,
      bombBlasted: res.bombBlasted,
      chainCoords,
      ownLibs,
      selfAtari: !isBomb && ownLibs === 1,
      newAtariGroups,
    };
  }

  getValidCardTargets(cardInst) {
    const def = CARDS[cardInst.cardId];
    if (!def || def.target === 'instant') return null; // No board target needed
    const targets = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (this.isValidCardTarget(cardInst, [r, c])) targets.push([r, c]);
      }
    }
    return targets;
  }

  _handleSweptWhite(swept, damageReason) {
    for (const w of swept.white) {
      if (w.meta.bomb) {
        this.emit('bomb', { r: w.r, c: w.c, blasted: swept.bombBlasted });
        if (this.charms.has('ember_fuse')) {
          this.drawCards(1);
          if (this.board.grid[w.r][w.c] === EMPTY) this.board.voidSparks.add(keyOf(w.r, w.c));
          this.emit('toast', { text: 'EMBER FUSE · +1 DRAW & SPARK' });
        }
      }
      if (this.bowl.koSacBonus) {
        this.energy++;
        this.drawCards(1);
        this.emit('toast', { text: 'PORCELAIN BOWL · +1E +1 DRAW' });
      }
      if (!w.meta.decoy && !w.meta.bomb && !this.martyrActive) {
        this.hearts--;
        this.emit('damage', { amount: 1, reason: damageReason });
      }
    }
  }

  playCard(cardUid, targetPos = null, secondPos = null) {
    if (this.status !== 'playing') return { ok: false, reason: 'ended' };
    const idx = this.hand.findIndex(c => c.uid === cardUid);
    if (idx === -1) return { ok: false, reason: 'not_in_hand' };
    const ci = this.hand[idx];
    const def = CARDS[ci.cardId];
    const cost = this.getCardEffectiveCost(ci, targetPos);
    if (cost > this.energy) return { ok: false, reason: 'no_energy' };

    if (def.target !== 'instant') {
      if (!this.isValidCardTarget(ci, targetPos)) return { ok: false, reason: 'invalid_target' };
      if ((def.target === 'push_two_step' || def.target === 'swap_two_step') && !this.isValidCardSecondTarget(ci, targetPos, secondPos)) {
        return { ok: false, reason: 'invalid_target' };
      }
    }

    const snap = this.captureUndoSnapshot();
    const cid = ci.cardId;
    const preAtari = this.snapshotAtariGroups();
    const preNonCrown = this.snapshotNonCrownBlackGroups();
    this.hand.splice(idx, 1);
    let ok = true;

    if (cid === 'double_move') {
      this.freeStones++;
      this.emit('toast', { text: 'DOUBLE MOVE · +1 FREE STONE' });
    } else if (cid === 'bomb_stone') {
      this.infuseBomb = true;
      if (ci.upgraded) this.drawCards(1);
      const bombMsg = this.freeStones <= 0
        ? 'BOMB ARMED! (0 FREE STONES — PLAY A STONE CARD)'
        : (ci.upgraded ? 'BOMB STONE+ ARMED! (+1 DRAW)' : 'BOMB STONE ARMED! (Throw-In Legal)');
      this.emit('toast', { text: bombMsg, color: this.freeStones <= 0 ? '#ffb870' : '#ffe285', dur: this.freeStones <= 0 ? 2000 : 1250 });
    } else if (cid === 'anchor_stone') {
      this.infuseAnchorTurns = Math.max(this.infuseAnchorTurns, ci.upgraded ? 3 : 2);
      const anchorMsg = this.freeStones <= 0
        ? 'ANCHOR ARMED! (0 FREE STONES — PLAY A STONE CARD)'
        : `ANCHOR STONE · ${this.infuseAnchorTurns} TURNS`;
      this.emit('toast', { text: anchorMsg, color: this.freeStones <= 0 ? '#ffb870' : '#ffe285', dur: this.freeStones <= 0 ? 2000 : 1250 });
    } else if (cid === 'surge_stone') {
      this.infuseSurge = Math.max(this.infuseSurge, ci.upgraded ? 2 : 1);
      const surgeMsg = this.freeStones <= 0
        ? 'SURGE ARMED! (0 FREE STONES — PLAY A STONE CARD)'
        : 'SURGE STONE INFUSED!';
      this.emit('toast', { text: surgeMsg, color: this.freeStones <= 0 ? '#ffb870' : '#ffe285', dur: this.freeStones <= 0 ? 2000 : 1250 });
    } else if (cid === 'chain_lightning') {
      this.chainLightningActive = true;
      this.emit('toast', { text: '⚡ CHAIN LIGHTNING ACTIVE!' });
    } else if (cid === 'ko_breaker') {
      this.koBreakerActive = true;
      this.emit('toast', { text: 'KO BREAKER ACTIVE!' });
    } else if (cid === 'martyrs_seal') {
      this.martyrActive = true;
      this.martyrUpgraded = this.martyrUpgraded || ci.upgraded;
      this.emit('toast', { text: "MARTYR'S SEAL ACTIVE!" });
    } else if (cid === 'grand_symmetry') {
      this.grandSymmetryActive = true;
      this.emit('toast', { text: 'GRAND SYMMETRY · MIRROR READY!' });
    } else if (cid === 'calm_breath') {
      this.drawCards(ci.upgraded ? 2 : 1);
      if (this.senteThisTurn && !this.calmBreathEnergyUsed) {
        this.calmBreathEnergyUsed = true;
        this.energy++;
        this.emit('toast', { text: 'CALM BREATH · +1 ENERGY!' });
      }
    } else if (cid === 'sente_stride') {
      this.drawCards(ci.upgraded ? 3 : 2);
      if (this.senteThisTurn && !this.senteStrideStoneUsed) {
        this.senteStrideStoneUsed = true;
        this.freeStones++;
        this.emit('toast', { text: 'SENTE STRIDE · +1 FREE STONE!' });
      }
    } else if (cid === 'bamboo_fortress') {
      if (this.board.getBambooJoints().length > 0) {
        if (!this.bambooFortressEnergyUsed) {
          this.bambooFortressEnergyUsed = true;
          this.energy++;
        }
        if (!this.bambooHealUsed && this.hearts > 0) {
          this.bambooHealUsed = true;
          this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        }
        this.emit('toast', { text: 'BAMBOO FORTRESS · +1E +1 ♥' });
      } else {
        this.emit('toast', { text: 'No Bamboo Joint on board yet!' });
      }
    } else if (cid === 'ladder_maker' && targetPos) {
      const [r, c] = targetPos;
      const res = this.placeWhiteStoneInternal(r, c);
      if (!res.ok) ok = false;
      else {
        const seenGids = new Set();
        for (const [nr, nc] of neighbors(r, c)) {
          if (this.board.grid[nr][nc] === BLACK) {
            const bg = this.board.groupAt(nr, nc);
            if (bg && !seenGids.has(bg.groupId) && bg.liberties.size === 1) {
              seenGids.add(bg.groupId);
              this.ladderWatches.push({ stones: new Set(bg.stones), remaining: ci.upgraded ? 2 : 1 });
            }
          }
        }
      }
    } else if (cid === 'forked_atari' && targetPos) {
      const [r, c] = targetPos;
      const adjAtari = new Set();
      const res = this.placeWhiteStoneInternal(r, c, {
        onPlacedBeforeTriggers: () => {
          for (const [nr, nc] of neighbors(r, c)) {
            if (this.board.grid[nr][nc] === BLACK) {
              const bg = this.board.groupAt(nr, nc);
              if (bg && bg.liberties.size === 1) {
                const sig = [...bg.stones].sort().join('|');
                if (!preAtari.has(sig)) adjAtari.add(sig);
              }
            }
          }
        },
      });
      if (!res.ok) ok = false;
      else if (adjAtari.size >= 2) {
        this.drawCards(2);
        this.energy += ci.upgraded ? 2 : 1;
        this.emit('toast', { text: 'FORKED ATARI · +2 DRAW!' });
      }
    } else if (cid === 'ko_provocation' && targetPos) {
      const [r, c] = targetPos;
      let createdAtari = false;
      const res = this.placeWhiteStoneInternal(r, c, {
        onPlacedBeforeTriggers: () => {
          createdAtari = this.board.getGroups(BLACK).some(
            g => g.liberties.size === 1 && !preAtari.has([...g.stones].sort().join('|'))
          );
        },
      });
      if (!res.ok) ok = false;
      else {
        const postAtari = createdAtari || this.board.getGroups(BLACK).some(
          g => g.liberties.size === 1 && !preAtari.has([...g.stones].sort().join('|'))
        );
        if (res.koTriggered || postAtari) {
          this.drawCards(2);
          if (ci.upgraded) this.energy++;
          this.emit('toast', { text: 'KO PROVOCATION · +2 DRAW!' });
        }
      }
    } else if (cid === 'thunder_clap' && targetPos) {
      const [r, c] = targetPos;
      const res = this.placeWhiteStoneInternal(r, c);
      if (!res.ok) ok = false;
      else if (res.senteDenied) {
        const preAtariTc = this.snapshotAtariGroups();
        const preNonCrownTc = this.snapshotNonCrownBlackGroups();
        const intentKeys = new Set(this.intents.filter(it => !it.denied).map(it => keyOf(it.row, it.col)));
        const tcAdded = new Set();
        for (const bg of this.board.getGroups(BLACK)) {
          let alreadyDrained = false;
          for (const lk of bg.liberties) {
            if (tcAdded.has(lk)) { alreadyDrained = true; break; }
          }
          if (alreadyDrained) continue;
          const libs = [...bg.liberties];
          const chosen = libs.find(lk => !intentKeys.has(lk)) || libs[0];
          if (chosen) {
            this.board.voidSparks.add(chosen);
            this.thunderClapSparks.add(chosen);
            tcAdded.add(chosen);
          }
        }
        const swept = this.board.sweepZeroLibertyGroups();
        this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, targetPos, preNonCrownTc, preAtariTc, false);
        this.emit('toast', { text: '🌩️ THUNDER CLAP!' });
      }
    } else if (cid === 'liberty_drain' && targetPos) {
      const [r, c] = targetPos;
      if (this.board.grid[r][c] !== EMPTY) ok = false;
      else {
        this.board.voidSparks.add(keyOf(r, c));
        const swept = this.board.sweepZeroLibertyGroups();
        this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, targetPos, preNonCrown, preAtari, false);
        this.emit('toast', { text: 'VOID SPARK PLACED!' });
      }
    } else if (cid === 'snapback_trap' && targetPos) {
      const [r, c] = targetPos;
      const res = this.placeWhiteStoneInternal(r, c, { extraMeta: { decoy: true, snapback: true } });
      if (!res.ok) ok = false;
      else this.emit('toast', { text: 'SNAPBACK TRAP SET!' });
    } else if (cid === 'warikomi_wedge' && targetPos) {
      const [r, c] = targetPos;
      const res = this.placeWhiteStoneInternal(r, c, { extraMeta: { decoy: true }, allowSuicide: true });
      if (!res.ok) ok = false;
      else {
        let stunnedAny = false;
        for (const [nr, nc] of neighbors(r, c)) {
          if (this.board.grid[nr][nc] === BLACK) {
            const bg = this.board.groupAt(nr, nc);
            if (bg) {
              for (const sk of bg.stones) {
                const m = this.board.meta.get(sk);
                if (m) {
                  m.stunnedTurns = Math.max(m.stunnedTurns, 1);
                  stunnedAny = true;
                }
              }
              denyGroupIntents(this.intents, bg.stones);
            }
          }
        }
        if (stunnedAny) this.board.bumpVersion();
        if (ci.upgraded) this.drawCards(1);
        this.emit('toast', { text: 'WARIKOMI · ADJACENT STUNNED!' });
      }
    } else if (cid === 'shatter_eye' && targetPos) {
      const [r, c] = targetPos;
      const wall = neighbors(r, c).find(([nr, nc]) => this.board.grid[nr][nc] === BLACK && this.board.canCardRemoveOrMove(nr, nc));
      if (!wall) ok = false;
      else {
        this.board.removeStone(wall[0], wall[1]);
        this.capturesTotal += 1;
        this.bestSingleCapture = Math.max(this.bestSingleCapture, 1);
        this.emit('capture', { coords: [wall], count: 1 });
        const swept = this.board.sweepZeroLibertyGroups();
        if (!swept.black.length && !swept.bombBlasted.length) {
          this._checkCrystalWeaverShardStun(preNonCrown, false);
        }
        this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, wall, preNonCrown, preAtari, false);
        this.emit('toast', { text: 'EYE SHATTERED!' });
      }
    } else if (cid === 'crumble_core' && targetPos) {
      const [r, c] = targetPos;
      const adjB = neighbors(r, c).filter(([nr, nc]) => this.board.grid[nr][nc] === BLACK && this.board.canCardRemoveOrMove(nr, nc)).slice(0, 2);
      if (!adjB.length) ok = false;
      else {
        this.board.removeStone(r, c);
        if (this.bowl.koSacBonus) {
          this.energy++;
          this.drawCards(1);
          this.emit('toast', { text: 'PORCELAIN BOWL · +1E +1 DRAW' });
        }
        for (const [br, bc] of adjB) this.board.removeStone(br, bc);
        this.capturesTotal += adjB.length;
        this.bestSingleCapture = Math.max(this.bestSingleCapture, adjB.length);
        this.emit('capture', { coords: adjB, count: adjB.length });
        const swept = this.board.sweepZeroLibertyGroups();
        if (!swept.black.length && !swept.bombBlasted.length) {
          this._checkCrystalWeaverShardStun(preNonCrown, false);
        }
        this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, [r, c], preNonCrown, preAtari, false);
        this._handleSweptWhite(swept, 'Sacrificed stone lost all liberties');
        this.checkTerminal();
        this.emit('toast', { text: `CRUMBLE CORE · SHATTERED ×${adjB.length}` });
      }
    } else if (cid === 'time_freeze' && targetPos) {
      const bg = this.board.groupAt(targetPos[0], targetPos[1]);
      if (!bg || bg.color !== BLACK) ok = false;
      else {
        for (const sk of bg.stones) {
          const m = this.board.meta.get(sk);
          if (m) m.stunnedTurns = Math.max(m.stunnedTurns, 2);
        }
        this.board.bumpVersion();
        denyGroupIntents(this.intents, bg.stones);
        this.emit('toast', { text: '❄️ FROZEN FOR 2 TURNS!' });
      }
    } else if (cid === 'net_snare' && targetPos) {
      const bg = this.board.groupAt(targetPos[0], targetPos[1]);
      if (!bg || bg.color !== BLACK || bg.stones.size > (ci.upgraded ? 2 : 1) || bg.liberties.size !== 2) ok = false;
      else {
        const sortedStones = [...bg.stones].map(parseKey).sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
        const seenPins = new Set();
        const diagPins = [];
        for (const [sr, sc] of sortedStones) {
          for (const [dr, dc] of DIAGS) {
            const pr = sr + dr, pc = sc + dc;
            const pk = keyOf(pr, pc);
            if (inBounds(pr, pc) && this.board.grid[pr][pc] === EMPTY && !this.board.voidSparks.has(pk) && !seenPins.has(pk)) {
              seenPins.add(pk);
              diagPins.push([pr, pc]);
            }
          }
        }
        const libCoords = [...bg.liberties].map(parseKey);
        const adjLibScore = ([pr, pc]) =>
          libCoords.reduce((acc, [lr, lc]) => acc + (Math.abs(pr - lr) + Math.abs(pc - lc) === 1 ? 1 : 0), 0);
        diagPins.sort((a, b) => adjLibScore(b) - adjLibScore(a));
        for (const [pr, pc] of diagPins.slice(0, 2)) {
          this.board.voidSparks.add(keyOf(pr, pc));
        }
        const swept = this.board.sweepZeroLibertyGroups();
        this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, targetPos, preNonCrown, preAtari, false);
        this.emit('toast', { text: '🕸️ NET SNARE!' });
      }
    } else if (cid === 'hoshi_awakening' && targetPos) {
      const [r, c] = targetPos;
      if (!HOSHI_KEYS.has(keyOf(r, c))) ok = false;
      else {
        const res = this.placeWhiteStoneInternal(r, c);
        if (!res.ok) ok = false;
        else {
          this.energy += ci.upgraded ? 3 : 2;
          this.drawCards(2);
          this.emit('toast', { text: '⭐ HOSHI AWAKENING!' });
        }
      }
    } else if (cid === 'tigers_bite' && targetPos) {
      const [r, c] = targetPos;
      const bg = this._findTigersJawBlackGroup(r, c);
      if (bg) {
        for (const sk of bg.stones) {
          const m = this.board.meta.get(sk);
          if (m) m.stunnedTurns = Math.max(m.stunnedTurns, 1);
        }
        this.board.bumpVersion();
        denyGroupIntents(this.intents, bg.stones);
        this.drawCards(2);
        this.emit('toast', { text: "TIGER'S BITE · STUN & +2 DRAW!" });
      } else {
        const res = this.placeWhiteStoneInternal(r, c);
        if (!res.ok) ok = false;
      }
    } else if (cid === 'push_stone' && targetPos && secondPos) {
      const [r1, c1] = targetPos;
      const [r2, c2] = secondPos;
      const col = this.board.grid[r1][c1];
      const m = this.board.removeStone(r1, c1);
      this.board.setStone(r2, c2, col, m);
      const swept = this.board.sweepZeroLibertyGroups();
      this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, secondPos, preNonCrown, preAtari, false);
      this._handleSweptWhite(swept, 'Pushed stone lost all liberties');
      this.checkTerminal();
      this.emit('toast', { text: '💨 STONE PUSHED!' });
    } else if (cid === 'phantom_swap' && targetPos && secondPos) {
      const [r1, c1] = targetPos;
      const [r2, c2] = secondPos;
      const mw = this.board.removeStone(r1, c1);
      const mb = this.board.removeStone(r2, c2);
      this.board.setStone(r1, c1, BLACK, mb);
      this.board.setStone(r2, c2, WHITE, mw);
      const swept = this.board.sweepZeroLibertyGroups();
      this.applyCaptureEffects(swept.black, swept.bombBlasted, swept.black.length ? 1 : 0, secondPos, preNonCrown, preAtari, false);
      this._handleSweptWhite(swept, 'Swapped stone at 0 liberties');
      this.checkTerminal();
      this.emit('toast', { text: '🔁 PHANTOM SWAP!' });
    } else {
      ok = false;
    }

    if (!ok) {
      this.hand.splice(idx, 0, ci);
      return { ok: false, reason: 'invalid_target' };
    }

    if (snap) this.undoSnapshot = snap;
    this.energy -= cost;
    ci.tempFree = false;
    const shouldExhaust = def.exhaust && !(cid === 'shatter_eye' && ci.upgraded);
    if (shouldExhaust) this.exhaustPile.push(ci);
    else this.discardPile.push(ci);
    this.lastPlayedCard = { cardId: ci.cardId, upgraded: ci.upgraded };

    this.checkTerminal();
    return { ok: true };
  }

  endTurn() {
    if (this.status !== 'playing') return;
    // Clear Thunder Clap temporary sparks before Enemy Resolution so un-denied intents work normally
    if (this.thunderClapSparks.size > 0) {
      this.board.clearVoidSparks(this.thunderClapSparks);
      this.thunderClapSparks.clear();
    }

    if (!this.scriptedMode) {
      for (const c of this.hand) c.tempFree = false;
      this.discardPile.push(...this.hand);
      this.hand.length = 0;
    }

    let preAtari = this.snapshotAtariGroups();
    let preNonCrown = this.snapshotNonCrownBlackGroups();
    const enemyRes = resolveEnemyIntents(this.board, this.intents, {
      martyrActive: this.martyrActive,
      snapbackMirrorAvailable: this.charms.has('snapback_mirror') && !this.snapbackMirrorUsed,
      senteStunnedGroupId: this.pureTenuki ? -999 : this.senteStunnedGroupId,
      prevSenteStunnedStones: this.pureTenuki ? null : this.prevSenteStunnedStones,
    });
    this.prevSenteStunnedStones = this.pureTenuki ? new Set() : (enemyRes.nextSenteStunnedStones || new Set());
    if (enemyRes.adaptedCount > 0) {
      const adaptMsg = this.pureTenuki
        ? 'DAN CHALLENGE · BLACK PLAYS TENUKI!'
        : (enemyRes.stunlockAdaptedCount > 0
          ? 'BLACK ADAPTS! (NO STUNLOCK · PLAYS TENUKI)'
          : 'BLACK ADAPTS! (1 SENTE STUN / TURN)');
      this.emit('toast', { text: adaptMsg, color: '#ffb870', dur: 2200, banner: true });
    }

    // Clear feedback banner whenever Black cannot place any stone during Enemy Phase
    if (enemyRes.executed.length === 0 && this.board.getGroups(BLACK).length > 0) {
      const reasons = new Set(enemyRes.skipped.map(s => s.reason));
      let skipMsg = 'BLACK PASSES · NO LEGAL MOVES';
      let skipColor = '#9ef3ff';
      if (reasons.has('denied') && [...reasons].every(r => r === 'denied' || r === 'group_captured')) {
        skipMsg = 'SENTE DENIED · BLACK SKIPS TURN!';
        skipColor = '#ffe278';
      } else if (reasons.has('stunned')) {
        skipMsg = 'BLACK FROZEN · SKIPS TURN!';
        skipColor = '#7ef0ff';
      } else if (reasons.has('suicide')) {
        skipMsg = 'BLACK BLOCKED (SUICIDE) · SKIPS TURN!';
        skipColor = '#9ef3ff';
      } else if (reasons.has('occupied')) {
        skipMsg = 'BLACK BLOCKED (OCCUPIED / SPARK) · SKIPS TURN!';
        skipColor = '#9ef3ff';
      } else if (reasons.has('ko')) {
        skipMsg = 'BLACK BLOCKED (KO RULE) · SKIPS TURN!';
        skipColor = '#9ef3ff';
      } else if (reasons.has('group_captured')) {
        skipMsg = 'ENEMY CAPTURED · BLACK SKIPS TURN!';
        skipColor = '#ffe278';
      } else if (this.intents.length === 0) {
        const bGroups = this.board.getGroups(BLACK);
        const anyStunned = bGroups.some(g => [...g.stones].some(sk => this.board.meta.get(sk)?.stunnedTurns > 0));
        const anyGolemRest = (this.turn % 2 === 0) && bGroups.some(g => g.archetype === 'golem' && g.liberties.size > 1);
        if (anyStunned) {
          skipMsg = 'BLACK FROZEN · SKIPS TURN!';
          skipColor = '#7ef0ff';
        } else if (anyGolemRest) {
          skipMsg = 'GOLEM RESTS (EVEN TURN) · YOUR TURN!';
          skipColor = '#d2dce8';
        } else {
          skipMsg = 'BLACK PASSES (NO SAFE MOVE) · YOUR TURN!';
          skipColor = '#9ef3ff';
        }
      }
      this.emit('toast', { text: skipMsg, color: skipColor, dur: 2300, banner: true });
    }

    if (enemyRes.snapbackMirrorConsumed) {
      this.snapbackMirrorUsed = true;
      if (this.lastPlayedCard) {
        this.nextTurnBonusCards.push({
          ...this.lastPlayedCard,
          uid: `mir_${this.turn}_${this.nextTurnBonusCards.length}`,
          tempFree: true,
        });
      }
      this.emit('toast', { text: '🪞 SNAPBACK MIRROR SAVED YOU!' });
    }

    if (enemyRes.whiteCapturedDamage > 0) {
      this.hearts -= enemyRes.whiteCapturedDamage;
      this.emit('damage', { amount: enemyRes.whiteCapturedDamage, reason: 'White stone captured!' });
      if (this.hearts <= 0) {
        this.checkTerminal();
        return;
      }
    }

    // Martyr's Seal, Porcelain Bowl, Bomb Stone+, & Ember Fuse Enemy-Phase triggers
    for (const ex of enemyRes.executed) {
      this.emit('enemy_move', { r: ex.intent.row, c: ex.intent.col, kind: ex.intent.kind });
      if (ex.res.bombBlasted.length) {
        this.emit('bomb', { r: ex.intent.row, c: ex.intent.col, blasted: ex.res.bombBlasted });
        this.applyCaptureEffects([], ex.res.bombBlasted, 1, null, preNonCrown, preAtari, true);
        preAtari = this.snapshotAtariGroups();
        preNonCrown = this.snapshotNonCrownBlackGroups();
      }
      if (ex.res.koTriggered && this.bowl.koSacBonus) {
        this.nextTurnBonusEnergy++;
        this.nextTurnBonusDraw++;
      }
      for (const cap of ex.res.captured) {
        if (this.martyrActive) {
          this.nextTurnBonusEnergy++;
          if (this.martyrUpgraded) this.nextTurnBonusDraw++;
        }
        if (this.bowl.koSacBonus) {
          this.nextTurnBonusEnergy++;
          this.nextTurnBonusDraw++;
        }
        if (cap.meta.bomb) {
          if (!ex.res.bombBlasted.length) {
            this.emit('bomb', { r: cap.r, c: cap.c, blasted: [] });
          }
          if (this.charms.has('ember_fuse')) {
            this.nextTurnBonusDraw++;
            this.nextTurnVoidSparks.add(keyOf(cap.r, cap.c));
          }
        }
      }
    }

    // Snapback Trap recapture triggers
    for (const sb of enemyRes.snapbackRecaptures) {
      if (sb.res.ok) {
        this.emit('place_white', { r: sb.r, c: sb.c });
        this.applyCaptureEffects(sb.res.captured, sb.res.bombBlasted, sb.res.capturedGroups, [sb.r, sb.c], preNonCrown, preAtari, true);
        preAtari = this.snapshotAtariGroups();
        preNonCrown = this.snapshotNonCrownBlackGroups();
        this.emit('toast', { text: '🪤 SNAPBACK RECAPTURE!' });
      }
    }

    // Ladder Maker automatic pursuit whenever a watched Black group extends (floor-scoped!)
    if (this.ladderWatches.length) {
      for (const ex of enemyRes.executed) {
        let ng = this.board.groupAt(ex.intent.row, ex.intent.col);
        if (!ng) continue;
        for (const watch of this.ladderWatches) {
          if (!ng) break;
          if (watch.remaining <= 0) continue;
          if (![...ng.stones].some(sk => watch.stones.has(sk))) continue;
          const legalLibs = [...ng.liberties]
            .map(parseKey)
            .filter(([r, c]) => this.board.canPlace(r, c, WHITE).ok);
          if (legalLibs.length) {
            const evalPursue = ([pr, pc]) => {
              const sim = this.board.clone();
              sim.placeStone(pr, pc, WHITE);
              const postNg = sim.groupAt(ex.intent.row, ex.intent.col);
              const postLibs = postNg ? postNg.liberties.size : 0;
              const ownG = sim.groupAt(pr, pc);
              const selfAtari = (ownG && ownG.liberties.size === 1) ? 1 : 0;
              return [postLibs, selfAtari, pr, pc];
            };
            legalLibs.sort((a, b) => {
              const ka = evalPursue(a), kb = evalPursue(b);
              for (let i = 0; i < 4; i++) {
                if (ka[i] !== kb[i]) return ka[i] - kb[i];
              }
              return 0;
            });
            const p = legalLibs[0];
            const preAtariL = this.snapshotAtariGroups();
            const preNonCrownL = this.snapshotNonCrownBlackGroups();
            const pres = this.board.placeStone(p[0], p[1], WHITE);
            if (pres.ok) {
              watch.remaining--;
              ng = this.board.groupAt(ex.intent.row, ex.intent.col);
              watch.stones = ng ? new Set(ng.stones) : new Set();
              this.emit('place_white', { r: p[0], c: p[1] });
              this.applyCaptureEffects(pres.captured, pres.bombBlasted, pres.capturedGroups, p, preNonCrownL, preAtariL, true);
              this.emit('toast', { text: '🪜 LADDER PURSUIT!' });
            }
          }
        }
        this.ladderWatches = this.ladderWatches.filter(w => w.remaining > 0 && w.stones.size > 0);
      }
    }

    if (this.checkTerminal()) return;

    // Two-Eye Eruption check!
    const er = evaluateTwoEyeEruptions(this.board, this.encounter.tier === 'boss');
    if (er.damage > 0) {
      this.hearts -= er.damage;
      this.emit('two_eye_eruption', { damage: er.damage, count: er.eruptionCount });
      if (this.checkTerminal()) return;
    }

    // Overtime turn clock check (turnLimit full turns allowed; overtime starts at turn > turnLimit)
    if (this.turn > this.turnLimit) {
      this.hearts -= 1;
      this.emit('damage', { amount: 1, reason: 'Overtime! Clear the board faster!' });
      if (this.checkTerminal()) return;
    }

    this.startTurn();
  }
}
