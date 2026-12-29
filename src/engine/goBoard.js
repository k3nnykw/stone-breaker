/**
 * Stone Breaker — Pure 9×9 Go Liberties, Simple Ko, True/False Two-Eye,
 * Universal Crown Core Immunity, Void Sparks & Sente Denial Engine.
 * Exact deterministic parity with sim/engine.py and docs/01-core-mechanics.md.
 */

export const BOARD_SIZE = 9;
export const EMPTY = 0;
export const WHITE = 1;
export const BLACK = 2;
export const CRACKED = 3;

export const HOSHI_KEYS = new Set(['2,2', '2,6', '4,4', '6,2', '6,6']);
export const CORNER_KEYS = new Set(['0,0', '0,8', '8,0', '8,8']);
export const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export const DIAGS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

export const ARCHETYPE_PRECEDENCE = {
  crawler: 0,
  golem: 1,
  hunter: 2,
  ko_phantom: 3,
  splitter: 4,
  eye_weaver: 5,
  boss_guard: 6,
  crown_core: 7,
};

export function keyOf(r, c) { return `${r},${c}`; }
export function parseKey(k) {
  const [r, c] = k.split(',').map(Number);
  return [r, c];
}
export function inBounds(r, c) {
  return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE;
}
export function neighbors(r, c) {
  const out = [];
  for (const [dr, dc] of ORTHO) {
    const nr = r + dr, nc = c + dc;
    if (inBounds(nr, nc)) out.push([nr, nc]);
  }
  return out;
}
export function coordLabel(r, c) {
  const cols = 'ABCDEFGHI';
  return `${cols[c]}${9 - r}`;
}
export function parseCoord(label) {
  const cols = 'ABCDEFGHI';
  const c = cols.indexOf(label[0].toUpperCase());
  const r = 9 - parseInt(label.slice(1), 10);
  return [r, c];
}

export function createStoneMeta(overrides = {}) {
  return {
    archetype: 'crawler',
    crown: false,
    bomb: false,
    anchorTurns: 0,
    decoy: false,
    snapback: false,
    surge: false,
    ladderWatch: false,
    stunnedTurns: 0,
    splitCooldown: 0,
    ...overrides,
  };
}

function cmpPos(a, b) {
  return a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1];
}

class TrackedSet extends Set {
  constructor(iterable, onMutate) {
    super();
    this._onMutate = onMutate;
    if (iterable) {
      for (const v of iterable) super.add(v);
    }
  }
  add(v) {
    const had = this.has(v);
    super.add(v);
    if (!had && this._onMutate) this._onMutate();
    return this;
  }
  delete(v) {
    const res = super.delete(v);
    if (res && this._onMutate) this._onMutate();
    return res;
  }
  clear() {
    if (this.size > 0) {
      super.clear();
      if (this._onMutate) this._onMutate();
    }
  }
}

export const BOARD_CACHE_STATS = { hits: 0, misses: 0 };

export class GoBoard {
  constructor() {
    this.grid = Array.from({ length: BOARD_SIZE }, () => new Array(BOARD_SIZE).fill(EMPTY));
    this.meta = new Map();       // "r,c" -> StoneMeta
    this.version = 0;
    this.voidSparks = new TrackedSet(null, () => { this.version++; });
    this.koPoint = null;         // [r, c] | null
    this.koColor = null;         // WHITE | BLACK | null
    this._cacheKey = null;
    this._groupsAll = null;
    this._groupsBlack = null;
    this._groupsWhite = null;
    this._visualSummary = null;
  }

  bumpVersion() {
    this.version++;
  }

