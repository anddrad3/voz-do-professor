import { api, enabled } from '../api.js';
import { h, heading, empty } from '../ui.js';
import { browserDiagnostics } from './performance.js';
import { releaseCard } from './release-view.js';
export async function versionsPage() {
  if (!enabled('versions')) return empty('Histórico indisponível');
  const [release, runtime] = await Promise.all([api('/versions'), api('/diagnostics')]);
  const perf = browserDiagnostics();
  const ms = (value) => (value == null ? 'Não disponível' : `${Math.round(value)} ms`);
  const perfCard = `<article class="card"><div class="meta">Somente neste dispositivo</div><h2>Como esta página está funcionando</h2><dl class="technical-grid">${[
    ['Carregamento', ms(perf.loadMs)],
    ['Resposta inicial (TTFB)', ms(perf.ttfbMs)],
    ['LCP observado', ms(perf.lcpMs)],
    ['Maior interação (aproximação de INP)', ms(perf.inpEstimateMs)],
    ['CLS observado', perf.cls?.toFixed(3) ?? 'Não disponível'],
    ['Recursos carregados', perf.resourceCount],
    ['Transferência observável', `${Math.round(perf.transferredBytes / 1024)} KB`],
    ['Recursos vindos de cache', perf.cachedResources],
    [
      'Memória JS estimada',
      perf.heapBytes ? `${(perf.heapBytes / 1048576).toFixed(1)} MB` : 'Não disponível',
    ],
    ['Conexão', perf.connection || 'Não informada pelo navegador'],
  ]
    .map(([label, value]) => `<div><dt>${h(label)}</dt><dd>${h(value)}</dd></div>`)
    .join(
      '',
    )}</dl><p class="muted">${h(perf.note)} Nenhuma medição é enviada ao servidor. Tempo de carregamento não inclui necessariamente a conclusão do catálogo.</p><details><summary>Requisições recentes</summary><div class="table-wrap"><table><thead><tr><th>Rota</th><th>Resposta</th><th>Tempo</th></tr></thead><tbody>${perf.requests.map((r) => `<tr><td>${h(r.route)}</td><td>${r.status}</td><td>${ms(r.durationMs)}</td></tr>`).join('')}</tbody></table></div></details></article><article class="card"><h2>Atualização do catálogo</h2><p>Servidor respondendo nesta consulta. Rotina editorial: ${h(runtime.schedule)}.</p><p>Última execução: ${h(runtime.editorial?.finished_at || runtime.editorial?.started_at || 'Ainda não registrada')} · ${h(runtime.editorial?.status || 'Sem execução')}</p><p>Instagram: ${runtime.instagram?.enabled ? h(runtime.instagram.mode === 'api' ? 'API oficial habilitada' : 'Preparação para exportar') : 'Desativado'}.</p></article>`;
  return (
    heading(
      'Evolução da plataforma',
      'Estatísticas para Nerds',
      'Um resumo das versões e das principais mudanças do site.',
    ) +
    releaseCard(release, perf.build) +
    perfCard +
    `<h2>Histórico resumido</h2><div class="publication-thread">${release.history.map((v) => `<article class="card thread-reply"><div class="meta">${h(v.date)}</div><h2>${h(v.version)} · ${h(v.title)}</h2><p>${h(v.summary)}</p></article>`).join('')}</div>`
  );
}
