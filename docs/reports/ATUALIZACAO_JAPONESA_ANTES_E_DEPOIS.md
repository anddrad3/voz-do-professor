# VOZ DO PROFESSOR
# ATUALIZAÇÃO JAPONESA

Relatório de Evolução, Transformação e Comparação de Versões

4.3.0 → 5.0.0-japonesa.7

Prévia de desenvolvimento · 16 de dezembro de 2026 · Matheus Andrade
A produção continua na 4.3.0. Este relatório registra o estado testado da branch. A data de conclusão da implantação permanece em aberto.

## Leitura rápida
### Sumário
03 · Resumo executivo
04–07 · Navegação, concursos, estatísticas e Minha Sala de Aula
08–09 · Assistente, mascote e experiência móvel
10–12 · Hub acadêmico, acervo e mapa de conhecimento
13 · Relatos e moderação
14–15 · Quadro de funcionalidades e sugestões de origem
16–18 · Arquitetura, privacidade e testes
19–21 · Versões, recuperação e próximos passos

### Como ler as comparações
As imagens “antes” foram registradas na versão estável antes de alterar o código. As telas “depois” vêm do build local 73d950d, com módulos ligados para o ensaio e cópia isolada do catálogo. As comparações usam tema escuro. A página 13 mostra os formulários em tema claro, sem dados pessoais. A atualização não foi implantada no Alwaysdata.

### Critério de aceite
Validado indica o comportamento observado no ambiente descrito. Parcial indica que há entregas concretas e pelo menos uma etapa pendente. Recursos externos não foram declarados operacionais sem uma consulta real.

## De portal a espaço de pesquisa
### O ponto de partida
O projeto de mestrado de Matheus Andrade reúne informação educacional, direitos e experiências de professores. As sugestões de um amigo apontaram duas dificuldades. Encontrar uma oportunidade exigia dominar os filtros e os números da plataforma eram difíceis de interpretar sem conhecer o painel.

### O que muda para quem ensina
A consulta em linguagem natural se aproxima do catálogo, com acesso aos links originais. O professor pode enviar seu relato diretamente à gestão e retirar a autorização. No hub, uma obra ganha uma ficha própria e passa a ser explorada a partir de suas fontes, autores e temas.

### O que continua sob controle humano
O proprietário decide sobre a divulgação de relatos e trabalhos. Uma referência precisa ser conferida no original. A IA pode sugerir relações e orientar leituras, mas não atesta revisão científica, aprovação de concurso nem impacto social.

### O que ficou protegido
A branch mantém a produção independente. Nenhuma nova contratação foi feita. O orçamento configurado de R$ 25 por mês permanece compartilhado. A restauração anterior e um teste adicional de recuperação do cofre foram executados em cópias isoladas.

## Navegação e descoberta
![Antes da Atualização Japonesa](assets/antes-japonesa/direitos-desktop.jpg)
![Depois · prévia local](assets/depois-japonesa/direitos-desktop.jpg)
### Antes
Direitos e Notícias era o ponto inicial, com filtros, catálogo em cartões e atalhos para os serviços do portal.
### Depois
O início e a identidade visual permanecem. O assistente usa a área atual como contexto. Hub e mapa entram como destinos próprios quando habilitados.
### Por que mudou
O leitor continua chegando primeiro à informação. A conta é necessária apenas para ações como salvar, consultar a IA e enviar trabalhos.

## Concursos com duas formas de busca
![Antes da Atualização Japonesa](assets/antes-japonesa/concursos-desktop.jpg)
![Depois · prévia local](assets/depois-japonesa/concursos-desktop.jpg)
### Antes
A área combinava o catálogo oficial com um formulário de critérios. O visitante precisava escolher a sequência de filtros.
### Depois
A conversa ganha um atalho acima do catálogo. A busca tradicional continua disponível. As duas telas mostram o estado real da base, sem editais inventados.
### Por que mudou
Cidade e estado permitem estimar a distância em linha reta entre sedes municipais. Isso não equivale à rota de viagem. Faltando valor ou prazo, o cartão recomenda verificar a fonte.

