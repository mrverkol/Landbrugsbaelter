from collect import *
from collections import Counter,defaultdict
import base64,csv
HERE=Path(__file__).resolve().parent
labels="""Riemen|Remme|Belts
Ketten|Kæder|Chains
Kettenräder|Kædehjul|Sprockets
Förderbänder|Transportbånd|Conveyor belts
Keilriemen|Kilerem|V-belt
Breitkeilriemen|Bred kilerem|Wide V-belt
Verbundriemen|Samlet kilerem|Banded V-belt
Keilrippenriemen|Multirem|Ribbed belt
Keilriemensatz|Kileremssæt|V-belt set
Verbundriemensatz|Sæt af samlede kileremme|Banded V-belt set
Doppelkeilriemen|Dobbeltkilerem|Double V-belt
Doppelkeilriemensatz|Dobbeltkileremssæt|Double V-belt set
Flachriemen|Fladrem|Flat belt
Rollenkette|Rullekæde|Roller chain
Kette|Kæde|Chain
Maiskette|Majskæde|Corn head chain
Innenglied|Inderled|Inner link
Gliederkeilriemen|Ledkilerem|Link V-belt
Kettenglied|Kædeled|Chain link
Elevatorkette|Elevatorkæde|Elevator chain
Einzugskette|Indføringskæde|Feeder chain
Förderkette|Transportkæde|Conveyor chain
Förderleiste|Medbringerliste|Conveyor slat
Förderplatte|Medbringerplade|Conveyor plate
Kettenrad|Kædehjul|Sprocket
Aufnahmeband|Opsamlerbånd|Pickup belt
Förderband|Transportbånd|Conveyor belt"""
names={k:v for k,*v in (l.split('|') for l in labels.splitlines())}
cats=dict(zip(reversed(groups),list(names)[:4]))
def parse(title):
    if title=='TX 50-1 x 132 Glieder inkl. 1 cl':
        return 'TX 50-1',['Rullekæde · 132 led','Roller chain · 132 links']
    m=re.fullmatch(r'(.+?) Kettensatz = (\d+) Ketten',title)
    if m:return m[1],[f'Kædesæt · {m[2]} kæder',f'Chain set · {m[2]} chains']
    title=title.replace('Verbundriemenb','Verbundriemen')
    title=re.sub(r"(?<=\d)(Keilrippenriemen|Breitkeilriemen)$",r" \1",title)
    for k in sorted(names,key=len,reverse=True):
        m=re.fullmatch(r'(.+?)\s+'+k+r'( komplett mit Leisten| komplett| ohne Leisten| mit Leisten| \(L\d+\))?',title.strip(),re.I)
        if m:
            extra=m[2] or ''
            suffix={' komplett mit Leisten':[' komplet med lister',' complete with slats'],' komplett':[' komplet',' complete'],' ohne Leisten':[' uden lister',' without slats'],' mit Leisten':[' med lister',' with slats']}.get(extra,[extra]*2)
            ref=re.sub(r'\s*-?\s+neu ', ' / ',m[1]).strip()
            for pattern,da,en in [(r'\s+S\.\s*[áàa]\s*(\d+)$',' stk.',' pcs'),(r'\s*\((\d+) links\)$',' led',' links'),(r'\s*= (\d+\+\d+) Rippen$',' ribber',' ribs')]:
                count=re.search(pattern,ref)
                if count:
                    ref=ref[:count.start()].strip()
                    suffix=[' · '+count[1]+unit for unit in (da,en)]
            if ref.endswith(' Satz'):
                ref=ref[:-5]
                suffix=[' · sæt',' · set']
            return ref,[a+b for a,b in zip(names[k],suffix)]
    return '',[]
