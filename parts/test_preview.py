import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in (390,1366):
        page=browser.new_page(viewport=dict(width=width,height=900))
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.route('https://**',lambda route: route.abort())
        page.set_default_timeout(3000)
        page.goto(Path(sys.argv[1]).resolve().as_uri())
        assert not errors,errors
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert page.locator('article').count()==20
        page.click('#next')
        assert page.locator('article').count()==50
        page.fill('#query','6662890')
        assert '3LB666289.0' in page.inner_text('article')
        page.locator('[data-id="41298"]').click()
        assert '2,722 kg' in page.inner_text('dialog')
        page.fill('#qty','2')
        page.click('#add')
        page.click('#bag')
        assert '2 ×' in page.inner_text('dialog')
        page.click('[data-remove]')
        page.click('#close')
        page.click('#reset')
        page.select_option('#brand','CLAAS')
        page.select_option('#model','RAKE UP P420')
        assert '3LB666289.0' in page.inner_text('#results')
        page.click('#reset')
        page.click('[data-group="kettenraeder"]')
        page.select_option('#lang','1')
        page.select_option('#currency','EUR')
        assert 'Sprocket' in page.inner_text('#results') and 'EUR' in page.inner_text('#note')
        assert not errors,errors
        print(width,'OK')
        page.close()
