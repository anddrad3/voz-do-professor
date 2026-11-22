# Voz do Professor 3.6 — implementação e operação

Data de preparação: 22/11/2026. Repositório original: `anddrad3/voz-do-professor`, branch `main`. Hospedagem mantida no Alwaysdata existente. Nenhum serviço pago novo contratado.

## Inventário preservado

| Área | Implementação preservada |
| --- | --- |
| Direitos e notícias | Categorias, consulta guiada com fontes, filtros, detalhe em cascata, áudio local, citações, grade/lista, favoritos |
| Legislação e piso | Referências oficiais, jurisdição, consulta individual, limites e consentimentos |
| Radar | Banco separado somente leitura de 184.719 estabelecimentos ativos na extração, nome fantasia prioritário, filtros cidade/UF/Brasil, GPS local, CEP, paginação |
| Oportunidades e concursos | Consultas guiadas, vagas privadas, fontes, catálogo de comunicados oficiais e calendário quando habilitado |
| Voz do Professor | Relatos revisados, PDFs preenchíveis, instrução de anexar fotos por e-mail, sugestões e remoções por e-mail, sem upload público |
| Minha Sala de Aula | Perfil, foto, região, favoritos, alertas e chats salvos no dispositivo |
| Estatísticas | Agregados sem identificação, recorte temporal, gráficos e relatório PDF |
| Transparência | Pesquisa, autoria, metodologia, termos em cascata, guia PDF e histórico |
| Gestão | Senha e TOTP, sessões/CSRF, relatos e exclusão, ferramentas individuais/todas, automação, curadoria excepcional, perfil e 66 requisitos |
| Navegação | Barra inferior pública, menu desktop, setas, retorno, busca, claro/escuro e movimento reduzido |

## Design e desempenho

Sistema visual compartilhado, superfícies claras/azul-escuro, vermelho de destaque, tipografia de sistema, espaçamento e alvos de toque maiores. Gestão desktop com navegação lateral; no celular, barra inferior com Visão geral, Relatos, Instagram, Ferramentas e Mais. O menu Mais oferece todas as demais áreas.

O catálogo principal usa SQL parametrizado, índice de publicação e páginas de 24 registros. Nenhuma notícia é excluída para limitar o tamanho do acervo. Filtros do catálogo são enviados ao servidor; a aplicação não salva esse histórico. Endpoints antigos continuam disponíveis para favoritos e compatibilidade. Cache em memória por 60 segundos, com deduplicação de requisições em andamento e limite de dez páginas. Módulos de estatísticas, perfil, transparência, relatos e diagnósticos carregam sob demanda. Respostas públicas usam compressão; respostas autenticadas não são comprimidas. Assets com hash têm cache imutável; HTML e manifestos não.

Logo PNG: 510.897 bytes antes, 47.950 depois. Não há fontes remotas, pacote de animação ou navegador headless no servidor. Animações usam transform/opacity e respeitam movimento reduzido. PDF continua sob demanda.

Medições iniciais HTTP locais em `tmp/redesign-audit/baseline.json`: catálogo completo 314.541 bytes para 161 publicações, três amostras de 1.151 / 5.079 / 6.294 ms (incluem rede). Não representam p75 nem Core Web Vitals. Comparação final deve usar a mesma máquina/rede e registrar diferenças do conjunto consultado. Teste de mil registros confirma 24 resultados por página sem apagar registros. Não foram disponibilizados aparelhos físicos Android/iPhone antigos nem RUM representativo; não há promessa de Lighthouse 90 ou p75 medido.

## Versionamento verdadeiro

`scripts/version.mjs` gera versão semântica, commit completo, branch, build ID, data e indicação de alterações locais. O mesmo manifesto é incorporado ao frontend pelo Vite e lido pelo backend. `scripts/stamp-deploy.mjs` só aceita build limpa e identificada, recusa sobrescrever um release e registra data de implantação e versão anterior. Painel e Estatísticas para Nerds consultam a mesma origem; ausência/divergência é mostrada, sem inventar versão instalada.

Diagnósticos de navegador são locais: carregamento, TTFB, LCP observado, maior interação como aproximação de INP, CLS observado, recursos, cache e memória quando o navegador fornece. Não são enviados ao servidor e não representam percentil 75. O painel mantém o histórico completo e a matriz de 66 requisitos; a área pública mantém os resumos e acrescenta diagnóstico técnico.

## Instagram oficial

Conta informada pelo proprietário: `@voz.professor`, convertida para Criador durante a implementação. A conexão continua **pendente de cadastro e autorização no Meta for Developers**. O proprietário informou não possuir Facebook. Não há token Meta no servidor; não é correto afirmar que publicações reais foram enviadas. Senhas e códigos não devem ser enviados pelo chat.

A implementação usa Instagram Login, host `graph.instagram.com`, versão `v27.0`, permissões `instagram_business_basic` e `instagram_business_content_publish`. Insights exigem `instagram_business_manage_insights`. O perfil autorizado precisa corresponder exatamente a `voz.professor` e ser profissional. Não usa robô de login nem API privada.

