# OJOL Driver Web App — Full Release (Tahap 1 s/d Tahap 5)

Aplikasi web mitra pengemudi berbasis **Vite + Vanilla Modular JS**, **Firebase Auth & Cloud Firestore (`ojol-driver-7a33a`)**, **Leaflet 3D Heading-Up**, dan **Liquid Glass UI**.

## Cakupan Fitur Lengkap (Tahap 1 – Tahap 5)
- **Tahap 1 · Real-Time Firestore Dispatch & Matching**: Sinkronisasi kehadiran driver (`drivers/{uid}`), listener `onSnapshot` order `searching` dengan *countdown* 15 detik & mode **Sambar Otomatis**, transaksi atomik `runTransaction`, serta halaman **Pesan OJOL (Sisi Pelanggan)**.
- **Tahap 2 · Live GPS `watchPosition`, Geofence 50m & Wake Lock**: Pelacakan koordinat, kecepatan, dan arah gerak perangkat secara *real-time*, lingkaran geofence radius **50 meter**, serta manajemen **Screen Wake Lock API**.
- **Tahap 3 · Auto Re-Routing, Chained Multi-Order & Geofence Alert**: Deteksi penyimpangan jalur otomatis (`> 65m`) dengan hitung ulang rute cepat OSRM, antrean beruntun (*chained dispatch*) saat masih menjalankan order, serta suara & getar masuk zona 50m.
- **Tahap 4 · Audit Trail Firestore, Komisi Dinamis & Settlement Tunai vs QRIS**: Pencatatan log audit bukti foto & kode pesanan unik (`auditLogs`), perhitungan potongan platform dinamis per golongan (**Anggota**, **Pengelana**, **Kesatria**, **Panglima**) + mode Hemat Komisi, serta ringkasan rekonsiliasi **Tunai vs QRIS**.
- **Tahap 5 · Offline Resilient Queue & PWA Installable**: Penyimpanan antrean mutasi Firestore secara lokal saat sinyal terputus dan sinkronisasi otomatis saat kembali daring, lengkap dengan `manifest.webmanifest` dan Service Worker (`public/sw.js`) agar siap di-install ke layar utama ponsel dan di-deploy ke **Vercel**.

## Menjalankan Lokal & Deploy Vercel
```bash
npm install
npm run dev
npm run build
```
