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
  return {
    close: () => catalog.close(),
    metadata: () => ({
      total: dataset.imported,
      importedAt: dataset.importedAt,
      missingNames: dataset.missingNames,
      source: dataset.source,
      coverage: dataset.coverage,
      states,
    }),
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
          `SELECT name,phone,phone2,email,address FROM schools ${where} ORDER BY id LIMIT ? OFFSET ?`,
        )
        .all(...args, PAGE_SIZE, (page - 1) * PAGE_SIZE);
      return {
        total,
        page,
        pages,
        pageSize: PAGE_SIZE,
        items: rows.map(({ name, phone, phone2, email, address }) => ({
          name: name || 'Nome não informado na base',
          phones: [...new Set([phone, phone2].filter(Boolean))],
          email,
          address,
        })),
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
        return res
          .status(429)
          .json({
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
        res
          .status(502)
          .json({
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