  /**
   * Lossless exact 81-cell grid stamp packed into four 52-bit IEEE-754 integers (zero collision risk).
   * Guarantees even direct external grid[r][c] = CRACKED mutations never serve stale cached groups.
   */
  _gridStamp() {
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
    let idx = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      const row = this.grid[r];
      for (let c = 0; c < BOARD_SIZE; c++) {
        const v = row[c] & 3;
        if (idx < 26) s0 = s0 * 4 + v;
        else if (idx < 52) s1 = s1 * 4 + v;
        else if (idx < 78) s2 = s2 * 4 + v;
        else s3 = s3 * 4 + v;
        idx++;
      }
    }
    return `${this.version}:${s0}:${s1}:${s2}:${s3}`;
  }

  _ensureGroupCache() {
    const key = this._gridStamp();
    if (this._cacheKey === key && this._groupsAll !== null) {
      BOARD_CACHE_STATS.hits++;
      return;
    }
    BOARD_CACHE_STATS.misses++;
    const visited = new Uint8Array(81);
    const all = [];
    const blacks = [];
    const whites = [];
    let gidAll = 0;
    let gidB = 0;
    let gidW = 0;

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const col = this.grid[r][c];
        if (col !== WHITE && col !== BLACK) continue;
        const startIdx = r * 9 + c;
        if (visited[startIdx]) continue;

        const stones = new Set();
        const liberties = new Set();
        const stack = [[r, c]];
        visited[startIdx] = 1;
        let archetype = 'crawler';
        let archRank = ARCHETYPE_PRECEDENCE.crawler;
        let hasCrown = false;

        while (stack.length) {
          const [cr, cc] = stack.pop();
          const ck = keyOf(cr, cc);
          stones.add(ck);
          const m = this.meta.get(ck);
          if (m) {
            if (m.crown) hasCrown = true;
            const rank = ARCHETYPE_PRECEDENCE[m.archetype] ?? 1;
            if (rank > archRank || (rank === archRank && m.archetype > archetype)) {
              archetype = m.archetype;
              archRank = rank;
            }
          }
          for (const [nr, nc] of neighbors(cr, cc)) {
            const nk = keyOf(nr, nc);
            const ncell = this.grid[nr][nc];
            if (ncell === EMPTY && (col === WHITE || !this.voidSparks.has(nk))) {
              liberties.add(nk);
            } else if (ncell === col) {
              const nIdx = nr * 9 + nc;
              if (!visited[nIdx]) {
                visited[nIdx] = 1;
                stack.push([nr, nc]);
              }
            }
          }
        }
        all.push({ groupId: gidAll++, color: col, stones, liberties, archetype, hasCrown });
        if (col === BLACK) {
          blacks.push({ groupId: gidB++, color: col, stones, liberties, archetype, hasCrown });
        } else {
          whites.push({ groupId: gidW++, color: col, stones, liberties, archetype, hasCrown });
        }
      }
    }
    this._cacheKey = key;
    this._groupsAll = all;
    this._groupsBlack = blacks;
    this._groupsWhite = whites;
    this._visualSummary = null;
  }

  getBoardVisualSummary() {
    this._ensureGroupCache();
    if (this._visualSummary) return this._visualSummary;
    const blackAtariKeys = new Set();
    const blackAtariGroups = [];
    const whiteAtariKeys = new Set();
    const trueEyes = [];
    const livingEyes = [];
    const bossCrownGroups = [];

    for (const bg of this._groupsBlack) {
      if (bg.liberties.size === 1) {
        blackAtariGroups.push(bg);
        for (const sk of bg.stones) blackAtariKeys.add(sk);
      }
      if (bg.hasCrown) bossCrownGroups.push(bg);
      const eyes = this.trueEyesOfGroup(bg);
      if (eyes.length >= 2) {
        for (const e of eyes) livingEyes.push(e);
      } else {
        for (const e of eyes) trueEyes.push(e);
      }
    }
    for (const wg of this._groupsWhite) {
      if (wg.liberties.size === 1) {
        for (const sk of wg.stones) whiteAtariKeys.add(sk);
      }
    }
    this._visualSummary = {
      blackAtariKeys,
      blackAtariGroups,
      whiteAtariKeys,
      trueEyes,
      livingEyes,
      bossCrownGroups,
    };
    return this._visualSummary;
  }

  clone() {
    const b = new GoBoard();
    for (let r = 0; r < BOARD_SIZE; r++) {
      b.grid[r] = this.grid[r].slice();
    }
    for (const [k, m] of this.meta.entries()) {
      b.meta.set(k, { ...m });
    }
    b.voidSparks = new TrackedSet(this.voidSparks, () => { b.version++; });
    b.koPoint = this.koPoint ? [this.koPoint[0], this.koPoint[1]] : null;
    b.koColor = this.koColor;
    b.version = 0;
    return b;
  }

  setCracked(r, c) {
    if (!inBounds(r, c)) return;
    this.grid[r][c] = CRACKED;
    const k = keyOf(r, c);
    this.meta.delete(k);
    this.voidSparks.delete(k);
    this.version++;
    this.clearKo();
  }

  clearKo(color = null) {
    if (color === null || this.koColor === color) {
      if (this.koPoint !== null || this.koColor !== null) {
        this.koPoint = null;
        this.koColor = null;
        this.version++;
      }
    }
  }

  setStone(r, c, color, meta = null) {
    this.grid[r][c] = color;
    const k = keyOf(r, c);
    if (color === WHITE || color === BLACK) {
      this.meta.set(k, createStoneMeta(meta || {}));
      this.voidSparks.delete(k);
    } else {
      this.meta.delete(k);
      if (color === CRACKED) this.voidSparks.delete(k);
    }
    this.version++;
    this.clearKo();
  }

  removeStone(r, c) {
    this.grid[r][c] = EMPTY;
    const k = keyOf(r, c);
    const removed = this.meta.get(k) || null;
    this.meta.delete(k);
    this.version++;
    this.clearKo();
    return removed;
  }

  getMeta(r, c) {
    return this.meta.get(keyOf(r, c)) || createStoneMeta();
  }

  isAnchoredGroup(group) {
    if (group.color !== WHITE) return false;
    for (const k of group.stones) {
      const m = this.meta.get(k);
      if (m && m.anchorTurns > 0) return true;
    }
    return false;
  }

  isCrownStone(r, c) {
    return inBounds(r, c) && this.grid[r][c] === BLACK && Boolean(this.meta.get(keyOf(r, c))?.crown);
  }

  canCardRemoveOrMove(r, c) {
    if (!inBounds(r, c)) return false;
    const cell = this.grid[r][c];
    if (cell !== WHITE && cell !== BLACK) return false;
    return !this.isCrownStone(r, c);
  }

  getGroups(colorFilter = null) {
    this._ensureGroupCache();
    if (colorFilter === BLACK) return this._groupsBlack;
    if (colorFilter === WHITE) return this._groupsWhite;
    return this._groupsAll;
  }

  groupAt(r, c) {
    if (!inBounds(r, c)) return null;
    const col = this.grid[r][c];
    if (col !== WHITE && col !== BLACK) return null;
    const k = keyOf(r, c);
    for (const g of this.getGroups(col)) {
      if (g.stones.has(k)) return g;
    }
    return null;
  }

  chainLightningTargets() {
    return this.getGroups(BLACK).filter(g => g.liberties.size === 1 && !g.hasCrown);
  }

  applyChainLightning() {
    const shattered = [];
    for (const bg of this.chainLightningTargets()) {
      const sorted = [...bg.stones].map(parseKey).sort(cmpPos);
      for (const [r, c] of sorted) {
        const m = this.removeStone(r, c) || createStoneMeta();
        shattered.push({ r, c, meta: m });
      }
    }
    return shattered;
  }

  detonateBomb(r, c, alreadyRemoved = false) {
    if (!alreadyRemoved && this.grid[r][c] === WHITE) {
      this.removeStone(r, c);
    } else {
      this.clearKo();
    }
    const blasted = [];
    for (const [nr, nc] of neighbors(r, c)) {
      if (this.grid[nr][nc] === BLACK) {
        if (!this.canCardRemoveOrMove(nr, nc)) continue; // Boss Crown Core blast-immune!
        this.removeStone(nr, nc);
        blasted.push([nr, nc]);
      }
    }
    for (const g of this.getGroups(BLACK)) {
      if (g.liberties.size === 0) {
        const sorted = [...g.stones].map(parseKey).sort(cmpPos);
        for (const [sr, sc] of sorted) {
          this.removeStone(sr, sc);
          blasted.push([sr, sc]);
        }
      }
    }
    return blasted;
  }

  sweepZeroLibertyGroups() {
    const sweptBlack = [];
    const sweptWhite = [];
    const bombBlasted = [];

    while (true) {
      let changed = false;
      for (const color of [BLACK, WHITE]) {
        for (const g of this.getGroups(color)) {
          if (g.liberties.size !== 0 || this.isAnchoredGroup(g)) continue;
          changed = true;
          const bombsToDetonate = [];
          const sorted = [...g.stones].map(parseKey).sort(cmpPos);
          for (const [sr, sc] of sorted) {
            const m = this.removeStone(sr, sc) || createStoneMeta();
            if (color === BLACK) {
              sweptBlack.push({ r: sr, c: sc, meta: m });
            } else {
              sweptWhite.push({ r: sr, c: sc, meta: m });
              if (m.bomb) bombsToDetonate.push([sr, sc]);
            }
          }
          for (const [br, bc] of bombsToDetonate) {
            bombBlasted.push(...this.detonateBomb(br, bc, true));
          }
          break;
        }
        if (changed) break;
      }
      if (!changed) break;
    }
    return { black: sweptBlack, white: sweptWhite, bombBlasted };
  }

  isTrueEye(r, c, groupStones) {
    const k = keyOf(r, c);
    if (this.grid[r][c] !== EMPTY || this.voidSparks.has(k)) return false;
    for (const [nr, nc] of neighbors(r, c)) {
      if (this.grid[nr][nc] === CRACKED) continue;
      if (!groupStones.has(keyOf(nr, nc))) return false;
    }
    let inBoundsDiags = 0;
    let friendlyOrCracked = 0;
    for (const [dr, dc] of DIAGS) {
      const nr = r + dr, nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      inBoundsDiags++;
      if (groupStones.has(keyOf(nr, nc)) || this.grid[nr][nc] === CRACKED) {
        friendlyOrCracked++;
      }
    }
    return inBoundsDiags === 4 ? friendlyOrCracked >= 3 : friendlyOrCracked === inBoundsDiags;
  }

  trueEyesOfGroup(group) {
    const eyes = [];
    const libs = [...group.liberties].map(parseKey).sort(cmpPos);
    for (const [lr, lc] of libs) {
      if (this.isTrueEye(lr, lc, group.stones)) eyes.push([lr, lc]);
    }
    return eyes;
  }

  isLivingTwoEye(group) {
    return this.trueEyesOfGroup(group).length >= 2;
  }

  _isSimpleKoRecapture(capPos, placedPos, enemy) {
    const sim = this.clone();
    sim.setStone(capPos[0], capPos[1], enemy, createStoneMeta());
    const placer = enemy === WHITE ? BLACK : WHITE;
    const wouldCapture = new Set();
    for (const g of sim.getGroups(placer)) {
      if (g.liberties.size === 0 && !sim.isAnchoredGroup(g)) {
        for (const s of g.stones) wouldCapture.add(s);
      }
    }
    return wouldCapture.size === 1 && wouldCapture.has(keyOf(placedPos[0], placedPos[1]));
  }

  _isKoStillValid() {
    if (!this.koPoint || this.koColor === null) return false;
    const [kr, kc] = this.koPoint;
    const kk = keyOf(kr, kc);
    if (!inBounds(kr, kc) || this.grid[kr][kc] !== EMPTY || this.voidSparks.has(kk)) return false;
    const placer = this.koColor === WHITE ? BLACK : WHITE;
    const koNeighbors = neighbors(kr, kc);
    for (const [nr, nc] of koNeighbors) {
      const cell = this.grid[nr][nc];
      const ok = cell === placer || cell === CRACKED || (this.koColor === BLACK && this.voidSparks.has(keyOf(nr, nc)));
      if (!ok) return false;
    }
    for (const [nr, nc] of koNeighbors) {
      if (this.grid[nr][nc] !== placer) continue;
      const grp = this.groupAt(nr, nc);
      const curMeta = this.getMeta(nr, nc);
      if (
        grp && grp.stones.size === 1 && grp.liberties.size === 1 &&
        grp.liberties.has(kk) &&
        !(placer === WHITE && (curMeta.anchorTurns > 0 || curMeta.bomb)) &&
        this._isSimpleKoRecapture(this.koPoint, [nr, nc], this.koColor)
      ) {
        return true;
      }
    }
    return false;
  }

  clearVoidSparks(sparks = null) {
    if (this.voidSparks.size === 0) return false;
    const before = this.voidSparks.size;
    if (sparks === null) {
      this.voidSparks.clear();
    } else {
      for (const s of sparks) this.voidSparks.delete(s);
    }
    const removedAny = this.voidSparks.size < before;
    if (removedAny && this.koPoint && this.koColor !== null && !this._isKoStillValid()) {
      this.clearKo();
    }
    return removedAny;
  }

  tickStatuses(clearKoFor = BLACK) {
    const hadSparks = this.clearVoidSparks();
    let anchorExpired = false;
    let metaChanged = false;
    for (const m of this.meta.values()) {
      if (m.anchorTurns > 0) {
        m.anchorTurns--;
        metaChanged = true;
        if (m.anchorTurns === 0) anchorExpired = true;
      }
      if (m.stunnedTurns > 0) {
        m.stunnedTurns--;
        metaChanged = true;
      }
    }
    if (metaChanged) this.version++;
    const swept = this.sweepZeroLibertyGroups();
    if (swept.black.length || swept.white.length || swept.bombBlasted.length) {
      this.clearKo();
    } else {
      this.clearKo(clearKoFor);
      if ((hadSparks || anchorExpired) && this.koPoint && this.koColor !== null && !this._isKoStillValid()) {
        this.clearKo();
      }
    }
    return swept;
  }

  canPlace(r, c, color, { allowKo = false, allowSuicide = false } = {}) {
    if (!inBounds(r, c)) return { ok: false, reason: 'out_of_bounds' };
    const k = keyOf(r, c);
    if (this.grid[r][c] !== EMPTY || (color === BLACK && this.voidSparks.has(k))) {
      return { ok: false, reason: 'occupied' };
    }
    if (!allowKo && this.koPoint && this.koPoint[0] === r && this.koPoint[1] === c && this.koColor === color) {
      return { ok: false, reason: 'ko' };
    }
    if (allowSuicide) return { ok: true, reason: 'ok' };
    for (const [nr, nc] of neighbors(r, c)) {
      if (this.grid[nr][nc] === EMPTY && (color === WHITE || !this.voidSparks.has(keyOf(nr, nc)))) {
        return { ok: true, reason: 'ok' };
      }
    }
    const test = this.clone();
    test.setStone(r, c, color);
    const enemy = color === WHITE ? BLACK : WHITE;
    for (const g of test.getGroups(enemy)) {
      if (g.liberties.size === 0 && !test.isAnchoredGroup(g)) {
        for (const sk of g.stones) {
          const [sr, sc] = parseKey(sk);
          test.removeStone(sr, sc);
        }
      }
    }
    const own = test.groupAt(r, c);
    if (own && own.liberties.size === 0) return { ok: false, reason: 'suicide' };
    return { ok: true, reason: 'ok' };
  }

  placeStone(r, c, color, meta = null, { allowKo = false, allowSuicide = false } = {}) {
    const check = this.canPlace(r, c, color, { allowKo, allowSuicide });
    if (!check.ok) {
      return {
        ok: false, reason: check.reason, captured: [], capturedGroups: 0,
        bombBlasted: [], selfRemoved: [], koTriggered: false, wasKoRetake: false,
      };
    }

    const wasKoRetake = Boolean(this.koPoint && this.koPoint[0] === r && this.koPoint[1] === c && this.koColor === color);
    this.setStone(r, c, color, meta);
    const enemy = color === WHITE ? BLACK : WHITE;

    const captured = [];
    let capturedGroups = 0;
    for (const g of this.getGroups(enemy)) {
      if (g.liberties.size === 0 && !this.isAnchoredGroup(g)) {
        capturedGroups++;
        const sorted = [...g.stones].map(parseKey).sort(cmpPos);
        for (const [sr, sc] of sorted) {
          const m = this.removeStone(sr, sc) || createStoneMeta();
          captured.push({ r: sr, c: sc, meta: m });
        }
      }
    }

    const bombBlasted = [];
    const selfRemoved = [];
    const own = this.groupAt(r, c);
    const placedMeta = this.getMeta(r, c);
    if (own && own.liberties.size === 0) {
      if (color === WHITE && placedMeta.bomb) {
        bombBlasted.push(...this.detonateBomb(r, c));
      } else if (!this.isAnchoredGroup(own)) {
        const bombsToDetonate = [];
        const sorted = [...own.stones].map(parseKey).sort(cmpPos);
        for (const [sr, sc] of sorted) {
          const m = this.removeStone(sr, sc) || createStoneMeta();
          selfRemoved.push({ r: sr, c: sc, meta: m });
          if (color === WHITE && m.bomb) bombsToDetonate.push([sr, sc]);
        }
        for (const [br, bc] of bombsToDetonate) {
          bombBlasted.push(...this.detonateBomb(br, bc, true));
        }
      }
    }

    if (color === BLACK) {
      for (const cap of captured) {
        if (cap.meta.bomb) {
          bombBlasted.push(...this.detonateBomb(cap.r, cap.c, true));
        }
      }
    }

    if (bombBlasted.length || selfRemoved.length) {
      const swept = this.sweepZeroLibertyGroups();
      for (const b of swept.black) bombBlasted.push([b.r, b.c]);
      for (const w of swept.white) selfRemoved.push(w);
      bombBlasted.push(...swept.bombBlasted);
    }

    let newKo = null;
    let newKoColor = null;
    if (
      captured.length === 1 && bombBlasted.length === 0 && selfRemoved.length === 0 &&
      !captured.some(cap => cap.meta.bomb)
    ) {
      const ownAfter = this.groupAt(r, c);
      const curMeta = this.getMeta(r, c);
      if (
        ownAfter && ownAfter.stones.size === 1 && ownAfter.liberties.size === 1 &&
        !(color === WHITE && (curMeta.anchorTurns > 0 || curMeta.bomb))
      ) {
        const capPos = [captured[0].r, captured[0].c];
        if (ownAfter.liberties.has(keyOf(capPos[0], capPos[1])) && this._isSimpleKoRecapture(capPos, [r, c], enemy)) {
          newKo = capPos;
          newKoColor = enemy;
        }
      }
    }
    this.koPoint = newKo;
    this.koColor = newKoColor;
    this.version++;

    return {
      ok: true,
      reason: 'ok',
      captured,
      capturedGroups,
      bombBlasted,
      selfRemoved,
      koTriggered: newKo !== null,
      wasKoRetake,
    };
  }

  getTigersMouthJaws() {
    const jaws = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.grid[r][c] !== EMPTY) continue;
        const wNeigh = neighbors(r, c).filter(([nr, nc]) => this.grid[nr][nc] === WHITE);
        if (wNeigh.length === 3) jaws.push({ r, c, stones: wNeigh });
      }
    }
    return jaws;
  }

  getBambooJoints() {
    const joints = [];
    for (let r = 0; r < BOARD_SIZE - 1; r++) {
      for (let c = 0; c < BOARD_SIZE - 2; c++) {
        if (
          this.grid[r][c] === WHITE && this.grid[r][c + 2] === WHITE &&
          this.grid[r + 1][c] === WHITE && this.grid[r + 1][c + 2] === WHITE &&
          this.grid[r][c + 1] === EMPTY && this.grid[r + 1][c + 1] === EMPTY
        ) {
          joints.push(`H:${r},${c}`);
        }
      }
    }
    for (let r = 0; r < BOARD_SIZE - 2; r++) {
      for (let c = 0; c < BOARD_SIZE - 1; c++) {
        if (
          this.grid[r][c] === WHITE && this.grid[r + 2][c] === WHITE &&
          this.grid[r][c + 1] === WHITE && this.grid[r + 2][c + 1] === WHITE &&
          this.grid[r + 1][c] === EMPTY && this.grid[r + 1][c + 1] === EMPTY
        ) {
          joints.push(`V:${r},${c}`);
        }
      }
    }
    return joints;
  }
}

