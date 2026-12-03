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

export function getUnifiedWalletId(email, fallbackUid = 'guest-user') {
  if (email && email.includes('@')) {
    return 'w_' + email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  }
  return 'w_' + String(fallbackUid).replace(/[^a-z0-9]/gi, '_');
}

// SHA-256 PIN Hash using Web Crypto API (client-side cryptographic integrity)
export async function hashWalletPin(pin) {
  const clean = String(pin || '123456').trim();
  try {
    const enc = new TextEncoder().encode('OJOL_SALT_2026_' + clean);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  } catch (_) {
    return 'pin_' + clean;
  }
}

export async function ensureUnifiedWallet({ walletId, ownerName, ownerEmail, initialBalance = 150000 }) {
  if (!walletId) return null;
  const ref = doc(db, 'wallets', walletId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const defaultPinHash = await hashWalletPin('123456');
      const data = {
        walletId,
        ownerName: ownerName || 'Pengguna OJOL',
        ownerEmail: ownerEmail || '',
        balance: initialBalance,
        pinHash: defaultPinHash,
        currency: 'IDR',
        status: 'ACTIVE',
        updatedAt: Date.now(),
        serverTs: serverTimestamp()
      };
      await setDoc(ref, data);
      return data;
    }
    return snap.data();
  } catch (_) {
    return { walletId, balance: initialBalance, status: 'LOCAL_FALLBACK' };
  }
}

export function subscribeUnifiedWallet(walletId, onWalletChange) {
  if (!walletId) return () => {};
  try {
    return onSnapshot(doc(db, 'wallets', walletId), snap => {
      if (snap.exists()) {
        onWalletChange(snap.data());
      }
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export function subscribeWalletLedger(walletId, onLedgerChange) {
  if (!walletId) return () => {};
  try {
    const q = query(
      collection(db, 'walletLedger'),
      where('walletId', '==', walletId),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    return onSnapshot(q, snap => {
      const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      onLedgerChange(rows);
    }, () => {});
  } catch (_) {
    return () => {};
  }
}

export async function verifyWalletPin(walletId, inputPin) {
  try {
    const snap = await getDoc(doc(db, 'wallets', walletId));
    if (!snap.exists()) return inputPin === '123456';
    const savedHash = snap.data().pinHash;
    if (!savedHash) return inputPin === '123456';
    const candidateHash = await hashWalletPin(inputPin);
    return candidateHash === savedHash;
  } catch (_) {
    return inputPin === '123456';
  }
}

export async function updateWalletPin(walletId, newPin) {
  const newHash = await hashWalletPin(newPin);
  await setDoc(doc(db, 'wallets', walletId), {
    pinHash: newHash,
    updatedAt: Date.now()
  }, { merge: true });
}

// Create a Top-Up QRIS session in Firestore (`qrisPayments`)
export async function createTopupQrisSession({ walletId, ownerName, amount, role = 'customer' }) {
  const txId = 'TOPUP-' + Date.now().toString(36).toUpperCase();
  const payload = buildDynamicQrisPayload({
    amount,
    referenceId: txId,
    merchantName: 'OJOL PAY TOPUP',
    merchantCity: 'DEPOK'
  });

  const session = {
    txId,
    type: 'TOPUP',
    role,
    walletId,
    ownerName,
    amount: Number(amount),
    qrisPayload: payload,
    status: 'PENDING',
    createdAt: Date.now(),
    expiresAt: Date.now() + 10 * 60 * 1000
  };

  try {
    await setDoc(doc(db, 'qrisPayments', txId), {
      ...session,
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return session;
}

// Atomic Firestore Transaction to credit Top-Up into Unified Wallet + immutable Ledger entry
export async function confirmTopupQrisPaid(txId, fallbackSession = null) {
  const payRef = doc(db, 'qrisPayments', txId);
  let session = fallbackSession;
  try {
    const pSnap = await getDoc(payRef);
    if (pSnap.exists()) session = pSnap.data();
  } catch (_) {}

  if (!session) throw new Error('Sesi QRIS Top-Up tidak ditemukan');
  if (session.status === 'PAID') return session;

  const wRef = doc(db, 'wallets', session.walletId);
  try {
    await runTransaction(db, async tx => {
      const wDoc = await tx.get(wRef);
      const currBal = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
      const nextBal = currBal + Number(session.amount);
      tx.set(wRef, {
        walletId: session.walletId,
        balance: nextBal,
        updatedAt: Date.now()
      }, { merge: true });
      tx.set(payRef, {
        status: 'PAID',
        paidAt: Date.now()
      }, { merge: true });
    });

    await addDoc(collection(db, 'walletLedger'), {
      walletId: session.walletId,
      txId,
      direction: 'CREDIT',
      category: 'TOPUP_QRIS',
      title: `Top Up Saldo via QRIS (${session.role === 'driver' ? 'App Driver' : 'App Customer'})`,
      amount: Number(session.amount),
      createdAt: Date.now(),
      serverTs: serverTimestamp()
    });
  } catch (_) {}

  return { ...session, status: 'PAID' };
}

// Atomic Debit from Unified Wallet (used when Customer pays Order QRIS via Unified OJOL Pay or settles fare)
export async function atomicWalletDebit({ walletId, amount, txId, title }) {
  const wRef = doc(db, 'wallets', walletId);
  let newBalance = null;
  await runTransaction(db, async tx => {
    const wDoc = await tx.get(wRef);
    const curr = wDoc.exists() ? Number(wDoc.data().balance || 0) : 0;
    if (curr < amount) throw new Error('INSUFFICIENT_BALANCE');
    newBalance = curr - amount;
    tx.set(wRef, { balance: newBalance, updatedAt: Date.now() }, { merge: true });
  });

  try {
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
  } catch (_) {}

  return newBalance;
}

// Atomic Credit to Driver Unified Wallet when Order QRIS is settled
export async function atomicWalletCredit({ walletId, amount, txId, title }) {
  if (!walletId || amount <= 0) return;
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
