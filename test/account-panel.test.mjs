import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';

test('SCANDI account panel – mobile and desktop, both languages', async () => {
  const script=readFileSync(new URL('../checkout/shop.js',import.meta.url),'utf8');
  const panel=script.slice(script.indexOf('async function scandiPanel'),script.indexOf('  function login()'));
  const browser=await chromium.launch();
  try {
    for(const width of [360,1280]) for(const en of [true,false]){
      const page=await browser.newPage({viewport:{width,height:820}});
      page.setDefaultTimeout(3000);
      await page.setContent('<div id="host" style="max-width:410px"></div>');
      await page.addScriptTag({content:panel});
      await page.evaluate(async en=>scandiPanel(document.querySelector('#host'),en,async(action,profile)=>{
        if(profile){window.saved=profile;return {}}
        return {shops:[{name:'Bolte og Bøsninger',id:'bb',discount:25},{name:'EX-Bolt',id:'ex',discount:35},{name:'AgriTracks',id:'ag',discount:0}],
          orders:Array.from({length:8},(_,i)=>({id:String(i),shop:i===1?'ag':i?'bb':'ex',total:i===1||i===2?null:113000,totalExcludingVat:i===1?95000:undefined,currency:i?'DKK':'EUR',date:'2026-12-01',status:'paid',reference:'<img src=x>'})),
          profile:{company:'Demo',phone:'12345678',contact:'Tester',city:'City',postal:'1234',address:'Test'}};
      }),en);
      assert.equal(await page.locator('article').count(),8);
      const net=page.getByText(en?'excl. VAT':'ekskl. moms');
      assert.equal(await net.count(),1);
      assert.match(await net.innerText(),/950/);
      assert.equal(await page.getByText(en?'Amount not recorded':'Beløb ikke registreret').count(),1);
      await page.getByText(en?'Show more':'Vis flere').click();
      assert.equal(await page.locator('article').count(),11);
      await page.locator('select').selectOption('ex');
      assert.equal(await page.locator('article').count(),4);
      assert.equal(await page.locator('img').count(),0);
      await page.locator('input[name=city]').fill('København');
      await page.locator('form button').click();
      assert.equal(await page.evaluate(()=>window.saved.city),'København');
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
      await page.evaluate(()=>scandiPanel(document.querySelector('#host'),false,async()=>({department:{id:'8'},profile:{},shops:[],orders:[]})));
      assert.equal(await page.locator('form').count(),0);
      await page.close();
    }
  } finally {await browser.close()}
});