export function planEnemyIntents(board, turnNum, bossId = null) {
  const intents = [];
  const reserved = new Set();
  const whiteGroups = board.getGroups(WHITE);
  const whiteAtariLibs = new Map();
  for (const wg of whiteGroups) {
    if (wg.liberties.size === 1) {
      const lib = [...wg.liberties][0];
      whiteAtariLibs.set(lib, Math.max(whiteAtariLibs.get(lib) || 0, wg.stones.size));
    }
  }

  const blackGroups = board.getGroups(BLACK).sort((a, b) => {
    const ma = [...a.stones].map(parseKey).sort(cmpPos)[0];
    const mb = [...b.stones].map(parseKey).sort(cmpPos)[0];
    return cmpPos(ma, mb);
  });

  for (const g of blackGroups) {
    const gStonesArr = [...g.stones].map(parseKey).sort(cmpPos);
    if (gStonesArr.some(([sr, sc]) => board.getMeta(sr, sc).stunnedTurns > 0)) continue;
    if (bossId === 'mossy_serpent' && g.archetype === 'boss_guard' && !g.hasCrown) continue;
    if (g.archetype === 'golem' && turnNum % 2 === 0 && g.liberties.size > 1) continue;

    const legalLibs = [...g.liberties]
      .map(parseKey)
      .sort(cmpPos)
      .filter(([r, c]) => !reserved.has(keyOf(r, c)) && board.canPlace(r, c, BLACK).ok);

    // Priority 1 candidates: ANY White group in Atari that borders Black group `g`
    // (even if the killing liberty sits on the far/outer edge of White, like A6!)
    const capCandsMap = new Map();
    for (const [r, c] of legalLibs) {
      const k = keyOf(r, c);
      if (whiteAtariLibs.has(k)) capCandsMap.set(k, [r, c]);
    }
    for (const wg of whiteGroups) {
      if (wg.liberties.size !== 1) continue;
      const libKey = [...wg.liberties][0];
      if (capCandsMap.has(libKey) || reserved.has(libKey)) continue;
      const touchesG = [...wg.stones].some(wk => {
        const [wr, wc] = parseKey(wk);
        return neighbors(wr, wc).some(([nr, nc]) => g.stones.has(keyOf(nr, nc)));
      });
      if (!touchesG) continue;
      const [lr, lc] = parseKey(libKey);
      if (board.canPlace(lr, lc, BLACK).ok) {
        capCandsMap.set(libKey, [lr, lc]);
      }
    }
    const capCands = [...capCandsMap.values()];

    if (!legalLibs.length && !capCands.length && g.archetype !== 'ko_phantom') continue;

    let chosen = null;
    let kind = 'spread';

    // Priority 1: Capture any bordering White group in Atari
    if (capCands.length) {
      capCands.sort((a, b) => {
        const da = whiteAtariLibs.get(keyOf(a[0], a[1])) || 0;
        const db = whiteAtariLibs.get(keyOf(b[0], b[1])) || 0;
        if (db !== da) return db - da;
        return cmpPos(a, b);
      });
      chosen = capCands[0];
      kind = 'capture';
    }

    // Priority 2: Escape own Atari
    if (!chosen && g.liberties.size === 1 && legalLibs.length) {
      const p = legalLibs[0];
      const test = board.clone();
      const res = test.placeStone(p[0], p[1], BLACK);
      const ng = test.groupAt(p[0], p[1]);
      if (res.ok && (res.captured.length || (ng && ng.liberties.size >= 2))) {
        chosen = p;
        kind = 'escape';
      }
    }

    // Priority 3: Eye-Weaver or Twin-Eye Sovereign rushes to form a True Eye
    if (!chosen && (g.archetype === 'eye_weaver' || bossId === 'twin_eye_sovereign')) {
      let bestEye = null;
      let bestScore = -1;
      const curEyes = board.trueEyesOfGroup(g).length;
      for (const p of legalLibs) {
        const test = board.clone();
        if (!test.placeStone(p[0], p[1], BLACK).ok) continue;
        const ng = test.groupAt(p[0], p[1]);
        if (!ng) continue;
        const newEyes = test.trueEyesOfGroup(ng).length;
        if (newEyes > curEyes) {
          const sc = newEyes * 100 + ng.liberties.size;
          if (sc > bestScore) { bestScore = sc; bestEye = p; }
        }
      }
      if (bestEye) { chosen = bestEye; kind = 'eye'; }
    }

    // Priority 4: Hunter puts largest White group into Atari
    if (!chosen && g.archetype === 'hunter') {
      let bestH = null, bestSc = 0;
      for (const p of legalLibs) {
        const pk = keyOf(p[0], p[1]);
        let sc = 0;
        for (const wg of whiteGroups) {
          if (wg.liberties.has(pk)) {
            sc += wg.liberties.size === 2 ? 50 * wg.stones.size : 10 * wg.stones.size;
          }
        }
        if (sc > bestSc) { bestSc = sc; bestH = p; }
      }
      if (bestH) { chosen = bestH; kind = 'capture'; }
    }

    // Priority 4b: Ko Phantom actively seeks Ko retakes & Ko-creating moves
    if (!chosen && g.archetype === 'ko_phantom') {
      const koSet = new Set(g.liberties);
      for (const [sr, sc] of gStonesArr) {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.abs(dr) + Math.abs(dc);
            if (dist >= 1 && dist <= 2) {
              const nr = sr + dr, nc = sc + dc;
              if (inBounds(nr, nc) && board.grid[nr][nc] === EMPTY) koSet.add(keyOf(nr, nc));
            }
          }
        }
      }
      let bestKo = null, bestKoSc = 0, bestKoKind = 'capture';
      for (const p of [...koSet].map(parseKey).sort(cmpPos)) {
        if (reserved.has(keyOf(p[0], p[1])) || !board.canPlace(p[0], p[1], BLACK).ok) continue;
        const test = board.clone();
        const res = test.placeStone(p[0], p[1], BLACK, { archetype: 'ko_phantom' });
        if (!res.ok) continue;
        let sc = 0, kk = 'capture';
        if (res.koTriggered) sc += 200;
        else if (res.captured.length) sc += 120 * res.captured.length;
        else {
          for (const [nr, nc] of neighbors(p[0], p[1])) {
            if (test.grid[nr][nc] === WHITE) {
              const wg = test.groupAt(nr, nc);
              if (wg && wg.liberties.size === 1 && wg.stones.size === 1) { sc += 40; kk = 'spread'; }
            }
          }
        }
        if (sc > bestKoSc) { bestKoSc = sc; bestKo = p; bestKoKind = kk; }
      }
      if (bestKo) { chosen = bestKo; kind = bestKoKind; }
    }

    // Priority 5: Default growth (never self-fill own True Eye)
    if (!chosen && legalLibs.length) {
      const nonEyeLibs = legalLibs.filter(([r, c]) => !board.isTrueEye(r, c, g.stones));
      if (nonEyeLibs.length) {
        let bestP = null, bestTuple = null;
        for (const p of nonEyeLibs) {
          const test = board.clone();
          test.placeStone(p[0], p[1], BLACK);
          const ng = test.groupAt(p[0], p[1]);
          const nlibs = ng ? ng.liberties.size : 0;
          const distC = -(Math.abs(p[0] - 4) + Math.abs(p[1] - 4));
          const tup = [nlibs * 4, distC, -p[0] * 10 - p[1]];
          if (!bestTuple || tup[0] > bestTuple[0] || (tup[0] === bestTuple[0] && (tup[1] > bestTuple[1] || (tup[1] === bestTuple[1] && tup[2] > bestTuple[2])))) {
            bestTuple = tup;
            bestP = p;
          }
        }
        chosen = bestP;
        kind = 'spread';
      }
    }

    if (chosen) {
      reserved.add(keyOf(chosen[0], chosen[1]));
      const src = gStonesArr.reduce((best, s) => {
        const d1 = Math.abs(s[0] - chosen[0]) + Math.abs(s[1] - chosen[1]);
        const d2 = Math.abs(best[0] - chosen[0]) + Math.abs(best[1] - chosen[1]);
        return d1 < d2 ? s : best;
      }, gStonesArr[0]);
      intents.push({
        groupId: g.groupId,
        row: chosen[0],
        col: chosen[1],
        kind,
        sourceStone: src,
        sourceStones: gStonesArr,
        archetype: g.archetype,
        denied: false,
      });

      // Secondary special intents
      if (g.archetype === 'splitter' && turnNum % 2 === 0) {
        const jumps = [];
        for (const [sr, sc] of gStonesArr) {
          for (const [dr, dc] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
            const jr = sr + dr, jc = sc + dc;
            if (inBounds(jr, jc) && !reserved.has(keyOf(jr, jc)) && !board.isTrueEye(jr, jc, g.stones) && board.canPlace(jr, jc, BLACK).ok) {
              jumps.push({ p: [jr, jc], src: [sr, sc] });
            }
          }
        }
        if (jumps.length) {
          jumps.sort((a, b) => (Math.abs(a.p[0] - 4) + Math.abs(a.p[1] - 4)) - (Math.abs(b.p[0] - 4) + Math.abs(b.p[1] - 4)));
          const jp = jumps[0];
          reserved.add(keyOf(jp.p[0], jp.p[1]));
          intents.push({
            groupId: g.groupId, row: jp.p[0], col: jp.p[1], kind: 'split',
            sourceStone: jp.src, sourceStones: gStonesArr, archetype: g.archetype, denied: false,
          });
        }
      }

      if (g.hasCrown && bossId === 'mossy_serpent' && legalLibs.length >= 2) {
        const nearEyes = new Set();
        const sim = board.clone();
        if (sim.placeStone(chosen[0], chosen[1], BLACK).ok) {
          const ng = sim.groupAt(chosen[0], chosen[1]);
          if (ng) for (const ep of sim.trueEyesOfGroup(ng)) nearEyes.add(keyOf(ep[0], ep[1]));
        }
        const alt = legalLibs.filter(p => !(p[0] === chosen[0] && p[1] === chosen[1]) && !reserved.has(keyOf(p[0], p[1])) && !board.isTrueEye(p[0], p[1], g.stones) && !nearEyes.has(keyOf(p[0], p[1])));
        if (alt.length) {
          alt.sort((a, b) => (Math.abs(b[0] - chosen[0]) + Math.abs(b[1] - chosen[1])) - (Math.abs(a[0] - chosen[0]) + Math.abs(a[1] - chosen[1])));
          const tail = alt[0];
          reserved.add(keyOf(tail[0], tail[1]));
          intents.push({
            groupId: g.groupId, row: tail[0], col: tail[1], kind: 'guard',
            sourceStone: gStonesArr[gStonesArr.length - 1], sourceStones: gStonesArr, archetype: g.archetype, denied: false,
          });
        }
      } else if (g.hasCrown && bossId === 'crystal_weaver' && turnNum % 2 === 0) {
        const keimaDirs = [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]];
        for (let kCount = 0; kCount < 2; kCount++) {
          const keima = [];
          for (const [sr, sc] of gStonesArr) {
            for (const [dr, dc] of keimaDirs) {
              const kr = sr + dr, kc = sc + dc;
              if (inBounds(kr, kc) && !reserved.has(keyOf(kr, kc)) && !board.isTrueEye(kr, kc, g.stones) && board.canPlace(kr, kc, BLACK).ok) {
                keima.push({ p: [kr, kc], src: [sr, sc] });
              }
            }
          }
          if (!keima.length) break;
          keima.sort((a, b) => {
            const da = Math.abs(a.p[0] - 4) + Math.abs(a.p[1] - 4);
            const db = Math.abs(b.p[0] - 4) + Math.abs(b.p[1] - 4);
            return da !== db ? da - db : cmpPos(a.p, b.p);
          });
          const kp = keima[0];
          reserved.add(keyOf(kp.p[0], kp.p[1]));
          intents.push({
            groupId: g.groupId, row: kp.p[0], col: kp.p[1], kind: 'split',
            sourceStone: kp.src, sourceStones: gStonesArr, archetype: g.archetype, denied: false,
          });
        }
      } else if (g.hasCrown && bossId === 'twin_eye_sovereign' && legalLibs.length >= 2) {
        const nearEyes = new Set();
        const sim = board.clone();
        if (sim.placeStone(chosen[0], chosen[1], BLACK).ok) {
          const ng = sim.groupAt(chosen[0], chosen[1]);
          if (ng) for (const ep of sim.trueEyesOfGroup(ng)) nearEyes.add(keyOf(ep[0], ep[1]));
        }
        const alt = legalLibs.filter(p => !(p[0] === chosen[0] && p[1] === chosen[1]) && !reserved.has(keyOf(p[0], p[1])) && !board.isTrueEye(p[0], p[1], g.stones) && !nearEyes.has(keyOf(p[0], p[1])));
        if (alt.length) {
          alt.sort((a, b) => {
            const da = Math.abs(a[0] - 4) + Math.abs(a[1] - 4);
            const db = Math.abs(b[0] - 4) + Math.abs(b[1] - 4);
            return da !== db ? da - db : cmpPos(a, b);
          });
          const gp = alt[0];
          reserved.add(keyOf(gp[0], gp[1]));
          intents.push({
            groupId: g.groupId, row: gp[0], col: gp[1], kind: 'guard',
            sourceStone: gStonesArr[0], sourceStones: gStonesArr, archetype: g.archetype, denied: false,
          });
        }
      }
    }
  }

  intents.sort((a, b) => a.row !== b.row ? a.row - b.row : (a.col !== b.col ? a.col - b.col : a.groupId - b.groupId));
  return intents;
}

