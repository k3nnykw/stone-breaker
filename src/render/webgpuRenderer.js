/**
 * Stone Breaker — Texture-Mapped 2-Pass WGSL WebGPU Renderer (`BOARD_WGSL` + `STONE_WGSL`)
 * composited with `Canvas2DRenderer.renderWebGPUOverlay()` for artisan details, chasms & VFX.
 * Features:
 * - Premultiplied alphaMode compositing over hand-painted cavern backdrops (a=0 outside slab+shadow)
 * - 48-byte 16-byte-aligned Uniforms + unconditional textureSampleLevel (strict WGSL uniform control flow, zero NaN)
 * - Cached per-biome GPUBindGroups (zero per-frame allocations) with 1x1 fallback texture until WebP decode finishes
 * - Exact adaptive 22-degree pinhole projection (dMult = 2.4) + slack-clamped 3D stone apron
 * - Upgraded PBR alabaster White stones & obsidian ember-fissure Black / Crown Core stones
 * - Shared stone-drop spring animation transform & pre-allocated zero-GC TypedArrays
 * - Graceful recovery on `device.lost` or synchronous WebGPU error back to Canvas2DRenderer
 */

import { BLACK, BOARD_SIZE, WHITE, keyOf } from '../engine/goBoard.js';
import { BOARD_TEXTURE_URLS, resolveBoardTextureKey } from './assetLoader.js';
import { STONE_SPRITE_REG, getLocalPitch, getStone3DParams, isBossDemonStone, isBossEncounter } from './renderer.js';

const BLACK_RIM_TINTS = {
  crawler: [1.0, 0.48, 0.20],
  eye_weaver: [1.0, 0.21, 0.32],
  hunter: [1.0, 0.23, 0.16],
  splitter: [0.75, 0.40, 1.0],
  ko_phantom: [0.24, 0.91, 1.0],
  golem: [0.58, 0.64, 0.72],
  boss_guard: [0.88, 0.35, 0.20],
  crown_core: [1.0, 0.73, 0.26],
};
const STUNNED_RIM_TINT = [0.49, 0.83, 0.99];
const DEFAULT_BLACK_RIM_TINT = [0.85, 0.33, 0.18];

