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

Prévia .7 corrige importação, preserva notícias fora do catálogo, testa o isolamento de contas e mantém preferências do aparelho após sair. Ver [contas](contexto/CONTAS.md). Último marco comparado **5.0.0-japonesa.7** (73d950d). Ensaio HTTPS local em 2836a33. [Plano por módulo](ATUALIZACAO_JAPONESA.md), [contas e cofre](contexto/CONTAS.md), [agente e concursos](contexto/AGENTE.md), [hub, fontes e grafo](contexto/ACADEMIA.md), [segurança](SEGURANCA_JAPONESA.md). Impacto público com análise detalhada preservada. 134 testes Node, 3 Python e jornada em Chrome isolado passaram. [Relatório de prévia](reports/Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf) e [fonte editável](reports/ATUALIZACAO_JAPONESA_ANTES_E_DEPOIS.md) com telas reais da cópia isolada.

Antes da liberação, validar HTTPS, MFA, orçamento, integrações externas e restauração na homologação. Provisionar chave de MFA fora do site e configurar a caixa cifrada pelo proprietário, sem transferir a frase. Cada etapa exige teste, commit e push da branch.

## Decisões e bloqueios

- Decisão posterior confirmada pelo proprietário: **criar contas** na Minha Sala de Aula. Leitura pública aberta; IA, salvos e envio de relatos exigem login. Substituir persistência privada local por backend SQLite, com criptografia ponta a ponta para dados privados e envio de relatos à moderação. Não há mais pendência de escolha do modelo de contas.
- Novo escopo de segurança: isolamento por usuário no backend (SQLite não tem RLS nativo), MFA, rate limiting, validação, auditoria OWASP e retestes. Conteúdos enviados deliberadamente à IA/publicação deixam o cofre privado; não chamar o banco inteiro de E2EE.
- Preservar os R$25/mês de IA e o mesmo serviço Gemini com seu controle de gastos. Instagram continua sem IA adicional.
- Novos módulos começam desligados por padrão. Nada de alterar a versão estável ou restaurar um banco antigo em produção como teste.
- A reversão local não apaga publicações já enviadas à Meta nem desfaz cobranças/credenciais revogadas. Preservar e reconciliar fila, deduplicação e consumo recente antes de reativar automações.
- Há conteúdo cuja fonte só forneceu título; isso limita profundidade dos resumos. Não inventar contexto para completar respostas.
- O relatório compara a prévia. Atualizar imagens, evidências e PDF depois da homologação.

## Candidata .15 · 16/12/2026

Mascote da .9 com o sombreado original e sem o traço marrom abaixo do bigode (e1a0f3f). [Guia](contexto/AGENTE.md). A .8 introduziu ativação transacional, MFA e caixa cifrada. Preservar chaves e frase privada de moderação.

O proprietário pausou o acesso ao Alwaysdata e dispensou o contato com suporte. A mascote da .12 foi testada localmente em dois tamanhos e dois temas. Nenhuma migração contratada ou iniciada. Aguardar nova orientação antes de acessar o provedor ou trocar a implantação. Ver [operação](contexto/OPERACAO.md).

Cópia privada adicional em migracao-20261216, com snapshot de 16/12 às 08h45 UTC e arquivos. Abertura isolada com .10 e .11 preservou os registros das 20 tabelas originais. Antes de qualquer mudança de servidor, reconciliar dados posteriores, custos e fila do Instagram. Manter rotinas desligadas na cópia até confirmar que apenas uma instância poderá executar as tarefas. A 4.3.0 permanece referência para restauração.

.13 · Cadastro confirmado e redefinição por e-mail, indicador de senha e pesquisa no cabeçalho. SMTP real ainda não provisionado.

.14 · Seleção de trechos de editais, comparação de formação e OCR local de impressos em português com revisão antes de enviar à IA.

.15 · Foto pública opcional, revisão de perfil, cópia PDF para leitura e sugestões de referências conferidas antes da publicação.
