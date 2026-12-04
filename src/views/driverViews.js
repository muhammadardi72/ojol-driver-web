import { D, DRIVER_TIERS, RINGTONES, fmt, km1 } from '../state/store.js';
import { renderQrisSvg } from '../services/qrisService.js';
import { ic, hdr } from './icons.js';

export function renderDriverAuthView() {
  return `
  <div class="auth-wrap">
    <div style="text-align:center">
      <span class="chip ok">KONSOL MITRA DRIVER</span>
      <h1 style="margin:8px 0 3px;font-size:20px">OJOL Driver Dispatch</h1>
      <div class="sm muted">Operasional Lapangan · Satu Dompet Terpadu · <b>ojol-driver-7a33a</b></div>
    </div>

    <div class="card">
      <div class="field"><label>Nama Mitra</label><input class="inp" id="drv-name" type="text" value="${D.driverName}"></div>
      <div class="field"><label>Email Akun & Dompet OJOL Pay</label><input class="inp" id="drv-email" type="email" value="${D.driverEmail}"></div>
      <div class="field"><label>Plat Nomor Kendaraan</label><input class="inp" id="drv-plate" type="text" value="${D.driverPlate}"></div>
      <button class="btn" data-act="drv-login">Masuk Konsol Driver</button>
    </div>
  </div>`;
}