export const BOARD_WGSL = /* wgsl */ `
struct Uniforms {
  res: vec2<f32>,
  time: f32,
  biomeId: f32,
  boardCenter: vec2<f32>,
  boardSize: f32,
  thetaRad: f32,
  slabSkirtPx: f32,
  hasBoardTex: f32,
  dMult: f32,
  pad: f32,
};
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var boardSampler: sampler;
@group(0) @binding(2) var boardTex: texture_2d<f32>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex fn vsMain(@builtin(vertex_index) idx: u32) -> VSOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>( 3.0, -1.0),
    vec2<f32>(-1.0,  3.0)
  );
  var out: VSOut;
  let p = pts[idx];
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn hash2(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453);
}

fn noise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let uu = f * f * (vec2<f32>(3.0) - 2.0 * f);
  return mix(
    mix(hash2(i), hash2(i + vec2<f32>(1.0, 0.0)), uu.x),
    mix(hash2(i + vec2<f32>(0.0, 1.0)), hash2(i + vec2<f32>(1.0, 1.0)), uu.x),
    uu.y
  );
}

@fragment fn fsMain(in: VSOut) -> @location(0) vec4<f32> {
  let px = in.uv * u.res;
  let safeBoardSize = max(1.0, u.boardSize);
  let d = max(1.0, u.dMult) * safeBoardSize;
  let ct = cos(u.thetaRad);
  let st = sin(u.thetaRad);
  let sMax = d / max(0.001, d - 0.5 * safeBoardSize * st);
  let k = safeBoardSize / sMax;
  let slabSkirt = max(0.0, u.slabSkirtPx);
  let safeSkirt = max(1.0, slabSkirt);
  let botY = u.boardCenter.y + 0.5 * k * ct * sMax;
  let halfBotW = 0.5 * u.boardSize;
  let safeHalfBotW = max(1.0, halfBotW);

  // Analytical inverse pinhole homography (unconditional, zero-NaN guarded)
  let dx = px.x - u.boardCenter.x;
  let dy = px.y - u.boardCenter.y;
  let denom = k * ct + dy * (safeBoardSize / d) * st;
  let validDenom = abs(denom) > 0.001 && u.boardSize > 1.0;
  let safeDenom = select(1.0, denom, abs(denom) > 0.001);
  let by = dy / safeDenom;
  let s = d / max(0.001, d - clamp(by, -0.8, 0.8) * safeBoardSize * st);
  let safeKS = max(0.001, k * s);
  let bx = dx / safeKS;

  // Unconditional uniform-control-flow texture sampling (Tint/Metal compliant)
  let slabUV = clamp(vec2<f32>(bx + 0.5, by + 0.5), vec2<f32>(0.0), vec2<f32>(1.0));
  let skT = clamp((px.y - botY) / safeSkirt, 0.0, 1.0);
  let skirtUV = clamp(vec2<f32>((px.x - u.boardCenter.x) / (2.0 * safeHalfBotW) + 0.5, 0.94 + 0.055 * skT), vec2<f32>(0.0), vec2<f32>(1.0));
  let texSlab = textureSampleLevel(boardTex, boardSampler, slabUV, 0.0).rgb;
  let texSkirt = textureSampleLevel(boardTex, boardSampler, skirtUV, 0.0).rgb;

  // Biome accent colors
  var glowCol = vec3<f32>(0.34, 0.92, 0.78);
  var slabCol = vec3<f32>(0.48, 0.45, 0.38);
  var rimCol  = vec3<f32>(0.29, 0.30, 0.25);
  var rimSkirt = vec3<f32>(0.12, 0.13, 0.10);
  var trimCol = vec3<f32>(0.84, 0.68, 0.38);
  var lineCol = vec3<f32>(0.11, 0.10, 0.08);

  if (u.biomeId > 0.5 && u.biomeId < 1.5) {
    glowCol = vec3<f32>(0.22, 0.92, 1.0);
    slabCol = vec3<f32>(0.38, 0.44, 0.49);
    rimCol  = vec3<f32>(0.20, 0.26, 0.33);
    rimSkirt = vec3<f32>(0.09, 0.12, 0.16);
    trimCol = vec3<f32>(0.58, 0.88, 0.98);
    lineCol = vec3<f32>(0.08, 0.12, 0.16);
  } else if (u.biomeId >= 1.5) {
    glowCol = vec3<f32>(1.0, 0.42, 0.18);
    slabCol = vec3<f32>(0.20, 0.18, 0.23);
    rimCol  = vec3<f32>(0.15, 0.12, 0.16);
    rimSkirt = vec3<f32>(0.07, 0.05, 0.07);
    trimCol = vec3<f32>(0.90, 0.66, 0.30);
    lineCol = vec3<f32>(0.06, 0.05, 0.08);
  }

  let pulse = 0.82 + 0.18 * sin(u.time * 2.2);
  var col = vec3<f32>(0.0);
  var outA = 0.0;

  // 1. Soft chasm drop shadow + subtle ambient biome rim aura outside the floating 3D slab
  if (u.boardSize > 1.0) {
    let shDx = max(0.0, abs(px.x - u.boardCenter.x) - (halfBotW - 4.0));
    let topY = u.boardCenter.y - 0.5 * k * ct * (d / max(0.001, d + 0.5 * safeBoardSize * st));
    let shDy = max(0.0, max(topY + 14.0 - px.y, px.y - (botY + slabSkirt + 22.0)));
    let shDist = length(vec2<f32>(shDx, shDy));
    let dropShadow = exp(-shDist * 0.048) * 0.72;
    let rimGlow = exp(-shDist * 0.068) * 0.20 * pulse;
    col = glowCol * (rimGlow / max(0.001, dropShadow + rimGlow));
    outA = clamp(dropShadow + rimGlow * 0.45, 0.0, 0.78);
  }

  // 2. Top carved stone altar slab
  var onTopSlab = false;
  let m = max(abs(bx), abs(by));
  if (validDenom && m <= 0.5) {
    onTopSlab = true;
    outA = 1.0;
    let n = noise(vec2<f32>(bx, by) * 32.0) * 0.06 + noise(vec2<f32>(bx, by) * 96.0) * 0.025;

    if (u.hasBoardTex > 0.5) {
      // Sample hand-painted bespoke carved stone altar texture cleanly (ZERO artificial neon inner rectangle!)
      let vig = 1.0 - 0.14 * length(vec2<f32>(bx, by) * 1.4);
      col = texSlab * vig;
      if (m > 0.494) {
        col = mix(col, trimCol, 0.52);
      }
    } else {
      // Crisp procedural fallback while WebP decodes (~20ms)
      if (m > 0.456) {
        col = rimCol + vec3<f32>(n * 0.7);
        if (m > 0.492) {
          col = mix(col, trimCol, 0.85);
        } else if (abs(m - 0.464) < 0.005) {
          col = mix(col, glowCol, 0.72 * pulse);
        }
      } else {
        let vig = 1.0 - 0.30 * length(vec2<f32>(bx, by) * 1.5);
        col = (slabCol + vec3<f32>(n)) * vig;
        let rC = length(vec2<f32>(bx, by));
        if (abs(rC - 0.15) < 0.0035 || abs(rC - 0.105) < 0.003) {
          col = mix(col, trimCol, 0.25);
        }
      }
    }

    // Exact bounded 9x9 carved Go grid (spans [-4/9.6, +4/9.6])
    let gridHalf = 4.0 / 9.6;
    if (abs(bx) <= gridHalf + 0.004 && abs(by) <= gridHalf + 0.004) {
      let gCoord = (vec2<f32>(bx, by) + vec2<f32>(gridHalf)) * 9.6;
      let fracG = abs(fract(gCoord + vec2<f32>(0.5)) - vec2<f32>(0.5));
      let isOuter = abs(bx) > gridHalf - 0.012 || abs(by) > gridHalf - 0.012;
      let lineW = select(0.025, 0.038, isOuter);
      let hiW = select(0.044, 0.056, isOuter);
      if (fracG.x < lineW || fracG.y < lineW) {
        col = mix(col * 0.28, lineCol, 0.65);
      } else if (fracG.x < hiW || fracG.y < hiW) {
        col = mix(col, trimCol, 0.14);
      }
      // 5 glowing inlaid Hoshi star points at (2,2), (2,6), (4,4), (6,2), (6,6)
      let nearest = round(gCoord);
      let isHoshi = (
        (nearest.x == 4.0 && nearest.y == 4.0) ||
        ((nearest.x == 2.0 || nearest.x == 6.0) && (nearest.y == 2.0 || nearest.y == 6.0))
      );
      let hDist = length(gCoord - nearest);
      if (isHoshi && hDist < 0.13) {
        let hMix = 1.0 - smoothstep(0.07, 0.13, hDist);
        col = mix(col, trimCol * 1.18, hMix);
      }
    }
  }

  // 3. Sculpted 3D front stone apron/skirt (strictly gated on slabSkirt > 0.5)
  if (!onTopSlab && slabSkirt > 0.5 && px.y >= botY && px.y <= botY + slabSkirt) {
    let skHalfW = halfBotW - 5.0 * skT;
    let skAbsX = abs(px.x - u.boardCenter.x);
    if (skAbsX <= skHalfW) {
      outA = 1.0;
      let skN = noise(vec2<f32>(px.x * 0.055, px.y * 0.14)) * 0.055;
      var baseSkirt = mix(rimCol * 0.92, rimSkirt, skT);
      if (u.hasBoardTex > 0.5) {
        let texChiseled = mix(rimCol * 0.82, texSkirt * 0.62, 0.36);
        baseSkirt = mix(texChiseled, rimSkirt * 0.85, skT);
      }
      var skCol = baseSkirt + vec3<f32>(skN);
      // Recessed under-lip shadow directly beneath the overhanging carved bezel
      if (skT >= 0.09 && skT < 0.25) {
        skCol *= 0.64;
      }
      // Carved masonry block joints + glowing under-bevel accent
      let masonryJoint = abs(fract((px.x - u.boardCenter.x) / max(32.0, u.boardSize * 0.11)) - 0.5);
      if (masonryJoint < 0.028) {
        skCol *= 0.46;
      }
      if (skT < 0.09 || skT > 0.91 || abs(skAbsX - skHalfW) < 2.0) {
        skCol = mix(skCol, trimCol, 0.78);
      } else if (abs(skT - 0.56) < 0.06) {
        skCol = mix(skCol, glowCol, 0.22 * pulse);
      }
      col = skCol;
    }
  }

  // Premultiplied alpha output for alphaMode: 'premultiplied'
  return vec4<f32>(col * outA, outA);
}
`;

