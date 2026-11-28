# Conexão oficial do Instagram — versão 3.6.2

O site possui fila, JPEG 1080 × 1350, fotos autorizadas com créditos, legenda com fonte, publicação e conciliação. Isso não significa que a Meta esteja conectada: a automação permanece desativada até validar a autorização de `@voz.professor` e ativar a fila.

## Fluxo atual para aplicativos novos

Em novembro de 2026, a tela da Meta passou a exigir **Login unificado** para este aplicativo, substituindo a orientação de Instagram Login da versão 3.6.1. O aplicativo Voz do Professor e o portfólio foram criados pelo proprietário. A configuração e autorização da conta ainda precisam ser concluídas.

1. Usar o aplicativo Meta com o caso de uso de Instagram e seu portfólio empresarial. Não contratar anúncios.
2. Preparar configuração com conta Instagram e acesso de usuário do sistema. Solicitar publicação (`instagram_content_publish`), identificação (`instagram_basic`) e, para estatísticas, `instagram_manage_insights`. A Meta documenta `instagram_manage_messages` como dependência do fluxo unificado; revisar a tela antes de autorizar. O portal não implementa leitura de mensagens. Remover anúncios e comentários opcionais.
3. A configuração define a validade. Para execução contínua pode ser selecionada a opção Nunca, com confirmação do proprietário. Isso não impede revogação pela Meta ou pelo titular.
4. Adicionar a conta profissional como testador e aceitar o convite no Instagram. Concluir a autorização oficial. Senha, verificações, termos e concessão final de acesso ficam com o proprietário. Acesso padrão permite contas próprias atribuídas ao aplicativo; contas de terceiros exigem análise e acesso avançado.
5. Confirmar a validade real, os identificadores e as permissões. Instalar o token somente no servidor privado; nunca no chat, GitHub, frontend ou histórico de comandos.
6. Conferir conta e cota, reiniciar o serviço e ativar a fila. A ativação cria o marco inicial: publicações anteriores não serão enviadas. A primeira postagem real precisa ser conferida após chegar conteúdo novo elegível.

## Instalação privada

`INSTAGRAM_CREDENTIALS_PATH` deve apontar para arquivo fora de `public`, `dist` e releases, com permissão 0600. O utilitário `scripts/instagram-connect.mjs` recebe JSON por stdin, nunca argumento de linha de comando: `token`, `userId`, `expiresIn`, `mode`, `businessId` e `configId`. Não imprime credenciais nem ativa a fila.

Para `mode: unified`, o token é enviado a `graph.facebook.com/v27.0`. A instalação verifica a conta em `/me/assigned_instagram_accounts`, compara `client_business_id` e consulta a cota. `expiresIn: 0` é permitido exclusivamente para configuração unificada cuja validade Nunca foi efetivamente confirmada na Meta; não inventar uma validade para token de teste. O identificador da configuração não é segredo. Se houver expiração, informar o prazo real.

A credencial unificada não usa a renovação antiga de Instagram Login. Erro OAuth 190 marca a conexão revogada, persiste o bloqueio e interrompe chamadas até nova autorização. O painel exibe estado e validade sem o segredo. Tokens legados com prazo continuam renovados nos sete dias finais, com intervalo persistente de seis horas após falha.

## Custos e limites

O portal foi autorizado a usar até R$ 25 mensais de IA. `AI_BUDGET_PERIOD=monthly` substitui o teto acumulado anterior de teste; configurações antigas continuam com proteção acumulada. A reserva mensal usa margem contábil de R$ 8/US$ e bloqueia antes das chamadas. Não é fatura, garantia cambial ou medição de outros projetos. Os controles e saldo do Google continuam necessários. Não habilitar recarga automática.

Instagram reutiliza resumos e fotos autorizadas, sem chamada adicional de IA, anúncios ou assinatura de agendador. Usa a hospedagem já existente; não há contratação adicional nesta implementação. Quotas e condições de acesso da Meta continuam aplicáveis.

## Documentação oficial

- [Configuração com Login unificado](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/get-started)
- [Autenticação e armazenamento](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/authentication)
- [Permissões](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login/permissions)
- [Publicação](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

Testes cobrem conta atribuída, host correto, expiração, revogação persistente, proteção de segredo, orçamento mensal e histórico da fila. Testes simulados não substituem autorização e publicação real na Meta.
