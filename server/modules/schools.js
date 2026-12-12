import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { z } from 'zod';
import { normalize } from '../../shared/filter.js';
import { limiter } from '../security.js';
import { settings } from './settings.js';

export const SCHOOL_STATES =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const querySchema = z
  .object({
    scope: z.enum(['city', 'state', 'country']).default('country'),
    state: z.enum(SCHOOL_STATES).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    page: z.coerce.number().int().min(1).max(100000).default(1),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.scope !== 'country' && !value.state)
      ctx.addIssue({ code: 'custom', message: 'Selecione o estado.' });
    if (value.scope === 'city' && !value.city)
      ctx.addIssue({ code: 'custom', message: 'Informe a cidade.' });
  });
const PAGE_SIZE = 24;

export function openSchoolCatalog(path) {
  const catalog = new DatabaseSync(path, { readOnly: true });
  catalog.exec('PRAGMA query_only=ON; PRAGMA cache_size=-4096; PRAGMA mmap_size=0');
  const dataset = JSON.parse(
    catalog.prepare("SELECT value FROM school_metadata WHERE key='dataset'").get().value,
  );
  const states = catalog.prepare('SELECT state,total FROM school_states ORDER BY state').all();
  const hasCoordinates = catalog
    .prepare('PRAGMA table_info(schools)')
    .all()
    .some((r) => r.name === 'latitude');
  const coordinates = hasCoordinates ? 'latitude,longitude' : 'NULL AS latitude,NULL AS longitude';
  const geo = JSON.parse(
    catalog.prepare("SELECT value FROM school_metadata WHERE key='geocoding'").get()?.value ||
      'null',
  );
  const serialize = ({ id, name, phone, phone2, email, address, latitude, longitude }) => ({
    id,
    name: name || 'Nome não informado na base',
    phones: [...new Set([phone, phone2].filter(Boolean))],
    email,
    address,
    location:
      Number.isFinite(latitude) && Number.isFinite(longitude)
        ? { lat: latitude, lng: longitude, source: 'IBGE · CNEFE 2022' }
        : null,
  });
  return {
    close: () => catalog.close(),
    metadata: () => ({
      total: dataset.imported,
      importedAt: dataset.importedAt,
      missingNames: dataset.missingNames,
      source: dataset.source,
      coverage: dataset.coverage,
      states,
      geocoding: geo,
    }),
    school(id) {
      const row = catalog
        .prepare(`SELECT id,name,phone,phone2,email,address,${coordinates} FROM schools WHERE id=?`)
        .get(id);
      return row ? serialize(row) : null;
    },
    map(input) {
      const query = z
        .object({
          scope: z.enum(['city', 'state', 'country']).default('country'),
          state: z.enum(SCHOOL_STATES).optional(),
          city: z.string().trim().min(1).max(100).optional(),
          south: z.coerce.number().min(-90).max(90),
          north: z.coerce.number().min(-90).max(90),
          west: z.coerce.number().min(-180).max(180),
          east: z.coerce.number().min(-180).max(180),
        })
        .strict()
        .parse(input);
      querySchema.parse({ scope: query.scope, state: query.state, city: query.city });
      if (query.south > query.north || query.west > query.east)
        throw Object.assign(new Error('Área do mapa inválida.'), { status: 400 });
      const where = [],
        args = [];
      if (query.scope !== 'country') {
        where.push('state=?');
        args.push(query.state);
      }
      if (query.scope === 'city') {
        where.push('city_key=?');
        args.push(normalize(query.city));
      }
      const region = where.length ? where.join(' AND ') : '1=1';
      const total = catalog
        .prepare(`SELECT count(*) AS total FROM schools WHERE ${region}`)
        .get(...args).total;
      if (!hasCoordinates) return { total, located: 0, visible: 0, limited: false, items: [] };
      const located = catalog
        .prepare(`SELECT count(*) AS total FROM schools WHERE ${region} AND latitude IS NOT NULL`)
        .get(...args).total;
      const selection = `${region} AND latitude BETWEEN ? AND ? AND longitude BETWEEN ? AND ?`;
      const bounds = [...args, query.south, query.north, query.west, query.east];
      const visible = catalog
        .prepare(`SELECT count(*) AS total FROM schools WHERE ${selection}`)
        .get(...bounds).total;
      const items = catalog
        .prepare(
          `SELECT id,latitude AS lat,longitude AS lng FROM schools WHERE ${selection} ORDER BY id LIMIT 4000`,
        )
        .all(...bounds);
      return { total, located, visible, limited: visible > items.length, items };
    },
    cities: (state) =>
      catalog
        .prepare('SELECT city,total FROM school_cities WHERE state=? ORDER BY city_key')
        .all(state),
    search(input) {
      const query = querySchema.parse(input);
      let where = '',
        args = [],
        total = dataset.imported;
      if (query.scope === 'state') {
        where = 'WHERE state=?';
        args = [query.state];
        total =
          catalog.prepare('SELECT total FROM school_states WHERE state=?').get(query.state)
            ?.total || 0;
      } else if (query.scope === 'city') {
        where = 'WHERE state=? AND city_key=?';
        args = [query.state, normalize(query.city)];
        total =
          catalog
            .prepare('SELECT total FROM school_cities WHERE state=? AND city_key=?')
            .get(...args)?.total || 0;
      }
      const pages = Math.ceil(total / PAGE_SIZE);
      const page = Math.min(query.page, Math.max(1, pages));
      const rows = catalog
        .prepare(
          `SELECT id,name,phone,phone2,email,address,${coordinates} FROM schools ${where} ORDER BY id LIMIT ? OFFSET ?`,
        )
        .all(...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);
      return {
        total,
        page,
        pages,
        pageSize: PAGE_SIZE,
        items: rows.map(serialize),
      };
    },
  };
}