export const STONE_WGSL = /* wgsl */ `
struct StoneInst {
  center: vec2<f32>,
  radius: f32,
  kind: f32, // 0=white, 1=black, 2=crown, 3=atari, 4=shadow-only, 5=crown-underglow (for certified 3D sprite overlay)
  tint: vec4<f32>,
  params: vec4<f32>, // x = per-row foreshortened aspectY, y = perspective scale, z/w = reserved
};
struct ScreenU { res: vec2<f32>, time: f32, thetaRad: f32 };

@group(0) @binding(0) var<uniform> su: ScreenU;
@group(0) @binding(1) var<storage, read> stones: array<StoneInst>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) kind: f32,
  @location(2) tint: vec4<f32>,
  @location(3) aspectY: f32,
};

@vertex fn vsMain(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var q = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let inst = stones[iid];
  let lv = q[vid];
  // 1.75x quad extent guarantees oblate dome lift, cast contact shadow & Atari halos NEVER clip!
  let px = inst.center + lv * inst.radius * 1.75;
  let ndc = vec2<f32>((px.x / max(1.0, su.res.x)) * 2.0 - 1.0, 1.0 - (px.y / max(1.0, su.res.y)) * 2.0);
  var out: VSOut;
  out.pos = vec4<f32>(ndc, 0.0, 1.0);
  out.local = lv * 1.75;
  out.kind = inst.kind;
  out.tint = inst.tint;
  out.aspectY = inst.params.x;
  return out;
}

fn sHash2(p: vec2<f32>) -> vec2<f32> {
  let q = vec2<f32>(dot(p, vec2<f32>(127.1, 311.7)), dot(p, vec2<f32>(269.5, 183.3)));
  return fract(sin(q) * 43758.5453);
}

// Smooth organic Voronoi ridge field for volcanic magma fissures (ZERO plaid sin*cos!)
fn voronoiCrack(p: vec2<f32>) -> f32 {
  let n = floor(p);
  let f = fract(p);
  var d1 = 8.0;
  var d2 = 8.0;
  for (var j = -1; j <= 1; j = j + 1) {
    for (var i = -1; i <= 1; i = i + 1) {
      let g = vec2<f32>(f32(i), f32(j));
      let o = sHash2(n + g);
      let r = g + o - f;
      let d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return sqrt(d2) - sqrt(d1);
}

@fragment fn fsMain(in: VSOut) -> @location(0) vec4<f32> {
  // Exact 3D Oblate-Spheroid Ray-Ellipsoid Intersection (H = 0.44, ZERO poker-chip cylinder walls!)
  // Mirrors per-row pinhole foreshortening from getStone3DParams(thetaRad, radius, scale) 1:1 with Canvas2D!
  let H = 0.44;
  let th = max(0.0, su.thetaRad);
  let ct = cos(th);
  let st = sin(th);
  let baseAspectY = sqrt(ct * ct + H * H * st * st);
  let aspectY = select(baseAspectY, in.aspectY, in.aspectY > 0.01);
  let safeAspectY = max(0.01, aspectY);
  let ySquash = baseAspectY / safeAspectY;

  let u = in.local.x;
  let v = in.local.y;
  let vEff = v * ySquash;
  let O = vec3<f32>(u, vEff * ct, -vEff * st);
  let D = vec3<f32>(0.0, -st, -ct);
  let C = vec3<f32>(0.0, 0.0, H);
  let invS = vec3<f32>(1.0, 1.0, 1.0 / H);
  let OC = O - C;
  let Ds = D * invS;
  let OCs = OC * invS;
  let a = dot(Ds, Ds);
  let b = dot(OCs, Ds);
  let c = dot(OCs, OCs) - 1.0;
  let disc = b * b - a * c;

  // CRITICAL WGSL UNIFORMITY: compute fwidth(disc) unconditionally BEFORE any non-uniform branch!
  let discW = max(fwidth(disc), 0.001);

  // Perspective-correct grounded cast shadow on board plane z = 0 (per-row foreshortened!)
  let pBoardXY = vec2<f32>(u, v / safeAspectY);
  let shVec = vec2<f32>(u - 0.12, (v - 0.20) / safeAspectY);
  let shR = length(shVec);
  let shBase = (1.0 - smoothstep(0.68, 1.28, shR)) * 0.54 * in.tint.a;

  // Kind 3: Foreshortened electric cyan Atari base aura (premultiplied alpha!)
  if (in.kind > 2.5 && in.kind < 3.5) {
    let ep = vec2<f32>(u, v / safeAspectY);
    let r = length(ep);
    let pulse = 0.65 + 0.35 * sin(su.time * 7.5);
    let glow = (1.0 - smoothstep(0.86, 1.46, r)) * smoothstep(0.66, 1.02, r);
    let aOut = glow * pulse * in.tint.a * 0.78;
    if (aOut < 0.015) { discard; }
    let rgb = vec3<f32>(0.32, 0.94, 1.0);
    return vec4<f32>(rgb * aOut, aOut);
  }

  // Kind 4: Grounded cast contact shadow only (for certified 3D White / Black / Boss Demon sprite overlay!)
  if (in.kind > 3.5 && in.kind < 4.5) {
    if (shBase < 0.012) { discard; }
    return vec4<f32>(0.0, 0.0, 0.0, shBase);
  }

  // Kind 5: Boss Crown Core molten furnace underglow only (strictly premultiplied, zero dark shBase — 1:1 with Canvas2D!)
  if (in.kind > 4.5) {
    let glow = (1.0 - smoothstep(0.30, 1.65, length(pBoardXY))) * (0.56 + 0.10 * sin(su.time * 4.2));
    let outA = clamp(glow, 0.0, 0.92) * in.tint.a;
    if (outA < 0.012) { discard; }
    let rgb = mix(vec3<f32>(1.0, 0.34, 0.08), vec3<f32>(1.0, 0.50, 0.14), clamp(glow, 0.0, 1.0));
    return vec4<f32>(rgb * outA, outA);
  }

  let edgeAA = smoothstep(0.0, discW * 1.25, disc);
  var stoneCol = vec3<f32>(0.0);

  if (disc > 0.0) {
    let tHit = (-b - sqrt(max(0.0, disc))) / a;
    let P = O + tHit * D;
    let N = normalize(vec3<f32>(P.x, P.y, (P.z - H) / (H * H)));
    let V = -D;
    let L1 = normalize(vec3<f32>(-0.46, -0.44, 0.77));
    let L2 = normalize(vec3<f32>(0.68, -0.52, 0.42));
    let H1 = normalize(L1 + V);
    let diff1 = max(0.0, dot(N, L1));
    let diff2 = max(0.0, dot(N, L2));
    let bounce = max(0.0, -N.z);
    let fres = pow(1.0 - max(0.0, dot(N, V)), 3.2);
    let contactAO = smoothstep(0.0, 0.28, P.z);

    if (in.kind < 0.5) {
      // A++ Hamaguri Clamshell White Stone with curved 3D gold compass-rose filigree & warm SSS!
      let suji = 0.5 + 0.5 * sin(P.x * 22.0 + P.y * 10.0);
      var albedo = mix(vec3<f32>(0.84, 0.81, 0.75), vec3<f32>(0.94, 0.91, 0.86), suji * 0.35);
      // Curved 3D gold compass-rose filigree evaluated directly in stone-local (P.x, P.y)
      let pa = abs(P.xy);
      let starOut = pow(pa.x, 0.74) + pow(pa.y, 0.74);
      let ring1 = 1.0 - smoothstep(0.022, 0.044, abs(starOut - 0.56));
      let ring2 = 1.0 - smoothstep(0.018, 0.038, abs(pa.x + pa.y - 0.30));
      let cDot = 1.0 - smoothstep(0.056, 0.082, length(P.xy));
      let fil = clamp(max(max(ring1, ring2), cDot) * smoothstep(0.25, 0.55, N.z), 0.0, 1.0);
      albedo = mix(albedo, vec3<f32>(0.68, 0.46, 0.14), fil * 0.92);

      let sss = pow(1.0 - length(P.xy) * 0.5, 1.5) * 0.10;
      let spec = pow(max(0.0, dot(N, H1)), 96.0) * 0.65 + pow(max(0.0, dot(N, H1)), 24.0) * 0.16;
      stoneCol = albedo * (0.28 + 0.76 * diff1 + 0.16 * diff2 * vec3<f32>(0.82, 0.88, 1.0) + sss);
      stoneCol += vec3<f32>(0.42, 0.36, 0.28) * bounce * 0.24 * contactAO;
      stoneCol += mix(vec3<f32>(1.0, 0.98, 0.94), vec3<f32>(1.0, 0.86, 0.48), fil) * spec;
      stoneCol += vec3<f32>(0.85, 0.82, 0.76) * fres * 0.12;
      stoneCol *= mix(0.56, 1.0, contactAO);
    } else {
      // A++ Nachi-guro Matte-Satin Volcanic Obsidian Black Stone with organic Voronoi magma veins!
      var albedo = vec3<f32>(0.032, 0.028, 0.046);
      let spec = pow(max(0.0, dot(N, H1)), 120.0) * 0.22;
      stoneCol = albedo * (0.34 + 0.96 * diff1 + 0.18 * diff2 * vec3<f32>(0.72, 0.76, 1.0));
      stoneCol += vec3<f32>(0.16, 0.14, 0.24) * fres * 0.48 + vec3<f32>(0.68, 0.72, 0.88) * spec;
      stoneCol += in.tint.rgb * bounce * 0.22;
      // Organic Voronoi magma fissures (ZERO plaid grid!)
      let vc = voronoiCrack(P.xy * 2.8 + vec2<f32>(1.7, -0.9));
      let crack = (1.0 - smoothstep(0.015, 0.075, vc)) * smoothstep(0.32, 0.86, length(P.xy));
      stoneCol = mix(stoneCol, mix(in.tint.rgb, vec3<f32>(1.0, 0.84, 0.34), crack), crack * 0.82);
      if (in.kind > 1.5) {
        let pulse = 0.75 + 0.25 * sin(su.time * 4.2);
        let crown = 1.0 - smoothstep(0.06, 0.62, length(P.xy));
        stoneCol = mix(stoneCol, vec3<f32>(1.0, 0.56, 0.14), crown * 0.52 * pulse);
      }
      stoneCol *= mix(0.52, 1.0, contactAO);
    }
  }

  // Porter-Duff premultiplied alpha composite: stone rim (edgeAA) OVER grounded cast shadow (shBase)!
  let sA = edgeAA * in.tint.a;
  let outA = sA + shBase * (1.0 - sA);
  if (outA < 0.012) { discard; }
  let outRGB = stoneCol * sA;
  return vec4<f32>(outRGB, outA);
}
`;

