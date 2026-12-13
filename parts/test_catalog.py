from build import *
from trade import calculate
from seo import pages
from tempfile import TemporaryDirectory
import sys
folder=Path(sys.argv[1])
with TemporaryDirectory() as tmp:
    out=Path(tmp)
    first=build(folder,out)
    assert len(first)==len({x['sku'] for x in first})==len({x['id'] for x in first})
    html=out/'Mejetaerskerdele.html'
    content=html.read_bytes()
    assert first==build(folder,out) and content==html.read_bytes()
    assert b'price_eur' not in content and b'Verf\xc3\xbcgbar' not in content
    assert all(x['name'][0] and x['name'][1] and x['ref'] for x in first)
    assert len(pages(first,out/'seo'))==2*sum(bool(x['models'] and x['images'] and x['kg']) for x in first)
    row=build(folder,out,{'41298':{'ref':'MANUAL'}},['old'])
    assert next(x for x in row if x['id']=='41298')['ref']=='MANUAL'
    assert read(out/'report.json')['review_removed']==['old']
    for group in ['ketten','riemen']:
        policy=dict(approved=True,rates={'DKK':'2','EUR':'1'},factors={group:'3'})
        item=dict(group=group,approved_eur='10',status=1)
        for country,money,expected in [('DK','DKK',108),('DE','EUR',54)]:
            q=calculate([(item,2)],country,policy,{'discount':'0.10'},lambda *_:5,lambda *_:0)
            assert q.currency==money and q.net_goods==expected
        for approval,stock in [(False,1),(True,0)]:
            try:calculate([(dict(item,status=stock),1)],'DK',dict(policy,approved=approval),{'discount':'0'},lambda *_:5,lambda *_:0)
            except ValueError:continue
            raise AssertionError('unsafe quote')
print('OK')