O adaptador lê credenciais exclusivamente do ambiente privado: `INSTAGRAM_USER_ID`, `INSTAGRAM_ACCESS_TOKEN`, `INSTAGRAM_API_VERSION`. Tokens devem ser provisionados pelo responsável no servidor protegido; nunca no frontend, Git ou logs. O token tem validade e precisa de renovação conforme a Meta. A implantação sem autorização fica desativada. O modo de exportação opcional também exige ativação explícita no painel e nunca publica por conta própria.

### Elegibilidade e recuperação

- Ledger de primeira publicação com sequência monotônica, preservado mesmo após exclusão do registro.
- Ativação com `BEGIN IMMEDIATE`: snapshot do histórico e limite de sequência na mesma transação. Não depende somente de datas editáveis.
- Todos os registros anteriores à ativação são excluídos da fila, inclusive antigos editados ou republicados. Rascunho anterior publicado pela primeira vez depois do marco é elegível.
- Reativação conserva o marco. URLs de origem canonicalizadas e IDs únicos impedem duplicatas. Fila persiste no SQLite compartilhado.
- Janela inicial 10h–20h de Brasília, intervalo de 30 minutos, configurável no painel. Espera a rotina editorial das 08h terminar; também identifica notícias posteriores. Excedentes permanecem em fila. Timer roda sem o painel aberto.
- Um renderizador Node filho por vez, heap de 48 MB, libvips com uma thread e cache desligado. Template JPEG 1080 × 1350, nunca IA generativa. Máximo de 500 imagens antes de pedir manutenção de armazenamento; não apaga dados silenciosamente.
- Quando a notícia contém foto autorizada no acervo, a imagem de Instagram inclui a foto, crédito visível e referência completa na legenda. Foto ausente/inválida impede o envio: não é substituída silenciosamente por post sem foto.
- Textos usam título, resumo e fonte já existentes. Manchetes são medidas e quebradas pelo renderizador; não são cortadas para caber. Credenciais não chegam ao processo de imagem.
- Fontes fora do conjunto oficial precisam de revisão editorial. Falta de fonte/foto/crédito/legibilidade vai para revisão. Não há nova busca ou chamada Gemini para Instagram.
- Cota real da Meta verificada antes do envio, com teto local de 100 posts por 24h conforme a documentação. Falhas têm recuo e até cinco tentativas elegíveis. Timeout ambíguo nunca dispara republicação cega: consulta container e posts recentes; dúvida remanescente fica bloqueada para conferência.
- Métricas oficiais são consultadas uma vez por dia após 19h, para até 20 posts recentes. Dados ausentes permanecem indisponíveis; zero só aparece quando retornado pelo provedor. Crescimento é diferença entre snapshots, não atribuição de seguidores a posts. Cliques do portal não estão medidos. Metas de 10/30/100 mil são objetivos, não garantias.

### Perfil preparado

`public/instagram-profile.jpg` e `.svg`: símbolo original de livro e voz, sem dados pessoais. Nome: **Voz do Professor | Notícias**. Bio e link externo estão no módulo de configuração do painel. Alteração de bio/foto é manual no aplicativo Instagram; a API de publicação não é usada para simular essa função.

### Referências oficiais verificadas

