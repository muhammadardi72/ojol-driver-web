import { D, fmt, km1 } from '../state/store.js';
import { renderQrisSvg } from '../services/qrisService.js';
import { ic, hdr } from './icons.js';

export function renderDriverAuthView() {
  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <div style="width:56px;height:56px;border-radius:18px;background:#008848;color:#fff;display:inline-grid;place-items:center;margin-bottom:6px">
        ${ic('bike', 28)}
      </div>
      <div style="font-weight:800;font-size:20px">OJOL Driver Partner</div>
      <div class="sm muted">Terhubung Langsung ke App Customer · <b>ojol-driver-7a33a</b></div>
    </div>

    <div class="card">
      <div class="field"><label>Nama Mitra Driver</label><input class="inp" id="drv-name" type="text" value="${D.driverName}"></div>
      <div class="field"><label>Email Akun & Dompet Terpadu OJOL Pay</label><input class="inp" id="drv-email" type="email" value="${D.driverEmail}"></div>
      <div class="field"><label>Plat Nomor Kendaraan</label><input class="inp" id="drv-plate" type="text" value="${D.driverPlate}"></div>
      <button class="btn" data-act="drv-login">Masuk & Aktifkan Radar Order</button>
    </div>
  </div>`;
}

export function renderRadarView() {
  return `
  <div>
    <div class="drv-hero">
      <div class="between-h">
        <div>
          <span class="chip" style="background:rgba(255,255,255,.2);color:#fff">Tier ${D.driverTier}</span>
          <div style="font-size:17px;font-weight:800;margin-top:4px">${D.driverName}</div>
          <div class="sm" style="opacity:.9">${D.driverPlate}</div>
        </div>
        <button class="online-pill ${D.online ? 'on' : 'off'}" data-act="toggle-online">
          <span class="live-badge"></span>
          <span>${D.online ? 'ON BID' : 'OFFLINE'}</span>
        </button>
      </div>

      <div class="between-h" style="margin-top:14px;background:rgba(0,0,0,.18);padding:10px 12px;border-radius:16px">
        <div>
          <div style="font-size:11px;opacity:.85">Dompet Digital Terpadu</div>
          <strong class="num" style="font-size:16px">${fmt(D.walletSaldo)}</strong>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn sm" style="background:#fff;color:#008848" data-act="open-topup-sheet">+ Top Up QRIS</button>
        </div>
      </div>
    </div>

    <div class="body pad">
      ${D.activeOrder && D.activeOrder.dispatchStatus !== 'completed' && D.activeOrder.dispatchStatus !== 'cancelled' ? `
        <div class="card" style="border-color:var(--brand);border-width:1.5px;background:var(--brand-soft)">
          <div class="between-h">
            <div>
              <span class="chip ok">Order Berjalan #${D.activeOrder.id}</span>
              <div style="font-weight:800;margin-top:4px">${D.activeOrder.kind}</div>
            </div>
            <button class="btn sm" data-act="go" data-v="active">Buka Order</button>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="between-h">
          <h2>Order Masuk dari App Customer (${D.incomingOrders.length})</h2>
          <span class="chip ok">Real-Time</span>
        </div>

        ${!D.online ? `
          <div class="sm muted">Aktifkan status <b>ON BID</b> di kanan atas untuk menerima pesanan pelanggan.</div>
        ` : D.incomingOrders.length === 0 ? `
          <div style="text-align:center;padding:18px 8px">
            <div class="radar-pulse">${ic('navi', 24)}</div>
            <div style="font-weight:700;margin-top:10px">Menunggu Pesanan Customer...</div>
            <div class="sm muted">Begitu pelanggan memesan di App Customer, order langsung muncul di sini.</div>
          </div>
        ` : D.incomingOrders.map(o => {
          const isRecipientQris = o.payFixed === 'qris' && o.qrisPayer === 'recipient';
          return `
            <div class="card" style="background:var(--surface-2);margin-top:8px">
              <div class="between-h">
                <span class="chip ok">${o.svc.toUpperCase()}</span>
                <span class="chip ${o.payFixed === 'qris' ? 'blue' : 'sun'}">
                  ${o.payFixed === 'qris' ? (isRecipientQris ? 'QRIS PENERIMA (SETELAH FOTO)' : 'QRIS LUNAS PENGIRIM') : 'TUNAI'}
                </span>
              </div>
              <div style="font-weight:800;font-size:14px;margin-top:6px">${o.kind}</div>
              <div class="sm muted" style="margin-top:2px">Pelanggan: <b>${o.customerName}</b> · Jarak ${km1(o.km)} km</div>
              <div class="between-h" style="margin-top:8px">
                <div>
                  <div class="sm muted">Ongkos + Bonus</div>
                  <strong class="num" style="font-size:15px;color:var(--brand)">${fmt((o.fare || 0) + (o.bonus || 0))}</strong>
                </div>
                <button class="btn sm" data-act="accept-order" data-v="${o.id}">Ambil Order</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  </div>`;
}

export function renderActiveDriverOrderView() {
  const o = D.activeOrder;
  if (!o) {
    return hdr('Order Aktif', { back: 'radar' }) + `<div class="body pad"><div class="card">Belum ada order aktif.</div></div>`;
  }

  const isRecipientQris = o.payFixed === 'qris' && o.qrisPayer === 'recipient';

  return hdr(`Order #${o.id}`, { back: 'radar' }) + `
  <div class="body pad">
    <div class="card">
      <div class="between-h">
        <span class="chip ok">${o.dispatchStatus.toUpperCase()}</span>
        <strong class="num" style="font-size:15px;color:var(--brand)">${fmt(o.totalPayable || o.fare)}</strong>
      </div>
      <div style="font-weight:800;font-size:15px;margin-top:6px">${o.kind}</div>
      <div class="sm muted">Pemesan: <b>${o.customerName}</b> (${o.customerPhone || '-'})</div>

      <div class="row" style="margin-top:10px">
        <button class="btn sm ghost" data-act="open-chat">${ic('chat', 15)} Chat Pelanggan</button>
        <button class="btn sm blue" data-act="sim-move-gps">${ic('navi', 15)} Update GPS Live</button>
      </div>
    </div>

    ${o.dispatchStatus === 'assigned' ? `
      <div class="card">
        <h2>Langkah 1 · Menuju Titik Jemput</h2>
        <div class="sm muted" style="margin-bottom:8px">Konfirmasi setelah tiba di titik penjemputan / restoran / pengirim.</div>
        <button class="btn" data-act="drv-arrived">Saya Sudah Tiba di Titik Jemput</button>
      </div>
    ` : ''}

    ${o.dispatchStatus === 'arrived_pickup' ? `
      <div class="card">
        <h2>Langkah 2 · Verifikasi & Foto Bukti Barang/Order</h2>
        <div class="sm muted" style="margin-bottom:8px">
          ${isRecipientQris
            ? 'Pesanan ini menggunakan <b>QRIS Dibayar Penerima</b>. Ambil foto bukti barang terlebih dahulu untuk memunculkan kode QRIS penagihan.'
            : 'Ambil foto bukti pengambilan paket / konfirmasi keberangkatan.'}
        </div>
        <button class="btn blue" data-act="drv-photo-barang">
          ${ic('check', 17)} ${isRecipientQris ? 'Foto Barang & Munculkan QRIS Penerima' : 'Foto Bukti & Mulai Pengantaran'}
        </button>
      </div>
    ` : ''}

    ${o.dispatchStatus === 'in_transit' ? `
      ${isRecipientQris ? `
        <div class="card" style="border-color:var(--blue);border-width:1.5px">
          <div class="between-h">
            <h2>QRIS Pembayaran Penerima Barang</h2>
            <span class="chip ${o.qrisPaid ? 'ok' : 'blue'}">${o.qrisPaid ? 'SUDAH DIBAYAR' : 'SIAP DISCAN PENERIMA'}</span>
          </div>
          <div class="sm muted">Tunjukkan kode QRIS dinamis ini kepada penerima paket di titik antar:</div>
          <div class="qris-panel" style="margin-top:8px">
            <div style="font-size:21px;font-weight:800;color:var(--brand)" class="num">${fmt(o.totalPayable || o.fare)}</div>
            ${o.qrisPayload ? renderQrisSvg(o.qrisPayload, 205) : ''}
            <div class="qris-code-raw">${o.qrisPayload || ''}</div>
          </div>
          ${!o.qrisPaid ? `
            <button class="btn blue" style="margin-top:9px" data-act="drv-confirm-recipient-qris">
              ${ic('check', 17)} Konfirmasi Penerima Sudah Bayar QRIS
            </button>
          ` : ''}
        </div>
      ` : ''}

      <div class="card">
        <h2>Langkah 3 · Penyelesaian Pengantaran</h2>
        <button class="btn" ${isRecipientQris && !o.qrisPaid ? 'disabled' : ''} data-act="drv-complete-order">
          ${isRecipientQris && !o.qrisPaid ? 'Selesaikan Pembayaran QRIS Penerima Dulu' : 'Selesaikan Order & Terima Penghasilan'}
        </button>
      </div>
    ` : ''}
  </div>`;
}

export function renderDriverWalletView() {
  return hdr('Dompet Digital Terpadu · OJOL Pay', { back: 'radar' }) + `
  <div class="body pad">
    <div class="card" style="background:linear-gradient(135deg,#065F46,#00AA5B);color:#fff;border:0">
      <div class="between-h">
        <span class="chip" style="background:rgba(255,255,255,.2);color:#fff">${ic('shield', 13)} Unified Ledger · SHA-256</span>
        <span class="sm" style="opacity:.85">${D.walletId}</span>
      </div>
      <div style="margin-top:10px;font-size:11.5px;opacity:.88">Saldo Terpadu (Sinkron dengan App Customer)</div>
      <div class="num" style="font-size:28px;font-weight:800;margin-top:2px">${fmt(D.walletSaldo)}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn sm" style="background:#fff;color:#008848" data-act="open-topup-sheet">+ Top Up via QRIS</button>
        <button class="btn sm" style="background:rgba(255,255,255,.2);color:#fff" data-act="sheet" data-v="pin-setup">Atur PIN Keamanan</button>
      </div>
    </div>

    <div class="card">
      <h2>Mutasi Saldo Terpadu</h2>
      ${D.walletLedger.length ? D.walletLedger.map(tx => `
        <div class="li">
          <span class="ico" style="background:${tx.direction === 'CREDIT' ? 'var(--brand-soft)' : 'var(--danger-bg)'};color:${tx.direction === 'CREDIT' ? 'var(--brand)' : 'var(--danger)'}">
            ${ic(tx.direction === 'CREDIT' ? 'plus' : 'minus', 16)}
          </span>
          <span class="t">
            <b>${tx.title}</b>
            <span>Ref: ${tx.txId || '-'}</span>
          </span>
          <strong class="num" style="color:${tx.direction === 'CREDIT' ? 'var(--brand)' : 'var(--danger)'}">
            ${tx.direction === 'CREDIT' ? '+' : '-'}${fmt(tx.amount)}
          </strong>
        </div>
      `).join('') : '<div class="sm muted">Belum ada mutasi baru di sesi ini.</div>'}
    </div>
  </div>`;
}

export function renderDriverSheets(name) {
  if (name === 'topup-qris') {
    const sess = D.activeTopupSession;
    return `
      <div class="between-h">
        <h3>Top Up Dompet Digital Terpadu</h3>
        <span class="chip ok">Metode QRIS</span>
      </div>
      <div class="sm muted">Pilih nominal top-up untuk memunculkan QRIS dinamis:</div>
      <div class="chips">
        ${[25000, 50000, 100000, 250000, 500000].map(nom => `
          <button class="pick ${D.topupNominal === nom ? 'on' : ''}" data-act="pick-topup-nominal" data-v="${nom}">
            ${fmt(nom)}
          </button>
        `).join('')}
      </div>
      ${sess ? `
        <div class="qris-panel" style="margin-top:6px">
          <span class="chip blue">QRIS Top-Up Aktif · ${sess.txId}</span>
          <div style="font-size:21px;font-weight:800;color:var(--brand)" class="num">${fmt(sess.amount)}</div>
          ${renderQrisSvg(sess.qrisPayload, 200)}
          <div class="qris-code-raw">${sess.qrisPayload}</div>
          <button class="btn" data-act="confirm-topup-paid">
            ${ic('check', 17)} Konfirmasi QRIS Top-Up Dibayar
          </button>
        </div>
      ` : `
        <button class="btn" style="margin-top:6px" data-act="generate-topup-qris">
          ${ic('qr', 17)} Tampilkan Kode QRIS · ${fmt(D.topupNominal)}
        </button>
      `}
    `;
  }

  if (name === 'pin-setup') {
    return `
      <h3>Atur PIN Keamanan Dompet Terpadu</h3>
      <div class="field"><label>PIN Baru (6 Digit)</label><input class="inp" id="drv-new-pin" type="password" maxlength="6" placeholder="123456"></div>
      <button class="btn" data-act="save-drv-pin">Simpan PIN Terenkripsi</button>
    `;
  }

  if (name === 'chat') {
    return `
      <h3>Chat dengan ${D.activeOrder?.customerName || 'Pelanggan'}</h3>
      <div class="chat-stream">
        ${D.chatMsgs.length ? D.chatMsgs.map(m => `
          <div class="bubble ${m.from}"><div>${m.text}</div></div>
        `).join('') : '<div class="sm muted">Kirim pesan langsung ke App Customer...</div>'}
      </div>
      <div class="row" style="gap:6px">
        <input class="inp grow" id="drv-chat-inp" type="text" placeholder="Tulis pesan untuk pelanggan...">
        <button class="btn sm" data-act="send-drv-chat">Kirim</button>
      </div>
    `;
  }
  return '';
}
