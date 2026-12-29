/**
 * Stone Breaker — Zero-GC Pooled VFX & Animation System.
 * Pre-allocated object pools with true swap-remove (zero per-frame allocations),
 * 180ms spring stone-drop settle animations (shared by WebGPU & Canvas2D),
 * 45ms/65ms hit-stop, spring-damped camera shake, multi-branch Chain Lightning,
 * board-coord Bomb scorch decals, golden Sente Denial mandalas, screen flashes & toasts.
 */

const MAX_PARTICLES = 320;
const MAX_RINGS = 48;
const MAX_ARCS = 32;
const MAX_SCORCHES = 16;
const MAX_DROPS = 24;

function swapRemove(pool, i, count) {
  const last = count - 1;
  if (i !== last) {
    const dead = pool[i];
    pool[i] = pool[last];
    pool[last] = dead;
  }
  return last;
}

export class ParticleSystem {
  constructor() {
    this.particlePool = Array.from({ length: MAX_PARTICLES }, () => ({
      x: 0, y: 0, vx: 0, vy: 0, size: 3, rot: 0, vrot: 0,
      life: 0, dur: 400, color: '#fff', gravity: 0, shape: 0,
    }));
    this.particleCount = 0;

    this.ringPool = Array.from({ length: MAX_RINGS }, () => ({
      x: 0, y: 0, r: 8, maxR: 48, life: 0, dur: 320,
      color: '#fff', width: 2, dashed: false,
    }));
    this.ringCount = 0;

    this.arcPool = Array.from({ length: MAX_ARCS }, () => ({
      x1: 0, y1: 0, x2: 0, y2: 0, life: 0, dur: 440, seed: 0,
    }));
    this.arcCount = 0;

    // Bomb scorch decals stored in board (r, c) coordinates so orientation flips stay exact
    this.scorchPool = Array.from({ length: MAX_SCORCHES }, () => ({
      r: 0, c: 0, life: 0, dur: 1800,
    }));
    this.scorchCount = 0;

    // 180ms stone-drop spring settle animations keyed by board (r, c)
    this.dropPool = Array.from({ length: MAX_DROPS }, () => ({
      r: -1, c: -1, life: 0, dur: 180, isWhite: true,
    }));
    this.dropCount = 0;
    this._dropResult = { scale: 1, dy: 0 };

    this.toasts = [];
    this.screenFlash = { color: '#6cf0ff', alpha: 0, decay: 3.5 };
    this.hitStopMs = 0;
    this.shakeMs = 0;
    this.shakeMag = 0;
    this.shakeOffset = [0, 0];
  }

  // Backward-compatible getters for verification & tooling
  get particles() { return this.particlePool.slice(0, this.particleCount); }
  get rings() { return this.ringPool.slice(0, this.ringCount); }
  get arcs() { return this.arcPool.slice(0, this.arcCount); }
  get scorches() { return this.scorchPool.slice(0, this.scorchCount); }

  _spawnParticle(x, y, vx, vy, size, rot, vrot, dur, color, gravity, shape = 0) {
    const idx = this.particleCount < MAX_PARTICLES ? this.particleCount++ : 0;
    const p = this.particlePool[idx];
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.size = size;
    p.rot = rot; p.vrot = vrot; p.life = 0; p.dur = dur;
    p.color = color; p.gravity = gravity; p.shape = shape;
  }

  _spawnRing(x, y, r, maxR, life, dur, color, width, dashed = false) {
    const idx = this.ringCount < MAX_RINGS ? this.ringCount++ : 0;
    const rg = this.ringPool[idx];
    rg.x = x; rg.y = y; rg.r = r; rg.maxR = maxR;
    rg.life = life; rg.dur = dur; rg.color = color; rg.width = width; rg.dashed = dashed;
  }

  _spawnArc(x1, y1, x2, y2, life, dur, seed) {
    const idx = this.arcCount < MAX_ARCS ? this.arcCount++ : 0;
    const a = this.arcPool[idx];
    a.x1 = x1; a.y1 = y1; a.x2 = x2; a.y2 = y2;
    a.life = life; a.dur = dur; a.seed = seed;
  }

  _spawnScorch(r, c) {
    for (let i = 0; i < this.scorchCount; i++) {
      if (this.scorchPool[i].r === r && this.scorchPool[i].c === c) {
        this.scorchPool[i].life = 0;
        return;
      }
    }
    const idx = this.scorchCount < MAX_SCORCHES ? this.scorchCount++ : 0;
    const sc = this.scorchPool[idx];
    sc.r = r; sc.c = c; sc.life = 0; sc.dur = 1900;
  }