export function renderRadarView() {
  const distOptions = [
    [5, '≤ 5 km'],
    [10, '≤ 10 km'],
    [15, '≤ 15 km'],
    [999, 'Semua Jarak']
  ];

  const filtered = D.incomingOrders.filter(o => Number(o.km || 3) <= D.maxDistanceKm);

  return `
  <div>
    <div class="radar-map-box">
      <div id="leaflet-radar"></div>
      <div class="map-hud-top">
        <button class="online-switch ${D.online ? 'on' : 'off'}" data-act="toggle-online">
          <span>●</span>
          <span>${D.online ? 'ON BID · AKTIF' : 'OFFLINE'}</span>
        </button>

        <div class="row" style="gap:6px">
          <button class="iconbtn glass" data-act="toggle-heading" title="Heading-up Map">${ic('navi', 16)}</button>
          <button class="iconbtn glass" data-act="toggle-theme" title="Tema Gelap/Terang">${ic(D.theme === 'dark' ? 'sun' : 'moon', 16)}</button>
        </div>
      </div>
    </div>

    <div class="body pad">
      <!-- One-Handed Quick Bar: Dompet Terpadu + Tujuan Saya -->
      <div class="card" style="padding:11px 13px">
        <div class="between-h">
          <div>
            <div class="sm muted">Saldo Dompet Terpadu</div>
            <strong class="num" style="font-size:15px;color:var(--brand)">${fmt(D.walletSaldo)}</strong>
          </div>
          <div class="row" style="gap:6px">
            <button class="btn sm ghost" data-act="go" data-v="wallet">Dompet</button>
            <button class="btn sm" data-act="open-topup-sheet">+ Top Up QRIS</button>
          </div>
        </div>

        <div style="height:1px;background:var(--line);margin:9px 0"></div>

        <div class="between-h">
          <div>
            <div class="sm"><b>Mode "Tujuan Saya"</b> · Searah rute pulang</div>
            <div class="sm muted">${D.tujuanSayaActive ? `Aktif ke: <b>${D.tujuanSayaLabel}</b>` : 'Nonaktif — menerima semua arah'}</div>
          </div>
          <button class="btn sm ${D.tujuanSayaActive ? 'blue' : 'ghost'}" data-act="toggle-tujuan-saya">
            ${D.tujuanSayaActive ? 'Aktif' : 'Set Tujuan'}
          </button>
        </div>

        <div class="chips" style="margin-top:9px">
          ${distOptions.map(([val, lbl]) => `
            <button class="pick ${D.maxDistanceKm === val ? 'on' : ''}" data-act="set-dist-filter" data-v="${val}">${lbl}</button>
          `).join('')}
        </div>
      </div>

      ${D.activeOrder && D.activeOrder.dispatchStatus !== 'completed' && D.activeOrder.dispatchStatus !== 'cancelled' ? `
        <div class="card" style="border-color:var(--brand);border-width:1.5px;background:var(--brand-soft)">
          <div class="between-h">
            <div>
              <span class="chip ok">ORDER SEDANG BERJALAN · #${D.activeOrder.id}</span>
              <div style="font-weight:800;margin-top:3px">${D.activeOrder.kind}</div>
            </div>
            <button class="btn sm" data-act="go" data-v="active">Buka Konsol</button>
          </div>
        </div>
      ` : ''}

      <div class="card">
        <div class="between-h">
          <h2>Radar Order Masuk (${filtered.length})</h2>
          <span class="chip ok">Firestore Live</span>
        </div>

        ${!D.online ? `
          <div class="sm muted">Tekan tombol <b>OFFLINE</b> di atas untuk mengaktifkan radar order.</div>
        ` : filtered.length === 0 ? `
          <div class="sm muted" style="padding:10px 0">Belum ada order masuk dalam radius ${D.maxDistanceKm === 999 ? 'semua jarak' : D.maxDistanceKm + ' km'}. Coba buat order di App Customer.</div>
        ` : filtered.map(o => {
          const isRecipientQris = o.payFixed === 'qris' && o.qrisPayer === 'recipient';
          const payLabel = o.payFixed === 'qris'
            ? (isRecipientQris ? 'QRIS PENERIMA (SETELAH FOTO)' : 'QRIS LUNAS PENGIRIM')
            : 'TUNAI (CASH)';
          return `
            <div class="card" style="background:var(--surface-2);margin-top:8px">
              <div class="between-h">
                <span class="chip ok">${o.svc.toUpperCase()}</span>
                <span class="chip ${o.payFixed === 'qris' ? 'blue' : 'sun'}">${payLabel}</span>
              </div>
              <div style="font-weight:800;font-size:13.5px;margin-top:5px">${o.kind}</div>
              <div class="sm muted">Jarak ${km1(o.km)} km · Est. ${o.routeMin || 15} mnt</div>
              ${Array.isArray(o.waypoints) && o.waypoints.length ? `
                <div class="sm muted" style="margin-top:3px">Titik: ${o.waypoints.map(w => w.label).join(' → ')}</div>
              ` : ''}
              <div class="between-h" style="margin-top:8px">
                <div>
                  <div class="sm muted">Pendapatan Mitra</div>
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
    return hdr('Konsol Order Aktif', { back: 'radar' }) + `<div class="body pad"><div class="card">Tidak ada order aktif.</div></div>`;
  }

  const isRecipientQris = o.payFixed === 'qris' && o.qrisPayer === 'recipient';
  const stops = Array.isArray(o.waypoints) && o.waypoints.length ? o.waypoints : null;
  const currStop = stops ? stops[Math.min(D.stopIndex, stops.length - 1)] : null;
  const targetCoord = currStop ? currStop.coord : (o.dispatchStatus === 'in_transit' ? o.dCoord : o.pCoord);

  return hdr(`Order #${o.id}`, {
    back: 'radar',
    right: `<button class="iconbtn" data-act="open-chat">${ic('chat', 17)}</button>`
  }) + `
  <div>
    <div class="radar-map-box">
      <div id="leaflet-active"></div>
      <div class="map-hud-top">
        <span class="chip ok glass">${o.dispatchStatus.toUpperCase()}</span>
        <button class="btn sm blue" data-act="sim-move-gps">Simulasi Jalan GPS</button>
      </div>
    </div>

    <div class="body pad">
      <div class="card">
        <div class="between-h">
          <strong style="font-size:14px">${o.kind}</strong>
          <strong class="num" style="color:var(--brand)">${fmt(o.totalPayable || o.fare)}</strong>
        </div>
        <div class="sm muted">Pelanggan: <b>${o.customerName}</b> (${o.customerPhone || '-'})</div>

        ${stops ? `
          <div style="margin-top:8px">
            <div class="sm"><b>Urutan Titik (Multi-Stop / Food / Instant):</b></div>
            ${stops.map((wp, idx) => `
              <div class="li">
                <span class="chip ${idx === D.stopIndex ? 'ok' : ''}">Titik ${wp.pointNum}</span>
                <span class="t">
                  <b>${wp.label} · ${wp.senderName || ''}</b>
                  <span>${wp.addr}</span>
                </span>
                ${idx !== D.stopIndex ? `<button class="btn sm ghost" data-act="focus-stop" data-v="${idx}">Fokus</button>` : ''}
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="sm muted" style="margin-top:6px">
            Jemput: <b>${o.f?.[0] || '-'}</b><br>
            Tujuan: <b>${o.t?.[0] || '-'}</b>
          </div>
        `}
      </div>

      ${o.dispatchStatus === 'assigned' ? `
        <div class="card">
          <h2>Eksekusi · Menuju Titik Jemput</h2>
          <button class="btn" data-act="drv-arrived">Konfirmasi Tiba di Titik Jemput</button>
        </div>
      ` : ''}

      ${o.dispatchStatus === 'arrived_pickup' ? `
        <div class="card">
          <h2>Eksekusi · Foto Bukti Barang / Pengambilan</h2>
          <div class="sm muted" style="margin-bottom:8px">
            ${isRecipientQris
              ? 'Order ini memakai <b>QRIS Dibayar Penerima</b>. Setelah foto barang diambil, QRIS otomatis muncul di layar ini untuk discan penerima.'
              : 'Ambil foto bukti barang/pengambilan untuk melanjutkan pengantaran.'}
          </div>
          <button class="btn blue" data-act="drv-photo-barang">
            ${ic('camera', 17)} ${isRecipientQris ? 'Foto Barang & Tampilkan QRIS Penerima' : 'Ambil Foto Bukti & Mulai Antar'}
          </button>
        </div>
      ` : ''}

      ${o.dispatchStatus === 'in_transit' ? `
        ${isRecipientQris ? `
          <div class="card" style="border-color:var(--blue);border-width:1.5px">
            <div class="between-h">
              <h2>QRIS Pembayaran Penerima Barang</h2>
              <span class="chip ${o.qrisPaid ? 'ok' : 'blue'}">${o.qrisPaid ? 'LUNAS' : 'AKTIF DI DRIVER'}</span>
            </div>
            <div class="sm muted">Tunjukkan kode QRIS dinamis ini kepada penerima saat serah terima:</div>
            <div class="qris-panel" style="margin-top:8px">
              <div style="font-size:21px;font-weight:800;color:var(--brand)" class="num">${fmt(o.totalPayable || o.fare)}</div>
              ${o.qrisPayload ? renderQrisSvg(o.qrisPayload, 200) : ''}
              <div class="qris-code-raw">${o.qrisPayload || ''}</div>
            </div>
            ${!o.qrisPaid ? `
              <button class="btn blue" style="margin-top:8px" data-act="drv-confirm-recipient-qris">
                ${ic('check', 16)} Konfirmasi Penerima Sudah Bayar QRIS
              </button>
            ` : ''}
          </div>
        ` : ''}

        <div class="card">
          <h2>Selesaikan Pengantaran</h2>
          <button class="btn" ${isRecipientQris && !o.qrisPaid ? 'disabled' : ''} data-act="drv-complete-order">
            ${isRecipientQris && !o.qrisPaid ? 'Menunggu Konfirmasi QRIS Penerima' : 'Selesaikan Order & Masuk ke Dompet'}
          </button>
        </div>
      ` : ''}
    </div>
  </div>`;
}

export function renderDriverWalletView() {
  return hdr('Dompet Digital Terpadu · OJOL Pay', { back: 'radar' }) + `
  <div class="body pad">
    <div class="card" style="background:linear-gradient(135deg,#065F46,#009E54);color:#fff;border:0">
      <div class="between-h">
        <span class="chip" style="background:rgba(255,255,255,.2);color:#fff">${ic('shield', 13)} Unified Ledger · SHA-256</span>
        <span class="sm" style="opacity:.85">${D.walletId}</span>
      </div>
      <div style="margin-top:10px;font-size:11.5px;opacity:.88">Saldo Terpadu (Satu Kesatuan App Driver & Customer)</div>
      <div class="num" style="font-size:28px;font-weight:800;margin-top:2px">${fmt(D.walletSaldo)}</div>
      <div class="row" style="margin-top:12px">
        <button class="btn sm" style="background:#fff;color:#065F46" data-act="open-topup-sheet">+ Top Up via QRIS</button>
        <button class="btn sm" style="background:rgba(255,255,255,.2);color:#fff" data-act="sheet" data-v="pin-setup">Atur PIN</button>
      </div>
    </div>

    <div class="card">
      <h2>Riwayat Mutasi Dompet Terpadu</h2>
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
      `).join('') : '<div class="sm muted">Belum ada mutasi baru pada sesi ini.</div>'}
    </div>
  </div>`;
}

