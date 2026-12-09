export const fmt = n => (n < 0 ? '−Rp ' : 'Rp ') + Math.abs(Math.round(n)).toLocaleString('id-ID');
export const rt = n => n.toFixed(1).replace('.', ',');
export const km1 = n => n.toFixed(1).replace('.', ',');
export const pad2 = n => String(n).padStart(2, '0');
export const short = v => (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' jt' : Math.round(v / 1e3) + ' rb');
export const nowT = () => {
  const d = new Date();
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};

const usedCodes = new Set();
export function generateUniqueCode(prefix = 'OF') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  do {
    let suffix = '';
    for (let i = 0; i < 3; i++) suffix += chars[Math.floor(Math.random() * chars.length)];
    code = `${prefix}-${suffix}`;
  } while (usedCodes.has(code));
  usedCodes.add(code);
  return code;
}

export const TIERS = [
  { name: 'Anggota', minOrders: 0, minHours: 0, minWin: 0, feeDiscountPct: 0, maxPlatformPct: 5.0, bonusText: '95% Tarif Utuh untuk Mitra · Potongan Platform Maks. 5% · 0% Penalti Tolak Order' },
  { name: 'Pengelana', minOrders: 150, minHours: 170, minWin: 0, feeDiscountPct: 20, maxPlatformPct: 4.0, bonusText: '96% Tarif Utuh untuk Mitra · Potongan Platform 4% + Insentif Harian Rp 25.000' },
  { name: 'Kesatria', minOrders: 450, minHours: 480, minWin: 0, feeDiscountPct: 35, maxPlatformPct: 3.25, bonusText: '96,75% Tarif Utuh untuk Mitra · Potongan Platform 3,25% + Dana Sehat Mingguan' },
  { name: 'Panglima', minOrders: 1000, minHours: 1050, minWin: 0, feeDiscountPct: 50, maxPlatformPct: 2.5, bonusText: '97,5% Tarif Utuh untuk Mitra · Potongan Platform 2,5% + Bagi Hasil Koperasi' }
];

export const SVC = {
  hemat: { n: 'Bike Hemat', ic: 'bike' },
  standar: { n: 'Bike Standar', ic: 'bike' },
  food: { n: 'Food', ic: 'food' },
  instant: { n: 'Instant', ic: 'box' }
};

export const RINGTONES = [
  { id: 'pulse', name: 'Pulse Digital (Default)', freq: [660, 880, 1100] },
  { id: 'chime', name: 'Chime Kristal', freq: [523, 659, 784, 1046] },
  { id: 'turbo', name: 'Turbo Radar', freq: [784, 988, 784, 1175] },
  { id: 'gentle', name: 'Ketuk Lembut', freq: [440, 554, 659] }
];

export let DRV_COORDS = [-6.3328, 106.8265];
export function setDriverCoords(coords) {
  DRV_COORDS = [...coords];
}

export const DEST_PRESETS = [
  { name: 'Rumah · Beji Timur', addr: 'Jl. H. M. Tohir No. 14, Beji, Depok', coord: [-6.3742, 106.8240] },
  { name: 'Stasiun Depok Baru', addr: 'Jl. Margonda Raya, Kemiri Muka, Depok', coord: [-6.3915, 106.8226] },
  { name: 'Bekasi Timur · Arah Cikarang', addr: 'Jl. Ir. H. Juanda / Tol Bekasi Timur, Bekasi', coord: [-6.2468, 107.0035] },
  { name: 'Bogor Kota · Pajajaran', addr: 'Jl. Raya Pajajaran, Baranangsiang, Bogor', coord: [-6.5971, 106.8060] }
];

