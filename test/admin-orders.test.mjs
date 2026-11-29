import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminOrders } from '../checkout/admin-orders.mjs';

test('order exports require a dedicated credential and expose only read projections', async () => {
  const id = 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const token = 'a'.repeat(64);
  const payload = {
    customer: { company: 'Demo', email: 'test@example.invalid' },
    pricing: { currency: 'EUR', totalIncludingVat: 37500 },
    status: 'awaiting_invoice', fingerprint: 'not part of the export'
  };
  const queries = [];
  const read = adminOrders(async (sql, values) => {
    queries.push({ sql, values });
    return { rows: values
      ? [{ id, payload, sent_at: null }]
      : [{ id, status: payload.status, company: 'Demo', currency: 'EUR', total: 37500 }] };
  }, token, (_, status, body) => ({ status, body }));
  const call = (method, supplied, search = '') => read(
    { method, headers: { authorization: supplied } }, { setHeader() {} },
    new URL('https://checkout.example/api/admin/orders' + search)
  );
  assert.equal((await call('GET')).status, 401);
  assert.equal((await call('GET', 'Bearer ' + 'b'.repeat(64))).status, 401);
  assert.equal((await call('POST', 'Bearer ' + token)).status, 405);
  assert.equal((await call('GET', 'Bearer ' + token, '?id=no')).status, 400);
  assert.equal(queries.length, 0);
  const list = (await call('GET', 'Bearer ' + token)).body.orders;
  assert.equal(list[0].pricing.total, 37500);
  assert.equal(list[0].customer.email, undefined);
  assert.match(queries[0].sql, /ORDER BY created_at DESC, id DESC LIMIT 500/);
  const { order } = (await call('GET', 'Bearer ' + token, '?id=' + id)).body;
  assert.deepEqual(queries[1].values, [id]);
  assert.equal(order.paymentMethod, 'bank_transfer');
  assert.equal(order.confirmationSentAt, null);
  assert.equal(order.fingerprint, undefined);
});
