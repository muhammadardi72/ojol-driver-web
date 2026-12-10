import './styles/app.css';
import {
  S, SVC, DRV_COORDS, DEST_PRESETS, ORDERS_POOL,
  fmt, km1, pad2, nowT, slotIdx, setDriverCoords, computeEffectiveFee,
  resetAccountToAnggotaZero
} from './state/store.js';
import {
  resolveUnifiedWalletId,
  ensureUnifiedWalletDoc,
  createUnifiedTopupQris,
  confirmUnifiedTopupQris,
  requestWalletWithdrawal
} from './services/unifiedWalletService.js';
import { checkXenditQrisStatus } from './services/qrisService.js';
import {
  FIREBASE_CONFIG, firebaseEmailLogin, firebaseEmailRegister, firebaseGoogleSignIn, firebaseSignOut
} from './config/firebase.js';
import { playRingtonePreview } from './services/audio.js';
import {
  isDarkEffective, initHomeLeaflet, initNavLeaflet, fitNavMap, updateNavDriverStep,
  syncLiveDriverMarkerOnNav, getActiveLegCoords, getHomeMap, getNavMap
} from './services/mapService.js';
import { searchJabodetabekPlaces } from './services/placesService.js';
import {
  syncDriverPresence,
  createCustomerOrder,
  subscribeSearchingOrders,
  claimOrderAtomic,
  hydrateOrderForDriver,
  updateOrderDispatchProgress,
  subscribeCustomerOrderStatus
} from './services/dispatchService.js';
import {
  getGeofenceInfo,
  startLiveGPSWatch,
  stopLiveGPSWatch,
  syncWakeLock,
  releaseWakeLock
} from './services/gpsWakeLockService.js';
import {
  evaluateAutoOffRoute,
  triggerGeofenceEnterAlert,
  resetGeofenceAlert,
  enqueueChainedOrder,
  shiftNextChainedOrder,
  clearChainedQueue
} from './services/rerouteChainedService.js';
import {
  initOfflineQueueCounter,
  flushOfflineSyncQueue,
  recordOrderAuditEvent
} from './services/auditOfflineService.js';
import { ic } from './views/icons.js';
import { renderAuthView } from './views/authView.js';
import { renderHomeView } from './views/homeView.js';
import { renderNavView } from './views/navView.js';
import { renderCustomerView } from './views/customerView.js';
import { renderDestinationView } from './views/destinationView.js';
import { renderEarningsView } from './views/earningsView.js';
import { renderWalletView } from './views/walletView.js';
import { renderSettingsView } from './views/settingsView.js';
import { renderCompletedView } from './views/completedView.js';
import { SHEETS } from './views/sheets.js';

const $ = (s, r = document) => r.querySelector(s);
let simRafId = null;
let simLastTs = 0;
let qrisTimer = null;
let callTimer = null;
let incomingTimer = null;
let unsubDispatch = null;
let unsubCustOrder = null;

