# Migração do Voz do Professor para a HostGator

## Preparação em 26/12/2026

O serviço ativo continua no Alwaysdata, v6.3.4, commit `31153a5`. Esta etapa não muda a produção. Confirmar plano, domínio, acesso e recursos antes de implantar. Ameríndia é independente e deve permanecer intacto.

A cópia periódica cifrada aberta em memória passou em `integrity_check` e `foreign_key_check`. O fator do proprietário existe. A frase protegida no Windows abriu a chave de moderação da cópia sem ler relatos. A aplicação, a configuração privada, os arquivos de mídia, o Radar e as ferramentas foram copiados em partes cifradas e verificados fora do Git. Essa cópia é preliminar. Com a origem ativa, ela não representa o estado final.

## Compatibilidade do Plano M

O Portal do Cliente mostra o Plano M compartilhado e nenhum VPS. Não há autorização para novos gastos. A [tabela da HostGator](https://suporte.hostgator.com.br/hc/pt-br/articles/30811116692115-Quais-s%C3%A3o-as-compatibilidades-da-HostGator) não oferece servidor Node.js nesse plano. A opção Passenger no cPanel não comprova suporte a Node 24. O [intervalo mínimo do cron](https://suporte.hostgator.com.br/hc/pt-br/articles/30814729836435-Como-funciona-um-trabalho-cron) é 15 minutos. Não executar serviços persistentes no plano compartilhado.

Na versão de teste para o domínio próprio, usar a origem HTTPS sem subpasta em `PUBLIC_ORIGIN` e `ADMIN_ORIGIN`, `BASE_PATH` vazio e `VITE_BASE_PATH=/`. Gerar o guia com a mesma origem. O relatório estatístico usa a origem do navegador e a base da compilação. Conferir separadamente a fila anterior e os links já publicados.

O adaptador opcional de envio usa `MEMBER_MAIL_PROVIDER=hostgator`, `MEMBER_MAIL_FROM` de uma conta cPanel, `MEMBER_MAIL_SMTP_HOST` do servidor brasileiro do plano e `MEMBER_MAIL_SMTP_PASSWORD` exclusiva dessa caixa, TLS na porta 465. Preservar a chave de associação de e-mails. A validação local da configuração não comprova entrega. Não reutilizar senhas de outros serviços.

## Ensaio isolado

1. Validar Node.js 24 persistente, SQLite local gravável, Python, FFmpeg, bibliotecas nativas, HTTPS, armazenamento privado fora da raiz pública e reinício automático. Conferir a compatibilidade das dependências com o destino. Não substituir outros sites ou zonas DNS.
2. Restaurar uma cópia privada em pasta vazia. Preservar chaves de MFA, e-mail, backup, credenciais e a caixa cifrada existente. Não executar a configuração inicial de TOTP, limpeza ou diagnóstico. Preservar a chave privada de backup fora da hospedagem.
3. Bloquear saídas externas durante o ensaio. Usar `createApp` em processo isolado sem iniciar os agendadores. Apenas definir `AUTO_SYNC=false` não impede `instagram.start()` de tentar renovar credenciais e consultar a Meta.
4. Rever `BASE_PATH`, `VITE_BASE_PATH`, `PUBLIC_ORIGIN`, `ADMIN_ORIGIN`, cookies, proxy HTTPS, caminhos de armazenamento, socket, pastas de cópia e ferramentas. Conferir endereços no guia, relatório estatístico, integração de imagens, ponte administrativa, fila pendente, links públicos e perfis externos. A mudança de domínio não carrega preferências locais e sessões do navegador.
5. A recuperação de conta usa SMTP do Alwaysdata. Preparar e validar o remetente no destino sem trocar a chave dos endereços dos membros. Conferir entrega e recuperação em conta de teste. Não desativar recursos compartilhados com o Ameríndia.

## Troca e retorno

1. Suspender entradas e rotinas da origem, esperar operações em andamento e registrar o estado da fila. Gerar a cópia final consistente pelo processo proprietário ou após parada confirmada. Nunca abrir SQLite ativo por SSH. Sincronizar também as alterações nos arquivos e credenciais até a parada.
2. Verificar hashes e integridade do banco e dos arquivos. Comparar todas as tabelas antes da primeira escrita, inclusive somas de visualizações e pesquisas, contas, fatores, relatos, metadados, publicações, métricas, orçamento, histórico e fila. Tratar o Radar separadamente.
3. Testar acesso HTTPS, links, catálogo, mídia, Radar, login com o autenticador existente, moderação, cópias cifradas e recuperação. Validar o domínio efetivo e a versão em `api/versions`. Ativar um único executor de rotinas. Não repetir publicações de resultado incerto.
4. Se falhar antes da abertura, restaurar o tráfego na origem e reativar somente seus agendadores. Se o destino já aceitou alterações, congelá-lo e preservar os dados novos antes de reconciliar e voltar. Não restaurar a cópia preliminar sobre dados posteriores.
5. Somente após a validação completa e uma restauração de prova fora da origem, retirar serviço, tarefa de saúde e arquivos exclusivos do Voz no Alwaysdata. Conferir o Ameríndia antes e depois. Não excluir conta, raiz compartilhada, DNS, e-mail ou recursos do outro projeto.