export function denyGroupIntents(intents, groupStonesSet) {
  const denied = [];
  if (!groupStonesSet || groupStonesSet.size === 0) return denied;
  for (const it of intents) {
    if (it.denied) continue;
    const sources = it.sourceStones?.length ? it.sourceStones : [it.sourceStone];
    if (sources.some(([r, c]) => groupStonesSet.has(keyOf(r, c)))) {
      it.denied = true;
      denied.push(it);
    }
  }
  return denied;
}

export function applySenteDenial(intents, r, c) {
  const deniedIntents = [];
  const matched = intents.filter(it => !it.denied && it.row === r && it.col === c);
  for (const it of matched) {
    it.denied = true;
    deniedIntents.push(it);
    if (it.kind !== 'guard') {
      for (const other of intents) {
        if (!other.denied && other.groupId === it.groupId && other.kind !== 'guard') {
          other.denied = true;
          deniedIntents.push(other);
        }
      }
    }
  }
  return { denied: deniedIntents.length > 0, deniedIntents, deniedCount: deniedIntents.length };
}

export function findFallbackLiberty(board, grp) {
  const legalLibs = [...grp.liberties]
    .map(parseKey)
    .sort(cmpPos)
    .filter(([r, c]) => board.canPlace(r, c, BLACK).ok && !board.isTrueEye(r, c, grp.stones));
  if (!legalLibs.length) return null;
  const curEyes = board.trueEyesOfGroup(grp).length;
  let bestP = null;
  let bestScore = null;
  for (const p of legalLibs) {
    const test = board.clone();
    const res = test.placeStone(p[0], p[1], BLACK);
    if (!res.ok) continue;
    // Blocking a red rune still protects against instant capture or a brand-new True Eye on the fallback
    if (res.captured.length > 0) continue;
    const ng = test.groupAt(p[0], p[1]);
    if (ng && test.trueEyesOfGroup(ng).length > curEyes) continue;
    const nlibs = ng ? ng.liberties.size : 0;
    const distC = -(Math.abs(p[0] - 4) + Math.abs(p[1] - 4));
    const tup = [nlibs * 4, distC, -p[0] * 10 - p[1]];
    if (!bestScore || tup[0] > bestScore[0] || (tup[0] === bestScore[0] && (tup[1] > bestScore[1] || (tup[1] === bestScore[1] && tup[2] > bestScore[2])))) {
      bestScore = tup;
      bestP = p;
    }
  }
  return bestP;
}

