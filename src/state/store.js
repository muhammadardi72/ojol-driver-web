export const fmt = n => 'Rp ' + Math.abs(Math.round(n)).toLocaleString('id-ID');
export const km1 = n => Number(n || 0).toFixed(1).replace('.', ',');
export const pad2 = n => String(n).padStart(2, '0');
export const nowT = () => {
  const d = new Date();
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};

export const DRIVER_TIERS = [
  { name: 'Anggota', minPts: 0, bonusCut: '0%', perk: 'Akses order Bike, Food & Instant area Jabodetabek' },
  { name: 'Pengelana', minPts: 250, bonusCut: '+5%', perk: 'Prioritas order searah Tujuan Saya & insentif harian' },
  { name: 'Kesatria', minPts: 600, bonusCut: '+12%', perk: 'Akses Multi-Stop & Food Double + proteksi perjalanan' },
  { name: 'Panglima', minPts: 1200, bonusCut: '+20%', perk: 'Prioritas puncak jam sibuk + bonus performa tertinggi' }
];

export const RINGTONES = [
  { id: 'radar-pulse', label: 'Radar Pulse (Tegas)' },
  { id: 'chime-jabodetabek', label: 'Chime Cepat (Lembut)' },
  { id: 'siren-dispatch', label: 'Alert Dispatch (Kencang)' }
];

export const D = {
  authed: false,
  online: true,
  theme: 'dark', // dark | light (sinkron dengan peta)
  screen: 'radar', // radar | active | wallet | account
  driverId: 'drv_ardi_yudhanto',
  driverName: 'Muhammad Ardi Yudhanto',
  driverEmail: 'nadia.kusuma@gmail.com',
  driverPlate: 'B 4821 KXZ',
  driverTier: 'Panglima',
  driverPoints: 1340,
  // One-handed riding & dispatch controls
  maxDistanceKm: 15, // 5, 10, 15, 999 (Semua Jarak)
  tujuanSayaActive: false,
  tujuanSayaLabel: 'Margo City Depok',
  tujuanSayaCoord: [-6.3728, 106.8327],
  ringtone: 'radar-pulse',
  headingUp: true,
  coord: [-6.3345, 106.8315],
  // Unified Wallet
  walletId: 'w_nadia_kusuma_gmail_com',
  walletSaldo: 150000,
  walletLedger: [],
  topupNominal: 50000,
  activeTopupSession: null,
  // Live Dispatch & Multi-stop / Multi-instant
  incomingOrders: [],
  activeOrder: null,
  stopIndex: 0,
  itemPhotos: {},
  chatMsgs: [],
  sh: null
};
