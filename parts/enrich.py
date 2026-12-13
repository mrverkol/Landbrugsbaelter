"""Incremental, bounded product detail reads. Retain supplier labels privately."""
from collect import *
from bs4 import BeautifulSoup
def details(s):
    card=s.select_one('[data-main-ordernumber]')
    props={r.td.get_text(strip=True).rstrip(':'):r.select('td')[1].get_text(' ',strip=True)
           for r in card.select('.product--properties-row') if len(r.select('td'))==2}
    match=re.search(r'Gewicht:\s*([\d.,]+)\s*kg',card.get_text(' ',strip=True))
    delivery=card.select_one('.delivery--text')
    return dict(sku=card['data-main-ordernumber'],title=card.h1.get_text(strip=True),
        path=[a.get_text(strip=True) for a in s.select('.breadcrumb--title[itemprop]')],
        props=props,kg=match[1] if match else '',
        delivery=delivery.get_text(' ',strip=True) if delivery else '',
        images=[(i.get('src') or i.get('srcset','')).split(',')[0].split(' ')[0] for i in card.select('img[itemprop=image]')])
def enrich(folder,limit):
    out=folder/'details'
    out.mkdir(exist_ok=True)
    for url in urls(folder/'articles'):
        if limit<=0:break
        path=out/(ident(url)+'.json')
        if path.exists() or '/gummilaufbaender/' in url:continue
        limit-=1
        try:save(path,details(get(url)))
        except Exception as e:print(url,e,file=sys.stderr)
if __name__=='__main__':enrich(Path(sys.argv[1]),int(sys.argv[2]))

def resolve(folder):
    listed={x['id'] for f in folder.glob('*.json') for x in json.loads(f.read_text())['rows']}
    pending=[u for u in urls(folder/'articles') if ident(u) not in listed and '/gummilaufbaender/' not in u]
    if len(pending)>50:raise RuntimeError('Check pagination and catalogue coverage first')
    out=folder/'details'
    out.mkdir(exist_ok=True)
    for u in pending:
        path=out/(ident(u)+'.json')
        if not path.exists():save(path,details(get(u)))
