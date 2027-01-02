# Voz do Professor · passagem de contexto

Conta e IA · [base e sequência](contexto/CONTA-E-IA.md). Fase 0 restaurada em 31/12. Fases 1 e 2 publicadas e acesso do proprietário confirmado. Há uma aprovação sem registro público já na fase 0. Não republicar. Fase 3 instalada com o aviso de e-mail aprovado. Na 6.8.4, recuperação com SQLite isolado e envio real chegou à entrada no Gmail do conector e UNESP, e ao lixo eletrônico no Outlook. DMARC publicado em modo de observação. No reteste, Outlook confirmou SPF, DKIM e DMARC, mas manteve SCL 5 e lixo eletrônico. Gmail do conector contestado. Testar somente com destinatário exato confirmado, sem aliases. Em 02/01, recuperação pelo e-mail confirmado, novo acesso e aviso na entrada validados no computador. CGI isolado confirmou duas sessões encerradas e leitura do cofre. Celular físico confirmado pelo titular com o identificador. Fase 4 publicada e testada com cadastros sintéticos. Fase 5 iniciada apenas com [inventário prévio](contexto/CONTA-E-IA.md#fase-5--inventário-prévio) em 02/01/2027. Autorizadas três exclusões com preservação anônima do registro aprovado e descarte da cópia de fase 5 em 30/01/2027. Recontar e testar restauração antes de agir. Aguardar novo pedido para fase 6. Preservar as chaves de e-mail, MFA e moderação.

Produção · HostGator app-v2 · 6.9.0 (a7db4dec052f), tag v6.9.0, 02/01/2027. Termos 2027-01-02.1. Novo fator obrigatório na Sala. Contas antigas sem fator usam senha, e-mail e ativação antes do acesso. [Implantação e retorno](contexto/MIGRACAO-HOSTGATOR.md#690) à 6.8.5 (7981006acce5). Mantido o SQLite. A confirmação no aparelho físico foi da recuperação da senha na fase 3. Na fase 4, a abertura do aplicativo por otpauth e o cadastro em dispositivo físico ainda precisam de validação real.

[Nota 10](NOTA-10.md) · 185 rascunhos privados em tmp/revisao aguardam revisão individual. Não importar por lote. IFSP indisponível na consulta. Falta validar o percurso completo em aparelho físico e a leitura assistiva. Cópia de 30/12 às 21h validada. Três publicações confirmadas pela Meta após o corte, incluindo um Reel com link novo. Veja [Instagram](contexto/INSTAGRAM.md). Preserve a fila e o Ameríndia. [Histórico](../CHANGELOG.md).

Alwaysdata · Voz retirado em 30/12/2026. Tarefa, site e diretório removidos. Endereço antigo retorna 404. Ameríndia preservado. Reserva cifrada e evidências no fim de [Migração](contexto/MIGRACAO-HOSTGATOR.md). Testar recuperação de senha na HostGator posteriormente, conforme decisão do proprietário. Os registros abaixo não são instruções para reativar ou excluir recursos.

## Registros anteriores

HostGator app-v2 · 6.6.2 (2c58fb4), anterior 6.6.1 (4fad6e4). 30/12 07h15 Brasília, a rotina real gerou três imagens e uma capa sozinha. Verificar entrega no Instagram a partir de 10h. Rotação e restauração de 29/12 às 21h confirmadas, coleta oficial de métricas completa. Notícias chegaram. Nenhuma postagem nova na cópia. Ver docs/contexto/INSTAGRAM.md e fim de MIGRACAO-HOSTGATOR.md. Verificar mídia, URL, Reel e recuperação de conta antes de retirar o Voz antigo. Preservar Ameríndia.
<!-- plano-m -->
## Portal 6 · 27/12/2026

Radar portado em modo somente leitura com 8 comparações locais idênticas. Render Free ativo em 33c6cc4. HostGator assinou o teste Ed25519 e recebeu MP4 (206) com deduplicação. Fila Meta permanece na origem. Não presumir que os serviços de hospedagem foram ativados por um push.

Ensaio HTTPS no hostname temporário do Plano M passou com SQLite sintético, login, CSRF, sessão e logout. Estatísticas adaptadas e consultadas em memória na cópia preliminar. Domínio próprio ainda sem vínculo confirmado. Ver [roteiro e pendências](contexto/MIGRACAO-HOSTGATOR.md). Branch codex/portal-6. Nenhuma virada de produção.

Decisão atualizada: manter Plano M e isolar somente a composição de Reels no Render Free. Serviço assinado e cliente implementados, composição local testada, sem ativação externa. Ver [estado da migração](contexto/MIGRACAO-HOSTGATOR.md). Não remover a origem antes da cópia final, restauração e paridade funcional.

HostGator Plano M em preparação. A origem continua ativa em v6.3.4. [Roteiro de migração](contexto/MIGRACAO-HOSTGATOR.md). Ensaio real da cópia preliminar com 39 tabelas e protótipo Python/SQLite em `hosting/plan-m` validados no terminal do destino. Teste removido, sem implantação. Falta validar HTTP, funcionalidades e automações, domínio, e-mail, sincronização final e troca. Preservar o autenticador e o Ameríndia.

6.3.4 · Menu inferior e cabeçalho retrátil em todas as larguras. Abaixo de 1024 px, só hologramas e Bigode, inclusive na aba ativa. Nomes visíveis no desktop. Guia em [Portal 6](contexto/PORTAL6.md). Retorno direto para v6.3.3 (eb2fe66), sem migração.

6.3.2 · Catálogo preserva a barra montada ao cruzar 1024 px. Em repouso, a tela estreita mostra o menu. Com rascunho, mantém a conversa. Retorno direto para v6.3.1 (0874189).

6.3.1 · Barra móvel compartilhada entre navegação e Bigode (7fe6a86). Leitura em lista até 1023 px, perfil sem chat, cabeçalho temporariamente oculto durante rolagem. Ver [Portal 6](contexto/PORTAL6.md) e conferir api/versions para implantação. Retorno para v6.3.0 sem migração.

6.3.0 · Publicada no Alwaysdata em 21/12/2026, tag v6.3.0, commit 17d88d0. Sete etapas em codex/portal-6. Limpeza concluída e desativada. Diagnóstico de Trabalhos consumido. Não repetir. Conferir versão efetiva em api/versions. [Portal 6](contexto/PORTAL6.md) reúne componentes, validações e retorno para v6.2.0 (903c433). Cabeçalho 864ed81, barra e perfil e16af08, arremessos 534a36c, Bigode 27b09a4/97ddb35, cards a0fad10, resumos d64f570, relevância 32e5cec, mapa e acessibilidade c561dc4, diagnóstico 4834b39. Preservar grids e mascote.html. Ver [automação](contexto/AUTOMACAO.md) antes de tratar resumos e [agente](contexto/AGENTE.md) antes de diagnosticar o provedor.

6.2.0 · Bigode com física e orientação local, região para carreira e oportunidades, menu móvel de hologramas, confirmação do perfil, PDF no clique e leis do Senado. Guias [Portal 6](contexto/PORTAL6.md), [agente](contexto/AGENTE.md), [automação](contexto/AUTOMACAO.md). Sem migração de esquema. Retorno para v6.1.0 (40b4bc0) preservando o banco e dados posteriores. Conferir api/versions e diagnóstico privado no host antes de afirmar disponibilidade do Gemini.

6.1.0 · Sala, IA, lista, menu, mascote, recorte de foto e relatório. Ver [Portal 6](contexto/PORTAL6.md). Sem migração de banco ou mudança de orçamento. Retorno imediato v6.0.5, 26a0224. Confirmar implantação por api/versions. Testes isolados da IA usam provedor simulado. Não presumir saldo, disponibilidade externa ou autenticação do proprietário.

6.0.5 · interação dos hologramas em `orbits.js`, `orbit-models.js` e `portal.css`. `app.js` mantém os desenhos entre abas. Retorno imediato v6.0.4, 9f34594. Consulte `api/versions` para confirmar o pacote ativo.

Comece por [Portal 6](contexto/PORTAL6.md) para sala, gestão, comentários, mascote, Trabalhos, filtros e mídia. Issue #1. Branch codex/portal-6. Referência anterior 155f5da, tag v5.0.0-japonesa.17. Migrações aditivas. Preservar snapshots e dados novos. Produção confirmada em api/versions, 6.0.0, tag v6.0.0, código 9d81ab3. Os commits de documentação posteriores não alteram o binário. Não escolher conta de proprietário por inferência. As notas da Atualização Japonesa abaixo descrevem o histórico anterior.

# Memória de continuidade

Leia primeiro `contexto/INDEX.md`, depois este arquivo e somente o guia da tarefa.
Código, testes e implantação real prevalecem sobre a documentação.

## Estado

- Produção confirmada em 16/12/2026 no Alwaysdata. **5.0.0-japonesa.17**, tag `v5.0.0-japonesa.17`, commit `0e2dff3`, build `5.0.0-japonesa.17-0e2dff3c-d1739bad`. Código integrado à main por avanço direto. Documentação posterior pode avançar sem mudar o build.
- Anterior 4.3.0, commit bd32098f6bbe30e25073eee60ae2d72d6d8da330.
- Marco anterior permanente: `seguranca/pre-atualizacao-japonesa-20261213`. Pedido “volte a como era antes” neste contexto aponta para ele. Leia [ROLLBACK](ROLLBACK.md) antes de agir.
- Backup integral privado inclui release/dependências Linux, ambiente, mídias, bases de escolas, ferramentas, credenciais e SQLite consistente. Git bundle separado preserva fonte/histórico. Nenhum segredo vai ao Git.
- Ensaio isolado: 10.277 arquivos conferidos, integridade SQLite e referências válidas, aplicação restaurada com 245 conteúdos públicos e 378 estabelecimentos em Franca. Zero chamadas externas; banco ativo intacto.
- Capturas reais anteriores em `reports/assets/antes-japonesa/`; não substituí-las por telas novas.

## Última entrega e continuidade

Publicação autorizada e concluída no serviço Node em 16/12. Catálogo com 258 itens antes e depois, 9 fichas acadêmicas e documentais, gestão com MFA e logout conferidos. A cópia pré-migração passou no ensaio de integridade e preservou 20 tabelas. Preservar a chave de e-mail, o MFA da .8 e a caixa de moderação. Consulte [operação](contexto/OPERACAO.md), [plano](ATUALIZACAO_JAPONESA.md), [contas](contexto/CONTAS.md), [agente](contexto/AGENTE.md), [hub](contexto/ACADEMIA.md), [segurança](SEGURANCA_JAPONESA.md) e [relatório](reports/Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf).

Regressão de 140 testes Node e 3 Python. Ensaio isolado no servidor com SMTP real da hospedagem para a própria caixa. Validar entrega externa e acompanhar limites e espaço. Gemini e Instagram mantiveram as configurações. Não houve consulta paga ou postagem de teste nesta implantação.

## Decisões e bloqueios

- Decisão posterior confirmada pelo proprietário: **criar contas** na Minha Sala de Aula. Leitura pública aberta; IA, salvos e envio de relatos exigem login. Substituir persistência privada local por backend SQLite, com criptografia ponta a ponta para dados privados e envio de relatos à moderação. Não há mais pendência de escolha do modelo de contas.
- Novo escopo de segurança: isolamento por usuário no backend (SQLite não tem RLS nativo), MFA, rate limiting, validação, auditoria OWASP e retestes. Conteúdos enviados deliberadamente à IA/publicação deixam o cofre privado; não chamar o banco inteiro de E2EE.
- Preservar os R$25/mês de IA e o mesmo serviço Gemini com seu controle de gastos. Instagram continua sem IA adicional.
- As cinco flags novas foram habilitadas em produção. Nada de alterar a versão estável ou restaurar um banco antigo em produção como teste.
- A reversão local não apaga publicações já enviadas à Meta nem desfaz cobranças/credenciais revogadas. Preservar e reconciliar fila, deduplicação e consumo recente antes de reativar automações.
- Há conteúdo cuja fonte só forneceu título; isso limita profundidade dos resumos. Não inventar contexto para completar respostas.
- As telas comparativas são da .16 local. A .17 acrescenta o transporte SMTP no servidor.