export const ORDERS_POOL = [
  {
    svc: 'food',
    subType: 'food-single-outlet-double',
    kind: 'Food Double · 1 Outlet Sama (3 Titik)',
    payFixed: 'qris',
    isMulti: true,
    km: 6.2,
    pk: 0.25,
    bonus: 5500,
    fee: 1600,
    fare: 26500,
    waypoints: [
      {
        pointNum: 1, type: 'pickup', label: 'Titik 1 · Ambil 2 Pesanan di Outlet',
        verifiedOutlet: true, outletName: 'Gerobak Taichan Mas Ikal - Abadijaya', senderName: 'Gerobak Taichan Mas Ikal - Abadijaya',
        addr: 'Jl. Proklamasi No. 24, Abadijaya, Sukmajaya, Depok', coord: [-6.3918, 106.8421],
        items: [
          { id: 'ITEM-A1', prefix: 'OF', recipient: 'Marsha Amelia', itemCount: 2, unreadChat: 1, desc: '1x Taichan Ayam + 1x Taichan Mix Kulit', addr: 'Jl. Tole Iskandar No. 45, Depok', itemPrice: 66000, photoTaken: false, photoDataUrl: '' },
          { id: 'ITEM-A2', prefix: 'OF', recipient: 'Raka Pratama', itemCount: 3, unreadChat: 0, desc: '2x Taichan Dada + 1x Lontong & Es Teh', addr: 'Komplek Pesona Depok Estate Blok B3', itemPrice: 74000, photoTaken: false, photoDataUrl: '' }
        ]
      },
      {
        pointNum: 2, type: 'drop', label: 'Titik 2 · Antar Pesanan #1',
        verifiedOutlet: false, senderName: 'Marsha Amelia (Penerima 1)',
        addr: 'Jl. Tole Iskandar No. 45, Sukmajaya, Depok', coord: [-6.3976, 106.8384],
        items: [{ id: 'ITEM-A1', prefix: 'OF', recipient: 'Marsha Amelia', itemCount: 2, unreadChat: 1, desc: '1x Taichan Ayam + 1x Taichan Mix Kulit', addr: 'Jl. Tole Iskandar No. 45, Depok', itemPrice: 66000, photoTaken: false, photoDataUrl: '' }]
      },
      {
        pointNum: 3, type: 'drop', label: 'Titik 3 · Antar Pesanan #2',
        verifiedOutlet: false, senderName: 'Raka Pratama (Penerima 2)',
        addr: 'Komplek Pesona Depok Estate Blok B3, Depok', coord: [-6.3885, 106.8352],
        items: [{ id: 'ITEM-A2', prefix: 'OF', recipient: 'Raka Pratama', itemCount: 3, unreadChat: 0, desc: '2x Taichan Dada + 1x Lontong & Es Teh', addr: 'Komplek Pesona Depok Estate Blok B3', itemPrice: 74000, photoTaken: false, photoDataUrl: '' }]
      }
    ]
  },
  {
    svc: 'instant',
    subType: 'instant-single-outlet-double',
    kind: 'Instant Double · 1 Toko/Gudang Sama (3 Titik)',
    payFixed: 'qris',
    isMulti: true,
    km: 8.5,
    pk: 0.3,
    bonus: 7000,
    fee: 1900,
    fare: 31000,
    waypoints: [
      {
        pointNum: 1, type: 'pickup', label: 'Titik 1 · Ambil 2 Paket di Toko',
        verifiedOutlet: true, outletName: 'Vapeboss & Gadget Store - Kemakmuran', senderName: 'Vapeboss & Gadget Store - Kemakmuran',
        addr: 'Jl. Kemakmuran Raya No. 18, Mekarjaya, Depok', coord: [-6.3932, 106.8368],
        items: [
          { id: 'PKT-S1', prefix: 'OS', recipient: 'Dimas Anggara', itemCount: 1, unreadChat: 1, desc: '1x Box Aksesoris Audio (0,6 kg · Segel)', addr: 'Jl. Sentosa Raya No. 12, Depok', itemPrice: 18500, photoTaken: false, photoDataUrl: '' },
          { id: 'PKT-S2', prefix: 'OS', recipient: 'Siti Nurhaliza', itemCount: 2, unreadChat: 0, desc: '2x Pouch Charger & Kabel Fast-Charge (0,9 kg)', addr: 'Jl. Majapahit Raya No. 9, Depok', itemPrice: 21000, photoTaken: false, photoDataUrl: '' }
        ]
      },
      {
        pointNum: 2, type: 'drop', label: 'Titik 2 · Antar Paket #1',
        verifiedOutlet: false, senderName: 'Dimas Anggara (Penerima 1)',
        addr: 'Jl. Sentosa Raya No. 12, Mekarjaya, Depok', coord: [-6.3961, 106.8355],
        items: [{ id: 'PKT-S1', prefix: 'OS', recipient: 'Dimas Anggara', itemCount: 1, unreadChat: 1, desc: '1x Box Aksesoris Audio (0,6 kg · Segel)', addr: 'Jl. Sentosa Raya No. 12, Depok', itemPrice: 18500, photoTaken: false, photoDataUrl: '' }]
      },
      {
        pointNum: 3, type: 'drop', label: 'Titik 3 · Antar Paket #2',
        verifiedOutlet: false, senderName: 'Siti Nurhaliza (Penerima 2)',
        addr: 'Jl. Majapahit Raya No. 9, Abadijaya, Depok', coord: [-6.3904, 106.8409],
        items: [{ id: 'PKT-S2', prefix: 'OS', recipient: 'Siti Nurhaliza', itemCount: 2, unreadChat: 0, desc: '2x Pouch Charger & Kabel Fast-Charge (0,9 kg)', addr: 'Jl. Majapahit Raya No. 9, Depok', itemPrice: 21000, photoTaken: false, photoDataUrl: '' }]
      }
    ]
  },
  {
    svc: 'food',
    subType: 'food-double',
    kind: 'Food Double · 2 Outlet Berbeda (4 Titik)',
    payFixed: 'qris',
    isMulti: true,
    km: 9.4,
    pk: 0.3,
    bonus: 6500,
    fee: 1800,
    fare: 32000,
    waypoints: [
      {
        pointNum: 1, type: 'pickup', label: 'Titik 1 · Ambil Orderan',
        verifiedOutlet: true, outletName: 'Ayam Bersih Berkah - Pepaya', senderName: 'Ayam Bersih Berkah - Pepaya',
        addr: 'Jl. Pepaya No. 8 RT 02 RW 05, Kel. Jagakarsa, Kec. Jagakarsa', coord: [-6.3348, 106.8242],
        items: [{ id: 'ITEM-1', prefix: 'OF', recipient: 'Nadia Kusuma', desc: '2x Paket Ayam Bersih + Sambal', addr: 'Jl. Lenteng Agung Raya No. 42', itemPrice: 18500, photoTaken: false }]
      },
      {
        pointNum: 2, type: 'pickup', label: 'Titik 2 · Ambil Orderan',
        verifiedOutlet: true, outletName: 'Kopi Kenangan Mantan - Lenteng', senderName: 'Kopi Kenangan Mantan - Lenteng',
        addr: 'Jl. Lenteng Agung Timur No. 19, Jagakarsa', coord: [-6.3395, 106.8325],
        items: [{ id: 'ITEM-2', prefix: 'OF', recipient: 'Bagas Saputra', desc: '2x Es Kopi Susu + Roti Bakar', addr: 'Jl. Margonda Raya No. 210, Depok', itemPrice: 15300, photoTaken: false }]
      },
      {
        pointNum: 3, type: 'drop', label: 'Titik 3 · Antar ke Penerima',
        verifiedOutlet: false, senderName: 'Nadia Kusuma (Penerima)',
        addr: 'Jl. Lenteng Agung Raya No. 42, Jagakarsa', coord: [-6.3422, 106.8342],
        items: [{ id: 'ITEM-1', prefix: 'OF', recipient: 'Nadia Kusuma', desc: '2x Paket Ayam Bersih + Sambal', addr: 'Jl. Lenteng Agung Raya No. 42', itemPrice: 18500, photoTaken: false }]
      },
      {
        pointNum: 4, type: 'drop', label: 'Titik 4 · Antar ke Penerima',
        verifiedOutlet: false, senderName: 'Bagas Saputra (Penerima)',
        addr: 'Jl. Margonda Raya No. 210, Beji, Depok', coord: [-6.3645, 106.8314],
        items: [{ id: 'ITEM-2', prefix: 'OF', recipient: 'Bagas Saputra', desc: '2x Es Kopi Susu + Roti Bakar', addr: 'Jl. Margonda Raya No. 210, Depok', itemPrice: 15300, photoTaken: false }]
      }
    ]
  },
  {
    svc: 'instant',
    subType: 'instant-multi',
    kind: 'Instant Multi-Stop · 4 Titik (Verified + Perorangan)',
    payFixed: 'cash',
    isMulti: true,
    km: 14.2,
    pk: 0.4,
    bonus: 8500,
    fee: 2200,
    fare: 44000,
    waypoints: [
      {
        pointNum: 1, type: 'pickup', label: 'Titik 1 · Ambil Paket (Outlet Verified)',
        verifiedOutlet: true, outletName: 'Toko Elektronik Jaya Official', senderName: 'Toko Elektronik Jaya Official',
        addr: 'Jl. Moh. Kahfi II No. 15, Jagakarsa', coord: [-6.3360, 106.8215],
        items: [{ id: 'PKT-A', prefix: 'PKT', recipient: 'Rizky Pratama', desc: 'Router WiFi Dual-Band (1,2 kg)', addr: 'Jl. Kukusan Raya No. 18, Depok', itemPrice: 24200, photoTaken: false }]
      },
      {
        pointNum: 2, type: 'pickup', label: 'Titik 2 · Ambil Paket (Pengirim Pribadi)',
        verifiedOutlet: false, senderName: 'Ibu Siska Maharani (Pengirim)',
        addr: 'Jl. Raya Lenteng Agung No. 88, Gang Melati', coord: [-6.3450, 106.8330],
        items: [{ id: 'PKT-B', prefix: 'PKT', recipient: 'Dewi Anggraini', desc: 'Dokumen & Kue Kering (1,5 kg)', addr: 'Jl. Ir. H. Juanda, Bekasi Timur', itemPrice: 22000, photoTaken: false }]
      },
      {
        pointNum: 3, type: 'drop', label: 'Titik 3 · Antar ke Penerima',
        verifiedOutlet: false, senderName: 'Rizky Pratama (Penerima)',
        addr: 'Jl. Kukusan Raya No. 18, Beji, Depok', coord: [-6.3708, 106.8272],
        items: [{ id: 'PKT-A', prefix: 'PKT', recipient: 'Rizky Pratama', desc: 'Router WiFi Dual-Band (1,2 kg)', addr: 'Jl. Kukusan Raya No. 18, Depok', itemPrice: 24200, photoTaken: false }]
      },
      {
        pointNum: 4, type: 'drop', label: 'Titik 4 · Antar ke Penerima',
        verifiedOutlet: false, senderName: 'Dewi Anggraini (Penerima)',
        addr: 'Jl. Ir. H. Juanda No. 102, Bekasi Timur', coord: [-6.2455, 107.0042],
        items: [{ id: 'PKT-B', prefix: 'PKT', recipient: 'Dewi Anggraini', desc: 'Dokumen & Kue Kering (1,5 kg)', addr: 'Jl. Ir. H. Juanda, Bekasi Timur', itemPrice: 22000, photoTaken: false }]
      }
    ]
  },
  {
    svc: 'instant',
    subType: 'instant-single',
    kind: 'Instant Reguler · Pengirim Perorangan (2 Titik)',
    payFixed: 'qris',
    isMulti: true,
    km: 7.8,
    pk: 0.35,
    bonus: 4500,
    fee: 1500,
    fare: 24000,
    waypoints: [
      {
        pointNum: 1, type: 'pickup', label: 'Titik 1 · Ambil Barang',
        verifiedOutlet: false, senderName: 'Pak Hendra Wijaya (Pengirim)',
        addr: 'Jl. Paso No. 12, Jagakarsa, Jakarta Selatan', coord: [-6.3315, 106.8285],
        items: [{ id: 'INST-1', prefix: 'INS', recipient: 'Kurniawan Putra', desc: '1x Tas Perlengkapan Kerja (2 kg)', addr: 'Jl. Margonda Raya No. 358, Depok', itemPrice: 25500, photoTaken: false }]
      },
      {
        pointNum: 2, type: 'drop', label: 'Titik 2 · Antar Barang',
        verifiedOutlet: false, senderName: 'Kurniawan Putra (Penerima)',
        addr: 'Jl. Margonda Raya No. 358, Kemiri Muka, Depok', coord: [-6.3728, 106.8327],
        items: [{ id: 'INST-1', prefix: 'INS', recipient: 'Kurniawan Putra', desc: '1x Tas Perlengkapan Kerja (2 kg)', addr: 'Jl. Margonda Raya No. 358, Depok', itemPrice: 25500, photoTaken: false }]
      }
    ]
  },
  {
    svc: 'standar',
    subType: 'standar',
    kind: 'Bike Standar · Jemput Terdekat (0,3 km)',
    payFixed: 'cash',
    isMulti: false,
    f: ['Stasiun Lenteng Agung Pintu Barat', 'Jl. Raya Lenteng Agung, Jagakarsa'],
    t: ['Margo City Lobi Utama, Depok', 'Jl. Margonda Raya No. 358, Depok'],
    pCoord: [-6.3340, 106.8318],
    dCoord: [-6.3728, 106.8327],
    km: 6.4,
    pk: 0.3,
    fare: 19500,
    bonus: 3500,
    fee: 1200
  }
];

