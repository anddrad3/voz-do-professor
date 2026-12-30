# Portal 6 · issue #1

Base de retorno 155f5da (código de produção 0e2dff3), branch codex/portal-6. Antes de reverter, preservar externamente o estado novo, inclusive bancos, mídia e configuração privada. Não restaurar o banco antigo por cima de dados recentes.

## Sala de Aula e moderação

O servidor usa migrações aditivas em server/modules/participation.js. A chave MFA de 32 bytes deve continuar protegida e preservada com o procedimento de backup. A nova área de preferências tem criptografia autenticada no servidor por conta, com controle de versão para impedir sobrescrita concorrente. O servidor pode decifrá-la. A chave de moderação dos relatos continua separada. Não apagar o armazenamento anterior, que precisa da frase pessoal para importar localmente os itens antigos.

A lista de salvos usa relações internas por conta para contagens agregadas. Comentários têm limite de envio, triagem de texto e revisão prévia pelo proprietário. A triagem não substitui moderação. O acesso à gestão requer vínculo explícito do identificador da sala pelo administrador e continua exigindo o login administrativo com segundo fator. A opção de exibição é local ao dispositivo. A rota anterior permanece para acesso inicial e recuperação.

Hub, acervo e grafo saem da navegação e ficam desabilitados no servidor. Manter tabelas para recuperação. A migração não autoriza apagar arquivos.

## Instagram

A fila em server/modules/instagram.js suspende itens sem foto. O worker também rejeita renderização sem arquivo autorizado. instagram-free-images.js aceita somente fotografias ilustrativas CC0 verificadas no Commons, usa cache e temas educacionais alternativos, e tenta nova pesquisa após 15 minutos quando há erro de serviço. A política anterior já guardava distância de 60 posts e 30 dias. Reels exigem três fotos distintas, trilha e espaço em disco. Um por dia é teto, sem promessa de postagem diária. Nunca reenvie uma entrega ambígua.

## Interface

### Menu público · 6.0.5

`app.js` cria um canvas decorativo por aba habilitada. `orbit-models.js` define as nuvens de pontos da balança (Direitos e Notícias), globo com a máscara de continentes original (Trabalhos), mão com microfone (Voz do Professor), rede de 22 pontos (Estatísticas) e olho (Transparência). A balança e o olho usam perspectiva, giro de 360° com fases diferentes e a mesma velocidade do globo. Sem movimento ficam de frente. Globo e rede recuperam o giro e a interação da v6.0.1. A mão conserva a correção do eixo Y da versão 6.0.1. `orbits.js` compartilha uma animação, pausa fora da tela e redesenha em modo estático com redução de movimento. Verifique a geometria com `node --test tests/orbit-models.test.js`.

Ao trocar de rota, `app.js` preserva os canvases e altera a classe ativa e `aria-current`. `orbits.js` trata ponteiro, foco e toque (360 ms após soltar). `portal.css` amplia só o canvas durante 240 ms, 12% até 899 px e 16% acima. A balança e o olho reaproveitam a ondulação do globo e limitam o deslocamento pela margem da projeção. A preferência por movimento reduzido desliga ampliação e dispersão.

`portal.css` distribui as abas de acordo com o espaço da tela. `index.html` e `portal.js` mostram Entrar para visitantes e a saudação com foto ou ícone de perfil confirmado para membros. Mesma rota #/perfil. Nenhuma mudança em sessão, permissões ou dados. Retorno de código pela tag v6.0.4, 9f34594.

src/app.js seleciona a página e chama portal.js para a sessão, Trabalhos, discussão e moldura de gestão. dock.js recebe o contexto e interpreta perguntas, inclusive períodos e regiões. agent.js mantém turnos por assunto. O ditado usa o reconhecimento do navegador, mediante autorização, com revisão antes de enviar. A IA preserva o orçamento anterior. Login obrigatório para consultar, salvar, enviar relatos e comentar. O aviso de cadastro substitui o bloqueio de leitura.

