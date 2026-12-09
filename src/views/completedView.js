import { S, fmt, computeEffectiveFee } from '../state/store.js';
import { getChainedOrders } from '../services/rerouteChainedService.js';
import { hdr, ic } from './icons.js';

export function renderCompletedView() {
  const o = S.order;
  if (!o) return '';
  const effFee = computeEffectiveFee(o.fee, o.fare);
  const net = o.fare + o.bonus - effFee;
  const isCash = o.payFixed === 'cash';
  const nextChained = getChainedOrders()[0] || null;

  return hdr('Order Selesai') + `
  <div class="body pad">
    <div class="card" style="text-align:center">
      <div class="okbig">${ic('check', 30)}</div>
      <h2 style="margin-top:8px;font-size:16px">Pengantaran Selesai!</h2>
      <div class="big num" style="color:var(--brand);margin:4px 0">${fmt(net)}</div>
      <div class="sm muted">${o.kind}</div>
      <div style="margin-top:8px">
        <span class="chip ${isCash ? 'sun' : 'ok'}">${isCash ? `Pembayaran TUNAI · Diterima ${fmt(o.fare + effFee)}` : 'Pembayaran QRIS · Masuk ke Saldo Dompet'}</span>
      </div>
    </div>
    ${nextChained
      ? `<button class="btn green" data-act="start-next-chained">${ic('navi', 16)} Lanjut Order Beruntun (#${nextChained.id})</button>`
      : `<button class="btn" data-act="doneok">Kembali ke Beranda</button>`
    }
  </div>`;
}
