import { h } from '../ui.js';
const date = (value) => (value ? new Date(value).toLocaleString('pt-BR') : 'Não registrado');
export function releaseCard(release, frontend) {
  const agrees = frontend?.buildId && frontend.buildId === release.buildId;
  const state =
    release.synchronized && agrees
      ? 'Frontend e servidor sincronizados'
      : release.status === 'unknown'
        ? 'Build não identificada'
        : !agrees
          ? 'Frontend diferente do servidor — recarregue a página'
          : 'Build de desenvolvimento ou implantação não confirmada';
  return `<article class="card release-card"><div class="meta">Versão em execução</div><div class="release-title"><h2>${h(release.version || 'Não identificada')}</h2><span class="tag">${h(release.environment)}</span></div><p>${h(state)}</p><dl class="technical-grid"><div><dt>Build</dt><dd>${h(release.buildId || 'Não disponível')}</dd></div><div><dt>Commit</dt><dd>${h(release.commit || 'Não disponível')}</dd></div><div><dt>Compilação</dt><dd>${h(date(release.builtAt))}</dd></div><div><dt>Implantação</dt><dd>${h(date(release.deployedAt))}</dd></div></dl></article>`;
}