export const S = {
  authed: false,
  authLoading: false,
  uid: '',
  walletId: '',
  motorType: 'Honda Supra X 125 FI',
  kycStatus: 'MENUNGGU_VERIFIKASI',
  kycProfile: {
    namaKtp: '',
    namaSim: '',
    namaStnk: '',
    nikKtp: '',
    noSim: '',
    noStnk: '',
    fotoSimUrl: '',
    fotoKtpUrl: '',
    fotoStnkUrl: ''
  },
  withdrawHistory: [],
  payoutConfig: {
    payoutType: 'EWALLET',
    providerName: 'DANA',
    accountNumber: '',
    accountHolder: ''
  },
  activeTopupSession: null,
  destRouteInfo: null,
  danaNmid: 'ID0000000000000',
  danaMerchantName: 'OJOL PAYMENT APP',
  danaMerchantCity: 'JABODETABEK',
  customerOrdersHistory: [],
  activeCustomerOrderId: null,
  authTab: 'login',
  authProvider: 'Firebase Auth',
  screen: 'beranda',
  theme: 'auto',
  mapStyle: 'osm-clean',
  mapEngine: 'osm-leaflet',
  gpsStreet: 'Jl. Raya Lenteng Agung, Jagakarsa',
  gpsAccuracyM: 12,
  gpsLiveActive: false,
  gpsSpeedKmh: 0,
  networkOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingSyncCount: 0,
  wakeLockActive: false,
  keepScreenOn: true,
  appActiveForNext: true,
  destination: null,
  online: true,
  dispatchConnected: false,
  incomingOrder: null,
  incomingSec: 15,
  customerOrder: null,
  svcOn: { hemat: true, standar: true, food: true, instant: true },
  name: 'Budi Santoso',
  email: 'budi.driver@ojol.id',
  phone: '0812-8890-4412',
  plate: 'B 4821 KXZ',
  rating: 4.9,
  lifetimeOrders: 0,
  onlineHours: 0,
  winRate: 78,
  rates: { bike: { take: 88, cancel: 3 }, food: { take: 84, cancel: 4 }, instant: { take: 86, cancel: 2 } },
  radiusKm: 10,
  ringtone: 'pulse',
  smartTools: {
    sambarOtomatis: false,
    tawarMandiri: true,
    hematKomisi: true,
    radarRamai: true,
    searahPulang: false
  },
  unread: 2,
  saldo: 0,
  settlementCashToday: 96500,
  settlementQrisToday: 188500,
  auditTrail: [],
  earnPeriod: 'today',
  orders: 0,
  earn: { tarif: 285000, bonus: 55500, tips: 18000, potongan: -12000 },
  bySvc: { hemat: 110000, standar: 70000, food: 98500, instant: 68000 },
  slots: [38500, 62000, 54500, 71000, 68500, 34000],
  tx: [
    { t: 'Order Food Double #8821 (QRIS)', d: 'Hari ini, 14:30', a: 36700, k: 'food' },
    { t: 'Insentif Harian Pengelana', d: 'Hari ini, 12:15', a: 25000, k: 'gift' },
    { t: 'Potongan Aplikasi', d: 'Hari ini, 10:45', a: -12500, k: 'ticket' }
  ],
  order: null,
  minimized: false,
  activeBatchTabIdx: 0,
  showPickupGuideline: false,
  showAllPoints: false,
  is3DNav: true,
  offRoute: false,
  simRunning: false,
  simProgress: 0,
  navBearing: 0,
  smoothBearing: 0,
  navInstruction: 'Ikuti jalur menuju titik jemput',
  auto: false,
  heat: true,
  pop: null,
  sh: null,
  topupAmt: 50000,
  topupStep: 'select',
  qrisSeconds: 900,
  chatMsgs: [{ from: 'them', text: 'Halo Kak, pesanan sudah sesuai aplikasi ya.', time: '14:31' }],
  callSec: 0,
  callMuted: false,
  callSpeaker: true,
  cancelReason: 'Jarak jemput terlalu jauh',
  simIdx: 0,
  destSearchResults: [],
  destSearching: false
};

