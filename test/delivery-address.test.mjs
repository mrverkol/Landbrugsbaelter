import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCheckout, validateDeliveryAddress } from '../checkout/orders.mjs';

const address = {
  company: 'Shipping Depot', contact: 'Receiver', phone: '',
  address: 'Dock Road 2', postal: '8000', city: 'Aarhus', country: 'DK'
};
const customer = {
  company: 'Billing Customer', contact: 'Buyer', email: 'buyer@example.com',
  phone: '12345678', address: 'Main Street 1', postal: '1000',
  city: 'Copenhagen', country: 'DK', cvr: '33150970'
};
const products = new Map([['111', { manufacturer_number: 'TEST-TRACK', price_eur: 100 }]]);
const id = '6b1b339a-b8c6-4f63-a221-b18897ab2fa5';
const items = [{ id: '111', quantity: 1 }];

test('optional delivery address is validated and included in the persisted order', async () => {
  let stored;
  let mail;
  const query = async (sql, args) => {
    if (sql.startsWith('SELECT payload')) return { rows: stored ? [stored] : [] };
    if (sql.startsWith('INSERT INTO agritracks_orders')) {
      stored = { fingerprint: args[1], payload: JSON.parse(args[2]), sent_at: null };
      return { rows: [stored] };
    }
    if (sql.startsWith('UPDATE agritracks_orders')) return { rowCount: 1 };
    throw new Error('Unexpected query: ' + sql);
  };
  const checkout = createCheckout({
    products, query, account: async () => ({ customer: null }),
    sendConfirmation: async order => { mail = order; }
  });
  const quote = await checkout.quote({
    items, currency: 'EUR', country: 'DK', cvr: customer.cvr, shippingAddress: address
  });
  assert.equal(quote.totalIncludingVat, 50000);
  const result = await checkout.placeOrder({
    id, items, currency: 'EUR', customer, language: 'da',
    shippingAddress: address, expectedTotalIncludingVat: quote.totalIncludingVat
  });
  assert.equal(result.id, id);
  assert.equal(result.confirmationSent, true);
  assert.deepEqual(stored.payload.customer, customer);
  assert.deepEqual(stored.payload.shippingAddress, address);
  assert.deepEqual(mail.shippingAddress, address);
});

test('delivery address is optional but required fields must be present when supplied', () => {
  assert.equal(validateDeliveryAddress(null), null);
  assert.equal(validateDeliveryAddress(undefined), null);
  assert.throws(() => validateDeliveryAddress({ ...address, address: '' }), /Invalid delivery address/);
  assert.throws(() => validateDeliveryAddress({ ...address, country: '' }), /Invalid delivery address/);
  assert.deepEqual(validateDeliveryAddress(address), address);
});

test('department reference is required and billing identity is authoritative', async () => {
  let stored;
  const dept={id:'8',name:'Aarhus',recipient:'Depot',address:'Dock Road 2',postal:'8000',city:'Aarhus',country:'DK'};
  const user={email:'department@example.invalid',contact:'Receiver',phone:'12345678'};
  const account={...customer,id:'main',registration_no:customer.cvr,department:dept,ordering_user:user,customer_reference_required:true,discount_percent:25};
  const query=async (sql,args)=>{
    if(sql.startsWith('SELECT payload'))return {rows:stored?[stored]:[]};
    if(sql.startsWith('INSERT INTO agritracks_orders')){stored={payload:JSON.parse(args[2]),fingerprint:args[1],sent_at:null};return {rows:[stored]};}
    if(sql.startsWith('UPDATE agritracks_orders'))return {rowCount:1};
    throw Error('Unexpected query');
  };
  const checkout=createCheckout({products,query,account:async()=>({customer:account}),sendConfirmation:async()=>{}});
  const token='a'.repeat(64);
  const quote=await checkout.quote({items,token,currency:'EUR',shippingAddress:address});
  const input={id,items,token,currency:'EUR',customer:{...customer,address:'Forged',email:'fake@example.invalid'},language:'da',shippingAddress:address,expectedTotalIncludingVat:quote.totalIncludingVat,departmentId:'8'};
  await assert.rejects(checkout.placeOrder(input),/purchase order reference/);
  await assert.rejects(checkout.placeOrder({...input,departmentId:'9',customerReference:'PO-123'}),/Refresh checkout/);
  await checkout.placeOrder({...input,customerReference:' PO-123 '});
  assert.equal(stored.payload.customer.address,customer.address);
  assert.equal(stored.payload.customer.email,customer.email);
  assert.equal(stored.payload.customer.customerReference,'PO-123');
  assert.equal(stored.payload.customer.orderingUser.email,user.email);
  assert.equal(stored.payload.accountId,'main');
  assert.deepEqual(stored.payload.shippingAddress,address);
});
