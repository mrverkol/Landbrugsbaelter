import { informationPages, informationSlug, informationNav } from './shop-information.mjs';
import { readFileSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://agritracks.eu';
const source = readFileSync(join(root, 'index.html'), 'utf8');
const readEmbedded = id => JSON.parse(source.match(new RegExp(`id="${id}">([\\s\\S]*?)</script>`))[1]);
const catalog = readEmbedded('embedded-catalog');

// Execute the same pure grouping and fitment functions used by the offline-capable storefront.
function section(start, end) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  assert(first >= 0 && last > first, `Storefront catalogue contract changed: ${start}`);
  return source.slice(first, last);
}

// Keep the storefront's inline styles for the offline build and reuse them on the web.
const storefrontStyles = [...source.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(([, css]) => css.trim()).join('\n');
assert(storefrontStyles, 'Missing storefront styles');
const banners = section('<div class="front-banner">', '<aside class="track-brochures">')
  .replaceAll('src="forside-', 'src="/forside-');

const { products, rate, dimLabel } = runInNewContext(`
  ${section('const specsOf=', ' const fields=')}
  ${section('function modelNames(', 'const kroneReference =')}
  ${section('function agriTracksApplications(', 'function showMachineReference(')}
  ${section('const EUR_DKK=', ';let currency=')};
  ${section('const nominalInch=', 'function dimensionOptions')}
  ({ rate: EUR_DKK, dimLabel, products: groupProducts(normalizeApplications(catalog)).map(p => ({
    ...p, applications: machineApplications(p), references: referenceNumbers(p)
  })) })
`, {
  catalog,
  grimmeReference: readEmbedded('grimme-machine-reference'),
  claasXerionReference: readEmbedded('claas-xerion-reference')
}, { timeout: 5000 });

const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const slug = value => String(value).normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const localized = (lang, da, en) => lang === 'da' ? da : en;
const absolute = path => origin + path;
const link = (path, label) => `<a href="${escape(path)}">${escape(label)}</a>`;
const unique = list => [...new Set(list)];
const group = (map, key, product) => {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(product);
};
const metadata = new Map();
const files = new Map();
const kinds = {};
files.set('seo-assets/storefront.css', storefrontStyles + '\n');
const languages = ['da', 'en'];
const organization = {
  '@type': 'Organization', '@id': absolute('/#organization'), name: 'SCANDI Trade ApS',
  url: absolute('/'), logo: absolute('/logo.png'), email: 'mail@scanditrade.dk',
  telephone: '+45 75 29 91 11', vatID: 'DK33150970',
  address: { '@type': 'PostalAddress', streetAddress: 'Skodsbolvej 1a',
    postalCode: '6880', addressLocality: 'Tarm', addressCountry: 'DK' }
};
const website = {
  '@type': 'WebSite', '@id': absolute('/#website'), name: 'AgriTracks',
  url: absolute('/'), inLanguage: languages, publisher: { '@id': organization['@id'] }
};
const categories = new Map();
const productKey = p => `produkt/${slug(p.manufacturer)}-${slug(p.manufacturer_number)}-${slug(p.tagex_id)}`;
const byProductKey = new Map(products.map(p => [productKey(p), p]));
const dimensions = p => unique(p.technical_specs.map(s => s.length_mm ?? Math.round(s.length_in * 25.4))
  .filter(n => Number.isFinite(n) && n > 0));
const number = (lang, value) => new Intl.NumberFormat(lang === 'da' ? 'da-DK' : 'en-GB',
  { useGrouping: false, maximumFractionDigits: 2 }).format(value);
const measure = mm => dimLabel(mm, Math.round(mm / 25.4));
const sizeLabel = (width, length) => `${measure(width)} × ${measure(length)}`;
const money = (lang, value, currency) => new Intl.NumberFormat(lang === 'da' ? 'da-DK' : 'en-GB',
  { style: 'currency', currency }).format(value);
const maker = p => ['tagex', 'trexell'].includes(p.manufacturer.toLowerCase())
  ? p.manufacturer.toUpperCase() : p.manufacturer;
const productName = (lang, p) => `${localized(lang, 'Gummibælte', 'Rubber track')} ${maker(p)} ${p.manufacturer_number} – ${measure(p.width_mm)}`;
const pathOf = (lang, key = '') => {
  const slug = key.startsWith('shop-info:') ? informationSlug(lang, key) : key;
  return slug ? `/${lang}/${slug}/` : `/${lang}/`;
};
const heading = (lang, label) => localized(lang, `Gummibælter til ${label}`, `Rubber tracks for ${label}`);

function addCategory(key, kind, label, product, parent = '') {
  const existing = categories.get(key);
  assert(!existing || (existing.label === label && existing.kind === kind), `Duplicate category URL: ${key}`);
  if (!existing) categories.set(key, { kind, label, parent, products: new Set() });
  categories.get(key).products.add(product);
}

assert.equal(products.reduce((count, p) => count + p.source_prices.length, 0), catalog.length);
assert.equal(new Set(products.map(productKey)).size, products.length);
for (const p of products) {
  const makerLabel = maker(p);
  addCategory(`producent/${slug(makerLabel)}`, 'producer', makerLabel, p);
  for (const { brand, model } of p.applications) {
    if (!brand) continue;
    const parent = `maskine/${slug(brand)}`;
    addCategory(parent, 'brand', brand, p);
    if (model) addCategory(`${parent}/${slug(model)}`, 'model', `${brand} ${model}`, p, parent);
  }
  if (p.width_mm > 0) {
    for (const length of dimensions(p)) {
      addCategory(`dimension/${p.width_mm}x${length}-mm`, 'dimension', sizeLabel(p.width_mm, length), p);
    }
  }
}

const series = [
  ['john-deere-8rt', 'John Deere 8RT', 'John Deere', /^(?:8RT(?:\s|$)|8\d{3}RT$)/i],
  ['agco-challenger-mt700', 'AGCO Challenger MT700', 'AGCO Challenger', /^MT7/i],
  ['agco-challenger-mt800', 'AGCO Challenger MT800', 'AGCO Challenger', /^MT8/i],
  ['case-ih-steiger', 'CASE IH Steiger', 'Case IH', /^Steiger\b/i],
  ['new-holland-t9', 'New Holland T9', 'New Holland', /^T9(?:[.\s]|$)/i],
  ['john-deere-9rt', 'John Deere 9RT', 'John Deere', /^9RT(?:\s|$)/i],
  ['case-ih-quadtrac', 'CASE IH Quadtrac', 'Case IH', /Quadtrac/i],
  ['claas-lexion', 'Claas Lexion', 'Claas', /Lexion/i],
  ['claas-trion', 'Claas Trion', 'Claas', /Trion/i],
  ['claas-xerion', 'Claas Xerion', 'Claas', /Xerion/i],
  ['john-deere-mejetarskere', 'John Deere X9 / S7', 'John Deere', /^(X9|S7)(?:\s|$)/i]
];
for (const [key, label, brand, match] of series) {
  const matches = products.filter(p => p.applications.some(a => a.brand === brand && match.test(a.model)));
  const exactModel = `maskine/${slug(brand)}/${slug(label.slice(brand.length + 1))}`;
  const existing = categories.get(exactModel);
  if (existing && matches.every(p => existing.products.has(p)) && matches.length === existing.products.size) continue;
  for (const p of matches) addCategory(`serie/${key}`, 'series', label, p, `maskine/${slug(brand)}`);
}
for (const p of products) {
  if (p.applications.some(({ brand, model }) =>
    (brand === 'Claas' && /^(Lexion|Trion)\b/i.test(model)) ||
    (brand === 'John Deere' && /^(X9|S7)(\s|$)/i.test(model)))) {
    addCategory('maskintype/mejetaerskere', 'combine', '', p);
  }
}

const titleFor = (lang, category) => {
  const { kind, label } = category;
  if (kind === 'producer') return localized(lang, `${label} landbrugsbælter`, `${label} agricultural rubber tracks`);
  if (kind === 'dimension') return localized(lang, `Landbrugsbælter ${label}`, `Agricultural rubber tracks ${label}`);
  if (kind === 'combine') return localized(lang, 'Gummibælter til mejetærskere', 'Rubber tracks for combine harvesters');
  return heading(lang, label);
};
const hubTitle = lang => localized(lang, 'Gummibælter til landbrugsmaskiner', 'Agricultural rubber tracks');
const itemList = (originPath, list, label) => ({
  '@type': 'ItemList', itemListElement: list.map(([path, title], i) => ({
    '@type': 'ListItem', position: i + 1, url: absolute(path), name: title
  })), name: label, url: absolute(originPath)
});
const htmlList = entries => `<ul>${entries.map(([path, title]) => `<li>${link(path, title)}</li>`).join('')}</ul>`;
const jsonLd = data => JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replace(/</g, '\\u003c');

function page(lang, key, { title, description, body, kind, crumbs = [], schema = [], image }) {
  const path = pathOf(lang, key);
  const da = pathOf('da', key);
  const en = pathOf('en', key);
  const titleSuffix = kind === 'series' ? localized(lang, ' – serieoversigt', ' – series overview') : '';
  const fullTitle = `${title}${titleSuffix} | AgriTracks`;
  const t = (a, b) => localized(lang, a, b);
  const shop = '/?lang=' + lang;
  const logo = t('/logo.png', '/agritrack-specialist-logo.webp');
  const languagePath = lang === 'da' ? en : da;
  const trail = key ? [[pathOf(lang), hubTitle(lang)], ...crumbs] : [];
  const links = [...trail, [path, title]];
  assert(!metadata.has(path), `Duplicate page: ${path}`);
  metadata.set(path, [da, en]);
  kinds[kind] = (kinds[kind] || 0) + 1;
  const shareImage = image || absolute(t('/forside-da.png', '/forside-en.png'));
  const breadcrumb = key ? [{
    '@type': 'BreadcrumbList',
    itemListElement: links.map(([url, label], index) => ({
      '@type': 'ListItem', position: index + 1, item: absolute(url), name: label
    }))
  }] : [];
  const pageType = key === 'shop-info:about' ? 'AboutPage'
    : key === 'shop-info:contact' ? 'ContactPage'
    : kind === 'hub' || categories.has(key) ? 'CollectionPage' : 'WebPage';
  const pageData = {
    '@type': pageType, '@id': absolute(path) + '#webpage', url: absolute(path),
    name: title, description, inLanguage: lang, isPartOf: { '@id': website['@id'] },
    ...(kind === 'product' ? { mainEntity: { '@id': schema[0]['@id'] } } : {})
  };
  files.set(path.slice(1) + 'index.html', `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(fullTitle)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${absolute(path)}">
<link rel="alternate" hreflang="da" href="${absolute(da)}">
<link rel="alternate" hreflang="en" href="${absolute(en)}">
<link rel="alternate" hreflang="x-default" href="${absolute(en)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="AgriTracks">
<meta property="og:locale" content="${t('da_DK', 'en_GB')}">
<meta property="og:title" content="${escape(fullTitle)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${absolute(path)}">
<meta property="og:image" content="${escape(shareImage)}">
<link rel="stylesheet" href="/seo-assets/storefront.css">
<link rel="stylesheet" href="/seo-assets/catalog.css">
<script type="application/ld+json">${jsonLd([organization, website, pageData, ...breadcrumb, ...schema])}</script>
</head>
<body>
<header class="catalog-header">
  <a class="brand-logo" href="${shop}"><img src="${logo}" alt="${t('SCANDI Trade – Bæltespecialisten','SCANDI Trade – Agritrack Specialist')}"></a>
  <nav aria-label="${t('Hovedmenu','Main navigation')}">
    <a class="catalog-button" href="${shop}">${t('Webshop','Shop')}</a>
    ${link(pathOf(lang), t('Katalog','Catalogue'))}
    <a href="${languagePath}" hreflang="${t('en','da')}" lang="${t('en','da')}">${t('English','Dansk')}</a>
  </nav>
</header>
<div class="front-banner">
  ${banners.match(new RegExp(`<div class="front-banner-${lang}">[^<]*<img[^>]+>[^<]*</div>`))[0]}
</div>
<main>
${key ? `<nav aria-label="${t('Brødkrumme','Breadcrumb')}"><ol class="crumbs">${trail.map(([url,label])=>`<li>${link(url,label)}</li>`).join('')}<li aria-current="page">${escape(title)}</li></ol></nav>` : ''}
<h1>${escape(title)}</h1>
<p class="intro">${escape(description)}</p>
${body}
</main>
<footer><div><strong>AgriTracks · SCANDI Trade ApS</strong><p>Skodsbolvej 1a, 6880 Tarm, ${t('Danmark','Denmark')} · CVR DK33150970</p><p>${link('tel:+4575299111', '+45 75 29 91 11')} · ${link('mailto:mail@scanditrade.dk', 'mail@scanditrade.dk')} · ${link(pathOf(lang, 'guide'), t('Valg af bælte og levering','Track selection and delivery'))}</p><p>${link(pathOf(lang), t('Gummibælter efter maskine, producent og mål','Rubber tracks by machine, manufacturer and size'))}</p>${informationNav(lang)}</div></footer>
</body></html>
`);
}

for (const lang of languages) {
  const t = (a, b) => localized(lang, a, b);
  for (const [key, details] of informationPages(lang)) page(lang, key, details);
  const categoryEntries = entries => entries.map(([key, value]) => [pathOf(lang, key), titleFor(lang, value)]);
  const productEntries = list => [...list].sort((a, b) => a.width_mm - b.width_mm ||
    productName(lang, a).localeCompare(productName(lang, b), lang))
    .map(p => [pathOf(lang, productKey(p)), productName(lang, p)]);

  for (const [key, category] of categories) {
    const entries = productEntries(category.products);
    const children = [...categories].filter(([, value]) => value.parent === key);
    const title = titleFor(lang, category);
    const brands = unique([...category.products].map(maker)).sort().join(', ');
    const widths = unique([...category.products].map(p => p.width_mm)).sort((a,b)=>a-b)
      .map(measure).join(', ');
    const description = t(
      `${title}. Se ${entries.length} katalogvarianter fra ${brands} med varenummer, specifikationer og pris, hvor den er oplyst.`,
      `${title}. Browse ${entries.length} catalogue options from ${brands} with part numbers, specifications and prices where available.`);
    const fitmentRows = entries.map(([path, label]) => {
      const product = byProductKey.get(path.slice(4, -1));
      const lengths = dimensions(product);
      return `<tr><th scope="row">${link(path, label)}</th><td>${escape(lengths.map(measure).join(' / ') || '–')}</td></tr>`;
    }).join('');
    const parent = category.parent && categories.get(category.parent);
    page(lang, key, {
      kind: category.kind, title, description,
      crumbs: parent ? [[pathOf(lang, category.parent), titleFor(lang, parent)]] : [],
      schema: [itemList(pathOf(lang, key), entries, title)],
      body: `<p>${t('Bredder i udvalget','Widths in this selection')}: ${escape(widths)}. ${t('Kontrollér den præcise model, dimension og undervogn før bestilling.','Confirm the exact model, dimensions and undercarriage before ordering.')}</p>
        ${children.length ? `<h2>${t('Modeller og serier','Models and series')}</h2>${htmlList(categoryEntries(children))}` : ''}
        <h2>${t('Produkter','Products')}</h2>
        <table class="track-options"><thead><tr><th scope="col">${t('Gummibælte og varenummer','Rubber track and part number')}</th><th scope="col">${t('Længde','Length')}</th></tr></thead><tbody>${fitmentRows}</tbody></table>`
    });
  }

  for (const p of products) {
    const key = productKey(p);
    const title = productName(lang, p);
    const fitments = unique(p.applications.filter(a=>a.brand && a.model)
      .map(a=>`maskine/${slug(a.brand)}/${slug(a.model)}`)).map(key=>[key,categories.get(key)]);
    const related = fitments.length ? fitments : unique(p.applications.filter(a=>a.brand)
      .map(a=>`maskine/${slug(a.brand)}`)).map(key=>[key,categories.get(key)]);
    const lengths = dimensions(p);
    const lengthText = lengths.map(measure).join(' / ');
    const description = t(
      `${title}.${lengthText ? ' Længde ' + lengthText + '.' : ''} Varenummer ${p.manufacturer_number}. Se mål, maskintilknytning og prisoplysninger hos AgriTracks.`,
      `${title}.${lengthText ? ' Length ' + lengthText + '.' : ''} Part number ${p.manufacturer_number}. See dimensions, machine fitment and pricing information at AgriTracks.`);
    const price = Number.isFinite(p.price_eur) && p.price_eur > 0;
    const image = p.product_images?.find(url => /^https:\/\/landmaschinenshop\.tagex\.de\//.test(url));
    const producerKey = `producent/${slug(maker(p))}`;
    const technicalFields = [
      ['width_mm', 'Bredde', 'Width'], ['length_mm', 'Længde', 'Length'],
      ['pitch_mm', 'Deling', 'Pitch'], ['links', 'Antal led', 'Number of links'],
      ['tread_lugs', 'Trædeknaster', 'Tread lugs'], ['layers', 'Forstærkningslag', 'Reinforcement layers'],
      ['tread_height_mm', 'Knasthøjde', 'Lug height'],
      ['carcass_mm', 'Grundtykkelse', 'Carcass thickness']
    ];
    const specs = p.technical_specs.map(s => {
      const data = { ...s, width_mm: s.width_mm ?? Math.round(s.width_in * 25.4),
        length_mm: s.length_mm ?? Math.round(s.length_in * 25.4),
        tread_height_mm: s.tread_height_mm ?? Math.round(s.tread_height_in * 254) / 10,
        carcass_mm: s.carcass_mm ?? Math.round(s.carcass_in * 254) / 10 };
      return { model: [s.brand, s.vehicle, s.series].filter(Boolean).join(' · '),
        values: technicalFields.filter(([key]) => Number.isFinite(data[key]))
          .map(([key, da, en]) => [t(da, en), key.endsWith('_mm') ? measure(data[key]) : number(lang, data[key])]) };
    }).filter(s => s.values.length);
    const values = [
      [t('Bredde (mm)', 'Width (mm)'), number(lang, p.width_mm)],
      ...(dimensions(p).length ? [[t('Længde (mm)', 'Length (mm)'), dimensions(p).map(v=>number(lang,v)).join(' / ')]] : []),
      ...(fitments.length ? [[t('Maskinmodeller i kataloget','Machine models in the catalogue'), fitments.map(([, c])=>c.label).join(', ')]] : [])
    ];
    const prices = price ? [['EUR', p.price_eur], ['DKK', p.price_eur * rate]] : [];
    const data = {
      '@type': 'Product', '@id': absolute(pathOf(lang, key)) + '#product', name: title,
      description, sku: p.tagex_id, mpn: p.manufacturer_number,
      brand: { '@type': 'Brand', name: maker(p) },
      ...(image ? { image } : {}),
      additionalProperty: values.map(([name,value])=>({ '@type': 'PropertyValue', name, value })),
      ...(price ? { offers: {
        '@type': 'Offer', url: absolute(pathOf(lang, key)), seller: { '@id': organization['@id'] },
        priceSpecification: { '@type': 'UnitPriceSpecification', price: p.price_eur.toFixed(2),
          priceCurrency: 'EUR', valueAddedTaxIncluded: false }
      } } : {})
    };
    const status = p.availability === 'available' ?
      t('På lager ifølge leverandøren.','In stock according to the supplier.') :
      t('Leveringstid skal bekræftes.','Delivery time to be confirmed.');
    const links = lengths.map(length => {
      const key = `dimension/${p.width_mm}x${length}-mm`;
      return [pathOf(lang, key), categories.get(key).label];
    });
    page(lang, key, {
      title, description, kind: 'product', image, schema: [data],
      crumbs: [[pathOf(lang, producerKey), titleFor(lang, categories.get(producerKey))]],
      body: `<article class="catalog-product">${image ? `<img class="catalog-product-image" src="${escape(image)}" width="480" height="480" referrerpolicy="no-referrer" alt="${escape(title)}">` : ''}
      <dl><dt>${t('Producent','Manufacturer')}</dt><dd>${escape(maker(p))}</dd>
      <dt>${t('Varenummer','Part number')}</dt><dd>${escape(p.manufacturer_number)}</dd>
      <dt>${t('Katalog-ID','Catalogue ID')}</dt><dd>${escape(p.tagex_id)}</dd>
      <dt>${t('Bredde','Width')}</dt><dd>${measure(p.width_mm)}</dd>
      ${links.length ? `<dt>${t('Bredde × længde','Width × length')}</dt><dd>${links.map(([path,label])=>link(path,label)).join(' · ')}</dd>` : ''}
      ${p.references.length ? `<dt>${t('Original- og sammenligningsnumre','OEM and cross-reference numbers')}</dt><dd>${escape(p.references.join(', '))}</dd>` : ''}</dl>
      <p class="price">${price ? prices.map(([c,v])=>escape(money(lang,v,c))).join(' · ') +
        ' ' + t('pr. stk. ekskl. moms','per unit excluding VAT') : t('Pris på forespørgsel','Price on request')}</p>
      <p>${status}</p>
      <p><a class="catalog-button" href="/?lang=${lang}&amp;product=${encodeURIComponent(p.tagex_id)}">${t('Åbn varen i webshoppen','Open product in the shop')}</a></p>
      </article>
      <h2>${t('Maskintilknytning','Machine fitment')}</h2>
      ${related.length ? htmlList(categoryEntries(related)) : `<p>${t('Maskintilknytning skal bekræftes.','Machine fitment must be confirmed.')}</p>`}
      <p>${t('Kontrollér model, undervogn og det eksisterende varenummer før bestilling.','Confirm the model, undercarriage and existing part number before ordering.')}</p>
      ${specs.length ? `<h2>${t('Tekniske specifikationer','Technical specifications')}</h2>
        ${unique(specs.map(s=>`<h3>${escape(s.model)}</h3><dl>${s.values.map(([l,v])=>`<dt>${escape(l)}</dt><dd>${escape(v)}</dd>`).join('')}</dl>`)).join('')}` : ''}
      <h2>${t('Levering og garanti','Delivery and warranty')}</h2>
      <p>${link(pathOf(lang, 'shop-info:delivery'), t('Se fragtpriser og leveringstid', 'See shipping charges and delivery times'))} · ${link(pathOf(lang, 'shop-info:warranty'), t('Hent producenternes garantibestemmelser', 'Download the manufacturers’ warranty terms'))}</p>
      ${p.technical_review?.length ? `<p>${t('Tekniske oplysninger kræver kontrol.','Technical information requires verification.')}</p>` : ''}`
    });
  }

  const guide = t(
    [
      ['Hvordan finder jeg det rigtige gummibælte?', 'Start med maskinmærke, præcis model og original- eller varenummer. Sammenhold nummeret med katalogets maskintilknytning og mål. Samme maskinserie kan have flere undervogne.'],
      ['Hvordan læser jeg bæltets mål?', 'Kataloget angiver bredde og dokumenteret længde i millimeter med tommer i parentes efter hvert mål. Deling er afstanden mellem to tilsvarende punkter på efterfølgende led. Kontrollér også antal led og drivsystem, hvor de er oplyst.'],
      ['Hvordan sammenligner jeg TAGEX, TREXELL og Trackman?', 'Sammenlign de konkrete varer for din maskine. Produktkortene viser mål, drivsystem og andre specifikationer, hvor kataloget har dokumentation. Kontrollér tilpasningen på vareniveau.'],
      ['Hvornår bør jeg overveje udskiftning?', 'Undersøg bæltet ved synlige revner, løse eller manglende knaster og ujævnt slid. Følg maskinproducentens servicevejledning, og få undervognen kontrolleret før bestilling ved tvivl.'],
      ['Leverer AgriTracks til andre europæiske lande?', 'AgriTracks leverer til Danmark og andre europæiske lande. Webshoppen viser fragt og moms før bestilling. Betaling sker via bankoverførsel. Kontakt SCANDI Trade for spørgsmål om dit leveringssted.']
    ],
    [
      ['How do I find the right rubber track?', 'Start with the machine make, exact model and OEM or part number. Check that number against the catalogue fitment and dimensions. A machine series can have more than one undercarriage.'],
      ['How do I read track dimensions?', 'The catalogue gives width and documented length in millimetres, with inches in parentheses after each measurement. Pitch is the distance between equivalent points on successive links. Check link count and drive type where specified.'],
      ['How do I compare TAGEX, TREXELL and Trackman?', 'Compare individual products that are listed for your machine. Product pages show dimensions, drive type and other specifications where documented. Verify fitment for the individual product.'],
      ['When should I consider replacement?', 'Inspect the track if you see cracks, loose or missing lugs or uneven wear. Follow the machine manufacturer’s service guidance and have the undercarriage checked if you are unsure before ordering.'],
      ['Does AgriTracks deliver to other European countries?', 'AgriTracks delivers to Denmark and other European countries. The shop displays shipping and VAT before ordering. Payment is by bank transfer. Contact SCANDI Trade with questions about your delivery destination.']
    ]
  );
  page(lang, 'guide', {
    kind: 'guide', title: t('Sådan vælger du gummibælter','How to choose agricultural rubber tracks'),
    description: t('Find det rigtige landbrugsbælte ud fra maskinmodel, varenummer og dimensioner. Se også oplysninger om levering.', 'Match replacement tracks by machine model, part number and dimensions. Find information about delivery.'),
    body: guide.map(([q,a])=>`<h2>${escape(q)}</h2><p>${escape(a)}</p>`).join('') +
      `<h2>${t('Hvordan omregner jeg bæltemål til tommer?', 'How do I convert track dimensions to inches?')}</h2>
      <p>${t('Divider millimetermålet med 25,4, og afrund til nærmeste hele tomme. Eksempel', 'Divide the measurement in millimetres by 25.4 and round to the nearest whole inch. Example')} · ${measure(635)}. ${t('Brug millimetermålet og varenummeret til at kontrollere pasformen.', 'Use the millimetre measurement and part number to verify fitment.')}</p>
      <h2>${t('Hvor finder jeg pris, fragt og garanti?', 'Where can I find prices, shipping charges and warranty terms?')}</h2>
      <p>${t('Varekortet viser en stykpris ekskl. moms, når der er en katalogpris. Ellers er prisen på forespørgsel.', 'The product page displays the unit price excluding VAT where a catalogue price is available. Otherwise, a quote is available on request.')} ${link(pathOf(lang, 'shop-info:delivery'), t('Se fragtpriser og leveringstid', 'See shipping charges and delivery times'))}. ${link(pathOf(lang, 'shop-info:warranty'), t('Find garantidokumentet efter producent og drivtype', 'Find the warranty document by manufacturer and drive type'))}.</p>
      <p>${link(pathOf(lang), t('Find bæltet efter maskine, producent eller mål', 'Find tracks by machine, manufacturer or size'))} · ${link(pathOf(lang, 'shop-info:contact'), t('Få hjælp til at identificere bæltet', 'Get help identifying your track'))}</p>`
  });
  const blocks = [
    [t('Maskinmærker','Machine makes'), ['brand','combine']],
    [t('Bælteproducenter','Track manufacturers'), ['producer']],
    [t('Bæltedimensioner','Track dimensions'), ['dimension']]
  ];
  page(lang, '', {
    kind: 'hub', title: hubTitle(lang),
    description: t('Find landbrugsbælter til traktorer og mejetærskere. Se dokumenterede maskinmodeller, varenumre og dimensioner fra TAGEX, TREXELL og Trackman.', 'Browse replacement rubber tracks for tractors and combine harvesters. Find documented models, part numbers and dimensions from TAGEX, TREXELL and Trackman.'),
    body: blocks.map(([heading, kinds])=>`<h2>${heading}</h2>${htmlList(categoryEntries([...categories]
      .filter(([, c])=>kinds.includes(c.kind)).sort(([,a],[,b])=>a.label.localeCompare(b.label, lang, {numeric:true}))))}`).join('') +
      `<p>${link(pathOf(lang,'guide'), t('Guide til valg af gummibælte','Guide to choosing rubber tracks'))}</p>`
  });
}

files.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
<url><loc>${origin}/</loc></url>
${[...metadata].sort().map(([path,[da,en]])=>`<url><loc>${absolute(path)}</loc>${[['da',da],['en',en],['x-default',en]].map(([lang,url])=>`<xhtml:link rel="alternate" hreflang="${lang}" href="${absolute(url)}"/>`).join('')}</url>`).join('\n')}
</urlset>
`);
files.set('robots.txt', `User-agent: *
Allow: /

Sitemap: ${origin}/sitemap.xml
`);

const output = process.argv[2];
if (!output) throw new Error('Usage: node scripts/build-seo.mjs output-directory [--check]');
for (const [path, content] of files) {
  const target = join(output, path);
  if (process.argv.includes('--check')) {
    assert.equal(readFileSync(target, 'utf8'), content, `Regenerate ${path}`);
  } else {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}
if (process.argv.includes('--check')) {
  for (const lang of languages) {
    for (const file of readdirSync(join(output, lang), { recursive: true })) {
      if (file.endsWith('.html')) assert(files.has(`${lang}/${file}`), `Remove obsolete URL: ${lang}/${file}`);
    }
  }
}
console.log(JSON.stringify({ catalogRows: catalog.length, groupedProducts: products.length, pages: kinds, sitemapUrls: metadata.size + 1 }));
