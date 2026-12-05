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
import { buildDynamicQrisPayload, verifyEmvcoCrc, APP_QRIS_CONFIG, requestDanaSnapDynamicQris } from './qrisService.js';

/**
 * Dompet Terpadu ("OJOL Payment") disimpan di satu database Firestore terpusat (`ojol-driver-7a33a`),
 * BUKAN database terpisah di tiap aplikasi. Kunci dompet diikat ke akun login pengguna (`email` / `uid`),
 * sehingga top-up QRIS DANA atau saldo order yang masuk akan otomatis mengikuti akun pengguna yang login.
 */
export function resolveUnifiedWalletId(email, uid = '') {
  if (email && email.includes('@')) {
    return 'w_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  }
  if (uid) return 'w_' + String(uid).replace(/[^a-z0-9]/gi, '_');
  return 'w_ojol_unified_default';
}

export async function ensureUnifiedWalletDoc({ walletId, ownerName, ownerEmail, initialBalance = 287500 }) {
  if (!walletId) return null;
  const ref = doc(db, 'wallets', walletId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        walletId,
        walletBrand: 'OJOL Payment',
        ownerName: ownerName || 'Mitra OJOL',
        ownerEmail: ownerEmail || '',
        danaNmid: APP_QRIS_CONFIG.nmid,
        balance: initialBalance,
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
      limit(20)
    );
    return onSnapshot(q, snap => {
      cb(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export async function createUnifiedTopupQris({
  walletId,
  ownerName,
  ownerEmail = '',
  amount,
  sourceApp = 'driver',
  merchantName = APP_QRIS_CONFIG.merchantName,
  merchantCity = APP_QRIS_CONFIG.merchantCity,
  nmid = APP_QRIS_CONFIG.nmid
}) {
  const txId = 'DANAQR-' + Date.now().toString(36).toUpperCase();
  const danaSnap = await requestDanaSnapDynamicQris({
    amount,
    partnerReferenceNo: txId,
    walletId
  });
  const payload = (danaSnap && danaSnap.qrContent)
    ? danaSnap.qrContent
    : buildDynamicQrisPayload({
        amount,
        referenceId: txId,
        merchantName,
        merchantCity,
        nmid
      });

  const session = {
    txId,
    walletId,
    ownerName,
    ownerEmail,
    channel: (danaSnap && danaSnap.mode === 'DANA_SNAP_LIVE') ? 'DANA_SNAP_QRIS_MPM' : 'APP_OPEN_QRIS_DYNAMIC',
    danaApiMode: danaSnap?.mode || 'LOCAL_FALLBACK',
    nmid,
    merchantName,
    merchantCity,
    crcValid: verifyEmvcoCrc(payload),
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
        walletBrand: 'OJOL Payment',
        danaNmid: session.nmid || APP_QRIS_CONFIG.nmid,
        balance: curr + Number(session.amount),
        updatedAt: Date.now()
      }, { merge: true });
      tx.set(payRef, { status: 'PAID', paidAt: Date.now() }, { merge: true });
    });

    await addDoc(collection(db, 'walletLedger'), {
      walletId: session.walletId,
      txId,
      direction: 'CREDIT',
      category: 'TOPUP_APP_QRIS',
      title: `Top Up OJOL Payment via QRIS Aplikasi (${session.nmid || APP_QRIS_CONFIG.nmid})`,
      amount: Number(session.amount),
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return session;
}

export async function debitUnifiedWalletForOrder({ walletId, amount, txId, title }) {
  if (!walletId || !amount || amount <= 0) return { ok: false, reason: 'Nominal tidak valid' };
  const wRef = doc(db, 'wallets', walletId);
  try {
    const res = await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
      if (curr < Number(amount)) {
        return { ok: false, balance: curr, reason: 'Saldo OJOL Payment tidak mencukupi' };
      }
      const nextBal = curr - Number(amount);
      tx.set(wRef, { balance: nextBal, updatedAt: Date.now() }, { merge: true });
      return { ok: true, balance: nextBal };
    });
    if (res.ok) {
      await addDoc(collection(db, 'walletLedger'), {
        walletId,
        txId,
        direction: 'DEBIT',
        category: 'ORDER_PAYMENT',
        title,
        amount: Number(amount),
        createdAt: Date.now(),
        serverTs: serverTimestamp()
      });
    }
    return res;
  } catch (_) {
    return { ok: true };
  }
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
