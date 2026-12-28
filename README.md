# Voz do Professor

**Portal 6** • [Guia técnico e migração](docs/contexto/PORTAL6.md). O acesso público é livre. Entre na Minha Sala de Aula para conversar com a IA, salvar itens, comentar e enviar relatos. Trabalhos reúne o mapa de escolas, vagas e concursos. A documentação da Atualização Japonesa registra a versão anterior.


[Abrir o portal](https://vozdoprofessor.com.br/) · [Versão 6.4.0](https://github.com/anddrad3/voz-do-professor/tree/v6.4.0) · [Histórico da mudança](https://github.com/anddrad3/voz-do-professor/issues/1)

A produção usa Python CGI e SQLite na HostGator, com Reels no Render Free. Consulte o [guia de implantação e retorno](docs/contexto/MIGRACAO-HOSTGATOR.md). As instruções Node e Alwaysdata abaixo documentam a arquitetura anterior.

## Marco anterior · Atualização Japonesa · 5.0.0-japonesa.17

[Portal](https://vozdoprofessor.com.br/) · [Minha Sala de Aula](https://vozdoprofessor.com.br/#/perfil) · [Versão publicada](https://github.com/anddrad3/voz-do-professor/tree/v5.0.0-japonesa.17)

O portal reúne notícias, direitos, concursos e relatos de professores. A leitura continua aberta. Crie uma conta na Minha Sala de Aula para pesquisar com IA, salvar conteúdos no cofre cifrado e enviar relatos para moderação. A confirmação do cadastro e a recuperação de senha usam códigos por e-mail.

Em 16/12/2026, o Alwaysdata passou da 4.3.0 à Atualização Japonesa. O assistente, o hub acadêmico, o acervo, o mapa de conhecimento e a análise de impacto foram habilitados. O painel do proprietário mantém autenticação separada.

[Relatório comparativo em PDF](docs/reports/Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf) · [Versão editável](docs/reports/ATUALIZACAO_JAPONESA_ANTES_E_DEPOIS.md) · [Plano e testes](docs/ATUALIZACAO_JAPONESA.md) · [Contas](docs/contexto/CONTAS.md) · [Restauração](docs/ROLLBACK.md)

## Histórico das versões anteriores

Site publicado: [Voz do Professor](https://vozdoprofessor.com.br/).

Plataforma de informação docente com cards adaptativos, temas claro/escuro, catálogo público e administração privada. Versão 3: **sem contas de visitantes, sem upload e sem coleta de relatos ou respostas no servidor**.

## Versão 3.6

Portal e gestão redesenhados, com navegação inferior própria no painel mobile. Catálogo de 24 cards por página, cache, compressão, logo otimizada e módulos carregados sob demanda. O acervo é preservado. Painel e Estatísticas para Nerds compartilham o manifesto real de build/deploy e mostram divergências.

Orçamento reservado deste projeto: até R$ 5/mês, adicional ao teto acumulado anterior, com contabilização conservadora. Instagram Automático usa templates locais, fila persistente e somente conteúdo posterior à ativação. Fotos autorizadas acompanham os posts com crédito. A conta foi convertida para Criador; a conexão oficial ainda depende do cadastro e autorização no Meta for Developers. Veja [operação, testes e limites da versão 3.6](docs/release-3.6.md).

## Versão 3.5

Radar de Escolas reativado com 184.719 estabelecimentos de educação no Brasil, em base CNPJ fornecida pelo responsável. Busca paginada por cidade, estado ou país; preenchimento por CEP ou localização aproximada. Somente nome, telefone, e-mail e endereço são exibidos. Veja [importação, fontes e limites](docs/escolas.md).

## Versão 3.4

No celular, a navegação usa uma barra inferior no estilo de aplicativos: Notícias, Vagas, Concursos, Relatos e Mais. O painel Mais reúne as demais áreas, respeita as ferramentas habilitadas e tem fechamento acessível. Minha Sala de Aula permanece no cabeçalho. A navegação por pílulas continua no computador.

## Versão 3.3.1

O controle Menu mantém posição e tamanho ao abrir e recolher. O histórico público se chama Estatísticas para Nerds; o histórico completo do proprietário usa cards em cascata. Navegação e retorno têm transições de saída e entrada, com ampliação suave ao passar o mouse e respeito a movimento reduzido.

## Versão 3.3

Menu compacto com rolagem circular e cabeçalho menor, preservando a logo. Entrada em Direitos e Notícias, aceite local dos termos no primeiro clique e filtros de IA recolhíveis. Minha Sala de Aula fica no cabeçalho; guia, termos e o histórico resumido ficam em Transparência. O editor de foto permite arrastar, ampliar e recortar. O painel privado inclui os 66 requisitos originais e explica mudanças de escopo. Fotos de relatos são anexadas por e-mail, conforme o PDF. Veja [segurança e limites](docs/seguranca.md).

## Versão 3.2

Relatórios estatísticos em PDF respeitam período, estado e categoria, sem nova consulta à IA. A leitura interna usa cards em cascata; menu, tema e demais ferramentas têm controles agrupados no painel. Visitantes personalizam nome/foto somente no navegador; o perfil do proprietário permanece privado no servidor. Termos e histórico de versões ficam disponíveis no site. As três confirmações são obrigatórias para consultar a IA; a mudança na contribuição estatística em 29/10/2026 está documentada nos gráficos e no guia.

## Rodar

Node.js 24+. `npm ci`, `npm run build`, `npm run dev`. Abra http://127.0.0.1:5173. O ambiente de desenvolvimento usa `data/demo-v2.sqlite` e exemplos identificados; fontes automáticas também podem trazer dados reais. `AUTO_SYNC=false` desativa conexões às fontes durante testes offline.

## O que fica no navegador

Nome e foto opcionais, preferências, região, favoritos e alertas lidos ficam no localStorage, com fallback em memória se estiver bloqueado. Nome, foto e favoritos não são enviados ao servidor. O catálogo paginado envia assunto e região selecionados para buscar os resultados; a aplicação não grava esse histórico. Ao solicitar uma consulta de IA, os filtros informados e o assunto são enviados ao servidor e ao Google mediante consentimento. Comparação de alertas permanece local. Geolocalização só é solicitada depois de um clique e suas coordenadas ficam no aparelho. Não há envio de e-mail, SMS ou push. Limpar o navegador perde essas preferências. Usuários do mesmo perfil de navegador podem vê-las.

## Participação por PDF

Na área Voz do Professor há um PDF AcroForm preenchível: relato, sugestão, remoção/correção ou outros pedidos. Nome opcional, anonimato na publicação e autorização específica para publicar relato. O participante salva o documento localmente e envia pelo próprio e-mail; **o site não recebe o arquivo**. O remetente continuará visível ao administrador/provedor de e-mail.

O formulário informa **vozdoprofessoroficial@gmail.com**. Para trocar esse endereço, altere `REPORT_EMAIL` e gere o formulário novamente com `scripts/generate-forms.py --email endereco@dominio`. Isso é uma configuração inicial, não uma etapa por relato. Veja [formulário offline](docs/formulario-offline.md).

## Painel exclusivo do proprietário

**Acesso pelo celular ou computador:** https://vozdoprofessor.com.br/painel. Não há botão administrativo no site público nem cadastro de visitantes. Não é necessário manter o computador ligado ou executar um túnel SSH.

O login do proprietário exige senha e um código do autenticador (TOTP, seis dígitos, 30 segundos). Há dez códigos de recuperação de uso único, que substituem o código do autenticador; a senha continua obrigatória. A configuração inicial e os códigos ficam em arquivos privados, fora do Git e do diretório público. Consulte [operação](docs/operacao.md).

O painel permite adicionar/revisar/publicar/retirar/excluir relatos, corrigir registros, acompanhar sincronizações e habilitar/desabilitar ferramentas, individualmente ou todas. A autenticação usa hash scrypt, cookies Secure/HttpOnly/SameSite Strict, CSRF, verificação de origem e limite persistente de tentativas. O segundo fator impede reutilização de códigos aceitos. Relatos recebidos por e-mail e contatos não devem ser copiados para o cadastro: publique somente o texto autorizado.

O modo local continua disponível para desenvolvimento quando `ADMIN_WEB_ENABLED=false`. A implantação online usa `ADMIN_WEB_ENABLED=true`, `ADMIN_HTTPS=true` e origem HTTPS explícita; ela recusa iniciar sem segundo fator provisionado. Não exponha a porta local de administração no proxy.

## Versão 3: catálogo diário e consultas com fontes

Às 08h (America/Sao_Paulo), o servidor seleciona até 20 notícias ainda não resumidas: Franca e região, São Paulo, Brasil e internacional. Uma chamada Gemini 3.5 Flash-Lite resume o lote junto com até três referências de legislação e três comunicados de concursos. Há menos publicações quando as fontes não oferecem material verificável. Fonte, link, data e uso de IA são identificados. O processo não usa busca Google nem publica respostas de grounding no catálogo.

A geração gratuita do catálogo foi validada com fontes e Gemini reais. A busca Google exige plano pago nesta conta nova. API pré-paga ativada na conta principal em 27/10/2026, com consulta real de vagas em Franca validada. Recarga automática desligada, teto adicional de R$ 25/mês no Google e orçamento de teste acumulado de US$ 4,50 no site. O proprietário realizou a recarga inicial de R$ 150 exigida pelo provedor; isso não aumenta o orçamento da aplicação. O painel mostra o uso estimado. Os limites do provedor estão sujeitos a atraso de contabilização.

Fontes: Agência Brasil/EBC, GOV.UK, Agência SP, Unidade Regional de Ensino de Franca, ALEAC, IFSP e IFRS. As fontes regionais podem falhar; são registradas no painel sem contornar restrições ou certificados inválidos. A cobertura é parcial, inclusive para leis e concursos. Textos oficiais e editais devem ser conferidos na origem. O Radar usa uma base CNPJ importada com filtros territoriais, sem IA; veja docs/escolas.md.

O painel inclui exclusão definitiva de relatos e histórico dos marcos reais do Git. Preferências e consultas salvas permanecem locais. O PDF envia instruções para **vozdoprofessoroficial@gmail.com**; não há upload nem envio automático.

[Arquitetura e limitações da IA](docs/ia.md). [Histórico das fontes anteriores](docs/automacao.md).

## Estatísticas públicas

Em `#/estatisticas`, gráficos de composição, publicações por mês, localidade e assuntos consultados permitem selecionar até 24 meses. Os números vêm do catálogo publicado e de contadores opcionais de consultas de IA concluídas. Não são visitantes únicos, não representam todos os professores e não incluem respostas dos PDFs enviados por e-mail.

Consultas só contribuem quando o visitante marca consentimento estatístico separado. Guardamos totais por mês, tema e estado, sem pergunta, cidade, coordenadas ou identificador; categorias com menos de cinco consultas ficam ocultas. O contador é mantido por até 24 meses. Relatos são apenas contados; seus textos não entram na IA estatística.

A interpretação por IA é gerada no ciclo diário para os últimos 12 meses, somente com as contagens. É ocultada se o período ou números mudarem. Abrir gráficos e trocar filtros não chama o Gemini. A ferramenta possui toggle próprio no painel e respeita o mesmo orçamento acumulado da API.

## Hospedagem

Preparado para Node 24 + SQLite no Alwaysdata Free. O plano gratuito atualmente tem 1 GB de disco e 256 MB de RAM, é para uso não lucrativo e restringe endereços ao subdomínio alwaysdata.net da conta. A hospedagem continua gratuita; a API Gemini é um serviço separado e pode ter cobrança quando ativada em modo pago autorizado. Esses limites exigem catálogo e sincronização limitados. O fornecedor pode alterar regras; não há garantia técnica de gratuidade eterna ou disponibilidade 100%.

O código usa um único processo Node para público e painel administrativo. `PORT`/`HOST` devem seguir o proxy; `ADMIN_PORT` fica em loopback. `BASE_PATH` e `VITE_BASE_PATH` permitem hospedar em subpasta sem substituir outro site. Detalhes em [Operação](docs/operacao.md).

## Validação e módulos

`npm run check`, `npm test`, `npm run build`, `npm audit --omit=dev`.

- `src/`: interface pública e painel com entradas separadas.
- `shared/`: filtros e configuração de ferramentas.
- `server/app.js`: catálogo público somente leitura e rotas administrativas autenticadas.
- `server/modules/automation.js`: integrações permitidas, limites e cache de catálogo.
- `server/modules/daily-ai.js`: seleção diária; `gemini.js`: provedor e limites; `regional-news.js`: prioridade editorial.
- `public/formularios/`: PDF que não envia dados ao site.

Bancos antigos da versão 1 não são migrados nem publicados automaticamente. O banco padrão novo é `data/public-v2.sqlite`; arquivos de teste/desenvolvimento ficam ignorados no Git. Font Awesome Free (ícones gratuitos) é compilado localmente; grade/lista e tema são preferências do navegador.

Relatos publicados e credenciais administrativas continuam sendo dados do servidor. Sem login público não significa invulnerabilidade; configure também logs/retenção na hospedagem.

### Experiência 3.1

Minha Sala de Aula reúne favoritos, consultas salvas e alertas locais. A região definida ali preenche os demais filtros, sem impedir alterações na consulta. Os formulários de catálogo e IA foram unificados. Oportunidades começa na rede privada; concursos continuam em sua própria área. Uso padrão: 60 chamadas globais e 30 por conexão em 24 horas, com orçamento acumulado inalterado de US$ 4,50.

Autoria e desenvolvimento: Matheus da Silva Andrade, mestrando em Planejamento e Análise de Políticas Públicas, FCHS/Unesp/Franca, sob orientação do Prof. Dr. Genaro Alvarenga Fonseca. O projeto visa informação, autonomia e valorização docente.

Geolocalização aproximada: base aberta [Municípios Brasileiros, Kelvin S. do Prado](https://github.com/kelvins/municipios-brasileiros), licença MIT preservada em `public/data/LICENSE-municipios.txt`. A sede mais próxima é calculada no navegador, sem transmissão de coordenadas.

### Guia público

O guia de seis páginas está em `public/guias/guia-voz-do-professor.pdf`, com downloads na Minha Sala de Aula, em Transparência e no rodapé. O gerador `scripts/build-guide.py` usa ReportLab e cria também a cópia em `output/pdf/`. A edição 3.1.1 foi renderizada e revisada página a página.
