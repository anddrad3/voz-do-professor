# Estatísticas, relatos e privacidade

`server/modules/statistics.js` calcula catálogo e contadores, não depende da IA para gráficos. Interpretação IA diária refere-se somente ao catálogo; digest exclui views/Instagram que mudam continuamente.

| Dado | Armazenamento | Limite/semântica |
|---|---|---|
| Consultas IA | statistics_queries | mês/tema/UF; grupos públicos ≥5; 24 meses; sem texto/cidade |
| Origem da entrada | traffic_monthly | mês/categoria UTM/referrer; 24meses; não salva URL/fbclid |
| Views | page_views | dia/área/idpublicação/total; histórico agregado; sem visitante/IP |
| Instagram | instagram_metrics | followers + snapshots de métricas oficiais; ausentes=null |
| Relatos | records kindstory | texto autorizado, anonimato, até5 categorias de shared/story-categories.js (50opções) |

`views.js` servidor valida origem/JSON/termos, limite40/min, existência publicada e ferramenta ativa. GETcount não conta visualização. Cliente `src/modules/views.js` conta navegação renderizada, por aba/página uma vez em30min após aceite vigente da conta verificado pelo servidor e respeita DNT/GPC; não conta filtros como nova página. Contadores não são visitantes únicos e não eliminam bots por completo. Novos dados não são retroativos.

Página estatísticas/painel/detalhe atualiza15s apenas visível; polling não incrementa views. Filtros de período aplicam views/Instagram; estado/categoria do conteúdo não inferem localidade do visitante. Relatos podem ter várias categorias, soma pode exceder número de relatos. Classificação não diagnostica autores nem representa população.

Frontend: `statistics.js` gráficos e filtros; `statistics-pdf.js` exportação local; `transparency.js`, `shared/terms.js` explicações. `admin.js` seleção editorial. Nunca enviar relato/contato privado à IA para categorizar.

Formulário de relato: scripts/generate-forms.py lê as 50 categorias de shared/story-categories.js via Node; gera duas páginas AcroForm com checkboxes categoria_01 a categoria_50, até cinco escolhas orientadas no texto. Nada é transmitido pelo PDF. Saída publicada em public/formularios/voz-do-professor.pdf; gerar com --email vozdoprofessoroficial@gmail.com.

## Prévia japonesa.3
`server/modules/impact.js` calcula rankings somente de notícias públicas com visualizações no período e UF selecionados. Os totais de curtidas e comentários usam os posts do recorte presentes na captura mais recente da Meta, se realizada no período. Nunca expor o objeto bruto do perfil. `src/modules/impact.js` apresenta as leituras, grupos de consultas já suprimidos abaixo de cinco, temas de relatos e amostras de Instagram separadas, sem inferir pessoas únicas. Acompanhamento avançado e PDF estatístico permanecem acessíveis. `tests/impact.test.js` cobre ausência versus zero, UF, data e rascunhos. O relatório comparativo da atualização é outro documento.

## Catálogo e cadastro em 6.7

O cadastro exige cidade da lista de municípios ou Exterior. A resposta agregada apresenta grupos de cinco ou mais e reúne os demais em Outras. A região buscada em Trabalhos não é persistida. O catálogo de oportunidades filtra por tipo publicado e ferramenta habilitada. Consulte [revisão de fontes](../NOTA-10.md) para a fila editorial privada. As prévias HTML em /leitura/ID usam apenas conteúdo ou relato público, nunca os envelopes.
