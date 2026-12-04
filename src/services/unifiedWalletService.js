import {
  doc,
  getDoc,
  setDoc,
  runTransaction,
  collection,
  addDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../config/firebase.js';
import { buildDynamicQrisPayload } from './qrisService.js';

export function resolveUnifiedWalletId(email) {
  if (email && email.includes('@')) {
    return 'w_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  }
  return 'w_ojol_unified_default';
}

export async function hashPinSha256(pin) {
  const clean = String(pin || '123456').trim();
  try {
    const enc = new TextEncoder().encode('OJOL_UNIFIED_2026_' + clean);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (_) {
    return 'pin_' + clean;
  }
}

export async function ensureUnifiedWalletDoc({ walletId, ownerName, ownerEmail, initialBalance = 287500 }) {
  if (!walletId) return null;
  const ref = doc(db, 'wallets', walletId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const pinHash = await hashPinSha256('123456');
      const payload = {
        walletId,
        ownerName: ownerName || 'Pengguna OJOL',
        ownerEmail: ownerEmail || '',
        balance: initialBalance,
        pinHash,
        status: 'ACTIVE',
        updatedAt: Date.now(),
        serverTs: serverTimestamp()
      };
      await setDoc(ref, payload);
      return payload;
    }
    return snap.data();
  } catch (_) {
    return { walletId, balance: initialBalance };
  }
}

export function subscribeUnifiedWallet(walletId, cb) {
  if (!walletId) return () => {};
  try {
    return onSnapshot(doc(db, 'wallets', walletId), snap => {
      if (snap.exists()) cb(snap.data());
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export function subscribeUnifiedLedger(walletId, cb) {
  if (!walletId) return () => {};
  try {
    const q = query(
      collection(db, 'walletLedger'),
      where('walletId', '==', walletId),
      orderBy('createdAt', 'desc'),
      limit(12)
    );
    return onSnapshot(q, snap => {
      cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export async function createUnifiedTopupQris({ walletId, ownerName, amount, sourceApp = 'driver' }) {
  const txId = 'TOPUP-' + Date.now().toString(36).toUpperCase();
  const payload = buildDynamicQrisPayload({
    amount,
    referenceId: txId,
    merchantName: 'OJOL PAY TOPUP',
    merchantCity: 'DEPOK'
  });

  const session = {
    txId,
    walletId,
    ownerName,
    sourceApp,
    amount: Number(amount),
    qrisPayload: payload,
    status: 'PENDING',
    createdAt: Date.now()
  };

  try {
    await setDoc(doc(db, 'qrisPayments', txId), { ...session, serverTs: serverTimestamp() });
  } catch (_) {}

  return session;
}

export async function confirmUnifiedTopupQris(txId, fallbackSession = null) {
  const payRef = doc(db, 'qrisPayments', txId);
  let session = fallbackSession;
  try {
    const pSnap = await getDoc(payRef);
    if (pSnap.exists()) session = pSnap.data();
  } catch (_) {}

  if (!session) return null;
  const wRef = doc(db, 'wallets', session.walletId);

  try {
    await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
      tx.set(wRef, {
        walletId: session.walletId,
        balance: curr + Number(session.amount),
        updatedAt: Date.now()
      }, { merge: true });
      tx.set(payRef, { status: 'PAID', paidAt: Date.now() }, { merge: true });
    });

    await addDoc(collection(db, 'walletLedger'), {
      walletId: session.walletId,
      txId,
      direction: 'CREDIT',
      category: 'TOPUP_QRIS',
      title: `Top Up QRIS (${session.sourceApp === 'driver' ? 'App Driver' : 'App Customer'})`,
      amount: Number(session.amount),
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return session;
}

export async function creditUnifiedWalletOnOrderComplete({ walletId, amount, txId, title }) {
  if (!walletId || !amount || amount <= 0) return;
  const wRef = doc(db, 'wallets', walletId);
  try {
    await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
      tx.set(wRef, { balance: curr + Number(amount), updatedAt: Date.now() }, { merge: true });
    });
    await addDoc(collection(db, 'walletLedger'), {
      walletId,
      txId,
      direction: 'CREDIT',
      category: 'ORDER_EARNING',
      title,
      amount: Number(amount),
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}
}
