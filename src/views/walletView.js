import { S, fmt } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderWalletView() {
  return hdr('Dompet, QRIS & Audit') + `
  <div class="body pad">
    <div class="bal">
      <div><small style="opacity:.75">Saldo Tersedia</small><strong class="num">${fmt(S.saldo)}</strong></div>
      <button class="btn sm" data-act="open-topup">Top Up QRIS</button>
    </div>

    <div class="card">
      <div class="between-h">
        <h2>Log Audit Bukti & Kode Unik</h2>
        <span class="chip ${S.pendingSyncCount ? 'sun' : 'ok'}">${S.pendingSyncCount ? `${S.pendingSyncCount} Antre Sync` : 'Tersinkron'}</span>
      </div>
      ${S.auditTrail.length
        ? S.auditTrail.slice(0, 6).map(a => `
            <div class="li">
              <span class="ico">${ic('camera', 16)}</span>
              <span class="t"><b>#${a.orderId} · Kode ${a.code}</b><span>${a.note} · ${a.time}</span></span>
              <span class="chip blue">Titik ${a.pointNum}</span>
            </div>
          `).join('')
        : `<div class="sm muted">Belum ada log foto bukti pada sesi ini. Foto bukti kode pesanan otomatis tercatat di sini & Firestore <code>auditLogs</code>.</div>`
      }
    </div>

    <div class="card">
      <h2>Mutasi Saldo Terakhir</h2>
      ${S.tx.map(x => `<div class="li"><span class="ico">${ic(x.k, 17)}</span><span class="t"><b>${x.t}</b><span>${x.d}</span></span><span class="amt num ${x.a < 0 ? 'neg' : 'pos'}">${x.a < 0 ? '−' : '+'}${fmt(Math.abs(x.a))}</span></div>`).join('')}
    </div>
  </div>`;
}
