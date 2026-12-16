# Restauração — antes da Atualização Japonesa

## Identificação inequívoca

“Volte a como era antes da Atualização Japonesa” ou “volte a como era antes”, no contexto desta atualização, aponta para:

- Versão **4.3.0**.
- Commit `bd32098f6bbe30e25073eee60ae2d72d6d8da330`.
- Tag permanente **`seguranca/pre-atualizacao-japonesa-20261213`**, publicada no GitHub.
- Release anterior `/home/amerindia/apps/voz-do-professor/releases/20261212-v430`.
- Build `4.3.0-bd32098f-f6e8e342`.

Não reescrever main nem mover a tag de segurança. Fazer branch de restauração e novos commits quando necessário. O pedido autoriza recuperar a versão; antes de substituir dados, preservar os dados mais recentes separadamente e explicar qualquer conflito que exija escolha.

## Artefatos privados (nunca commitar)

Diretório primário local: `C:/Users/dante/.codex/private/voz-professor/pre-japonesa-20261213/`.

- `runtime.tar.gz.enc`: arquivo integral cifrado; SHA256 `b9ddc235996b062877f51a58c9845a429ba6977a60f2004be233aaa5141fef80`.
- `runtime.tar.gz`: original privado, 183.871.422 bytes; SHA256 `1de573d5b42b63524a82a32b79bf7193bf976cc4f1e6730c657a402af42a20a6`.
- `source-history.bundle`: histórico completo do código; validado por `git bundle verify`.
- `provider-site.json`, `provider-job.json`: parâmetros do serviço e agendamento, extraídos da interface existente sem alteração.
- Chave privada do envelope em `C:/Users/dante/.codex/private/voz-professor/backup-private.pem`, fora da hospedagem. Não exibir seu conteúdo nem copiá-la junto do arquivo cifrado para destinos públicos.
- Segunda cópia do envelope e bundle: `C:/Users/dante/OneDrive/Documentos/Backups Voz do Professor/pre-japonesa-20261213/`. Hash do envelope conferido. A presença nessa pasta **não comprova sincronização na nuvem**.
- No servidor: `shared/backups/pre-japonesa-20261213/public.sqlite` e `environment.original.env`, privados. A cópia SQLite foi produzida por `VACUUM INTO` pelo próprio host HTTP. Não abrir o banco ativo via SSH.

O tar inclui release/dependências Linux, ambiente original, mídias, Instagram, arquivos privados, FFmpeg/trilha e bases escolares, além do snapshot SQLite e manifesto de hashes. O bundle preserva fonte/frontend/histórico não presentes no release. Não inclui a instalação do sistema operacional do provedor; Node24 é uma dependência externa declarada. Binários Linux de dependências estão preservados; o ensaio Windows usa as mesmas versões travadas.

## Procedimento seguro

1. Consultar este documento, `AI_MEMORY.md`, estado Git/implantação e pedir esclarecimento somente se houver ambiguidade entre marcos.
2. Fazer **novo** backup consistente do estado atual pelo host HTTP, com mídias e configurações. Registrar hashes. Preservar todos os dados criados depois do marco, inclusive trabalhos, contas eventualmente criadas, relatórios, fila Meta e consumo de IA. Nunca sobrescrever o único exemplar de um banco.
3. Pausar automações e encaminhamentos externos durante a troca. Documentar o estado dos timers, tarefa 36421 e serviço1091094. Não tocar no serviço Ameríndia1088593.
4. Verificar hash do envelope. Usar `node scripts/recovery/archive-crypto.mjs recover ARQUIVO_CIFRADO CHAVE_PRIVADA DESTINO_NOVO.tar.gz`. O comando não sobrescreve destino existente e rejeita adulteração antes de disponibilizar o arquivo final.
5. Rodar `python scripts/recovery/verify-runtime.py DESTINO_NOVO.tar.gz --rehearsal PASTA_PRIVADA_NOVA --report RELATORIO_PRIVADO.json`. Confere todos os arquivos regulares e SQLite. A extração de ensaio exclui credenciais e dependências nativas Linux. Não é um comando de implantação.
6. Recuperar fonte com checkout da tag em uma pasta/branch nova, ou `git clone source-history.bundle PASTA_NOVA` e checkout do commit. Conferir commit, package-lock, arquivos e build. Não executar `reset --hard` sobre trabalho não preservado.
7. Para implantar, preparar novo release privado Linux, dependências travadas, ambiente e arquivos compartilhados a partir do arquivo autenticado. Inspecionar caminhos e links do tar; nunca extrair diretamente por cima da produção. Conservar permissões restritas (diretórios privados700, segredos600). Conferir MANIFEST.json contra arquivos recuperados.
8. Decidir compatibilidade do banco: retorno apenas de código pode preservar dados recentes se as migrações forem aditivas e testadas. Para restauração exata, usar snapshot anterior **em caminho novo**, conservar snapshot recente e documentar reconciliação. Só trocar o apontamento do banco com o host HTTP parado; não copiar banco ativo/WAL por SSH. Reiniciar invalidando sessões quando necessário.
9. Reconciliar livro de gastos/limites e fila/histórico Meta com eventos posteriores ao marco antes de reativar automações. Nunca voltar o consumo a zero nem reenviar itens com estado ambíguo. Publicações externas já enviadas não são desfeitas pelo rollback.
10. Testar release isolado sem tokens ativos/timers/chamadas externas; validar conteúdo, escolas, mídia, admin/MFA, assets/subpasta e versão. Depois trocar `current` atomicamente e reiniciar somente1091094. Conferir `/api/versions`, páginas e APIs, permissões e erros. Preservar a versão substituída até validação.
11. Documentar resultado, snapshots preservados, commit/tag e atualizações no GitHub. Reativar agendamentos apenas com deduplicação e limites atuais reconciliados.

