"""Build a private, read-only search database from the owner's CNPJ education export.

Usage: python scripts/import-schools.py --csv escolas.csv --output data/schools.sqlite
Original files are never changed. No CNPJ, CPF or corporate ownership table is published.
"""
import argparse, csv, hashlib, json, re, sqlite3, unicodedata
from extrair_escolas import choose_name
from pathlib import Path
from datetime import datetime, timezone

UFS = set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split())

def normalize(value):
    return ''.join(c for c in unicodedata.normalize('NFD', str(value)) if not unicodedata.combining(c)).strip().lower()

def build(source, output, manifest=None):
    if output.exists():
        raise SystemExit('Escolha um novo arquivo de saída; a base existente não será sobrescrita.')
    with source.open(encoding='utf-8-sig', newline='') as stream:
        headers = set(csv.DictReader(stream).fieldnames or [])
    required = {'cnpj','nome_fantasia','razao_social','situacao_cadastral','natureza_juridica','nome_exibicao','origem_nome','versao_extrator','uf','municipio','cep','endereco','bairro','telefone','telefone2','email'}
    if not required.issubset(headers):
        raise SystemExit('CSV antigo ou incompleto: gere novamente com extrair_escolas.py 2.0.0 ou superior.')
    output.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(output)
    db.executescript('''
      PRAGMA journal_mode=DELETE;
      CREATE TABLE schools(id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL,
        phone2 TEXT NOT NULL, email TEXT NOT NULL, address TEXT NOT NULL,
        state TEXT NOT NULL, city TEXT NOT NULL, city_key TEXT NOT NULL);
      CREATE TABLE school_metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    ''')
    totals = dict(sourceRows=0, imported=0, outsideBrazil=0, duplicates=0, missingNames=0, inactiveExcluded=0, unsafeNamesExcluded=0)
    seen = set()
    with source.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream):
            totals['sourceRows'] += 1
            if row['situacao_cadastral'] != '02':
                totals['inactiveExcluded'] += 1
                continue
            uf = row['uf'].strip().upper()
            if uf not in UFS:
                totals['outsideBrazil'] += 1
                continue
            key = row['cnpj'].strip()
            if key in seen:
                totals['duplicates'] += 1
                continue
            seen.add(key)
            name, origin = choose_name(row['nome_fantasia'], row['razao_social'], row['natureza_juridica'])
            if not name or name != row['nome_exibicao'] or origin != row['origem_nome']:
                totals['unsafeNamesExcluded'] += 1
                continue
            city = row['municipio'].strip()
            postal = re.sub(r'\D', '', row['cep'])
            postal = postal[:5] + '-' + postal[5:] if len(postal) == 8 else ''
            address = ' · '.join(v for v in [row['endereco'].strip(), row['bairro'].strip(), city + ' / ' + uf, postal] if v)
            db.execute('INSERT INTO schools(name,phone,phone2,email,address,state,city,city_key) VALUES(?,?,?,?,?,?,?,?)',
              (name, row['telefone'].strip()[:40], row['telefone2'].strip()[:40], row['email'].strip().lower()[:254], address[:700], uf, city, normalize(city)))
            totals['imported'] += 1
    db.executescript('''
      CREATE INDEX schools_region ON schools(state,city_key,id);
      CREATE INDEX schools_state ON schools(state,id);
      CREATE TABLE school_cities AS SELECT state,city_key,min(city) AS city,count(*) AS total FROM schools GROUP BY state,city_key;
      CREATE UNIQUE INDEX school_city_lookup ON school_cities(state,city_key);
      CREATE TABLE school_states AS SELECT state,count(*) AS total FROM schools GROUP BY state;
      CREATE UNIQUE INDEX school_state_lookup ON school_states(state);
    ''')
    with source.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    report = {**totals, 'source': 'Receita Federal · exportação de estabelecimentos de educação fornecida pelo responsável',
      'importedAt': datetime.now(timezone.utc).isoformat(), 'sourceFile': source.name, 'sourceSha256': digest,
      'coverage': 'CNAEs principais de ensino selecionados; somente situação 02 (ativa na base de origem), revalidada na importação. Não equivale ao Censo Escolar nem comprova funcionamento atual.',
      'fields': ['name','phone','phone2','email','address'], 'namePolicy': 'Nome fantasia prioritário; razão social somente de empresas que não sejam empresário individual. Registros sem nome publicável excluídos.', 'extractorVersion': '2.0.0'}
    db.execute('INSERT INTO school_metadata VALUES(?,?)', ('dataset', json.dumps(report, ensure_ascii=False)))
    db.commit()
    assert db.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
    db.close()
    if manifest:
        manifest.write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False), flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--csv', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--manifest', type=Path)
    args = parser.parse_args()
    build(args.csv, args.output, args.manifest)
