import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { S, DRV_COORDS, nowT } from '../state/store.js';

const STORAGE_KEY = 'ojol_driver_offline_ops_v5';

function loadQueue() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (_) {
    return [];
  }
}

function saveQueue(q) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(q));
  } catch (_) {}
  S.pendingSyncCount = q.length;
}

export function initOfflineQueueCounter() {
  const q = loadQueue();
  S.pendingSyncCount = q.length;
}

export function enqueueOfflineSyncOp(op) {
  const q = loadQueue();
  q.push({ ...op, queuedAt: Date.now() });
  saveQueue(q);
}

export async function flushOfflineSyncQueue() {
  const q = loadQueue();
  if (!q.length) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;

  const remaining = [];
  let flushed = 0;

  for (const item of q) {
    try {
      await addDoc(collection(db, item.collectionName || 'auditLogs'), {
        ...item.payload,
        flushedAt: serverTimestamp()
      });
      flushed++;
    } catch (_) {
      remaining.push(item);
    }
  }

  saveQueue(remaining);
  return flushed;
}

export async function recordOrderAuditEvent({ orderId, pointNum, code, action, note }) {
  const entry = {
    orderId: orderId || '-',
    pointNum: pointNum || 1,
    code: code || '-',
    action,
    note,
    driverName: S.name,
    driverPlate: S.plate,
    coord: [...DRV_COORDS],
    time: nowT(),
    ts: Date.now()
  };

  S.auditTrail.unshift(entry);
  if (S.auditTrail.length > 30) S.auditTrail.pop();

  try {
    await addDoc(collection(db, 'auditLogs'), { ...entry, serverTs: serverTimestamp() });
  } catch (_) {
    enqueueOfflineSyncOp({ collectionName: 'auditLogs', payload: entry });
  }
}
