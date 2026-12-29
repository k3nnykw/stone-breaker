/**
 * Stone Breaker — Interactive 3-Act Planar Branching Dungeon Map View (Pass 5 — Sculpted Medallions, ZERO Raw OS Emojis!).
 * Embeds the seamless hand-painted 3-Realm subterranean panorama inside an aged carved-stone bronze scroll border
 * with bespoke 2x-supersampled sculpted stone/bronze node medallions matching assets/03-dungeon-map-3acts.jpg!
 */

import { getReachableNodeIds } from '../engine/runManager.js';

const NODE_META = {
  combat:   { img: './assets/ui/map_node_combat.webp',   label: 'Skirmish' },
  elite:    { img: './assets/ui/map_node_elite.webp',    label: 'Elite (+Charm)' },
  shrine:   { img: './assets/ui/map_node_shrine.webp',   label: 'Meditation Shrine' },
  merchant: { img: './assets/ui/map_node_merchant.webp', label: 'Cavern Merchant' },
  event:    { img: './assets/ui/map_node_event.webp',    label: 'Mystery Shrine' },
  boss:     { img: './assets/ui/map_node_boss.webp',     label: 'Act Boss' },
};

export function renderDungeonMap(container, run, { onSelectNode, onViewDeck }) {
  const reachable = getReachableNodeIds(run);
  const W = 960, H = 340;
  const colX = (floor) => 56 + ((floor - 1) / 11) * (W - 112);
  const laneY = (lane, total) => {
    if (total === 1) return H * 0.46;
    if (total === 2) return lane === 0 ? H * 0.30 : H * 0.64;
    return lane === 0 ? H * 0.21 : (lane === 1 ? H * 0.47 : H * 0.73);
  };

  const posMap = new Map();
  for (const row of run.floors) {
    for (const n of row) {
      posMap.set(n.id, { x: colX(n.floor), y: laneY(n.lane, n.lanesOnFloor), node: n });
    }
  }

  let edgesSvg = '';
  for (const row of run.floors) {
    for (const n of row) {
      const p1 = posMap.get(n.id);
      for (const tid of n.next) {
        const p2 = posMap.get(tid);
        if (!p2) continue;
        const active = n.id === run.currentNodeId && reachable.has(tid);
        const visited = n.visited && p2.node.visited;
        const stroke = active ? '#74f5ff' : (visited ? '#f7d26e' : 'rgba(238, 214, 166, 0.56)');
        const sw = active ? 4.0 : (visited ? 3.2 : 2.3);
        const mx = (p1.x + p2.x) * 0.5;
        edgesSvg += `<path d="M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}" fill="none" stroke="rgba(6,8,12,0.78)" stroke-width="${sw + 3.2}"/>`;
        edgesSvg += `<path d="M ${p1.x} ${p1.y} C ${mx} ${p1.y}, ${mx} ${p2.y}, ${p2.x} ${p2.y}" fill="none" stroke="${stroke}" stroke-width="${sw}" ${active ? 'stroke-dasharray="7 4"' : ''} />`;
      }
    }
  }

  let nodesSvg = '';
  for (const row of run.floors) {
    const fx = colX(row[0].floor);
    nodesSvg += `<text x="${fx}" y="${H - 10}" text-anchor="middle" fill="#f2e4c2" font-family='"Cinzel", Georgia, serif' font-size="16.5" font-weight="800">${row[0].floor}</text>`;
    for (const n of row) {
      const p = posMap.get(n.id);
      const m = NODE_META[n.type] || NODE_META.combat;
      const isReach = reachable.has(n.id);
      const isCur = n.id === run.currentNodeId;
      const r = n.type === 'boss' ? 27 : 24;
      const sz = r * 2.10;
      const dimOp = (!isReach && !isCur && !n.visited) ? 0.78 : 1.0;

      nodesSvg += `
        <g class="map-node ${isReach ? 'reachable' : ''}" data-node-id="${n.id}" style="cursor:${isReach ? 'pointer' : 'default'};" opacity="${dimOp}">
          <circle cx="${p.x}" cy="${p.y}" r="${r + 8}" fill="transparent" />
          ${isReach ? `<circle class="map-pulse-ring" cx="${p.x}" cy="${p.y}" r="${r + 6}" fill="none" stroke="#6ef4ff" stroke-opacity="0.82" stroke-width="3.2"/>` : ''}
          ${isCur ? `<circle cx="${p.x}" cy="${p.y}" r="${r + 5}" fill="none" stroke="#fff3c4" stroke-width="3.2"/>` : ''}
          <circle cx="${p.x}" cy="${p.y + 3}" r="${r + 1}" fill="rgba(0,0,0,0.62)" />
          <image href="${m.img}" x="${p.x - sz * 0.5}" y="${p.y - sz * 0.5}" width="${sz}" height="${sz}" />
          ${n.visited && !isCur ? `
            <circle cx="${p.x + r - 3}" cy="${p.y - r + 4}" r="9.5" fill="#0f3a2a" stroke="#6ee7b7" stroke-width="1.6"/>
            <path d="M ${p.x + r - 7} ${p.y - r + 4} L ${p.x + r - 4} ${p.y - r + 7.2} L ${p.x + r + 1.5} ${p.y - r + 0.8}" fill="none" stroke="#a7f3d0" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          ` : ''}
        </g>
      `;
    }
  }

  const legendHtml = Object.values(NODE_META).map(m => `
    <span class="map-legend-item"><img src="${m.img}" alt="" draggable="false" />${m.label}</span>
  `).join('');

  container.innerHTML = `
    <div class="panel map-panel map-scroll-panel">
      <h2 class="panel-title">3-ACT DUNGEON DESCENT</h2>
      <p class="panel-sub">${run.currentNodeId ? 'Choose your next glowing path medallion.' : 'Choose either Floor 1 Courtyard entry to begin your descent!'}</p>
      <div class="map-acts-bar">
        <div class="map-act-plaque map-act-1">ACT I · MOSSY COURTYARD</div>
        <div class="map-act-plaque map-act-2">ACT II · CRYSTAL CAVERNS</div>
        <div class="map-act-plaque map-act-3">ACT III · OBSIDIAN SANCTUM</div>
      </div>
      <div class="map-scroll">
        <svg class="map-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="12-Floor 3-Act Branching Dungeon Map">
          <defs>
            <clipPath id="mapPanoramaClip"><rect x="10" y="10" width="${W - 20}" height="${H - 46}" rx="12"/></clipPath>
            <linearGradient id="scrollFrame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#e5be70"/>
              <stop offset="50%" stop-color="#8b5e24"/>
              <stop offset="100%" stop-color="#e5be70"/>
            </linearGradient>
            <linearGradient id="actVignette" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(8, 12, 16, 0.44)"/>
              <stop offset="50%" stop-color="rgba(8, 12, 16, 0.16)"/>
              <stop offset="100%" stop-color="rgba(8, 12, 16, 0.46)"/>
            </linearGradient>
          </defs>
          <!-- Sculpted antique bronze scroll border framing the seamless 3-Act panorama (NO neon CSS boxes!) -->
          <rect x="6" y="6" width="${W - 12}" height="${H - 38}" rx="14" fill="#18120c" stroke="url(#scrollFrame)" stroke-width="3.5"/>
          <image href="./assets/bg/map_3acts.webp" x="10" y="10" width="${W - 20}" height="${H - 46}" preserveAspectRatio="xMidYMid slice" clip-path="url(#mapPanoramaClip)"/>
          <rect x="10" y="10" width="${W - 20}" height="${H - 46}" rx="12" fill="url(#actVignette)"/>
          <!-- Subtle carved antique realm divider hairlines -->
          <line x1="322" y1="14" x2="322" y2="${H - 40}" stroke="rgba(232, 194, 114, 0.34)" stroke-width="1.6" stroke-dasharray="6 4"/>
          <line x1="638" y1="14" x2="638" y2="${H - 40}" stroke="rgba(232, 194, 114, 0.34)" stroke-width="1.6" stroke-dasharray="6 4"/>
          ${edgesSvg}
          ${nodesSvg}
        </svg>
      </div>
      <div class="map-legend">${legendHtml}</div>
      <div class="cta-row">
        <button id="btn-map-deck" class="btn">VIEW DECK (${run.deck.length})</button>
      </div>
    </div>
  `;

  container.querySelectorAll('.map-node.reachable').forEach(g => {
    g.addEventListener('click', () => onSelectNode(g.dataset.nodeId));
  });
  container.querySelector('#btn-map-deck').onclick = onViewDeck;
}
