import { ORDERS_POOL, fmt } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderCustomerView(activeCustomerOrder) {
  const isCash = activeCustomerOrder?.payFixed === 'cash';
  const statusMap = {
    searching: 'Mencari Driver Terdekat...',
    assigned: 'Driver Menuju Titik Jemput',
    arrived_pickup: 'Driver Tiba di Titik Jemput',
    in_transit: 'Pesanan Dalam Pengantaran',
    completed: 'Pesanan Selesai Diantar'
  };
  const statusLabel = activeCustomerOrder
    ? (statusMap[activeCustomerOrder.dispatchStatus] || activeCustomerOrder.dispatchStatus.toUpperCase())
    : '';

  return hdr('Pesan OJOL (Sisi Pelanggan)', { back: 'beranda' }) + `
  <div class="body pad">
    ${activeCustomerOrder ? `
      <div class="card" style="border-color:var(--brand);border-width:1.5px">
        <div class="between-h">
          <b>Order #${activeCustomerOrder.id}</b>
          <span class="chip ${activeCustomerOrder.dispatchStatus === 'searching' ? 'sun' : 'ok'}">${statusLabel}</span>
        </div>
        <div class="sm muted" style="margin-top:4px">${activeCustomerOrder.kind} · <b>${isCash ? 'TUNAI' : 'QRIS'}</b></div>
        ${activeCustomerOrder.driverName
          ? `<div class="hero-stop-card" style="margin-top:8px">
               <b>Mitra Pengemudi: ${activeCustomerOrder.driverName}</b>
               <span class="sm muted">Plat Nomor: ${activeCustomerOrder.driverPlate || '-'}</span>
             </div>`
          : `<div class="sm muted" style="margin-top:6px">Menunggu driver online dalam radius aktif menerima order dari antrean Firestore...</div>`
        }
      </div>
    ` : ''}

    <div class="card">
      <h2>Kirim Order Baru ke Antrean Firestore</h2>
      <div class="sm muted" style="margin-bottom:8px">Order yang dibuat di sini akan masuk ke antrean <code>orders</code> berstatus <b>searching</b> dan langsung berdering di layar driver (atau masuk ke antrean beruntun jika driver sedang mengantar):</div>
      ${ORDERS_POOL.map((tpl, idx) => `
        <div class="li">
          <span class="ico">${ic(tpl.svc === 'food' ? 'food' : (tpl.svc === 'instant' ? 'box' : 'bike'), 17)}</span>
          <span class="t">
            <b>${tpl.kind}</b>
            <span>Ongkos: ${fmt(tpl.fare)} · Bayar: <b>${tpl.payFixed === 'cash' ? 'TUNAI' : 'QRIS'}</b></span>
          </span>
          <button class="btn sm" data-act="publish-customer-order" data-v="${idx}">Pesan</button>
        </div>
      `).join('')}
    </div>
  </div>`;
}