  emitStoneDrop(r, c, isWhite = true) {
    for (let i = 0; i < this.dropCount; i++) {
      if (this.dropPool[i].r === r && this.dropPool[i].c === c) {
        this.dropPool[i].life = 0;
        this.dropPool[i].isWhite = isWhite;
        return;
      }
    }
    const idx = this.dropCount < MAX_DROPS ? this.dropCount++ : 0;
    const d = this.dropPool[idx];
    d.r = r; d.c = c; d.life = 0; d.dur = 180; d.isWhite = isWhite;
  }

  /**
   * Returns shared stone-drop spring settle transform (consumed identically by WebGPU & Canvas2D).
   * Reuses an internal result object for zero allocations on the hot render path.
   */
  getStoneDropTransform(r, c) {
    for (let i = 0; i < this.dropCount; i++) {
      const d = this.dropPool[i];
      if (d.r === r && d.c === c) {
        const u = Math.min(1, Math.max(0, d.life / d.dur));
        // Spring ease-out-back settle: 1.34 -> 0.94 -> 1.0, lift -14px -> 0px
        const inv = 1 - u;
        const bounce = Math.sin(u * Math.PI * 1.35) * inv * 0.14;
        this._dropResult.scale = 1 + 0.34 * inv * inv - bounce;
        this._dropResult.dy = -14 * inv * inv;
        return this._dropResult;
      }
    }
    this._dropResult.scale = 1;
    this._dropResult.dy = 0;
    return this._dropResult;
  }

  triggerFlash(color, alpha = 0.22, decay = 3.2) {
    this.screenFlash.color = color;
    this.screenFlash.alpha = Math.max(this.screenFlash.alpha, alpha);
    this.screenFlash.decay = decay;
  }

  _refreshShakeOffset() {
    if (this.shakeMs <= 0 || this.shakeMag <= 0) {
      this.shakeOffset[0] = 0;
      this.shakeOffset[1] = 0;
      return;
    }
    const decay = Math.min(1, this.shakeMs / 240);
    this.shakeOffset[0] = (Math.random() * 2 - 1) * this.shakeMag * decay;
    this.shakeOffset[1] = (Math.random() * 2 - 1) * this.shakeMag * decay;
  }

  _triggerShake(ms, mag) {
    this.shakeMs = Math.max(this.shakeMs, ms);
    this.shakeMag = Math.max(this.shakeMag, mag);
    this._refreshShakeOffset();
  }

