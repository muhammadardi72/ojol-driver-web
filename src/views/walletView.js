import { S, fmt } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderWalletView() {
  return hdr('Dompet & QRIS') + `
  <div class="body pad">
    <div class="bal">
      <div><small style="opacity:.75">Saldo Tersedia</small><strong class="num">${fmt(S.saldo)}</strong></div>
      <button class="btn sm" data-act="open-topup">Top Up QRIS</button>
    </div>
    <div class="card">
      <h2>Mutasi Saldo Terakhir</h2>
      ${S.tx.map(x => `<div class="li"><span class="ico">${ic(x.k, 17)}</span><span class="t"><b>${x.t}</b><span>${x.d}</span></span><span class="amt num ${x.a < 0 ? 'neg' : 'pos'}">${x.a < 0 ? '−' : '+'}${fmt(Math.abs(x.a))}</span></div>`).join('')}
    </div>
  </div>`;
}
