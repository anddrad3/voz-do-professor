# Agente contextual — Atualização Japonesa

Portal 6.7 permite a primeira pergunta visitante quando habilitada. As próximas exigem login. A região é solicitada na conversa se for necessária. Não usar o município do cadastro, nem inferir o filtro a partir do perfil. dock.js e dock-layout.js controlam sugestões e recolhimento. O balão automático aparece no máximo uma vez por visita. A barra cresce e a conversa extensa ganha tela própria. HostGator usa hosting/plan-m/conversation.py.

## Arquivos e contratos da referência Node

- `server/modules/agent-context.js`: Zod estrito; pergunta com até 1000 caracteres, 6 turnos de até 1000, região sem GPS, confirmações/versão dos termos. Rejeita formatos comuns de contatos/CPF, sem alegar identificar todo dado pessoal.
- Recuperação lexical em SQLite parametrizada: somente conteúdos e concursos públicos publicados, excluindo relatos e piso salarial, sem demos, respeitando ferramentas habilitadas, até 40 candidatos e 6 trechos de 700 caracteres. O modo acadêmico recebe contexto separado do grafo. Salário/datas ausentes permanecem ausentes.
- `server/modules/agent.js`: POST `/api/agent/conversation`, origem exata, JSON de 12 KB, limite de frequência, flags antes e depois da chamada. Cache de 15 min com 20 respostas em memória, separado por usuário, conexão e contexto; não escreve perguntas/respostas no banco.
- `gemini.converse`: mesma geração, hash rotativo da conexão, reserva de gastos, limites, pausa e verificação de fontes de `ask`. Nenhum novo serviço ou faturamento.
- `src/modules/agent.js`: área `#/assistente/{news,law,salary,jobs,contests,guide}`, perguntas livres e sugestões, referências do catálogo e fontes web, histórico na memória da aba; salvamento explícito reaproveita Minha Sala de Aula. Filtros tradicionais permanecem.
- `agent-mascot.js` + `agent.css`: SVG original, cabelo volumoso, pele clara e bigode escuro sem barba. Desde a .9 as lentes retangulares não têm aro e usam reflexos translúcidos, ponte e fixações prateadas. Estados e movimento reduzido; avatar decorativo, a apresentação identifica a IA sem fazer referência ao criador. A .12 reproduz o SVG da .9 sem o traço marrom de sorriso (agent-smile). Preservar o sombreado inferior do rosto. [Referência visual da .12](../reports/assets/mascote-japonesa-12/mascote.png), com capturas dos dois temas na mesma pasta.

## Limites e continuidade

Não há ferramentas de escrita ou acesso ao admin/e-mail pelo modelo. Instruções de documentos são dados não confiáveis, escape de saída e links seguros são reaproveitados. Isso reduz riscos, sem garantir ausência absoluta de prompt injection.

Cartões de referências usam campos reais recuperados do catálogo; oportunidades novas da web permanecem na resposta com fontes, sem converter automaticamente texto livre em inscrições confirmadas. A prévia .5 acrescenta contexto acadêmico por seleção no [grafo](ACADEMIA.md). Editais são lidos no dispositivo desde a .14.

Testes: `node --test tests/agent.test.js` cobre consentimento, limites, privacidade, SQLi, rascunhos/demos/flags, origem, cache e recusa antes da rede quando orçamento acaba. Testes não cobram IA nem publicam na Meta. Validação visual local e regressão completa devem constar no registro da etapa.

## Concursos

server/modules/contest-context.js usa cidade e UF autorizadas para aproximar a distância entre sedes da base de municípios já usada pelo Radar. GPS permanece no cliente. Os filtros de raio e remuneração exigem dado confirmado. Busca lexical até 40 candidatos com seis resultados. A extração de critérios é parcial, não promete cobertura de vagas ou entendimento de todas as frases. Taxas e vagas não estruturadas devem ser verificadas no edital. O catálogo continua independente da consulta com IA.

## Leitor local · .14

Em Concursos e Pesquisa, document-reader.js importa local-doc.js (PDF.js até 12 MB e 160 páginas) ou local-ocr.js (Tesseract português local, JPEG ou PNG até 6 MB). Apenas os trechos revistos e a formação opcional seguem na pergunta com consentimento separado. Nada é publicado nesta leitura. OCR de impressos é incerto e não certifica manuscritos. A chave de cache inclui o trecho. O consentimento é desmarcado após envio. Trabalhador, núcleo e idioma são servidos pelo portal, sob demanda. Teste Chrome em 390 px com PDF e imagem gerados para teste, sem chamada ao Google.

Bigode 6.2.0 usa shared/agent-policy.js para apresentação, orientação e escopo antes de chamar o provedor. src/modules/agent-place.js confirma UF, cidade opcional ou Brasil em piso, carreira, vagas e concursos. Questões pedagógicas gerais dispensam busca, dados atuais exigem fontes. Não alterar os limites de consumo.

O diagnóstico de implantação é opcional. Somente a presença do marcador privado .agent-check.request na pasta da versão permite uma consulta fixa sobre piso em Franca, sem dados de membros. server/modules/agent-check.js usa o mesmo provedor, orçamento e bloqueios, registra somente o estado e a contagem de fontes em .agent-check.result. A trava .agent-check.consumed impede repetição. Não remover a trava nem reenviar em caso ambíguo.

### Consultas de implantação 6.3

O marcador privado acima vazio conserva a verificação do piso. Com o único termo `work`, o dono do banco executa em sequência uma consulta de vagas privadas e outra de concursos, ambas para Franca/SP e região. As frases vêm de `pillQuestions` em `shared/agent-policy.js`, iguais às pílulas. O teste passa por recursos ativos, orientação local, contexto, prompt, provedor e orçamento. Não autentica visitantes, não envia histórico nem contabiliza uma visita. A trava é compartilhada pelos modos. O resultado `verified` exige texto, fontes e indicação de busca do provedor e não garante uma vaga aberta. Testar a sessão e o formulário separadamente.
