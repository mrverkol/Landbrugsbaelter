import { createHash } from 'node:crypto';
import { priceOrder, bankTransferNotice } from './order-pricing.mjs';

const fields = ['company', 'contact', 'email', 'phone', 'address', 'postal', 'city', 'country'];
const deliveryFields = ['company', 'contact', 'phone', 'address', 'postal', 'city', 'country'];
const requiredDeliveryFields = new Set(['company', 'address', 'postal', 'city', 'country']);

export function validateDeliveryAddress(value) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid delivery address');
  const address = {};
  for (const field of deliveryFields) {
    const source = value[field] ?? '';
    if (typeof source !== 'string' || source.length > 200 ||
        (requiredDeliveryFields.has(field) && !source.trim())) {
      throw new Error('Invalid delivery address: ' + field);
    }
    address[field] = source.trim();
  }
  return address;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sessionToken = /^[a-f0-9]{64}$/;

const eu = new Set('AT BE BG HR CY CZ EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE'.split(' '));

const danish = country => ['DK','DNK','DANMARK','DENMARK'].includes(String(country??'').trim().toUpperCase());
async function withVat(pricing, country, registration, lookup) {
  const code = String(country ?? '').trim().toUpperCase();
  const domestic = danish(code);
  let vat = domestic ? Math.round(pricing.totalExcludingVat / 4) : null;
  let vatVerification = null;
  const prefix = code === 'GR' ? 'EL' : code;
  const number = String(registration ?? '').toUpperCase().replace(/[ .-]/g, '');
  if (eu.has(code) && number.startsWith(prefix) && /^[A-Z0-9]{2,14}$/.test(number.slice(2))) {
    try {
      const response = await lookup('https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          countryCode: prefix, vatNumber: number.slice(2),
          requesterMemberStateCode: 'DK', requesterNumber: '33150970'
        }),
        signal: AbortSignal.timeout(8000)
      });
      const result = response.ok ? await response.json() : null;
      if (result?.valid === true) {
        vat = 0;
        vatVerification = { number, checkedAt: new Date().toISOString(), reference: result.requestIdentifier ?? null };
      }
    } catch {
      // A failed lookup leaves the order for manual review.
    }
  }
  return { ...pricing, vat, vatVerification, totalIncludingVat: vat === null ? null : pricing.totalExcludingVat + vat };
}

export function createCheckout({ products, query, account, sendConfirmation, vatLookup = fetch }) {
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
      const shippingAddress = validateDeliveryAddress(input.shippingAddress);
      const destination = shippingAddress?.country ?? input.country ?? customer?.country;
      return withVat(priceOrder(input.items, products, input.currency, Number(customer?.discount_percent ?? 0)), destination, customer?.registration_no ?? customer?.cvr ?? input.cvr, vatLookup);
    },

    async placeOrder(input) {
      if (typeof input.id !== 'string' || !uuid.test(input.id)) throw new Error('Invalid order reference');
      const accountCustomer = await getCustomer(input.token);
      const shippingAddress = validateDeliveryAddress(input.shippingAddress);
      const department=accountCustomer?.department;
      if(department&&(String(input.departmentId??'')!==String(department.id)||!shippingAddress))throw Error('Refresh checkout for your department and enter the delivery address');
      if(!department&&input.departmentId)throw Error('Department session expired');
      const reference=input.customerReference??'';
      if(typeof reference!=='string'||reference.length>120||/[\u0000-\u001f\u007f]/.test(reference)||(accountCustomer?.customer_reference_required&&!reference.trim()))throw Error('Enter a valid purchase order reference (maximum 120 characters)');
      const domestic = danish(input.customer?.country) && danish(shippingAddress?.country ?? input.customer?.country);
      const customer = {};
      for (const field of [...fields, 'cvr']) {
        const source = accountCustomer && (department || ['company', 'email', 'cvr'].includes(field))
          ? (field === 'cvr' ? accountCustomer.registration_no ?? accountCustomer.cvr ?? '' : accountCustomer[field] || (['contact','phone'].includes(field)?accountCustomer.ordering_user?.[field]:''))
          : input.customer?.[field] ?? (['company','cvr'].includes(field) ? '' : undefined);
        if (typeof source !== 'string' || source.length > 200 || (!source.trim() && !(domestic && (field === 'cvr' || (field === 'company' && !accountCustomer))))) {
          throw new Error('Invalid customer information: ' + field);
        }
        customer[field] = source.trim();
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) throw new Error('Invalid email');
      if (customer.cvr && !customer.company) throw new Error('Missing company');
      if(reference.trim())customer.customerReference=reference.trim();
      if(department){customer.department=department;customer.orderingUser=accountCustomer.ordering_user;}
      const language = input.language === 'da' ? 'da' : 'en';
      const id = input.id.toLowerCase();
      const fingerprint = createHash('sha256').update(JSON.stringify({
        items: input.items, currency: input.currency, customer, shippingAddress, language, accountId: accountCustomer?.id ?? null
      })).digest('hex');
      const existing = await query('SELECT payload, fingerprint, sent_at FROM agritracks_orders WHERE id = $1', [id]);
      let record = existing.rows[0];
      if (!record) {
        const pricing = await withVat(priceOrder(input.items, products, input.currency, Number(accountCustomer?.discount_percent ?? 0)), shippingAddress?.country ?? customer.country, customer.cvr, vatLookup);
        if (pricing.totalIncludingVat === null) throw new Error('VAT must be confirmed for this delivery country');
        if (input.expectedTotalIncludingVat !== pricing.totalIncludingVat) throw new Error('Order total has changed');
        const order = { id, customer, shippingAddress, accountId: accountCustomer?.id ?? null, language, pricing, status: 'awaiting_invoice' };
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
