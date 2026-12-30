import { readFile } from 'node:fs/promises';
import { readingHtml } from './modules/reading-html.js';
import express from 'express';
import { commentPublic, ownerId } from './modules/participation.js';
import helmet from 'helmet';
import compression from 'compression';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import { sessionMiddleware, csrf, limiter } from './security.js';
import { records, unpack } from './db.js';
import { filterRecords } from '../shared/filter.js';
import { featureForKind } from '../shared/features.js';
import { publicReleaseInfo } from './modules/releases.js';
import { schoolsRouter } from './modules/schools.js';
import { settings } from './modules/settings.js';
import { admin } from './modules/admin.js';
import { adminAuth } from './modules/admin-auth.js';
import { mediaDirectory } from './modules/news-media.js';
import { assistantRouter } from './modules/assistant.js';
import { agentRouter } from './modules/agent.js';
import { membersRouter, memberSession, requireMember, memberCsrf } from './modules/member-auth.js';
import { academicPublic, academicAdmin } from './modules/academic.js';
import { communityAdmin } from './modules/community.js';
import { impactSummary } from './modules/impact.js';
import { statistics, defaultPeriod, periodSchema } from './modules/statistics.js';
import { instagramDirectory } from './modules/instagram.js';
import { catalogPage } from './modules/catalog.js';
import { publicTags } from './modules/news-catalog.js';
import { viewsRouter, recordViews } from './modules/views.js';
import { trafficRouter } from './modules/traffic.js';
function foundation() {
  const app = express();
  app.disable('x-powered-by');
  // Compress public content only. Authenticated responses keep compression disabled.
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) =>
        !req.path.includes('/admin') &&
        !req.path.includes('/painel') &&
        compression.filter(req, res),
    }),
  );
  app.use((req, res, next) => {
    res.set(
      'Permissions-Policy',
      'camera=(), microphone=(self), geolocation=(self), payment=(), usb=()',
    );
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });
  const prefix = (process.env.BASE_PATH || '').replace(/\/$/, '');
  if (prefix)
    app.use((req, res, next) => {
      if (req.url === prefix) return res.redirect(308, prefix + '/');
      if (req.url.startsWith(prefix + '/')) req.url = req.url.slice(prefix.length);
      next();
    });
  app.use(
    helmet({
      referrerPolicy: { policy: 'no-referrer' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'"],
          imgSrc: [
            "'self'",
            'data:',
            'https://tile.openstreetmap.org',
            'https://www.google.com',
            'https://www.gstatic.com',
          ],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
        },
      },
      strictTransportSecurity: process.env.NODE_ENV === 'production',
    }),
  );
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  return app;
}
function errors(app) {
  app.use((error, req, res, next) => {
    if (error instanceof ZodError)
      return res
        .status(400)
        .json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    const status = error.status || 500;
    res.status(status).json({
      error:
        status >= 500
          ? 'Não foi possível concluir a operação.'
          : status === 404
            ? 'Recurso não encontrado.'
            : error.message,
    });
  });
  return app;
}
export function createApp(
  db,
  { staticDir = resolve('dist'), automation, gemini, schools, instagram, mail } = {},
) {
  const app = foundation();
  if (process.env.ADMIN_WEB_ENABLED === 'true') {
    if (
      process.env.ADMIN_HTTPS !== 'true' ||
      !/^https:\/\/[^/]+$/.test(process.env.ADMIN_ORIGIN || '') ||
      !db.prepare('SELECT 1 FROM admin_factors LIMIT 1').get()
    )
      throw new Error('Painel web exige HTTPS, ADMIN_ORIGIN e segundo fator provisionado.');
    const management = createAdminApp(db, { staticDir, automation, instagram });
    app.use((req, res, next) => {
      if (
        req.path === '/painel' ||
        req.path === '/painel/' ||
        req.path === '/api/admin' ||
        req.path.startsWith('/api/admin/')
      )
        return management(req, res, next);
      next();
    });
  }
  app.get('/api/sala/gestao', memberSession(db), (req, res) => {
    if (
      process.env.ADMIN_WEB_ENABLED !== 'true' ||
      !settings(db).features.members ||
      !req.member ||
      req.member.id !== ownerId(db)
    )
      return res.sendStatus(404);
    res.set({
      'Content-Security-Policy': res
        .get('Content-Security-Policy')
        .replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control': 'no-store',
    });
    res.sendFile(resolve(staticDir, 'admin.html'));
  });
  app.use('/api', memberSession(db));
  commentPublic(app, db);
  app.use('/api/academic', academicPublic(db));
  app.use('/api/member', membersRouter(db, mail));
  const memberAI = (req, res, next) => {
    if (!settings(db).features.members)
      return res.status(403).json({ error: 'Consultas aguardam a habilitação das contas.' });
    requireMember(req, res, next);
  };
  if (gemini) app.use('/api/assistant', memberAI, memberCsrf, assistantRouter(db, gemini));
  app.use('/api/agent',(req,res,next)=>{
    if(req.path==='/trial' && req.method==='POST' && !req.member && settings(db).features.members) return next();
    return memberAI(req,res,next);
  },memberCsrf,agentRouter(db,gemini));
  app.use('/api/traffic', trafficRouter(db));
  app.use('/api/views', viewsRouter(db));
  app.use('/api/schools', schoolsRouter(db, schools));
  // All write-capable routes above have their own authentication or aggregate validation.
  app.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method))
      return res.status(405).json({ error: 'Este site não recebe dados de visitantes.' });
    next();
  });
  const allowed = (r) =>
    r &&
    settings(db).features[
      r.kind === 'opportunity' && ['Concurso público', 'Processo simplificado'].includes(r.type)
        ? 'contests'
        : featureForKind(r.kind)
    ] &&
    (!r.demo || process.env.DEMO_MODE === 'true') &&
    r.kind !== 'school' &&
    !(
      r.kind === 'opportunity' && !['Concurso público', 'Processo simplificado', 'Seleção privada', 'Cadastro de reserva'].includes(r.type)
    ) &&
    !(r.kind === 'content' && r.type === 'Piso salarial');
  app.get('/api/versions', (req, res) =>
    settings(db).features.versions ? res.json(publicReleaseInfo()) : res.sendStatus(404),
  );
  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.get('/api/catalog/content', limiter(120), (req, res) =>
    res.json(
      settings(db).features.content
        ? catalogPage(db, req.query)
        : { items: [], total: 0, page: 1, pages: 0, pageSize: 24 },
    ),
  );
  app.get('/api/diagnostics', (req, res) => {
    if (!settings(db).features.versions) return res.sendStatus(404);
    const latest =
      db
        .prepare(
          'SELECT started_at,finished_at,status FROM ai_daily_runs ORDER BY started_at DESC LIMIT 1',
        )
        .get() || null;
    const ig = instagram?.status();
    res.json({
      status: 'operational',
      editorial: latest,
      schedule: '08:00 America/Sao_Paulo',
      instagram: ig ? { enabled: ig.enabled, mode: ig.mode, configured: ig.configured } : null,
    });
  });
  app.get('/instagram-media/:file', (req, res) => {
    if (
      !settings(db).features.content ||
      !/^[a-f0-9]{64}\.(?:jpg|mp4)$/.test(req.params.file) ||
      !db
        .prepare(
          "SELECT 1 FROM instagram_queue q JOIN records r ON r.id=q.record_id WHERE q.asset=? AND r.status='published' AND r.demo=0",
        )
        .get(req.params.file)
    )
      return res.sendStatus(404);
    res
      .set('Cache-Control', 'public, max-age=3600')
      .sendFile(resolve(instagramDirectory(), req.params.file));
  });
  app.get('/api/statistics', limiter(60), (req, res) => {
    if (!settings(db).features.statistics) return res.sendStatus(404);
    const period = Object.keys(req.query).length ? periodSchema.parse(req.query) : defaultPeriod();
    const { digest, ...report } = statistics(db, period);
    res.json({ ...report, impact: impactSummary(db, report, settings(db).features) });
  });
  app.get('/media/:file', (req, res) => {
    if (
      !settings(db).features.content ||
      !/^[a-f0-9]{40}\.jpg$/.test(req.params.file) ||
      !db
        .prepare(
          "SELECT 1 FROM records WHERE status='published' AND kind='content' AND demo=0 AND json_extract(data,'$.image')=?",
        )
        .get(req.params.file)
    )
      return res.sendStatus(404);
    res.set('Cache-Control', 'public, max-age=3600');
    res.sendFile(resolve(mediaDirectory(), req.params.file));
  });
  const publicConfig = () => ({
    ...settings(db),
    demo: process.env.DEMO_MODE === 'true',
    ai: { catalog: !!gemini?.status().enabled, interactive: !!gemini?.status().interactiveEnabled },
  });
  app.get('/api/config', (req, res) => res.json(publicConfig()));
  app.get('/api/records/:kind', (req, res) => {
    if (req.params.kind === 'school') return res.json([]);
    if (req.params.kind === 'contests')
      return res.json(
        settings(db).features.contests
          ? filterRecords(
              records(db, 'opportunity').filter(
                (r) =>
                  (!r.demo || process.env.DEMO_MODE === 'true') &&
                  ['Concurso público', 'Processo simplificado'].includes(r.type),
              ),
              {},
            )
          : [],
      );
    if (!['content', 'school', 'opportunity', 'survey', 'story'].includes(req.params.kind))
      return res.status(404).json({ error: 'Área não encontrada.' });
    // Same public dataset for everyone; preferences and coordinates are never needed here.
    const items = records(db, req.params.kind).filter(allowed);
    res.json(filterRecords(req.params.kind === 'content' ? items.map(publicTags) : items));
  });
  app.get('/api/record/:id', (req, res) => {
    const r = unpack(
      db.prepare("SELECT * FROM records WHERE id=? AND status='published'").get(req.params.id),
    );
    if (!allowed(r)) return res.status(404).json({ error: 'Publicação indisponível.' });
    res.json({
      ...filterRecords([publicTags(r)])[0],
      views: settings(db).features.statistics ? recordViews(db, r.id) : null,
    });
  });
  app.get('/api/history/:id', (req, res) => {
    const r = unpack(
      db.prepare("SELECT * FROM records WHERE id=? AND status='published'").get(req.params.id),
    );
    if (!allowed(r)) return res.status(404).json({ error: 'Publicação indisponível.' });
    res.json(
      db
        .prepare(
          "SELECT actor,created_at,data FROM revisions WHERE record_id=? AND action='published' ORDER BY id DESC LIMIT 20",
        )
        .all(r.id)
        .map((v) => ({
          reviewer: v.actor,
          date: v.created_at,
          title: JSON.parse(v.data).title,
          sourceUrl: JSON.parse(v.data).sourceUrl,
          summary: JSON.parse(v.data).summary || '',
        })),
    );
  });
  app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  app.use((req, res, next) => {
    if (req.path.startsWith('/guias/') && !settings(db).features.guide) return res.sendStatus(404);
    if (/^\/(admin(?:\.html)?|gestao)(\/|$)/.test(req.path)) return res.sendStatus(404);
    if (
      req.path.startsWith('/formularios/') &&
      !settings(db).features.voice &&
      !settings(db).features.survey
    )
      return res.sendStatus(404);
    next();
  });
  let readingTemplate;
  app.get(['/', '/leitura', '/leitura/:id'], async (req, res) => {
    const content = readingHtml(db, {
      id: req.params.id,
      page: req.query.page,
      base: process.env.BASE_PATH || '',
    });
    if (!content) return res.sendStatus(404);
    readingTemplate ||= await readFile(resolve(staticDir, 'index.html'), 'utf8');
    const html = readingTemplate.replace('</head>',()=>content.meta ? content.meta+'</head>' : '</head>').replace(
      /<main id="main"[^>]*>[\s\S]*?<\/main>/,
      () => '<main id="main" tabindex="-1"' +
        (content.id ? ' data-initial-record="' + content.id + '"' : '') +
        '>' +
        content.html +
        '</main>',
    );
    const bootstrap = JSON.stringify({
      config: publicConfig(),
      catalog: content.catalog,
    }).replaceAll('<', '\\u003c');
    res
      .set('Cache-Control', 'no-cache')
      .type('html')
      .send(
        html.replace(
          '</body>',
          '<script type="application/json" id="public-bootstrap">' + bootstrap + '</script></body>',
        ),
      );
  });
  // Only the isolated mascot may be framed by the same origin.
  app.get('/mascote.html', (req, res) => {
    res.set({
      'Cache-Control': 'no-cache',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy':
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
    });
    res.sendFile(resolve(staticDir, 'mascote.html'));
  });
  // Only deliberately published assets can be served, even if a private file is
  // accidentally copied into the build directory. Do not turn file probes into SPA pages.
  app.use((req, res, next) => {
    const safe =
      /^\/assets\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|mjs|css|woff2?|traineddata\.gz)$/.test(
        req.path,
      ) ||
      [
        '/logo.png',
        '/instagram-red.png',
        '/theme-init.js',
        '/instagram-profile.jpg',
        '/instagram-profile.svg',
        '/data/municipios.json',
        '/data/LICENSE-municipios.txt',

        '/guias/guia-voz-do-professor.pdf',
      ].includes(req.path);
    if (safe && /^\/assets\/worker\.min[-\w]*\.js$/.test(req.path))
      res.set(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
      );
    if (safe)
      return express.static(staticDir, {
        index: false,
        dotfiles: 'deny',
        fallthrough: false,
        maxAge: req.path.startsWith('/assets/') ? '1y' : 0,
        immutable: req.path.startsWith('/assets/'),
      })(req, res, next);
    if (req.path !== '/') {
      if (!req.accepts('html') || req.path.includes('.')) return res.sendStatus(404);
      return res.status(404).sendFile(resolve(staticDir, '404.html'));
    }
    res.set('Cache-Control', 'no-cache').sendFile(resolve(staticDir, 'index.html'));
  });
  return errors(app);
}
export function createAdminApp(db, { staticDir = resolve('dist'), automation, instagram } = {}) {
  const app = foundation();
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    });
    next();
  });
  app.use('/api/admin', limiter(120));
  app.use('/api/admin', (req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = process.env.ADMIN_ORIGIN || 'http://127.0.0.1:3002';
      if (
        (req.headers.origin && req.headers.origin !== origin) ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return res.status(403).json({ error: 'Origem não autorizada.' });
      if (!req.is('application/json')) return res.sendStatus(415);
    }
    next();
  });
  app.put('/api/admin/profile', express.json({limit:'450kb',inflate:false}));
  app.use(express.json({ limit: '100kb' }), sessionMiddleware(db), csrf);
  app.use('/api/admin/auth', adminAuth(db));
  app.use('/api/admin/academic', academicAdmin(db));
  app.use('/api/admin/community', communityAdmin(db));
  app.use('/api/admin', admin(db, { automation, instagram }));
  app.use('/api', (req, res) => res.sendStatus(404));
  app.use(
    '/assets',
    (req, res, next) => {
      if (!/^\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|mjs|css|woff2?|traineddata\.gz)$/.test(req.path))
        return res.sendStatus(404);
      next();
    },
    express.static(resolve(staticDir, 'assets'), { dotfiles: 'deny' }),
  );
  app.get('/logo.png', (req, res) => res.sendFile(resolve(staticDir, 'logo.png')));
  app.get('/instagram-profile.jpg', (req, res) =>
    res.sendFile(resolve(staticDir, 'instagram-profile.jpg')),
  );
  app.get('/theme-init.js', (req, res) => res.sendFile(resolve(staticDir, 'theme-init.js')));
  app.get('/', (req, res) => res.sendFile(resolve(staticDir, 'admin.html')));
  app.get(['/painel', '/painel/'], (req, res) => res.sendFile(resolve(staticDir, 'admin.html')));
  return errors(app);
}
