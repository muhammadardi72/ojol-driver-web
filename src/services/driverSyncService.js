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

export function playDispatchTone(toneId = D.ringtone) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = toneId === 'siren-dispatch' ? 'sawtooth' : (toneId === 'chime-jabodetabek' ? 'sine' : 'triangle');
    osc.frequency.setValueAtTime(toneId === 'chime-jabodetabek' ? 660 : 520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch (_) {}
}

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
      driverTier: D.driverTier,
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
    driverTier: D.driverTier,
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

export async function captureProofPhotoAndAdvance(order, stepKey = 'pickup-proof') {
  const photoStamp = `IMG_${order.id}_${nowT().replace(':', '')}.jpg`;
  D.itemPhotos[stepKey] = photoStamp;

  const ref = doc(db, 'orders', order.id);
  const needsRecipientQris = order.payFixed === 'qris' && order.qrisPayer === 'recipient';
  const totalAmount = Number(order.totalPayable || order.fare || 0);
  const qrisPayload = order.qrisPayload || buildDynamicQrisPayload({
    amount: totalAmount,
    referenceId: order.id,
    merchantName: 'OJOL INSTANT QRIS',
    merchantCity: 'DEPOK'
  });

  const patch = {
    itemPhotoTaken: true,
    itemPhotoRef: photoStamp,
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

  D.driverPoints += 25;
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
      onMessages(snap.docs.map(d => {
        const data = d.data();
        return {
          from: data.from === 'driver' ? 'me' : 'them',
          text: data.text,
          time: data.time || nowT()
        };
      }));
    }, () => {});
  } catch (_) {
    return () => {};
  }
}