export function resolveEnemyIntents(board, intents, {
  martyrActive = false,
  snapbackMirrorAvailable = false,
  senteStunnedGroupId = null,
  prevSenteStunnedStones = null,
} = {}) {
  board.clearKo(WHITE);
  const executed = [];
  const skipped = [];
  const snapbackRecaptures = [];
  let whiteCapturedDamage = 0;
  let mirrorAvailable = snapbackMirrorAvailable;
  let mirrorConsumed = false;
  let adaptedCount = 0;
  let stunlockAdaptedCount = 0;
  const adaptedGroups = new Set();
  const nextSenteStunnedStones = new Set();

  const ordered = [...intents].sort((a, b) => a.row !== b.row ? a.row - b.row : (a.col !== b.col ? a.col - b.col : a.groupId - b.groupId));
  for (const it of ordered) {
    const sources = it.sourceStones?.length ? it.sourceStones : [it.sourceStone];
    const liveStones = sources.filter(([sr, sc]) => inBounds(sr, sc) && board.grid[sr][sc] === BLACK);

    // Anti-Lockdown + No Back-to-Back Stunlock (1-Turn Tenuki Adaptation):
    // 1. Only the FIRST eligible Sente-denied group each turn can be fully stunned.
    // 2. A group that was already Sente-stunned on the PREVIOUS turn cannot be Sente-stunned
    //    again back-to-back: blocking its red rune still stops the deadly/eye move & triggers
    //    Sente bonuses, but Black plays Tenuki onto its next best safe liberty!
    // 3. Groups explicitly frozen by cards/bowls (stunnedTurns > 0) always stay frozen!
    let targetRow = it.row;
    let targetCol = it.col;
    let isAdapted = false;
    let unstunnedGroup = null;

    if (it.denied) {
      if (!liveStones.length) {
        skipped.push({ intent: it, reason: 'group_captured' });
        continue;
      }
      for (const [sr, sc] of liveStones) {
        const grp = board.groupAt(sr, sc);
        if (grp && ![...grp.stones].some(sk => board.meta.get(sk)?.stunnedTurns > 0)) {
          unstunnedGroup = grp;
          break;
        }
      }
      if (!unstunnedGroup) {
        // Card/bowl freeze (Time Freeze, Warikomi, Tiger's Bite, Fog-Glass) always reports 'stunned'
        skipped.push({ intent: it, reason: 'stunned' });
        continue;
      }

      const wasStunnedPrevTurn = Boolean(
        prevSenteStunnedStones &&
        prevSenteStunnedStones.size > 0 &&
        [...unstunnedGroup.stones].some(sk => prevSenteStunnedStones.has(sk))
      );
      const canAdapt = (
        (wasStunnedPrevTurn || (senteStunnedGroupId !== null && it.groupId !== senteStunnedGroupId)) &&
        it.kind !== 'split' &&
        it.kind !== 'guard' &&
        !adaptedGroups.has(it.groupId)
      );
      if (canAdapt) {
        const fb = findFallbackLiberty(board, unstunnedGroup);
        if (fb) {
          targetRow = fb[0];
          targetCol = fb[1];
          isAdapted = true;
          adaptedGroups.add(it.groupId);
          if (wasStunnedPrevTurn) stunlockAdaptedCount++;
        }
      }
      if (!isAdapted) {
        // Only record as Sente-stunned if it was genuinely Sente-denied (not already adapted on another intent)
        if (!wasStunnedPrevTurn && it.kind !== 'split' && it.kind !== 'guard') {
          for (const sk of unstunnedGroup.stones) nextSenteStunnedStones.add(sk);
        }
        skipped.push({ intent: it, reason: 'denied' });
        continue;
      }
    } else {
      if (!liveStones.length) { skipped.push({ intent: it, reason: 'group_captured' }); continue; }
      for (const [sr, sc] of liveStones) {
        const grp = board.groupAt(sr, sc);
        if (grp && ![...grp.stones].some(sk => board.meta.get(sk)?.stunnedTurns > 0)) {
          unstunnedGroup = grp;
          break;
        }
      }
      if (!unstunnedGroup) { skipped.push({ intent: it, reason: 'stunned' }); continue; }
    }

    let arch = it.archetype !== 'crawler' ? it.archetype : unstunnedGroup.archetype;
    if (arch === 'crown_core') arch = 'boss_guard';
    const res = board.placeStone(targetRow, targetCol, BLACK, { archetype: arch });
    if (!res.ok) { skipped.push({ intent: it, reason: res.reason }); continue; }

    const resolvedIntent = isAdapted ? { ...it, row: targetRow, col: targetCol, kind: 'spread', adapted: true } : it;
    if (isAdapted) adaptedCount++;
    executed.push({ intent: resolvedIntent, res });
    for (const cap of res.captured) {
      if (cap.meta.snapback && board.canPlace(cap.r, cap.c, WHITE, { allowKo: true }).ok) {
        const sres = board.placeStone(cap.r, cap.c, WHITE, null, { allowKo: true });
        snapbackRecaptures.push({ r: cap.r, c: cap.c, res: sres });
      }
      if (cap.meta.decoy || cap.meta.bomb || martyrActive) continue;
      if (mirrorAvailable) {
        mirrorAvailable = false;
        mirrorConsumed = true;
        continue;
      }
      whiteCapturedDamage++;
    }
  }
  board.clearKo(BLACK);
  return {
    executed,
    skipped,
    whiteCapturedDamage,
    snapbackRecaptures,
    snapbackMirrorConsumed: mirrorConsumed,
    adaptedCount,
    stunlockAdaptedCount,
    nextSenteStunnedStones,
  };
}

