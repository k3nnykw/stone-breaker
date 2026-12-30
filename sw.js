const CACHE_NAME = 'stone-breaker-v14';

const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icons/icon.svg',
  './src/main.js',
  './src/engine/goBoard.js',
  './src/engine/content.js',
  './src/engine/combat.js',
  './src/engine/runManager.js',
  './src/engine/tutorial.js',
  './src/render/assetLoader.js',
  './src/render/particles.js',
  './src/render/canvas2dRenderer.js',
  './src/render/webgpuRenderer.js',
  './src/render/renderer.js',
  './src/audio/musicComposer.js',
  './src/audio/soundEngine.js',
  './src/ui/hud.js',
  './src/ui/mapView.js',
  './src/ui/overlays.js',
  './src/ui/tutorialUI.js',
  './assets/fonts/cinzel-latin.woff2',
  './assets/fonts/cinzel-latin-ext.woff2',
  './assets/fonts/lora-latin.woff2',
  './assets/fonts/lora-latin-ext.woff2',
];

const ART_ASSETS = [
  // 15 Backdrops (incl. bespoke Bowl Sanctuaries & Event Sanctum)
  './assets/bg/title_hero.webp',
  './assets/bg/map_3acts.webp',
  './assets/bg/bowl_sanctuary.webp',
  './assets/bg/act1_moss.webp',
  './assets/bg/act2_crystal.webp',
  './assets/bg/act3_obsidian.webp',
  './assets/bg/bowl_fog_glass.webp',
  './assets/bg/bowl_jade.webp',
  './assets/bg/bowl_obsidian.webp',
  './assets/bg/bowl_porcelain.webp',
  './assets/bg/event_sanctum.webp',
  './assets/bg/merchant_shrine.webp',
  './assets/bg/meditation_shrine.webp',
  './assets/bg/victory_altar.webp',
  './assets/bg/defeat_ruins.webp',
  // 8 Bespoke Carved Stone Boards (Act + Per-Bowl Signature Boards)
  './assets/boards/act1_moss.webp',
  './assets/boards/act2_crystal.webp',
  './assets/boards/act3_obsidian.webp',
  './assets/boards/bowl_jade.webp',
  './assets/boards/bowl_porcelain.webp',
  './assets/boards/bowl_twin_stone.webp',
  './assets/boards/bowl_golden.webp',
  './assets/boards/bowl_slate.webp',
  // 8 Enchanted Go Bowls
  './assets/bowls/kaya.webp',
  './assets/bowls/obsidian.webp',
  './assets/bowls/jade.webp',
  './assets/bowls/twin_stone.webp',
  './assets/bowls/porcelain.webp',
  './assets/bowls/golden.webp',
  './assets/bowls/fog_glass.webp',
  './assets/bowls/masters_slate.webp',
  // 26 Magic Cards
  './assets/cards/double_move.webp',
  './assets/cards/bomb_stone.webp',
  './assets/cards/ladder_maker.webp',
  './assets/cards/push_stone.webp',
  './assets/cards/ko_breaker.webp',
  './assets/cards/calm_breath.webp',
  './assets/cards/chain_lightning.webp',
  './assets/cards/forked_atari.webp',
  './assets/cards/liberty_drain.webp',
  './assets/cards/thunder_clap.webp',
  './assets/cards/surge_stone.webp',
  './assets/cards/snapback_trap.webp',
  './assets/cards/warikomi_wedge.webp',
  './assets/cards/shatter_eye.webp',
  './assets/cards/martyrs_seal.webp',
  './assets/cards/crumble_core.webp',
  './assets/cards/net_snare.webp',
  './assets/cards/phantom_swap.webp',
  './assets/cards/sente_stride.webp',
  './assets/cards/time_freeze.webp',
  './assets/cards/ko_provocation.webp',
  './assets/cards/anchor_stone.webp',
  './assets/cards/hoshi_awakening.webp',
  './assets/cards/tigers_bite.webp',
  './assets/cards/bamboo_fortress.webp',
  './assets/cards/grand_symmetry.webp',
  // 16 Go Charms
  './assets/charms/sente_feather.webp',
  './assets/charms/atari_bell.webp',
  './assets/charms/sandglass_pebble.webp',
  './assets/charms/time_stone.webp',
  './assets/charms/tigers_mouth_amulet.webp',
  './assets/charms/bamboo_joint_seal.webp',
  './assets/charms/hoshi_crystal.webp',
  './assets/charms/corner_enclosure.webp',
  './assets/charms/storm_glass_bead.webp',
  './assets/charms/ember_fuse.webp',
  './assets/charms/snapback_mirror.webp',
  './assets/charms/chain_link.webp',
  './assets/charms/eye_piercer.webp',
  './assets/charms/carvers_chisel.webp',
  './assets/charms/lantern_clarity.webp',
  './assets/charms/lotus_incense.webp',
  // 33 UI Artworks (Logo, Sculpted HUD Icons & Uniform Plaques, Certified 3D Stones/Monolith, 4 Card Frames, 6 Map Medallions)
  './assets/ui/mentor_carver.webp',
  './assets/ui/logo_stone_breaker.webp',
  './assets/ui/heart_full.webp',
  './assets/ui/heart_empty.webp',
  './assets/ui/coin_gold.webp',
  './assets/ui/energy_gem.webp',
  './assets/ui/icon_settings.webp',
  './assets/ui/stone_white_3d.webp',
  './assets/ui/stone_black_3d.webp',
  './assets/ui/stone_boss_demon_3d.webp',
  './assets/ui/crown_core_monolith.webp',
  './assets/ui/card_frame_gold.webp',
  './assets/ui/card_frame_storm.webp',
  './assets/ui/card_frame_jade.webp',
  './assets/ui/card_frame_crimson.webp',
  './assets/ui/hud_boss_crest.webp',
  './assets/ui/hud_ribbon_topright.webp',
  './assets/ui/hud_bar_resource.webp',
  './assets/ui/hud_btn_endturn.webp',
  './assets/ui/hud_btn_slate.webp',
  './assets/ui/hud_btn_gold.webp',
  './assets/ui/hud_btn_cyan.webp',
  './assets/ui/hud_btn_crimson.webp',
  './assets/ui/hud_btn_emerald.webp',
  './assets/ui/hud_btn_gear_frame.webp',
  './assets/ui/hud_crest_header.webp',
  './assets/ui/hud_cost_orb.webp',
  './assets/ui/map_node_combat.webp',
  './assets/ui/map_node_elite.webp',
  './assets/ui/map_node_boss.webp',
  './assets/ui/map_node_merchant.webp',
  './assets/ui/map_node_shrine.webp',
  './assets/ui/map_node_event.webp',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS).catch(() => {});
      // Precache WebP art assets in small settled batches so one transient error never empties the cache
      const BATCH = 12;
      for (let i = 0; i < ART_ASSETS.length; i += BATCH) {
        const slice = ART_ASSETS.slice(i, i + BATCH);
        await Promise.allSettled(slice.map((url) => cache.add(url)));
      }
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const isNav = req.mode === 'navigate';
  e.respondWith(
    caches.match(req, { ignoreSearch: isNav }).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        try {
          const url = new URL(req.url);
          if (res && res.status === 200 && url.origin === self.location.origin) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy).catch(() => {})).catch(() => {});
          }
        } catch {}
        return res;
      });
    })
  );
});
