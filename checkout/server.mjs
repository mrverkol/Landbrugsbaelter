import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { createCheckout } from './orders.mjs';
import { bankTransferNotice } from './order-pricing.mjs';

const { DATABASE_URL, SCANDI_ADMIN_URL, SCANDI_SHOP_KEY, RESEND_API_KEY, ORDER_EMAIL_FROM, ORDER_EMAIL_TO, PORT = 10000 } = process.env;
if (!DATABASE_URL || !SCANDI_ADMIN_URL || !/^[a-f0-9]{64}$/.test(SCANDI_SHOP_KEY ?? '') ||
    !RESEND_API_KEY || !ORDER_EMAIL_FROM || !ORDER_EMAIL_TO) throw new Error('Checkout environment incomplete');

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const catalog = JSON.parse(html.match(/<script type="application\/json" id="embedded-catalog">([\s\S]+?)<\/script>/)?.[1] ?? 'null');
if (!Array.isArray(catalog) || !catalog.length) throw new Error('Embedded catalog missing');
const products = new Map(catalog.filter(product => product.availability === 'available').map(product => [String(product.tagex_id), product]));
const pool = new pg.Pool({ connectionString: DATABASE_URL });
const query = (sql, args) => pool.query(sql, args);
await query(`CREATE TABLE IF NOT EXISTS agritracks_orders (
  id uuid PRIMARY KEY, fingerprint text NOT NULL, payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz
)`);

async function account(action, body) {
  const response = await fetch(new URL('/api/customer-account/' + action, SCANDI_ADMIN_URL), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Scandi-Shop': 'agritracks', Authorization: 'Bearer ' + SCANDI_SHOP_KEY },
    body: JSON.stringify(body), signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Customer account request failed');
  return response.json();
}

async function sendConfirmation(order, key) {
  const da = order.language === 'da';
  const money = new Intl.NumberFormat(da ? 'da-DK' : 'en-IE', { style: 'currency', currency: order.pricing.currency });
  const subject = (da ? 'Agritracks ordrebekræftelse ' : 'Agritracks order confirmation ') + order.id;
  const text = [
    subject, order.customer.company, order.customer.contact,
    order.customer.address, order.customer.postal + ' ' + order.customer.city, order.customer.country, '',
    ...order.pricing.lines.map(line => line.quantity + ' × ' + line.number + ' — ' + money.format(line.lineCents / 100)),
    (da ? 'Fragt ekskl. moms: ' : 'Shipping excluding VAT: ') + money.format(order.pricing.shipping / 100),
    (da ? 'I alt ekskl. moms: ' : 'Total excluding VAT: ') + money.format(order.pricing.totalExcludingVat / 100),
    '', bankTransferNotice(order.language), '', 'SCANDI Trade ApS · mail@scanditrade.dk'
  ].join('\n');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: ORDER_EMAIL_FROM, to: [order.customer.email], bcc: [ORDER_EMAIL_TO], subject, text }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Order confirmation could not be sent');
}

const checkout = createCheckout({ products, query, account, sendConfirmation });
const origins = new Set(['https://agritracks.eu', 'https://www.agritracks.eu']);
const routes = new Map([
  ['/api/quote', checkout.quote], ['/api/orders', checkout.placeOrder],
  ...['login', 'session', 'application', 'logout'].map(action => ['/api/account/' + action, input => account(action, input)])
]);
function send(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(payload));
}

const previewOrigin = 'https://agritracks-checkout.onrender.com';
origins.add(previewOrigin);

const assetTypes = new Map([
  ['/checkout/shop.js', 'text/javascript; charset=utf-8'],
  ['/forside-da.png', 'image/png'], ['/forside-en.png', 'image/png'],
  ...['agco-fendt-caterpillar-en','case-ih-en','claas-en','john-deere-mejetaerskere-en','john-deere-traktorer-en','new-holland-en','tagex-trexell-en']
    .map(name => ['/brochurer/' + name + '.pdf', 'application/pdf'])
]);
const previewHtml = html.includes('name="agritracks-checkout-api"') ? html : html.replace('</head>', '<meta name="agritracks-checkout-api" content="' + previewOrigin + '"></head>')
  .replace('</body>', '<script src="/checkout/shop.js"></script></body>');

createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/preview') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' });
    return res.end(previewHtml);
  }
  if (req.method === 'GET' && assetTypes.has(req.url)) {
    try {
      const data = readFileSync(new URL('..' + req.url, import.meta.url));
      res.writeHead(200, { 'Content-Type': assetTypes.get(req.url) });
      return res.end(data);
    } catch {
      return send(res, 404, { error: 'Not found' });
    }
  }
  if (req.method === 'GET' && req.url === '/ready') {
    const checks = await Promise.allSettled([
      query('SELECT 1 FROM agritracks_orders LIMIT 1'),
      account('session', { token: '0'.repeat(64) })
    ]);
    const database = checks[0].status === 'fulfilled';
    const scandiAdmin = checks[1].status === 'fulfilled';
    return send(res, database && scandiAdmin ? 200 : 503, { database, scandiAdmin });
  }
  const origin = req.headers.origin;
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { status: 'ok' });
  if (!origins.has(origin)) return send(res, 403, { error: 'Origin not allowed' });
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return send(res, 204);
  const handler = routes.get(req.url);
  if (req.method !== 'POST' || !handler) return send(res, 404, { error: 'Not found' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) return send(res, 415, { error: 'JSON required' });
  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (Buffer.byteLength(body) > 32768) return send(res, 413, { error: 'Request too large' });
    }
    const input = JSON.parse(body);
    if (!input || typeof input !== 'object' || Array.isArray(input)) return send(res, 400, { error: 'Invalid request' });
    return send(res, 200, await handler(input));
  } catch {
    return send(res, 400, { error: 'Request could not be completed' });
  }
}).listen(Number(PORT), '0.0.0.0');