def read(f):return json.loads(f.read_text())
def build(folder,out,overrides=None,prior=None):
    out.mkdir(exist_ok=True,parents=True)
    source={ident(u):u for u in urls(folder/'articles')}
    if not source:raise ValueError('empty sitemap')
    listings=defaultdict(list)
    errors=[]
    for f in sorted(folder.glob('*.json')):
        page=read(f)
        group,brand=page['url'].split('/')[3:5]
        for x in page['rows']:
            listings[x['id']].append((group,brand,x))
    products=[]
    excluded=[]
    for i,url in source.items():
        path=folder/'details'/(i+'.json')
        if i in listings or not path.exists():continue
        d=read(path)
        root=d['path'][0] if d['path'] else ''
        if root=='Gummilaufbänder':
            excluded.append(i)
            continue
        group=next((k for k,v in cats.items() if v==root),None)
        if not group or len(d['path'])<2:continue
        listings[i].append((group,d['path'][1],dict(id=i,sku=d['sku'],title=d['title'],price='',badge='',image='')))
    stock=Counter()
    for i,links in sorted(listings.items()):
        group,brand,x=links[0]
        if i not in source or any((a,y['sku'],y['price'],y['badge'])!=(group,x['sku'],x['price'],x['badge']) for a,b,y in links):
            errors.append([i,'conflict']);continue
        d=folder/'details'/(i+'.json')
        info=read(d) if d.exists() else {}
        if info and info['sku']!=x['sku']:
            errors.append([i,'sku']);continue
        ref,name=parse(x['title'])
        if not name or not x['sku']:
            errors.append([i,x['title']]);continue
        brands=sorted({b.replace('-',' ').upper().replace('POETTINGER','PÖTTINGER') for _,b,_ in links if b!='sonstiges'})
        models=[' '.join(m.split()) for m in info.get('props',{}).get('Passend zu Marke','').split(',') if m.strip() and m.strip().upper() not in brands and m.strip().upper() not in {'CLAAS','JOHN DEERE','CNH','SDF','MF'}]
        status={'Verfügbar':1,'Bitte Kontakt aufnehmen':0}.get(x['badge'],-1)
        stock[status]+=1
        images=[u for u in info.get('images',[]) or [x['image']] if u.startswith(ROOT+'media/image/')]
        item=dict(id=i,sku=x['sku'],ref=ref,name=name,group=group,brands=brands,models=models,kg=info.get('kg',''),status=status,images=images)
        for key,value in (overrides or {}).get(i,{}).items():
            if key not in ('ref','name','models','brands','images'):raise ValueError(key)
            item[key]=value
        products.append(item)
    sku=Counter(x['sku'] for x in products)
    errors.extend([x['id'],'duplicate sku'] for x in products if sku[x['sku']]>1)
    products=[x for x in products if sku[x['sku']]==1]
    report=dict(excluded_tracks=excluded,xml=len(source),listed=len(listings),preview=len(products),groups=Counter(x['group'] for x in products),
        models=sum(bool(x['models']) for x in products),images=sum(bool(x['images']) for x in products),
        weight=sum(bool(x['kg']) for x in products),stock=stock,issues=errors,
        missing=sorted(i for i,u in source.items() if '/gummilaufbaender/' not in u and i not in listings and i not in excluded),
        review_removed=sorted(set(prior or [])-set(source)))
    save(out/'report.json',report)
    save(out/'ids.json',sorted(source))
    with (out/'oversigt.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f,delimiter=';')
        w.writerow(['Gruppe','Mærke','Varetype','Antal i visning'])
        counts=Counter((names[cats[p['group']]][0],', '.join(p['brands']),p['name'][0]) for p in products)
        for keys,n in sorted(counts.items()):w.writerow([*keys,n])
    template=(HERE/'shop.html').read_text()
    for filename in ['logo.png','forside-da.png']:
        template=template.replace('@'+filename,'data:image/png;base64,'+base64.b64encode((HERE.parent/filename).read_bytes()).decode())
    data=json.dumps([products,{k:names[v] for k,v in cats.items()}],ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')
    (out/'Mejetaerskerdele.html').write_text(template.replace('@DATA',data))
    print({k:v if k not in ['issues','missing'] else len(v) for k,v in report.items()})
    return products
if __name__=='__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]),*[read(Path(x)) for x in sys.argv[3:]])
