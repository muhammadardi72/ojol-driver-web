function basicAuthHeader(apiKey) {
  return 'Basic ' + Buffer.from(`${apiKey.trim()}:`).toString('base64');
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const paymentId = String(req.query?.paymentId || '').trim();
  const dpOrderId = String(req.query?.dpOrderId || '').trim();
  const apiKey = (process.env.DURIANPAY_API_KEY || '').trim();
  const baseUrl = (process.env.DURIANPAY_BASE_URL || 'https://api.durianpay.id/v1').replace(/\/$/, '');

  if (!apiKey || (!paymentId && !dpOrderId)) {
    return res.status(200).json({ ok: true, paid: false, status: 'PENDING' });
  }

  try {
    const authHeader = basicAuthHeader(apiKey);
    const targetUrl = paymentId
      ? `${baseUrl}/payments/${encodeURIComponent(paymentId)}/status`
      : `${baseUrl}/orders/${encodeURIComponent(dpOrderId)}`;

    const resp = await fetch(targetUrl, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeader
      }
    });
    const data = await resp.json().catch(() => ({}));
    const rawStatus = String(
      data?.data?.status ||
      data?.status ||
      data?.data?.payment_status ||
      ''
    ).toLowerCase();

    const paid = ['completed', 'paid', 'settled', 'success'].includes(rawStatus);
    return res.status(200).json({
      ok: true,
      paid,
      status: paid ? 'PAID' : (rawStatus.toUpperCase() || 'PENDING'),
      raw: data
    });
  } catch (err) {
    return res.status(200).json({ ok: false, paid: false, message: err?.message || 'Status check failed' });
  }
}
