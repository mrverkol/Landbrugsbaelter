import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

test('AgriTracks fælles login med isoleret shop og engangskode',async()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../checkout/shop.js',import.meta.url),'utf8');
  const browser=await chromium.launch();
  try {
    for(const width of [360,1280]){
      const page=await browser.newPage({viewport:{width,height:820}});
      const code='c'.repeat(64),token='f'.repeat(64);
      let challenge,exchange;
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.hostname==='agritracks.eu' && url.pathname==='/') return route.fulfill({contentType:'text/html',body:html});
        if(url.pathname==='/checkout/shop.js')return route.fulfill({contentType:'text/javascript',body:js});
        if(url.hostname==='scandi-admin.onrender.com'){
          challenge=url.searchParams.get('challenge');
          return route.fulfill({contentType:'text/html',body:'<script>location.replace("https://agritracks.eu/#scandi-code='+code+'")</script>'});
        }
        if(url.hostname==='agritracks-checkout.onrender.com'){
          const headers={'Access-Control-Allow-Origin':'https://agritracks.eu','Access-Control-Allow-Headers':'Content-Type'};
          if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
          if(url.pathname==='/api/account/exchange'){
            exchange=req.postDataJSON();
            return route.fulfill({headers,json:{token}});
          }
          return route.fulfill({headers,json:{customer:{company:'Demo ApS'}}});
        }
        return route.abort();
      });
      await page.goto('https://agritracks.eu/#scandi-start',{waitUntil:'commit'});
      await page.waitForFunction(()=>document.body?.innerText.includes('Demo ApS'),null,{timeout:10000});
      assert.equal(exchange.code,code);
      assert.equal(createHash('sha256').update(exchange.verifier).digest('hex'),challenge);
      assert.equal(page.url(),'https://agritracks.eu/');
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('agritracks-account-session')),token);
      await page.close();
    }
  } finally {await browser.close()}
});