## Da contagem à leitura pública
![Antes da Atualização Japonesa](assets/antes-japonesa/estatisticas-desktop.jpg)
![Depois · prévia local](assets/depois-japonesa/estatisticas-desktop.jpg)
### Antes
Filtros, totais e uma sequência de gráficos disputavam atenção. A leitura detalhada era útil para a pesquisa, mas exigia mais interpretação.
### Depois
O visitante vê o volume e o ritmo editorial, leituras, temas e amostras da rede social. A análise avançada, a metodologia e a exportação em PDF foram preservadas.
### Por que mudou
Uma página vista não equivale a uma pessoa. O maior alcance de um post não é somado ao de outros. Ausência de informação não vira zero e as contagens não demonstram causalidade.

## Minha Sala de Aula
![Antes da Atualização Japonesa](assets/antes-japonesa/perfil-desktop.jpg)
![Depois · prévia local](assets/depois-japonesa/perfil-desktop.jpg)
### Antes
Perfil, favoritos e conversas dependiam do armazenamento daquele navegador. Apagar os dados locais podia eliminar a única cópia.
### Depois
O leitor pode criar uma conta por identificador, guardar um código de recuperação e abrir um cofre com frase independente. O segundo fator é opcional para membros.
### Por que mudou
A separação entre login e cofre permite recuperar o acesso sem entregar a chave privada ao administrador. A importação confere a cópia antes de remover dados locais. Notícias salvas continuam no cofre mesmo fora do catálogo.

## Assistente e identidade visual
![Assistente contextual · desktop](assets/depois-japonesa/assistente-desktop.jpg)
![Na tela do celular](assets/depois-japonesa/assistente-mobile.jpg)
### Antes · funcionalidade inexistente
Havia consultas objetivas por assunto. Não havia conversa contextual com mascote, histórico recente e seleção de fichas acadêmicas.
### Depois
A esfera com cabelo escuro, óculos dourados e bigode espesso acompanha as perguntas. O movimento respeita a preferência de redução. A interface identifica o interlocutor como IA.
### Evidência e limite
A integração foi ensaiada com respostas controladas. Nenhuma chamada paga foi usada para fabricar demonstrações. Um atendimento real do provedor ainda precisa ser validado.

## A experiência no celular
![Concursos · antes](assets/antes-japonesa/concursos-mobile.jpg)
![Concursos · depois](assets/depois-japonesa/concursos-mobile.jpg)
![Estatísticas · antes](assets/antes-japonesa/estatisticas-mobile.jpg)
![Estatísticas · depois](assets/depois-japonesa/estatisticas-mobile.jpg)
### Mesma largura de referência
Capturas de 390 × 844 pixels. A barra inferior continua acessível. A conversa e a leitura dos indicadores ganham prioridade sem remover os filtros. Um teste de clique identificou que o aviso de salvamento interceptava toques. A correção foi retestada no formulário.

## Publicar sem perder a autoria
![Catálogo acadêmico](assets/depois-japonesa/academia-desktop.jpg)
![Busca no celular](assets/depois-japonesa/academia-mobile.jpg)
### Antes · funcionalidade inexistente
O portal não oferecia perfis acadêmicos públicos, submissão de trabalhos ou fichas individuais para as produções da comunidade.
### Depois
O autor escolhe o vínculo ao perfil, registra área, resumo, palavras-chave, autoria, origem, referências, licença e link HTTPS. A equipe examina a submissão antes de liberá-la.
### Decisão editorial
A prévia recebe links para repositórios autorizados em vez de hospedar arquivos. A foto privada não é publicada. Um trabalho moderado não recebe automaticamente a condição de artigo revisado por pares.

## Acervo histórico e documental
![Ficha documental · desktop](assets/depois-japonesa/ficha-desktop.jpg)
![Ficha · celular](assets/depois-japonesa/ficha-mobile.jpg)
### Antes · funcionalidade inexistente
Não havia uma área dedicada à contextualização de fontes históricas ou à sua associação com trabalhos cadastrados.
### Depois
O índice inicial reúne a Constituição de 1824, a lei escolar de 1827 e a Lei Áurea de 1888. A ficha identifica origem e instituição, distingue o resumo editorial do documento e liga ao original.
### Alcance
Há caminhos para a Hemeroteca Digital, Arquivo Nacional, Brasiliana Fotográfica e Biblioteca Brasiliana da USP. Disponibilidade externa pode variar. Não houve reprodução integral de digitalizações nem transcrição automática.

