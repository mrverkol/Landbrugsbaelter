import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const baseSpec = {
  brand: 'John Deere', vehicle: '8RT', width_mm: 635, width_in: 25,
  length_mm: 3048, length_in: 120, pitch_mm: 100, links: 30, tread_lugs: 48,
  tread_pitch_in: 6, guide_lugs: 36
};
const photo = 'https://landmaschinenshop.tagex.de/media/image/track.jpg';
const track = {
  tagex_id: '111', manufacturer: 'Trackman', manufacturer_number: 'ABC-100',
  title_da: 'Gummibælte Trackman ABC-100', width_mm: 635, price_eur: 120,
  technical_specs: [baseSpec], comparison_numbers: ['OEM-123'],
  product_images: [photo], availability: 'available'
};
const alternate = { ...track, tagex_id: '112', price_eur: 100 };
const long = {
  ...track, tagex_id: '113', manufacturer_number: 'LONG-200', width_mm: 762,
  title_da: 'Gummibælte Trackman LONG-200', price_eur: 180, comparison_numbers: [],
  technical_specs: [{ ...baseSpec, width_mm: 762, width_in: 30, length_mm: 3810, length_in: 150 }]
};
const onRequest = {
  tagex_id: '114', manufacturer: 'TAGEX', manufacturer_number: 'ASK-300',
  title_da: 'Gummibælte TAGEX ASK-300', width_mm: 635, price_eur: null,
  fitment_source: ['Fendt 943MT'], technical_specs: []
};
const fixture = [track, alternate, long, onRequest];
const contentTypes = {
  '/index.html': 'text/html; charset=utf-8',
  '/checkout/shop.js': 'text/javascript; charset=utf-8',
  '/logo.png': 'image/png',
  '/seo-assets/catalog.css': 'text/css',
  '/seo-assets/storefront.css': 'text/css',
  '/agritrack-specialist-logo.webp': 'image/webp',
  '/forside-da.png': 'image/png',
  '/forside-en.png': 'image/png'
};
let server, browser, baseUrl;

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/catalog.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(fixture));
    }
    const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    if (/^\/(da|en)\/[a-z0-9/-]*index\.html$/.test(path)) {
      try {
        const contents = await readFile(join(root, path));
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(contents);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return res.writeHead(404).end();
      }
    }
    if (!(path in contentTypes)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': contentTypes[path] });
    const contents = await readFile(join(root, path));
    if (path === '/index.html' && url.searchParams.has('fixture')) {
      const html = contents.toString('utf8').replace(
        /(<script type="application\/json" id="embedded-catalog">)[\s\S]*?(<\/script>)/,
        (_, open, close) => open + JSON.stringify(fixture) + close
      );
      return res.end(html);
    }
    res.end(contents);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
});

after(async () => {
  await browser?.close();
  await new Promise(resolve => server ? server.close(resolve) : resolve());
});

