import './styles/app.css';
import {
  S, SVC, DRV_COORDS, DEST_PRESETS, ORDERS_POOL,
  fmt, pad2, nowT, slotIdx, generateUniqueCode, setDriverCoords
} from './state/store.js';
import {
  FIREBASE_CONFIG, firebaseEmailLogin, firebaseEmailRegister, firebaseGoogleSignIn, firebaseSignOut
} from './config/firebase.js';
import { playRingtonePreview } from './services/audio.js';
import {
  isDarkEffective, initHomeLeaflet, initNavLeaflet, fitNavMap, updateNavDriverStep, getHomeMap, getNavMap
} from './services/mapService.js';
import { searchJabodetabekPlaces } from './services/placesService.js';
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
  setTimeout(() => t.remove(), 2400);
}

function stopSim() {
  S.simRunning = false;
  if (simRafId) {
    cancelAnimationFrame(simRafId);
    simRafId = null;
  }
  simLastTs = 0;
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
  S.sh = null;
  $('#sheetwrap').hidden = true;
  if (qrisTimer) { clearInterval(qrisTimer); qrisTimer = null; }
  if (callTimer) { clearInterval(callTimer); callTimer = null; }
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
  toast(`Selamat datang, ${S.name}!`);
  go('beranda');
}

function triggerIncomingOrder(forcedKey = null) {
  if (!S.authed) S.authed = true;
  stopSim();
  const enabled = Object.keys(S.svcOn).filter(k => S.svcOn[k]);
  let pool = ORDERS_POOL.filter(o => enabled.includes(o.svc));
  if (forcedKey) pool = ORDERS_POOL.filter(o => o.subType === forcedKey || o.svc === forcedKey);
  else if (!pool.length) pool = ORDERS_POOL;

  pool = [...pool].sort((a, b) => (a.pk || 1) - (b.pk || 1));
  const raw = pool[S.simIdx % pool.length];
  S.simIdx++;

  const tpl = JSON.parse(JSON.stringify(raw));
  const d = new Date();
  const id = 'OJ' + pad2(d.getHours()) + pad2(d.getMinutes()) + Math.floor(10 + Math.random() * 89);

  if (tpl.isMulti && Array.isArray(tpl.waypoints)) {
    const codeMap = {};
    tpl.waypoints.forEach(wp => {
      wp.items.forEach(it => {
        if (!codeMap[it.id]) codeMap[it.id] = generateUniqueCode(it.prefix || 'OF');
        it.code = codeMap[it.id];
      });
    });
  }

  S.order = {
    ...tpl,
    id,
    driverPos: [...DRV_COORDS],
    wpIdx: 0,
    wpPhase: 'to_point',
    status: 'to_pickup',
    activePhotoItem: null
  };
  S.chatMsgs = [{
    from: 'them',
    text: `Halo Kak ${S.name.split(' ')[0]}, titik lokasi sudah sesuai pin ya. Pembayaran ${tpl.payFixed === 'cash' ? 'TUNAI' : 'QRIS'}.`,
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
  closeSheet();
  playRingtonePreview(S.ringtone);
  toast(`Order (${tpl.payFixed === 'cash' ? 'TUNAI' : 'QRIS'}) masuk!`);
  go('navigasi');
}

function getCurrentWaypoint() {
  const o = S.order;
  if (!o || !o.isMulti || !o.waypoints) return null;
  return o.waypoints[o.wpIdx] || o.waypoints[o.waypoints.length - 1];
}

function pressSudahSampai() {
  const o = S.order;
  if (!o) return;
  stopSim();
  S.simProgress = 0;
  S.offRoute = false;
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
      toast(`Foto kode #${target.code} tersimpan!`);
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
  S.simProgress = 0;
  S.offRoute = false;
  o.driverPos = [...wp.coord];
  if (o.wpIdx < o.waypoints.length - 1) {
    o.wpIdx++;
    o.wpPhase = 'to_point';
    const nextWp = getCurrentWaypoint();
    if (nextWp.type === 'drop') nextWp.items.forEach(it => { it.photoTaken = false; });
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
  closeSheet();
  if (o.isMulti && Array.isArray(o.waypoints) && o.waypoints.length) {
    setDriverCoords(o.waypoints[o.waypoints.length - 1].coord);
  } else if (o.dCoord) {
    setDriverCoords(o.dCoord);
  }
  const finalNet = o.fare + o.bonus - o.fee;
  S.earn.tarif += o.fare;
  S.earn.bonus += o.bonus;
  S.earn.potongan -= o.fee;
  S.bySvc[o.svc] = (S.bySvc[o.svc] || 0) + finalNet;
  S.slots[slotIdx()] += finalNet;
  S.orders++;
  S.lifetimeOrders++;
  if (o.payFixed === 'qris') S.saldo += finalNet;
  else S.saldo -= o.fee;
  S.tx.unshift({ t: `Order ${o.kind} (${o.payFixed.toUpperCase()})`, d: `Hari ini, ${nowT()}`, a: finalNet, k: SVC[o.svc].ic });
  S.online = S.appActiveForNext;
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
      S.gpsStreet = `GPS Aktif (${DRV_COORDS[0].toFixed(4)}, ${DRV_COORDS[1].toFixed(4)})`;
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
    const em = ($('#auth-email')?.value || '').trim() || 'driver@ojol.id';
    const pw = ($('#auth-pass')?.value || '').trim() || '12345678';
    const nm = ($('#auth-name')?.value || '').trim() || S.name;
    const ph = ($('#auth-phone')?.value || '').trim() || S.phone;
    const pl = ($('#auth-plate')?.value || '').trim() || S.plate;
    try {
      if (S.authTab === 'register') await firebaseEmailRegister(em, pw);
      else await firebaseEmailLogin(em, pw);
    } catch (_) {}
    loginUser({ name: nm, email: em, phone: ph, plate: pl, provider: `Firebase Email (${FIREBASE_CONFIG.projectId})` });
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
    await firebaseSignOut();
    S.authed = false;
    S.order = null;
    try { localStorage.removeItem('ojol_driver_session'); } catch (_) {}
    toast('Berhasil keluar akun');
    render();
  },
  online: () => { S.online = !S.online; toast(S.online ? 'Status ON' : 'Status OFF'); render(); },
  auto: () => { S.auto = !S.auto; toast(S.auto ? 'Auto Order ON' : 'Auto Order OFF'); render(); },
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
  'pax-boarded': () => { if (S.order) { S.order.status = 'to_drop'; render(); fitNavMap(0, true, puckHtml()); } },
  'pax-arrive-drop': () => completeOrderFinal(),
  'toggle-next-app': () => { S.appActiveForNext = !S.appActiveForNext; toast(S.appActiveForNext ? 'Tetap ON setelah order' : 'OFF otomatis setelah order selesai'); render(); },
  pop: v => { S.pop = S.pop === v ? null : v; render(); },
  popclose: () => { S.pop = null; render(); },
  'set-mapstyle': v => { S.mapStyle = v; S.pop = null; render(); toast('Gaya peta diperbarui'); },
  svc: v => {
    const on = Object.keys(S.svcOn).filter(k => S.svcOn[k]);
    if (S.svcOn[v] && on.length === 1) { toast('Minimal 1 layanan aktif'); return; }
    S.svcOn[v] = !S.svcOn[v];
    render();
  },
  'sim-order': () => triggerIncomingOrder(),
  'sim-food-double': () => triggerIncomingOrder('food-double'),
  'sim-instant-multi': () => triggerIncomingOrder('instant-multi'),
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
  'open-topup': () => { S.topupStep = 'select'; openSheet('topup'); },
  'pick-topup': v => { S.topupAmt = +v; openSheet('topup'); },
  'generate-qris': () => {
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
  'back-topup-select': () => { if (qrisTimer) clearInterval(qrisTimer); S.topupStep = 'select'; openSheet('topup'); },
  'confirm-topup-qris': () => {
    S.saldo += S.topupAmt;
    S.tx.unshift({ t: 'Top Up Saldo via QRIS', d: `Hari ini, ${nowT()}`, a: S.topupAmt, k: 'wallet' });
    closeSheet();
    toast(`Top up ${fmt(S.topupAmt)} berhasil masuk!`);
    render();
  },
  'set-radius': v => { S.radiusKm = +v; toast(S.radiusKm ? `Radius maksimal ${S.radiusKm} km` : 'Semua jarak aktif'); render(); },
  'test-ringtone': () => { playRingtonePreview(S.ringtone); toast('Memutar pratinjau nada dering...'); },
  'toggle-smart': (_v, el) => { const k = el.getAttribute('aria-label'); if (k && k in S.smartTools) { S.smartTools[k] = !S.smartTools[k]; render(); } },
  'toggle-keep': () => { S.keepScreenOn = !S.keepScreenOn; render(); },
  'ext-map': () => toast('Membuka aplikasi peta eksternal...'),
  'pick-cancel-reason': v => { S.cancelReason = v; openSheet('cancel-confirm'); },
  'confirm-cancel-order': () => {
    stopSim();
    const r = S.cancelReason;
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

try {
  const saved = localStorage.getItem('ojol_driver_session');
  if (saved) {
    const p = JSON.parse(saved);
    if (p && p.name) {
      S.authed = true;
      S.name = p.name;
      S.email = p.email || S.email;
      S.plate = p.plate || S.plate;
      S.authProvider = p.provider || S.authProvider;
    }
  }
} catch (_) {}

render();
