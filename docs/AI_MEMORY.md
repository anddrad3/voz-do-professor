# Memória de continuidade

Leia primeiro `contexto/INDEX.md`, depois este arquivo e somente o guia da tarefa.
Código, testes e implantação real prevalecem sobre a documentação.

## Estado

- Produção estável: **4.3.0**, commit `bd32098f6bbe30e25073eee60ae2d72d6d8da330`, build `4.3.0-bd32098f-f6e8e342`.
- Em desenvolvimento: **Atualização Japonesa**, branch `codex/atualizacao-japonesa`. Não confundir branch com versão publicada.
- Marco anterior permanente: `seguranca/pre-atualizacao-japonesa-20261213`. Pedido “volte a como era antes” neste contexto aponta para ele. Leia [ROLLBACK](ROLLBACK.md) antes de agir.
- Backup integral privado inclui release/dependências Linux, ambiente, mídias, bases de escolas, ferramentas, credenciais e SQLite consistente. Git bundle separado preserva fonte/histórico. Nenhum segredo vai ao Git.
- Ensaio isolado: 10.277 arquivos conferidos, integridade SQLite e referências válidas, aplicação restaurada com 245 conteúdos públicos e 378 estabelecimentos em Franca. Zero chamadas externas; banco ativo intacto.
- Capturas reais anteriores em `reports/assets/antes-japonesa/`; não substituí-las por telas novas.

## Próximas etapas

Plano e estados por módulo em [ATUALIZACAO_JAPONESA](ATUALIZACAO_JAPONESA.md). Backend de [contas](contexto/CONTAS.md) e [agente](contexto/AGENTE.md) em desenvolvimento. Prévia japonesa.2 integra cadastro, cofre, fila, agente e mascote. Fluxo local validado em Chrome. Consulte [segurança](SEGURANCA_JAPONESA.md). Prévia .3 integra o impacto público e guarda capturas da cópia isolada em reports/assets/depois-japonesa. A prévia .4 traz [hub e acervo](contexto/ACADEMIA.md). A prévia .5 integra mapa e contexto de pesquisa, com IA externa pendente de validação. Prévia .6 com cartões de concursos e ensaio adicional de recuperação por conta. 130 testes Node e fluxo Chrome local passaram. Comparativo em preparação. Cada etapa exige teste, commit e push da branch.

## Decisões e bloqueios

- Decisão posterior confirmada pelo proprietário: **criar contas** na Minha Sala de Aula. Leitura pública aberta; IA, salvos e envio de relatos exigem login. Substituir persistência privada local por backend SQLite, com criptografia ponta a ponta para dados privados e envio de relatos à moderação. Não há mais pendência de escolha do modelo de contas.
- Novo escopo de segurança: isolamento por usuário no backend (SQLite não tem RLS nativo), MFA, rate limiting, validação, auditoria OWASP e retestes. Conteúdos enviados deliberadamente à IA/publicação deixam o cofre privado; não chamar o banco inteiro de E2EE.
- Preservar os R$25/mês de IA e o mesmo serviço Gemini com seu controle de gastos. Instagram continua sem IA adicional.
- Novos módulos começam desligados por padrão. Nada de alterar a versão estável ou restaurar um banco antigo em produção como teste.
- A reversão local não apaga publicações já enviadas à Meta nem desfaz cobranças/credenciais revogadas. Preservar e reconciliar fila, deduplicação e consumo recente antes de reativar automações.
- Há conteúdo cuja fonte só forneceu título; isso limita profundidade dos resumos. Não inventar contexto para completar respostas.
- Relatório final PDF e demais módulos **ainda pendentes**. Não apresentar a etapa de preparação como atualização concluída.
