# Radar de Escolas — versão 3.5.0

O Radar usa os ZIPs originais de Estabelecimentos, Empresas e Municípios da Receita Federal fornecidos pelo responsável. O extrator [cnpj-escolas 2.0.0](https://github.com/anddrad3/cnpj-escolas) seleciona situação cadastral **02 (ativa na base de origem)** e CNAE principal em uma lista de 18 atividades de ensino. O importador verifica novamente a situação antes de montar o banco. Não é o Censo Escolar: inclui cursos livres, treinamento e outras atividades de educação; não garante todas as escolas, funcionamento atual ou oferta de vagas.

Nome fantasia tem prioridade. Sem fantasia, usa razão social apenas de empresas que não sejam empresário individual (natureza 2135). Não restaura o nome civil do proprietário para preencher uma escola sem nome. EI com fantasia idêntica ao nome civil, empresas não encontradas e registros sem nome publicável ficam fora. CPF/CNPJ reconhecíveis são retirados dos nomes; isso não é anonimização. O nome fantasia também pode identificar pessoa física. Telefones, e-mails e endereços são cadastrais e podem pertencer a representantes; confirme com a instituição.

A base publicada em 04/11/2026 contém **184.719 estabelecimentos**, sendo 51.260 em São Paulo e 378 em Franca. Foram excluídos 517.165 candidatos sem nome publicável; isso evita preencher nomes de escolas com nomes civis de empresários individuais.

O [manifesto](schools-dataset.json) registra total importado, data e SHA-256 do CSV revisado. O CSV e o banco de consulta não entram no Git do site. A API devolve somente nome, telefones, e-mail e endereço, sem CNPJ, natureza jurídica, sócios ou capital social.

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

## Mapa regional — 4.1.0

Leaflet importado sob demanda; raster OpenStreetMap padrão, sem pré-download ou uso offline dos tiles. Pesquisa/sugestões usam municipios.json no navegador; não utilizam Nominatim. Cidade mostra centro municipal; UF mostra círculos por cidade e país mostra totais estaduais. A base não possui coordenadas prediais: não inventar marcadores para cada estabelecimento. Contatos continuam paginados na API existente. Selecionar sugestão ou popup reaplica os mesmos filtros.

Atribuição permanente e referrerPolicy=strict-origin-when-cross-origin nos tiles; demais requisições mantêm no-referrer. Sem chave, cartão, geocodificação em massa ou dependência paga. Serviço comunitário sem SLA: lista/filtros permanecem disponíveis se tiles falharem. Política: https://operations.osmfoundation.org/policies/tiles/ .
