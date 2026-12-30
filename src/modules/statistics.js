import './impact.css';
import { impactPage } from './impact.js';
import { BRAZIL_STATES } from '../../shared/assistant.js';
import { api, enabled } from '../api.js';
import { toast, h, heading, empty, icon, select } from '../ui.js';

let liveTimer;
let period = null,
  currentReport = null;
const colors = ['#30b5a5', '#d29b5b', '#688ddd', '#bc78b9', '#8ba759', '#df846a'];
function bars(title, values, monthly = false) {
  const maximum = Math.max(1, ...values.map((v) => v.value));
  return `<article class="card stats-chart"><h2>${h(title)}</h2>${
    values.length
      ? `<div class="stats-bars" role="list">${values.map((v, i) => `<div class="stats-row" role="listitem"><div><span>${h(v.label)}</span><strong>${h(v.value)}</strong></div><div class="stats-track"><span style="width:${Math.max(v.value ? 1 : 0, (v.value / maximum) * 100)}%;background:${colors[monthly ? 0 : i % colors.length]}"></span></div></div>`).join('')}</div>`
      : '<p class="muted">Ainda não há dados suficientes para exibir este gráfico.</p>'
  }</article>`;
}
function donut(values) {
  const total = values.reduce((sum, v) => sum + v.value, 0);
  if (!total)
    return `<article class="card stats-chart"><h2>Composição do catálogo</h2><p>Nenhuma publicação neste período.</p></article>`;
  let offset = 0;
  const arcs = values
    .map((v, i) => {
      const fraction = (v.value / total) * 100;
      const arc = `<circle cx="60" cy="60" r="45" fill="none" stroke="${colors[i % colors.length]}" stroke-width="16" pathLength="100" stroke-dasharray="${fraction} ${100 - fraction}" stroke-dashoffset="${-offset}" transform="rotate(-90 60 60)"/>`;
      offset += fraction;
      return arc;
    })
    .join('');
  return `<article class="card stats-chart"><h2>Composição do catálogo</h2><div class="stats-donut"><svg viewBox="0 0 120 120" role="img" aria-label="Distribuição por categoria; valores na legenda">${arcs}<text x="60" y="63" text-anchor="middle" fill="currentColor" font-size="14">${total}</text></svg><ul>${values.map((v, i) => `<li><span class="stats-dot" style="background:${colors[i % colors.length]}"></span>${h(v.label)}: <strong>${v.value}</strong> (${((v.value / total) * 100).toFixed(1)}%)</li>`).join('')}</ul></div></article>`;
}
export async function statisticsPage() {
  if (!enabled('statistics')) return empty('Estatísticas indisponíveis');
  const report = await api('/statistics' + (period ? '?' + new URLSearchParams(period) : ''));
  currentReport = report;
  clearInterval(liveTimer);
  liveTimer = setInterval(async () => {
    const root = document.querySelector('#live-statistics');
    if (!root) {
      clearInterval(liveTimer);
      return;
    }
    if (document.hidden) return;
    try {
      const fresh = await api(
        '/statistics?' +
          new URLSearchParams({
            from: report.from,
            to: report.to,
            state: report.state,
            category: report.category,
          }),
      );
      if (!root.isConnected) return;
      currentReport = fresh;
      const counter = document.querySelector('[data-impact-views]');
      if (counter && Number.isFinite(fresh.views?.total))
        counter.textContent = fresh.views.total.toLocaleString('pt-BR');
      root.innerHTML = liveStatistics(fresh);
    } catch {}
  }, 15000);
  return (
    heading(
      'Observatório da comunidade',
      'A educação em números',
      'O que circula no portal e quais temas mobilizam a comunidade.',
    ) +
    `<div class="work-tabs"><span class="muted">${h([report.from, report.to, report.state, report.category].filter(Boolean).join(' · '))}</span>${enabled('statisticsExport') ? `<button type="button" class="button primary" data-stats-download>${icon('download')} Baixar estatísticas em PDF</button>` : ''}</div>${impactPage(report)}<details class="card impact-advanced"><summary>Análise avançada e metodologia</summary>
    ${enabled('statisticsExport') ? `<div class="stack"><p>Gere agora o relatório dos filtros selecionados, com gráficos, análise e metodologia.</p><button type="button" class="button primary" data-stats-download>${icon('download')} Gerar e baixar PDF agora</button></div>` : ''}
    <div class="grid stats-totals"><article class="card"><div class="meta">Acervo total no período (todas as áreas e itens fora da lista)</div><strong>${report.total}</strong></article><article class="card"><div class="meta">Relatos publicados</div><strong>${report.stories}</strong></article><article class="card"><div class="meta">Pesquisas publicadas</div><strong>${report.surveys}</strong></article></div>
    <div class="grid stats-grid">${bars('Categorias dos relatos', report.storyCategories || [])}${donut(report.types)}${bars('Publicações por mês', report.timeline, true)}${bars('Localidade das publicações', report.places)}${bars('Assuntos mais consultados com IA', report.queryTopics)}${bars('Estados informados nas consultas', report.queryPlaces)}${bars('Consultas por mês', report.queryTimeline, true)}${bars('Localidade das contas ativas · atual, grupos menores que 5 em Outras', report.registrationPlaces || [])}${bars('Origem das entradas', report.trafficSources || [])}</div>
    <section id="live-statistics">${liveStatistics(report)}</section><article class="card accent-block"><div class="meta">${icon('sparkles')} Leitura dos números por IA</div>${report.insight ? `<p>${h(report.insight.summary)}</p><p class="muted">${h(report.insight.model)} · ${h(new Date(report.insight.generatedAt).toLocaleString('pt-BR'))} · ${h(report.from)} a ${h(report.to)}</p>` : '<p>A interpretação automática é atualizada no ciclo diário para os últimos 12 meses. Ela aparece quando corresponde exatamente aos dados exibidos. Outros períodos continuam disponíveis nos gráficos, sem gerar novas cobranças.</p>'}</article>
    <article class="card"><h2>Como interpretar</h2><p>Origem das entradas: contagem iniciada em 29/11/2026, após aceite dos termos, por mês e categoria. Usa utm_source e referência do navegador; não guarda URL completa, fbclid, IP ou identificador no contador. A mesma aba evita repetição por 30 minutos. Não mede pessoas únicas nem confirma identidades. Direto ou não identificado inclui referências bloqueadas. Somente o período filtra este gráfico; estado e categoria não se aplicam à origem.</p><p>Fonte: catálogo público do Voz do Professor e contadores agregados das consultas concluídas. Antes de 29/10/2026, a contribuição era opcional; a partir da versão 3.2, a confirmação estatística é requisito para consultar a IA. Essa mudança limita comparações históricas. Categorias de consultas só aparecem a partir de cinco registros; ausência no gráfico não significa zero. Não são visitantes únicos e a amostra não representa todos os professores.</p><p>Uma pesquisa publicada é um convite ou formulário, não uma resposta recebida. O site não recebe os formulários enviados por e-mail. Relatos são contados sem analisar seu texto ou atribuir sentimentos e opiniões a autores. As localizações são as das publicações ou o estado escolhido na consulta, nunca GPS.</p><p>Os gráficos são calculados diretamente dos registros; a IA interpreta somente os totais. Conteúdo retirado ou ferramentas desativadas deixam de participar. Ler esta página e filtrar meses não aciona a IA.</p></article></details>`
  );
}
export function setStatisticsPeriod(form) {
  const values = Object.fromEntries(new FormData(form));
  if (values.from > values.to) throw new Error('O mês inicial deve vir antes do mês final.');
  period = {
    from: values.from,
    to: values.to,
    state: values.state || '',
    category: values.category || '',
  };
}