## Um mapa para seguir as fontes
![Relações entre documentos](assets/depois-japonesa/mapa-desktop.jpg)
![Navegação móvel](assets/depois-japonesa/mapa-mobile.jpg)
### Antes · funcionalidade inexistente
O catálogo não indicava relações entre documentos. A investigação de referências dependia da leitura individual de cada item.
### Depois
Uma linha contínua identifica citação conferida em moderação. Linhas tracejadas indicam proximidade. O leitor pode filtrar, escolher o nó, ampliar, arrastar, abrir sua ficha e seguir para outra vizinhança.
### Limite de interpretação
A coincidência de nomes não comprova identidade. As sugestões usam vocabulário e metadados. O caminho registra a exploração feita pelo usuário. A visualização não calcula automaticamente o menor caminho entre quaisquer obras.

## Do relato à revisão pelo proprietário
![Comunidade · painel de teste vazio](assets/depois-japonesa/community-empty.png)
![Envio no celular](assets/depois-japonesa/story-empty.png)
### Antes
O professor preenchia um PDF e enviava por e-mail. A gestão precisava transcrever os dados. A opção de contato por e-mail permanece para fotos e outros pedidos.
### Depois
Na Minha Sala de Aula, o professor escolhe até cinco temas, decide como se identificar publicamente e autoriza a revisão. A gestão abre a caixa, confere o texto e aprova ou recusa.
### Controle do professor
O envio fica cifrado até a revisão. A retirada de autorização remove o relato da exibição pública. As telas mostram um ensaio isolado. Os números do painel não medem a comunidade real.

## Comparação funcional
| Área | Versão 4.3.0 | Prévia japonesa | Tipo e benefício | Estado |
| --- | --- | --- | --- | --- |
| Leitura e navegação | Portal aberto | Acesso público preservado | Preservação do acesso | Validado localmente |
| Assistente e mascote | Consultas específicas | Diálogo por área e personagem original | Nova orientação durante a leitura | Provedor pendente |
| Concursos | Filtros e catálogo | Conversa, distância estimada e cartão | Aprimoramento da descoberta | Parcial |
| Estatísticas | Gráficos detalhados | Narrativa e análise avançada | Reformulação da leitura | Validado localmente |
| Contas e favoritos | Cópia no aparelho | Conta e cofre no servidor | Mudança estrutural e sincronização | Provisionar MFA |
| Relatos | PDF e inclusão manual | Formulário cifrado com revisão | Menos transcrição e retirada direta | Validado localmente |
| Perfis e trabalhos | Inexistentes | Metadados com vínculo opcional | Autoria visível com controle | Sem anexos |
| Mapa | Inexistente | Navegação de 12 vizinhos por vez | Descoberta progressiva | Parcial |
| Acervo | Inexistente | Índice e links institucionais | Pesquisa na fonte primária | Sem OCR |
| Rotinas externas | Gemini, Meta e Radar | Mantidas na versão estável | Continuidade operacional | Sem teste externo |

## Das sugestões às decisões
| Ideia de origem | Solução adotada | Motivo da adaptação | Resultado |
| --- | --- | --- | --- |
| Pesquisa em linguagem natural | Pergunta livre com histórico breve e links | Evitar o envio de todo o conteúdo da plataforma | Contexto testado com provedor simulado |
| Identidade inspirada no criador | Mascote vetorial com cabelo, óculos e bigode | Manter legibilidade sem confundir IA com o autor | Desenho integrado ao portal |
| Concursos próximos | Município informado ou sugerido pelo navegador | Evitar fornecer coordenadas exatas à IA | Distância aproximada só com dados |
| Mostrar o impacto | Separar volume, leituras e sinais sociais | Evitar que uma métrica sustente uma conclusão causal | Gráficos e detalhes disponíveis |
| Biblioteca colaborativa | Ficha pública moderada com autoria e licença | Manter o original na instituição responsável | Envio por link testado |
| Conhecimento interligado | Relações explicáveis por fonte, tema e autoria | Não confundir afinidade com citação | Navegação e filtros testados |
| História digital | Descrições próprias e fontes institucionais | Não presumir autorização para republicar imagens | Três fontes iniciais indexadas |
| Adendo do proprietário | Conta, cofre e caixa de relatos | Separar leitura pública, dados pessoais e avaliação editorial | Controle de acesso testado |

