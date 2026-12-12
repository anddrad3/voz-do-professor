# Radar de Escolas — versão 3.5.0

O Radar usa os ZIPs originais de Estabelecimentos, Empresas e Municípios da Receita Federal fornecidos pelo responsável. O extrator [cnpj-escolas 2.0.0](https://github.com/anddrad3/cnpj-escolas) seleciona situação cadastral **02 (ativa na base de origem)** e CNAE principal em uma lista de 18 atividades de ensino. O importador verifica novamente a situação antes de montar o banco. Não é o Censo Escolar: inclui cursos livres, treinamento e outras atividades de educação; não garante todas as escolas, funcionamento atual ou oferta de vagas.

Nome fantasia tem prioridade. Sem fantasia, usa razão social apenas de empresas que não sejam empresário individual (natureza 2135). Não restaura o nome civil do proprietário para preencher uma escola sem nome. EI com fantasia idêntica ao nome civil, empresas não encontradas e registros sem nome publicável ficam fora. CPF/CNPJ reconhecíveis são retirados dos nomes; isso não é anonimização. O nome fantasia também pode identificar pessoa física. Telefones, e-mails e endereços são cadastrais e podem pertencer a representantes; confirme com a instituição.

A base publicada em 04/11/2026 contém **184.719 estabelecimentos**, sendo 51.260 em São Paulo e 378 em Franca. Foram excluídos 517.165 candidatos sem nome publicável; isso evita preencher nomes de escolas com nomes civis de empresários individuais.

O [manifesto](schools-dataset.json) registra total importado, data e SHA-256 do CSV revisado. O CSV e o banco de consulta não entram no Git do site. A API devolve nome, telefones, e-mail, endereço, identificador interno da escola e coordenadas quando encontradas, sem CNPJ, natureza jurídica, sócios ou capital social.

## Gerar e importar novamente

Python 3.11+, biblioteca padrão. Use todos os ZIPs de uma mesma competência. A competência depende dos arquivos baixados; a data da extração/importação não é uma atualização cadastral em tempo real. Os originais são lidos sem alterações, sem extração completa dos ZIPs no disco.

```powershell
python scripts/extrair_escolas.py --dados "CAMINHO/dados_cnpj" --saida data/escolas-NOVA-DATA.csv --relatorio data/escolas-NOVA-DATA.json
python scripts/import-schools.py --csv data/escolas-NOVA-DATA.csv --output data/schools-NOVA-DATA.sqlite --manifest docs/schools-dataset.json
python tests/test_school_import.py
```

O extrator é a mesma versão do repositório cnpj-escolas. Use novas saídas: a extração e o banco não sobrescrevem arquivos existentes. O importador recusa CSV antigo sem status e metadados do nome. O relatório de extração lista rejeições e arquivos de origem; a integração no site registra a integridade do CSV.

Configure `SCHOOLS_DATABASE_PATH` com caminho absoluto fora de `dist/`. No Alwaysdata fica em `apps/voz-do-professor/shared/schools/`. Envie o banco para um novo nome, compare SHA-256, execute `PRAGMA quick_check`, altere o caminho privado e reinicie somente Voz do Professor. Preserve a base anterior até validar a nova. Nunca inclua bases ou credenciais no pacote público.

## Consulta e privacidade

- Resultados paginados em 24 registros por cidade, UF ou Brasil. Consultas sem IA, tokens ou novos serviços pagos.
- Coordenadas são processadas no aparelho pela base municipal; a cidade mais próxima é uma aproximação corrigível.
- CEP é encaminhado ao [ViaCEP](https://viacep.com.br/) apenas ao clicar no botão. O servidor retorna cidade/UF e descarta rua/complemento; cache de até 500 CEPs em memória, sem busca em massa.
- Só escopo, cidade e UF ficam no navegador. Limpar dados locais remove a preferência. CEP, endereço residencial e coordenadas não são persistidos pelo Radar.
- SQL parametrizado, validação de parâmetros, índices territoriais e limite de requisições. Desativar Radar no painel bloqueia as rotas de consulta, municípios e CEP.
- Não há atualização automática dos arquivos da Receita. Para refletir mudanças cadastrais, baixe nova competência e execute extração/importação.

## LGPD e atendimento

Dados de pessoas jurídicas, por si só, não são dados pessoais. Mas contatos ou nomes que identifiquem pessoas físicas podem ser protegidos, mesmo publicados em fonte pública. A [ANPD esclarece a incidência da LGPD sobre dados públicos](https://www.gov.br/anpd/pt-br/acesso-a-informacao/perguntas-frequentes). Finalidade, necessidade, base legal, transparência, segurança e atendimento aos titulares precisam ser avaliados e documentados pelo responsável. Código e filtros não certificam conformidade; recomenda-se avaliação com o encarregado da instituição de pesquisa.

Finalidade do Radar: localizar contatos de estabelecimentos de educação. Não cria perfis de pessoas. Contato para correção ou retirada: **vozdoprofessoroficial@gmail.com**, com nome do estabelecimento e endereço, sem documentos pessoais desnecessários. A correção na plataforma não altera a Receita. Informação pública pode ser copiada por terceiros; não prometemos impossibilidade de coleta.

Para retirada persistente, mantenha `exclusoes.txt` **privado**, com um CNPJ por linha, e passe `--excluir exclusoes.txt` ao extrator em cada atualização. Publique novamente o banco reduzido após validar o pedido. A lista de exclusões não deve entrar no Git. O canal é manual; a exclusão não acontece só por enviar o e-mail.

## Mapa de escolas — 4.2.0

`src/modules/school-map.js/css` importa Leaflet sob demanda. Sugestões locais em municipios.json; cidade selecionada (inclusive pelo GPS) abre zoom13, UF ajusta limites e país abre o Brasil. Marcadores vermelhos são endereços encontrados, nunca centros municipais disfarçados de escolas. O mapa lê `/api/schools/map` por área visível, respeita cidade/UF e limita4.000 registros por resposta. Se exceder, pede aproximação; não diz que a amostra é o conjunto completo. Contatos carregam por `/api/schools/item/:id` após toque. Escolas no mesmo endereço têm ficha com Anterior/Próxima. Onde fica? sobe ao mapa, aproxima zoom17 e mantém a seleção destacada. Sem coordenadas, mostra aviso e link de pesquisa manual no OpenStreetMap.

Coordenadas do **IBGE/CNEFE 2022**, cruzadas offline com o cadastro da Receita: município, logradouro normalizado e número exatos. Apenas abreviações inequívocas são expandidas, sem comparação aproximada de nomes. Aceita níveis1/2 (endereço original ou agrupamento de apartamentos), recusa níveis3–6, modificadores de número do CNEFE, número ausente/zero e candidatos divergentes em mais de50m. Complementos separados por hífen (por exemplo sala) mantêm a posição do prédio, sem alegar localização da sala. Não comprova funcionamento atual nem precisão de levantamento topográfico. A cobertura é parcial e aparece no mapa; todos os contatos da Receita permanecem disponíveis.

```powershell
python scripts/geocode-schools.py --source data/schools-ORIGINAL.sqlite --output data/schools-NOVA-DATA-geo.sqlite --work tmp/school-geocoding
python -m unittest discover -s tests -p test_school_geocoding.py
```

Pipeline retomável por UF, dois downloads/processamentos concorrentes, leitura streaming dos CSVs dentro dos ZIPs, sem extrair todo o censo. Fonte oficial fixa; não consulta APIs pagas nem Nominatim. Base de saída nova e local; nunca operar no SQLite ativo. Publicar somente banco reduzido do Radar, conferir hash/integridade local antes do envio, apontar SCHOOLS_DATABASE_PATH ao novo arquivo e reiniciar o host HTTP. Arquivos brutos, catálogo e cache ficam privados/ignorados; código e manifesto agregado entram no Git. A tabela geocode_progress evita repetir UFs concluídas; nova competência exige nova saída.

Fontes: [arquivos oficiais CNEFE](https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/UF/) e [metodologia das coordenadas](https://www.ibge.gov.br/biblioteca/visualizacao/livros/liv102063.pdf). O censo não é atualizado a cada consulta.

Raster OpenStreetMap com atribuição permanente e referrerPolicy=strict-origin-when-cross-origin; sem pré-download, uso offline ou chave. Demais requisições mantêm no-referrer. A consulta do viewport usa a área vista no mapa, não transmite GPS preciso ao servidor. Fonte comunitária sem SLA; lista e filtros permanecem se tiles falharem. [Política dos tiles](https://operations.osmfoundation.org/policies/tiles/).

Cobertura publicada em4.2.0: **93.395 de184.719** estabelecimentos com endereço localizado; Franca/SP: **257 de378**. As27 UFs foram processadas. O [manifesto agregado](school-map-dataset.json) registra contagens por UF e hash do catálogo, sem contatos individuais.

## Ajuste de navegação — 4.2.1

Substitui o link externo de pesquisa citado na versão4.2.0: sem coordenada, o card mostra somente indisponibilidade. Onde fica? sempre abre o ponto no Radar. A seleção usa círculo vermelho, anel SVG/HTML de44px (três pulsos, estático com movimento reduzido), nome acima do mapa e ficha. FlyTo de750ms é cancelado por nova seleção, retorno à região ou saída da página; respostas antigas não trocam a escola selecionada.

Mapa padrão: desktop480–680px; mobile400–560px conforme altura disponível. Ampliar mapa ocupa até82svh, limitado a900px. Barra externa com zoom em passos de0,5, Ver região e ampliar/reduzir permanece acessível com popup. Pinça habilitada; roda do mouse não captura a rolagem da página. ResizeObserver mantém tiles e pontos alinhados após redimensionar. QA: Onde fica sem navegação externa, anel único, ficha correta, zoom, ampliar/reduzir, retorno à região e largura390px sem overflow.

## Fichas e zoom — 4.3.0

A roda do mouse agora aproxima/afasta o mapa (substitui o comportamento descrito em4.2.1). Pinça e botões continuam disponíveis. Fichas sem maxHeight ou rolagem interna: texto quebra dentro da largura disponível e ResizeObserver amplia a altura do mapa quando necessário. Fechar a ficha restaura a altura padrão. Paginação da lista retorna ao início dos resultados. Dados, cobertura e critérios de localização não mudaram.
