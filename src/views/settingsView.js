import { S, RINGTONES, rt, getCurrentTier, getNextTier } from '../state/store.js';
import { hdr, ic, sw } from './icons.js';

export function renderSettingsView() {
  const tier = getCurrentTier();
  const nextTier = getNextTier();
  const ordPct = nextTier ? Math.min(100, Math.round((S.lifetimeOrders / nextTier.minOrders) * 100)) : 100;
  const hrPct = nextTier ? Math.min(100, Math.round((S.onlineHours / nextTier.minHours) * 100)) : 100;
  const initials = (S.name || 'OJ').slice(0, 2).toUpperCase();

  return hdr('Akun & Pengaturan') + `
  <div class="body pad">
    <div class="card">
      <div class="row">
        <div class="avatar lg">${initials}</div>
        <div class="grow">
          <div class="row" style="gap:6px;flex-wrap:wrap"><b style="font-size:15px">${S.name || 'Mitra OJOL'}</b><span class="chip blue">${tier.name}</span></div>
          <div class="sm muted">${S.plate || '-'} · ★ ${rt(S.rating)} · ${S.email || '-'}</div>
        </div>
      </div>
      <div class="rate-grid">
        <div class="rate-box"><small>Bike</small><strong class="num">${tier.maxPlatformPct}%</strong><small>Potongan</small></div>
        <div class="rate-box"><small>Food</small><strong class="num">${tier.maxPlatformPct}%</strong><small>Potongan</small></div>
        <div class="rate-box"><small>Instant</small><strong class="num">${tier.maxPlatformPct}%</strong><small>Potongan</small></div>
      </div>
    </div>

    <div class="card">
      <div class="between-h">
        <div>
          <small class="muted">Golongan Mitra</small>
          <div style="font-size:15px;font-weight:800;color:var(--brand)">${tier.name} ${nextTier ? `→ ${nextTier.name}` : ''}</div>
        </div>
        <button class="btn sm ghost" data-act="sheet" data-v="tiers">Detail Tingkat</button>
      </div>
      <div style="margin-top:8px">
        <div class="between-h sm"><span>Order Selesai</span><b>${S.lifetimeOrders}${nextTier ? ` / ${nextTier.minOrders}` : ''}</b></div>
        <div class="prog-bar"><i style="width:${ordPct}%"></i></div>
      </div>
      <div style="margin-top:8px">
        <div class="between-h sm"><span>Jam Online</span><b>${S.onlineHours} jam${nextTier ? ` / ${nextTier.minHours} jam` : ''}</b></div>
        <div class="prog-bar"><i style="width:${hrPct}%"></i></div>
      </div>
    </div>

    <div class="card">
      <h2>Radius Pengantaran</h2>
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
      <h2>Tampilan & Nada Dering</h2>
      <div class="field">
        <label>Tema Aplikasi</label>
        <select class="inp" data-act="set-theme">
          <option value="auto" ${S.theme === 'auto' ? 'selected' : ''}>Ikuti Sistem</option>
          <option value="light" ${S.theme === 'light' ? 'selected' : ''}>Terang</option>
          <option value="dark" ${S.theme === 'dark' ? 'selected' : ''}>Gelap (Glass)</option>
        </select>
      </div>
      <div class="field">
        <label>Nada Dering Order</label>
        <div class="row" style="gap:8px">
          <select class="inp grow" data-act="set-ringtone">
            ${RINGTONES.map(r => `<option value="${r.id}" ${S.ringtone === r.id ? 'selected' : ''}>${r.name}</option>`).join('')}
          </select>
          <button class="btn sm ghost" data-act="test-ringtone">Tes</button>
        </div>
      </div>
      <div class="between-h" style="padding:6px 0">
        <div><b>Layar Tetap Menyala</b><div class="sm muted">Cegah layar mati saat navigasi</div></div>
        ${sw(S.keepScreenOn, 'toggle-keep', 'Layar Tetap Menyala')}
      </div>
      <div class="between-h" style="padding:6px 0">
        <div><b>Tetap ON Setelah Order</b><div class="sm muted">Lanjut terima order berikutnya</div></div>
        ${sw(S.appActiveForNext, 'toggle-next-app', 'Tetap ON Setelah Order')}
      </div>
    </div>

    <button class="btn danger" data-act="logout">Keluar Akun</button>
  </div>`;
}
