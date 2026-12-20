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
