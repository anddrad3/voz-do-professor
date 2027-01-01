# Conta e IA · 2026–2027

## Fase 0 · base de comparação

Produção 6.7.8, código a6ae1d66c54a. Em 31/12/2026 às 03h06 de Brasília, a rotina snapshot do pacote instalado criou uma cópia integral consistente de portal.sqlite em snapshots/conta-ia-f0-20261231 no espaço privado do app-v2. A segunda cópia cifrada fica fora do Git, em ~/.codex/private/voz-professor/conta-ia-f0-20261231. O catálogo auxiliar imutável de escolas e as credenciais externas têm guarda separada.

Conferência de SHA-256 idêntico na origem e no destino (784508 bytes). Restauração local em RAM com decryptBackup, descompressão limitada e sqlite3.deserialize seguindo check-automation.mjs. Abrir em modo de consulta, exigir integrity_check igual a ok e foreign_key_check sem linhas. Ambos passaram nas 39 tabelas, incluindo sqlite_sequence. Nenhuma base em produção foi substituída. Em eventual retorno, preservar e conciliar escritas posteriores primeiro.

| Indicador no instante da cópia | Total |
| --- | ---: |
| Contas docentes / com autenticador confirmado / configuração pendente | 3 / 0 / 1 |
| Credenciais administrativas / com autenticador | 1 / 1 |
| Envios aprovados / pendentes / recusados / retirados | 1 / 0 / 0 / 0 |
| Conteúdos publicados (notícias, legislação, piso) | 331 (248, 82, 1) |
| Oportunidades / escolas em records publicadas | 38 / 1.020 |
| Trabalhos e documentos aprovados | 9 |
| Histórico de publicações em publication_ledger | 1.390 |
| Estatísticas de consultas (linhas / soma) | 14 / 55 |
| Origens mensais (linhas / soma) | 6 / 146 |
| Visualizações (linhas / soma) | 105 / 299 |
| Histórico de métricas do Instagram (linhas) | 32 |

Repetir as contagens no fim. Agrupar records por kind e status, member_submissions por status, academic_entries por status. Contar MFA confirmado por mfa_secret não nulo. Em statistics_queries, traffic_monthly e page_views registrar COUNT(*) e SUM(total) separadamente. O histórico não é o catálogo atual. Novas publicações e tráfego podem mudar os totais.

## Fase 1 · candidata 6.8.0, 01/01/2027

Código 65d0b446adac. O atalho #/gestao aponta para /painel. A Sala não oferece acesso administrativo mesmo recebendo o sinalizador antigo. A política das mídias privadas e os controles de sessão são verificados no servidor. Sem alteração de esquema, de contas ou de chaves.

- 190 testes Node e 3 testes Python aprovados. O teste de timeout do Instagram falhou na virada do ano ao comparar a fila de hoje com uma publicação simulada no passado. O teste passou a usar uma só linha do tempo. Nenhuma publicação real foi tentada.
- Verificação do GitHub aprovada em main e codex/portal-6 para 65d0b44. O selftest do pacote com páginas passou em ambiente isolado, incluindo a recusa de sessão docente na gestão. Chrome local com toques simulados em 360 e 390 px validou o perfil e o envio cifrado com dados de teste.
- Candidato privado tmp/hostgator/vdp-680-65d0b44.zip, SHA-256 d861ab292deb5462a4de295f0bf0a5ea6de57945550ec4dca0831dd405b92b67. Compilação limpa na raiz. Esquema e arquivos fixos do instalador idênticos à 6.7.8. Descartar a candidatura de 6c6d3d6.
- Sessão do cPanel expirada. Antes de instalar, conferir /api/versions, o hash do pacote, o selftest no servidor e upgrade.py check. Depois conferir a versão pública, a entrada anônima, a recusa da moldura antiga e aguardar Matheus confirmar o login com autenticador. Não criar tag de produção antes da instalação.

## Sequência

1. Separar a gestão e aguardar confirmação de acesso do proprietário.
2. Migrar a caixa cifrada antes de retirar o desbloqueio antigo. O único envio foi aprovado, sem envelope remanescente. Recontar envelopes antes da migração.
3. Verificar recuperação por e-mail. Depois implementar o cadastro com autenticador.
4. Somente após essas verificações, recontar e solicitar confirmação específica antes de qualquer limpeza.
5. Depois vêm a IA por pílulas, a navegação, o acabamento e a validação final.

Referência técnica em [Arquitetura](ARQUITETURA.md). Protótipo e dados ilustrativos não integram a produção.
