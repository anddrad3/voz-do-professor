# Nota 10 · desenvolvimento em codex/portal-6

Matheus aprovou os termos de 30/12/2026 e a implantação da versão 6.7.8. Publicada na HostGator no mesmo dia, às 21h42 de Brasília. Consulte o [registro da instalação e retorno](contexto/MIGRACAO-HOSTGATOR.md).

Próxima etapa editorial · revisar a linguagem simples, os títulos e os resumos da fila privada. A aprovação dos termos não autoriza publicar os 185 rascunhos.

## Fases

- 1 · 6.7.0 · Primeiro toque, região e privacidade. Ver CHANGELOG.md e testes.
- 2 · 6.7.1 · Cadastro, segurança e Minha Sala de Aula. Ver CHANGELOG.md e testes.
- 3 · 6.7.2 · Leitura e conversa com o Bigode. Ver CHANGELOG.md e testes.
- 4 · 6.7.3 · Relatos da comunidade. Ver CHANGELOG.md e testes.
- 5 · 6.7.4 · Revisão editorial. Ver CHANGELOG.md e testes.
- 6 · 6.7.5 · Trabalhos e mapa de escolas. Ver CHANGELOG.md e testes.
- 7 · 6.7.6 · Navegação, leitura e compartilhamento. Ver CHANGELOG.md e testes.
- 8 · 6.7.7 · Acessibilidade e validação. Ver CHANGELOG.md e testes.
- 9 · 6.7.8 · Guia do portal e histórico. Ver CHANGELOG.md e testes.

## Cadastro e sessão

O valor registration validado contra public/data/municipios.json é guardado separadamente em metadata, por registro de conta. Não faz parte do perfil privado cifrado. Somente a sessão da própria conta recebe a localidade. Relatórios retornam totais atuais, sem cruzar com filtros, e juntam grupos menores que cinco em Outras. A exclusão regular da conta também retira a chave. Contas anteriores podem preencher depois. Termos 2026-12-30 aprovados e acessíveis em [Transparência](https://vozdoprofessor.com.br/#/termos) e no cadastro. QR gerado no navegador com qrcode, sem chamadas externas. Não capture a tela de ativação.

Verificação de gestos em Chromium com toque emulado a 360 e 390 px. Falta conferir Safari e Android físicos. O código de e-mail é testado por transporte simulado.

Testes de relatos em duas camadas. O navegador verifica 50 temas, criptografia antes do POST, mural, leitura, áudio simulado, favorito e citação com dados sintéticos. Os contratos HTTP testam aprovação e retirada em banco isolado. Nunca copiar a demonstração HTML para public ou dist.

## Revisão editorial

Execute node scripts/revisao-editorial.mjs CATALOGO.json PROPOSTAS.json com os arquivos privados, fora de public. Guarde as saídas em tmp/revisao. Não há rota de publicação na ferramenta. Confira fonte, revisão, datas e ementa antes da aprovação individual. No recorte de 199 itens, foram preparados 105 resumos e 80 fichas de legislação. A BNCC e uma matéria da Agência Brasil cadastrada como legislação exigem classificação e fonte antes de redigir. Uma ementa isolada não atesta vigência.

## Evidências de qualidade · 30/12/2026

- Chrome local. Nove rotas públicas, ambos os temas, 360, 390, 768, 1093 e 1440 px. A inspeção visual encontrou sobreposição no radar em 1093 px, corrigida na fase 7. Dados de API públicos em cache e simulados. As imagens dos servidores externos não integram a matriz.
- axe-core em oito rotas a 390 e 1093 px, claro e escuro. Após corrigir os rótulos dos atalhos e o grupo de regiões não houve violações automáticas nas regras A e AA executadas. Sem certificação WCAG, teste físico, leitura por tecnologia assistiva ou validação nos aplicativos autenticadores.
- VITE_BASE_PATH=/ npm run build e TOUCH_RUNS=20 node scripts/test-nota-10.mjs. Defina CHROME_PATH se o navegador estiver fora do caminho padrão. API sintética, movimento reduzido, sem envio real. Em 390/360 px, 40 primeiros toques bem-sucedidos. LCP 604/56 ms, CLS 0/0,046, intervalo do toque ao segundo quadro 55,6/31,9 ms. Medidas locais, com cache aquecido nas repetições. Não são INP nem resultados de rede móvel. Teste estreito em 320 px e foco por Tab.
- O cadastro exige aceite e localidade no servidor. Login limita 15 tentativas por origem e 10 por identificador em 15 minutos. Códigos de e-mail têm limites por origem, endereço, usuário e dia. Não imprimir mensagens de provedores.

## Entrega

O pacote de a6ae1d66c54a substituiu 2c58fb41cae6. No domínio oficial, conferimos os termos sem login, o menu da conta e, a 390 px, a expansão do texto no cadastro, o convite de login em Relatos, o mapa com vagas e os links de Transparência. Console sem erros nessa passagem. O formulário não foi enviado. Os ensaios locais de primeiro toque também passaram em 20 repetições por motor no WebKit e Firefox a 390 px. Um erro de página no Firefox em rodada anterior não voltou a ocorrer na repetição.

O texto vigente está em shared/terms.js. O guia é gerado por scripts/build-guide.py. As capturas privadas de referência e da candidata ficam em tmp/hostgator, com prefixos antes- e depois-. O envio de códigos foi exercitado com transporte simulado. Conferir no destino a entrega real de e-mail, o segundo fator nos aplicativos, leitores de tela e celulares reais. O compartilhamento só prepara os links e metadados. O cache e a imagem efetiva dependem da plataforma externa. Sem envio de mensagem de teste a terceiros.
