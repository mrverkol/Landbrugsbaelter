import { createHash, timingSafeEqual } from 'node:crypto';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const secret = /^[a-f0-9]{64}$/;
const digest = value => createHash('sha256').update(value).digest();

export function adminOrders(query, token, send) {
  const expected = secret.test(token ?? '') ? digest(token) : null;

  return async (req, res, url) => {
    const provided = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization ?? '')?.[1];
    if (!expected || !provided || !timingSafeEqual(expected, digest(provided))) {
      return send(res, 401, { error: 'Unauthorized' });
    }
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET');
      return send(res, 405, { error: 'Read only' });
    }
    const id = url.searchParams.get('id');
    if (id !== null && !uuid.test(id)) return send(res, 400, { error: 'Invalid order reference' });

    try {
      const scope = req.headers['x-scandi-history'];
      if (scope !== undefined) {
        const [shop,owner,department] = JSON.parse(Buffer.from(scope,'base64url').toString());
        if (!owner || typeof owner !== 'string' || (department !== null && !department) || shop !== 'agritracks') {
          return send(res,400,{error:'Invalid scope'});
        }
        const {rows} = await query(`
          SELECT id, created_at AS date, payload->>'status' AS status,
            payload->'pricing'->'currency' AS currency,
            payload->'pricing'->'totalIncludingVat' AS total,
            payload->'pricing'->'totalExcludingVat' AS "totalExcludingVat",
            payload->'pricing'->'vat' AS vat,
            payload->'customer'->>'customerReference' AS reference
          FROM agritracks_orders WHERE payload->>'accountId' = $1
            AND ($2::text IS NULL OR payload #>> '{customer,department,id}' = $2)
          ORDER BY created_at DESC`, [owner,department]);
        return send(res,200,{scope,history:rows});
      }
      if (id !== null) {
        const { rows: [row] } = await query(
          'SELECT id, created_at, sent_at, payload FROM agritracks_orders WHERE id = $1', [id]);
        if (!row) return send(res, 404, { error: 'Order not found' });
        return send(res, 200, { order: {
          id: row.id, createdAt: row.created_at, confirmationSentAt: row.sent_at,
          customer: row.payload.customer, shippingAddress: row.payload.shippingAddress,
          pricing: row.payload.pricing, status: row.payload.status,
          paymentMethod: 'bank_transfer'
        } });
      }
      const { rows } = await query(`
        SELECT id, created_at, sent_at, payload->>'status' AS status,
          payload->'customer'->>'company' AS company,
          payload->'pricing'->'currency' AS currency,
          payload->'pricing'->'totalIncludingVat' AS total
        FROM agritracks_orders
        ORDER BY created_at DESC, id DESC LIMIT 500
      `);
      return send(res, 200, { orders: rows.map(row => ({
        id: row.id, createdAt: row.created_at, confirmationSentAt: row.sent_at,
        customer: { company: row.company }, pricing: { currency: row.currency, total: row.total },
        status: row.status
      })) });
    } catch {
      console.error('AgriTracks order read failed');
      return send(res, 503, { error: 'Order data unavailable' });
    }
  };
}
