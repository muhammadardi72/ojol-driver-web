import './styles/app.css';
import {
  S, SVC, DRV_COORDS, DEST_PRESETS, ORDERS_POOL,
  fmt, km1, nowT, slotIdx, setDriverCoords, computeEffectiveFee
} from './state/store.js';
import {
  FIREBASE_CONFIG,
  firebaseEmailLogin,
  firebaseEmailRegister,
  firebaseGoogleSignIn,
  firebaseCheckRedirectResult,
  subscribeFirebaseAuth,
  firebaseSignOut,
  formatFirebaseAuthError
} from './config/firebase.js';
import { playRingtonePreview } from './services/audio.js';
import { loadAmapSdk } from './services/amapLoaderService.js';
import L from 'leaflet';
import {
  isDarkEffective, initHomeLeaflet, initNavLeaflet, fitNavMap, updateNavDriverStep,
  syncLiveDriverMarkerOnNav, getActiveLegCoords, getHomeMap, getNavMap, fetchRoadPolyline
} from './services/mapService.js';
import { searchJabodetabekPlaces } from './services/placesService.js';
import {
  syncDriverPresence,
  subscribeSearchingOrders,
  claimOrderAtomic,
  hydrateOrderForDriver,
  updateOrderDispatchProgress
} from './services/dispatchService.js';
import {
  resolveUnifiedWalletId,
  ensureUnifiedWalletDoc,
  subscribeUnifiedWallet,
  subscribeUnifiedLedger,
  createUnifiedTopupQris,
  confirmUnifiedTopupQris,
  creditUnifiedWalletOnOrderComplete
} from './services/unifiedWalletService.js';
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

let unsubWalletSync = null;
let unsubLedgerSync = null;

function applyAuthenticatedUser(fbUser, extra = {}) {
  const wasAuthed = S.authed;
  S.authed = true;
  S.authLoading = false;
  S.uid = fbUser.uid || '';
  if (fbUser.email) S.email = fbUser.email;
  if (extra.name) S.name = extra.name;
  else if (fbUser.displayName) S.name = fbUser.displayName;
  else if (fbUser.email && (!S.name || S.name === 'Budi Santoso')) S.name = fbUser.email.split('@')[0];
  if (extra.plate) S.plate = extra.plate;
  if (extra.phone) S.phone = extra.phone;
  const isGoogle = fbUser.providerData?.some(p => p.providerId === 'google.com');
  S.authProvider = isGoogle ? `Google Account (${FIREBASE_CONFIG.projectId})` : `Firebase Email (${FIREBASE_CONFIG.projectId})`;

  S.walletId = resolveUnifiedWalletId(S.email, S.uid);
  ensureUnifiedWalletDoc({
    walletId: S.walletId,
    ownerName: S.name,
    ownerEmail: S.email,
    initialBalance: S.saldo
  }).then(w => {
    if (w && typeof w.balance === 'number') {
      S.saldo = w.balance;
      render();
    }
  });

  if (unsubWalletSync) unsubWalletSync();
  unsubWalletSync = subscribeUnifiedWallet(S.walletId, w => {
    if (typeof w.balance === 'number') {
      S.saldo = w.balance;
      render();
    }
  });

  if (unsubLedgerSync) unsubLedgerSync();
  unsubLedgerSync = subscribeUnifiedLedger(S.walletId, rows => {
    S.unifiedLedger = rows;
  });

  syncWakeLock();
  startDispatchListener();
  if (!wasAuthed) {
    toast(`Masuk sebagai ${S.name} (${S.email})`);
    go('beranda');
  } else {
    render();
  }
}

