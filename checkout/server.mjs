import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { adminOrders } from './admin-orders.mjs';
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
  const delivery = order.shippingAddress;
  const formatAddress = address => [address.company, address.contact, address.phone,
    address.address, address.postal + ' ' + address.city, address.country].filter(Boolean);
  const text = [
    subject,
    ...(order.customer.customerReference?[(da?'Deres reference: ':'Your reference: ')+order.customer.customerReference]:[]),
    ...(order.customer.department?[(da?'Afdeling: ':'Department: ')+order.customer.department.name]:[]),
    da ? 'Faktureringsadresse:' : 'Billing address:',
    ...formatAddress(order.customer), '',
    da ? 'Leveringsadresse:' : 'Delivery address:',
    ...formatAddress(delivery ?? order.customer), '',
    ...order.pricing.lines.map(line => line.quantity + ' × ' + line.number + ' — ' + money.format(line.lineCents / 100)),
    (da ? 'Fragt ekskl. moms: ' : 'Shipping excluding VAT: ') + money.format(order.pricing.shipping / 100),
    (da ? 'I alt ekskl. moms: ' : 'Total excluding VAT: ') + money.format(order.pricing.totalExcludingVat / 100),
    '', bankTransferNotice(order.language), '', 'SCANDI Trade ApS · mail@scanditrade.dk'
  ].join('\n');
  const totals = [
    [da ? 'Varer ekskl. moms' : 'Items excluding VAT', order.pricing.subtotal],
    [da ? 'Fragt ekskl. moms' : 'Shipping excluding VAT', order.pricing.shipping],
    [da ? 'Moms' : 'VAT', order.pricing.vat],
    [da ? 'I alt inkl. moms' : 'Total including VAT', order.pricing.totalIncludingVat]
  ].filter(([, cents]) => Number.isInteger(cents));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const cell = (value, tag = 'td') => '<' + tag + ' style="padding:10px;border-bottom:1px solid #dbe3ef;text-align:left">' + esc(value) + '</' + tag + '>';
  const rows = order.pricing.lines.map(line => '<tr>' +
    [line.number, line.quantity, money.format(line.unitCents / 100), money.format(line.lineCents / 100)].map(value => cell(value)).join('') + '</tr>').join('');
  const columns = (da ? ['Varenummer','Antal','Stykpris','Beløb'] : ['Part number','Quantity','Unit price','Amount']).map(value => cell(value, 'th')).join('');
  const summary = totals.map(([label, cents]) => '<tr>' + cell(label) + cell(money.format(cents / 100)) + '</tr>').join('');
  const billingAddress = [...formatAddress(order.customer), order.customer.cvr].filter(Boolean).map(esc).join('<br>');
  const deliveryAddress = formatAddress(delivery ?? order.customer).map(esc).join('<br>');
  const html = '<!doctype html><html lang="' + order.language + '"><body style="margin:0;background:#eef3fa;font:16px Arial,sans-serif;color:#102452">' +
    '<table role="presentation" width="100%"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="100%" style="max-width:680px;background:white"><tr><td style="background:#102452;color:white;padding:22px 24px">' +
    '<strong style="font-size:24px">Agritracks</strong><br>SCANDI Trade ApS</td></tr><tr><td style="padding:24px">' +
    '<h1 style="font-size:24px">' + (da ? 'Ordrebekræftelse' : 'Order confirmation') + '</h1>' +
    '<p>' + (da ? 'Ordrenummer' : 'Order number') + ' <strong>' + esc(order.id) + '</strong></p>' +
    (order.customer.customerReference?'<p>'+ (da?'Deres reference: ':'Your reference: ')+esc(order.customer.customerReference)+'</p>':'') +
    (order.customer.department?'<p>'+ (da?'Afdeling: ':'Department: ')+esc(order.customer.department.name)+'</p>':'') +
    '<p style="line-height:1.5"><strong>' + (da ? 'Faktureringsadresse' : 'Billing address') +
    '</strong><br>' + billingAddress + '</p>' +
    '<p style="line-height:1.5"><strong>' + (da ? 'Leveringsadresse' : 'Delivery address') +
    '</strong><br>' + deliveryAddress + '</p>' +
    '<table width="100%" style="border-collapse:collapse"><thead><tr>' +
    columns + '</tr></thead><tbody>' + rows + '</tbody></table>' +
    '<table width="100%" style="background:#eef3fa;margin-top:18px;font-weight:bold">' + summary + '</table>' +
    '<p>' + esc(bankTransferNotice(order.language)) + '</p>' +
    '<p>SCANDI Trade ApS · <a href="mailto:mail@scanditrade.dk">mail@scanditrade.dk</a></p>' +
    '</td></tr></table></td></tr></table></body></html>';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({ from: ORDER_EMAIL_FROM, to: [order.customer.orderingUser?.email||order.customer.email], bcc: [ORDER_EMAIL_TO], subject, html, text: text + '\n\n' + totals.map(([label, cents]) => label + ': ' + money.format(cents / 100)).join('\n') }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error('Order confirmation could not be sent');
}

async function requestPassword({ email }) {
  const { delivery } = await account('forgot-password', { email });
  if (delivery) {
    const link = new URL('https://agritracks.eu/');
    link.hash = 'reset-password=' + delivery.token;
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: ORDER_EMAIL_FROM, to: [delivery.email],
        subject: 'AgriTracks – Vælg adgangskode / Set your password',
        text: 'Vælg din fælles adgangskode / Set your shared password:\n' + link.href +
          '\n\nLinket udløber efter én time. / This link expires in one hour.'
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) console.error('AgriTracks password email failed');
  }
  return { ok: true };
}

const readOrders = adminOrders((text, values) => pool.query({ text, values, query_timeout: 6500 }),
  process.env.AGRITRACKS_ORDERS_TOKEN, send);
const checkout = createCheckout({ products, query, account, sendConfirmation });
const origins = new Set(['https://agritracks.eu', 'https://www.agritracks.eu']);
const routes = new Map([
  ['/api/quote', checkout.quote], ['/api/orders', checkout.placeOrder],
  ['/api/account/forgot-password', async input => {
    try { return await requestPassword(input); }
    catch { console.error('AgriTracks password request could not be completed'); return { ok: true }; }
  }],
  ['/api/account/exchange', ({code,verifier}) => account('exchange',{code,verifier})],
  ['/api/account/overview', ({token}) => account('overview',{token})],
  ['/api/account/profile', ({token,profile}) => account('profile',{token,profile})],
  ...['login', 'session', 'application', 'logout', 'reset-password'].map(action => ['/api/account/' + action, input => account(action, input)])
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
  const url = new URL('http://localhost' + (req.url.startsWith('/') ? req.url : '/'));
  if (url.pathname === '/api/admin/orders') return readOrders(req, res, url);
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