export function renderDriverAccountView() {
  return hdr('Profil Mitra, Tier & Nada Panggilan', { back: 'radar' }) + `
  <div class="body pad">
    <div class="card">
      <div class="between-h">
        <div>
          <b style="font-size:15px">${D.driverName}</b>
          <div class="sm muted">${D.driverPlate} · ${D.driverEmail}</div>
        </div>
        <span class="chip ok">Tier ${D.driverTier} · ${D.driverPoints} pts</span>
      </div>
    </div>

    <div class="card">
      <h2>Tingkatan Driver & Benefit</h2>
      ${DRIVER_TIERS.map(t => `
        <div class="li">
          <span class="chip ${D.driverTier === t.name ? 'ok' : ''}">${t.name}</span>
          <span class="t">
            <b>Bonus ${t.bonusCut} (${t.minPts} pts)</b>
            <span>${t.perk}</span>
          </span>
        </div>
      `).join('')}
    </div>

    <div class="card">
      <h2>Nada Panggilan Order Masuk</h2>
      <div class="chips">
        ${RINGTONES.map(r => `
          <button class="pick ${D.ringtone === r.id ? 'on' : ''}" data-act="pick-ringtone" data-v="${r.id}">${r.label}</button>
        `).join('')}
      </div>
    </div>
  </div>`;
}