function getCurrentWaypoint() {
  const o = S.order;
  if (!o || !o.isMulti || !o.waypoints) return null;
  return o.waypoints[o.wpIdx] || o.waypoints[o.waypoints.length - 1];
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
    const wp = getCurrentWaypoint();
    render();
    const firstPending = wp.items.find(it => !it.photoTaken);
    if (firstPending) {
      o.activePhotoItem = firstPending.id;
      openSheet('camera');
    }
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
  const effFee = computeEffectiveFee(o.fee);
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
    creditUnifiedWalletOnOrderComplete({
      walletId: S.walletId,
      amount: finalNet,
      txId: `${o.id}-NET`,
      title: `Pendapatan Order #${o.id} (${o.kind})`
    });
  } else {
    S.saldo -= effFee;
    S.settlementCashToday += (o.fare + effFee);
  }
  S.tx.unshift({ t: `Order ${o.kind} (${o.payFixed.toUpperCase()})`, d: `Hari ini, ${nowT()}`, a: finalNet, k: SVC[o.svc].ic });
  S.online = S.appActiveForNext;
  syncDriverPresence();
  go('selesai');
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
  'auth-tab': v => { S.authTab = v; render(); },
  'submit-auth': async () => {
    const em = ($('#auth-email')?.value || '').trim();
    const pw = ($('#auth-pass')?.value || '').trim();
    const nm = ($('#auth-name')?.value || '').trim();
    const ph = ($('#auth-phone')?.value || '').trim();
    const pl = ($('#auth-plate')?.value || '').trim();
    if (!em || !pw) {
      toast('Masukkan email dan kata sandi terlebih dahulu.');
      return;
    }
    S.authLoading = true;
    render();
    try {
      const cred = S.authTab === 'register'
        ? await firebaseEmailRegister(em, pw, nm)
        : await firebaseEmailLogin(em, pw);
      if (cred?.user) {
        applyAuthenticatedUser(cred.user, { name: nm, phone: ph, plate: pl });
      }
    } catch (err) {
      S.authLoading = false;
      render();
      toast(formatFirebaseAuthError(err));
    }
  },
  'google-auth': async () => {
    S.authLoading = true;
    render();
    try {
      const cred = await firebaseGoogleSignIn();
      if (cred?.user) {
        applyAuthenticatedUser(cred.user);
      }
    } catch (err) {
      S.authLoading = false;
      render();
      toast(formatFirebaseAuthError(err));
    }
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
  auto: () => {
    S.auto = !S.auto;
    S.smartTools.sambarOtomatis = S.auto;
    toast(S.auto ? 'Auto Order / Sambar Otomatis ON' : 'Auto Order OFF');
    render();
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
  'save-amap-config': async () => {
    const k = ($('#amap-key-input')?.value || '').trim();
    const sec = ($('#amap-sec-input')?.value || '').trim();
    S.amapKey = k;
    S.amapSecurityJsCode = sec;
    try {
      localStorage.setItem('ojol_amap_cfg', JSON.stringify({ amapKey: k, amapSecurityJsCode: sec }));
    } catch (_) {}
    if (k) {
      try {
        await loadAmapSdk(k, sec);
        toast('AMap SDK aktif untuk wilayah Jabodetabek!');
      } catch (err) {
        toast(err?.message || 'AMap Key disimpan, memakai rute cadangan');
      }
    } else {
      toast('AMap Key dikosongkan · Menggunakan rute jalan Jabodetabek');
    }
    closeSheet();
    render();
  },
  'open-dest-direction-popup': async () => {
    if (!S.destination) return;
    S.destRouteInfo = { km: 0, min: 0, steps: ['Menghitung jalur menuju tujuan...'] };
    openSheet('dest-direction');
    const routed = await fetchRoadPolyline([DRV_COORDS, S.destination.coord], false);
    const coords = routed.coords || [DRV_COORDS, S.destination.coord];
    let distMeters = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      const dLat = (coords[i + 1][0] - coords[i][0]) * 111320;
      const dLon = (coords[i + 1][1] - coords[i][1]) * 111320 * Math.cos((coords[i][0] * Math.PI) / 180);
      distMeters += Math.hypot(dLat, dLon);
    }
    const km = Math.max(0.5, distMeters / 1000);
    S.destRouteInfo = {
      km,
      min: Math.max(3, Math.round(km * 2.5)),
      steps: routed.steps || ['Ikuti jalur utama menuju tujuan']
    };
    if (S.sh && S.sh.name === 'dest-direction') openSheet('dest-direction');
  },
  'focus-dest-on-map': () => {
    closeSheet();
    const hm = getHomeMap();
    if (hm && S.destination) {
      hm.fitBounds(L.latLngBounds([DRV_COORDS, S.destination.coord]), { padding: [70, 70], animate: true });
      toast(`Menampilkan arah menuju ${S.destination.name}`);
    }
  },
  'clear-dest-close': () => {
    S.destination = null;
    S.destRouteInfo = null;
    closeSheet();
    toast('Mode Tujuan Saya dimatikan');
    render();
  },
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
  'open-topup': () => { S.topupStep = 'select'; S.activeTopupSession = null; openSheet('topup'); },
  'pick-topup': v => { S.topupAmt = +v; S.activeTopupSession = null; openSheet('topup'); },
  'generate-qris': async () => {
    S.walletId = resolveUnifiedWalletId(S.email, S.uid);
    S.activeTopupSession = await createUnifiedTopupQris({
      walletId: S.walletId,
      ownerName: S.name,
      amount: S.topupAmt,
      sourceApp: 'driver'
    });
    S.topupStep = 'qr';
    S.qrisSeconds = 900;
    openSheet('topup');
    if (qrisTimer) clearInterval(qrisTimer);
    qrisTimer = setInterval(() => {
      if (!S.sh || S.sh.name !== 'topup' || S.topupStep !== 'qr') { clearInterval(qrisTimer); return; }
      S.qrisSeconds = Math.max(0, S.qrisSeconds - 1);
      openSheet('topup');
    }, 1000);
  },
  'back-topup-select': () => { if (qrisTimer) clearInterval(qrisTimer); S.topupStep = 'select'; S.activeTopupSession = null; openSheet('topup'); },
  'confirm-topup-qris': async () => {
    if (qrisTimer) clearInterval(qrisTimer);
    const sess = S.activeTopupSession;
    await confirmUnifiedTopupQris(sess?.txId || 'TOPUP', sess);
    S.saldo += S.topupAmt;
    S.activeTopupSession = null;
    S.tx.unshift({ t: 'Top Up Saldo via QRIS (Terpadu)', d: `Hari ini, ${nowT()}`, a: S.topupAmt, k: 'wallet' });
    closeSheet();
    toast(`Top up ${fmt(S.topupAmt)} berhasil masuk ke Dompet Terpadu!`);
    render();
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
  const savedAmap = JSON.parse(localStorage.getItem('ojol_amap_cfg') || 'null');
  S.amapKey = (savedAmap && savedAmap.amapKey) || '148a84c7404cc5a450dfe3bf1755c52d';
  S.amapSecurityJsCode = (savedAmap && savedAmap.amapSecurityJsCode) || '2941d23d7d90478e2bce2d3d1fa4f4b8';
  if (S.amapKey) loadAmapSdk(S.amapKey, S.amapSecurityJsCode).catch(() => {});
} catch (_) {}

firebaseCheckRedirectResult()
  .then(cred => {
    if (cred?.user) applyAuthenticatedUser(cred.user);
  })
  .catch(err => {
    if (err) toast(formatFirebaseAuthError(err));
  });

subscribeFirebaseAuth(fbUser => {
  if (fbUser) {
    applyAuthenticatedUser(fbUser);
  } else if (S.authed) {
    S.authed = false;
    render();
  }
});

render();