## Arquitetura e eficiência
### Base preservada
Node.js 24 e Express continuam servindo o portal em uma subpasta do Alwaysdata. O frontend permanece em Vite e JavaScript. SQLite mantém catálogo, histórico, filas e indicadores. Nenhuma dependência adicional de produção foi necessária.

### Fluxos independentes
Navegador → sessão de membro → APIs do cofre, relatos e produção acadêmica. Painel → sessão administrativa com MFA → revisão e decisão. Leitura pública → catálogo aprovado → estatísticas e conexões. O módulo de pesquisa não possui ferramenta de alteração administrativa.

### Recuperação seletiva
Na conversa geral, o servidor seleciona até 40 candidatos e fornece até seis trechos. O histórico contém no máximo seis turnos de mil caracteres. A memória temporária do servidor suporta 20 respostas por até 15 minutos, separadas por conta e contexto. O grafo busca uma vizinhança de até 12 relações por página.

### Memória técnica e custo
AGENTS.md e AI_MEMORY.md direcionam para os guias de contas, dados, agente e academia. A reserva de custo usa o serviço Gemini existente. Não foi medido um percentual de economia de tokens. O Playwright foi instalado apenas para ensaios locais.

## Privacidade em três camadas
### 01   Cofre pessoal
Os itens privados são cifrados no navegador antes da sincronização. O envelope combina ECDH P-256, HKDF e AES-256-GCM. A chave privada recuperável é protegida por uma frase independente da senha de login. Esquecer a frase torna os itens inacessíveis. Tema, ordem da barra e preferências visuais continuam no dispositivo.

### 02   Relatos e moderação
O professor pode escolher o anonimato público e até cinco das 50 categorias. Antes da decisão, o relato é cifrado para a caixa do proprietário. A gestão pode identificar a conta remetente. Aprovar envia o texto autorizado para validação e publicação. A retirada despublica o registro, sem apagar retroativamente cópias externas.

### 03   Conteúdo compartilhado
Credenciais de acesso, estado de sessão e metadados não recebem a mesma proteção ponta a ponta do cofre. Fichas acadêmicas são legíveis para a moderação. Perguntas consentidas seguem para o provedor. Um navegador comprometido continua sendo um risco.

### Isolamento por conta
O SQLite não dispõe de RLS nativo. A aplicação restringe as consultas pela identidade da sessão. A gestão pode bloquear contas e revogar sessões. Não consegue decifrar o cofre de um membro com a senha administrativa.

## Validação e limites da auditoria
| Evidência | Resultado observado | Alcance e restrições |
| --- | --- | --- |
| Recuperação anterior | 10.277 arquivos conferidos. Integridade e chaves estrangeiras válidas. | Aplicação isolada com 245 conteúdos e 378 estabelecimentos em Franca. Nenhuma troca em produção. |
| Regressão | 134 testes Node e 3 Python aprovados. Build e sintaxe aprovados. | O código da prévia passou na verificação do GitHub Actions. |
| Chrome isolado | Troca de contas, migração de favoritos, recarga, envio, aprovação e retirada de perfil e relato. | Nenhum transbordamento lateral nas capturas de 390 e 1.280 pixels. Falta matriz de navegadores e leitores de tela. |
| Autorização e MFA | Casos de isolamento de contas, revogação, recuperação única e repetição de código recusada. | Revisão defensiva local. Não constitui certificação contra invasões. |
| HTTPS local | Segundo fator nos dois papéis, isolamento, cookies protegidos e expiração simulada. | Certificado efêmero local. Proxy e configuração do servidor externo ainda precisam de homologação. |
| Conteúdo e IA | Validação de entrada, SQL parametrizado, escape, contexto limitado e segregação da gestão. | Sem anexos no novo fluxo. Resistência a instruções indiretas exige acompanhamento contínuo. |
| Custos e dependências | Limites da IA preservados. Auditoria npm de produção sem alertas conhecidos na execução. | Sem checkout, pedidos comerciais, pagamentos ou cupons. Itens de fraude financeira não aplicáveis. |
| Desempenho | Carga por páginas e limites de contexto. | Tempos comparáveis, ganho percentual, consumo real de tokens e desempenho em escala não mensurados. |

