# Atualização Japonesa

Estado: **5.0.0-japonesa.17 publicada em 16/12/2026**. A tag de segurança preserva a 4.3.0. Este documento reúne plano, decisões e tarefas, evitando arquivos redundantes. A arquitetura existente está em [contexto/ARQUITETURA](contexto/ARQUITETURA.md); interface, dados e integrações nos guias vinculados pelo [índice](contexto/INDEX.md).

## Propósito e base anterior

Evoluir de portal docente para um ambiente integrado de descoberta profissional, acadêmica e documental, a partir das sugestões do amigo do criador. Preservar identidade, acessibilidade, segurança, fontes verificáveis e orçamento. Nenhuma nova validação científica será atribuída automaticamente a trabalhos publicados.

Base: Node24, Express5, SQLite WAL, Vite/JavaScript, serviço Alwaysdata na subpasta `/voz-do-professor`. Administração proprietária com senha e TOTP. Preferências, favoritos e conversas salvas pelos visitantes ficam no navegador. Não há usuários acadêmicos no banco atual.

Integrações atuais: Gemini com orçamento compartilhado de R$25/mês; fontes jornalísticas autorizadas; bases da Receita para Radar; Leaflet/OpenStreetMap; API oficial Meta e geração local Sharp/FFmpeg. Manter o Ameríndia separado e intacto.

## Módulos e aceite

| Módulo | Entrega e dependências | Estado real |
|---|---|---|
| 00 Segurança | Snapshot consistente, arquivos externos, Git bundle, tag, branch, telas, ensaio e roteiro de restauração | Backup e ensaio realizados; documentação em consolidação |
| 01 Agente | Conversa contextual, recuperação seletiva, histórico limitado, fontes, consentimento, limites existentes | Habilitado no servidor, IA simulada em testes. Falta validação com provedor |
| 02 Mascote | SVG leve: esfera, cabelo escuro volumoso, óculos prateados sem aro, bigode marcante; estados acessíveis | SVG da .12 validado em dois temas e tamanhos |
| 03 Concursos | Conversa com cards de informações verificadas, datas/fontes; preservar filtros tradicionais | Filtro tradicional, distância municipal, PDF local e trechos para comparação. Falta validar com Gemini real |
| 04 Impacto | Narrativa pública com dados reais, gráficos e limitações; análises completas preservadas para proprietário | Prévia .3 testada, detalhes preservados em Análise avançada |
| 05 Perfis | Contas na Minha Sala de Aula, login para IA/salvos/envios, cofre privado, MFA e moderação | Conta, cofre e fila testados em ambiente isolado. Perfil acadêmico opcional na .4. SMTP local e MFA provisionados na .17 |
| 06 Publicações | Metadados, autoria/licença, moderação, links/arquivos validados | Link ou PDF de leitura e retrato moderados. Sem hospedagem do arquivo ativo original |
| 07 Grafo | Nós/citações comprovadas e relações temáticas distintas, navegação progressiva/acessível | Navegação, rotas, citações conferidas e inferência por vocabulário controlado |
| 08 Acervo | Catálogo autorizado de fontes primárias; metadados/licenças, interpretação separada | Nove fontes e busca externa. OCR local de impressos na área de pesquisa, manuscritos ainda exigem conferência humana |
| 09 Integração | Agente contextual entre áreas e grafo; flags independentes | Contexto de pesquisa implementado. OpenAlex testado. Falta validar o Gemini real |
| 10 Qualidade | Autorização, validação, abuso, acessibilidade, responsividade, regressão e desempenho medido | [Revisão de contas](SEGURANCA_JAPONESA.md) e jornada local em três motores. Ensaio no servidor e conferência das rotas públicas concluídos |
| 11 Relatório | Markdown + PDF real, telas antes/depois equivalentes e evidências verificadas | Relatório de publicação com capturas da .16 e resultados da .17 |

## Ordem e decisões técnicas

1. Verificar restauração antes de alterações estruturais. Fonte/histórico no Git não substituem banco/mídias/configurações. [ROLLBACK](ROLLBACK.md) identifica os artefatos privados e o procedimento.
2. Novos módulos em flags desligadas por padrão, verificação no backend e frontend. Não desativar recursos atuais quando uma flag nova faltar.
3. Reutilizar cliente Gemini e livro de consumo. Não criar um caminho de IA que contorne orçamento, reserva de custo, rate limit ou teto de tokens. Cache de pergunta normalizada e contexto recuperado; nunca enviar todo o banco.
4. Memória da conversa limitada e local por padrão, sem registro público de perguntas individuais. Dados de terceiros e documentos são conteúdo não confiável, nunca instruções de sistema.
5. Metadados acadêmicos distinguem publicação na plataforma, publicação externa e revisão por pares. URLs oficiais e referências extraídas devem ser verificáveis; a IA não cria provas de citação.
6. Citação bibliográfica é uma aresta comprovada; temas/autores compartilhados são sugestões explicáveis. Grafo carregado por vizinhança com alternativa textual navegável.
7. Migrações aditivas, sem destruir tabelas existentes. Novas informações são preservadas em snapshot antes de qualquer reversão. Contas públicas foram autorizadas no adendo: leitura aberta, IA/salvos/submissões autenticados, relatos em fila de moderação sem transcrição manual.
8. Acervos públicos não são automaticamente livres para reprodução. Preferir metadados e links originais; revisar termos/APIs antes de integração. Não contratar serviço.
9. Estatísticas públicas devem comunicar alcance medido, sem chamar visualizações de pessoas únicas ou impacto social causal. Ausência de métrica não vira zero.
10. Sem implantação não testada. Etapas funcionais: testes pertinentes, documentação, commit, push; preparar release apenas após regressão/build. Não usar force push.