export function renderDriverSheets(name) {
  if (name === 'topup-qris') {
    const sess = D.activeTopupSession;
    return `
      <div class="between-h">
        <h3>Top Up Dompet Digital Terpadu</h3>
        <span class="chip ok">QRIS Dinamis</span>
      </div>
      <div class="sm muted">Pilih nominal top-up untuk memunculkan kode QRIS:</div>
      <div class="chips">
        ${[25000, 50000, 100000, 250000, 500000].map(nom => `
          <button class="pick ${D.topupNominal === nom ? 'on' : ''}" data-act="pick-topup-nominal" data-v="${nom}">${fmt(nom)}</button>
        `).join('')}
      </div>
      ${sess ? `
        <div class="qris-panel">
          <span class="chip blue">QRIS Top-Up · ${sess.txId}</span>
          <div style="font-size:21px;font-weight:800;color:var(--brand)" class="num">${fmt(sess.amount)}</div>
          ${renderQrisSvg(sess.qrisPayload, 200)}
          <div class="qris-code-raw">${sess.qrisPayload}</div>
          <button class="btn" data-act="confirm-topup-paid">
            ${ic('check', 16)} Konfirmasi QRIS Top-Up Dibayar
          </button>
        </div>
      ` : `
        <button class="btn" data-act="generate-topup-qris">
          ${ic('qr', 16)} Tampilkan Kode QRIS · ${fmt(D.topupNominal)}
        </button>
      `}
    `;
  }

  if (name === 'pin-setup') {
    return `
      <h3>Atur PIN Keamanan Dompet Terpadu</h3>
      <div class="field"><label>PIN Baru (6 Digit)</label><input class="inp" id="drv-new-pin" type="password" maxlength="6" placeholder="123456"></div>
      <button class="btn" data-act="save-drv-pin">Simpan PIN SHA-256</button>
    `;
  }

  if (name === 'chat') {
    return `
      <h3>Chat dengan ${D.activeOrder?.customerName || 'Pelanggan'}</h3>
      <div class="chat-stream">
        ${D.chatMsgs.length ? D.chatMsgs.map(m => `
          <div class="bubble ${m.from}"><div>${m.text}</div></div>
        `).join('') : '<div class="sm muted">Belum ada pesan. Kirim update posisi ke pelanggan...</div>'}
      </div>
      <div class="chips">
        ${['Saya sudah menuju titik jemput', 'Sudah tiba di lokasi ya Kak', 'Paket sudah saya foto & siap diantar'].map(t => `<button class="pick" data-act="send-drv-quick-chat" data-v="${t}">${t}</button>`).join('')}
      </div>
      <div class="row" style="gap:6px">
        <input class="inp grow" id="drv-chat-inp" type="text" placeholder="Ketik pesan...">
        <button class="btn sm" data-act="send-drv-chat">Kirim</button>
      </div>
    `;
  }
  return '';
}
