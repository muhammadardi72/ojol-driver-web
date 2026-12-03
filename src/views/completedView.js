import { S, fmt } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderCompletedView() {
  const o = S.order;
  if (!o) return '';
  const net = o.fare + o.bonus - o.fee;
  const isCash = o.payFixed === 'cash';
  return hdr('Order Selesai') + `
  <div class="body pad">
    <div class="card" style="text-align:center">
      <div class="okbig">${ic('check', 30)}</div>
      <h2 style="margin-top:8px;font-size:16px">Pengantaran Selesai!</h2>
      <div class="big num" style="color:var(--brand);margin:4px 0">${fmt(net)}</div>
      <div class="sm muted">${o.kind}</div>
      <div style="margin-top:8px">
        <span class="chip ${isCash ? 'sun' : 'ok'}">${isCash ? `Pembayaran TUNAI · Diterima ${fmt(o.fare + o.fee)}` : 'Pembayaran QRIS · Masuk ke Saldo Dompet'}</span>
      </div>
    </div>
    <button class="btn" data-act="doneok">Kembali ke Beranda</button>
  </div>`;
}