- [Publicação de conteúdo Meta](https://developers.facebook.com/documentation/instagram-platform/content-publishing): contas profissionais, JPEG, URL pública, containers, cotas e confirmação.
- [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login): autenticação e permissões, sem necessidade de Página Facebook vinculada ao Instagram.
- [Insights de mídia](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights): permissões, métricas e atraso de até 48h.
- [Preços Gemini](https://aistudio.google.com/docs/pricing): conferidos durante a preparação. Modelo configurado em produção `gemini-3.5-flash-lite`; não substituído.

## Custo e limites

Autorização específica do proprietário: **até R$ 5/mês para este portal**, dentro dos R$ 25 compartilhados. Instagram faz **zero chamadas Gemini**. Desenvolvimento com Codex não integra o ledger do Gemini.

Reserva transacional antes da rede: R$ 5/mês em Brasília, calculados por conversão contábil conservadora mínima de R$ 8/US$ 1 (não cotação), além do teto acumulado anterior US$ 4,50. Falhas sem medição mantêm reserva. Tokens, modelo, buscas e custo por chamada ficam no ledger; painel mostra totais diários por funcionalidade. Histórico antigo sem modelo registrado aparece como tal. Não presumir franquias grátis compartilhadas com outros projetos.

Esse controle é uma estimativa conservadora, não um teto financeiro universal: o provedor controla a quantidade de buscas, impostos, câmbio e fatura; outros projetos não são visíveis. Créditos pré-pagos, recarga automática desligada e limites no Google devem continuar. Sem uma camada de cobrança global compartilhada, não se pode atestar gasto total de todos os projetos por este banco.

## Deploy e rollback

Ponto de recuperação local `recovery/pre-redesign-20261121-85e41fd`; bundle Git completo guardado em pasta privada `tmp/redesign-audit`. Release anterior online: 3.5.0, commit `85e41fdad1e3e2b3803dddbd62c4ae36495660d4`.

1. Executar testes, verificação de sintaxe e auditoria de dependências; commit e push no repositório original.
2. Build com base `/voz-do-professor/` em árvore limpa. Arquivar apenas arquivos de aplicação/build; nenhum segredo ou banco no pacote.
3. Extrair em nova pasta de release; copiar configuração privada com permissão 0600 e apontar para os bancos/medias compartilhados existentes. Instalar dependências Linux com lockfile (não reutilizar binário Windows do sharp).
4. Configurar `PRE_MIGRATION_BACKUP` para arquivo novo privado. No primeiro início, o próprio processo HTTP faz `VACUUM INTO` antes das migrações. SSH e HTTP podem ser hosts diferentes: não copiar SQLite WAL em uso por SSH nem abrir esse banco a partir do host errado.
5. Gerar manifesto de implantação, trocar symlink atomicamente e reiniciar somente o site Voz do Professor. Ameríndia fica intacto.
6. Confirmar backup, versão/commit/build, integridade, contagens e rotas públicas/admin. Manter release anterior.
7. Rollback de código: restaurar symlink do release anterior e reiniciar. Migrações são aditivas. Rollback de banco exige parar gravações e avaliar compatibilidade; não há botão automático ou restauração destrutiva.

## Limites que exigem validação externa

Publicação real, renovação do token e métricas reais Meta exigem conta de desenvolvedor e autorização. Não ativar a fila antes de completar essa etapa e confirmar a conta correta. Não usar conteúdo histórico para um teste de postagem. Dispositivos físicos antigos e dados p75 não foram medidos neste ambiente; responsividade em viewport e Lighthouse emulado não equivalem a teste em hardware real.


## Validação da publicação — 22/11/2026

Versão online **3.6.0**, commit de aplicação `51f777d682bd3c453d5570c46ee844ddaa3b6585`, build `3.6.0-51f777d6-17b6e519`. Manifestos público e privado confirmaram `deployed` e `synchronized: true`. Este relatório foi registrado após a publicação; seu commit documental não recompila nem altera o código da versão.

- Suíte final: 73 testes aprovados, zero falhas. Auditoria de dependências: zero vulnerabilidades conhecidas no momento da revisão.
- Horário de ativação registrado a partir da conclusão do backup no primeiro início HTTP: `2026-11-22T20:07:55.230Z` (17:07:55 em Brasília). O manifesto preserva separadamente o horário de preparação.
- Backup SQLite anterior às migrações criado pelo processo HTTP, permissão 0600; `PRAGMA quick_check` no backup retornou `ok`. Release 3.5.0 preservado para retorno.
- 161 IDs anteriores preservados. A rotina editorial já havia elevado o catálogo para 167 itens na conferência. Paginação retorna 24 por página.
- Radar: 184.719 registros, zero nomes ausentes, Franca 378 e SP 51.260. Resposta pública contém somente nome, telefones, e-mail e endereço.
- Painel autenticado confirmou 66 requisitos, build correta, IA habilitada, orçamento mensal estimado de R$ 5 e limite acumulado adicional de US$ 4,50.
- Instagram sem credenciais, desativado e fila vazia: nenhum conteúdo histórico enviado. Imagem com foto e crédito foi validada por teste local; publicação Meta real ainda depende de autorização.
- Assets e PDFs respondem e correspondem ao build. Caminhos de configuração privada, Git, banco e source maps retornam 404. Ameríndia responde 200.
- Dependências Linux foram preparadas com o lockfile fora da hospedagem após o instalador exceder a memória disponível. O renderizador Sharp foi executado e validado no Linux antes da ativação. Nenhum plano foi alterado.

### Lighthouse mobile — comparação pontual

Lighthouse 13.6.0, mesma máquina, URL pública e parâmetros, emulação mobile. Uma execução antes e uma depois; resultados sujeitos a rede, conteúdo e variação de execução, sem representar p75 dos visitantes.

| Indicador | 3.5.0 | 3.6.0 |
| --- | ---: | ---: |
| Desempenho | 52/100 | 92/100 |
| Acessibilidade | 100/100 | 100/100 |
| Boas práticas | 100/100 | 100/100 |
| FCP | 1,1 s | 1,1 s |
| LCP | 4,5 s | 1,6 s |
| Bloqueio total (TBT) | 1.860 ms | 110 ms |
| CLS | 0 | 0,136 |
| Speed Index | 5,7 s | 4,0 s |

O deslocamento visual CLS desta execução aumentou e ainda tem margem de melhoria; a melhora da nota não significa ausência de problemas. Evidências integrais locais: `tmp/redesign-audit/lighthouse-before.json`, `lighthouse-after.json`, `verify-v360.mjs` e capturas mobile. Nenhuma chamada paga de teste foi feita durante esta validação.
