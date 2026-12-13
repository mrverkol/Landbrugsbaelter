"""One private snapshot per run. Optional recurring execution via an external scheduler."""
from pathlib import Path
import sys
from collect import collect
from enrich import resolve,enrich
from build import build,read
from seo import pages
if __name__=='__main__':
    folder,out=map(Path,sys.argv[1:3])
    collect(folder)
    resolve(folder)
    enrich(folder,int(sys.argv[3]))
    products=build(folder,out,*[read(Path(x)) for x in sys.argv[4:]])
    report=read(out/'report.json')
    if report['issues'] or report['missing'] or report['review_removed']:
        raise SystemExit('Review report before release')
    print(len(pages(products,out/'search')),'SEO pages')