## Histórico e identificação
### Referência oficial
Branch codex/atualizacao-japonesa • main preservada em bd32098. Código comparado 73d950df82293620cb54829eeaafe4babad576cd. Build 5.0.0-japonesa.7-73d950df-4bc5a4ea. A prévia usa o identificador de versão e o hash do código, sem marcar um lançamento estável.

### Marcos no GitHub
653d10e · Preservação da versão anterior, imagens e ensaio isolado.
0629db7 · Contas, cofre e separação dos acessos à IA.
533aee4 · Integração da sala, agente e gestão de relatos.
640f4a2 · Apresentação pública dos indicadores e análise avançada.
de34d3d · Hub acadêmico, moderação e acervo histórico.
ab0e353 · Mapa e recuperação de contexto por relações.
43cf04e · Concursos e recuperação do cofre. e24e56d · Primeira edição do relatório.
73d950d · Preservação dos favoritos na migração. 2836a33 · Ensaio HTTPS e MFA.

### Documentos para continuidade
AGENTS.md → docs/AI_MEMORY.md → docs/contexto/INDEX.md. Consulte também ATUALIZACAO_JAPONESA.md, SEGURANCA_JAPONESA.md e ROLLBACK.md. O diretório docs/reports/assets separa as telas anteriores das novas.
[Consultar histórico da branch](https://github.com/anddrad3/voz-do-professor/commits/codex/atualizacao-japonesa)

## Voltar à versão anterior
### “Volte a como era antes da Atualização Japonesa.”
A frase curta “Volte a como era antes” também identifica a versão 4.3.0 neste contexto. A tag permanente é seguranca/pre-atualizacao-japonesa-20261213 e o commit correspondente é bd32098f6bbe30e25073eee60ae2d72d6d8da330.

### Primeiro, proteger o que mudou
Gerar outro snapshot consistente pelo processo responsável pelo banco e preservar mídias, configurações, chaves, contas, fila e consumo recentes. Pausar automações. O backup cifrado anterior e o bundle estão no diretório privado pre-japonesa-20261213. A segunda cópia está na pasta Backups Voz do Professor. A sincronização remota do OneDrive não foi verificada.

### Recuperar em outro destino
Conferir os hashes, abrir o envelope com a chave privada separada e validar o manifesto. Recuperar a tag em nova branch ou usar o bundle. Conferir dependências travadas e configuração do provedor. Reabrir um banco restaurado em caminho novo, sem sobrescrever o atual. O guia ROLLBACK.md contém os comandos e os locais de recuperação.

### Antes de reativar
Conferir integridade, chaves estrangeiras, acesso com MFA, notícias, escolas e arquivos. Reconciliar gasto e ações da Meta para não duplicar envios. Trocar apenas o serviço do Voz do Professor depois de validar. O rollback não desfaz atos externos nem reativa credenciais expiradas.

## Decisão de publicação
### O que está pronto para revisão
As telas, os testes e os commits estão na branch exclusiva. O relatório documenta a prévia. A leitura do site estável continua independente deste trabalho. Não houve alteração contratual ou publicação do novo backend no Alwaysdata.

### O que falta para implantação
Provisionar em ambiente protegido a chave de MFA de membros e a caixa de moderação do proprietário. O responsável deve guardar a frase privada. Confirmar retenção de dados e capacidade de armazenamento. Testar o fluxo em homologação com HTTPS, segundo fator e serviços externos, respeitando o orçamento.

### O que permanece parcial
A busca não lê editais anexados, a cobertura depende de fontes disponíveis e o acervo não transcreve manuscritos. Perfis públicos são textuais. O mapa não usa embeddings nem identifica automaticamente citações em arquivos. Falta validar a acessibilidade com tecnologias assistivas e os demais navegadores.

### Critério para encerrar a atualização
Executar uma revisão final de segurança, testar a restauração no ambiente alvo e comparar novamente as telas após ajustes. Só então decidir sobre a liberação dos módulos, registrar a data efetiva e emitir a edição de encerramento.
