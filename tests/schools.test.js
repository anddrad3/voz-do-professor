import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db.js';
import { setFeatures } from '../server/modules/settings.js';
import { openSchoolCatalog } from '../server/modules/schools.js';

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'voz-schools-'));
  const path = join(directory, 'schools.sqlite');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE schools(id INTEGER PRIMARY KEY,name TEXT,phone TEXT,phone2 TEXT,email TEXT,address TEXT,state TEXT,city TEXT,city_key TEXT);
    CREATE INDEX region ON schools(state,city_key,id);
    CREATE TABLE school_metadata(key TEXT PRIMARY KEY,value TEXT);`);
  const insert = db.prepare('INSERT INTO schools VALUES(?,?,?,?,?,?,?,?,?)');
  for (let i = 1; i <= 30; i++)
    insert.run(
      i,
      `Escola ${i}`,
      '(16) 12345678',
      '',
      `escola${i}@example.org`,
      `Rua ${i}`,
      i <= 26 ? 'SP' : 'MG',
      i <= 26 ? 'São Paulo' : 'Frutal',
      i <= 26 ? 'sao paulo' : 'frutal',
    );
  db.exec(`CREATE TABLE school_cities AS SELECT state,city_key,min(city) city,count(*) total FROM schools GROUP BY state,city_key;
    CREATE TABLE school_states AS SELECT state,count(*) total FROM schools GROUP BY state;`);
  db.prepare('INSERT INTO school_metadata VALUES(?,?)').run(
    'dataset',
    JSON.stringify({
      imported: 30,
      missingNames: 0,
      importedAt: '2026-11-04T12:00:00Z',
      source: 'Fixture',
      coverage: 'Fixture',
    }),
  );
  db.close();
  return { directory, path };
}

test('Radar pagina toda a seleção sem repetir registros e normaliza acentos', () => {
  const { directory, path } = fixture();
  const catalog = openSchoolCatalog(path);
  try {
    const first = catalog.search({ scope: 'city', state: 'SP', city: 'são PAULO', page: '1' });
    const second = catalog.search({ scope: 'city', state: 'SP', city: 'Sao Paulo', page: '2' });
    assert.equal(first.total, 26);
    assert.equal(first.items.length, 24);
    assert.equal(second.items.length, 2);
    assert.equal(new Set([...first.items, ...second.items].map((x) => x.name)).size, 26);
    assert.equal(catalog.search({ scope: 'state', state: 'MG' }).total, 4);
    assert.equal(catalog.search({ scope: 'country', page: 100 }).page, 2);
    assert.equal(catalog.search({ scope: 'country' }).total, 30);
    assert.deepEqual(Object.keys(first.items[0]).sort(), ['address', 'email', 'name', 'phones']);
    assert.equal(catalog.search({ scope: 'city', state: 'SP', city: "' OR 1=1 --" }).total, 0);
    assert.throws(() => catalog.search({ scope: 'city' }));
    assert.throws(() => catalog.search({ scope: 'country', page: -1 }));
    assert.throws(() => catalog.search({ scope: 'country', limit: 99999 }));
  } finally {
    catalog.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Radar respeita ferramenta desligada e valida CEP sem encaminhar dados adicionais', async () => {
  const { directory, path } = fixture();
  const db = openDatabase(':memory:');
  let calls = 0;
  const server = createApp(db, {
    schools: {
      path,
      fetchImpl: async (url) => {
        calls++;
        assert.equal(url, 'https://viacep.com.br/ws/14400000/json/');
        return new Response(
          JSON.stringify({
            uf: 'SP',
            localidade: 'Franca',
            logradouro: 'Não retornar',
            complemento: 'Não retornar',
          }),
        );
      },
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/schools`;
  try {
    assert.equal((await fetch(base + '?scope=city')).status, 400);
    assert.equal((await fetch(base + '/cep/INVALIDO')).status, 400);
    assert.equal(calls, 0);
    assert.deepEqual(await (await fetch(base + '/cep/14400000')).json(), {
      state: 'SP',
      city: 'Franca',
    });
    await fetch(base + '/cep/14400000');
    assert.equal(calls, 1);
    assert.equal((await (await fetch(base + '/cities?state=SP')).json())[0].total, 26);
    assert.equal((await (await fetch(base + '/metadata')).json()).total, 30);
    setFeatures(db, { school: false });
    for (const route of ['', '/metadata', '/cities?state=SP', '/cep/14400000'])
      assert.equal((await fetch(base + route)).status, 404);
    assert.equal(calls, 1);
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
    // The process holds the catalogue read-only; Windows allows deleting it after test exit.
  }
});
