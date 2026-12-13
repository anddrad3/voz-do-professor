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

Plano e estados por módulo em [ATUALIZACAO_JAPONESA](ATUALIZACAO_JAPONESA.md). Concluir módulo de segurança/documentação; depois agente/mascote, concursos e narrativa pública de estatísticas. Cada etapa exige teste, commit e push da branch.

## Decisões e bloqueios

- O site atual **não tem contas públicas**. Está pendente a escolha do proprietário entre contas de pesquisadores moderadas e cadastro mediado por e-mail. Não inferir consentimento para criar autenticação pública; avançar nos módulos independentes.
- Preservar os R$25/mês de IA e o mesmo serviço Gemini com seu controle de gastos. Instagram continua sem IA adicional.
- Novos módulos começam desligados por padrão. Nada de alterar a versão estável ou restaurar um banco antigo em produção como teste.
- A reversão local não apaga publicações já enviadas à Meta nem desfaz cobranças/credenciais revogadas. Preservar e reconciliar fila, deduplicação e consumo recente antes de reativar automações.
- Há conteúdo cuja fonte só forneceu título; isso limita profundidade dos resumos. Não inventar contexto para completar respostas.
- Relatório final PDF e módulos funcionais **ainda pendentes**. Não apresentar a etapa de preparação como atualização concluída.
