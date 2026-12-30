/**
 * Stone Breaker — Local Off-Thread ImageBitmap Asset Preloader (Zero External Dependencies).
 * Decodes carved stone altar board textures cleanly without blocking first paint,
 * notifying WebGPU & Canvas2D renderers as each biome texture becomes GPU-ready.
 */

export const BOARD_TEXTURE_URLS = {
  moss: './assets/boards/act1_moss.webp',
  crystal: './assets/boards/act2_crystal.webp',
  obsidian: './assets/boards/act3_obsidian.webp',
  jade: './assets/boards/bowl_jade.webp',
  porcelain: './assets/boards/bowl_porcelain.webp',
  twin_stone: './assets/boards/bowl_twin_stone.webp',
  golden: './assets/boards/bowl_golden.webp',
  slate: './assets/boards/bowl_slate.webp',
};

const BOWL_TO_BOARD_KEY = {
  obsidian: 'obsidian',
  fog_glass: 'crystal',
  jade: 'jade',
  porcelain: 'porcelain',
  twin_stone: 'twin_stone',
  golden: 'golden',
  masters_slate: 'slate',
};

/**
 * Single-source-of-truth board texture key resolver across WebGPU & Canvas2D:
 * - Specialized Enchanted Bowls render their bespoke signature carved board from Floor 1.
 * - Kaya Wood Bowl (and Tutorial / default) journeys across Act 1 Kaya, Act 2 Crystal, Act 3 Obsidian.
 */
export function resolveBoardTextureKey(actBiome, bowlId = null) {
  if (bowlId && Object.prototype.hasOwnProperty.call(BOWL_TO_BOARD_KEY, bowlId)) {
    return BOWL_TO_BOARD_KEY[bowlId];
  }
  return actBiome === 'crystal' ? 'crystal' : (actBiome === 'obsidian' ? 'obsidian' : 'moss');
}

export const STONE_SPRITE_URLS = {
  stone_white_3d: './assets/ui/stone_white_3d.webp',
  stone_black_3d: './assets/ui/stone_black_3d.webp',
  stone_boss_demon_3d: './assets/ui/stone_boss_demon_3d.webp',
  crown_core_monolith: './assets/ui/crown_core_monolith.webp',
};

export const SCREEN_BACKDROP_URLS = {
  title: './assets/bg/title_hero.webp',
  bowl_picker: './assets/bg/bowl_sanctuary.webp',
  map: './assets/bg/map_3acts.webp',
  moss: './assets/bg/act1_moss.webp',
  crystal: './assets/bg/act2_crystal.webp',
  obsidian: './assets/bg/act3_obsidian.webp',
  merchant: './assets/bg/merchant_shrine.webp',
  shrine: './assets/bg/meditation_shrine.webp',
  event: './assets/bg/event_sanctum.webp',
  victory: './assets/bg/victory_altar.webp',
  defeat: './assets/bg/defeat_ruins.webp',
};

export const BOWL_BACKDROP_URLS = {
  kaya: './assets/bg/act1_moss.webp',
  obsidian: './assets/bg/bowl_obsidian.webp',
  jade: './assets/bg/bowl_jade.webp',
  twin_stone: './assets/bg/meditation_shrine.webp',
  porcelain: './assets/bg/bowl_porcelain.webp',
  golden: './assets/bg/bowl_sanctuary.webp',
  fog_glass: './assets/bg/bowl_fog_glass.webp',
  masters_slate: './assets/bg/event_sanctum.webp',
};

let latestLoader = null;

export function getLoadedStoneSpriteStatus() {
  const out = {};
  for (const key of Object.keys(STONE_SPRITE_URLS)) {
    const sp = latestLoader?.getSprite(key) || null;
    out[key] = sp ? { loaded: true, width: sp.width || sp.naturalWidth || 0, height: sp.height || sp.naturalHeight || 0 } : { loaded: false, width: 0, height: 0 };
  }
  return out;
}

export class BoardAssetLoader {
  constructor() {
    this.bitmaps = new Map();  // biome -> ImageBitmap | HTMLImageElement
    this.sprites = new Map();  // spriteKey -> ImageBitmap | HTMLImageElement (dedicated UI/3D stone slot!)
    this.versions = Object.fromEntries(Object.keys(BOARD_TEXTURE_URLS).map(k => [k, 0]));
    this.listeners = new Set();
    this.started = false;
    latestLoader = this;
  }

  onLoad(fn) {
    this.listeners.add(fn);
    for (const [biome, img] of this.bitmaps.entries()) {
      try { fn(biome, img); } catch {}
    }
    return () => this.listeners.delete(fn);
  }

  getBoardTexture(biome) {
    return this.bitmaps.get(biome) || null;
  }

  getSprite(key) {
    return this.sprites.get(key) || null;
  }

  getVersion(biome) {
    return this.versions[biome] || 0;
  }

  preloadAll() {
    if (this.started) return;
    this.started = true;
    for (const [biome, url] of Object.entries(BOARD_TEXTURE_URLS)) {
      this._loadOne(biome, url, false);
    }
    for (const [key, url] of Object.entries(STONE_SPRITE_URLS)) {
      this._loadOne(key, url, true);
    }
  }

  async _loadOne(key, url, isSprite) {
    try {
      if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
        const res = await fetch(url);
        if (res.ok) {
          const blob = await res.blob();
          const bmp = await createImageBitmap(blob);
          if (isSprite) this.sprites.set(key, bmp);
          else this._commit(key, bmp);
          return;
        }
      }
    } catch {
      // Fall through to HTMLImageElement
    }
    try {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (img.naturalWidth > 0) {
          if (isSprite) this.sprites.set(key, img);
          else this._commit(key, img);
        }
      };
      img.onerror = () => {};
      img.src = url;
    } catch {}
  }

  _commit(biome, source) {
    this.bitmaps.set(biome, source);
    this.versions[biome] = (this.versions[biome] || 0) + 1;
    for (const fn of this.listeners) {
      try { fn(biome, source); } catch {}
    }
  }
}