export function getCurrentTier() {
  let cur = TIERS[0];
  for (const t of TIERS) {
    if (S.lifetimeOrders >= t.minOrders && S.onlineHours >= t.minHours && S.winRate >= t.minWin) cur = t;
  }
  return cur;
}

export function getNextTier() {
  const cur = getCurrentTier();
  const idx = TIERS.findIndex(t => t.name === cur.name);
  return TIERS[idx + 1] || null;
}

export function computeEffectiveFee(rawFee, grossFare = 0) {
  const tier = getCurrentTier();
  const tierDiscount = tier.feeDiscountPct || 0;
  const smartDiscount = S.smartTools.hematKomisi ? 10 : 0;
  const totalDiscountPct = Math.min(50, tierDiscount + smartDiscount);
  const discounted = Math.max(0, Math.round(rawFee * (1 - totalDiscountPct / 100)));
  if (grossFare > 0) {
    const hardCap5Pct = Math.round(grossFare * ((tier.maxPlatformPct || 5) / 100));
    return Math.min(discounted, hardCap5Pct);
  }
  return discounted;
}

export const earnTotal = () => {
  const mult = S.earnPeriod === 'week' ? 6.2 : (S.earnPeriod === 'month' ? 24.5 : 1);
  return Math.round((S.earn.tarif + S.earn.bonus + S.earn.tips + S.earn.potongan) * mult);
};