  emitStonePlace(x, y, isWhite = true, r = -1, c = -1) {
    if (r >= 0 && c >= 0) this.emitStoneDrop(r, c, isWhite);
    this._spawnRing(
      x, y, 8, 38, 0, 290,
      isWhite ? 'rgba(235, 245, 255, 0.78)' : 'rgba(255, 96, 54, 0.76)',
      2.6, false
    );
    // Subtle stone-dust impact puff
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
      const spd = 28 + Math.random() * 44;
      this._spawnParticle(
        x, y, Math.cos(ang) * spd, Math.sin(ang) * spd,
        2.2 + Math.random() * 2.2, 0, 2, 240 + Math.random() * 120,
        isWhite ? 'rgba(245, 232, 198, 0.65)' : 'rgba(255, 118, 66, 0.65)',
        0, 1
      );
    }
  }

  emitCapture(points, count = 1) {
    this.hitStopMs = Math.max(this.hitStopMs, 45);
    this._triggerShake(count >= 3 ? 230 : 125, count >= 3 ? 7.5 : 3.8);
    if (count >= 2) this.triggerFlash('#6cf0ff', Math.min(0.20, 0.08 + count * 0.03), 3.6);
    for (let pi = 0; pi < points.length; pi++) {
      const [x, y] = points[pi];
      this._spawnRing(x, y, 10, 58, 0, 390, 'rgba(92, 236, 255, 0.94)', 3.6, false);
      this._spawnRing(x, y, 6, 36, 40, 320, 'rgba(255, 224, 128, 0.85)', 2.2, true);
      for (let i = 0; i < 16; i++) {
        const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.38;
        const spd = 75 + Math.random() * 200;
        const col = i % 3 === 0 ? '#6cf0ff' : (i % 3 === 1 ? '#ff7840' : '#262130');
        this._spawnParticle(
          x, y, Math.cos(ang) * spd, Math.sin(ang) * spd - 38,
          3 + Math.random() * 5.2, Math.random() * Math.PI * 2,
          (Math.random() - 0.5) * 12, 420 + Math.random() * 280,
          col, 265, i % 2
        );
      }
    }
    if (points.length) {
      let cx = 0, cy = 0;
      for (let i = 0; i < points.length; i++) { cx += points[i][0]; cy += points[i][1]; }
      cx /= points.length; cy /= points.length;
      this.addToast(cx, cy - 16, `CAPTURE ×${count}!`, '#6cf0ff');
    }
  }

  emitSente(x, y) {
    this.triggerFlash('#ffe27a', 0.14, 3.8);
    this._spawnRing(x, y, 12, 74, 0, 480, 'rgba(255, 220, 96, 0.96)', 4.2, false);
    this._spawnRing(x, y, 10, 52, 0, 420, 'rgba(255, 248, 200, 0.9)', 2.4, true);
    for (let i = 0; i < 18; i++) {
      const ang = (Math.PI * 2 * i) / 18;
      const spd = 95 + Math.random() * 140;
      this._spawnParticle(
        x, y, Math.cos(ang) * spd, Math.sin(ang) * spd,
        2.5 + Math.random() * 3.8, ang, 5, 380 + Math.random() * 180,
        i % 2 === 0 ? '#ffe078' : '#ffffff', 0, 1
      );
    }
    this.addToast(x, y - 24, 'SENTE DENIAL!', '#ffe278');
  }

  emitBomb(x, y, blastPoints = [], boardCoords = []) {
    this.hitStopMs = Math.max(this.hitStopMs, 65);
    this._triggerShake(350, 10.5);
    this.triggerFlash('#ffaa38', 0.28, 3.0);
    this._spawnRing(x, y, 12, 120, 0, 500, 'rgba(255, 174, 52, 0.96)', 6.5, false);
    this._spawnRing(x, y, 8, 78, 0, 360, 'rgba(255, 246, 180, 0.95)', 4.0, false);

    for (let i = 0; i < boardCoords.length; i++) {
      this._spawnScorch(boardCoords[i][0], boardCoords[i][1]);
    }

    const allPts = [[x, y], ...blastPoints];
    for (let bi = 0; bi < allPts.length; bi++) {
      const [bx, by] = allPts[bi];
      for (let i = 0; i < 18; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 85 + Math.random() * 255;
        const col = i % 4 === 0 ? '#fff2aa' : (i % 4 === 1 ? '#ff7c22' : (i % 4 === 2 ? '#ff3c1f' : '#35272d'));
        this._spawnParticle(
          bx, by, Math.cos(ang) * spd, Math.sin(ang) * spd - 45,
          3 + Math.random() * 6.5, Math.random() * 6, (Math.random() - 0.5) * 14,
          460 + Math.random() * 320, col, 200, i % 3 === 0 ? 1 : 0
        );
      }
    }
    this.addToast(x, y - 26, 'BOMB BLAST!', '#ffbe4d');
  }

  emitChainLightning(originPt, targetPts) {
    this.hitStopMs = Math.max(this.hitStopMs, 55);
    this._triggerShake(270, 7.5);
    this.triggerFlash('#5eeeff', 0.24, 3.4);
    let prev = originPt;
    for (let idx = 0; idx < targetPts.length; idx++) {
      const pt = targetPts[idx];
      const delay = idx * 120;
      this._spawnArc(prev[0], prev[1], pt[0], pt[1], -delay, 460, Math.random() * 1000);
      this._spawnRing(pt[0], pt[1], 8, 62, -delay, 400, 'rgba(92, 236, 255, 0.96)', 4.2, false);
      prev = pt;
    }
    if (targetPts.length) {
      this.addToast(originPt[0], originPt[1] - 32, `CHAIN ×${targetPts.length}!`, '#7bf2ff');
    }
  }

  emitTwoEyeEruption(cx, cy, dmg) {
    this._triggerShake(440, 12);
    this.triggerFlash('#ff2a44', 0.32, 2.2);
    this._spawnRing(cx, cy, 20, 280, 0, 680, 'rgba(255, 42, 64, 0.94)', 8.5, false);
    this._spawnRing(cx, cy, 16, 180, 70, 560, 'rgba(255, 130, 88, 0.85)', 5.0, true);
    for (let i = 0; i < 28; i++) {
      const ang = (Math.PI * 2 * i) / 28 + Math.random() * 0.2;
      const spd = 110 + Math.random() * 210;
      this._spawnParticle(
        cx, cy, Math.cos(ang) * spd, Math.sin(ang) * spd,
        3 + Math.random() * 5, 0, 6, 540 + Math.random() * 280,
        i % 2 === 0 ? '#ff3a52' : '#ff9d3b', 45, 1
      );
    }
    if (dmg > 0) {
      this.addToast(cx, cy, `TWO-EYE ERUPTION! −${dmg} ♥`, '#ff5268');
    }
  }

  emitBossPhase2(cx, cy) {
    this._triggerShake(420, 11);
    this.triggerFlash('#ff6a38', 0.28, 2.1);
    this._spawnRing(cx, cy, 18, 240, 0, 620, 'rgba(255, 112, 58, 0.94)', 7.5, false);
    this._spawnRing(cx, cy, 14, 160, 70, 520, 'rgba(255, 206, 98, 0.85)', 4.5, true);
    for (let i = 0; i < 24; i++) {
      const ang = (Math.PI * 2 * i) / 24 + Math.random() * 0.2;
      const spd = 95 + Math.random() * 190;
      this._spawnParticle(
        cx, cy, Math.cos(ang) * spd, Math.sin(ang) * spd,
        3 + Math.random() * 4.5, 0, 6, 500 + Math.random() * 260,
        i % 2 === 0 ? '#ff6a38' : '#ffd068', 40, 1
      );
    }
  }

  addToast(x, y, text, color = '#ffe599', dur = 1150, banner = false) {
    if (banner) {
      // Replace any previous center banner so announcements stay clean & legible
      this.toasts = this.toasts.filter(t => !t.banner);
      this.toasts.push({ x, y, text, color, life: 0, dur, banner: true });
      return;
    }
    const STACK_STEP = 32;
    const NEAR_X = 220;
    const MAX_NEARBY = 4;

    const nearby = this.toasts.filter(t => !t.banner && Math.abs(t.x - x) < NEAR_X);
    while (nearby.length >= MAX_NEARBY) {
      const oldest = nearby.shift();
      const idx = this.toasts.indexOf(oldest);
      if (idx >= 0) this.toasts.splice(idx, 1);
    }

    const sorted = nearby.slice().sort((a, b) => b.y - a.y);
    let ceiling = y;
    for (const t of sorted) {
      if (t.y <= y + STACK_STEP * 0.5 && t.y > ceiling - STACK_STEP) {
        t.y = Math.min(t.y, ceiling - STACK_STEP);
        ceiling = t.y;
      }
    }

    this.toasts.push({ x, y, text, color, life: 0, dur, banner: false });

    const allNear = this.toasts.filter(t => !t.banner && Math.abs(t.x - x) < NEAR_X).sort((a, b) => b.y - a.y);
    for (let i = 1; i < allNear.length; i++) {
      if (allNear[i - 1].y - allNear[i].y < STACK_STEP) {
        allNear[i].y = allNear[i - 1].y - STACK_STEP;
      }
    }
  }

  update(dtMs) {
    if (this.hitStopMs > 0) {
      this.hitStopMs = Math.max(0, this.hitStopMs - dtMs);
      return;
    }
    const dt = dtMs / 1000;

    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - this.screenFlash.decay * dt);
    }

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - dtMs);
      if (this.shakeMs === 0) {
        this.shakeMag = 0;
        this.shakeOffset[0] = 0;
        this.shakeOffset[1] = 0;
      } else {
        this._refreshShakeOffset();
      }
    }

    for (let i = this.particleCount - 1; i >= 0; i--) {
      const p = this.particlePool[i];
      p.life += dtMs;
      if (p.life >= p.dur) {
        this.particleCount = swapRemove(this.particlePool, i, this.particleCount);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }

    for (let i = this.ringCount - 1; i >= 0; i--) {
      const r = this.ringPool[i];
      r.life += dtMs;
      if (r.life >= r.dur) this.ringCount = swapRemove(this.ringPool, i, this.ringCount);
    }

    for (let i = this.arcCount - 1; i >= 0; i--) {
      const a = this.arcPool[i];
      a.life += dtMs;
      if (a.life >= a.dur) this.arcCount = swapRemove(this.arcPool, i, this.arcCount);
    }

    for (let i = this.scorchCount - 1; i >= 0; i--) {
      const s = this.scorchPool[i];
      s.life += dtMs;
      if (s.life >= s.dur) this.scorchCount = swapRemove(this.scorchPool, i, this.scorchCount);
    }

    for (let i = this.dropCount - 1; i >= 0; i--) {
      const d = this.dropPool[i];
      d.life += dtMs;
      if (d.life >= d.dur) this.dropCount = swapRemove(this.dropPool, i, this.dropCount);
    }

    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.life += dtMs;
      if (!t.banner) t.y -= 26 * dt;
      if (t.life >= t.dur) this.toasts.splice(i, 1);
    }
  }

  getShakeOffset() {
    if (this.shakeMs <= 0 || this.shakeMag <= 0) return [0, 0];
    return [this.shakeOffset[0], this.shakeOffset[1]];
  }
}