export async function exportStatistics() {
  if (!enabled('statistics') || !enabled('statisticsExport') || !currentReport) return;
  const snapshot = currentReport;
  const buttons = Array.from(document.querySelectorAll('[data-stats-download]'), (b) => [
    b,
    b.innerHTML,
  ]);
  if (buttons.some(([b]) => b.disabled)) return;
  for (const [b] of buttons) {
    b.disabled = true;
    b.textContent = 'Gerando PDF…';
    b.setAttribute('aria-busy', 'true');
  }
  try {
    const { from, to, state, category } = snapshot;
    const query = new URLSearchParams({ from, to, state: state || '', category: category || '' });
    const [report, { buildStatisticsPdf }] = await Promise.all([
      api('/statistics?' + query).catch(() => {
        toast('Sem atualização. O PDF usará os dados exibidos.');
        return snapshot;
      }),
      import('./statistics-pdf.js'),
    ]);
    const pdf = await buildStatisticsPdf(report);
    pdf.save(`voz-do-professor-estatisticas-${report.from}-${report.to}.pdf`);
  } finally {
    for (const [b, label] of buttons) {
      b.disabled = false;
      b.innerHTML = label;
      b.removeAttribute('aria-busy');
    }
  }
}

function liveStatistics(r) {
  const series = (r.instagram?.history || []).slice().reverse();
  return `<article class="card"><div class="meta">Visualizações do portal · atualização a cada 15 segundos</div><h2>${(r.views?.total || 0).toLocaleString('pt-BR')}</h2><p>Desde ${h(r.views?.since || 'o primeiro acesso registrado')}. Contamos páginas vistas após o aceite, sem identificar visitantes. A mesma página na mesma aba conta novamente após 30 minutos; não são pessoas únicas. DNT e GPC são respeitados. Estes gráficos de acesso e Instagram usam somente o período, sem filtro de estado ou categoria.</p><p>Relatos podem ter até cinco categorias editoriais: a soma das categorias pode superar o total de relatos. Não representa diagnóstico nem prevalência na população.</p></article><div class="grid stats-grid">${bars('Visualizações do portal por mês', r.views?.timeline || [], true)}${bars(
    'Instagram · seguidores nas medições oficiais',
    series.filter((x) => x.followers !== null).map((x) => ({ label: x.day, value: x.followers })),
    true,
  )}${bars(
    'Instagram · visualizações acumuladas dos posts consultados',
    series.filter((x) => x.views !== null).map((x) => ({ label: x.day, value: x.views })),
    true,
  )}${bars('Instagram · publicações por dia', r.instagram?.publications || [], true)}${bars('Instagram · horários planejados (Brasília)', r.instagram?.plannedHours || [])}${bars('Instagram · horários publicados (Brasília)', r.instagram?.actualHours || [])}</div><p class="muted">Fonte Instagram: API oficial da Meta, coleta diária. Visualizações são fotografias dos totais acumulados de até 20 posts recentes, não novas visualizações diárias; a amostra pode mudar. Não some os dias. Horários planejados são registrados a partir desta versão; os anteriores não são reconstruídos. Dados podem atrasar até 48h. Métricas não retornadas pela Meta ficam indisponíveis.</p>`;
}

export function spokenPeriod(text) {
  const normalized = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const names =
    'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(
      ' ',
    );
  const months = [...normalized.matchAll(/(\d{1,2}|[a-z]+)(?:\s+de\s+|[\s/-])(20\d\d)\b/g)]
    .map(([, m, y]) => [Number(m) || names.indexOf(m) + 1, y])
    .filter(([m]) => m > 0 && m <= 12)
    .map(([m, y]) => y + '-' + String(m).padStart(2, '0'));
  const category = [
    'Notícia',
    'Legislação',
    'Relatos',
    'Pesquisas publicadas',
    'Concurso público',
    'Processo simplificado',
  ].find((c) => normalized.includes(c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()));
  const uf = text.match(/\b[A-Z]{2}\b/g)?.find((x) => BRAZIL_STATES.includes(x));
  if (!months.length && !uf && !category && !/limpar|todos os dados/.test(normalized)) return false;
  if (months[0] > months.at(-1)) throw Error('Informe o mês inicial antes do final.');
  period =
    months.length || uf || category
      ? {
          from: months[0] || currentReport.from,
          to: months.at(-1) || currentReport.to,
          state: uf || '',
          category: category || '',
        }
      : null;
  return true;
}
