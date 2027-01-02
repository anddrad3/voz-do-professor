# Voz do Professor — entrada rápida

Leia primeiro `docs/contexto/INDEX.md`; abra apenas o guia da área da tarefa. Não leia o repositório inteiro por padrão. Este índice é um mapa, não substitui conferir o código e o estado real da implantação.

Durante a Atualização Japonesa, leia também `docs/AI_MEMORY.md`. Plano modular em `docs/ATUALIZACAO_JAPONESA.md`; qualquer pedido de voltar à versão anterior exige `docs/ROLLBACK.md`, preservação dos dados novos e conferência da tag permanente. Trabalhe na branch exclusiva; não publique módulos não testados.

- Produção em https://vozdoprofessor.com.br/ no Plano M da HostGator, Python CGI + SQLite, frontend Vite e JavaScript. Consulte docs/contexto/MIGRACAO-HOSTGATOR.md e hosting/plan-m. Node.js 24 e Express permanecem na referência local. Render Free gera Reels. O site e a tarefa do Voz foram retirados do Alwaysdata. O endereço antigo deixou de redirecionar. Não alterar o Ameríndia.
- Produção via api/versions. Confira a versão instalada e o ponto anterior no início de docs/AI_MEMORY.md. A última versão Node ativa foi 6.3.4 (31153a5). Desde a troca de servidor, parar gravações e preservar e conciliar dados novos antes de qualquer retorno. Não reativar o banco antigo diretamente. Resumos têm restauração própria em docs/contexto/AUTOMACAO.md. Portal 6 em codex/portal-6, guia docs/contexto/PORTAL6.md. Versão anterior 5.0.0-japonesa.17, commit 0e2dff3. A 4.3.0 é o marco de restauração. Contas pela Minha Sala de Aula: leitura aberta, uma pergunta visitante desde a 6.5.0, login para continuar na IA/salvos/envio de relatos e moderação pelo proprietário. Preserve as chaves de e-mail, MFA e moderação. O histórico do código publicado está na main e na branch exclusiva.
- Nunca imprima/commite `.env`, tokens Meta/Google, senha, TOTP, cookies, bancos ou backups. `tmp/` é privado e ignorado.
- Orçamento de IA: R$ 25/mês neste portal; Instagram usa geração local sem IA extra. Não mude faturamento, escopo ou limites sem pedido.
- Publique somente após testes apropriados e build. Atualize `package.json`, raiz de `package-lock.json` e `shared/releases.js`; build limpo após commit identifica o release.
- Não reenvie operações Meta ambíguas; preserve o marco histórico, a fila e o SQLite. Não use SSH para abrir o banco ativo: o host HTTP é seu proprietário.
- Não prometa disponibilidade/segurança absoluta, ações não suportadas pela Meta, métricas retroativas ou números indisponíveis como zero.
- Não delegue tarefas sem autorização explícita do usuário.

## Nota 10
Consulte docs/NOTA-10.md. Localidade do cadastro ou perfil nunca determina conteúdo nem preenche filtros. Selo I.A e toque longo para brincar. Sem modal de termos. Contadores exigem aceite da versão na conta. Exemplos de relatos são exclusivos de teste. Matheus aprovou os termos de 30/12/2026 e a implantação 6.7.8. Novos textos exigem nova revisão. A aprovação não inclui os rascunhos editoriais.

Para validar o frontend da raiz, use VITE_BASE_PATH=/ antes do build. Rode scripts/test-nota-10.mjs com Chrome e usuários sintéticos. O pacote com páginas usa --site e tmp/hostgator/root-portal. Não confunda o selftest sem --site com uma instalação. A fila em tmp/revisao não pertence ao pacote.

## Conta e IA
Consulte docs/contexto/CONTA-E-IA.md e docs/contexto/ARQUITETURA.md. Não vincule o painel a perfis. Matheus confirmou acesso à gestão e aprovou o texto de moderação e a publicação da 6.8.1 após testes em 01/01/2027. Preserve a chave da moderação v2 independentemente do banco. Em 01/01/2027 Matheus aprovou o aviso da recuperação e publicação após testes. Fase 3 exige conferir a entrega real em três provedores. Preservar a chave de e-mail e a verificação de segundo fator. Matheus confirmou recuperação no celular e aprovou o texto da fase 4 e a publicação após testes em 02/01/2027. Nenhuma limpeza de contas sem nova contagem e autorização específica.
