import { budget } from './member-auth.js';
import { Router, json } from 'express';
import { createHash } from 'node:crypto';
import { limiter, clientAddress } from '../security.js';
import { settings } from './settings.js';
import { guidance, needsWeb, needsPlace } from '../../shared/agent-policy.js';
import { aiConfig, AiError } from './gemini.js';
import { recordQuery } from './statistics.js';
import {
  agentAreas,
  conversationSchema,
  retrieveContext,
  conversationPrompt,
  groundingSources,
} from './agent-context.js';

export function buildRequest(q, records) {
  let prompt = conversationPrompt(q, records);
  while (prompt.length > 23600 && records.length > 1 && q.area !== 'research') {
    records.pop();
    prompt = conversationPrompt(q, records);
  }
  const grounded = needsWeb(q);
  if (grounded)
    prompt =
      'Pesquise agora no Google Search com o município, UF e assunto fornecidos. Use páginas institucionais para confirmar a resposta. Se não localizar informação verificada, diga claramente o que faltou.\n' +
      prompt;
  else
    prompt =
      'Orientação pedagógica ou de uso do portal sem pesquisa na web. Não afirme fatos atuais, datas legais, ofertas, valores ou links.\n' +
      prompt;
  return { prompt, grounded };
}
export function agentRouter(db, gemini) {
  const router = Router(),
    cache = new Map();
  router.post(
    ['/conversation', '/trial'],
    limiter(10),
    (req, res, next) => {
      if (
        req.headers.origin !== aiConfig().origin ||
        req.headers['sec-fetch-site'] === 'cross-site'
      )
        return res.status(403).json({ error: 'Origem não autorizada.' });
      if (!req.is('application/json')) return res.sendStatus(415);
      if (!settings(db).features.agent || !settings(db).features.ai)
        return res.status(403).json({ error: 'Agente indisponível nesta versão.' });
      next();
    },
    json({ limit: '32kb' }),
    async (req, res) => {
      const q = conversationSchema.parse(req.body),
        features = settings(db).features;
      if (!features[agentAreas[q.area]])
        return res.status(403).json({ error: 'Esta área está desativada.' });
      const trial = req.path === '/trial';
      if (trial) {
        if (req.member) return res.status(409).json({ error: 'Reabra a conversa na sua conta.' });
        if (q.history?.length || q.focus?.length || q.document || q.area === 'research')
          return res.status(400).json({ error: 'Experimente com uma pergunta sem anexos.' });
        try {
          budget(db, 'guest-agent:' + (clientAddress(req) || 'unknown'), 1, 86400000);
        } catch (e) {
          if (e.status !== 429) throw e;
          return res
            .status(401)
            .json({ error: 'Entre na Minha Sala de Aula para continuar a conversa.' });
        }
      }
      const local = guidance(q);
      if (local || (!q.state && needsPlace(q.area, q.message) && !q.document))
        return res.json({
          text:
            local ||
            'Qual cidade e estado devo consultar? Você também pode pesquisar em todo o Brasil.',
          local: true,
          model: 'Bigode',
          records: [],
          sources: [],
          generatedAt: new Date().toISOString(),
        });
      if (!gemini?.status().interactiveEnabled)
        return res.status(503).json({ error: 'Consultas temporariamente indisponíveis.' });
      const records = retrieveContext(db, q, features);
      if (
        q.area === 'research' &&
        q.focus?.length &&
        !q.focus.every((id) => records.some((row) => row.id === id))
      )
        return res.status(409).json({
          error: 'Escolha trabalhos públicos disponíveis no mapa. Perfis não são enviados à IA.',
        });
      const address = clientAddress(req) || 'unknown';
      const key = createHash('sha256')
        .update(JSON.stringify({ member: req.member?.id, address, q, records, features }))
        .digest('hex');
      const now = Date.now();
      for (const [k, v] of cache) if (v.expires <= now) cache.delete(k);
      const saved = cache.get(key);
      if (saved) return res.json({ ...saved.answer, cached: true });
      // Uses the same reservation/limits/accounting as every interactive Gemini call.
      const { prompt, grounded } = buildRequest(q, records);
      let answer;
      try {
        answer = await gemini.converse(prompt, address, { grounded });
      } catch (error) {
        if (!(error instanceof AiError)) throw error;
        if (error.status < 500) return res.status(error.status).json({ error: error.message });
        answer = {
          local: true,
          model: 'Catálogo do portal',
          generatedAt: new Date().toISOString(),
          text:
            error.message +
            (records.length
              ? ' Separei abaixo as referências do catálogo para você conferir.'
              : q.area === 'jobs'
                ? ' Em Trabalhos, consulte Escolas para encontrar contatos de instituições.'
                : q.area === 'contests'
                  ? ' Na aba Concursos públicos você pode consultar os editais já publicados.'
                  : ' Tente indicar a rede de ensino e o município ou consulte Direitos e Notícias.'),
        };
      }
      if (
        !trial &&
        !db
          .prepare(
            "SELECT 1 FROM member_sessions s JOIN members m ON m.id=s.member_id WHERE s.token=? AND m.status='active' AND s.expires>? AND s.last_activity>?",
          )
          .get(req.memberSession.token, Date.now(), Date.now() - 900000)
      )
        return res.status(401).json({ error: 'Sessão encerrada.' });
      const latest = settings(db).features;
      if (
        q.area === 'research' &&
        JSON.stringify(records) !== JSON.stringify(retrieveContext(db, q, latest))
      )
        return res
          .status(409)
          .json({ error: 'O acervo foi alterado. Selecione a ficha novamente.' });
      if (
        !latest.agent ||
        !latest.ai ||
        !latest[agentAreas[q.area]] ||
        JSON.stringify(latest) !== JSON.stringify(features)
      )
        return res.status(403).json({
          error: 'As ferramentas foram alteradas durante a consulta. Reabra a área para continuar.',
        });
      const result = {
        text: answer.text,
        local: !!answer.local,
        sources: groundingSources(answer),
        records,
        searchSuggestions: answer.grounding?.searchEntryPoint?.renderedContent || '',
        generatedAt: answer.generatedAt,
        model: answer.model,
        cached: false,
      };
      if (!result.local) cache.set(key, { expires: now + 15 * 60000, answer: result });
      while (cache.size > 20) cache.delete(cache.keys().next().value);
      recordQuery(db, {
        topic: ['guide', 'research'].includes(q.area) ? 'search' : q.area,
        state: q.state,
        statisticsConsent: q.statisticsConsent,
      });
      res.json(result);
    },
  );
  return router;
}
