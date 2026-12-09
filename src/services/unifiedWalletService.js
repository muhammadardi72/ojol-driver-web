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
import {
  buildDynamicQrisPayload,
  verifyEmvcoCrc,
  APP_QRIS_CONFIG,
  requestXenditDynamicQris,
  requestXenditPayout,
  generateScannableQrDataUrl
} from './qrisService.js';

export function resolveUnifiedWalletId(email, uid = '') {
  if (email && email.includes('@')) {
    return 'w_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  }
  if (uid) return 'w_' + String(uid).replace(/[^a-z0-9]/gi, '_');
  return 'w_ojol_unified_default';
}

export async function ensureUnifiedWalletDoc({ walletId, ownerName, ownerEmail, initialBalance = 0 }) {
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
  const txId = 'OJQR-' + Date.now().toString(36).toUpperCase();
  const xndRes = await requestXenditDynamicQris({
    amount,
    referenceId: txId,
    walletId
  });

  const isRealXendit = Boolean(xndRes && xndRes.ok && xndRes.qrString && xndRes.mode !== 'XENDIT_READY_NO_KEY');
  const payload = (xndRes && xndRes.qrString)
    ? xndRes.qrString
    : buildDynamicQrisPayload({
        amount,
        referenceId: txId,
        merchantName,
        merchantCity,
        nmid
      });

  const qrImageDataUrl = await generateScannableQrDataUrl(payload, 240);

  const session = {
    txId,
    walletId,
    ownerName,
    ownerEmail,
    channel: isRealXendit ? 'XENDIT_DYNAMIC_QRIS' : 'EMVCO_DYNAMIC_QRIS',
    xenditMode: xndRes?.mode || 'BUILTIN_EMVCO_QRIS',
    qrId: xndRes?.qrId || '',
    isRealScannable: true,
    isXenditLive: isRealXendit,
    crcValid: verifyEmvcoCrc(payload),
    sourceApp,
    amount: Number(amount),
    qrisPayload: payload,
    qrImageDataUrl,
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

  if (!session || session.status === 'PAID') return session;
  const wRef = doc(db, 'wallets', session.walletId);

  try {
    await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
      tx.set(wRef, {
        walletId: session.walletId,
        walletBrand: 'OJOL Payment',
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
      title: `Top Up OJOL Payment via QRIS (${txId})`,
      amount: Number(session.amount),
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return session;
}

export async function requestWalletWithdrawal({
  walletId,
  ownerName,
  channelType,
  providerName,
  accountNumber,
  accountHolder,
  amount,
  localFallbackBalance = 0
}) {
  const cleanAmt = Math.max(10000, Math.round(Number(amount) || 0));
  const wRef = doc(db, 'wallets', walletId);
  const wdId = 'WD-' + Date.now().toString(36).toUpperCase();

  let nextBalance = localFallbackBalance;
  try {
    const txRes = await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : Number(localFallbackBalance || 0);
      if (curr < cleanAmt) {
        return { ok: false, balance: curr, reason: 'Saldo tidak mencukupi untuk pencairan.' };
      }
      const nextBal = curr - cleanAmt;
      tx.set(wRef, { balance: nextBal, updatedAt: Date.now() }, { merge: true });
      return { ok: true, balance: nextBal };
    });

    if (!txRes.ok) return txRes;
    nextBalance = txRes.balance;
  } catch (_) {
    if (localFallbackBalance < cleanAmt) {
      return { ok: false, balance: localFallbackBalance, reason: 'Saldo tidak mencukupi untuk pencairan.' };
    }
    nextBalance = localFallbackBalance - cleanAmt;
  }

  const record = {
    wdId,
    walletId,
    ownerName: ownerName || accountHolder || 'Mitra OJOL',
    channelType,
    providerName,
    accountNumber,
    accountHolder,
    amount: cleanAmt,
    status: 'DIPROSES_CAIR',
    createdAt: Date.now()
  };

  try {
    const xndPayout = await requestXenditPayout({
      providerName,
      accountNumber,
      accountHolder,
      amount: cleanAmt,
      walletId
    });
    if (xndPayout?.payoutId) record.xenditPayoutId = xndPayout.payoutId;
    if (xndPayout?.mode) record.xenditMode = xndPayout.mode;
    await setDoc(doc(db, 'withdrawals', wdId), { ...record, serverTs: serverTimestamp() });
    await addDoc(collection(db, 'walletLedger'), {
      walletId,
      txId: wdId,
      direction: 'DEBIT',
      category: 'WITHDRAWAL',
      title: `Cair ke ${providerName} (${accountNumber})`,
      amount: cleanAmt,
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return { ok: true, balance: nextBalance, record };
}


export async function debitUnifiedWalletForOrder({ walletId, amount, txId, title, localFallbackBalance = 0 }) {
  const cleanAmt = Math.max(0, Math.round(Number(amount) || 0));
  if (!walletId || cleanAmt <= 0) return { ok: false, reason: 'Nominal pembayaran tidak valid.' };
  const wRef = doc(db, 'wallets', walletId);
  try {
    const res = await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : Number(localFallbackBalance || 0);
      if (curr < cleanAmt) {
        return { ok: false, balance: curr, reason: 'Saldo OJOL Payment tidak mencukupi. Silakan Top Up QRIS.' };
      }
      const nextBal = curr - cleanAmt;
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
        amount: cleanAmt,
        createdAt: Date.now(),
        serverTs: serverTimestamp()
      });
    }
    return res;
  } catch (_) {
    if (localFallbackBalance < cleanAmt) {
      return { ok: false, balance: localFallbackBalance, reason: 'Saldo OJOL Payment tidak mencukupi.' };
    }
    return { ok: true, balance: localFallbackBalance - cleanAmt };
  }
}
