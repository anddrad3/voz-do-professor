import { prepareReel, reelStorageAvailable } from './instagram-reel-policy.js';
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMeta } from './instagram-meta.js';
import { createProfileSync } from './instagram-profile.js';
import { createFreeImageSource } from './instagram-free-images.js';
import {
  IMAGE_POLICY,
  recentImageKeys,
  refreshUnsentImagePolicy,
  imageKeys,
} from './instagram-image-policy.js';
import { createInstagramCredentials } from './instagram-credentials.js';
import {
  instagramSettings,
  enqueueNew,
  validatePost,
  postCaption,
  assetName,
  event,
} from './instagram-store.js';
import { settings } from './settings.js';
import { collectInstagramMetrics, instagramMetrics } from './instagram-metrics.js';
export const instagramDirectory = () =>
  resolve(process.env.INSTAGRAM_MEDIA_PATH || 'data/instagram');
export function brasiliaTime(at) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
async function generate(record, path) {
  if (record.instagramFormat === 'reel') {
    // The coordinator is lightweight; only Sharp frames and FFmpeg need child
    // processes, sequentially. Avoid a third Node process in the Free plan.
    const { renderReel } = await import('./instagram-reel.js');
    return renderReel(record, path);
  }
  await new Promise((resolvePromise, reject) => {
    const child = spawn(
      process.execPath,
      [
        '--max-old-space-size=48',
        fileURLToPath(new URL('../../scripts/instagram-image-worker.mjs', import.meta.url)),
        path,
      ],
      {
        windowsHide: true,
        stdio: ['pipe', 'ignore', 'pipe'],
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          TMP: process.env.TMP,
          TEMP: process.env.TEMP,
          HOME: process.env.HOME,
          LANG: 'C.UTF-8',
          VIPS_CONCURRENCY: '1',
          MEDIA_PATH: process.env.MEDIA_PATH,
          INSTAGRAM_FFMPEG_PATH: process.env.INSTAGRAM_FFMPEG_PATH,
          INSTAGRAM_REEL_AUDIO: process.env.INSTAGRAM_REEL_AUDIO,
          INSTAGRAM_MEDIA_PATH: process.env.INSTAGRAM_MEDIA_PATH,
        },
      },
    );
    const timeout = setTimeout(
      () => {
        child.kill();
        reject(new Error('Tempo de geração de imagem excedido.'));
      },
      record.instagramFormat === 'reel' ? 150000 : 30000,
    );
    child.stderr.resume();
    child.on('error', () => {
      clearTimeout(timeout);
      reject(new Error('Não foi possível iniciar o renderizador.'));
    });
    child.on('exit', (code) => {
      clearTimeout(timeout);
      code === 0 ? resolvePromise() : reject(new Error('Falha na geração de imagem.'));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(JSON.stringify(record));
  });
}
export function createInstagram(
  db,
  {
    meta = createMeta({
      credentials: process.env.INSTAGRAM_CREDENTIALS_PATH
        ? createInstagramCredentials()
        : undefined,
    }),
    clock = () => Date.now(),
    renderImage = generate,
    freeImage = createFreeImageSource(),
  } = {},
) {
  let busy = false,
    timer;
  const profile = createProfileSync(db, meta, clock);
  const stillEligible = (id) =>
    instagramSettings(db).enabled &&
    settings(db).features.content &&
    db.prepare("SELECT 1 FROM records WHERE id=? AND status='published' AND demo=0").get(id);
  // A process can die after the POST reaches Meta. Never repeat these POSTs blindly.
  db.prepare(
    "UPDATE instagram_queue SET status='uncertain',error='Reinicialização durante envio; aguardando conciliação.' WHERE status='publishing'",
  ).run();
  db.prepare("UPDATE instagram_queue SET status='identified' WHERE status='preparing'").run();
  const change = (id, status, extra = {}) => {
    const row = db.prepare('SELECT * FROM instagram_queue WHERE id=?').get(id);
    if (!row) return;
    const next = { ...row, ...extra, status, updated_at: new Date(clock()).toISOString() };
    db.prepare(
      'UPDATE instagram_queue SET status=?,updated_at=?,error=?,asset=?,caption=?,container_id=?,media_id=?,permalink=?,attempts=?,next_at=? WHERE id=?',
    ).run(
      status,
      next.updated_at,
      next.error || null,
      next.asset || null,
      next.caption || null,
      next.container_id || null,
      next.media_id || null,
      next.permalink || null,
      next.attempts,
      next.next_at,
      id,
    );
    event(db, id, status, next.error || '');
  };
  async function verifyAccount() {
    const account = await meta.account();
    if (
      account.username !== 'voz.professor' ||
      !['BUSINESS', 'MEDIA_CREATOR', 'CREATOR', 'PROFESSIONAL'].includes(account.account_type)
    )
      throw new Error('Conecte somente a conta profissional @voz.professor.');
    return { username: account.username, type: account.account_type };
  }
  async function reconcile(item) {
    if (!item.container_id) return; // Ambiguous container creation requires review; it never auto-publishes.
    const state = await meta.status(item.container_id);
    if (state.status_code !== 'PUBLISHED') return;
    const recent = await meta.recent();
    const match = (recent.data || []).filter(
      (r) => r.caption === item.caption && Date.parse(r.timestamp) >= Date.parse(item.created_at),
    );
    if (match.length === 1)
      change(item.id, 'published', {
        media_id: match[0].id,
        permalink: match[0].permalink,
        error: null,
      });
    else
      change(item.id, 'confirmed-unresolved', {
        error:
          'Meta confirma container publicado; identificação do post precisa de conferência. Nenhum reenvio será feito.',
      });
  }
  async function tick() {
    if (busy) return;
    const config = instagramSettings(db),
      at = clock(),
      time = brasiliaTime(at);
    busy = true;
    try {
      // Keep an authorized connection healthy even while publishing is paused.
      await meta.refreshCredentials?.();
      // Independent read-only refresh: never blocks or retries a publication.
      void profile.refresh();
      if (!config.enabled || !settings(db).features.content) return;
      enqueueNew(db);
      refreshUnsentImagePolicy(db);
      const testId = db
        .prepare("SELECT value FROM metadata WHERE key='instagram-reel-test'")
        .get()?.value;
      const testItem =
        testId &&
        db
          .prepare(
            "SELECT id FROM instagram_queue WHERE id=? AND status IN ('identified','scheduled','failed') AND attempts<5",
          )
          .get(testId);
      const inWindow = !!testItem || (time.hour >= config.startHour && time.hour < config.endHour);
      const editorial = db.prepare('SELECT status FROM ai_daily_runs WHERE day=?').get(time.day);
      if (
        inWindow &&
        !testItem &&
        process.env.AUTO_SYNC !== 'false' &&
        (!editorial || editorial.status === 'running')
      )
        return;
      if (config.mode === 'api' && !meta.configured) return;
      if (inWindow && config.mode === 'api' && time.hour >= 19)
        await collectInstagramMetrics(db, meta, time.day);
      const uncertain = db
        .prepare(
          "SELECT * FROM instagram_queue WHERE status='uncertain' AND container_id IS NOT NULL AND next_at<=? ORDER BY created_at LIMIT 1",
        )
        .get(at);
      if (inWindow && uncertain && config.mode === 'api') {
        await reconcile(uncertain);
        db.prepare('UPDATE instagram_queue SET next_at=? WHERE id=?').run(
          at + 3600000,
          uncertain.id,
        );
        return;
      }
      const item = testItem
        ? db.prepare('SELECT * FROM instagram_queue WHERE id=? AND next_at<=?').get(testItem.id, at)
        : db
            .prepare(
              "SELECT q.* FROM instagram_queue q JOIN records r ON r.id=q.record_id WHERE q.status IN ('identified','scheduled','failed') AND q.next_at<=? AND q.attempts<5 AND (?=1 OR q.asset IS NULL) AND r.status='published' AND r.demo=0 ORDER BY q.publication_seq LIMIT 1",
            )
            .get(at, Number(inWindow));
      if (!item) return;
      try {
        const record = JSON.parse(item.payload);
        const problem = validatePost(record);
        if (problem) {
          change(item.id, 'review', { error: problem });
          return;
        }
        // Only explicitly reviewed material or the configured editorial pipeline is trusted.
        if (!record.automatic && !record.reviewedAt) {
          change(item.id, 'review', {
            error: 'Confirme a referência na revisão editorial do portal.',
          });
          return;
        }
        if (!item.asset && !record.instagramTemplate) {
          // Persist before rendering: retries keep the same layout and source photograph.
          const exclude = recentImageKeys(db, item, at);
          record.instagramTemplate = 'photo-overlay';
          record.instagramImagePolicy = IMAGE_POLICY;
          if (record.image && exclude.has(record.image)) {
            // The portal keeps its original photograph; only this social card
            // switches to an explicitly credited illustration or waits for review.
            delete record.image;
            delete record.imageCredit;
          }
          if (!record.image && process.env.INSTAGRAM_FREE_IMAGES === 'true')
            record.illustration = await freeImage(record, { exclude, alternatives: true });
          if (
            record.illustration &&
            imageKeys({ illustration: record.illustration }).some((key) => exclude.has(key))
          )
            record.illustration = null;
          if (
            process.env.INSTAGRAM_REELS_ENABLED === 'true' &&
            (await reelStorageAvailable(db, instagramDirectory(), at))
          )
            await prepareReel(db, item, record, {
              day: time.day,
              exclude,
              freeImage,
              manualTest: item.id === testItem?.id,
            });
          if (item.id === testItem?.id && record.instagramFormat !== 'reel') {
            change(item.id, 'review', {
              error:
                'Teste aguarda três imagens distintas permitidas, trilha e espaço para o vídeo.',
            });
            return;
          }
          item.payload = JSON.stringify(record);
          db.prepare('UPDATE instagram_queue SET payload=? WHERE id=?').run(item.payload, item.id);
        }
        if (
          record.instagramFormat === 'reel'
            ? record.reelImages?.length !== 3
            : !(record.image && record.imageCredit) &&
              !(record.illustration?.file && record.illustration?.license === 'CC0 1.0')
        ) {
          change(item.id, 'review', {
            error: 'Sem fotografia autorizada. Publicação suspensa para revisão.',
          });
          return;
        }
        const name = item.asset || assetName(item);
        if (!item.asset) {
          const latest = db
            .prepare(
              "SELECT MAX(updated_at) at FROM instagram_queue WHERE status IN ('published','confirmed-unresolved')",
            )
            .get().at;
          const ahead = db
            .prepare(
              "SELECT MAX(planned_at) at FROM instagram_queue WHERE publication_seq<? AND status IN ('scheduled','preparing','identified','failed')",
            )
            .get(item.publication_seq).at;
          let planned = Math.max(
            at,
            latest ? Date.parse(latest) + config.intervalMinutes * 60000 : at,
            ahead ? Date.parse(ahead) + config.intervalMinutes * 60000 : at,
          );
          const local = new Date(planned - 3 * 3600000);
          if (local.getUTCHours() >= config.endHour) {
            local.setUTCDate(local.getUTCDate() + 1);
            local.setUTCHours(config.startHour, 0, 0, 0);
          } else if (local.getUTCHours() < config.startHour)
            local.setUTCHours(config.startHour, 0, 0, 0);
          planned = local.getTime() + 3 * 3600000;
          db.prepare('UPDATE instagram_queue SET planned_at=COALESCE(planned_at,?) WHERE id=?').run(
            new Date(planned).toISOString(),
            item.id,
          );
          const dir = instagramDirectory();
          await mkdir(dir, { recursive: true, mode: 0o700 });
          // Keep capacity bounded. Completed image cleanup is an explicit maintenance task.
          const total = db
            .prepare('SELECT COUNT(*) n FROM instagram_queue WHERE asset IS NOT NULL')
            .get().n;
          if (total >= 500) {
            change(item.id, 'review', {
              error:
                'Limite de armazenamento de 500 imagens atingido. Exporte e arquive imagens antes de continuar.',
            });
            return;
          }
          change(item.id, 'preparing');
          await renderImage(record, resolve(dir, name));
          if (
            (await stat(resolve(dir, name))).size >
            (record.instagramFormat === 'reel' ? 5000000 : 1500000)
          )
            throw new Error('Imagem excedeu tamanho permitido.');
          item.asset = name;
          item.caption = postCaption(record);
          change(item.id, config.mode === 'export' ? 'export-ready' : 'scheduled', {
            asset: name,
            caption: item.caption,
            error: null,
          });
        }
        // Prepare one local JPEG per tick for the private queue preview. Never
        // create a Meta container or publish outside the configured window.
        if (config.mode === 'export' || !inWindow) return;
        if (!stillEligible(item.record_id)) return;
        const last = db
          .prepare(
            "SELECT MAX(updated_at) at FROM instagram_queue WHERE status IN ('published','confirmed-unresolved')",
          )
          .get().at;
        if (
          item.id !== testItem?.id &&
          last &&
          at - Date.parse(last) < config.intervalMinutes * 60000
        )
          return;
        await verifyAccount();
        const quota = await meta.limit();
        const q = quota.data?.[0];
        if (
          !q ||
          !Number.isFinite(q.quota_usage) ||
          q.quota_usage >= Math.min(100, q.config?.quota_total || 100)
        ) {
          change(item.id, 'scheduled', {
            next_at: at + 3600000,
            error: 'Aguardando cota de publicação da Meta.',
          });
          return;
        }
        let container = item.container_id;
        if (!container) {
          const origin = process.env.PUBLIC_ORIGIN;
          if (!/^https:\/\/[^/]+$/.test(origin || ''))
            throw new Error('Origem HTTPS pública ausente.');
          change(item.id, 'publishing', { attempts: item.attempts + 1, error: null });
          const created = await (record.instagramFormat === 'reel' ? meta.createReel : meta.create)(
            `${origin}${process.env.BASE_PATH || ''}/instagram-media/${name}`,
            item.caption,
            record.title,
          );
          if (!/^\d+$/.test(created.id || '')) {
            change(item.id, 'uncertain', {
              error: 'Meta não retornou identificação válida do container.',
            });
            return;
          }
          container = created.id;
          change(item.id, 'scheduled', { container_id: container });
        }
        const containerState = await meta.status(container);
        if (containerState.status_code === 'PUBLISHED') {
          await reconcile({ ...item, container_id: container });
          return;
        }
        if (containerState.status_code !== 'FINISHED') {
          change(
            item.id,
            ['ERROR', 'EXPIRED'].includes(containerState.status_code) ? 'review' : 'scheduled',
            { next_at: at + 60000, error: 'Container Meta: ' + containerState.status_code },
          );
          return;
        }
        change(item.id, 'publishing');
        if (!stillEligible(item.record_id)) {
          change(item.id, 'scheduled');
          return;
        }
        const published = await meta.publish(container);
        if (!/^\d+$/.test(published.id || '')) {
          change(item.id, 'uncertain', { error: 'Publicação sem confirmação identificável.' });
          return;
        }
        change(item.id, 'published', { media_id: published.id, error: null });
        try {
          const media = await meta.media(published.id);
          change(item.id, 'published', { permalink: media.permalink || null });
        } catch {}
      } catch (error) {
        const latest = db.prepare('SELECT * FROM instagram_queue WHERE id=?').get(item.id);
        change(
          item.id,
          error.ambiguous || latest.status === 'publishing' ? 'uncertain' : 'failed',
          {
            attempts: latest.attempts + 1,
            next_at: at + Math.min(6 * 3600000, 60000 * 2 ** latest.attempts),
            error: error.message,
          },
        );
      }
    } catch {
      event(db, null, 'check-failed', 'Falha na verificação; envio não repetido.');
    } finally {
      busy = false;
    }
  }
  return {
    tick,
    async testReel(id) {
      if (busy) throw Object.assign(Error('Aguarde o processamento atual.'), { status: 409 });
      if (
        process.env.INSTAGRAM_REELS_ENABLED !== 'true' ||
        !meta.configured ||
        !instagramSettings(db).enabled ||
        instagramSettings(db).mode !== 'api'
      )
        throw Object.assign(Error('Ative a integração e a geração de Reels.'), { status: 409 });
      const row = db
        .prepare(
          "SELECT q.* FROM instagram_queue q JOIN records r ON r.id=q.record_id WHERE q.id=? AND q.status IN ('identified','scheduled') AND q.attempts=0 AND q.container_id IS NULL AND q.media_id IS NULL AND r.status='published' AND r.demo=0",
        )
        .get(id);
      if (!row)
        throw Object.assign(
          Error('Escolha uma notícia da fila que ainda não teve tentativa de envio.'),
          { status: 409 },
        );
      const record = JSON.parse(row.payload);
      if (record.type !== 'Notícia')
        throw Object.assign(Error('O teste exige uma notícia.'), { status: 400 });
      for (const key of [
        'instagramTemplate',
        'instagramImagePolicy',
        'instagramFormat',
        'reelImages',
        'instagramReelDay',
        'illustration',
      ])
        delete record[key];
      db.prepare(
        'UPDATE instagram_queue SET payload=?,asset=NULL,caption=NULL,next_at=0 WHERE id=?',
      ).run(JSON.stringify(record), id);
      db.prepare(
        "INSERT INTO metadata(key,value) VALUES('instagram-reel-test',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      ).run(id);
      event(db, id, 'reel-test-requested', 'Um Reel de teste autorizado pelo proprietário.');
      void tick();
      return { ok: true, id };
    },
    verifyAccount,
    refreshProfile: profile.refresh,
    profile: profile.snapshot,
    status: () => ({
      ...instagramSettings(db),
      configured: meta.configured,
      credentials: meta.credentialsStatus?.() || null,
      busy,
      reels: {
        enabled: process.env.INSTAGRAM_REELS_ENABLED === 'true',
        maxPerDay: 1,
        durationSeconds: 24,
        localRetentionDays: 30,
      },
      counts: db.prepare('SELECT status,COUNT(*) total FROM instagram_queue GROUP BY status').all(),
      historical: db.prepare('SELECT COUNT(*) total FROM instagram_history').get().total,
      metrics: instagramMetrics(db),
    }),
    start() {
      void tick();
      timer = setInterval(() => void tick(), 60000);
      timer.unref();
    },
    stop() {
      clearInterval(timer);
    },
  };
}
