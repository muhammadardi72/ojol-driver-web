import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBbJ4J1_DPzIrV4oPleoLeb48R4PoWGqPg',
  authDomain: 'ojol-driver-7a33a.firebaseapp.com',
  projectId: 'ojol-driver-7a33a',
  storageBucket: 'ojol-driver-7a33a.firebasestorage.app',
  messagingSenderId: '628095991175',
  appId: '1:628095991175:web:47856ae96b1cfba920e722',
  measurementId: 'G-Q5SHTQ979W'
};

const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function formatFirebaseAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Email atau kata sandi salah. Periksa kembali akun Firebase Anda.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email sudah terdaftar. Silakan gunakan tab Masuk (Login).';
  }
  if (code === 'auth/weak-password') {
    return 'Kata sandi minimal 6 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format email tidak valid.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela login Google ditutup sebelum selesai.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain belum diizinkan di Firebase Console > Authentication > Authorized domains.';
  }
  return err?.message || 'Gagal autentikasi dengan Firebase.';
}

export async function firebaseEmailLogin(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function firebaseEmailRegister(email, password, displayName = '') {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (displayName && cred.user) {
    try {
      await updateProfile(cred.user, { displayName });
    } catch (_) {}
  }
  return cred;
}

export async function firebaseGoogleSignIn() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function firebaseCheckRedirectResult() {
  return getRedirectResult(auth);
}

export function subscribeFirebaseAuth(cb) {
  return onAuthStateChanged(auth, cb);
}

export async function firebaseSignOut() {
  await signOut(auth);
}
