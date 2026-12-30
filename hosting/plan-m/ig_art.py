"""Prepare immutable covers and signed Reel jobs. No Meta calls or AI."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile
from urllib.parse import urlencode,unquote
from catalog import plain
from credentials import require,restricted
from feeds import get,allowed,clean
from ig_send import timestamp
from reels import dispatch

THEMES={'books':'books','colored pencils':'pencils','computer keyboard':'keyboard',
        'bookshelf':'bookshel(f|ves)','library shelves':'librar(y|ies)|shelves',
        'school supplies':'school supplies|school stationery','notebooks':'notebooks','chalkboard':'chalkboard|blackboard'}


def identities(pic):
    return {pic[k] for k in ('file','image','sourceUrl') if pic.get(k)}


def exclusions(db,item,at):
    used=set()
    rows=db.execute("""SELECT payload,updated_at,status FROM instagram_queue WHERE id<>? AND
        (asset IS NOT NULL OR json_extract(payload,'$.instagramImagePolicy') IS NOT NULL)
        ORDER BY publication_seq DESC""",(item['id'],))
    for i,(raw,stamp,state) in enumerate(rows):
        if i>=60 and timestamp(stamp)<at-30*86400000 and state in ('published','export-ready','cancelled'):
            continue
        data=json.loads(raw)
        if data.get('image'):
            used.add(data['image'])
        for pic in [data.get('illustration') or {},*data.get('reelImages',[])]:
            used.update(identities(pic))
    return used


def valid(pic):
    return (pic.get('license')=='CC0 1.0' and pic.get('licenseUrl')=='https://creativecommons.org/publicdomain/zero/1.0/'
            and pic.get('author') and re.fullmatch('[0-9a-f]{64}[.]jpg',pic.get('file',''))
            and pic.get('sourceUrl','').startswith('https://commons.wikimedia.org/wiki/File:'))


def persist(path,content,replace=False):
    require(not path.is_symlink() and not path.parent.is_symlink())
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as out:
        out.write(content)
        out.flush()
        os.fsync(out.fileno())
    try:
        if replace:
            os.replace(out.name,path)
        elif not path.exists():
            os.link(out.name,path)
        require(path.read_bytes()==content)
    finally:
        Path(out.name).unlink(missing_ok=True)


def lookup(theme,titles=()):
    params=dict(action='query',prop='imageinfo',iiprop='url|extmetadata|mime|size',
                iiurlwidth=960,format='json')
    if titles:
        params.update(titles='|'.join(titles))
    else:
        params.update(generator='search',gsrsearch=theme+' filetype:bitmap incategory:CC-Zero',
                      gsrnamespace=6,gsrlimit=40)
    url='https://commons.wikimedia.org/w/api.php?'+urlencode(params)
    pages=json.loads(get(url,1500000))['query'].get('pages',{})
    result=[]
    for page in list(pages.values())[:40]:
        title=page.get('title','')
        if not re.search(THEMES[theme],title,re.I) or re.search(
                r'soldier|portrait|people|persons?|woman|women|child|pupil|student|teacher|nude|poster|cover|painting|drawing|advert|MET DP',title,re.I):
            continue
        info=(page.get('imageinfo') or [{}])[0]
        meta=info.get('extmetadata',{})
        if (meta.get('LicenseShortName',{}).get('value')!='CC0'
                or not re.match(r'^https?://creativecommons\.org/publicdomain/zero/1\.0/',meta.get('LicenseUrl',{}).get('value',''))
                or info.get('width',0)<700 or info.get('height',0)<500 or info.get('mime')!='image/jpeg'):
            continue
        author=clean(meta.get('Artist',{}).get('value'))[:160]
        if not author or (not info.get('thumburl') and info.get('size',0)>2250000):
            continue
        result.append(dict(author=author,
                           sourceUrl=info.get('descriptionurl',''),url=info.get('thumburl') or info.get('url',''),
                           title=clean(title)[:160],license='CC0 1.0',illustrative=True,
                           licenseUrl='https://creativecommons.org/publicdomain/zero/1.0/'))
    return result


def pending_titles(cache,used):
    # Old imports can point to multi-megabyte originals. Ask for a bounded
    # thumbnail and fresh licence metadata by title, independently of search.
    known={p.get('sourceUrl') for p in cache.get('images',[])}
    titles=[]
    for pic in cache.get('candidates',[]):
        source=pic.get('sourceUrl','')
        if source in known or source in used or not valid(dict(pic,file='0'*64+'.jpg')):
            continue
        title=unquote(source.split('/wiki/',1)[1])
        if len(title)<=220 and '|' not in title and title not in titles:
            titles.append(title)
    return titles


def options(caches,used,at):
    # Prefer topics with unused candidates. Bound the total Commons queries,
    # and rotate past failed files instead of always downloading the first.
    pool=[(name,path,cache,pending_titles(cache,used)) for name,path,cache in caches]
    pool.sort(key=lambda x:(not x[3],x[2].get('tried',0)))
    calls=0
    for name,path,cache,titles in pool:
        if calls>=3:
            break
        if cache.get('retryAfter',0)>at or (not titles and cache.get('expires',0)>at):
            continue
        calls+=1
        cache['tried']=at
        start=cache.get('cursor',0)%max(1,len(titles))
        batch=(titles[start:]+titles[:start])[:8]
        try:
            picks=lookup(name,batch)
        except Exception:
            cache['retryAfter']=at+900000
            persist(path,json.dumps(cache).encode(),True)
            continue
        if not titles:
            cache.update(candidates=picks,expires=at+7*86400000)
        else:
            cache['cursor']=start+3
        cache['retryAfter']=at+900000
        persist(path,json.dumps(cache).encode(),True)
        for pic in picks:
            if (valid(dict(pic,file='0'*64+'.jpg')) and not identities(pic)&used and
                allowed(pic.get('url',''),{'upload.wikimedia.org','thumb.wikimedia.org'})):
                yield path,cache,pic


def photos(folder,data,used,at,network=True):
    if data.get('imageCredit') and re.fullmatch(r'[a-f0-9]{40}\.jpg',data.get('image','')) and data['image'] not in used:
        file=folder/'media'/data['image']
        if file.is_file() and not file.is_symlink():
            used.add(data['image'])
            yield dict(image=data['image'],imageCredit=data['imageCredit'],sourceUrl=data['sourceUrl'])
    sources=folder/'instagram'/'sources'
    sources.mkdir(mode=0o700,parents=True,exist_ok=True)
    title=plain(data['title'])
    theme='computer keyboard' if re.search('tecnolog|digital|informat|computador',title) else (
        'colored pencils' if re.search('escrita|alfabetiza|infantil',title) else 'books')
    caches=[]
    for name in dict.fromkeys([theme,*THEMES]):
        path=sources/(name.replace(' ','-')+'.json')
        require(not path.is_symlink())
        cache=json.loads(path.read_text('utf8')) if path.exists() else {}
        caches.append((name,path,cache))
        for pic in cache.get('images',[]):
            if not valid(pic) or identities(pic)&used:
                continue
            file=sources/pic['file']
            if file.is_file() and not file.is_symlink():
                used.update(identities(pic))
                yield pic
    if not network:
        return
    for index,(path,cache,pic) in enumerate(options(caches,used,at)):
        if index>=5:
            return
        try:
            raw=get(pic['url'],2250000,True)
        except Exception:
            continue
        name=hashlib.sha256(raw).hexdigest()+'.jpg'
        if not raw.startswith(b'\xff\xd8\xff') or not raw.endswith(b'\xff\xd9') or name in used:
            continue
        persist(sources/name,raw)
        pic=dict(pic,file=name)
        cache['images']=[v for v in cache.get('images',[]) if v['file']!=name]+[pic]
        persist(path,json.dumps(cache).encode(),True)
        used.update(identities(pic))
        yield pic


def choose(db,item,folder,day,at,network=True):
    data=json.loads(item['payload'])
    pics=photos(folder,data,exclusions(db,item,at),at,network)
    first=next(pics,None)
    if not first:
        return None
    data.update(instagramTemplate='photo-overlay',instagramImagePolicy=3)
    if first.get('file'):
        data.pop('image',None)
        data.pop('imageCredit',None)
        data['illustration']=first
    if data['type']=='Notícia' and not db.execute(
            "SELECT 1 FROM instagram_queue WHERE json_extract(payload,'$.instagramReelDay')=?",(day,)).fetchone():
        batch=[first,next(pics,None),next(pics,None)]
        if all(batch):
            data.update(instagramFormat='reel',instagramReelDay=day,reelImages=batch)
    return data


def cover(folder,data,asset):
    require(re.fullmatch(r'[a-f0-9]{64}\.(jpg|mp4)',asset))
    if data.get('image'):
        require(re.fullmatch(r'[a-f0-9]{40}\.jpg',data['image']) and data.get('imageCredit'))
        file=folder/'media'/data['image']
        credit='Foto: '+data['imageCredit']
    else:
        require(valid(data['illustration']))
        file=folder/'instagram'/'sources'/data['illustration']['file']
        credit='Imagem ilustrativa · Wikimedia Commons · CC0'
    require(not file.is_symlink() and 0<file.stat().st_size<=4000000)
    text=clean(data.get('summary') or data.get('excerpt') or data.get('body'))
    sentences=re.split(r'(?<=[.!?])\s+',text)
    subtitle=next((s for s in sentences if 15<len(s)<=240 and s[-1] in '.?!' and not s.endswith('...')),
                  'Confira os detalhes e a referência na fonte original.')
    meta=dict(credit=credit,source=data['sourceName'],title=data['title'],type=data['type'],
              subtitle=subtitle,date=data.get('sourceDate',''))
    with zipfile.ZipFile(sys.argv[0]) as package:
        script=package.read('ig_art.php').decode('utf8').split('<?php',1)[1]
    result=subprocess.run(['/usr/local/bin/php','-d','memory_limit=128M','-d','display_errors=0','-r',script],
                          input=json.dumps(meta,ensure_ascii=False).encode()+b'\n'+file.read_bytes(),
                          env={'PATH':'/usr/bin:/bin'},timeout=12,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    body=result.stdout
    if result.returncode or not body.startswith(b'\xff\xd8') or not body.endswith(b'\xff\xd9') or len(body)>1500000:
        raise ValueError('cover '+str(result.returncode))
    persist(folder/'instagram'/(asset[:-4]+'.jpg'),body)


def render(folder,record):
    key=folder.parent.parent/'renderer-private'/'issuer.key'
    restricted(key.parent)
    restricted(key)
    return dispatch('https://voz-professor-reels.onrender.com',key.read_bytes().hex(),record,
                    folder/'media',folder/'instagram'/'sources')
