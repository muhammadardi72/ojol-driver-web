import './styles/app.css';
import { D, fmt } from './state/store.js';
import {
  subscribeIncomingCustomerOrders,
  subscribeActiveDriverOrder,
  publishDriverGps,
  acceptCustomerOrder,
  markArrivedAtPickup,
  confirmItemPhotoAndUnlockRecipientQris,
  confirmRecipientQrisPaidOnDriver,
  completeDriverOrder,
  sendDriverChatMessage,
  subscribeDriverOrderChat
} from './services/driverSyncService.js';
import {
  getUnifiedWalletId,
  ensureUnifiedWallet,
  subscribeUnifiedWallet,
  subscribeWalletLedger,
  updateWalletPin,
  createTopupQrisSession,
  confirmTopupQrisPaid
} from './services/walletService.js';
import { ic } from './views/icons.js';
import {
  renderDriverAuthView,
  renderRadarView,
  renderActiveDriverOrderView,
  renderDriverWalletView,
  renderDriverSheets
} from './views/driverViews.js';

const $ = (s, r = document) => r.querySelector(s);
let unsubRadar = null;
let unsubActiveOrder = null;
let unsubChat = null;
let unsubWallet = null;
let unsubLedger = null;

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

function openSheet(name) {
  D.sh = name;
  $('#sheetwrap').hidden = false;
  $('#sheet').innerHTML = `<div class="grab"></div>` + renderDriverSheets(name);
}

function closeSheet() {
  D.sh = null;
  $('#sheetwrap').hidden = true;
}

async function initDriverEcosystem() {
  D.walletId = getUnifiedWalletId(D.driverEmail);
  const w = await ensureUnifiedWallet({
    walletId: D.walletId,
    ownerName: D.driverName,
    ownerEmail: D.driverEmail,
    initialBalance: 150000
  });
  if (w && typeof w.balance === 'number') D.walletSaldo = w.balance;

  if (unsubWallet) unsubWallet();
  unsubWallet = subscribeUnifiedWallet(D.walletId, data => {
    if (typeof data.balance === 'number') {
      D.walletSaldo = data.balance;
      render();
    }
  });

  if (unsubLedger) unsubLedger();
  unsubLedger = subscribeWalletLedger(D.walletId, rows => {
    D.walletLedger = rows;
    if (D.screen === 'wallet') render();
  });

  if (unsubRadar) unsubRadar();
  unsubRadar = subscribeIncomingCustomerOrders(orders => {
    D.incomingOrders = orders;
    if (D.screen === 'radar') render();
  });

  await publishDriverGps(D.coord);
}

function attachActiveOrderSync(orderId) {
  if (unsubActiveOrder) unsubActiveOrder();
  if (unsubChat) unsubChat();

  unsubActiveOrder = subscribeActiveDriverOrder(orderId, latest => {
    D.activeOrder = latest;
    if (latest.dispatchStatus === 'cancelled') {
      toast('Pelanggan membatalkan order.');
      D.activeOrder = null;
      D.screen = 'radar';
    }
    render();
  });

  unsubChat = subscribeDriverOrderChat(orderId, msgs => {
    D.chatMsgs = msgs;
    if (D.sh === 'chat') openSheet('chat');
  });
}

function render() {
  const sc = $('#screen');
  if (!D.authed) {
    sc.innerHTML = renderDriverAuthView();
    $('#nav-wrap').hidden = true;
    return;
  }

  $('#nav-wrap').hidden = false;
  if (D.screen === 'active') sc.innerHTML = renderActiveDriverOrderView();
  else if (D.screen === 'wallet') sc.innerHTML = renderDriverWalletView();
  else sc.innerHTML = renderRadarView();

  const navs = [
    ['radar', 'Radar Order', 'navi'],
    ['active', 'Order Aktif', 'box'],
    ['wallet', 'Dompet', 'wallet']
  ];
  $('#nav').innerHTML = navs.map(([k, n, i]) =>
    `<button class="${D.screen === k ? 'on' : ''}" data-act="go" data-v="${k}">${ic(i, 18)}${n}</button>`
  ).join('');
}

