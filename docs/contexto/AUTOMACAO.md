# Rotinas e diagnóstico

`server/modules/daily-ai.js` é a rotina vigente; `automation.js` contém parsers/utilitários e uma rotina histórica. Não confundir os logs imports antigos com ai_daily_runs atuais.

1. A partir de 08h Brasília, timer de um minuto tenta reservar o dia em `ai_daily_runs`.
2. Fontes permitidas: `DAILY_SOURCES`, `REGIONAL_SOURCES`, `LEGAL_BASES`; boundedFetch limita tempo/tamanho e recusa redirecionamentos.
3. Seleção até 20 notícias, prioridade Franca/região → SP → país → internacional. Deduplicação por URL/título; metadados de até 30 dias. Ausência de 20 novidades não autoriza inventar/repetir.
4. Gemini resume apenas evidências fornecidas. Zod valida antes da transação; catálogo anterior é preservado em falhas. Fotos EBC exigem origem/crédito permitidos.
5. Falha/espera/interrupção pode recuperar após 3h, até 3 verificações por dia. Execução concluída não repete. Limites Gemini continuam valendo para cada chamada. Não usar rebuild para recuperar falha: rebuild substitui catálogo.
6. `phase` no resumo: sources, ai, validation, database. Sem mensagens cruas do provedor/token. `waiting` significa nenhuma novidade elegível, não API quebrada.

Diagnóstico privado: GET `/api/admin/automation`, `/dashboard`, `/instagram`; público `/api/health`, `/api/catalog/content`. Conferir dia em Brasília, orçamento/pausa, execução, fonte, fila e janela. POST `/automation/run` respeita travas. Não apagar a linha diária nem abrir SQLite ativo via SSH para forçar execução.

`gemini.js` reserva chamadas e dinheiro ANTES da rede, contabiliza tokens/raciocínio/buscas, tem limites por conexão e globais. R$25/mês, conversão contábil conservadora não é fatura. Não mudar para outro modelo ou aumentar orçamento para contornar erro.

Incidente 02/12/2026: produção 3.7.1 registrou failed às08h e não retomou; Instagram válido, 7 posts confirmados. EBC/SP responderam depois, com 2 notícias inéditas; Franca indisponível. Log antigo ocultava causa precisa, portanto não permite afirmar que Gemini quebrou. Correção 3.8 adiciona diagnóstico de etapa e recuperação limitada.