## Configuração externa registrada

- Alwaysdata site1091094, Node major24, comando `node --max-old-space-size=96 server/index.js`, diretório `apps/voz-do-professor/current`, endereço `amerindia.alwaysdata.net/voz-do-professor`.
- Porta atribuída pelo provedor8100, bindIPv6; hot restart não suportado. Ambiente da interface vazio; `.env` é carregado pelo projeto.
- Tarefa36421: acesso HTTPS a `/voz-do-professor/api/health`, cron `*/15 * * * *`, ativa. Rotinas de conteúdo e Meta continuam internas ao aplicativo.
- Usar os arquivos privados provider-*.json para demais campos. Nenhuma configuração do provedor foi alterada nesta coleta.

## Teste realizado e limites reais

Ensaio em cópia privada: 10.277 arquivos SHA256; SQLite `integrity_check=ok`, sem violações de FK; aplicação **4.3.0** iniciou e respondeu com245 publicações,378 estabelecimentos em Franca, assets e imagens, painel disponível e API administrativa bloqueada sem autenticação. Nenhuma chamada externa ou substituição de banco ativo. Envelope testado com recuperação, adulteração e destino existente.

Esse teste valida a recuperação do aplicativo/dados, não a disponibilidade futura do provedor. A expiração/revogação de tokens, faturamento já ocorrido e publicações externas não podem ser desfeitos por backup. Renovações autorizadas de credenciais podem ser necessárias. Não prometer reversão de atos externos nem apagar dados posteriores para ocultar esses limites.

## Regressão com o novo modelo de dados
`node --test tests/restore-japanese.test.js` usa somente segredos de teste e um SQLite efêmero. Compara o estado cifrado de um cofre na cópia restaurada com um valor posterior no original. Reabre a cópia com a migração idempotente e valida integridade, chaves e decifragem. Nunca utilizar esse teste para trocar o SQLite em produção. Ao reverter depois de uma implantação, preservar também as novas tabelas member_* e academic_*, members, a caixa de moderação e a chave externa do MFA em local privado. Invalidar sessões no ambiente reativado.

## Preparação 5.0.0-japonesa.8
A referência segue em 4.3.0. Em 16/12/2026, ensaio local adicional abriu uma cópia de teste do banco novo com o código da tag original, validou saúde, catálogo, integridade e chaves estrangeiras, reabriu a cópia com o código novo e recuperou o cofre. Isso não torna as contas acessíveis pela interface antiga. Antes de voltar, copiar também os segredos de MFA, envelope de moderação, confirmações dos membros, tabelas novas e fila atual. O código velho não conhece os recursos da prévia. Não restaurar o banco anterior sobre o atual.

## Publicação da .17 em 16/12/2026

O marco anterior continua sendo a 4.3.0. O código da primeira implantação japonesa recebe a tag v5.0.0-japonesa.17, commit 0e2dff3. O release anterior permanece em 20261212-v430. Antes da troca, preservar também o estado mais recente, inclusive contas, chaves de MFA, moderação e MEMBER_MAIL_KEY. Nunca reutilizar um snapshot antigo no lugar dos dados recentes sem reconciliar diferenças.

O snapshot imediatamente anterior à migração da .17 foi gerado pelo host HTTP em shared/backups/pre-jp17-20261216/public.sqlite. A cópia privada local publicacao-jp17/pre17.sqlite.gz.enc passou na decifragem e na migração isolada com integridade e chaves estrangeiras válidas, sem alteração nas 20 tabelas existentes. O diferencial diff.tar.gz.enc na mesma pasta requer a base migracao-20261216/assets-20261216.tar.gz.enc. Conferir o manifesto local para recuperar apenas arquivos vigentes. O diferencial inclui o ambiente das duas versões. A versão integral de 13/12 permanece preservada separadamente.
