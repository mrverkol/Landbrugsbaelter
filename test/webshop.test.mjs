import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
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
const contentTypes = { '/index.html': 'text/html; charset=utf-8', '/logo.png': 'image/png', '/forside.jpg': 'image/jpeg' };
let server, browser, baseUrl;

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/catalog.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(fixture));
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (!(path in contentTypes)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': contentTypes[path] });
    const contents = await readFile(join(root, path));
    if (path === '/index.html') {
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

async function withPage(run, path = '/') {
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
  await page.locator('#width').fill('25 in');
  assert.deepEqual(await dimensionValues(page, 'length'), ['3048 mm (120″)']);
  await page.locator('#length').fill('120″');
  assert.equal(await cards(page).count(), 1);
  assert.equal(await page.locator('#pitch').inputValue(), '100');
  assert.equal(await page.locator('#links').inputValue(), '30');
  await page.locator('#width').fill('762 mm (30″)');
  assert.equal(await page.locator('#length').inputValue(), '');
  assert.deepEqual(await dimensionValues(page, 'length'), ['3810 mm (150″)']);
  await page.locator('#length').fill('3810');
  assert.equal(await cards(page).count(), 1);
  await page.locator('#width').fill('25,0');
  assert.equal(await cards(page).count(), 2);
}));

test('localized product deep link, images, technical information and inquiry basket', () => withPage(async page => {
  const view = page.locator('#product-view');
  await view.waitFor();
  assert.match(await view.innerText(), /750,00/);
  assert.match(await view.innerText(), /Trædeknasternes deling/);
  assert.equal(await view.locator('img').first().evaluate(img => img.complete && img.naturalWidth > 0), true);
  await view.getByRole('spinbutton').fill('2');
  await page.locator('#language').selectOption('en');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.locator('#banner-english').isVisible(), true);
  assert.equal(await page.locator('#brand-caption').isVisible(), true);
  assert.match(await page.locator('#banner-english').innerText(), /Rubber tracks/);
  assert.match(await view.innerText(), /Tread lug pitch/);
  assert.equal(await view.getByRole('spinbutton').inputValue(), '2');
  await page.locator('#currency').selectOption('EUR');
  assert.match(await view.locator('.price').innerText(), /€100\.00/);
  const inquiry = decodeURIComponent(await view.getByRole('link', { name: 'Enquire about this track' }).getAttribute('href'));
  assert.match(inquiry, /subject=Inquiry – Trackman ABC-100/);
  assert.match(inquiry, /2 units Rubber track Trackman ABC-100/);
  await view.getByRole('button', { name: 'Add to inquiry basket' }).click();
  await page.getByRole('button', { name: 'Basket (2)' }).click();
  const basket = page.locator('#basket');
  assert.match(await basket.innerText(), /€200\.00/);
  const email = decodeURIComponent(await basket.getByRole('link', { name: 'Send inquiry' }).getAttribute('href'));
  assert.match(email, /subject=Inquiry about agricultural rubber tracks/);
  assert.match(email, /2 units Rubber track Trackman ABC-100 \/ TAGEX preferred reference: 112/);
  await page.reload();
  await page.getByRole('button', { name: 'Basket (2)' }).click();
  await basket.getByRole('spinbutton').fill('3');
  await basket.getByRole('spinbutton').press('Tab');
  assert.match(await basket.innerText(), /€300\.00/);
  await basket.getByRole('button', { name: 'Remove' }).click();
  assert.match(await basket.innerText(), /Your basket is empty/);
  await page.keyboard.press('Escape');
  await view.getByRole('button', { name: 'Back to search results', exact: false }).click();
  assert.equal(await cards(page).first().isVisible(), true);
}, '/#product=112'));

test('versioned catalog preserves supplier IDs and opens as a self-contained preview', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'scandi-preview-'));
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('https://**/*', route => route.abort());
  try {
    const preview = join(dir, 'index.html');
    const expected = JSON.parse(await readFile(join(root, 'catalog.json'), 'utf8'));
    const source = JSON.parse(await readFile(join(root, 'data/catalog-source.json'), 'utf8'));
    assert.equal(new Set(expected.map(row => row.tagex_id)).size, expected.length);
    assert.equal(expected.filter(row => !row.tagex_id.startsWith('catalog:')).length, source.supplier_rows);
    assert.equal(expected.length, source.catalog_records);
    execFileSync('python3', [join(root, 'scripts/build_preview.py'), join(root, 'catalog.json'), preview]);
    await page.route(baseUrl + '/offline', route => route.fulfill({ path: preview, contentType: 'text/html' }));
    await page.route(baseUrl + '/catalog.json', route => route.abort());
    await page.goto(baseUrl + '/offline');
    await page.locator('#products article').first().waitFor({ state: "attached" });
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
    await page.locator('#model').selectOption('VARITRON 470 Terra Trac');
    assert.match(await page.locator('#machine-reference').innerText(), /890 mm \(35″\).*264″.*2990 mm.*44 led.*AgriTracks/);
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
    assert.equal(cheapest, Math.min(...expected.filter(row => row.manufacturer_number === '9400268').map(row => row.price_eur)));
    assert.equal(await page.locator('.front-banner img:visible').evaluate(img => img.complete && img.naturalWidth > 0), true);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
    await rm(dir, { recursive: true, force: true });
  }
});
