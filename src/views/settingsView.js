import { S, RINGTONES, rt, getCurrentTier, getNextTier } from '../state/store.js';
import { hdr, ic, sw } from './icons.js';

export function renderSettingsView() {
  const tier = getCurrentTier();
  const nextTier = getNextTier();
  const ordPct = nextTier ? Math.min(100, Math.round((S.lifetimeOrders / nextTier.minOrders) * 100)) : 100;
  const hrPct = nextTier ? Math.min(100, Math.round((S.onlineHours / nextTier.minHours) * 100)) : 100;

  return hdr('Akun & Pengaturan') + `
  <div class="body pad">
    <div class="card">
      <div class="row">
        <div class="avatar lg">${S.name.slice(0, 2).toUpperCase()}</div>
        <div class="grow">
          <div class="row" style="gap:6px"><b style="font-size:15px">${S.name}</b><span class="chip blue">${tier.name}</span></div>
          <div class="sm muted">${S.plate} · ★ ${rt(S.rating)} · ${S.email}</div>
          <div class="sm muted">GPS: ${S.gpsLiveActive ? `Live (±${S.gpsAccuracyM}m)` : 'Siaga'} · Wake Lock: ${S.wakeLockActive ? 'Aktif' : (S.keepScreenOn ? 'Siaga' : 'Nonaktif')} · ${S.networkOnline ? 'Online' : 'Offline Mode'}</div>
        </div>
      </div>
      <div class="rate-grid">
        <div class="rate-box"><small>Hemat & Standar</small><strong class="num">${S.rates.bike.take}%</strong><small>Cancel ${S.rates.bike.cancel}%</small></div>
        <div class="rate-box"><small>Food</small><strong class="num">${S.rates.food.take}%</strong><small>Cancel ${S.rates.food.cancel}%</small></div>
        <div class="rate-box"><small>Instant</small><strong class="num">${S.rates.instant.take}%</strong><small>Cancel ${S.rates.instant.cancel}%</small></div>
      </div>
    </div>

    <div class="card">
      <div class="between-h">
        <div>
          <small class="muted">Golongan Mitra</small>
          <div style="font-size:15px;font-weight:800;color:var(--brand)">${tier.name} ${nextTier ? `→ ${nextTier.name}` : '(Puncak)'}</div>
        </div>
        <div class="row" style="gap:6px"><button class="btn sm ghost" data-act="sheet" data-v="fair-charter">Piagam Adil</button><button class="btn sm ghost" data-act="sheet" data-v="tiers">Detail Tingkat</button></div>
      </div>
      <div style="margin-top:8px">
        <div class="between-h sm"><span>Order Selesai</span><b>${S.lifetimeOrders}${nextTier ? ` / ${nextTier.minOrders}` : ''}</b></div>
        <div class="prog-bar"><i style="width:${ordPct}%"></i></div>
      </div>
      <div style="margin-top:8px">
        <div class="between-h sm"><span>Jam Online</span><b>${S.onlineHours} jam${nextTier ? ` / ${nextTier.minHours} jam` : ''}</b></div>
        <div class="prog-bar"><i style="width:${hrPct}%"></i></div>
      </div>
      <div class="sm muted" style="margin-top:7px">${tier.bonusText}</div>
    </div>

    <div class="card">
      <h2>Radius Pengantaran Order</h2>
      <div class="sm muted" style="margin-bottom:8px">Batasi jarak maksimal pengantaran agar sesuai rute pilihanmu:</div>
      <div class="chips">
        ${[
          [2, 'Maks. 2 km'],
          [5, 'Maks. 5 km'],
          [10, 'Maks. 10 km'],
          [0, 'Semua Jarak']
        ].map(([km, lbl]) => `<button class="pick ${S.radiusKm === km ? 'on' : ''}" data-act="set-radius" data-v="${km}">${lbl}</button>`).join('')}
      </div>
    </div>

    <div class="card">
      <h2>Nada Dering Order Masuk</h2>
      <div class="row" style="gap:7px">
        <select class="sel-box grow" data-act="set-ringtone">
          ${RINGTONES.map(r => `<option value="${r.id}" ${S.ringtone === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}
        </select>
        <button class="btn sm" data-act="test-ringtone">${ic('volume', 15)} Tes Bunyi</button>
      </div>
    </div>

    <div class="card">
      <h2>Fitur Pintar Mitra (Orisinal)</h2>
      <div class="li">
        <span class="ico">${ic('bolt', 16)}</span>
        <span class="t"><b>Sambar Otomatis</b><span>Ambil order Firestore & antrean beruntun secara instan</span></span>
        ${sw(S.smartTools.sambarOtomatis, 'toggle-smart', 'sambarOtomatis')}
      </div>
      <div class="li">
        <span class="ico">${ic('ticket', 16)}</span>
        <span class="t"><b>Tawar Tarif Mandiri</b><span>Ajukan penyesuaian ongkos pada jarak jauh</span></span>
        ${sw(S.smartTools.tawarMandiri, 'toggle-smart', 'tawarMandiri')}
      </div>
      <div class="li">
        <span class="ico">${ic('gift', 16)}</span>
        <span class="t"><b>Mode Hemat Komisi</b><span>Tambahan diskon potongan aplikasi +10%</span></span>
        ${sw(S.smartTools.hematKomisi, 'toggle-smart', 'hematKomisi')}
      </div>
      <div class="li">
        <span class="ico">${ic('flame', 16)}</span>
        <span class="t"><b>Radar Area Ramai</b><span>Peringatan zona permintaan tinggi sekitar</span></span>
        ${sw(S.smartTools.radarRamai, 'toggle-smart', 'radarRamai')}
      </div>
      <div class="li">
        <span class="ico">${ic('compass', 16)}</span>
        <span class="t"><b>Order Searah Pulang</b><span>Prioritaskan order searah titik tujuan saya</span></span>
        ${sw(S.smartTools.searahPulang, 'toggle-smart', 'searahPulang')}
      </div>
    </div>

    <div class="card">
      <h2>Tampilan, Layar & Sinkronisasi</h2>
      <div class="li">
        <span class="ico">${ic('layers', 16)}</span>
        <span class="t"><b>Tema Liquid Glass</b><span>Otomatis, Terang, atau Gelap</span></span>
        <select class="sel-box" style="width:auto" data-act="set-theme">
          <option value="auto" ${S.theme === 'auto' ? 'selected' : ''}>Otomatis</option>
          <option value="light" ${S.theme === 'light' ? 'selected' : ''}>Terang</option>
          <option value="dark" ${S.theme === 'dark' ? 'selected' : ''}>Gelap</option>
        </select>
      </div>
      <div class="li">
        <span class="ico">${ic('bolt', 16)}</span>
        <span class="t"><b>Layar Tetap Menyala (Wake Lock)</b><span>Cegah layar redup / mati saat navigasi</span></span>
        ${sw(S.keepScreenOn, 'toggle-keep', 'Tetap Nyala')}
      </div>
      <div class="li">
        <span class="ico">${ic('check', 16)}</span>
        <span class="t"><b>Sinkronisasi Antrean Offline</b><span>${S.pendingSyncCount} catatan menunggu unggah</span></span>
        <button class="btn sm ghost" data-act="sync-offline-now">Sync Sekarang</button>
      </div>
    </div>

    <button class="btn danger" data-act="logout">Keluar Akun (${S.email})</button>
  </div>`;
}
