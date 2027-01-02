**Conta e IA · 6.8.4** · [Base restaurada e etapas com confirmação](CONTA-E-IA.md). A gestão é separada da sala. Consulte também [Arquitetura](ARQUITETURA.md).

**Nota 10 · 6.7** · [Andamento, revisão e evidências](../NOTA-10.md). Para a versão ativa use /api/versions.

**Produção no Plano M** · [HostGator, Render, troca e retorno](MIGRACAO-HOSTGATOR.md). Veja a troca de 28/12 e as verificações posteriores ao final do guia. Confirme a versão em `/api/versions`. Os guias anteriores descrevem também a versão Node.

**Portal 6** · [Sala, gestão, assistente, navegação e Instagram](PORTAL6.md). Consulte antes dos guias históricos para essas áreas.

# Mapa técnico — leitura econômica

Atualizado para a versão 5.0.0-japonesa.17 (16/12/2026). Verifique `/api/versions` antes de afirmar que está publicada.

Atualização Japonesa publicada: comece pela [memória compacta](../AI_MEMORY.md), [plano modular](../ATUALIZACAO_JAPONESA.md) e, para restauração, [ROLLBACK](../ROLLBACK.md). A tag v5.0.0-japonesa.17 identifica o código publicado. A tag de segurança preserva a 4.3.0.

| Tarefa | Leia primeiro | Arquivos de implementação |
|---|---|---|
| Notícias não chegaram / Instagram não publicou | [Automação](AUTOMACAO.md) | daily-ai, regional-news, instagram |
| Instagram, imagem, perfil no celular | [Instagram](INSTAGRAM.md) | [Reels](REELS.md), instagram-* no servidor e src/modules |
| Visualizações, gráficos, relatos | [Dados e privacidade](DADOS.md) | statistics, views, traffic, domain |
| Radar, endereços e mapa | [Escolas](../escolas.md) | schools, school-map, scripts/geocode-schools.py |
| Interface, navegação, tema | [Interface](INTERFACE.md) | app, ui, styles, redesign, modules |
| Pesquisa e acervos | [Hub acadêmico](ACADEMIA.md) | academic, academic-admin, acervos |
| Contas e agente na branch japonesa | [Contas](CONTAS.md) e [Agente](AGENTE.md) | member-*, community, agent-* |
| Backend, autenticação, segurança | [Arquitetura](ARQUITETURA.md) | server/app, db, security, admin-* |
| Testar, versionar e publicar | [Operação](OPERACAO.md) | scripts, .github/workflows, shared/releases |
| Requisitos originais | `docs/requisitos.json` e `docs/requisitos.md` | 66 requisitos; `server/modules/requirements.js` adapta o estado atual |

Estratégia: `git status --short` → `rg -n` pelos símbolos da área → ler trechos relevantes → alterar → testes direcionados → build/integração → publicação. Ignore `node_modules`, `dist`, CSVs e `tmp` nas buscas gerais. Não copiar código integral para estes guias. Quando um contrato mudar, atualizar somente seu guia.

Documentação complementar: `docs/ia.md`, `docs/escolas.md`, `docs/instagram-conexao.md`, `docs/auditoria-seguranca-2026-11-29.md`. Documentos antigos podem descrever versões anteriores; código/testes/manifesto têm precedência para o estado atual.

Construção visual (Cursor Swarm): leia [CURSOR-SWARM.md](CURSOR-SWARM.md), inclusive limites, API e testes reproduzíveis.
