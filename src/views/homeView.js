import { S, SVC, rt, getCurrentTier } from '../state/store.js';
import { isDarkEffective } from '../services/mapService.js';
import { getChainedOrders } from '../services/rerouteChainedService.js';
import { ic, ojolMarkSvg } from './icons.js';

export function renderHomeView() {
  const nOn = Object.keys(SVC).filter(k => S.svcOn[k]).length;
  const activeOrder = S.order && S.order.status !== 'done';
  const tier = getCurrentTier();
  const chainedCount = getChainedOrders().length;
  const shortName = (S.name || 'Mitra').split(' ')[0];
  const initials = (S.name || 'OJ').slice(0, 2).toUpperCase();

  return `
  <div class="mapwrap ${isDarkEffective() ? 'is-dark' : ''}">
    <div id="leaflet-home"></div>

    <div class="top-hud">
      <button class="prof-pill glass-box" data-act="go" data-v="pengaturan" title="${S.name || 'Mitra'}">
        <span class="avatar">${initials}</span>
        <span class="who-t">
          <strong>${shortName}${S.plate ? ` · ${S.plate}` : ''}</strong>
          <span><span style="color:var(--sun)">${ic('star', 10)}</span> ${rt(S.rating)} · ${tier.name}</span>
        </span>
      </button>
      <div class="top-right-btns">
        <button class="hud-btn glass-box" data-act="go" data-v="pelanggan" aria-label="Order Uji">
          ${ic('plus', 17)}
        </button>
        <button class="hud-btn glass-box ${S.pop === 'mapstyle' ? 'on' : ''}" data-act="pop" data-v="mapstyle" aria-label="Gaya Peta">
          ${ic('globe', 17)}
        </button>
        <button class="hud-btn glass-box ${S.pop === 'svc' ? 'on' : ''}" data-act="pop" data-v="svc" aria-label="Layanan">
          ${ic('layers', 17)}
          <span class="badge-num">${nOn}</span>
        </button>
        <button class="hud-btn glass-box" data-act="sheet" data-v="notif" aria-label="Notifikasi">
          ${ic('bell', 17)}
          ${(S.unread || S.pendingSyncCount) ? '<span class="badge-dot"></span>' : ''}
        </button>
      </div>
    </div>

    <div class="gps-pill glass-box">
      <span class="brand-mini-mark">${ojolMarkSvg(14)}</span>
      <span style="width:7px;height:7px;border-radius:50%;background:${S.online ? '#10B981' : '#EF4444'}"></span>
      <span>${S.gpsStreet}</span>
    </div>

    <div class="left-bottom-icons">
      <button class="ico-only glass-box ${S.online ? 'on' : ''}" data-act="online" aria-label="ON/OFF">${ic('power', 17)}</button>
      <button class="ico-only glass-box ${S.auto ? 'sun' : ''}" data-act="auto" aria-label="Auto Order">${ic('bolt', 17)}</button>
      <button class="ico-only glass-box ${S.heat ? 'heat' : ''}" data-act="heat" aria-label="Heatmap">${ic('flame', 17)}</button>
    </div>

    <div class="right-zoom-stack">
      <button class="ico-only glass-box" data-act="zoom-home-in" aria-label="Zoom In">+</button>
      <button class="ico-only glass-box" data-act="zoom-home-out" aria-label="Zoom Out">−</button>
      <button class="ico-only glass-box" data-act="recenter" aria-label="Lokasi Saya">${ic('locate', 17)}</button>
    </div>

    ${S.pop === 'svc' ? `
      <div class="popbg" data-act="popclose"></div>
      <div class="pop-panel glass-box">
        <div class="between-h"><b>Layanan Aktif</b><span class="chip blue">${nOn} aktif</span></div>
        <div class="svcs">
          ${Object.entries(SVC).map(([k, v]) => `
            <button class="svc ${S.svcOn[k] ? 'on' : ''}" data-act="svc" data-v="${k}">${ic(v.ic, 18)}<span>${v.n}</span></button>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${S.pop === 'mapstyle' ? `
      <div class="popbg" data-act="popclose"></div>
      <div class="pop-panel glass-box">
        <div class="between-h"><b>Gaya Peta</b><span class="chip ok">Aktif</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
          <button class="pick ${S.mapStyle === 'osm-clean' ? 'on' : ''}" data-act="set-mapstyle" data-v="osm-clean">OpenStreetMap Standar</button>
          <button class="pick ${S.mapStyle === 'esri-street' ? 'on' : ''}" data-act="set-mapstyle" data-v="esri-street">Esri World Street</button>
          <button class="pick ${S.mapStyle === 'esri-topo' ? 'on' : ''}" data-act="set-mapstyle" data-v="esri-topo">Esri Topographic</button>
        </div>
      </div>
    ` : ''}

    <div class="thumb-dock">
      <div class="trial-row">
        <button class="demo-trigger glass-box" data-act="auto">${ic('bolt', 14)} ${S.auto ? 'Stop Auto Order' : 'Mulai Auto Order'}</button>
        <button class="demo-trigger alt glass-box" data-act="sim-food-double">${ic('food', 14)} Food</button>
        <button class="demo-trigger alt glass-box" data-act="sim-instant-multi">${ic('box', 14)} Instant</button>
      </div>
      ${activeOrder ? `<button class="btn green" data-act="go" data-v="navigasi">${ic('navi', 16)} Buka Navigasi Order Aktif</button>` : ''}
      ${chainedCount ? `<button class="btn sun" data-act="start-next-chained">${ic('list', 16)} Antrean Beruntun (${chainedCount})</button>` : ''}
    </div>
  </div>`;
}
