import {
  collection,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  addDoc,
  query,
  where,
  orderBy,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { D, nowT } from '../state/store.js';
import { buildDynamicQrisPayload } from './qrisService.js';
import { atomicWalletCredit } from './walletService.js';

export function subscribeIncomingCustomerOrders(onOrders) {
  try {
    const q = query(collection(db, 'orders'), where('dispatchStatus', '==', 'searching'));
    return onSnapshot(q, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      onOrders(list);
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export function subscribeActiveDriverOrder(orderId, onOrder) {
  if (!orderId) return () => {};
  try {
    return onSnapshot(doc(db, 'orders', orderId), snap => {
      if (snap.exists()) onOrder({ id: snap.id, ...snap.data() });
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export async function publishDriverGps(coord) {
  try {
    await setDoc(doc(db, 'drivers', D.driverId), {
      driverId: D.driverId,
      driverName: D.driverName,
      driverPlate: D.driverPlate,
      online: D.online,
      coord,
      updatedAt: Date.now()
    }, { merge: true });
  } catch (_) {}
}

export async function acceptCustomerOrder(order) {
  const ref = doc(db, 'orders', order.id);
  const patch = {
    dispatchStatus: 'assigned',
    driverId: D.driverId,
    driverName: D.driverName,
    driverPlate: D.driverPlate,
    driverWalletId: D.walletId,
    assignedAt: Date.now()
  };
  try {
    await updateDoc(ref, patch);
  } catch (_) {}
  await publishDriverGps(D.coord);
  return { ...order, ...patch };
}

export async function markArrivedAtPickup(orderId) {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      dispatchStatus: 'arrived_pickup',
      arrivedPickupAt: Date.now()
    });
  } catch (_) {}
}

// Foto bukti barang di titik jemput -> Jika metode QRIS dibayar Penerima, otomatis aktifkan QRIS di App Driver!
export async function confirmItemPhotoAndUnlockRecipientQris(order) {
  const ref = doc(db, 'orders', order.id);
  const needsRecipientQris = order.payFixed === 'qris' && order.qrisPayer === 'recipient';
  const totalAmount = Number(order.totalPayable || order.fare || 0);
  const qrisPayload = order.qrisPayload || buildDynamicQrisPayload({
    amount: totalAmount,
    referenceId: order.id,
    merchantName: 'OJOL INSTANT COD QRIS',
    merchantCity: 'DEPOK'
  });

  const patch = {
    itemPhotoTaken: true,
    itemPhotoTime: nowT(),
    dispatchStatus: 'in_transit',
    inTransitAt: Date.now(),
    ...(needsRecipientQris ? {
      recipientQrisUnlocked: true,
      qrisPayload,
      totalPayable: totalAmount
    } : {})
  };

  try {
    await updateDoc(ref, patch);
  } catch (_) {}

  return { ...order, ...patch };
}

export async function confirmRecipientQrisPaidOnDriver(order) {
  const ref = doc(db, 'orders', order.id);
  try {
    await updateDoc(ref, {
      qrisPaid: true,
      qrisPaidAt: Date.now()
    });
  } catch (_) {}
}

export async function completeDriverOrder(order) {
  const ref = doc(db, 'orders', order.id);
  try {
    await updateDoc(ref, {
      dispatchStatus: 'completed',
      completedAt: Date.now()
    });
  } catch (_) {}

  // Kreditkan penghasilan bersih driver ke Dompet Terpadu
  const netEarning = Number(order.fare || 0) + Number(order.bonus || 0) - Number(order.fee || 0);
  if (netEarning > 0) {
    await atomicWalletCredit({
      walletId: D.walletId,
      amount: netEarning,
      txId: `${order.id}-EARN`,
      title: `Pendapatan Order #${order.id} (${order.kind})`
    });
  }
}

export async function sendDriverChatMessage(orderId, text) {
  if (!orderId || !text) return;
  try {
    await addDoc(collection(db, 'orders', orderId, 'messages'), {
      from: 'driver',
      senderName: D.driverName,
      text,
      time: nowT(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}
}

export function subscribeDriverOrderChat(orderId, onMessages) {
  if (!orderId) return () => {};
  try {
    const q = query(collection(db, 'orders', orderId, 'messages'), orderBy('serverTs', 'asc'));
    return onSnapshot(q, snap => {
      const list = snap.docs.map(d => {
        const data = d.data();
        return {
          from: data.from === 'driver' ? 'me' : 'them',
          text: data.text,
          time: data.time || nowT()
        };
      });
      onMessages(list);
    }, () => {});
  } catch (_) {
    return () => {};
  }
}
