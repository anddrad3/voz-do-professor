# Nota 10 · desenvolvimento em codex/portal-6

Produção separada. Revisão de termos por Matheus antes de implantar. Rascunhos editoriais sempre privados. Teste com contas sintéticas.

Próxima etapa: Qualidade, acessibilidade e atualização dos guias.

- 1 · 6.7.0 · Primeiro toque, região e privacidade. Ver CHANGELOG.md e testes.
- 2 · 6.7.1 · Cadastro, segurança e Minha Sala de Aula. Ver CHANGELOG.md e testes.

## Cadastro e sessão

O valor registration validado contra public/data/municipios.json é guardado separadamente em metadata, por registro de conta. Não faz parte do perfil privado cifrado. Somente a sessão da própria conta recebe a localidade. Relatórios retornam totais atuais, sem cruzar com filtros, e juntam grupos menores que cinco em Outras. A exclusão regular da conta também retira a chave. Contas anteriores podem preencher depois. Versão de termos 2026-12-30 aguarda revisão do Matheus. QR gerado no navegador com qrcode, sem chamadas externas. Não capture a tela de ativação.

Verificação de gestos em Chromium com toque emulado a 360 e 390 px. Falta conferir Safari e Android físicos. O código de e-mail é testado por transporte simulado.
- 3 · 6.7.2 · Leitura e conversa com o Bigode. Ver CHANGELOG.md e testes.
- 4 · 6.7.3 · Relatos da comunidade. Ver CHANGELOG.md e testes.

Testes de relatos em duas camadas. O navegador verifica 50 temas, criptografia antes do POST, mural, leitura, áudio simulado, favorito e citação com dados sintéticos. Os contratos HTTP testam aprovação e retirada em banco isolado. Nunca copiar a demonstração HTML para public ou dist.

## Revisão editorial

Execute node scripts/revisao-editorial.mjs CATALOGO.json PROPOSTAS.json com os arquivos privados, fora de public. Guarde as saídas em tmp/revisao. Não há rota de publicação na ferramenta. Confira fonte, revisão, datas e ementa antes da aprovação individual. No recorte de 199 itens, foram preparados 105 resumos e 80 fichas de legislação. A BNCC e uma matéria da Agência Brasil cadastrada como legislação exigem classificação e fonte antes de redigir. Uma ementa isolada não atesta vigência.
- 5 · 6.7.4 · Revisão editorial. Ver CHANGELOG.md e testes.
- 6 · 6.7.5 · Trabalhos e mapa de escolas. Ver CHANGELOG.md e testes.
- 7 · 6.7.6 · Navegação, leitura e compartilhamento. Ver CHANGELOG.md e testes.
