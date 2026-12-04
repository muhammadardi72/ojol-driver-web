import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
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
