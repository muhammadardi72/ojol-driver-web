import { S, SVC, fmt, short, earnTotal, slotIdx, getCurrentTier, getNextTier } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderEarningsView() {
  const curTier = getCurrentTier();
  const nextTier = getNextTier();
  const mult = S.earnPeriod === 'week' ? 6.2 : (S.earnPeriod === 'month' ? 24.5 : 1);
  const ordCount = Math.round(S.orders * mult);
  const tBase = Math.round(S.earn.tarif * mult);
  const tBonus = Math.round(S.earn.bonus * mult);
  const tTips = Math.round(S.earn.tips * mult);
  const tPot = Math.round(S.earn.potongan * mult);

  const bars = ['05', '08', '11', '14', '17', '20'].map((l, i) => ({ l, v: Math.round(S.slots[i] * mult), cur: i === slotIdx() }));
  const top = Math.ceil(Math.max(...bars.map(b => b.v), 1) / 50000) * 50000;

  return hdr('Pendapatan & Settlement') + `
  <div class="body pad">
    <div class="period-tabs">
      <button class="period-tab ${S.earnPeriod === 'today' ? 'on' : ''}" data-act="set-period" data-v="today">Hari Ini</button>
      <button class="period-tab ${S.earnPeriod === 'week' ? 'on' : ''}" data-act="set-period" data-v="week">Minggu Ini</button>
      <button class="period-tab ${S.earnPeriod === 'month' ? 'on' : ''}" data-act="set-period" data-v="month">Bulan Ini</button>
    </div>

    <div class="today-hero">
      <div class="between-h">
        <div><small style="opacity:.85">Pendapatan Bersih</small><div class="big num">${fmt(earnTotal())}</div></div>
        <span class="chip" style="background:rgba(255,255,255,.2);color:#fff">${ordCount} Order</span>
      </div>
      <div class="today-grid">
        <div><small style="opacity:.8">Tarif & Bonus</small><div class="num" style="font-weight:800">${fmt(tBase + tBonus + tTips)}</div></div>
        <div><small style="opacity:.8">Potongan Aplikasi</small><div class="num" style="font-weight:800">${fmt(tPot)}</div></div>
      </div>
    </div>

    <div class="card">
      <div class="between-h">
        <h2>Rekonsiliasi Tunai vs QRIS</h2>
        <span class="chip blue">Diskon Komisi ${curTier.feeDiscountPct + (S.smartTools.hematKomisi ? 10 : 0)}%</span>
      </div>
      <div class="today-grid" style="background:var(--surface-2);color:var(--fg)">
        <div><small class="muted">Tunai Dipegang Driver</small><div class="num" style="font-weight:800;color:var(--sun-ink)">${fmt(Math.round(S.settlementCashToday * mult))}</div></div>
        <div><small class="muted">QRIS Masuk Saldo</small><div class="num" style="font-weight:800;color:#1B8A38">${fmt(Math.round(S.settlementQrisToday * mult))}</div></div>
      </div>
    </div>

    <div class="card">
      <h2>Rincian Komponen Pendapatan</h2>
      <div class="li"><span class="ico">${ic('bike', 16)}</span><span class="t"><b>Tarif Dasar Perjalanan</b><span>Akumulasi jarak & durasi</span></span><span class="amt pos num">${fmt(tBase)}</span></div>
      <div class="li"><span class="ico">${ic('gift', 16)}</span><span class="t"><b>Bonus Insentif & Poin</b><span>Target harian & jam sibuk</span></span><span class="amt pos num">${fmt(tBonus)}</span></div>
      <div class="li"><span class="ico">${ic('star', 16)}</span><span class="t"><b>Tip Pelanggan (100% Mitra)</b><span>Tanpa potongan komisi</span></span><span class="amt pos num">${fmt(tTips)}</span></div>
      <div class="li"><span class="ico">${ic('ticket', 16)}</span><span class="t"><b>Potongan Biaya Platform</b><span>Diskon golongan ${curTier.name}</span></span><span class="amt neg num">${fmt(tPot)}</span></div>
    </div>

    <div class="card">
      <h2>Kontribusi Per Layanan</h2>
      ${Object.keys(SVC).map(k => `
        <div class="li">
          <span class="ico">${ic(SVC[k].ic, 16)}</span>
          <span class="t"><b>${SVC[k].n}</b><span>Pendapatan bersih layanan</span></span>
          <span class="amt pos num">${fmt(Math.round((S.bySvc[k] || 0) * mult))}</span>
        </div>
      `).join('')}
    </div>

    <div class="card">
      <div class="between-h">
        <div><small class="muted">Golongan Driver Aktif</small><div style="font-size:15.5px;font-weight:800;color:var(--brand)">${curTier.name}</div></div>
        <button class="btn sm ghost" data-act="sheet" data-v="tiers">Semua Tingkat</button>
      </div>
      <div class="sm" style="margin-top:5px"><b>Benefit:</b> ${curTier.bonusText}</div>
      ${nextTier ? `<div class="sm muted" style="margin-top:4px">Target berikutnya <b>${nextTier.name}</b>: ${nextTier.minOrders} order · ${nextTier.minHours} jam online</div>` : ''}
    </div>

    <div class="card">
      <h2>Grafik Distribusi Jam</h2>
      <div class="chart">
        <div class="yax"><span>${short(top)}</span><span>${short((top * 2) / 3)}</span><span>${short(top / 3)}</span><span>0</span></div>
        <div class="plot">
          ${bars.map(b => `<button class="bc ${b.cur ? 'on' : ''}"><i style="height:${Math.max(6, (b.v / top) * 100)}%"></i><em>${b.l}</em></button>`).join('')}
        </div>
      </div>
    </div>
  </div>`;
}
