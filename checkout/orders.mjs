import { createHash } from 'node:crypto';
import { priceOrder, bankTransferNotice } from './order-pricing.mjs';

const fields = ['company', 'contact', 'email', 'phone', 'address', 'postal', 'city', 'country'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sessionToken = /^[a-f0-9]{64}$/;

function withVat(pricing, country) {
  const code = String(country ?? '').trim().toUpperCase();
  const domestic = ['DK', 'DNK', 'DANMARK', 'DENMARK'].includes(code);
  const vat = domestic ? Math.round(pricing.totalExcludingVat / 4) : null;
  return { ...pricing, vat, totalIncludingVat: vat === null ? null : pricing.totalExcludingVat + vat };
}

export function createCheckout({ products, query, account, sendConfirmation }) {
  async function getCustomer(token) {
    if (!token) return null;
    if (typeof token !== 'string' || !sessionToken.test(token)) throw new Error('Invalid account session');
    const { customer } = await account('session', { token });
    if (!customer) throw new Error('Account session expired');
    return customer;
  }

  return {
    async quote(input) {
      const customer = await getCustomer(input.token);
      return withVat(priceOrder(input.items, products, input.currency, Number(customer?.discount_percent ?? 0)), input.country ?? customer?.country);
    },

    async placeOrder(input) {
      if (typeof input.id !== 'string' || !uuid.test(input.id)) throw new Error('Invalid order reference');
      const accountCustomer = await getCustomer(input.token);
      const customer = {};
      for (const field of [...fields, 'cvr']) {
        const source = accountCustomer && ['company', 'email', 'cvr'].includes(field)
          ? (field === 'cvr' ? accountCustomer.registration_no ?? accountCustomer.cvr ?? '' : accountCustomer[field])
          : input.customer?.[field];
        if (typeof source !== 'string' || source.length > 200 || (field !== 'cvr' && !source.trim())) {
          throw new Error('Invalid customer information: ' + field);
        }
        customer[field] = source.trim();
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error('Invalid email');
      const language = input.language === 'da' ? 'da' : 'en';
      const id = input.id.toLowerCase();
      const fingerprint = createHash('sha256').update(JSON.stringify({
        items: input.items, currency: input.currency, customer, language, accountId: accountCustomer?.id ?? null
      })).digest('hex');
      const existing = await query('SELECT payload, fingerprint, sent_at FROM agritracks_orders WHERE id = $1', [id]);
      let record = existing.rows[0];
      if (!record) {
        const pricing = withVat(priceOrder(input.items, products, input.currency, Number(accountCustomer?.discount_percent ?? 0)), customer.country);
        if (pricing.totalIncludingVat === null) throw new Error('VAT must be confirmed for this delivery country');
        if (input.expectedTotalIncludingVat !== pricing.totalIncludingVat) throw new Error('Order total has changed');
        const order = { id, customer, accountId: accountCustomer?.id ?? null, language, pricing, status: 'awaiting_invoice' };
        const insert = await query(
          'INSERT INTO agritracks_orders (id, fingerprint, payload) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING payload, fingerprint, sent_at',
          [id, fingerprint, JSON.stringify(order)]
        );
        record = insert.rows[0] ?? (await query('SELECT payload, fingerprint, sent_at FROM agritracks_orders WHERE id = $1', [id])).rows[0];
      }
      if (record.fingerprint !== fingerprint) throw new Error('Order reference is already in use');
      let confirmationSent = Boolean(record.sent_at);
      if (!confirmationSent) {
        try {
          await sendConfirmation(record.payload, 'agritracks-order-' + id);
          await query('UPDATE agritracks_orders SET sent_at = now() WHERE id = $1', [id]);
          confirmationSent = true;
        } catch {
          // The persisted order can be retried with the same reference.
        }
      }
      return { id, confirmationSent, paymentNotice: bankTransferNotice(record.payload.language), pricing: record.payload.pricing };
    }
  };
}
