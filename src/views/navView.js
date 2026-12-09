import { S, SVC, fmt, km1, computeEffectiveFee } from '../state/store.js';
import { isDarkEffective } from '../services/mapService.js';
import { getGeofenceInfo } from '../services/gpsWakeLockService.js';
import { getChainedOrders } from '../services/rerouteChainedService.js';
import { ic } from './icons.js';

function formatDistLabel(meters) {
  if (meters === null || Number.isNaN(meters)) return 'Siap';
  return meters >= 1000 ? `${km1(meters / 1000)} km` : `${meters} m`;
}

function renderBatchCheckScreen(o, wp, isCashOrder, collectTotal) {
  const items = wp.items || [];
  const activeIdx = Math.min(S.activeBatchTabIdx || 0, Math.max(0, items.length - 1));
  const curItem = items[activeIdx] || items[0];
  const allPhotographed = items.every(it => it.photoTaken);
  const photographedCount = items.filter(it => it.photoTaken).length;
  const isPickup = wp.type === 'pickup';
  const isGoods = o.svc === 'instant';

  const headerTitle = wp.verifiedOutlet ? wp.outletName : wp.senderName;
  const subPhaseLabel = isPickup
    ? (items.length > 1 ? `Cek Pesanan Batch (${photographedCount}/${items.length} Foto)` : 'Cek & Foto Bukti Ambil')
    : (items.length > 1 ? `Serah Terima Batch (${photographedCount}/${items.length} Foto)` : 'Foto Bukti Serah Terima');

  const itemCountNum = curItem?.itemCount || 1;
  const itemUnitLabel = isGoods
    ? `${itemCountNum} ${itemCountNum > 1 ? 'koli / paket' : 'paket'}`
    : `${itemCountNum} ${itemCountNum > 1 ? 'item' : 'item'}`;

  return `
  <div class="batch-check-shell ${isDarkEffective() ? 'is-dark' : ''}">
    <div class="batch-top-bar">
      <button class="batch-icon-btn" data-act="batch-back-to-map" aria-label="Kembali ke Peta">${ic('back', 18)}</button>
      <div class="batch-hdr-info">
        <span class="batch-kicker">${subPhaseLabel}</span>
        <strong class="batch-outlet-title">${headerTitle}</strong>
      </div>
      <button class="batch-icon-btn" data-act="toggle-pickup-guideline" aria-label="Panduan Foto">?</button>
    </div>

    ${S.showPickupGuideline ? `
      <div class="batch-guideline-banner">
        <div class="between-h">
          <b>Panduan Foto ${isGoods ? 'Paket / Resi' : 'Struk & Kemasan'}</b>
          <button class="sm" style="background:none;border:none;color:var(--brand);font-weight:700;cursor:pointer" data-act="toggle-pickup-guideline">Tutup</button>
        </div>
        <div class="sm" style="margin-top:4px;line-height:1.45">
          1. Pastikan kode pesanan <b>#${curItem?.code || ''}</b> pada ${isGoods ? 'label resi / paket' : 'struk kasir / kantong'} terbaca jelas.<br>
          2. Jika order <b>Double / Batch</b>, ketuk tab kode berikutnya di atas untuk memotret masing-masing pesanan secara terpisah agar tidak tertukar.
        </div>
      </div>
    ` : ''}

    <div class="batch-pills-row" role="tablist">
      ${items.map((it, idx) => {
        const isSel = idx === activeIdx;
        return `
          <button class="batch-code-pill ${isSel ? 'active' : ''} ${it.photoTaken ? 'done' : ''}" data-act="select-batch-tab" data-v="${idx}">
            <span>${it.code}</span>
            ${it.photoTaken ? `<span class="pill-check-dot" title="Foto Terverifikasi">✓</span>` : `<span class="pill-pending-dot"></span>`}
          </button>
        `;
      }).join('')}
    </div>

    ${curItem ? `
      <div class="batch-order-meta">
        <div>
          <div class="batch-big-code"># ${curItem.code}</div>
          <div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap">
            <span class="batch-count-badge">${ic(isGoods ? 'box' : 'food', 12)} ${itemUnitLabel}</span>
            <span class="chip ${isCashOrder ? 'sun' : 'ok'}" style="font-size:10.5px">${isCashOrder ? `Tunai · Tagih ${fmt(curItem.itemPrice || collectTotal)}` : 'QRIS · Lunas'}</span>
          </div>
          <div class="sm muted" style="margin-top:6px">${curItem.desc}</div>
        </div>
      </div>

      <div class="batch-customer-row">
        <div class="grow">
          <div class="sm muted">${isPickup ? 'Pemesan / Penerima' : 'Penerima di Titik Ini'}</div>
          <b style="font-size:15px">${curItem.recipient}</b>
        </div>
        <div class="row" style="gap:10px">
          <button class="batch-comm-btn" data-act="open-call" aria-label="Telepon">${ic('phone', 17)}</button>
          <button class="batch-comm-btn" data-act="sheet" data-v="chatpax" aria-label="Chat">
            ${ic('chat', 17)}
            ${curItem.unreadChat ? `<span class="batch-unread-badge">${curItem.unreadChat}</span>` : ''}
          </button>
        </div>
      </div>

      <div class="batch-photo-card">
        <div class="between-h" style="margin-bottom:10px">
          <b style="font-size:14px">${isPickup ? (isGoods ? 'Foto Paket & Resi' : 'Foto Bukti Ambil (Struk)') : 'Foto Bukti Serah Terima'}</b>
          <button class="batch-guide-link" data-act="toggle-pickup-guideline">Panduan Foto</button>
        </div>

        ${curItem.photoTaken ? `
          <div class="batch-photo-preview">
            <img src="${curItem.photoDataUrl}" alt="Bukti Foto ${curItem.code}" />
            <button class="batch-trash-btn" data-act="delete-batch-photo" data-v="${curItem.id}" title="Hapus & Foto Ulang" aria-label="Hapus Foto">
              ${ic('trash', 16)}
            </button>
            <div class="batch-photo-stamp">
              <span>✓ Terverifikasi · #${curItem.code}</span>
              <span>${curItem.photoTime || 'Baru saja'}</span>
            </div>
          </div>
        ` : `
          <div class="batch-photo-empty">
            <div class="batch-cam-ring">${ic('camera', 28)}</div>
            <b>Belum ada foto untuk #${curItem.code}</b>
            <div class="sm muted" style="text-align:center;max-width:250px">
              ${isGoods ? 'Foto paket beserta label resi/kode pengiriman sebelum dibawa.' : 'Foto struk kasir atau kemasan makanan yang bertuliskan kode pesanan.'}
            </div>
            <div class="row" style="gap:8px;margin-top:6px;width:100%">
              <label class="btn" style="flex:1;cursor:pointer;margin:0">
                ${ic('camera', 16)} Buka Kamera
                <input type="file" accept="image/*" capture="environment" data-batch-file="${curItem.id}" style="display:none" />
              </label>
              <button class="btn ghost" style="flex:1" data-act="capture-batch-sim" data-v="${curItem.id}">
                Simulasi Foto Struk
              </button>
            </div>
          </div>
        `}
      </div>
    ` : ''}

    <div class="batch-bottom-dock">
      ${allPhotographed ? `
        <div class="batch-slide-track" id="batch-slide-track">
          <div class="batch-slide-fill" id="batch-slide-fill"></div>
          <div class="batch-slide-thumb" id="batch-slide-thumb" role="slider" aria-label="Geser untuk Konfirmasi Ambil" tabindex="0">
            <span>»</span>
          </div>
          <button class="batch-slide-label" data-act="confirm-wp">
            ${isPickup
              ? (items.length > 1 ? `Geser / Ketuk · Ambil ${items.length} Pesanan` : 'Geser / Ketuk · Ambil Order')
              : 'Geser / Ketuk · Selesaikan Serah Terima'}
          </button>
        </div>
      ` : `
        <button class="btn sun" disabled style="opacity:.75">
          Lengkapi Foto (${photographedCount}/${items.length} Pesanan Selesai Difoto)
        </button>
      `}
    </div>
  </div>`;
}

