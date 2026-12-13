"""Generate isolated review pages only for enriched products. No public activation."""
import json,re,html
from pathlib import Path
from build import cats
base='https://xn--mejetrskerdele-4ib.dk'
def pages(products,out):
    out.mkdir(exist_ok=True,parents=True)
    (out/'robots.txt').write_text('User-agent: *\nDisallow: /\n')
    links=[]
    for p in products:
        if not p['models'] or not p['images'] or not p['kg']:continue
        routes={lang:f"/{lang}/{['remme','kaeder','kaedehjul','transportbaand'][list(cats).index(p['group'])] if lang=='da' else ['belts','chains','sprockets','conveyors'][list(cats).index(p['group'])]}/{p['id']}/" for lang in ['da','en']}
        alt=''.join(f'<link rel="alternate" hreflang="{lang}" href="{base}{url}">' for lang,url in routes.items())
        for n,(lang,url) in enumerate(routes.items()):
            title=p['name'][n]+' '+p['ref']+' · '+', '.join(p['brands'])
            desc=['Passer til ','Fits '][n]+', '.join(p['models'])+'. TAGEX '+p['sku']+' · '+p['kg']+' kg'
            data={'@context':'https://schema.org','@type':'Product','name':title,'sku':p['sku'],'description':desc,'image':p['images'],'url':base+url}
            target=out/url.strip('/')
            target.mkdir(exist_ok=True,parents=True)
            esc=html.escape
            schema=json.dumps(data).replace('<',r'\u003c')
            (target/'index.html').write_text(f'''<!doctype html><html lang="{lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>{esc(title)} | Mejetærskerdele.dk</title><link rel="canonical" href="{base}{url}">{alt}<meta name="description" content="{esc(desc[:155])}"><script type="application/ld+json">{schema}</script><main><h1>{esc(title)}</h1><p>{esc(desc)}</p><a href="mailto:mail@scanditrade.dk">SCANDI Trade ApS</a></main></html>''')
            links.append(base+url)
    (out/'sitemap.xml').write_text('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+x+'</loc></url>' for x in links)+'</urlset>')
    return links
