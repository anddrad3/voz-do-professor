# Conexão oficial do Instagram — versão 3.6.1

O site possui fila, composição JPEG com fotos autorizadas e créditos, publicação e conciliação. Isso não significa que a Meta esteja conectada. A API permanece desativada até validar as credenciais e a conta profissional `@voz.professor`.

## Etapas externas

1. Criar a conta pessoal Facebook e concluir o cadastro no Meta for Developers. Senha, verificações e aceite dos contratos são feitos pelo proprietário.
2. Criar um aplicativo para Instagram, com contato do projeto. Usar a configuração **Instagram Login**. O cadastro de desenvolvedor usa Facebook; este fluxo de integração não exige vincular uma Página Facebook ao Instagram.
3. Adicionar a própria conta profissional ao aplicativo. A documentação permite acesso padrão para contas que o responsável administra e adicionou ao aplicativo; atendimento a contas de terceiros exige acesso avançado e análise. Restrições de conta nova e verificações adicionais são determinadas pela Meta.
4. Autorizar `instagram_business_basic` e `instagram_business_content_publish`; para métricas, `instagram_business_manage_insights`. Não solicitar mensagens, comentários ou anúncios para esta finalidade.
5. Obter o token de longa duração e sua validade real. Guardar somente no servidor privado. Não enviar tokens pelo chat, repositório, URL pública ou comandos de shell gravados no histórico.
6. Confirmar identidade, permissões, leitura da cota e acesso da Meta à imagem pública. Só então ativar a fila no painel. A ativação estabelece o marco inicial: o acervo anterior não é republicado.
7. Conferir a primeira publicação realmente elegível, seu link, foto, crédito e legenda. Se não houver publicação nova após o marco, aguardar a rotina editorial, sem alterar datas para forçar conteúdo histórico.

## Instalação privada e renovação

`INSTAGRAM_CREDENTIALS_PATH` aponta para arquivo privado compartilhado, fora de `dist`, `public` e das pastas de release. A configuração gerenciada prevalece sobre o token antigo em variáveis; arquivo ausente, inválido ou vencido não usa silenciosamente uma credencial alternativa.

O utilitário `scripts/instagram-connect.mjs` recebe por **stdin** um JSON com `token`, `userId` e `expiresIn`. Executar na pasta da release, com a configuração privada carregada. Ele verifica pela API que a credencial pertence à conta profissional correta antes de gravar. Não imprime a credencial, não ativa a fila e não publica. Reiniciar o serviço após a primeira instalação para carregar a conexão.

A renovação ocorre nos últimos sete dias de validade, somente com token válido e com pelo menos 24 horas. Salva a credencial atomicamente com permissão 0600. A nova credencial é usada imediatamente e persiste após reinícios e deploys. Em caso de falha, a nova tentativa ocorre após seis horas, com intervalo gravado antes da chamada; a mensagem do provedor não é registrada. Uma autorização revogada ou já vencida exige reconexão humana.

A rotina de renovação também funciona quando o envio está pausado: pausar publicações não equivale a revogar a conexão. Não há chamadas Gemini nesse processo. O painel exibe estado e validade, sem expor o token.

## Validação

Testes locais cobrem rotação e reinício, uso imediato pelo cliente Meta, expiração com bloqueio antes da rede, falha de renovação com intervalo persistente, arquivo inválido e ausência de token nas respostas de estado. A validação real com a Meta continua dependente das etapas externas acima.

## Documentação consultada

- [Criar aplicativo Instagram](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app)
- [Instagram Login, acesso padrão e renovação](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login)
- [Publicação de conteúdo](https://developers.facebook.com/documentation/instagram-platform/content-publishing)

Conferido em 22/11/2026. As telas e exigências de verificação podem variar por conta; seguir o fluxo oficial apresentado, sem prometer aprovação.
