# Voz do Professor — entrada rápida

Leia primeiro `docs/contexto/INDEX.md`; abra apenas o guia da área da tarefa. Não leia o repositório inteiro por padrão. Este índice é um mapa, não substitui conferir o código e o estado real da implantação.

- Portal Node.js 24 / Express / SQLite, frontend Vite + JavaScript. Produção Alwaysdata na subpasta `/voz-do-professor/`; Ameríndia é outro serviço e deve ser preservado.
- Sem contas públicas. Relatos chegam por e-mail/PDF; somente o proprietário cadastra o conteúdo autorizado.
- Nunca imprima/commite `.env`, tokens Meta/Google, senha, TOTP, cookies, bancos ou backups. `tmp/` é privado e ignorado.
- Orçamento de IA: R$ 25/mês neste portal; Instagram usa geração local sem IA extra. Não mude faturamento, escopo ou limites sem pedido.
- Publique somente após testes apropriados e build. Atualize `package.json`, raiz de `package-lock.json` e `shared/releases.js`; build limpo após commit identifica o release.
- Não reenvie operações Meta ambíguas; preserve o marco histórico, a fila e o SQLite. Não use SSH para abrir o banco ativo: o host HTTP é seu proprietário.
- Não prometa disponibilidade/segurança absoluta, ações não suportadas pela Meta, métricas retroativas ou números indisponíveis como zero.
- Não delegue tarefas sem autorização explícita do usuário.
