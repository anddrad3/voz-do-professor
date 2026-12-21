# Rotinas e diagnóstico

`server/modules/daily-ai.js` é a rotina vigente; `automation.js` contém parsers/utilitários e uma rotina histórica. Não confundir os logs imports antigos com ai_daily_runs atuais.

1. Antes das 08h, recupera somente uma edição incompleta da véspera, com o contador e a linha originais. A edição do dia permanece reservada para as 08h. A partir de 08h Brasília, timer de um minuto tenta reservar o dia em `ai_daily_runs`.
2. Fontes permitidas: `DAILY_SOURCES`, `REGIONAL_SOURCES`, `LEGAL_BASES`; boundedFetch limita tempo/tamanho e recusa redirecionamentos.
3. Seleção até 20 notícias, prioridade Franca/região → SP → país → internacional. Deduplicação por URL/título; metadados de até 30 dias. Ausência de 20 novidades não autoriza inventar/repetir.
4. Gemini resume apenas evidências fornecidas. Zod valida antes da transação; catálogo anterior é preservado em falhas. Fotos EBC exigem origem/crédito permitidos.
5. Falha/espera/interrupção pode recuperar após 3h, até 3 verificações por dia. Execução concluída não repete. Limites Gemini continuam valendo para cada chamada. Não usar rebuild para recuperar falha: rebuild substitui catálogo.
6. `phase` no resumo: sources, ai, validation, database. Sem mensagens cruas do provedor/token. `waiting` significa nenhuma novidade elegível, não API quebrada.

Diagnóstico privado: GET `/api/admin/automation`, `/dashboard`, `/instagram`; público `/api/health`, `/api/catalog/content`. Conferir dia em Brasília, orçamento/pausa, execução, fonte, fila e janela. POST `/automation/run` respeita travas. Não apagar a linha diária nem abrir SQLite ativo via SSH para forçar execução.

`gemini.js` reserva chamadas e dinheiro ANTES da rede, contabiliza tokens/raciocínio/buscas, tem limites por conexão e globais. R$25/mês, conversão contábil conservadora não é fatura. Não mudar para outro modelo ou aumentar orçamento para contornar erro.

Incidente 02/12/2026: produção 3.7.1 registrou failed às08h e não retomou; Instagram válido, 7 posts confirmados. EBC/SP responderam depois, com 2 notícias inéditas; Franca indisponível. Log antigo ocultava causa precisa, portanto não permite afirmar que Gemini quebrou. Correção 3.8 adiciona diagnóstico de etapa e recuperação limitada.

Fontes ampliadas em 3.8.1: Agência Câmara e Agência Senado (RSS público gratuito). Filtragem educacional no título/categorias, HTTPS e host exatos, máximo 30 dias; metadados e resumos próprios, sem fotos ou texto integral desses feeds. Fonte nacional não implica localização em SP. RSS da USP retornou 403 e não foi integrado. Condições e endpoints: `REGIONAL_SOURCES`.

Recuperação confirmada em produção em 03/12/2026, 04h01 Brasília: edição de 02/12 teve segunda tentativa, 4 notícias recebidas/publicadas, nenhuma remoção. EBC, Agência SP e Câmara contribuíram; Franca permaneceu indisponível. Gemini operacional e orçamento mensal R$25 preservado.

server/modules/federal-laws.js coleta até seis leis educacionais inéditas por dia no Senado, após as 8h de Brasília, ano atual e anterior. Não consome Gemini. O marcador federal-laws-v1 e as URLs evitam duplicação. Falhas completas permitem nova tentativa após três horas.

## Resumos · prévia 6.3.0-rc.5

`summary-quality.js` usa o trecho autorizado da EBC, a ementa ou o corpo de origem. Abaixo de 300 caracteres úteis, excluídos o título e o aviso do importador, não há pedido de resumo. Os feeds regionais continuam restritos a metadados. O lote leva até 500 caracteres de evidência por item elegível. Uma resposta inválida por item é descartada sem nova cobrança. O resumo deve ter duas ou três frases, sem comentários sobre a entrada ou números ausentes da evidência. Essas heurísticas não certificam nomes nem veracidade. A análise estatística segue seu próprio ciclo. Nunca acionar `rebuild` para limpar resumos.

