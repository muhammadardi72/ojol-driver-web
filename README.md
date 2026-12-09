# ojol-driver-web — Aplikasi Mitra Driver (95% Hak Mitra / Maks. 5% Potongan)

Repositori mandiri untuk **https://github.com/muhammadardi72/ojol-driver-web** yang terhubung ke project Firebase **`ojol-driver-7a33a`** dan siap di-deploy ke **Vercel** secara terpisah.

## Push ke GitHub (`muhammadardi72`)
```bash
git init
git add .
git commit -m "feat: deploy ojol-driver-web v2.0.0-adil-suite"
git branch -M main
git remote add origin https://github.com/muhammadardi72/ojol-driver-web.git
git push -u origin main
```

## Konfigurasi Vercel
- **Framework Preset:** `Vite`
- **Root Directory:** `./`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Local Dev Port:** `5173` (`npm install && npm run dev`)