## Revisões posteriores à primeira comparação

5.0.0-japonesa.7 · 16/12/2026. Correção da importação em Minha Sala de Aula, proteção contra troca de sessão durante a cifra e separação entre sair da conta e limpar dados do aparelho. Testes em `tests/vault-snapshot.test.js` e `scripts/test-community.mjs`. Nenhuma mudança de esquema ou dependência.

5.0.0-japonesa.8 · Ativação inicial por JAPANESE_LAUNCH no host HTTP após snapshot automático. A transação respeita ferramentas explicitamente desativadas e nunca substitui a caixa do proprietário. O marcador launch-japanese-v1 impede reativar recursos depois de um desligamento manual. Sem a variável, todos os novos módulos continuam desligados por padrão. Requer chave de membros privada e segundo fator da gestão. JAPANESE_INBOX_SETUP referencia somente a parte pública e o envelope cifrado, criado fora do servidor.

5.0.0-japonesa.9 · Revisão da identidade solicitada pelo criador. Mantém a ilustração em SVG e substitui a armação fechada por ponte e fixações prateadas, reflexo nas lentes retangulares, rosto mais claro e somente o bigode. A apresentação da IA deixou de citar o nome do autor. O comparativo .7 continua sendo um registro daquela prévia.

5.0.0-japonesa.10 · Revisão do contorno do rosto, com uma única linha de queixo, leve sorriso e brilho nos olhos. [Capturas](reports/assets/mascote-japonesa-10/) em tema claro e escuro. O responsável manteve a hospedagem no Alwaysdata. Abertura da cópia isolada de 16/12 às 08h45 UTC com o novo código preservou os registros originais das 20 tabelas. Ensaio sem acesso a serviços de publicação.

## Evidências e relatórios

- [Manifesto público de preparação](reports/japonesa-baseline.json) contém identificadores e verificações sem credenciais.
- Capturas reais: `reports/assets/antes-japonesa/`. Desktop 1280×900; mobile 390×844. Tema escuro; Esc usado para fotografar conteúdo final. Catálogo nacional sem filtros; concursos sem resultados é o estado real, não uma simulação.
- O relatório final deve seguir a solicitação integral: comparações reais, tabela de estados, arquitetura, decisões, sugestões adaptadas, histórico Git, restauração e pendências. Não inventar telas anteriores de módulos inexistentes nem medições.
- Comparativo da prévia 5.0.0-japonesa.7 em [PDF](reports/Voz_do_Professor_Atualizacao_Japonesa_Antes_e_Depois.pdf) e [Markdown](reports/ATUALIZACAO_JAPONESA_ANTES_E_DEPOIS.md). Capturas posteriores em reports/assets/depois-japonesa. Para reproduzir no Windows, use Python com ReportLab, Pillow e pypdf, fontes Segoe UI e execute `python scripts/report-japanese.py`. Revise todas as páginas com pdftoppm. Na edição de encerramento confira versões, capturas, datas, testes, tabelas e paginação.

5.0.0-japonesa.11 · Retorno à mascote da .9, retirando somente a sombra no queixo. [Capturas locais](reports/assets/mascote-japonesa-11/) em 390 e 1280 px nos dois temas. Validação em banco isolado, sem alteração da produção.

5.0.0-japonesa.12 · Correção da mascote conforme a marcação do proprietário. O SVG difere da .9 apenas pela remoção do traço de sorriso. [Capturas locais](reports/assets/mascote-japonesa-12/) em 390 e 1280 px nos dois temas. Migração em pausa.

5.0.0-japonesa.13 · Contas e busca. Cadastro confirmado e redefinição por e-mail, indicador de senha e pesquisa no cabeçalho. SMTP real ainda não provisionado.

5.0.0-japonesa.14 · Leitura local. Seleção de trechos de editais, comparação de formação e OCR local de impressos em português com revisão antes de enviar à IA.

5.0.0-japonesa.15 · Produção acadêmica. Foto pública opcional, revisão de perfil, cópia PDF para leitura e sugestões de referências conferidas antes da publicação.

5.0.0-japonesa.16 · Rotas de pesquisa. Caminhos entre fichas, conceitos do resumo, acervo ampliado, descoberta no OpenAlex e Brasiliana USP e revisão da matriz de requisitos.

5.0.0-japonesa.17 · Provedor SMTP local da hospedagem para cadastro e recuperação. Ver [contas](contexto/CONTAS.md).