stage.js mantém uma cena única, model3d.js e model-grid.json adaptam o HTML recebido. Quatro toques em menos de 2,6 segundos abrem #/bastidores. Em repouso alterna saltos e relógio. Ao consultar pensa, comemora ao encontrar oportunidades e reage a uma dificuldade. Respeita redução de movimento. portal.css estiliza os modos de lista, navegação, painel e barra.

Testes focados em tests/portal6.test.js, tests/https-japonesa.test.js, tests/redesign.test.js e tests/experience.test.js. Validar com npm test e npm run build. Para a gestão, abrir Meu perfil no painel administrativo e confirmar o identificador do membro. Depois entrar novamente na sala. A moldura recebe apenas a página de autenticação e exige os fatores administrativos.

## Implantação e retorno

Tag [v6.0.0](https://github.com/anddrad3/voz-do-professor/tree/v6.0.0), build 9d81ab3. Testes locais em Node 24, 143 aprovados. [Verificação da main](https://github.com/anddrad3/voz-do-professor/actions/runs/50580979402). Chrome em base isolada confirmou login, favorito persistido, comentário pendente, gestão incorporada e mapa. O ditado e a resposta do modelo usaram entradas simuladas. Não houve cobrança de IA nesse ensaio. No host, uma composição avulsa com três novas fotos CC0 produziu um MP4 de 24 segundos sem envio à Meta. A confirmação de entrega de um Reel posterior à troca depende da fila real.

O pacote anterior e o ambiente estão preservados na hospedagem. A pasta privada pre-portal600 fora do repositório contém o delta cifrado sobre o conjunto migracao-20261216 e o snapshot SQLite cifrado anterior à abertura da nova versão. A restauração local dessa base retornou integrity_check ok. Não publicar essas pastas. Para reverter só o Portal 6, salvar primeiro um novo snapshot e as mídias posteriores. Validar em cópia a versão 5.0.0-japonesa.17 com os dados atuais. A estrutura nova é aditiva. A versão antiga não apresenta dados da nova sala nem comentários. Preservá-los. Trocar o link current para o release anterior e reiniciar somente o serviço Voz do Professor. Conferir health, versions, autenticação, catálogo e mídias. Não substituir o banco ativo com uma cópia anterior sem conciliar as publicações e entregas da Meta.

### Sala, buscas e exportação · 6.1.0

- `member-client.js` evita que uma resposta antiga invalide a sessão recém-aberta. Em `profile.js` e `member-profile.js`, falhas parciais no catálogo ou nos relatos não devem impedir abrir a sala. Testar ida e volta com a sessão ativa.
- `portal.js` monta o mapa somente em Escolas. O atalho de pesquisa em Trabalhos prepara a consulta em `dock.js`. O envio depende de autenticação e consentimento. Os filtros locais de notícias usam o catálogo. Roteamento em `agent-intent.js`, seleção privada em `server/modules/agent-context.js`. Testar com `node --test tests/agent.test.js`.
- Os dois atalhos de PDF usam o mesmo recorte de `statistics.js` e o gerador local `statistics-pdf.js`, sem outra chamada à IA.

### Interação e interface · 6.1.0

- `model3d.js` mantém o modelo do arquivo enviado, com giro inercial e retorno frontal. `stage.js` associa toque longo aos bastidores e `runway.js` limita o lançamento à barra, guarda a fração horizontal até o próximo salto e trata cancelamento e redução de movimento. A expressão Encantado também aparece ao favoritar.
- Menu e notícias em `portal.css`, `app.js` e `ui.js`. As abas abrem a legenda por animação em telas compactas. A lista usa a foto licenciada com crédito. A grade e a visualização completa continuam independentes.
- `photo-editor.js` e `photo-editor.css` compartilham o recorte circular entre portal e gestão. Validar seleção, centralização, arraste, prévia e aplicação. A gravação final acontece no formulário do perfil.
- `dock.css` usa área visível do teclado e reserva medida da barra. Foco em formulário externo no celular recolhe a barra. Botão IA restaura. Erros de gravação não invalidam o login. Consulte também `tests/portal61.test.js` para a corrida de sessão e a lista.

## 6.2.0 · interação
- Menu flutuante em portal.css, altura do cabeçalho observada em app.js. Somente hologramas em até 969 px, com nomes acessíveis.
- Bigode usa o modelo (4) fornecido. runway.js mantém as coordenadas em unidades virtuais, integra a física em subpassos, permite captura durante voo e cancela o retorno de quatro segundos ao pegar. Arraste rápido lateral para girar ou segure por 200 ms para lançar. stage.js liga os gestos à deformação e à expressão de model3d.js.
- profile-guard.js compara os campos da conta, inclusive a foto recortada. Modal ao trocar de rota ou sair e confirmação nativa ao fechar. Não bloqueia a expiração de segurança.
- statistics.js atualiza os dados do recorte no clique e gera o PDF localmente. Sem rede usa os dados em tela com aviso.

## 6.3.0-rc.1 · Etapa 1 em avaliação

O header público de index.html contém uma única instância de #navigation. app.js preserva os canvases de orbits.js e atualiza o título por rota. src/modules/site-header.js usa o perfil atual e os controles de tema e conta existentes. O cartão aberto pelo punho é um diálogo modal nativo com menu interno, setas, Tab circular, Esc e restauração de foco. A busca segue inline. Tema inicial público claro, escolha persistida e preferência da gestão preservadas.

src/modules/site-header.css concentra a faixa fixa, o espaço reservado, os temas e as subabas de Trabalhos. Em telas de 1024 a 1200 px só a seção ativa tem rótulo. Abaixo disso, a segunda linha sobe e os rótulos somem no modo compacto. Os nomes acessíveis permanecem. O cabeçalho ocupa 88 px ou 126 px em repouso e 64 px quando compacto. A faixa das subabas tem 48 px.

Para os próximos módulos, assinar onScrollDirection(fn) em src/modules/scroll-direction.js. O retorno cancela a assinatura. A primeira chamada entrega o estado atual e as seguintes indicam mudanças em top (abaixo de 80 px) ou direction (up/down, limiar acumulado de 8 px). Usar em vez de adicionar listeners independentes. A barra já usa o serviço. A opção `{ continuous: true }` recebe também os deslocamentos no mesmo sentido, para reavaliar o modo depois de perder o foco sem criar outro listener.

Regressão local com Chromium em 320, 360, 375, 390, 768, 1023, 1024, 1200, 1201 e 1440 px nos dois temas. Verificar larguras, sobreposição, retorno ao subir, foco do menu, título, busca, sessão da sala e subabas. tests/header.test.js cobre a lógica de direção e o compartilhamento do listener. A prévia isolada não comprova consumo de IA em produção.

## 6.3.0-rc.2 · Etapa 2 em avaliação

`src/modules/dock-layout.js` controla o campo e as sugestões. `dock.js` mantém a conversa, a autorização, os filtros e o formulário. `dock.css` concentra a apresentação e a reserva de espaço. O ResizeObserver mantém `--ai-bar-h` com a altura expandida mesmo ao recolher. A classe `open` mostra a conversa e `data-mode` determina expanded, compact ou mini. Recriar o conteúdo do aside exige reinicializar os botões e descartar o observador anterior.

No topo aparecem sugestões. Ao descer, o desktop fica com o campo e o celular com um botão de 56 px. Na subida, o celular passa pelo modo compacto. O foco e o rascunho impedem o recolhimento por rolagem. Esc ou clique fora fecham as sugestões. Em `#/perfil`, inclusive após login no computador, abrir inicialmente minimizado e permitir reabertura manual. Nenhum rascunho é persistido entre rotas.

`src/modules/runway.js` mede os dois eixos dos últimos 110 ms do gesto. Uma pausa de 100 ms impede arremesso. A velocidade tem limite suave e o quique perde energia conforme o impacto. Manter essa resposta na etapa 3, quando a casa do mascote passará para dentro da barra. Respeitar movimento reduzido.

Testes permanentes em `tests/dock-layout.test.js` e `tests/runway.test.js`. Conferência local com Chromium nos dois temas em 320, 360, 390, 768, 1023, 1024 e 1440 px. Validar Tab, Esc, rascunho, restauração após login, acesso às ações do último card, entradas de perfil e arremessos rápidos e lentos. Sem publicação em produção nesta etapa.

## 6.3.0-rc.3 · Etapa 3 em avaliação

- `mascote.html` é uma entrada Vite com o desenho original de `mascote-voz-do-professor(4).html`. O bloco `grids` substitui a cópia idêntica em `model-grid.json`. Não formatar nem editar esse bloco. `scripts/check-build-paths.mjs` compara origem e build. `tests/mascot.test.js` verifica o hash do desenho e a restrição de incorporação.
- Servir também `dist/mascote.html` na próxima implantação. `server/app.js` permite enquadrar essa página na mesma origem. O portal mantém a política anterior. Three.js vem da dependência já fixada no projeto. `src/modules/model3d.js` executa a animação no iframe. O modo completo mantém o menu e o controle de orientação. No modo incorporado `?ui=0&bg=transparent`, F e Home viram o rosto e o botão fica oculto.
- `stage.js` mantém uma instância do iframe, o convite inicial por sessão, os gestos e os Bastidores. As mensagens são limitadas à janela esperada e à origem do portal. `stage.css` alinha o personagem ao espaço da linha de pergunta ou ao botão circular. Na ausência de WebGL 2 a ilustração de reserva continua disponível, sem as expressões em 3D.
- `runway.js` move o contêiner com pointer capture. Gesto lateral curto gira, segurar permite arrastar e lançar. Soltar fora da casa inicia 4 s de espera, incluindo o tempo de voo. Pegar novamente cancela o retorno. A caminhada recalcula o destino a cada quadro a 210 px/s. `walkStart` orienta o pulo no lugar e `walkStop` faz o pouso. Movimento reduzido usa duas transições de opacidade de 130 ms.
- O iframe usa `color-scheme: light` para manter a transparência quando a página pai está escura. Em telas de até 375 px, o campo tem uma dica curta para não truncar palavras junto ao mascote e ao microfone. O rótulo acessível fica intacto.
- Testes de navegador na prévia local com Chromium e toque emulado. Conferir repouso, gesto lateral, novo arrasto durante a espera, inversão da direção ao minimizar, acesso pelo botão circular, preferência de movimento reduzido, sessão no perfil, Bastidores e temas. `tests/runway.test.js` protege os cálculos. Para voltar à etapa 2, restaurar em conjunto o código, a entrada Vite e a rota a partir de bfe6eda, sem alterar o banco.

## 6.3.0-rc.4 · Etapa 4 em avaliação

- `recordCards` em `src/ui.js` identifica a mistura de tipos na página visível e é usado em catálogo, busca e favoritos. `newsCard` mantém o acesso à matéria pelo título e por Ler mais, a atribuição da foto e as ações originais. Fonte e tempo usam a data da fonte, com publicação no portal como alternativa. A data exata permanece no detalhe. Apenas registros marcados com `aiGenerated` recebem o ícone de IA.
- `src/modules/news-card.css` limita o texto a quatro linhas sem alterar o conteúdo gravado. A grade de notícias usa a altura natural da maior publicação em cada fileira. `masonry.js` mantém a cascata nas grades sem notícias. Em larguras abaixo de 1024 px as ações ficam à esquerda, livres do assistente minimizado.
- `public-views.js` controla apenas a apresentação a partir de dez visualizações, incluindo a foto, o detalhe e sua atualização por `views.js`. As métricas armazenadas e a gestão não mudam. Na lista, os totais de comentários e salvamentos sem atividade ficam ocultos.
- `tests/news-card.test.js` cobre ordem, tipos, contador público, créditos, ícone e ações. Conferir grade e lista nos dois temas, com e sem imagem, especialmente em 320 e 390 px. Para reverter esta etapa, referência 97ddb35. Não há migração nem regeneração de resumos.

## 6.3.0-rc.5 · Etapa 5 em avaliação

- `server/modules/summary-quality.js` concentra a elegibilidade, o prompt e a validação. `daily-ai.js` registra itens sem resumo com `sourceOnly` e mantém a deduplicação por URL. Os cards em `src/ui.js` mantêm as ações e o detalhe no título. Ler na fonte abre o original em nova aba. `src/app.js` evita narrar duas vezes o mesmo resumo.
- Em 20/12/2026 a cópia privada de `api/records/content` tinha 274 publicações. Com a rotina de [limpeza e restauração](AUTOMACAO.md), saíram 228 resumos, dos quais 67 comentavam a entrada, 140 tinham evidência insuficiente e 21 estavam fora do formato. Categorias exclusivas, por essa ordem. Nenhuma publicação removida. 13 resumos preservados não têm o tamanho da ementa original verificável. Nenhuma chamada paga na limpeza.
- Banco da prévia e cópia anterior em `tmp/portal63/proof51797826204626/`, fora do Git. Integridade SQLite conferida, restauração comparada registro por registro e reaplicação idêntica. Produção segue na 6.2.0. Para reverter o código desta etapa, base 79ab255. Para os dados, usar a cópia do ambiente correspondente.
- Testar `tests/summary-quality.test.js`, a rotina das 08h, grade e lista, com título, link, créditos e Ouvir. O recorte disponível varia de fonte para fonte. Sem resumo, corpo ou trecho, a matéria continua inelegível para o Instagram pela regra editorial anterior.

## 6.3.0-rc.6 · Etapa 6 em simulação

- [Automação](AUTOMACAO.md) explica a regra e o relatório. A prévia `tmp/portal63/Curadoria-Voz-do-Professor.html` usa a exportação pública da etapa 5. No corte de 50, 105 das 225 notícias continuariam visíveis e 120 ficariam fora da seção. As 49 publicações de legislação estão fora da avaliação. A pontuação foi idêntica antes e depois da limpeza de resumos. Os números descrevem essa cópia e podem variar em produção.
- A simulação e os dez exemplos foram aprovados. Base para reversão da simulação 3746ea4.

## 6.3.0-rc.7 · Etapa 6 integrada à prévia

- `catalogPage` usa a classificação antes de contar, paginar e montar o HTML. `server/modules/news-catalog.js` preserva o acervo e corrige tags na leitura pública. A fila do Instagram, os registros persistidos e os indicadores históricos continuam intactos. O arquivo de critérios é `server/modules/news-topics.js`.
- A cópia da etapa 5 reproduziu a simulação nas sete páginas. Os 154 itens visíveis incluem as 49 legislações. Verificar `tests/news-catalog.test.js`, `tests/news-relevance.test.js` e `tests/cursor-swarm.test.js`. Para reverter apenas a integração, usar a base 5f0d1a7 sem trocar o banco.

## 6.3.0 · Etapa 7 e fechamento

- Radar em `school-map.js` recebe metadados de `schools.js`. A aba Sobre os dados calcula totais e cobertura a partir da mesma base do mapa. O indicador conta estabelecimentos geolocalizados, que podem compartilhar um endereço.
- `src/styles.css`, `app.js` e `site-header.css` mantêm o atalho de teclado antes do cabeçalho, conservam a rota e movem o foco para main. Vermelhos para texto e fundos foram ajustados na barra, no mapa e na navegação.
- Validar 360, 390, 768, 1024 e 1440 px em claro e escuro. Conferir Tab e Enter, retorno da rolagem, pesquisa, subabas, Login e Perfil, barra recolhida, arraste e giro do Bigode, grade e lista, Ouvir, citação, favoritos, filtros e links preservados. Repetir com movimento reduzido.
- Base de retorno v6.2.0 (903c433). Trocar o release e reiniciar apenas o serviço do portal. Para restaurar também os textos consultar [Automação](AUTOMACAO.md). Preservar dados posteriores. Nenhuma mudança de esquema ou de faturamento. Ver [Agente](AGENTE.md) sobre a verificação real de Trabalhos.

### Registro da implantação de 21/12/2026

- Versão 6.3.0, tag v6.3.0, commit 17d88d0. Empacotamento limpo. GitHub Actions aprovado na branch e na [main](https://github.com/anddrad3/voz-do-professor/actions/runs/50730014362). Homologação em memória no Alwaysdata. Após reiniciar o serviço Node do portal, api/versions confirmou versão, commit e sincronização. Página inicial, painel, mascote e consulta de sessão responderam HTTP 200.
- As 274 publicações continuaram com os mesmos IDs, títulos, origens e imagens. 154 no catálogo em sete páginas, sendo 105 notícias e 49 legislações. 120 notícias continuam acessíveis na busca geral e nos links. Dos 228 resumos retirados, 140 tinham base insuficiente, 67 comentavam o próprio material e 21 falharam na regra de formato. O ensaio com a cópia pública anterior restaurou integralmente os registros e repetiu a limpeza sem duplicação. A configuração de limpeza foi desligada.
- Antes da alteração, o processo HTTP produziu o snapshot pre-v630-20261221. Integridade do SQLite offline verificada, cópia cifrada guardada na área privada do proprietário e conferida por SHA-256 após decifrar em memória. Preservar separadamente o arquivo de resumos na área privada public-catalog do servidor. Nunca publicar artefatos de recuperação.
- Chrome local, oito rotas em cinco larguras e dois temas. Nenhum estouro horizontal ou violação detectada pela regra color-contrast do axe. Verificados foco, Tab, Enter, busca, conta, mapa, ações dos cards e gestos do Bigode. A suíte local do Radar falhou numa execução, passou isolada e no reteste completo de 180 testes Node. Três testes Python passaram. Não houve teste em aparelho físico nesta etapa.
- As duas pílulas de Trabalhos no site publicado preencheram as perguntas corretas e solicitaram login. Formulário autenticado com conta local de teste, requisição interceptada antes de sair. Diagnóstico real consumido pelo processo de produção com as mesmas frases, Franca/SP, sem sessão pessoal. Retornaram texto e busca com duas fontes para vagas e quatro para concursos. As contagens não medem oportunidades nem comprovam inscrições abertas. A resposta integral não foi armazenada.

## 6.3.1 · Navegação móvel e IA

- Até 1023 px, `site-header.js` desloca a mesma navegação e os canvases para fora do cabeçalho. `mobile-rail.css` apresenta as seções no rodapé. O topo conserva os atalhos, desaparece durante a rolagem do documento e retorna após 200 ms. A busca aberta e o foco de teclado mantêm o cabeçalho acessível.
- `dock-layout.js` controla menu, sugestões abertas ou recolhidas e bloqueio na rota de conta. A rolagem não controla a conversa. O botão de quatro quadrados volta ao menu sem desmontar o formulário. A seta alterna somente as sugestões. O X na pílula ativa cancela a seleção. `runway.js` usa o mesmo mascote no menu, na IA e nos bastidores. `stage.js` exibe um aviso de gestos por sessão.
- Lista móvel sem alterar a preferência da conta. Totais após os resultados em catálogo, busca e escolas. Testar temas, larguras de 320 a 1440 px, troca em 1024 px, arremesso e retorno, minimizar, cancelar filtro, digitar e alternar menu, login e perfil. Retorno para v6.3.0 (17d88d0), sem mudança no banco. Não repetir limpeza ou diagnóstico do Gemini.

### 6.3.2 · Mudança de largura

Ao passar do desktop ao celular na busca ou em Direitos e Notícias, `render({ resizing: true })` atualiza a lista sem desmontar a barra que já está na mesma área. O listener da largura em `dock-layout.js` escolhe menu ou conversa. Conferir 1440 → 390 sem texto e 390 → 1250 → 390 com rascunho. Retorno para v6.3.1 (0874189), sem alterações de dados.

### 6.3.3 · Navegação compartilhada

- O menu fica fora do cabeçalho no HTML. A rolagem oculta somente o topo, que retorna após 200 ms de pausa. Busca aberta e foco de teclado no cabeçalho preservam a interação.
- Em qualquer largura, o Bigode abre a conversa e o botão de seções volta ao menu. A largura não decide mais o modo da barra. O login e o perfil continuam bloqueando a conversa. O observador em `runway.js` acompanha mudanças de largura do menu para manter o mascote alinhado.
- `mobile-rail.css` também estiliza o desktop. Abaixo de 1024 px, só o nome ativo acompanha o holograma, os subtítulos ficam ocultos e o catálogo usa lista. No desktop aparecem os cinco nomes e a escolha entre grade e lista.
- Validar troca de abas, tema, rolagem, redimensionamento com rascunho e alinhamento do mascote. Retorno para v6.3.2 (5ed4a68) sem alteração de dados.

### 6.3.4 · Rótulos exclusivos do desktop

Abaixo de 1024 px, `mobile-rail.css` oculta o texto de todos os links, inclusive o ativo. Preservar `aria-label` em `src/app.js`, o destaque da seção ativa, os títulos das páginas e o Bigode. Conferir os cinco hologramas no celular e a volta dos cinco nomes a partir de 1024 px. Retorno para v6.3.3 (eb2fe66), sem migração.

## 6.5.0 · Leitura, navegação e primeiro acesso

- Acima de 1023 px, menu lateral com ampliação por proximidade e barra independente. Abaixo, lista com ações junto à categoria e menu de 80vw limitado a 424 px. O Bigode troca o menu pela conversa, o X volta. Ver `reading.css`, `site-header.js`, `header-search.js`, `dock-layout.js` e `runway.js` em `src/modules`. A classe `header-away` oculta as barras durante o gesto sem mover o personagem. A transição circular usa View Transitions quando disponível.
- `narrator.js` lê em trechos, troca velocidade e interrompe a fala na saída. Em Estatísticas e Transparência usa o ator de `stage.js` e a montagem existente. Movimento reduzido desativa a entrada automática. Se o navegador bloquear a voz, use Ouvir o Bigode. O convite de brincadeira reaparece em repouso.
- `atlas.css` e `school-map.js` organizam o radar. Vagas e concursos reutilizam as perguntas e a seleção de região de `dock.js`. As rotas diretas continuam disponíveis. `continuation.js` usa o botão Mostrar mais como alternativa ao observador e descarta respostas de telas antigas. As APIs continuam paginadas. `masonry.js` mede os cartões em grade após redimensionamento.
- Acesso de demonstração em POST `/api/agent/trial`. Sem anexos ou histórico de entrada. O dispositivo marca o uso em `voz-agent-trial-v1`, inclusive para respostas locais. No servidor o primeiro pedido válido reserva a janela de 24h por conexão antes da chamada externa. Redes compartilhadas podem atingir o limite juntas. Requer o consentimento da IA e usa o orçamento existente. Respostas locais do navegador não consomem cotas externas. A conversa normal exige login. Os termos gerais aparecem após autenticação e o cadastro mantém o aceite próprio.
- Conferir em celular e desktop a busca sem sobrepor o logo, abertura e fechamento da conversa, uma segunda pergunta, retorno ao topo, mudança de tema, anexação do segundo lote sem sobreposição, troca de aba durante a leitura e navegação por teclado.
- Sem migração de tabelas ou alterações em cron e credenciais. Para voltar, preservar o estado novo e reinstalar o pacote 6.4.2 pelo procedimento de atualização de código, sem reverter o SQLite.

## 6.6.0 · leitura e acesso

- Em `src/app.js`, as rotas sobem ao topo após validar alterações pendentes e o link da mesma seção também volta ao início. Em `admin.js`, a ação de aba reposiciona a janela antes e depois de renderizar. A seta fixa saiu. Paginação interna da fila e localização de uma escola conservam seus destinos específicos.
- Em `stage.js` os convites alternam a cada 36 s ou mais, com verificações a cada 6 s. Não aparecem durante a conversa, interação com formulários, diálogos ou apresentação. Em `narrator.js` as duas frases de cada seção ficam disponíveis sem áudio. Esc, interação ou redução de movimento mostram o texto pronto. A leitura voluntária das notícias continua. Em `reading.css` a barra fina do computador preserva o tamanho do personagem. No celular a barra e o mascote somem durante a rolagem sem deslocar o ponto de apoio.
- `site-header.js` abre o mesmo seletor de conta nos dois formatos. As rotas #/perfil e #/perfil/cadastro separam os formulários. `theme.js` e o script inicial em public/assets respeitam o dispositivo quando não existe escolha explícita.
- `reports.py` e `server/modules/statistics.js` retornam `listing` com o filtro editorial por período, UF e categoria. O total do acervo continua abrangendo registros fora da lista e outras áreas. Conferir também o PDF. O catálogo sem filtro não limita datas.
- Em Gestão → Comunidade, o proprietário precisa bloquear a conta e confirmar o identificador exato antes de excluir. A operação remove o perfil, sessões, dados vinculados por cascata e trabalhos em análise, desvincula trabalhos aprovados e preserva o acervo publicado. Não apaga backups anteriores. Testar só com contas sintéticas em `hosting/plan-m/webtest.py`.

## 6.6.1 · crachá e mapa dividido

- `portal.js` agrupa os controles do mapa e separa os resultados no Radar. `atlas.css` divide a largura no computador com mapa fixo à direita. No celular, divide a altura útil, deixando os cartões na rolagem da página. A altura pode crescer para comportar a ficha selecionada. Testar “Onde fica?”, zoom e localização.
- `stage.js` substitui a introdução da 6.6.0 por dicas automáticas e dicas sob demanda, sem áudio nem ampliação no centro. `runway.js` reserva 340 ms para distinguir o toque simples no menu do toque duplo para Bastidores. No desktop o apoio mede 46 px e o desenho aumenta no foco do mouse, enquanto é segurado e no voo. `reading.css` recolhe também a lateral e compacta as pílulas móveis. O botão de grade volta do chat às seções.
- `profile-editor.js` e seu CSS cuidam da prévia de nome, foto, disciplina, localização, interesses e aviso sobre edições. O estado da sala continua no mecanismo de gravação existente. `clearedClassroom` conserva perfil, aparência da lista e preferências e exclui itens salvos, conversas e alertas lidos. Teste em `tests/vault-snapshot.test.js`.
- `voice.js` abre o formulário de `member-submissions.js` na própria página, mediante confirmação de sessão. Visitantes recebem opções para entrar ou se cadastrar. A rota #/perfil/envios prioriza o histórico. Não existe outro canal de escrita nem alteração de esquema.
- Ensaio local com sessão e chave efêmeras, envio interceptado e verificação do envelope sem texto em claro. Sem publicação real de relato. Perfil, gesto duplo, dicas, mapa e ausência de transbordamento verificados no Chrome com larguras entre 320 e 1400 px.

Em 6.7, runway.js abre ao soltar sem arraste, cancela em blur/pagehide/visibilitychange e limita saída a 8 s. Novas fotos usam cropAvatar a partir do original. Veja docs/NOTA-10.md.

## Guia de código 6.7

- Cadastro e termos em registration.js, shared/terms.js, member-auth.js e hosting/plan-m/accounts.py e mailer.py. Sessão e cartão de perfil em member-client.js e portal.js. Galeria de teste e contratos no [guia de validação](../NOTA-10.md).
- Dock e Bigode em dock-layout.js, dock.js e runway.js. Animação inicial adiada em motion.js, sem esconder os títulos, duração total inferior a três segundos, repetição manual opcional.
- Relatos em voice.js, relato-form.js e relatos.js. Manter o transporte em member-submissions.js e a coordenação do áudio em narrator.js. Dados de exemplo não entram no build.
- Trabalhos em work-openings.js, schools.js, school-format.js e school-map.js. A separação de cursos pelo nome é aproximada. As vagas exigem publicação no catálogo. Não apresentar dado ausente como zero.
- Compartilhamento em app.js e links de leitura sem JS em hosting/plan-m/delivery.py e server/modules/reading-html.js. Preferir o endereço público do domínio. Desativar a ferramenta ou retirar o item deve impedir uma nova consulta da prévia.
