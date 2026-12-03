export const fmt = n => 'Rp ' + Math.abs(Math.round(n)).toLocaleString('id-ID');
export const km1 = n => Number(n || 0).toFixed(1).replace('.', ',');
export const pad2 = n => String(n).padStart(2, '0');
export const nowT = () => {
  const d = new Date();
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};

export const D = {
  authed: false,
  online: true,
  screen: 'radar', // radar | active | wallet | account
  driverId: 'drv_ardi_yudhanto',
  driverName: 'Muhammad Ardi Yudhanto',
  driverEmail: 'nadia.kusuma@gmail.com', // Email sama = satu kesatuan dompet terpadu OJOL Pay!
  driverPlate: 'B 4821 KXZ',
  driverTier: 'Panglima',
  coord: [-6.3355, 106.8310],
  walletId: 'w_nadia_kusuma_gmail_com',
  walletSaldo: 150000,
  walletLedger: [],
  topupNominal: 50000,
  activeTopupSession: null,
  incomingOrders: [], // Live dari Firestore `orders` status == 'searching'
  activeOrder: null,
  chatMsgs: [],
  sh: null
};