export function schoolsRouter(
  db,
  {
    path = process.env.SCHOOLS_DATABASE_PATH || resolve('data/schools.sqlite'),
    fetchImpl = fetch,
  } = {},
) {
  const router = express.Router();
  let catalog;
  const getCatalog = () => {
    if (!catalog) {
      try {
        catalog = openSchoolCatalog(path);
      } catch {
        throw Object.assign(new Error('A base de escolas está temporariamente indisponível.'), {
          status: 503,
        });
      }
    }
    return catalog;
  };
  router.use((req, res, next) => (settings(db).features.school ? next() : res.sendStatus(404)));
  router.use(limiter(120));
  router.get('/metadata', (req, res) => res.json(getCatalog().metadata()));
  router.get('/map', (req, res) => res.json(getCatalog().map(req.query)));
  router.get('/item/:id', (req, res) => {
    const id = z.coerce.number().int().positive().max(100000000).parse(req.params.id);
    const item = getCatalog().school(id);
    if (!item) return res.status(404).json({ error: 'Estabelecimento não encontrado.' });
    res.json(item);
  });
  router.get('/cities', (req, res) => {
    const { state } = z
      .object({ state: z.enum(SCHOOL_STATES) })
      .strict()
      .parse(req.query);
    res.json(getCatalog().cities(state));
  });
  const postalCache = new Map();
  let activeLookups = 0;
  router.get('/cep/:cep', limiter(15), async (req, res, next) => {
    try {
      if (!/^\d{8}$/.test(req.params.cep))
        return res.status(400).json({ error: 'Informe um CEP com oito dígitos.' });
      const cached = postalCache.get(req.params.cep);
      if (cached) return res.json(cached);
      if (activeLookups >= 4)
        return res.status(429).json({
          error: 'Consulta de CEP ocupada. Escolha a cidade manualmente ou tente em instantes.',
        });
      activeLookups++;
      try {
        const response = await fetchImpl(`https://viacep.com.br/ws/${req.params.cep}/json/`, {
          signal: AbortSignal.timeout(8000),
          redirect: 'error',
        });
        if (!response.ok) throw new Error();
        const text = await response.text();
        if (text.length > 8192) throw new Error();
        const value = JSON.parse(text);
        if (value.erro)
          return res
            .status(404)
            .json({ error: 'CEP não encontrado. Informe a cidade e o estado.' });
        const region = z
          .object({ uf: z.enum(SCHOOL_STATES), localidade: z.string().min(1).max(100) })
          .parse(value);
        const result = { state: region.uf, city: region.localidade };
        if (postalCache.size >= 500) postalCache.delete(postalCache.keys().next().value);
        postalCache.set(req.params.cep, result);
        res.json(result);
      } catch {
        res.status(502).json({
          error:
            'O serviço de CEP não respondeu. Você pode selecionar cidade e estado normalmente.',
        });
      } finally {
        activeLookups--;
      }
    } catch (error) {
      next(error);
    }
  });
  router.get('/', (req, res) => res.json(getCatalog().search(req.query)));
  return router;
}
