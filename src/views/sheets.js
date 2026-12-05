import { S, DRV_COORDS, TIERS, fmt, km1, pad2, getCurrentTier, computeEffectiveFee } from '../state/store.js';
import { renderQrisSvg, DANA_MERCHANT_PROFILE } from '../services/qrisService.js';
import { ic } from './icons.js';

export const SHEETS = {
  'customer-tester'() {
    const activeCustOrders = (S.customerOrdersHistory || []).slice(0, 5);
    return `
      <div class="between-h">
        <h3>Mode Uji App Customer</h3>
        <span class="chip ok">Firestore Live</span>
      </div>
      <div class="sm muted">Simulasikan order asli dari sisi <b>App Customer</b> ke antrean Firestore yang sama. Saldo <b>OJOL Payment</b> terikat pada akun <b>${S.email || 'Mitra'}</b>.</div>

      <div class="card" style="margin-top:8px;padding:10px 12px">
        <div class="between-h">
          <span class="sm"><b>Saldo OJOL Payment (Akun Aktif)</b></span>
          <b class="num" style="color:var(--brand)">${fmt(S.saldo)}</b>
        </div>
        <div class="sm muted" style="margin-top:2px">Wallet ID: <code>${S.walletId || 'w_ojol_unified_default'}</code></div>
      </div>

      <div class="field">
        <label>Pilih Skenario Order Pelanggan (Jabodetabek)</label>
        <div class="chips">
          <button class="pick" data-act="customer-create-order" data-idx="0">OJOL Bike · QRIS (Margonda)</button>
          <button class="pick" data-act="customer-create-order" data-idx="1">OJOL Food · QRIS (Tole Iskandar)</button>
          <button class="pick" data-act="customer-create-order" data-idx="2">OJOL Send · Tunai (Lenteng Agung)</button>
          <button class="pick" data-act="customer-create-order" data-idx="3">OJOL Car · OJOL Payment</button>
        </div>
      </div>

      ${activeCustOrders.length ? `
        <div class="card" style="padding:10px 12px;max-height:150px;overflow-y:auto">
          <div class="sm" style="margin-bottom:6px"><b>Riwayat Kiriman App Customer:</b></div>
          ${activeCustOrders.map(co => `
            <div class="li" style="padding:5px 0">
              <span class="chip blue">${co.id}</span>
              <span class="t"><b>${co.kind}</b> · ${co.payLabel || co.payFixed}</span>
              <span class="chip ok num">${fmt(co.fare)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <button class="btn ghost" data-act="close">Tutup</button>
    `;
  },

  'amap-config'() {
    return `
      <div class="between-h">
        <h3>Pengaturan AMap (AutoNavi)</h3>
        <span class="chip blue">Jabodetabek</span>
      </div>
      <div class="sm muted">AMap JS API Key & Security Code untuk peta HD dan navigasi belokan.</div>
      <div class="field" style="margin-top:8px">
        <label>AMap API Key</label>
        <input class="inp" id="amap-key-input" type="text" value="${S.amapKey || ''}">
      </div>
      <div class="field">
        <label>Security JS Code</label>
        <input class="inp" id="amap-sec-input" type="text" value="${S.amapSecurityJsCode || ''}">
      </div>
      <div class="row" style="gap:8px">
        <button class="btn" style="flex:2" data-act="save-amap-config">Simpan & Aktifkan AMap</button>
        <button class="btn ghost" style="flex:1" data-act="close">Tutup</button>
      </div>
    `;
  },

  'dest-direction'() {
    const dest = S.destination;
    if (!dest) return '<h3>Mode Tujuan Saya Belum Aktif</h3>';
    const info = S.destRouteInfo || { km: 5.4, min: 14, steps: ['Menghitung jalur tercepat menuju tujuan...'] };
    return `
      <div class="between-h">
        <h3>Arah Tujuan Saya</h3>
        <span class="chip blue">Rute Searah Aktif</span>
      </div>
      <div class="hero-stop-card">
        <b style="font-size:14px">${dest.name}</b>
        <div class="sm muted">${dest.addr}</div>
        <div class="row" style="justify-content:space-between;margin-top:6px">
          <span class="chip ok num">Jarak: ${km1(info.km)} km</span>
          <span class="chip sun num">Estimasi: ±${info.min} mnt</span>
        </div>
      </div>
      <div class="card" style="padding:10px 12px;max-height:190px;overflow-y:auto">
        <div class="sm" style="margin-bottom:6px"><b>Panduan Arah Jalan:</b></div>
        ${(info.steps || []).slice(0, 8).map((st, idx) => `
          <div class="li" style="padding:6px 0">
            <span class="chip ${idx === 0 ? 'blue' : ''}">${idx + 1}</span>
            <span class="t"><b>${st}</b></span>
          </div>
        `).join('')}
      </div>
      <div class="row" style="gap:8px">
        <button class="btn blue" style="flex:2" data-act="focus-dest-on-map">${ic('navi', 16)} Tampilkan Jalur di Peta</button>
        <button class="btn danger" style="flex:1" data-act="clear-dest-close">Matikan</button>
      </div>
    `;
  },

  incoming() {
    const inc = S.incomingOrder;
    if (!inc) return '<h3>Tidak ada order masuk</h3>';
    const isCash = inc.payFixed === 'cash';
    const net = inc.fare + inc.bonus - computeEffectiveFee(inc.fee);
    const firstLabel = inc.isMulti ? inc.waypoints[0].senderName : inc.f[0];
    const firstAddr = inc.isMulti ? inc.waypoints[0].addr : inc.f[1];
    const isChained = Boolean(S.order && S.order.status !== 'done');

    return `
      <div class="between-h">
        <span class="chip blue">${isChained ? 'Order Beruntun · Antrean' : 'Order Baru Masuk · Firestore'}</span>
        <span class="chip sun num">${S.incomingSec} detik</span>
      </div>
      <h3>${inc.kind}</h3>
      <div class="hero-stop-card">
        <b>Jemput: ${firstLabel}</b>
        <div class="sm muted">${firstAddr}</div>
        <div class="row" style="justify-content:space-between;margin-top:4px">
          <span class="net-income-pill num">Bersih: ${fmt(net)}</span>
          <span class="chip ${isCash ? 'sun' : 'blue'}">${isCash ? 'TUNAI (Cash)' : 'QRIS Non-Tunai'}</span>
        </div>
      </div>
      <div class="row" style="gap:8px">
        <button class="btn ghost" style="flex:1" data-act="decline-incoming">Lewati</button>
        <button class="btn green" style="flex:2" data-act="accept-incoming">${isChained ? 'Amankan ke Antrean' : 'Terima Order'}</button>
      </div>
    `;
  },

  camera() {
    const o = S.order;
    let title = 'Foto Bukti Pesanan';
    let sub = 'Pastikan kode pesanan & kemasan terlihat jelas';
    if (o && o.isMulti) {
      const wp = o.waypoints[o.wpIdx];
      const target = (wp && wp.items.find(it => it.id === o.activePhotoItem)) || (wp && wp.items.find(it => !it.photoTaken));
      if (target) {
        title = `Foto Kode # ${target.code}`;
        sub = `${target.desc} · Penerima: ${target.recipient}`;
      }
    }
    return `<h3>${title}</h3>
    <div class="sm muted">${sub}</div>
    <div class="cam-viewfinder"><div class="cam-frame">${ic('camera', 28)}</div></div>
    <button class="btn" data-act="capture-photo">${ic('camera', 16)} Simpan Foto Bukti & Audit</button>`;
  },

  'order-menu'() {
    const o = S.order;
    const canCancel = o && (o.isMulti ? (o.wpIdx === 0 && o.wpPhase === 'to_point') : o.status === 'to_pickup');
    return `<h3>Opsi Navigasi & Order</h3>
    <button class="btn line" data-act="ext-map">Buka di Apple Maps / Google Maps</button>
    <button class="btn ghost" data-act="sheet" data-v="chatpax">Buka Chat Pelanggan / Outlet</button>
    <button class="btn ghost" data-act="open-call">Panggilan Suara Gratis (VoIP)</button>
    <button class="btn danger" ${canCancel ? 'data-act="sheet" data-v="cancel-confirm"' : 'disabled'}>
      ${canCancel ? 'Batalkan Pesanan' : 'Batalkan Terkunci (Pesanan Sudah Diambil)'}
    </button>`;
  },

  'cancel-confirm'() {
    const reasons = [
      'Jarak jemput terlalu jauh',
      'Kendaraan / ban bermasalah',
      'Pelanggan / Outlet tidak merespons',
      'Alamat titik tidak ditemukan'
    ];
    return `<h3>Batalkan Orderan</h3>
    <div class="sm muted">Pilih alasan pembatalan order ini:</div>
    <div class="chips">
      ${reasons.map(r => `<button class="pick ${S.cancelReason === r ? 'on' : ''}" data-act="pick-cancel-reason" data-v="${r}">${r}</button>`).join('')}
    </div>
    <button class="btn danger" data-act="confirm-cancel-order">Konfirmasi Batalkan Order</button>
    <button class="btn ghost" data-act="close">Kembali ke Navigasi</button>`;
  },

  chatpax() {
    const o = S.order;
    const targetName = o ? (o.isMulti ? o.waypoints[o.wpIdx].senderName : o.f[0]) : 'Pelanggan';
    return `<h3>Chat Gratis · ${targetName}</h3>
    <div class="chat-stream" id="chat-stream">
      ${S.chatMsgs.map(m => `
        <div class="bubble ${m.from}">
          <div>${m.text}</div>
          <div style="font-size:9.5px;opacity:.75;text-align:right;margin-top:2px">${m.time} ${m.from === 'me' ? '✓✓' : ''}</div>
        </div>
      `).join('')}
    </div>
    <div class="chips">
      ${['Saya sudah di titik lokasi', 'Pesanan sedang diambil', 'Sebentar lagi tiba ya'].map(t => `<button class="pick" data-act="send-chat" data-v="${t}">${t}</button>`).join('')}
    </div>
    <div class="row" style="gap:6px">
      <input class="inp grow" id="chat-input" type="text" placeholder="Tulis pesan ke ${targetName}...">
      <button class="btn sm" data-act="send-chat-input">Kirim</button>
    </div>`;
  },

  voip() {
    const o = S.order;
    const targetName = o ? (o.isMulti ? o.waypoints[o.wpIdx].senderName : o.f[0]) : 'Pelanggan';
    const mm = pad2(Math.floor(S.callSec / 60));
    const ss = pad2(S.callSec % 60);
    return `<div class="voip-card">
      <span class="chip ok">Panggilan Gratis VoIP OJOL</span>
      <div class="avatar lg">${targetName.slice(0, 2).toUpperCase()}</div>
      <div>
        <div style="font-weight:800;font-size:16px">${targetName}</div>
        <div class="num" style="font-size:13px;opacity:.8;margin-top:2px">Terhubung · ${mm}:${ss}</div>
      </div>
      <div class="voip-btns">
        <button class="voip-btn ${S.callMuted ? 'on' : ''}" data-act="toggle-mute" title="Bisukan">${ic('micOff', 19)}</button>
        <button class="voip-btn ${S.callSpeaker ? 'on' : ''}" data-act="toggle-speaker" title="Speaker">${ic('volume', 19)}</button>
        <button class="voip-btn end" data-act="end-call" title="Tutup Telepon">${ic('phone', 19)}</button>
      </div>
    </div>`;
  },

  topup() {
    const opts = [20000, 50000, 100000, 200000];
    if (S.topupStep === 'qr') {
      const mm = pad2(Math.floor(S.qrisSeconds / 60));
      const ss = pad2(S.qrisSeconds % 60);
      return `<h3>Scan Kode QRIS</h3>
      <div class="qris-box">
        <div class="between-h" style="width:100%">
          <b style="font-size:13px">QRIS OJOL MITRA</b>
          <span class="chip sun num">Batas ${mm}:${ss}</span>
        </div>
        <svg width="160" height="160" viewBox="0 0 160 160" aria-label="Kode QRIS">
          <rect width="160" height="160" fill="#fff"/>
          <rect x="12" y="12" width="38" height="38" fill="none" stroke="#111" stroke-width="6"/>
          <rect x="22" y="22" width="18" height="18" fill="#111"/>
          <rect x="110" y="12" width="38" height="38" fill="none" stroke="#111" stroke-width="6"/>
          <rect x="120" y="22" width="18" height="18" fill="#111"/>
          <rect x="12" y="110" width="38" height="38" fill="none" stroke="#111" stroke-width="6"/>
          <rect x="22" y="120" width="18" height="18" fill="#111"/>
          <path d="M62 16h12v12H62zm24 0h12v24H86zM62 40h12v12H62zM16 62h24v12H16zm36 0h12v24H52zm24 12h24v12H76zm36-12h12v24h-12zm24 12h12v12h-12zM62 96h12v12H62zm24 12h12v24H86zm24-12h24v12h-24zm12 24h24v12h-24zM62 132h12v16H62z" fill="#111"/>
        </svg>
        <div style="font-weight:800;font-size:16px" class="num">${fmt(S.topupAmt)}</div>
        <div class="sm" style="color:#555">NMID: ID1026889044120 · a.n. OJOL Mitra Indonesia</div>
      </div>
      <button class="btn green" data-act="confirm-topup-qris">${ic('check', 16)} Saya Sudah Bayar (Verifikasi)</button>
      <button class="btn ghost" data-act="back-topup-select">Ganti Nominal</button>`;
    }
    return `<h3>Top Up Saldo via QRIS</h3>
    <div class="sm muted">Pilih nominal pengisian saldo mitra:</div>
    <div class="chips">${opts.map(v => `<button class="pick ${S.topupAmt === v ? 'on' : ''}" data-act="pick-topup" data-v="${v}">${fmt(v)}</button>`).join('')}</div>
    <button class="btn" data-act="generate-qris">Buat Kode QRIS (${fmt(S.topupAmt)})</button>`;
  },

  tiers() {
    const cur = getCurrentTier();
    return `<h3>Tingkatan Golongan Mitra</h3>
    ${TIERS.map(t => `
      <div class="hero-stop-card" style="${t.name === cur.name ? 'border-color:var(--brand);border-width:1.5px' : ''}">
        <div class="between-h">
          <b>${t.name}</b>
          <span class="chip ${t.name === cur.name ? 'blue' : ''}">${t.name === cur.name ? 'Golongan Aktif' : `Min. ${t.minOrders} Order`}</span>
        </div>
        <div class="sm muted">${t.bonusText}</div>
      </div>
    `).join('')}`;
  },

  notif() {
    return `<h3>Status Sistem (Tahap 1 – 5)</h3>
    <div class="hero-stop-card"><b>Tahap 1–3 · Dispatch, GPS Live & Auto Re-Route</b><div class="sm muted">Antrean order Firestore real-time, geofence 50m dengan alert suara/getar, rute ulang otomatis, dan antrean beruntun aktif.</div></div>
    <div class="hero-stop-card"><b>Tahap 4–5 · Audit Trail, Settlement & Offline PWA</b><div class="sm muted">Golongan ${getCurrentTier().name} · ${S.pendingSyncCount} catatan offline antre sync · Service Worker PWA siap install.</div></div>`;
  }
};
