import { S, fmt } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderWalletView() {
  const payout = S.payoutConfig || { payoutType: 'EWALLET', providerName: 'DANA', accountNumber: '', accountHolder: S.name };
  const destLabel = payout.accountNumber
    ? `${payout.providerName} · ${payout.accountNumber}`
    : 'Belum diatur (pilih saat pencairan)';

  return hdr('Dompet OJOL Payment') + `
  <div class="body pad">
    <div class="glass-wallet-hero" style="margin-bottom:12px">
      <div class="between-h" style="margin-bottom:8px">
        <div>
          <div class="sm" style="opacity:0.82;font-weight:700">SALDO BERSIH MITRA (95%+ HAK PENUH)</div>
          <div style="font-size:26px;font-weight:900;letter-spacing:-0.02em" class="num">${fmt(S.saldo)}</div>
        </div>
        <span class="chip ok">QRIS & Cair Langsung</span>
      </div>
      <div class="sm" style="margin-bottom:12px;opacity:0.88">
        Tujuan Cair Konsisten: <b>${destLabel}</b>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        <button class="btn" data-act="open-topup">${ic('plus', 15)} Top Up QRIS</button>
        <button class="btn ghost" data-act="open-withdraw">${ic('wallet', 15)} Cairkan Dana</button>
      </div>
    </div>

    <div class="glass-menu-strip" style="margin-bottom:12px">
      <button class="glass-menu-btn" data-act="open-topup">
        ${ic('ticket', 18)}
        <span>QRIS Isi</span>
      </button>
      <button class="glass-menu-btn" data-act="open-withdraw">
        ${ic('wallet', 18)}
        <span>Ke DANA</span>
      </button>
      <button class="glass-menu-btn" data-act="open-withdraw">
        ${ic('layers', 18)}
        <span>ATM / BPD</span>
      </button>
      <button class="glass-menu-btn" data-act="sheet" data-v="tiers">
        ${ic('star', 18)}
        <span>Golongan</span>
      </button>
    </div>

    <div class="card" style="padding:12px">
      <div class="between-h" style="margin-bottom:8px">
        <b>Mutasi Dompet Transparan</b>
        <span class="chip blue">${(S.tx || []).length} Transaksi</span>
      </div>
      ${(S.tx || []).length
        ? (S.tx || []).slice(0, 12).map(item => {
            const isOut = item.d === 'out' || Number(item.a) < 0;
            const timeLabel = item.tm || (typeof item.d === 'string' && item.d !== 'out' && item.d !== 'in' ? item.d : 'Hari ini');
            return `
              <div class="between-h" style="padding:8px 0;border-bottom:1px solid rgba(148,163,184,0.18)">
                <div>
                  <div style="font-weight:700;font-size:13px">${item.t || 'Transaksi'}</div>
                  <div class="sm muted">${timeLabel}</div>
                </div>
                <div class="num" style="font-weight:800;color:${isOut ? '#EF4444' : '#10B981'}">
                  ${isOut ? '−' : '+'}${fmt(Math.abs(Number(item.a || 0)))}
                </div>
              </div>
            `;
          }).join('')
        : `<div class="sm muted" style="padding:12px 0">Belum ada mutasi transaksi. Gunakan Top Up QRIS atau selesaikan order untuk melihat mutasi masuk.</div>`
      }
    </div>
  </div>`;
}