### Aplicação e reversão dos resumos antigos

1. Na implantação aprovada, verificar o backup geral e o espaço privado do ambiente. Ativar `CLEAN_SUMMARIES_RC5=true` somente na inicialização do processo HTTP proprietário do SQLite, com `ENCRYPTED_BACKUP_DIR` em diretório privado fora da raiz web. Nunca abrir o banco ativo pelo SSH. A opção fica desligada por padrão.
2. `server/modules/summary-cleanup.js` lê somente conteúdo publicado e fora de demonstração. Altera apenas resumos automáticos. Em `public-catalog/resumos-rc5-<uuid>.json` grava exclusivamente os registros públicos afetados, antes e depois, em texto simples restrito ao proprietário. Não é uma cópia do banco completo. Valida a releitura e SHA-256 antes de abrir a transação. Se houver divergência, nenhuma edição é aplicada. Não enviar esses arquivos ao Git.
3. Registrar contagens e nome do arquivo informados pelo processo. Desligar a opção. Conferir o catálogo, detalhes, atribuições, fotos e totais. Reexecutar sem mudanças deve resultar em zero remoções. Ementas antigas não armazenadas não são classificadas por tamanho presumido.
4. Para desfazer, desativar a opção e preservar separadamente dados novos. Em cópia isolada primeiro, importar `restoreSummaries` de `server/modules/summary-cleanup.js` e chamar `restoreSummaries(db, caminhoAbsolutoDaCopia)` antes de iniciar rotinas ou atender requisições. Usar o arquivo próprio daquele ambiente. Se houver vários lotes, restaurar do mais recente ao mais antigo. O módulo exige revisão, conteúdo e estado de publicação idênticos aos da limpeza. Se algum registro mudou, reverte a transação inteira. Conciliar alterações separadamente antes de repetir. Validar totais e integridade antes de repetir o procedimento no processo proprietário e voltar ao código anterior.

## Curadoria · simulação 6.3.0-rc.6 e integração 6.3.0-rc.7

`server/modules/news-topics.js` define `minimumScore` (50), temas, condições e limites. A maior nota aplicável vence. Cada grupo exige pelo menos uma expressão e repetições não somam. Limites reduzem notas para assuntos laterais, como o Enamed, exceto quando há relação prioritária com docência. A pontuação é uma regra editorial, sem estimativa de probabilidade ou chamada a modelos. O corte é inclusivo.

`server/modules/news-relevance.js` analisa manchete, trecho original e eventual corpo manual sem IA. Ignora nome do veículo, tags existentes e resumos gerados. Pode perder contexto em manchetes vagas. `reviewNews` propõe a tag Educação em separado da visibilidade e preserva outras tags. Apenas notícias são avaliadas. A prévia não altera o armazenamento nem os serviços.

Com Node 24, exportar `/api/records/content` para JSON privado e executar `node scripts/preview-news.mjs tmp/catalogo-publico.json tmp/previa.html` com um nome de saída livre. O HTML inclui apenas dados de notícias publicadas sem demonstração. Na prévia alterar nota, alternar seleção e pesquisar. Conferir exemplos com `node --test tests/news-relevance.test.js`. Não versionar a exportação nem o relatório com as manchetes.

Corte aprovado de 50 na prévia. `server/db.js` registra `visible_news_tags` por conexão a partir de `news-catalog.js`. A função devolve as tags públicas ou NULL para notícia abaixo do corte. `catalogPage` usa o mesmo critério no total, no filtro textual e na página, inclusive no HTML inicial. O cache em memória é limitado por tamanho e quantidade de entradas, com chave igual ao JSON da notícia. Mudar os critérios requer reiniciar o processo. A busca geral e os favoritos usam `/api/records/content` sem corte e com tags atualizadas, assim como `/api/record/:id`. A classificação não altera a coleta, as filas ou os dados originais. Testes em `tests/news-catalog.test.js`.
