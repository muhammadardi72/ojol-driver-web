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


## Konfigurasi DANA Open API (QRIS MPM Generate)
Backend serverless sudah tersedia di `/api/dana-qris.js` (`POST /v1.0/qr/qr-mpm-generate.htm`) dan `/api/dana-webhook.js`.
Tambahkan variabel berikut di **Vercel → Project Settings → Environment Variables** saat kredensial DANA sudah aktif:
- `DANA_BASE_URL` = `https://api-sandbox.saas.dana.id` (atau URL produksi DANA)
- `DANA_PARTNER_ID` = Partner ID dari portal DANA
- `DANA_MERCHANT_ID` = Merchant ID dari portal DANA
- `DANA_CHANNEL_ID` = `95221`
- `DANA_ORIGIN` = domain Vercel aplikasi Anda
- `DANA_PRIVATE_KEY` = Private Key PEM (`-----BEGIN PRIVATE KEY-----...`) untuk penandatanganan `X-SIGNATURE`


## Konfigurasi DurianPay QRIS Dinamis
Aplikasi sudah dilengkapi serverless API `/api/durianpay-qris.js`, `/api/durianpay-status.js`, dan `/api/durianpay-webhook.js` serta renderer QR standar ISO (`qrcode`) agar QRIS bisa di-scan langsung dari M-Banking / E-Wallet.
Tambahkan variabel berikut di **Vercel → Project Settings → Environment Variables**:
- `DURIANPAY_API_KEY` = API Key dari Dashboard DurianPay (`dp_test_...` untuk Sandbox atau `dp_live_...` untuk Production)
- `DURIANPAY_BASE_URL` = `https://api.durianpay.id/v1`
