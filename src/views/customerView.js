import { S, SVC, ORDERS_POOL, fmt, km1 } from '../state/store.js';
import { hdr, ic } from './icons.js';

export function renderCustomerView(custOrder) {
  return hdr('Radar Order Pelanggan (Simulasi Live)', { back: 'beranda' }) + `
  <div class="body pad">
    <div class="card">
      <div class="between-h">
        <div>
          <span class="chip ok">Tanpa API Berbayar · Zero-Key</span>
          <h2 style="margin-top:6px">Kirim Order Uji ke Driver</h2>
        </div>
        <span class="chip blue">${S.online ? 'Driver Siaga ON' : 'Driver OFF'}</span>
      </div>
      <div class="sm muted" style="margin-top:4px">
        Uji alur order langsung ke radar mitra dengan rincian tarif transparan (95% hak mitra, 0% penalti tolak).
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">
        ${ORDERS_POOL.map((tpl, idx) => {
          const fairCut = Math.round(tpl.fare * 0.05);
          const driverNet = tpl.fare + tpl.bonus - fairCut;
          return `
            <div class="hero-stop-card" style="padding:10px 12px">
              <div class="between-h">
                <b style="font-size:13px">${tpl.kind}</b>
                <span class="chip ${tpl.payFixed === 'cash' ? 'sun' : 'blue'}">${tpl.payFixed.toUpperCase()}</span>
              </div>
              <div class="sm muted" style="margin-top:2px">Jarak ${km1(tpl.km)} km · Hak Mitra: <b style="color:#059669">${fmt(driverNet)}</b> (Potongan Platform max 5% = ${fmt(fairCut)})</div>
              <button class="btn sm" style="margin-top:8px" data-act="publish-customer-order" data-v="${idx}">
                ${ic('navi', 14)} Kirim Order Ini ke Radar
              </button>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    ${custOrder ? `
      <div class="card">
        <div class="between-h">
          <b>Status Order #${custOrder.id}</b>
          <span class="chip ok">${String(custOrder.dispatchStatus || 'searching').toUpperCase()}</span>
        </div>
        <div class="sm muted" style="margin-top:4px">
          ${custOrder.driverName ? `Ditangani oleh Mitra <b>${custOrder.driverName}</b> (${custOrder.driverPlate})` : 'Menunggu mitra di sekitar titik jemput...'}
        </div>
      </div>
    ` : ''}
  </div>`;
}