async function withPage(run, path = '/?fixture') {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.request().url() === photo
    ? route.fulfill({ path: join(root, 'forside.jpg'), contentType: 'image/jpeg' })
    : route.abort());
  try {
    await page.goto(baseUrl + path);
    await page.locator('#products article').first().waitFor({ state: "attached" });
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

const cards = page => page.locator('#products article');
const dimensionValues = (page, id) => page.locator('#' + id + '-values option').evaluateAll(options => options.map(option => option.value));

test('machine brand, confirmed models, OEM number and alternate supplier ID', () => withPage(async page => {
  assert.equal(await cards(page).count(), 3);
  await page.locator('#brand').selectOption('John Deere');
  await page.locator('#model').selectOption('8320RT');
  assert.equal(await cards(page).count(), 2);
  await page.locator('#brand').selectOption('Fendt');
  await page.locator('#model').selectOption('943MT');
  assert.equal(await cards(page).count(), 1);
  assert.match(await cards(page).first().innerText(), /ASK-300/);
  await page.locator('[data-mode=number]').click();
  await page.locator('#number').fill('oem 123');
  assert.equal(await cards(page).count(), 1);
  await page.locator('#number').fill('112');
  assert.match(await cards(page).first().innerText(), /ABC-100/);
  await page.locator('#number').fill('missing');
  assert.equal(await cards(page).count(), 0);
  await page.locator('#reset').click();
  assert.equal(await cards(page).count(), 3);
}));

test('width and length in mm and inches, numeric order and compatible suggestions', () => withPage(async page => {
  await page.locator('[data-mode=size]').click();
  assert.deepEqual(await dimensionValues(page, 'width'), ['635 mm (25″)', '762 mm (30″)']);
  await page.locator('#width').fill('25');
  assert.deepEqual(await dimensionValues(page, 'width'), ['635 mm (25″)']);
  await page.locator('#width').fill('635 mm (25″)');
  assert.deepEqual(await dimensionValues(page, 'length'), ['3048 mm (120″)']);
  await page.locator('#length').fill('120');
  assert.deepEqual(await dimensionValues(page, 'length'), ['3048 mm (120″)']);
  await page.locator('#length').fill('3048 mm (120″)');
  assert.equal(await cards(page).count(), 1);
  assert.equal(await page.locator('#pitch').inputValue(), '100');
  assert.equal(await page.locator('#links').inputValue(), '30');
  await page.locator('#width').fill('762 mm (30″)');
  await page.locator('#length').clear();
  assert.deepEqual(await dimensionValues(page, 'length'), ['3810 mm (150″)']);
  await page.locator('#length').fill('3810');
  assert.equal(await cards(page).count(), 1);
  await page.locator('#length').clear();
  await page.locator('#width').fill('635');
  assert.equal(await cards(page).count(), 2);
}));

test('product view, DA/EN logos and banners, currency and checkout entry', () => withPage(async page => {
  await page.locator('#language').selectOption('da');
  await page.locator('#currency').selectOption('DKK');
  const logo = page.locator('header img.brand-logo');
  const danishLogo = await logo.getAttribute('src');
  assert.match(await logo.getAttribute('alt'), /Bæltespecialisten/i);
  assert.equal(await page.locator('.front-banner-da img').evaluate(img => img.complete && img.naturalWidth > 0), true);
  await cards(page).filter({ hasText: 'ABC-100' }).locator('h3').click();
  const view = page.locator('#product-view');
  assert.equal(await view.isVisible(), true);
  assert.match(await view.innerText(), /750,00/);
  assert.match(await view.innerText(), /Antal led/);
  assert.equal(await view.locator('img').first().evaluate(img => img.complete && img.naturalWidth > 0), true);

  await page.locator('#language').selectOption('en');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await page.getByRole('button', { name: 'Account login' }).waitFor();
  assert.match(await logo.getAttribute('alt'), /Agritrack Specialist/);
  assert.ok((await logo.getAttribute('src')) !== danishLogo);
  assert.equal(await page.locator('.front-banner-en img').evaluate(img => img.complete && img.naturalWidth > 0), true);
  await page.locator('#currency').selectOption('EUR');
  await cards(page).filter({ hasText: 'ABC-100' }).locator('h3').click();
  assert.match(await view.innerText(), /Number of links/);
  assert.match(await view.locator('.price').innerText(), /€100\.00/);
  await view.getByRole('spinbutton').fill('2');
  await view.getByRole('button', { name: 'Add to inquiry basket' }).click();
  await page.locator('#basket-toggle').click();
  const basket = page.locator('#basket');
  assert.match(await basket.innerText(), /€200\.00/);
  await basket.getByRole('button', { name: 'Proceed to checkout' }).waitFor();
  await page.locator('#language').selectOption('da');
  await page.getByRole('button', { name: 'Kontokunde-login' }).waitFor();
  assert.equal(await logo.getAttribute('src'), danishLogo);
}));

test('release storefront preserves the versioned catalogue and model lookups', () => withPage(async page => {
  const expected = JSON.parse(await readFile(join(root, 'catalog.json'), 'utf8'));
  const source = JSON.parse(await readFile(join(root, 'data/catalog-source.json'), 'utf8'));
  assert.equal(new Set(expected.map(row => row.tagex_id)).size, expected.length);
  assert.equal(expected.filter(row => !row.tagex_id.startsWith('catalog:')).length, source.supplier_rows);
  assert.equal(expected.length, source.catalog_records);
  const published = await page.locator('#embedded-catalog').evaluate(node => JSON.parse(node.textContent));
  assert.deepEqual(published.map(row => row.tagex_id).sort(), expected.map(row => row.tagex_id).sort());
  const fitments = rows => rows.map(row => [row.tagex_id, row.tagex_fitment_cards || []]).sort();
  assert.deepEqual(fitments(published), fitments(expected));
  assert.equal(await cards(page).count(), source.webshop_fitment_review.displayed_product_groups);
  const represented = await page.evaluate(() => rows.flatMap(row => row.source_ids).sort());
  assert.deepEqual(represented, expected.map(row => row.tagex_id).sort());
  const makes = await page.locator('#brand option').evaluateAll(options => options.map(option => option.value));
  for (const make of ['Claas', 'Grimme', 'Case IH', 'New Holland', 'Caterpillar', 'AGCO Challenger']) {
    assert.ok(makes.includes(make), make);
  }
  for (const make of ['CNH', 'AGCO']) assert.ok(!makes.includes(make), make);
  const krone = JSON.parse(await readFile(join(root, 'data/krone-big-x-reference.json'), 'utf8'));
  assert.deepEqual(await page.locator('#krone-machine-reference').evaluate(el => JSON.parse(el.textContent)), krone);
  await page.locator('#brand').selectOption('Krone');
  const kroneModels = await page.locator('#model option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
  assert.deepEqual(kroneModels.sort(), krone.series.flatMap(series => series.models).sort());
  await page.locator('#model').selectOption('BiG X 1180');
  assert.equal(await cards(page).count(), 0);
  assert.match(await page.locator('#machine-reference').innerText(), /2413 mm.*6350 mm/);
  await page.locator('#brand').selectOption('Claas');
  assert.equal(await page.locator('#machine-reference').isVisible(), false);
  await page.locator('#model').selectOption('LEXION 5500-5300');
  assert.ok(await cards(page).count() > 0);
  const xerion = JSON.parse(await readFile(join(root, 'data/claas-xerion-reference.json'), 'utf8'));
  assert.deepEqual(await page.locator('#claas-xerion-reference').evaluate(el => JSON.parse(el.textContent)), xerion);
  const claasModels = await page.locator('#model option').evaluateAll(options => options.map(option => option.value));
  assert.ok(!claasModels.some(model => /^(TERRATRAC|XERION|Traktor \/ XERION)$/i.test(model)));
  assert.ok(claasModels.includes('LEXION 480 TERRA-TRAC'));
  for (const machine of xerion.models) {
    await page.locator('#model').selectOption(machine.model);
    const codes = await page.locator('#products article h3').evaluateAll(
      headings => headings.map(heading => heading.textContent.match(/\d+(?:\.\d+)?[FP]\d{4}/)?.[0]).sort()
    );
    assert.deepEqual(codes, [...machine.belt_codes].sort(), machine.model);
  }
  await page.locator('#brand').selectOption('Grimme');
  await page.locator('#language').selectOption('da');
  const grimme = JSON.parse(await readFile(join(root, 'data/grimme-machine-reference.json'), 'utf8'));
  assert.deepEqual(await page.locator('#grimme-machine-reference').evaluate(el => JSON.parse(el.textContent)), grimme);
  const grimmeModels = await page.locator('#model option').evaluateAll(options => options.map(option => option.value).filter(Boolean));
  assert.deepEqual(grimmeModels.sort(), grimme.models.map(row => row.model).sort());
  const listedCodes = () => page.evaluate(() =>
    [...document.querySelectorAll('#products article h3')].map(heading =>
      heading.textContent.match(/(?:\d{6}|\d{2}F\d{4})/)?.[0]).sort());
  assert.deepEqual(await listedCodes(), ['25F6800', '30F6800', '35F6800', '616190', '616220', '618980']);
  for (const machine of grimme.models) {
    await page.locator('#model').selectOption(machine.model);
    assert.deepEqual(await listedCodes(), [...machine.belt_codes].sort(), machine.model);
  }
  assert.equal(await page.locator('#machine-reference').isVisible(), false);
  await page.locator('#brand').selectOption('John Deere');
  await page.locator('#model').selectOption('S7 700');
  assert.match(await cards(page).allTextContents().then(text => text.join(' ')), /25P6710/);
  await page.locator('#reset').click();
  await page.locator('[data-mode=number]').click();
  await page.locator('#number').fill('HXE94593');
  assert.equal(await cards(page).count(), 1);
  assert.match(await cards(page).first().innerText(), /25P6710/);
  const distinctWeights = [...new Set(expected
    .filter(row => row.manufacturer === 'Trackman' && row.manufacturer_number === '527870' && row.weight_kg != null)
    .map(row => row.weight_kg))].sort((a, b) => a - b);
  assert.deepEqual(distinctWeights, [530, 565]);
  const cheapest = await page.evaluate(() => rows.find(row => row.manufacturer_number === '9400268').price_eur);
  assert.equal(cheapest, Math.min(...published.filter(row => row.manufacturer_number === '9400268').map(row => row.price_eur)));
  assert.equal(await page.locator('.front-banner img:visible').evaluate(img => img.complete && img.naturalWidth > 0), true);
}, '/'));


test('checkout accepts an alternative delivery address on review without a real order', () => withPage(async page => {
  const requests = [];
  await page.route('https://agritracks-checkout.onrender.com/api/**', async route => {
    const url = new URL(route.request().url());
    const input = JSON.parse(route.request().postData() || '{}');
    requests.push({ path: url.pathname, input });
    if (url.pathname === '/api/quote') return route.fulfill({ json: {
      currency: 'EUR', lines: [{ number: 'ABC-100', quantity: 1, unitCents: 10000, lineCents: 10000 }],
      subtotal: 10000, shipping: 30000, vat: 10000, totalIncludingVat: 50000
    } });
    if (url.pathname === '/api/orders') return route.fulfill({ json: {
      id: input.id, confirmationSent: true, paymentNotice: 'Payment by bank transfer'
    } });
    return route.fulfill({ status: 404, json: { error: 'Unexpected test route' } });
  });
  await page.locator('#language').selectOption('en');
  await cards(page).filter({ hasText: 'ABC-100' }).locator('h3').click();
  await page.locator('#product-view').getByRole('button', { name: 'Add to inquiry basket' }).click();
  await page.locator('#basket-toggle').click();
  await page.locator('#basket').getByRole('button', { name: 'Proceed to checkout' }).click();
  const form = page.locator('dialog form').first();
  const values = {
    company: 'Example Billing Ltd', cvr: 'DK33150970', contact: 'Example Contact',
    email: 'billing@example.com', phone: '12345678', address: 'Billing Road 1',
    postal: '1000', city: 'Copenhagen', country: 'DK'
  };
  for (const [key, value] of Object.entries(values)) await form.locator('input[name="' + key + '"]').fill(value);
  await form.getByRole('button', { name: 'Review order' }).click();
  await page.getByRole('button', { name: 'Add another delivery address' }).click();
  assert.equal(await page.locator('dialog input[type=checkbox]').isChecked(), true);
  const shipping = {
    company: 'Different Delivery Ltd', contact: 'Receiver', phone: '87654321',
    address: 'Delivery Road 2', postal: '8000', city: 'Aarhus', country: 'DK'
  };
  for (const [key, value] of Object.entries(shipping)) {
    await page.locator('dialog input[name="shipping' + key + '"]').fill(value);
  }
  await page.locator('dialog form').first().getByRole('button', { name: 'Review order' }).click();
  const review = page.locator('dialog');
  await review.getByRole('button', { name: 'Place order' }).waitFor();
  assert.match(await review.innerText(), /Billing address/);
  assert.match(await review.innerText(), /Delivery address/);
  assert.match(await review.innerText(), /Delivery Road 2/);
  await review.getByRole('button', { name: 'Place order' }).click();
  assert.deepEqual(requests.filter(request => request.path === '/api/quote').at(-1).input.shippingAddress, shipping);
  assert.deepEqual(requests.find(request => request.path === '/api/orders').input.shippingAddress, shipping);
  assert.deepEqual(requests.find(request => request.path === '/api/orders').input.customer, values);
}));


test('browser Back returns from the product card to search results without a 404', () => withPage(async page => {
  const initialUrl = page.url();
  const card = cards(page).first();
  await card.locator('h3').click();
  await page.locator('#product-view').waitFor({state:'visible'});
  assert.equal(page.url(),initialUrl);
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.locator('#product-view').waitFor({state:'hidden'});
  assert.equal(page.url(),initialUrl);
  assert.ok(await cards(page).count() > 0);
  await page.goForward({waitUntil:'domcontentloaded'});
  await page.locator('#product-view').waitFor({state:'visible'});
  await page.goBack({waitUntil:'domcontentloaded'});
  await page.locator('#product-view').waitFor({state:'hidden'});
  await cards(page).first().locator('h3').click();
  await page.locator('#product-view').waitFor({state:'visible'});
  await page.locator('#product-view button').first().click();
  await page.locator('#product-view').waitFor({state:'hidden'});
  assert.ok(await cards(page).count() > 0);
}));

test('static bilingual product URL leads to the correct orderable storefront item', async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  await page.route('https://**/*', route => route.abort());
  try {
    const model = '/da/maskine/john-deere/8345rt/';
    assert.equal((await page.goto(baseUrl + model)).status(), 200);
    const product = page.locator('main a[href^="/da/produkt/"]').first();
    await product.click();
    assert.ok(page.url().includes('/da/produkt/'));
    assert.equal(await page.locator('html').getAttribute('lang'), 'da');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
    const sku = await page.locator('dt').filter({hasText:'Katalog-ID'}).evaluate(el => el.nextElementSibling.textContent);

    await page.getByRole('link', { name: 'English', exact: true }).click();
    assert.ok(page.url().includes('/en/produkt/'));
    assert.equal((await page.reload()).status(), 200);
    await page.getByRole('link', { name: 'Open product in the shop' }).click();
    const view = page.locator('#product-view');
    await view.waitFor({state:'visible'});
    assert.equal(new URL(page.url()).searchParams.get('product'), sku);
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    const name = await view.locator('h3').textContent();
    await page.reload();
    await view.waitFor({state:'visible'});
    assert.equal(await view.locator('h3').textContent(), name);
    await view.getByRole('button', { name: 'Add to inquiry basket' }).click();
    assert.match(await page.locator('#basket-toggle').textContent(), /1/);
    await page.goBack();
    assert.ok(page.url().includes('/en/produkt/'));
    assert.equal((await page.goto(baseUrl + '/en/produkt/missing/')).status(), 404);
  } finally {
    await page.close();
  }
});

test('catalogue matches the shop layout and works without JavaScript', async () => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.route('https://**/*', route => route.abort());
  try {
    await page.goto(baseUrl + '/da/dimension/406x8103-mm/');
    assert.match(await page.locator('h1').innerText(), /406 mm \(16″\) × 8103 mm \(319″\)/);
    assert.deepEqual(await page.locator('.front-banner img').evaluateAll(imgs =>
      imgs.map(img => [img.getAttribute('src'), img.complete && img.naturalWidth > 0])),
    [['/forside-da.png', true]]);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.getByRole('link', { name: 'English', exact: true }).click();
    assert.match(page.url(), /\/en\/dimension\/406x8103-mm\/$/);
    assert.equal(await page.locator('header img').getAttribute('src'), '/agritrack-specialist-logo.webp');
    assert.equal(await page.locator('header img').evaluate(img => img.complete && img.naturalWidth > 0), true);
    assert.equal(await page.locator('footer').getByRole('link', { name: 'Warranty terms' }).count(), 1);
    assert.ok(await page.locator('.track-options tbody tr').count());
  } finally {
    await page.close();
  }
});

test('the blue shop footer displays the catalogue link for the selected language', () => withPage(async page => {
  for (const language of ['da', 'en']) {
    await page.locator('#language').selectOption(language);
    const link = page.locator(`footer a[href="/${language}/"]`);
    const alternate = language === 'da' ? 'en' : 'da';
    assert.equal(await link.isVisible(), true);
    assert.equal(await page.locator(`footer a[href="/${alternate}/"]`).isVisible(), false);
  }
}));
