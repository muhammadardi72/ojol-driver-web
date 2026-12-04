import { S, SVC, fmt, km1, computeEffectiveFee } from '../state/store.js';
import { renderQrisSvg } from '../services/qrisService.js';
import { isDarkEffective } from '../services/mapService.js';
import { getGeofenceInfo } from '../services/gpsWakeLockService.js';
import { getChainedOrders } from '../services/rerouteChainedService.js';
import { ic } from './icons.js';

function formatDistLabel(meters) {
  if (meters === null || Number.isNaN(meters)) return 'Siap';
  return meters >= 1000 ? `${km1(meters / 1000)} km` : `${meters} m`;
}

export function renderNavView() {
  const o = S.order;
  if (!o) return '';
  const effectiveFee = computeEffectiveFee(o.fee);
  const netIncome = o.fare + o.bonus - effectiveFee;
  const isCashOrder = o.payFixed === 'cash';
  const collectTotal = o.fare + effectiveFee;
  const gf = getGeofenceInfo(o);
  const chained = getChainedOrders();
  const speedVal = S.simRunning
    ? Math.round(34 + Math.sin(S.simProgress * Math.PI) * 14)
    : (S.gpsSpeedKmh || 0);


  const recipientQrisCardHtml = (o.payFixed === 'qris' && o.qrisPayer === 'recipient') ? `
    <div class="hero-stop-card" style="border-color:var(--blue);border-width:1.5px;margin-top:8px">
      <div class="between-h">
        <b>QRIS Pembayaran Penerima Barang</b>
        <span class="chip ${o.qrisPaid || S.recipientQrisPaid ? 'ok' : (S.recipientQrisUnlocked ? 'blue' : 'sun')}">
          ${(o.qrisPaid || S.recipientQrisPaid) ? 'LUNAS' : (S.recipientQrisUnlocked ? 'AKTIF DI DRIVER' : 'MENUNGGU FOTO BARANG')}
        </span>
      </div>
      ${S.recipientQrisUnlocked && S.recipientQrisPayload ? `
        <div style="display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:8px">
          <strong class="num" style="font-size:16px">${fmt(o.totalPayable || o.fare)}</strong>
          ${renderQrisSvg(S.recipientQrisPayload, 168)}
          <div style="font-size:9px;word-break:break-all;opacity:.75">${S.recipientQrisPayload}</div>
          ${!(o.qrisPaid || S.recipientQrisPaid) ? `<button class="btn sm blue" data-act="confirm-recipient-qris">Konfirmasi Penerima Sudah Bayar QRIS</button>` : ''}
        </div>
      ` : `<div class="sm muted">Kode QRIS otomatis muncul di sini setelah Anda mengambil foto bukti barang.</div>`}
    </div>
  ` : '';

  const geofenceStripHtml = `
    <div class="geofence-strip ${gf.inside ? 'in-zone' : ''}" id="geofence-strip">
      <span>Geofence ${gf.radiusM}m: <b class="num" id="geofence-dist">${formatDistLabel(gf.meters)}</b></span>
      <span>${gf.inside ? 'Dalam Radius ✓' : (chained.length ? `+${chained.length} Antrean Beruntun` : 'Di Luar Radius')}</span>
    </div>
  `;

  if (o.isMulti && Array.isArray(o.waypoints)) {
    const wp = o.waypoints[o.wpIdx] || o.waypoints[o.waypoints.length - 1];
    const totalPts = o.waypoints.length;
    const isLastWp = o.wpIdx === totalPts - 1;

    const phaseStepText =
      o.wpPhase === 'to_point' ? `${wp.pointNum} · ${wp.type === 'pickup' ? 'Ambil Orderan' : 'Antar Orderan'}` :
      o.wpPhase === 'arrived_photo' ? `${wp.pointNum} · Foto Bukti Wajib` :
      `${wp.pointNum} · Siap Diambil / Diserahkan`;

    let ctaHtml = '';
    if (o.wpPhase === 'to_point') {
      ctaHtml = `<button class="btn ${gf.inside ? 'green' : 'sun'}" data-act="sudah-sampai">${ic('pin', 16)} Sudah Sampai (${formatDistLabel(gf.meters)})</button>`;
    } else if (o.wpPhase === 'arrived_photo') {
      const pending = wp.items.find(it => !it.photoTaken);
      ctaHtml = `<button class="btn sun" data-act="photo-item" data-v="${pending ? pending.id : ''}">${ic('camera', 16)} Foto Bukti (${pending ? pending.code : 'Kode'})</button>`;
    } else {
      ctaHtml = isLastWp
        ? `<button class="btn" data-act="confirm-wp">${ic('check', 16)} Selesaikan Pengantaran</button>`
        : `<button class="btn" data-act="confirm-wp">${ic('check', 16)} ${wp.type === 'pickup' ? 'Ambil Orderan (Siap Diantar)' : 'Serahkan & Lanjut Titik Berikutnya'}</button>`;
    }

    const identityHtml = wp.verifiedOutlet
      ? `<div class="row" style="gap:6px"><b style="font-size:13.5px">${wp.outletName}</b><span class="verified-badge" title="Outlet Terverifikasi">${ic('check', 10)}</span></div>`
      : `<div style="display:flex;flex-direction:column;gap:2px">
           <span class="person-badge">${ic('user', 10)} Pengirim / Penerima Perorangan</span>
           <b style="font-size:13.5px">${wp.senderName}</b>
         </div>`;

    const payBannerHtml = isCashOrder
      ? `<div class="pay-banner cash"><span>TUNAI (Cash) · Tagih Langsung</span><span class="num">${fmt(collectTotal)}</span></div>`
      : `<div class="pay-banner qris"><span>QRIS · Lunas di Aplikasi</span><span>Jangan Tagih Tunai</span></div>`;

    return `
    <div class="mapwrap ${isDarkEffective() ? 'is-dark' : ''}">
      <div class="map-3d-stage ${S.is3DNav ? 'is-3d' : ''}" id="nav-3d-stage">
        <div id="leaflet-nav"></div>
      </div>

      <div class="nav-island glass-box ${S.offRoute ? 'offroute' : ''}">
        <div class="nav-arrow-box">${ic(S.offRoute ? 'warn' : 'turn', 19)}</div>
        <div class="grow">
          <div class="nav-dist">${S.offRoute ? 'Rute Ulang Otomatis · Belok Kanan' : `Titik ${wp.pointNum}/${totalPts} · ${formatDistLabel(gf.meters)}`}</div>
          <div class="nav-street" id="nav-inst-text">${S.navInstruction}</div>
        </div>
        <button class="nav-back-btn" data-act="go" data-v="beranda" aria-label="Beranda">${ic('back', 16)}</button>
      </div>

      <div class="trial-sim-bar">
        <button class="trial-pill glass-box ${S.simRunning ? 'running' : ''}" data-act="toggle-sim">
          ${ic(S.simRunning ? 'pause' : 'play', 12)}
          <span>${S.simRunning ? 'Jeda' : 'Jalan Otomatis'}</span>
        </button>
        <button class="trial-pill glass-box warn" data-act="sim-reroute">
          ${ic('warn', 12)}
          <span>${S.offRoute ? 'Kembali Rute' : 'Rute Ulang'}</span>
        </button>
        ${chained.length ? `<span class="trial-pill glass-box" style="color:var(--brand)">+${chained.length} Order Beruntun</span>` : ''}
      </div>

      <div class="nav-right-stack">
        <div class="speed-pill glass-box num"><b id="live-speed">${speedVal}</b><span>km/j</span></div>
        <button class="nav-ctl-btn glass-box ${S.is3DNav ? 'on' : ''}" data-act="toggle-3d">${S.is3DNav ? '3D' : '2D'}</button>
        <button class="nav-ctl-btn glass-box" data-act="zoom-nav-in">+</button>
        <button class="nav-ctl-btn glass-box" data-act="zoom-nav-out">−</button>
        <button class="nav-ctl-btn glass-box" data-act="recenter-nav" aria-label="Pusatkan">${ic('locate', 16)}</button>
      </div>

      <div class="glass-drawer glass-box ${S.minimized ? 'is-mini' : ''}" id="swipe-panel">
        <div class="grab-pill" data-act="toggle-min"></div>

        <div class="drawer-hdr-row">
          <button class="corner-pill" data-act="toggle-points-list">
            ${ic('list', 12)}
            <span>${totalPts} Titik</span>
          </button>

          <div class="center-phase" data-act="toggle-min" style="cursor:pointer">
            <strong>${phaseStepText}</strong>
            <span>${S.minimized ? `${wp.senderName} · Ketuk buka` : SVC[o.svc].n}</span>
          </div>

          <button class="corner-pill focus-btn" data-act="arahkan-minimize">
            ${ic('navi', 12)}
            <span>Arahkan</span>
          </button>
        </div>

        ${geofenceStripHtml}
      ${recipientQrisCardHtml}

        ${S.showAllPoints ? `
          <div class="wp-timeline">
            ${o.waypoints.map((w, i) => `
              <div class="wp-row ${i === o.wpIdx ? 'cur' : ''}" style="${i < o.wpIdx ? 'opacity:.6' : ''}">
                <span class="wp-num ${w.type === 'drop' ? 'drop' : ''}">${w.pointNum}</span>
                <div class="grow">
                  <b>${w.senderName} ${w.verifiedOutlet ? '✓' : ''}</b>
                  <div class="sm muted">${w.addr}</div>
                </div>
                <span class="chip ${i < o.wpIdx ? 'ok' : (i === o.wpIdx ? 'blue' : '')}">${i < o.wpIdx ? 'Selesai' : (i === o.wpIdx ? 'Aktif' : 'Antre')}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <div class="hero-stop-card">
          ${identityHtml}
          <div class="sm muted">${wp.addr}</div>
          <div class="row" style="justify-content:space-between;margin-top:2px">
            <div class="net-income-pill num"><span>Diterima Bersih: ${fmt(netIncome)}</span></div>
            <span class="chip ${isCashOrder ? 'sun' : 'blue'}">${isCashOrder ? 'TUNAI (Cash)' : 'QRIS Non-Tunai'}</span>
          </div>
          ${payBannerHtml}
        </div>

        <div class="code-scroll-list">
          <div class="between-h">
            <b style="font-size:11.5px">Kode Pesanan Acak (Anti-Tertukar)</b>
            <span class="sm muted">${wp.items.length} item</span>
          </div>
          ${wp.items.map(it => `
            <div class="code-item-card">
              <div class="grow">
                <div class="row" style="gap:6px;flex-wrap:wrap">
                  <span class="rand-code-chip"># ${it.code}</span>
                  <b style="font-size:12px">${it.desc}</b>
                  <span class="chip ${isCashOrder ? 'sun' : 'ok'}" style="font-size:9.5px;padding:2px 6px">${isCashOrder ? `Tagih ${fmt(it.itemPrice)}` : 'QRIS Lunas'}</span>
                </div>
                <div class="sm muted" style="margin-top:2px">Penerima: <b>${it.recipient}</b> · ${it.addr}</div>
              </div>
              <button class="btn sm ${it.photoTaken ? 'ghost' : 'sun'}" data-act="photo-item" data-v="${it.id}">
                ${ic('camera', 13)} ${it.photoTaken ? 'Foto ✓' : 'Foto'}
              </button>
            </div>
          `).join('')}
        </div>

        <div class="drawer-actions-grid">
          <button class="mini-act" data-act="sheet" data-v="chatpax">${ic('chat', 15)}<span>Chat Gratis</span></button>
          <button class="mini-act" data-act="open-call">${ic('phone', 15)}<span>Telepon</span></button>
          <button class="mini-act" data-act="sheet" data-v="order-menu">${ic('menu', 15)}<span>Opsi / Batal</span></button>
        </div>

        <div class="cta-power-row">
          <div class="grow">${ctaHtml}</div>
          <button class="power-circle ${S.appActiveForNext ? 'on' : ''}" data-act="toggle-next-app" title="ON/OFF Order Berikutnya">
            ${ic('power', 18)}
          </button>
        </div>
      </div>
    </div>`;
  }

  const isPickup = o.status === 'to_pickup' || o.status === 'at_pickup';
  const isCashSingle = o.payFixed === 'cash';
  const collectSingle = o.fare + effectiveFee;
  return `
  <div class="mapwrap ${isDarkEffective() ? 'is-dark' : ''}">
    <div class="map-3d-stage ${S.is3DNav ? 'is-3d' : ''}" id="nav-3d-stage">
      <div id="leaflet-nav"></div>
    </div>

    <div class="nav-island glass-box">
      <div class="nav-arrow-box">${ic('turn', 19)}</div>
      <div class="grow">
        <div class="nav-dist">${isPickup ? `Jemput · ${formatDistLabel(gf.meters)}` : `Antar · ${km1(o.km)} km`}</div>
        <div class="nav-street" id="nav-inst-text">${S.navInstruction}</div>
      </div>
      <button class="nav-back-btn" data-act="go" data-v="beranda" aria-label="Beranda">${ic('back', 16)}</button>
    </div>

    <div class="trial-sim-bar">
      <button class="trial-pill glass-box ${S.simRunning ? 'running' : ''}" data-act="toggle-sim">
        ${ic(S.simRunning ? 'pause' : 'play', 12)}
        <span>${S.simRunning ? 'Jeda' : 'Jalan Otomatis'}</span>
      </button>
    </div>

    <div class="nav-right-stack">
      <div class="speed-pill glass-box num"><b id="live-speed">${speedVal}</b><span>km/j</span></div>
      <button class="nav-ctl-btn glass-box ${S.is3DNav ? 'on' : ''}" data-act="toggle-3d">${S.is3DNav ? '3D' : '2D'}</button>
      <button class="nav-ctl-btn glass-box" data-act="zoom-nav-in">+</button>
      <button class="nav-ctl-btn glass-box" data-act="zoom-nav-out">−</button>
      <button class="nav-ctl-btn glass-box" data-act="recenter-nav">${ic('locate', 16)}</button>
    </div>

    <div class="glass-drawer glass-box ${S.minimized ? 'is-mini' : ''}" id="swipe-panel">
      <div class="grab-pill" data-act="toggle-min"></div>
      <div class="drawer-hdr-row">
        <span class="corner-pill">2 Titik</span>
        <div class="center-phase" data-act="toggle-min" style="cursor:pointer">
          <strong>${isPickup ? '1 · Jemput Penumpang' : '2 · Antar ke Tujuan'}</strong>
          <span>${isPickup ? o.f[0] : o.t[0]}</span>
        </div>
        <button class="corner-pill focus-btn" data-act="arahkan-minimize">${ic('navi', 12)}<span>Arahkan</span></button>
      </div>

      ${geofenceStripHtml}
      ${recipientQrisCardHtml}

      <div class="hero-stop-card">
        <b style="font-size:13.5px">${isPickup ? o.f[0] : o.t[0]}</b>
        <div class="sm muted">${isPickup ? o.f[1] : o.t[1]}</div>
        <div class="row" style="justify-content:space-between;margin-top:2px">
          <div class="net-income-pill num">Diterima Bersih: ${fmt(netIncome)}</div>
          <span class="chip ${isCashSingle ? 'sun' : 'blue'}">${isCashSingle ? 'TUNAI (Cash)' : 'QRIS Non-Tunai'}</span>
        </div>
        ${isCashSingle
          ? `<div class="pay-banner cash"><span>TUNAI · Tagih Langsung ke Penumpang</span><span class="num">${fmt(collectSingle)}</span></div>`
          : `<div class="pay-banner qris"><span>QRIS · Lunas di Aplikasi</span><span>Jangan Tagih Tunai</span></div>`
        }
      </div>

      <div class="drawer-actions-grid">
        <button class="mini-act" data-act="sheet" data-v="chatpax">${ic('chat', 15)}<span>Chat Gratis</span></button>
        <button class="mini-act" data-act="open-call">${ic('phone', 15)}<span>Telepon</span></button>
        <button class="mini-act" data-act="sheet" data-v="order-menu">${ic('menu', 15)}<span>Opsi / Batal</span></button>
      </div>

      <div class="cta-power-row">
        <div class="grow">
          ${o.status === 'to_pickup' ? `<button class="btn ${gf.inside ? 'green' : 'sun'}" data-act="sudah-sampai">Sudah Sampai (${formatDistLabel(gf.meters)})</button>` :
            o.status === 'at_pickup' ? `<button class="btn" data-act="pax-boarded">Penumpang Naik · Mulai Antar</button>` :
            `<button class="btn sun" data-act="pax-arrive-drop">Selesaikan Perjalanan</button>`}
        </div>
        <button class="power-circle ${S.appActiveForNext ? 'on' : ''}" data-act="toggle-next-app">${ic('power', 18)}</button>
      </div>
    </div>
  </div>`;
}
