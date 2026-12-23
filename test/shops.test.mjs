import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

test('SCANDI Trade launcher', async t => {
  const server = createServer(async (req, res) => {
    const path = req.url === "/" ? "/shops/index.html" : "/shops"+req.url;
    if (req.url === "/favicon.ico" || !/^\/shops\/[\w.-]+$/.test(path)) return res.writeHead(404).end();
    const mime = {js:'text/javascript',html:'text/html',png:'image/png',webp:'image/webp',webmanifest:'application/manifest+json'};
    const body = await readFile(new URL('..'+path,import.meta.url));
    res.writeHead(200,{'Content-Type':mime[path.split('.').pop()]}).end(body);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width,userAgent,id] of [[320,'Android','android'],[390,'iPhone','apple'],[1200,'Chrome','desktop']]) {
    const page = await browser.newPage({viewport:{width,height:820},userAgent});
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    assert.equal(await page.locator("link[rel=canonical]").getAttribute("href"),"https://scanditrade.app/");
    assert.equal(await page.evaluate(async () => new URL((await (await fetch("app.webmanifest")).json()).start_url,location.href).pathname),"/");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.images].every(i=>i.naturalWidth)));
    const apply=page.getByRole('link',{name:'Ansøg om kontokundeordning'});
    assert.equal(await apply.getAttribute('href'),'https://scandi-admin.onrender.com/faelles-login?ansoeg=1');
    assert.ok(await apply.isVisible());
    const shared = page.locator('main > section a:not(.apply)');
    assert.equal(await shared.getAttribute('href'),'https://scandi-admin.onrender.com/faelles-login');
    assert.ok(await shared.isVisible());
    assert.match(await page.locator('main > section').textContent(),/Hovedshoppen har eget login/);
    assert.equal(await page.locator('nav .main small').textContent(),'Reservedele til entreprenørmaskiner');
    const positions = await page.locator('nav .produkt').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundPosition));
    assert.deepEqual(positions,['0px 0px','100% 0px','0px 100%','50% 50%']);
    assert.match(await page.locator('nav .baelte').evaluate(node=>getComputedStyle(node).backgroundImage), /landbrugsbaelte[.]webp/);
    assert.deepEqual(await page.locator('nav a').evaluateAll(nodes=>nodes.map(a=>a.hostname)),
      ['scanditrade.dk','bolteogbosninger.com','ex-bolt.com','hammermejsler.dk','agritracks.eu']);
    await page.click('#install');
    assert.ok(await page.isVisible('#'+id));
    await page.click('form button');
    if (id==='android') {
      await page.evaluate(()=>window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'),{prompt:()=>window.prompted=true})));
      await page.click('#install');
      assert.ok(await page.evaluate(()=>window.prompted));
    }
    await page.evaluate(()=>navigator.serviceWorker.ready.then(r=>r.active.state));
    await page.reload();
    await page.context().setOffline(true);
    await page.reload();
    assert.equal(await page.locator('nav a').count(),5);
    assert.ok(await page.evaluate(async () => (await fetch('produkter.webp')).ok));
    assert.ok(await page.evaluate(async () => (await fetch('landbrugsbaelte.webp')).ok));
    await page.close();
  }
});
