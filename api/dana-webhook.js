export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ responseCode: '4050000', responseMessage: 'Method Not Allowed' });

  const body = req.body || {};
  // Standard SNAP QRIS Notify acknowledgement payload
  return res.status(200).json({
    responseCode: '2005200',
    responseMessage: 'Successful',
    partnerReferenceNo: body.originalPartnerReferenceNo || body.partnerReferenceNo || ''
  });
}
