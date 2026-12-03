# OJOL Driver Web App (Real-Time Firestore Dispatch)

Aplikasi web mitra pengemudi berbasis **Vite + Vanilla Modular JS**, **Firebase Auth & Cloud Firestore (`ojol-driver-7a33a`)**, **Leaflet 3D Heading-Up**, dan **Liquid Glass UI**.

## Fitur Tahap 1 (Real-Time Dispatch & Matching)
- **Sinkronisasi Kehadiran Driver (`drivers/{uid}`)**: Status ON/OFF, koordinat, layanan aktif, dan filter radius tersinkron secara real-time.
- **Listener Order Masuk (`onSnapshot`)**: Mendengarkan order berstatus `searching` yang masuk dalam radius driver, lengkap dengan *countdown* 15 detik, ringtone, dan mode **Sambar Otomatis**.
- **Atomic Order Lock (`runTransaction`)**: Mencegah satu order direbut dua driver bersamaan.
- **Mode Pemesanan Pelanggan (`Order Pelanggan`)**: Simulasi pembuatan order langsung dari sisi pelanggan/pengirim yang masuk ke antrean Firestore secara real-time.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

## Build Produksi & Deploy Vercel

```bash
npm run build
```

Push seluruh isi folder ini ke repository GitHub, lalu hubungkan ke Vercel (Framework Preset: **Vite**, Output Directory: `dist`).