export function evaluateTwoEyeEruptions(board, isBoss = false) {
  const eruptingGroups = board.getGroups(BLACK).filter(bg => board.isLivingTwoEye(bg));
  const dmgPerGroup = isBoss ? 3 : 2;
  return {
    eruptingGroups,
    eruptionCount: eruptingGroups.length,
    damage: eruptingGroups.length * dmgPerGroup,
  };
}

/**
 * Go-Legal, Delta-Safe Boss Phase 2 Enrage (runs inside startTurn() after tickStatuses()
 * and before planEnemyIntents(), 1:1 mirrored in sim/engine.py).
 * Enforces coordinate-set Delta-Safe Fairness Guard (Anchor-Stone safe, zero new White Atari,
 * zero 0-liberty Black groups, and postEyeKeys ⊆ preEyeKeys).
 */
export function applyBossPhase2Enrage(board, bossId) {
  if (!bossId) return { triggered: false };
  const crown = board.getGroups(BLACK).find(g => g.hasCrown);
  if (!crown) return { triggered: false };
  if ([...crown.stones].some(sk => (board.meta.get(sk)?.stunnedTurns || 0) > 0)) {
    return { triggered: false };
  }

  const preWhiteZeroStones = new Set();
  const preWhiteAtariStones = new Set();
  for (const wg of board.getGroups(WHITE)) {
    if (wg.liberties.size === 0) {
      for (const sk of wg.stones) preWhiteZeroStones.add(sk);
    } else if (wg.liberties.size === 1) {
      for (const sk of wg.stones) preWhiteAtariStones.add(sk);
    }
  }
  const preEyeKeys = new Set();
  const preLivingStones = new Set();
  for (const bg of board.getGroups(BLACK)) {
    const eyes = board.trueEyesOfGroup(bg);
    for (const [er, ec] of eyes) preEyeKeys.add(keyOf(er, ec));
    if (eyes.length >= 2) {
      for (const sk of bg.stones) preLivingStones.add(sk);
    }
  }

  const cmpKey = (a, b) => {
    for (let i = 0; i < a.key.length; i++) if (a.key[i] !== b.key[i]) return a.key[i] - b.key[i];
    return 0;
  };

  const passesFairnessGuard = (sim) => {
    for (const wg of sim.getGroups(WHITE)) {
      if (wg.liberties.size === 0) {
        if (![...wg.stones].every(sk => preWhiteZeroStones.has(sk))) return false;
      } else if (wg.liberties.size === 1) {
        if (![...wg.stones].every(sk => preWhiteAtariStones.has(sk))) return false;
      }
    }
    for (const bg of sim.getGroups(BLACK)) {
      if (bg.liberties.size === 0) return false;
      const eyes = sim.trueEyesOfGroup(bg);
      for (const [er, ec] of eyes) {
        if (!preEyeKeys.has(keyOf(er, ec))) return false;
      }
      if (eyes.length >= 2 && ![...bg.stones].some(sk => preLivingStones.has(sk))) {
        return false;
      }
    }
    return true;
  };

  if (bossId === 'mossy_serpent') {
    // Spawn 1 'hunter' on 1-space jump / keima from Crown, NOT orthogonally adjacent to any existing Black stone,
    // sharing >= 1 liberty with Crown, and having >= 2 liberties post-placement.
    const jumpDirs = [
      [-2, 0], [2, 0], [0, -2], [0, 2],
      [-2, -1], [-2, 1], [2, -1], [2, 1],
      [-1, -2], [1, -2], [-1, 2], [1, 2],
    ];
    const seen = new Set();
    const candidates = [];
    for (const sk of crown.stones) {
      const [sr, sc] = parseKey(sk);
      for (const [dr, dc] of jumpDirs) {
        const nr = sr + dr;
        const nc = sc + dc;
        if (!inBounds(nr, nc)) continue;
        const nk = keyOf(nr, nc);
        if (seen.has(nk)) continue;
        seen.add(nk);
        if (board.grid[nr][nc] !== EMPTY || board.voidSparks.has(nk)) continue;
        if (neighbors(nr, nc).some(([ar, ac]) => board.grid[ar][ac] === BLACK)) continue;
        const sharedLibs = neighbors(nr, nc).filter(([ar, ac]) => crown.liberties.has(keyOf(ar, ac))).length;
        if (sharedLibs < 1) continue;
        if (!board.canPlace(nr, nc, BLACK).ok) continue;
        const sim = board.clone();
        const res = sim.placeStone(nr, nc, BLACK, { archetype: 'hunter' });
        if (!res.ok || res.captured.length > 0) continue;
        const ng = sim.groupAt(nr, nc);
        if (!ng || ng.liberties.size < 2) continue;
        if (!passesFairnessGuard(sim)) continue;
        const distC = Math.abs(nr - 4) + Math.abs(nc - 4);
        candidates.push({ r: nr, c: nc, key: [-sharedLibs, -ng.liberties.size, distC, nr, nc] });
      }
    }
    if (!candidates.length) return { triggered: false };
    candidates.sort(cmpKey);
    const pick = candidates[0];
    board.placeStone(pick.r, pick.c, BLACK, { archetype: 'hunter' });
    return {
      triggered: true,
      kind: 'spawn',
      r: pick.r,
      c: pick.c,
      title: "PHASE 2 · SERPENT'S COILING AMBUSH!",
    };
  }

  if (bossId === 'crystal_weaver') {
    // Crack 1 empty cell adjacent to a White surrounding stone, NOT adjacent to Crown, NOT a Void Spark.
    const candidates = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (board.grid[r][c] !== EMPTY) continue;
        const k = keyOf(r, c);
        if (board.voidSparks.has(k)) continue;
        if (crown.liberties.has(k)) continue;
        const adjW = neighbors(r, c).filter(([ar, ac]) => board.grid[ar][ac] === WHITE).length;
        if (adjW < 1) continue;
        const sim = board.clone();
        sim.setCracked(r, c);
        if (!passesFairnessGuard(sim)) continue;
        const distC = Math.abs(r - 4) + Math.abs(c - 4);
        candidates.push({ r, c, key: [-adjW, distC, r, c] });
      }
    }
    if (!candidates.length) return { triggered: false };
    candidates.sort(cmpKey);
    const pick = candidates[0];
    board.setCracked(pick.r, pick.c);
    return {
      triggered: true,
      kind: 'crack',
      r: pick.r,
      c: pick.c,
      title: 'PHASE 2 · PRISM SHATTER!',
    };
  }

  if (bossId === 'twin_eye_sovereign') {
    // Place 1 'eye_weaver' on an outer liberty of Crown (!isTrueEye) expanding eye-making shape.
    const candidates = [];
    for (const lk of [...crown.liberties].sort()) {
      const [r, c] = parseKey(lk);
      if (board.isTrueEye(r, c, crown.stones)) continue;
      if (!board.canPlace(r, c, BLACK).ok) continue;
      const sim = board.clone();
      const res = sim.placeStone(r, c, BLACK, { archetype: 'eye_weaver' });
      if (!res.ok || res.captured.length > 0) continue;
      const ng = sim.groupAt(r, c);
      if (!ng || ng.liberties.size < 2) continue;
      if (!passesFairnessGuard(sim)) continue;
      const distC = Math.abs(r - 4) + Math.abs(c - 4);
      candidates.push({ r, c, key: [-ng.liberties.size, distC, r, c] });
    }
    if (!candidates.length) return { triggered: false };
    candidates.sort(cmpKey);
    const pick = candidates[0];
    board.placeStone(pick.r, pick.c, BLACK, { archetype: 'eye_weaver' });
    return {
      triggered: true,
      kind: 'spawn',
      r: pick.r,
      c: pick.c,
      title: "PHASE 2 · SOVEREIGN'S DECREE!",
    };
  }

  return { triggered: false };
}
