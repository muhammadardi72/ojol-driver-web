function xenditAuthHeader(secretKey) {
  return 'Basic ' + Buffer.from(`${secretKey.trim()}:`).toString('base64');
}

const CHANNEL_MAP = {
  'DANA': 'ID_DANA',
  'DANA E-Wallet': 'ID_DANA',
  'OVO': 'ID_OVO',
  'OVO E-Wallet': 'ID_OVO',
  'GoPay': 'ID_GOPAY',
  'GoPay E-Wallet': 'ID_GOPAY',
  'BCA': 'ID_BCA',
  'BCA (ATM / Mobile)': 'ID_BCA',
  'BRI': 'ID_BRI',
  'BRI (ATM / BRImo)': 'ID_BRI',
  'Mandiri': 'ID_MANDIRI',
  'Mandiri (ATM / Livin)': 'ID_MANDIRI',
  'BNI': 'ID_BNI',
  'BNI (ATM / wondr)': 'ID_BNI',
  'BSI': 'ID_BSI',
  'CIMB Niaga': 'ID_CIMB',
  'Bank DKI': 'ID_DKI',
  'Bank BJB (Jabar Banten)': 'ID_BJB',
  'Bank Jateng': 'ID_JATENG',
  'Bank Jatim': 'ID_JATIM',
  'Bank BPD DIY': 'ID_DIY',
  'Bank Sumut': 'ID_SUMUT',
  'Bank Nagari (Sumbar)': 'ID_NAGARI',
  'Bank Sumsel Babel': 'ID_SUMSEL_BABEL',
  'Bank Kalsel': 'ID_KALSEL',
  'Bank Kaltimtara': 'ID_KALTIMTARA',
  'Bank Sulselbar': 'ID_SULSELBAR',
  'Bank BPD Bali': 'ID_BALI'
};

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method Not Allowed' });

  try {
    const {
      providerName = 'DANA',
      accountNumber = '',
      accountHolder = 'Mitra OJOL',
      amount = 10000,
      walletId = 'w_ojol_unified_default'
    } = req.body || {};

    const cleanAmount = Math.max(10000, Math.round(Number(amount) || 0));
    const channelCode = CHANNEL_MAP[providerName] || `ID_${String(providerName).replace(/[^A-Za-z0-9]/g, '').toUpperCase()}`;
    const referenceId = `XNDPO-${Date.now().toString(36).toUpperCase()}`;
    const secretKey = (process.env.XENDIT_SECRET_KEY || '').trim();
    const baseUrl = (process.env.XENDIT_BASE_URL || 'https://api.xendit.co').replace(/\/$/, '');

    if (!secretKey) {
      return res.status(200).json({
        ok: true,
        provider: 'XENDIT',
        mode: 'XENDIT_PAYOUT_READY_NO_KEY',
        referenceId,
        channelCode,
        accountNumber,
        accountHolder,
        amount: cleanAmount,
        walletId,
        message: 'Pencairan tercatat di dompet OJOL Payment. Isi XENDIT_SECRET_KEY di Vercel untuk kirim transfer Xendit Payouts asli.'
      });
    }

    const resp = await fetch(`${baseUrl}/v2/payouts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': xenditAuthHeader(secretKey),
        'Idempotency-key': referenceId
      },
      body: JSON.stringify({
        reference_id: referenceId,
        currency: 'IDR',
        amount: cleanAmount,
        description: `Pencairan Dompet OJOL Payment (${providerName})`,
        channel_properties: {
          account_holder_name: accountHolder,
          account_number: String(accountNumber).trim()
        },
        channel_code: channelCode,
        metadata: {
          walletId,
          providerName
        }
      })
    });

    const data = await resp.json().catch(() => ({}));
    return res.status(resp.status || 200).json({
      ok: resp.ok,
      provider: 'XENDIT',
      mode: secretKey.startsWith('xnd_production_') ? 'XENDIT_PAYOUT_LIVE' : 'XENDIT_PAYOUT_TEST',
      payoutId: data?.id || referenceId,
      referenceId,
      channelCode,
      amount: cleanAmount,
      raw: data
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      provider: 'XENDIT',
      message: err?.message || 'Error pada /api/xendit-payout'
    });
  }
}