export function renderNavView() {
  const o = S.order;
  if (!o) return '';
  const effectiveFee = computeEffectiveFee(o.fee, o.fare);
  const netIncome = o.fare + o.bonus - effectiveFee;
  const isCashOrder = o.payFixed === 'cash';
  const collectTotal = o.fare + effectiveFee;
  const gf = getGeofenceInfo(o);
  const chained = getChainedOrders();
  const speedVal = S.simRunning
    ? Math.round(34 + Math.sin(S.simProgress * Math.PI) * 14)
    : (S.gpsSpeedKmh || 0);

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

    if (o.wpPhase === 'arrived_photo' || o.wpPhase === 'ready_to_confirm') {
      return renderBatchCheckScreen(o, wp, isCashOrder, collectTotal);
    }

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
      : `<div class="pay-banner qris"><span>QRIS Non-Tunai · Lunas di App Customer</span><span>Tinggal Foto & Taruh</span></div>`;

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

      <div class="hero-stop-card">
        <b style="font-size:13.5px">${isPickup ? o.f[0] : o.t[0]}</b>
        <div class="sm muted">${isPickup ? o.f[1] : o.t[1]}</div>
        <div class="row" style="justify-content:space-between;margin-top:2px">
          <div class="net-income-pill num">Diterima Bersih: ${fmt(netIncome)}</div>
          <span class="chip ${isCashSingle ? 'sun' : 'blue'}">${isCashSingle ? 'TUNAI (Cash)' : 'QRIS Non-Tunai'}</span>
        </div>
        ${isCashSingle
          ? `<div class="pay-banner cash"><span>TUNAI · Tagih Langsung ke Penumpang</span><span class="num">${fmt(collectSingle)}</span></div>`
          : `<div class="pay-banner qris"><span>QRIS Non-Tunai · Lunas di App Customer</span><span>Tinggal Foto & Taruh</span></div>`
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
