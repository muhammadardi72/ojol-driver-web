import { S, SVC, rt, getCurrentTier } from '../state/store.js';
import { isDarkEffective } from '../services/mapService.js';
import { getChainedOrders } from '../services/rerouteChainedService.js';
import { ic } from './icons.js';

export function renderHomeView() {
  const nOn = Object.keys(SVC).filter(k => S.svcOn[k]).length;
  const activeOrder = S.order && S.order.status !== 'done';
  const tier = getCurrentTier();
  const chainedCount = getChainedOrders().length;

  return `
  <div class="mapwrap ${isDarkEffective() ? 'is-dark' : ''}">
    <div id="leaflet-home"></div>

    <div class="top-hud">
      <button class="prof-pill glass-box" data-act="go" data-v="pengaturan">
        <span class="avatar">${S.name.slice(0, 2).toUpperCase()}</span>
        <span class="who-t">
          <strong>${S.name.split(' ')[0]} · ${S.plate}</strong>
          <span><span style="color:var(--sun)">${ic('star', 10)}</span> ${rt(S.rating)} · ${tier.name} (95%+ Hak Mitra)</span>
        </span>
      </button>
      <div class="top-right-btns">
        <button class="hud-btn glass-box" data-act="go" data-v="pelanggan" title="Radar Simulasi Order Pelanggan" aria-label="Order Uji">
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
      <span style="width:7px;height:7px;border-radius:50%;background:${S.online ? '#10B981' : '#EF4444'}"></span>
      <span>${S.gpsStreet} · ${S.networkOnline ? 'Peta Bebas-API & Radar Adil Aktif' : `Mode Offline (${S.pendingSyncCount} antre)`}</span>
    </div>

    <div class="left-bottom-icons">
      <button class="ico-only glass-box ${S.online ? 'on' : ''}" data-act="online" title="ON/OFF Terima Order">${ic('power', 17)}</button>
      <button class="ico-only glass-box ${S.auto ? 'sun' : ''}" data-act="auto" title="Uji Auto Order (3 Layanan)">${ic('bolt', 17)}</button>
      <button class="ico-only glass-box ${S.heat ? 'heat' : ''}" data-act="heat" title="Zona Permintaan Tinggi">${ic('flame', 17)}</button>
    </div>

    <div class="right-zoom-stack">
      <button class="ico-only glass-box" data-act="zoom-home-in">+</button>
      <button class="ico-only glass-box" data-act="zoom-home-out">−</button>
      <button class="ico-only glass-box" data-act="recenter">${ic('locate', 17)}</button>
    </div>

    ${S.pop === 'svc' ? `
      <div class="popbg" data-act="popclose"></div>
      <div class="pop-panel glass-box">
        <div class="between-h"><b>Layanan Aktif</b><span class="chip blue">${nOn} aktif</span></div>
        <div class="svcs">
          ${Object.keys(SVC).map(k => `<button class="svc ${S.svcOn[k] ? 'on' : ''}" data-act="svc" data-v="${k}">${ic(SVC[k].ic, 18)}${SVC[k].n}</button>`).join('')}
        </div>
      </div>
    ` : ''}

    ${S.pop === 'mapstyle' ? `
      <div class="popbg" data-act="popclose"></div>
      <div class="pop-panel glass-box">
        <div class="between-h"><b>Gaya Peta (Tanpa API Key)</b><span class="chip ok">Gratis 100%</span></div>
        <div class="chips" style="margin-top:8px">
          <button class="pick ${S.mapStyle === 'osm-clean' ? 'on' : ''}" data-act="set-mapstyle" data-v="osm-clean">OSM Standar</button>
          <button class="pick ${S.mapStyle === 'esri-street' ? 'on' : ''}" data-act="set-mapstyle" data-v="esri-street">Kota HD</button>
          <button class="pick ${S.mapStyle === 'esri-topo' ? 'on' : ''}" data-act="set-mapstyle" data-v="esri-topo">Topografi</button>
        </div>
      </div>
    ` : ''}

    ${activeOrder ? `
      <div class="thumb-dock">
        <div class="trial-row">
          <button class="demo-trigger glass-box" data-act="go" data-v="navigasi">${ic('navi', 14)} Lanjut Order${chainedCount ? ` (+${chainedCount} Antrean)` : ''}</button>
        </div>
      </div>
    ` : ''}
  </div>`;
}