function applyTheme() {
  if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', S.theme);
  document.querySelectorAll('.mapwrap').forEach(mw => mw.classList.toggle('is-dark', isDarkEffective()));
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

function stopSim() {
  S.simRunning = false;
  if (simRafId) {
    cancelAnimationFrame(simRafId);
    simRafId = null;
  }
  simLastTs = 0;
}

function clearIncomingCountdown() {
  if (incomingTimer) {
    clearInterval(incomingTimer);
    incomingTimer = null;
  }
}

function puckHtml() {
  return `<div class="drv-puck"><div class="drv-pulse"></div><div class="drv-puck-core">${ic('navi', 12)}</div></div>`;
}

function openSheet(name) {
  S.sh = { name };
  $('#sheetwrap').hidden = false;
  $('#sheet').innerHTML = `<div class="grab"></div>` + SHEETS[name]();
}

function closeSheet() {
  if (S.sh && S.sh.name === 'incoming') {
    clearIncomingCountdown();
    S.incomingOrder = null;
  }
  S.sh = null;
  $('#sheetwrap').hidden = true;
  if (qrisTimer) { clearInterval(qrisTimer); qrisTimer = null; }
  if (callTimer) { clearInterval(callTimer); callTimer = null; }
}

async function finalizePaidQrisTopup(sess) {
  if (!sess) return;
  await confirmUnifiedTopupQris(sess.txId, sess);
  S.saldo = Number(S.saldo || 0) + Number(sess.amount || 0);
  S.tx.unshift({
    t: `Top Up QRIS OJOL Payment (${sess.txId})`,
    tm: nowT(),
    a: Number(sess.amount || 0),
    d: 'in'
  });
  S.activeTopupSession = null;
  S.topupStep = 'select';
  closeSheet();
  toast(`Saldo ${fmt(sess.amount)} berhasil masuk ke OJOL Payment!`);
  render();
}

function refreshGeofenceAndAlerts() {
  if (S.screen !== 'navigasi' || !S.order) return;
  const gf = getGeofenceInfo(S.order);
  const strip = $('#geofence-strip');
  const distEl = $('#geofence-dist');
  const label = gf.meters === null ? 'Siap' : (gf.meters >= 1000 ? `${km1(gf.meters / 1000)} km` : `${gf.meters} m`);
  if (distEl) distEl.textContent = label;
  if (strip) {
    strip.classList.toggle('in-zone', gf.inside);
    const spans = strip.querySelectorAll('span');
    if (spans[1]) spans[1].textContent = gf.inside ? 'Dalam Radius ✓' : 'Di Luar Radius';
  }
  triggerGeofenceEnterAlert(S.order, gf, meters => {
    toast(`Masuk radius geofence 50m (${meters}m) · Siap konfirmasi!`);
  });
}

function activateHydratedOrder(hydrated) {
  stopSim();
  resetGeofenceAlert();
  S.order = hydrated;
  S.chatMsgs = [{
    from: 'them',
    text: `Halo Kak ${S.name.split(' ')[0]}, titik lokasi sudah sesuai pin ya. Pembayaran ${hydrated.payFixed === 'cash' ? 'TUNAI' : 'QRIS'}.`,
    time: nowT()
  }];
  S.minimized = false;
  S.showAllPoints = false;
  S.is3DNav = true;
  S.offRoute = false;
  S.simProgress = 0;
  S.smoothBearing = 0;
  S.appActiveForNext = true;
  S.online = true;
  S.pop = null;
}

function startDispatchListener() {
  if (unsubDispatch) {
    unsubDispatch();
    unsubDispatch = null;
  }
  if (!S.authed) return;
  syncDriverPresence();
  startLiveGPSWatch({
    onPosition: coord => {
      if (S.screen === 'navigasi' && S.order) {
        syncLiveDriverMarkerOnNav(coord);
        evaluateAutoOffRoute(coord, getActiveLegCoords(), meters => {
          toast(`Keluar jalur (${meters}m) · Rute ulang otomatis`);
          fitNavMap(S.simProgress, true, puckHtml());
          render();
        });
        refreshGeofenceAndAlerts();
      }
    },
    onSyncPresence: () => syncDriverPresence()
  });

  unsubDispatch = subscribeSearchingOrders(matchedOrder => {
    if (S.incomingOrder) return;
    if (S.smartTools.sambarOtomatis) {
      acceptIncomingOrder(matchedOrder);
      return;
    }
    S.incomingOrder = matchedOrder;
    S.incomingSec = 15;
    playRingtonePreview(S.ringtone);
    openSheet('incoming');
    clearIncomingCountdown();
    incomingTimer = setInterval(() => {
      if (!S.incomingOrder || !S.sh || S.sh.name !== 'incoming') {
        clearIncomingCountdown();
        return;
      }
      S.incomingSec--;
      if (S.incomingSec <= 0) {
        clearIncomingCountdown();
        S.incomingOrder = null;
        closeSheet();
        toast('Penawaran order dilewati otomatis');
        return;
      }
      openSheet('incoming');
    }, 1000);
  });
}

async function acceptIncomingOrder(candidate = null) {
  const target = candidate || S.incomingOrder;
  if (!target) return;
  clearIncomingCountdown();
  S.incomingOrder = null;
  closeSheet();

  const res = await claimOrderAtomic(target.id);
  if (!res.ok) {
    toast(res.reason || 'Order sudah diambil driver lain');
    return;
  }

  const hydrated = hydrateOrderForDriver(target);
  await updateOrderDispatchProgress(hydrated.id, 'assigned');

  if (S.order && S.order.status !== 'done') {
    const queued = enqueueChainedOrder(hydrated);
    if (queued) {
      playRingtonePreview(S.ringtone);
      toast(`Order #${hydrated.id} diamankan ke antrean beruntun!`);
      render();
    } else {
      toast('Antrean beruntun penuh (maks. 2 order)');
    }
    return;
  }

  activateHydratedOrder(hydrated);
  playRingtonePreview(S.ringtone);
  toast(`Order #${hydrated.id} (${hydrated.payFixed === 'cash' ? 'TUNAI' : 'QRIS'}) diterima!`);
  go('navigasi');
}

function loginUser(profile) {
  S.authed = true;
  if (profile.name) S.name = profile.name;
  if (profile.email) S.email = profile.email;
  if (profile.plate) S.plate = profile.plate;
  if (profile.phone) S.phone = profile.phone;
  if (profile.provider) S.authProvider = profile.provider;
  try {
    localStorage.setItem('ojol_driver_session', JSON.stringify({
      name: S.name,
      email: S.email,
      plate: S.plate,
      phone: S.phone,
      provider: S.authProvider
    }));
  } catch (_) {}
  syncWakeLock();
  startDispatchListener();
  toast(`Selamat datang, ${S.name}!`);
  go('beranda');
}


const AUTO_TEST_SEQUENCE = ['hemat', 'instant', 'food'];
let autoTestRemaining = 0;
let autoTestStep = 0;

async function dispatchNextAutoTestOrder() {
  if (!S.auto || autoTestRemaining <= 0) return;
  const svcTarget = AUTO_TEST_SEQUENCE[autoTestStep % AUTO_TEST_SEQUENCE.length];
  autoTestStep++;
  autoTestRemaining--;
  const labelMap = { hemat: 'Order Orang (Penumpang)', instant: 'Order Barang (Instant)', food: 'Order Makanan (Food)' };
  toast(`Uji Auto Order (${3 - autoTestRemaining}/3): ${labelMap[svcTarget] || svcTarget}`);
  await triggerSimulatedDispatchOrder(svcTarget);
}

async function triggerSimulatedDispatchOrder(forcedKey = null) {
  if (!S.authed) S.authed = true;
  const enabled = Object.keys(S.svcOn).filter(k => S.svcOn[k]);
  let pool = ORDERS_POOL.filter(o => enabled.includes(o.svc));
  if (forcedKey) pool = ORDERS_POOL.filter(o => o.subType === forcedKey || o.svc === forcedKey);
  else if (!pool.length) pool = ORDERS_POOL;

  pool = [...pool].sort((a, b) => (a.pk || 1) - (b.pk || 1));
  const raw = pool[S.simIdx % pool.length];
  S.simIdx++;

  if (!S.online) {
    S.online = true;
    await syncDriverPresence();
  }
  await createCustomerOrder(raw);
}

function getCurrentWaypoint() {
  const o = S.order;
  if (!o || !o.isMulti || !o.waypoints) return null;
  return o.waypoints[o.wpIdx] || o.waypoints[o.waypoints.length - 1];
}

function generateProofCanvasDataUrl(order, wp, item) {
  try {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 360;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3B2F2A';
    ctx.fillRect(0, 0, 480, 360);

    // Thermal paper receipt / shipping label card
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(78, 18, 324, 324, 10);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'center';
    const title = (wp?.outletName || wp?.senderName || 'OUTLET MITRA').slice(0, 28);
    ctx.fillText(title, 240, 52);

    ctx.font = '12px monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText((wp?.addr || 'Depok, Jabodetabek').slice(0, 38), 240, 72);

    ctx.strokeStyle = '#94A3B8';
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(96, 86);
    ctx.lineTo(384, 86);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 24px monospace';
    ctx.fillText(`KODE: ${item.code}`, 240, 120);

    ctx.font = '13px monospace';
    ctx.textAlign = 'left';
    const d = new Date();
    const ts = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${String(d.getFullYear()).slice(-2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    ctx.fillText(`Waktu   : ${ts}`, 102, 152);
    ctx.fillText(`Penerima: ${(item.recipient || '-').slice(0, 22)}`, 102, 174);
    ctx.fillText(`Layanan : ${order?.svc === 'instant' ? 'OJOL Instant' : 'OJOL Food'}`, 102, 196);

    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(96, 212);
    ctx.lineTo(384, 212);
    ctx.stroke();

    ctx.font = 'bold 13px monospace';
    ctx.fillText((item.desc || '1x Paket Pesanan').slice(0, 32), 102, 238);

    ctx.font = 'bold 15px monospace';
    ctx.fillStyle = '#059669';
    ctx.fillText(`Total   : ${fmt(item.itemPrice || order?.fare || 25000)}`, 102, 274);
    ctx.fillText(`Status  : ${order?.payFixed === 'cash' ? 'TUNAI' : 'QRIS LUNAS'}`, 102, 298);

    return c.toDataURL('image/jpeg', 0.86);
  } catch (_) {
    return '';
  }
}

function saveBatchItemPhoto(itemId, customDataUrl = '') {
  const o = S.order;
  if (!o || !o.isMulti) return;
  const wp = getCurrentWaypoint();
  if (!wp || !wp.items) return;
  const target = wp.items.find(it => it.id === itemId) || wp.items.find(it => !it.photoTaken);
  if (!target) return;

  const d = new Date();
  target.photoTaken = true;
  target.photoTime = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  target.photoDataUrl = customDataUrl || generateProofCanvasDataUrl(o, wp, target);

  recordOrderAuditEvent({
    orderId: o.id,
    pointNum: wp.pointNum,
    code: target.code,
    action: wp.type === 'pickup' ? 'PHOTO_PICKUP' : 'PHOTO_DELIVERY',
    note: `${wp.type === 'pickup' ? 'Ambil' : 'Serah'} · ${target.recipient}`
  });

  if (wp.items.every(it => it.photoTaken)) {
    o.wpPhase = 'ready_to_confirm';
    toast(`Semua foto (${wp.items.length}) lengkap! Geser tombol hijau untuk lanjut.`);
  } else {
    const nextIdx = wp.items.findIndex(it => !it.photoTaken);
    if (nextIdx >= 0) S.activeBatchTabIdx = nextIdx;
    toast(`Foto #${target.code} tersimpan! Lanjut foto pesanan berikutnya.`);
  }
  render();
}

function pressSudahSampai() {
  const o = S.order;
  if (!o) return;
  const gf = getGeofenceInfo(o);
  if (!gf.inside && S.simProgress < 0.96) {
    toast(`Masih ${gf.meters}m dari titik (geofence 50m). Dekati titik lokasi!`);
  }
  stopSim();
  S.simProgress = 0;
  S.offRoute = false;
  updateOrderDispatchProgress(o.id, 'arrived_pickup');
  if (o.isMulti) {
    o.wpPhase = 'arrived_photo';
    S.activeBatchTabIdx = 0;
    S.showPickupGuideline = false;
    toast('Tiba di titik lokasi · Cek & foto tiap kode pesanan');
    render();
    return;
  }
  o.status = 'at_pickup';
  toast('Tiba di titik penjemputan');
  render();
}

function takeItemPhoto() {
  const o = S.order;
  if (!o || !o.isMulti) return;
  const wp = getCurrentWaypoint();
  if (wp && wp.items) {
    const target = wp.items.find(it => it.id === o.activePhotoItem) || wp.items.find(it => !it.photoTaken);
    if (target) {
      target.photoTaken = true;
      recordOrderAuditEvent({
        orderId: o.id,
        pointNum: wp.pointNum,
        code: target.code,
        action: wp.type === 'pickup' ? 'PHOTO_PICKUP' : 'PHOTO_DELIVERY',
        note: `${wp.type === 'pickup' ? 'Ambil' : 'Serah'} · ${target.recipient}`
      });
      toast(`Foto & audit kode #${target.code} tersimpan!`);
    }
    if (wp.items.every(it => it.photoTaken)) o.wpPhase = 'ready_to_confirm';
  }
  closeSheet();
  render();
}

function confirmPickupOrDropWaypoint() {
  const o = S.order;
  if (!o || !o.isMulti) return;
  const wp = getCurrentWaypoint();
  const missing = wp.items.find(it => !it.photoTaken);
  if (missing) {
    toast(`Wajib foto kode #${missing.code} terlebih dahulu!`);
    o.activePhotoItem = missing.id;
    openSheet('camera');
    return;
  }
  stopSim();
  resetGeofenceAlert();
  S.simProgress = 0;
  S.offRoute = false;
  o.driverPos = [...wp.coord];
  if (o.wpIdx < o.waypoints.length - 1) {
    o.wpIdx++;
    o.wpPhase = 'to_point';
    const nextWp = getCurrentWaypoint();
    if (nextWp.type === 'drop') {
      nextWp.items.forEach(it => { it.photoTaken = false; });
      updateOrderDispatchProgress(o.id, 'in_transit');
    }
    toast(`Lanjut ke Titik ${nextWp.pointNum}`);
    render();
    fitNavMap(0, true, puckHtml(), w => toast(`${w.label}: ${w.senderName}`));
  } else {
    completeOrderFinal();
  }
}

function completeOrderFinal() {
  const o = S.order;
  if (!o) return;
  stopSim();
  resetGeofenceAlert();
  closeSheet();
  if (o.isMulti && Array.isArray(o.waypoints) && o.waypoints.length) {
    setDriverCoords(o.waypoints[o.waypoints.length - 1].coord);
  } else if (o.dCoord) {
    setDriverCoords(o.dCoord);
  }
  updateOrderDispatchProgress(o.id, 'completed');
  const effFee = computeEffectiveFee(o.fee, o.fare);
  const finalNet = o.fare + o.bonus - effFee;
  S.earn.tarif += o.fare;
  S.earn.bonus += o.bonus;
  S.earn.potongan -= effFee;
  S.bySvc[o.svc] = (S.bySvc[o.svc] || 0) + finalNet;
  S.slots[slotIdx()] += finalNet;
  S.orders++;
  S.lifetimeOrders++;
  if (o.payFixed === 'qris') {
    S.saldo += finalNet;
    S.settlementQrisToday += finalNet;
  } else {
    S.saldo -= effFee;
    S.settlementCashToday += (o.fare + effFee);
  }
  S.tx.unshift({ t: `Order ${o.kind} (${o.payFixed.toUpperCase()})`, d: `Hari ini, ${nowT()}`, a: finalNet, k: SVC[o.svc].ic });
  S.online = S.appActiveForNext;
  syncDriverPresence();
  go('selesai');
  if (S.auto && autoTestRemaining > 0) {
    setTimeout(() => { if (S.auto && autoTestRemaining > 0) dispatchNextAutoTestOrder(); }, 1400);
  }
}

function startSimMovement() {
  if (S.simRunning) {
    stopSim();
    toast('Perjalanan dijeda');
    render();
    return;
  }
  if (!S.order) return;
  if (S.simProgress >= 1) S.simProgress = 0;
  S.simRunning = true;
  S.is3DNav = true;
  const wpLabel = S.order.isMulti ? `Titik ${getCurrentWaypoint().pointNum}` : 'Titik Tujuan';
  render();

  const durationMs = 6500;
  const stepFrame = ts => {
    if (!S.order || !S.simRunning) { stopSim(); return; }
    if (!simLastTs) simLastTs = ts;
    const dt = Math.min(80, ts - simLastTs);
    simLastTs = ts;
    S.simProgress = Math.min(1, S.simProgress + dt / durationMs);
    updateNavDriverStep(S.simProgress);
    refreshGeofenceAndAlerts();
    const sp = $('#live-speed');
    if (sp) sp.textContent = String(Math.round(34 + Math.sin(S.simProgress * Math.PI) * 14));

    if (S.simProgress >= 1) {
      stopSim();
      toast(`Tiba di ${wpLabel}! Tekan Sudah Sampai`);
      render();
      return;
    }
    simRafId = requestAnimationFrame(stepFrame);
  };
  simRafId = requestAnimationFrame(stepFrame);
}

function locateRealGPS() {
  const hm = getHomeMap();
  if (!navigator.geolocation) {
    if (hm) hm.flyTo(DRV_COORDS, 15.5, { animate: true, duration: .4 });
    toast('Lokasi dipusatkan (Jabodetabek)');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      setDriverCoords([pos.coords.latitude, pos.coords.longitude]);
      S.gpsLiveActive = true;
      S.gpsAccuracyM = Math.round(pos.coords.accuracy || 10);
      S.gpsStreet = `GPS Live (±${S.gpsAccuracyM}m) · ${DRV_COORDS[0].toFixed(4)}, ${DRV_COORDS[1].toFixed(4)}`;
      syncDriverPresence();
      if (hm) hm.flyTo(DRV_COORDS, 16, { animate: true, duration: .4 });
      render();
      toast('Lokasi GPS perangkat diperbarui');
    },
    () => {
      if (hm) hm.flyTo(DRV_COORDS, 15.5, { animate: true, duration: .4 });
      toast('Lokasi dipusatkan ke titik siaga');
    },
    { timeout: 3000 }
  );
}

const VIEWS = {
  beranda: renderHomeView,
  navigasi: renderNavView,
  pelanggan: () => renderCustomerView(S.customerOrder),
  tujuan: renderDestinationView,
  pendapatan: renderEarningsView,
  dompet: renderWalletView,
  pengaturan: renderSettingsView,
  selesai: renderCompletedView
};

const NAVS = [
  ['beranda', 'Beranda', 'home'],
  ['tujuan', 'Tujuan', 'compass'],
  ['pendapatan', 'Pendapatan', 'chart'],
  ['dompet', 'Dompet', 'wallet'],
  ['pengaturan', 'Akun', 'user']
];

function render() {
  applyTheme();
  const sc = $('#screen');
  const fill = S.authed && (S.screen === 'beranda' || S.screen === 'navigasi');
  sc.className = 'screen' + (fill ? ' fill' : '');

  if (!S.authed) {
    sc.innerHTML = renderAuthView();
    $('#nav-wrap').hidden = true;
    return;
  }

  sc.innerHTML = (VIEWS[S.screen] || renderHomeView)();
  const navWrap = $('#nav-wrap');
  navWrap.hidden = ['navigasi', 'selesai'].includes(S.screen);
  $('#nav').innerHTML = NAVS.map(([k, n, i]) =>
    `<button class="${S.screen === k ? 'on' : ''}" data-act="go" data-v="${k}">${ic(i, 18)}${n}</button>`
  ).join('');

  if (S.screen === 'beranda') setTimeout(() => initHomeLeaflet(puckHtml()), 20);
  if (S.screen === 'navigasi') {
    setTimeout(() => initNavLeaflet(puckHtml(), (p, lock) => fitNavMap(p, lock, puckHtml(), w => toast(`${w.label}: ${w.senderName}`))), 20);
  }
}

function go(name) {
  if (name === 'navigasi' && !S.order) name = 'beranda';
  S.screen = name;
  S.pop = null;
  render();
}

const ACTIONS = {
  go: v => { closeSheet(); go(v); },
  'auth-tab': v => { S.authTab = v; S.authStep = 1; render(); },
  'next-auth-step': () => {
    const nmKtp = ($('#auth-nama-ktp')?.value || '').trim();
    const ph = ($('#auth-phone')?.value || '').trim();
    const pl = ($('#auth-plate')?.value || '').trim();
    const motor = ($('#auth-motor')?.value || '').trim();
    const providerName = ($('#auth-payout-provider')?.value || 'DANA').trim();
    const accountNumber = ($('#auth-payout-account')?.value || ph).trim();
    const em = ($('#auth-email')?.value || '').trim();
    if (nmKtp) S.kycProfile.namaKtp = nmKtp;
    if ($('#auth-nama-sim')?.value) S.kycProfile.namaSim = $('#auth-nama-sim').value.trim();
    if ($('#auth-nama-stnk')?.value) S.kycProfile.namaStnk = $('#auth-nama-stnk').value.trim();
    if (ph) S.phone = ph;
    if (pl) S.plate = pl.toUpperCase();
    if (motor) S.motorType = motor;
    if (em) S.email = em;
    S.payoutConfig = { ...(S.payoutConfig || {}), providerName, accountNumber, accountHolder: nmKtp || S.name };
    S.authStep = 2;
    render();
  },
  'prev-auth-step': () => { S.authStep = 1; render(); },
  'submit-auth': async () => {
    const em = ($('#auth-email')?.value || '').trim() || 'mitra@ojol.id';
    const pw = ($('#auth-pass')?.value || '').trim() || '12345678';
    const nmKtp = ($('#auth-nama-ktp')?.value || '').trim();
    const nm = nmKtp || S.name;
    const ph = ($('#auth-phone')?.value || '').trim() || S.phone;
    const pl = ($('#auth-plate')?.value || '').trim() || S.plate;
    const motor = ($('#auth-motor')?.value || '').trim() || S.motorType;
    const payoutType = ($('#auth-payout-type')?.value || 'EWALLET').trim();
    const providerName = ($('#auth-payout-provider')?.value || 'DANA').trim();
    const accountNumber = ($('#auth-payout-account')?.value || ph).trim();

    S.payoutConfig = {
      payoutType,
      providerName,
      accountNumber,
      accountHolder: nm
    };

    if (S.authTab === 'register') {
      resetAccountToAnggotaZero({
        name: nm,
        email: em,
        phone: ph,
        plate: pl,
        motorType: motor,
        kycProfile: {
          namaKtp: nmKtp || nm,
          namaSim: ($('#auth-nama-sim')?.value || '').trim() || nm,
          namaStnk: ($('#auth-nama-stnk')?.value || '').trim() || nm
        }
      });
    }

    try {
      if (S.authTab === 'register') await firebaseEmailRegister(em, pw, nm);
      else await firebaseEmailLogin(em, pw);
    } catch (_) {}

    const wId = resolveUnifiedWalletId(em, S.uid);
    S.walletId = wId;
    ensureUnifiedWalletDoc({ walletId: wId, ownerName: nm, ownerEmail: em, initialBalance: S.saldo });
    loginUser({ name: nm, email: em, phone: ph, plate: pl, provider: `Firebase Auth (${FIREBASE_CONFIG.projectId})` });
  },
  'google-auth': async () => {
    let name = S.name;
    let email = S.email;
    try {
      const cred = await firebaseGoogleSignIn();
      if (cred?.user?.displayName) name = cred.user.displayName;
      if (cred?.user?.email) email = cred.user.email;
    } catch (_) {}
    loginUser({ name, email, provider: `Google Sign-In (${FIREBASE_CONFIG.projectId})` });
  },
  logout: async () => {
    stopSim();
    stopLiveGPSWatch();
    clearChainedQueue();
    await releaseWakeLock();
    clearIncomingCountdown();
    if (unsubDispatch) { unsubDispatch(); unsubDispatch = null; }
    S.online = false;
    await syncDriverPresence();
    await firebaseSignOut();
    S.authed = false;
    S.order = null;
    S.incomingOrder = null;
    try { localStorage.removeItem('ojol_driver_session'); } catch (_) {}
    toast('Berhasil keluar akun');
    render();
  },
  online: () => {
    S.online = !S.online;
    syncDriverPresence();
    toast(S.online ? 'Status ON · Mendengarkan order Firestore' : 'Status OFF');
    render();
  },
  auto: async () => {
    S.auto = !S.auto;
    S.smartTools.sambarOtomatis = S.auto;
    if (S.auto) {
      if (!S.online) {
        S.online = true;
        await syncDriverPresence();
      }
      autoTestRemaining = 3;
      autoTestStep = 0;
      toast('Auto Order ON · Siap 3x uji order (Orang, Barang, Makanan)');
      render();
      setTimeout(() => {
        if (S.auto) dispatchNextAutoTestOrder();
      }, 550);
    } else {
      autoTestRemaining = 0;
      toast('Auto Order OFF');
      render();
    }
  },
  heat: () => { S.heat = !S.heat; render(); },
  'zoom-home-in': () => getHomeMap()?.zoomIn(0.5),
  'zoom-home-out': () => getHomeMap()?.zoomOut(0.5),
  recenter: () => locateRealGPS(),
  'zoom-nav-in': () => getNavMap()?.zoomIn(0.5),
  'zoom-nav-out': () => getNavMap()?.zoomOut(0.5),
  'recenter-nav': () => { S.is3DNav = true; fitNavMap(S.simProgress, true, puckHtml()); toast('Fokus 3D ke arah jalur'); },
  'toggle-3d': () => { S.is3DNav = !S.is3DNav; fitNavMap(S.simProgress, true, puckHtml()); render(); },
  'arahkan-minimize': () => {
    S.minimized = true;
    S.is3DNav = true;
    S.showAllPoints = false;
    render();
    setTimeout(() => fitNavMap(S.simProgress, true, puckHtml()), 40);
    toast('Panel diminimalkan · Fokus penuh navigasi 3D');
  },
  'toggle-points-list': () => { S.showAllPoints = !S.showAllPoints; render(); },
  'toggle-min': () => { S.minimized = !S.minimized; render(); },
  'toggle-sim': () => startSimMovement(),
  'sim-reroute': () => {
    S.offRoute = !S.offRoute;
    toast(S.offRoute ? 'Menyimpang! Menghitung rute tercepat baru...' : 'Kembali ke rute utama');
    fitNavMap(S.simProgress, true, puckHtml());
    render();
  },
  'select-batch-tab': v => {
    S.activeBatchTabIdx = Math.max(0, +v || 0);
    render();
  },
  'toggle-pickup-guideline': () => {
    S.showPickupGuideline = !S.showPickupGuideline;
    render();
  },
  'batch-back-to-map': () => {
    if (S.order && S.order.isMulti) {
      S.order.wpPhase = 'to_point';
      render();
      fitNavMap(S.simProgress, true, puckHtml());
    }
  },
  'capture-batch-sim': v => {
    saveBatchItemPhoto(v);
  },
  'delete-batch-photo': v => {
    const o = S.order;
    if (!o || !o.isMulti) return;
    const wp = getCurrentWaypoint();
    const target = wp?.items?.find(it => it.id === v);
    if (target) {
      target.photoTaken = false;
      target.photoDataUrl = '';
      o.wpPhase = 'arrived_photo';
      toast(`Foto #${target.code} dihapus, silakan foto ulang`);
      render();
    }
  },
  'sudah-sampai': () => pressSudahSampai(),
  'photo-item': v => { if (S.order) S.order.activePhotoItem = v; openSheet('camera'); },
  'capture-photo': () => takeItemPhoto(),
  'confirm-wp': () => confirmPickupOrDropWaypoint(),
  'pax-boarded': () => {
    if (S.order) {
      S.order.status = 'to_drop';
      resetGeofenceAlert();
      updateOrderDispatchProgress(S.order.id, 'in_transit');
      render();
      fitNavMap(0, true, puckHtml());
    }
  },
  'pax-arrive-drop': () => completeOrderFinal(),
  'toggle-next-app': () => { S.appActiveForNext = !S.appActiveForNext; toast(S.appActiveForNext ? 'Tetap ON setelah order' : 'OFF otomatis setelah order selesai'); render(); },
  pop: v => { S.pop = S.pop === v ? null : v; render(); },
  popclose: () => { S.pop = null; render(); },
  'set-mapstyle': v => { S.mapStyle = v; S.pop = null; render(); toast('Gaya peta diperbarui'); },
  svc: v => {
    const on = Object.keys(S.svcOn).filter(k => S.svcOn[k]);
    if (S.svcOn[v] && on.length === 1) { toast('Minimal 1 layanan aktif'); return; }
    S.svcOn[v] = !S.svcOn[v];
    syncDriverPresence();
    render();
  },
  'accept-incoming': () => acceptIncomingOrder(),
  'decline-incoming': () => {
    clearIncomingCountdown();
    S.incomingOrder = null;
    closeSheet();
    toast('Order dilewati');
  },
  'publish-customer-order': async v => {
    const tpl = ORDERS_POOL[+v] || ORDERS_POOL[0];
    if (!S.online) {
      S.online = true;
      await syncDriverPresence();
    }
    const created = await createCustomerOrder(tpl);
    S.customerOrder = created;
    if (unsubCustOrder) unsubCustOrder();
    unsubCustOrder = subscribeCustomerOrderStatus(created.id, latest => {
      S.customerOrder = latest;
      if (S.screen === 'pelanggan') render();
    });
    toast(`Order #${created.id} dikirim ke antrean Firestore!`);
    render();
  },
  'sim-food-double': () => triggerSimulatedDispatchOrder('food-double'),
  'sim-instant-multi': () => triggerSimulatedDispatchOrder('instant-multi'),
  'start-next-chained': () => {
    const next = shiftNextChainedOrder();
    if (!next) { S.order = null; go('beranda'); return; }
    activateHydratedOrder(next);
    toast(`Memulai order beruntun #${next.id}`);
    go('navigasi');
  },
  'sync-offline-now': async () => {
    const n = await flushOfflineSyncQueue();
    toast(n ? `${n} catatan audit berhasil disinkronkan` : 'Semua data sudah tersinkron');
    render();
  },
  'search-jabodetabek': async () => {
    const q = $('#dest-query')?.value || '';
    S.destSearching = true;
    render();
    const res = await searchJabodetabekPlaces(q);
    S.destSearching = false;
    if (res.error) toast(res.error);
    S.destSearchResults = res.items;
    render();
  },
  'apply-search-dest': v => { const it = S.destSearchResults[+v]; if (it) { S.destination = it; toast(`Tujuan searah: ${it.name}`); render(); } },
  'pick-preset-dest': v => { const it = DEST_PRESETS[+v]; if (it) { S.destination = it; toast(`Tujuan searah: ${it.name}`); render(); } },
  'clear-dest': () => { S.destination = null; render(); },
  'set-period': v => { S.earnPeriod = v; render(); },
  'clear-kyc-photo': key => {
    if (S.kycProfile && key in S.kycProfile) {
      S.kycProfile[key] = '';
      render();
    }
  },
  'open-withdraw': () => openSheet('withdraw'),
  'submit-withdraw': async () => {
    const providerName = ($('#wd-provider')?.value || 'BCA (ATM / Mobile)').trim();
    const accountNumber = ($('#wd-account-no')?.value || '').trim();
    const accountHolder = ($('#wd-account-holder')?.value || S.name || '').trim();
    const amount = Number($('#wd-amount')?.value || 0);

    if (!accountNumber) {
      toast('Masukkan nomor rekening atau nomor HP e-wallet tujuan.');
      return;
    }
    if (amount < 10000) {
      toast('Minimal pencairan saldo adalah Rp 10.000.');
      return;
    }

    const wId = resolveUnifiedWalletId(S.email, S.uid);
    const res = await requestWalletWithdrawal({
      walletId: wId,
      ownerName: S.name,
      channelType: providerName.includes('E-Wallet') ? 'EWALLET' : 'BANK_ATM',
      providerName,
      accountNumber,
      accountHolder,
      amount,
      localFallbackBalance: S.saldo
    });

    if (!res.ok) {
      toast(res.reason || 'Saldo tidak mencukupi.');
      return;
    }

    S.saldo = res.balance;
    S.tx.unshift({
      t: `Cair ke ${providerName} (${accountNumber})`,
      tm: nowT(),
      a: amount,
      d: 'out'
    });
    S.withdrawHistory = [res.record, ...(S.withdrawHistory || [])].slice(0, 15);
    closeSheet();
    toast(`Pengajuan pencairan ${fmt(amount)} ke ${providerName} berhasil dicatat!`);
    render();
  },
  'open-topup': () => { S.topupStep = 'select'; openSheet('topup'); },
  'pick-topup': v => {
    S.topupAmt = +v;
    openSheet('topup');
  },
  'generate-qris': async () => {
    const customInput = Number($('#custom-topup-amt')?.value || 0);
    if (customInput >= 1500) S.topupAmt = Math.round(customInput);
    if (S.topupAmt < 1500) {
      toast('Minimal nominal QRIS Xendit adalah Rp 1.500');
      return;
    }


    const wId = resolveUnifiedWalletId(S.email, S.uid);
    const session = await createUnifiedTopupQris({
      walletId: wId,
      ownerName: S.name,
      ownerEmail: S.email,
      ownerPhone: S.phone,
      amount: S.topupAmt,
      sourceApp: 'driver'
    });

    S.activeTopupSession = session;
    S.topupStep = 'qr';
    S.qrisSeconds = 900;
    openSheet('topup');
  },
  'check-xendit-status': async () => {
    const sess = S.activeTopupSession;
    if (!sess) return;
    if (!sess.qrId) {
      toast('QRIS siap digunakan. Tekan tombol hijau untuk konfirmasi uji masuk saldo dompet.');
      return;
    }
    toast('Mengecek status pembayaran...');
    const st = await checkXenditQrisStatus({
      qrId: sess.qrId,
      referenceId: sess.txId
    });
    if (st && st.paid) {
      if (qrisTimer) clearInterval(qrisTimer);
      await finalizePaidQrisTopup(sess);
    } else {
      toast(`Status pembayaran saat ini: ${st?.status || 'MENUNGGU PEMBAYARAN'}`);
    }
  },
  'focus-dest-on-map': () => {
    closeSheet();
    go('beranda');
    toast('Menampilkan rute searah tujuan saya di peta');
  },
  'clear-dest-close': () => {
    S.destination = null;
    closeSheet();
    render();
    toast('Mode Tujuan Saya dimatikan');
  },
  'back-topup-select': () => {
    if (qrisTimer) clearInterval(qrisTimer);
    S.topupStep = 'select';
    openSheet('topup');
  },
  'confirm-topup-qris': async () => {
    const sess = S.activeTopupSession;
    if (qrisTimer) clearInterval(qrisTimer);
    await finalizePaidQrisTopup(sess);
  },
  'set-radius': v => {
    S.radiusKm = +v;
    syncDriverPresence();
    toast(S.radiusKm ? `Radius maksimal ${S.radiusKm} km` : 'Semua jarak aktif');
    render();
  },
  'test-ringtone': () => { playRingtonePreview(S.ringtone); toast('Memutar pratinjau nada dering...'); },
  'toggle-smart': (_v, el) => {
    const k = el.getAttribute('aria-label');
    if (k && k in S.smartTools) {
      S.smartTools[k] = !S.smartTools[k];
      if (k === 'sambarOtomatis') S.auto = S.smartTools[k];
      render();
    }
  },
  'toggle-keep': async () => {
    S.keepScreenOn = !S.keepScreenOn;
    await syncWakeLock();
    toast(S.keepScreenOn ? 'Wake Lock aktif: layar tetap menyala' : 'Wake Lock nonaktif');
    render();
  },
  'ext-map': () => toast('Membuka aplikasi peta eksternal...'),
  'pick-cancel-reason': v => { S.cancelReason = v; openSheet('cancel-confirm'); },
  'confirm-cancel-order': () => {
    stopSim();
    const r = S.cancelReason;
    if (S.order) updateOrderDispatchProgress(S.order.id, 'cancelled', { cancelReason: r });
    S.order = null;
    closeSheet();
    toast(`Order dibatalkan: ${r}`);
    go('beranda');
  },
  'send-chat': v => {
    S.chatMsgs.push({ from: 'me', text: v, time: nowT() });
    openSheet('chatpax');
    setTimeout(() => {
      if (!S.sh || S.sh.name !== 'chatpax') return;
      S.chatMsgs.push({ from: 'them', text: 'Baik Kak, terima kasih infonya. Ditunggu ya!', time: nowT() });
      openSheet('chatpax');
    }, 700);
  },
  'send-chat-input': () => {
    const txt = ($('#chat-input')?.value || '').trim();
    if (txt) ACTIONS['send-chat'](txt);
  },
  'open-call': () => {
    S.callSec = 0;
    S.callMuted = false;
    S.callSpeaker = true;
    openSheet('voip');
    if (callTimer) clearInterval(callTimer);
    callTimer = setInterval(() => {
      if (!S.sh || S.sh.name !== 'voip') { clearInterval(callTimer); return; }
      S.callSec++;
      openSheet('voip');
    }, 1000);
  },
  'toggle-mute': () => { S.callMuted = !S.callMuted; openSheet('voip'); },
  'toggle-speaker': () => { S.callSpeaker = !S.callSpeaker; openSheet('voip'); },
  'end-call': () => { closeSheet(); toast('Panggilan VoIP berakhir'); },
  doneok: () => { S.order = null; go('beranda'); },
  sheet: v => openSheet(v),
  close: () => closeSheet()
};

window.addEventListener('online', async () => {
  S.networkOnline = true;
  const n = await flushOfflineSyncQueue();
  if (n) toast(`Kembali online · ${n} catatan audit disinkronkan`);
  if (S.authed) syncDriverPresence();
  render();
});

window.addEventListener('offline', () => {
  S.networkOnline = false;
  toast('Mode Offline · Catatan audit disimpan lokal');
  render();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    syncWakeLock();
    if (S.authed) syncDriverPresence();
  }
});

let touchStartY = 0;
document.addEventListener('touchstart', e => {
  const p = e.target.closest('#swipe-panel');
  if (p) touchStartY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener('touchend', e => {
  const p = e.target.closest('#swipe-panel');
  if (!p || !e.changedTouches.length) return;
  const dy = e.changedTouches[0].clientY - touchStartY;
  if (dy > 38 && !S.minimized) { S.minimized = true; render(); }
  else if (dy < -38 && S.minimized) { S.minimized = false; render(); }
}, { passive: true });

document.addEventListener('change', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.act === 'set-theme') { S.theme = el.value; render(); }
  if (el.dataset.act === 'set-ringtone') { S.ringtone = el.value; playRingtonePreview(S.ringtone); }
});

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const f = ACTIONS[el.dataset.act];
  if (f) f(el.dataset.v, el, e);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

initOfflineQueueCounter();

try {
  const saved = null; // Selalu tampilkan layar login saat aplikasi dibuka
  if (saved) {
    const p = JSON.parse(saved);
    if (p && p.name) {
      S.authed = true;
      S.name = p.name;
      S.email = p.email || S.email;
      S.plate = p.plate || S.plate;
      S.authProvider = p.provider || S.authProvider;
      syncWakeLock();
      startDispatchListener();
    }
  }
} catch (_) {}

render();


document.addEventListener('change', e => {
  const inp = e.target;
  if (inp && inp.matches && inp.matches('input[data-batch-file]')) {
    const itemId = inp.getAttribute('data-batch-file');
    const file = inp.files && inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      saveBatchItemPhoto(itemId, String(ev.target?.result || ''));
    };
    reader.readAsDataURL(file);
  }
});

