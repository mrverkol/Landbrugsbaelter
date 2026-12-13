"""Non-public TAGEX staging. Keep raw snapshots out of the web root."""
import sys,re,json,xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlsplit,urljoin
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from import_tagex import get,HOST,session
ROOT='https://'+HOST+'/'
groups=['foerderbaender','kettenraeder','ketten','riemen']
def urls(path):
    for e in ET.parse(path).findall('.//{*}loc'):
        if not e.text.startswith(ROOT): raise ValueError(e.text)
        yield e.text
def ident(url):
    return next(s for s in urlsplit(url).path.split('/') if s.isdecimal())
def save(path,data):
    tmp=path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data,ensure_ascii=False,sort_keys=True))
    tmp.replace(path)
def collect(folder):
    folder.mkdir(exist_ok=True,parents=True)
    for kind in ['articles','categories']:
        if not (folder/kind).exists():
            r=session.get(ROOT+'PixupSitemap/sitemap/area/'+kind+'-0-sitemap.xml',timeout=90)
            r.raise_for_status()
            ET.fromstring(r.content)
            (folder/kind).write_bytes(r.content)
    brands=[u for u in urls(folder/'categories') if len(u.split('/'))==6]
    for base in sorted((u for u in brands if u.split('/')[3] in groups),key=lambda u:groups.index(u.split('/')[3])):
        p=last=1
        while p<=last:
            url=base if p==1 else base+'?p='+str(p)
            filename=folder/('-'.join(base.split('/')[3:5])+f'-{p}.json')
            if filename.exists():
                last=json.loads(filename.read_text())['last']
                p+=1
                continue
            try:
                soup=get(url)
                count=soup.select_one('.paging--display strong')
                last=int(count.text) if count else last
                rows=[]
                for box in soup.select('.product--box[data-ordernumber]'):
                    a=box.select_one('a.product--title')
                    link=urljoin(base,a['href']).split('?')[0]
                    img=box.select_one('.image--media img')
                    price=box.select_one('.price--default')
                    badge=box.select_one('.product--badge')
                    rows.append(dict(id=ident(link),sku=box['data-ordernumber'],url=link,title=a.get_text(strip=True),
                        image=img.get('srcset','').split(',')[0].strip().split(' ')[0] if img else '',
                        price=price.get_text(strip=True) if price else '',badge=badge.get_text(strip=True) if badge else ''))
                if not rows: raise ValueError('empty')
                save(filename,dict(last=last,rows=rows,url=url))
                print(filename,len(rows),last,flush=True)
            except Exception as e:
                print(url,e,flush=True)
                break
            p+=1
if __name__=='__main__': collect(Path(sys.argv[1]))