const ACTIONS = {
  go: v => { closeSheet(); D.screen = v; render(); },
  'drv-login': async () => {
    D.driverName = ($('#drv-name')?.value || '').trim() || D.driverName;
    D.driverEmail = ($('#drv-email')?.value || '').trim() || D.driverEmail;
    D.driverPlate = ($('#drv-plate')?.value || '').trim() || D.driverPlate;
    D.authed = true;
    await initDriverEcosystem();
    toast('Driver online & terhubung ke App Customer!');
    render();
  },
  'toggle-online': async () => {
    D.online = !D.online;
    await publishDriverGps(D.coord);
    toast(D.online ? 'Radar Order Aktif' : 'Status Offline');
    render();
  },
  'open-topup-sheet': () => {
    D.activeTopupSession = null;
    openSheet('topup-qris');
  },
  'pick-topup-nominal': v => {
    D.topupNominal = Number(v);
    D.activeTopupSession = null;
    openSheet('topup-qris');
  },
  'generate-topup-qris': async () => {
    D.activeTopupSession = await createTopupQrisSession({
      walletId: D.walletId,
      ownerName: D.driverName,
      amount: D.topupNominal,
      role: 'driver'
    });
    openSheet('topup-qris');
  },
  'confirm-topup-paid': async () => {
    if (!D.activeTopupSession) return;
    const sess = D.activeTopupSession;
    await confirmTopupQrisPaid(sess.txId, sess);
    D.walletSaldo += Number(sess.amount);
    D.activeTopupSession = null;
    closeSheet();
    toast(`Top Up QRIS ${fmt(sess.amount)} masuk ke Dompet Terpadu!`);
    render();
  },
  'save-drv-pin': async () => {
    const pin = ($('#drv-new-pin')?.value || '').trim();
    if (!/^\d{6}$/.test(pin)) {
      toast('PIN harus 6 digit angka');
      return;
    }
    await updateWalletPin(D.walletId, pin);
    closeSheet();
    toast('PIN Dompet Terpadu diperbarui!');
  },
  'accept-order': async v => {
    const target = D.incomingOrders.find(x => x.id === v);
    if (!target) return;
    const accepted = await acceptCustomerOrder(target);
    D.activeOrder = accepted;
    attachActiveOrderSync(accepted.id);
    D.screen = 'active';
    toast(`Order #${accepted.id} berhasil diambil!`);
    render();
  },
  'drv-arrived': async () => {
    if (!D.activeOrder) return;
    await markArrivedAtPickup(D.activeOrder.id);
    toast('Status tiba di titik jemput dikirim ke Customer!');
  },
  'drv-photo-barang': async () => {
    if (!D.activeOrder) return;
    D.activeOrder = await confirmItemPhotoAndUnlockRecipientQris(D.activeOrder);
    toast(
      D.activeOrder.qrisPayer === 'recipient'
        ? 'Foto tersimpan! Kode QRIS penerima sekarang muncul.'
        : 'Bukti foto tersimpan! Menuju lokasi tujuan.'
    );
    render();
  },
  'drv-confirm-recipient-qris': async () => {
    if (!D.activeOrder) return;
    await confirmRecipientQrisPaidOnDriver(D.activeOrder);
    toast('Pembayaran QRIS penerima terverifikasi lunas!');
  },
  'drv-complete-order': async () => {
    if (!D.activeOrder) return;
    const completed = D.activeOrder;
    await completeDriverOrder(completed);
    D.activeOrder = null;
    D.screen = 'radar';
    toast('Order selesai! Penghasilan masuk ke Dompet Terpadu.');
    render();
  },
  'sim-move-gps': async () => {
    D.coord = [D.coord[0] - 0.0012, D.coord[1] + 0.0009];
    await publishDriverGps(D.coord);
    toast('Koordinat GPS driver terkirim ke peta Customer!');
  },
  'open-chat': () => openSheet('chat'),
  'send-drv-chat': async () => {
    const txt = ($('#drv-chat-inp')?.value || '').trim();
    if (!txt || !D.activeOrder) return;
    await sendDriverChatMessage(D.activeOrder.id, txt);
  },
  sheet: v => openSheet(v),
  close: () => closeSheet()
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACTIONS[el.dataset.act];
  if (f) f(el.dataset.v);
});

render();
