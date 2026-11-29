const shippingByCurrency = Object.freeze({ EUR: [30000, 50000], DKK: [225000, 375000] });
const exchangeRate = 7.5;

export function priceOrder(items, products, currency, discountPercent = 0) {
  if (!Object.hasOwn(shippingByCurrency, currency)) throw new Error('Invalid currency');
  if (!Array.isArray(items) || !items.length || items.length > products.size) throw new Error('Invalid basket');
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new Error('Invalid account discount');
  }

  const seen = new Set();
  const multiplier = currency === 'DKK' ? exchangeRate : 1;
  let quantity = 0;
  let subtotal = 0;
  const lines = items.map(item => {
    const { id, quantity: count } = item;
    const product = products.get(id);
    if (!product || seen.has(id) || !Number.isInteger(count) || count < 1 || count > 999) {
      throw new Error('Invalid basket line');
    }
    if (!Number.isFinite(product.price_eur) || product.price_eur <= 0) {
      throw new Error('This product requires a quotation');
    }
    seen.add(id);
    const listUnitCents = Math.round(product.price_eur * multiplier * 100);
    const unitCents = Math.round(listUnitCents * (100 - discountPercent) / 100);
    const lineCents = count * unitCents;
    quantity += count;
    subtotal += lineCents;
    return {
      id, number: product.manufacturer_number, description: product.title_da || product.source_title,
      quantity: count, listUnitCents, unitCents, lineCents, discountPercent
    };
  });

  const shipping = shippingByCurrency[currency][quantity === 1 ? 0 : 1];
  if (!Number.isSafeInteger(subtotal + shipping)) throw new Error('Order value exceeds the supported range');
  return { currency, lines, quantity, subtotal, shipping, totalExcludingVat: subtotal + shipping };
}

export function bankTransferNotice(language) {
  if (language === 'da') {
    return 'Vi sender en faktura med betalingsoplysninger. Betaling sker via bankoverførsel.';
  }
  return 'We will send an invoice with payment details. Payment is by bank transfer.';
}
