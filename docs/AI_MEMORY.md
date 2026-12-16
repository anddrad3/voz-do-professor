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

## Preparação de publicação · .8
O proprietário autorizou publicar após os testes. Conferir o manifesto online antes de concluir a troca. Ativação e caixa no módulo japanese-launch.js, teste HTTPS com perfis separados e rejeição de envelope inválido. O código de abertura da caixa é exclusivo do proprietário, protegido pelo Windows. Nunca imprimir frases ou arquivos de chaves. Ver [contas](contexto/CONTAS.md).

### Estado de implantação 16/12
Pacote 5.0.0-japonesa.8 do commit 9c74ae0, build 5.0.0-japonesa.8-9c74ae0b-85ee874c, validado no diretório releases/20261216-jp8, sem apontar current. Passaram CI 49767647392, 134 testes Node, 3 Python, fluxo Chrome e ensaio na hospedagem com banco em memória. Se o painel recusar Google (403 Invalid token), autenticar antes da troca. Conferir primeiro /api/versions e readlink current para saber se a etapa já foi concluída. O pacote .8 foi substituído como candidato pela revisão .9 abaixo. Seguir contexto/OPERACAO.md. Não regenerar chaves nem usar a frase do usuário em ferramentas.

## Revisão visual .9 · 16/12/2026
Nova mascote em src/modules/agent-mascot.js com bigode, sem barba, tom de pele mais claro, lentes retangulares sem aro e metal prateado. Texto em src/modules/agent.js. Preservar a identificação de IA. Ensaio em Chrome nas larguras 390 e 1280, claro e escuro. Esta revisão substitui a .8 como candidata à publicação. Não recriar o par de chaves, a frase ou o envelope da .8.

Candidata atual **5.0.0-japonesa.9-b753551f-71540d28**, commit b753551, CI 49768798809 aprovado, 134 testes Node + 3 Python e ensaio no Alwaysdata em memória passaram. Preparada em releases/20261216-jp9, com marcador verified-local. No último teste público 4.3.0 ainda estava ativa. Próxima etapa depende da sessão no painel da hospedagem para reinício controlado.
