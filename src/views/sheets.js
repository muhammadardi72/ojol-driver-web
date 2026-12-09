import { S, DRV_COORDS, TIERS, fmt, km1, pad2, getCurrentTier, computeEffectiveFee } from '../state/store.js';
import { renderQrisSvg, DANA_MERCHANT_PROFILE } from '../services/qrisService.js';
import { ic } from './icons.js';

export const SHEETS = {

  'fair-charter'() {
    return `
      <div class="between-h">
        <h3>Piagam Keadilan Ekosistem</h3>
        <span class="chip ok">95%+ Hak Mitra</span>
      </div>
      <div class="hero-stop-card">
        <b>1. Potongan Platform Maksimal 5% (Bukan 20%–30%)</b>
        <div class="sm muted">95% hingga 97,5% tarif perjalanan langsung menjadi hak mitra. Tip pelanggan 100% milik mitra tanpa potongan sepeser pun.</div>
      </div>
      <div class="hero-stop-card">
        <b>2. Bebas Tolak Order Tanpa Penalti & Tanpa Anyep Buatan</b>
        <div class="sm muted">Mitra punya kendali penuh memilih jarak dan layanan. Tidak ada penurunan prioritas atau hukuman algoritma karena menolak order yang tidak sesuai.</div>
      </div>
      <div class="hero-stop-card">
        <b>3. Bukti Foto & Audit Trail Anti-Manipulasi</b>
        <div class="sm muted">Setiap serah terima makanan/barang tercatat dengan stempel waktu, koordinat, dan kode acak agar mitra terlindungi dari klaim sepihak.</div>
      </div>
      <button class="btn" data-act="close">Mengerti & Lanjutkan</button>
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
    const net = inc.fare + inc.bonus - computeEffectiveFee(inc.fee, inc.fare);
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

  'withdraw'() {
    const kp = S.kycProfile || {};
    return `
      <div class="between-h">
        <h3>Cairkan ke ATM / E-Wallet</h3>
        <span class="chip ok num">Saldo ${fmt(S.saldo)}</span>
      </div>
      <div class="sm muted">Pilih tujuan pencairan saldo ke rekening ATM/Bank atau E-Wallet aktif.</div>

      <div class="field" style="margin-top:8px">
        <label>Tujuan Bank / E-Wallet</label>
        <select class="inp" id="wd-provider">
          <option value="DANA E-Wallet">DANA E-Wallet (Utama)</option>
          <option value="OVO E-Wallet">OVO E-Wallet</option>
          <option value="GoPay E-Wallet">GoPay E-Wallet</option>
          <option value="BCA (ATM / Mobile)">BCA (ATM / Mobile)</option>
          <option value="BRI (ATM / BRImo)">BRI (ATM / BRImo)</option>
          <option value="Mandiri (ATM / Livin)">Mandiri (ATM / Livin)</option>
          <option value="BNI (ATM / wondr)">BNI (ATM / wondr)</option>
          <option value="Bank DKI">Bank DKI (BPD)</option>
          <option value="Bank BJB (Jabar Banten)">Bank BJB (Jabar Banten · BPD)</option>
          <option value="Bank Jateng">Bank Jateng (BPD)</option>
          <option value="Bank Jatim">Bank Jatim (BPD)</option>
          <option value="Bank BPD DIY">Bank BPD DIY</option>
          <option value="Bank Sumut">Bank Sumut (BPD)</option>
          <option value="Bank Nagari (Sumbar)">Bank Nagari (Sumbar · BPD)</option>
          <option value="Bank Sumsel Babel">Bank Sumsel Babel (BPD)</option>
          <option value="Bank Kalsel">Bank Kalsel (BPD)</option>
          <option value="Bank Kaltimtara">Bank Kaltimtara (BPD)</option>
          <option value="Bank Sulselbar">Bank Sulselbar (BPD)</option>
          <option value="Bank BPD Bali">Bank BPD Bali</option>
        </select>
      </div>

      <div class="field">
        <label>Nomor Rekening / Nomor HP E-Wallet</label>
        <input class="inp" id="wd-account-no" type="text" placeholder="Contoh: 5270123456 atau 0812xxxx" value="${S.phone || ''}">
      </div>

      <div class="field">
        <label>Nama Pemilik Rekening / Akun (Sesuai KTP)</label>
        <input class="inp" id="wd-account-holder" type="text" placeholder="Nama lengkap sesuai KTP" value="${kp.namaKtp || S.name || ''}">
      </div>

      <div class="field">
        <label>Nominal Pencairan (Min. Rp 10.000)</label>
        <input class="inp" id="wd-amount" type="number" min="10000" step="5000" placeholder="Contoh: 50000" value="50000">
      </div>

      <div class="row" style="gap:8px">
        <button class="btn" style="flex:2" data-act="submit-withdraw">Ajukan Pencairan Saldo</button>
        <button class="btn ghost" style="flex:1" data-act="close">Batal</button>
      </div>
    `;
  },

  topup() {
    const opts = [10000, 25000, 50000, 100000, 250000];
    if (S.topupStep === 'qr') {
      const mm = pad2(Math.floor(S.qrisSeconds / 60));
      const ss = pad2(S.qrisSeconds % 60);
      const sess = S.activeTopupSession;
      const qrImg = sess?.qrImageDataUrl || '';
      const isLiveDp = sess?.isRealScannable;
      return `
      <div class="between-h">
        <h3>Scan QRIS Xendit</h3>
        <span class="chip ${isLiveDp ? 'ok' : 'sun'}">${isLiveDp ? 'QRIS Xendit Aktif' : 'Sandbox Preview'}</span>
      </div>
      <div class="qris-box">
        <div class="between-h" style="width:100%">
          <b style="font-size:13px">OJOL PAYMENT · ${sess?.txId || 'QRIS'}</b>
          <span class="chip sun num">Batas ${mm}:${ss}</span>
        </div>
        ${qrImg
          ? `<img src="${qrImg}" alt="Kode QRIS Xendit" style="width:220px;height:220px;border-radius:12px;border:1px solid #e2e8f0;background:#fff;padding:6px" />`
          : `<div class="sm muted" style="padding:36px 0">Membuat kode QRIS...</div>`
        }
        <div style="font-weight:900;font-size:20px" class="num">${fmt(sess?.amount || S.topupAmt)}</div>
        <div class="sm" style="color:#475569;text-align:center">
          ${isLiveDp
            ? 'Scan QR di atas lewat M-Banking / DANA / OVO / GoPay. Saldo OJOL Payment otomatis masuk setelah pembayaran terdeteksi.'
            : 'Mode Sandbox: Pasang XENDIT_SECRET_KEY di Vercel untuk menghasilkan QRIS asli yang bisa di-scan.'}
        </div>
      </div>
      <button class="btn blue" data-act="check-xendit-status">${ic('check', 16)} Cek Status Pembayaran Otomatis</button>
      <button class="btn green" data-act="confirm-topup-qris">${ic('check', 16)} Konfirmasi Masuk Dompet (Simulasi Bayar)</button>
      <button class="btn ghost" data-act="back-topup-select">Ganti Nominal</button>`;
    }
    return `
    <div class="between-h">
      <h3>Top Up OJOL Payment</h3>
      <span class="chip blue">Xendit QRIS</span>
    </div>
    <div class="sm muted">Pilih nominal cepat atau ketik nominal top-up sendiri:</div>
    <div class="chips">${opts.map(v => `<button class="pick ${S.topupAmt === v ? 'on' : ''}" data-act="pick-topup" data-v="${v}">${fmt(v)}</button>`).join('')}</div>
    <div class="field" style="margin-top:8px">
      <label>Atau Ketik Nominal Sendiri (Min. Rp 1.500)</label>
      <input class="inp num" id="custom-topup-amt" type="number" min="1500" step="500" value="${S.topupAmt}">
    </div>
    <button class="btn" data-act="generate-qris">Buat Kode QRIS Xendit (${fmt(S.topupAmt)})</button>`;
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
