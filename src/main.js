import './styles/app.css';
import { D, fmt } from './state/store.js';
import {
  playDispatchTone,
  subscribeIncomingCustomerOrders,
  subscribeActiveDriverOrder,
  publishDriverGps,
  acceptCustomerOrder,
  markArrivedAtPickup,
  captureProofPhotoAndAdvance,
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
import { renderRadarMap, renderActiveRouteMap } from './services/routingService.js';
import { ic } from './views/icons.js';
import {
  renderDriverAuthView,
  renderRadarView,
  renderActiveDriverOrderView,
  renderDriverWalletView,
  renderDriverAccountView,
  renderDriverSheets
} from './views/driverViews.js';

const $ = (s, r = document) => r.querySelector(s);
let unsubRadar = null;
let unsubActive = null;
let unsubChat = null;
let unsubWallet = null;
let unsubLedger = null;
let knownOrderIds = new Set();

function applyTheme() {
  document.documentElement.setAttribute('data-theme', D.theme);
}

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
    const hasNew = orders.some(o => !knownOrderIds.has(o.id));
    knownOrderIds = new Set(orders.map(o => o.id));
    D.incomingOrders = orders;
    if (hasNew && D.online) {
      playDispatchTone(D.ringtone);
      toast('Order baru masuk dari App Customer!');
    }
    if (D.screen === 'radar') render();
  });

  await publishDriverGps(D.coord);
}

function attachActiveOrderSync(orderId) {
  if (unsubActive) unsubActive();
  if (unsubChat) unsubChat();

  unsubActive = subscribeActiveDriverOrder(orderId, latest => {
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
  applyTheme();
  const sc = $('#screen');
  if (!D.authed) {
    sc.className = 'screen';
    sc.innerHTML = renderDriverAuthView();
    $('#nav-wrap').hidden = true;
    return;
  }

  $('#nav-wrap').hidden = false;
  if (D.screen === 'active') {
    sc.className = 'screen';
    sc.innerHTML = renderActiveDriverOrderView();
    setTimeout(() => {
      if (D.activeOrder) {
        const stops = D.activeOrder.waypoints;
        const target = stops && stops.length ? stops[Math.min(D.stopIndex, stops.length - 1)].coord : (D.activeOrder.dispatchStatus === 'in_transit' ? D.activeOrder.dCoord : D.activeOrder.pCoord);
        renderActiveRouteMap(D.activeOrder, target);
      }
    }, 30);
  } else if (D.screen === 'wallet') {
    sc.className = 'screen';
    sc.innerHTML = renderDriverWalletView();
  } else if (D.screen === 'account') {
    sc.className = 'screen';
    sc.innerHTML = renderDriverAccountView();
  } else {
    sc.className = 'screen';
    sc.innerHTML = renderRadarView();
    setTimeout(() => renderRadarMap(), 30);
  }

  const navs = [
    ['radar', 'Radar', 'navi'],
    ['active', 'Order Aktif', 'box'],
    ['wallet', 'Dompet', 'wallet'],
    ['account', 'Mitra', 'user']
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
    toast('Konsol Driver aktif & terhubung!');
    render();
  },
  'toggle-online': async () => {
    D.online = !D.online;
    await publishDriverGps(D.coord);
    toast(D.online ? 'ON BID aktif' : 'OFFLINE');
    render();
  },
  'toggle-theme': () => {
    D.theme = D.theme === 'dark' ? 'light' : 'dark';
    render();
  },
  'toggle-heading': () => {
    D.headingUp = !D.headingUp;
    toast(D.headingUp ? 'Heading-Up aktif' : 'North-Up aktif');
    render();
  },
  'toggle-tujuan-saya': () => {
    D.tujuanSayaActive = !D.tujuanSayaActive;
    toast(D.tujuanSayaActive ? `Tujuan Saya aktif: ${D.tujuanSayaLabel}` : 'Tujuan Saya dimatikan');
    render();
  },
  'set-dist-filter': v => {
    D.maxDistanceKm = Number(v);
    render();
  },
  'pick-ringtone': v => {
    D.ringtone = v;
    playDispatchTone(v);
    toast('Nada panggilan dipilih');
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
    toast('PIN SHA-256 tersimpan!');
  },
  'accept-order': async v => {
    const target = D.incomingOrders.find(x => x.id === v);
    if (!target) return;
    const accepted = await acceptCustomerOrder(target);
    D.activeOrder = accepted;
    D.stopIndex = 0;
    attachActiveOrderSync(accepted.id);
    D.screen = 'active';
    toast(`Order #${accepted.id} diambil!`);
    render();
  },
  'focus-stop': v => {
    D.stopIndex = Number(v) || 0;
    render();
  },
  'drv-arrived': async () => {
    if (!D.activeOrder) return;
    await markArrivedAtPickup(D.activeOrder.id);
    toast('Tiba di titik jemput');
  },
  'drv-photo-barang': async () => {
    if (!D.activeOrder) return;
    D.activeOrder = await captureProofPhotoAndAdvance(D.activeOrder, `step-${D.stopIndex}`);
    if (Array.isArray(D.activeOrder.waypoints) && D.stopIndex + 1 < D.activeOrder.waypoints.length) {
      D.stopIndex++;
    }
    toast(
      D.activeOrder.payFixed === 'qris' && D.activeOrder.qrisPayer === 'recipient'
        ? 'Foto tersimpan! QRIS Penerima sekarang aktif.'
        : 'Bukti foto tersimpan!'
    );
    render();
  },
  'drv-confirm-recipient-qris': async () => {
    if (!D.activeOrder) return;
    await confirmRecipientQrisPaidOnDriver(D.activeOrder);
    toast('Pembayaran QRIS penerima terverifikasi!');
  },
  'drv-complete-order': async () => {
    if (!D.activeOrder) return;
    const done = D.activeOrder;
    await completeDriverOrder(done);
    D.activeOrder = null;
    D.stopIndex = 0;
    D.screen = 'radar';
    toast('Order selesai! Saldo masuk ke Dompet Terpadu.');
    render();
  },
  'sim-move-gps': async () => {
    D.coord = [D.coord[0] - 0.0011, D.coord[1] + 0.0008];
    await publishDriverGps(D.coord);
    toast('GPS driver diperbarui');
    render();
  },
  'open-chat': () => openSheet('chat'),
  'send-drv-quick-chat': async v => {
    if (!D.activeOrder) return;
    await sendDriverChatMessage(D.activeOrder.id, v);
  },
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
