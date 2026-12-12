"""Offline, resumable CNPJ address join with official IBGE CNEFE 2022 coordinates.

Never opens the live server database. Copies the local catalogue to a NEW output;
only exact municipality/street/house-number matches are accepted. Conflicting
coordinates (>50m), missing numbers and low quality coordinates are rejected.
Raw census files stay in the private work directory, never in the web release.
"""
import argparse, csv, io, json, math, re, shutil, sqlite3, unicodedata
import urllib.request, urllib.parse, zipfile
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor, as_completed

BASE = 'https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/'
STATES = '11_RO 12_AC 13_AM 14_RR 15_PA 16_AP 17_TO 21_MA 22_PI 23_CE 24_RN 25_PB 26_PE 27_AL 28_SE 29_BA 31_MG 32_ES 33_RJ 35_SP 41_PR 42_SC 43_RS 50_MS 51_MT 52_GO 53_DF'.split()

def norm(s):
    return re.sub(r'[^A-Z0-9]+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s.upper()) if not unicodedata.combining(c))).strip()

def street(s):
    # Only unambiguous abbreviations, not fuzzy/name similarity matches.
    words = norm(s).split()
    aliases = {'R':'RUA','AV':'AVENIDA','DR':'DOUTOR','DRA':'DOUTORA','PROF':'PROFESSOR','PROFA':'PROFESSORA','TV':'TRAVESSA','PCA':'PRACA'}
    return ' '.join(aliases.get(w,w) for w in words)

def address_key(address):
    part = address.split(' · ')[0]
    m = re.match(r'^(.*?),\s*(\d+)(?:\s+-\s+.*)?\s*$', part)
    if not m or int(m[2]) == 0: return None
    return street(m[1]), str(int(m[2]))

def close_points(points):
    if not points: return None
    a = min(points)
    if any(math.hypot((a[0]-b[0])*111320, (a[1]-b[1])*111320*math.cos(math.radians(a[0]))) > 50 for b in points): return None
    return a

def scan_zip(path, targets):
    matches = {}
    with zipfile.ZipFile(path) as archive:
        for info in archive.infolist():
            if not info.filename.lower().endswith('.csv'): continue
            with archive.open(info) as raw:
                reader = csv.reader(io.TextIOWrapper(raw, encoding='utf-8-sig'), delimiter=';')
                head = next(reader); ix = {k:head.index(k) for k in ['COD_MUNICIPIO','NOM_TIPO_SEGLOGR','NOM_TITULO_SEGLOGR','NOM_SEGLOGR','NUM_ENDERECO','LATITUDE','LONGITUDE','NV_GEO_COORD','DSC_MODIFICADOR']}
                for row in reader:
                    city = row[ix['COD_MUNICIPIO']]
                    if city not in targets or row[ix['NV_GEO_COORD']] not in ('1','2') or row[ix['DSC_MODIFICADOR']].strip(): continue
                    number = row[ix['NUM_ENDERECO']]
                    if not number.isdigit() or int(number) == 0: continue
                    # Filter by number first; avoids normalizing millions of irrelevant streets.
                    number = str(int(number))
                    if number not in targets[city]['numbers']: continue
                    name = street(' '.join(row[ix[k]] for k in ('NOM_TIPO_SEGLOGR','NOM_TITULO_SEGLOGR','NOM_SEGLOGR')))
                    key = (name,number)
                    ids = targets[city]['keys'].get(key)
                    if not ids: continue
                    try: point = (float(row[ix['LATITUDE']]),float(row[ix['LONGITUDE']]))
                    except ValueError: continue
                    if not (-34 <= point[0] <= 6 and -74 <= point[1] <= -28): continue
                    for ident in ids: matches.setdefault(ident,set()).add(point)
    return [(ident,*point) for ident,points in matches.items() if (point:=close_points(points))]

def fetch(url, path):
    if path.exists(): return
    request = urllib.request.Request(url, headers={'User-Agent':'VozDoProfessor/4.2 (offline CNEFE address join; vozdoprofessoroficial@gmail.com)'})
    partial = path.with_suffix('.part')
    with urllib.request.urlopen(request, timeout=90) as response, partial.open('wb') as out:
        shutil.copyfileobj(response,out,1024*1024)
    partial.replace(path)

def process_state(code, rows, work):
    index = work / (code+'.html')
    fetch(BASE+'Municipio/'+code+'/',index)
    links = re.findall(r'href="([^"?]+\.zip)"', index.read_text(encoding='latin-1'))
    cities = {norm(urllib.parse.unquote(x)[8:-4].replace('_',' ')): x[:7] for x in links}
    targets = {}
    for ident, city, address in rows:
        key = address_key(address); cid = cities.get(norm(city))
        if not key or not cid: continue
        target = targets.setdefault(cid, {'numbers':set(),'keys':{}})
        target['numbers'].add(key[1]); target['keys'].setdefault(key,[]).append(ident)
    archive = work / (code+'.zip')
    fetch(BASE+'UF/'+code+'.zip', archive)
    return scan_zip(archive, targets)

def main(args):
    if args.source.resolve() == args.output.resolve(): raise SystemExit('Use a separate output catalogue.')
    args.work.mkdir(parents=True,exist_ok=True)
    if not args.output.exists():
        shutil.copyfile(args.source,args.output)
        c=sqlite3.connect(args.output)
        c.executescript('ALTER TABLE schools ADD COLUMN latitude REAL; ALTER TABLE schools ADD COLUMN longitude REAL; CREATE TABLE geocode_progress(state TEXT PRIMARY KEY, matched INTEGER NOT NULL);')
        c.close()
    db=sqlite3.connect(args.output)
    original=sqlite3.connect(args.source.resolve().as_uri()+'?mode=ro',uri=True)
    if original.execute("SELECT value FROM school_metadata WHERE key='dataset'").fetchone() != db.execute("SELECT value FROM school_metadata WHERE key='dataset'").fetchone():
        raise SystemExit('Resume source differs from the original catalogue. Use a new output.')
    original.close()
    done={r[0] for r in db.execute('SELECT state FROM geocode_progress')}
    with ProcessPoolExecutor(max_workers=2) as pool:
        jobs={}
        for code in STATES:
            uf=code[-2:]
            if uf in done or (args.states and uf not in args.states.split(',')): continue
            rows=db.execute('SELECT id,city,address FROM schools WHERE state=?',(uf,)).fetchall()
            jobs[pool.submit(process_state,code,rows,args.work)]=uf
        for job in as_completed(jobs):
            uf=jobs[job]
            try: result=job.result()
            except Exception as error:
                print(json.dumps({'state':uf,'error':str(error)}),flush=True);continue
            db.executemany('UPDATE schools SET latitude=?,longitude=? WHERE id=?',[(a,b,i) for i,a,b in result])
            db.execute('INSERT INTO geocode_progress VALUES(?,?)',(uf,len(result)));db.commit()
            print(json.dumps({'state':uf,'located':len(result)}),flush=True)
    db.executescript('CREATE INDEX IF NOT EXISTS school_coordinates ON schools(latitude,longitude) WHERE latitude IS NOT NULL;')
    invalid=[(i,) for i,a in db.execute('SELECT id,address FROM schools WHERE latitude IS NOT NULL') if not address_key(a)]
    db.executemany('UPDATE schools SET latitude=NULL,longitude=NULL WHERE id=?',invalid)
    total=db.execute('SELECT count(*) FROM schools WHERE latitude IS NOT NULL').fetchone()[0]
    meta={'source':'IBGE · CNEFE 2022','url':BASE,'method':'Município, logradouro e número exatos; coordenadas divergentes descartadas. Posição do endereço no Censo 2022, sem comprovar funcionamento atual.','located':total}
    db.execute('INSERT OR REPLACE INTO school_metadata VALUES(?,?)',('geocoding',json.dumps(meta,ensure_ascii=False)));db.commit()
    print(json.dumps(meta,ensure_ascii=False),flush=True)
    finished={r[0] for r in db.execute('SELECT state FROM geocode_progress')}
    db.close()
    required=set(args.states.split(',')) if args.states else {c[-2:] for c in STATES}
    if required-finished: raise SystemExit('Incomplete states: '+','.join(sorted(required-finished)))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--source',type=Path,required=True);p.add_argument('--output',type=Path,required=True);p.add_argument('--work',type=Path,required=True);p.add_argument('--states');main(p.parse_args())