export class WebGPURenderer {
  constructor(canvas, onLostCallback) {
    this.canvas = canvas;
    this.onLostCallback = onLostCallback;
    this.backend = 'webgpu';
    this.device = null;
    this.context = null;
    this.ready = false;

    // Pre-allocated zero-GC TypedArrays
    this.maxInstances = 256;
    this.instStride = 12; // 48 bytes per StoneInst (16-byte aligned)
    this.boardUniformArr = new Float32Array(12); // 48 bytes
    this.screenUniformArr = new Float32Array(4); // 16 bytes
    this.instArr = new Float32Array(this.maxInstances * this.instStride);

    // Per-board texture & cached GPUBindGroup tables (all Act & bespoke Bowl boards!)
    const boardKeys = Object.keys(BOARD_TEXTURE_URLS);
    this.biomeTextures = Object.fromEntries(boardKeys.map(k => [k, null]));
    this.biomeHasTex = Object.fromEntries(boardKeys.map(k => [k, 0]));
    this.biomeBindGroups = Object.fromEntries(boardKeys.map(k => [k, null]));
  }

  _buildBiomeBindGroup(biome, tex) {
    const targetTex = tex || this.fallbackTex;
    this.biomeBindGroups[biome] = this.device.createBindGroup({
      layout: this.boardPipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.boardUniformBuf } },
        { binding: 1, resource: this.boardSampler },
        { binding: 2, resource: targetTex.createView() },
      ],
    });
  }

  setBoardTexture(biome, source) {
    if (!this.ready || !this.device || !source || !(biome in this.biomeHasTex)) return;
    try {
      const w = source.width || source.naturalWidth || 0;
      const h = source.height || source.naturalHeight || 0;
      if (w <= 0 || h <= 0) return;
      const tex = this.device.createTexture({
        size: [w, h, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.device.queue.copyExternalImageToTexture(
        { source },
        { texture: tex },
        [w, h]
      );
      if (this.biomeTextures[biome]) {
        try { this.biomeTextures[biome].destroy(); } catch {}
      }
      this.biomeTextures[biome] = tex;
      this.biomeHasTex[biome] = 1;
      this._buildBiomeBindGroup(biome, tex);
    } catch {
      // Keep graceful procedural fallback if upload fails
    }
  }

  async init() {
    if (!navigator.gpu) return false;
    let validationScopeActive = false;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return false;
      this.device = await adapter.requestDevice();
      this.device.lost.then(() => {
        const wasReady = this.ready;
        this.ready = false;
        if (wasReady && this.onLostCallback) this.onLostCallback();
      });

      this.context = this.canvas.getContext('webgpu');
      if (!this.context) return false;
      this.format = navigator.gpu.getPreferredCanvasFormat();
      this.context.configure({ device: this.device, format: this.format, alphaMode: 'premultiplied' });

      if (typeof this.device.pushErrorScope === 'function') {
        this.device.pushErrorScope('validation');
        validationScopeActive = true;
      }

      const boardMod = this.device.createShaderModule({ code: BOARD_WGSL });
      const stoneMod = this.device.createShaderModule({ code: STONE_WGSL });
      if (typeof boardMod.getCompilationInfo === 'function') {
        const bInfo = await boardMod.getCompilationInfo();
        if (bInfo?.messages?.some(m => m.type === 'error')) {
          if (validationScopeActive) { await this.device.popErrorScope(); validationScopeActive = false; }
          return false;
        }
      }
      if (typeof stoneMod.getCompilationInfo === 'function') {
        const sInfo = await stoneMod.getCompilationInfo();
        if (sInfo?.messages?.some(m => m.type === 'error')) {
          if (validationScopeActive) { await this.device.popErrorScope(); validationScopeActive = false; }
          return false;
        }
      }

      this.boardUniformBuf = this.device.createBuffer({
        size: 48,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.boardSampler = this.device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge',
      });
      // 1x1 neutral placeholder texture so BindGroups are valid before async WebP decode completes
      this.fallbackTex = this.device.createTexture({
        size: [1, 1, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      this.device.queue.writeTexture(
        { texture: this.fallbackTex },
        new Uint8Array([92, 88, 76, 255]),
        { bytesPerRow: 4 },
        [1, 1, 1]
      );

      const boardPipeDesc = {
        layout: 'auto',
        vertex: { module: boardMod, entryPoint: 'vsMain' },
        fragment: { module: boardMod, entryPoint: 'fsMain', targets: [{ format: this.format }] },
        primitive: { topology: 'triangle-list' },
      };
      this.boardPipeline = typeof this.device.createRenderPipelineAsync === 'function'
        ? await this.device.createRenderPipelineAsync(boardPipeDesc)
        : this.device.createRenderPipeline(boardPipeDesc);

      for (const k of Object.keys(BOARD_TEXTURE_URLS)) {
        this._buildBiomeBindGroup(k, this.fallbackTex);
      }

      this.screenUniformBuf = this.device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      this.stoneStorageBuf = this.device.createBuffer({
        size: this.maxInstances * this.instStride * 4,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      const stonePipeDesc = {
        layout: 'auto',
        vertex: { module: stoneMod, entryPoint: 'vsMain' },
        fragment: {
          module: stoneMod,
          entryPoint: 'fsMain',
          targets: [{
            format: this.format,
            blend: {
              // Premultiplied alpha (matching alphaMode: 'premultiplied' & BOARD_WGSL — zero dark double-premul fringes!)
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            },
          }],
        },
        primitive: { topology: 'triangle-list' },
      };
      this.stonePipeline = typeof this.device.createRenderPipelineAsync === 'function'
        ? await this.device.createRenderPipelineAsync(stonePipeDesc)
        : this.device.createRenderPipeline(stonePipeDesc);
      this.stoneBindGroup = this.device.createBindGroup({
        layout: this.stonePipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: this.screenUniformBuf } },
          { binding: 1, resource: { buffer: this.stoneStorageBuf } },
        ],
      });

      if (validationScopeActive) {
        const valErr = await this.device.popErrorScope();
        validationScopeActive = false;
        if (valErr) return false;
      }

      this.ready = true;
      return true;
    } catch {
      if (validationScopeActive && this.device && typeof this.device.popErrorScope === 'function') {
        try { await this.device.popErrorScope(); } catch {}
      }
      this.ready = false;
      return false;
    }
  }

  resize(cssW, cssH, dpr) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  render(state, geom, particles, timeMs) {
    if (!this.ready || !this.device || !this.context) return false;
    if (!this.canvas || this.canvas.width <= 0 || this.canvas.height <= 0) return false;
    try {
      const t = timeMs / 1000;
      const boardTexKey = resolveBoardTextureKey(state.biome, state.bowlId);
      const biomeId = (boardTexKey === 'crystal' || boardTexKey === 'twin_stone' || boardTexKey === 'slate')
        ? 1
        : (boardTexKey === 'obsidian' ? 2 : 0);
      const [sx, sy] = particles.getShakeOffset();

      // Update Pass 1 uniforms (zero allocation!)
      const u = this.boardUniformArr;
      u[0] = this.cssW;
      u[1] = this.cssH;
      u[2] = t;
      u[3] = biomeId;
      u[4] = geom.centerX + sx;
      u[5] = geom.centerY + sy;
      u[6] = geom.boardSize;
      u[7] = geom.thetaRad;
      u[8] = geom.slabSkirtPx || 0;
      u[9] = this.biomeHasTex[boardTexKey] || 0;
      u[10] = geom.dMult || 1.78;
      u[11] = 0;
      this.device.queue.writeBuffer(this.boardUniformBuf, 0, u);

      // Pack Pass 2 instances using cached visual summary (0 BFS/DFS per steady frame, zero allocations!)
      const inst = this.instArr;
      const maxInst = this.maxInstances;
      let count = 0;

      const board = state.board;
      const summary = board.getBoardVisualSummary();
      const atariBlack = summary.blackAtariKeys;
      const hasWhiteSp = Boolean(this.assets?.getSprite('stone_white_3d'));
      const hasBlackSp = Boolean(this.assets?.getSprite('stone_black_3d'));
      const hasDemonSp = Boolean(this.assets?.getSprite('stone_boss_demon_3d'));
      const hasCrownSp = Boolean(this.assets?.getSprite('crown_core_monolith'));
      const isBossEnc = isBossEncounter(state.encounter);

      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          const cell = board.grid[r][c];
          if (cell !== WHITE && cell !== BLACK) continue;
          const p = geom.projectIntersection(r, c);
          const k = keyOf(r, c);
          const meta = board.getMeta(r, c);
          const drop = particles.getStoneDropTransform(r, c);
          const isDemon = cell === BLACK && isBossDemonStone(meta, isBossEnc);
          const radFactor = meta.crown
            ? STONE_SPRITE_REG.crownCore.radFactor
            : (isDemon ? STONE_SPRITE_REG.bossDemon.radFactor : STONE_SPRITE_REG.standard.radFactor);
          const rad = getLocalPitch(geom, p.scale) * radFactor * drop.scale;
          const { aspectY } = getStone3DParams(geom.thetaRad, rad, p.scale);
          const px = p.x + sx;
          const py = p.y + drop.dy + sy;
          const stride = this.instStride;
          if (cell === BLACK && atariBlack.has(k) && count < maxInst) {
            const o = count * stride;
            inst[o] = px; inst[o + 1] = py; inst[o + 2] = rad; inst[o + 3] = 3;
            inst[o + 4] = 0.3; inst[o + 5] = 0.94; inst[o + 6] = 1.0; inst[o + 7] = state.assistMode ? 0.95 : 0.32;
            inst[o + 8] = aspectY; inst[o + 9] = p.scale; inst[o + 10] = 0; inst[o + 11] = 0;
            count++;
          }
          if (count >= maxInst) continue;
          const o = count * stride;
          if (cell === WHITE) {
            let tr = 0.84, tg = 0.68, tb = 0.34;
            if (meta.bomb) { tr = 1.0; tg = 0.62; tb = 0.18; }
            else if (meta.anchorTurns > 0) { tr = 0.37; tg = 0.92; tb = 0.83; }
            else if (meta.surge) { tr = 0.22; tg = 0.91; tb = 1.0; }
            else if (meta.snapback || meta.decoy) { tr = 0.96; tg = 0.62; tb = 0.04; }
            // When certified 3D sprite is loaded, WebGPU casts exact perspective contact shadow (kind=4) & overlay composites sprite cleanly!
            inst[o] = px; inst[o + 1] = py; inst[o + 2] = rad; inst[o + 3] = hasWhiteSp ? 4 : 0;
            inst[o + 4] = tr; inst[o + 5] = tg; inst[o + 6] = tb; inst[o + 7] = 1.0;
            inst[o + 8] = aspectY; inst[o + 9] = p.scale; inst[o + 10] = 0; inst[o + 11] = 0;
          } else {
            let kind;
            if (meta.crown) kind = hasCrownSp ? 5 : 2;
            else if (isDemon) kind = hasDemonSp ? 4 : 1;
            else kind = hasBlackSp ? 4 : 1;
            const tint = meta.stunnedTurns > 0
              ? STUNNED_RIM_TINT
              : (meta.crown ? BLACK_RIM_TINTS.crown_core : (BLACK_RIM_TINTS[meta.archetype] || DEFAULT_BLACK_RIM_TINT));
            inst[o] = px; inst[o + 1] = py; inst[o + 2] = rad; inst[o + 3] = kind;
            inst[o + 4] = tint[0]; inst[o + 5] = tint[1]; inst[o + 6] = tint[2]; inst[o + 7] = 1.0;
            inst[o + 8] = aspectY; inst[o + 9] = p.scale; inst[o + 10] = 0; inst[o + 11] = 0;
          }
          count++;
        }
      }

      this.screenUniformArr[0] = this.cssW;
      this.screenUniformArr[1] = this.cssH;
      this.screenUniformArr[2] = t;
      this.screenUniformArr[3] = geom.thetaRad || 0;
      this.device.queue.writeBuffer(this.screenUniformBuf, 0, this.screenUniformArr);
      if (count > 0) this.device.queue.writeBuffer(this.stoneStorageBuf, 0, inst, 0, count * this.instStride);

      const encoder = this.device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: this.context.getCurrentTexture().createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
          loadOp: 'clear',
          storeOp: 'store',
        }],
      });
      pass.setPipeline(this.boardPipeline);
      pass.setBindGroup(0, this.biomeBindGroups[boardTexKey] || this.biomeBindGroups.moss);
      pass.draw(3);

      if (count > 0) {
        pass.setPipeline(this.stonePipeline);
        pass.setBindGroup(0, this.stoneBindGroup);
        pass.draw(6, count);
      }
      pass.end();
      this.device.queue.submit([encoder.finish()]);
      return true;
    } catch {
      const wasReady = this.ready;
      this.ready = false;
      if (wasReady && this.onLostCallback) this.onLostCallback();
      return false;
    }
  }
}
