import { S, fmt } from '../state/store.js';
import { ic } from './icons.js';

export function renderWalletView() {
  const recentWd = (S.withdrawHistory || []).slice(0, 3);
  return `
  <div class="page">
    <div class="card hero-bal">
      <div class="row" style="justify-content:space-between">
        <span class="sm" style="opacity:.85">Dompet OJOL Payment · ${S.name}</span>
        <span class="chip" style="background:rgba(255,255,255,.18);color:#fff;font-size:10px">${S.kycStatus || 'ANGGOTA'}</span>
      </div>
      <div class="amt num" id="wallet-bal-val">${fmt(S.saldo)}</div>
      <div class="row" style="gap:8px;margin-top:12px">
        <button class="btn" style="flex:1;background:#fff;color:var(--brand)" data-act="open-topup">
          ${ic('plus', 15)} Top Up QRIS
        </button>
        <button class="btn" style="flex:1;background:rgba(15,23,42,.32);color:#fff;border:1px solid rgba(255,255,255,.28)" data-act="open-withdraw">
          ${ic('wallet', 15)} Cairkan ATM / E-Wallet
        </button>
      </div>
    </div>

    <div class="card">
      <div class="between-h"><b>Rekening & E-Wallet Pencairan</b><span class="chip ok">Siap Cair</span></div>
      <div class="sm muted" style="margin-top:4px">
        Tarik saldo ke rekening ATM/Bank (<b>BCA, BRI, Mandiri, BNI</b>) atau E-Wallet (<b>DANA, OVO, GoPay</b>).
      </div>
      ${recentWd.length ? `
        <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px">
          ${recentWd.map(w => `
            <div class="li" style="padding:6px 0">
              <span class="chip blue">${w.providerName}</span>
              <span class="t"><b>${w.accountNumber}</b> · ${w.accountHolder}</span>
              <span class="chip ok num">-${fmt(w.amount)}</span>
            </div>
          `).join('')}
        </div>
      ` : ''}
    </div>

    <div class="card">
      <div class="between-h"><b>Mutasi Dompet Terbaru</b><span class="chip">${S.tx.length} catatan</span></div>
      ${S.tx.length ? S.tx.map(t => `
        <div class="li">
          <span class="chip ${t.d === 'in' ? 'ok' : 'err'}">${t.d === 'in' ? 'MASUK' : 'KELUAR'}</span>
          <span class="t"><b>${t.t}</b><br><span class="sm muted">${t.tm}</span></span>
          <b class="num" style="color:${t.d === 'in' ? 'var(--ok)' : 'var(--err)'}">${t.d === 'in' ? '+' : '−'}${fmt(t.a)}</b>
        </div>
      `).join('') : '<div class="sm muted" style="padding:12px 0;text-align:center">Belum ada mutasi saldo. Mulai dari Rp 0.</div>'}
    </div>
  </div>`;
}