let slidingThumb = null;
let slideStartX = 0;
document.addEventListener('pointerdown', e => {
  const thumb = e.target.closest?.('#batch-slide-thumb');
  if (!thumb) return;
  slidingThumb = thumb;
  slideStartX = e.clientX;
  thumb.setPointerCapture?.(e.pointerId);
});
document.addEventListener('pointermove', e => {
  if (!slidingThumb) return;
  const track = document.getElementById('batch-slide-track');
  const fill = document.getElementById('batch-slide-fill');
  if (!track) return;
  const maxTravel = Math.max(40, track.clientWidth - slidingThumb.clientWidth - 10);
  const dx = Math.max(0, Math.min(maxTravel, e.clientX - slideStartX));
  slidingThumb.style.transform = `translateX(${dx}px)`;
  if (fill) fill.style.width = `${dx + slidingThumb.clientWidth + 6}px`;
  if (dx >= maxTravel * 0.86) {
    slidingThumb = null;
    confirmPickupOrDropWaypoint();
  }
});
document.addEventListener('pointerup', () => {
  if (!slidingThumb) return;
  slidingThumb.style.transform = 'translateX(0px)';
  const fill = document.getElementById('batch-slide-fill');
  if (fill) fill.style.width = '0px';
  slidingThumb = null;
});


document.addEventListener('change', e => {
  const inp = e.target;
  if (inp && inp.matches && inp.matches('input[data-kyc-file]')) {
    const key = inp.getAttribute('data-kyc-file');
    const file = inp.files && inp.files[0];
    if (!file || !key) return;
    const reader = new FileReader();
    reader.onload = ev => {
      S.kycProfile = { ...(S.kycProfile || {}), [key]: String(ev.target?.result || '') };
      render();
    };
    reader.readAsDataURL(file);
  }
});