export const slotIdx = () => Math.max(0, Math.min(5, Math.floor((new Date().getHours() - 5) / 3)));


export function resetAccountToAnggotaZero({ name, email, phone, plate, motorType, kycProfile }) {
  S.saldo = 0;
  S.orders = 0;
  S.lifetimeOrders = 0;
  S.onlineHours = 0;
  S.winRate = 50;
  S.earn = { tarif: 0, bonus: 0, potongan: 0 };
  S.bySvc = { hemat: 0, standar: 0, food: 0, instant: 0 };
  S.slots = [0, 0, 0, 0, 0, 0];
  S.settlementQrisToday = 0;
  S.settlementCashToday = 0;
  if (name) S.name = name;
  if (email) S.email = email;
  if (phone) S.phone = phone;
  if (plate) S.plate = plate.toUpperCase();
  if (motorType) S.motorType = motorType;
  if (kycProfile) {
    S.kycProfile = { ...S.kycProfile, ...kycProfile };
    const hasAllDocs = !!(S.kycProfile.fotoSimUrl && S.kycProfile.fotoKtpUrl && S.kycProfile.fotoStnkUrl);
    S.kycStatus = hasAllDocs ? 'TERVERIFIKASI_DOKUMEN' : 'MENUNGGU_FOTO_DOKUMEN';
  }
}
