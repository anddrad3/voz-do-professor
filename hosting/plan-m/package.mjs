// Build an isolated private runtime. No database, secrets or local configuration.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { z } from 'zod';
import { education, guidance } from '../../shared/agent-policy.js';
import { agentAreas, conversationPrompt } from '../../server/modules/agent-context.js';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { defaultFeatures } from '../../shared/features.js';
import { AI_TOPICS, BRAZIL_STATES } from '../../shared/assistant.js';
import { VIEW_PAGES } from '../../shared/views.js';
import { TRAFFIC_SOURCES } from '../../shared/traffic.js';
import { TERMS_VERSION } from '../../shared/terms.js';
import { IDLE_MINUTES, DEFAULT_IDLE_MINUTES } from '../../shared/admin-session.js';
import * as news from '../../server/modules/news-topics.js';
import { publicReleaseInfo, adminReleaseInfo } from '../../server/modules/releases.js';
import { STORY_CATEGORIES } from '../../shared/story-categories.js';
import { recordSchemas } from '../../server/domain.js';
import { openDatabase } from '../../server/db.js';
import { DAILY_SOURCES } from '../../server/modules/daily-ai.js';
import { LEGAL_BASES } from '../../server/modules/legislation.js';
import { REGION_CITIES } from '../../server/modules/regional-news.js';
const root = fileURLToPath(new URL('../../', import.meta.url));
const db = openDatabase(':memory:');
const schema = db
  .prepare(
    "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
  )
  .all()
  .map((x) => x.sql + ';')
  .join('\n');
db.close();
const rules = {
  daily: { sources: DAILY_SOURCES, bases: LEGAL_BASES, cities: REGION_CITIES },
  features: defaultFeatures(),
  pages: VIEW_PAGES,
  sources: TRAFFIC_SOURCES,
  terms: TERMS_VERSION,
  idle: IDLE_MINUTES,
  defaultIdle: DEFAULT_IDLE_MINUTES,
  news,
  states: BRAZIL_STATES,
  topics: AI_TOPICS,
  versions: publicReleaseInfo(),
  adminVersions: adminReleaseInfo(),
  categories: STORY_CATEGORIES,
  agent: {
    areas: agentAreas,
    education: education.source,
    prompt: conversationPrompt({}, [], new Date('2001-01-01')).split('DADOS_JSON=')[0],
    replies: [
      'Quem é você?',
      'Como enviar um relato?',
      'Como salvar uma notícia?',
      'Como recuperar a senha?',
      'Obrigado',
      '1+1',
    ].map((message) => guidance({ message })),
  },
  schemas: Object.fromEntries(
    Object.entries(recordSchemas).map(([kind, schema]) => [kind, z.toJSONSchema(schema)]),
  ),
  storyDefaults: recordSchemas.story.omit({ title: true, consent: true }).parse({}),
};
mkdirSync(root + 'tmp/hostgator', { recursive: true });
const fixtures = await Promise.all(
  ['#af2326', '#082031', '#136d67'].map(async (background) =>
    (
      await sharp({ create: { width: 720, height: 1280, channels: 3, background } })
        .jpeg()
        .toBuffer()
    ).toString('base64'),
  ),
);
// The shared host uses the public notice boards in place of the retired regional feeds.
rules.daily.sources = rules.daily.sources.map((source) => {
  if (source.id === 'de-franca')
    return {
      ...source,
      name: 'Unidade Regional de Ensino de Franca · Editais',
      host: 'www.educacao.sp.gov.br',
      terms: 'https://www.educacao.sp.gov.br/urefranca/',
      url: 'https://www.educacao.sp.gov.br/urefranca/editais%20ure/editais',
      board: 'franca',
    };
  if (source.id === 'ifsp')
    return {
      ...source,
      host: 'concursopublico.ifsp.edu.br',
      terms: 'https://concursopublico.ifsp.edu.br/',
      url: 'https://concursopublico.ifsp.edu.br/',
      board: 'ifsp',
    };
  return source;
});
writeFileSync(root + 'tmp/hostgator/contracts.json', JSON.stringify({ rules, schema, fixtures }));
const pack = spawnSync(
  'python',
  [
    '-c',
    `
import json, zipfile, pathlib
src=pathlib.Path('hosting/plan-m')
tmp=pathlib.Path('tmp/hostgator')
with zipfile.ZipFile(tmp/'portal-check.zip','w',zipfile.ZIP_DEFLATED) as out:
    for item in ('runtime.py','accounts.py','onboarding.py','onboarding_test.py','catalog.py','verify.py','rehearse.py','web.py','webtest.py','mailer.py','classroom.py','reels.py','probe.py','reports.py','radar.py','__main__.py'):
        out.write(src/item, item)
    out.write(tmp/'contracts.json','contracts.json')
    out.write(src/'render_probe.py','render_probe.py')
    out.write(src/'community.py','community.py')
    out.write(src/'moderation.py','moderation.py')
    out.write(src/'recovery.py','recovery.py')
    out.write(src/'recovery_test.py','recovery_test.py')
    out.write(src/'management.py','management.py')
    out.write(src/'editorial.py','editorial.py')
    out.write(src/'gemini.py','gemini.py')
    out.write(src/'credentials.py','credentials.py')
    out.write(src/'providers.py','providers.py')
    out.write(src/'social_sync.py','social_sync.py')
    for item in ('feeds.py','daily.py','daily_test.py','ig_queue.py','ig_send.py','ig_test.py','ig_worker.py','ig_art.py','ig_art.php'):
        out.write(src/item,item)
    out.write(src/'assets.py','assets.py')
    out.write(src/'combined.py','combined.py')
    out.write(src/'staging.py','staging.py')
    out.write(src/'credentials_test.py','credentials_test.py')
    out.write(src/'conversation.py','conversation.py')
    out.write(src/'agent_test.py','agent_test.py')
    out.write('public/data/municipios.json','municipios.json')
    out.write(src/'delivery.py','delivery.py')
    out.write(src/'avatar.py','avatar.py')
    out.write(src/'snapshot.py','snapshot.py')
    out.write(src/'snapshot_test.py','snapshot_test.py')
    out.write(src/'site_probe.py','site_probe.py')
    out.write(src/'transition.py','transition.py')
    out.write(src/'switch.py','switch.py')
    out.write(src/'switch_test.py','switch_test.py')
    out.write(src/'timer.py','timer.py')
    out.write(src/'boards.py','boards.py')
    out.write(src/'transition.htaccess','transition.htaccess')
    out.write(src/'routes.htaccess','routes.htaccess')
    if 'site' in __import__('sys').argv:
        __import__('sys').path.insert(0,str(src.resolve()))
        from site_probe import pack_site
        pack_site(tmp/'root-portal',out)
`,
    ...(process.argv.includes('--site') ? ['site'] : []),
  ],
  { cwd: root, stdio: 'inherit' },
);
if (pack.status !== 0) process.exit(1);
