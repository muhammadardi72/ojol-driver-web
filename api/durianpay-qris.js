function basicAuthHeader(apiKey) {
  return 'Basic ' + Buffer.from(`${apiKey.trim()}:`).toString('base64');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method Not Allowed' });

  try {
    const {
      amount = 25000,
      orderRefId,
      customerName = 'Mitra OJOL',
      customerEmail = 'mitra@ojol.id',
      customerMobile = '081200000000',
      walletId = 'w_ojol_unified_default'
    } = req.body || {};

    const cleanAmount = Math.max(1500, Math.round(Number(amount) || 0));
    const refId = String(orderRefId || `DPQR-${Date.now()}`).slice(0, 40);
    const apiKey = (process.env.DURIANPAY_API_KEY || '').trim();
    const baseUrl = (process.env.DURIANPAY_BASE_URL || 'https://api.durianpay.id/v1').replace(/\/$/, '');

    if (!apiKey) {
      return res.status(200).json({
        ok: true,
        provider: 'DURIANPAY',
        mode: 'DURIANPAY_SANDBOX_FALLBACK',
        orderRefId: refId,
        amount: cleanAmount,
        walletId,
        message: 'Isi DURIANPAY_API_KEY (dp_test_... atau dp_live_...) di Vercel Environment Variables untuk menerbitkan QRIS DurianPay asli yang bisa langsung di-scan.'
      });
    }

    const authHeader = basicAuthHeader(apiKey);

    // Step 1: Create DurianPay Order (`POST /v1/orders`)
    const orderResp = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader
      },
      body: JSON.stringify({
        amount: String(cleanAmount),
        currency: 'IDR',
        order_ref_id: refId,
        is_payment_link: false,
        customer: {
          customer_ref_id: walletId,
          given_name: customerName,
          email: customerEmail || 'mitra@ojol.id',
          mobile: customerMobile || '081200000000'
        },
        metadata: {
          walletId,
          brand: 'OJOL Payment'
        }
      })
    });

    const orderJson = await orderResp.json().catch(() => ({}));
    const dpOrderId = orderJson?.data?.id || orderJson?.id || '';

    if (!orderResp.ok || !dpOrderId) {
      return res.status(orderResp.status || 400).json({
        ok: false,
        provider: 'DURIANPAY',
        step: 'CREATE_ORDER',
        message: orderJson?.error || orderJson?.message || 'Gagal membuat order di DurianPay',
        raw: orderJson
      });
    }

    // Step 2: Charge DurianPay Order with QRIS (`POST /v1/payments/charge`)
    const chargeResp = await fetch(`${baseUrl}/payments/charge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader
      },
      body: JSON.stringify({
        type: 'QRIS',
        request: {
          order_id: dpOrderId,
          amount: String(cleanAmount),
          name: customerName || 'OJOL Payment'
        }
      })
    });

    const chargeJson = await chargeResp.json().catch(() => ({}));
    const respData = chargeJson?.data?.response || chargeJson?.response || chargeJson?.data || chargeJson;
    const qrString =
      respData?.qr_string ||
      respData?.qr_code ||
      respData?.qrString ||
      chargeJson?.data?.qr_string ||
      '';
    const paymentId =
      respData?.payment_id ||
      chargeJson?.data?.payment_id ||
      chargeJson?.data?.id ||
      '';

    return res.status(chargeResp.status || 200).json({
      ok: chargeResp.ok && Boolean(qrString),
      provider: 'DURIANPAY',
      mode: apiKey.startsWith('dp_live_') ? 'DURIANPAY_LIVE' : 'DURIANPAY_SANDBOX',
      orderRefId: refId,
      dpOrderId,
      paymentId,
      amount: cleanAmount,
      qrString,
      expiresAt: respData?.expiration_time || null,
      raw: chargeJson
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      provider: 'DURIANPAY',
      message: err?.message || 'Error internal pada /api/durianpay-qris'
    });
  }
}
