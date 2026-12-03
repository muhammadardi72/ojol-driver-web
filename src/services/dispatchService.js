import {
  collection,
  doc,
  setDoc,
  onSnapshot,
  query,
  where,
  runTransaction,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { S, DRV_COORDS, pad2, generateUniqueCode } from '../state/store.js';

const localOrderBus = new Set();
const localOrders = new Map();

function haversineKm(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  const R = 6371;
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

export function getDriverUid() {
  return 'drv-' + S.email.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18);
}

export function hydrateOrderForDriver(rawOrder) {
  const tpl = JSON.parse(JSON.stringify(rawOrder));
  const d = new Date();
  const id = tpl.id || ('OJ' + pad2(d.getHours()) + pad2(d.getMinutes()) + Math.floor(10 + Math.random() * 89));

  if (tpl.isMulti && Array.isArray(tpl.waypoints)) {
    const codeMap = {};
    tpl.waypoints.forEach(wp => {
      wp.items.forEach(it => {
        if (!it.code) {
          if (!codeMap[it.id]) codeMap[it.id] = generateUniqueCode(it.prefix || 'OF');
          it.code = codeMap[it.id];
        }
      });
    });
  }

  return {
    ...tpl,
    id,
    driverPos: [...DRV_COORDS],
    wpIdx: 0,
    wpPhase: 'to_point',
    status: 'to_pickup',
    activePhotoItem: null
  };
}

export async function syncDriverPresence() {
  const uid = getDriverUid();
  const payload = {
    uid,
    name: S.name,
    plate: S.plate,
    online: Boolean(S.online && S.authed),
    coord: [...DRV_COORDS],
    gpsLiveActive: Boolean(S.gpsLiveActive),
    gpsAccuracyM: Number(S.gpsAccuracyM || 10),
    svcOn: { ...S.svcOn },
    radiusKm: Number(S.radiusKm || 0),
    updatedAt: Date.now()
  };
  try {
    await setDoc(doc(db, 'drivers', uid), { ...payload, serverTs: serverTimestamp() }, { merge: true });
    S.dispatchConnected = true;
  } catch (_) {
    S.dispatchConnected = false;
  }
}

export async function createCustomerOrder(templateOrder) {
  const d = new Date();
  const id = 'OJ' + pad2(d.getHours()) + pad2(d.getMinutes()) + Math.floor(10 + Math.random() * 89);
  const pickupCoord = templateOrder.isMulti
    ? templateOrder.waypoints[0].coord
    : templateOrder.pCoord;

  const orderDoc = {
    ...JSON.parse(JSON.stringify(templateOrder)),
    id,
    dispatchStatus: 'searching',
    driverId: null,
    driverName: null,
    driverPlate: null,
    pickupCoord,
    createdAt: Date.now()
  };

  localOrders.set(id, orderDoc);
  localOrderBus.forEach(fn => fn(orderDoc));

  try {
    await setDoc(doc(db, 'orders', id), { ...orderDoc, serverTs: serverTimestamp() });
  } catch (_) {}

  return orderDoc;
}

export function subscribeSearchingOrders(onMatch) {
  let unsubFs = null;
  const seen = new Set();

  const evaluateCandidate = orderData => {
    if (!orderData || orderData.dispatchStatus !== 'searching') return;
    if (seen.has(orderData.id)) return;
    if (!S.authed || !S.online) return;
    if (!S.svcOn[orderData.svc]) return;

    const distKm = orderData.pickupCoord ? haversineKm(DRV_COORDS, orderData.pickupCoord) : (orderData.pk || 0.5);
    if (S.radiusKm > 0 && distKm > S.radiusKm) return;

    seen.add(orderData.id);
    onMatch({ ...orderData, pk: Number(distKm.toFixed(1)) || orderData.pk || 0.4 });
  };

  try {
    const q = query(collection(db, 'orders'), where('dispatchStatus', '==', 'searching'));
    unsubFs = onSnapshot(q, snap => {
      S.dispatchConnected = true;
      snap.docChanges().forEach(chg => {
        if (chg.type === 'added' || chg.type === 'modified') {
          evaluateCandidate({ id: chg.doc.id, ...chg.doc.data() });
        }
      });
    }, () => {
      S.dispatchConnected = false;
    });
  } catch (_) {
    S.dispatchConnected = false;
  }

  const onLocal = ord => evaluateCandidate(ord);
  localOrderBus.add(onLocal);
  localOrders.forEach(ord => evaluateCandidate(ord));

  return () => {
    if (unsubFs) unsubFs();
    localOrderBus.delete(onLocal);
  };
}

export async function claimOrderAtomic(orderId) {
  const uid = getDriverUid();
  const localItem = localOrders.get(orderId);
  if (localItem) {
    if (localItem.dispatchStatus !== 'searching') {
      return { ok: false, reason: 'Order sudah diambil mitra lain' };
    }
    localItem.dispatchStatus = 'assigned';
    localItem.driverId = uid;
    localItem.driverName = S.name;
    localItem.driverPlate = S.plate;
  }

  try {
    const ref = doc(db, 'orders', orderId);
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const data = snap.data();
      if (data.dispatchStatus !== 'searching') {
        throw new Error('TAKEN');
      }
      tx.update(ref, {
        dispatchStatus: 'assigned',
        driverId: uid,
        driverName: S.name,
        driverPlate: S.plate,
        assignedAt: Date.now()
      });
    });
  } catch (err) {
    if (err && err.message === 'TAKEN') {
      return { ok: false, reason: 'Order sudah diambil mitra lain' };
    }
  }

  return { ok: true, order: localItem ? { ...localItem } : { id: orderId } };
}

export async function updateOrderDispatchProgress(orderId, dispatchStatus, extra = {}) {
  if (!orderId) return;
  const item = localOrders.get(orderId);
  if (item) {
    item.dispatchStatus = dispatchStatus;
    Object.assign(item, extra);
  }
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      dispatchStatus,
      ...extra,
      updatedAt: Date.now()
    });
  } catch (_) {}
}

export function subscribeCustomerOrderStatus(orderId, cb) {
  let unsubFs = null;
  try {
    unsubFs = onSnapshot(doc(db, 'orders', orderId), snap => {
      if (snap.exists()) cb({ id: snap.id, ...snap.data() });
    }, () => {});
  } catch (_) {}

  const timer = setInterval(() => {
    const cur = localOrders.get(orderId);
    if (cur) cb({ ...cur });
  }, 500);

  return () => {
    if (unsubFs) unsubFs();
    clearInterval(timer);
  };
}
